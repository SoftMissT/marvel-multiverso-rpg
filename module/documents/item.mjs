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
        if (this.type !== 'power' || !this.actor) return '';
        const match = String(this.system.cost ?? '').match(/\d+/);
        const cost = match ? Number(match[0]) : 0;
        if (!Number.isFinite(cost) || cost <= 0) return '';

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
            return '';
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
            return '';
        }

        const remaining = current - cost;
        await this.actor.update({ 'system.focus.value': remaining });
        return game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusCostSpent', {
            cost,
            remaining,
        });
    }

    /**
     * Handle clickable rolls.
     * @param {Event} event   The originating click event
     * @private
     */
    async roll() {
        const focusNote = await this.spendFocusCost();

        // Initialize chat data.
        const speaker = ChatMessage.getSpeaker({ actor: this.actor });
        const rollMode = game.settings.get('core', 'rollMode');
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

        ChatMessage.create({
            speaker: speaker,
            rollMode: rollMode,
            flavor: label,
            content: `<div>${this.system.description}</div><div>${
                this.system.effect ? this.system.effect : ''
            }</div>`,
        });

        if (this.system.formula && this.system.ability) {
            // Retrieve roll data and use derived formula (includes + @ability.value).
            const rollData = this.getRollData();
            const formula = this.formula || `${this.system.formula} + @${this.system.ability}.value`;
            const roll = new CONFIG.Dice.MarvelMultiverseRoll(formula, rollData.actor);
            const modLabel = `${label}, [ability] ${this.system.ability}`;

            await roll.toMessage(
                {
                    title: this.name,
                    speaker: speaker,
                    rollMode: rollMode,
                    flavor: modLabel,
                    flags: {
                        'marvel-multiverso-rpg': {
                            itemId: this.id,
                            actorId: this.actor?.id ?? null,
                        },
                    },
                },
                { rollMode: rollMode, itemId: this._id }
            );

            if (this.system.attack) {
                Hooks.callAll('marvel-multiverse.rollAttack', this, roll);
                Hooks.callAll('marvel-multiverse.calcDamage', this, roll);
            }
            return roll;
        }
    }
}
