// Lote 2c: duplo clique (duas chamadas concorrentes via Promise.all) no código real.
// O stub aplica `update` como o core: um turno do event loop e só então o documento local muda
// (client/data/client-backend.mjs:196-199, 323-336). Sem trava, as duas chamadas leem o mesmo valor.
// M1 Ofensiva Nv. 2 (p. 39), M2 Vantagem/Problema no chat (p. 15), M3 Foco (p. 81; Manobra p. 38),
// M4 Karma (p. 19, 36).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    Roll,
    applyUpdate,
    d616Terms,
    diceConfig,
    evaluatedD616,
    queueDice,
    resetState,
    state,
} from './rules-foundry-stub.mjs';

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
        await new Promise((resolve) => setTimeout(resolve, 0));
        createdEffects.push({ data, options });
        options?.parent?.effects?.push?.({ ...data, getFlag: (s, k) => data.flags?.[s]?.[k] });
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
    Dice: diceConfig({ MarvelMultiverseRoll, MarvelDie }),
    Combat: { initiative: { formula: '{1d6,1dm,1d6} + @attributes.init.value' } },
};
const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');
const { MarvelMultiverseActor } = await import('../module/documents/actor.mjs');
const { MarvelMultiverseItem } = await import('../module/documents/item.mjs');
const recovery = await import('../module/helpers/recovery.mjs');
const { MarvelMultiverseActorSheetBase } = await import('../module/sheets/actor-sheet-base.mjs');

const SYSTEM = 'marvel-multiverso-rpg';
const M = 1;
const combat = { id: 'c1', started: true, round: 2 };
const dieAt = (r, i) => r.terms[0].rolls[i].terms[0];
const warnings = (pattern) =>
    state.log.filter((e) => Array.isArray(e) && e[0] === 'warn' && pattern.test(e[1])).length;

function useD616Factory() {
    Roll.termFactory = (roll) => {
        const key = /@(\w+)\.value/.exec(roll._formula)?.[1];
        return d616Terms(MarvelDie, { bonus: Number(roll.data?.[key]?.value) || 0 });
    };
}

function setUser(user = { id: 'u1', isGM: true }) {
    globalThis.game.user = { targets: new Set(), ...user };
}

function makeMessage({ id = 'm1', faces = [2, 3, 2], flags = {}, author = { id: 'u1' } } = {}) {
    const roll = evaluatedD616(MarvelMultiverseRoll, MarvelDie, faces, { bonus: 3 });
    const message = Object.assign(new ChatMessageMarvel(), {
        id,
        author,
        flavor: 'Ataque',
        speaker: {},
        rolls: [roll],
        flags: { [SYSTEM]: { ...flags } },
        updates: [],
    });
    message.update = async (data) => {
        message.updates.push(data);
        return applyUpdate(message, data);
    };
    globalThis.game.messages = new Map([[id, message]]);
    return { message, roll };
}

function makeActor({ focus = 20, karma = 1, health = 5, effects = [], flags = {} } = {}) {
    const abilities = {};
    for (const key of ['mle', 'agl', 'res', 'vig', 'ego', 'log']) {
        abilities[key] = { value: 3, defense: 13, edge: false, label: key.toUpperCase() };
    }
    const actor = new MarvelMultiverseActor({
        id: 'a1',
        uuid: 'Actor.a1',
        name: 'Heroína',
        statuses: new Set(),
        effects,
        flags,
        system: {
            abilities,
            attributes: { rank: { value: 3 }, init: { value: 3 } },
            focus: { value: focus, max: 30 },
            health: { value: health, max: 60 },
            karma: { value: karma, max: 3 },
        },
    });
    actor.getFlag = (scope, key) => (scope === SYSTEM ? flags[key] : undefined);
    actor.unsetFlag = async (scope, key) => {
        delete flags[key];
    };
    actor.update = async (data) => {
        state.updates.push(data);
        return applyUpdate(actor, data);
    };
    actor.getRollData = () => ({ ...abilities, abilities, attributes: actor.system.attributes });
    actor.deleteEmbeddedDocuments = async (_type, ids) => {
        actor.effects = actor.effects.filter((e) => !ids.includes(e.id));
    };
    actor.syncDamageStatuses = async () => {};
    return actor;
}

function makePower(actor, cost = '15') {
    const item = new MarvelMultiverseItem({
        id: 'p1',
        _id: 'p1',
        name: 'Rajada',
        type: 'power',
        actor,
        system: { ability: 'mle', formula: '{1d6,1dm,1d6}', cost, attack: false, description: '', effect: '' },
    });
    item.formula = '{1d6,1dm,1d6} + @mle.value';
    return item;
}

