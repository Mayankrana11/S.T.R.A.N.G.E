import { toolRegistry } from "./registry.js";
import { resolveApplication } from "../tools/applications.js";
import { recordActiveApplicationContext, ensureTargetWindow } from "../tools/desktop.js";

const DESKTOP_APP_TOOLS = new Set([
    "execute_action_sequence",
    "cancel_action_sequence",
    "desktop_click",
    "left_click",
    "right_click",
    "double_click",
    "move_mouse",
    "desktop_drag",
    "desktop_scroll",
    "desktop_type",
    "desktop_press_key",
    "desktop_inspect",
    "desktop_control",
    "take_screenshot"
]);

export async function executeTool(toolCall) {
    const execStartMs = Date.now();
    const name = toolCall.function?.name;
    let args = toolCall.function?.arguments;

    if (typeof args === "string") {
        try {
            args = JSON.parse(args);
        } catch {
            return {
                success: false,
                error: "Arguments were not valid JSON"
            };
        }
    }

    const tool = toolRegistry[name];

    if (!tool) {
        return {
            success: false,
            error: `Unknown tool: ${name}`
        };
    }

    function normalizeFilesystemPath(toolName, rawArgs) {
        const filesystemTools = new Set([
            "list_directory",
            "read_file",
            "write_file",
            "create_directory"
        ]);

        if (
            !filesystemTools.has(toolName) ||
            typeof rawArgs?.path !== "string"
        ) {
            return rawArgs;
        }

        let normalizedPath = rawArgs.path.trim().replace(/\\/g, "/");

        if (normalizedPath.toLowerCase() === "sandbox") {
            normalizedPath = ".";
        }

        while (normalizedPath.toLowerCase().startsWith("sandbox/")) {
            normalizedPath = normalizedPath.slice("sandbox/".length);
        }

        if (!normalizedPath) {
            normalizedPath = ".";
        }

        return {
            ...rawArgs,
            path: normalizedPath
        };
    }

    // Normalize filesystem paths before schema validation.
    args = normalizeFilesystemPath(name, args);

    let appResolution = null;
    if (
        (name === "open_application" || name === "close_application") &&
        typeof args?.app_name === "string"
    ) {
        appResolution = resolveApplication(args.app_name);
        if (appResolution.status === "resolved") {
            args = {
                ...args,
                app_name: appResolution.canonical_id
            };
        }
    } else if (
        DESKTOP_APP_TOOLS.has(name) &&
        typeof args?.app_name === "string" &&
        args.app_name.trim()
    ) {
        const desktopAppRes = resolveApplication(args.app_name);
        if (desktopAppRes.status === "resolved") {
            args = {
                ...args,
                app_name: desktopAppRes.canonical_id
            };
        }
    }

    console.log(`[STRANGE] Executing tool "${name}" with args:`, args);
    const validation = tool.schema.safeParse(args);

    if (!validation.success) {
        console.error(`[STRANGE] [FAIL:VALIDATION] Tool "${name}" invalid arguments:`, validation.error.issues);
        return {
            success: false,
            error: "Invalid arguments",
            details: validation.error.issues
        };
    }

    if (name === "open_application" || name === "close_application") {
        const resolution =
            appResolution ?? resolveApplication(validation.data.app_name);

        if (resolution.status !== "resolved") {
            return {
                success: false,
                tool: name,
                status: resolution.status,
                requires_clarification: true,
                error: resolution.message,
                message: resolution.message,
                candidates: resolution.candidates,
                confidence: resolution.confidence
            };
        }
    }

    try {
        const preInvokeOverheadMs = Date.now() - execStartMs;

        // Prevent Store/WinUI3 apps (like WhatsApp, Apple Music, Spotify) from toggling/minimizing
        // when open_application is called while their window is already open — just focus cleanly!
        if (name === "open_application" && ["whatsapp", "apple_music", "spotify"].includes(validation.data.app_name)) {
            try {
                const alreadyOpen = await ensureTargetWindow(validation.data.app_name, {
                    waitTimeoutMs: 450,
                    settleAfterFocusMs: 120
                });
                if (alreadyOpen?.success && alreadyOpen.window && !alreadyOpen.window.is_minimized) {
                    recordActiveApplicationContext(validation.data.app_name, alreadyOpen.window);
                    return {
                        success: true,
                        tool: name,
                        result: {
                            success: true,
                            action: "open_application",
                            application: validation.data.app_name,
                            canonical_id: validation.data.app_name,
                            application_name: alreadyOpen.profile?.name || validation.data.app_name,
                            already_running: true,
                            window_ready: true,
                            window_title: alreadyOpen.window.title,
                            hwnd: alreadyOpen.window.hwnd,
                            simulated: false
                        }
                    };
                }
            } catch {
                // Not open yet; proceed with normal launch
            }
        }

        const result = await tool.execute(validation.data);

        if (result && typeof result === "object" && result.timings_ms) {
            result.timings_ms.tool_call_overhead_ms =
                Number(result.timings_ms.tool_call_overhead_ms || 0) + preInvokeOverheadMs;
        }

        if (name === "open_application" && result?.success && result?.canonical_id) {
            recordActiveApplicationContext(result.canonical_id);
            try {
                const focusRes = await ensureTargetWindow(result.canonical_id, {
                    waitTimeoutMs: 4500,
                    settleAfterFocusMs: 120
                });
                if (focusRes?.success && focusRes.window) {
                    result.window_ready = true;
                    result.window_title = focusRes.window.title;
                    result.hwnd = focusRes.window.hwnd;
                }
            } catch {
                // Non-fatal if background app has no immediate top-level window
            }
        }

        if (result && (result.requires_clarification || result.requires_confirmation)) {
            return {
                success: false,
                tool: name,
                status: result.status || (result.requires_confirmation ? "requires_confirmation" : "requires_clarification"),
                requires_clarification: Boolean(result.requires_clarification),
                requires_confirmation: Boolean(result.requires_confirmation),
                error: result.error || result.message,
                message: result.message || result.error,
                candidates: result.candidates,
                confidence: result.confidence,
                result
            };
        }

        if (result && result.success === false) {
            console.error(
                `[STRANGE] [FAIL:TOOL] Tool "${name}" failed:`,
                result.error || result.message
            );
            return {
                success: false,
                tool: name,
                error: result.error || result.message,
                result
            };
        }

        return {
            success: true,
            tool: name,
            result
        };
    } catch (error) {
        console.error(`[STRANGE] [FAIL:EXCEPTION] Tool "${name}" threw error:`, error.message);
        return {
            success: false,
            tool: name,
            error: error.message
        };
    }
}
