/**
 * High-craft Foundry VTT v14 PIXI 7 VFX engine for Marvel Multiverso RPG.
 * Uses cached procedural offscreen canvas textures (soft smoke, volumetric glow,
 * faceted ice crystal, 4-point star flare, shockwave ring) + additive blending
 * (`PIXI.BLEND_MODES.ADD`) and multi-beat particle choreography:
 *   Anticipation -> Action -> Impact -> Dissipation.
 * Zero external assets required; automatically yields to Sequencer+JB2A / TokenMagic when installed.
 */

const ACTIVE_OVERLAY_TICKERS = new WeakMap();
let TEXTURE_CACHE = null;

function getFxLayer() {
    return globalThis.canvas?.interface ?? globalThis.canvas?.primary ?? null;
}

function getTicker() {
    return globalThis.canvas?.app?.ticker ?? globalThis.PIXI?.Ticker?.shared ?? null;
}

/**
 * Create a cached set of crisp grayscale procedural PIXI.Textures (128x128)
 * that can be tinted to any element/power palette with zero per-frame allocations.
 */
function getTextures() {
    if (TEXTURE_CACHE) return TEXTURE_CACHE;
    if (typeof document === 'undefined' || typeof globalThis.PIXI === 'undefined') return null;

    const makeCanvas = (size, drawFn) => {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        drawFn(ctx, size);
        return PIXI.Texture.from(c);
    };

    // 1. Soft radial glow orb
    const glow = makeCanvas(128, (ctx, s) => {
        const r = s / 2;
        const g = ctx.createRadialGradient(r, r, 0, r, r, r);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.2)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
    });

    // 2. Volumetric billowing smoke puff (layered offset soft clouds)
    const smoke = makeCanvas(128, (ctx, s) => {
        const blobs = [
            [64, 64, 46, 0.55],
            [48, 56, 34, 0.48],
            [80, 58, 32, 0.45],
            [58, 78, 36, 0.42],
            [74, 44, 28, 0.4],
        ];
        for (const [x, y, rad, a] of blobs) {
            const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
            g.addColorStop(0, `rgba(255,255,255,${a})`);
            g.addColorStop(0.55, `rgba(255,255,255,${a * 0.45})`);
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, rad, 0, Math.PI * 2);
            ctx.fill();
        }
    });

    // 3. Sharp 4-point comic star / anamorphic lens flare
    const flare = makeCanvas(128, (ctx, s) => {
        const r = s / 2;
        const g = ctx.createRadialGradient(r, r, 0, r, r, r * 0.6);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);

        const drawSpike = (rx, ry) => {
            ctx.save();
            ctx.translate(r, r);
            ctx.scale(rx, ry);
            const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
            sg.addColorStop(0, 'rgba(255,255,255,1)');
            sg.addColorStop(0.4, 'rgba(255,255,255,0.6)');
            sg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        };
        drawSpike(62, 5);
        drawSpike(5, 62);
        ctx.save();
        ctx.translate(r, r);
        ctx.rotate(Math.PI / 4);
        ctx.translate(-r, -r);
        drawSpike(34, 3);
        drawSpike(3, 34);
        ctx.restore();
    });

    // 4. Faceted ice/energy crystal shard
    const crystal = makeCanvas(128, (ctx, s) => {
        const c = s / 2;
        ctx.save();
        ctx.translate(c, c);
        const grad = ctx.createLinearGradient(0, -56, 0, 56);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.85)');
        grad.addColorStop(1, 'rgba(255,255,255,0.15)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.lineTo(20, -8);
        ctx.lineTo(12, 52);
        ctx.lineTo(0, 38);
        ctx.lineTo(-12, 52);
        ctx.lineTo(-20, -8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    });

    // 5. Soft glowing shockwave ring
    const ring = makeCanvas(128, (ctx, s) => {
        const c = s / 2;
        const g = ctx.createRadialGradient(c, c, c * 0.56, c, c, c * 0.98);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
        g.addColorStop(0.65, 'rgba(255,255,255,1)');
        g.addColorStop(0.85, 'rgba(255,255,255,0.4)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
    });

    // 6. Elongated flame / energy wisp
    const wisp = makeCanvas(128, (ctx, s) => {
        const c = s / 2;
        const g = ctx.createRadialGradient(c, c + 14, 4, c, c, 54);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.65)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(c, 8);
        ctx.quadraticCurveTo(c + 44, c + 16, c, s - 10);
        ctx.quadraticCurveTo(c - 44, c + 16, c, 8);
        ctx.fill();
    });

    TEXTURE_CACHE = { glow, smoke, flare, crystal, ring, wisp };
    return TEXTURE_CACHE;
}

