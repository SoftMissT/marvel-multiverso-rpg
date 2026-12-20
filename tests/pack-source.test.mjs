// Valida as fontes JSON dos compendios (packs/_source) sem depender do @foundryvtt/foundryvtt-cli.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "packs", "_source");
const ABILITIES = new Set(["mle", "agl", "res", "vig", "ego", "log"]);
const ATTACK_KINDS = new Set(["close", "ranged"]);
const MOVEMENT_CALC = new Set(["half", "double", "triple", "runspeed", "rank"]);
const CHANGE_TYPES = new Set(["add", "multiply", "override", "upgrade", "downgrade", "subtract", "custom"]);
const ID_PATTERN = /^[A-Za-z0-9]{16}$/;

// Contagem por colecao LevelDB. Base v0.1.1 + LOTE 2b: tracos +2 AEs, poderes -5 AEs, objetos +2 itens.
const EXPECTED_COUNTS = {
  macros: { macros: 10 },
  origens: { items: 30 },
  ocupacoes: { items: 18 },
  tracos: { items: 57, "items.effects": 3 },
  tags: { items: 48 },
  poderes: { folders: 21, items: 321, "items.effects": 41 },
  armas: { folders: 2, items: 12 },
  objetos: { folders: 3, items: 14 },
  inimigos: { actors: 6, "actors.items": 15, "actors.items.effects": 4, folders: 3 },
};

/** @returns {{file: string, raw: string, doc: object}[]} */
function readPack(pack) {
  const dir = path.join(SOURCE, pack);
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const file = path.join(dir, f);
      const raw = fs.readFileSync(file, "utf8");
      return { file, raw, doc: JSON.parse(raw.replace(/^﻿/, "")) };
    });
}

/** Every document with a _key: the top-level one and its embedded items/effects. */
function* walkDocuments(doc, parents = []) {
  yield { doc, parents };
  for (const item of doc.items ?? []) yield* walkDocuments(item, [...parents, doc]);
  for (const effect of doc.effects ?? []) yield* walkDocuments(effect, [...parents, doc]);
}

function collectionOf(key) {
  return key.split("!")[1];
}

const declared = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8")).packs.map((p) => p.name);
const packs = Object.fromEntries(declared.map((name) => [name, readPack(name)]));
const powers = packs.poderes.map((e) => e.doc).filter((d) => d.type === "power");
const byId = new Map(powers.map((d) => [d._id, d]));

test("cada pack declarado em system.json tem fonte em packs/_source e vice-versa", () => {
  const onDisk = fs.readdirSync(SOURCE).filter((f) => fs.statSync(path.join(SOURCE, f)).isDirectory());
  assert.deepEqual([...onDisk].sort(), [...declared].sort());
});

test("fontes JSON sem BOM, com quebra de linha final e nome <slug>_<_id>.json", () => {
  for (const [pack, entries] of Object.entries(packs)) {
    for (const { file, raw, doc } of entries) {
      assert.ok(!raw.startsWith("﻿"), `${pack}: BOM em ${path.basename(file)}`);
      assert.ok(raw.endsWith("\n"), `${pack}: sem quebra de linha final em ${path.basename(file)}`);
      assert.ok(path.basename(file).endsWith(`_${doc._id}.json`), `${pack}: nome nao termina com o _id em ${path.basename(file)}`);
    }
  }
});

test("contagem por colecao confere com a base preservada", () => {
  for (const [pack, entries] of Object.entries(packs)) {
    const counts = {};
    for (const { doc } of entries) {
      for (const { doc: d } of walkDocuments(doc)) {
        const coll = collectionOf(d._key);
        counts[coll] = (counts[coll] ?? 0) + 1;
      }
    }
    assert.deepEqual(counts, EXPECTED_COUNTS[pack], `contagem de ${pack}`);
  }
});

test("_id validos e unicos; _key coerente com colecao, pai e _id (inclui embutidos)", () => {
  for (const [pack, entries] of Object.entries(packs)) {
    const keys = new Set();
    for (const { doc } of entries) {
      for (const { doc: d, parents } of walkDocuments(doc)) {
        assert.match(d._id, ID_PATTERN, `${pack}: _id invalido em ${d.name}`);
        assert.ok(!keys.has(d._key), `${pack}: _key duplicada ${d._key}`);
        keys.add(d._key);
        const sublevel = parents.map((p) => p._id).concat(d._id).join(".");
        const coll = collectionOf(d._key);
        assert.equal(d._key, `!${coll}!${sublevel}`, `${pack}: _key incoerente em ${d.name}`);
        assert.equal(coll.split(".").length, parents.length + 1, `${pack}: profundidade de ${d._key}`);
      }
    }
  }
});

test("referencias de pasta resolvem dentro do proprio pack", () => {
  for (const [pack, entries] of Object.entries(packs)) {
    const folders = new Set(entries.filter((e) => e.doc._key.startsWith("!folders!")).map((e) => e.doc._id));
    for (const { doc } of entries) {
      if (doc.folder == null) continue;
      assert.ok(folders.has(doc.folder), `${pack}: ${doc.name} aponta para pasta inexistente ${doc.folder}`);
    }
  }
});

