// Regras do d616 no código real (Livro Básico p. 12–15, 39) com stubs fiéis ao Foundry v14.367.
// Passo 0 (achado no lote 2a): no v14 `Die#denomination` devolve `d${faces}`, então um MarvelDie
// reporta "d6"; procurar o Dado Marvel por `denomination === 'm'` nunca o encontrava.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Roll, d616Terms, diceConfig, evaluatedD616, queueDice, resetState, state } from './rules-foundry-stub.mjs';

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const diceModule = await import('../module/dice/roll.mjs');
const {
    MarvelMultiverseRoll,
    applyD616Trouble,
    getD616Faces,
    isMarvelDie,
    keepNewResult,
    pickTroubleIndex,
    rerollAllD616Dice,
    rerollD616Die,
} = diceModule;
globalThis.CONFIG = { Dice: diceConfig({ MarvelMultiverseRoll, MarvelDie }) };
const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');

const M = 1;
const roll = (faces, opts) => evaluatedD616(MarvelMultiverseRoll, MarvelDie, faces, opts);
const dieAt = (r, i) => r.terms[0].rolls[i].terms[0];
const keptAt = (r, i) => dieAt(r, i).results.find((x) => x.active).result;
const proto = ChatMessageMarvel.prototype;

test('passo 0: no v14 o MarvelDie reporta "d6" e mesmo assim é encontrado', () => {
    const die = new MarvelDie({ number: 1 });
    assert.equal(die.denomination, 'd6', 'stub fiel ao v14 (die.mjs:51)');
    assert.equal(isMarvelDie(die), true);

    const r = roll([2, M, 4]);
    assert.ok(r.marvelDie instanceof MarvelDie, 'marvelDie localizado pela classe');
    assert.equal(r.isFantastic, true, 'M natural é Fantástico');
    assert.deepEqual(
        getD616Faces(r).map((f) => f.rank),
        [2, 7, 4],
        'M vale como o melhor número (posto 7)'
    );
});

test('passo 0: applyForcedFantastic funciona com o Dado Marvel do v14', () => {
    const r = roll([2, 3, 4], { bonus: 3 });
    assert.equal(r.applyForcedFantastic(), true);
    assert.equal(r.isFantastic, true);
    assert.equal(r.total, 2 + 6 + 4 + 3);
});

test('p. 15: Vantagem fica com o maior número; empate mantém o atual', async () => {
    resetState();
    const r = roll([2, 5, 4], { bonus: 1 });
    queueDice(5);
    const out = await rerollD616Die(r, 0, 'edge');
    assert.equal(out.keptNew, true);
    assert.equal(keptAt(r, 0), 5);
    assert.equal(r.total, 5 + 5 + 4 + 1);
    assert.deepEqual(dieAt(r, 0).modifiers, ['kh']);
    assert.equal(dieAt(r, 0).number, 2);
    assert.equal(r.terms[0].terms[0], '2d6kh', 'fórmula do pool acompanha o reroll');

    const tie = roll([3, 5, 4]);
    queueDice(3);
    assert.equal((await rerollD616Die(tie, 0, 'edge')).keptNew, false);
    assert.equal(keptAt(tie, 0), 3);
    assert.equal(keepNewResult('edge', 7, 6), false, 'M (7) vence um 6 na Vantagem');
    assert.equal(keepNewResult('trouble', 7, 6), true);
});

test('A-07: Vantagem no Dado Marvel com M e reroll 6 mantém o M', async () => {
    resetState();
    const r = roll([2, M, 4], { bonus: 3 });
    queueDice(6);
    await rerollD616Die(r, 1, 'edge');
    assert.equal(keptAt(r, 1), M, 'o M continua mantido');
    assert.equal(dieAt(r, 1).results.length, 2);
    assert.equal(dieAt(r, 1).results[1].discarded, true, 'o 6 novo é descartado');
    assert.equal(r.isFantastic, true);
    assert.equal(r.total, 2 + 6 + 4 + 3);
    assert.match(r._formula, /2dmkh/);
});

test('A-06: Problema rerrola sempre o melhor dado (M), não o dado clicado', async () => {
    resetState();
    const r = roll([2, M, 5]);
    const updates = [];
    globalThis.game.messages = new Map([
        ['m1', { rolls: [r], speaker: {}, update: async (data) => updates.push(data) }],
    ]);
    queueDice(3);
    await proto._handleChatButton.call(Object.create(proto), 'trouble', 'm1', 0, false);

    // Lote 2c (M2): o reroll é feito numa cópia; só a rolagem gravada muda.
    assert.equal(updates.length, 1);
    const written = MarvelMultiverseRoll.fromJSON(updates[0].rolls[0]);
    assert.equal(dieAt(written, 0).results.length, 1, 'o dado clicado (2) não foi rerrolado');
    assert.equal(dieAt(written, 1).results.length, 2, 'o Dado Marvel (M) foi rerrolado');
    assert.equal(keptAt(written, 1), 3, 'fica o pior número');
    assert.deepEqual(dieAt(written, 1).modifiers, ['kl']);
    assert.equal(dieAt(r, 1).results.length, 1, 'a rolagem da mensagem não muda antes do update');
    assert.equal(updates[0].content, String(2 + 3 + 5));
    assert.equal(JSON.parse(updates[0].rolls[0]).class, 'MarvelMultiverseRoll');
    assert.ok(!('whisper' in updates[0]) && !('blind' in updates[0]), 'visibilidade original preservada');
});

