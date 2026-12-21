/**
 * Recovering with Karma (Core Rulebook p. 19 and p. 36) and Rally Team Maneuver Lv. 2 (p. 39).
 * A Resilience (Health) or Vigilance (Focus) check against TN 10; on a success the character
 * regains Health/Focus according to the world setting `karmaRecoveryMode`.
 */

import {
    getD616DiceTotal,
    getD616Faces,
    isRollFantastic,
    isUltimateFantastic,
} from '../dice/roll.mjs';
import {
    actorLockKey,
    appendConditionNotes,
    buildD616RollOptions,
    getMessageMode,
    runExclusive,
} from './roll-support.mjs';
import { KARMA_RECOVERY_MODES, SYSTEM_ID, getKarmaRecoveryMode } from './settings.mjs';

export const RECOVERY_TN = 10;

/** Ability used by each recovery check (p. 36). */
export const RECOVERY_ABILITY = Object.freeze({ health: 'res', focus: 'vig' });

/** Statuses that forbid recovering with Karma: killed or shattered (p. 36). */
const BLOCKING_STATUSES = Object.freeze([
    ['dead', 'Dead'],
    ['shattered', 'Shattered'],
]);

/**
 * Did the recovery check succeed? A 6 M 6 is an automatic success (p. 14).
 * @param {{checkTotal: number, ultimate?: boolean, tn?: number}} args
 * @returns {boolean}
 */
export function isRecoverySuccess({ checkTotal, ultimate = false, tn = RECOVERY_TN }) {
    return Boolean(ultimate) || Number(checkTotal) >= tn;
}

/**
 * Amount regained by a recovery check.
 * - "rule": total × Rank; a Fantastic success doubles the amount.
 * - "example": dice only × Rank (no ability), never doubled — the book's Black Panther example.
 * @param {object} args
 * @param {boolean} args.success
 * @param {number} args.checkTotal   d616 + ability
 * @param {number} args.diceTotal    The three dice only (M = 6)
 * @param {number} args.rank
 * @param {boolean} args.fantastic
 * @param {'rule'|'example'} [args.mode]
 * @returns {{amount: number, detailKey: string|null, detailData: object}}
 */
export function computeRecovery({ success, checkTotal, diceTotal, rank, fantastic, mode = 'rule' }) {
    const safeRank = Math.max(1, Math.trunc(Number(rank) || 1));
    if (!success) return { amount: 0, detailKey: null, detailData: {} };
    if (mode === KARMA_RECOVERY_MODES.EXAMPLE) {
        const dice = Math.max(0, Number(diceTotal) || 0);
        return {
            amount: dice * safeRank,
            detailKey: 'MARVEL_MULTIVERSE.Karma.DetailExample',
            detailData: { dice, rank: safeRank },
        };
    }
    const total = Math.max(0, Number(checkTotal) || 0);
    const doubled = Boolean(fantastic);
    return {
        amount: total * safeRank * (doubled ? 2 : 1),
        detailKey: doubled
            ? 'MARVEL_MULTIVERSE.Karma.DetailRuleFantastic'
            : 'MARVEL_MULTIVERSE.Karma.DetailRule',
        detailData: { total, rank: safeRank },
    };
}

/**
 * Localized label of the first status that blocks recovery, if any.
 * @param {Actor} actor
 * @returns {string|null}
 */
export function getRecoveryBlocker(actor) {
    const statuses = actor?.statuses;
    if (!statuses?.size) return null;
    for (const [id, key] of BLOCKING_STATUSES) {
        if (statuses.has(id)) return game.i18n.localize(`MARVEL_MULTIVERSE.Status.${key}`);
    }
    return null;
}

/**
 * Make a recovery check for Health or Focus, post it to chat, then update the actor.
 * The Karma (when spent) is debited even on a failed check, but only after the message exists.
 * One recovery runs at a time per actor (the resource lock shared with Focus/Karma spending), and
 * Karma and the resource are read only after the lock is held, so a double click cannot spend the
 * same Karma twice. Never call it while holding that lock (e.g. from inside `Actor#spendFocus`).
 * @param {Actor} actor
 * @param {'health'|'focus'} resourceKey
 * @param {object} [options]
 * @param {boolean} [options.spendKarma=true]  false for Rally Lv. 2 ("as if they had spent a Karma")
 * @param {string} [options.title]             Card title
 * @returns {Promise<{success: boolean, amount: number, roll: Roll}|null>}
 */
export async function rollRecovery(actor, resourceKey, options = {}) {
    if (!actor || !RECOVERY_ABILITY[resourceKey]) return null;
    return runExclusive(actorLockKey(actor), () => performRecovery(actor, resourceKey, options));
}

