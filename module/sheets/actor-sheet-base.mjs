import { onManageActiveEffect, prepareActiveEffectCategories } from '../helpers/effects.mjs';
import { MarvelMultiverseCharacterWizard } from './character-wizard.mjs';

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

export const SHEET_COLOR_PRESETS = [
    { hex: '#e41d18', label: 'MARVEL_MULTIVERSE.Theme.Crimson' },
    { hex: '#1d6fe8', label: 'MARVEL_MULTIVERSE.Theme.Cobalt' },
    { hex: '#1d9a4b', label: 'MARVEL_MULTIVERSE.Theme.Gamma' },
    { hex: '#7c3aed', label: 'MARVEL_MULTIVERSE.Theme.Mystic' },
    { hex: '#d97706', label: 'MARVEL_MULTIVERSE.Theme.Armor' },
    { hex: '#475569', label: 'MARVEL_MULTIVERSE.Theme.Stealth' },
];

/**
 * Derive a cohesive dark/deep/glow palette from a base hex color and apply CSS variables.
 * @param {HTMLElement|null} element
 * @param {string} hex
 */
export function applySheetTheme(element, hex) {
    if (!element) return;
    const clean = /^#[0-9a-f]{6}$/i.test(String(hex || '').trim()) ? String(hex).trim() : '#e41d18';
    const r = Number.parseInt(clean.slice(1, 3), 16);
    const g = Number.parseInt(clean.slice(3, 5), 16);
    const b = Number.parseInt(clean.slice(5, 7), 16);
    const shade = (factor) => {
        const sr = Math.round(r * factor);
        const sg = Math.round(g * factor);
        const sb = Math.round(b * factor);
        return `#${[sr, sg, sb].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    };
    element.style.setProperty('--mm-accent', clean);
    element.style.setProperty('--mm-accent-dark', shade(0.58));
    element.style.setProperty('--mm-accent-deep', shade(0.24));
    element.style.setProperty('--mm-accent-soft', `rgba(${r}, ${g}, ${b}, 0.16)`);
    element.style.setProperty('--mm-accent-glow', `rgba(${r}, ${g}, ${b}, 0.42)`);
}

/**
 * Shared base ActorSheetV2 for Character and NPC sheets in Marvel Multiverso RPG (Foundry VTT v14+).
 * @extends {ActorSheetV2}
 */
export class MarvelMultiverseActorSheetBase extends HandlebarsApplicationMixin(ActorSheetV2) {
    /** @override */
    tabGroups = {
        primary: 'abilities',
    };

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["marvel-multiverse", "sheet", "actor"],
    window: {
      resizable: true,
    },
    form: {
      submitOnChange: true,
    },
    actions: {
      itemEdit: MarvelMultiverseActorSheetBase.#onItemEdit,
      itemCreate: MarvelMultiverseActorSheetBase.#onItemCreateAction,
      itemDelete: MarvelMultiverseActorSheetBase.#onItemDelete,
      roll: MarvelMultiverseActorSheetBase.#onRollAction,
      rollInitiative: MarvelMultiverseActorSheetBase.#onRollInitiative,
      openWizard: MarvelMultiverseActorSheetBase.#onOpenWizard,
      setSheetColor: MarvelMultiverseActorSheetBase.#onSetSheetColor,
      restoreResources: MarvelMultiverseActorSheetBase.#onRestoreResources,
      spendKarma: MarvelMultiverseActorSheetBase.#onSpendKarma,
      activateTeamManeuver: MarvelMultiverseActorSheetBase.#onActivateTeamManeuver,
      toggleStatus: MarvelMultiverseActorSheetBase.#onToggleStatus,
      create: MarvelMultiverseActorSheetBase.#onManageEffect,
      edit: MarvelMultiverseActorSheetBase.#onManageEffect,
      delete: MarvelMultiverseActorSheetBase.#onManageEffect,
      toggle: MarvelMultiverseActorSheetBase.#onManageEffect,
    },
  };

    /* -------------------------------------------- */

    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);

        context.actor = this.actor;
        context.data = this.actor;
        context.system = this.actor.system;
        context.flags = this.actor.flags;
        context.items = this.actor.items;
        context.editable = this.isEditable;
        context.cssClass = this.isEditable ? 'editable' : 'locked';

        this._prepareItems(context);
        this._prepareActorData(context);

        context.rollData = this.actor.getRollData();
        context.sizes = CONFIG.MARVEL_MULTIVERSE.sizes;

        context.sizeSelection = Object.fromEntries(
            Object.keys(CONFIG.MARVEL_MULTIVERSE.sizes).map((key) => [
                key,
                game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.sizes[key].label),
            ])
        );

        context.teamManeuverTypes = Object.fromEntries(
            CONFIG.MARVEL_MULTIVERSE.teamManeuvers.map((teamMan) => {
                const key = teamMan.maneuverType.toLowerCase();
                const i18nKey = `MARVEL_MULTIVERSE.TeamManeuver.${key}`;
                const label = game.i18n.has(i18nKey)
                    ? game.i18n.localize(i18nKey)
                    : teamMan.maneuverType;
                return [key, label];
            })
        );
        const lvPrefix = game.i18n.localize('MARVEL_MULTIVERSE.Sheet.TeamManeuverLevelBlank');
        context.teamManeuverLevels = Object.fromEntries(
            [1, 2, 3].map((tml) => [tml, `${lvPrefix} ${tml}`])
        );

        context.elements = Object.fromEntries(
            Object.keys(CONFIG.MARVEL_MULTIVERSE.elements).map((k) => [
                k,
                game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.elements[k].label),
            ])
        );

        context.effects = prepareActiveEffectCategories(this.actor.allApplicableEffects());

    context.statusButtons = CONFIG.MARVEL_MULTIVERSE.statusEffects.map((s) => ({
      id: s.id,
      name: game.i18n.localize(s.name),
      img: s.img,
      active: Boolean(this.actor.statuses?.has(s.id)),
    }));

        context.activeTab = this.tabGroups.primary || 'abilities';

        const activeColor = (this.actor.system.sheetColor || '#e41d18').toLowerCase();
        context.sheetColor = activeColor;
        context.sheetColorPresets = SHEET_COLOR_PRESETS.map((p) => ({
            hex: p.hex,
            label: game.i18n.localize(p.label),
            active: p.hex.toLowerCase() === activeColor,
        }));

        return context;
    }

    /**
     * Organize and classify embedded Items for Actor sheets.
     * @param {Object} context
     */
    _prepareItems(context) {
        const gear = [];
        const origins = [];
        const occupations = [];
        const weapons = [];
        const traits = [];
        const tags = [];
        const powers = Object.fromEntries(
            Object.keys(CONFIG.MARVEL_MULTIVERSE.reverseSetList).map((ps) => [ps, []])
        );

        for (const i of context.items) {
            i.img = i.img || Item.DEFAULT_ICON;

            if (i.type === 'origin') origins.push(i);
            if (i.type === 'occupation') {
                occupations.push(i);
            } else if (i.type === 'item') {
                gear.push(i);
            } else if (i.type === 'weapon') {
                weapons.push(i);
            } else if (i.type === 'trait') {
                traits.push(i);
            } else if (i.type === 'tag') {
                tags.push(i);
            } else if (i.type === 'power') {
                const powersets = String(i.system.powerSet || 'Basic').split(',');
                const psKey = powersets[0].trim() || 'Basic';
                if (!powers[psKey]) powers[psKey] = [];
                powers[psKey].push(i);
            }
        }

        const powerGroups = Object.entries(powers)
            .filter(([, list]) => list.length > 0)
            .map(([psKey, list]) => {
                const setId = CONFIG.MARVEL_MULTIVERSE.reverseSetList[psKey];
                const i18nKey = setId ? CONFIG.MARVEL_MULTIVERSE.powersets[setId]?.i18n : null;
                const sortedItems = [...list].sort((a, b) =>
                    a.name.localeCompare(b.name, 'pt-BR', { numeric: true })
                );
                return {
                    key: psKey,
                    label: i18nKey ? game.i18n.localize(i18nKey) : psKey,
                    count: sortedItems.length,
                    items: sortedItems,
                };
            })
            .sort((a, b) => {
                if (a.key === 'Basic') return -1;
                if (b.key === 'Basic') return 1;
                return a.label.localeCompare(b.label, 'pt-BR');
            });

        context.gear = gear;
        context.origins = origins;
        context.occupations = occupations;
        context.weapons = weapons;
        context.traits = traits;
        context.tags = tags;
        context.powers = powers;
        context.powerGroups = powerGroups;
    }

    /**
     * Prepare ability labels and derived item lists.
     * @param {Object} context
     */
    _prepareActorData(context) {
        for (const [k, v] of Object.entries(context.system.abilities ?? {})) {
            v.label = game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities[k]) ?? k;
        }

        if (context.system.powers) {
            for (const i of context.items.filter((item) => item.type === 'power')) {
                const mappedPowersets = i.system.powerSet
                    .split(',')
                    .map((ps) => CONFIG.MARVEL_MULTIVERSE.reverseSetList[ps.trim()]);
                if (mappedPowersets[0] && context.system.powers[mappedPowersets[0]]) {
                    context.system.powers[mappedPowersets[0]].push(i);
                }
            }
        }

        if (Array.isArray(context.system.origins)) {
            for (const i of context.items.filter((item) => item.type === 'origin')) {
                context.system.origins.push(i);
            }
        }

        const rank = Math.max(1, Number(context.system.attributes?.rank?.value) || 1);
        const abilityValues = Object.values(context.system.abilities ?? {}).map(
            (a) => Number(a.value) || 0
        );
        const abilityPointsUsed = abilityValues.reduce((sum, v) => sum + v, 0);
        const abilityPointsMax = rank * 5;
        const abilityCap = rank + 3;
        const abilityOverCap = abilityValues.some((v) => v > abilityCap);

        // Core Rulebook p. 67: 4 powers/rank + Thematic Bonus (rank - non-Basic power sets used)
        const powerItems = context.items.filter((i) => i.type === 'power');
        const powersUsed = powerItems.length;
        const nonBasicSets = new Set(
            powerItems
                .map((p) => String(p.system?.powerSet || 'Basic').trim())
                .filter((ps) => ps && ps.toLowerCase() !== 'basic')
        );
        const thematicBonus =
            powersUsed > 0 && nonBasicSets.size < rank ? rank - nonBasicSets.size : 0;
        const powersMax = rank * 4 + thematicBonus;

        // Core Rulebook p. 45 & 49: 1 extra trait per rank (plus Origin/Occupation traits)
        const traitsCount = context.items.filter((i) => i.type === 'trait').length;

        context.creationBudget = {
            rank,
            abilityPointsUsed,
            abilityPointsMax,
            abilityCap,
            abilityStatus:
                abilityPointsUsed > abilityPointsMax || abilityOverCap
                    ? 'over'
                    : abilityPointsUsed === abilityPointsMax
                      ? 'exact'
                      : 'under',
            powersUsed,
            powersMax,
            thematicBonus,
            traitsCount,
            traitsExtraRank: rank,
            powersStatus:
                powersUsed > powersMax ? 'over' : powersUsed === powersMax ? 'exact' : 'under',
        };
    }

    /* -------------------------------------------- */

    /** @override */
    async _preRender(context, options) {
        await super._preRender(context, options);
        const wc = this.element?.querySelector('.window-content');
        if (wc) this._savedWindowScrollTop = wc.scrollTop;
    }

    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);

        applySheetTheme(this.element, this.actor.system.sheetColor);

        const wc = this.element?.querySelector('.window-content');
        if (
            wc &&
            typeof this._savedWindowScrollTop === 'number' &&
            this._savedWindowScrollTop > 0
        ) {
            wc.scrollTop = this._savedWindowScrollTop;
            requestAnimationFrame(() => {
                if (wc.isConnected) wc.scrollTop = this._savedWindowScrollTop;
            });
        }

        const colorInput = this.element.querySelector('input[name="system.sheetColor"]');
        if (colorInput) {
            colorInput.addEventListener('input', (ev) => {
                applySheetTheme(this.element, ev.target.value);
            });
        }

        new foundry.applications.ux.Tabs({
            navSelector: '.sheet-tabs',
            contentSelector: '.sheet-body',
            initial: this.tabGroups.primary || 'abilities',
            callback: (_event, _tabs, active) => {
                this.tabGroups.primary = active;
            },
        }).bind(this.element);

        const sizeSelect = this.element.querySelector('select[name="system.size"]');
        if (sizeSelect) {
            sizeSelect.addEventListener('change', this._onSizeChange.bind(this));
        }

        if (this.actor.isOwner) {
            const handler = (ev) => this._onDragStart(ev);
            for (const li of this.element.querySelectorAll('li.item')) {
                if (li.classList.contains('inventory-header')) continue;
                li.setAttribute('draggable', true);
                li.addEventListener('dragstart', handler, false);
            }
        }
    }

    /* -------------------------------------------- */
    /*  Action Handlers (ApplicationV2)             */
    /* -------------------------------------------- */

    static #onItemEdit(event, target) {
        const li = target.closest('.item');
        const item = this.actor.items.get(li?.dataset?.itemId);
        item?.sheet.render(true);
    }

    static async #onItemCreateAction(event, target) {
        event.preventDefault();
        const type = target.dataset.type;
        const data = foundry.utils.duplicate(target.dataset);
        const typeLabel = game.i18n.localize(`TYPES.Item.${type}`) || type.capitalize();
        const name = game.i18n.format('DOCUMENT.New', { type: typeLabel });
        const itemData = {
            name,
            type,
            system: data,
        };
        itemData.system.type = undefined;
        return await Item.create(itemData, { parent: this.actor });
    }

    static async #onItemDelete(event, target) {
        const li = target.closest('.item');
        const itemId = li?.dataset?.itemId;
        if (itemId) {
            await this.actor.deleteEmbeddedDocuments('Item', [itemId]);
        }
    }

    static #onManageEffect(event, target) {
        if (!target.classList.contains('effect-control')) return;
        const row = target.closest('li');
        const document =
            row?.dataset?.parentId === this.actor.id
                ? this.actor
                : this.actor.items.get(row?.dataset?.parentId);
        if (document) return onManageActiveEffect(event, document, target);
    }

    static #onRollInitiative() {
        return this.actor.rollInitiative({ createCombatants: true });
    }

    static #onOpenWizard() {
        new MarvelMultiverseCharacterWizard(this.actor).render(true);
    }

    static async #onSetSheetColor(_event, target) {
        const color = target.dataset.color;
        if (!color) return;
        applySheetTheme(this.element, color);
        await this.actor.update({ 'system.sheetColor': color });
    }

    static async #onRestoreResources() {
        await this.actor.update({
            'system.health.value': this.actor.system.health.max,
            'system.focus.value': this.actor.system.focus.max,
            'system.karma.value': this.actor.system.karma.max,
        });
    }

    static async #onSpendKarma() {
        const karma = Number(this.actor.system.karma?.value) || 0;
        if (karma < 1) {
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.Karma.NoKarma', {
                    actor: this.actor.name,
                })
            );
            return;
        }

        const doRecovery = async (resourceKey, labelKey) => {
            const rank = Math.max(1, Number(this.actor.system.attributes?.rank?.value) || 1);
            const roll = await new Roll('1d6').evaluate();
            const amount = roll.total * rank;
            const maxVal = Number(this.actor.system[resourceKey]?.max) || 0;
            const curVal = Number(this.actor.system[resourceKey]?.value) || 0;
            const nextVal = Math.min(maxVal, curVal + amount);
            await this.actor.update({
                'system.karma.value': karma - 1,
                [`system.${resourceKey}.value`]: nextVal,
            });
            const resLabel = game.i18n.localize(labelKey);
            const msg = game.i18n.format('MARVEL_MULTIVERSE.Karma.RecoveryResult', {
                actor: this.actor.name,
                amount,
                resource: resLabel,
                current: nextVal,
                max: maxVal,
            });
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                content: `<div class="mm-karma-card"><strong>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Karma')}</strong><p>${msg}</p></div>`,
            });
        };

        const doEdge = async () => {
            await this.actor.update({ 'system.karma.value': karma - 1 });
            const msg = game.i18n.format('MARVEL_MULTIVERSE.Karma.EdgeGranted', {
                actor: this.actor.name,
            });
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                content: `<div class="mm-karma-card"><strong>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Karma')}</strong><p>${msg}</p></div>`,
            });
        };

        await foundry.applications.api.DialogV2.wait({
            window: { title: game.i18n.localize('MARVEL_MULTIVERSE.Karma.DialogTitle') },
            content: `<p>${this.actor.name} — <strong>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Karma')}: ${karma}/${this.actor.system.karma?.max ?? karma}</strong></p>`,
            buttons: [
                {
                    action: 'health',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryHealth'),
                    icon: 'fas fa-heart',
                    callback: () => doRecovery('health', 'MARVEL_MULTIVERSE.Sheet.Health'),
                },
                {
                    action: 'focus',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryFocus'),
                    icon: 'fas fa-bolt',
                    callback: () => doRecovery('focus', 'MARVEL_MULTIVERSE.Sheet.Focus'),
                },
                {
                    action: 'edge',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.GrantEdge'),
                    icon: 'fas fa-star',
                    callback: () => doEdge(),
                },
            ],
            rejectClose: false,
        });
    }

    static async #onActivateTeamManeuver() {
        const tmType = String(this.actor.system.teamManeuver?.maneuverType || '').toLowerCase();
        const tmLevel = Number(this.actor.system.teamManeuver?.level) || 0;
        if (!tmType || !tmLevel) {
            ui.notifications.warn(game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.SelectFirst'));
            return;
        }

        const maneuver = CONFIG.MARVEL_MULTIVERSE.teamManeuvers.find(
            (m) => m.maneuverType.toLowerCase() === tmType
        );
        const levelData = maneuver?.levels?.find((l) => l.level === tmLevel);
        if (!maneuver || !levelData) return;

        const focusCost = Number(levelData.focusCost) || tmLevel * 5;
        const currentFocus = Number(this.actor.system.focus?.value) || 0;
        if (currentFocus - focusCost < 1) {
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.TeamManeuver.FocusInsufficient', {
                    actor: this.actor.name,
                    cost: focusCost,
                })
            );
            return;
        }

        const remaining = currentFocus - focusCost;
        await this.actor.update({ 'system.focus.value': remaining });

        // Remove previous Team Maneuver effect on this actor before applying the new 1-round effect
        const prevTmIds = this.actor.effects
            .filter((ae) => ae.getFlag('marvel-multiverso-rpg', 'teamManeuver'))
            .map((ae) => ae.id);
        if (prevTmIds.length > 0) {
            await this.actor.deleteEmbeddedDocuments('ActiveEffect', prevTmIds);
        }

        const typeLabel = game.i18n.localize(`MARVEL_MULTIVERSE.TeamManeuver.${tmType}`);
        const title = game.i18n.format('MARVEL_MULTIVERSE.TeamManeuver.Activated', {
            type: typeLabel,
            level: tmLevel,
        });

        // Core Rulebook p. 38: apply automatic 1-round mechanical ActiveEffect
        const changes = [];
        if (tmType === 'defensive') {
            const drValue = tmLevel === 1 ? '2' : tmLevel === 2 ? '4' : '8';
            changes.push(
                { key: 'system.healthDamageReduction', mode: 4, value: drValue },
                { key: 'system.focusDamageReduction', mode: 4, value: drValue }
            );
        } else if (tmType === 'offensive' && tmLevel === 1) {
            changes.push(
                { key: 'system.abilities.mle.edge', mode: 5, value: 'true' },
                { key: 'system.abilities.agl.edge', mode: 5, value: 'true' },
                { key: 'system.abilities.ego.edge', mode: 5, value: 'true' },
                { key: 'system.abilities.log.edge', mode: 5, value: 'true' }
            );
        }

        await ActiveEffect.create(
            {
                name: title,
                img:
                    tmType === 'defensive'
                        ? 'icons/svg/shield.svg'
                        : tmType === 'offensive'
                          ? 'icons/svg/sword.svg'
                          : 'icons/svg/aura.svg',
                disabled: false,
                transfer: false,
                duration: { rounds: 1 },
                changes,
                description: levelData.description,
                flags: { 'marvel-multiverso-rpg': { teamManeuver: true } },
            },
            { parent: this.actor }
        );

        if (tmType === 'offensive' && tmLevel === 3) {
            await this.actor.setFlag('marvel-multiverso-rpg', 'forceFantastic', true);
        }

        const focusNote = game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusCostSpent', {
            cost: focusCost,
            remaining,
        });

        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor: this.actor }),
            content: `<div class="mm-tm-card"><strong>${title}</strong><p>${levelData.description}</p><small>${focusNote}</small></div>`,
        });

        if (tmType === 'rally' && tmLevel === 2) {
            // Core Rulebook p. 38: Rally Lv.2 grants a free Speedy Recovery roll (1d6 × Rank)
            const rank = Math.max(1, Number(this.actor.system.attributes?.rank?.value) || 1);
            const roll = await new Roll('1d6').evaluate();
            const amount = roll.total * rank;
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                content: `<div class="mm-karma-card"><strong>Reagrupar Nv. 2 — Recuperação Rápida</strong><p>${this.actor.name} pode recuperar <b>+${amount}</b> de Saúde ou Foco (${roll.total} × Ranque ${rank}).</p></div>`,
            });
        }
    }

    static async #onToggleStatus(_event, target) {
        const statusId = target.dataset.statusId;
        if (!statusId) return;
        await this.actor.toggleStatusEffect(statusId);
    }

    static #onRollAction(event, target) {
        return this._handleRoll(event, target);
    }

    /* -------------------------------------------- */

    /**
     * Handle changes to actor size.
     * @param {Event} event
     * @private
     */
    async _onSizeChange(event) {
        event.preventDefault();
        const selected = event.target.value;
        await this._changeSizeEffect(selected);
    }

    async _changeSizeEffect(effectKey) {
        const sizeEffectNames = Object.keys(CONFIG.MARVEL_MULTIVERSE.sizeEffects).map(
            (key) => CONFIG.MARVEL_MULTIVERSE.sizeEffects[key].name
        );

        const currentSizeEffects = this.actor.effects.contents.filter((effect) =>
            sizeEffectNames.includes(effect.name)
        );
        const currentSizeEffectIds = currentSizeEffects.map((ae) => ae._id);

        if (currentSizeEffectIds.length > 0) {
            await this.actor.deleteEmbeddedDocuments('ActiveEffect', currentSizeEffectIds);
        }
        const effect = CONFIG.MARVEL_MULTIVERSE.sizeEffects[effectKey];
        if (effect) {
            await ActiveEffect.create(effect, { parent: this.actor });
        }
    }

    async _createTrait(traitData) {
        if (
            !this.actor.items.map((item) => item.name).includes(traitData.name) &&
            !traitData.multiple
        ) {
            await Item.implementation.create(traitData, { parent: this.actor });
        }
    }

    async _createTag(tagData) {
        if (
            !this.actor.items.map((item) => item.name).includes(tagData.name) &&
            !tagData.multiple
        ) {
            await Item.implementation.create(tagData, { parent: this.actor });
        }
    }

    /** @override */
    async _onDropItem(event, item) {
        if (!this.actor.isOwner) return null;
        if (this.actor.uuid === item.parent?.uuid) {
            const result = await this._onSortItem(event, item);
            return result?.length ? item : null;
        }

        const itemData = item.inCompendium
            ? game.items.fromCompendium(item, { clearFolder: true })
            : item.toObject();

        // Core Rulebook p. 82: powers (e.g. Animal Bond, Elemental Control) and multiple traits/tags
        // can be taken more than once. Only block exact duplicates on unique origin/occupation/non-multiple items.
        const existingNames = new Set(this.actor.items.map((i) => i.name));
        const allowsMultiple =
            itemData.type === 'power' ||
            itemData.type === 'weapon' ||
            itemData.type === 'item' ||
            Boolean(itemData.system?.multiple);

        if (!allowsMultiple && existingNames.has(itemData.name)) {
            return null;
        }

    // Core Rulebook p. 81 & Appendix: warn on unmet Rank prerequisite when dropping a Power
    if (itemData.type === "power" && itemData.system?.prerequisites) {
      const prereqText = String(itemData.system.prerequisites);
      const rankMatch = prereqText.match(/(?:ranque|rank)\s*(\d+)/i);
      const actorRank = Math.max(1, Number(this.actor.system?.attributes?.rank?.value) || 1);
      if (rankMatch && actorRank < Number(rankMatch[1])) {
        ui.notifications.warn(
          `Pré-requisito de ${itemData.name}: requer Ranque ${rankMatch[1]} (personagem é Ranque ${actorRank}).`
        );
      }
    }

        if (
            itemData.type === 'power' &&
            itemData.system.powerSet === 'Elemental Control' &&
            !itemData.system.element
        ) {
            itemData.system.element = this.actor.system.defaultElement;
        }

        const itemsToCreate = [];
        const seenBatchNames = new Set(existingNames);
        let sizeEffectToApply = null;

        const queueUnique = (entry, fallbackType) => {
            if (!entry?.name) return;
            const canRepeat = Boolean(entry.multiple || entry.system?.multiple);
            if (!canRepeat && seenBatchNames.has(entry.name)) return;
            seenBatchNames.add(entry.name);
            const clone = foundry.utils.deepClone(entry);
            if (!clone.type) clone.type = fallbackType;
            itemsToCreate.push(clone);
        };

        const detectSizeKey = (name) => {
            const n = String(name || '')
                .trim()
                .toLowerCase();
            if (n === 'big' || n === 'grande') return 'big';
            if (n === 'small' || n === 'pequeno') return 'small';
            return null;
        };

        if (itemData.type === 'occupation') {
            for (const tag of itemData.system.tags ?? []) queueUnique(tag, 'tag');
            for (const trait of itemData.system.traits ?? []) queueUnique(trait, 'trait');
        } else if (itemData.type === 'origin') {
            for (const tag of itemData.system.tags ?? []) queueUnique(tag, 'tag');
            for (const trait of itemData.system.traits ?? []) {
                queueUnique(trait, 'trait');
                const sz = detectSizeKey(trait.name);
                if (sz) sizeEffectToApply = sz;
            }
            for (const power of itemData.system.powers ?? []) {
                const newItemData = {
                    name: power.name,
                    type: 'power',
                    img: power.img || 'systems/marvel-multiverso-rpg/assets/icons/super-powers.svg',
                    system: foundry.utils.deepClone(power.system ?? {}),
                    effects: foundry.utils.deepClone(power.effects ?? []),
                };
                if (this.actor.system.defaultElement && !newItemData.system.element) {
                    newItemData.system.element = this.actor.system.defaultElement;
                }
                itemsToCreate.push(newItemData);
            }
        } else if (itemData.type === 'trait') {
            const sz = detectSizeKey(itemData.name);
            if (sz) sizeEffectToApply = sz;
        }

        itemsToCreate.push(itemData);

        // Batch-create all linked + dropped items in a single DB write to avoid multi-render flicker
        const created = await this.actor.createEmbeddedDocuments('Item', itemsToCreate);

        if (sizeEffectToApply) {
            await this._changeSizeEffect(sizeEffectToApply);
        }

        return created[created.length - 1] ?? null;
    }

    /**
     * Handle clickable rolls.
     * @param {Event} event
     * @param {HTMLElement} element
     * @private
     */
    async _handleRoll(event, element) {
        event.preventDefault();
        const dataset = element.dataset;

        const itemId = element.closest('.item')?.dataset?.itemId;
        const item = this.actor.items.get(itemId);

        if (dataset.rollType === 'item') {
            if (item) return item.roll();
        }

        if (dataset.formula) {
            let focusNote = '';
            if (item?.type === 'power' && typeof item.spendFocusCost === 'function') {
                focusNote = await item.spendFocusCost();
            }
            const abilityKey = dataset.label;
            const abilityI18n = CONFIG.MARVEL_MULTIVERSE.abilities[abilityKey];
            const ability = abilityI18n
                ? game.i18n.localize(abilityI18n)
                : (CONFIG.MARVEL_MULTIVERSE.damageAbility[abilityKey] ?? abilityKey);
            let label = `${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Ability')}: ${ability}`;
            if (item) {
                const itemTypeLabel = game.i18n.localize(`TYPES.Item.${item.type}`) || item.type;
                label += `<br/>${itemTypeLabel}: ${item.name}`;
            }
            if (focusNote) {
                label += `<br/>${focusNote}`;
            }
            const title = dataset.power
                ? `[${game.i18n.localize('TYPES.Item.power')}] ${dataset.power}`
                : '';

            if (dataset.damagetype) {
                const dmgTypeLabel =
                    game.i18n.localize(`MARVEL_MULTIVERSE.DamageType.${dataset.damagetype}`) ||
                    dataset.damagetype;
                label += `<br/>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.DamageType')}: ${dmgTypeLabel}`;
            }

            const speaker = ChatMessage.getSpeaker({ actor: this.actor });
            const rollMode = game.settings.get('core', 'rollMode');

            if (item?.system?.description) {
                ChatMessage.create({
                    speaker,
                    rollMode,
                    flavor: label,
                    content: `<div>${item.system.description}</div><div>${
                        item.system.effect ? item.system.effect : ''
                    }</div>`,
                });
            }

            const isCloseAttack = Boolean(
                item?.system?.attack && item.system.attackKind === 'close'
            );
            const isRangedAttack = Boolean(
                item?.system?.attack && item.system.attackKind === 'ranged'
            );
            const targetActors = Array.from(game.user?.targets ?? [])
                .map((t) => t.actor)
                .filter(Boolean);
            const condInfo = this.actor?.getRollConditionInfo?.({
                abilityKey,
                isCloseAttack,
                isRangedAttack,
                targetActors,
            }) ?? {
                troubleReasons: [],
                edgeReasons: [],
                reminders: [],
                incapacitated: [],
                edgeMode: 0,
            };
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

            const roll = new CONFIG.Dice.MarvelMultiverseRoll(
                dataset.formula,
                this.actor.getRollData(),
                rollOptions
            );

            const targetDefKey = item?.system?.attackTarget || abilityKey || 'mle';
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
                    speaker,
                    flavor: label,
                    rollMode,
                    title,
                    flags: {
                        'marvel-multiverso-rpg': {
                            itemId: itemId ?? null,
                            actorId: this.actor.id,
                            targets,
                        },
                    },
                },
                { rollMode, itemId }
            );
            return roll;
        }
    }
}
