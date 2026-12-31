/**
 * Pure preset resolution for Marvel Multiverso RPG token effects.
 * Zero Foundry globals — runnable directly via `node --test` (Constitution Art. 9).
 */

import {
    CONDITION_FX_PRESETS,
    FX_OVERRIDE_DISABLED,
    FX_PRESETS,
    POWERSET_PRESET_MAP,
} from './presets.mjs';

const ELEMENT_ALIASES = Object.freeze({
    air: 'air',
    ar: 'air',
    earth: 'earth',
    terra: 'earth',
    electricity: 'electricity',
    eletricidade: 'electricity',
    lightning: 'electricity',
    raio: 'electricity',
    energy: 'energy',
    energia: 'energy',
    fire: 'fire',
    fogo: 'fire',
    flame: 'fire',
    chamas: 'fire',
    force: 'force',
    forca: 'force',
    hellfire: 'hellfire',
    fogoinfernal: 'hellfire',
    ice: 'ice',
    gelo: 'ice',
    frost: 'ice',
    iron: 'iron',
    ferro: 'iron',
    metal: 'iron',
    sound: 'sound',
    som: 'sound',
    sonic: 'sound',
    water: 'water',
    agua: 'water',
    chemical: 'chemical',
    quimico: 'chemical',
    acid: 'chemical',
    acido: 'chemical',
    toxin: 'toxin',
    toxina: 'toxin',
    poison: 'toxin',
    veneno: 'toxin',
    swarm: 'swarm',
    enxame: 'swarm',
});

const NAME_KEYWORDS = Object.freeze([
    { pattern: /teleport|blink|bamf|portal|salto\s+dimensional|viagem\s+omniversal/i, presetId: 'teleport' },
    { pattern: /gelo|ice|frost|congel|crio/i, presetId: 'ice' },
    { pattern: /fogo\s+infernal|hellfire/i, presetId: 'hellfire' },
    { pattern: /fogo|fire|chama|flame|incendi/i, presetId: 'fire' },
    { pattern: /eletric|raio|relampag|lightning|thunder|trovao/i, presetId: 'electricity' },
    { pattern: /teia|web|aracnid|spider/i, presetId: 'spider' },
    { pattern: /cura|heal|regenera/i, presetId: 'healing' },
    { pattern: /telepat|mental|psiquic|mind/i, presetId: 'telepathy' },
    { pattern: /telecines|telekines/i, presetId: 'telekinesis' },
    { pattern: /escudo|shield/i, presetId: 'shield' },
]);

/**
 * Strip accents, punctuation, and whitespace for resilient key matching.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeKey(raw) {
    return String(raw ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Normalize an element string (English or PT-BR) to one of the 14 official element keys.
 * @param {unknown} raw
 * @returns {string|null}
 */
export function normalizeElementKey(raw) {
    const key = normalizeKey(raw);
    if (!key) return null;
    return ELEMENT_ALIASES[key] ?? null;
}

/**
 * Resolve the effective visual/audio preset for a power activation.
 *
 * Priority order (Requirements RF-003, RF-008, RF-012):
 * 1. Explicit item override (`system.fxPreset` or `flags['marvel-multiverso-rpg'].fxPreset`)
 *    — `'disabled'` suppresses playback completely.
 * 2. Compendium source / slug hints (e.g., teleportation powers).
 * 3. Elemental resolution (`item.system.element || actor.system.defaultElement`)
 *    for elemental powers (`isElemental` or explicit element).
 * 4. PowerSet lookup (`item.system.powerSet`).
 * 5. Localized/canonical name keyword fallback → `'generic'`.
 *
 * @param {object} payload
 * @param {object} payload.item
 * @param {object} [payload.actor]
 * @param {string} [payload.element]
 * @returns {{ preset: object, source: string, element: string|null, sfx: string } | null}
 */
export function resolvePowerFx({ item, actor = null, element = '' } = {}) {
    if (!item) return null;

    const sys = item.system ?? {};
    const flagOverride = item.flags?.['marvel-multiverso-rpg']?.fxPreset;
    const overrideRaw = String(sys.fxPreset || flagOverride || '').trim();
    const sfxOverride = String(sys.fxSfx || '').trim();

    if (overrideRaw.toLowerCase() === FX_OVERRIDE_DISABLED) {
        return null;
    }

    const wrap = (preset, source, resolvedElement = null) => ({
        preset,
        source,
        element: resolvedElement,
        sfx: sfxOverride || preset.sfx || '',
    });

    // 1. Explicit preset override on the power sheet
    if (overrideRaw && FX_PRESETS[overrideRaw]) {
        return wrap(FX_PRESETS[overrideRaw], 'override', normalizeElementKey(overrideRaw));
    }

    // 2. Compendium source / slug identity (stable across renames)
    const compSource = String(
        item._stats?.compendiumSource || item.flags?.core?.sourceId || ''
    ).toLowerCase();
    if (compSource.includes('teleport') || compSource.includes('blink')) {
        return wrap(FX_PRESETS.teleport, 'compendium');
    }

    // 3. Elemental resolution (RF-008)
    const resolvedEl =
        normalizeElementKey(element) ||
        normalizeElementKey(sys.element) ||
        (sys.isElemental ? normalizeElementKey(actor?.system?.defaultElement) : null);
    if (resolvedEl && FX_PRESETS[resolvedEl]) {
        return wrap(FX_PRESETS[resolvedEl], 'element', resolvedEl);
    }

    // 4. PowerSet lookup (first set in comma-separated list)
    const primarySet = String(sys.powerSet || '')
        .split(',')[0]
        ?.trim();
    const setKey = normalizeKey(primarySet);
    if (setKey && POWERSET_PRESET_MAP[setKey]) {
        const presetId = POWERSET_PRESET_MAP[setKey];
        if (FX_PRESETS[presetId]) {
            return wrap(FX_PRESETS[presetId], 'powerSet');
        }
    }

    // 5. Name keyword fallback (last resort, RF-003)
    const itemName = String(item.name || '');
    for (const rule of NAME_KEYWORDS) {
        if (rule.pattern.test(itemName) && FX_PRESETS[rule.presetId]) {
            return wrap(FX_PRESETS[rule.presetId], 'name');
        }
    }

    return wrap(FX_PRESETS.generic, 'fallback');
}

/**
 * Resolve the persistent Token Magic FX / native overlay preset for a status condition.
 * @param {string} statusId
 * @returns {object|null}
 */
export function resolveConditionFx(statusId) {
    const key = normalizeKey(statusId);
    if (!key) return null;
    return CONDITION_FX_PRESETS[key] ?? null;
}
