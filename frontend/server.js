import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import dotenv from "dotenv";
import {
    FRONTEND_ENV_PATH,
    CURATED_EDGE_VOICES,
    getTtsConfig,
    updateEnvVoiceSettings,
    listWindowsVoices,
    synthesizeSpeech,
    warmupTts,
    pickAckPhrase
} from "./tts.js";
import { shouldUseVisualizer, buildInstantPreview, generateVisualExplanation } from "./explainer.js";
import { listWindowsMicrophones, setWindowsDefaultMicrophone } from "./audio-devices.js";

dotenv.config({ path: FRONTEND_ENV_PATH, override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, "public");

const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 3001);
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:3000").replace(/\/+$/, "");

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.static(PUBLIC_DIR));

// Proxy backend health & model info
app.get("/api/status", async (req, res) => {
    try {
        const upstream = await fetch(`${BACKEND_URL}/`, {
            signal: AbortSignal.timeout(4000)
        });
        if (!upstream.ok) {
            return res.status(502).json({
                connected: false,
                backend_url: BACKEND_URL,
                error: `Backend returned HTTP ${upstream.status}`
            });
        }
        const data = await upstream.json();
        return res.json({
            connected: true,
            backend_url: BACKEND_URL,
            ...data
        });
    } catch (error) {
        return res.json({
            connected: false,
            backend_url: BACKEND_URL,
            error: error.message
        });
    }
});

// Proxy streaming chat (SSE) from S.T.R.A.N.G.E backend, with automatic fallback to POST /chat
app.post("/api/chat/stream", async (req, res) => {
    const { message } = req.body ?? {};
    if (!message || typeof message !== "string") {
        return res.status(400).json({ success: false, error: "Message must be a string" });
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (eventName, payload) => {
        if (res.writableEnded) return;
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
        const upstream = await fetch(`${BACKEND_URL}/chat/stream`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message })
        });

        // If backend doesn't have /chat/stream (404), gracefully fall back to standard POST /chat
        if (upstream.status === 404) {
            sendEvent("status", {
                type: "thinking",
                phase: "thinking",
                label: "Neural reasoning..."
            });
            const fallbackRes = await fetch(`${BACKEND_URL}/chat`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message })
            });
            const data = await fallbackRes.json();
            sendEvent("result", data);
            return res.end();
        }

        if (!upstream.ok || !upstream.body) {
            const errText = await upstream.text().catch(() => `HTTP ${upstream.status}`);
            sendEvent("error", { success: false, error: errText || `HTTP ${upstream.status}` });
            return res.end();
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!res.writableEnded) {
                res.write(decoder.decode(value, { stream: true }));
            }
        }
        if (!res.writableEnded) res.end();
    } catch (error) {
        sendEvent("error", {
            success: false,
            error: `Could not connect to S.T.R.A.N.G.E backend at ${BACKEND_URL}: ${error.message}`
        });
        if (!res.writableEnded) res.end();
    }
});