/* -------------------------------------------- */
/*  M1 — Ofensiva Nv. 2: rerrolar todos uma vez  */
/* -------------------------------------------- */

test('M1: duplo clique em "rerrolar todos" rerrola uma vez só e grava "used"', async () => {
    resetState();
    setUser();
    const { message, roll: original } = makeMessage({ flags: { offensiveReroll: 'available' } });
    queueDice(5, 4, 6, 1, 1, 1);

    await Promise.all([message._onClickOffensiveReroll(), message._onClickOffensiveReroll()]);

    assert.equal(state.queue.length, 3, 'só três dados novos foram rolados');
    assert.equal(message.getFlag(SYSTEM, 'offensiveReroll'), 'used');
    const rollUpdates = message.updates.filter((u) => u.rolls);
    assert.equal(rollUpdates.length, 1, 'uma única gravação do resultado');
    assert.equal(message.rolls[0].total, 5 + 4 + 6 + 3);
    assert.equal(dieAt(original, 0).results.length, 1, 'a rolagem original não foi mutada');
    const reserve = message.updates.findIndex((u) => u[`flags.${SYSTEM}.offensiveReroll`] === 'used');
    assert.ok(reserve >= 0 && reserve < message.updates.indexOf(rollUpdates[0]), 'reserva antes do resultado');
});

test('M1: se o rerrolar falhar, a reserva volta para "available" e a rolagem fica intacta', async () => {
    resetState();
    setUser();
    const { message, roll: original } = makeMessage({ flags: { offensiveReroll: 'available' } });

    await assert.rejects(message._onClickOffensiveReroll(), /fila de dados vazia/);

    assert.equal(message.getFlag(SYSTEM, 'offensiveReroll'), 'available');
    assert.equal(message.rolls[0], original);
    assert.equal(dieAt(original, 0).results.length, 1);
    assert.ok(!message.updates.some((u) => u.rolls), 'nenhum resultado gravado');
});

test('M1: quem não é autor nem GM não rerrola', async () => {
    resetState();
    setUser({ id: 'u2', isGM: false });
    const { message } = makeMessage({ flags: { offensiveReroll: 'available' }, author: { id: 'u1' } });
    queueDice(5, 4, 6);
    await message._onClickOffensiveReroll();
    assert.equal(message.updates.length, 0);
    assert.equal(state.queue.length, 3);
});

/* -------------------------------------------- */
/*  M2 — Vantagem/Problema no chat                */
/* -------------------------------------------- */

test('M2: duplo clique em Vantagem rerrola um dado uma vez só, sem mutar antes de gravar', async () => {
    resetState();
    setUser();
    const { message, roll: original } = makeMessage({ faces: [2, 3, 4] });
    queueDice(6, 6);

    await Promise.all([
        message._handleChatButton('edge', 'm1', 0, false),
        message._handleChatButton('edge', 'm1', 0, false),
    ]);

    assert.equal(state.queue.length, 1, 'um único reroll');
    assert.equal(message.updates.length, 1, 'uma única gravação');
    assert.equal(dieAt(message.rolls[0], 0).results.length, 2);
    assert.equal(message.rolls[0].total, 6 + 3 + 4 + 3);
    assert.equal(dieAt(original, 0).results.length, 1, 'a rolagem original não foi mutada');
});

test('M2: duplo clique em Problema também aplica uma vez só', async () => {
    resetState();
    setUser();
    const { message } = makeMessage({ faces: [2, M, 5] });
    queueDice(3, 2);

    await Promise.all([
        message._handleChatButton('trouble', 'm1', 1, false),
        message._handleChatButton('trouble', 'm1', 1, false),
    ]);

    assert.equal(state.queue.length, 1);
    assert.equal(message.updates.length, 1);
    assert.equal(message.rolls[0].total, 2 + 3 + 5 + 3);
});

test('M2: quem não pode editar a mensagem não rerrola (e é avisado)', async () => {
    resetState();
    setUser({ id: 'u2', isGM: false });
    const { message, roll } = makeMessage({ author: { id: 'u1' } });
    queueDice(6);
    await message._handleChatButton('edge', 'm1', 0, false);
    assert.equal(message.updates.length, 0);
    assert.equal(state.queue.length, 1);
    assert.equal(dieAt(roll, 0).results.length, 1);
    assert.equal(warnings(/RerollNotAllowed/), 1);
});

