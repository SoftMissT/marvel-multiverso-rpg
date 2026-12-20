// A-15: iniciativa pela rolagem d616 do ator (Livro Básico p. 20 e p. 27–28): "E" = Vantagem,
// Surpreso no início = Problema. Foundry v14.367: Combat#rollInitiative chama
// combatant.getInitiativeRoll(formula) (client/documents/combat.mjs:384-437).
// A-16: sem piso fixo de -300 (p. 33: morto com Saúde negativa igual ao máximo, ou pior).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Roll, d616Terms, queueDice, resetState, state } from './rules-foundry-stub.mjs';

globalThis.Actor = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }
};
globalThis.Combatant = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }

    getInitiativeRoll(formula) {
        return `core:${formula}`;
    }

    _getInitiativeFormula() {
        return globalThis.CONFIG.Combat.initiative.formula;
    }
};
const recordedFields = new Map();
globalThis.foundry.abstract = { TypeDataModel: class {} };
globalThis.foundry.data = {
    fields: new Proxy(
        {},
        {
            get(_target, name) {
                if (!recordedFields.has(name)) {
                    recordedFields.set(
                        name,
                        class {
                            constructor(first, second) {
                                this.type = name;
                                if (name === 'SchemaField') this.fields = first;
                                else this.options = first ?? {};
                                this.extra = second;
                            }
                        }
                    );
                }
                return recordedFields.get(name);
            },
        }
    ),
};

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const { MarvelMultiverseRoll } = await import('../module/dice/roll.mjs');
const { MARVEL_MULTIVERSE } = await import('../module/config.mjs');
globalThis.CONFIG = {
    MARVEL_MULTIVERSE,
    Dice: { MarvelMultiverseRoll, MarvelDie },
    Combat: { initiative: { formula: '{1d6,1dm,1d6} + @attributes.init.value', decimals: 2 } },
};
const { MarvelMultiverseActor } = await import('../module/documents/actor.mjs');
const { MarvelMultiverseCombatant } = await import('../module/documents/combatant.mjs');
const { default: ActorBase } = await import('../module/data/actor-base.mjs');
const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');

const M = 1;

function makeActor({ statuses = [], init = {}, health = 30, maxHealth = 30 } = {}) {
    const actor = new MarvelMultiverseActor({
        id: 'a1',
        name: 'Herói',
        statuses: new Set(statuses),
        effects: [],
        system: {
            attributes: { rank: { value: 2 }, init: { value: 3, edge: false, trouble: false, ...init } },
            abilities: {},
            health: { value: health, max: maxHealth },
        },
    });
    actor.getRollData = () => ({ attributes: actor.system.attributes });
    actor.update = async (data) => state.updates.push(data);
    actor.syncDamageStatuses = async (...args) => state.log.push(['sync', ...args]);
    return actor;
}

test('A-15: o Combatant delega a rolagem de iniciativa ao ator (d616 com Vantagem/Problema)', () => {
    const calls = [];
    const actor = { getInitiativeRoll: (opts) => (calls.push(opts), 'actor-roll') };
    const combatant = new MarvelMultiverseCombatant({ actor });
    assert.equal(combatant.getInitiativeRoll(), 'actor-roll');
    assert.deepEqual(calls, [{ formula: '{1d6,1dm,1d6} + @attributes.init.value' }]);
    assert.equal(combatant.getInitiativeRoll('1d20'), 'actor-roll');
    assert.deepEqual(calls[1], { formula: '1d20' });
    assert.equal(new MarvelMultiverseCombatant({ actor: null }).getInitiativeRoll('1d6'), 'core:1d6');
});

