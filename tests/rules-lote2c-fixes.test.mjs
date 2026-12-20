// Lote 2c: M5 (duração da Manobra em Equipe, p. 38–39), B9 (cartão de dano herda a visibilidade do
// ataque), escape do nome na notificação de "aplicar dano" e B7 (Item#roll sem ator).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diceConfig, resetState, state } from './rules-foundry-stub.mjs';

globalThis.Item = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }

    getRollData() {
        return { ...this.system };
    }
};

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const { MarvelMultiverseRoll } = await import('../module/dice/roll.mjs');
const { MARVEL_MULTIVERSE } = await import('../module/config.mjs');
globalThis.CONFIG = { MARVEL_MULTIVERSE, Dice: diceConfig({ MarvelMultiverseRoll, MarvelDie }) };
const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');
const { MarvelMultiverseItem } = await import('../module/documents/item.mjs');
const { teamManeuverDuration, roundEffectExpires } = await import('../module/helpers/team-maneuver.mjs');

const XSS = '<img src=x onerror=alert(1)>';

/* -------------------------------------------- */
/*  M5 — "esta rodada"                            */
/* -------------------------------------------- */

// Ativada na rodada 2 durante o turno de X (start.round = 2, start.combatant = X). Eventos em ordem.
const TIMELINE = [
    { label: 'turnStart r2 (Y)', type: 'turnStart', round: 2 },
    { label: 'turnEnd r2 (X)', type: 'turnEnd', round: 2, isStartCombatantTurn: true },
    { label: 'roundEnd r2', type: 'roundEnd', round: 2 },
    { label: 'roundStart r3', type: 'roundStart', round: 3 },
    { label: 'turnStart r3 (Y)', type: 'turnStart', round: 3 },
    { label: 'turnStart r3 (X)', type: 'turnStart', round: 3, isStartCombatantTurn: true },
    { label: 'roundEnd r3', type: 'roundEnd', round: 3 },
];

function firstExpiry(duration) {
    let preparedRound = 2;
    for (const event of TIMELINE) {
        if (!['roundEnd', 'turnEnd'].includes(event.type)) preparedRound = event.round;
        if (roundEffectExpires(duration, { ...event, startRound: 2, preparedRound })) return event.label;
    }
    return null;
}

test('M5: a Manobra vale durante toda a rodada de ativação e expira no fim dela', () => {
    assert.deepEqual(teamManeuverDuration(), { value: 0, units: 'rounds', expiry: 'roundEnd' });
    // isSuppressed lê o `duration.expired` gravado (active-effect.mjs:191-192), que só o registro marca
    // quando o evento de expiração dispara: restante 0 na rodada 2 não desliga a RD antes do fim da rodada.
    for (const event of TIMELINE.slice(0, 2)) {
        assert.equal(roundEffectExpires(teamManeuverDuration(), { ...event, startRound: 2 }), false, event.label);
    }
    assert.equal(firstExpiry(teamManeuverDuration()), 'roundEnd r2');
});

test('M5: a duração antiga {1, turnStart} vazava para a rodada seguinte (RD defensiva a mais)', () => {
    assert.equal(firstExpiry({ value: 1, units: 'rounds', expiry: 'turnStart' }), 'turnStart r3 (X)');
    // roundEnd não recalcula o restante (active-effect-registry.mjs:120): com value 1 só no fim da r3.
    assert.equal(firstExpiry({ value: 1, units: 'rounds', expiry: 'roundEnd' }), 'roundEnd r3');
    assert.equal(roundEffectExpires({ value: 0, units: 'seconds', expiry: 'roundEnd' }, { type: 'roundEnd', round: 2, startRound: 2 }), false);
});

/* -------------------------------------------- */
/*  B9 — visibilidade do cartão de dano            */
/* -------------------------------------------- */

