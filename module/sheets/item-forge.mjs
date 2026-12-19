const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const FORGE_TYPES = ["power", "origin", "occupation", "trait", "tag", "weapon"];

// Core Rulebook p. 34 — Common Weapons Table
const COMMON_WEAPON_PRESETS = {
  pistol: { name: "Pistola", kind: "ranged", range: "10 espaços", ability: "agl", target: "agl", mult: "+1" },
  bow: { name: "Arco", kind: "ranged", range: "15 espaços", ability: "agl", target: "agl", mult: "+1" },
  rifle: { name: "Rifle", kind: "ranged", range: "20 espaços", ability: "agl", target: "agl", mult: "+1" },
  sniper: { name: "Rifle de Precisão", kind: "ranged", range: "40 espaços", ability: "agl", target: "agl", mult: "+1" },
  shotgun: { name: "Escopeta", kind: "ranged", range: "6 espaços", ability: "agl", target: "agl", mult: "+1" },
  smg: { name: "Submetralhadora", kind: "ranged", range: "10 espaços", ability: "agl", target: "agl", mult: "+1" },
  frag: { name: "Granada de Fragmentação", kind: "ranged", range: "10 espaços", ability: "agl", target: "agl", mult: "×2" },
  flashbang: { name: "Granada de Luz", kind: "ranged", range: "10 espaços", ability: "agl", target: "vig", mult: "0" },
  club: { name: "Porrete", kind: "close", range: "Alcance", ability: "mle", target: "mle", mult: "+1" },
  knife: { name: "Faca", kind: "close", range: "Alcance", ability: "mle", target: "mle", mult: "+1" },
  thrown_knife: { name: "Faca Arremessada", kind: "ranged", range: "5 espaços", ability: "agl", target: "agl", mult: "+1" },
  sword: { name: "Espada", kind: "close", range: "Alcance", ability: "mle", target: "mle", mult: "+2" },
};

