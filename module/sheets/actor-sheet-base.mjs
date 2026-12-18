import {
  onManageActiveEffect,
  prepareActiveEffectCategories,
} from "../helpers/effects.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Shared base ActorSheetV2 for Character and NPC sheets in Marvel Multiverso RPG (Foundry VTT v14+).
 * @extends {ActorSheetV2}
 */
export class MarvelMultiverseActorSheetBase extends HandlebarsApplicationMixin(
  ActorSheetV2
) {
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
    context.cssClass = this.isEditable ? "editable" : "locked";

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
      CONFIG.MARVEL_MULTIVERSE.teamManeuvers.map((teamMan) => [
        teamMan.maneuverType.toLowerCase(),
        teamMan.maneuverType,
      ])
    );
    context.teamManeuverLevels = Object.fromEntries(
      [1, 2, 3].map((tml) => [tml, tml.toString()])
    );

    context.elements = Object.fromEntries(
      Object.keys(CONFIG.MARVEL_MULTIVERSE.elements).map((k) => [
        k,
        game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.elements[k].label),
      ])
    );

    context.effects = prepareActiveEffectCategories(
      this.actor.allApplicableEffects()
    );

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

      if (i.type === "origin") origins.push(i);
      if (i.type === "occupation") {
        occupations.push(i);
      } else if (i.type === "item") {
        gear.push(i);
      } else if (i.type === "weapon") {
        weapons.push(i);
      } else if (i.type === "trait") {
        traits.push(i);
      } else if (i.type === "tag") {
        tags.push(i);
      } else if (i.type === "power") {
        const powersets = i.system.powerSet.split(",");
        const psKey = powersets[0].trim();
        if (powers[psKey]) powers[psKey].push(i);
      }
    }

    context.gear = gear;
    context.origins = origins;
    context.occupations = occupations;
    context.weapons = weapons;
    context.traits = traits;
    context.tags = tags;
    context.powers = powers;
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
      for (const i of context.items.filter((item) => item.type === "power")) {
        const mappedPowersets = i.system.powerSet
          .split(",")
          .map((ps) => CONFIG.MARVEL_MULTIVERSE.reverseSetList[ps.trim()]);
        if (mappedPowersets[0] && context.system.powers[mappedPowersets[0]]) {
          context.system.powers[mappedPowersets[0]].push(i);
        }
      }
    }

    if (Array.isArray(context.system.origins)) {
      for (const i of context.items.filter((item) => item.type === "origin")) {
        context.system.origins.push(i);
      }
    }
  }

  /* -------------------------------------------- */

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);

    new foundry.applications.ux.Tabs({
      navSelector: ".sheet-tabs",
      contentSelector: ".sheet-body",
      initial: "abilities",
    }).bind(this.element);

    const sizeSelect = this.element.querySelector('select[name="system.size"]');
    if (sizeSelect) {
      sizeSelect.addEventListener("change", this._onSizeChange.bind(this));
    }

    if (this.actor.isOwner) {
      const handler = (ev) => this._onDragStart(ev);
      for (const li of this.element.querySelectorAll("li.item")) {
        if (li.classList.contains("inventory-header")) continue;
        li.setAttribute("draggable", true);
        li.addEventListener("dragstart", handler, false);
      }
    }
  }

  /* -------------------------------------------- */
  /*  Action Handlers (ApplicationV2)             */
  /* -------------------------------------------- */

  static #onItemEdit(event, target) {
    const li = target.closest(".item");
    const item = this.actor.items.get(li?.dataset?.itemId);
    item?.sheet.render(true);
  }

  static async #onItemCreateAction(event, target) {
    event.preventDefault();
    const type = target.dataset.type;
    const data = foundry.utils.duplicate(target.dataset);
    const typeLabel =
      game.i18n.localize(`TYPES.Item.${type}`) || type.capitalize();
    const name = game.i18n.format("DOCUMENT.New", { type: typeLabel });
    const itemData = {
      name,
      type,
      system: data,
    };
    itemData.system.type = undefined;
    return await Item.create(itemData, { parent: this.actor });
  }

  static async #onItemDelete(event, target) {
    const li = target.closest(".item");
    const itemId = li?.dataset?.itemId;
    if (itemId) {
      await this.actor.deleteEmbeddedDocuments("Item", [itemId]);
    }
  }

  static #onManageEffect(event, target) {
    if (!target.classList.contains("effect-control")) return;
    const row = target.closest("li");
    const document =
      row?.dataset?.parentId === this.actor.id
        ? this.actor
        : this.actor.items.get(row?.dataset?.parentId);
    if (document) return onManageActiveEffect(event, document, target);
  }

  static #onRollInitiative() {
    return this.actor.rollInitiative({ createCombatants: true });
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
    const sizeEffectNames = Object.keys(
      CONFIG.MARVEL_MULTIVERSE.sizeEffects
    ).map((key) => CONFIG.MARVEL_MULTIVERSE.sizeEffects[key].name);

    const currentSizeEffects = this.actor.effects.contents.filter((effect) =>
      sizeEffectNames.includes(effect.name)
    );
    const currentSizeEffectIds = currentSizeEffects.map((ae) => ae._id);

    if (currentSizeEffectIds.length > 0) {
      await this.actor.deleteEmbeddedDocuments(
        "ActiveEffect",
        currentSizeEffectIds
      );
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

    if (!this.actor.items.map((i) => i.name).includes(itemData.name)) {
      if (
        itemData.type === "power" &&
        itemData.system.powerSet === "Elemental Control" &&
        !itemData.system.element
      ) {
        itemData.system.element = this.actor.system.defaultElement;
      }

      if (itemData.type === "occupation") {
        for (const tag of itemData.system.tags ?? []) {
          await this._createTag(tag);
        }
        for (const trait of itemData.system.traits ?? []) {
          await this._createTrait(trait);
        }
      } else if (itemData.type === "origin") {
        for (const tag of itemData.system.tags ?? []) {
          await this._createTag(tag);
        }
        for (const trait of itemData.system.traits ?? []) {
          await this._createTrait(trait);
        }
        for (const power of itemData.system.powers ?? []) {
          const newItemData = {
            name: power.name,
            type: "power",
            system: power.system,
          };
          if (this.actor.system.defaultElement) {
            newItemData.system.element = this.actor.system.defaultElement;
          }
          await Item.implementation.create(newItemData, { parent: this.actor });
        }
      } else if (
        itemData.type === "trait" &&
        ["Big", "Small"].includes(itemData.name)
      ) {
        await this._changeSizeEffect(itemData.name.toLowerCase());
      }

      return await Item.implementation.create(itemData, { parent: this.actor });
    }
    return null;
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event
   * @param {HTMLElement} element
   * @private
   */
  _handleRoll(event, element) {
    event.preventDefault();
    const dataset = element.dataset;

    const itemId = element.closest(".item")?.dataset?.itemId;
    const item = this.actor.items.get(itemId);

    if (dataset.rollType === "item") {
      if (item) return item.roll();
    }

    if (dataset.formula) {
      const abilityKey = dataset.label;
      const abilityI18n = CONFIG.MARVEL_MULTIVERSE.abilities[abilityKey];
      const ability = abilityI18n
        ? game.i18n.localize(abilityI18n)
        : (CONFIG.MARVEL_MULTIVERSE.damageAbility[abilityKey] ?? abilityKey);
      let label = `${game.i18n.localize("MARVEL_MULTIVERSE.Sheet.Ability")}: ${ability}`;
      if (item) {
        const itemTypeLabel =
          game.i18n.localize(`TYPES.Item.${item.type}`) || item.type;
        label += `<br/>${itemTypeLabel}: ${item.name}`;
      }
      const title = dataset.power ? `[${game.i18n.localize("TYPES.Item.power")}] ${dataset.power}` : "";

      if (dataset.damagetype) {
        const dmgTypeLabel =
          game.i18n.localize(`MARVEL_MULTIVERSE.DamageType.${dataset.damagetype}`) ||
          dataset.damagetype;
        label += `<br/>${game.i18n.localize("MARVEL_MULTIVERSE.Sheet.DamageType")}: ${dmgTypeLabel}`;
      }

      const speaker = ChatMessage.getSpeaker({ actor: this.actor });
      const rollMode = game.settings.get("core", "rollMode");

      if (item?.system?.description) {
        ChatMessage.create({
          speaker,
          rollMode,
          flavor: label,
          content: `<div>${item.system.description}</div><div>${
            item.system.effect ? item.system.effect : ""
          }</div>`,
        });
      }

      const roll = new CONFIG.Dice.MarvelMultiverseRoll(
        dataset.formula,
        this.actor.getRollData()
      );

      roll.toMessage(
        {
          speaker,
          flavor: label,
          rollMode,
          title,
        },
        { rollMode, itemId }
      );
      return roll;
    }
  }
}
