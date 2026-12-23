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
    "mechanical_cycle",
    "planetary_layers",
    "quantum_lattice",
    "circuit_architecture",
    "biological_organ",
    "optics_prism",
    "ecosystem_cycle"
]);

const DEFAULT_PALETTES = {
    vortex_gravity: { primary: "#ff8c24", secondary: "#7c3aed", accent: "#ffe39f" },
    orbital_system: { primary: "#38bdf8", secondary: "#6366f1", accent: "#fef08a" },
    layered_flow: { primary: "#00e5ff", secondary: "#10b981", accent: "#fde047" },
    wave_field: { primary: "#22d3ee", secondary: "#a855f7", accent: "#f0abfc" },
    network_graph: { primary: "#00e5ff", secondary: "#ec4899", accent: "#bae6fd" },
    helix_molecular: { primary: "#34d399", secondary: "#38bdf8", accent: "#fef08a" },
    cellular_membrane: { primary: "#10b981", secondary: "#06b6d4", accent: "#bbf7d0" },
    mechanical_cycle: { primary: "#f59e0b", secondary: "#38bdf8", accent: "#fef3c7" },
    planetary_layers: { primary: "#f97316", secondary: "#38bdf8", accent: "#fde047" },
    quantum_lattice: { primary: "#818cf8", secondary: "#22d3ee", accent: "#f0abfc" },
    circuit_architecture: { primary: "#00f5a0", secondary: "#00d9f5", accent: "#fef08a" },
    biological_organ: { primary: "#fb7185", secondary: "#38bdf8", accent: "#fecdd3" },
    optics_prism: { primary: "#38bdf8", secondary: "#f472b6", accent: "#fef08a" },
    ecosystem_cycle: { primary: "#34d399", secondary: "#38bdf8", accent: "#fbbf24" }
};

// Fast in-memory LRU cache for instant revisit of explained topics
const BLUEPRINT_CACHE_MAX = 32;
const blueprintCache = new Map();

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

export function normalizeVisualizerTopic(rawMessage) {
    return String(rawMessage || "")
        .trim()
        .replace(/^\/(viz|visualize|teach|explain|sim|simulate)\b[\s:,-]*/i, "")
        .trim();
}

/**
 * Determines if a user prompt is a conceptual explanation / visualization request
 * rather than a desktop automation or system command.
 */