const EFFECT_PRESETS = {
  none: { label: "MARVEL_MULTIVERSE.Forge.EffectNone", changes: () => [] },
  // Core Rulebook p. 81: Damage multiplier & DR bonuses do NOT stack -> mode 4 (UPGRADE) takes highest only.
  dmg_mult_mle: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDmgMultMle",
    changes: (v) => [{ key: "system.abilities.mle.damageMultiplier", mode: 4, value: String(v) }],
  },
  dmg_mult_agl: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDmgMultAgl",
    changes: (v) => [{ key: "system.abilities.agl.damageMultiplier", mode: 4, value: String(v) }],
  },
  dmg_mult_ego: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDmgMultEgo",
    changes: (v) => [{ key: "system.abilities.ego.damageMultiplier", mode: 4, value: String(v) }],
  },
  dmg_mult_log: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDmgMultLog",
    changes: (v) => [{ key: "system.abilities.log.damageMultiplier", mode: 4, value: String(v) }],
  },
  dr_health: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDrHealth",
    changes: (v) => [{ key: "system.healthDamageReduction", mode: 4, value: String(v) }],
  },
  dr_focus: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDrFocus",
    changes: (v) => [{ key: "system.focusDamageReduction", mode: 4, value: String(v) }],
  },
  noncom_mle: {
    label: "MARVEL_MULTIVERSE.Forge.EffectNoncomMle",
    changes: (v) => [{ key: "system.abilities.mle.noncom", mode: 4, value: String(v) }],
  },
  noncom_agl: {
    label: "MARVEL_MULTIVERSE.Forge.EffectNoncomAgl",
    changes: (v) => [{ key: "system.abilities.agl.noncom", mode: 4, value: String(v) }],
  },
  noncom_res: {
    label: "MARVEL_MULTIVERSE.Forge.EffectNoncomRes",
    changes: (v) => [{ key: "system.abilities.res.noncom", mode: 4, value: String(v) }],
  },
  noncom_vig: {
    label: "MARVEL_MULTIVERSE.Forge.EffectNoncomVig",
    changes: (v) => [{ key: "system.abilities.vig.noncom", mode: 4, value: String(v) }],
  },
  noncom_ego: {
    label: "MARVEL_MULTIVERSE.Forge.EffectNoncomEgo",
    changes: (v) => [{ key: "system.abilities.ego.noncom", mode: 4, value: String(v) }],
  },
  noncom_log: {
    label: "MARVEL_MULTIVERSE.Forge.EffectNoncomLog",
    changes: (v) => [{ key: "system.abilities.log.noncom", mode: 4, value: String(v) }],
  },
  edge_mle: {
    label: "MARVEL_MULTIVERSE.Forge.EffectEdgeMle",
    changes: () => [{ key: "system.abilities.mle.edge", mode: 5, value: "true" }],
  },
  edge_agl: {
    label: "MARVEL_MULTIVERSE.Forge.EffectEdgeAgl",
    changes: () => [{ key: "system.abilities.agl.edge", mode: 5, value: "true" }],
  },
  edge_res: {
    label: "MARVEL_MULTIVERSE.Forge.EffectEdgeRes",
    changes: () => [{ key: "system.abilities.res.edge", mode: 5, value: "true" }],
  },
  edge_vig: {
    label: "MARVEL_MULTIVERSE.Forge.EffectEdgeVig",
    changes: () => [{ key: "system.abilities.vig.edge", mode: 5, value: "true" }],
  },
  edge_ego: {
    label: "MARVEL_MULTIVERSE.Forge.EffectEdgeEgo",
    changes: () => [{ key: "system.abilities.ego.edge", mode: 5, value: "true" }],
  },
  edge_log: {
    label: "MARVEL_MULTIVERSE.Forge.EffectEdgeLog",
    changes: () => [{ key: "system.abilities.log.edge", mode: 5, value: "true" }],
  },
  health_max: {
    label: "MARVEL_MULTIVERSE.Forge.EffectHealthMax",
    changes: (v) => [{ key: "system.health.max", mode: 2, value: String(v) }],
  },
  focus_max: {
    label: "MARVEL_MULTIVERSE.Forge.EffectFocusMax",
    changes: (v) => [{ key: "system.focus.max", mode: 2, value: String(v) }],
  },
  def_mle: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDefMle",
    changes: (v) => [{ key: "system.abilities.mle.defense", mode: 2, value: String(v) }],
  },
  def_agl: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDefAgl",
    changes: (v) => [{ key: "system.abilities.agl.defense", mode: 2, value: String(v) }],
  },
  def_res: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDefRes",
    changes: (v) => [{ key: "system.abilities.res.defense", mode: 2, value: String(v) }],
  },
  def_vig: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDefVig",
    changes: (v) => [{ key: "system.abilities.vig.defense", mode: 2, value: String(v) }],
  },
  def_ego: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDefEgo",
    changes: (v) => [{ key: "system.abilities.ego.defense", mode: 2, value: String(v) }],
  },
  def_log: {
    label: "MARVEL_MULTIVERSE.Forge.EffectDefLog",
    changes: (v) => [{ key: "system.abilities.log.defense", mode: 2, value: String(v) }],
  },
  init_edge: {
    label: "MARVEL_MULTIVERSE.Forge.EffectInitEdge",
    changes: () => [{ key: "system.attributes.init.edge", mode: 5, value: "true" }],
  },
  move_flight: {
    label: "MARVEL_MULTIVERSE.Forge.EffectFlight",
    changes: () => [
      { key: "system.movement.flight.active", mode: 5, value: "true" },
      { key: "system.movement.flight.calc", mode: 5, value: "rank" },
    ],
  },
  move_swingline: {
    label: "MARVEL_MULTIVERSE.Forge.EffectSwingline",
    changes: () => [
      { key: "system.movement.swingline.active", mode: 5, value: "true" },
      { key: "system.movement.swingline.calc", mode: 5, value: "rank" },
    ],
  },
  move_run: {
    label: "MARVEL_MULTIVERSE.Forge.EffectRunSpeed",
    changes: (v) => [{ key: "system.movement.run.value", mode: 2, value: String(v) }],
  },
};

/**
 * Automated Marvel Multiverse Item Forge (Powers, Origins, Occupations, Traits, Tags, Weapons).
 * Invocable via Macro: `game.MarvelMultiverse.openItemForge()` or from the Items Directory.
 * @extends {ApplicationV2}
 */