test("ActiveEffects usam chaves system.*, tipos v14 validos e calc de movimento conhecido", () => {
  for (const [pack, entries] of Object.entries(packs)) {
    for (const { doc } of entries) {
      for (const { doc: d } of walkDocuments(doc)) {
        if (!collectionOf(d._key).endsWith("effects")) continue;
        for (const change of d.system.changes) {
          assert.ok(change.key.startsWith("system."), `${pack}: ${d.name} chave ${change.key}`);
          assert.ok(CHANGE_TYPES.has(change.type), `${pack}: ${d.name} tipo ${change.type}`);
          assert.ok(["initial", "final"].includes(change.phase), `${pack}: ${d.name} fase ${change.phase}`);
          if (/^system\.movement\.\w+\.calc$/.test(change.key)) {
            assert.ok(MOVEMENT_CALC.has(change.value), `${pack}: ${d.name} calc desconhecido ${change.value}`);
          }
        }
      }
    }
  }
});

test("todo poder de ataque tem atributo, tipo e defesa-alvo validos (compendio e inimigos)", () => {
  const all = [...powers, ...packs.inimigos.flatMap((e) => e.doc.items ?? [])];
  for (const item of all) {
    if (!item.system?.attack) continue;
    assert.ok(ABILITIES.has(item.system.ability), `${item.name}: ability "${item.system.ability}"`);
    assert.ok(ABILITIES.has(item.system.attackTarget), `${item.name}: attackTarget "${item.system.attackTarget}"`);
    assert.ok(ATTACK_KINDS.has(item.system.attackKind), `${item.name}: attackKind "${item.system.attackKind}"`);
  }
});

test("copias de poderes nos inimigos seguem o compendio nos campos de ataque", () => {
  const byName = new Map(powers.map((d) => [d.name, d]));
  for (const { doc: actor } of packs.inimigos) {
    for (const item of actor.items ?? []) {
      const source = byName.get(item.name);
      if (item.type !== "power" || !source) continue;
      for (const field of ["attack", "ability", "attackKind", "attackTarget"]) {
        assert.equal(item.system[field], source.system[field], `${actor.name} / ${item.name}: ${field}`);
      }
    }
  }
});

test("copias de armas nos inimigos trazem a regra adicional da p. 36", () => {
  const weapons = new Map(packs.armas.map((e) => e.doc).filter((d) => d.type === "weapon").map((d) => [d.name, d]));
  for (const { doc: actor } of packs.inimigos) {
    for (const item of actor.items ?? []) {
      const source = weapons.get(item.name);
      if (item.type !== "weapon" || !source) continue;
      assert.equal(item.system.rule ?? "", source.system.rule ?? "", `${actor.name} / ${item.name}: rule`);
      assert.equal(item.system.description, source.system.description, `${actor.name} / ${item.name}: description`);
    }
  }
});

test("defesas-alvo corrigidas pelo livro (LOTE 2b)", () => {
  const expected = {
    "1GqKGKu5yz5WUTFh": ["Viagem Dimensional Alheia", "vig"], // p. 92
    rUOI3FIjE0SAoaur: ["Chamas de Faltine", "agl"], // p. 99
    NiDHs6XBs0Y9Q1NQ: ["Tentáculos Gélidos de Ikthalon", "agl"], // p. 104
    XxVrQPQ7TcIPWfs2: ["Manipulação Telecinética", "agl"], // p. 124
    phFI9IUS2cDSLwFl: ["Teleportar Outro", "vig"], // p. 127
    kWArhKQQDXfJPszn: ["Enviar Outro no Tempo", "vig"], // p. 128
    bixT8fxrNFrWsofy: ["Agarrão Elemental", "mle"], // p. 96
    gTmIZ7WbHZGyPUBt: ["Agarrão Telecinético", "mle"], // p. 123
  };
  for (const [id, [name, target]] of Object.entries(expected)) {
    const doc = byId.get(id);
    assert.ok(doc, `${name} (${id}) ausente: _id deve ser preservado`);
    assert.equal(doc.name, name);
    assert.equal(doc.system.attack, true, `${name}: attack`);
    assert.equal(doc.system.attackTarget, target, `${name}: attackTarget`);
  }
  assert.equal(byId.get("bixT8fxrNFrWsofy").system.ability, "ego");
  assert.equal(byId.get("gTmIZ7WbHZGyPUBt").system.ability, "log");
});

test("posturas nao sao ataques e Protecao Elemental nao tem AE de reducao de dano", () => {
  for (const id of ["uBIGCcmDsdCYWini", "9evjGn5kG04OCZ0M", "cHVUXnru4f2IXVIX"]) {
    const doc = byId.get(id);
    assert.ok(doc, `postura ${id} ausente`);
    assert.equal(doc.system.attack, false, `${doc.name}: attack`);
    assert.equal(doc.system.ability, "", `${doc.name}: ability`);
  }
  const protections = powers.filter((d) => /^Proteção Elemental \d$/.test(d.name));
  assert.equal(protections.length, 4);
  for (const doc of protections) assert.deepEqual(doc.effects, [], `${doc.name}: effects`);
});