function makeSprite(texture, { x = 0, y = 0, tint = 0xffffff, alpha = 1, scale = 1, additive = true } = {}) {
    const sp = new PIXI.Sprite(texture);
    sp.anchor.set(0.5);
    sp.position.set(x, y);
    sp.tint = tint;
    sp.alpha = alpha;
    sp.scale.set(scale);
    if (additive && PIXI.BLEND_MODES?.ADD !== undefined) {
        sp.blendMode = PIXI.BLEND_MODES.ADD;
    }
    return sp;
}

function runTimedAnimation(durationMs, setupFn, frameFn) {
    return new Promise((resolve) => {
        const layer = getFxLayer();
        const ticker = getTicker();
        const tex = getTextures();
        if (!layer || !ticker || !tex || typeof globalThis.PIXI === 'undefined') {
            resolve();
            return;
        }

        const container = new PIXI.Container();
        container.eventMode = 'none';
        container.zIndex = 9999;
        layer.addChild(container);

        const state = setupFn(container, tex) ?? {};
        const start = performance.now();

        const step = () => {
            const elapsed = performance.now() - start;
            const t = Math.min(1, elapsed / durationMs);
            try {
                frameFn(state, t, elapsed);
            } catch {
                // Never stall the PIXI ticker
            }
            if (t >= 1) {
                ticker.remove(step);
                if (container.parent) container.parent.removeChild(container);
                container.destroy({ children: true });
                resolve();
            }
        };

        // Render frame 0 immediately so screenshots/fast clicks see instant response
        frameFn(state, 0.01, 0);
        ticker.add(step);
    });
}

function darkenHex(hex, factor = 0.35) {
    const r = Math.round(((hex >> 16) & 0xff) * factor);
    const g = Math.round(((hex >> 8) & 0xff) * factor);
    const b = Math.round((hex & 0xff) * factor);
    return (r << 16) | (g << 8) | b;
}

/**
 * Nightcrawler-style BAMF / Portal volumetric smoke + flare + shockwave burst.
 * @param {{ x: number, y: number }} point
 * @param {object} preset
 * @param {'depart'|'arrive'} [phase='depart']
 */
