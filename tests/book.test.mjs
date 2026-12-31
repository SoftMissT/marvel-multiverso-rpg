import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    BOOK_LANGS,
    flattenBookPages,
    getStaticBookChapters,
    normalizeBookLang,
    normalizeSearchText,
    searchBookChapters,
} from '../module/book/book-content.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
test('normalizeBookLang maps EN variants to en and defaults to pt-BR', () => {
    assert.equal(normalizeBookLang('en'), BOOK_LANGS.EN);
    assert.equal(normalizeBookLang('en-US'), BOOK_LANGS.EN);
    assert.equal(normalizeBookLang('EN_GB'), BOOK_LANGS.EN);
    assert.equal(normalizeBookLang('pt-BR'), BOOK_LANGS.PT);
    assert.equal(normalizeBookLang('pt'), BOOK_LANGS.PT);
    assert.equal(normalizeBookLang(''), BOOK_LANGS.PT);
    assert.equal(normalizeBookLang(null), BOOK_LANGS.PT);
});
test('normalizeSearchText strips diacritics and lowercases', () => {
    assert.equal(normalizeSearchText('Fantástico'), 'fantastico');
    assert.equal(normalizeSearchText('Condições & Recuperação'), 'condicoes & recuperacao');
});
test('getStaticBookChapters returns mirrored PT-BR and EN chapter structures', () => {
    const pt = getStaticBookChapters('pt-BR', {
        universeCode: '616',
    });
    const en = getStaticBookChapters('en', {
        universeCode: '616',
    });
    assert.equal(pt.length, en.length);
    assert.ok(pt.length >= 6, 'expected at least 6 static chapters');
    assert.deepEqual(
        pt.map((c) => c.id),
        en.map((c) => c.id),
        'PT-BR and EN chapters must share identical IDs'
    );
    for (let i = 0; i < pt.length; i++) {
        assert.equal(pt[i].pages.length, en[i].pages.length, `page count mismatch in ${pt[i].id}`);
        assert.deepEqual(
            pt[i].pages.map((p) => p.key),
            en[i].pages.map((p) => p.key),
            `page key mismatch in ${pt[i].id}`
        );
    }
});
test('flattenBookPages assigns sequential 1-based page numbers', () => {
    const chapters = getStaticBookChapters('pt-BR');
    const flat = flattenBookPages(chapters);
    assert.ok(flat.length >= 10);
    flat.forEach((p, idx) => {
        assert.equal(p.pageNumber, idx + 1);
        assert.ok(p.chapterId);
        assert.ok(p.title);
    });
});
test('searchBookChapters matches accent-insensitively in PT-BR and EN', () => {
    const pt = getStaticBookChapters('pt-BR');
    const en = getStaticBookChapters('en');
    const ptHits = searchBookChapters(pt, 'fantastico');
    assert.ok(ptHits.length > 0, 'expected PT search hits for "fantastico"');
    const ptCondHits = searchBookChapters(pt, 'incendiado');
    assert.ok(ptCondHits.some((c) => c.id === 'ch-conditions'));
    const enCondHits = searchBookChapters(en, 'ablaze');
    assert.ok(enCondHits.some((c) => c.id === 'ch-conditions'));
    const empty = searchBookChapters(pt, '   ');
    assert.equal(empty.length, pt.length);
});
test('Book template, i18n keys, and KeyJ wiring exist', () => {
    assert.ok(fs.existsSync(path.join(ROOT, 'templates/book/marvel-book.hbs')));
    const ptJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'lang/pt-BR.json'), 'utf8'));
    const enJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'lang/en.json'), 'utf8'));
    assert.deepEqual(
        Object.keys(ptJson.MARVEL_MULTIVERSE.Book ?? {}).sort(),
        Object.keys(enJson.MARVEL_MULTIVERSE.Book ?? {}).sort()
    );
    assert.ok(ptJson.MARVEL_MULTIVERSE.Book?.KeybindingName);
    assert.ok(enJson.MARVEL_MULTIVERSE.Book?.KeybindingName);
    const entrySrc = fs.readFileSync(path.join(ROOT, 'module/marvel-multiverso-rpg.mjs'), 'utf8');
    assert.match(
        entrySrc,
        /keybindings\.register\(['"]marvel-multiverso-rpg['"],\s*['"]openBook['"]/
    );
    assert.match(entrySrc, /key:\s*['"]KeyJ['"]/);
});

test('Book content and UI contain zero em-dashes and include 3D page-turn controls', () => {
    const files = [
        'module/book/book-content.mjs',
        'module/book/book-compendium.mjs',
        'module/book/marvel-book-app.mjs',
        'templates/book/marvel-book.hbs',
    ];
    for (const rel of files) {
        const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        if (rel === 'module/book/book-compendium.mjs') {
            const stripped = src.replace(/\/\\s\*\[—–\]\\s\*\/g/g, '');
            assert.equal(stripped.includes('—'), false, `unexpected em-dash in ${rel}`);
        } else {
            assert.equal(src.includes('—'), false, `unexpected em-dash in ${rel}`);
        }
    }
    const hbs = fs.readFileSync(path.join(ROOT, 'templates/book/marvel-book.hbs'), 'utf8');
    assert.match(hbs, /mm-book-corner -prev/);
    assert.match(hbs, /mm-book-corner -next/);
});
