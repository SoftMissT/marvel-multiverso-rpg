import {
    actorLockKey,
    appendConditionNotes,
    buildD616RollOptions,
    commitResourceSpend,
    escapeText,
    getMessageMode,
    runExclusive,
} from '../helpers/roll-support.mjs';
import { hasTeamManeuver, resolveOffensiveFantastic } from '../helpers/team-maneuver.mjs';

/**
 * Extend the basic Item with some very simple modifications.
 * @extends {Item}
 */
export class MarvelMultiverseItem extends Item {
    /**
     * Augment the basic Item data model with additional dynamic data.
     */
    prepareData() {
        // As with the actor class, items are documents that can have their data
        // preparation methods overridden (such as prepareBaseData()).
        super.prepareData();
    }

    prepareDerivedData() {
        super.prepareDerivedData();
        // Build the formula
        this.formula =
            this.system.ability && this.system.formula
                ? `${this.system.formula} + @${this.system.ability}.value`
                : '';
    }

    /**
     * Prepare a data object which defines the data schema used by dice roll commands against this Item
     * @override
     */
    getRollData() {
        // Starts off by populating the roll data with `this.system`
        const rollData = { ...super.getRollData() };

        // Quit early if there's no parent actor
        if (!this.actor) return rollData;

        // If present, add the actor's roll data
        rollData.actor = this.actor.getRollData();

        return rollData;
    }

    /**
     * Deduct numeric Focus cost from the parent actor when activating a power.
     * Core Rulebook p. 81 ("Spending Focus"):
     * - Cannot spend more than 5 × Rank Focus at once.
     * - Cannot voluntarily spend Focus that would reduce current Focus below 1.
     * @returns {Promise<string>} Localized summary note for chat, or empty string.
     */
    async spendFocusCost() {
        if (!this._getFocusCost()) return '';
        return runExclusive(actorLockKey(this.actor), async () => {
            const plan = this._prepareFocusCost();
            if (!plan) return '';
            return (await this._commitFocusCost(plan)) ? plan.note : '';
        });
    }

    /**
     * Numeric Focus cost of this power when it belongs to an actor, otherwise 0.
     * @returns {number}
     * @protected
     */
    _getFocusCost() {
        if (this.type !== 'power' || !this.actor) return 0;
        const match = String(this.system.cost ?? '').match(/\d+/);
        const cost = match ? Number(match[0]) : 0;
        return Number.isFinite(cost) && cost > 0 ? cost : 0;
    }

