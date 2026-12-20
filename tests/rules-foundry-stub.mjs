// Stubs compartilhados pelos testes `rules-*` (não é um arquivo de teste: não termina em .test.mjs).
// Reproduzem a semântica do Foundry v14.367 que as regras usam:
// - DiceTerm#denomination = DENOMINATION; Die#denomination = `d${faces}` (client/dice/terms/dice.mjs:171,
//   client/dice/terms/die.mjs:51) — por isso um MarvelDie real reporta "d6";
// - DiceTerm#total é só getter e soma resultados ativos (count ?? result) (dice.mjs:191);
// - DiceTerm#expression usa DENOMINATION ("1dm") (dice.mjs:160); RollTerm#evaluate falha se já avaliado
//   (term.mjs:140); DiceTerm#roll é assíncrono (dice.mjs:318);
// - PoolTerm#expression/total/dice (pool.mjs:108-129); ParentheticalTerm#total = roll.total;
// - Roll#formula = getFormula(terms) e _evaluateTotal soma os totais dos termos (roll.mjs:173, 446, 562).

export const state = {
    queue: [],
    created: [],
    toMessage: [],
    updates: [],
    settings: { 'core.messageMode': 'public' },
    registered: [],
    failToMessage: false,
    log: [],
};

/** Enfileira as faces que os próximos dados vão tirar (1 no Dado Marvel = M). */
export function queueDice(...values) {
    state.queue.push(...values);
}

export function resetState() {
    state.queue.length = 0;
    state.created.length = 0;
    state.toMessage.length = 0;
    state.updates.length = 0;
    state.registered.length = 0;
    state.log.length = 0;
    state.failToMessage = false;
    state.settings = { 'core.messageMode': 'public' };
}

function nextFace() {
    if (!state.queue.length) throw new Error('fila de dados vazia');
    return state.queue.shift();
}

export class RollTerm {
    constructor({ options = {} } = {}) {
        this.options = options;
        this._evaluated = false;
    }

    get formula() {
        return this.expression;
    }

    async evaluate(options = {}) {
        if (this._evaluated) {
            throw new Error(`The ${this.constructor.name} has already been evaluated and is now immutable`);
        }
        this._evaluated = true;
        await this._evaluate(options);
        return this;
    }

    async _evaluate() {}

    // Serialização como no core (client/dice/terms/term.mjs:72, 182-188, 209-214, 240-250): toJSON copia
    // SERIALIZE_ATTRIBUTES por referência (por isso clonar exige passar por string JSON).
    static SERIALIZE_ATTRIBUTES = [];

    toJSON() {
        const data = { class: this.constructor.name, options: this.options, evaluated: this._evaluated };
        for (const attr of this.constructor.SERIALIZE_ATTRIBUTES) data[attr] = this[attr];
        return data;
    }

    static fromData(data) {
        const dice = globalThis.CONFIG?.Dice ?? {};
        let cls = dice.termTypes?.[data.class];
        if (!cls) cls = Object.values(dice.terms ?? {}).find((c) => c.name === data.class) || Die;
        return cls._fromData(data);
    }

    static _fromData(data) {
        if (data.roll && !(data.roll instanceof Roll)) data.roll = Roll.fromData(data.roll);
        const term = new this(data);
        term._evaluated = data.evaluated ?? true;
        return term;
    }
}

export class DiceTerm extends RollTerm {
    static DENOMINATION = '';
    static SERIALIZE_ATTRIBUTES = ['number', 'faces', 'modifiers', 'results', 'method']; // dice.mjs:100

    constructor({ number = 1, faces = 6, modifiers = [], results = [], options = {} } = {}) {
        super({ options });
        this._number = number;
        this._faces = faces;
        this.modifiers = modifiers;
        this.results = results;
        this._evaluated = results.length > 0;
    }

    get number() {
        return this._number;
    }

    set number(value) {
        this._number = value;
    }

    get faces() {
        return this._faces;
    }

    set faces(value) {
        this._faces = value;
    }

    get denomination() {
        return this.constructor.DENOMINATION;
    }

    get expression() {
        const x = this.constructor.DENOMINATION === 'd' ? this._faces : this.constructor.DENOMINATION;
        return `${this._number}d${x}${this.modifiers.join('')}`;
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

    async _evaluate() {
        for (let n = this.results.length; n < Math.abs(this.number); n++) await this.roll();
    }

    async roll() {
        const roll = { result: nextFace(), active: true };
        this.results.push(roll);
        return roll;
    }
}

export class Die extends DiceTerm {
    static DENOMINATION = 'd';

    get denomination() {
        return `d${this.faces}`;
    }
}

export class NumericTerm extends RollTerm {
    static SERIALIZE_ATTRIBUTES = ['number']; // numeric.mjs:22

    constructor({ number, options = {} }) {
        super({ options });
        this.number = number;
        this._evaluated = true;
    }

    get expression() {
        return String(this.number);
    }

    get total() {
        return this.number;
    }
}

export class OperatorTerm extends RollTerm {
    static SERIALIZE_ATTRIBUTES = ['operator']; // operator.mjs:41

