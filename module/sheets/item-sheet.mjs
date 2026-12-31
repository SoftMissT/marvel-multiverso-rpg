import {
  onManageActiveEffect,
  prepareActiveEffectCategories,
} from "../helpers/effects.mjs";
import { isSheetDarkMode } from "../helpers/settings.mjs";
import { getFxPresetSelectOptions } from "../fx/index.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Extend ItemSheetV2 for Marvel Multiverso RPG (Foundry VTT v14+).
 * @extends {ItemSheetV2}
 */
export class MarvelMultiverseItemSheet extends HandlebarsApplicationMixin(
  ItemSheetV2
) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["marvel-multiverse", "sheet", "item"],
    position: {
      width: 520,
      height: 480,
    },
    window: {
      resizable: true,
    },
    form: {
      submitOnChange: true,
    },
    actions: {
      create: MarvelMultiverseItemSheet.#onManageEffect,
      edit: MarvelMultiverseItemSheet.#onManageEffect,
      delete: MarvelMultiverseItemSheet.#onManageEffect,
      toggle: MarvelMultiverseItemSheet.#onManageEffect,
    },
  };

  /** @override */
  static PARTS = {
    sheet: {
      template: "systems/marvel-multiverso-rpg/templates/item/item-sheet.hbs",
      scrollable: [".sheet-body"],
    },
  };

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    const path = "systems/marvel-multiverso-rpg/templates/item";
    parts.sheet = {
      ...parts.sheet,
      template: `${path}/item-${this.item.type}-sheet.hbs`,
    };
    return parts;
  }

  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    context.item = this.item;
    context.data = this.item;
    context.system = this.item.system;
    context.flags = this.item.flags;
    context.editable = this.isEditable;
    context.cssClass = this.isEditable ? "editable" : "locked";
    context.rollData = this.item.getRollData();
    context.effects = prepareActiveEffectCategories(this.item.effects);

    if (this.item.type === "power" || this.item.type === "weapon") {
      context.elements = Object.fromEntries(
        Object.keys(CONFIG.MARVEL_MULTIVERSE.elements).map((k) => [
          k,
          game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.elements[k].label),
        ])
      );
      context.selectedElement = context.system.element;
      if (this.item.type === "power") {
        context.fxPresetOptions = getFxPresetSelectOptions();
      }

      context.damageTypes = {
        health: {
          label: game.i18n.localize("MARVEL_MULTIVERSE.DamageType.health"),
        },
        focus: {
          label: game.i18n.localize("MARVEL_MULTIVERSE.DamageType.focus"),
        },
      };

      context.attackKinds = {
        ranged: {
          label: game.i18n.localize("MARVEL_MULTIVERSE.AttackKind.ranged"),
        },
        close: {
          label: game.i18n.localize("MARVEL_MULTIVERSE.AttackKind.close"),
        },
      };
      context.attackEdgeModes = {
        edge: { label: game.i18n.localize("MARVEL_MULTIVERSE.edgeMode.edge") },
        normal: {
          label: game.i18n.localize("MARVEL_MULTIVERSE.edgeMode.normal"),
        },
        trouble: {
          label: game.i18n.localize("MARVEL_MULTIVERSE.edgeMode.trouble"),
        },
      };
      context.abilities = {
        mle: {
          label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities.mle),
        },
        agl: {
          label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities.agl),
        },
        res: {
          label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities.res),
        },
        vig: {
          label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities.vig),
        },
        ego: {
          label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities.ego),
        },
        log: {
          label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities.log),
        },
      };
    }

    return context;
  }

  /* -------------------------------------------- */

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.element?.classList?.toggle("mm-dark-mode", isSheetDarkMode());

    new foundry.applications.ux.Tabs({
      navSelector: ".sheet-tabs",
      contentSelector: ".sheet-body",
      initial: "description",
    }).bind(this.element);
  }

  /* -------------------------------------------- */
  /*  Action Handlers (ApplicationV2)             */
  /* -------------------------------------------- */

  static #onManageEffect(event, target) {
    if (!this.isEditable || !target.classList.contains("effect-control")) return;
    return onManageActiveEffect(event, this.item, target);
  }
}
