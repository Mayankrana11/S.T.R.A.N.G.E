import { HolographicOrb } from "/orb.js";

const MODE_LABELS = {
    idle: "STANDBY // NEURAL LEARNING",
    listening: "VOICE CAPTURE // LISTENING",
    thinking: "REASONING // NEURAL SYNTHESIS",
    launching: "APP DEPLOYMENT // LAUNCHING",
    typing: "INPUT INJECTION // TYPING",
    clicking: "UI NAVIGATION // TARGET LOCK",
    vision: "OPTICAL SCAN // VISION GROUNDING",
    browsing: "WEB MATRIX // BROWSING",
    system: "DATA CORE // SYSTEM ACCESS",
    speaking: "VOCAL OUTPUT // SPEAKING",
    warning: "ATTENTION // CONFIRMATION"
};

// DOM Elements
const hudMain = document.getElementById("hud-main");
const canvas = document.getElementById("orb-canvas");
const backendBadge = document.getElementById("backend-badge");
const backendStatusText = document.getElementById("backend-status-text");
const llmModelName = document.getElementById("llm-model-name");
const visionModelName = document.getElementById("vision-model-name");
const orbStageMeta = document.getElementById("orb-stage-meta");
const orbReadout = document.getElementById("orb-readout");
const orbModePill = document.getElementById("orb-mode-pill");
const orbModeText = document.getElementById("orb-mode-text");
const orbActivityCaption = document.getElementById("orb-activity-caption");
const neuralMetricLeft = document.getElementById("neural-metric-left");
const neuralMetricRight = document.getElementById("neural-metric-right");
const stopSpeechBtn = document.getElementById("stop-speech-btn");

// Visualizer DOM Elements
const vizHeader = document.getElementById("viz-header");
const vizTitle = document.getElementById("viz-title");
const vizSubtitle = document.getElementById("viz-subtitle");
const vizArchetypeSelect = document.getElementById("viz-archetype-select");
const vizExitBtn = document.getElementById("viz-exit-btn");
const vizDock = document.getElementById("viz-dock");
const vizStagesBar = document.getElementById("viz-stages-bar");
const vizNarrationText = document.getElementById("viz-narration-text");
const vizPrevBtn = document.getElementById("viz-prev-btn");
const vizPlayPauseBtn = document.getElementById("viz-playpause-btn");
const vizNextBtn = document.getElementById("viz-next-btn");

const chatFeed = document.getElementById("chat-feed");
const clearFeedBtn = document.getElementById("clear-feed-btn");
const promptForm = document.getElementById("prompt-form");
const promptInput = document.getElementById("prompt-input");
const micBtn = document.getElementById("mic-btn");
const micSelectBtn = document.getElementById("mic-select-btn");
const micPopover = document.getElementById("mic-popover");
const micDeviceSelect = document.getElementById("mic-device-select");
const micRefreshBtn = document.getElementById("mic-refresh-btn");
const micTestBtn = document.getElementById("mic-test-btn");
const micMeterFill = document.getElementById("mic-meter-fill");
const micMeterStatus = document.getElementById("mic-meter-status");
const micStatusNote = document.getElementById("mic-status-note");
const micActiveFooter = document.getElementById("mic-active-footer");
const vizModeBtn = document.getElementById("viz-mode-btn");
const sendBtn = document.getElementById("send-btn");

const muteBtn = document.getElementById("mute-btn");
const muteLabel = document.getElementById("mute-label");
const iconSoundOn = document.getElementById("icon-sound-on");
const iconSoundOff = document.getElementById("icon-sound-off");
const ttsActiveFooter = document.getElementById("tts-active-footer");

const ttsProviderSelect = document.getElementById("tts-provider-select");
const ttsVoiceSelect = document.getElementById("tts-voice-select");
const ttsRateSelect = document.getElementById("tts-rate-select");
const ttsTestBtn = document.getElementById("tts-test-btn");
const ttsSaveBtn = document.getElementById("tts-save-btn");
const ttsStatusNote = document.getElementById("tts-status-note");

// Core State
const orb = new HolographicOrb(canvas);
orb.start();

// ResizeObserver keeps HiDPI canvas crisp whenever visualizer theater expands/collapses
if ("ResizeObserver" in window) {
    new ResizeObserver(() => orb.resize()).observe(canvas.parentElement);
} else {
    window.addEventListener("resize", () => orb.resize());
}

let isBusy = false;
let isListening = false;
let isSpeaking = false;
let voiceMuted = false;
let forceVisualizerMode = false;

const commandHistory = [];
let historyIdx = -1;

let ttsCatalog = { edge: [], windows: [] };
let ttsConfig = {
    enabled: true,
    provider: "edge",
    voice: "en-GB-RyanNeural",
    windowsVoice: "Microsoft David Desktop",
    rate: "+8%"
};

// Audio / Speech Handles
let activeAudio = null;
let activeAudioUrl = null;
let activeAudioCtx = null;
let speechAnimRaf = null;
let ackPlaybackPromise = Promise.resolve();

let speechRecognition = null;
let speechMediaStream = null;
let micAnimRaf = null;
let voiceSessionId = 0;
let speechPulseEnergy = 0.22;
let latestTranscript = "";

// Selected Microphone Input State (persisted in localStorage)
const MIC_STORAGE_KEY = "strange.selectedMicId";
const MIC_LABEL_STORAGE_KEY = "strange.selectedMicLabel";
let selectedMicId = localStorage.getItem(MIC_STORAGE_KEY) || "default";
let selectedMicLabel = localStorage.getItem(MIC_LABEL_STORAGE_KEY) || "System Default";
let availableMics = [];
let micTestStream = null;
let micTestAudioCtx = null;
let micTestRaf = null;

// Visualizer Session State
let activeBlueprint = null;
let activeStageIdx = 0;
let vizPaused = false;
let vizRunId = 0;
let stageAudioPrefetch = new Map(); // stageIndex -> Promise<Blob|null>

function isSimpleGreetingOrSmalltalk(text) {
    const cleaned = String(text || "").trim();
    return /^(hi|hello|hey|yo|sup|hola|namaste|greetings|good\s+(morning|afternoon|evening|night)|how\s+are\s+you(\s+doing)?|how'?s\s+it\s+going|what'?s\s+up|who\s+are\s+you|what\s+are\s+you|what\s+is\s+your\s+name|thanks|thank\s+you|thx|ok|okay|cool|nice|great|awesome|bye|goodbye)(\s+strange|\s+there)?[!?.~\s]*$/i.test(
        cleaned
    );
}

function setOrbState(mode, caption = "") {
    orb.setMode(mode);
    orbModePill.className = `mode-pill mode-${mode}`;
    orbModeText.textContent = MODE_LABELS[mode] || mode.toUpperCase();
    if (caption) {
        orbActivityCaption.textContent = caption;
    }

    if (mode === "idle") {
        neuralMetricLeft.textContent = "SYNAPTIC CORE // ONLINE";
        neuralMetricRight.textContent = "LEARNING LOOP: ACTIVE";
    } else if (mode === "listening") {
        neuralMetricLeft.textContent = "AUDIO ARRAY // ARMED";
        neuralMetricRight.textContent = "SPEECH CAPTURE: LIVE";
    } else if (mode === "thinking") {
        neuralMetricLeft.textContent = "CORTEX // INFERENCE";
        neuralMetricRight.textContent = "SYNAPSE LOAD: HIGH";
    } else if (mode === "launching") {
        neuralMetricLeft.textContent = "PROCESS BRIDGE // WIN32";
        neuralMetricRight.textContent = "DEPLOYING TARGET";
    } else if (mode === "typing") {
        neuralMetricLeft.textContent = "INPUT STREAM // KEYBOARD";
        neuralMetricRight.textContent = "INJECTING SEQUENCE";
    } else if (mode === "vision") {
        neuralMetricLeft.textContent = "OPTICAL GROUNDING // VLM";
        neuralMetricRight.textContent = "SCANNING VIEWPORT";
    } else if (mode === "speaking") {
        neuralMetricLeft.textContent = "VOCAL SYNTH // STREAMING";
        neuralMetricRight.textContent = "OUTPUT MODULATED";
    }
}

