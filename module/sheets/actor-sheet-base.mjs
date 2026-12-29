import { onManageActiveEffect, prepareActiveEffectCategories } from '../helpers/effects.mjs';
import {
    activePortraitSlotField,
    IDENTITY_MODES,
    normalizeIdentityMode,
} from '../helpers/identity.mjs';
import { computeRestRecovery, performFullRestore, performRest } from '../helpers/rest.mjs';
import { rollRecovery } from '../helpers/recovery.mjs';
import { isSheetDarkMode, toggleSheetDarkMode } from '../helpers/settings.mjs';
import {
    actorLockKey,
    appendConditionNotes,
    buildD616RollOptions,
    commitResourceSpend,
    getMessageMode,
    runExclusive,
} from '../helpers/roll-support.mjs';
import {
    canActivateTeamManeuver,
    teamManeuverDuration,
    teamManeuverFlags,
} from '../helpers/team-maneuver.mjs';
import { MarvelMultiverseCharacterWizard } from './character-wizard.mjs';

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/** Actors whose Team Maneuver activation is in progress on this client (re-entry guard for double clicks). */
const TEAM_MANEUVER_IN_FLIGHT = new Set();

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
    const rgbShade = (factor) => [
        Math.round(r * factor),
        Math.round(g * factor),
        Math.round(b * factor),
    ];
    const toHex = ([sr, sg, sb]) =>
        `#${[sr, sg, sb].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    const relLuminance = ([cr, cg, cb]) => {
        const lin = [cr, cg, cb].map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };
    const darkRgb = rgbShade(0.58);
    const deepRgb = rgbShade(0.24);
    const baseLum = relLuminance([r, g, b]);
    const darkLum = relLuminance(darkRgb);
    const onAccent = baseLum > 0.5 ? '#111118' : '#ffffff';
    const onAccentDark = darkLum > 0.5 ? '#111118' : '#ffffff';
    const accentText = baseLum > 0.45 ? toHex(rgbShade(0.52)) : clean;

    element.style.setProperty('--mm-accent', clean);
    element.style.setProperty('--mm-accent-dark', toHex(darkRgb));
    element.style.setProperty('--mm-accent-deep', toHex(deepRgb));
    element.style.setProperty('--mm-accent-text', accentText);
    element.style.setProperty('--mm-on-accent', onAccent);
    element.style.setProperty('--mm-on-accent-dark', onAccentDark);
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
      toggleDarkMode: MarvelMultiverseActorSheetBase.#onToggleDarkMode,
      editImage: MarvelMultiverseActorSheetBase.#onEditPortraitImage,
      toggleIdentity: MarvelMultiverseActorSheetBase.#onToggleIdentity,
      configureIdentity: MarvelMultiverseActorSheetBase.#onConfigureIdentity,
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
        context.sheetDarkMode = isSheetDarkMode();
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

        const identityMode = normalizeIdentityMode(this.actor.system.identity?.mode);
        context.identityMode = identityMode;
        context.isCivilian = identityMode === IDENTITY_MODES.CIVILIAN;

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
        this.element?.classList?.toggle('mm-dark-mode', isSheetDarkMode());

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

    static async #onToggleDarkMode() {
        await toggleSheetDarkMode();
    }

    static async #onRestoreResources() {
        // NPCs get an immediate GM combat reset; Characters use Core Rulebook p. 36 (Repouso / Sono).
        if (this.actor.type === 'npc') {
            await performFullRestore(this.actor);
            return;
        }
        const actor = this.actor;
        const rank = Math.max(1, Math.trunc(Number(actor.system?.attributes?.rank?.value) || 1));
        const preview = computeRestRecovery(actor, { mode: 'sleep', hours: 8 });
        const content = `
            <div class="mm-rest-dialog">
                <p class="mm-rest-rule">${game.i18n.format('MARVEL_MULTIVERSE.Rest.RuleSummary', {
                    rank,
                    sleepRate: rank * 2,
                })}</p>
                <div class="form-group">
                    <label for="mm-rest-mode">${game.i18n.localize('MARVEL_MULTIVERSE.Rest.TypeLabel')}</label>
                    <select id="mm-rest-mode" name="mode">
                        <option value="rest">${game.i18n.format('MARVEL_MULTIVERSE.Rest.TypeRest', { rate: rank })}</option>
                        <option value="sleep" selected>${game.i18n.format('MARVEL_MULTIVERSE.Rest.TypeSleep', { rate: rank * 2 })}</option>
                    </select>
                </div>
                <div class="form-group">
                    <label for="mm-rest-hours">${game.i18n.localize('MARVEL_MULTIVERSE.Rest.HoursLabel')}</label>
                    <input id="mm-rest-hours" type="number" name="hours" value="8" min="1" max="24" step="1"/>
                </div>
                <div class="mm-rest-preview" data-mm-rest-preview>
                    <strong>+${preview.amount} ${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Health')}</strong> ·
                    <strong>+${preview.amount} ${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Focus')}</strong>
                    <div class="mm-rest-preview-sub">${game.i18n.format('MARVEL_MULTIVERSE.Rest.PreviewKarmaYes', { max: preview.karma.max })}</div>
                </div>
            </div>
        `;
        await foundry.applications.api.DialogV2.wait({
            window: { title: game.i18n.localize('MARVEL_MULTIVERSE.Rest.DialogTitle') },
            content,
            render: (_event, dialog) => {
                const root = dialog?.element;
                const modeEl = root?.querySelector('#mm-rest-mode');
                const hoursEl = root?.querySelector('#mm-rest-hours');
                const previewEl = root?.querySelector('[data-mm-rest-preview]');
                if (!modeEl || !hoursEl || !previewEl) return;
                const updatePreview = () => {
                    const p = computeRestRecovery(actor, {
                        mode: modeEl.value,
                        hours: Number(hoursEl.value) || 1,
                    });
                    const karmaLine = p.karmaReset
                        ? game.i18n.format('MARVEL_MULTIVERSE.Rest.PreviewKarmaYes', { max: p.karma.max })
                        : game.i18n.localize('MARVEL_MULTIVERSE.Rest.PreviewKarmaNo');
                    previewEl.innerHTML = `
                        <strong>+${p.amount} ${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Health')}</strong> (${p.health.next}/${p.health.max}) ·
                        <strong>+${p.amount} ${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Focus')}</strong> (${p.focus.next}/${p.focus.max})
                        <div class="mm-rest-preview-sub">${karmaLine}</div>
                    `;
                };
                modeEl.addEventListener('change', () => {
                    hoursEl.value = modeEl.value === 'sleep' ? '8' : '1';
                    updatePreview();
                });
                hoursEl.addEventListener('input', updatePreview);
                updatePreview();
            },
            buttons: [
                {
                    action: 'apply',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Rest.ApplyBtn'),
                    icon: 'fas fa-bed',
                    default: true,
                    callback: (_event, button) => {
                        const mode = button.form?.elements?.mode?.value || 'sleep';
                        const hours = Number(button.form?.elements?.hours?.value) || 1;
                        return performRest(actor, { mode, hours });
                    },
                },
            ],
            rejectClose: false,
        });
    }

    static async #onEditPortraitImage(event, target) {
        if (!this.isEditable) return;
        const field = target?.dataset?.edit || target?.dataset?.field || 'img';
        const current = foundry.utils.getProperty(this.actor, field) || '';
        const fp = new foundry.applications.apps.FilePicker({
            type: 'image',
            current,
            callback: async (path) => {
                const updates = { [field]: path };
                if (field === 'img') {
                    const slotField = activePortraitSlotField(this.actor.system?.identity?.mode);
                    updates[slotField] = path;
                }
                await this.actor.update(updates);
            },
        });
        fp.render(true);
    }

    static async #onToggleIdentity(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        await this.actor.toggleIdentityMode();
    }

    static async #onConfigureIdentity(event) {
        event.preventDefault();
        if (!this.isEditable) return;

        const actor = this.actor;
        const idData = actor.system?.identity ?? {};
        const currentMode = normalizeIdentityMode(idData.mode);
        const fallbackImg = actor.img || 'icons/svg/mystery-man.svg';
        const fallbackTokenImg = actor.prototypeToken?.texture?.src || fallbackImg;

        const content = await foundry.applications.handlebars.renderTemplate(
            'systems/marvel-multiverso-rpg/templates/actor/identity-config-dialog.hbs',
            {
                codename: String(actor.system?.codename || actor.name || '').trim(),
                realname: String(actor.system?.realname || '').trim(),
                suitImg: String(idData.suitImg || '').trim(),
                suitTokenImg: String(idData.suitTokenImg || '').trim(),
                civilianImg: String(idData.civilianImg || '').trim(),
                civilianTokenImg: String(idData.civilianTokenImg || '').trim(),
                fallbackImg,
                fallbackTokenImg,
            }
        );

        await foundry.applications.api.DialogV2.wait({
            window: {
                title: game.i18n.format('MARVEL_MULTIVERSE.Identity.ConfigureTitle', {
                    actor: actor.name,
                }),
            },
            position: { width: 560 },
            content,
            render: (_ev, dialog) => {
                const root = dialog?.element;
                if (!root) return;

                const updatePreview = (fieldName, value) => {
                    const img = root.querySelector(`img[data-preview-for="${fieldName}"]`);
                    if (!img) return;
                    const isToken = fieldName.includes('Token');
                    img.src = value || (isToken ? fallbackTokenImg : fallbackImg);
                };

                for (const btn of root.querySelectorAll('[data-pick-target]')) {
                    btn.addEventListener('click', () => {
                        const fieldName = btn.dataset.pickTarget;
                        const input = root.querySelector(`input[name="${fieldName}"]`);
                        if (!input) return;
                        new foundry.applications.apps.FilePicker({
                            type: 'image',
                            current: input.value,
                            callback: (path) => {
                                input.value = path;
                                updatePreview(fieldName, path);
                            },
                        }).render(true);
                    });
                }

                for (const btn of root.querySelectorAll('[data-clear-target]')) {
                    btn.addEventListener('click', () => {
                        const fieldName = btn.dataset.clearTarget;
                        const input = root.querySelector(`input[name="${fieldName}"]`);
                        if (!input) return;
                        input.value = '';
                        updatePreview(fieldName, '');
                    });
                }

                for (const fieldName of ['suitImg', 'suitTokenImg', 'civilianImg', 'civilianTokenImg']) {
                    const input = root.querySelector(`input[name="${fieldName}"]`);
                    input?.addEventListener('change', () =>
                        updatePreview(fieldName, input.value.trim())
                    );
                }
            },
            buttons: [
                {
                    action: 'save',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Identity.Save'),
                    icon: 'fas fa-save',
                    default: true,
                    callback: (_ev, button) => {
                        const el = button.form?.elements;
                        return actor.setIdentityMode(currentMode, {
                            suitImg: el?.suitImg?.value ?? '',
                            suitTokenImg: el?.suitTokenImg?.value ?? '',
                            civilianImg: el?.civilianImg?.value ?? '',
                            civilianTokenImg: el?.civilianTokenImg?.value ?? '',
                            realname: el?.realname?.value ?? '',
                        });
                    },
                },
                {
                    action: 'cancel',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Identity.Cancel'),
                    icon: 'fas fa-times',
                    callback: () => false,
                },
            ],
            rejectClose: false,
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

        // Core Rulebook p. 19/36: Res (Health) or Vig (Focus) check vs TN 10; amount per world setting.
        const doRecovery = (resourceKey) => rollRecovery(this.actor, resourceKey, { spendKarma: true });

        // Karma is re-read under the actor lock (the value above may be stale once the dialog closes);
        // the message is posted first and the Karma is debited right after, as before.
        const doEdge = () =>
            runExclusive(actorLockKey(this.actor), async () => {
                if ((Number(this.actor.system.karma?.value) || 0) < 1) {
                    ui.notifications.warn(
                        game.i18n.format('MARVEL_MULTIVERSE.Karma.NoKarma', { actor: this.actor.name })
                    );
                    return;
                }
                const msg = game.i18n.format('MARVEL_MULTIVERSE.Karma.EdgeGranted', {
                    actor: this.actor.name,
                });
                await ChatMessage.create(
                    {
                        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                        content: `<div class="mm-karma-card"><strong>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Karma')}</strong><p>${msg}</p></div>`,
                    },
                    { messageMode: getMessageMode() }
                );
                await commitResourceSpend(this.actor, 'system.karma.value', 1);
            });

        await foundry.applications.api.DialogV2.wait({
            window: { title: game.i18n.localize('MARVEL_MULTIVERSE.Karma.DialogTitle') },
            content: `<p>${this.actor.name} — <strong>${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Karma')}: ${karma}/${this.actor.system.karma?.max ?? karma}</strong></p>`,
            buttons: [
                {
                    action: 'health',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryHealth'),
                    icon: 'fas fa-heart',
                    callback: () => doRecovery('health'),
                },
                {
                    action: 'focus',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryFocus'),
                    icon: 'fas fa-bolt',
                    callback: () => doRecovery('focus'),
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
        // A second click while this actor's activation is still running is ignored (double click).
        const guardKey = actorLockKey(this.actor);
        if (TEAM_MANEUVER_IN_FLIGHT.has(guardKey)) return;
        TEAM_MANEUVER_IN_FLIGHT.add(guardKey);
        try {
            return await MarvelMultiverseActorSheetBase.#activateTeamManeuver.call(this);
        } finally {
            TEAM_MANEUVER_IN_FLIGHT.delete(guardKey);
        }
    }

    static async #activateTeamManeuver() {
        const tmType = String(this.actor.system.teamManeuver?.maneuverType || '').toLowerCase();
        const tmLevel = Number(this.actor.system.teamManeuver?.level) || 0;
        if (!tmType || !tmLevel) {
            ui.notifications.warn(game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.SelectFirst'));
            return;
        }

        // p. 38: activated only at the start of a round, so a combat must be running. This also makes
        // the "this round" benefits expire instead of lasting indefinitely outside combat.
        if (!canActivateTeamManeuver()) {
            ui.notifications.warn(game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.NeedsCombat'));
            return;
        }

        const maneuver = CONFIG.MARVEL_MULTIVERSE.teamManeuvers.find(
            (m) => m.maneuverType.toLowerCase() === tmType
        );
        const levelData = maneuver?.levels?.find((l) => l.level === tmLevel);
        if (!maneuver || !levelData) return;

        const focusCost = Number(levelData.focusCost) || tmLevel * 5;
        const typeLabel = game.i18n.localize(`MARVEL_MULTIVERSE.TeamManeuver.${tmType}`);
        const title = game.i18n.format('MARVEL_MULTIVERSE.TeamManeuver.Activated', {
            type: typeLabel,
            level: tmLevel,
        });

        // Core Rulebook p. 38–39: the maneuver lasts "this round". Defensive DR is an AE change; the
        // Offensive benefits are read by the roll pipeline only while the stamped round is current
        // (see helpers/team-maneuver.mjs), so they never leak into later rounds or non-attack checks.
        const changes = [];
        if (tmType === 'defensive') {
            const drValue = tmLevel === 1 ? '2' : tmLevel === 2 ? '4' : '8';
            changes.push(
                { key: 'system.healthDamageReduction', mode: 4, value: drValue },
                { key: 'system.focusDamageReduction', mode: 4, value: drValue }
            );
        }

        // M3: Focus is re-read and debited under the actor lock shared with powers and recovery checks
        // (p. 81: never below 1). The lock is released before the Rally dialog below, whose recovery
        // check takes the same lock.
        const spent = await runExclusive(actorLockKey(this.actor), async () => {
            const result = await commitResourceSpend(this.actor, 'system.focus.value', focusCost, {
                minRemaining: 1,
            });
            if (!result.ok) return result;

            // Remove previous Team Maneuver effect on this actor before applying the new one.
            const prevTmIds = this.actor.effects
                .filter((ae) => ae.getFlag('marvel-multiverso-rpg', 'teamManeuver'))
                .map((ae) => ae.id);
            if (prevTmIds.length > 0) {
                await this.actor.deleteEmbeddedDocuments('ActiveEffect', prevTmIds);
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
                    // M5: expires at the end of the activation round (v14 duration semantics are
                    // documented in teamManeuverDuration).
                    duration: teamManeuverDuration(),
                    changes,
                    description: levelData.description,
                    flags: { 'marvel-multiverso-rpg': teamManeuverFlags(tmType, tmLevel) },
                },
                { parent: this.actor }
            );
            return result;
        });
        if (!spent.ok) {
            ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.TeamManeuver.FocusInsufficient', {
                    actor: this.actor.name,
                    cost: focusCost,
                })
            );
            return;
        }
        const remaining = spent.remaining;

        // Older versions stored Offensive Lv. 3 as a boolean actor flag; the AE replaces it.
        if (this.actor.getFlag('marvel-multiverso-rpg', 'forceFantastic') !== undefined) {
            await this.actor.unsetFlag('marvel-multiverso-rpg', 'forceFantastic');
        }

        const focusNote = game.i18n.format('MARVEL_MULTIVERSE.Sheet.FocusCostSpent', {
            cost: focusCost,
            remaining,
        });

        await ChatMessage.create(
            {
                speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                content: `<div class="mm-tm-card"><strong>${title}</strong><p>${levelData.description}</p><small>${focusNote}</small></div>`,
            },
            { messageMode: getMessageMode() }
        );

        if (tmType === 'rally' && tmLevel === 2) {
            // Core Rulebook p. 39: Rally Lv. 2 — a recovery roll for Health or Focus "as if they had
            // spent a Karma" (same check as Karma recovery, without spending Karma).
            const rallyTitle = game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.RallyRecoveryTitle');
            await foundry.applications.api.DialogV2.wait({
                window: { title: rallyTitle },
                content: `<p>${game.i18n.format('MARVEL_MULTIVERSE.TeamManeuver.RallyRecoveryPrompt', { actor: foundry.utils.escapeHTML(this.actor.name) })}</p>`,
                buttons: [
                    {
                        action: 'health',
                        label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryHealth'),
                        icon: 'fas fa-heart',
                        default: true,
                        callback: () =>
                            rollRecovery(this.actor, 'health', { spendKarma: false, title: rallyTitle }),
                    },
                    {
                        action: 'focus',
                        label: game.i18n.localize('MARVEL_MULTIVERSE.Karma.RecoveryFocus'),
                        icon: 'fas fa-bolt',
                        callback: () =>
                            rollRecovery(this.actor, 'focus', { spendKarma: false, title: rallyTitle }),
                    },
                    {
                        action: 'skip',
                        label: game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.Skip'),
                    },
                ],
                rejectClose: false,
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

        // Power buttons with an ability: one pipeline in Item#roll (A-10). It spends Focus only after
        // the roll message, applies conditions/Team Maneuvers and uses the item's own formula.
        if (dataset.formula && item && typeof item.roll === 'function') {
            return item.roll({ fallbackFormula: '{1d6,1dm,1d6}' });
        }

        if (dataset.formula) {
            const abilityKey = dataset.label;
            const abilityI18n = CONFIG.MARVEL_MULTIVERSE.abilities[abilityKey];
            const ability = abilityI18n
                ? game.i18n.localize(abilityI18n)
                : (CONFIG.MARVEL_MULTIVERSE.damageAbility[abilityKey] ?? abilityKey);
            let label = `${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.Ability')}: ${ability}`;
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
            // v14: visibility comes from `core.messageMode` (A-23).
            const messageMode = getMessageMode();

            const targetActors = Array.from(game.user?.targets ?? [])
                .map((t) => t.actor)
                .filter(Boolean);
            const condInfo = this.actor?.getRollConditionInfo?.({
                abilityKey,
                isAttack: false,
                targetActors,
            }) ?? {
                troubleReasons: [],
                edgeReasons: [],
                reminders: [],
                incapacitated: [],
                edgeMode: 0,
            };

            // p. 15: net Trouble is applied while evaluating; net Edge stays a choice in the chat card.
            const roll = new CONFIG.Dice.MarvelMultiverseRoll(
                dataset.formula,
                this.actor.getRollData(),
                buildD616RollOptions(condInfo)
            );
            await roll.evaluate();
            label = appendConditionNotes(label, condInfo, { actorName: this.actor.name, roll });

            const targetDefKey = abilityKey || 'mle';
            const targets = Array.from(game.user?.targets ?? [])
                .map((token) => {
                    const targetActor = token.actor;
                    if (!targetActor) return null;
                    const ac = Number(targetActor.system?.abilities?.[targetDefKey]?.defense) || 10;
                    return {
                        name: token.name || targetActor.name,
                        img: token.document?.texture?.src || targetActor.img,
                        ac,
                        autoHit: false,
                        uuid: token.document?.uuid || targetActor.uuid,
                        defenseAbility: targetDefKey,
                    };
                })
                .filter(Boolean);

            await roll.toMessage(
                {
                    speaker,
                    flavor: label,
                    title,
                    flags: {
                        'marvel-multiverso-rpg': {
                            itemId: null,
                            actorId: this.actor.id,
                            targets,
                        },
                    },
                },
                { messageMode }
            );
            return roll;
        }
    }
}