    /**
     * Validate the numeric Focus cost without changing the actor (warnings are shown here).
     * @returns {{cost: number, remaining: number, note: string}|null}
     * @protected
     */
    _prepareFocusCost() {
        const cost = this._getFocusCost();
        if (!cost) return null;

        const rank = Math.max(1, Number(this.actor.system.attributes?.rank?.value) || 1);
        const maxPerUse = rank * 5;
        if (cost > maxPerUse) {
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusExceedsRankCap', {
                    actor: this.actor.name,
                    power: this.name,
                    cost,
                    max: maxPerUse,
                    rank,
                })
            );
            return null;
        }

        const current = Number(this.actor.system.focus?.value) || 0;
        if (current - cost < 1) {
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusInsufficient', {
                    actor: this.actor.name,
                    power: this.name,
                    cost,
                    current,
                })
            );
            return null;
        }

        const remaining = current - cost;
        const note = game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusCostSpent', {
            cost,
            remaining,
        });
        return { cost, remaining, note };
    }

    /**
     * Deduct a Focus cost prepared by {@link _prepareFocusCost}. The current Focus is re-read right
     * before the update and the spend is refused if less than 1 would be left (p. 81). The caller must
     * hold the actor lock (`runExclusive(actorLockKey(actor))`), as {@link roll} does.
     * @param {{cost: number}|null} plan
     * @returns {Promise<boolean>} Whether the Focus was spent.
     * @protected
     */
    async _commitFocusCost(plan) {
        if (!plan || !this.actor) return false;
        const result = await commitResourceSpend(this.actor, 'system.focus.value', plan.cost, {
            minRemaining: 1,
        });
        if (!result.ok) {
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusInsufficient', {
                    actor: this.actor.name,
                    power: this.name,
                    cost: plan.cost,
                    current: result.previous,
                })
            );
        }
        return result.ok;
    }

    /**
     * Roll this item: description card, then the d616 check (if any). Focus is spent only after
     * the roll message exists. The actor sheet delegates power rolls here so every attack goes
     * through the same pipeline (conditions, Team Maneuvers, message mode).
     * A power with a Focus cost holds the actor's resource lock for the whole roll, so a double click
     * cannot validate the same Focus twice: the second roll re-checks after the first one has spent.
     * @param {object} [options]
     * @param {string} [options.fallbackFormula]  d616 formula used when the item has an ability but
     *                                            no formula of its own (sheet power buttons).
     * @returns {Promise<Roll|void>}
     */
    roll(options = {}) {
        if (!this._getFocusCost()) return this._performRoll(options);
        return runExclusive(actorLockKey(this.actor), () => this._performRoll(options));
    }

    /**
     * Body of {@link roll}; never takes the actor lock itself.
     * @param {object} [options]
     * @param {string} [options.fallbackFormula]
     * @returns {Promise<Roll|void>}
     * @protected
     */
    async _performRoll({ fallbackFormula = '' } = {}) {
        // Focus is validated now but only deducted after the chat messages exist (A-01).
        const focusPlan = this._prepareFocusCost();
        const focusNote = focusPlan?.note ?? '';

        // Initialize chat data. v14: visibility comes from `core.messageMode` (A-23).
        const speaker = ChatMessage.getSpeaker({ actor: this.actor });
        const messageMode = getMessageMode();
        const abilityKey = CONFIG.MARVEL_MULTIVERSE.abilities[this.system.ability];
        const abilityLabel = abilityKey
            ? game.i18n.localize(abilityKey)
            : (CONFIG.MARVEL_MULTIVERSE.damageAbility[this.system.ability] ??
              this.system.ability ??
              '');
        const itemTypeLabel = game.i18n.localize(`TYPES.Item.${this.type}`) || this.type;
        let label = abilityLabel
            ? `${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Ability')}: ${abilityLabel}<br/>${itemTypeLabel}: ${this.name}`
            : `${itemTypeLabel}: ${this.name}`;
        if (this.system.damageType) {
            const dmgKey = `MARVEL_MULTIVERSE.DamageType.${this.system.damageType}`;
            const dmgLabel = game.i18n.has(dmgKey)
                ? game.i18n.localize(dmgKey)
                : this.system.damageType;
            label = `${label}<br/>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.DamageType')}: ${dmgLabel}`;
        }
        if (focusNote) {
            label = `${label}<br/>${focusNote}`;
        }

        const descriptionData = {
            speaker: speaker,
            flavor: label,
            content: `<div>${this.system.description}</div><div>${
                this.system.effect ? this.system.effect : ''
            }</div>`,
        };

        const baseFormula = this.system.formula || fallbackFormula;
        const canRoll = Boolean(baseFormula && this.system.ability);
        if (canRoll && !this.actor) {
            // Without an owning actor there is no `@ability.value` to resolve: show the card only.
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.Sheet.RollNeedsActor', { item: escapeText(this.name) })
            );
        }
        if (canRoll && this.actor) {
            // Retrieve roll data and use derived formula (includes + @ability.value).
            const rollData = this.getRollData();
            const formula =
                (this.system.formula && this.formula) ||
                `${baseFormula} + @${this.system.ability}.value`;
            const isAttack = Boolean(this.system.attack);
            const isCloseAttack = isAttack && this.system.attackKind === 'close';
            const isRangedAttack = isAttack && this.system.attackKind === 'ranged';
            const targetActors = Array.from(game.user?.targets ?? [])
                .map((t) => t.actor)
                .filter(Boolean);
            const condInfo = this.actor?.getRollConditionInfo?.({
                abilityKey: this.system.ability,
                isCloseAttack,
                isRangedAttack,
                isAttack,
                targetActors,
                itemEdgeMode: this.system.attackEdgeMode,
                itemName: this.name,
            }) ?? { troubleReasons: [], edgeReasons: [], reminders: [], incapacitated: [], edgeMode: 0 };

            // p. 15: net Trouble is applied while evaluating; net Edge stays a choice in the chat card.
            const roll = new CONFIG.Dice.MarvelMultiverseRoll(
                formula,
                rollData.actor,
                buildD616RollOptions(condInfo)
            );
            await roll.evaluate();
            label = appendConditionNotes(label, condInfo, { actorName: this.actor?.name, roll });

            // Core Rulebook p. 39: Offensive Team Maneuver Lv. 3 turns the Marvel die into a Fantastic
            // success on attacks this round against targets of equal or higher rank.
            const offensive = resolveOffensiveFantastic(this.actor, { isAttack, targetActors });
            const forcedFantastic = offensive.apply && roll.applyForcedFantastic();
            if (forcedFantastic) {
                label += `<br/><strong>${game.i18n.localize('MARVEL_MULTIVERSE.fantasticRoll')}! (${game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.OffensiveLv3')})</strong>`;
                if (offensive.unverified) {
                    label += `<br/><em>${game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.OffensiveLv3NoTarget')}</em>`;
                }
            } else if (offensive.blockedByRank) {
                label += `<br/><em>${game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.OffensiveLv3RankBlocked')}</em>`;
            }
            // Offensive Lv. 2 (p. 39): reroll all the dice of an attack this round, keep the better.
            const offensiveReroll = isAttack && hasTeamManeuver(this.actor, 'offensive', 2);
            if (offensiveReroll) {
                label += `<br/><em>${game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.OffensiveLv2Available')}</em>`;
            }
            const modLabel = `${label}, [ability] ${this.system.ability}`;

            const targetDefKey = this.system.attackTarget || this.system.ability || 'mle';
            const targets = Array.from(game.user?.targets ?? [])
                .map((token) => {
                    const targetActor = token.actor;
                    if (!targetActor) return null;
                    const ac = Number(targetActor.system?.abilities?.[targetDefKey]?.defense) || 10;
                    const autoHit = Boolean(
                        isCloseAttack &&
                            (targetActor.statuses?.has('unconscious') ||
                                targetActor.statuses?.has('paralyzed'))
                    );
                    return {
                        name: token.name || targetActor.name,
                        img: token.document?.texture?.src || targetActor.img,
                        ac,
                        autoHit,
                        uuid: token.document?.uuid || targetActor.uuid,
                        defenseAbility: targetDefKey,
                    };
                })
                .filter(Boolean);

            await ChatMessage.create(descriptionData, { messageMode });
            await roll.toMessage(
                {
                    title: this.name,
                    speaker: speaker,
                    flavor: modLabel,
                    flags: {
                        'marvel-multiverso-rpg': {
                            itemId: this.id,
                            actorId: this.actor?.id ?? null,
                            targets,
                            ...(offensiveReroll ? { offensiveReroll: 'available' } : {}),
                        },
                    },
                },
                { messageMode, itemId: this._id }
            );

            // A boolean flag left by older versions is single use; it is consumed after the message.
            if (forcedFantastic && offensive.legacy) {
                await this.actor.unsetFlag('marvel-multiverso-rpg', 'forceFantastic');
            }
            await this._commitFocusCost(focusPlan);

            if (this.system.attack) {
                Hooks.callAll('marvel-multiverse.rollAttack', this, roll);
                Hooks.callAll('marvel-multiverse.calcDamage', this, roll);
            }
            if (this.type === 'power') {
                this._emitUsePowerHook(roll);
            }
            return roll;
        }

        await ChatMessage.create(descriptionData, { messageMode });
        await this._commitFocusCost(focusPlan);
        if (this.type === 'power') {
            this._emitUsePowerHook(null);
        }
    }

    /**
     * Emit the unified `marvel-multiverse.usePower` hook once from the triggering client
     * for every power activation (both attack and non-attack powers, such as Teleportation).
     * @param {Roll|null} roll
     * @protected
     */
    _emitUsePowerHook(roll = null) {
        const token =
            this.actor?.getActiveTokens?.(true, false)?.[0] ??
            globalThis.canvas?.tokens?.controlled?.find((t) => t.actor?.id === this.actor?.id) ??
            null;
        const targets = Array.from(globalThis.game?.user?.targets ?? []);
        const element =
            String(this.system?.element || '').trim() ||
            (this.system?.isElemental ? String(this.actor?.system?.defaultElement || '').trim() : '');
        Hooks.callAll('marvel-multiverse.usePower', {
            actor: this.actor,
            item: this,
            token,
            targets,
            element,
            roll,
        });
    }
}
