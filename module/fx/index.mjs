/**
 * Isolated entrypoint for the Marvel Multiverso RPG token-effects subsystem (Constitution Art. 10).
 * Wires `marvel-multiverse.usePower`, ActiveEffect status hooks, `canvasReady` hydration,
 * and the system socket listener.
 */

import {
    executeNativeFxPayload,
    FX_SOCKET_CHANNEL,
    hydrateSceneConditionFx,
    playPowerFx,
    syncConditionFx,
} from './player.mjs';
import { FX_OVERRIDE_DISABLED, FX_PRESETS } from './presets.mjs';
import { resolveConditionFx, resolvePowerFx } from './resolver.mjs';

let registered = false;

/**
 * Build localized `<select>` options for the Power sheet's FX Override dropdown.
 * @returns {Record<string, string>}
 */
export function getFxPresetSelectOptions() {
    const out = {
        '': game.i18n.localize('MARVEL_MULTIVERSE.FX.ModeAuto'),
        [FX_OVERRIDE_DISABLED]: game.i18n.localize('MARVEL_MULTIVERSE.FX.ModeDisabled'),
    };
    for (const [id, preset] of Object.entries(FX_PRESETS)) {
        out[id] = game.i18n.has(preset.labelKey)
            ? game.i18n.localize(preset.labelKey)
            : id;
    }
    return out;
}

/**
 * Register all token-effects hooks once during system initialization.
 */
export function registerFxHooks() {
    if (registered) return;
    registered = true;

    Hooks.on('marvel-multiverse.usePower', (payload) => {
        // Fire-and-forget so visual effects never block or fail item.roll() (Art. 2 & RF-014)
        void playPowerFx(payload).catch(() => {});
    });

    Hooks.on('createActiveEffect', (effect) => {
        const actor = effect?.parent;
        if (!(actor instanceof Actor)) return;
        for (const statusId of effect.statuses ?? []) {
            void syncConditionFx(actor, statusId, true).catch(() => {});
        }
    });

    Hooks.on('deleteActiveEffect', (effect) => {
        const actor = effect?.parent;
        if (!(actor instanceof Actor)) return;
        for (const statusId of effect.statuses ?? []) {
            if (!actor.statuses?.has(statusId)) {
                void syncConditionFx(actor, statusId, false).catch(() => {});
            }
        }
    });

    Hooks.on('canvasReady', () => {
        void hydrateSceneConditionFx().catch(() => {});
    });

    Hooks.once('ready', () => {
        game.socket?.on(FX_SOCKET_CHANNEL, (msg) => {
            if (msg?.type === 'mm-fx-play') {
                void executeNativeFxPayload(msg.payload).catch(() => {});
            }
        });
    });
}

export { FX_PRESETS, resolvePowerFx, resolveConditionFx, playPowerFx, syncConditionFx };