    constructor({ operator, options = {} }) {
        super({ options });
        this.operator = operator;
        this._evaluated = true;
    }

    get expression() {
        return ` ${this.operator} `;
    }

    get total() {
        return this.operator;
    }
}

export class PoolTerm extends RollTerm {
    static SERIALIZE_ATTRIBUTES = ['terms', 'modifiers', 'rolls', 'results']; // pool.mjs:98

    static _fromData(data) {
        data.rolls = (data.rolls || []).map((r) => (r instanceof Roll ? r : Roll.fromData(r))); // pool.mjs:238
        return super._fromData(data);
    }

    toJSON() {
        const data = super.toJSON();
        data.rolls = data.rolls.map((r) => r.toJSON()); // pool.mjs:246-249
        return data;
    }

    constructor({ terms = [], rolls = [], results = [], modifiers = [], options = {} } = {}) {
        super({ options });
        this.terms = terms;
        this.rolls = rolls;
        this.results = results;
        this.modifiers = modifiers;
        this._evaluated = results.length > 0;
    }

    get dice() {
        return this.rolls.flatMap((r) => r.dice);
    }

    get expression() {
        return `{${this.terms.join(',')}}${this.modifiers.join('')}`;
    }

    get total() {
        if (!this._evaluated) return undefined;
        return this.results.reduce((t, r) => {
            if (!r.active) return t;
            return t + (r.count !== undefined ? r.count : r.result);
        }, 0);
    }
}

export class ParentheticalTerm extends RollTerm {
    static SERIALIZE_ATTRIBUTES = ['term', 'roll']; // parenthetical.mjs:53

    constructor({ term, roll, options = {} }) {
        super({ options });
        this.term = term;
        this.roll = roll;
        this._evaluated = true;
    }

    get dice() {
        return this.roll?.dice;
    }

    get total() {
        return this.roll.total;
    }

    get expression() {
        return `(${this.term})`;
    }
}

export class Roll {
    /** Montador opcional de termos para `evaluate()` de rolagens sem termos (definido pelo teste). */
    static termFactory = null;

    constructor(formula = '', data = {}, options = {}) {
        this._formula = formula;
        this.data = data;
        this.options = options;
        this.terms = [];
        this._dice = [];
        this._evaluated = false;
        this._total = undefined;
    }

    static getFormula(terms) {
        return terms.map((t) => t.formula).join('');
    }

    static safeEval(expression) {
        let total = 0;
        let sign = 1;
        for (const token of String(expression).trim().split(/\s+/)) {
            if (token === '+') sign = 1;
            else if (token === '-') sign = -1;
            else total += sign * Number(token);
        }
        return total;
    }

    get formula() {
        return this.constructor.getFormula(this.terms);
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
        return this._total;
    }

    _evaluateTotal() {
        return this.constructor.safeEval(this.terms.map((t) => t.total).join(' '));
    }

    async evaluate() {
        if (this._evaluated) throw new Error('The Roll has already been evaluated');
        if (!this.terms.length && Roll.termFactory) this.terms = Roll.termFactory(this);
        for (const term of this.terms) {
            if (term instanceof PoolTerm) {
                for (const inner of term.rolls) if (!inner._evaluated) await inner.evaluate();
                term.results = term.rolls.map((r) => ({ result: r.total, active: true }));
                term._evaluated = true;
            } else if (term instanceof DiceTerm && !term._evaluated) {
                await term.evaluate();
            }
        }
        this._evaluated = true;
        this._total = this._evaluateTotal();
        return this;
    }

    // client/dice/roll.mjs:1044-1053 (toJSON), 1063-1092 (fromData), 1102-1104 (fromJSON).
    toJSON() {
        return {
            class: this.constructor.name,
            options: this.options,
            dice: this._dice,
            formula: this._formula,
            terms: this.terms.map((t) => t.toJSON()),
            total: this._total,
            evaluated: this._evaluated,
        };
    }

    static fromData(data) {
        if (data.class && data.class !== this.name) {
            const cls = (globalThis.CONFIG?.Dice?.rolls ?? []).find((c) => c.name === data.class);
            if (!cls) throw new Error(`Unable to recreate ${data.class} instance from provided data`);
            return cls.fromData(data);
        }
        const roll = new this(data.formula, data.data, data.options);
        roll.terms = (data.terms ?? []).map((t) => (t.class ? RollTerm.fromData(t) : t));
        if (data.evaluated ?? true) {
            roll._total = data.total;
            roll._dice = (data.dice || []).map((t) => DiceTerm.fromData(t));
            roll._evaluated = true;
        }
        return roll;
    }

    static fromJSON(json) {
        return this.fromData(JSON.parse(json));
    }

