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
    buildMarvelDieLabels,
    getMarvelFantasticFace,
    getUltimateUniverse,
    parseUltimateUniverse,
    registerSystemSettings,
} = settingsMod;
const diceMod = await import('../module/dice/roll.mjs');
const {
    MAX_REROLLS_PER_MODE,
    MarvelMultiverseRoll,
    applyD616Edge,
    applyD616Trouble,
    d616FaceRank,
    getD616Faces,
    getD616Outcome,
    getD616RerollCount,
    isFantasticFailure,
    isRollFantastic,
    isUltimateFantastic,
    pickEdgeIndex,
    rerollD616Die,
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
    const prevSettings = globalThis.game?.settings;
    const registered = [];
    const saved = {};
    globalThis.game = {
        ...globalThis.game,
        settings: {
            register: (ns, key, data) => registered.push({ ns, key, data }),
            get: (ns, key) => saved[`${ns}.${key}`],
        },
    };
    try {
        registerSystemSettings();
        const entry = registered.find(
            (r) => r.ns === SYSTEM_ID && r.key === SETTING_KEYS.ultimateUniverse
        );
        assert.ok(entry);
        assert.equal(entry.data.scope, 'world');
        assert.equal(entry.data.config, true);
        assert.equal(entry.data.default, '616');

        saved[`${SYSTEM_ID}.${SETTING_KEYS.ultimateUniverse}`] = '656';
        assert.deepEqual(getUltimateUniverse(), { code: '656', digits: [6, 5, 6] });
    } finally {
        globalThis.game.settings = prevSettings;
    }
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

        // Histórico de re-rolagem exibido no card com resultado antigo -> novo e mantido
        const rerolled = mkRoll([2, M, 5]);
        rerolled.options.rerollLog = [
            { mode: 'edge', index: 0, oldResult: 2, newResult: 6, keptNew: true },
            { mode: 'trouble', index: 1, oldResult: 1, newResult: 3, keptNew: true },
        ];
        const diceTotal2 = makeEl('h4');
        const html2 = { querySelector: (s) => (s === '.dice-total' ? diceTotal2 : null) };
        msg._renderRerollHistory(html2, rerolled);
        assert.equal(diceTotal2.children.length, 1);
        const list = diceTotal2.children[0];
        assert.ok(list.classes.has('mm-reroll-history'));
        assert.equal(list.children.length, 2);
        assert.ok(list.children[0].classes.has('-edge'));
        assert.ok(list.children[1].classes.has('-trouble'));
        assert.match(list.children[1].textContent, /"old":"M"/);
        assert.match(list.children[1].textContent, /"new":"3"/);
    } finally {
        globalThis.game.settings = prevSettings;
        globalThis.game.i18n = prevI18n;
        globalThis.document = prevDoc;
    }
});

test('Edge reroll troca o dado ao tirar M ou completar o Sucesso Ultimate configurado (616 ou custom)', async () => {
    resetState();

    // 1. Padrão 616: [6, 6, 6] empatado → pickEdgeIndex escolhe o Dado Marvel (índice 1);
    // ao tirar M (1), troca o dado e ativa Sucesso Ultimate.
    const r616 = mkRoll([6, 6, 6]);
    assert.equal(pickEdgeIndex(getD616Faces(r616), undefined, '616'), 1);
    queueDice(M);
    const res616 = await rerollD616Die(r616, 1, 'edge', { universe: '616' });
    assert.equal(res616.keptNew, true);
    assert.deepEqual(
        getD616Faces(r616).map((f) => f.result),
        [6, M, 6]
    );
    assert.equal(getD616Outcome(r616, '616'), 'ultimate');

    // 2. Universo customizado 656: [6, 6, 6] → Edge rerrola índice 1 e tira 5 (< 6),
    // mas como completa 656, DEVE trocar o dado para 5 e ativar Sucesso Ultimate.
    const r656 = mkRoll([6, 6, 6]);
    assert.equal(pickEdgeIndex(getD616Faces(r656), undefined, '656'), 1);
    queueDice(5);
    const res656 = await rerollD616Die(r656, 1, 'edge', { universe: '656' });
    assert.equal(res656.keptNew, true);
    assert.deepEqual(
        getD616Faces(r656).map((f) => f.result),
        [6, 5, 6]
    );
    assert.equal(getD616Outcome(r656, '656'), 'ultimate');

    // 3. Universo customizado 161: [1, 6, 4] → Edge rerrola índice 2 e tira 1 (< 4),
    // mas completa 161, então DEVE trocar o dado para 1 e ativar Sucesso Ultimate.
    const r161 = mkRoll([1, 6, 4]);
    queueDice(1);
    const res161 = await rerollD616Die(r161, 2, 'edge', { universe: '161' });
    assert.equal(res161.keptNew, true);
    assert.deepEqual(
        getD616Faces(r161).map((f) => f.result),
        [1, 6, 1]
    );
    assert.equal(getD616Outcome(r161, '161'), 'ultimate');

    // 4. Edge no Dado Marvel que tira M (sem formar Ultimate) troca o dado e ativa Sucesso Fantástico.
    const rFant = mkRoll([4, 3, 5]);
    queueDice(M);
    const resFant = await rerollD616Die(rFant, 1, 'edge', { universe: '616' });
    assert.equal(resFant.keptNew, true);
    assert.equal(getD616Outcome(rFant, '616'), 'fantastic');
});

