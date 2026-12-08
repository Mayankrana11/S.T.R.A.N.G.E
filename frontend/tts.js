import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import dotenv from "dotenv";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const FRONTEND_ENV_PATH = path.resolve(__dirname, ".env");

export const CURATED_EDGE_VOICES = [
    { id: "en-GB-RyanNeural", label: "Ryan (British Male — JARVIS)", provider: "edge", locale: "en-GB" },
    { id: "en-GB-SoniaNeural", label: "Sonia (British Female — F.R.I.D.A.Y.)", provider: "edge", locale: "en-GB" },
    { id: "en-US-ChristopherNeural", label: "Christopher (Deep US Male)", provider: "edge", locale: "en-US" },
    { id: "en-US-AndrewNeural", label: "Andrew (Natural US Male)", provider: "edge", locale: "en-US" },
    { id: "en-US-GuyNeural", label: "Guy (Crisp US Male)", provider: "edge", locale: "en-US" },
    { id: "en-US-AriaNeural", label: "Aria (Expressive US Female)", provider: "edge", locale: "en-US" },
    { id: "en-US-JennyNeural", label: "Jenny (Friendly US Female)", provider: "edge", locale: "en-US" },
    { id: "en-IN-PrabhatNeural", label: "Prabhat (Indian English Male)", provider: "edge", locale: "en-IN" },
    { id: "en-IN-NeerjaNeural", label: "Neerja (Indian English Female)", provider: "edge", locale: "en-IN" },
    { id: "en-AU-WilliamNeural", label: "William (Australian Male)", provider: "edge", locale: "en-AU" }
];

// Warm persistent MsEdgeTTS client for sub-300ms first-chunk latency
let edgeClient = null;
let edgeClientVoice = null;
let edgeInitPromise = null;

// Small in-memory audio cache for instant replay & repeated confirmations
const AUDIO_CACHE_MAX = 24;
const audioCache = new Map();

let cachedWindowsVoices = null;

export function getTtsConfig() {
    dotenv.config({ path: FRONTEND_ENV_PATH, override: true });
    const provider = String(process.env.TTS_PROVIDER || "edge").trim().toLowerCase();
    const fallbackProvider = String(process.env.TTS_FALLBACK_PROVIDER || "windows").trim().toLowerCase();
    const voice = String(process.env.TTS_VOICE || "en-GB-RyanNeural").trim();
    const windowsVoice = String(process.env.TTS_WINDOWS_VOICE || "Microsoft David Desktop").trim();
    const rate = String(process.env.TTS_RATE || "+8%").trim();
    const pitch = String(process.env.TTS_PITCH || "+0Hz").trim();
    const enabled = String(process.env.TTS_ENABLED ?? "true").trim().toLowerCase() !== "false";

    return {
        enabled,
        provider,
        fallbackProvider,
        voice,
        windowsVoice,
        rate,
        pitch
    };
}

export function updateEnvVoiceSettings({ provider, voice, windowsVoice, rate, pitch, enabled }) {
    let raw = "";
    try {
        raw = fs.readFileSync(FRONTEND_ENV_PATH, "utf8");
    } catch {
        raw = "";
    }

    const updates = {};
    if (provider !== undefined) updates.TTS_PROVIDER = String(provider).trim();
    if (voice !== undefined) updates.TTS_VOICE = String(voice).trim();
    if (windowsVoice !== undefined) updates.TTS_WINDOWS_VOICE = String(windowsVoice).trim();
    if (rate !== undefined) updates.TTS_RATE = String(rate).trim();
    if (pitch !== undefined) updates.TTS_PITCH = String(pitch).trim();
    if (enabled !== undefined) updates.TTS_ENABLED = enabled ? "true" : "false";

    let lines = raw ? raw.split(/\r?\n/) : [];
    for (const [key, val] of Object.entries(updates)) {
        const regex = new RegExp(`^\\s*${key}\\s*=.*$`);
        let replaced = false;
        lines = lines.map((line) => {
            if (regex.test(line)) {
                replaced = true;
                return `${key}=${val}`;
            }
            return line;
        });
        if (!replaced) {
            lines.push(`${key}=${val}`);
        }
    }

    fs.writeFileSync(FRONTEND_ENV_PATH, lines.join("\n"), "utf8");
    return getTtsConfig();
}

