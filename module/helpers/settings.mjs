/**
 * World settings of the system. Registered during `init`.
 * API: ClientSettings#register (Foundry v14.367, client/helpers/client-settings.mjs:125);
 * choice labels are localized by the settings form (templates/settings/config-category.hbs uses
 * `formGroup ... localize=true`, client/applications/forms/fields.mjs:319).
 */

export const SYSTEM_ID = 'marvel-multiverso-rpg';

export const SETTING_KEYS = Object.freeze({
    karmaRecoveryMode: 'karmaRecoveryMode',
    ultimateUniverse: 'ultimateUniverse',
    sheetDarkMode: 'sheetDarkMode',
});

export const DEFAULT_ULTIMATE_UNIVERSE = '616';

/**
 * Karma recovery modes (Core Rulebook p. 36). "rule" follows the rule text (check vs TN 10,
 * total × Rank, a Fantastic success doubles); "example" follows the book's worked example
 * (only the dice × Rank, no ability, no doubling).
 */
export const KARMA_RECOVERY_MODES = Object.freeze({ RULE: 'rule', EXAMPLE: 'example' });

/** Register the system settings. */
export function registerSystemSettings() {
    game.settings.register(SYSTEM_ID, SETTING_KEYS.karmaRecoveryMode, {
        name: 'MARVEL_MULTIVERSE.Settings.KarmaRecoveryMode.Name',
        hint: 'MARVEL_MULTIVERSE.Settings.KarmaRecoveryMode.Hint',
        scope: 'world',
        config: true,
        type: String,
        choices: {
            [KARMA_RECOVERY_MODES.RULE]: 'MARVEL_MULTIVERSE.Settings.KarmaRecoveryMode.Rule',
            [KARMA_RECOVERY_MODES.EXAMPLE]: 'MARVEL_MULTIVERSE.Settings.KarmaRecoveryMode.Example',
        },
        default: KARMA_RECOVERY_MODES.RULE,
    });

    game.settings.register(SYSTEM_ID, SETTING_KEYS.ultimateUniverse, {
        name: 'MARVEL_MULTIVERSE.Settings.UltimateUniverse.Name',
        hint: 'MARVEL_MULTIVERSE.Settings.UltimateUniverse.Hint',
        scope: 'world',
        config: true,
        type: String,
        default: DEFAULT_ULTIMATE_UNIVERSE,
    });

    game.settings.register(SYSTEM_ID, SETTING_KEYS.sheetDarkMode, {
        name: 'MARVEL_MULTIVERSE.Settings.SheetDarkMode.Name',
        hint: 'MARVEL_MULTIVERSE.Settings.SheetDarkMode.Hint',
        scope: 'client',
        config: true,
        type: Boolean,
        default: false,
        onChange: (value) => applyDarkModeToOpenSheets(Boolean(value)),
    });
}

/**
 * Whether the current client enabled Dark Mode for Marvel Multiverso sheets.
 * @returns {boolean}
 */
export function isSheetDarkMode() {
    try {
        return Boolean(game.settings.get(SYSTEM_ID, SETTING_KEYS.sheetDarkMode));
    } catch {
        return false;
    }
}

/**
 * Apply or remove the `.mm-dark-mode` class on every open system sheet immediately.
 * @param {boolean} enabled
 */
export function applyDarkModeToOpenSheets(enabled) {
    if (typeof document === 'undefined') return;
    for (const el of document.querySelectorAll('.marvel-multiverse.sheet')) {
        el.classList.toggle('mm-dark-mode', Boolean(enabled));
    }
}

/**
 * Toggle the client Dark Mode setting and update open sheets immediately.
 * @returns {Promise<boolean>}
 */
export async function toggleSheetDarkMode() {
    const next = !isSheetDarkMode();
    applyDarkModeToOpenSheets(next);
    try {
        await game.settings.set(SYSTEM_ID, SETTING_KEYS.sheetDarkMode, next);
    } catch {
        // Fallback when settings are unavailable in isolated tests
    }
    return next;
}

/**
 * Parse a 3-digit Ultimate Fantastic universe code (digits 1-6; middle "M" maps to 1).
 * Falls back to Earth-616 ("616" -> [6, 1, 6]) when empty or invalid.
 * @param {unknown} raw
 * @returns {{code: string, digits: [number, number, number]}}
 */
export function parseUltimateUniverse(raw) {
    const cleaned = String(raw ?? '')
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '');
    if (cleaned.length === 3) {
        const normalized = `${cleaned[0]}${cleaned[1] === 'M' ? '1' : cleaned[1]}${cleaned[2]}`;
        if (/^[1-6]{3}$/.test(normalized)) {
            return {
                code: normalized,
                digits: [Number(normalized[0]), Number(normalized[1]), Number(normalized[2])],
            };
        }
    }
    return { code: DEFAULT_ULTIMATE_UNIVERSE, digits: [6, 1, 6] };
}

/**
 * The configured Ultimate Fantastic universe code for this world (defaults to "616").
 * @returns {{code: string, digits: [number, number, number]}}
 */
export function getUltimateUniverse() {
    try {
        return parseUltimateUniverse(game.settings.get(SYSTEM_ID, SETTING_KEYS.ultimateUniverse));
    } catch {
        return parseUltimateUniverse(DEFAULT_ULTIMATE_UNIVERSE);
    }
}

/**
 * The configured Karma recovery mode; falls back to the rule text.
 * @returns {'rule'|'example'}
 */
export function getKarmaRecoveryMode() {
    try {
        const value = game.settings.get(SYSTEM_ID, SETTING_KEYS.karmaRecoveryMode);
        return value === KARMA_RECOVERY_MODES.EXAMPLE
            ? KARMA_RECOVERY_MODES.EXAMPLE
            : KARMA_RECOVERY_MODES.RULE;
    } catch {
        return KARMA_RECOVERY_MODES.RULE;
    }
}
