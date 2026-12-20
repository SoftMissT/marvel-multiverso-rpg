// A-09 / A-13: Recuperação por Karma (Livro Básico p. 19 e p. 36) e Reagrupar Nv. 2 (p. 39).
// Decisão do operador: modo configurável por setting de mundo. Padrão = texto da regra (teste contra
// TN 10, total × Ranque, Fantástico dobra); alternativa = exemplo do livro (Pantera Negra rola 2 M 5:
// 13 × Ranque 4 = 52, só os dados, sem atributo e sem dobrar).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Roll, d616Terms, queueDice, resetState, state } from './rules-foundry-stub.mjs';

globalThis.Actor = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }
};

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const { MarvelMultiverseRoll } = await import('../module/dice/roll.mjs');
globalThis.CONFIG = { Dice: { MarvelMultiverseRoll, MarvelDie } };
const { MarvelMultiverseActor } = await import('../module/documents/actor.mjs');
const recovery = await import('../module/helpers/recovery.mjs');
const settings = await import('../module/helpers/settings.mjs');

const SYSTEM = 'marvel-multiverso-rpg';
const M = 1;

function makeActor({ statuses = [], health = 5, karma = 2 } = {}) {
    const actor = new MarvelMultiverseActor({
        id: 'bp',
        name: 'Pantera Negra',
        statuses: new Set(statuses),
        effects: [],
        system: {
            abilities: { res: { value: 4, edge: false, label: 'RES' }, vig: { value: 2, edge: false, label: 'VIG' } },
            attributes: { rank: { value: 4 } },
            health: { value: health, max: 100 },
            focus: { value: 10, max: 40 },
            karma: { value: karma, max: 4 },
        },
    });
    actor.getRollData = () => ({ res: { value: 4 }, vig: { value: 2 } });
    actor.update = async (data) => {
        state.log.push(['update', data]);
        state.updates.push(data);
    };
    actor.syncDamageStatuses = async (...args) => state.log.push(['sync', ...args]);
    return actor;
}

function useD616Factory() {
    Roll.termFactory = (roll) => {
        const key = /@(\w+)\.value/.exec(roll._formula)?.[1];
        return d616Terms(MarvelDie, { bonus: Number(roll.data?.[key]?.value) || 0 });
    };
}

test('computeRecovery: texto da regra (total × Ranque, Fantástico dobra)', () => {
    const base = { success: true, checkTotal: 17, diceTotal: 13, rank: 4 };
    assert.equal(recovery.computeRecovery({ ...base, fantastic: false, mode: 'rule' }).amount, 68);
    const fantastic = recovery.computeRecovery({ ...base, fantastic: true, mode: 'rule' });
    assert.equal(fantastic.amount, 136);
    assert.equal(fantastic.detailKey, 'MARVEL_MULTIVERSE.Karma.DetailRuleFantastic');
    assert.equal(recovery.computeRecovery({ ...base, success: false, fantastic: true }).amount, 0);
});

test('computeRecovery: exemplo do livro (2 M 5 → 13 × Ranque 4 = 52, sem dobrar)', () => {
    const r = recovery.computeRecovery({
        success: true,
        checkTotal: 17,
        diceTotal: 13,
        rank: 4,
        fantastic: true,
        mode: 'example',
    });
    assert.equal(r.amount, 52);
    assert.equal(r.detailKey, 'MARVEL_MULTIVERSE.Karma.DetailExample');
});

test('teste contra TN 10; 6 M 6 é sucesso automático', () => {
    assert.equal(recovery.isRecoverySuccess({ checkTotal: 9 }), false);
    assert.equal(recovery.isRecoverySuccess({ checkTotal: 10 }), true);
    assert.equal(recovery.isRecoverySuccess({ checkTotal: 5, ultimate: true }), true);
});

test('setting de mundo registrado com padrão = regra e rótulos nas duas línguas', () => {
    resetState();
    settings.registerSystemSettings();
    const [entry] = state.registered;
    assert.equal(entry.namespace, SYSTEM);
    assert.equal(entry.key, 'karmaRecoveryMode');
    assert.equal(entry.config.scope, 'world');
    assert.equal(entry.config.config, true);
    assert.equal(entry.config.type, String);
    assert.equal(entry.config.default, 'rule');
    assert.deepEqual(Object.keys(entry.config.choices), ['rule', 'example']);

    const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
    for (const file of ['../lang/pt-BR.json', '../lang/en.json']) {
        const lang = JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
        for (const key of [entry.config.name, entry.config.hint, ...Object.values(entry.config.choices)]) {
            assert.equal(typeof get(lang, key), 'string', `${file}: ${key}`);
        }
    }
});

