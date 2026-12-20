// Testa tools/pack.mjs. As funcoes puras rodam sempre; a verificacao LevelDB <-> _source so roda
// quando o @foundryvtt/foundryvtt-cli estiver instalado localmente (npm install) ou em FVTT_CLI_PATH.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { countByCollection, firstDifference, readPackDeclarations, readSourceDir, slugify } from "../tools/pack.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function cliAvailable() {
  try {
    import.meta.resolve("@foundryvtt/foundryvtt-cli");
    return "local";
  } catch {
    return process.env.FVTT_CLI_PATH && fs.existsSync(path.join(process.env.FVTT_CLI_PATH, "package.json")) ? "FVTT_CLI_PATH" : null;
  }
}

test("slugify gera nomes ASCII estaveis", () => {
  assert.equal(slugify("Agarrão Telecinético"), "agarrao-telecinetico");
  assert.equal(slugify("Caminhão / Ônibus"), "caminhao-onibus");
  assert.equal(slugify("  "), "doc");
});

test("firstDifference ignora ordem de chaves mas nao de arrays", () => {
  assert.equal(firstDifference({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }), null);
  assert.equal(firstDifference({ a: [1, 2] }, { a: [2, 1] }), ".a[0]");
  assert.equal(firstDifference({ a: { b: 1 } }, { a: { b: 2 } }), ".a.b");
});

test("countByCollection agrupa chaves LevelDB por colecao", () => {
  assert.deepEqual(countByCollection(["!items!a", "!items!b", "!items.effects!a.x", "!folders!f"]), {
    items: 2,
    "items.effects": 1,
    folders: 1,
  });
});

test("readPackDeclarations le system.json e rejeita pack desconhecido", () => {
  assert.equal(readPackDeclarations().length, 9);
  assert.deepEqual(readPackDeclarations(["poderes"]).map((p) => p.name), ["poderes"]);
  assert.throws(() => readPackDeclarations(["inexistente"]), /nao declarado/);
});

test("readSourceDir rejeita BOM e _key duplicada", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mmrpg-pack-test-"));
  try {
    fs.writeFileSync(path.join(dir, "a.json"), JSON.stringify({ _key: "!items!a" }));
    assert.equal(readSourceDir(dir).size, 1);
    fs.writeFileSync(path.join(dir, "b.json"), JSON.stringify({ _key: "!items!a" }));
    assert.throws(() => readSourceDir(dir), /duplicada/);
    fs.rmSync(path.join(dir, "b.json"));
    fs.writeFileSync(path.join(dir, "c.json"), "﻿" + JSON.stringify({ _key: "!items!c" }));
    assert.throws(() => readSourceDir(dir), /BOM/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("packs LevelDB compilados correspondem a packs/_source", (t) => {
  const origin = cliAvailable();
  if (!origin) {
    t.skip("@foundryvtt/foundryvtt-cli ausente: rode `npm install` (devDependency) para validar LevelDB <-> _source");
    return;
  }
  const run = spawnSync(process.execPath, [path.join(ROOT, "tools", "pack.mjs"), "verify"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
});
