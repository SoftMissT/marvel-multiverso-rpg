/**
 * Playback orchestrator for Marvel Multiverso RPG token effects.
 * Uses Sequencer + JB2A and Token Magic FX when installed; falls back seamlessly
 * to the built-in Foundry v14 native PIXI canvas renderer + system socket sync.
 */

import {
    applyNativeConditionOverlay,
    pickTeleportDestination,
    playNativeBeam,
    playNativeBurst,
    playNativeTeleportBurst,
    removeNativeConditionOverlay,
} from './native-canvas.mjs';
import { FX_PRESETS } from './presets.mjs';
import { resolveConditionFx, resolvePowerFx } from './resolver.mjs';
import { isTokenFxEnabled, isTokenFxSfxEnabled, SYSTEM_ID } from '../helpers/settings.mjs';

export const FX_SOCKET_CHANNEL = `system.${SYSTEM_ID}`;

let gmNoticeShown = false;

function hasSequencer() {
    return Boolean(game.modules?.get('sequencer')?.active && typeof globalThis.Sequence === 'function');
}

function hasTokenMagic() {
    return Boolean(game.modules?.get('tokenmagic')?.active && globalThis.TokenMagic);
}

function findJb2aEntry(candidates = []) {
    if (!hasSequencer() || typeof globalThis.Sequencer?.Database?.entryExists !== 'function') {
        return null;
    }
    for (const path of candidates) {
        try {
            if (globalThis.Sequencer.Database.entryExists(path)) return path;
        } catch {
            // Skip invalid database entries safely
        }
    }
    return null;
}

function maybeNotifyGmOnce() {
    if (gmNoticeShown || !game.user?.isGM) return;
    if (hasSequencer() && hasTokenMagic()) return;
    gmNoticeShown = true;
    // Informational only (Constitution Art. 3: at most once per session)
    ui.notifications?.info(game.i18n.localize('MARVEL_MULTIVERSE.FX.NativeFallbackNotice'));
}

function playOptionalSfx(src) {
    if (!src || !isTokenFxSfxEnabled()) return;
    try {
        foundry.audio.AudioHelper.play({ src, volume: 0.7, autoplay: true, loop: false }, true);
    } catch {
        // Never block power execution on missing audio
    }
}

function broadcastNativeFx(payload) {
    try {
        game.socket?.emit(FX_SOCKET_CHANNEL, { type: 'mm-fx-play', payload });
    } catch {
        // Socket optional in isolated tests
    }
}

/**
 * Execute a native PIXI payload locally (also invoked by the socket listener on remote clients).
 * @param {object} payload
 */
export async function executeNativeFxPayload(payload) {
    if (!payload || !globalThis.canvas?.ready) return;
    if (payload.sceneId && globalThis.canvas.scene?.id !== payload.sceneId) return;
    const preset = FX_PRESETS[payload.presetId] ?? FX_PRESETS.generic;

    if (payload.action === 'teleport-burst') {
        await playNativeTeleportBurst(payload.point, preset, payload.phase);
    } else if (payload.action === 'beam') {
        await Promise.all(
            (payload.targets ?? []).map((t) => playNativeBeam(payload.origin, t, preset))
        );
    } else if (payload.action === 'burst') {
        await playNativeBurst(payload.point, preset);
    }
}

/**
 * Trigger the visual/audio effect for a power activation (`marvel-multiverse.usePower`).
 * Always runs only on the triggering client (Constitution Art. 4).
 *
 * @param {object} ctx
 * @param {Actor} ctx.actor
 * @param {Item} ctx.item
 * @param {Token|null} [ctx.token]
 * @param {Token[]} [ctx.targets]
 * @param {string} [ctx.element]
 * @param {{ x: number, y: number }|null} [ctx.destination]  Optional pre-chosen destination (for tests/macros)
 */