export class MarvelMultiverseItemForge extends HandlebarsApplicationMixin(
  ApplicationV2
) {
  /** @override */
  static DEFAULT_OPTIONS = {
    id: "marvel-multiverso-item-forge",
    classes: ["marvel-multiverse", "mm-wizard", "mm-forge"],
    tag: "form",
    window: {
      title: "MARVEL_MULTIVERSE.Forge.Title",
      icon: "fas fa-hammer",
      resizable: true,
    },
    position: {
      width: 720,
      height: 660,
    },
    actions: {
      selectType: MarvelMultiverseItemForge.#onSelectType,
      addEffect: MarvelMultiverseItemForge.#onAddEffect,
      removeEffect: MarvelMultiverseItemForge.#onRemoveEffect,
      createItem: MarvelMultiverseItemForge.#onCreateItem,
      createMacro: MarvelMultiverseItemForge.#onCreateMacro,
    },
  };

  /** @override */
  static PARTS = {
    form: {
      template: "systems/marvel-multiverso-rpg/templates/item/item-forge.hbs",
    },
  };

  constructor(options = {}) {
    super(options);
    const requestedType = FORGE_TYPES.includes(options.type) ? options.type : "power";
    this.forgeData = {
      type: requestedType,
      targetActorId: options.actor?.id ?? "",
      autoFolder: true,
      name: "",
      description: "",
      // Power fields
      powerSet: "Basic",
      element: "",
      action: "Padrão",
      trigger: "",
      duration: "Instantânea",
      range: "Alcance",
      cost: "",
      prerequisites: "",
      effect: "",
      ability: "",
      attackTarget: "",
      attackKind: "close",
      damageType: "health",
      attackMultiplier: 0,
      // Origin / Occupation fields
      minimumRank: 1,
      examples: "",
      suggestedOccupation: "",
      limitation: "",
      linkedTraits: "",
      linkedTags: "",
      linkedPowers: "",
      // Trait / Tag fields
      restriction: "",
      rarity: "",
      multiple: false,
      // Weapon fields
      weaponKind: "close",
      weaponRange: "Alcance",
      weaponAbility: "mle",
      weaponTarget: "mle",
      damageMultiplierBonus: "+1",
      weaponRule: "",
      weaponPreset: "",
      // ActiveEffect presets (supports multiple simultaneous effects per Power/Trait)
      effectPreset: "none",
      effectValue: 1,
      effectsList: [],
    };
  }

  _splitCsv(text) {
    return String(text || "")
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  _captureInputs() {
    const form = this.element;
    if (!form) return;
    const read = (sel) => form.querySelector(sel)?.value;
    const readCheck = (sel) => form.querySelector(sel)?.checked;

    const stringKeys = [
      "targetActorId",
      "name",
      "description",
      "powerSet",
      "element",
      "action",
      "trigger",
      "duration",
      "range",
      "cost",
      "prerequisites",
      "effect",
      "ability",
      "attackTarget",
      "attackKind",
      "damageType",
      "examples",
      "suggestedOccupation",
      "limitation",
      "linkedTraits",
      "linkedTags",
      "linkedPowers",
      "restriction",
      "rarity",
      "weaponKind",
      "weaponRange",
      "weaponAbility",
      "weaponTarget",
      "damageMultiplierBonus",
      "weaponRule",
      "effectPreset",
    ];
    for (const k of stringKeys) {
      const val = read(`[name="${k}"]`);
      if (val !== undefined) this.forgeData[k] = val;
    }
    const numKeys = ["attackMultiplier", "minimumRank", "effectValue"];
    for (const k of numKeys) {
      const val = read(`[name="${k}"]`);
      if (val !== undefined) this.forgeData[k] = Number(val) || 0;
    }
    const autoFolder = readCheck('[name="autoFolder"]');
    if (autoFolder !== undefined) this.forgeData.autoFolder = autoFolder;
    const multiple = readCheck('[name="multiple"]');
    if (multiple !== undefined) this.forgeData.multiple = multiple;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const d = this.forgeData;

    const typeTabs = FORGE_TYPES.map((t) => ({
      type: t,
      label: game.i18n.localize(`TYPES.Item.${t}`),
      active: d.type === t,
    }));

    const powerSetOptions = Object.fromEntries(
      Object.values(CONFIG.MARVEL_MULTIVERSE.powersets).map((ps) => [
        ps.label,
        ps.i18n ? game.i18n.localize(ps.i18n) : ps.label,
      ])
    );
    const abilityOptions = Object.fromEntries(
      Object.entries(CONFIG.MARVEL_MULTIVERSE.abilities).map(([k, i18n]) => [
        k,
        game.i18n.localize(i18n),
      ])
    );
    const elementOptions = Object.fromEntries(
      Object.entries(CONFIG.MARVEL_MULTIVERSE.elements).map(([k, v]) => [
        k,
        game.i18n.localize(v.label),
      ])
    );
    const attackKindOptions = {
      close: game.i18n.localize("MARVEL_MULTIVERSE.AttackKind.close"),
      ranged: game.i18n.localize("MARVEL_MULTIVERSE.AttackKind.ranged"),
    };
    const damageTypeOptions = {
      health: game.i18n.localize("MARVEL_MULTIVERSE.DamageType.health"),
      focus: game.i18n.localize("MARVEL_MULTIVERSE.DamageType.focus"),
    };
    const effectPresetOptions = Object.fromEntries(
      Object.entries(EFFECT_PRESETS).map(([k, v]) => [k, game.i18n.localize(v.label)])
    );
    const weaponPresetOptions = Object.fromEntries(
      Object.entries(COMMON_WEAPON_PRESETS).map(([k, w]) => [
        k,
        `${w.name} (${w.range}, ${w.mult})`,
      ])
    );
    const actorOptions = Object.fromEntries(
      game.actors.map((a) => [a.id, `${a.name} (${game.i18n.localize(`TYPES.Actor.${a.type}`)})`])
    );

    return {
      ...context,
      d,
      typeTabs,
      isPower: d.type === "power",
      isOrigin: d.type === "origin",
      isOccupation: d.type === "occupation",
      isTrait: d.type === "trait",
      isTag: d.type === "tag",
      isWeapon: d.type === "weapon",
      supportsEffect: d.type === "power" || d.type === "trait",
      powerSetOptions,
      abilityOptions,
      elementOptions,
      attackKindOptions,
      damageTypeOptions,
      effectPresetOptions,
      weaponPresetOptions,
      effectsList: d.effectsList.map((ef, index) => ({
        index,
        preset: ef.preset,
        label: game.i18n.localize(EFFECT_PRESETS[ef.preset]?.label ?? ef.preset),
        value: ef.value,
      })),
      actorOptions,
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const presetSel = this.element.querySelector('select[name="weaponPreset"]');
    if (presetSel) {
      presetSel.addEventListener("change", (ev) => {
        const key = ev.target.value;
        const p = COMMON_WEAPON_PRESETS[key];
        if (!p) return;
        this._captureInputs();
        this.forgeData.weaponPreset = key;
        this.forgeData.name = p.name;
        this.forgeData.weaponKind = p.kind;
        this.forgeData.weaponRange = p.range;
        this.forgeData.weaponAbility = p.ability;
        this.forgeData.weaponTarget = p.target;
        this.forgeData.damageMultiplierBonus = p.mult;
        this.render();
      });
    }
  }

  /**
   * Build embedded trait/tag/power stubs from comma-separated names, reusing world items if found.
   */
  _resolveLinkedItems(csvText, itemType) {
    return this._splitCsv(csvText).map((name) => {
      const existing = game.items.find(
        (i) => i.type === itemType && i.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) return existing.toObject();
      if (itemType === "power") {
        return {
          name,
          type: "power",
          system: { powerSet: "Basic" },
        };
      }
      return { name, type: itemType, system: {} };
    });
  }

  async _ensureFolder(itemType) {
    const folderName = game.i18n.localize(`TYPES.Item.${itemType}`);
    const existing = game.folders.find(
      (f) => f.type === "Item" && f.name.toLowerCase() === folderName.toLowerCase()
    );
    if (existing) return existing.id;
    const created = await Folder.create({
      name: folderName,
      type: "Item",
      color: "#8b0502",
    });
    return created?.id ?? null;
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onSelectType(_event, target) {
    this._captureInputs();
    const nextType = target.dataset.type;
    if (FORGE_TYPES.includes(nextType)) {
      this.forgeData.type = nextType;
      this.render();
    }
  }

  static #onAddEffect() {
    this._captureInputs();
    const preset = this.forgeData.effectPreset;
    if (!preset || preset === "none" || !EFFECT_PRESETS[preset]) return;
    this.forgeData.effectsList.push({
      preset,
      value: Number(this.forgeData.effectValue) || 1,
    });
    this.forgeData.effectPreset = "none";
    this.render();
  }

  static #onRemoveEffect(_event, target) {
    this._captureInputs();
    const idx = Number(target.dataset.index);
    if (Number.isInteger(idx) && idx >= 0 && idx < this.forgeData.effectsList.length) {
      this.forgeData.effectsList.splice(idx, 1);
      this.render();
    }
  }

  static async #onCreateMacro() {
    const macroName = game.i18n.localize("MARVEL_MULTIVERSE.Forge.MacroName");
    let macro = game.macros.find((m) => m.name === macroName);
    if (!macro) {
      macro = await Macro.create({
        name: macroName,
        type: "script",
        img: "icons/tools/smithing/hammer-sledge-steel-grey.webp",
        command: "game.MarvelMultiverse.openItemForge();",
      });
    }
    ui.notifications.info(
      game.i18n.format("MARVEL_MULTIVERSE.Forge.MacroReady", { name: macro.name })
    );
    return macro;
  }

  static async #onCreateItem(event) {
    event.preventDefault();
    this._captureInputs();
    const d = this.forgeData;
    const name = d.name.trim();
    if (!name) {
      ui.notifications.warn(game.i18n.localize("MARVEL_MULTIVERSE.Forge.NameRequired"));
      return;
    }

    const itemData = {
      name,
      type: d.type,
      system: {
        description: d.description.trim(),
      },
      effects: [],
    };

    if (d.type === "power") {
      Object.assign(itemData.system, {
        powerSet: d.powerSet || "Basic",
        isElemental: d.powerSet === "Elemental Control",
        element: d.element || "",
        action: d.action.trim(),
        trigger: d.trigger.trim(),
        duration: d.duration.trim(),
        range: d.range.trim(),
        cost: d.cost.trim(),
        prerequisites: d.prerequisites.trim(),
        effect: d.effect.trim(),
        ability: d.ability || "",
        attack: Boolean(d.ability),
        attackTarget: d.attackTarget || "",
        attackKind: d.attackKind || "close",
        damageType: d.damageType || "health",
        attackMultiplier: Number(d.attackMultiplier) || 0,
        formula: "{1d6,1dm,1d6}",
      });
    } else if (d.type === "origin") {
      Object.assign(itemData.system, {
        minimumRank: Number(d.minimumRank) || 0,
        examples: d.examples.trim(),
        suggestedOccupation: d.suggestedOccupation.trim(),
        limitation: d.limitation.trim(),
        traits: this._resolveLinkedItems(d.linkedTraits, "trait"),
        tags: this._resolveLinkedItems(d.linkedTags, "tag"),
        powers: this._resolveLinkedItems(d.linkedPowers, "power"),
      });
    } else if (d.type === "occupation") {
      Object.assign(itemData.system, {
        examples: d.examples.trim(),
        traits: this._resolveLinkedItems(d.linkedTraits, "trait"),
        tags: this._resolveLinkedItems(d.linkedTags, "tag"),
      });
    } else if (d.type === "trait") {
      Object.assign(itemData.system, {
        restriction: d.restriction.trim(),
        multiple: Boolean(d.multiple),
      });
    } else if (d.type === "tag") {
      Object.assign(itemData.system, {
        restriction: d.restriction.trim(),
        rarity: d.rarity.trim(),
        multiple: Boolean(d.multiple),
      });
    } else if (d.type === "weapon") {
      Object.assign(itemData.system, {
        kind: d.weaponKind || "close",
        attackKind: d.weaponKind || "close",
        range: d.weaponRange.trim() || "Alcance",
        ability: d.weaponAbility || "mle",
        attack: true,
        attackTarget: d.weaponTarget || "mle",
        damageMultiplierBonus: d.damageMultiplierBonus.trim() || "0",
        damageType: d.damageType || "health",
        rule: d.weaponRule.trim(),
        formula: "{1d6,1dm,1d6}",
      });
    }

    // Attach all queued ActiveEffects (plus currently selected preset if not yet clicked "Add")
    if (d.type === "power" || d.type === "trait") {
      const pendingEffects = [...d.effectsList];
      if (d.effectPreset && d.effectPreset !== "none" && EFFECT_PRESETS[d.effectPreset]) {
        pendingEffects.push({
          preset: d.effectPreset,
          value: Number(d.effectValue) || 1,
        });
      }
      const allChanges = [];
      for (const ef of pendingEffects) {
        const preset = EFFECT_PRESETS[ef.preset];
        if (!preset) continue;
        allChanges.push(...preset.changes(Number(ef.value) || 1));
      }
      if (allChanges.length > 0) {
        itemData.effects.push({
          name,
          icon: "icons/svg/aura.svg",
          disabled: false,
          transfer: true,
          changes: allChanges,
        });
      }
    }

    const parentActor = d.targetActorId ? game.actors.get(d.targetActorId) : null;
    let created;
    if (parentActor) {
      created = await Item.create(itemData, { parent: parentActor });
    } else {
      if (d.autoFolder) {
        const folderId = await this._ensureFolder(d.type);
        if (folderId) itemData.folder = folderId;
      }
      created = await Item.create(itemData);
    }

    if (created) {
      ui.notifications.info(
        game.i18n.format("MARVEL_MULTIVERSE.Forge.Created", {
          type: game.i18n.localize(`TYPES.Item.${d.type}`),
          name: created.name,
        })
      );
      this.forgeData.name = "";
      this.forgeData.description = "";
      this.forgeData.effect = "";
      this.forgeData.trigger = "";
      this.forgeData.effectPreset = "none";
      this.forgeData.effectsList = [];
      this.render();
    }
    return created;
  }
}
