/**
 * Combatant that rolls initiative through the actor's d616 initiative roll (A-15).
 * Core Rulebook p. 20 and p. 27–28: initiative is a d616 + Initiative Modifier; an "E" gives Edge,
 * and a character surprised at the start of combat has Trouble on the initiative check.
 * Foundry v14.367: Combat#rollInitiative calls `combatant.getInitiativeRoll(formula)` and then
 * `roll.evaluate()` (client/documents/combat.mjs:384-437); the core implementation builds a plain
 * Roll with `Roll.create` (client/documents/combatant.mjs:138-142).
 * @extends {Combatant}
 */
export class MarvelMultiverseCombatant extends Combatant {
    /** @override */
    getInitiativeRoll(formula) {
        const actor = this.actor;
        if (typeof actor?.getInitiativeRoll === 'function') {
            return actor.getInitiativeRoll({ formula: formula || this._getInitiativeFormula() });
        }
        return super.getInitiativeRoll(formula);
    }
}
