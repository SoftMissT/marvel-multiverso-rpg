// Regressão A-01 + A-03: detecção do Sucesso Fantástico (natural e forçado) e
// Ofensiva Nv. 3 chegando ao chat sem consumir Foco/flag antes da hora.
// Os stubs reproduzem a semântica do Foundry v14.367 (client/dice/terms/dice.mjs:191,
// client/dice/roll.mjs:158 e client/dice/terms/pool.mjs:108-129): `DiceTerm#total` é só getter
// e `DiceTerm` não tem `result`, apenas `results`.
import assert from 'node:assert/strict';
import { test } from 'node:test';

class RollTerm {}

class DiceTerm extends RollTerm {
    static DENOMINATION = 'd';

    constructor({ number = 1, faces = 6, modifiers = [], results = [] } = {}) {
        super();
        this.number = number;
        this.faces = faces;
        this.modifiers = modifiers;
        this.results = results;
        this._evaluated = results.length > 0;
    }

    get denomination() {
        return this.constructor.DENOMINATION;
    }

    get dice() {
        return [];
    }

    get total() {
        if (!this._evaluated) return undefined;
        return this.results.reduce((t, r) => {
            if (!r.active) return t;
            return t + (r.count !== undefined ? r.count : r.result);
        }, 0);
    }
}

class Die extends DiceTerm {}

class NumericTerm extends RollTerm {
    constructor({ number }) {
        super();
        this.number = number;
    }

    get total() {
        return this.number;
    }
}

class OperatorTerm extends RollTerm {
    constructor({ operator }) {
        super();
        this.operator = operator;
    }

    get total() {
        return this.operator;
    }
}

class PoolTerm extends RollTerm {
    constructor({ rolls = [], results = [] } = {}) {
        super();
        this.rolls = rolls;
        this.results = results;
        this.modifiers = [];
        this._evaluated = results.length > 0;
    }

    get dice() {
        return this.rolls.flatMap((r) => r.dice);
    }

    get total() {
        if (!this._evaluated) return undefined;
        return this.results.reduce((t, r) => {
            if (!r.active) return t;
            return t + (r.count !== undefined ? r.count : r.result);
        }, 0);
    }
}

const state = { log: [], failToMessage: false, messages: [] };

globalThis.Roll = class {
    constructor(formula = '', data = {}, options = {}) {
        this._formula = formula;
        this.data = data;
        this.options = options;
        this.terms = [];
        this._dice = [];
        this._evaluated = false;
        this._total = undefined;
    }

    get dice() {
        return this._dice.concat(
            this.terms.flatMap((t) => {
                const dice = [...(t.dice ?? [])];
                if (t instanceof DiceTerm) dice.push(t);
                return dice;
            })
        );
    }

    get total() {
        return Number(this._total) || 0;
    }

    _evaluateTotal() {
        let total = 0;
        let sign = 1;
        for (const term of this.terms) {
            const value = term.total;
            if (value === '+') sign = 1;
            else if (value === '-') sign = -1;
            else total += sign * Number(value);
        }
        return total;
    }

    async toMessage(messageData = {}) {
        state.log.push('toMessage');
        if (state.failToMessage) throw new Error('falha simulada ao criar a mensagem');
        state.messages.push(messageData);
        return messageData;
    }
};

globalThis.foundry = {
    dice: { terms: { DiceTerm, Die, PoolTerm, NumericTerm, OperatorTerm } },
    utils: {
        setProperty(object, key, value) {
            const parts = key.split('.');
            const last = parts.pop();
            let target = object;
            for (const part of parts) target = target[part] ??= {};
            target[last] = value;
        },
        getProperty(object, key) {
            return key.split('.').reduce((o, part) => (o == null ? undefined : o[part]), object);
        },
    },
};
globalThis.Item = class {
    constructor(data = {}) {
        Object.assign(this, data);
    }

    getRollData() {
        return { ...this.system };
    }
};
globalThis.ChatMessage = {
    async create(data) {
        state.log.push('createDescription');
        return data;
    },
    getSpeaker: () => ({ alias: 'Herói' }),
};
globalThis.Hooks = { callAll() {} };
globalThis.ui = { notifications: { warn() {} } };
globalThis.game = {
    settings: { get: () => 'publicroll' },
    i18n: {
        localize: (key) => key,
        format: (key, data) => `${key} ${JSON.stringify(data)}`,
        has: () => false,
    },
    user: { targets: new Set() },
};