test('p. 15 (exemplo do livro): dois Problemas em 2 M 5 viram 2 2 5', async () => {
    resetState();
    const r = roll([2, M, 5]);
    queueDice(2, 6);
    const res = await applyD616Trouble(r, 2);
    assert.deepEqual(res, { applied: 2, ignored: false });
    assert.deepEqual([0, 1, 2].map((i) => keptAt(r, i)), [2, 2, 5]);
    assert.equal(r.total, 9);
    assert.equal(pickTroubleIndex([{ rank: 6 }, { rank: 3 }, { rank: 6 }], 2), 2, 'empate: mantém o clicado');
    assert.equal(pickTroubleIndex([{ rank: 6 }, { rank: 3 }, { rank: 6 }], 1), 0);
});

test('p. 14: 6 M 6 ignora qualquer Problema', async () => {
    resetState();
    const r = roll([6, M, 6]);
    const res = await applyD616Trouble(r, 2);
    assert.deepEqual(res, { applied: 0, ignored: true });
    assert.equal(r.total, 18);

    globalThis.game.messages = new Map([['m2', { rolls: [r], speaker: {}, update: async () => assert.fail() }]]);
    await proto._handleChatButton.call(Object.create(proto), 'trouble', 'm2', 1, false);
    assert.ok(state.log.some((e) => Array.isArray(e) && e[0] === 'info'), 'avisa que o Problema foi ignorado');
});

test('Problema que rerrola o M forçado (Ofensiva Nv. 3) encerra o Fantástico', async () => {
    resetState();
    const r = roll([2, 3, 4]);
    r.applyForcedFantastic();
    queueDice(4);
    await applyD616Trouble(r, 1);
    assert.equal(r.options.forceFantastic, false);
    assert.equal(r.isFantastic, false);
    assert.equal(r.total, 2 + 4 + 4);
});

test('A-08: o botão de dano só dobra se o M continua mantido no Dado Marvel', () => {
    const cases = [
        [roll([2, [{ result: M, active: false, discarded: true }, { result: 4, active: true }], 4]), false],
        [roll([2, M, 4]), true],
        [roll([2, 3, 4], { options: { forceFantastic: true } }), true],
        [roll([2, 3, 4]), false],
    ];
    for (const [r, expected] of cases) {
        globalThis.game.messages = new Map([['m1', { rolls: [r] }]]);
        let captured;
        const self = Object.create(proto);
        self._handleDamageChatButton = (id, flavor, fantastic) => {
            captured = { id, flavor, fantastic };
        };
        const target = {
            closest: (sel) =>
                sel === '[data-message-id]'
                    ? { dataset: { messageId: 'm1' } }
                    : { querySelector: () => ({ innerHTML: 'Atributo: Melee' }) },
        };
        proto._onClickDamageButton.call(self, { stopPropagation() {}, currentTarget: target });
        assert.deepEqual(captured, { id: 'm1', flavor: 'Atributo: Melee', fantastic: expected });
    }
});

test('Ofensiva Nv. 2 (p. 39): rerrola todos os dados e fica com o melhor resultado', async () => {
    resetState();
    const better = roll([2, 3, 2], { bonus: 1 });
    queueDice(5, 4, 6);
    assert.equal((await rerollAllD616Dice(better)).keptNew, true);
    assert.equal(better.total, 5 + 4 + 6 + 1);

    const worse = roll([5, 5, 5]);
    queueDice(2, 2, 2);
    assert.equal((await rerollAllD616Dice(worse)).keptNew, false);
    assert.equal(worse.total, 15);

    const tieWithM = roll([6, 5, 6]);
    queueDice(6, M, 5);
    assert.equal((await rerollAllD616Dice(tieWithM)).keptNew, true, 'empate na soma: o M desempata');
    assert.equal(tieWithM.isFantastic, true);
});

test('Problema automático é aplicado ao avaliar (options.autoTrouble)', async () => {
    resetState();
    Roll.termFactory = () => d616Terms(MarvelDie, { bonus: 2 });
    try {
        const r = new MarvelMultiverseRoll('{1d6,1dm,1d6} + 2', {}, { autoTrouble: 1, edgeMode: -1 });
        queueDice(4, M, 2, 3);
        await r.evaluate();
        assert.equal(keptAt(r, 1), 3, 'o M (melhor dado) foi rerrolado e ficou o 3');
        assert.equal(r.total, 4 + 3 + 2 + 2);
        assert.equal(r.options.troubleApplied, 1);
        assert.equal(r.hasTrouble, true);
        assert.equal(state.queue.length, 0);
    } finally {
        Roll.termFactory = null;
    }
});

test('A-23: toMessage converte rollMode legado em messageMode e não o repassa', async () => {
    resetState();
    const r = roll([2, 3, 4]);
    await r.toMessage({}, { rollMode: 'gmroll', itemId: 'it1' });
    await r.toMessage({}, { messageMode: 'self' });
    await r.toMessage({}, {});
    const [legacy, modern, none] = state.toMessage;
    assert.deepEqual(legacy.options, { messageMode: 'gm' });
    assert.equal(legacy.messageData.flags['marvel-multiverso-rpg'].itemId, 'it1');
    assert.deepEqual(modern.options, { messageMode: 'self' });
    assert.deepEqual(none.options, {}, 'sem modo: o core usa core.messageMode');
});
