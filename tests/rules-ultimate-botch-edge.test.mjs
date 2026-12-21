// Testes do Sucesso Ultimate configurável por universo, Falha Fantástica (1-M-1),
// banners de resultado no chat, auto-Edge e barra de re-rolagem rápida.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    Roll,
    d616Terms,
    diceConfig,
    evaluatedD616,
    queueDice,
    resetState,
} from './rules-foundry-stub.mjs';

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const settingsMod = await import('../module/helpers/settings.mjs');
const {
    DEFAULT_ULTIMATE_UNIVERSE,
    SETTING_KEYS,
    SYSTEM_ID,
    getUltimateUniverse,
    parseUltimateUniverse,
    registerSystemSettings,
} = settingsMod;
const diceMod = await import('../module/dice/roll.mjs');
const {
    MarvelMultiverseRoll,
    applyD616Edge,
    applyD616Trouble,
    getD616Faces,
    getD616Outcome,
    isFantasticFailure,
    isUltimateFantastic,
    pickEdgeIndex,
} = diceMod;
const { buildD616RollOptions } = await import('../module/helpers/roll-support.mjs');
globalThis.CONFIG = { Dice: diceConfig({ MarvelMultiverseRoll, MarvelDie }) };
const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');

const M = 1;
const mkRoll = (faces, opts) => evaluatedD616(MarvelMultiverseRoll, MarvelDie, faces, opts);

test('parseUltimateUniverse aceita 616, 6-M-6, códigos 1-6 customizados e cai em 616 se inválido', () => {
    assert.deepEqual(parseUltimateUniverse('616'), { code: '616', digits: [6, 1, 6] });
    assert.deepEqual(parseUltimateUniverse('6-M-6'), { code: '616', digits: [6, 1, 6] });
    assert.deepEqual(parseUltimateUniverse('161'), { code: '161', digits: [1, 6, 1] });
    assert.deepEqual(parseUltimateUniverse('656'), { code: '656', digits: [6, 5, 6] });
    assert.deepEqual(parseUltimateUniverse('999'), { code: DEFAULT_ULTIMATE_UNIVERSE, digits: [6, 1, 6] });
    assert.deepEqual(parseUltimateUniverse(''), { code: DEFAULT_ULTIMATE_UNIVERSE, digits: [6, 1, 6] });
});

test('setting ultimateUniverse é registrado no escopo world com padrão 616', () => {
    const registered = [];
    const saved = {};
    globalThis.game = {
        ...globalThis.game,
        settings: {
            register: (ns, key, data) => registered.push({ ns, key, data }),
            get: (ns, key) => saved[`${ns}.${key}`],
        },
    };
    registerSystemSettings();
    const entry = registered.find((r) => r.ns === SYSTEM_ID && r.key === SETTING_KEYS.ultimateUniverse);
    assert.ok(entry);
    assert.equal(entry.data.scope, 'world');
    assert.equal(entry.data.config, true);
    assert.equal(entry.data.default, '616');

    saved[`${SYSTEM_ID}.${SETTING_KEYS.ultimateUniverse}`] = '656';
    assert.deepEqual(getUltimateUniverse(), { code: '656', digits: [6, 5, 6] });
});

test('isUltimateFantastic respeita o universo configurado pelo mestre e ignora Problema', async () => {
    resetState();
    const r656 = mkRoll([6, 5, 6]);
    assert.equal(isUltimateFantastic(getD616Faces(r656), '616'), false);
    assert.equal(isUltimateFantastic(getD616Faces(r656), '656'), true);
    assert.equal(getD616Outcome(r656, '656'), 'ultimate');

    // Com setting global em 656, Trouble é ignorado no universo customizado
    const prevSettings = globalThis.game?.settings;
    globalThis.game = {
        ...globalThis.game,
        settings: { get: (_ns, key) => (key === 'ultimateUniverse' ? '656' : 'rule') },
    };
    try {
        queueDice(2);
        const res = await applyD616Trouble(r656, 1);
        assert.equal(res.ignored, true);
        assert.equal(res.applied, 0);
    } finally {
        globalThis.game.settings = prevSettings;
    }
});

