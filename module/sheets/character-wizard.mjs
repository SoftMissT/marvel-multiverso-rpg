import { applySheetTheme } from "./actor-sheet-base.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const ABILITY_KEYS = ["mle", "agl", "res", "vig", "ego", "log"];

/**
 * Guided 4-step Character Creation Wizard by Rank (ApplicationV2) for Marvel Multiverso RPG.
 * @extends {ApplicationV2}
 */
export class MarvelMultiverseCharacterWizard extends HandlebarsApplicationMixin(
  ApplicationV2
) {
  /** @override */
  static DEFAULT_OPTIONS = {
    id: "marvel-multiverso-character-wizard",
    classes: ["marvel-multiverse", "mm-wizard"],
    tag: "form",
    window: {
      title: "MARVEL_MULTIVERSE.Wizard.Title",
      icon: "fas fa-wand-magic-sparkles",
      resizable: true,
    },
    position: {
      width: 680,
      height: 620,
    },
    actions: {
      goStep: MarvelMultiverseCharacterWizard.#onGoStep,
      prevStep: MarvelMultiverseCharacterWizard.#onPrevStep,
      nextStep: MarvelMultiverseCharacterWizard.#onNextStep,
      incAbility: MarvelMultiverseCharacterWizard.#onIncAbility,
      decAbility: MarvelMultiverseCharacterWizard.#onDecAbility,
      resetAbilities: MarvelMultiverseCharacterWizard.#onResetAbilities,
      autoBalance: MarvelMultiverseCharacterWizard.#onAutoBalance,
      finish: MarvelMultiverseCharacterWizard.#onFinish,
    },
  };

  /** @override */
  static PARTS = {
    form: {
      template:
        "systems/marvel-multiverso-rpg/templates/actor/character-wizard.hbs",
    },
  };

  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.step = 1;

    const sys = actor.system;
    const rank = Math.min(10, Math.max(1, Number(sys.attributes?.rank?.value) || 1));
    const abilities = {};
    for (const key of ABILITY_KEYS) {
      abilities[key] = Number(sys.abilities?.[key]?.value) || 0;
    }

    const existingOrigin = actor.items.find((i) => i.type === "origin");
    const existingOccupation = actor.items.find((i) => i.type === "occupation");

    this.wizardData = {
      name: actor.name || "",
      realname: sys.realname || "",
      size: sys.size || "average",
      sheetColor: sys.sheetColor || "#e41d18",
      rank,
      abilities,
      defaultElement: sys.defaultElement || "",
      originId: "",
      originCustom: existingOrigin?.name || "",
      occupationId: "",
      occupationCustom: existingOccupation?.name || "",
      traitsText: "",
      tagsText: "",
      powersText: "",
      powerSet: "Basic",
    };
  }

  /**
   * Compute derived budgets and preview stats from current wizard state.
   */
  _computeStats() {
    const rank = Math.min(10, Math.max(1, Number(this.wizardData.rank) || 1));
    const abilityPointsMax = rank * 5;
    const abilityCap = rank + 3;
    const powersMax = rank * 4;

    const abilityPointsUsed = ABILITY_KEYS.reduce(
      (sum, k) => sum + (Number(this.wizardData.abilities[k]) || 0),
      0
    );
    const abilityRemaining = abilityPointsMax - abilityPointsUsed;
    const overCap = ABILITY_KEYS.some(
      (k) => (Number(this.wizardData.abilities[k]) || 0) > abilityCap
    );

    const healthMax = Math.max(10, (Number(this.wizardData.abilities.res) || 0) * 30);
    const focusMax = Math.max(10, (Number(this.wizardData.abilities.vig) || 0) * 30);
    const initiative = Number(this.wizardData.abilities.vig) || 0;

    const existingPowerItems = this.actor.items.filter((i) => i.type === "power");
    const existingPowers = existingPowerItems.length;
    const newPowersCount = this._splitCsv(this.wizardData.powersText).length;
    const powersTotal = existingPowers + newPowersCount;

    // Core Rulebook p. 67: Thematic Bonus = rank - non-Basic power sets used
    const nonBasicSets = new Set(
      existingPowerItems
        .map((p) => String(p.system?.powerSet || "Basic").trim())
        .filter((ps) => ps && ps.toLowerCase() !== "basic")
    );
    if (
      newPowersCount > 0 &&
      this.wizardData.powerSet &&
      this.wizardData.powerSet.toLowerCase() !== "basic"
    ) {
      nonBasicSets.add(this.wizardData.powerSet.trim());
    }
    const thematicBonus =
      powersTotal > 0 && nonBasicSets.size < rank ? rank - nonBasicSets.size : 0;
    const effectivePowersMax = powersMax + thematicBonus;

    const abilityStatus =
      abilityPointsUsed > abilityPointsMax || overCap
        ? "over"
        : abilityPointsUsed === abilityPointsMax
          ? "exact"
          : "under";

    const powersStatus =
      powersTotal > effectivePowersMax
        ? "over"
        : powersTotal === effectivePowersMax
          ? "exact"
          : "under";

    return {
      rank,
      abilityPointsUsed,
      abilityPointsMax,
      abilityRemaining,
      abilityCap,
      abilityStatus,
      overCap,
      healthMax,
      focusMax,
      karmaMax: rank,
      traitsExtraRank: rank,
      initiative,
      existingPowers,
      newPowersCount,
      powersTotal,
      powersMax: effectivePowersMax,
      thematicBonus,
      powersStatus,
    };
  }

  _splitCsv(text) {
    return String(text || "")
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  /**
   * Sync current DOM inputs into this.wizardData before changing steps or re-rendering.
   */
  _captureFormInputs() {
    const form = this.element;
    if (!form) return;

    const getVal = (sel) => form.querySelector(sel)?.value;
    const name = getVal('input[name="name"]');
    if (name !== undefined) this.wizardData.name = name;
    const realname = getVal('input[name="realname"]');
    if (realname !== undefined) this.wizardData.realname = realname;
    const size = getVal('select[name="size"]');
    if (size !== undefined) this.wizardData.size = size;
    const sheetColor = getVal('input[name="sheetColor"]');
    if (sheetColor !== undefined) this.wizardData.sheetColor = sheetColor;
    const rank = getVal('select[name="rank"]');
    if (rank !== undefined) {
      this.wizardData.rank = Math.min(10, Math.max(1, Number(rank) || 1));
    }
    const defaultElement = getVal('select[name="defaultElement"]');
    if (defaultElement !== undefined) this.wizardData.defaultElement = defaultElement;
    const originId = getVal('select[name="originId"]');
    if (originId !== undefined) this.wizardData.originId = originId;
    const originCustom = getVal('input[name="originCustom"]');
    if (originCustom !== undefined) this.wizardData.originCustom = originCustom;
    const occupationId = getVal('select[name="occupationId"]');
    if (occupationId !== undefined) this.wizardData.occupationId = occupationId;
    const occupationCustom = getVal('input[name="occupationCustom"]');
    if (occupationCustom !== undefined) this.wizardData.occupationCustom = occupationCustom;
    const traitsText = getVal('textarea[name="traitsText"]');
    if (traitsText !== undefined) this.wizardData.traitsText = traitsText;
    const tagsText = getVal('textarea[name="tagsText"]');
    if (tagsText !== undefined) this.wizardData.tagsText = tagsText;
    const powersText = getVal('textarea[name="powersText"]');
    if (powersText !== undefined) this.wizardData.powersText = powersText;
    const powerSet = getVal('select[name="powerSet"]');
    if (powerSet !== undefined) this.wizardData.powerSet = powerSet;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const stats = this._computeStats();

    const sizeOptions = Object.fromEntries(
      Object.keys(CONFIG.MARVEL_MULTIVERSE.sizes).map((k) => [
        k,
        game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.sizes[k].label),
      ])
    );

    const rankOptions = {
      ...Object.fromEntries(
        [1, 2, 3, 4, 5, 6].map((r) => [
          r,
          `${game.i18n.localize("MARVEL_MULTIVERSE.Sheet.Rank")} ${r}`,
        ])
      ),
      10: `${game.i18n.localize("MARVEL_MULTIVERSE.Sheet.Rank")} X (Cósmico — p. 305)`,
    };

    const elementOptions = Object.fromEntries(
      Object.keys(CONFIG.MARVEL_MULTIVERSE.elements).map((k) => [
        k,
        game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.elements[k].label),
      ])
    );

    const powerSetOptions = Object.fromEntries(
      Object.values(CONFIG.MARVEL_MULTIVERSE.powersets).map((ps) => [
        ps.label,
        ps.i18n ? game.i18n.localize(ps.i18n) : ps.label,
      ])
    );

    const worldOrigins = Object.fromEntries(
      game.items
        .filter((i) => i.type === "origin")
        .map((i) => [i.id, i.name])
    );
    const worldOccupations = Object.fromEntries(
      game.items
        .filter((i) => i.type === "occupation")
        .map((i) => [i.id, i.name])
    );

    const abilitiesList = ABILITY_KEYS.map((key) => {
      const val = Number(this.wizardData.abilities[key]) || 0;
      return {
        key,
        label: game.i18n.localize(CONFIG.MARVEL_MULTIVERSE.abilities[key]) ?? key,
        value: val,
        defense: val + 10,
        atMin: val <= -3,
        atMax: val >= stats.abilityCap,
        overCap: val > stats.abilityCap,
      };
    });

    const selectedOriginName =
      (this.wizardData.originId && game.items.get(this.wizardData.originId)?.name) ||
      this.wizardData.originCustom.trim() ||
      "—";
    const selectedOccupationName =
      (this.wizardData.occupationId && game.items.get(this.wizardData.occupationId)?.name) ||
      this.wizardData.occupationCustom.trim() ||
      "—";

    return {
      ...context,
      step: this.step,
      isStep1: this.step === 1,
      isStep2: this.step === 2,
      isStep3: this.step === 3,
      isStep4: this.step === 4,
      state: this.wizardData,
      stats,
      abilitiesList,
      sizeOptions,
      rankOptions,
      elementOptions,
      powerSetOptions,
      worldOrigins,
      worldOccupations,
      hasWorldOrigins: Object.keys(worldOrigins).length > 0,
      hasWorldOccupations: Object.keys(worldOccupations).length > 0,
      selectedOriginName,
      selectedOccupationName,
      reviewTraits: this._splitCsv(this.wizardData.traitsText),
      reviewTags: this._splitCsv(this.wizardData.tagsText),
      reviewPowers: this._splitCsv(this.wizardData.powersText),
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    applySheetTheme(this.element, this.wizardData.sheetColor);
    const colorInput = this.element.querySelector('input[name="sheetColor"]');
    if (colorInput) {
      colorInput.addEventListener("input", (ev) => {
        this.wizardData.sheetColor = ev.target.value;
        applySheetTheme(this.element, ev.target.value);
      });
    }
    const rankSelect = this.element.querySelector('select[name="rank"]');
    if (rankSelect) {
      rankSelect.addEventListener("change", () => {
        this._captureFormInputs();
        this.render();
      });
    }
  }

  /* -------------------------------------------- */
  /*  Action Handlers                             */
  /* -------------------------------------------- */

  static #onGoStep(_event, target) {
    this._captureFormInputs();
    const next = Number(target.dataset.step);
    if (next >= 1 && next <= 4) {
      this.step = next;
      this.render();
    }
  }

  static #onPrevStep() {
    this._captureFormInputs();
    if (this.step > 1) {
      this.step -= 1;
      this.render();
    }
  }

  static #onNextStep() {
    this._captureFormInputs();
    if (this.step < 4) {
      this.step += 1;
      this.render();
    }
  }

  static #onIncAbility(_event, target) {
    this._captureFormInputs();
    const key = target.dataset.ability;
    if (!ABILITY_KEYS.includes(key)) return;
    const cap = this.wizardData.rank + 3;
    if (this.wizardData.abilities[key] < cap) {
      this.wizardData.abilities[key] += 1;
      this.render();
    }
  }

  static #onDecAbility(_event, target) {
    this._captureFormInputs();
    const key = target.dataset.ability;
    if (!ABILITY_KEYS.includes(key)) return;
    if (this.wizardData.abilities[key] > -3) {
      this.wizardData.abilities[key] -= 1;
      this.render();
    }
  }

  static #onResetAbilities() {
    this._captureFormInputs();
    for (const key of ABILITY_KEYS) this.wizardData.abilities[key] = 0;
    this.render();
  }

  static #onAutoBalance() {
    this._captureFormInputs();
    const budget = this.wizardData.rank * 5;
    const cap = this.wizardData.rank + 3;
    const base = Math.min(cap, Math.floor(budget / ABILITY_KEYS.length));
    let rem = budget - base * ABILITY_KEYS.length;
    for (const key of ABILITY_KEYS) {
      let val = base;
      if (rem > 0 && val < cap) {
        val += 1;
        rem -= 1;
      }
      this.wizardData.abilities[key] = val;
    }
    this.render();
  }

  static async #onFinish(event) {
    event.preventDefault();
    this._captureFormInputs();
    const stats = this._computeStats();

    const updateData = {
      name: this.wizardData.name.trim() || this.actor.name,
      "system.realname": this.wizardData.realname.trim(),
      "system.size": this.wizardData.size,
      "system.sheetColor": this.wizardData.sheetColor || "#e41d18",
      "system.attributes.rank.value": stats.rank,
      "system.defaultElement": this.wizardData.defaultElement,
      "system.health.value": stats.healthMax,
      "system.focus.value": stats.focusMax,
      "system.karma.value": stats.karmaMax,
    };

    for (const key of ABILITY_KEYS) {
      updateData[`system.abilities.${key}.value`] =
        Number(this.wizardData.abilities[key]) || 0;
    }

    await this.actor.update(updateData);

    // Apply size ActiveEffect if sheet helper is available
    if (typeof this.actor.sheet?._changeSizeEffect === "function") {
      await this.actor.sheet._changeSizeEffect(this.wizardData.size);
    }

    const existingNames = new Set(
      this.actor.items.map((i) => `${i.type}:${i.name.toLowerCase()}`)
    );
    const toCreate = [];

    // Origin
    const worldOrigin = this.wizardData.originId
      ? game.items.get(this.wizardData.originId)
      : null;
    if (worldOrigin) {
      if (!existingNames.has(`origin:${worldOrigin.name.toLowerCase()}`)) {
        toCreate.push(worldOrigin.toObject());
      }
    } else if (this.wizardData.originCustom.trim()) {
      const oName = this.wizardData.originCustom.trim();
      if (!existingNames.has(`origin:${oName.toLowerCase()}`)) {
        toCreate.push({ name: oName, type: "origin" });
      }
    }

    // Occupation
    const worldOccupation = this.wizardData.occupationId
      ? game.items.get(this.wizardData.occupationId)
      : null;
    if (worldOccupation) {
      if (!existingNames.has(`occupation:${worldOccupation.name.toLowerCase()}`)) {
        toCreate.push(worldOccupation.toObject());
      }
    } else if (this.wizardData.occupationCustom.trim()) {
      const ocName = this.wizardData.occupationCustom.trim();
      if (!existingNames.has(`occupation:${ocName.toLowerCase()}`)) {
        toCreate.push({ name: ocName, type: "occupation" });
      }
    }

    // Traits, Tags & Powers
    for (const traitName of this._splitCsv(this.wizardData.traitsText)) {
      if (!existingNames.has(`trait:${traitName.toLowerCase()}`)) {
        toCreate.push({ name: traitName, type: "trait" });
      }
    }
    for (const tagName of this._splitCsv(this.wizardData.tagsText)) {
      if (!existingNames.has(`tag:${tagName.toLowerCase()}`)) {
        toCreate.push({ name: tagName, type: "tag" });
      }
    }
    for (const powerName of this._splitCsv(this.wizardData.powersText)) {
      if (!existingNames.has(`power:${powerName.toLowerCase()}`)) {
        toCreate.push({
          name: powerName,
          type: "power",
          system: {
            powerSet: this.wizardData.powerSet || "Basic",
            element: this.wizardData.defaultElement || "",
          },
        });
      }
    }

    if (toCreate.length > 0) {
      await this.actor.createEmbeddedDocuments("Item", toCreate);
    }

    ui.notifications.info(
      game.i18n.format("MARVEL_MULTIVERSE.Wizard.Applied", {
        name: updateData.name,
        rank: stats.rank,
      })
    );

    await this.close();
    this.actor.sheet?.render(true);
  }
}
