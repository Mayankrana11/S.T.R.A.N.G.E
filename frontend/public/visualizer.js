/**
 * S.T.R.A.N.G.E. Generalized Holographic Simulation & Callout Renderer
 * Renders 8 procedural 3D holographic archetypes + synchronized Stark-HUD
 * callout markings and leader lines for any conceptual explanation.
 */

function hexToRgb(hex, fallback = [0, 229, 255]) {
    if (typeof hex !== "string") return [...fallback];
    const m = hex.trim().match(/^#?([0-9a-fA-F]{6})$/);
    if (!m) return [...fallback];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(c, a) {
    return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function easeOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3);
}

export class HolographicVisualizer {
    constructor() {
        this.blueprint = null;
        this.stageIndex = 0;
        this.time = 0;
        this.stageTime = 0;
        this.morph = 0; // 0 = orb, 1 = full visualizer
        this.active = false;
        this.paused = false;

        this.primary = [0, 229, 255];
        this.secondary = [124, 58, 237];
        this.accent = [255, 228, 158];

        this.smoothSpeed = 1.0;
        this.smoothIntensity = 0.85;
        this.smoothFocusX = 0;
        this.smoothFocusY = 0;

        // Pre-seeded deterministic particle pools
        this.vortexParticles = this._seedVortexParticles(190);
        this.flowParticles = this._seedFlowParticles(150);
        this.networkNodes = this._seedNetworkGraph();
        this.networkPackets = [];
        this.organelles = this._seedOrganelles(14);
    }

    _seedVortexParticles(count) {
        const list = [];
        for (let i = 0; i < count; i++) {
            const band = Math.random();
            list.push({
                angle: Math.random() * Math.PI * 2,
                radius: 0.34 + Math.pow(band, 0.72) * 0.86,
                speed: 0.55 + (1 - band) * 1.85,
                yOffset: (Math.random() - 0.5) * 0.09,
                size: 1.0 + Math.random() * 2.1,
                bright: 0.45 + Math.random() * 0.55
            });
        }
        return list;
    }

    _seedFlowParticles(count) {
        const list = [];
        for (let i = 0; i < count; i++) {
            list.push({
                u: Math.random(), // 0..1 across chamber
                lane: (Math.random() - 0.5) * 2, // -1..1 vertical offset
                speed: 0.22 + Math.random() * 0.32,
                size: 1.3 + Math.random() * 2.1,
                phase: Math.random() * Math.PI * 2
            });
        }
        return list;
    }

    _seedNetworkGraph() {
        const layerCounts = [4, 6, 6, 4];
        const nodes = [];
        const edges = [];
        let id = 0;
        const layerIds = [];

        for (let l = 0; l < layerCounts.length; l++) {
            const cnt = layerCounts[l];
            const ids = [];
            const x = -0.68 + (l / (layerCounts.length - 1)) * 1.36;
            for (let i = 0; i < cnt; i++) {
                const y = cnt === 1 ? 0 : -0.5 + (i / (cnt - 1)) * 1.0;
                nodes.push({
                    id,
                    layer: l,
                    x,
                    y: y + (l % 2 === 0 ? 0.03 : -0.03),
                    phase: Math.random() * Math.PI * 2,
                    energy: 0.2
                });
                ids.push(id++);
            }
            layerIds.push(ids);
        }

        for (let l = 0; l < layerIds.length - 1; l++) {
            for (const a of layerIds[l]) {
                for (const b of layerIds[l + 1]) {
                    if (Math.random() < 0.65) {
                        edges.push({ a, b, weight: 0.4 + Math.random() * 0.6 });
                    }
                }
            }
        }
        return { nodes, edges };
    }

    _seedOrganelles(count) {
        const list = [];
        for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
            const r = 0.28 + Math.random() * 0.42;
            list.push({
                angle: ang,
                radius: r,
                speed: (Math.random() < 0.5 ? 1 : -1) * (0.12 + Math.random() * 0.25),
                rx: 0.055 + Math.random() * 0.05,
                ry: 0.032 + Math.random() * 0.035,
                tilt: Math.random() * Math.PI
            });
        }
        return list;
    }

    load(blueprint) {
        this.blueprint = blueprint;
        this.stageIndex = 0;
        this.stageTime = 0;
        this.active = true;
        this.paused = false;
        this.primary = hexToRgb(blueprint?.palette?.primary, [0, 229, 255]);
        this.secondary = hexToRgb(blueprint?.palette?.secondary, [124, 58, 237]);
        this.accent = hexToRgb(blueprint?.palette?.accent, [255, 228, 158]);
    }

    setStage(index) {
        if (!this.blueprint?.stages?.length) return;
        const clamped = Math.max(0, Math.min(this.blueprint.stages.length - 1, index));
        if (clamped !== this.stageIndex || this.stageTime > 0.2) {
            this.stageIndex = clamped;
            this.stageTime = 0;
        }
    }

    setPaused(flag) {
        this.paused = Boolean(flag);
    }

    close() {
        this.active = false;
    }

    getCurrentStage() {
        return this.blueprint?.stages?.[this.stageIndex] || null;
    }

    update(dt) {
        const targetMorph = this.active ? 1 : 0;
        this.morph = lerp(this.morph, targetMorph, Math.min(1, dt * 3.8));
        if (!this.active && this.morph < 0.01) {
            this.morph = 0;
            this.blueprint = null;
            return;
        }

        const stage = this.getCurrentStage();
        const targetSpeed = stage?.speed ?? 1.0;
        const targetIntensity = stage?.intensity ?? 0.85;
        this.smoothSpeed = lerp(this.smoothSpeed, targetSpeed, Math.min(1, dt * 3.5));
        this.smoothIntensity = lerp(this.smoothIntensity, targetIntensity, Math.min(1, dt * 3.5));
        this.smoothFocusX = lerp(this.smoothFocusX, stage?.focus_x ?? 0, Math.min(1, dt * 3.2));
        this.smoothFocusY = lerp(this.smoothFocusY, stage?.focus_y ?? 0, Math.min(1, dt * 3.2));

        if (!this.paused) {
            this.time += dt * this.smoothSpeed;
            this.stageTime += dt;
        }
    }

    render(ctx, width, height, audioLevel = 0) {
        if (this.morph <= 0.01 || !this.blueprint) return;

        const alpha = easeOutCubic(this.morph);
        const cx = width * 0.5;
        const cy = height * 0.5;
        const scale = Math.min(width * 0.34, height * 0.36) * (0.82 + 0.18 * alpha);
        const stage = this.getCurrentStage();
        const zone = stage?.highlight_zone || "core";

        ctx.save();
        ctx.globalAlpha = alpha;

        // Ambient holographic stage glow
        const bgGlow = ctx.createRadialGradient(cx, cy, scale * 0.1, cx, cy, scale * 1.85);
        bgGlow.addColorStop(0, rgba(this.primary, 0.16 + audioLevel * 0.12));
        bgGlow.addColorStop(0.55, rgba(this.secondary, 0.08 + audioLevel * 0.06));
        bgGlow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = bgGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 1.85, 0, Math.PI * 2);
        ctx.fill();

        // Render chosen generalized procedural simulation archetype
        switch (this.blueprint.archetype) {
            case "vortex_gravity":
                this._renderVortexGravity(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "orbital_system":
                this._renderOrbitalSystem(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "layered_flow":
                this._renderLayeredFlow(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "wave_field":
                this._renderWaveField(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "network_graph":
                this._renderNetworkGraph(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "helix_molecular":
                this._renderHelixMolecular(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "cellular_membrane":
                this._renderCellularMembrane(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "mechanical_cycle":
                this._renderMechanicalCycle(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "planetary_layers":
                this._renderPlanetaryLayers(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "quantum_lattice":
                this._renderQuantumLattice(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "circuit_architecture":
                this._renderCircuitArchitecture(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "biological_organ":
                this._renderBiologicalOrgan(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "optics_prism":
                this._renderOpticsPrism(ctx, cx, cy, scale, zone, audioLevel);
                break;
            case "ecosystem_cycle":
                this._renderEcosystemCycle(ctx, cx, cy, scale, zone, audioLevel);
                break;
            default:
                this._renderOrbitalSystem(ctx, cx, cy, scale, zone, audioLevel);
                break;
        }

        // Animated Stark-HUD Callout Markings & Leader Lines for active stage
        if (stage?.labels?.length && alpha > 0.45) {
            this._renderCalloutLabels(ctx, width, height, cx, cy, scale, stage.labels, alpha);
        }

        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 1: VORTEX / GRAVITY (Black Holes, Galaxies, Tornadoes)
    // ----------------------------------------------------------
    _renderVortexGravity(ctx, cx, cy, scale, zone, audio) {
        const tilt = 0.34;
        const ehRadius = scale * (0.29 + audio * 0.02);

        // 1. Spacetime Curvature Funnel Grid
        ctx.save();
        const gridAlpha = zone === "field" ? 0.38 : 0.16;
        ctx.strokeStyle = rgba(this.secondary, gridAlpha);
        ctx.lineWidth = 1;
        for (let rIdx = 1; rIdx <= 6; rIdx++) {
            const frac = rIdx / 6;
            const r = scale * (0.36 + frac * 1.05);
            const drop = (1 - frac) * (1 - frac) * scale * 0.42;
            ctx.beginPath();
            ctx.ellipse(cx, cy + scale * 0.22 + drop, r, r * 0.28, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        // Radial warp spokes
        for (let s = 0; s < 12; s++) {
            const a = (s / 12) * Math.PI * 2 + this.time * 0.08;
            ctx.beginPath();
            for (let step = 0; step <= 10; step++) {
                const frac = step / 10;
                const r = scale * (0.32 + frac * 1.08);
                const drop = (1 - frac) * (1 - frac) * scale * 0.42;
                const px = cx + Math.cos(a) * r;
                const py = cy + scale * 0.22 + drop + Math.sin(a) * r * 0.28;
                if (step === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.stroke();
        }
        ctx.restore();

        // 2. Relativistic Polar Jets (Upper & Lower)
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const jetBoost = zone === "poles" ? 1.45 : 0.65;
        const jetLen = scale * (1.2 + audio * 0.25) * (zone === "poles" ? 1.12 : 0.9);
        for (const dir of [-1, 1]) {
            const grad = ctx.createLinearGradient(cx, cy, cx, cy + dir * jetLen);
            grad.addColorStop(0, rgba(this.accent, 0.72 * jetBoost));
            grad.addColorStop(0.35, rgba(this.secondary, 0.34 * jetBoost));
            grad.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(cx - ehRadius * 0.22, cy);
            ctx.lineTo(cx - ehRadius * 0.75, cy + dir * jetLen);
            ctx.lineTo(cx + ehRadius * 0.75, cy + dir * jetLen);
            ctx.lineTo(cx + ehRadius * 0.22, cy);
            ctx.closePath();
            ctx.fill();
        }

        // 3. Gravitational Lensing Halo (Bent Upper & Lower Light Arcs)
        const lensBoost = zone === "core" || zone === "field" ? 1.35 : 0.9;
        const lensGrad = ctx.createRadialGradient(cx, cy, ehRadius * 0.92, cx, cy, ehRadius * 1.9);
        lensGrad.addColorStop(0, "rgba(0,0,0,0)");
        lensGrad.addColorStop(0.14, rgba(this.accent, 0.85 * lensBoost));
        lensGrad.addColorStop(0.38, rgba(this.primary, 0.45 * lensBoost));
        lensGrad.addColorStop(0.75, rgba(this.secondary, 0.16 * lensBoost));
        lensGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lensGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, ehRadius * 1.9, 0, Math.PI * 2);
        ctx.fill();

        // 4. Back half of Swirling Accretion Disk
        const diskBoost = zone === "outer" || zone === "flow" ? 1.35 : 0.95;
        this._drawAccretionParticles(ctx, cx, cy, scale, tilt, false, diskBoost, audio);
        ctx.restore();

        // 5. Event Horizon Pitch-Black Void & Photon Ring
        ctx.save();
        const voidGrad = ctx.createRadialGradient(cx, cy, ehRadius * 0.2, cx, cy, ehRadius);
        voidGrad.addColorStop(0, "#000000");
        voidGrad.addColorStop(0.86, "#020308");
        voidGrad.addColorStop(1, rgba(this.primary, 0.45));
        ctx.fillStyle = voidGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, ehRadius, 0, Math.PI * 2);
        ctx.fill();

        // Razor-thin glowing photon sphere rim
        ctx.strokeStyle = rgba(this.accent, zone === "core" ? 0.98 : 0.78);
        ctx.lineWidth = zone === "core" ? 2.6 : 1.7;
        ctx.shadowColor = rgba(this.primary, 0.9);
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(cx, cy, ehRadius * 1.03, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 6. Front half of Swirling Accretion Disk (passes in front of Event Horizon!)
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        this._drawAccretionParticles(ctx, cx, cy, scale, tilt, true, diskBoost, audio);
        ctx.restore();
    }

    _drawAccretionParticles(ctx, cx, cy, scale, tilt, frontHalf, boost, audio) {
        for (const p of this.vortexParticles) {
            const ang = p.angle + this.time * p.speed;
            const sinA = Math.sin(ang);
            if (frontHalf ? sinA < 0 : sinA >= 0) continue;

            const cosA = Math.cos(ang);
            const r = p.radius * scale * (1 + audio * 0.04);
            const px = cx + cosA * r;
            const py = cy + sinA * r * tilt + p.yOffset * scale;

            // Relativistic Doppler beaming (left approaching side glows hotter)
            const doppler = 0.65 + 0.35 * (1 - cosA) * 0.5;
            const trailAng = ang - 0.16 * p.speed;
            const tx = cx + Math.cos(trailAng) * r;
            const ty = cy + Math.sin(trailAng) * r * tilt + p.yOffset * scale;

            const isInner = p.radius < 0.62;
            const col = isInner ? this.accent : this.primary;
            const alpha = Math.min(1, p.bright * doppler * 0.78 * boost);

            ctx.strokeStyle = rgba(col, alpha);
            ctx.lineWidth = p.size * (isInner ? 1.25 : 0.95);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(px, py);
            ctx.stroke();
        }
    }

    // ----------------------------------------------------------
    // ARCHETYPE 2: ORBITAL SYSTEM (Atoms, Solar System, Satellites)
    // ----------------------------------------------------------
    _renderOrbitalSystem(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const orbits = [
            { r: 0.54, tilt: 0.42, rot: -0.35, speed: 1.45, bodies: 2 },
            { r: 0.82, tilt: 0.38, rot: 0.48, speed: -0.95, bodies: 3 },
            { r: 1.08, tilt: 0.48, rot: 1.05, speed: 0.68, bodies: 2 },
            { r: 1.26, tilt: 0.3, rot: -0.82, speed: -0.45, bodies: 1 }
        ];

        // Orbit rings & orbiting bodies
        for (let oi = 0; oi < orbits.length; oi++) {
            const o = orbits[oi];
            const rx = o.r * scale;
            const ry = rx * o.tilt;
            const highlightOuter = zone === "outer" && oi >= 1;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(o.rot);
            ctx.strokeStyle = rgba(highlightOuter ? this.accent : this.primary, highlightOuter ? 0.55 : 0.25);
            ctx.lineWidth = highlightOuter ? 1.8 : 1.1;
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();

            for (let b = 0; b < o.bodies; b++) {
                const a = this.time * o.speed + (b * Math.PI * 2) / o.bodies + oi;
                const bx = Math.cos(a) * rx;
                const by = Math.sin(a) * ry;

                // Subtle gravitational/electromagnetic tether vector
                if (zone === "field" || zone === "flow") {
                    ctx.strokeStyle = rgba(this.secondary, 0.32);
                    ctx.lineWidth = 1;
                    ctx.setLineDash([4, 4]);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(bx, by);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                // Body glow + solid core
                const br = 5.5 + (oi === 1 ? 2 : 0) + audio * 2.5;
                const g = ctx.createRadialGradient(bx, by, 0, bx, by, br * 3.2);
                g.addColorStop(0, rgba(this.accent, 0.95));
                g.addColorStop(0.4, rgba(this.primary, 0.5));
                g.addColorStop(1, "rgba(0,0,0,0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(bx, by, br * 3.2, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = rgba(this.accent, 0.95);
                ctx.beginPath();
                ctx.arc(bx, by, br * 0.65, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        // Radiant Central Nucleus / Star
        const coreR = scale * (0.24 + audio * 0.04) * (zone === "core" ? 1.16 : 1.0);
        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.2);
        coreGrad.addColorStop(0, rgba(this.accent, 0.95));
        coreGrad.addColorStop(0.35, rgba(this.primary, 0.65));
        coreGrad.addColorStop(0.7, rgba(this.secondary, 0.25));
        coreGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Nucleus cluster particles
        for (let k = 0; k < 7; k++) {
            const ang = (k / 7) * Math.PI * 2 + this.time * 0.8;
            const d = k === 0 ? 0 : coreR * 0.36;
            const nx = cx + Math.cos(ang) * d;
            const ny = cy + Math.sin(ang) * d;
            ctx.fillStyle = rgba(k % 2 === 0 ? this.accent : this.secondary, 0.9);
            ctx.beginPath();
            ctx.arc(nx, ny, coreR * 0.26, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 3: LAYERED FLOW (Jet Engines, Photosynthesis, Circulation)
    // ----------------------------------------------------------
    _renderLayeredFlow(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const halfW = scale * 1.32;
        const leftX = cx - halfW;
        const rightX = cx + halfW;

        // Holographic Venturi / Multi-Stage Conduit Outline
        const profile = (u) => {
            // 0..1 -> normalized half-height (pinches smoothly in center chamber)
            const pinch = 0.52 - 0.22 * Math.sin(u * Math.PI);
            return pinch * scale;
        };

        ctx.strokeStyle = rgba(this.primary, 0.42);
        ctx.lineWidth = 1.6;
        for (const sign of [-1, 1]) {
            ctx.beginPath();
            for (let s = 0; s <= 40; s++) {
                const u = s / 40;
                const px = lerp(leftX, rightX, u);
                const py = cy + sign * profile(u);
                if (s === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.stroke();
        }

        // 3 Stage Vertical Cross-Section Rings (Intake / Core Reaction / Exhaust)
        const stageRings = [0.16, 0.5, 0.84];
        for (let i = 0; i < stageRings.length; i++) {
            const u = stageRings[i];
            const rx = scale * 0.12;
            const ry = profile(u);
            const px = lerp(leftX, rightX, u);
            const isHighlighted = (zone === "core" && i === 1) || (zone === "outer" && i !== 1) || zone === "flow";
            ctx.strokeStyle = rgba(isHighlighted ? this.accent : this.secondary, isHighlighted ? 0.65 : 0.28);
            ctx.lineWidth = isHighlighted ? 2 : 1.1;
            ctx.beginPath();
            ctx.ellipse(px, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Central Transformation Core Glow
        const coreGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, scale * 0.55);
        coreGlow.addColorStop(0, rgba(this.accent, 0.5 + audio * 0.25));
        coreGlow.addColorStop(0.5, rgba(this.primary, 0.22));
        coreGlow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 0.55, 0, Math.PI * 2);
        ctx.fill();

        // Streaming Flow Particles transforming across the conduit
        for (const p of this.flowParticles) {
            const u = (p.u + this.time * p.speed) % 1;
            const px = lerp(leftX, rightX, u);
            const maxH = profile(u) * 0.84;
            const swirl = Math.sin(this.time * 3.5 + p.phase + u * 8) * 0.14;
            const py = cy + (p.lane * 0.85 + swirl) * maxH;

            const prevU = Math.max(0, u - 0.045);
            const prevX = lerp(leftX, rightX, prevU);
            const prevY = cy + (p.lane * 0.85 + swirl) * profile(prevU) * 0.84;

            const col = u < 0.35 ? this.secondary : u < 0.68 ? this.accent : this.primary;
            ctx.strokeStyle = rgba(col, 0.72);
            ctx.lineWidth = p.size;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(prevX, prevY);
            ctx.lineTo(px, py);
            ctx.stroke();
        }
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 4: WAVE FIELD (Sound, Light/EM, Wi-Fi, Quantum)
    // ----------------------------------------------------------
    _renderWaveField(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const halfW = scale * 1.35;
        const amp = scale * (0.42 + audio * 0.12) * (zone === "field" ? 1.18 : 1.0);

        // Central propagation axis
        ctx.strokeStyle = rgba(this.primary, 0.28);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, cy);
        ctx.lineTo(cx + halfW, cy);
        ctx.stroke();

        // Orthogonal Dual Waves (Vertical E-field + Tilted B-field)
        const steps = 64;
        const drawWave = (color, verticalScale, horizShift, phaseOffset, drawStems) => {
            ctx.strokeStyle = rgba(color, 0.88);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                const xBase = lerp(cx - halfW, cx + halfW, u);
                const envelope = Math.sin(u * Math.PI);
                const val = Math.sin(u * Math.PI * 5 - this.time * 3.4 + phaseOffset) * amp * (0.35 + 0.65 * envelope);
                const px = xBase + val * horizShift;
                const py = cy - val * verticalScale;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);

                if (drawStems && i % 4 === 0) {
                    ctx.save();
                    ctx.strokeStyle = rgba(color, 0.28);
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(xBase, cy);
                    ctx.lineTo(px, py);
                    ctx.stroke();
                    ctx.restore();
                    ctx.beginPath();
                    ctx.moveTo(px, py);
                }
            }
            ctx.stroke();
        };

        drawWave(this.primary, 1.0, 0.0, 0, true);
        drawWave(this.secondary, 0.36, 0.32, Math.PI * 0.25, true);

        // Radiating Wavefront Ripples from Core
        for (let r = 0; r < 4; r++) {
            const prog = (this.time * 0.45 + r * 0.25) % 1;
            const rad = prog * scale * 1.25;
            ctx.strokeStyle = rgba(this.accent, (1 - prog) * 0.42);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 5: NETWORK GRAPH (Neural Nets, Internet, Blockchain, CPUs)
    // ----------------------------------------------------------
    _renderNetworkGraph(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const { nodes, edges } = this.networkNodes;
        const sx = scale * 1.45;
        const sy = scale * 1.15;

        // Spawn traveling packets along edges
        if (!this.paused && this.networkPackets.length < 28 && Math.random() < 0.35) {
            const edge = edges[Math.floor(Math.random() * edges.length)];
            if (edge) {
                this.networkPackets.push({ edge, t: 0, speed: 0.7 + Math.random() * 0.9 });
            }
        }

        // Draw edges
        for (const e of edges) {
            const a = nodes[e.a];
            const b = nodes[e.b];
            const ax = cx + a.x * sx;
            const ay = cy + a.y * sy;
            const bx = cx + b.x * sx;
            const by = cy + b.y * sy;
            ctx.strokeStyle = rgba(this.primary, 0.14 + e.weight * 0.16);
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
        }

        // Update & draw signal packets
        for (let i = this.networkPackets.length - 1; i >= 0; i--) {
            const pkt = this.networkPackets[i];
            if (!this.paused) pkt.t += 0.018 * pkt.speed * this.smoothSpeed;
            if (pkt.t >= 1) {
                nodes[pkt.edge.b].energy = 1.0;
                this.networkPackets.splice(i, 1);
                continue;
            }
            const a = nodes[pkt.edge.a];
            const b = nodes[pkt.edge.b];
            const px = cx + lerp(a.x, b.x, pkt.t) * sx;
            const py = cy + lerp(a.y, b.y, pkt.t) * sy;

            ctx.fillStyle = rgba(this.accent, 0.95);
            ctx.beginPath();
            ctx.arc(px, py, 3.2 + audio * 2, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw layered nodes
        for (const n of nodes) {
            if (!this.paused) n.energy = Math.max(0.2, n.energy - 0.02);
            const nx = cx + n.x * sx;
            const ny = cy + n.y * sy + Math.sin(this.time * 1.4 + n.phase) * 4;
            const layerHighlight =
                (zone === "core" && (n.layer === 1 || n.layer === 2)) ||
                (zone === "outer" && (n.layer === 0 || n.layer === 3));
            const glowR = (14 + n.energy * 14 + audio * 8) * (layerHighlight ? 1.25 : 1);

            const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, glowR);
            g.addColorStop(0, rgba(layerHighlight ? this.accent : this.primary, 0.85));
            g.addColorStop(0.45, rgba(this.secondary, 0.3));
            g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(nx, ny, glowR, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = rgba(this.accent, 0.92);
            ctx.beginPath();
            ctx.arc(nx, ny, 4.5 + n.energy * 2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 6: HELIX / MOLECULAR (DNA, RNA, Proteins, Bonds)
    // ----------------------------------------------------------
    _renderHelixMolecular(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const rungs = 24;
        const halfW = scale * 1.25;
        const ampY = scale * (0.44 + audio * 0.06);
        const scanU = (Math.sin(this.time * 0.9) + 1) * 0.5;

        const ptsA = [];
        const ptsB = [];

        for (let i = 0; i <= rungs; i++) {
            const u = i / rungs;
            const x = lerp(cx - halfW, cx + halfW, u);
            const theta = u * Math.PI * 4.2 - this.time * 1.5;
            const yA = cy + Math.sin(theta) * ampY;
            const zA = Math.cos(theta);
            const yB = cy + Math.sin(theta + Math.PI) * ampY;
            const zB = Math.cos(theta + Math.PI);
            ptsA.push({ x, y: yA, z: zA, u });
            ptsB.push({ x, y: yB, z: zB, u });
        }

        // Base-pair rungs
        for (let i = 1; i < rungs; i++) {
            const a = ptsA[i];
            const b = ptsB[i];
            const distScan = Math.abs(a.u - scanU);
            const boost = distScan < 0.14 ? 1.4 : 0.7;
            const midX = (a.x + b.x) * 0.5;
            const midY = (a.y + b.y) * 0.5;

            ctx.strokeStyle = rgba(this.primary, 0.45 * boost);
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(midX, midY);
            ctx.stroke();

            ctx.strokeStyle = rgba(this.secondary, 0.45 * boost);
            ctx.beginPath();
            ctx.moveTo(midX, midY);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }

        // Two glowing backbone strands
        const drawStrand = (pts, col) => {
            ctx.strokeStyle = rgba(col, 0.85);
            ctx.lineWidth = 3.0;
            ctx.beginPath();
            pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.stroke();

            for (const p of pts) {
                const r = 3.5 + (p.z + 1) * 1.8;
                ctx.fillStyle = rgba(this.accent, 0.55 + (p.z + 1) * 0.22);
                ctx.beginPath();
                ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
                ctx.fill();
            }
        };

        drawStrand(ptsA, this.primary);
        drawStrand(ptsB, this.secondary);
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 7: CELLULAR MEMBRANE (Cells, Viruses, Immune System)
    // ----------------------------------------------------------
    _renderCellularMembrane(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const baseR = scale * (0.98 + audio * 0.05);

        // Organic undulating lipid bilayer membrane
        const drawMembrane = (radiusMult, col, width, alpha) => {
            ctx.strokeStyle = rgba(col, alpha);
            ctx.lineWidth = width;
            ctx.beginPath();
            const pts = 72;
            for (let i = 0; i <= pts; i++) {
                const a = (i / pts) * Math.PI * 2;
                const wobble =
                    Math.sin(a * 5 + this.time * 1.6) * 0.04 +
                    Math.cos(a * 3 - this.time * 1.1) * 0.03;
                const r = baseR * radiusMult * (1 + wobble);
                const px = cx + Math.cos(a) * r;
                const py = cy + Math.sin(a) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
        };

        drawMembrane(1.04, this.primary, zone === "outer" ? 2.8 : 1.8, 0.72);
        drawMembrane(0.95, this.secondary, 1.4, 0.42);

        // Floating organelles inside cytoplasm
        for (const org of this.organelles) {
            const ang = org.angle + this.time * org.speed;
            const ox = cx + Math.cos(ang) * org.radius * scale;
            const oy = cy + Math.sin(ang) * org.radius * scale;

            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(org.tilt + this.time * 0.25);
            ctx.strokeStyle = rgba(this.accent, 0.65);
            ctx.fillStyle = rgba(this.secondary, 0.22);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(0, 0, org.rx * scale, org.ry * scale, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        // Glowing Central Nucleus
        const nucR = scale * (0.31 + audio * 0.03) * (zone === "core" ? 1.14 : 1.0);
        const nucGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, nucR * 1.5);
        nucGrad.addColorStop(0, rgba(this.accent, 0.85));
        nucGrad.addColorStop(0.55, rgba(this.primary, 0.42));
        nucGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = nucGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, nucR * 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rgba(this.accent, 0.8);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, nucR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 8: MECHANICAL CYCLE (Motors, Engines, Gears, Turbines)
    // ----------------------------------------------------------
    _renderMechanicalCycle(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const drawGear = (gx, gy, r, teeth, angle, col, highlight) => {
            ctx.save();
            ctx.translate(gx, gy);
            ctx.rotate(angle);
            ctx.strokeStyle = rgba(highlight ? this.accent : col, highlight ? 0.92 : 0.62);
            ctx.fillStyle = rgba(col, 0.1);
            ctx.lineWidth = highlight ? 2.2 : 1.5;

            ctx.beginPath();
            const step = (Math.PI * 2) / teeth;
            for (let i = 0; i < teeth; i++) {
                const a0 = i * step;
                const a1 = a0 + step * 0.22;
                const a2 = a0 + step * 0.5;
                const a3 = a0 + step * 0.72;
                const rIn = r * 0.86;
                const rOut = r * 1.05;
                if (i === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
                else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
                ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
                ctx.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
                ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Inner hub & spokes
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
            ctx.stroke();
            for (let k = 0; k < 4; k++) {
                const ka = (k * Math.PI) / 2;
                ctx.beginPath();
                ctx.moveTo(Math.cos(ka) * r * 0.34, Math.sin(ka) * r * 0.34);
                ctx.lineTo(Math.cos(ka) * r * 0.82, Math.sin(ka) * r * 0.82);
                ctx.stroke();
            }
            ctx.restore();
        };

        // Main central rotor / drive gear
        const rMain = scale * (0.56 + audio * 0.03);
        const rSat1 = scale * 0.34;
        const rSat2 = scale * 0.28;

        drawGear(cx, cy, rMain, 14, this.time * 1.15, this.primary, zone === "core");
        drawGear(cx + rMain + rSat1 - 4, cy - rSat1 * 0.35, rSat1, 9, -this.time * 1.78 + 0.3, this.secondary, zone === "outer" || zone === "flow");
        drawGear(cx - rMain - rSat2 + 4, cy + rSat2 * 0.45, rSat2, 8, -this.time * 2.0, this.accent, zone === "outer");

        // Outer magnetic/stator containment arc
        ctx.strokeStyle = rgba(this.secondary, zone === "field" ? 0.65 : 0.26);
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 1.12, this.time * 0.3, this.time * 0.3 + Math.PI * 1.7);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 9: PLANETARY LAYERS (Earth, Volcanoes, Tectonics, Atmosphere, Stars)
    // ----------------------------------------------------------
    _renderPlanetaryLayers(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const R = scale * (0.96 + audio * 0.03);
        const layers = [
            { r: 1.18, col: this.secondary, alpha: zone === "field" || zone === "outer" ? 0.42 : 0.16, dash: [6, 6] },
            { r: 1.0, col: this.secondary, alpha: zone === "outer" ? 0.72 : 0.36, dash: null },
            { r: 0.74, col: this.primary, alpha: zone === "flow" ? 0.75 : 0.42, dash: null },
            { r: 0.46, col: this.accent, alpha: zone === "core" ? 0.9 : 0.55, dash: null }
        ];

        // Magnetic dipole field arcs around the planet/star
        for (const side of [-1, 1]) {
            for (let k = 1; k <= 2; k++) {
                ctx.strokeStyle = rgba(this.secondary, (zone === "field" || zone === "poles" ? 0.5 : 0.2));
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.ellipse(cx + side * R * (0.45 + k * 0.28), cy, R * (0.45 + k * 0.25), R * (0.95 + k * 0.18), 0, 0, Math.PI * 2);
                ctx.stroke();
            }
        }

        // Concentric cutaway shells with rotating latitude lines
        for (const l of layers) {
            const rad = R * l.r;
            if (l.dash) ctx.setLineDash(l.dash);
            ctx.strokeStyle = rgba(l.col, l.alpha);
            ctx.fillStyle = rgba(l.col, l.alpha * 0.12);
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Rotating meridian & mantle convection plumes
        for (let i = 0; i < 6; i++) {
            const a = this.time * 0.45 + (i * Math.PI) / 3;
            const x1 = cx + Math.cos(a) * R * 0.46;
            const y1 = cy + Math.sin(a) * R * 0.46;
            const x2 = cx + Math.cos(a + 0.25) * R * 0.96;
            const y2 = cy + Math.sin(a + 0.25) * R * 0.96;
            ctx.strokeStyle = rgba(this.primary, 0.48);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }

        // Glowing inner molten core
        const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, R * 0.42);
        coreGrad.addColorStop(0, rgba(this.accent, 0.95));
        coreGrad.addColorStop(0.55, rgba(this.primary, 0.5));
        coreGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 10: QUANTUM LATTICE (Semiconductors, Qubits, Crystals, Superconductors)
    // ----------------------------------------------------------
    _renderQuantumLattice(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const gridN = 4;
        const spacing = scale * 0.42;
        const cosY = Math.cos(this.time * 0.55);
        const sinY = Math.sin(this.time * 0.55);
        const cosX = Math.cos(0.45);
        const sinX = Math.sin(0.45);

        const pts = [];
        for (let ix = 0; ix < gridN; ix++) {
            for (let iy = 0; iy < gridN; iy++) {
                for (let iz = 0; iz < gridN; iz++) {
                    const x0 = (ix - (gridN - 1) / 2) * spacing;
                    const y0 = (iy - (gridN - 1) / 2) * spacing;
                    const z0 = (iz - (gridN - 1) / 2) * spacing;
                    const wave = Math.sin(this.time * 2.6 + ix * 0.9 + iy * 0.7 + iz * 0.8) * (7 + audio * 12);

                    const x1 = x0 * cosY - z0 * sinY;
                    const z1 = x0 * sinY + z0 * cosY;
                    const y2 = (y0 + wave) * cosX - z1 * sinX;
                    const z2 = (y0 + wave) * sinX + z1 * cosX;
                    const persp = 480 / (480 - z2);
                    pts.push({
                        ix, iy, iz,
                        sx: cx + x1 * persp,
                        sy: cy + y2 * persp,
                        z: z2,
                        persp
                    });
                }
            }
        }

        const idxOf = (x, y, z) => x * gridN * gridN + y * gridN + z;

        // Lattice bonds
        ctx.lineWidth = 1.0;
        for (const p of pts) {
            const neighbors = [
                p.ix + 1 < gridN ? pts[idxOf(p.ix + 1, p.iy, p.iz)] : null,
                p.iy + 1 < gridN ? pts[idxOf(p.ix, p.iy + 1, p.iz)] : null,
                p.iz + 1 < gridN ? pts[idxOf(p.ix, p.iy, p.iz + 1)] : null
            ];
            for (const nb of neighbors) {
                if (!nb) continue;
                ctx.strokeStyle = rgba(this.primary, 0.24);
                ctx.beginPath();
                ctx.moveTo(p.sx, p.sy);
                ctx.lineTo(nb.sx, nb.sy);
                ctx.stroke();
            }
        }

        // Lattice nodes + glowing hopping quantum electron packets
        for (const p of pts) {
            const excite = Math.max(0, Math.sin(this.time * 3.1 + p.ix * 1.3 - p.iz * 1.1));
            const r = (2.6 + excite * 2.4) * p.persp;
            ctx.fillStyle = rgba(excite > 0.72 ? this.accent : this.secondary, 0.45 + excite * 0.5);
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Quantum phase ring around lattice
        ctx.strokeStyle = rgba(this.accent, zone === "field" ? 0.6 : 0.28);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, scale * 1.18, scale * 0.44, this.time * 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 11: CIRCUIT ARCHITECTURE (CPUs, GPUs, RAM, Transistors, OS)
    // ----------------------------------------------------------
    _renderCircuitArchitecture(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const dieR = scale * 0.72;
        const left = cx - dieR;
        const top = cy - dieR;

        // Outer CPU/Microchip substrate frame
        ctx.strokeStyle = rgba(this.primary, 0.65);
        ctx.fillStyle = rgba(this.primary, 0.05);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(left, top, dieR * 2, dieR * 2, 14);
        ctx.fill();
        ctx.stroke();

        // 4 Functional Blocks inside die (Control / ALU / Cache / Bus)
        const pad = dieR * 0.14;
        const blk = dieR - pad * 1.5;
        const blocks = [
            { x: left + pad, y: top + pad, col: this.primary, hl: zone === "core" },
            { x: cx + pad * 0.5, y: top + pad, col: this.secondary, hl: zone === "flow" },
            { x: left + pad, y: cy + pad * 0.5, col: this.secondary, hl: zone === "outer" },
            { x: cx + pad * 0.5, y: cy + pad * 0.5, col: this.accent, hl: zone === "field" }
        ];
        for (const b of blocks) {
            ctx.strokeStyle = rgba(b.col, b.hl ? 0.92 : 0.42);
            ctx.fillStyle = rgba(b.col, b.hl ? 0.18 : 0.06);
            ctx.lineWidth = b.hl ? 2 : 1.2;
            ctx.beginPath();
            ctx.roundRect(b.x, b.y, blk, blk, 8);
            ctx.fill();
            ctx.stroke();
        }

        // Radiating PCB Bus Traces & Traveling Clock Signals
        const pinsPerSide = 6;
        for (let side = 0; side < 4; side++) {
            for (let i = 0; i < pinsPerSide; i++) {
                const frac = (i + 0.5) / pinsPerSide;
                const offset = lerp(-dieR * 0.78, dieR * 0.78, frac);
                const traceLen = scale * 0.55;
                let x1, y1, x2, y2;
                if (side === 0) { x1 = cx + offset; y1 = top; x2 = x1; y2 = top - traceLen; }
                else if (side === 1) { x1 = cx + offset; y1 = top + dieR * 2; x2 = x1; y2 = y1 + traceLen; }
                else if (side === 2) { x1 = left; y1 = cy + offset; x2 = left - traceLen; y2 = y1; }
                else { x1 = left + dieR * 2; y1 = cy + offset; x2 = x1 + traceLen; y2 = y1; }

                ctx.strokeStyle = rgba(this.primary, 0.28);
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();

                // Traveling logic signal pulse
                const prog = (this.time * 1.1 + i * 0.21 + side * 0.37) % 1;
                const px = lerp(x1, x2, prog);
                const py = lerp(y1, y2, prog);
                ctx.fillStyle = rgba(this.accent, 0.9);
                ctx.beginPath();
                ctx.arc(px, py, 2.6 + audio * 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 12: BIOLOGICAL ORGAN (Heart, Lungs, Brain, Circulation)
    // ----------------------------------------------------------
    _renderBiologicalOrgan(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        // Rhythmic heartbeat / respiratory expansion cycle
        const beat = Math.pow(Math.max(0, Math.sin(this.time * 2.8)), 4) * 0.1 + audio * 0.08;
        const R = scale * (0.68 + beat);

        // Dual Organic Lobes / Chambers
        for (const side of [-1, 1]) {
            const lx = cx + side * R * 0.42;
            const col = side < 0 ? this.primary : this.secondary;
            const grad = ctx.createRadialGradient(lx, cy, 4, lx, cy, R * 0.85);
            grad.addColorStop(0, rgba(col, 0.45));
            grad.addColorStop(0.65, rgba(col, 0.16));
            grad.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(lx, cy, R * 0.62, R * 0.84, side * 0.18, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = rgba(col, 0.78);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(lx, cy, R * 0.62, R * 0.84, side * 0.18, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Branching Vascular / Neural Pathways & Traveling Flow Pulses
        const branches = 8;
        for (let i = 0; i < branches; i++) {
            const a = (i / branches) * Math.PI * 2 - Math.PI / 2;
            const rOut = scale * 1.18;
            const mx = cx + Math.cos(a + 0.18) * scale * 0.65;
            const my = cy + Math.sin(a + 0.18) * scale * 0.65;
            const ex = cx + Math.cos(a) * rOut;
            const ey = cy + Math.sin(a) * rOut;

            ctx.strokeStyle = rgba(i % 2 === 0 ? this.primary : this.secondary, 0.42);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.quadraticCurveTo(mx, my, ex, ey);
            ctx.stroke();

            const t = (this.time * 0.75 + i * 0.15) % 1;
            const inv = 1 - t;
            const px = inv * inv * cx + 2 * inv * t * mx + t * t * ex;
            const py = inv * inv * cy + 2 * inv * t * my + t * t * ey;
            ctx.fillStyle = rgba(this.accent, 0.95);
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 13: OPTICS & PRISM (Lenses, Eye, Cameras, Lasers, Rainbows)
    // ----------------------------------------------------------
    _renderOpticsPrism(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const prismH = scale * 0.92;
        const topY = cy - prismH * 0.56;
        const botY = cy + prismH * 0.52;
        const halfBase = scale * 0.56;

        // Incoming White/Accent Light Beam from Left
        const inStartX = cx - scale * 1.38;
        const inStartY = cy + scale * 0.16;
        const hitX = cx - halfBase * 0.48;
        const hitY = cy - scale * 0.02;

        ctx.strokeStyle = rgba(this.accent, 0.92);
        ctx.lineWidth = 4.2 + audio * 2.5;
        ctx.beginPath();
        ctx.moveTo(inStartX, inStartY);
        ctx.lineTo(hitX, hitY);
        ctx.stroke();

        // Refracted Spectral Rainbow Rays Exiting to Right
        const spectrum = [
            [255, 70, 90],
            [255, 165, 30],
            [255, 235, 70],
            [45, 235, 140],
            [45, 200, 255],
            [168, 95, 255]
        ];
        for (let i = 0; i < spectrum.length; i++) {
            const frac = (i / (spectrum.length - 1)) - 0.5;
            const exitX = cx + halfBase * (0.42 + frac * 0.16);
            const exitY = cy - scale * 0.02 + frac * scale * 0.24;
            const endX = cx + scale * 1.38;
            const endY = cy + frac * scale * 1.05 + Math.sin(this.time * 2 + i) * 5;

            ctx.strokeStyle = rgba(spectrum[i], 0.85);
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(hitX, hitY);
            ctx.lineTo(exitX, exitY);
            ctx.lineTo(endX, endY);
            ctx.stroke();

            // Traveling photon pulse
            const p = (this.time * 0.95 + i * 0.12) % 1;
            const px = lerp(exitX, endX, p);
            const py = lerp(exitY, endY, p);
            ctx.fillStyle = rgba(spectrum[i], 0.98);
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // Translucent Holographic Triangular Prism
        ctx.fillStyle = rgba(this.primary, 0.12);
        ctx.strokeStyle = rgba(this.primary, zone === "core" ? 0.95 : 0.72);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx + halfBase, botY);
        ctx.lineTo(cx - halfBase, botY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    // ----------------------------------------------------------
    // ARCHETYPE 14: ECOSYSTEM / CLOSED CYCLE (Water/Carbon Cycle, Economics, Processes)
    // ----------------------------------------------------------
    _renderEcosystemCycle(ctx, cx, cy, scale, zone, audio) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        const R = scale * 0.88;
        const nodes = 5;

        // Outer circular equilibrium ring
        ctx.strokeStyle = rgba(this.primary, 0.35);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.stroke();

        // Orbiting glowing energy tokens transferring between cycle nodes
        for (let k = 0; k < 10; k++) {
            const a = this.time * 0.85 + (k / 10) * Math.PI * 2;
            const px = cx + Math.cos(a) * R;
            const py = cy + Math.sin(a) * R;
            ctx.fillStyle = rgba(k % 2 === 0 ? this.accent : this.secondary, 0.9);
            ctx.beginPath();
            ctx.arc(px, py, 3.2 + audio * 1.8, 0, Math.PI * 2);
            ctx.fill();
        }

        // 5 Cycle State Nodes + Curved Inter-Node Arcs
        for (let i = 0; i < nodes; i++) {
            const a = -Math.PI / 2 + (i / nodes) * Math.PI * 2 + Math.sin(this.time * 0.4) * 0.05;
            const nx = cx + Math.cos(a) * R;
            const ny = cy + Math.sin(a) * R;
            const pulse = 0.6 + 0.4 * Math.sin(this.time * 2.5 - i * 1.2);

            const g = ctx.createRadialGradient(nx, ny, 2, nx, ny, 26);
            g.addColorStop(0, rgba(this.accent, 0.75 * pulse));
            g.addColorStop(0.5, rgba(this.primary, 0.3 * pulse));
            g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(nx, ny, 26, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = rgba(this.primary, 0.85);
            ctx.fillStyle = "rgba(5, 16, 36, 0.9)";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(nx, ny, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Inner radial connection to central equilibrium core
            ctx.strokeStyle = rgba(this.secondary, 0.26);
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(nx, ny);
            ctx.stroke();
        }

        // Central System Equilibrium Core
        const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, scale * 0.34);
        coreGrad.addColorStop(0, rgba(this.accent, 0.75));
        coreGrad.addColorStop(0.55, rgba(this.secondary, 0.28));
        coreGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // ----------------------------------------------------------
    // STARK-HUD SYNCHRONIZED CALLOUT LABELS & LEADER LINES
    // ----------------------------------------------------------
    _renderCalloutLabels(ctx, width, height, cx, cy, scale, labels, globalAlpha) {
        const reveal = easeOutCubic(Math.min(1, this.stageTime / 0.55));
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 5.2);

        // Separate into left & right columns so callout boxes never collide
        const leftGroup = [];
        const rightGroup = [];
        for (const item of labels) {
            const tx = cx + item.x * scale * 1.12;
            const ty = cy + item.y * scale * 0.92;
            const entry = { item, tx, ty };
            if (item.x < 0) leftGroup.push(entry);
            else rightGroup.push(entry);
        }

        const layoutSide = (group, isLeft) => {
            group.sort((a, b) => a.ty - b.ty);
            const boxW = Math.min(205, Math.max(148, width * 0.24));
            const boxH = 44;
            const minGap = boxH + 14;
            const topPad = 48;
            const botPad = height - 60;

            let prevY = topPad - minGap;
            for (const g of group) {
                let boxY = Math.max(topPad, Math.min(botPad - boxH, g.ty - boxH * 0.5));
                if (boxY < prevY + minGap) {
                    boxY = Math.min(botPad - boxH, prevY + minGap);
                }
                prevY = boxY;
                g.boxW = boxW;
                g.boxH = boxH;
                g.boxX = isLeft ? 16 : width - boxW - 16;
                g.boxY = boxY;
                g.isLeft = isLeft;
            }
        };

        layoutSide(leftGroup, true);
        layoutSide(rightGroup, false);

        const all = [...leftGroup, ...rightGroup];
        ctx.save();
        for (const g of all) {
            const { item, tx, ty, boxX, boxY, boxW, boxH, isLeft } = g;
            const isHl = Boolean(item.highlight);
            const lineCol = isHl ? this.accent : this.primary;
            const anchorX = isLeft ? boxX + boxW : boxX;
            const anchorY = boxY + boxH * 0.5;
            const elbowX = isLeft ? anchorX + 18 : anchorX - 18;

            // 1. Target Pin Reticle on simulation
            ctx.strokeStyle = rgba(lineCol, (isHl ? 0.95 : 0.65) * reveal * globalAlpha);
            ctx.lineWidth = isHl ? 1.8 : 1.2;
            ctx.beginPath();
            ctx.arc(tx, ty, (isHl ? 6 + pulse * 3 : 4.5), 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = rgba(lineCol, 0.95 * reveal * globalAlpha);
            ctx.beginPath();
            ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
            ctx.fill();

            // 2. Animated 2-Segment Stark Leader Line
            const drawX1 = lerp(tx, elbowX, reveal);
            const drawY1 = lerp(ty, anchorY, reveal);
            ctx.strokeStyle = rgba(lineCol, (isHl ? 0.85 : 0.5) * globalAlpha);
            ctx.lineWidth = isHl ? 1.5 : 1.0;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(drawX1, drawY1);
            if (reveal > 0.75) {
                const seg2 = (reveal - 0.75) / 0.25;
                ctx.lineTo(lerp(elbowX, anchorX, seg2), anchorY);
            }
            ctx.stroke();

            // 3. Translucent Glass HUD Callout Box
            if (reveal > 0.4) {
                const boxAlpha = ((reveal - 0.4) / 0.6) * globalAlpha;
                ctx.save();
                ctx.globalAlpha = boxAlpha;
                ctx.fillStyle = isHl ? "rgba(8, 20, 42, 0.92)" : "rgba(6, 15, 32, 0.82)";
                ctx.strokeStyle = rgba(lineCol, isHl ? 0.75 : 0.34);
                ctx.lineWidth = isHl ? 1.4 : 1.0;

                ctx.beginPath();
                ctx.roundRect(boxX, boxY, boxW, boxH, 8);
                ctx.fill();
                ctx.stroke();

                // Left accent indicator strip
                ctx.fillStyle = rgba(lineCol, isHl ? 0.95 : 0.55);
                ctx.fillRect(boxX + 1, boxY + 5, 3, boxH - 10);

                // Label title
                ctx.fillStyle = isHl ? "#ffffff" : "#d8eeff";
                ctx.font = '600 11px "Cascadia Code", Consolas, monospace';
                ctx.textBaseline = "top";
                ctx.fillText(this._truncateText(ctx, item.text, boxW - 18), boxX + 11, boxY + 8);

                // Label subtext
                if (item.subtext) {
                    ctx.fillStyle = "#8fb2d1";
                    ctx.font = '400 10.5px "Segoe UI", system-ui, sans-serif';
                    ctx.fillText(this._truncateText(ctx, item.subtext, boxW - 18), boxX + 11, boxY + 24);
                }
                ctx.restore();
            }
        }
        ctx.restore();
    }

    _truncateText(ctx, text, maxWidth) {
        if (!text) return "";
        if (ctx.measureText(text).width <= maxWidth) return text;
        let s = text;
        while (s.length > 3 && ctx.measureText(s + "...").width > maxWidth) {
            s = s.slice(0, -1);
        }
        return s + "...";
    }
}