export function playNativeTeleportBurst(point, preset, phase = 'depart') {
    const color = preset?.color ?? 0x8b2cf5;
    const accent = preset?.accent ?? 0xff2b5e;
    const darkSmoke = darkenHex(color, 0.28);
    const grid = globalThis.canvas?.grid?.size || 100;
    const scaleBase = grid / 100;

    return runTimedAnimation(
        950,
        (container, tex) => {
            // Layer 1: Dark dense volumetric smoke clouds (NORMAL blend for rich contrast)
            const darkPuffs = Array.from({ length: 14 }, (_, i) => {
                const angle = (i / 14) * Math.PI * 2 + (Math.sin(i * 7.3) * 0.35);
                const dist = grid * (0.28 + ((i * 29) % 11) * 0.075);
                const sp = makeSprite(tex.smoke, {
                    x: point.x,
                    y: point.y,
                    tint: darkSmoke,
                    alpha: 0.9,
                    scale: (0.7 + (i % 4) * 0.22) * scaleBase,
                    additive: false,
                });
                sp.rotation = i * 1.1;
                container.addChild(sp);
                return { sp, angle, dist, baseScale: sp.scale.x, spin: (i % 2 ? 1 : -1) * 0.6 };
            });

            // Layer 2: Glowing brimstone/energy inner smoke clouds (ADD blend)
            const glowPuffs = Array.from({ length: 10 }, (_, i) => {
                const angle = (i / 10) * Math.PI * 2 + 0.3;
                const dist = grid * (0.18 + ((i * 19) % 9) * 0.06);
                const sp = makeSprite(tex.smoke, {
                    x: point.x,
                    y: point.y,
                    tint: i % 2 === 0 ? color : accent,
                    alpha: 0.85,
                    scale: (0.55 + (i % 3) * 0.2) * scaleBase,
                    additive: true,
                });
                container.addChild(sp);
                return { sp, angle, dist, baseScale: sp.scale.x };
            });

            // Layer 3: Expanding shockwave ring
            const ringSp = makeSprite(tex.ring, {
                x: point.x,
                y: point.y,
                tint: accent,
                alpha: 0.95,
                scale: 0.2 * scaleBase,
                additive: true,
            });
            container.addChild(ringSp);

            // Layer 4: Core anamorphic star flare
            const flareSp = makeSprite(tex.flare, {
                x: point.x,
                y: point.y,
                tint: 0xffffff,
                alpha: 1,
                scale: 1.4 * scaleBase,
                additive: true,
            });
            container.addChild(flareSp);

            // Layer 5: Fast radial sparks
            const sparks = Array.from({ length: 16 }, (_, i) => {
                const angle = (i / 16) * Math.PI * 2 + (i % 3) * 0.14;
                const dist = grid * (0.7 + ((i * 41) % 10) * 0.08);
                const sp = makeSprite(tex.glow, {
                    x: point.x,
                    y: point.y,
                    tint: i % 2 === 0 ? accent : 0xffffff,
                    alpha: 1,
                    scale: (0.14 + (i % 3) * 0.05) * scaleBase,
                    additive: true,
                });
                container.addChild(sp);
                return { sp, angle, dist };
            });

            return { darkPuffs, glowPuffs, ringSp, flareSp, sparks };
        },
        (s, t) => {
            const easeOut = 1 - (1 - t) ** 3;
            const fade = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);

            for (const p of s.darkPuffs) {
                const d = phase === 'arrive' ? p.dist * (0.35 + easeOut * 0.85) : p.dist * easeOut;
                p.sp.position.set(
                    point.x + Math.cos(p.angle) * d,
                    point.y + Math.sin(p.angle) * d - easeOut * grid * 0.18
                );
                p.sp.scale.set(p.baseScale * (0.7 + easeOut * 0.95));
                p.sp.rotation += 0.015 * p.spin;
                p.sp.alpha = fade * 0.82;
            }

            for (const p of s.glowPuffs) {
                const d = p.dist * easeOut;
                p.sp.position.set(
                    point.x + Math.cos(p.angle) * d,
                    point.y + Math.sin(p.angle) * d - easeOut * grid * 0.12
                );
                p.sp.scale.set(p.baseScale * (0.6 + easeOut * 0.85));
                p.sp.alpha = Math.max(0, (1 - t) ** 1.4) * 0.85;
            }

            const ringScale =
                phase === 'arrive'
                    ? (1.75 - easeOut * 0.9) * scaleBase
                    : (0.3 + easeOut * 1.9) * scaleBase;
            s.ringSp.scale.set(Math.max(0.1, ringScale));
            s.ringSp.alpha = Math.max(0, 1 - t * 1.15);

            const flareT = Math.min(1, t / 0.35);
            s.flareSp.scale.set((1.85 - flareT * 1.4) * scaleBase);
            s.flareSp.rotation = t * 1.6;
            s.flareSp.alpha = Math.max(0, 1 - flareT);

            for (const spk of s.sparks) {
                const d = spk.dist * easeOut;
                spk.sp.position.set(
                    point.x + Math.cos(spk.angle) * d,
                    point.y + Math.sin(spk.angle) * d
                );
                spk.sp.alpha = Math.max(0, 1 - t * 1.3);
            }
        }
    );
}

/**
 * Multi-layered volumetric elemental beam/projectile + crystal/flame/electric impact.
 * @param {{ x: number, y: number }} origin
 * @param {{ x: number, y: number }} target
 * @param {object} preset
 */