const { MarvelDie } = await import('../module/dice/dietype/marvel-die.mjs');
const { MarvelMultiverseRoll } = await import('../module/dice/roll.mjs');
const { MarvelMultiverseItem } = await import('../module/documents/item.mjs');

function evaluatedInner(term) {
    const roll = new globalThis.Roll();
    roll.terms = [term];
    roll._evaluated = true;
    roll._total = roll._evaluateTotal();
    return roll;
}

/** Monta os termos de uma d616 já avaliada: `{1d6,1dm,1d6} + bonus`. */
function buildD616Terms([left, marvel, right], bonus) {
    const result = (value) => (Array.isArray(value) ? value : [{ result: value, active: true }]);
    const dice = [
        new Die({ results: result(left) }),
        new MarvelDie({ results: result(marvel) }),
        new Die({ results: result(right) }),
    ];
    const rolls = dice.map(evaluatedInner);
    const pool = new PoolTerm({
        rolls,
        results: rolls.map((r) => ({ result: r.total, active: true })),
    });
    return [pool, new OperatorTerm({ operator: '+' }), new NumericTerm({ number: bonus })];
}

function evaluatedRoll(faces, { bonus = 3, options = {} } = {}) {
    const roll = new MarvelMultiverseRoll('{1d6,1dm,1d6} + @mle.value', {}, options);
    roll.terms = buildD616Terms(faces, bonus);
    roll._evaluated = true;
    roll._total = roll._evaluateTotal();
    return roll;
}

/** Rolagem determinística usada por item.roll() via CONFIG.Dice.MarvelMultiverseRoll. */
class ScriptedRoll extends MarvelMultiverseRoll {
    static faces = [2, 3, 4];

    async evaluate() {
        this.terms = buildD616Terms(ScriptedRoll.faces, Number(this.data?.mle?.value) || 0);
        this._evaluated = true;
        this._total = this._evaluateTotal();
        return this;
    }
}

globalThis.CONFIG = {
    MARVEL_MULTIVERSE: { abilities: { mle: 'MARVEL_MULTIVERSE.Ability.mle' }, damageAbility: {} },
    Dice: { MarvelMultiverseRoll: ScriptedRoll },
};

function makePower({ forceFantastic = false, formula = '{1d6,1dm,1d6}', cost = '5' } = {}) {
    const flags = { forceFantastic };
    const actor = {
        name: 'Herói',
        flags,
        system: { attributes: { rank: { value: 2 } }, focus: { value: 20 } },
        getFlag: (scope, key) => (scope === 'marvel-multiverso-rpg' ? flags[key] : undefined),
        async unsetFlag(scope, key) {
            state.log.push(`unsetFlag:${scope}.${key}`);
            delete flags[key];
        },
        async update(data) {
            state.log.push(['update', data]);
        },
        getRollData: () => ({ mle: { value: 3 } }),
        getRollConditionInfo: () => ({
            troubleReasons: [],
            edgeReasons: [],
            reminders: [],
            incapacitated: [],
            edgeMode: 0,
        }),
    };
    const item = new MarvelMultiverseItem({
        _id: 'power1',
        id: 'power1',
        name: 'Rajada',
        type: 'power',
        actor,
        system: {
            ability: formula ? 'mle' : '',
            formula,
            attack: true,
            attackKind: 'ranged',
            cost,
            description: '<p>Descrição</p>',
            effect: '',
            damageType: '',
        },
    });
    item.formula = formula ? `${formula} + @mle.value` : '';
    return { item, actor, flags };
}