test('isFantasticFailure detecta 1-M-1 e tem prioridade sobre Fantástico comum', () => {
    const botch = mkRoll([1, M, 1]);
    assert.equal(isFantasticFailure(getD616Faces(botch), '616'), true);
    assert.equal(getD616Outcome(botch, '616'), 'botch');

    // Se o mestre configurar 111 como Ultimate, Ultimate vence
    assert.equal(isFantasticFailure(getD616Faces(botch), '111'), false);
    assert.equal(getD616Outcome(botch, '111'), 'ultimate');

    // 1-M-5 é Sucesso Fantástico, não falha fantástica
    const fantastic = mkRoll([1, M, 5]);
    assert.equal(isFantasticFailure(getD616Faces(fantastic), '616'), false);
    assert.equal(getD616Outcome(fantastic, '616'), 'fantastic');

    // 1-2-1 não é M nem botch
    const normal = mkRoll([1, 2, 1]);
    assert.equal(isFantasticFailure(getD616Faces(normal), '616'), false);
    assert.equal(getD616Outcome(normal, '616'), null);
});

test('autoEdge rerrola o pior dado automaticamente e mantém o maior resultado (sem estragar M)', async () => {
    resetState();
    assert.deepEqual(buildD616RollOptions({ edgeMode: 1, edgeLevel: 2 }), {
        edgeMode: 1,
        edgeAvailable: 2,
        autoEdge: 2,
    });

    const r = mkRoll([2, M, 5]);
    assert.equal(pickEdgeIndex(getD616Faces(r)), 0);
    queueDice(6);
    const res = await applyD616Edge(r, 1);
    assert.equal(res.applied, 1);
    assert.deepEqual(
        getD616Faces(r).map((f) => f.result),
        [6, M, 5]
    );

    // Via evaluate() com options.autoEdge
    Roll.termFactory = () => d616Terms(MarvelDie, { bonus: 1 });
    try {
        const autoRoll = new MarvelMultiverseRoll('{1d6,1dm,1d6} + 1', {}, { autoEdge: 1, edgeMode: 1 });
        queueDice(2, 4, 5, 6); // inicial: 2, 4, 5 → pior = índice 0 (2) → rerrola 6 → total 6+4+5+1 = 16
        await autoRoll.evaluate();
        assert.equal(autoRoll.options.edgeApplied, 1);
        assert.equal(autoRoll.total, 16);
    } finally {
        Roll.termFactory = null;
    }
});

test('ChatMessageMarvel renderiza banners de resultado e barra rápida de Edge/Trouble', () => {
    const prevSettings = globalThis.game?.settings;
    const prevI18n = globalThis.game?.i18n;
    globalThis.game = {
        ...globalThis.game,
        settings: { get: (_ns, key) => (key === 'ultimateUniverse' ? '616' : 'rule') },
        i18n: {
            localize: (k) => k,
            format: (k, d) => `${k}:${JSON.stringify(d)}`,
        },
    };
    const prevDoc = globalThis.document;
    const makeEl = (tag) => {
        const el = {
            tag,
            classes: new Set(),
            children: [],
            dataset: {},
            classList: {
                add: (...c) => c.forEach((x) => el.classes.add(x)),
            },
            appendChild: (c) => el.children.push(c),
            insertAdjacentElement: (_pos, c) => el.children.push(c),
            addEventListener: () => {},
        };
        return el;
    };
    globalThis.document = { createElement: makeEl };

    try {
        const msg = new ChatMessageMarvel();
        for (const [faces, expectedClass] of [
            [[6, M, 6], '-ultimate'],
            [[1, M, 1], '-botch'],
            [[1, M, 5], '-fantastic'],
        ]) {
            const diceTotal = makeEl('h4');
            const diceResult = makeEl('div');
            const marvelRoll = makeEl('div');
            const html = {
                querySelector: (s) =>
                    s === '.dice-result'
                        ? diceResult
                        : s === '.dice-total'
                          ? diceTotal
                          : s === '.marvel-roll'
                            ? marvelRoll
                            : null,
            };
            msg._renderOutcomeBanner(html, mkRoll(faces));
            assert.equal(diceTotal.children.length, 1);
            assert.ok(diceTotal.children[0].classes.has('mm-roll-banner'));
            assert.ok(diceTotal.children[0].classes.has(expectedClass));
        }

        // Barra rápida: Trouble desabilitado no Ultimate 6-M-6
        const diceTotal2 = makeEl('h4');
        const html2 = { querySelector: (s) => (s === '.dice-total' ? diceTotal2 : null) };
        msg._renderQuickRerollBar(html2, mkRoll([6, M, 6]), {
            canReroll: true,
            isRecovery: false,
            isInitiative: false,
            troubleIndices: [],
        });
        assert.equal(diceTotal2.children.length, 1);
        const [edgeBtn, troubleBtn] = diceTotal2.children[0].children;
        assert.equal(edgeBtn.disabled, false);
        assert.equal(troubleBtn.disabled, true);
    } finally {
        globalThis.game.settings = prevSettings;
        globalThis.game.i18n = prevI18n;
        globalThis.document = prevDoc;
    }
});
