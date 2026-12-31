import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  CONDITION_FX_PRESETS,
  FX_OVERRIDE_DISABLED,
  FX_PRESETS,
} from "../module/fx/presets.mjs";
import {
  normalizeElementKey,
  resolveConditionFx,
  resolvePowerFx,
} from "../module/fx/resolver.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Efeitos Visuais nos Tokens (module/fx)", () => {
  it("mapeia todos os 14 elementos oficiais do sistema na tabela de presets", () => {
    const official14 = [
      "air",
      "earth",
      "electricity",
      "energy",
      "fire",
      "force",
      "hellfire",
      "ice",
      "iron",
      "sound",
      "water",
      "chemical",
      "toxin",
      "swarm",
    ];
    for (const el of official14) {
      assert.ok(FX_PRESETS[el], `Falta preset para o elemento '${el}'`);
      assert.equal(normalizeElementKey(el), el);
    }
    // Aliases PT-BR
    assert.equal(normalizeElementKey("Gelo"), "ice");
    assert.equal(normalizeElementKey("Fogo Infernal"), "hellfire");
    assert.equal(normalizeElementKey("Eletricidade"), "electricity");
    assert.equal(normalizeElementKey("Água"), "water");
    assert.equal(normalizeElementKey("Químico"), "chemical");
    assert.equal(normalizeElementKey("Enxame"), "swarm");
  });

  it("resolve poder de Teleporte por conjunto e por compendiumSource sem precisar de ataque", () => {
    const bySet = resolvePowerFx({
      item: {
        name: "Teleporte 1",
        system: { powerSet: "Teleportation", attack: false },
      },
    });
    assert.equal(bySet.preset.id, "teleport");
    assert.equal(bySet.preset.kind, "teleport");
    assert.equal(bySet.source, "powerSet");

    const byComp = resolvePowerFx({
      item: {
        name: "Salto Sombrio",
        _stats: { compendiumSource: "Compendium.marvel-multiverso-rpg.poderes.Item.teleport-2" },
        system: { powerSet: "Basic" },
      },
    });
    assert.equal(byComp.preset.id, "teleport");
    assert.equal(byComp.source, "compendium");
  });

  it("resolve elemento do poder ou cai em actor.system.defaultElement quando isElemental", () => {
    const direct = resolvePowerFx({
      item: {
        name: "Rajada Elemental",
        system: { powerSet: "Elemental Control", isElemental: true, element: "ice" },
      },
      actor: { system: { defaultElement: "fire" } },
    });
    assert.equal(direct.preset.id, "ice");
    assert.equal(direct.element, "ice");

    const fromActor = resolvePowerFx({
      item: {
        name: "Rajada Elemental",
        system: { powerSet: "Elemental Control", isElemental: true, element: "" },
      },
      actor: { system: { defaultElement: "Gelo" } },
    });
    assert.equal(fromActor.preset.id, "ice");
    assert.equal(fromActor.source, "element");
  });

  it("respeita override na ficha do poder (preset explícito ou disabled) e sfx opcional", () => {
    const disabled = resolvePowerFx({
      item: {
        name: "Teleporte 1",
        system: { powerSet: "Teleportation", fxPreset: FX_OVERRIDE_DISABLED },
      },
    });
    assert.equal(disabled, null);

    const custom = resolvePowerFx({
      item: {
        name: "Soco Cósmico",
        system: {
          powerSet: "Super-Strength",
          fxPreset: "hellfire",
          fxSfx: "sounds/bamf.ogg",
        },
      },
    });
    assert.equal(custom.preset.id, "hellfire");
    assert.equal(custom.source, "override");
    assert.equal(custom.sfx, "sounds/bamf.ogg");
  });

  it("resolve condições persistentes com filterId determinístico", () => {
    const ablaze = resolveConditionFx("ablaze");
    assert.equal(ablaze.filterId, "mm-fx-status-ablaze");
    assert.ok(Array.isArray(ablaze.tmfx) && ablaze.tmfx.length > 0);
    assert.equal(resolveConditionFx("paralyzed")?.filterId, "mm-fx-status-paralyzed");
    assert.equal(resolveConditionFx("inexistente"), null);
    assert.ok(Object.keys(CONDITION_FX_PRESETS).length >= 8);
  });

  it("chaves i18n de FX e Settings existem espelhadas em pt-BR.json e en.json", () => {
    const pt = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/pt-BR.json"), "utf8"));
    const en = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/en.json"), "utf8"));
    assert.deepEqual(
      Object.keys(pt.MARVEL_MULTIVERSE.FX).sort(),
      Object.keys(en.MARVEL_MULTIVERSE.FX).sort()
    );
    assert.ok(pt.MARVEL_MULTIVERSE.Settings.TokenFxEnabled);
    assert.ok(en.MARVEL_MULTIVERSE.Settings.TokenFxEnabled);
    assert.ok(pt.MARVEL_MULTIVERSE.Settings.TokenFxSfxEnabled);
    assert.ok(en.MARVEL_MULTIVERSE.Settings.TokenFxSfxEnabled);
  });
});