function resetState() {
    state.log = [];
    state.messages = [];
    state.failToMessage = false;
    ScriptedRoll.faces = [2, 3, 4];
}

test('A-03: M natural ativo no Dado Marvel é Fantástico', () => {
    assert.equal(evaluatedRoll([2, 1, 4]).isFantastic, true);
    assert.equal(evaluatedRoll([2, 5, 4]).isFantastic, false);
});

test('A-03: M descartado (rerrolado por Problema) não é Fantástico', () => {
    const marvel = [
        { result: 1, active: false, discarded: true },
        { result: 4, active: true },
    ];
    assert.equal(evaluatedRoll([2, marvel, 4]).isFantastic, false);
});

test('A-03: rolagem não avaliada devolve undefined', () => {
    const roll = new MarvelMultiverseRoll('{1d6,1dm,1d6}', {}, { forceFantastic: true });
    assert.equal(roll.isFantastic, undefined);
});

test('A-01: configureModifiers() depois de avaliar não escreve no getter total', () => {
    const forced = evaluatedRoll([2, 3, 4], { options: { forceFantastic: true } });
    assert.doesNotThrow(() => forced.configureModifiers());
    assert.equal(forced.isFantastic, true);

    const natural = evaluatedRoll([2, 1, 4]);
    assert.doesNotThrow(() => natural.configureModifiers());
    assert.equal(natural.dice[1].total, 6, 'M soma como 6');
});

test('A-01: Ofensiva Nv. 3 chega ao chat como Fantástico e só então consome flag e Foco', async () => {
    resetState();
    const { item, flags } = makePower({ forceFantastic: true });

    const roll = await item.roll();

    assert.ok(roll, 'item.roll() devolve a rolagem');
    assert.equal(roll.isFantastic, true);
    assert.equal(roll.options.forceFantastic, true);
    assert.equal(roll.dice[1].results.find((r) => r.active).result, 1, 'Dado Marvel virou M');
    assert.equal(roll.dice[1].total, 6);
    assert.equal(roll.total, 2 + 6 + 4 + 3, 'total recalculado com M = 6');
    assert.equal(state.messages.length, 1, 'uma mensagem de rolagem criada');
    assert.match(state.messages[0].flavor, /fantasticRoll/);
    assert.equal(flags.forceFantastic, undefined, 'flag consumida');
    assert.deepEqual(state.log, [
        'createDescription',
        'toMessage',
        'unsetFlag:marvel-multiverso-rpg.forceFantastic',
        ['update', { 'system.focus.value': 15 }],
    ]);
});

test('A-01: se a mensagem da rolagem falhar, nem a flag nem o Foco são consumidos', async () => {
    resetState();
    state.failToMessage = true;
    const { item, flags } = makePower({ forceFantastic: true });

    await assert.rejects(item.roll(), /falha simulada/);

    assert.equal(flags.forceFantastic, true, 'flag preservada');
    assert.ok(!state.log.some((entry) => Array.isArray(entry) && entry[0] === 'update'), 'Foco intacto');
    assert.ok(!state.log.some((entry) => String(entry).startsWith('unsetFlag')), 'unsetFlag não chamado');
});

test('A-01: sem a flag, a rolagem segue normal e a flag não é tocada', async () => {
    resetState();
    const { item } = makePower();

    const roll = await item.roll();

    assert.equal(roll.isFantastic, false);
    assert.equal(roll.total, 2 + 3 + 4 + 3);
    assert.deepEqual(state.log, [
        'createDescription',
        'toMessage',
        ['update', { 'system.focus.value': 15 }],
    ]);
});

test('poder sem rolagem ainda gasta Foco depois do card de descrição', async () => {
    resetState();
    const { item } = makePower({ formula: '' });

    const result = await item.roll();

    assert.equal(result, undefined);
    assert.deepEqual(state.log, ['createDescription', ['update', { 'system.focus.value': 15 }]]);
});
