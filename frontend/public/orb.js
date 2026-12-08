import { HolographicVisualizer } from "/visualizer.js";

/**
 * S.T.R.A.N.G.E. Holographic Neural Orb Engine
 * High-FPS 3D-projected neural bubble with living synaptic learning,
 * real-time audio reactivity (mic + TTS), distinct backend-driven states,
 * and seamless morphing into the Generalized Holographic Visualizer.
 */

const MODE_PRESETS = {
    idle: {
        primary: [0, 224, 255],
        secondary: [48, 120, 255],
        accent: [120, 245, 255],
        rotSpeedY: 0.34,
        rotSpeedX: 0.11,
        pulseRate: 1.0,
        connectionRadius: 0.62,
        synapseSpawnRate: 0.12,
        ringSpeed: 0.45,
        turbulence: 0.04,
        scale: 1.0
    },
    listening: {
        primary: [0, 245, 175],
        secondary: [0, 210, 255],
        accent: [175, 255, 230],
        rotSpeedY: 0.55,
        rotSpeedX: 0.16,
        pulseRate: 1.8,
        connectionRadius: 0.68,
        synapseSpawnRate: 0.22,
        ringSpeed: 0.85,
        turbulence: 0.08,
        scale: 1.06
    },
    thinking: {
        primary: [98, 130, 255],
        secondary: [168, 85, 247],
        accent: [125, 211, 252],
        rotSpeedY: 1.25,
        rotSpeedX: 0.48,
        pulseRate: 3.1,
        connectionRadius: 0.76,
        synapseSpawnRate: 0.42,
        ringSpeed: 1.75,
        turbulence: 0.14,
        scale: 1.04
    },
    launching: {
        primary: [255, 174, 0],
        secondary: [255, 102, 24],
        accent: [255, 235, 150],
        rotSpeedY: 1.45,
        rotSpeedX: 0.32,
        pulseRate: 2.8,
        connectionRadius: 0.72,
        synapseSpawnRate: 0.35,
        ringSpeed: 2.1,
        turbulence: 0.12,
        scale: 1.1
    },
    typing: {
        primary: [0, 242, 255],
        secondary: [255, 46, 151],
        accent: [255, 160, 220],
        rotSpeedY: 0.95,
        rotSpeedX: 0.28,
        pulseRate: 3.4,
        connectionRadius: 0.74,
        synapseSpawnRate: 0.48,
        ringSpeed: 1.45,
        turbulence: 0.11,
        scale: 1.05
    },
    clicking: {
        primary: [0, 240, 255],
        secondary: [255, 209, 102],
        accent: [220, 252, 255],
        rotSpeedY: 0.72,
        rotSpeedX: 0.22,
        pulseRate: 2.3,
        connectionRadius: 0.68,
        synapseSpawnRate: 0.28,
        ringSpeed: 1.3,
        turbulence: 0.08,
        scale: 1.03
    },
    vision: {
        primary: [192, 132, 252],
        secondary: [56, 189, 248],
        accent: [245, 208, 254],
        rotSpeedY: 0.6,
        rotSpeedX: 0.18,
        pulseRate: 2.4,
        connectionRadius: 0.72,
        synapseSpawnRate: 0.32,
        ringSpeed: 1.15,
        turbulence: 0.09,
        scale: 1.06
    },
    browsing: {
        primary: [20, 241, 217],
        secondary: [14, 165, 233],
        accent: [186, 255, 248],
        rotSpeedY: 1.15,
        rotSpeedX: 0.18,
        pulseRate: 2.1,
        connectionRadius: 0.7,
        synapseSpawnRate: 0.28,
        ringSpeed: 1.5,
        turbulence: 0.07,
        scale: 1.04
    },
    system: {
        primary: [16, 215, 145],
        secondary: [56, 189, 248],
        accent: [167, 243, 208],
        rotSpeedY: 0.65,
        rotSpeedX: 0.2,
        pulseRate: 2.0,
        connectionRadius: 0.68,
        synapseSpawnRate: 0.26,
        ringSpeed: 1.1,
        turbulence: 0.06,
        scale: 1.02
    },
    speaking: {
        primary: [56, 232, 255],
        secondary: [99, 179, 255],
        accent: [224, 247, 255],
        rotSpeedY: 0.58,
        rotSpeedX: 0.16,
        pulseRate: 2.2,
        connectionRadius: 0.7,
        synapseSpawnRate: 0.3,
        ringSpeed: 0.95,
        turbulence: 0.07,
        scale: 1.07
    },
    warning: {
        primary: [255, 77, 109],
        secondary: [255, 159, 28],
        accent: [255, 214, 165],
        rotSpeedY: 0.9,
        rotSpeedX: 0.3,
        pulseRate: 2.8,
        connectionRadius: 0.66,
        synapseSpawnRate: 0.25,
        ringSpeed: 1.6,
        turbulence: 0.15,
        scale: 1.04
    }
};

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function lerpColor(cur, target, t) {
    cur[0] = lerp(cur[0], target[0], t);
    cur[1] = lerp(cur[1], target[1], t);
    cur[2] = lerp(cur[2], target[2], t);
}