test('Trouble reroll que cai na sequência Ultimate NÃO mostra Sucesso Ultimate (somente Edge)', async () => {
    resetState();

    // Universo customizado 252: 5 é o M (rank 7); [4, 5, 2] → Trouble rerrola dado 0 (4) e tira 2 (< 4).
    // Trouble mantém o 2 (pior número no d6), formando 2-5-2, mas NÃO pode conceder Sucesso Ultimate.
    const rTrouble = mkRoll([4, 5, 2]);
    queueDice(2);
    const res = await rerollD616Die(rTrouble, 0, 'trouble', { universe: '252' });
    assert.equal(res.keptNew, true);
    assert.deepEqual(
        getD616Faces(rTrouble, '252').map((f) => f.result),
        [2, 5, 2]
    );
    assert.equal(rTrouble.options.ultimateSuppressed, true);
    assert.notEqual(getD616Outcome(rTrouble, '252'), 'ultimate');

    // Universo customizado 656: 5 é o M (rank 7 > 6), então Trouble sobre [6, 6, 6] no Dado Marvel
    // que tira 5 NÃO troca para 5 (mantém o pior = 6).
    const rTroubleCustomM = mkRoll([6, 6, 6]);
    queueDice(5);
    const resCustomM = await rerollD616Die(rTroubleCustomM, 1, 'trouble', { universe: '656' });
    assert.equal(resCustomM.keptNew, false);
    assert.equal(getD616Outcome(rTroubleCustomM, '656'), null);

    // Trouble no Dado Marvel (616) que tira M (1) sobre 4 NÃO troca para M (mantém o pior = 4).
    const rTroubleM = mkRoll([6, 4, 6]);
    queueDice(M);
    const resM = await rerollD616Die(rTroubleM, 1, 'trouble', { universe: '616' });
    assert.equal(resM.keptNew, false);
    assert.equal(getD616Outcome(rTroubleM, '616'), null);
});

test('limite de 3 re-rolagens por modo (máx 3 Edge e máx 3 Trouble por rolagem)', async () => {
    resetState();
    assert.equal(MAX_REROLLS_PER_MODE, 3);

    // Edge: 3 re-rolagens funcionam, a 4ª retorna null e não altera nada
    const rEdge = mkRoll([2, 2, 2]);
    queueDice(3, 4, 5, 6);
    assert.ok(await rerollD616Die(rEdge, 0, 'edge', { universe: '616' }));
    assert.ok(await rerollD616Die(rEdge, 2, 'edge', { universe: '616' }));
    assert.ok(await rerollD616Die(rEdge, 0, 'edge', { universe: '616' }));
    assert.equal(getD616RerollCount(rEdge, 'edge'), 3);
    assert.equal(await rerollD616Die(rEdge, 1, 'edge', { universe: '616' }), null);
    assert.equal(getD616RerollCount(rEdge, 'edge'), 3);

    // Trouble ainda pode ser usado até 3 vezes na mesma rolagem, bloqueando na 4ª
    queueDice(4, 3, 2, 1);
    const resT = await applyD616Trouble(rEdge, 5, { universe: '616' });
    assert.equal(resT.applied, 3);
    assert.equal(getD616RerollCount(rEdge, 'trouble'), 3);
    assert.equal(await rerollD616Die(rEdge, 0, 'trouble', { universe: '616' }), null);

    // applyD616Edge também respeita o teto de 3
    const rAuto = mkRoll([2, 2, 2]);
    queueDice(3, 3, 3, 6, 6);
    const resE = await applyD616Edge(rAuto, 5, { universe: '616' });
    assert.equal(resE.applied, 3);
    assert.equal(getD616RerollCount(rAuto, 'edge'), 3);
});

test('face M (maior valor = rank 7, vale 6) do Dado Marvel segue o dígito do meio da config do mundo', async () => {
    resetState();
    const prevSettings = globalThis.game?.settings;
    globalThis.game = {
        ...globalThis.game,
        settings: { get: (_ns, key) => (key === 'ultimateUniverse' ? '636' : 'rule') },
    };

    try {
        assert.equal(getMarvelFantasticFace(), 3);
        assert.equal(d616FaceRank(3, true), 7); // 3 é o M na Terra-636 (vence o 6!)
        assert.equal(d616FaceRank(6, true), 6);
        assert.equal(d616FaceRank(1, true), 1); // 1 deixa de ser M na Terra-636

        // MarvelDie: label, CSS, total (= 6 para face 3) e labels 3D (dice-so-nice)
        const die = new MarvelDie({ number: 1, results: [{ result: 3, active: true }] });
        assert.equal(die.getResultLabel({ result: 3 }), 'm');
        assert.equal(die.getResultLabel({ result: 1 }), '1');
        assert.ok(die.getResultCSS({ result: 3 }).includes('fantastic'));
        assert.ok(!die.getResultCSS({ result: 1 }).includes('fantastic'));
        assert.equal(die.total, 6);
        assert.deepEqual(buildMarvelDieLabels('LOGO'), ['1', '2', 'LOGO', '4', '5', '6']);

        // Rolagem com 3 no Dado Marvel é Fantástico (não com 1)
        const rFant = mkRoll([4, 3, 5]);
        assert.equal(isRollFantastic(rFant), true);
        assert.equal(getD616Outcome(rFant), 'fantastic');

        const rNotFant = mkRoll([4, 1, 5]);
        assert.equal(isRollFantastic(rNotFant), false);
        assert.equal(getD616Outcome(rNotFant), null);

        // Edge no Dado Marvel que sai de 6 para 3 (face M da Terra-636) troca o dado!
        const rEdgeM = mkRoll([4, 6, 5]);
        queueDice(3);
        const out = await rerollD616Die(rEdgeM, 1, 'edge');
        assert.equal(out.keptNew, true);
        assert.equal(isRollFantastic(rEdgeM), true);
        assert.equal(getD616Outcome(rEdgeM), 'fantastic');
    } finally {
        globalThis.game.settings = prevSettings;
    }
});