function formatModelLabel(modelName, parameterSize, quantizationLevel) {
    if (!modelName) return "—";
    const meta = [parameterSize, quantizationLevel].filter(Boolean).join(", ");
    return meta ? `${modelName} (${meta})` : modelName;
}

function formatTimingsInline(timings) {
    if (!timings || typeof timings !== "object") return "";
    const parts = [
        `uia:${timings.uia_lookup_ms ?? 0}ms`,
        `input:${timings.mouse_keyboard_execution_ms ?? 0}ms`,
        `shot:${timings.screenshot_capture_ms ?? 0}ms`,
        `vision:${timings.vision_inference_ms ?? 0}ms`,
        `verify:${timings.verification_ms ?? 0}ms`,
        `total:${timings.total_ms ?? 0}ms`
    ];
    return ` [${parts.join(", ")}]`;
}

function formatToolCallSummary(tool, defaultMainModel = null) {
    const res = tool.result;
    const inner = res?.result;
    const status = res?.success === false ? "FAIL" : "OK";
    const toolModel =
        tool.vision_model ||
        inner?.vision_model ||
        inner?.model ||
        tool.model ||
        defaultMainModel;
    const modelBadge = toolModel ? ` [MODEL: ${toolModel}]` : "";
    let detail = "";

    if (res?.success === false) {
        const stage = inner?.failed_stage ? ` [stage: ${inner.failed_stage}]` : "";
        detail = ` -> [${status}]${modelBadge}${stage} ${res.error || inner?.error || "Unknown error"}${formatTimingsInline(inner?.timings_ms)}`;
    } else if (inner) {
        if (inner.action === "execute_action_sequence") {
            const cpReason = inner.checkpoint?.primary_reason ? `, checkpoint:${inner.checkpoint.primary_reason}` : "";
            const calcDisp = inner.calculator_display ? `, display:"${inner.calculator_display}"` : "";
            detail = ` -> [${status}]${modelBadge} batched ${inner.total_executed}/${inner.total_requested} action(s) in "${inner.target_window?.title || inner.app_name || "Desktop"}"${calcDisp}${cpReason}${formatTimingsInline(inner.timings_ms)}`;
        } else if (inner.action === "desktop_click") {
            detail = ` -> [${status}]${modelBadge} ${inner.click_type} ${inner.button}-click "${inner.matched_label || inner.target}" at (${inner.x}, ${inner.y}) via ${inner.detection_method}${formatTimingsInline(inner.timings_ms)}`;
        } else if (inner.action === "desktop_type") {
            const calcDisp = inner.calculator_display ? ` [display: "${inner.calculator_display}"]` : "";
            detail = ` -> [${status}]${modelBadge} typed "${inner.text}"${inner.target ? ` into "${inner.target}"` : ""}${calcDisp}${formatTimingsInline(inner.timings_ms)}`;
        } else if (inner.action === "desktop_scroll") {
            detail = ` -> [${status}]${modelBadge} scrolled ${inner.direction} (${inner.amount})${formatTimingsInline(inner.timings_ms)}`;
        } else if (inner.action === "desktop_inspect") {
            const modeLabel = inner.vision_model ? "vision" : "uia+ocr";
            detail = ` -> [${status}]${modelBadge} inspected "${inner.window_title || inner.process_name || "Desktop"}" via ${modeLabel}${formatTimingsInline(inner.timings_ms)}`;
        } else if (inner.action === "open_application") {
            detail = ` -> [${status}]${modelBadge} opened ${inner.application_name || inner.application}`;
        } else if (inner.action === "close_application") {
            detail = ` -> [${status}]${modelBadge} closed ${inner.application_name || inner.application}`;
        } else {
            detail = ` -> [${status}]${modelBadge}`;
        }
    } else if (modelBadge) {
        detail = ` -> [${status}]${modelBadge}`;
    }

    return `${tool.name}${detail}`;
}

function scrollFeedToBottom() {
    requestAnimationFrame(() => {
        chatFeed.scrollTop = chatFeed.scrollHeight;
    });
}

function createTimestamp() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function appendUserMessage(text, source = "text") {
    const card = document.createElement("article");
    card.className = "msg-card user";

    const meta = document.createElement("div");
    meta.className = "msg-meta";
    meta.innerHTML = `
        <div class="msg-meta-left">
            <span class="msg-role">YOU</span>
            <span class="msg-badge ${source === "voice" ? "voice" : ""}">${source === "voice" ? "VOICE" : "TEXT"}</span>
        </div>
        <span>${createTimestamp()}</span>
    `;

    const body = document.createElement("div");
    body.className = "msg-body";
    body.textContent = text;

    card.append(meta, body);
    chatFeed.appendChild(card);
    scrollFeedToBottom();
    return card;
}

function createPendingAssistantCard(initialText = "Processing neural directive...") {
    const card = document.createElement("article");
    card.className = "msg-card assistant";

    const meta = document.createElement("div");
    meta.className = "msg-meta";
    meta.innerHTML = `
        <div class="msg-meta-left">
            <span class="msg-role">S.T.R.A.N.G.E.</span>
            <span class="msg-badge" data-role="model-badge">PROCESSING</span>
        </div>
        <div class="msg-meta-right">
            <span>${createTimestamp()}</span>
        </div>
    `;

    const body = document.createElement("div");
    body.className = "msg-body";
    body.textContent = initialText;

    const liveSteps = document.createElement("div");
    liveSteps.className = "live-steps";

    card.append(meta, body, liveSteps);
    chatFeed.appendChild(card);
    scrollFeedToBottom();

    return {
        card,
        body,
        liveSteps,
        modelBadge: meta.querySelector('[data-role="model-badge"]'),
        metaRight: meta.querySelector(".msg-meta-right")
    };
}

function appendLiveStep(liveStepsEl, label, state = "active") {
    const row = document.createElement("div");
    row.className = `live-step-row ${state}`;
    row.textContent = label;
    liveStepsEl.appendChild(row);
    scrollFeedToBottom();
    return row;
}

function finalizeAssistantCard(handles, data) {
    const toolVisionModel = data.tool_calls
        ?.map((t) => t.vision_model || t.result?.result?.vision_model)
        .find(Boolean);
    const verifiedModel = data.vision_model || toolVisionModel || data.model || "S.T.R.A.N.G.E";

    const answerText =
        data.answer ??
        data.response ??
        data.message ??
        (data.error ? `Error: ${data.error}` : JSON.stringify(data, null, 2));

    handles.modelBadge.textContent = `MODEL: ${verifiedModel}`;
    handles.body.textContent = answerText;
    handles.liveSteps.remove();

    if (data.success === false && !data.requires_clarification && !data.requires_confirmation) {
        handles.card.classList.add("error");
    }

    if (answerText) {
        const replayBtn = document.createElement("button");
        replayBtn.type = "button";
        replayBtn.className = "msg-replay-btn";
        replayBtn.textContent = "Speak";
        replayBtn.title = "Play voice output for this response";
        replayBtn.addEventListener("click", () => speakText(answerText));
        handles.metaRight.prepend(replayBtn);
    }

    if (Array.isArray(data.tool_calls) && data.tool_calls.length > 0) {
        const details = document.createElement("details");
        details.className = "tools-details";

        const summary = document.createElement("summary");
        summary.textContent = `Executed ${data.tool_calls.length} tool call${data.tool_calls.length === 1 ? "" : "s"} — view telemetry`;

        const list = document.createElement("div");
        list.className = "tools-list";

        for (const tool of data.tool_calls) {
            const entry = document.createElement("div");
            entry.className = "tool-entry";
            entry.textContent = formatToolCallSummary(tool, data.main_model || data.model);

            const inner = tool.result?.result;
            if (Array.isArray(inner?.results) && inner.results.length > 0) {
                for (const step of inner.results) {
                    const sub = document.createElement("div");
                    sub.className = "tool-substep";
                    const stepState = step.success ? "OK" : `FAIL: ${step.error}`;
                    const winTitle = step.target_window?.title ? ` [${step.target_window.title}]` : "";
                    sub.textContent = `[Action ${(step.step_index ?? 0) + 1}] ${step.action}${winTitle}: ${stepState} (${step.duration_ms ?? 0}ms)`;
                    entry.appendChild(sub);
                }
            }
            if (Array.isArray(inner?.steps_executed) && inner.steps_executed.length > 0) {
                for (const step of inner.steps_executed) {
                    const sub = document.createElement("div");
                    sub.className = "tool-substep";
                    sub.textContent = `[Step ${step.step}] ${step.action}: ${step.outcome}`;
                    entry.appendChild(sub);
                }
            }

            list.appendChild(entry);
        }

        details.append(summary, list);
        handles.card.appendChild(details);
    }

    scrollFeedToBottom();
    return answerText;
}

