/**
 * Team Maneuver state (Core Rulebook p. 38–39). A maneuver is activated at the start of a round and
 * its benefits last "this round": the ActiveEffect created on activation is stamped with the combat
 * and round, and only counts while that round is current (and while v14 has not expired it).
 */

import { SYSTEM_ID } from './settings.mjs';

/**
 * Flags written on the Team Maneuver ActiveEffect at activation.
 * @param {string} type
 * @param {number} level
 * @param {Combat|null} [combat]
 * @returns {object}
 */
export function teamManeuverFlags(type, level, combat = globalThis.game?.combat) {
    return {
        teamManeuver: true,
        maneuverType: String(type),
        maneuverLevel: Number(level) || 0,
        ...roundStamp(combat),
    };
}

/**
 * ActiveEffect duration of a Team Maneuver: its benefits last "this round" (p. 38–39), so the effect
 * must expire at the end of the round in which it was activated.
 * Foundry v14.367 expires an effect when its remaining duration is <= 0 AND its expiry event fires
 * (client/helpers/active-effect-registry.mjs:132-133); for rounds, remaining = value − (round − start round)
 * (client/documents/active-effect.mjs:443-449). With `value: 0` and `expiry: "roundEnd"` it expires at the
 * end of the activation round. The previous `{value: 1, expiry: "turnStart"}` lasted into the next round,
 * until the turn of the combatant active at creation (`start.combatant`, active-effect.mjs:942, 962-970).
 * `remaining = 0` during the activation round does not switch the DR off: `isSuppressed` reads the stored
 * `duration.expired` (active-effect.mjs:191-192; schema common/documents/active-effect.mjs:66), which only the
 * registry sets once the expiry event fires (active-effect-registry.mjs:132-133, 146, 160-166; default
 * `expiryAction: "update"`, client/config.mjs:2057). `value: 0` is finite, so the effect counts as temporary
 * (active-effect.mjs:225-226) and is tracked.
 * Expiry is performed by the active GM only (active-effect-registry.mjs:146); the round stamp in the flags
 * still keeps the Offensive benefits to the activation round without a GM.
 * @returns {{value: number, units: string, expiry: string}}
 */
export function teamManeuverDuration() {
    return { value: 0, units: 'rounds', expiry: 'roundEnd' };
}

/**
 * Pure mirror of the v14.367 expiry decision for a rounds-based ActiveEffect, used to check the duration
 * chosen above. `roundEnd`/`turnEnd` do not recompute the remaining duration
 * (active-effect-registry.mjs:120), so they use the round of the last refresh.
 * @param {{value: number, units: string, expiry: string}} duration
 * @param {object} event
 * @param {string} event.type                  "roundStart" | "roundEnd" | "turnStart" | "turnEnd"
 * @param {number} event.round                 Combat round when the event fires
 * @param {number} event.startRound            Round stored in the effect's `start.round`
 * @param {number} [event.preparedRound]       Round of the last duration refresh (defaults to `round`)
 * @param {boolean} [event.isStartCombatantTurn]  For turn events: is it the turn of `start.combatant`
 * @returns {boolean}
 */
export function roundEffectExpires(duration, { type, round, startRound, preparedRound = round, isStartCombatantTurn = false }) {
    if (duration?.units !== 'rounds' || !Number.isFinite(duration?.value)) return false;
    const refreshedRound = ['roundEnd', 'turnEnd'].includes(type) ? preparedRound : round;
    const remaining = duration.value - (refreshedRound - startRound);
    if (remaining > 0 || type !== duration.expiry) return false;
    if (type === 'turnStart' || type === 'turnEnd') return Boolean(isStartCombatantTurn);
    return true;
}

/**
 * Stamp for "this round". Outside of a started combat both fields are null.
 * @param {Combat|null} [combat]
 * @returns {{combatId: string|null, round: number|null}}
 */
export function roundStamp(combat = globalThis.game?.combat) {
    if (combat?.started) return { combatId: combat.id, round: combat.round };
    return { combatId: null, round: null };
}

/**
 * Is a round stamp still the current round? Only stamps taken in a started combat count: a Team
 * Maneuver is activated at the start of a round (p. 38), so it never applies outside combat.
 * @param {{combatId: string|null, round: number|null}|null} stamp
 * @param {Combat|null} [combat]
 * @returns {boolean}
 */
export function isStampCurrent(stamp, combat = globalThis.game?.combat) {
    if (!stamp?.combatId) return false;
    return Boolean(combat?.started && combat.id === stamp.combatId && combat.round === stamp.round);
}

/**
 * Can a Team Maneuver be activated now? Rounds only exist in a started combat (p. 38).
 * @param {Combat|null} [combat]
 * @returns {boolean}
 */
export function canActivateTeamManeuver(combat = globalThis.game?.combat) {
    return Boolean(combat?.started);
}

/**
 * The Team Maneuver active on an actor this round, if any.
 * @param {Actor} actor
 * @param {Combat|null} [combat]
 * @returns {{type: string, level: number, effect: ActiveEffect}|null}
 */
export function getActiveTeamManeuver(actor, combat = globalThis.game?.combat) {
    const effects = actor?.effects;
    if (!effects) return null;
    for (const effect of effects) {
        if (effect?.disabled || effect?.active === false) continue;
        const flags = effect?.flags?.[SYSTEM_ID];
        if (!flags?.teamManeuver || !flags.maneuverType) continue;
        const stamp = { combatId: flags.combatId ?? null, round: flags.round ?? null };
        if (!isStampCurrent(stamp, combat)) continue;
        return { type: String(flags.maneuverType), level: Number(flags.maneuverLevel) || 0, effect };
    }
    return null;
}

/**
 * Is the given Team Maneuver type/level active on the actor this round?
 * @param {Actor} actor
 * @param {string} type
 * @param {number} level
 * @param {Combat|null} [combat]
 * @returns {boolean}
 */
export function hasTeamManeuver(actor, type, level, combat) {
    const tm = getActiveTeamManeuver(actor, combat);
    return Boolean(tm && tm.type === type && tm.level === level);
}

const rankOf = (actor) => Math.max(1, Number(actor?.system?.attributes?.rank?.value) || 1);

/**
 * Offensive Lv. 3 (p. 39): on any attack this round against targets of equal or higher rank, the
 * Marvel die can become a Fantastic success. A boolean `forceFantastic` actor flag left by older
 * versions is honoured once (single use, as it was before).
 * @param {Actor} actor
 * @param {object} [context]
 * @param {boolean} [context.isAttack]
 * @param {Actor[]} [context.targetActors]
 * @param {Combat|null} [context.combat]
 * @returns {{apply: boolean, legacy: boolean, unverified: boolean, blockedByRank: boolean}}
 */
export function resolveOffensiveFantastic(actor, { isAttack = false, targetActors = [], combat } = {}) {
    const none = { apply: false, legacy: false, unverified: false, blockedByRank: false };
    if (!isAttack || !actor) return none;
    const legacy = actor.getFlag?.(SYSTEM_ID, 'forceFantastic') === true;
    const active = legacy || hasTeamManeuver(actor, 'offensive', 3, combat);
    if (!active) return none;

    const targets = (targetActors ?? []).filter(Boolean);
    const attackerRank = rankOf(actor);
    if (targets.some((target) => rankOf(target) < attackerRank)) {
        return { ...none, legacy, blockedByRank: true };
    }
    return { apply: true, legacy, unverified: targets.length === 0, blockedByRank: false };
}