export const ACTION_ACK_PHRASES = [
    "Right away, sir.",
    "On it, sir.",
    "Certainly, sir.",
    "Handling that now, sir."
];

export const VISUALIZER_ACK_PHRASES = [
    "Pulling up the holographic simulation now, sir.",
    "Generating the visual projection now, sir."
];

export function sanitizeTextForSpeech(rawText, { compact = false } = {}) {
    if (!rawText || typeof rawText !== "string") return "";

    let working = rawText;

    // When summarizing completed desktop tool actions for voice, keep only the crisp opening summary
    // (drop trailing step-by-step breakdowns, numbered lists, or multi-paragraph LLM essays)
    if (compact) {
        const paragraphs = working
            .split(/\r?\n\s*\r?\n/)
            .map((p) => p.trim())
            .filter(Boolean);
        if (paragraphs.length > 0) {
            working = paragraphs[0];
        }
        // Drop any inline numbered list / "steps were:" tail inside paragraph 1
        working = working
            .replace(/\bthe\s+(calculation\s+)?steps\s+(were|are)\s*:[\s\S]*$/i, "")
            .replace(/\r?\n\s*[-•*\d]+[.)]\s+[\s\S]*$/m, "");
    }

    let text = working
        // Remove fenced code blocks
        .replace(/```[\s\S]*?```/g, " ")
        // Remove inline backticks
        .replace(/`([^`]+)`/g, "$1")
        // Convert markdown links [label](url) -> label
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
        // Remove bracketed telemetry tags like [MODEL: ...], [OK], [Action 1]
        .replace(/\[[^\]]{1,60}\]/g, " ")
        // Shorten raw URLs
        .replace(/https?:\/\/[^\s]+/g, "the webpage")
        // Replace Windows/Unix file paths like C:\Users\foo\bar.txt -> bar.txt
        .replace(/[a-zA-Z]:\\[^\s,.;:!?]+/g, (match) => {
            const parts = match.split(/[\\/]+/).filter(Boolean);
            return parts[parts.length - 1] || "the file";
        })
        // Simplify raw math/operator formulas inside quotes so TTS doesn't read out "asterisk slash equals"
        .replace(/\bthe\s+expression\s+"([^"]{4,80})"/gi, (full, inner) => {
            if (/[*\/=+]/.test(inner) && /\d/.test(inner)) {
                return "the expression";
            }
            return `the expression ${inner}`;
        })
        .replace(/"([^"]{4,80})"/g, (full, inner) => {
            if (/[*\/=+]/.test(inner) && /\d/.test(inner)) {
                return "the expression";
            }
            return inner;
        })
        // Round overly long floating point decimals for natural speech (e.g. 994.4393028632 -> 994.44)
        .replace(/\b(\d+)\.(\d{4,})\b/g, (_, whole, frac) => {
            const num = Number(`${whole}.${frac}`);
            return Number.isFinite(num) ? num.toFixed(2).replace(/\.?0+$/, "") : `${whole}.${frac.slice(0, 2)}`;
        })
        // Replace tight slash-joined pairs naturally (e.g., CPU/RAM -> CPU and RAM)
        .replace(/([a-zA-Z0-9])\/([a-zA-Z0-9])/g, "$1 and $2")
        // Strip remaining raw slashes, backslashes, pipes, underscores, and markdown symbols
        .replace(/[\\/|*_~#>`]+/g, " ")
        // Replace bullet list prefixes at start of lines
        .replace(/^\s*[-•]\s+/gm, "")
        // Normalize S.T.R.A.N.G.E. so TTS pronounces it cleanly as "Strange"
        .replace(/\bS\.T\.R\.A\.N\.G\.E\.?/gi, "Strange")
        // Collapse whitespace and stray punctuation
        .replace(/\s+([.,!?;:])/g, "$1")
        .replace(/\s+/g, " ")
        .trim();

    // For completed tool confirmations, cap cleanly at 2 crisp spoken sentences (never splitting on decimals!)
    if (compact) {
        const sentences = text.split(/(?<=[.!?])(?:\s+|$)/).filter(Boolean);
        text = sentences.slice(0, 2).join(" ").trim();
        if (text.length > 240) {
            const cutoff = text.lastIndexOf(". ", 220);
            text = cutoff > 60 ? text.slice(0, cutoff + 1) : text.slice(0, 220).trim();
        }
        return text;
    }

    // Keep general voice responses snappy and bounded
    if (text.length > 650) {
        const cutoff = text.lastIndexOf(".", 620);
        text = cutoff > 240 ? text.slice(0, cutoff + 1) : `${text.slice(0, 620)}...`;
    }

    return text;
}