function renderButtons({ user, author }) {
    setUser(user);
    const buttons = ['edge', 'trouble'].map((action) => ({
        dataset: { retroAction: action, index: '0' },
        style: {},
        disabled: false,
        listeners: 0,
        setAttribute() {},
        addEventListener() {
            this.listeners++;
        },
    }));
    const html = {
        querySelector(selector) {
            if (selector === '.message-metadata') return { querySelector: () => null, appendChild() {} };
            if (selector === '.message-content') return { insertAdjacentElement() {}, appendChild() {} };
            return null;
        },
        querySelectorAll: (selector) => (selector === 'button.retroEdgeMode' ? buttons : []),
    };
    globalThis.game.scenes = new Map();
    globalThis.game.actors = new Map();
    globalThis.game.MarvelMultiverse = { dice: { MarvelDie } };
    globalThis.document = {
        createElement: () => ({ classList: { add() {} }, dataset: {}, setAttribute() {}, replaceChildren() {} }),
    };
    const { message } = makeMessage({ author });
    Object.assign(message, { isContentVisible: true, alias: 'Heroína', user: author, _enrichAttackTargets() {} });
    message._enrichChatCard(html);
    return buttons;
}

test('M2: os botões de Vantagem/Problema somem para quem não é dono da mensagem nem GM', () => {
    const hidden = renderButtons({ user: { id: 'u2', isGM: false }, author: { id: 'u1' } });
    for (const btn of hidden) {
        assert.equal(btn.disabled, true);
        assert.equal(btn.style.display, 'none');
        assert.equal(btn.listeners, 0);
    }
    const shown = renderButtons({ user: { id: 'u1', isGM: false }, author: { id: 'u1' } });
    for (const btn of shown) {
        assert.notEqual(btn.style.display, 'none');
        assert.equal(btn.listeners, 1);
    }
    const gm = renderButtons({ user: { id: 'gm', isGM: true }, author: { id: 'u1' } });
    assert.ok(gm.every((btn) => btn.listeners === 1));
});

/* -------------------------------------------- */
/*  M3 — Foco nunca abaixo de 1                   */
/* -------------------------------------------- */

test('M3: duplo clique num poder de custo 15 com Foco 20 gasta uma vez (Foco 5) e avisa uma vez', async () => {
    resetState();
    setUser();
    globalThis.game.combat = null;
    useD616Factory();
    try {
        const actor = makeActor({ focus: 20 });
        const power = makePower(actor, '15');
        queueDice(2, 3, 4, 2, 3, 4);
        await Promise.all([power.roll(), power.roll()]);
        assert.equal(actor.system.focus.value, 5);
        assert.equal(state.updates.filter((u) => 'system.focus.value' in u).length, 1);
        assert.equal(warnings(/FocusInsufficient/), 1);
    } finally {
        Roll.termFactory = null;
    }
});

test('M3: _commitFocusCost relê o Foco e rejeita se não sobrar 1', async () => {
    resetState();
    setUser();
    const actor = makeActor({ focus: 20 });
    const power = makePower(actor, '15');
    const plan = power._prepareFocusCost();
    actor.system.focus.value = 10; // mudou depois do preparo (ex.: GM editou a ficha)
    assert.equal(await power._commitFocusCost(plan), false);
    assert.equal(actor.system.focus.value, 10);
    assert.equal(state.updates.length, 0);
    assert.equal(warnings(/FocusInsufficient/), 1);
});

test('M3: duplo clique em "ativar Manobra" (Nv. 1, custo 5, Foco 6) gasta uma vez e cria um AE', async () => {
    resetState();
    setUser();
    createdEffects.length = 0;
    globalThis.game.combat = combat;
    const actor = makeActor({ focus: 6 });
    actor.system.teamManeuver = { maneuverType: 'defensive', level: 1 };
    const activate = MarvelMultiverseActorSheetBase.DEFAULT_OPTIONS.actions.activateTeamManeuver;

    await Promise.all([activate.call({ actor }), activate.call({ actor })]);

    assert.equal(actor.system.focus.value, 1);
    assert.equal(createdEffects.length, 1);
    assert.equal(state.updates.filter((u) => 'system.focus.value' in u).length, 1);
});

