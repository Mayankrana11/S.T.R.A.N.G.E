import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ENV_PATH = path.resolve(__dirname, "../backend/.env");
const FRONTEND_ENV_PATH = path.resolve(__dirname, ".env");

export const VALID_ARCHETYPES = new Set([
    "vortex_gravity",
    "orbital_system",
    "layered_flow",
    "wave_field",
    "network_graph",
    "helix_molecular",
    "cellular_membrane",
    "mechanical_cycle"
]);

const DEFAULT_PALETTES = {
    vortex_gravity: { primary: "#ff8c24", secondary: "#7c3aed", accent: "#ffe39f" },
    orbital_system: { primary: "#38bdf8", secondary: "#6366f1", accent: "#fef08a" },
    layered_flow: { primary: "#00e5ff", secondary: "#10b981", accent: "#fde047" },
    wave_field: { primary: "#22d3ee", secondary: "#a855f7", accent: "#f0abfc" },
    network_graph: { primary: "#00e5ff", secondary: "#ec4899", accent: "#bae6fd" },
    helix_molecular: { primary: "#34d399", secondary: "#38bdf8", accent: "#fef08a" },
    cellular_membrane: { primary: "#10b981", secondary: "#06b6d4", accent: "#bbf7d0" },
    mechanical_cycle: { primary: "#f59e0b", secondary: "#38bdf8", accent: "#fef3c7" }
};

function getOllamaRuntimeConfig() {
    const backendCfg = dotenv.config({ path: BACKEND_ENV_PATH }).parsed || {};
    const frontendCfg = dotenv.config({ path: FRONTEND_ENV_PATH }).parsed || {};
    const host = (frontendCfg.OLLAMA_HOST || backendCfg.OLLAMA_HOST || process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/+$/, "");
    let model = (frontendCfg.OLLAMA_MODEL || backendCfg.OLLAMA_MODEL || process.env.OLLAMA_MODEL || "qwen3.5:4b").trim();
    if (!model.includes(":") && /-[0-9]+(\.[0-9]+)?b$/i.test(model)) {
        model = model.replace(/-([0-9]+(?:\.[0-9]+)?b)$/i, ":$1");
    }
    return { host, model };
}

/**
 * Determines if a user prompt is a conceptual explanation / visualization request
 * rather than a desktop automation or system command.
 */
export function shouldUseVisualizer(rawMessage) {
    const msg = String(rawMessage || "").trim();
    if (!msg || msg.length < 6) return false;

    // Never intercept explicit desktop, app, file, browser, or screen-inspection tasks
    const desktopActionGuard = /\b(open|close|launch|quit|exit|kill|type|click|press|scroll|drag|screenshot|inspect|on\s+my\s+screen|on\s+screen|visible|window|sandbox|read\s+file|write\s+file|create\s+file|list\s+files|directory|folder|cpu|ram|memory|processes|notepad|calculator|calc|spotify|chrome|steam|discord|whatsapp|vscode|vs\s*code|visual\s+studio|paint|youtube|playlist|search\s+for|go\s+to\s+http|navigate\s+to)\b/i;
    if (desktopActionGuard.test(msg)) {
        return false;
    }

    // Match conceptual explanation / visualization requests
    const explainPattern = /\b(how\s+(do|does|did|can|are|is)\b.*\b(work|works|function|operate|form|happen|travel|run|generate|produce|create|bend|split|replicate|transmit|convert|flow)|explain(\s+to\s+me)?\b|visualize\b|simulate\b|simulation\s+of\b|show\s+me\s+how\b|teach\s+me\s+(about|how)\b|walk\s+me\s+through\b|what\s+happens\s+(inside|during|when)\b|how\s+does\s+a\b|how\s+do\s+\w+\s+work)\b/i;
    return explainPattern.test(msg);
}

function inferArchetypeFromText(text) {
    const t = String(text || "").toLowerCase();
    if (/\b(black\s*hole|singularity|accretion|galaxy|tornado|hurricane|vortex|whirlpool|quasar|wormhole|gravity\s+well)\b/.test(t)) {
        return "vortex_gravity";
    }
    if (/\b(atom|electron|proton|neutron|solar\s+system|planet|orbit|moon|satellite|bohr|star|fusion|nucleus)\b/.test(t)) {
        return "orbital_system";
    }
    if (/\b(dna|rna|helix|gene|genetic|protein|molecule|molecular|polymer|enzyme|crystal|chemical\s+bond)\b/.test(t)) {
        return "helix_molecular";
    }
    if (/\b(cell|virus|bacteria|immune|mitochondria|organelle|osmosis|membrane|antibody|vaccine|chloroplast)\b/.test(t)) {
        return "cellular_membrane";
    }
    if (/\b(wave|sound|light|photon|electromagnetic|radio|wi-?fi|5g|bluetooth|quantum|laser|radar|frequency|acoustic|seismic|earthquake)\b/.test(t)) {
        return "wave_field";
    }
    if (/\b(neural|network|ai|llm|transformer|brain|synapse|internet|tcp|blockchain|bitcoin|cpu|computer|algorithm|packet|routing|distributed)\b/.test(t)) {
        return "network_graph";
    }
    if (/\b(motor|generator|gear|piston|turbine|clock|hydraulic|transformer|dynamo|induction|rotary|crankshaft|magnet)\b/.test(t)) {
        return "mechanical_cycle";
    }
    return "layered_flow";
}

