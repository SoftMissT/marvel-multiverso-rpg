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
            const isCloseAttack = Boolean(this.system.attack && this.system.attackKind === 'close');
            const isRangedAttack = Boolean(this.system.attack && this.system.attackKind === 'ranged');
            const targetActors = Array.from(game.user?.targets ?? [])
                .map((t) => t.actor)
                .filter(Boolean);
            const condInfo = this.actor?.getRollConditionInfo?.({
                abilityKey: this.system.ability,
                isCloseAttack,
                isRangedAttack,
                targetActors,
            }) ?? { troubleReasons: [], edgeReasons: [], reminders: [], incapacitated: [], edgeMode: 0 };
            const rollOptions = condInfo.edgeMode ? { edgeMode: condInfo.edgeMode } : {};
            if (condInfo.edgeReasons.length > 0) {
                label += `<br/><em>${game.i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Edge', { status: condInfo.edgeReasons.join(', ') })}</em>`;
            }
            if (condInfo.troubleReasons.length > 0) {
                label += `<br/><em>${game.i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Trouble', { status: condInfo.troubleReasons.join(', ') })}</em>`;
            }
            if (condInfo.reminders.length > 0) {
                label += `<br/><em>${game.i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Reminder', { status: condInfo.reminders.join(', ') })}</em>`;
            }
            if (condInfo.incapacitated.length > 0) {
                label += `<br/><strong>${game.i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Incapacitated', { actor: this.actor.name, status: condInfo.incapacitated.join(', ') })}</strong>`;
            }
            const roll = new CONFIG.Dice.MarvelMultiverseRoll(formula, rollData.actor, rollOptions);
            await roll.evaluate();
            // Core Rulebook p. 38: Offensive Team Maneuver Lv.3 turns Marvel die into a Fantastic Success.
            if (this.system.attack && this.actor?.getFlag('marvel-multiverso-rpg', 'forceFantastic')) {
                await this.actor.unsetFlag('marvel-multiverso-rpg', 'forceFantastic');
                const pool = roll.terms?.[0];
                const marvelInner = pool?.rolls?.[1];
                const mDie = marvelInner?.dice?.[0] ?? roll.dice?.[1];
                if (mDie?.results?.length) {
                    mDie.results[0].result = 1;
                    mDie.results[0].count = 6;
                    mDie.results[0].active = true;
                    mDie.results[0].discarded = false;
                    roll.options.forceFantastic = true;
                    if (marvelInner) marvelInner._total = 6;
                    if (pool?.results?.[1]) pool.results[1].result = 6;
                    roll.options.configured = false;
                    roll.configureModifiers();
                    roll._total = roll._evaluateTotal();
                    label += `<br/><strong>${game.i18n.localize('MARVEL_MULTIVERSE.fantasticRoll')}! (Ofensiva Nv. 3)</strong>`;
                }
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
                            targets,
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