// Direct non-streaming proxy (full compatibility)
app.post("/api/chat", async (req, res) => {
    try {
        const upstream = await fetch(`${BACKEND_URL}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(req.body ?? {})
        });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
    } catch (error) {
        return res.status(502).json({
            success: false,
            error: `Could not connect to S.T.R.A.N.G.E backend: ${error.message}`
        });
    }
});

// TTS configuration & voice list
app.get("/api/tts/config", async (req, res) => {
    const config = getTtsConfig();
    const windowsVoices = await listWindowsVoices();
    res.json({
        config,
        voices: {
            edge: CURATED_EDGE_VOICES,
            windows: windowsVoices
        }
    });
});

// Update TTS voice settings (persists directly to frontend/.env)
app.post("/api/tts/config", (req, res) => {
    try {
        const updated = updateEnvVoiceSettings(req.body ?? {});
        warmupTts();
        res.json({ success: true, config: updated });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// List connected Windows microphones (active capture devices)
app.get("/api/audio/mics", async (req, res) => {
    try {
        const devices = await listWindowsMicrophones();
        res.json({ success: true, devices });
    } catch (error) {
        res.status(500).json({ success: false, devices: [], error: error.message });
    }
});

// Switch Windows default recording device & unmute so Web Speech API uses the selected mic
app.post("/api/audio/mic", async (req, res) => {
    try {
        const { id, name } = req.body ?? {};
        const target = id || name;
        if (!target || typeof target !== "string") {
            return res.status(400).json({ success: false, error: "Microphone id or name is required" });
        }
        const switched = await setWindowsDefaultMicrophone(target);
        res.json({ success: true, ...switched });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Classify whether a prompt should trigger Holographic Visualizer Mode (+ 0ms instant preview!)
app.post("/api/intent", (req, res) => {
    const { message, forceVisualizer } = req.body ?? {};
    const visualizer = Boolean(forceVisualizer) || shouldUseVisualizer(message);
    res.json({
        visualizer,
        preview: visualizer ? buildInstantPreview(message) : null
    });
});

// Generate a generalized holographic visual simulation blueprint via Ollama
app.post("/api/explain", async (req, res) => {
    try {
        const { message } = req.body ?? {};
        if (!message || typeof message !== "string") {
            return res.status(400).json({ success: false, error: "Message must be a string" });
        }
        const data = await generateVisualExplanation(message);
        return res.json(data);
    } catch (error) {
        console.error("[STRANGE:VISUALIZER] Error:", error.message);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Instant pre-cached JARVIS vocal acknowledgement ("Right away, sir.", etc.)
app.get("/api/tts/ack", async (req, res) => {
    try {
        const kind = req.query.kind === "visualizer" ? "visualizer" : "action";
        const phrase = pickAckPhrase(kind);
        const result = await synthesizeSpeech(phrase);
        if (result.empty) return res.status(204).end();
        if (result.browserFallback) {
            return res.json({ ...result, phrase });
        }
        res.setHeader("Content-Type", result.contentType);
        res.setHeader("X-TTS-Phrase", encodeURIComponent(phrase));
        res.setHeader("X-TTS-Cached", result.cached ? "1" : "0");
        res.setHeader("Cache-Control", "no-store");
        return res.send(result.buffer);
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message, fallback: "browser" });
    }
});

// Synthesize speech and return fast audio stream
app.post("/api/tts/speak", async (req, res) => {
    try {
        const { text, provider, voice, rate, pitch, compact } = req.body ?? {};
        if (!text || typeof text !== "string") {
            return res.status(400).json({ success: false, error: "text must be a string" });
        }

        const result = await synthesizeSpeech(text, { provider, voice, rate, pitch, compact: Boolean(compact) });
        if (result.empty) {
            return res.status(204).end();
        }
        if (result.browserFallback) {
            return res.json(result);
        }

        res.setHeader("Content-Type", result.contentType);
        res.setHeader("X-TTS-Provider", result.provider);
        res.setHeader("X-TTS-Voice", encodeURIComponent(result.voice || ""));
        res.setHeader("X-TTS-Ms", String(result.synthesis_ms ?? 0));
        res.setHeader("Cache-Control", "no-store");
        return res.send(result.buffer);
    } catch (error) {
        console.error("[STRANGE:TTS] Synthesis failed:", error.message);
        return res.status(500).json({
            success: false,
            error: error.message,
            fallback: "browser"
        });
    }
});

app.listen(FRONTEND_PORT, () => {
    const ttsCfg = getTtsConfig();
    console.log("========================================");
    console.log("      S.T.R.A.N.G.E. FRONTEND HUD");
    console.log("========================================");
    console.log(`Frontend URL : http://localhost:${FRONTEND_PORT}`);
    console.log(`Backend URL  : ${BACKEND_URL}`);
    console.log(`TTS Provider : ${ttsCfg.provider} (${ttsCfg.provider === "windows" ? ttsCfg.windowsVoice : ttsCfg.voice})`);
    console.log("----------------------------------------");
    warmupTts();
});
