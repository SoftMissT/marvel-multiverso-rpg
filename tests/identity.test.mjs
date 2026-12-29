import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  IDENTITY_MODES,
  activePortraitSlotField,
  groupTokenUpdatesByScene,
  normalizeIdentityMode,
  oppositeIdentityMode,
  resolveIdentityTarget,
  resolveIdentityTokenName,
} from "../module/helpers/identity.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Troca Civil <-> Traje (module/helpers/identity.mjs)", () => {
  it("normaliza modos e resolve campo do slot de retrato ativo", () => {
    assert.equal(normalizeIdentityMode("civilian"), IDENTITY_MODES.CIVILIAN);
    assert.equal(normalizeIdentityMode("CIVILIAN"), IDENTITY_MODES.CIVILIAN);
    assert.equal(normalizeIdentityMode("suit"), IDENTITY_MODES.SUIT);
    assert.equal(normalizeIdentityMode(""), IDENTITY_MODES.SUIT);
    assert.equal(normalizeIdentityMode(undefined), IDENTITY_MODES.SUIT);

    assert.equal(oppositeIdentityMode("suit"), IDENTITY_MODES.CIVILIAN);
    assert.equal(oppositeIdentityMode("civilian"), IDENTITY_MODES.SUIT);

    assert.equal(activePortraitSlotField("suit"), "system.identity.suitImg");
    assert.equal(activePortraitSlotField("civilian"), "system.identity.civilianImg");
  });

  it("alterna Traje -> Civil -> Traje com os 4 slots separados e troca nome do token", () => {
    const actor = {
      name: "Homem-Aranha",
      img: "art/spidey-suit.webp",
      prototypeToken: { texture: { src: "tokens/spidey-suit-tok.webp" }, name: "Homem-Aranha" },
      system: {
        codename: "Homem-Aranha",
        realname: "Peter Parker",
        identity: {
          mode: "suit",
          suitImg: "art/spidey-suit.webp",
          suitTokenImg: "tokens/spidey-suit-tok.webp",
          civilianImg: "art/peter-civil.webp",
          civilianTokenImg: "tokens/peter-civil-tok.webp",
        },
      },
    };

    const toCivil = resolveIdentityTarget(actor, "civilian");
    assert.equal(toCivil.nextMode, "civilian");
    assert.equal(toCivil.actorUpdate["system.identity.mode"], "civilian");
    assert.equal(toCivil.actorUpdate.img, "art/peter-civil.webp");
    assert.equal(toCivil.actorUpdate["prototypeToken.texture.src"], "tokens/peter-civil-tok.webp");
    assert.equal(toCivil.actorUpdate["prototypeToken.name"], "Peter Parker");
    assert.deepEqual(toCivil.tokenUpdate, {
      "texture.src": "tokens/peter-civil-tok.webp",
      name: "Peter Parker",
    });

    const civilActor = {
      ...actor,
      img: toCivil.targetImg,
      prototypeToken: { texture: { src: toCivil.targetTokenImg }, name: toCivil.targetTokenName },
      system: { ...actor.system, identity: { ...actor.system.identity, mode: "civilian" } },
    };

    const backToSuit = resolveIdentityTarget(civilActor, "suit");
    assert.equal(backToSuit.nextMode, "suit");
    assert.equal(backToSuit.actorUpdate.img, "art/spidey-suit.webp");
    assert.equal(backToSuit.actorUpdate["prototypeToken.texture.src"], "tokens/spidey-suit-tok.webp");
    assert.equal(backToSuit.actorUpdate["prototypeToken.name"], "Homem-Aranha");
    assert.deepEqual(backToSuit.tokenUpdate, {
      "texture.src": "tokens/spidey-suit-tok.webp",
      name: "Homem-Aranha",
    });
  });

  it("semeia automaticamente os slots de Traje na 1a troca de uma ficha legada", () => {
    const legacyActor = {
      name: "Wolverine",
      img: "art/logan-suit.png",
      prototypeToken: { texture: { src: "tokens/logan-suit.png" } },
      system: {
        codename: "",
        realname: "James Howlett",
        identity: {
          mode: "suit",
          suitImg: "",
          suitTokenImg: "",
          civilianImg: "art/logan-civil.png",
          civilianTokenImg: "",
        },
      },
    };

    const res = resolveIdentityTarget(legacyActor, "civilian");
    assert.equal(res.seededSuit, true);
    assert.equal(res.actorUpdate["system.identity.suitImg"], "art/logan-suit.png");
    assert.equal(res.actorUpdate["system.identity.suitTokenImg"], "tokens/logan-suit.png");
    assert.equal(res.actorUpdate.img, "art/logan-civil.png");
    // Sem civilianTokenImg, cai com segurança em civilianImg
    assert.equal(res.actorUpdate["prototypeToken.texture.src"], "art/logan-civil.png");
    assert.equal(res.actorUpdate["prototypeToken.name"], "James Howlett");
  });

  it("usa actor.name como fallback quando codename ou realname estiverem vazios", () => {
    const npc = {
      name: "Agente da Hidra",
      img: "art/hydra.png",
      prototypeToken: { texture: { src: "tokens/hydra.png" } },
      system: { codename: "", realname: "", identity: { mode: "suit" } },
    };

    assert.equal(resolveIdentityTokenName(npc, "suit"), "Agente da Hidra");
    assert.equal(resolveIdentityTokenName(npc, "civilian"), "Agente da Hidra");
  });

  it("aplica overrides do modal de 4 slots e atualiza Nome Real junto", () => {
    const actor = {
      name: "Capitã Marvel",
      img: "art/old.png",
      prototypeToken: { texture: { src: "tokens/old.png" } },
      system: {
        codename: "Capitã Marvel",
        realname: "",
        identity: { mode: "civilian" },
      },
    };

    const res = resolveIdentityTarget(actor, "civilian", {
      suitImg: "art/cm-suit.webp",
      suitTokenImg: "tokens/cm-suit.webp",
      civilianImg: "art/carol.webp",
      civilianTokenImg: "tokens/carol-tok.webp",
      realname: "Carol Danvers",
    });

    assert.equal(res.actorUpdate["system.realname"], "Carol Danvers");
    assert.equal(res.actorUpdate["system.identity.suitImg"], "art/cm-suit.webp");
    assert.equal(res.actorUpdate["system.identity.suitTokenImg"], "tokens/cm-suit.webp");
    assert.equal(res.actorUpdate["system.identity.civilianImg"], "art/carol.webp");
    assert.equal(res.actorUpdate["system.identity.civilianTokenImg"], "tokens/carol-tok.webp");
    assert.equal(res.actorUpdate.img, "art/carol.webp");
    assert.equal(res.actorUpdate["prototypeToken.texture.src"], "tokens/carol-tok.webp");
    assert.equal(res.actorUpdate["prototypeToken.name"], "Carol Danvers");
  });

  it("agrupa atualizações de tokens em batch por Scene sem duplicar _id", () => {
    const sceneA = { id: "sceneA" };
    const sceneB = { id: "sceneB" };
    const tokens = [
      { id: "tok1", parent: sceneA },
      { id: "tok2", parent: sceneA },
      { id: "tok1", parent: sceneA }, // duplicado
      { id: "tok3", parent: sceneB },
      { id: "", parent: sceneA }, // inválido
      { id: "tok4", parent: null }, // inválido
    ];

    const grouped = groupTokenUpdatesByScene(tokens, {
      "texture.src": "tokens/peter.webp",
      name: "Peter Parker",
    });

    assert.equal(grouped.size, 2);
    assert.deepEqual(grouped.get(sceneA), [
      { _id: "tok1", "texture.src": "tokens/peter.webp", name: "Peter Parker" },
      { _id: "tok2", "texture.src": "tokens/peter.webp", name: "Peter Parker" },
    ]);
    assert.deepEqual(grouped.get(sceneB), [
      { _id: "tok3", "texture.src": "tokens/peter.webp", name: "Peter Parker" },
    ]);
  });

  it("fichas de Personagem e NPC expõem toggle e configurador, e i18n pt-BR/en tem paridade", () => {
    for (const rel of [
      "templates/actor/actor-character-sheet.hbs",
      "templates/actor/actor-npc-sheet.hbs",
    ]) {
      const hbs = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.ok(hbs.includes('data-action="toggleIdentity"'), `${rel} sem toggleIdentity`);
      assert.ok(hbs.includes('data-action="configureIdentity"'), `${rel} sem configureIdentity`);
    }

    const pt = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/pt-BR.json"), "utf8"));
    const en = JSON.parse(fs.readFileSync(path.join(ROOT, "lang/en.json"), "utf8"));
    assert.deepEqual(
      Object.keys(pt.MARVEL_MULTIVERSE.Identity).sort(),
      Object.keys(en.MARVEL_MULTIVERSE.Identity).sort()
    );
  });
});