function normalizeHexColor(val, fallback) {
    if (typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
        return val.trim();
    }
    return fallback;
}

function clamp(v, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return (min + max) / 2;
    return Math.max(min, Math.min(max, n));
}

function cleanSpoken(str) {
    return String(str || "")
        .replace(/[*_`#>~|]/g, "")
        .replace(/([a-zA-Z0-9])\/([a-zA-Z0-9])/g, "$1 and $2")
        .replace(/[\\/]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

const DEFAULT_LABEL_ANCHORS = [
    { x: -0.52, y: -0.42 },
    { x: 0.54, y: -0.34 },
    { x: -0.54, y: 0.36 },
    { x: 0.52, y: 0.38 }
];

function normalizeLabels(rawLabels, stageIdx) {
    const list = Array.isArray(rawLabels) ? rawLabels.slice(0, 4) : [];
    const normalized = [];

    for (let i = 0; i < list.length; i++) {
        const item = list[i] || {};
        const fallbackAnchor = DEFAULT_LABEL_ANCHORS[(i + stageIdx) % DEFAULT_LABEL_ANCHORS.length];
        const text = String(item.text || item.label || "").replace(/[\\/*_`#]/g, "").trim().slice(0, 32);
        if (!text) continue;

        let x = Number.isFinite(Number(item.x)) ? clamp(item.x, -0.78, 0.78) : fallbackAnchor.x;
        let y = Number.isFinite(Number(item.y)) ? clamp(item.y, -0.68, 0.68) : fallbackAnchor.y;

        // Push apart if too close to an already placed label
        for (const prev of normalized) {
            if (Math.hypot(x - prev.x, y - prev.y) < 0.28) {
                x = fallbackAnchor.x;
                y = fallbackAnchor.y;
            }
        }

        normalized.push({
            text: text.toUpperCase(),
            subtext: cleanSpoken(item.subtext || item.detail || "").slice(0, 44),
            x,
            y,
            highlight: Boolean(item.highlight ?? i === 0)
        });
    }

    if (normalized.length === 0) {
        normalized.push({
            text: `PHASE ${stageIdx + 1}`,
            subtext: "Active simulation focus",
            x: 0.48,
            y: -0.32,
            highlight: true
        });
    }
    return normalized;
}

const VISUALIZER_SYSTEM_PROMPT = `
You are S.T.R.A.N.G.E.'s Holographic Simulation Architect (inspired by J.A.R.V.I.S.).
Given any concept or question from the user, design a synchronized 3D holographic visual simulation with step-by-step voice narration and clear HUD callout labels.

Return ONLY valid JSON matching this exact structure:
{
  "title": "SHORT UPPERCASE TITLE",
  "subtitle": "Short scientific or technical tagline (3-6 words)",
  "archetype": "one of: vortex_gravity | orbital_system | layered_flow | wave_field | network_graph | helix_molecular | cellular_membrane | mechanical_cycle",
  "palette": {
    "primary": "#RRGGBB",
    "secondary": "#RRGGBB",
    "accent": "#RRGGBB"
  },
  "summary": "One crisp spoken-style sentence summarizing the topic.",
  "stages": [
    {
      "step_title": "Short 2-4 word stage name",
      "narration": "Clear, engaging 1 to 2 sentence spoken explanation for this exact stage. Plain spoken English only. NO slashes, NO markdown, NO bullet points.",
      "highlight_zone": "core | outer | flow | field | poles",
      "focus_x": 0.0,
      "focus_y": 0.0,
      "speed": 1.0,
      "intensity": 0.8,
      "labels": [
        {
          "text": "SHORT CALLOUT LABEL",
          "subtext": "Very short 2-5 word explanation",
          "x": 0.45,
          "y": -0.25,
          "highlight": true
        }
      ]
    }
  ]
}

Archetype selection guide:
- vortex_gravity: black holes, galaxies, gravity wells, tornadoes, hurricanes, whirlpools, accretion disks.
- orbital_system: atoms, electrons, solar system, planets, moons, satellites, orbital mechanics.
- layered_flow: jet engines, photosynthesis, water cycle, heart and blood flow, power plants, batteries, thermodynamic or biological pipelines.
- wave_field: sound waves, light, photons, Wi-Fi, radio, electromagnetic waves, quantum waves, earthquakes.
- network_graph: neural networks, AI, internet, blockchain, brain synapses, CPUs, distributed computing.
- helix_molecular: DNA, RNA, genetics, protein folding, chemical bonds, polymers, enzymes.
- cellular_membrane: biological cells, viruses, immune system, mitochondria, osmosis, bacteria.
- mechanical_cycle: electric motors, generators, internal combustion engines, gears, turbines, hydraulics.

Strict Rules:
- Produce 3 or 4 stages that progressively explain how the phenomenon works from start to finish.
- Each stage MUST have 2 to 3 crisp labels pointing to parts of the simulation (x between -0.75 and 0.75, y between -0.65 and 0.65).
- Place at least one label with highlight: true on the exact part being explained in that stage.
- Keep narration crisp, vivid, and natural for voice synthesis (about 20-35 words per stage). Never use "/" or markdown.
`;

export async function generateVisualExplanation(userMessage) {
    const { host, model } = getOllamaRuntimeConfig();

    const response = await fetch(`${host}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model,
            think: false,
            format: "json",
            stream: false,
            options: {
                temperature: 0.35
            },
            messages: [
                { role: "system", content: VISUALIZER_SYSTEM_PROMPT },
                { role: "user", content: userMessage }
            ]
        }),
        signal: AbortSignal.timeout(45000)
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => "");
        throw new Error(`Ollama visualizer generation failed (${response.status}): ${errText}`);
    }

    const payload = await response.json();
    const rawContent = payload?.message?.content || "";
    let parsed;
    try {
        parsed = JSON.parse(rawContent);
    } catch {
        const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error("Model did not return valid visualizer JSON");
        }
        parsed = JSON.parse(jsonMatch[0]);
    }

    const rawArchetype = String(parsed.archetype || "").trim().toLowerCase();
    const archetype = VALID_ARCHETYPES.has(rawArchetype)
        ? rawArchetype
        : inferArchetypeFromText(`${userMessage} ${parsed.title || ""} ${parsed.subtitle || ""}`);

    const defPal = DEFAULT_PALETTES[archetype] || DEFAULT_PALETTES.layered_flow;
    const palette = {
        primary: normalizeHexColor(parsed?.palette?.primary, defPal.primary),
        secondary: normalizeHexColor(parsed?.palette?.secondary, defPal.secondary),
        accent: normalizeHexColor(parsed?.palette?.accent, defPal.accent)
    };

    const rawStages = Array.isArray(parsed.stages) && parsed.stages.length > 0
        ? parsed.stages.slice(0, 5)
        : [
            {
                step_title: "Overview",
                narration: cleanSpoken(parsed.summary || "Here is a holographic breakdown of how this system operates."),
                highlight_zone: "core",
                focus_x: 0,
                focus_y: 0,
                speed: 1.0,
                intensity: 0.8,
                labels: [{ text: String(parsed.title || "CORE SYSTEM"), subtext: "Primary mechanism", x: 0.45, y: -0.25, highlight: true }]
            }
        ];

    const validZones = new Set(["core", "outer", "flow", "field", "poles"]);
    const stages = rawStages.map((s, idx) => {
        const zone = String(s?.highlight_zone || "core").toLowerCase();
        return {
            index: idx,
            step_title: cleanSpoken(s?.step_title || `Stage ${idx + 1}`).slice(0, 36),
            narration: cleanSpoken(s?.narration || s?.explanation || ""),
            highlight_zone: validZones.has(zone) ? zone : "core",
            focus_x: clamp(s?.focus_x ?? 0, -0.75, 0.75),
            focus_y: clamp(s?.focus_y ?? 0, -0.65, 0.65),
            speed: clamp(s?.speed ?? 1.0, 0.4, 2.2),
            intensity: clamp(s?.intensity ?? 0.85, 0.3, 1.4),
            labels: normalizeLabels(s?.labels, idx)
        };
    }).filter((s) => s.narration.length > 0);

    return {
        success: true,
        mode: "visualizer",
        model: payload?.model || model,
        blueprint: {
            title: cleanSpoken(parsed.title || userMessage).toUpperCase().slice(0, 48),
            subtitle: cleanSpoken(parsed.subtitle || "Holographic System Simulation").slice(0, 64),
            archetype,
            palette,
            summary: cleanSpoken(parsed.summary || stages[0]?.narration || ""),
            stages
        }
    };
}
