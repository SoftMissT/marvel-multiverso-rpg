import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf8"));
}

function collectFiles(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", "packs", ".playwright-cli", "tests", "referencia"].includes(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, exts, out);
    else if (exts.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

describe("Marvel Multiverso RPG — Contrato de Infraestrutura Foundry v14+", () => {
  it("system.json declara id, type, compatibilidade v14, entrypoint em module/, styles em styles/, documentTypes e dice-so-nice", () => {
    const manifest = readJson("system.json");
    assert.equal(manifest.id, "marvel-multiverso-rpg");
    assert.equal(manifest.type, "system");
    assert.equal(manifest.title, "Marvel Multiverso RPG");
    assert.equal(String(manifest.compatibility.minimum), "14");
    assert.deepEqual(manifest.esmodules, ["module/marvel-multiverso-rpg.mjs"]);
    assert.deepEqual(manifest.styles, ["styles/marvel-multiverso.css"]);
    assert.ok(manifest.documentTypes?.Actor?.character);
    assert.ok(manifest.documentTypes?.Actor?.npc);
    for (const itemType of ["item", "weapon", "trait", "tag", "origin", "occupation", "power"]) {
      assert.ok(manifest.documentTypes?.Item?.[itemType], `Falta Item.${itemType} em documentTypes`);
    }
    const requiresDsn = manifest.relationships?.requires?.some(
      (r) => r.id === "dice-so-nice" && r.type === "module"
    );
    assert.ok(requiresDsn, "dice-so-nice deve estar em relationships.requires");
    const hasMacrosPack = manifest.packs?.some(
      (p) => p.name === "macros" && p.type === "Macro" && p.path === "packs/macros"
    );
    assert.ok(hasMacrosPack, "system.json deve declarar o compêndio packs/macros");
    assert.equal(
      manifest.manifest,
      "https://github.com/SoftMissT/marvel-multiverso-rpg/releases/latest/download/system.json",
      "manifest deve apontar para releases/latest/download/system.json de SoftMissT"
    );
    assert.equal(
      manifest.download,
      `https://github.com/SoftMissT/marvel-multiverso-rpg/releases/download/v${manifest.version}/marvel-multiverso-rpg.zip`,
      "download deve apontar para o zip da versão atual no GitHub Releases"
    );
  });

  it("package.json e system.json possuem a mesma versão", () => {
    const pkg = readJson("package.json");
    const manifest = readJson("system.json");
    assert.equal(pkg.version, manifest.version);
  });

  it("lang/pt-BR.json e lang/en.json são JSON válidos com chaves alinhadas", () => {
    const pt = readJson("lang/pt-BR.json");
    const en = readJson("lang/en.json");
    assert.ok(pt.MARVEL_MULTIVERSE);
    assert.ok(en.MARVEL_MULTIVERSE);
    assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
  });

  it("estrutura limpa v14: sem template.json, lib/, src/scss ou entrypoint na raiz; assets/ e styles/ presentes", () => {
    assert.equal(fs.existsSync(path.join(ROOT, "template.json")), false);
    assert.equal(fs.existsSync(path.join(ROOT, "lib")), false);
    assert.equal(fs.existsSync(path.join(ROOT, "src", "scss")), false);
    assert.equal(fs.existsSync(path.join(ROOT, "marvel-multiverse.mjs")), false);
    assert.equal(fs.existsSync(path.join(ROOT, "module", "marvel-multiverso-rpg.mjs")), true);
    assert.equal(fs.existsSync(path.join(ROOT, "styles", "marvel-multiverso.css")), true);
    assert.equal(fs.existsSync(path.join(ROOT, "assets", "fonts")), true);
    assert.equal(fs.existsSync(path.join(ROOT, "assets", "icons")), true);
    assert.equal(fs.existsSync(path.join(ROOT, "assets", "ui")), true);
  });

  it("nenhum arquivo de código ou template usa caminhos legados ou APIs v12 removidas", () => {
    const files = collectFiles(ROOT, [".mjs", ".hbs", ".css", ".json"]);
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(ROOT, file);
      assert.equal(
        content.includes("systems/marvel-multiverse/"),
        false,
        `Caminho legado encontrado em ${rel}`
      );
      if (file.endsWith(".mjs")) {
        assert.equal(/\bnew Dialog\(/.test(content), false, `new Dialog() legado em ${rel}`);
        assert.equal(/\bextends (ActorSheet|ItemSheet)\b/.test(content), false, `Sheet v1 em ${rel}`);
        assert.equal(/\basync getHTML\(/.test(content), false, `getHTML() legado em ${rel}`);
      }
      if (file.endsWith(".hbs")) {
        assert.equal(/\{\{editor\s/.test(content), false, `{{editor}} legado em ${rel}`);
        assert.equal(/\{\{log\s/.test(content), false, `{{log}} de debug em ${rel}`);
      }
    }
  });
});
