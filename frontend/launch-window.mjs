import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, ".env"), override: true });

const PORT = Number(process.env.FRONTEND_PORT || 3001);
const TARGET_URL = `http://localhost:${PORT}`;

const PROGRAM_FILES = process.env.ProgramFiles || "C:\\Program Files";
const PROGRAM_FILES_X86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
const LOCALAPPDATA = process.env.LOCALAPPDATA || "";

function findChromiumAppBrowser() {
    const candidates = [
        path.join(PROGRAM_FILES_X86, "Microsoft", "Edge", "Application", "msedge.exe"),
        path.join(PROGRAM_FILES, "Microsoft", "Edge", "Application", "msedge.exe"),
        path.join(PROGRAM_FILES, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(PROGRAM_FILES_X86, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe")
    ];

    for (const candidate of candidates) {
        try {
            if (fs.existsSync(candidate)) return candidate;
        } catch {
            // ignore
        }
    }
    return null;
}

async function waitForServer(url, timeoutMs = 12000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
            if (res.ok) return true;
        } catch {
            // retry
        }
        await new Promise((r) => setTimeout(r, 300));
    }
    return false;
}

const ready = await waitForServer(TARGET_URL);
if (!ready) {
    console.error(`[STRANGE:WINDOW] Frontend server at ${TARGET_URL} did not respond in time.`);
    process.exit(1);
}

const browserExe = findChromiumAppBrowser();
if (browserExe) {
    const profileDir = path.join(LOCALAPPDATA || __dirname, "STRANGE-Frontend-Profile");
    const args = [
        `--app=${TARGET_URL}`,
        "--window-size=1220,760",
        "--new-window",
        `--user-data-dir=${profileDir}`,
        "--no-first-run",
        "--no-default-browser-check"
    ];

    const child = spawn(browserExe, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: false
    });
    child.unref();
    console.log(`[STRANGE:WINDOW] Launched S.T.R.A.N.G.E. desktop window via ${path.basename(browserExe)}`);
} else {
    const child = spawn("cmd.exe", ["/c", "start", "", TARGET_URL], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
    });
    child.unref();
    console.log(`[STRANGE:WINDOW] Opened ${TARGET_URL} in default browser`);
}
