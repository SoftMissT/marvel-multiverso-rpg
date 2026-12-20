/**
 * End-of-turn automation for Ablaze / Bleeding (Core Rulebook p. 37), driven by the public
 * Foundry v14 hook `combatTurnChange(combat, prior, current)`, which fires on every client
 * after the Combat update. Only the designated active GM acts, and only when the encounter
 * moves forward, so ticks are not duplicated across GMs/Assistants nor fired on rewind.
 */

/**
 * Did the encounter advance past the prior turn (strictly forward, combat already started)?
 * Re-sorting initiative (same round and turn, different combatant) is not an advance.
 * @param {{round: number, turn: number|null, combatantId: string|null}} prior
 * @param {{round: number, turn: number|null}} current
 * @returns {boolean}
 */
export function isTurnAdvance(prior, current) {
    if (!prior?.combatantId || !current) return false;
    if (!(prior.round >= 1)) return false;
    if (current.round > prior.round) return true;
    return current.round === prior.round && current.turn > prior.turn;
}

/**
 * Handler for the `combatTurnChange` hook.
 * @param {Combat} combat
 * @param {object} prior     CombatHistoryData before the change
 * @param {object} current   CombatHistoryData after the change
 * @returns {Promise<void>}
 */
export async function onCombatTurnChange(combat, prior, current) {
    if (!game.users?.activeGM?.isSelf) return;
    if (!isTurnAdvance(prior, current)) return;
    const actor = combat?.combatants?.get(prior.combatantId)?.actor;
    if (typeof actor?.applyTurnEndConditions === 'function') {
        await actor.applyTurnEndConditions();
    }
}