test('A-15: "E" na iniciativa = Vantagem; Surpreso = Problema; os dois se anulam', () => {
    const edge = makeActor({ init: { edge: true } }).getInitiativeRoll();
    assert.ok(edge instanceof MarvelMultiverseRoll);
    assert.equal(edge.options.edgeAvailable, 1);
    assert.equal(edge.options.autoTrouble, undefined);
    assert.equal(edge._formula, '{1d6,1dm,1d6} + @attributes.init.value');

    const surprised = makeActor({ statuses: ['surprised'] }).getInitiativeRoll();
    assert.equal(surprised.options.autoTrouble, 1);

    const both = makeActor({ init: { edge: true }, statuses: ['surprised'] }).getInitiativeRoll();
    assert.equal(both.options.autoTrouble, undefined);
    assert.equal(both.options.edgeAvailable, undefined);
    assert.equal(makeActor().getInitiativeRoll().options.conditionInfo, undefined);
});

test('A-15: Problema na iniciativa é aplicado ao avaliar e explicado no card', async () => {
    resetState();
    Roll.termFactory = (roll) => d616Terms(MarvelDie, { bonus: roll.data.attributes.init.value });
    try {
        const roll = makeActor({ statuses: ['surprised'] }).getInitiativeRoll();
        queueDice(5, M, 2, 4);
        await roll.evaluate();
        assert.equal(roll.total, 5 + 4 + 2 + 3, 'o M foi rerrolado e ficou o 4');
        await roll.toMessage({ flavor: 'Herói rola Iniciativa' }, { create: false });
        const { messageData, options } = state.toMessage[0];
        assert.match(messageData.flavor, /^Herói rola Iniciativa/);
        assert.match(messageData.flavor, /Status\.Surprised/);
        assert.match(messageData.flavor, /TroubleApplied/);
        assert.deepEqual(options, { create: false });
    } finally {
        Roll.termFactory = null;
    }
});

test('A-15: Vantagem/Problema no chat atualiza o combatente pelo token do card', async () => {
    const updates = [];
    const combatants = [
        { tokenId: 't9', actorId: 'a1', update: async (d) => updates.push(['t9', d]) },
        { tokenId: 't1', actorId: 'a1', update: async (d) => updates.push(['t1', d]) },
    ];
    globalThis.game.combat = { combatants: { contents: combatants } };
    await ChatMessageMarvel.prototype._updateInitiativeFromRoll.call(
        {},
        { speaker: { token: 't1', actor: 'a1' } },
        { total: 14 }
    );
    assert.deepEqual(updates, [['t1', { initiative: 14 }]], 'não usa mais o nome do ator');
    globalThis.game.combat = null;
});

test('A-16: o schema de Saúde/Foco não tem mais mínimo -300', () => {
    const schema = ActorBase.defineSchema();
    assert.equal(schema.health.fields.value.options.min, undefined);
    assert.equal(schema.focus.fields.value.options.min, undefined);
    assert.equal(schema.karma.fields.value.options.min, 0, 'outros mínimos continuam');
});

test('A-16: Incendiado/Sangrando passam de -300 quando a Saúde máxima é maior que 300', async () => {
    resetState();
    globalThis.game.user.isGM = true;
    const actor = makeActor({ statuses: ['ablaze', 'bleeding'], health: -298, maxHealth: 400 });
    await actor.applyTurnEndConditions();
    assert.deepEqual(state.updates, [{ 'system.health.value': -308 }]);
    assert.deepEqual(state.log.find((e) => Array.isArray(e) && e[0] === 'sync'), ['sync', false, -308, 400]);
});

test('A-16: aplicar dano aos tokens selecionados não trava em -300', async () => {
    resetState();
    const target = makeActor({ health: -250, maxHealth: 400 });
    target.isOwner = true;
    target.system.healthDamageReduction = 0;
    globalThis.canvas = { tokens: { controlled: [{ actor: target }] } };
    try {
        await ChatMessageMarvel.prototype._onClickApplyDamageButton.call(
            {},
            {
                preventDefault() {},
                stopPropagation() {},
                currentTarget: {
                    dataset: { focus: '0', baseMult: '4', marvel: '6', abilityVal: '3', fantastic: '1' },
                },
            }
        );
    } finally {
        globalThis.canvas = undefined;
    }
    assert.deepEqual(state.updates, [{ 'system.health.value': -250 - (6 * 4 + 3) * 2 }]);
});