export async function playPowerFx(ctx = {}) {
    if (!isTokenFxEnabled() || !globalThis.canvas?.ready) return null;

    const resolved = resolvePowerFx(ctx);
    if (!resolved) return null;

    const sourceToken =
        ctx.token ||
        ctx.actor?.getActiveTokens?.(true, false)?.[0] ||
        globalThis.canvas.tokens?.controlled?.find((t) => t.actor?.id === ctx.actor?.id) ||
        null;

    if (!sourceToken) return null;

    const { preset, sfx } = resolved;
    const sceneId = globalThis.canvas.scene?.id ?? null;
    const origin = { x: sourceToken.center.x, y: sourceToken.center.y };
    const targetTokens = (ctx.targets ?? Array.from(game.user?.targets ?? [])).filter(
        (t) => t && t.id !== sourceToken.id
    );

    maybeNotifyGmOnce();

    // --- 1. Teleport flow (Nightcrawler style: depart -> hide/move -> arrive) ---
    if (preset.kind === 'teleport') {
        const canMove =
            typeof sourceToken.document?.canUserModify !== 'function' ||
            sourceToken.document.canUserModify(game.user, 'update');
        if (!canMove) return null;

        const dest = ctx.destination
            ? {
                  x: ctx.destination.x,
                  y: ctx.destination.y,
                  centerX: ctx.destination.x + (sourceToken.w || 100) / 2,
                  centerY: ctx.destination.y + (sourceToken.h || 100) / 2,
              }
            : await pickTeleportDestination(sourceToken, preset);

        if (!dest) return null;

        playOptionalSfx(sfx);

        const jb2aIn = findJb2aEntry(preset.jb2a);
        const jb2aOut = findJb2aEntry(preset.jb2aOut) || jb2aIn;

        if (jb2aIn) {
            await new Sequence()
                .effect()
                .file(jb2aIn)
                .atLocation(origin)
                .scaleToObject(1.6)
                .wait(180)
                .thenDo(async () => {
                    await sourceToken.document.update(
                        { x: dest.x, y: dest.y },
                        { animate: false }
                    );
                })
                .wait(100)
                .effect()
                .file(jb2aOut)
                .atLocation({ x: dest.centerX, y: dest.centerY })
                .scaleToObject(1.6)
                .play();
        } else {
            const departPayload = {
                sceneId,
                action: 'teleport-burst',
                phase: 'depart',
                presetId: preset.id,
                point: origin,
            };
            broadcastNativeFx(departPayload);
            const departAnim = executeNativeFxPayload(departPayload);

            await new Promise((r) => setTimeout(r, 180));
            await sourceToken.document.update({ x: dest.x, y: dest.y }, { animate: false });

            const arrivePayload = {
                sceneId,
                action: 'teleport-burst',
                phase: 'arrive',
                presetId: preset.id,
                point: { x: dest.centerX, y: dest.centerY },
            };
            broadcastNativeFx(arrivePayload);
            await Promise.all([departAnim, executeNativeFxPayload(arrivePayload)]);
        }

        return resolved;
    }

    // --- 2. Beam / Projectile / Burst / Self ---
    playOptionalSfx(sfx);

    const jb2aPath = findJb2aEntry(preset.jb2a);
    if (jb2aPath) {
        const seq = new Sequence();
        if (preset.kind === 'beam' && targetTokens.length > 0) {
            for (const target of targetTokens) {
                seq.effect().file(jb2aPath).atLocation(sourceToken).stretchTo(target);
            }
        } else {
            const point = targetTokens[0] ?? sourceToken;
            seq.effect().file(jb2aPath).atLocation(point).scaleToObject(1.5);
        }
        await seq.play();
        return resolved;
    }

    // Native PIXI fallback (broadcast to all clients on the same scene)
    if (preset.kind === 'beam' && targetTokens.length > 0) {
        const payload = {
            sceneId,
            action: 'beam',
            presetId: preset.id,
            origin,
            targets: targetTokens.map((t) => ({ x: t.center.x, y: t.center.y })),
        };
        broadcastNativeFx(payload);
        await executeNativeFxPayload(payload);
    } else {
        const focus = targetTokens[0] ?? sourceToken;
        const payload = {
            sceneId,
            action: 'burst',
            presetId: preset.id,
            point: { x: focus.center.x, y: focus.center.y },
        };
        broadcastNativeFx(payload);
        await executeNativeFxPayload(payload);
    }

    return resolved;
}

/**
 * Apply or remove a persistent visual filter on an Actor's active tokens for a status condition.
 * @param {Actor} actor
 * @param {string} statusId
 * @param {boolean} active
 */
export async function syncConditionFx(actor, statusId, active) {
    if (!actor || !globalThis.canvas?.ready) return;
    if (active && !isTokenFxEnabled()) return;

    const condPreset = resolveConditionFx(statusId);
    if (!condPreset) return;

    const tokens = actor.getActiveTokens?.(true, false) ?? [];
    if (!tokens.length) return;

    for (const token of tokens) {
        if (hasTokenMagic()) {
            try {
                if (active) {
                    if (!globalThis.TokenMagic.hasFilterId(token, condPreset.filterId)) {
                        await globalThis.TokenMagic.addUpdateFilters(token, condPreset.tmfx);
                    }
                } else if (globalThis.TokenMagic.hasFilterId(token, condPreset.filterId)) {
                    await globalThis.TokenMagic.deleteFilters(token, condPreset.filterId);
                }
            } catch {
                // Never break status updates on TMFX failure
            }
        } else if (active) {
            applyNativeConditionOverlay(token, condPreset);
        } else {
            removeNativeConditionOverlay(token, condPreset.filterId);
        }
    }
}

/**
 * Re-hydrate persistent condition overlays for all tokens on the active scene (on canvasReady).
 */
export async function hydrateSceneConditionFx() {
    if (!isTokenFxEnabled() || !globalThis.canvas?.ready) return;
    for (const token of globalThis.canvas.tokens?.placeables ?? []) {
        const actor = token.actor;
        if (!actor?.statuses?.size) continue;
        for (const statusId of actor.statuses) {
            const condPreset = resolveConditionFx(statusId);
            if (!condPreset) continue;
            if (!hasTokenMagic()) {
                applyNativeConditionOverlay(token, condPreset);
            }
        }
    }
}