// ==========================================================
// FAST VOICE OUTPUT (TTS) + REAL-TIME ORB AUDIO REACTIVITY
// ==========================================================

function stopSpeaking(returnToIdle = true) {
    if (speechAnimRaf) {
        cancelAnimationFrame(speechAnimRaf);
        speechAnimRaf = null;
    }
    if (activeAudio) {
        try {
            activeAudio.pause();
            activeAudio.src = "";
        } catch {
            // ignore
        }
        activeAudio = null;
    }
    if (activeAudioUrl) {
        URL.revokeObjectURL(activeAudioUrl);
        activeAudioUrl = null;
    }
    if (activeAudioCtx) {
        activeAudioCtx.close().catch(() => {});
        activeAudioCtx = null;
    }
    if ("speechSynthesis" in window) {
        try {
            window.speechSynthesis.cancel();
        } catch {
            // ignore
        }
    }

    isSpeaking = false;
    orb.setAudioMetrics(0);
    stopSpeechBtn.classList.add("hidden");

    if (returnToIdle && !isBusy && !isListening && !orb.isVisualizerActive()) {
        setOrbState("idle", "Awaiting vocal or text command.");
    }
}

function speakWithBrowserFallback(text, { updateCaption = true } = {}) {
    return new Promise((resolve) => {
        if (!("speechSynthesis" in window)) return resolve();
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.08;
        utter.pitch = 1.0;

        isSpeaking = true;
        if (!orb.isVisualizerActive()) stopSpeechBtn.classList.remove("hidden");
        if (updateCaption && !orb.isVisualizerActive()) {
            setOrbState("speaking", text.slice(0, 96));
        }

        const tick = () => {
            if (!isSpeaking) return;
            const t = performance.now() / 1000;
            const level = 0.25 + 0.35 * Math.abs(Math.sin(t * 7.5)) * (0.6 + 0.4 * Math.sin(t * 3.1));
            orb.setAudioMetrics(level);
            speechAnimRaf = requestAnimationFrame(tick);
        };
        tick();

        const done = () => {
            stopSpeaking(!orb.isVisualizerActive());
            resolve();
        };
        utter.onend = done;
        utter.onerror = done;
        window.speechSynthesis.speak(utter);
    });
}

async function fetchSpeechBlob(text, overrideOptions = null) {
    const res = await fetch("/api/tts/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, ...(overrideOptions || {}) })
    });
    if (res.status === 204) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || contentType.includes("application/json")) {
        const json = await res.json().catch(() => ({}));
        if (json.browserFallback || json.fallback === "browser") {
            return { browserFallback: true, text: json.text || text };
        }
        return null;
    }
    return await res.blob();
}

function playAudioBlob(blob, captionText = "", { updateOrbMode = true, keepStateOnEnd = false } = {}) {
    return new Promise((resolve) => {
        if (!blob) return resolve();

        stopSpeaking(false);

        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        const audio = new Audio(url);
        activeAudio = audio;

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        let analyser = null;
        let freqData = null;

        if (AudioCtx) {
            try {
                const ctx = new AudioCtx();
                activeAudioCtx = ctx;
                const source = ctx.createMediaElementSource(audio);
                analyser = ctx.createAnalyser();
                analyser.fftSize = 128;
                analyser.smoothingTimeConstant = 0.72;
                source.connect(analyser);
                analyser.connect(ctx.destination);
                freqData = new Uint8Array(analyser.frequencyBinCount);
            } catch {
                analyser = null;
            }
        }

        isSpeaking = true;
        if (!orb.isVisualizerActive() && updateOrbMode) {
            stopSpeechBtn.classList.remove("hidden");
            const preview = captionText.replace(/\s+/g, " ").trim();
            setOrbState("speaking", preview.length > 90 ? `${preview.slice(0, 90)}...` : preview);
        }

        const updateAudioViz = () => {
            if (!isSpeaking || !activeAudio) return;
            if (analyser && freqData) {
                analyser.getByteFrequencyData(freqData);
                let sum = 0;
                for (let i = 0; i < freqData.length; i++) sum += freqData[i];
                const avg = sum / (freqData.length * 255);
                orb.setAudioMetrics(Math.min(1, avg * 2.2), freqData);
            } else {
                const t = performance.now() / 1000;
                orb.setAudioMetrics(0.3 + 0.3 * Math.abs(Math.sin(t * 8)));
            }
            speechAnimRaf = requestAnimationFrame(updateAudioViz);
        };

        const finish = () => {
            stopSpeaking(!keepStateOnEnd && !orb.isVisualizerActive());
            resolve();
        };

        audio.addEventListener("ended", finish, { once: true });
        audio.addEventListener("error", finish, { once: true });
        audio.play().then(updateAudioViz).catch(finish);
    });
}

async function speakText(text, overrideOptions = null) {
    if (!text || (voiceMuted && !overrideOptions?.force)) return;
    if (!ttsConfig.enabled && !overrideOptions?.force) return;

    try {
        const result = await fetchSpeechBlob(text, overrideOptions);
        if (!result) return;
        if (result.browserFallback) {
            await speakWithBrowserFallback(result.text || text);
            return;
        }
        await playAudioBlob(result, text, { updateOrbMode: true, keepStateOnEnd: false });
    } catch (err) {
        console.warn("Server TTS error, falling back to browser speech:", err);
        await speakWithBrowserFallback(text);
    }
}

/**
 * Plays an instant pre-cached JARVIS vocal acknowledgement ("Right away, sir.")
 * without stealing the orb's live thinking/tool state.
 */
function playInstantAcknowledgement(kind = "action") {
    if (voiceMuted || !ttsConfig.enabled) {
        ackPlaybackPromise = Promise.resolve();
        return ackPlaybackPromise;
    }

    ackPlaybackPromise = (async () => {
        try {
            const res = await fetch(`/api/tts/ack?kind=${encodeURIComponent(kind)}`);
            if (!res.ok || res.status === 204) return;
            const ct = res.headers.get("content-type") || "";
            if (ct.includes("application/json")) {
                const json = await res.json().catch(() => ({}));
                if (json.phrase) {
                    await speakWithBrowserFallback(json.phrase, { updateCaption: false });
                }
                return;
            }
            const blob = await res.blob();
            await playAudioBlob(blob, "", { updateOrbMode: false, keepStateOnEnd: true });
        } catch {
            // Non-fatal
        }
    })();

    return ackPlaybackPromise;
}

// ==========================================================
// GENERALIZED HOLOGRAPHIC VISUALIZER MODE & SYNCED NARRATION
// ==========================================================