export function playNativeBeam(origin, target, preset) {
    const color = preset?.color ?? 0x38bdf8;
    const accent = preset?.accent ?? 0xe0f7ff;
    const style = preset?.style ?? 'beam';
    const grid = globalThis.canvas?.grid?.size || 100;
    const scaleBase = grid / 100;
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);

    return runTimedAnimation(
        1050,
        (container, tex) => {
            // 1. Muzzle flash at caster
            const muzzle = makeSprite(tex.flare, {
                x: origin.x,
                y: origin.y,
                tint: accent,
                alpha: 1,
                scale: 0.9 * scaleBase,
                additive: true,
            });
            container.addChild(muzzle);

            // 2. Volumetric outer glow beam + core graphics
            const beamG = new PIXI.Graphics();
            if (PIXI.BLEND_MODES?.ADD !== undefined) beamG.blendMode = PIXI.BLEND_MODES.ADD;
            container.addChild(beamG);

            // 3. Traveling energy head (glow + flare)
            const headGlow = makeSprite(tex.glow, {
                x: origin.x,
                y: origin.y,
                tint: color,
                alpha: 0.95,
                scale: 0.75 * scaleBase,
                additive: true,
            });
            const headFlare = makeSprite(tex.flare, {
                x: origin.x,
                y: origin.y,
                tint: 0xffffff,
                alpha: 1,
                scale: 0.55 * scaleBase,
                additive: true,
            });
            container.addChild(headGlow, headFlare);

            // 4. Stream particles along the beam path
            const streamTex =
                style === 'frost' || style === 'crystal'
                    ? tex.crystal
                    : style === 'flame'
                      ? tex.wisp
                      : style === 'smoke'
                        ? tex.smoke
                        : tex.glow;
            const streamParticles = Array.from({ length: 18 }, (_, i) => {
                const frac = i / 18;
                const spread = (Math.sin(i * 11.7) * grid) * 0.14;
                const sp = makeSprite(streamTex, {
                    x: origin.x,
                    y: origin.y,
                    tint: i % 3 === 0 ? accent : color,
                    alpha: 0,
                    scale: (0.18 + (i % 4) * 0.06) * scaleBase,
                    additive: true,
                });
                sp.rotation = angle + Math.PI / 2 + (Math.sin(i * 5) * 0.4);
                container.addChild(sp);
                return { sp, frac, spread, drift: (Math.cos(i * 9.1) * grid) * 0.22 };
            });

            // 5. Impact burst at target (shockwave ring + flare + radial shards/wisps)
            const impactRing = makeSprite(tex.ring, {
                x: target.x,
                y: target.y,
                tint: color,
                alpha: 0,
                scale: 0.2 * scaleBase,
                additive: true,
            });
            const impactGlow = makeSprite(tex.glow, {
                x: target.x,
                y: target.y,
                tint: accent,
                alpha: 0,
                scale: 0.4 * scaleBase,
                additive: true,
            });
            const impactFlare = makeSprite(tex.flare, {
                x: target.x,
                y: target.y,
                tint: 0xffffff,
                alpha: 0,
                scale: 0.3 * scaleBase,
                additive: true,
            });
            container.addChild(impactRing, impactGlow, impactFlare);

            const shardTex =
                style === 'frost' || style === 'crystal'
                    ? tex.crystal
                    : style === 'flame'
                      ? tex.wisp
                      : tex.glow;
            const impactShards = Array.from({ length: 14 }, (_, i) => {
                const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.15;
                const d = grid * (0.45 + ((i * 23) % 8) * 0.085);
                const sp = makeSprite(shardTex, {
                    x: target.x,
                    y: target.y,
                    tint: i % 2 === 0 ? accent : color,
                    alpha: 0,
                    scale: (0.24 + (i % 3) * 0.08) * scaleBase,
                    additive: true,
                });
                sp.rotation = a + Math.PI / 2;
                container.addChild(sp);
                return { sp, angle: a, dist: d, baseScale: sp.scale.x };
            });

            return {
                muzzle,
                beamG,
                headGlow,
                headFlare,
                streamParticles,
                impactRing,
                impactGlow,
                impactFlare,
                impactShards,
            };
        },
        (s, t) => {
            const travelT = Math.min(1, t / 0.38);
            const fadeT = t > 0.42 ? (t - 0.42) / 0.58 : 0;
            const beamAlpha = Math.max(0, 1 - fadeT * fadeT);
            const curX = origin.x + dx * travelT;
            const curY = origin.y + dy * travelT;

            // Muzzle flash
            const muzT = Math.min(1, t / 0.3);
            s.muzzle.scale.set((0.6 + muzT * 0.8) * scaleBase);
            s.muzzle.rotation = t * 2.4;
            s.muzzle.alpha = Math.max(0, 1 - muzT);

            // Multi-layer beam
            const g = s.beamG;
            g.clear();
            if (style === 'bolt') {
                const drawArc = (width, col, alpha, amp, phaseShift) => {
                    g.lineStyle(width, col, alpha);
                    g.moveTo(origin.x, origin.y);
                    const segs = Math.max(6, Math.round(dist / 36));
                    for (let i = 1; i < segs; i++) {
                        const f = (i / segs) * travelT;
                        const jitter = Math.sin(i * 17.7 + t * 55 + phaseShift) * grid * amp;
                        g.lineTo(
                            origin.x + dx * f - Math.sin(angle) * jitter,
                            origin.y + dy * f + Math.cos(angle) * jitter
                        );
                    }
                    g.lineTo(curX, curY);
                };
                drawArc(22, color, beamAlpha * 0.3, 0.16, 0);
                drawArc(9, color, beamAlpha * 0.75, 0.16, 0);
                drawArc(3.5, 0xffffff, beamAlpha, 0.16, 0);
                drawArc(2.5, accent, beamAlpha * 0.75, 0.24, 3.1);
            } else if (style === 'web') {
                g.lineStyle(6, accent, beamAlpha * 0.35);
                g.moveTo(origin.x, origin.y);
                g.lineTo(curX, curY);
                g.lineStyle(2.5, 0xffffff, beamAlpha * 0.95);
                g.moveTo(origin.x, origin.y);
                g.lineTo(curX, curY);
            } else {
                const pulse = 1 + 0.18 * Math.sin(t * 36);
                g.lineStyle(32 * pulse * (1 - fadeT * 0.4), color, beamAlpha * 0.22);
                g.moveTo(origin.x, origin.y);
                g.lineTo(curX, curY);

                g.lineStyle(15 * pulse * (1 - fadeT * 0.4), color, beamAlpha * 0.58);
                g.moveTo(origin.x, origin.y);
                g.lineTo(curX, curY);

                g.lineStyle(5.5 * (1 - fadeT * 0.35), accent, beamAlpha * 0.95);
                g.moveTo(origin.x, origin.y);
                g.lineTo(curX, curY);

                g.lineStyle(2, 0xffffff, beamAlpha);
                g.moveTo(origin.x, origin.y);
                g.lineTo(curX, curY);
            }

            // Traveling head
            const headAlpha = travelT < 1 ? 1 : Math.max(0, 1 - (t - 0.38) / 0.25);
            s.headGlow.position.set(curX, curY);
            s.headGlow.alpha = headAlpha * 0.9;
            s.headFlare.position.set(curX, curY);
            s.headFlare.rotation = t * 5;
            s.headFlare.alpha = headAlpha;

            // Stream particles
            for (const p of s.streamParticles) {
                if (p.frac > travelT) {
                    p.sp.alpha = 0;
                    continue;
                }
                const localAge = Math.min(1, (t - p.frac * 0.38) / 0.6);
                const driftOffset = p.spread + p.drift * localAge;
                p.sp.position.set(
                    origin.x + dx * p.frac - Math.sin(angle) * driftOffset,
                    origin.y + dy * p.frac + Math.cos(angle) * driftOffset
                );
                p.sp.alpha = Math.max(0, (1 - localAge) * 0.85);
            }

            // Impact choreography (starts when beam hits at t >= 0.32)
            if (t >= 0.32) {
                const it = Math.min(1, (t - 0.32) / 0.68);
                const ease = 1 - (1 - it) ** 3;
                const iAlpha = Math.max(0, 1 - it);

                s.impactRing.scale.set((0.35 + ease * 1.65) * scaleBase);
                s.impactRing.alpha = iAlpha * 0.95;

                s.impactGlow.scale.set((0.7 + ease * 1.1) * scaleBase);
                s.impactGlow.alpha = iAlpha * 0.7;

                s.impactFlare.scale.set((1.4 - it * 1.0) * scaleBase);
                s.impactFlare.rotation = it * 2.5;
                s.impactFlare.alpha = Math.max(0, 1 - it * 1.6);

                for (const sh of s.impactShards) {
                    const d = sh.dist * ease;
                    sh.sp.position.set(
                        target.x + Math.cos(sh.angle) * d,
                        target.y + Math.sin(sh.angle) * d
                    );
                    sh.sp.scale.set(sh.baseScale * (0.7 + ease * 0.6));
                    sh.sp.alpha = iAlpha * 0.92;
                }
            }
        }
    );
}

