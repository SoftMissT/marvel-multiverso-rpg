import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

globalThis.Roll = class {
    constructor(_formula, _data, options) {
        this.options = options;
    }
};
globalThis.ChatMessage = class {
    async renderHTML() {
        return this.html;
    }
};
class Die {
    constructor(modifiers = [], faces = 6) {
        this.number = modifiers.length ? 2 : 1;
        this.faces = faces;
        this.modifiers = modifiers;
    }
}
class MarvelDie extends Die {}
class PoolTerm {
    constructor(dice) {
        this.rolls = dice.map((die) => ({ terms: [die] }));
    }
}
class ParentheticalTerm {
    constructor(pool) {
        this.roll = { terms: [pool] };
    }
}
globalThis.foundry = { dice: { terms: { Die, PoolTerm, ParentheticalTerm } } };
globalThis.Hooks = { callAll() {} };
globalThis.document = {
    createElement: () => ({
        classList: { add() {} },
        dataset: {},
        setAttribute() {},
    }),
};

const { MarvelMultiverseRoll } = await import('../module/dice/roll.mjs');
const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');
const { EDGE_MODE } = MarvelMultiverseRoll;
const readLanguage = (locale) =>
    JSON.parse(readFileSync(new URL(`../lang/${locale}.json`, import.meta.url), 'utf8'));

async function renderMode({ isGM, visible, edgeMode, pool, locale = 'pt-BR' }) {
    const translations = readLanguage(locale);
    globalThis.game = {
        user: { isGM },
        scenes: new Map(),
        actors: new Map(),
        MarvelMultiverse: { dice: { MarvelDie } },
        i18n: {
            localize: (key) => key.split('.').reduce((value, part) => value[part], translations),
        },
    };

    const displayedLabels = [];
    const elements = {
        '.message-metadata': { querySelector: () => null, appendChild() {} },
        '.message-content': { insertAdjacentElement() {} },
        '.dice-result': { prepend: (label) => displayedLabels.push(label.textContent) },
    };
    const roll = new MarvelMultiverseRoll('', {}, { configured: true, edgeMode });
    roll.terms = pool ? [pool] : [];
    const message = Object.assign(new ChatMessageMarvel(), {
        rolls: [roll],
        speaker: {},
        user: { name: 'Autor' },
        isContentVisible: visible,
        html: {
            querySelector: (selector) => elements[selector] ?? null,
            querySelectorAll: () => [],
        },
        _enrichAttackTargets() {},
    });

    await message.renderHTML();
    return displayedLabels;
}

test('exibe o modo efetivo da rolagem pública para GM e jogadores', async () => {
    for (const isGM of [true, false]) {
        assert.deepEqual(
            await renderMode({ isGM, visible: true, edgeMode: EDGE_MODE.EDGE }),
            ['Edge']
        );
        assert.deepEqual(
            await renderMode({ isGM, visible: true, edgeMode: EDGE_MODE.TROUBLE }),
            ['Trouble']
        );
    }
});

test('respeita o idioma de quem lê o chat', async () => {
    assert.deepEqual(
        await renderMode({ isGM: false, visible: true, edgeMode: EDGE_MODE.TROUBLE, locale: 'en' }),
        ['Trouble']
    );
});

test('omite o modificador em rolagens ocultas e rolagens sem modo ativo', async () => {
    assert.deepEqual(await renderMode({ isGM: false, visible: false, edgeMode: EDGE_MODE.EDGE }), []);
    assert.deepEqual(await renderMode({ isGM: true, visible: true, edgeMode: EDGE_MODE.NORMAL }), []);
    assert.deepEqual(await renderMode({ isGM: true, visible: true }), []);
});

test('exibe o modo de cada rerrolagem persistida no d616', async () => {
    const edge = new PoolTerm([new Die(['kh']), new MarvelDie(), new Die()]);
    const trouble = new ParentheticalTerm(
        new PoolTerm([new Die(), new MarvelDie(['kl']), new Die()])
    );
    const mixed = new PoolTerm([new Die(['kh']), new MarvelDie(['kl']), new Die(['kh'])]);
    const viewers = { isGM: false, visible: true };

    assert.deepEqual(await renderMode({ ...viewers, pool: edge }), ['Edge']);
    assert.deepEqual(await renderMode({ ...viewers, pool: trouble }), ['Trouble']);
    assert.deepEqual(await renderMode({ ...viewers, pool: mixed }), ['Edge · Trouble']);
    assert.deepEqual(
        await renderMode({ ...viewers, edgeMode: EDGE_MODE.EDGE, pool: trouble }),
        ['Edge · Trouble']
    );
    assert.deepEqual(await renderMode({ ...viewers, visible: false, pool: mixed }), []);
});

test('ignora modificadores de keep em pools que não sejam d616', async () => {
    const regularPool = new PoolTerm([new Die(['kh']), new Die(), new Die(['kl'])]);
    const differentFaces = new PoolTerm([new Die(['kh'], 8), new MarvelDie(), new Die()]);
    assert.deepEqual(await renderMode({ isGM: true, visible: true, pool: regularPool }), []);
    assert.deepEqual(await renderMode({ isGM: true, visible: true, pool: differentFaces }), []);
});

test('os botões de rerrolagem no chat usam os rótulos Edge e Trouble', () => {
    const template = readFileSync(
        new URL('../templates/chat/roll-breakdown.hbs', import.meta.url),
        'utf8'
    );
    assert.match(template, /data-retro-action="edge"[^>]*>\s*{{localize "MARVEL_MULTIVERSE\.chatEdgeMode\.edge"}}/);
    assert.match(template, /data-retro-action="trouble"[^>]*>\s*{{localize "MARVEL_MULTIVERSE\.chatEdgeMode\.trouble"}}/);
});