function prefetchStageAudio(blueprint, index) {
    if (!blueprint?.stages?.[index] || voiceMuted || !ttsConfig.enabled) return;
    if (stageAudioPrefetch.has(index)) return;
    const narration = blueprint.stages[index].narration;
    if (!narration) return;
    stageAudioPrefetch.set(index, fetchSpeechBlob(narration).catch(() => null));
}

function renderStagePills(blueprint) {
    vizStagesBar.innerHTML = "";
    blueprint.stages.forEach((stage, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `viz-stage-pill${idx === activeStageIdx ? " active" : ""}`;
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(idx === activeStageIdx));
        btn.innerHTML = `<span class="viz-stage-num">0${idx + 1}</span><span>${stage.step_title}</span>`;
        btn.addEventListener("click", () => {
            vizPaused = false;
            orb.setVisualizerPaused(false);
            runVisualizerStage(idx);
        });
        vizStagesBar.appendChild(btn);
    });
}

function updateVisualizerControlsUI() {
    if (!activeBlueprint) return;
    const total = activeBlueprint.stages.length;
    vizPrevBtn.disabled = activeStageIdx <= 0;
    vizNextBtn.disabled = activeStageIdx >= total - 1;
    vizPlayPauseBtn.textContent = vizPaused ? "Resume" : isSpeaking ? "Pause" : "Replay Stage";

    [...vizStagesBar.children].forEach((el, idx) => {
        el.classList.toggle("active", idx === activeStageIdx);
        el.setAttribute("aria-selected", String(idx === activeStageIdx));
    });
}

async function runVisualizerStage(index) {
    if (!activeBlueprint || !activeBlueprint.stages[index]) return;

    const myRunId = ++vizRunId;
    activeStageIdx = index;
    const stage = activeBlueprint.stages[index];

    orb.setVisualizerStage(index);
    vizNarrationText.textContent = stage.narration;
    updateVisualizerControlsUI();

    // Pre-fetch next stage TTS while this stage narrates for gapless transitions
    prefetchStageAudio(activeBlueprint, index + 1);

    if (voiceMuted || !ttsConfig.enabled) {
        // Silent auto-advance reading mode (~6.5s per stage)
        updateVisualizerControlsUI();
        const start = performance.now();
        while (performance.now() - start < 6500) {
            await new Promise((r) => setTimeout(r, 150));
            if (vizRunId !== myRunId || !activeBlueprint) return;
            if (vizPaused) return;
        }
        if (vizRunId === myRunId && !vizPaused && activeBlueprint && index + 1 < activeBlueprint.stages.length) {
            runVisualizerStage(index + 1);
        }
        return;
    }

    let audioData = null;
    if (stageAudioPrefetch.has(index)) {
        audioData = await stageAudioPrefetch.get(index);
    } else {
        audioData = await fetchSpeechBlob(stage.narration).catch(() => null);
    }

    if (vizRunId !== myRunId || !activeBlueprint || vizPaused) return;

    if (audioData?.browserFallback) {
        await speakWithBrowserFallback(audioData.text || stage.narration, { updateCaption: false });
    } else if (audioData instanceof Blob) {
        await playAudioBlob(audioData, stage.narration, { updateOrbMode: false, keepStateOnEnd: true });
    } else {
        await speakWithBrowserFallback(stage.narration, { updateCaption: false });
    }

    if (vizRunId !== myRunId || !activeBlueprint || vizPaused) return;

    updateVisualizerControlsUI();

    // Smoothly auto-advance to next stage after a short breath
    if (index + 1 < activeBlueprint.stages.length) {
        await new Promise((r) => setTimeout(r, 450));
        if (vizRunId === myRunId && !vizPaused && activeBlueprint) {
            runVisualizerStage(index + 1);
        }
    }
}

function enterVisualizerPreview(preview) {
    if (!preview) return;
    const previewBlueprint = {
        title: preview.title,
        subtitle: preview.subtitle || "Calibrating holographic markings...",
        archetype: preview.archetype,
        palette: preview.palette,
        summary: "",
        stages: [
            {
                step_title: "Calibrating",
                narration: "Calibrating holographic simulation and analytical markings...",
                highlight_zone: "core",
                labels: []
            }
        ]
    };

    hudMain.classList.add("visualizer-active");
    orbStageMeta.classList.add("hidden");
    orbReadout.classList.add("hidden");
    vizHeader.classList.remove("hidden");
    vizDock.classList.remove("hidden");

    vizTitle.textContent = previewBlueprint.title;
    vizSubtitle.textContent = previewBlueprint.subtitle;
    if (vizArchetypeSelect) vizArchetypeSelect.value = previewBlueprint.archetype;
    vizStagesBar.innerHTML = `<span class="viz-stage-pill active"><span class="viz-stage-num">...</span><span>Generating stages</span></span>`;
    vizNarrationText.textContent = "Synthesizing holographic breakdown...";
    vizPrevBtn.disabled = true;
    vizNextBtn.disabled = true;

    orb.enterVisualizer(previewBlueprint);
    setTimeout(() => orb.resize(), 60);
    setTimeout(() => orb.resize(), 380);
}

function enterVisualizerMode(blueprint) {
    activeBlueprint = blueprint;
    activeStageIdx = 0;
    vizPaused = false;
    stageAudioPrefetch = new Map();

    hudMain.classList.add("visualizer-active");
    orbStageMeta.classList.add("hidden");
    orbReadout.classList.add("hidden");
    vizHeader.classList.remove("hidden");
    vizDock.classList.remove("hidden");

    vizTitle.textContent = blueprint.title;
    vizSubtitle.textContent = blueprint.subtitle;
    if (vizArchetypeSelect) vizArchetypeSelect.value = blueprint.archetype;
    renderStagePills(blueprint);

    orb.enterVisualizer(blueprint);
    setTimeout(() => orb.resize(), 60);
    setTimeout(() => orb.resize(), 380);

    // Pre-fetch stage 0 & 1 immediately
    prefetchStageAudio(blueprint, 0);
    prefetchStageAudio(blueprint, 1);

    // Wait briefly for any intro ack clip to finish before stage 0 narration starts
    ackPlaybackPromise.finally(() => {
        if (activeBlueprint === blueprint) {
            runVisualizerStage(0);
        }
    });
}

function exitVisualizerMode() {
    if (!activeBlueprint && !orb.isVisualizerActive()) return;
    vizRunId++;
    activeBlueprint = null;
    vizPaused = false;
    stageAudioPrefetch.clear();
    stopSpeaking(false);

    orb.exitVisualizer();
    hudMain.classList.remove("visualizer-active");
    vizHeader.classList.add("hidden");
    vizDock.classList.add("hidden");
    orbStageMeta.classList.remove("hidden");
    orbReadout.classList.remove("hidden");

    setTimeout(() => orb.resize(), 60);
    setTimeout(() => orb.resize(), 380);

    if (!isBusy && !isListening) {
        setOrbState("idle", "Returned to neural core.");
    }
}

function finalizeVisualizerFeedCard(handles, data) {
    const bp = data.blueprint;
    handles.modelBadge.textContent = `VISUALIZER · ${data.model || "HOLOGRAM"}`;
    handles.body.textContent = `${bp.title}\n${bp.summary}`;
    handles.liveSteps.remove();

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "msg-replay-btn";
    openBtn.textContent = "Visualize";
    openBtn.title = "Open this holographic simulation again";
    openBtn.addEventListener("click", () => enterVisualizerMode(bp));
    handles.metaRight.prepend(openBtn);

    const details = document.createElement("details");
    details.className = "tools-details";
    const summary = document.createElement("summary");
    summary.textContent = `${bp.stages.length} narrated holographic stages (${bp.archetype.replace(/_/g, " ")})`;
    const list = document.createElement("div");
    list.className = "tools-list";
    bp.stages.forEach((s, idx) => {
        const entry = document.createElement("div");
        entry.className = "tool-entry";
        entry.textContent = `0${idx + 1}. ${s.step_title} — ${s.narration}`;
        list.appendChild(entry);
    });
    details.append(summary, list);
    handles.card.appendChild(details);
    scrollFeedToBottom();
}

