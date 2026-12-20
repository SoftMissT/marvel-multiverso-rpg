// Vantagem/Problema automáticos e Manobras Ofensivas no código real.
// A-05 (p. 20): flag "E" de atributo; A-04/A-46 (p. 38): Ofensiva Nv. 1 = Vantagem em ataques;
// A-25 parcial (p. 15): Vantagens e Problemas se anulam um a um e o resto acumula;
// A-10 (p. 39): Ofensiva Nv. 3 vale nesta rodada contra alvos de Ranque igual ou maior, e a ficha
// delega ao Item#roll (Foco só depois da mensagem).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Roll, d616Terms, queueDice, resetState, state } from './rules-foundry-stub.mjs';

globalThis.Actor = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }
};
globalThis.Item = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }

    getRollData() {
        return { ...this.system };
    }
};
const createdEffects = [];
globalThis.ActiveEffect = {
    async create(data, options) {
        state.log.push('createEffect');
        createdEffects.push({ data, options });
        return data;
    },
};
class ApplicationV2 {}
globalThis.foundry.applications.api.ApplicationV2 = ApplicationV2;
globalThis.foundry.applications.api.HandlebarsApplicationMixin = (Base) => class extends Base {};
globalThis.foundry.applications.sheets = { ActorSheetV2: class {} };

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const { MarvelMultiverseRoll } = await import('../module/dice/roll.mjs');
const { MARVEL_MULTIVERSE } = await import('../module/config.mjs');
globalThis.CONFIG = {
    MARVEL_MULTIVERSE,
    Dice: { MarvelMultiverseRoll, MarvelDie },
    Combat: { initiative: { formula: '{1d6,1dm,1d6} + @attributes.init.value' } },
};
const { MarvelMultiverseActor } = await import('../module/documents/actor.mjs');
const { MarvelMultiverseItem } = await import('../module/documents/item.mjs');
const tm = await import('../module/helpers/team-maneuver.mjs');
const { buildD616RollOptions } = await import('../module/helpers/roll-support.mjs');
const { MarvelMultiverseActorSheetBase } = await import('../module/sheets/actor-sheet-base.mjs');

const SYSTEM = 'marvel-multiverso-rpg';
const combat = { id: 'c1', started: true, round: 2 };

function tmEffect(type, level, stamp = { combatId: 'c1', round: 2 }) {
    return {
        disabled: false,
        active: true,
        flags: { [SYSTEM]: { teamManeuver: true, maneuverType: type, maneuverLevel: level, ...stamp } },
    };
}

function makeActor({ statuses = [], edge = {}, rank = 2, effects = [], flags = {} } = {}) {
    const abilities = {};
    for (const key of ['mle', 'agl', 'res', 'vig', 'ego', 'log']) {
        abilities[key] = { value: 3, defense: 13, edge: Boolean(edge[key]), label: key.toUpperCase() };
    }
    const actor = new MarvelMultiverseActor({
        id: 'a1',
        name: 'Heroína',
        statuses: new Set(statuses),
        effects,
        flags,
        system: {
            abilities,
            attributes: { rank: { value: rank }, init: { value: 3, edge: false, trouble: false } },
            focus: { value: 20, max: 20 },
            health: { value: 30, max: 30 },
            karma: { value: 2, max: 2 },
        },
    });
    actor.getFlag = (scope, key) => (scope === SYSTEM ? flags[key] : undefined);
    actor.unsetFlag = async (scope, key) => {
        state.log.push(`unsetFlag:${scope}.${key}`);
        delete flags[key];
    };
    actor.update = async (data) => {
        state.log.push(['update', data]);
        state.updates.push(data);
    };
    actor.getRollData = () => ({ mle: { value: 3 }, abilities, attributes: actor.system.attributes });
    return actor;
}

test('A-05: a flag "E" do atributo dá Vantagem nos testes desse atributo', () => {
    globalThis.game.combat = null;
    const info = makeActor({ edge: { mle: true } }).getRollConditionInfo({ abilityKey: 'mle' });
    assert.equal(info.edgeMode, MarvelMultiverseRoll.EDGE_MODE.EDGE);
    assert.equal(info.edgeLevel, 1);
    assert.match(info.edgeReasons[0], /AbilityEdge/);
    assert.equal(makeActor({ edge: { mle: true } }).getRollConditionInfo({ abilityKey: 'agl' }).edgeMode, 0);
});

test('A-25 (p. 15): Vantagens e Problemas se anulam um a um; o resto acumula', () => {
    globalThis.game.combat = null;
    const cancel = makeActor({ edge: { mle: true }, statuses: ['demoralized'] }).getRollConditionInfo({
        abilityKey: 'mle',
    });
    assert.equal(cancel.edgeMode, 0);
    assert.equal(cancel.edgeLevel, 0);

    const twoTroubles = makeActor({ edge: { mle: true }, statuses: ['demoralized', 'prone', 'pinned'] })
        .getRollConditionInfo({ abilityKey: 'mle', isCloseAttack: true });
    assert.equal(twoTroubles.edgeMode, MarvelMultiverseRoll.EDGE_MODE.TROUBLE);
    assert.equal(twoTroubles.edgeLevel, 2, '3 Problemas - 1 Vantagem = 2 Problemas');
    assert.deepEqual(buildD616RollOptions(twoTroubles), { edgeMode: -1, autoTrouble: 2 });
    assert.deepEqual(buildD616RollOptions(cancel), {});
});