export function shouldUseVisualizer(rawMessage) {
    const msg = String(rawMessage || "").trim();
    if (!msg || msg.length < 4) return false;

    // 1. Explicit slash commands or direct requests to open/use the teaching/visualizer UI
    if (/^\/(viz|visualize|teach|explain|sim|simulate)\b/i.test(msg)) {
        return true;
    }
    const explicitUiPattern = /\b(visualizer|holographic\s+(simulation|visualizer|mode|explanation)|teaching\s+(ui|mode|interface|view)|explain(ing|er)?\s+(ui|mode|interface|view)|visual\s+explanation|3d\s+simulation)\b/i;
    if (explicitUiPattern.test(msg)) {
        return true;
    }

    // 2. Ignore simple smalltalk, identity questions, time/date, or trivial arithmetic
    const nonConceptGuard = /^(who\s+are\s+you|what\s+are\s+you|what\s+is\s+your\s+name|what'?s\s+your\s+name|what\s+time\s+is\s+it|what\s+is\s+the\s+(time|date|day)|what\s+is\s+[\d\s+\-*/().^]+)\??$/i;
    if (nonConceptGuard.test(msg)) {
        return false;
    }

    // 3. Never intercept explicit desktop, app, file, browser, or screen-inspection tasks
    const desktopActionGuard = /\b(on\s+my\s+screen|on\s+screen|take\s+a?\s*screenshot|screenshot|sandbox|read\s+file|write\s+file|create\s+file|delete\s+file|list\s+files|cpu\s+usage|ram\s+usage|memory\s+usage|running\s+processes|notepad|calculator|calc\b|spotify|apple\s*music|steam|discord|whatsapp|vscode|vs\s*code|visual\s+studio|ms\s*paint|youtube|playlist|play\s+["']|search\s+(for|google|youtube|web)|go\s+to\s+http|navigate\s+to|https?:\/\/)\b/i;
    if (desktopActionGuard.test(msg)) {
        return false;
    }

    // Imperative desktop commands at the start of the prompt (e.g. "open chrome", "type hello", "click save")
    const imperativeDesktopGuard = /^(hey\s+strange[,!\s]+)?(please\s+|can\s+you\s+)?(open|close|launch|quit|exit|kill|type|click|double\s+click|right\s+click|press|scroll|drag|minimize|maximize|switch\s+to|focus|inspect|write\s+to|save\s+to|delete|remove|run)\b/i;
    if (imperativeDesktopGuard.test(msg)) {
        return false;
    }

    // 4. Broad conceptual teaching / explanation / visualization patterns
    const explainPattern = /\b(explain(\s+to\s+me)?|explanation\s+of|teach(\s+me)?|visualize|simulate|simulation\s+of|illustrate|demonstrate|diagram\s+of|walk\s+me\s+through|guide\s+me\s+through|break\s+down|help\s+me\s+understand|tell\s+me\s+about|show\s+me(\s+how)?|what\s+happens\s+(inside|during|when)|what\s+(is|are)\s+(a|an|the)?\s*[a-z]{3,}|how\s+(do|does|did|can|are|is)?\s*[^?!.]{2,}\b(work|works|function|functions|operate|operates|form|forms|happen|happens|travel|run|generate|produce|create|bend|split|replicate|transmit|convert|flow|process|store|pump|breathe|see|learn|train|compute|fly|erupt|orbit)|how\s+does\s+(a|an|the)\b|working\s+of\b|architecture\s+of\b|mechanism\s+of\b)\b/i;
    return explainPattern.test(msg);
}

export function inferArchetypeFromText(text) {
    const t = String(text || "").toLowerCase();
    if (/\b(black\s*holes?|singularit|accretion|galax|tornado|hurricane|vortex|whirlpool|quasar|wormhole|gravity\s+well)/.test(t)) {
        return "vortex_gravity";
    }
    if (/\b(earth|planet|volcano|tectonic|earthquake|mantle|crust|atmosphere|greenhouse|ozone|climate|star\s+layer|core\s+of|geolog)/.test(t)) {
        return "planetary_layers";
    }
    if (/\b(quantum|qubit|semiconductor|transistor|diode|p-n|superconductor|crystal|graphene|lattice|solid\s+state|band\s*gap)/.test(t)) {
        return "quantum_lattice";
    }
    if (/\b(cpu|gpu|processor|computer|ram\b|cache|memory\s+bus|motherboard|compiler|operating\s+system|alu\b|logic\s+gate|microprocessor|microchip)/.test(t)) {
        return "circuit_architecture";
    }
    if (/\b(heart|lung|breath|brain|kidney|liver|blood\s+pump|circulat|artery|vein|organ\b|nervous\s+system|respirat|digest)/.test(t)) {
        return "biological_organ";
    }
    if (/\b(prism|lens|eye\b|eyes\b|camera|telescope|microscope|fiber\s+optic|rainbow|laser|refract|diffract|mirror|optic|light\s+cone)/.test(t)) {
        return "optics_prism";
    }
    if (/\b(cycle|carbon\s+cycle|water\s+cycle|nitrogen|krebs|ecosystem|photosynthesis|econom|supply\s+and\s+demand|inflation|market|evolution|food\s+chain|lifecycle)/.test(t)) {
        return "ecosystem_cycle";
    }
    if (/\b(atom|electron|proton|neutron|solar\s+system|orbit|moon|satellite|bohr|fusion|fission|nucleus)/.test(t)) {
        return "orbital_system";
    }
    if (/\b(dna|rna|crispr|helix|gene|genetic|protein|molecule|molecular|polymer|enzyme|chemical\s+bond|amino)/.test(t)) {
        return "helix_molecular";
    }
    if (/\b(cell|virus|bacteri|immune|mitochondri|organelle|osmosis|membrane|antibod|vaccine|chloroplast|mrna)/.test(t)) {
        return "cellular_membrane";
    }
    if (/\b(wave|sound|light|photon|electromagnetic|radio|wi-?fi|5g|bluetooth|radar|frequency|acoustic|sonar|doppler)/.test(t)) {
        return "wave_field";
    }
    if (/\b(neural|network|ai\b|llm|transformer|synapse|internet|tcp|blockchain|bitcoin|algorithm|packet|routing|distributed|encrypt|cryptograph)/.test(t)) {
        return "network_graph";
    }
    if (/\b(motor|generator|gear|piston|engine|turbine|clock|hydraulic|dynamo|induction|rotary|crankshaft|magnet|alternator|brake)/.test(t)) {
        return "mechanical_cycle";
    }
    return "layered_flow";
}

function extractCleanTopicTitle(userMessage) {
    let s = normalizeVisualizerTopic(userMessage)
        .replace(/^(hey|hi|ok|okay)\s+(strange|jarvis)[,!\s]*/i, "")
        .replace(/^(can\s+you\s+|please\s+)?(open|launch|show|use|start)\s+(the\s+)?(holographic\s+)?(visualizer|teaching\s+ui|explaining\s+ui|explainer|simulation)(\s+(for|of|about))?\s+/i, "")
        .replace(/^(can\s+you\s+|please\s+)?(explain(\s+to\s+me)?|give\s+me\s+a\s+visual\s+explanation\s+of|visualize|simulate|illustrate|demonstrate|show\s+me(\s+how)?|teach(\s+me)?(\s+(about|how))?|tell\s+me\s+about|walk\s+me\s+through|guide\s+me\s+through|break\s+down|help\s+me\s+understand)\s+/i, "")
        .replace(/^(what\s+(is|are)\s+(a|an|the)?\s*|how\s+(do|does|did|can|are|is)\s+)/i, "")
        .replace(/\b(work|works|function|functions|operate|operates)\??$/i, "")
        .replace(/[?!.]+$/g, "")
        .trim();
    if (!s) s = "Holographic Simulation";
    return s.toUpperCase().slice(0, 44);
}

/**
 * Instant 0ms preview blueprint so the frontend morphs into Visualizer Mode IMMEDIATELY
 * while Ollama generates the tailored labels & narration in ~3–6 seconds.
 */
export function buildInstantPreview(userMessage) {
    const archetype = inferArchetypeFromText(userMessage);
    const palette = DEFAULT_PALETTES[archetype] || DEFAULT_PALETTES.layered_flow;
    return {
        title: extractCleanTopicTitle(userMessage),
        subtitle: "Calibrating holographic markings...",
        archetype,
        palette
    };
}

function normalizeHexColor(val, fallback) {
    if (typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
        return val.trim();
    }
    return fallback;
}

function cleanSpoken(str) {
    return String(str || "")
        .replace(/[*_`#>~|]/g, "")
        .replace(/([a-zA-Z0-9])\/([a-zA-Z0-9])/g, "$1 and $2")
        .replace(/[\\/]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

// Smart zone-aware label pin placement so Ollama doesn't waste tokens guessing coordinates
const ZONE_PIN_SLOTS = {
    core: [
        { x: 0.14, y: -0.06 },
        { x: -0.44, y: -0.34 },
        { x: 0.48, y: 0.34 }
    ],
    outer: [
        { x: -0.58, y: -0.24 },
        { x: 0.56, y: -0.28 },
        { x: -0.52, y: 0.38 }
    ],
    flow: [
        { x: -0.56, y: -0.18 },
        { x: 0.04, y: -0.32 },
        { x: 0.56, y: 0.18 }
    ],
    field: [
        { x: 0.52, y: -0.42 },
        { x: -0.54, y: 0.34 },
        { x: 0.46, y: 0.42 }
    ],
    poles: [
        { x: 0.06, y: -0.62 },
        { x: -0.06, y: 0.58 },
        { x: 0.48, y: -0.14 }
    ]
};

function normalizePins(rawPins, zone, stageIdx) {
    const slots = ZONE_PIN_SLOTS[zone] || ZONE_PIN_SLOTS.core;
    const list = Array.isArray(rawPins) ? rawPins.slice(0, 3) : [];
    const normalized = [];

    for (let i = 0; i < list.length; i++) {
        const raw = list[i];
        let text = "";
        let subtext = "";
        if (Array.isArray(raw)) {
            text = String(raw[0] || "");
            subtext = String(raw[1] || "");
        } else if (raw && typeof raw === "object") {
            text = String(raw.text || raw.label || raw.t || "");
            subtext = String(raw.subtext || raw.detail || raw.d || "");
        } else if (typeof raw === "string") {
            text = raw;
        }

        text = text.replace(/[\\/*_`#]/g, "").trim().slice(0, 30);
        if (!text) continue;

        const slot = slots[(i + stageIdx) % slots.length];
        normalized.push({
            text: text.toUpperCase(),
            subtext: cleanSpoken(subtext).slice(0, 42),
            x: slot.x,
            y: slot.y,
            highlight: i === 0
        });
    }

    if (normalized.length === 0) {
        const slot = slots[0];
        normalized.push({
            text: `STAGE ${stageIdx + 1}`,
            subtext: "Active system region",
            x: slot.x,
            y: slot.y,
            highlight: true
        });
    }
    return normalized;
}

// Ultra-compact prompt (~260 tokens out -> ~4-7 seconds total inference on qwen3.5:4b!)
const FAST_VISUALIZER_PROMPT = `Return ONLY valid JSON explaining the user's topic as a 3-stage 3D holographic visual lesson.
Schema (MUST have 3 items in "s"):
{"t":"SHORT TITLE","sub":"3-5 word tagline","arch":"ARCHETYPE","c":["#primary","#secondary","#accent"],"s":[{"h":"Stage 1","say":"1-2 crisp spoken sentences (16-24 words, plain English, no slashes).","z":"outer","p":[["LABEL A","2-4 word note"],["LABEL B","2-4 word note"]]},{"h":"Stage 2","say":"1-2 crisp spoken sentences.","z":"core","p":[["LABEL C","2-4 word note"],["LABEL D","2-4 word note"]]},{"h":"Stage 3","say":"1-2 crisp spoken sentences.","z":"flow","p":[["LABEL E","2-4 word note"],["LABEL F","2-4 word note"]]}]}

Pick the best arch from these 14:
vortex_gravity (black holes,galaxies,tornadoes,gravity wells)
orbital_system (atoms,solar system,orbits,satellites,fusion)
layered_flow (jet engines,rockets,turbines,batteries,fluid flow)
wave_field (sound,light,Wi-Fi,radio,EM waves,radar)
network_graph (neural nets,AI,internet,blockchain,synapses)
helix_molecular (DNA,RNA,CRISPR,proteins,chemistry)
cellular_membrane (cells,viruses,immune system,mitochondria)
mechanical_cycle (motors,generators,gears,engines,hydraulics)
planetary_layers (Earth core,volcanoes,tectonics,atmosphere,stars)
quantum_lattice (semiconductors,qubits,superconductors,crystals)
circuit_architecture (CPU,GPU,RAM,transistors,OS,computers)
biological_organ (heart,lungs,brain,kidneys,blood circulation)
optics_prism (prism,eye,lenses,cameras,telescopes,lasers,rainbows)
ecosystem_cycle (water/carbon cycle,photosynthesis,economics,evolution,cycles)

Zones "z": core, outer, flow, field, or poles. Always return all 3 stages in "s".`;

async function requestVisualizerJsonFromOllama(host, model, topicPrompt, temperature) {
    const response = await fetch(`${host}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model,
            think: false,
            format: "json",
            stream: false,
            keep_alive: "15m",
            options: {
                temperature,
                repeat_penalty: 1.1,
                num_predict: 900
            },
            messages: [
                { role: "system", content: FAST_VISUALIZER_PROMPT },
                { role: "user", content: topicPrompt }
            ]
        }),
        signal: AbortSignal.timeout(45000)
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => "");
        throw new Error(`Ollama visualizer generation failed (${response.status}): ${errText}`);
    }

    const payload = await response.json();
    const rawContent = String(payload?.message?.content || "")
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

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

    return { payload, parsed };
}

export async function generateVisualExplanation(userMessage) {
    const topicPrompt = normalizeVisualizerTopic(userMessage) || String(userMessage || "").trim();
    const cacheKey = topicPrompt.toLowerCase();
    if (blueprintCache.has(cacheKey)) {
        return { ...blueprintCache.get(cacheKey), cached: true };
    }

    const { host, model } = getOllamaRuntimeConfig();
    const started = Date.now();

    let payload;
    let parsed;
    let lastErr = null;
    for (const temp of [0.25, 0.1]) {
        try {
            const res = await requestVisualizerJsonFromOllama(host, model, topicPrompt, temp);
            payload = res.payload;
            parsed = res.parsed;
            const rawStagesCheck = Array.isArray(parsed?.s)
                ? parsed.s
                : Array.isArray(parsed?.stages)
                    ? parsed.stages
                    : [];
            if (rawStagesCheck.length > 0) {
                lastErr = null;
                break;
            }
            lastErr = new Error("Visualizer returned zero stages");
        } catch (err) {
            lastErr = err;
        }
    }
    if (lastErr) {
        throw lastErr;
    }

    const rawArch = String(parsed.arch || parsed.archetype || "").trim().toLowerCase();
    const archetype = VALID_ARCHETYPES.has(rawArch)
        ? rawArch
        : inferArchetypeFromText(`${userMessage} ${parsed.t || parsed.title || ""} ${parsed.sub || ""}`);

    const defPal = DEFAULT_PALETTES[archetype] || DEFAULT_PALETTES.layered_flow;
    const rawCols = Array.isArray(parsed.c) ? parsed.c : [];
    const palette = {
        primary: normalizeHexColor(rawCols[0] || parsed?.palette?.primary, defPal.primary),
        secondary: normalizeHexColor(rawCols[1] || parsed?.palette?.secondary, defPal.secondary),
        accent: normalizeHexColor(rawCols[2] || parsed?.palette?.accent, defPal.accent)
    };

    const rawStages = Array.isArray(parsed.s)
        ? parsed.s.slice(0, 4)
        : Array.isArray(parsed.stages)
            ? parsed.stages.slice(0, 4)
            : [];

    const validZones = new Set(["core", "outer", "flow", "field", "poles"]);
    const zoneFallbackOrder = ["outer", "core", "flow", "poles"];

    const stages = rawStages
        .map((st, idx) => {
            const zRaw = String(st?.z || st?.highlight_zone || "").toLowerCase();
            const zone = validZones.has(zRaw) ? zRaw : zoneFallbackOrder[idx % zoneFallbackOrder.length];
            const narration = cleanSpoken(st?.say || st?.narration || "");
            return {
                index: idx,
                step_title: cleanSpoken(st?.h || st?.step_title || `Stage ${idx + 1}`).slice(0, 34),
                narration,
                highlight_zone: zone,
                focus_x: 0,
                focus_y: 0,
                speed: idx === 1 ? 1.15 : 1.0,
                intensity: 0.9,
                labels: normalizePins(st?.p || st?.labels, zone, idx)
            };
        })
        .filter((s) => s.narration.length > 0);

    if (stages.length === 0) {
        throw new Error("Visualizer returned zero stages");
    }

    const result = {
        success: true,
        mode: "visualizer",
        model: payload?.model || model,
        generation_ms: Date.now() - started,
        blueprint: {
            title: cleanSpoken(parsed.t || parsed.title || extractCleanTopicTitle(userMessage)).toUpperCase().slice(0, 48),
            subtitle: cleanSpoken(parsed.sub || parsed.subtitle || "Holographic System Simulation").slice(0, 64),
            archetype,
            palette,
            summary: stages[0].narration,
            stages
        }
    };

    if (blueprintCache.size >= BLUEPRINT_CACHE_MAX) {
        const oldest = blueprintCache.keys().next().value;
        blueprintCache.delete(oldest);
    }
    blueprintCache.set(cacheKey, result);
    return result;
}