// ==========================================================
// CLICK-TO-TALK VOICE INPUT + MICROPHONE AUDIO REACTIVITY
// ==========================================================

// ==========================================================
// MICROPHONE SELECTION & LIVE INPUT TESTER
// ==========================================================

function formatShortMicLabel(label) {
    if (!label) return "System Default";
    const clean = label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();
    return clean.length > 34 ? `${clean.slice(0, 32)}...` : clean;
}

function updateMicFooterLabel() {
    if (!micActiveFooter) return;
    micActiveFooter.textContent = `Mic: ${formatShortMicLabel(selectedMicLabel)}`;
    micActiveFooter.title = selectedMicLabel || "System Default Microphone";
}

function stopMicTest() {
    if (micTestRaf) {
        cancelAnimationFrame(micTestRaf);
        micTestRaf = null;
    }
    if (micTestStream) {
        micTestStream.getTracks().forEach((t) => t.stop());
        micTestStream = null;
    }
    if (micTestAudioCtx) {
        micTestAudioCtx.close().catch(() => {});
        micTestAudioCtx = null;
    }
    if (micMeterFill) micMeterFill.style.width = "0%";
    if (micMeterStatus) micMeterStatus.textContent = "Idle";
    if (micTestBtn) micTestBtn.textContent = "Test Mic";
}

async function toggleMicTest() {
    if (micTestStream) {
        stopMicTest();
        return;
    }
    if (isListening) stopVoiceCapture(false);
    if (!navigator.mediaDevices?.getUserMedia) {
        if (micStatusNote) micStatusNote.textContent = "Browser media API unavailable.";
        return;
    }

    const constraints = selectedMicId && selectedMicId !== "default"
        ? { audio: { deviceId: { exact: selectedMicId } } }
        : { audio: true };

    try {
        if (micMeterStatus) micMeterStatus.textContent = "Opening...";
        micTestStream = await navigator.mediaDevices.getUserMedia(constraints);
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        micTestAudioCtx = new AudioCtx();
        const src = micTestAudioCtx.createMediaStreamSource(micTestStream);
        const analyser = micTestAudioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        if (micTestBtn) micTestBtn.textContent = "Stop Test";
        if (micStatusNote) micStatusNote.textContent = "Speak now to verify signal level.";

        const loop = () => {
            if (!micTestStream) return;
            analyser.getByteTimeDomainData(data);
            let peak = 0;
            for (let i = 0; i < data.length; i++) {
                const v = Math.abs(data[i] - 128) / 128;
                if (v > peak) peak = v;
            }
            const pct = Math.min(100, Math.round(peak * 240));
            if (micMeterFill) micMeterFill.style.width = `${pct}%`;
            if (micMeterStatus) {
                micMeterStatus.textContent = pct > 8 ? `Signal ${pct}%` : "Listening (quiet)";
            }
            micTestRaf = requestAnimationFrame(loop);
        };
        loop();
    } catch (err) {
        stopMicTest();
        if (micStatusNote) {
            micStatusNote.textContent = `Could not open mic: ${err.message || err.name}`;
        }
    }
}

async function syncWindowsDefaultMic(label) {
    if (!label || /^system default/i.test(label)) return null;
    try {
        const res = await fetch("/api/audio/mic", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: label })
        });
        const data = await res.json().catch(() => ({}));
        return data.success ? data : null;
    } catch {
        return null;
    }
}

async function refreshMicDevices(requestPermissionIfHidden = false) {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
        let devices = await navigator.mediaDevices.enumerateDevices();
        let inputs = devices.filter((d) => d.kind === "audioinput");

        // Request brief permission if labels are hidden so user sees real device names
        const labelsHidden = inputs.length === 0 || inputs.every((d) => !d.label);
        if (requestPermissionIfHidden && labelsHidden && navigator.mediaDevices.getUserMedia) {
            try {
                const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
                tmp.getTracks().forEach((t) => t.stop());
                devices = await navigator.mediaDevices.enumerateDevices();
                inputs = devices.filter((d) => d.kind === "audioinput");
            } catch (permErr) {
                if (micStatusNote) {
                    micStatusNote.textContent = `Allow microphone permission to list devices (${permErr.name}).`;
                }
            }
        }

        // Also fetch Windows Core Audio mic metadata (default/muted/volume)
        let winMics = [];
        try {
            const winRes = await fetch("/api/audio/mics");
            const winData = await winRes.json();
            if (Array.isArray(winData?.devices)) winMics = winData.devices;
        } catch {
            // optional enrichment
        }

        availableMics = inputs;
        if (!micDeviceSelect) return;
        micDeviceSelect.innerHTML = "";

        // Filter out Chromium's duplicate virtual "communications" alias if physical entries exist
        const filteredInputs = inputs.filter((d) => d.deviceId !== "communications");
        const listToRender = filteredInputs.length > 0 ? filteredInputs : inputs;

        const hasExplicitDefault = listToRender.some((d) => d.deviceId === "default");
        if (!hasExplicitDefault) {
            const defOpt = document.createElement("option");
            defOpt.value = "default";
            defOpt.textContent = "System Default Microphone";
            micDeviceSelect.appendChild(defOpt);
        }

        listToRender.forEach((dev, idx) => {
            const opt = document.createElement("option");
            opt.value = dev.deviceId || "default";
            const rawLabel = dev.label || (dev.deviceId === "default" ? "System Default Microphone" : `Microphone ${idx + 1}`);
            const cleanLower = rawLabel.replace(/^Default\s*-\s*/i, "").toLowerCase();
            const winMatch = winMics.find((w) => {
                const wn = (w.name || "").toLowerCase();
                return wn && (cleanLower.includes(wn) || wn.includes(cleanLower));
            });
            const statusSuffix = winMatch?.isMuted ? " [MUTED]" : "";
            opt.textContent = `${rawLabel}${statusSuffix}`;
            opt.dataset.rawLabel = rawLabel;
            micDeviceSelect.appendChild(opt);
        });

        // Keep saved selection if still connected; otherwise fall back to default
        const match = listToRender.find((d) => d.deviceId === selectedMicId)
            || (selectedMicLabel ? listToRender.find((d) => d.label && d.label === selectedMicLabel) : null);

        if (match) {
            selectedMicId = match.deviceId;
            selectedMicLabel = match.label || selectedMicLabel;
            micDeviceSelect.value = selectedMicId;
        } else {
            selectedMicId = "default";
            const defaultDev = listToRender.find((d) => d.deviceId === "default");
            selectedMicLabel = defaultDev?.label || "System Default";
            micDeviceSelect.value = "default";
        }

        localStorage.setItem(MIC_STORAGE_KEY, selectedMicId);
        localStorage.setItem(MIC_LABEL_STORAGE_KEY, selectedMicLabel);
        updateMicFooterLabel();
    } catch (err) {
        if (micStatusNote) {
            micStatusNote.textContent = `Could not enumerate mics: ${err.message}`;
        }
    }
}

function stopListeningOrbPulse() {
    if (micAnimRaf) {
        cancelAnimationFrame(micAnimRaf);
        micAnimRaf = null;
    }
    speechPulseEnergy = 0.22;
    orb.setAudioMetrics(0);
}

function stopSpeechMediaStream() {
    if (speechMediaStream) {
        speechMediaStream.getTracks().forEach((t) => t.stop());
        speechMediaStream = null;
    }
}

function startListeningOrbPulse() {
    stopListeningOrbPulse();
    const tick = () => {
        if (!isListening) return;
        const t = performance.now() / 1000;
        speechPulseEnergy = Math.max(0.22, speechPulseEnergy * 0.94);
        const wave = 0.65 + 0.35 * Math.sin(t * 7.2) * Math.cos(t * 3.1);
        orb.setAudioMetrics(Math.min(1, speechPulseEnergy * wave));
        micAnimRaf = requestAnimationFrame(tick);
    };
    tick();
}