/**
 * High-impact radial burst / self-power aura (Super Strength, Healing, Magic, Shield).
 * @param {{ x: number, y: number }} point
 * @param {object} preset
 */
export function playNativeBurst(point, preset) {
    const color = preset?.color ?? 0xe41d18;
    const accent = preset?.accent ?? 0xffffff;
    const style = preset?.style ?? 'impact';
    const grid = globalThis.canvas?.grid?.size || 100;
    const scaleBase = grid / 100;

    return runTimedAnimation(
        850,
        (container, tex) => {
            const ring1 = makeSprite(tex.ring, {
                x: point.x,
                y: point.y,
                tint: color,
                alpha: 1,
                scale: 0.2 * scaleBase,
                additive: true,
            });
            const ring2 = makeSprite(tex.ring, {
                x: point.x,
                y: point.y,
                tint: accent,
                alpha: 0.9,
                scale: 0.1 * scaleBase,
                additive: true,
            });
            const coreGlow = makeSprite(tex.glow, {
                x: point.x,
                y: point.y,
                tint: color,
                alpha: 0.85,
                scale: 0.8 * scaleBase,
                additive: true,
            });
            const flare = makeSprite(tex.flare, {
                x: point.x,
                y: point.y,
                tint: 0xffffff,
                alpha: 1,
                scale: 1.2 * scaleBase,
                additive: true,
            });
            container.addChild(coreGlow, ring1, ring2, flare);

            const pTex =
                style === 'frost' || style === 'crystal'
                    ? tex.crystal
                    : style === 'flame'
                      ? tex.wisp
                      : tex.glow;
            const particles = Array.from({ length: 16 }, (_, i) => {
                const a = (i / 16) * Math.PI * 2;
                const d = grid * (0.55 + ((i * 31) % 9) * 0.08);
                const sp = makeSprite(pTex, {
                    x: point.x,
                    y: point.y,
                    tint: i % 2 === 0 ? accent : color,
                    alpha: 1,
                    scale: (0.2 + (i % 3) * 0.07) * scaleBase,
                    additive: true,
                });
                sp.rotation = a + Math.PI / 2;
                container.addChild(sp);
                return { sp, angle: a, dist: d };
            });

            return { ring1, ring2, coreGlow, flare, particles };
        },
        (s, t) => {
            const ease = 1 - (1 - t) ** 3;
            const alpha = Math.max(0, 1 - t);

            s.ring1.scale.set((0.3 + ease * 1.9) * scaleBase);
            s.ring1.alpha = alpha;

            s.ring2.scale.set((0.15 + ease * 1.35) * scaleBase);
            s.ring2.alpha = Math.max(0, 1 - t * 1.25);

            s.coreGlow.scale.set((0.7 + ease * 0.9) * scaleBase);
            s.coreGlow.alpha = alpha * 0.65;

            s.flare.scale.set((1.4 - t * 0.9) * scaleBase);
            s.flare.rotation = t * 2;
            s.flare.alpha = Math.max(0, 1 - t * 1.7);

            for (const p of s.particles) {
                const d = p.dist * ease;
                p.sp.position.set(
                    point.x + Math.cos(p.angle) * d,
                    point.y + Math.sin(p.angle) * d
                );
                p.sp.alpha = alpha * 0.9;
            }
        }
    );
}