test('getKarmaRecoveryMode: cai no texto da regra se o setting faltar ou for inválido', () => {
    resetState();
    assert.equal(settings.getKarmaRecoveryMode(), 'rule');
    state.settings[`${SYSTEM}.karmaRecoveryMode`] = 'example';
    assert.equal(settings.getKarmaRecoveryMode(), 'example');
    state.settings[`${SYSTEM}.karmaRecoveryMode`] = 'x';
    assert.equal(settings.getKarmaRecoveryMode(), 'rule');
});

test('rollRecovery (regra): Resiliência vs TN 10, Fantástico dobra, limitado ao máximo; Karma depois da mensagem', async () => {
    resetState();
    useD616Factory();
    try {
        const actor = makeActor({ health: 5 });
        queueDice(2, M, 5);
        const out = await recovery.rollRecovery(actor, 'health');
        assert.equal(out.success, true);
        assert.equal(out.roll.total, 13 + 4);
        assert.equal(out.amount, 95, '17 × 4 × 2 = 136, limitado ao máximo 100');
        assert.deepEqual(state.log, [
            'toMessage',
            ['update', { 'system.karma.value': 1, 'system.health.value': 100 }],
            ['sync', false, 100, 100],
        ]);
        const { messageData, options } = state.toMessage[0];
        assert.equal(messageData.flags[SYSTEM].recovery, true, 'card sem reroll por outro Karma');
        assert.deepEqual(options, { messageMode: 'public' });
        assert.match(messageData.flavor, /DetailRuleFantastic/);
    } finally {
        Roll.termFactory = null;
    }
});

test('rollRecovery (exemplo do livro): só os dados × Ranque', async () => {
    resetState();
    state.settings[`${SYSTEM}.karmaRecoveryMode`] = 'example';
    useD616Factory();
    try {
        const actor = makeActor({ health: 5 });
        queueDice(2, M, 5);
        const out = await recovery.rollRecovery(actor, 'health');
        assert.equal(out.amount, 52);
        assert.deepEqual(state.updates[0], { 'system.karma.value': 1, 'system.health.value': 57 });
    } finally {
        Roll.termFactory = null;
    }
});

test('rollRecovery: falha gasta o Karma e não recupera nada', async () => {
    resetState();
    useD616Factory();
    try {
        const actor = makeActor({ health: 5 });
        queueDice(2, 2, 1);
        const out = await recovery.rollRecovery(actor, 'health');
        assert.equal(out.success, false);
        assert.deepEqual(state.updates, [{ 'system.karma.value': 1 }]);
        assert.match(state.toMessage[0].messageData.flavor, /RecoveryFailure/);
    } finally {
        Roll.termFactory = null;
    }
});

test('rollRecovery: morto ou estilhaçado não se recupera (nada é gasto)', async () => {
    resetState();
    const out = await recovery.rollRecovery(makeActor({ statuses: ['dead'] }), 'health');
    assert.equal(out, null);
    assert.equal(state.toMessage.length, 0);
    assert.equal(state.updates.length, 0);
    assert.ok(state.log.some((e) => Array.isArray(e) && e[0] === 'warn'));
});

test('A-13: Reagrupar Nv. 2 rola como se gastasse Karma, sem gastar Karma (Foco usa Vigilância)', async () => {
    resetState();
    useD616Factory();
    try {
        const actor = makeActor();
        queueDice(4, 3, 3);
        const out = await recovery.rollRecovery(actor, 'focus', { spendKarma: false, title: 'Reagrupar' });
        assert.equal(out.roll.total, 10 + 2, 'd616 + Vigilância');
        assert.deepEqual(state.updates, [{ 'system.focus.value': 40 }], '12 × 4 = 48, limitado a 40');
        assert.equal(state.toMessage[0].messageData.title, 'Reagrupar');
    } finally {
        Roll.termFactory = null;
    }
});

test('rollRecovery: condições do teste valem (Desmoralizado = Problema automático)', async () => {
    resetState();
    useD616Factory();
    try {
        const actor = makeActor({ statuses: ['demoralized'] });
        queueDice(6, 2, 3, 1);
        const out = await recovery.rollRecovery(actor, 'health');
        assert.equal(out.roll.options.troubleApplied, 1);
        assert.equal(out.roll.total, 1 + 2 + 3 + 4, 'o 6 foi rerrolado e ficou o 1');
    } finally {
        Roll.termFactory = null;
    }
});

test('p. 36: inconsciente pode se recuperar com Karma (sem aviso de "não pode agir")', async () => {
    resetState();
    useD616Factory();
    try {
        const actor = makeActor({ statuses: ['unconscious'], health: -3 });
        queueDice(3, 3, 3);
        const out = await recovery.rollRecovery(actor, 'health');
        assert.equal(out.success, true);
        assert.deepEqual(state.updates[0], { 'system.karma.value': 1, 'system.health.value': 49 });
        assert.doesNotMatch(state.toMessage[0].messageData.flavor, /Incapacitated/);
        assert.deepEqual(state.log.at(-1), ['sync', false, 49, 100], 'sincroniza a condição Inconsciente');
    } finally {
        Roll.termFactory = null;
    }
});