function stopVoiceCapture(submitIfCaptured = false) {
    const captured = latestTranscript.trim();
    voiceSessionId++;
    isListening = false;
    micBtn.classList.remove("listening");
    micBtn.setAttribute("aria-pressed", "false");
    stopListeningOrbPulse();

    if (speechRecognition) {
        const rec = speechRecognition;
        speechRecognition = null;
        try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
            rec.onaudiostart = null;
            rec.onsoundstart = null;
            rec.onspeechstart = null;
            rec.onsoundend = null;
            rec.stop();
        } catch {
            // ignore
        }
    }
    stopSpeechMediaStream();

    if (submitIfCaptured && captured) {
        latestTranscript = "";
        promptInput.value = "";
        submitPrompt(captured, "voice");
    } else if (!isBusy && !isSpeaking && !orb.isVisualizerActive()) {
        setOrbState("idle", "Awaiting vocal or text command.");
    }
}

async function startVoiceCapture(retryWithoutTrack = false) {
    if (isBusy) return;

    if (isSpeaking) stopSpeaking(false);
    stopMicTest();
    micSelectBtn?.classList.remove("attention");

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
        setOrbState("warning", "Voice recognition requires Google Chrome or Microsoft Edge.");
        setTimeout(() => !isBusy && setOrbState("idle", "Awaiting vocal or text command."), 3500);
        return;
    }

    const sessionId = ++voiceSessionId;
    latestTranscript = "";
    isListening = true;
    speechPulseEnergy = 0.28;
    micBtn.classList.add("listening");
    micBtn.setAttribute("aria-pressed", "true");
    if (!orb.isVisualizerActive()) {
        setOrbState("listening", `Listening via ${formatShortMicLabel(selectedMicLabel)}...`);
    }
    startListeningOrbPulse();

    // Only acquire a MediaStreamTrack when a specific non-default mic is selected and not retrying
    let selectedTrack = null;
    const useSpecificTrack = !retryWithoutTrack && selectedMicId && selectedMicId !== "default";
    if (useSpecificTrack && navigator.mediaDevices?.getUserMedia) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { deviceId: { exact: selectedMicId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            });
            if (sessionId !== voiceSessionId || !isListening) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }
            speechMediaStream = stream;
            selectedTrack = stream.getAudioTracks()[0] || null;
        } catch (err) {
            if (sessionId !== voiceSessionId) return;
            if (err.name === "OverconstrainedError" || err.name === "NotFoundError") {
                selectedMicId = "default";
                selectedMicLabel = "System Default";
                localStorage.setItem(MIC_STORAGE_KEY, "default");
                localStorage.setItem(MIC_LABEL_STORAGE_KEY, "System Default");
                refreshMicDevices(false);
            } else if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
                stopVoiceCapture(false);
                setOrbState("warning", "Microphone permission denied. Please allow mic access for localhost.");
                return;
            }
        }
    }

    if (sessionId !== voiceSessionId || !isListening) {
        stopSpeechMediaStream();
        return;
    }

    const recognition = new SpeechRecognitionCtor();
    speechRecognition = recognition;
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onaudiostart = () => {
        if (sessionId !== voiceSessionId) return;
        speechPulseEnergy = 0.4;
    };

    recognition.onsoundstart = () => {
        if (sessionId !== voiceSessionId) return;
        speechPulseEnergy = 0.65;
    };

    recognition.onspeechstart = () => {
        if (sessionId !== voiceSessionId) return;
        speechPulseEnergy = 0.85;
    };

    recognition.onsoundend = () => {
        if (sessionId !== voiceSessionId) return;
        speechPulseEnergy = 0.25;
    };

    recognition.onresult = (event) => {
        if (sessionId !== voiceSessionId) return;
        speechPulseEnergy = 0.92;
        let interim = "";
        let finalText = "";
        for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) finalText += res[0].transcript;
            else interim += res[0].transcript;
        }
        const combined = (finalText || interim).trim();
        latestTranscript = combined;
        promptInput.value = combined;
        if (!orb.isVisualizerActive()) {
            orbActivityCaption.textContent = combined ? `"${combined}"` : "Listening...";
        }
    };

    recognition.onerror = (event) => {
        if (sessionId !== voiceSessionId) return;

        // If passing a MediaStreamTrack caused audio-capture contention, close the stream
        // and automatically retry once using the switched Windows default microphone.
        if (event.error === "audio-capture" && speechMediaStream && !retryWithoutTrack) {
            stopVoiceCapture(false);
            setTimeout(() => {
                if (!isBusy && !isListening) {
                    startVoiceCapture(true);
                }
            }, 140);
            return;
        }

        let msg;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
            msg = "Microphone permission denied. Please allow mic access for localhost.";
        } else if (event.error === "audio-capture") {
            msg = "Audio capture failed on this mic. Click the ^ button next to the mic to pick another microphone.";
            micSelectBtn?.classList.add("attention");
        } else if (event.error === "no-speech") {
            msg = "No speech detected. Click mic to try again.";
        } else if (event.error === "network") {
            msg = "Speech recognition service unreachable. Check internet connection.";
        } else {
            msg = `Voice input error: ${event.error}`;
        }
        stopVoiceCapture(false);
        if (!orb.isVisualizerActive()) {
            setOrbState("warning", msg);
            setTimeout(() => {
                if (!isBusy && !isListening && !isSpeaking && !orb.isVisualizerActive()) {
                    setOrbState("idle", "Awaiting vocal or text command.");
                }
            }, event.error === "audio-capture" ? 6500 : 3500);
        }
    };

    recognition.onend = () => {
        if (sessionId !== voiceSessionId) return;
        if (isListening) {
            stopVoiceCapture(Boolean(latestTranscript.trim()));
        }
    };

    try {
        if (selectedTrack && selectedTrack.readyState === "live") {
            try {
                // Modern Chromium (135+): pass the exact chosen microphone track directly
                recognition.start(selectedTrack);
            } catch {
                // Fallback for browsers that do not accept a MediaStreamTrack argument
                stopSpeechMediaStream();
                recognition.start();
            }
        } else {
            recognition.start();
        }
    } catch {
        stopVoiceCapture(false);
    }
}

// ==========================================================
// UNIFIED PROMPT DISPATCH (ACTION BACKEND OR VISUALIZER MODE)
// ==========================================================

async function handleVisualizerPrompt(message, pendingCard, preview = null) {
    playInstantAcknowledgement("visualizer");
    // Immediately morph orb into the live 3D simulation (<300ms!) while Ollama generates labels & narration
    if (preview) {
        enterVisualizerPreview(preview);
    } else {
        setOrbState("thinking", "Synthesizing holographic simulation blueprint...");
    }
    appendLiveStep(pendingCard.liveSteps, "> Projecting 3D hologram & calibrating callouts...", "active");

    try {
        const res = await fetch("/api/explain", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message })
        });
        const data = await res.json();
        if (!res.ok || !data.success || !data.blueprint) {
            throw new Error(data.error || "Visualizer blueprint generation failed");
        }

        finalizeVisualizerFeedCard(pendingCard, data);
        isBusy = false;
        sendBtn.disabled = false;
        enterVisualizerMode(data.blueprint);
    } catch (err) {
        // Fallback smoothly to normal backend chat if visualizer fails, while keeping a visible note
        exitVisualizerMode();
        const note = document.createElement("div");
        note.className = "viz-fallback-note";
        note.textContent = `Visualizer fallback (${err.message}) — switched to standard chat response.`;
        pendingCard.card.appendChild(note);
        await executeBackendStreamPrompt(message, pendingCard, { skipAck: true });
    }
}