test('modo de Vantagem declarado no poder vale só para ataques', () => {
    const actor = makeActor();
    const attack = actor.getRollConditionInfo({ abilityKey: 'agl', isAttack: true, itemEdgeMode: 'edge', itemName: '<b>Rajada</b>' });
    assert.equal(attack.edgeMode, 1);
    assert.equal(attack.edgeReasons[0], '&lt;b&gt;Rajada&lt;/b&gt;', 'nome escapado');
    assert.equal(actor.getRollConditionInfo({ abilityKey: 'agl', itemEdgeMode: 'edge' }).edgeMode, 0);
});

test('A-04/A-46: Ofensiva Nv. 1 dá Vantagem em ataques só na rodada ativada', () => {
    globalThis.game.combat = combat;
    const actor = makeActor({ effects: [tmEffect('offensive', 1)] });
    assert.equal(actor.getRollConditionInfo({ abilityKey: 'mle', isAttack: true }).edgeMode, 1);
    assert.equal(actor.getRollConditionInfo({ abilityKey: 'mle' }).edgeMode, 0, 'teste que não é ataque');

    globalThis.game.combat = { ...combat, round: 3 };
    assert.equal(actor.getRollConditionInfo({ abilityKey: 'mle', isAttack: true }).edgeMode, 0, 'rodada seguinte');

    globalThis.game.combat = combat;
    const disabled = makeActor({ effects: [{ ...tmEffect('offensive', 1), active: false }] });
    assert.equal(disabled.getRollConditionInfo({ abilityKey: 'mle', isAttack: true }).edgeMode, 0, 'AE suprimido/expirado');
});

test('A-10: Ofensiva Nv. 3 exige ataque e alvo de Ranque igual ou maior', () => {
    globalThis.game.combat = combat;
    const actor = makeActor({ rank: 3, effects: [tmEffect('offensive', 3)] });
    const target = (rank) => ({ system: { attributes: { rank: { value: rank } } } });

    assert.equal(tm.resolveOffensiveFantastic(actor, { isAttack: false }).apply, false);
    assert.deepEqual(tm.resolveOffensiveFantastic(actor, { isAttack: true, targetActors: [target(3)] }), {
        apply: true,
        legacy: false,
        unverified: false,
        blockedByRank: false,
    });
    assert.equal(tm.resolveOffensiveFantastic(actor, { isAttack: true, targetActors: [target(2)] }).blockedByRank, true);
    assert.equal(tm.resolveOffensiveFantastic(actor, { isAttack: true }).unverified, true, 'sem alvo: aplica com aviso');

    globalThis.game.combat = { ...combat, round: 3 };
    assert.equal(tm.resolveOffensiveFantastic(actor, { isAttack: true }).apply, false, 'expira com a rodada');

    const legacy = makeActor({ flags: { forceFantastic: true } });
    assert.equal(tm.resolveOffensiveFantastic(legacy, { isAttack: true }).legacy, true, 'flag antiga vale uma vez');
});

test('fora de combate não há rodada: a manobra não ativa e carimbo vazio nunca vale', () => {
    const stamp = tm.roundStamp(null);
    assert.deepEqual(stamp, { combatId: null, round: null });
    assert.equal(tm.isStampCurrent(stamp, null), false);
    assert.equal(tm.isStampCurrent(stamp, combat), false);
    assert.equal(tm.canActivateTeamManeuver(null), false);
    assert.equal(tm.canActivateTeamManeuver({ started: false }), false);
    assert.equal(tm.canActivateTeamManeuver(combat), true);
    assert.deepEqual(tm.teamManeuverFlags('offensive', 3, combat), {
        teamManeuver: true,
        maneuverType: 'offensive',
        maneuverLevel: 3,
        combatId: 'c1',
        round: 2,
    });
});

function makePower(actor, system = {}) {
    const item = new MarvelMultiverseItem({
        _id: 'p1',
        id: 'p1',
        name: 'Rajada',
        type: 'power',
        actor,
        system: {
            ability: 'mle',
            formula: '{1d6,1dm,1d6}',
            attack: true,
            attackKind: 'ranged',
            cost: '5',
            description: '',
            effect: '',
            damageType: '',
            ...system,
        },
    });
    item.formula = item.system.formula ? `${item.system.formula} + @mle.value` : '';
    return item;
}