function setCache(key, entry) {
    if (audioCache.has(key)) audioCache.delete(key);
    audioCache.set(key, entry);
    if (audioCache.size > AUDIO_CACHE_MAX) {
        const oldestKey = audioCache.keys().next().value;
        audioCache.delete(oldestKey);
    }
}

async function getWarmEdgeClient(voice) {
    if (edgeClient && edgeClientVoice === voice) {
        return edgeClient;
    }

    if (edgeInitPromise && edgeClientVoice === voice) {
        return edgeInitPromise;
    }

    if (edgeClient) {
        try {
            edgeClient.close();
        } catch {
            // ignore
        }
        edgeClient = null;
    }

    edgeClientVoice = voice;
    edgeInitPromise = (async () => {
        const client = new MsEdgeTTS();
        await client.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        edgeClient = client;
        return client;
    })();

    try {
        return await edgeInitPromise;
    } catch (err) {
        edgeClient = null;
        edgeClientVoice = null;
        throw err;
    } finally {
        edgeInitPromise = null;
    }
}

export async function warmupTts() {
    const cfg = getTtsConfig();
    if (!cfg.enabled || cfg.provider !== "edge") return;
    try {
        await getWarmEdgeClient(cfg.voice);
        console.log(`[STRANGE:TTS] Pre-warmed Edge Neural voice: ${cfg.voice}`);
        // Pre-cache instant JARVIS acknowledgement clips in the background so playback is 0ms
        Promise.resolve().then(async () => {
            for (const phrase of [...ACTION_ACK_PHRASES, ...VISUALIZER_ACK_PHRASES]) {
                try {
                    await synthesizeSpeech(phrase);
                } catch {
                    // ignore individual warmup failures
                }
            }
            console.log(`[STRANGE:TTS] Cached ${ACTION_ACK_PHRASES.length + VISUALIZER_ACK_PHRASES.length} instant vocal acknowledgements.`);
        });
    } catch (err) {
        console.warn(`[STRANGE:TTS] Warmup deferred (${err.message}); fallback ready.`);
    }
}

let ackCycleIndex = 0;
export function pickAckPhrase(kind = "action") {
    const list = kind === "visualizer" ? VISUALIZER_ACK_PHRASES : ACTION_ACK_PHRASES;
    const phrase = list[ackCycleIndex % list.length];
    ackCycleIndex = (ackCycleIndex + 1) % 1000;
    return phrase;
}

async function synthesizeWithEdgeStream(text, { voice, rate, pitch }, onFirstChunk) {
    const attemptSynthesis = async (isRetry) => {
        if (isRetry && edgeClient) {
            try {
                edgeClient.close();
            } catch {
                // ignore
            }
            edgeClient = null;
            edgeClientVoice = null;
        }

        const client = await getWarmEdgeClient(voice);
        const options = {};
        if (rate && rate !== "+0%" && rate !== "0%") options.rate = rate;
        if (pitch && pitch !== "+0Hz" && pitch !== "0Hz") options.pitch = pitch;

        const { audioStream } = client.toStream(text, options);

        return await new Promise((resolve, reject) => {
            const chunks = [];
            let settled = false;
            const timeout = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    reject(new Error("Edge TTS stream timed out"));
                }
            }, 9000);

            audioStream.on("data", (chunk) => {
                if (chunks.length === 0 && typeof onFirstChunk === "function") {
                    onFirstChunk(chunk);
                }
                chunks.push(chunk);
            });

            audioStream.on("end", () => {
                clearTimeout(timeout);
                if (settled) return;
                settled = true;
                const buffer = Buffer.concat(chunks);
                if (!buffer.length) {
                    return reject(new Error("Edge TTS returned empty audio"));
                }
                resolve({
                    buffer,
                    contentType: "audio/mpeg",
                    provider: "edge",
                    voice
                });
            });

            audioStream.on("error", (err) => {
                clearTimeout(timeout);
                if (settled) return;
                settled = true;
                reject(err);
            });
        });
    };

    try {
        return await attemptSynthesis(false);
    } catch (firstErr) {
        // Reconnect once if stale WebSocket closed
        return await attemptSynthesis(true);
    }
}

