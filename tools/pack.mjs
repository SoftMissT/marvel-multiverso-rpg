#!/usr/bin/env node
/**
 * Ferramenta de compendios do Marvel Multiverso RPG (somente desenvolvimento).
 *
 * Converte os packs LevelDB declarados em system.json para fontes JSON revisaveis em
 * packs/_source/<pack>/ e de volta, usando o CLI oficial @foundryvtt/foundryvtt-cli.
 * O sistema em runtime NAO depende desta ferramenta nem do CLI.
 *
 * Uso:
 *   node tools/pack.mjs extract [pack...] [--packs <dir>] [--source <dir>]
 *   node tools/pack.mjs compile [pack...] [--packs <dir>] [--source <dir>]
 *   node tools/pack.mjs verify  [pack...] [--packs <dir>] [--source <dir>]
 *
 * Regras de seguranca:
 *   - Nunca abre o LevelDB original: copia o pack para uma pasta temporaria antes de ler.
 *   - Compila sempre em pasta temporaria vazia, re-extrai e compara com o source antes de trocar.
 *   - So troca packs/<pack> se o LOCK nao estiver em uso (Foundry fechado) e a pasta puder ser renomeada.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const CLI_NAME = "@foundryvtt/foundryvtt-cli";
const SKIP_COPY = new Set(["LOCK", "LOG", "LOG.old"]);

/* -------------------------------------------- */
/*  CLI loading                                 */
/* -------------------------------------------- */

/**
 * Locate the installed CLI. Order: local node_modules, FVTT_CLI_PATH, global npm root.
 * @returns {Promise<{cli: object, ClassicLevel: Function, origin: string}>}
 */
async function loadCli() {
  const candidates = [];
  try {
    candidates.push({ dir: path.dirname(fileURLToPath(import.meta.resolve(CLI_NAME))), origin: "local" });
  } catch {
    /* not installed locally */
  }
  if (process.env.FVTT_CLI_PATH) candidates.push({ dir: process.env.FVTT_CLI_PATH, origin: "FVTT_CLI_PATH" });
  try {
    const globalRoot = execSync("npm root -g", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    candidates.push({ dir: path.join(globalRoot, ...CLI_NAME.split("/")), origin: "global" });
  } catch {
    /* npm unavailable */
  }
  for (const { dir, origin } of candidates) {
    const pkgFile = path.join(dir, "package.json");
    if (!fs.existsSync(pkgFile)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    if (pkg.name !== CLI_NAME) continue;
    const cli = await import(pathToFileURL(path.join(dir, pkg.main ?? "index.mjs")).href);
    const { ClassicLevel } = createRequire(pkgFile)("classic-level");
    if (origin !== "local") console.warn(`[pack] usando ${CLI_NAME} ${pkg.version} (${origin}: ${dir}). Rode "npm install" para instalar localmente.`);
    return { cli, ClassicLevel, origin, version: pkg.version };
  }
  console.error(`[pack] ${CLI_NAME} nao encontrado. Instale com "npm install" (devDependency) ou defina FVTT_CLI_PATH.`);
  process.exit(1);
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

/** Parse argv into { command, packs, opts }. */
function parseArgs(argv) {
  const [command, ...rest] = argv;
  const packs = [];
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = rest[i + 1];
      if (next === undefined || next.startsWith("--")) opts[key] = true;
      else {
        opts[key] = next;
        i++;
      }
    } else packs.push(arg);
  }
  return { command, packs, opts };
}

/** Read compendium declarations from system.json, optionally filtered by name. */
export function readPackDeclarations(filter = []) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
  const declared = (manifest.packs ?? []).map((p) => ({ name: p.name, type: p.type, path: p.path }));
  if (!filter.length) return declared;
  const unknown = filter.filter((n) => !declared.some((p) => p.name === n));
  if (unknown.length) throw new Error(`Pack(s) nao declarado(s) em system.json: ${unknown.join(", ")}`);
  return declared.filter((p) => filter.includes(p.name));
}

/** Lowercase ASCII slug for readable, stable file names. */
export function slugify(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "doc";
}

/** File name used for each extracted primary document. */
function sourceFileName(doc) {
  const isFolder = doc._key?.startsWith("!folders!");
  return `${isFolder ? "_folder-" : ""}${slugify(doc.name)}_${doc._id}.json`;
}

function makeTempDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `mmrpg-${label}-`));
}