function rgba(c, alpha) {
    return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export class HolographicOrb {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.mode = "idle";
        this.audioLevel = 0;
        this.smoothAudio = 0;
        this.frequencyBins = new Uint8Array(48);

        this.current = {
            primary: [...MODE_PRESETS.idle.primary],
            secondary: [...MODE_PRESETS.idle.secondary],
            accent: [...MODE_PRESETS.idle.accent],
            rotSpeedY: MODE_PRESETS.idle.rotSpeedY,
            rotSpeedX: MODE_PRESETS.idle.rotSpeedX,
            pulseRate: MODE_PRESETS.idle.pulseRate,
            connectionRadius: MODE_PRESETS.idle.connectionRadius,
            synapseSpawnRate: MODE_PRESETS.idle.synapseSpawnRate,
            ringSpeed: MODE_PRESETS.idle.ringSpeed,
            turbulence: MODE_PRESETS.idle.turbulence,
            scale: MODE_PRESETS.idle.scale
        };

        this.angleY = 0;
        this.angleX = 0.25;
        this.ringAngle1 = 0;
        this.ringAngle2 = 1.4;
        this.ringAngle3 = 3.1;
        this.time = 0;
        this.lastFrame = performance.now();

        this.neurons = [];
        this.learningEdges = []; // Dynamic growing/pruning neural links
        this.impulses = []; // Glowing light signals traveling between neurons
        this.shockwaves = []; // Expanding rings (launch / typing / click bursts)
        this.typeBurstTimer = 0;
        this.launchWaveTimer = 0;

        this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
        this.width = 480;
        this.height = 480;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.visualizer = new HolographicVisualizer();

        this._buildNeuralSphere();
        this.resize();
        this._rafId = null;
        this._running = false;
    }

    enterVisualizer(blueprint) {
        this.triggerBurst("launch");
        this.visualizer.load(blueprint);
    }

    setVisualizerStage(index) {
        this.visualizer.setStage(index);
        this.triggerBurst("pulse");
    }

    setVisualizerPaused(flag) {
        this.visualizer.setPaused(flag);
    }

    exitVisualizer() {
        this.visualizer.close();
        this.triggerBurst("pulse");
    }

    isVisualizerActive() {
        return this.visualizer.active;
    }

    _buildNeuralSphere() {
        const layers = [
            { count: 22, radius: 0.42, layer: 0 },
            { count: 44, radius: 0.72, layer: 1 },
            { count: 48, radius: 0.96, layer: 2 }
        ];

        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        let id = 0;

        for (const cfg of layers) {
            for (let i = 0; i < cfg.count; i++) {
                const y = 1 - (i / Math.max(1, cfg.count - 1)) * 2;
                const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
                const theta = goldenAngle * i + cfg.layer * 1.1;

                const bx = Math.cos(theta) * rAtY * cfg.radius;
                const by = y * cfg.radius;
                const bz = Math.sin(theta) * rAtY * cfg.radius;

                this.neurons.push({
                    id: id++,
                    layer: cfg.layer,
                    bx,
                    by,
                    bz,
                    x: bx,
                    y: by,
                    z: bz,
                    phase: Math.random() * Math.PI * 2,
                    freq: 0.7 + Math.random() * 1.4,
                    energy: Math.random() * 0.4,
                    size: cfg.layer === 0 ? 2.6 : cfg.layer === 1 ? 2.1 : 1.85,
                    neighbors: []
                });
            }
        }

        // Precompute nearby structural neighbor indices for organic synaptic formation
        for (let i = 0; i < this.neurons.length; i++) {
            const a = this.neurons[i];
            const dists = [];
            for (let j = 0; j < this.neurons.length; j++) {
                if (i === j) continue;
                const b = this.neurons[j];
                const dx = a.bx - b.bx;
                const dy = a.by - b.by;
                const dz = a.bz - b.bz;
                const d = Math.hypot(dx, dy, dz);
                if (d < 0.76) {
                    dists.push({ j, d });
                }
            }
            dists.sort((u, v) => u.d - v.d);
            a.neighbors = dists.slice(0, 5).map((item) => item.j);
        }

        // Seed initial learning connections
        for (let k = 0; k < 28; k++) {
            this._spawnLearningEdge();
        }
    }

    _spawnLearningEdge() {
        const idxA = Math.floor(Math.random() * this.neurons.length);
        const a = this.neurons[idxA];
        if (!a.neighbors.length) return;
        const idxB = a.neighbors[Math.floor(Math.random() * a.neighbors.length)];
        if (idxA === idxB) return;

        // Avoid duplicates
        const exists = this.learningEdges.some(
            (e) => (e.a === idxA && e.b === idxB) || (e.a === idxB && e.b === idxA)
        );
        if (exists) return;

        this.learningEdges.push({
            a: idxA,
            b: idxB,
            progress: 0, // 0 -> 1 growing connection
            life: 0,
            maxLife: 2.6 + Math.random() * 3.8,
            strength: 0.55 + Math.random() * 0.45
        });

        // Fire a bright learning impulse along the newly formed synapse
        this.impulses.push({
            a: idxA,
            b: idxB,
            t: 0,
            speed: 0.75 + Math.random() * 0.95,
            bright: 1.0
        });
    }

    _spawnImpulse() {
        if (this.learningEdges.length > 0 && Math.random() < 0.65) {
            const edge = this.learningEdges[Math.floor(Math.random() * this.learningEdges.length)];
            const reverse = Math.random() < 0.5;
            this.impulses.push({
                a: reverse ? edge.b : edge.a,
                b: reverse ? edge.a : edge.b,
                t: 0,
                speed: (0.9 + Math.random() * 1.1) * Math.min(2.2, this.current.pulseRate * 0.75),
                bright: 0.85 + Math.random() * 0.35
            });
            return;
        }

        const idxA = Math.floor(Math.random() * this.neurons.length);
        const a = this.neurons[idxA];
        if (!a.neighbors.length) return;
        const idxB = a.neighbors[Math.floor(Math.random() * a.neighbors.length)];
        this.impulses.push({
            a: idxA,
            b: idxB,
            t: 0,
            speed: 1.1 + Math.random() * 1.0,
            bright: 0.9
        });
    }

    triggerBurst(kind = "pulse") {
        this.shockwaves.push({
            radius: 0.25,
            alpha: 0.9,
            speed: kind === "launch" ? 1.55 : kind === "typing" ? 1.9 : 1.35,
            lineWidth: kind === "launch" ? 2.6 : 1.7,
            kind
        });

        // Excite a cluster of neurons
        const count = kind === "launch" ? 18 : 10;
        for (let i = 0; i < count; i++) {
            const n = this.neurons[Math.floor(Math.random() * this.neurons.length)];
            n.energy = 1.0;
            this._spawnImpulse();
        }
    }

    setMode(newMode) {
        const normalized = MODE_PRESETS[newMode] ? newMode : "idle";
        const changed = this.mode !== normalized;
        this.mode = normalized;
        if (changed) {
            if (normalized === "launching") this.triggerBurst("launch");
            else if (normalized === "typing") this.triggerBurst("typing");
            else if (normalized === "thinking" || normalized === "vision") this.triggerBurst("pulse");
        }
    }

    setAudioMetrics(level, bins = null) {
        this.audioLevel = Math.max(0, Math.min(1, Number(level) || 0));
        if (bins && bins.length) {
            const step = Math.max(1, Math.floor(bins.length / this.frequencyBins.length));
            for (let i = 0; i < this.frequencyBins.length; i++) {
                this.frequencyBins[i] = bins[Math.min(bins.length - 1, i * step)] || 0;
            }
        }
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        const size = Math.max(240, Math.min(rect.width || 420, rect.height || 420));
        this.width = rect.width || size;
        this.height = rect.height || size;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.round(this.width * this.dpr);
        this.canvas.height = Math.round(this.height * this.dpr);
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    start() {
        if (this._running) return;
        this._running = true;
        this.lastFrame = performance.now();
        const loop = (now) => {
            if (!this._running) return;
            const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
            this.lastFrame = now;
            this._update(dt);
            this._render();
            this._rafId = requestAnimationFrame(loop);
        };
        this._rafId = requestAnimationFrame(loop);
    }

    stop() {
        this._running = false;
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    _update(dt) {
        const target = MODE_PRESETS[this.mode] || MODE_PRESETS.idle;
        const blend = Math.min(1, dt * 4.5);

        lerpColor(this.current.primary, target.primary, blend);
        lerpColor(this.current.secondary, target.secondary, blend);
        lerpColor(this.current.accent, target.accent, blend);
        this.current.rotSpeedY = lerp(this.current.rotSpeedY, target.rotSpeedY, blend);
        this.current.rotSpeedX = lerp(this.current.rotSpeedX, target.rotSpeedX, blend);
        this.current.pulseRate = lerp(this.current.pulseRate, target.pulseRate, blend);
        this.current.connectionRadius = lerp(this.current.connectionRadius, target.connectionRadius, blend);
        this.current.synapseSpawnRate = lerp(this.current.synapseSpawnRate, target.synapseSpawnRate, blend);
        this.current.ringSpeed = lerp(this.current.ringSpeed, target.ringSpeed, blend);
        this.current.turbulence = lerp(this.current.turbulence, target.turbulence, blend);
        this.current.scale = lerp(this.current.scale, target.scale, blend);

        this.smoothAudio = lerp(this.smoothAudio, this.audioLevel, Math.min(1, dt * 14));

        const motionMult = this.reducedMotion ? 0.25 : 1.0;
        this.time += dt * motionMult;

        const audioBoost = (this.mode === "speaking" || this.mode === "listening") ? this.smoothAudio * 0.7 : 0;
        this.angleY += (this.current.rotSpeedY + audioBoost * 0.45) * dt * motionMult;
        this.angleX += Math.sin(this.time * 0.45) * this.current.rotSpeedX * dt * motionMult;
        this.ringAngle1 += this.current.ringSpeed * dt * motionMult;
        this.ringAngle2 -= this.current.ringSpeed * 0.72 * dt * motionMult;
        this.ringAngle3 += this.current.ringSpeed * 0.42 * dt * motionMult;

        // Mode-specific periodic pulses
        if (this.mode === "typing") {
            this.typeBurstTimer += dt;
            if (this.typeBurstTimer > 0.16) {
                this.typeBurstTimer = 0;
                const n = this.neurons[Math.floor(Math.random() * this.neurons.length)];
                n.energy = 1.0;
                this._spawnImpulse();
                if (Math.random() < 0.45) {
                    this.shockwaves.push({
                        radius: 0.35,
                        alpha: 0.55,
                        speed: 1.75,
                        lineWidth: 1.4,
                        kind: "typing"
                    });
                }
            }
        } else if (this.mode === "launching") {
            this.launchWaveTimer += dt;
            if (this.launchWaveTimer > 0.55) {
                this.launchWaveTimer = 0;
                this.triggerBurst("launch");
            }
        }

        // Update 3D neuron displacement & energy decay
        const turb = this.current.turbulence + this.smoothAudio * 0.14;
        for (const n of this.neurons) {
            const wave = Math.sin(this.time * n.freq * 1.4 + n.phase) * turb;
            const radial = 1 + wave + (n.layer === 2 ? this.smoothAudio * 0.12 : this.smoothAudio * 0.06);
            n.x = n.bx * radial;
            n.y = n.by * radial;
            n.z = n.bz * radial;
            n.energy = Math.max(0.08, n.energy - dt * 0.9);
        }

        // Constantly form & prune dynamic learning synapses
        const maxEdges = this.mode === "thinking" || this.mode === "typing" ? 68 : 42;
        if (this.learningEdges.length < maxEdges && Math.random() < this.current.synapseSpawnRate * 60 * dt) {
            this._spawnLearningEdge();
        }
        for (let i = this.learningEdges.length - 1; i >= 0; i--) {
            const e = this.learningEdges[i];
            e.life += dt;
            e.progress = Math.min(1, e.progress + dt * 1.8);
            if (e.life >= e.maxLife) {
                this.learningEdges.splice(i, 1);
            }
        }

        // Spawn traveling electrical synaptic impulses
        const targetImpulses = Math.round(14 * this.current.pulseRate + this.smoothAudio * 18);
        if (this.impulses.length < targetImpulses && Math.random() < 0.35 * this.current.pulseRate) {
            this._spawnImpulse();
        }
        for (let i = this.impulses.length - 1; i >= 0; i--) {
            const p = this.impulses[i];
            p.t += p.speed * dt;
            if (p.t >= 1) {
                // Transfer synaptic charge to destination neuron!
                const dest = this.neurons[p.b];
                if (dest) dest.energy = Math.min(1, dest.energy + 0.65);
                this.impulses.splice(i, 1);
            }
        }

        // Update expanding shockwaves
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const w = this.shockwaves[i];
            w.radius += w.speed * dt;
            w.alpha -= dt * 0.85;
            if (w.alpha <= 0) {
                this.shockwaves.splice(i, 1);
            }
        }

        // Update holographic visualizer morph & physics
        this.visualizer.update(dt);
    }

    _project(x, y, z, cx, cy, baseRadius) {
        // Rotate around Y then X
        const cosY = Math.cos(this.angleY);
        const sinY = Math.sin(this.angleY);
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;

        const cosX = Math.cos(this.angleX);
        const sinX = Math.sin(this.angleX);
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;

        const perspective = 3.2 / (3.2 - z2);
        return {
            sx: cx + x1 * baseRadius * perspective,
            sy: cy + y2 * baseRadius * perspective,
            z: z2,
            scale: perspective
        };
    }

    _render() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const cx = w / 2;
        const cy = h / 2;
        const audioScale = (this.mode === "speaking" || this.mode === "listening")
            ? 1 + this.smoothAudio * 0.14
            : 1 + Math.sin(this.time * 1.8) * 0.015;
        const baseRadius = Math.min(w, h) * 0.305 * this.current.scale * audioScale;

        ctx.clearRect(0, 0, w, h);

        const vizMorph = this.visualizer.morph;
        const orbAlpha = Math.max(0, 1 - vizMorph * 1.15);

        if (orbAlpha > 0.01) {
            ctx.save();
            ctx.globalAlpha = orbAlpha;
            if (vizMorph > 0.01) {
                const expand = 1 + vizMorph * 0.35;
                ctx.translate(cx, cy);
                ctx.scale(expand, expand);
                ctx.translate(-cx, -cy);
            }

            // 1. Deep Ambient Volumetric Halo
        const outerGlow = ctx.createRadialGradient(cx, cy, baseRadius * 0.15, cx, cy, baseRadius * 1.65);
        outerGlow.addColorStop(0, rgba(this.current.primary, 0.2 + this.smoothAudio * 0.18));
        outerGlow.addColorStop(0.45, rgba(this.current.secondary, 0.1 + this.smoothAudio * 0.1));
        outerGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius * 1.65, 0, Math.PI * 2);
        ctx.fill();

        // 2. Audio-Reactive Waveform Ring (Listening & Speaking modes)
        if ((this.mode === "listening" || this.mode === "speaking") && this.smoothAudio > 0.01) {
            this._drawAudioWaveformRing(ctx, cx, cy, baseRadius * 1.18);
        }

        // 3. Expanding Mode Shockwaves (Launching / Typing / Pulse)
        for (const sw of this.shockwaves) {
            ctx.save();
            ctx.strokeStyle = rgba(this.current.accent, sw.alpha * 0.8);
            ctx.lineWidth = sw.lineWidth;
            ctx.beginPath();
            ctx.arc(cx, cy, baseRadius * sw.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 4. Outer Holographic Gyroscope Rings
        this._drawGyroRings(ctx, cx, cy, baseRadius);

        // 5. Project all 3D neurons
        const projected = new Array(this.neurons.length);
        for (let i = 0; i < this.neurons.length; i++) {
            const n = this.neurons[i];
            projected[i] = this._project(n.x, n.y, n.z, cx, cy, baseRadius);
        }

        // 6. Inner Holographic Core Plasma Nucleus
        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * 0.56);
        coreGrad.addColorStop(0, rgba(this.current.accent, 0.42 + this.smoothAudio * 0.3));
        coreGrad.addColorStop(0.45, rgba(this.current.primary, 0.16 + this.smoothAudio * 0.12));
        coreGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius * 0.56, 0, Math.PI * 2);
        ctx.fill();

        // 7. Base Neural Mesh + Dynamic Learning Synapses
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        // Subtle structural web
        for (let i = 0; i < this.neurons.length; i++) {
            const n = this.neurons[i];
            const pa = projected[i];
            for (let k = 0; k < Math.min(2, n.neighbors.length); k++) {
                const j = n.neighbors[k];
                if (j <= i) continue;
                const pb = projected[j];
                const depthAlpha = ((pa.z + pb.z + 2) * 0.25) * 0.16;
                if (depthAlpha <= 0.02) continue;
                ctx.strokeStyle = rgba(this.current.secondary, depthAlpha);
                ctx.lineWidth = 0.75;
                ctx.beginPath();
                ctx.moveTo(pa.sx, pa.sy);
                ctx.lineTo(pb.sx, pb.sy);
                ctx.stroke();
            }
        }

        // Active Learning Synapses (visibly growing, strengthening, and fading)
        for (const edge of this.learningEdges) {
            const pa = projected[edge.a];
            const pb = projected[edge.b];
            const fadeOut = edge.life > edge.maxLife - 0.8 ? (edge.maxLife - edge.life) / 0.8 : 1;
            const depthBoost = Math.max(0.25, (pa.z + pb.z + 2.2) * 0.34);
            const alpha = Math.max(0, fadeOut * depthBoost * edge.strength * 0.55);

            const ex = lerp(pa.sx, pb.sx, edge.progress);
            const ey = lerp(pa.sy, pb.sy, edge.progress);

            ctx.strokeStyle = rgba(this.current.primary, alpha);
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(pa.sx, pa.sy);
            ctx.lineTo(ex, ey);
            ctx.stroke();
        }

        // Traveling Bioluminescent Neural Impulses
        for (const imp of this.impulses) {
            const pa = projected[imp.a];
            const pb = projected[imp.b];
            const px = lerp(pa.sx, pb.sx, imp.t);
            const py = lerp(pa.sy, pb.sy, imp.t);
            const tailT = Math.max(0, imp.t - 0.18);
            const tx = lerp(pa.sx, pb.sx, tailT);
            const ty = lerp(pa.sy, pb.sy, tailT);

            const grad = ctx.createLinearGradient(tx, ty, px, py);
            grad.addColorStop(0, rgba(this.current.primary, 0));
            grad.addColorStop(1, rgba(this.current.accent, 0.92 * imp.bright));
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(px, py);
            ctx.stroke();

            ctx.fillStyle = rgba(this.current.accent, 0.95);
            ctx.beginPath();
            ctx.arc(px, py, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // 8. Draw Neurons sorted back-to-front
        const order = this.neurons.map((_, idx) => idx).sort((a, b) => projected[a].z - projected[b].z);
        const scanY = this.mode === "vision" ? cy + Math.sin(this.time * 2.4) * baseRadius * 0.95 : null;

        for (const idx of order) {
            const n = this.neurons[idx];
            const p = projected[idx];
            const depthNorm = Math.max(0.15, Math.min(1, (p.z + 1.2) / 2.2));
            let boost = n.energy;

            if (scanY !== null) {
                const distToScan = Math.abs(p.sy - scanY);
                if (distToScan < 18) {
                    boost = Math.max(boost, 1 - distToScan / 18);
                }
            }

            const r = n.size * p.scale * (0.85 + boost * 0.55);
            const glowR = r * (2.6 + boost * 2.2);

            const nodeGrad = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, glowR);
            nodeGrad.addColorStop(0, rgba(this.current.accent, (0.55 + boost * 0.45) * depthNorm));
            nodeGrad.addColorStop(0.4, rgba(this.current.primary, (0.28 + boost * 0.35) * depthNorm));
            nodeGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

            ctx.fillStyle = nodeGrad;
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, glowR, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = rgba(this.current.accent, (0.65 + boost * 0.35) * depthNorm);
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // 9. Mode-Specific Holographic Overlays
        if (this.mode === "vision" && scanY !== null) {
            this._drawVisionScanner(ctx, cx, cy, baseRadius, scanY);
        } else if (this.mode === "clicking") {
            this._drawTargetReticle(ctx, cx, cy, baseRadius);
        } else if (this.mode === "typing") {
            this._drawTypingMatrixArcs(ctx, cx, cy, baseRadius);
        } else if (this.mode === "browsing") {
            this._drawMeridianGlobe(ctx, cx, cy, baseRadius);
        }

        ctx.restore();

        // 10. Fresnel Holographic Containment Bubble Shell
        const shellRadius = baseRadius * 1.07;
        const shellGrad = ctx.createRadialGradient(
            cx - shellRadius * 0.24,
            cy - shellRadius * 0.28,
            shellRadius * 0.15,
            cx,
            cy,
            shellRadius
        );
        shellGrad.addColorStop(0, "rgba(255, 255, 255, 0.03)");
        shellGrad.addColorStop(0.76, rgba(this.current.primary, 0.04));
        shellGrad.addColorStop(0.93, rgba(this.current.primary, 0.22 + this.smoothAudio * 0.2));
        shellGrad.addColorStop(1, rgba(this.current.accent, 0.42 + this.smoothAudio * 0.22));

        ctx.fillStyle = shellGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, shellRadius, 0, Math.PI * 2);
        ctx.fill();

        // Specular holographic rim highlight
        ctx.strokeStyle = rgba(this.current.accent, 0.35 + this.smoothAudio * 0.25);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cx, cy, shellRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
        }

        // 11. Render Generalized Holographic Simulation when morphed into Visualizer Mode
        if (vizMorph > 0.01) {
            this.visualizer.render(ctx, w, h, this.smoothAudio);
        }
    }

    _drawGyroRings(ctx, cx, cy, baseRadius) {
        const rings = [
            { r: baseRadius * 1.23, tilt: 0.36, rot: this.ringAngle1, segs: 3, width: 1.5, alpha: 0.42 },
            { r: baseRadius * 1.34, tilt: 0.56, rot: this.ringAngle2, segs: 4, width: 1.1, alpha: 0.28 },
            { r: baseRadius * 1.44, tilt: 0.22, rot: this.ringAngle3, segs: 6, width: 0.9, alpha: 0.18 }
        ];

        for (const ring of rings) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(ring.rot * 0.35);
            ctx.scale(1, Math.max(0.32, Math.cos(ring.tilt + Math.sin(this.time * 0.4) * 0.08)));

            const segArc = (Math.PI * 2) / ring.segs;
            ctx.strokeStyle = rgba(this.current.primary, ring.alpha + this.smoothAudio * 0.2);
            ctx.lineWidth = ring.width;
            for (let s = 0; s < ring.segs; s++) {
                const start = ring.rot + s * segArc;
                ctx.beginPath();
                ctx.arc(0, 0, ring.r, start, start + segArc * 0.64);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    _drawAudioWaveformRing(ctx, cx, cy, ringR) {
        const bars = this.frequencyBins.length;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < bars; i++) {
            const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
            const amp = (this.frequencyBins[i] / 255) || (this.smoothAudio * (0.5 + 0.5 * Math.sin(this.time * 10 + i)));
            const barLen = 4 + amp * 34;

            const x1 = cx + Math.cos(angle) * ringR;
            const y1 = cy + Math.sin(angle) * ringR;
            const x2 = cx + Math.cos(angle) * (ringR + barLen);
            const y2 = cy + Math.sin(angle) * (ringR + barLen);

            ctx.strokeStyle = rgba(this.current.accent, 0.35 + amp * 0.6);
            ctx.lineWidth = 2.1;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }
        ctx.restore();
    }

    _drawVisionScanner(ctx, cx, cy, baseRadius, scanY) {
        const dy = scanY - cy;
        const halfChord = Math.sqrt(Math.max(0, baseRadius * baseRadius * 1.12 - dy * dy));
        if (halfChord <= 2) return;

        const grad = ctx.createLinearGradient(cx - halfChord, scanY, cx + halfChord, scanY);
        grad.addColorStop(0, "rgba(192, 132, 252, 0)");
        grad.addColorStop(0.5, rgba(this.current.accent, 0.95));
        grad.addColorStop(1, "rgba(192, 132, 252, 0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx - halfChord, scanY);
        ctx.lineTo(cx + halfChord, scanY);
        ctx.stroke();
    }

    _drawTargetReticle(ctx, cx, cy, baseRadius) {
        const r = baseRadius * (1.16 + Math.sin(this.time * 6) * 0.03);
        ctx.strokeStyle = rgba(this.current.accent, 0.72);
        ctx.lineWidth = 1.8;
        for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2 + this.time * 0.9;
            ctx.beginPath();
            ctx.arc(cx, cy, r, a - 0.22, a + 0.22);
            ctx.stroke();
        }
    }

    _drawTypingMatrixArcs(ctx, cx, cy, baseRadius) {
        const ticks = 24;
        const r = baseRadius * 1.14;
        for (let i = 0; i < ticks; i++) {
            const a = (i / ticks) * Math.PI * 2 + this.time * 0.7;
            const pulse = Math.sin(this.time * 16 + i * 1.7) > 0.2 ? 1 : 0.22;
            const len = 6 + pulse * 9;
            ctx.strokeStyle = rgba(i % 2 === 0 ? this.current.primary : this.current.secondary, pulse * 0.85);
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            ctx.lineTo(cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len));
            ctx.stroke();
        }
    }

    _drawMeridianGlobe(ctx, cx, cy, baseRadius) {
        ctx.strokeStyle = rgba(this.current.primary, 0.28);
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
            const scaleX = Math.cos(this.time * 1.2 + (i * Math.PI) / 3);
            ctx.beginPath();
            ctx.ellipse(cx, cy, Math.max(2, Math.abs(scaleX) * baseRadius * 1.04), baseRadius * 1.04, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}