async function synthesizeWithWindowsSapi(text, { windowsVoice, rate }) {
    // Convert percentage rate like "+10%" into SAPI rate (-10 to +10)
    let sapiRate = 1;
    const rateMatch = String(rate || "").match(/([+-]?\d+)/);
    if (rateMatch) {
        const pct = Number(rateMatch[1]);
        sapiRate = Math.max(-6, Math.min(6, Math.round(pct / 8)));
    }

    const encodedText = Buffer.from(text, "utf8").toString("base64");
    const safeVoice = String(windowsVoice || "").replace(/'/g, "''");

    const script = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = ${sapiRate}
if ('${safeVoice}' -ne '') {
  try { $synth.SelectVoice('${safeVoice}') } catch {}
}
$ms = New-Object System.IO.MemoryStream
$synth.SetOutputToWaveStream($ms)
$text = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${encodedText}'))
$synth.Speak($text)
$synth.Dispose()
[System.Convert]::ToBase64String($ms.ToArray())
`;

    const { stdout } = await execFileAsync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        { windowsHide: true, timeout: 10000, maxBuffer: 15 * 1024 * 1024 }
    );

    const b64 = stdout.trim();
    if (!b64) {
        throw new Error("Windows SAPI returned empty audio");
    }

    return {
        buffer: Buffer.from(b64, "base64"),
        contentType: "audio/wav",
        provider: "windows",
        voice: windowsVoice || "Windows Default"
    };
}

export async function listWindowsVoices() {
    if (cachedWindowsVoices) return cachedWindowsVoices;
    try {
        const script = `
Add-Type -AssemblyName System.Speech
(New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() |
  ForEach-Object { [PSCustomObject]@{ id = $_.VoiceInfo.Name; locale = $_.VoiceInfo.Culture.Name } } |
  ConvertTo-Json -Compress
`;
        const { stdout } = await execFileAsync(
            "powershell.exe",
            ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
            { windowsHide: true, timeout: 5000 }
        );
        const parsed = JSON.parse(stdout.trim() || "[]");
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        cachedWindowsVoices = arr.map((v) => ({
            id: v.id,
            label: `${v.id} (Offline Windows)`,
            provider: "windows",
            locale: v.locale || "en-US"
        }));
    } catch {
        cachedWindowsVoices = [
            { id: "Microsoft David Desktop", label: "Microsoft David Desktop (Offline Windows)", provider: "windows", locale: "en-US" }
        ];
    }
    return cachedWindowsVoices;
}

export async function synthesizeSpeech(rawText, overrides = {}) {
    const cfg = getTtsConfig();
    const cleanText = sanitizeTextForSpeech(rawText, { compact: Boolean(overrides.compact) });
    if (!cleanText) {
        return { empty: true };
    }

    const provider = String(overrides.provider || cfg.provider || "edge").toLowerCase();
    const voice = overrides.voice || (provider === "windows" ? cfg.windowsVoice : cfg.voice);
    const rate = overrides.rate || cfg.rate;
    const pitch = overrides.pitch || cfg.pitch;

    if (provider === "browser") {
        return {
            browserFallback: true,
            text: cleanText,
            voice,
            provider: "browser"
        };
    }

    const cacheKey = `${provider}|${voice}|${rate}|${pitch}|${cleanText}`;
    if (audioCache.has(cacheKey)) {
        return { ...audioCache.get(cacheKey), cached: true };
    }

    const started = Date.now();
    try {
        const result =
            provider === "windows"
                ? await synthesizeWithWindowsSapi(cleanText, { windowsVoice: voice, rate })
                : await synthesizeWithEdgeStream(cleanText, { voice, rate, pitch });

        const withTiming = { ...result, synthesis_ms: Date.now() - started };
        setCache(cacheKey, withTiming);
        return withTiming;
    } catch (primaryErr) {
        console.warn(`[STRANGE:TTS] Primary provider "${provider}" failed: ${primaryErr.message}`);

        if (provider !== "windows" && cfg.fallbackProvider === "windows") {
            const fallbackResult = await synthesizeWithWindowsSapi(cleanText, {
                windowsVoice: cfg.windowsVoice,
                rate
            });
            return {
                ...fallbackResult,
                fallback_used: true,
                synthesis_ms: Date.now() - started
            };
        }

        throw primaryErr;
    }
}