/** Copy a LevelDB directory (without LOCK/LOG files) so the original is never opened. */
function copyPackDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (!entry.isFile() || SKIP_COPY.has(entry.name)) continue;
    fs.copyFileSync(path.join(src, entry.name), path.join(dest, entry.name));
  }
}

/** Read every key/value of a LevelDB pack through a temporary copy (the given dir is never opened). */
async function readRawPack(ClassicLevel, dir) {
  const work = makeTempDir("read");
  const copy = path.join(work, path.basename(dir));
  try {
    copyPackDir(dir, copy);
    const db = new ClassicLevel(copy, { keyEncoding: "utf8", valueEncoding: "json", createIfMissing: false });
    await db.open();
    const entries = new Map();
    try {
      for await (const [k, v] of db.iterator()) entries.set(k, v);
    } finally {
      await db.close();
    }
    return entries;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Read all JSON sources of a pack directory, keyed by _key. */
export function readSourceDir(dir) {
  const docs = new Map();
  if (!fs.existsSync(dir)) return docs;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    if (raw.charCodeAt(0) === 0xfeff) throw new Error(`BOM proibido em ${path.join(dir, file)}`);
    const doc = JSON.parse(raw);
    if (!doc._key) throw new Error(`Arquivo sem _key: ${path.join(dir, file)}`);
    if (docs.has(doc._key)) throw new Error(`_key duplicada ${doc._key} em ${file}`);
    docs.set(doc._key, doc);
  }
  return docs;
}

/** Deep equality for JSON values (object key order ignored, array order kept); returns the first differing path or null. */
export function firstDifference(a, b, at = "") {
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return at || "<root>";
  if (Array.isArray(a) !== Array.isArray(b)) return at;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return `${at}.length`;
    for (let i = 0; i < a.length; i++) {
      const d = firstDifference(a[i], b[i], `${at}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const d = firstDifference(a[k], b[k], `${at}.${k}`);
    if (d) return d;
  }
  return null;
}

/** Compare two Maps of JSON values; returns a list of human-readable differences. */
function compareMaps(left, right, labels = ["a", "b"]) {
  const problems = [];
  for (const [k, v] of left) {
    if (!right.has(k)) problems.push(`${k}: ausente em ${labels[1]}`);
    else {
      const d = firstDifference(v, right.get(k));
      if (d) problems.push(`${k}: difere em ${d}`);
    }
  }
  for (const k of right.keys()) if (!left.has(k)) problems.push(`${k}: ausente em ${labels[0]}`);
  return problems;
}

/** Count raw LevelDB entries by collection (e.g. items, folders, items.effects). */
export function countByCollection(keys) {
  const counts = {};
  for (const k of keys) {
    const coll = k.split("!")[1];
    counts[coll] = (counts[coll] ?? 0) + 1;
  }
  return counts;
}

/**
 * Fail if a LevelDB directory appears to be open by another process (Foundry running).
 * On Windows, LevelDB keeps LOCK open without write sharing, so opening it read/write fails.
 */
function assertNotLocked(dir) {
  const lock = path.join(dir, "LOCK");
  if (!fs.existsSync(lock)) return;
  let fd;
  try {
    fd = fs.openSync(lock, "r+");
  } catch (err) {
    throw new Error(`O pack ${dir} parece estar em uso (LOCK: ${err.code}). Feche o Foundry e tente de novo.`);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/* -------------------------------------------- */
/*  Core operations                             */
/* -------------------------------------------- */

/** Extract a LevelDB pack (through a temp copy) into an empty directory. */
async function extractInto(cli, packDir, outDir) {
  const copy = path.join(makeTempDir("copy"), path.basename(packDir));
  copyPackDir(packDir, copy);
  fs.mkdirSync(outDir, { recursive: true });
  await cli.extractPack(copy, outDir, {
    transformName: async (doc) => sourceFileName(doc),
    jsonOptions: { space: 2 },
  });
  fs.rmSync(path.dirname(copy), { recursive: true, force: true });
}

/** Compile a source directory into a brand-new LevelDB directory. */
async function compileInto(cli, sourceDir, outDir) {
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length) throw new Error(`Destino de compilacao nao vazio: ${outDir}`);
  await cli.compilePack(sourceDir, outDir, { recursive: false });
}

/** Replace target pack directory contents with a compiled directory, guarding against locks. */
function swapPackDir(compiledDir, targetDir) {
  if (!fs.existsSync(targetDir)) {
    copyPackDir(compiledDir, targetDir);
    return;
  }
  assertNotLocked(targetDir);
  const parked = `${targetDir}.old-${process.pid}-${Date.now()}`;
  fs.renameSync(targetDir, parked); // Windows: falha se algum arquivo estiver aberto.
  try {
    copyPackDir(compiledDir, targetDir);
  } catch (err) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.renameSync(parked, targetDir);
    throw err;
  }
  fs.rmSync(parked, { recursive: true, force: true });
}

async function cmdExtract(cli, packs, { packsRoot, sourceRoot }) {
  for (const pack of packs) {
    const packDir = path.resolve(packsRoot, path.basename(pack.path));
    const target = path.join(sourceRoot, pack.name);
    const tmpOut = path.join(makeTempDir("extract"), pack.name);
    await extractInto(cli, packDir, tmpOut);
    const docs = readSourceDir(tmpOut);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    for (const f of fs.readdirSync(tmpOut)) fs.copyFileSync(path.join(tmpOut, f), path.join(target, f));
    fs.rmSync(path.dirname(tmpOut), { recursive: true, force: true });
    console.log(`[pack] extract ${pack.name}: ${docs.size} documentos -> ${path.relative(ROOT, target) || target}`);
  }
}

async function cmdCompile(cli, ClassicLevel, packs, { packsRoot, sourceRoot }) {
  for (const pack of packs) {
    const sourceDir = path.join(sourceRoot, pack.name);
    const source = readSourceDir(sourceDir);
    if (!source.size) throw new Error(`Source vazio para ${pack.name}: ${sourceDir}`);
    const work = makeTempDir("compile");
    const compiled = path.join(work, pack.name);
    await compileInto(cli, sourceDir, compiled);
    // Round-trip: re-extract the fresh pack and compare with the source.
    const reExtracted = path.join(work, "check");
    await extractInto(cli, compiled, reExtracted);
    const problems = compareMaps(source, readSourceDir(reExtracted), ["source", "compilado"]);
    if (problems.length) throw new Error(`Round-trip falhou em ${pack.name}:\n  ${problems.slice(0, 20).join("\n  ")}`);
    const counts = countByCollection((await readRawPack(ClassicLevel, compiled)).keys());
    swapPackDir(compiled, path.resolve(packsRoot, path.basename(pack.path)));
    fs.rmSync(work, { recursive: true, force: true });
    console.log(`[pack] compile ${pack.name}: ${JSON.stringify(counts)}`);
  }
}

async function cmdVerify(cli, ClassicLevel, packs, { packsRoot, sourceRoot }) {
  let failed = false;
  for (const pack of packs) {
    const packDir = path.resolve(packsRoot, path.basename(pack.path));
    const work = makeTempDir("verify");
    const compiled = path.join(work, "compiled");
    await compileInto(cli, path.join(sourceRoot, pack.name), compiled);
    const original = await readRawPack(ClassicLevel, packDir);
    const rebuilt = await readRawPack(ClassicLevel, compiled);
    const problems = compareMaps(original, rebuilt, ["pack", "source"]);
    fs.rmSync(work, { recursive: true, force: true });
    if (problems.length) {
      failed = true;
      console.error(`[pack] verify ${pack.name}: ${problems.length} diferenca(s)\n  ${problems.slice(0, 20).join("\n  ")}`);
    } else console.log(`[pack] verify ${pack.name}: OK ${JSON.stringify(countByCollection(original.keys()))}`);
  }
  if (failed) process.exitCode = 1;
}

/* -------------------------------------------- */
/*  Entry point                                 */
/* -------------------------------------------- */

async function main() {
  const { command, packs: names, opts } = parseArgs(process.argv.slice(2));
  const commands = ["extract", "compile", "verify"];
  if (!commands.includes(command)) {
    console.log("Uso: node tools/pack.mjs <extract|compile|verify> [pack...] [--packs <dir>] [--source <dir>]");
    process.exitCode = command ? 1 : 0;
    return;
  }
  const roots = {
    packsRoot: path.resolve(opts.packs ? String(opts.packs) : path.join(ROOT, "packs")),
    sourceRoot: path.resolve(opts.source ? String(opts.source) : path.join(ROOT, "packs", "_source")),
  };
  const packs = readPackDeclarations(names);
  const { cli, ClassicLevel } = await loadCli();
  if (command === "extract") await cmdExtract(cli, packs, roots);
  else if (command === "compile") await cmdCompile(cli, ClassicLevel, packs, roots);
  else await cmdVerify(cli, ClassicLevel, packs, roots);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[pack] ${err.message}`);
    process.exitCode = 1;
  });
}