/**
 * Persistent animated sprite/particle condition overlay (used when Token Magic FX is absent).
 * Never stacks duplicates for the same `filterId`.
 * @param {Token} token
 * @param {object} condPreset
 */
export function applyNativeConditionOverlay(token, condPreset) {
    const tex = getTextures();
    if (!token || !condPreset?.filterId || !tex || typeof globalThis.PIXI === 'undefined') return;
    removeNativeConditionOverlay(token, condPreset.filterId);

    const ticker = getTicker();
    const container = new PIXI.Container();
    container.name = condPreset.filterId;
    container.eventMode = 'none';

    const w = token.w || globalThis.canvas?.grid?.size || 100;
    const h = token.h || w;
    const cx = w / 2;
    const cy = h / 2;
    const scaleBase = Math.max(w, h) / 100;
    const color = condPreset.color ?? 0xff5a1f;
    const accent = condPreset.accent ?? 0xfde047;
    const style = condPreset.style ?? 'pulse';

    // Soft breathing aura glow under/around token
    const aura = makeSprite(tex.ring, {
        x: cx,
        y: cy,
        tint: color,
        alpha: 0.75,
        scale: 1.08 * scaleBase,
        additive: true,
    });
    container.addChild(aura);

    // Living rising flame wisps / electric sparks / ghostly mist
    const pTex = style === 'flame' ? tex.wisp : style === 'ghost' ? tex.smoke : tex.glow;
    const wisps = Array.from({ length: 10 }, (_, i) => {
        const sp = makeSprite(pTex, {
            x: cx,
            y: cy,
            tint: i % 2 === 0 ? accent : color,
            alpha: 0.7,
            scale: (0.22 + (i % 3) * 0.08) * scaleBase,
            additive: style !== 'ghost',
        });
        container.addChild(sp);
        return {
            sp,
            offset: i / 10,
            angle: (i / 10) * Math.PI * 2,
            baseScale: sp.scale.x,
        };
    });

    token.addChild(container);

    let phase = 0;
    const tick = (delta) => {
        if (token.destroyed || container.destroyed) {
            ticker?.remove(tick);
            return;
        }
        phase += (typeof delta === 'number' ? delta : delta?.deltaTime ?? 1) * 0.022;
        const pulse = 0.65 + 0.3 * Math.sin(phase * 3);

        aura.alpha = pulse * 0.75;
        aura.scale.set((1.04 + 0.06 * Math.sin(phase * 2.5)) * scaleBase);

        for (const item of wisps) {
            const life = (phase * 0.8 + item.offset) % 1;
            if (style === 'flame') {
                const spreadX = Math.sin(item.angle + phase * 2) * (w * 0.42);
                item.sp.position.set(cx + spreadX, cy + h * 0.35 - life * h * 0.9);
                item.sp.scale.set(item.baseScale * (1.1 - life * 0.65));
                item.sp.alpha = Math.sin(life * Math.PI) * 0.85;
            } else if (style === 'bolt') {
                const a = item.angle + phase * 4;
                const r = w * (0.44 + 0.1 * Math.sin(phase * 11 + item.offset * 10));
                item.sp.position.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
                item.sp.alpha = 0.4 + 0.6 * Math.abs(Math.sin(phase * 9 + item.offset * 7));
            } else {
                const a = item.angle + phase * 1.4;
                const r = w * 0.46;
                item.sp.position.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
                item.sp.alpha = (0.35 + 0.45 * Math.sin(phase * 2.5 + item.angle)) * (style === 'ghost' ? 0.55 : 0.85);
            }
        }
    };

    if (ticker) {
        ticker.add(tick);
        let map = ACTIVE_OVERLAY_TICKERS.get(token);
        if (!map) {
            map = new Map();
            ACTIVE_OVERLAY_TICKERS.set(token, map);
        }
        map.set(condPreset.filterId, tick);
    }
    tick(1);
}