test('M3: Manobra e poder ao mesmo tempo dividem a trava do ator (Foco nunca abaixo de 1)', async () => {
    resetState();
    setUser();
    createdEffects.length = 0;
    globalThis.game.combat = combat;
    useD616Factory();
    try {
        const actor = makeActor({ focus: 20 });
        actor.system.teamManeuver = { maneuverType: 'offensive', level: 3 };
        const activate = MarvelMultiverseActorSheetBase.DEFAULT_OPTIONS.actions.activateTeamManeuver;
        queueDice(2, 3, 4);
        await Promise.all([activate.call({ actor }), makePower(actor, '15').roll()]);
        assert.equal(actor.system.focus.value, 5, 'só um dos dois gastos de 15 passou');
        assert.equal(state.updates.filter((u) => 'system.focus.value' in u).length, 1);
    } finally {
        Roll.termFactory = null;
    }
});

/* -------------------------------------------- */
/*  M4 — Karma                                    */
/* -------------------------------------------- */

test('M4: duplo clique em recuperar com 1 Karma gasta 1 e recupera uma vez', async () => {
    resetState();
    setUser();
    state.settings[`${SYSTEM}.karmaRecoveryMode`] = 'rule';
    useD616Factory();
    try {
        const actor = makeActor({ karma: 1, health: 5 });
        queueDice(4, 5, 6);
        const [a, b] = await Promise.all([
            recovery.rollRecovery(actor, 'health'),
            recovery.rollRecovery(actor, 'health'),
        ]);
        assert.equal([a, b].filter(Boolean).length, 1, 'uma recuperação');
        assert.equal(state.toMessage.length, 1);
        assert.equal(actor.system.karma.value, 0);
        assert.equal(state.updates.filter((u) => 'system.karma.value' in u).length, 1);
        assert.equal(actor.system.health.value, 5 + (4 + 5 + 6 + 3) * 3);
        assert.equal(warnings(/NoKarma/), 1);
    } finally {
        Roll.termFactory = null;
    }
});

test('M4: duplo clique em "Karma → Vantagem" com 1 Karma concede uma vez e avisa uma vez', async () => {
    resetState();
    setUser();
    const api = globalThis.foundry.applications.api;
    const originalWait = api.DialogV2.wait;
    api.DialogV2.wait = async ({ buttons }) => buttons.find((b) => b.action === 'edge').callback();
    try {
        const actor = makeActor({ karma: 1 });
        const spend = MarvelMultiverseActorSheetBase.DEFAULT_OPTIONS.actions.spendKarma;
        await Promise.all([spend.call({ actor }), spend.call({ actor })]);
        assert.equal(state.created.filter((c) => /mm-karma-card/.test(c.data.content)).length, 1);
        assert.equal(actor.system.karma.value, 0);
        assert.equal(state.updates.filter((u) => 'system.karma.value' in u).length, 1);
        assert.equal(warnings(/NoKarma/), 1);
    } finally {
        api.DialogV2.wait = originalWait;
    }
});

test('M3/M4: Reagrupar Nv. 2 rola a recuperação depois de soltar a trava (sem deadlock)', async () => {
    resetState();
    setUser();
    createdEffects.length = 0;
    globalThis.game.combat = combat;
    state.settings[`${SYSTEM}.karmaRecoveryMode`] = 'rule';
    const api = globalThis.foundry.applications.api;
    const originalWait = api.DialogV2.wait;
    api.DialogV2.wait = async ({ buttons }) => buttons.find((b) => b.action === 'health').callback();
    useD616Factory();
    try {
        const actor = makeActor({ focus: 20, karma: 1, health: 5 });
        actor.system.teamManeuver = { maneuverType: 'rally', level: 2 };
        queueDice(4, 5, 6);
        const activate = MarvelMultiverseActorSheetBase.DEFAULT_OPTIONS.actions.activateTeamManeuver;
        const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('deadlock')), 500));
        await Promise.race([activate.call({ actor }), timeout]);
        assert.equal(actor.system.focus.value, 10);
        assert.equal(createdEffects.length, 1);
        assert.equal(state.toMessage.length, 1, 'a recuperação do Reagrupar rolou');
        assert.equal(actor.system.karma.value, 1, 'Reagrupar não gasta Karma');
    } finally {
        api.DialogV2.wait = originalWait;
        Roll.termFactory = null;
    }
});

test('M4: spendKarma concorrente com 1 Karma só debita uma vez', async () => {
    resetState();
    const actor = makeActor({ karma: 1 });
    const results = await Promise.all([actor.spendKarma(), actor.spendKarma()]);
    assert.deepEqual(results.map((r) => r.ok), [true, false]);
    assert.equal(actor.system.karma.value, 0);
    assert.equal(state.updates.length, 1);
});