/**
 * Body of {@link rollRecovery}; runs while the actor lock is held.
 * @param {Actor} actor
 * @param {'health'|'focus'} resourceKey
 * @param {object} [options]
 * @param {boolean} [options.spendKarma=true]
 * @param {string} [options.title]
 * @returns {Promise<{success: boolean, amount: number, roll: Roll}|null>}
 */
async function performRecovery(actor, resourceKey, { spendKarma = true, title = '' } = {}) {
    const i18n = game.i18n;

    const blocker = getRecoveryBlocker(actor);
    if (blocker) {
        ui.notifications?.warn(
            i18n.format('MARVEL_MULTIVERSE.Karma.RecoveryBlocked', { actor: actor.name, status: blocker })
        );
        return null;
    }

    const karma = Number(actor.system?.karma?.value) || 0;
    if (spendKarma && karma < 1) {
        ui.notifications?.warn(i18n.format('MARVEL_MULTIVERSE.Karma.NoKarma', { actor: actor.name }));
        return null;
    }

    const abilityKey = RECOVERY_ABILITY[resourceKey];
    const isFocus = resourceKey === 'focus';
    const resourceLabel = i18n.localize(isFocus ? 'MARVEL_MULTIVERSE.Sheet.Focus' : 'MARVEL_MULTIVERSE.Sheet.Health');
    const abilityLabel = actor.system?.abilities?.[abilityKey]?.label || abilityKey;

    // p. 36: unconscious or demoralized characters can still recover, so no "cannot act" warning here;
    // Edge/Trouble from conditions (e.g. Demoralized) still apply to the check.
    const condInfo = { ...(actor.getRollConditionInfo?.({ abilityKey }) ?? {}), incapacitated: [] };
    const roll = new CONFIG.Dice.MarvelMultiverseRoll(
        `{1d6,1dm,1d6} + @${abilityKey}.value`,
        actor.getRollData(),
        buildD616RollOptions(condInfo)
    );
    await roll.evaluate();

    const faces = getD616Faces(roll);
    const success = isRecoverySuccess({
        checkTotal: roll.total,
        ultimate: !roll.options?.ultimateSuppressed && isUltimateFantastic(faces),
    });
    const { amount, detailKey, detailData } = computeRecovery({
        success,
        checkTotal: roll.total,
        diceTotal: getD616DiceTotal(roll),
        rank: actor.system?.attributes?.rank?.value,
        fantastic: isRollFantastic(roll),
        mode: getKarmaRecoveryMode(),
    });

    const max = Number(actor.system?.[resourceKey]?.max) || 0;
    const current = Number(actor.system?.[resourceKey]?.value) || 0;
    const next = amount > 0 ? Math.max(current, Math.min(max, current + amount)) : current;

    let flavor = i18n.format('MARVEL_MULTIVERSE.Karma.RecoveryCheck', {
        resource: resourceLabel,
        ability: abilityLabel,
    });
    flavor = appendConditionNotes(flavor, condInfo, { actorName: actor.name, roll });
    flavor += success
        ? `<br/><strong>${i18n.format('MARVEL_MULTIVERSE.Karma.RecoverySuccess', {
              amount: next - current,
              resource: resourceLabel,
              current: next,
              max,
              detail: i18n.format(detailKey, detailData),
          })}</strong>`
        : `<br/><strong>${i18n.format('MARVEL_MULTIVERSE.Karma.RecoveryFailure', { total: roll.total })}</strong>`;
    if (spendKarma) {
        flavor += `<br/><em>${i18n.format('MARVEL_MULTIVERSE.Karma.RecoveryKarmaSpent', { remaining: karma - 1 })}</em>`;
    }
    flavor += `<br/><em>${i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryActionReminder')}</em>`;

    await roll.toMessage(
        {
            speaker: ChatMessage.getSpeaker({ actor }),
            title: title || i18n.localize(isFocus ? 'MARVEL_MULTIVERSE.Karma.RecoveryFocus' : 'MARVEL_MULTIVERSE.Karma.RecoveryHealth'),
            flavor,
            flags: { [SYSTEM_ID]: { recovery: true, actorId: actor.id ?? null } },
        },
        { messageMode: getMessageMode() }
    );

    const update = {};
    // Re-read right before the update (the lock serializes every spender that goes through it).
    if (spendKarma) update['system.karma.value'] = Math.max(0, (Number(actor.system?.karma?.value) || 0) - 1);
    if (next !== current) update[`system.${resourceKey}.value`] = next;
    if (Object.keys(update).length) await actor.update(update);
    if (next !== current && typeof actor.syncDamageStatuses === 'function') {
        await actor.syncDamageStatuses(isFocus, next, max || 10);
    }

    return { success, amount: next - current, roll };
}