/**
 * Remove a persistent native PIXI condition overlay by its deterministic `filterId`.
 * @param {Token} token
 * @param {string} filterId
 */
export function removeNativeConditionOverlay(token, filterId) {
    if (!token || !filterId) return;
    const ticker = getTicker();
    const map = ACTIVE_OVERLAY_TICKERS.get(token);
    const fn = map?.get(filterId);
    if (fn && ticker) {
        ticker.remove(fn);
        map.delete(filterId);
    }
    const existing = token.children?.find((c) => c.name === filterId);
    if (existing) {
        token.removeChild(existing);
        existing.destroy({ children: true });
    }
}

/**
 * Prompt the user to pick a destination point on the active canvas for Teleport.
 * Left-click confirms (snapped to grid center); right-click or Escape cancels cleanly.
 * @param {Token} sourceToken
 * @param {object} preset
 * @returns {Promise<{ x: number, y: number, centerX: number, centerY: number } | null>}
 */
export function pickTeleportDestination(sourceToken, preset) {
    return new Promise((resolve) => {
        const stage = globalThis.canvas?.stage;
        const layer = getFxLayer();
        const tex = getTextures();
        if (!stage || !layer || !tex || typeof globalThis.PIXI === 'undefined') {
            resolve(null);
            return;
        }

        const grid = globalThis.canvas.grid?.size || 100;
        const tokenW = sourceToken?.w || grid;
        const tokenH = sourceToken?.h || grid;
        const color = preset?.color ?? 0x8b2cf5;
        const accent = preset?.accent ?? 0xff2b5e;
        const scaleBase = grid / 100;

        const reticle = new PIXI.Container();
        reticle.eventMode = 'none';
        const ringSp = makeSprite(tex.ring, { tint: accent, alpha: 0.9, scale: 1.05 * scaleBase, additive: true });
        const glowSp = makeSprite(tex.glow, { tint: color, alpha: 0.45, scale: 1.1 * scaleBase, additive: true });
        const flareSp = makeSprite(tex.flare, { tint: 0xffffff, alpha: 0.85, scale: 0.55 * scaleBase, additive: true });
        reticle.addChild(glowSp, ringSp, flareSp);
        layer.addChild(reticle);

        const snapToTokenTopLeft = (pos) => {
            const topLeft = globalThis.canvas.grid?.getTopLeftPoint?.(pos) ?? {
                x: Math.floor(pos.x / grid) * grid,
                y: Math.floor(pos.y / grid) * grid,
            };
            return {
                x: topLeft.x,
                y: topLeft.y,
                centerX: topLeft.x + tokenW / 2,
                centerY: topLeft.y + tokenH / 2,
            };
        };

        const cleanup = () => {
            stage.off('pointermove', onMove);
            stage.off('pointerdown', onDown);
            window.removeEventListener('keydown', onKey);
            if (reticle.parent) reticle.parent.removeChild(reticle);
            reticle.destroy({ children: true });
        };

        const onMove = (ev) => {
            const pos = ev.getLocalPosition(stage);
            const snapped = snapToTokenTopLeft(pos);
            reticle.position.set(snapped.centerX, snapped.centerY);
        };

        const onDown = (ev) => {
            if (ev.button === 2) {
                cleanup();
                resolve(null);
                return;
            }
            if (ev.button !== 0) return;
            const pos = ev.getLocalPosition(stage);
            const snapped = snapToTokenTopLeft(pos);
            cleanup();
            resolve(snapped);
        };

        const onKey = (ev) => {
            if (ev.key === 'Escape') {
                cleanup();
                resolve(null);
            }
        };

        if (globalThis.ui?.notifications) {
            ui.notifications.info(
                game.i18n.localize('MARVEL_MULTIVERSE.FX.TeleportPickHint')
            );
        }

        stage.on('pointermove', onMove);
        stage.on('pointerdown', onDown);
        window.addEventListener('keydown', onKey);
    });
}