    async toMessage(messageData = {}, options = {}) {
        state.log.push('toMessage');
        if (state.failToMessage) throw new Error('falha simulada ao criar a mensagem');
        state.toMessage.push({ messageData, options });
        return messageData;
    }
}

function innerRoll(die) {
    const roll = new Roll(die.expression);
    roll.terms = [die];
    if (die._evaluated) {
        roll._evaluated = true;
        roll._total = roll._evaluateTotal();
    }
    return roll;
}

/**
 * Termos de uma d616 `{1d6,1dm,1d6} + bonus`. Sem `faces`, os dados ficam por avaliar (usam a fila);
 * com `faces`, cada valor é a face mantida ou uma lista de resultados `{result, active, ...}`.
 */
export function d616Terms(MarvelDie, { faces = null, bonus = 0 } = {}) {
    const asResults = (value) =>
        value === undefined ? [] : Array.isArray(value) ? value : [{ result: value, active: true }];
    const dice = [
        new Die({ number: 1, faces: 6, results: asResults(faces?.[0]) }),
        new MarvelDie({ number: 1, results: asResults(faces?.[1]) }),
        new Die({ number: 1, faces: 6, results: asResults(faces?.[2]) }),
    ];
    const rolls = dice.map(innerRoll);
    const pool = new PoolTerm({
        terms: rolls.map((r) => r.terms[0].expression),
        rolls,
        results: faces ? rolls.map((r) => ({ result: r.total, active: true })) : [],
    });
    return [pool, new OperatorTerm({ operator: '+' }), new NumericTerm({ number: bonus })];
}

/** Rolagem d616 já avaliada com as faces dadas. */
export function evaluatedD616(RollClass, MarvelDie, faces, { bonus = 0, options = {} } = {}) {
    const roll = new RollClass('{1d6,1dm,1d6} + @mle.value', {}, options);
    roll.terms = d616Terms(MarvelDie, { faces, bonus });
    roll._evaluated = true;
    roll._total = roll._evaluateTotal();
    return roll;
}

export class ChatMessageStub {
    constructor(data = {}) {
        Object.assign(this, data);
    }

    getFlag(scope, key) {
        return this.flags?.[scope]?.[key];
    }

    static getSpeaker({ actor } = {}) {
        return { actor: actor?.id ?? null, alias: actor?.name ?? 'Herói' };
    }

    static async create(data, options = {}) {
        state.log.push('createMessage');
        state.created.push({ data, options });
        return data;
    }
}

function setProperty(object, key, value) {
    const parts = key.split('.');
    const last = parts.pop();
    let target = object;
    for (const part of parts) target = target[part] ??= {};
    target[last] = value;
}

function getProperty(object, key) {
    return key.split('.').reduce((o, k) => o?.[k], object);
}

function escapeHTML(value) {
    return String(value ?? '').replace(
        /[&<>"']/g,
        (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
    );
}

/**
 * CONFIG.Dice como no core (client/config.mjs:364-400) mais o registro do sistema
 * (module/marvel-multiverso-rpg.mjs:140-141), para `Roll.fromData` achar as classes.
 */
export function diceConfig({ MarvelMultiverseRoll, MarvelDie } = {}) {
    return {
        rolls: [Roll, ...(MarvelMultiverseRoll ? [MarvelMultiverseRoll] : [])],
        termTypes: { DiceTerm, NumericTerm, OperatorTerm, ParentheticalTerm, PoolTerm },
        terms: { d: Die, ...(MarvelDie ? { m: MarvelDie } : {}) },
        ...(MarvelMultiverseRoll ? { MarvelMultiverseRoll } : {}),
        ...(MarvelDie ? { MarvelDie } : {}),
    };
}

/**
 * `Document#update` como no core: a resposta do servidor chega depois de um turno do event loop e
 * `updateSource` aplica a mudança no documento local ANTES de a promessa resolver
 * (client/data/client-backend.mjs:196-199, 323-336). Chaves com ponto viram caminhos.
 * `rolls` (JSONField) é re-preparado como Roll (client/documents/chat-message.mjs:127-134).
 */
export async function applyUpdate(doc, data) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const [key, value] of Object.entries(data)) {
        if (key === 'rolls') doc.rolls = value.map((r) => Roll.fromData(typeof r === 'string' ? JSON.parse(r) : r));
        else setProperty(doc, key, value);
    }
    return doc;
}

globalThis.Roll = Roll;
globalThis.foundry = {
    dice: { Roll, terms: { RollTerm, DiceTerm, Die, NumericTerm, OperatorTerm, PoolTerm, ParentheticalTerm } },
    utils: { setProperty, getProperty, escapeHTML },
    applications: { api: { DialogV2: { wait: async () => null } } },
};
globalThis.ChatMessage = ChatMessageStub;
globalThis.Hooks = { callAll() {}, on() {}, once() {} };
globalThis.ui = { notifications: { warn: (m) => state.log.push(['warn', m]), info: (m) => state.log.push(['info', m]) } };
globalThis.game = {
    i18n: {
        localize: (key) => key,
        format: (key, data) => `${key} ${JSON.stringify(data)}`,
        has: () => false,
    },
    settings: {
        get(namespace, key) {
            const id = `${namespace}.${key}`;
            if (!(id in state.settings)) throw new Error(`setting não registrado: ${id}`);
            return state.settings[id];
        },
        register(namespace, key, config) {
            state.registered.push({ namespace, key, config });
        },
    },
    user: { id: 'u1', isGM: true, targets: new Set() },
    messages: new Map(),
    actors: new Map(),
    combat: null,
};