test('A-10: Item#roll aplica a Ofensiva Nv. 3 do AE sem tocar em flag e gasta Foco depois', async () => {
    resetState();
    globalThis.game.combat = combat;
    state.settings['core.messageMode'] = 'gm';
    Roll.termFactory = (roll) => d616Terms(MarvelDie, { bonus: Number(roll.data?.mle?.value) || 0 });
    try {
        const actor = makeActor({ effects: [tmEffect('offensive', 3)] });
        queueDice(2, 3, 4);
        const roll = await makePower(actor).roll();
        assert.equal(roll.isFantastic, true);
        assert.equal(roll.total, 2 + 6 + 4 + 3);
        assert.deepEqual(state.log, ['createMessage', 'toMessage', ['update', { 'system.focus.value': 15 }]]);
        const { messageData, options } = state.toMessage[0];
        assert.match(messageData.flavor, /OffensiveLv3NoTarget/);
        assert.deepEqual(options, { messageMode: 'gm' }, 'messageMode no lugar de rollMode');
        assert.equal(messageData.flags[SYSTEM].itemId, 'p1');
        assert.equal('rollMode' in messageData, false);
        assert.deepEqual(state.created[0].options, { messageMode: 'gm' });
    } finally {
        Roll.termFactory = null;
    }
});

test('Item#roll: Problema líquido aplicado na rolagem e Ofensiva Nv. 2 oferecida no card', async () => {
    resetState();
    globalThis.game.combat = combat;
    Roll.termFactory = (roll) => d616Terms(MarvelDie, { bonus: Number(roll.data?.mle?.value) || 0 });
    try {
        const actor = makeActor({ statuses: ['demoralized'], effects: [tmEffect('offensive', 2)] });
        queueDice(5, 4, 2, 1);
        const roll = await makePower(actor, { formula: '' }).roll({ fallbackFormula: '{1d6,1dm,1d6}' });
        assert.equal(roll.options.troubleApplied, 1);
        assert.equal(roll.total, 1 + 4 + 2 + 3, 'o 5 (melhor dado) virou 1');
        const { messageData } = state.toMessage[0];
        assert.equal(messageData.flags[SYSTEM].offensiveReroll, 'available');
        assert.match(messageData.flavor, /TroubleApplied/);
    } finally {
        Roll.termFactory = null;
    }
});

test('A-10: a ficha delega o botão de poder ao Item#roll (mesmo pipeline, Foco depois)', async () => {
    const calls = [];
    const item = { roll: async (opts) => calls.push(opts) };
    const sheet = Object.create(MarvelMultiverseActorSheetBase.prototype);
    Object.defineProperty(sheet, 'actor', { value: { items: new Map([['p1', item]]) } });
    const element = {
        dataset: { formula: '{1d6,1dm,1d6}+@abilities.mle.value', label: 'mle' },
        closest: () => ({ dataset: { itemId: 'p1' } }),
    };
    await sheet._handleRoll({ preventDefault() {} }, element);
    assert.deepEqual(calls, [{ fallbackFormula: '{1d6,1dm,1d6}' }]);
});

test('ativar Ofensiva Nv. 1 cria AE carimbado na rodada, sem flags de atributo, e limpa a flag antiga', async () => {
    resetState();
    createdEffects.length = 0;
    globalThis.game.combat = combat;
    const flags = { forceFantastic: true };
    const actor = makeActor({ flags });
    actor.system.teamManeuver = { maneuverType: 'offensive', level: 1 };
    actor.effects = [];
    actor.deleteEmbeddedDocuments = async () => {};
    await MarvelMultiverseActorSheetBase.DEFAULT_OPTIONS.actions.activateTeamManeuver.call({ actor });

    assert.equal(createdEffects.length, 1);
    const { data } = createdEffects[0];
    assert.deepEqual(data.changes, [], 'Nv. 1 não grava edge nos atributos');
    // Lote 2c (M5): "esta rodada" = expira no fim da rodada de ativação (ver rules-team-maneuver-duration).
    assert.deepEqual(data.duration, { value: 0, units: 'rounds', expiry: 'roundEnd' });
    assert.deepEqual(data.flags[SYSTEM], {
        teamManeuver: true,
        maneuverType: 'offensive',
        maneuverLevel: 1,
        combatId: 'c1',
        round: 2,
    });
    assert.equal(flags.forceFantastic, undefined, 'flag antiga removida');
    assert.ok(state.updates.some((u) => u['system.focus.value'] === 15));
});

test('A-10 (p. 38): sem combate iniciado a manobra não ativa nem gasta Foco', async () => {
    resetState();
    createdEffects.length = 0;
    globalThis.game.combat = null;
    const actor = makeActor();
    actor.system.teamManeuver = { maneuverType: 'offensive', level: 3 };
    actor.effects = [];
    await MarvelMultiverseActorSheetBase.DEFAULT_OPTIONS.actions.activateTeamManeuver.call({ actor });
    assert.equal(createdEffects.length, 0);
    assert.equal(state.updates.length, 0);
    assert.ok(state.log.some((e) => Array.isArray(e) && e[0] === 'warn' && /NeedsCombat/.test(e[1])));
});