async function executeBackendStreamPrompt(message, pending, { skipAck = false } = {}) {
    if (orb.isVisualizerActive()) {
        exitVisualizerMode();
    }

    // Play immediate JARVIS acknowledgement ("Right away, sir.") for non-greeting action prompts
    if (!skipAck && !isSimpleGreetingOrSmalltalk(message)) {
        playInstantAcknowledgement("action");
    }

    setOrbState("thinking", "Analyzing directive...");

    let finalData = null;

    try {
        const response = await fetch("/api/chat/stream", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message })
        });

        if (!response.ok || !response.body) {
            throw new Error(`Backend stream HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleSseBlock = (block) => {
            let eventName = "message";
            let dataLines = [];
            for (const line of block.split(/\r?\n/)) {
                if (line.startsWith("event:")) eventName = line.slice(6).trim();
                else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (!dataLines.length) return;

            let payload;
            try {
                payload = JSON.parse(dataLines.join("\n"));
            } catch {
                return;
            }

            if (eventName === "status") {
                const phase = payload.phase || "thinking";
                const label = payload.label || "Processing...";
                setOrbState(phase, label);
                pending.body.textContent = label;

                if (payload.type === "tool_start") {
                    appendLiveStep(pending.liveSteps, `> ${label} (${payload.tool})`, "active");
                } else if (payload.type === "tool_end") {
                    const statusTag = payload.success ? "OK" : "FAIL";
                    const ms = payload.timings_ms?.total_ms ? ` · ${payload.timings_ms.total_ms}ms` : "";
                    appendLiveStep(
                        pending.liveSteps,
                        `[${statusTag}] ${payload.tool}${ms}`,
                        payload.success ? "ok" : "fail"
                    );
                }
            } else if (eventName === "result") {
                finalData = payload;
            } else if (eventName === "error") {
                finalData = { success: false, error: payload.error || "Unknown backend error" };
            }
        };

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const blocks = buffer.split(/\r?\n\r?\n/);
            buffer = blocks.pop() || "";
            for (const block of blocks) {
                if (block.trim()) handleSseBlock(block);
            }
        }
        if (buffer.trim()) handleSseBlock(buffer);

        if (!finalData) {
            throw new Error("Stream ended without a final response from S.T.R.A.N.G.E.");
        }

        const answerText = finalizeAssistantCard(pending, finalData);

        if (finalData.requires_clarification || finalData.requires_confirmation) {
            setOrbState("warning", "Awaiting your clarification or confirmation.");
        } else if (finalData.success === false) {
            setOrbState("warning", "Action completed with warnings.");
        }

        isBusy = false;
        sendBtn.disabled = false;

        // Wait for the short "Right away, sir." ack clip to finish so completion voice never cuts it off
        await ackPlaybackPromise;

        const usedTools = Array.isArray(finalData.tool_calls) && finalData.tool_calls.length > 0;
        const needsUserAction = Boolean(finalData.requires_clarification || finalData.requires_confirmation);
        if (answerText && !voiceMuted && ttsConfig.enabled) {
            speakText(answerText, { compact: usedTools && !needsUserAction });
        } else if (!needsUserAction && finalData.success !== false) {
            setOrbState("idle", "Directive complete. Standing by.");
        }
    } catch (error) {
        finalizeAssistantCard(pending, {
            success: false,
            model: "OFFLINE",
            answer: `Could not reach S.T.R.A.N.G.E. backend.\nMake sure the backend server is running on port 3000.\n\nDetails: ${error.message}`
        });
        setOrbState("warning", "Backend connection error.");
        isBusy = false;
        sendBtn.disabled = false;
    }
}

async function submitPrompt(rawText, source = "text") {
    const message = String(rawText || "").trim();
    if (!message || isBusy) return;

    // Cancel any ongoing visualizer narration before starting a new request
    if (isSpeaking) stopSpeaking(false);

    commandHistory.unshift(message);
    if (commandHistory.length > 50) commandHistory.pop();
    historyIdx = -1;

    isBusy = true;
    sendBtn.disabled = true;
    promptInput.value = "";

    appendUserMessage(message, source);

    const forcedViz = forceVisualizerMode;
    if (forceVisualizerMode) {
        setForceVisualizerMode(false);
    }

    // Fast intent check: should this enter Holographic Visualizer Mode?
    let useVisualizer = false;
    let instantPreview = null;
    try {
        const intentRes = await fetch("/api/intent", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, forceVisualizer: forcedViz })
        });
        const intentData = await intentRes.json();
        useVisualizer = Boolean(intentData?.visualizer);
        instantPreview = intentData?.preview || null;
    } catch {
        useVisualizer = forcedViz;
    }

    if (useVisualizer) {
        const pending = createPendingAssistantCard("Projecting holographic simulation...");
        await handleVisualizerPrompt(message, pending, instantPreview);
    } else {
        const pending = createPendingAssistantCard("Processing neural directive...");
        await executeBackendStreamPrompt(message, pending);
    }
}

// ==========================================================
// BACKEND & TTS CONFIG SYNC
// ==========================================================

async function refreshBackendStatus() {
    try {
        const res = await fetch("/api/status");
        const data = await res.json();
        if (data.connected) {
            backendBadge.classList.remove("offline");
            backendStatusText.textContent = "BACKEND ONLINE";
            const info = data.ollama || {};
            llmModelName.textContent = formatModelLabel(info.model, info.parameter_size, info.quantization_level);
            visionModelName.textContent = formatModelLabel(info.vision_model, info.vision_parameter_size, info.vision_quantization_level);
        } else {
            backendBadge.classList.add("offline");
            backendStatusText.textContent = "BACKEND OFFLINE";
        }
    } catch {
        backendBadge.classList.add("offline");
        backendStatusText.textContent = "BACKEND OFFLINE";
    }
}

function populateVoiceDropdown(provider, selectedVoice) {
    ttsVoiceSelect.innerHTML = "";
    const list =
        provider === "windows"
            ? ttsCatalog.windows
            : provider === "edge"
                ? ttsCatalog.edge
                : [{ id: "browser-default", label: "System Browser Voice" }];

    for (const item of list) {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = item.label;
        if (item.id === selectedVoice) opt.selected = true;
        ttsVoiceSelect.appendChild(opt);
    }

    if (selectedVoice && !list.some((v) => v.id === selectedVoice) && provider !== "browser") {
        const customOpt = document.createElement("option");
        customOpt.value = selectedVoice;
        customOpt.textContent = `${selectedVoice} (Custom .env)`;
        customOpt.selected = true;
        ttsVoiceSelect.prepend(customOpt);
    }
}

function updateTtsFooterLabel() {
    const activeVoice = ttsConfig.provider === "windows" ? ttsConfig.windowsVoice : ttsConfig.voice;
    ttsActiveFooter.textContent = voiceMuted
        ? "Voice Output: Muted"
        : `Voice: ${activeVoice} (${ttsConfig.provider})`;
}

async function loadTtsConfig() {
    try {
        const res = await fetch("/api/tts/config");
        const data = await res.json();
        ttsCatalog = data.voices || ttsCatalog;
        ttsConfig = data.config || ttsConfig;

        ttsProviderSelect.value = ttsConfig.provider || "edge";
        const currentVoice = ttsConfig.provider === "windows" ? ttsConfig.windowsVoice : ttsConfig.voice;
        populateVoiceDropdown(ttsProviderSelect.value, currentVoice);

        if ([...ttsRateSelect.options].some((o) => o.value === ttsConfig.rate)) {
            ttsRateSelect.value = ttsConfig.rate;
        }
        updateTtsFooterLabel();
    } catch {
        ttsActiveFooter.textContent = "Voice: Browser Fallback";
    }
}

// ==========================================================
// EVENT LISTENERS
// ==========================================================

promptForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (isListening) {
        stopVoiceCapture(true);
        return;
    }
    submitPrompt(promptInput.value, "text");
});

promptInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" && commandHistory.length > 0) {
        e.preventDefault();
        historyIdx = Math.min(commandHistory.length - 1, historyIdx + 1);
        promptInput.value = commandHistory[historyIdx];
    } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (historyIdx <= 0) {
            historyIdx = -1;
            promptInput.value = "";
        } else {
            historyIdx--;
            promptInput.value = commandHistory[historyIdx];
        }
    }
});

function setForceVisualizerMode(enabled) {
    forceVisualizerMode = Boolean(enabled);
    if (vizModeBtn) {
        vizModeBtn.setAttribute("aria-pressed", String(forceVisualizerMode));
    }
    promptInput.placeholder = forceVisualizerMode
        ? "Teaching UI armed — enter any topic (e.g., neural networks, black holes)..."
        : "Type a command, ask to teach/explain a topic, or click the mic...";
}

if (vizModeBtn) {
    vizModeBtn.addEventListener("click", () => {
        setForceVisualizerMode(!forceVisualizerMode);
        promptInput.focus();
    });
}

if (micDeviceSelect) {
    micDeviceSelect.addEventListener("change", async () => {
        const chosenId = micDeviceSelect.value || "default";
        const chosenOpt = micDeviceSelect.selectedOptions?.[0];
        const chosenLabel = chosenOpt?.dataset?.rawLabel || chosenOpt?.textContent || "System Default";
        selectedMicId = chosenId;
        selectedMicLabel = chosenLabel;
        localStorage.setItem(MIC_STORAGE_KEY, selectedMicId);
        localStorage.setItem(MIC_LABEL_STORAGE_KEY, selectedMicLabel);
        micSelectBtn?.classList.remove("attention");
        updateMicFooterLabel();
        if (micStatusNote) {
            micStatusNote.textContent = `Switching to ${formatShortMicLabel(selectedMicLabel)}...`;
        }
        const switched = await syncWindowsDefaultMic(chosenLabel);
        if (micStatusNote) {
            micStatusNote.textContent = switched
                ? `Active mic: ${formatShortMicLabel(switched.name)} (unmuted & set)`
                : `Selected: ${formatShortMicLabel(selectedMicLabel)}`;
        }
        if (micTestStream) {
            stopMicTest();
            toggleMicTest();
        }
    });
}

if (micRefreshBtn) {
    micRefreshBtn.addEventListener("click", async () => {
        if (micStatusNote) micStatusNote.textContent = "Scanning microphones...";
        await refreshMicDevices(true);
        if (micStatusNote) {
            micStatusNote.textContent = `Found ${availableMics.length} audio input device(s).`;
        }
    });
}

if (micTestBtn) {
    micTestBtn.addEventListener("click", () => toggleMicTest());
}

if (micPopover) {
    micPopover.addEventListener("toggle", (e) => {
        if (e.newState === "open") {
            micSelectBtn?.classList.remove("attention");
            refreshMicDevices(true);
        } else {
            stopMicTest();
        }
    });
}

if (navigator.mediaDevices?.addEventListener) {
    navigator.mediaDevices.addEventListener("devicechange", () => {
        refreshMicDevices(false);
    });
}

micBtn.addEventListener("click", () => {
    if (isListening) {
        stopVoiceCapture(Boolean(latestTranscript.trim()));
    } else {
        startVoiceCapture();
    }
});

vizExitBtn.addEventListener("click", () => exitVisualizerMode());

if (vizArchetypeSelect) {
    vizArchetypeSelect.addEventListener("change", () => {
        if (!activeBlueprint) return;
        activeBlueprint.archetype = vizArchetypeSelect.value;
        orb.enterVisualizer(activeBlueprint);
        orb.setVisualizerStage(activeStageIdx);
    });
}

vizPrevBtn.addEventListener("click", () => {
    if (!activeBlueprint || activeStageIdx <= 0) return;
    vizPaused = false;
    orb.setVisualizerPaused(false);
    runVisualizerStage(activeStageIdx - 1);
});

vizNextBtn.addEventListener("click", () => {
    if (!activeBlueprint || activeStageIdx >= activeBlueprint.stages.length - 1) return;
    vizPaused = false;
    orb.setVisualizerPaused(false);
    runVisualizerStage(activeStageIdx + 1);
});

vizPlayPauseBtn.addEventListener("click", () => {
    if (!activeBlueprint) return;
    if (vizPaused) {
        vizPaused = false;
        orb.setVisualizerPaused(false);
        runVisualizerStage(activeStageIdx);
    } else if (isSpeaking) {
        vizPaused = true;
        vizRunId++;
        orb.setVisualizerPaused(true);
        stopSpeaking(false);
        updateVisualizerControlsUI();
    } else {
        runVisualizerStage(activeStageIdx);
    }
});

window.addEventListener("keydown", (e) => {
    if (e.altKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        micBtn.click();
    } else if (e.key === "Escape") {
        if (isListening) stopVoiceCapture(false);
        else if (orb.isVisualizerActive()) exitVisualizerMode();
        else if (isSpeaking) stopSpeaking(true);
    }
});

stopSpeechBtn.addEventListener("click", () => stopSpeaking(true));

muteBtn.addEventListener("click", () => {
    voiceMuted = !voiceMuted;
    muteBtn.setAttribute("aria-pressed", String(voiceMuted));
    muteLabel.textContent = voiceMuted ? "MUTED" : "VOICE ON";
    iconSoundOn.classList.toggle("hidden", voiceMuted);
    iconSoundOff.classList.toggle("hidden", !voiceMuted);
    if (voiceMuted && isSpeaking) stopSpeaking(!orb.isVisualizerActive());
    updateTtsFooterLabel();
});

clearFeedBtn.addEventListener("click", () => {
    chatFeed.innerHTML = "";
    appendSystemWelcome();
});

ttsProviderSelect.addEventListener("change", () => {
    const provider = ttsProviderSelect.value;
    const defaultVoice = provider === "windows" ? ttsConfig.windowsVoice : ttsConfig.voice;
    populateVoiceDropdown(provider, defaultVoice);
    ttsStatusNote.textContent = "";
});

ttsTestBtn.addEventListener("click", () => {
    const provider = ttsProviderSelect.value;
    const voice = ttsVoiceSelect.value;
    const rate = ttsRateSelect.value;
    ttsStatusNote.textContent = "Testing voice...";
    speakText("Right away, sir. Strange neural interface is ready for your command.", {
        provider,
        voice,
        rate,
        force: true
    }).then(() => {
        ttsStatusNote.textContent = `Previewed ${voice}`;
    });
});

ttsSaveBtn.addEventListener("click", async () => {
    const provider = ttsProviderSelect.value;
    const selectedVoice = ttsVoiceSelect.value;
    const rate = ttsRateSelect.value;
    const body = {
        provider,
        rate,
        ...(provider === "windows" ? { windowsVoice: selectedVoice } : { voice: selectedVoice })
    };

    try {
        const res = await fetch("/api/tts/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        if (data.success) {
            ttsConfig = data.config;
            updateTtsFooterLabel();
            ttsStatusNote.textContent = "Saved to frontend/.env";
        } else {
            ttsStatusNote.textContent = `Save failed: ${data.error}`;
        }
    } catch (err) {
        ttsStatusNote.textContent = `Save failed: ${err.message}`;
    }
});

function appendSystemWelcome() {
    const card = document.createElement("article");
    card.className = "msg-card assistant";
    card.innerHTML = `
        <div class="msg-meta">
            <div class="msg-meta-left">
                <span class="msg-role">S.T.R.A.N.G.E.</span>
                <span class="msg-badge">NEURAL INTERFACE ONLINE</span>
            </div>
            <span>${createTimestamp()}</span>
        </div>
        <div class="msg-body">Standing by, sir. Ask me to control apps, type, browse, or ask "teach me neural networks" / click TEACH UI to launch Holographic Visualizer Mode.</div>
    `;
    chatFeed.appendChild(card);
}

// Initialize
appendSystemWelcome();
refreshBackendStatus();
loadTtsConfig();
refreshMicDevices(false);
setInterval(refreshBackendStatus, 8000);
promptInput.focus();
