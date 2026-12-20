/**
 * World settings of the system. Registered during `init`.
 * API: ClientSettings#register (Foundry v14.367, client/helpers/client-settings.mjs:125);
 * choice labels are localized by the settings form (templates/settings/config-category.hbs uses
 * `formGroup ... localize=true`, client/applications/forms/fields.mjs:319).
 */

export const SYSTEM_ID = 'marvel-multiverso-rpg';

export const SETTING_KEYS = Object.freeze({
    karmaRecoveryMode: 'karmaRecoveryMode',
});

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