function damageScenario(source) {
    resetState();
    const actor = {
        name: 'Atacante',
        system: {
            attributes: { rank: { value: 2 } },
            abilities: { mle: { value: 3, damageMultiplier: 2, label: 'Corpo a Corpo' } },
        },
        items: { get: () => null, some: () => false },
    };
    const chatMessage = {
        speaker: { actor: 'a1' },
        rolls: [{ terms: [{ rolls: [{}, { dice: [{ total: 4 }] }, {}] }] }],
        getFlag: () => null,
        ...source,
    };
    globalThis.game.actors = new Map([['a1', actor]]);
    globalThis.game.messages = new Map([['m1', chatMessage]]);
    globalThis.game.user = { id: 'u1', isGM: true, targets: new Set() };
    globalThis.canvas = undefined;
}

test('B9: o cartão de dano herda whisper/blind do ataque e não usa o modo global', async () => {
    damageScenario({ whisper: ['gm1'], blind: true });
    state.settings['core.messageMode'] = 'public';
    await new ChatMessageMarvel()._handleDamageChatButton('m1', 'Atributo: Melee', false);
    const { data, options } = state.created[0];
    assert.deepEqual(data.whisper, ['gm1']);
    assert.equal(data.blind, true);
    assert.equal('messageMode' in options, false, 'sem messageMode: o v14 manteria o modo global');
});

test('B9: ataque público gera cartão público mesmo com o modo global "gm"', async () => {
    damageScenario({ whisper: [], blind: false });
    state.settings['core.messageMode'] = 'gm';
    await new ChatMessageMarvel()._handleDamageChatButton('m1', 'Atributo: Melee', false);
    const { data, options } = state.created[0];
    assert.deepEqual(data.whisper, []);
    assert.equal(data.blind, false);
    assert.deepEqual(options, {});
});

/* -------------------------------------------- */
/*  Escape na notificação de "aplicar dano"        */
/* -------------------------------------------- */

test('aplicar dano: o nome do alvo é escapado na notificação', async () => {
    resetState();
    globalThis.game.user = { id: 'u1', isGM: true, targets: new Set() };
    const target = {
        name: XSS,
        isOwner: true,
        system: { healthDamageReduction: 0, health: { value: 30, max: 30 } },
        async update() {},
        async syncDamageStatuses() {},
    };
    globalThis.canvas = { tokens: { controlled: [{ actor: target }] } };
    try {
        await new ChatMessageMarvel()._onClickApplyDamageButton({
            preventDefault() {},
            stopPropagation() {},
            currentTarget: { dataset: { focus: '0', baseMult: '2', marvel: '4', abilityVal: '3', fantastic: '0' } },
        });
    } finally {
        globalThis.canvas = undefined;
    }
    const [, message] = state.log.find((e) => Array.isArray(e) && e[0] === 'info');
    assert.ok(!message.includes('<img'), 'sem HTML cru');
    assert.ok(message.startsWith('&lt;img src=x onerror=alert(1)&gt;:'));
});

/* -------------------------------------------- */
/*  B7 — Item#roll sem ator                        */
/* -------------------------------------------- */

test('B7: poder sem ator avisa (chave de idioma), posta só a descrição e não lança', async () => {
    resetState();
    globalThis.game.user = { id: 'u1', isGM: true, targets: new Set() };
    const item = new MarvelMultiverseItem({
        id: 'p1',
        name: 'Rajada',
        type: 'power',
        actor: null,
        system: { ability: 'mle', formula: '{1d6,1dm,1d6}', cost: '5', description: 'Desc', effect: '' },
    });
    item.formula = '{1d6,1dm,1d6} + @mle.value';

    const result = await item.roll();

    assert.equal(result, undefined);
    assert.ok(state.log.some((e) => Array.isArray(e) && e[0] === 'warn' && /RollNeedsActor/.test(e[1])));
    assert.equal(state.created.length, 1, 'card de descrição');
    assert.equal(state.toMessage.length, 0, 'nenhuma rolagem');
});
