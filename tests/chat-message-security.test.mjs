// Regressão A-02 (XSS no chat) e A-11 (undoDamage com data-path arbitrário).
// v14.367: ChatMessage.title é StringField (common/documents/chat-message.mjs:52), sem sanitização.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const XSS = '<img src=x onerror=alert(1)>';
const XSS_ESCAPED = '&lt;img src=x onerror=alert(1)&gt;';

globalThis.Roll = class {
    constructor(_formula, _data, options = {}) {
        this.options = options;
    }
};
const created = [];
globalThis.ChatMessage = class {
    async renderHTML() {
        return this.html;
    }

    getFlag(scope, key) {
        return this.flags?.[scope]?.[key];
    }

    static getSpeaker() {
        return {};
    }

    static async create(data) {
        created.push(data);
        return data;
    }
};
class Die {}
class MarvelDie extends Die {}
class PoolTerm {}
class ParentheticalTerm {}
const baseFoundry = { dice: { terms: { Die, PoolTerm, ParentheticalTerm } } };
globalThis.foundry = { ...baseFoundry };
globalThis.Hooks = { callAll() {} };
globalThis.canvas = undefined;

class FakeElement {
    constructor(tagName) {
        this.tagName = tagName;
        this.classList = { add() {} };
        this.dataset = {};
        this.innerHTML = '';
        this.textContent = '';
    }

    setAttribute() {}

    replaceChildren() {}

    querySelectorAll() {
        return [];
    }

    addEventListener() {}
}
globalThis.document = { createElement: (tag) => new FakeElement(tag) };

const registry = new Map();
globalThis.fromUuid = async (uuid) => registry.get(uuid) ?? null;

function setGame(overrides = {}) {
    globalThis.game = {
        user: { isGM: true, targets: new Set() },
        scenes: new Map(),
        actors: new Map(),
        messages: new Map(),
        settings: { get: () => 'publicroll' },
        MarvelMultiverse: { dice: { MarvelDie } },
        i18n: { localize: (key) => key },
        ...overrides,
    };
}
setGame();

const { ChatMessageMarvel } = await import('../module/documents/chat-message.mjs');

function htmlStub() {
    const inserted = [];
    const html = {
        inserted,
        querySelector(selector) {
            if (selector === '.message-metadata') return { querySelector: () => null, appendChild() {} };
            if (selector === '.message-content') {
                return {
                    insertAdjacentElement: (_position, el) => inserted.push(el),
                    appendChild: (el) => inserted.push(el),
                };
            }
            return null;
        },
        querySelectorAll: () => [],
    };
    return html;
}

test('A-02: o título da mensagem é escapado no cabeçalho do card', async () => {
    setGame();
    globalThis.foundry = { ...baseFoundry };
    const html = htmlStub();
    const message = Object.assign(new ChatMessageMarvel(), {
        title: XSS,
        rolls: [],
        speaker: {},
        user: { name: 'Autor' },
        alias: 'Herói',
        isContentVisible: true,
        html,
        _enrichAttackTargets() {},
    });

    await message.renderHTML();

    const card = html.inserted[0];
    assert.ok(card, 'card inserido');
    assert.ok(!card.innerHTML.includes('<img'), 'sem tag injetada');
    assert.ok(card.innerHTML.includes(XSS_ESCAPED), 'título escapado');
});

test('A-02: nomes de alvo no resultado do ataque são escapados mesmo sem foundry.utils', () => {
    setGame();
    globalThis.foundry = { ...baseFoundry };
    const html = htmlStub();
    const message = Object.assign(new ChatMessageMarvel(), {
        rolls: [{ total: 12, isFantastic: false, dice: [] }],
        flags: {
            'marvel-multiverso-rpg': {
                targets: [{ name: XSS, img: 'icons/a.png', ac: 10, autoHit: false, uuid: 'Actor.x' }],
            },
        },
    });

    message._enrichAttackTargets(html);

    const list = html.inserted[0];
    assert.ok(!list.innerHTML.includes(`alt="${XSS}"`), 'alt sem HTML cru');
    assert.ok(list.innerHTML.includes(`<span class="title">${XSS_ESCAPED}</span>`));
});

test('A-02: delega a foundry.utils.escapeHTML quando disponível', () => {
    setGame();
    globalThis.foundry = { ...baseFoundry, utils: { escapeHTML: (v) => `ESC[${v}]` } };
    const html = htmlStub();
    const message = Object.assign(new ChatMessageMarvel(), {
        rolls: [{ total: 12, isFantastic: false, dice: [] }],
        flags: { 'marvel-multiverso-rpg': { targets: [{ name: 'Alvo', img: 'a.png', ac: 10, uuid: 'Actor.x' }] } },
    });

    message._enrichAttackTargets(html);

    assert.ok(html.inserted[0].innerHTML.includes('ESC[Alvo]'));
});

function damageScenario({ targets }) {
    created.length = 0;
    const chatMessage = {
        speaker: { actor: 'a1' },
        alias: 'Atacante',
        rolls: [{ terms: [{ rolls: [{}, { dice: [{ total: 4 }] }, {}] }] }],
        getFlag: () => null,
    };
    const actor = {
        name: '<b>Atacante</b>',
        system: {
            attributes: { rank: { value: 2 } },
            abilities: { mle: { value: 3, damageMultiplier: 2, label: '<i>Corpo</i>' } },
        },
        items: { get: () => null, some: () => false },
    };
    setGame({
        user: { isGM: true, targets: new Set(targets.map((t) => ({ actor: t }))) },
        actors: new Map([['a1', actor]]),
        messages: new Map([['m1', chatMessage]]),
    });
    globalThis.foundry = {
        ...baseFoundry,
        utils: { getProperty: (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj) },
    };
}

test('A-02: cartão de dano escapa nome do alvo, rótulo da habilidade e uuid', async () => {
    const target = {
        uuid: 'Actor.t1" onmouseover="alert(1)',
        name: XSS,
        isOwner: true,
        system: { healthDamageReduction: 0, health: { value: 30, max: 30 } },
        async update() {},
        async syncDamageStatuses() {},
    };
    damageScenario({ targets: [target] });

    await new ChatMessageMarvel()._handleDamageChatButton('m1', 'Atributo: Melee', false);

    const { content } = created[0];
    assert.ok(!content.includes('<img src=x'), 'nome do alvo sem HTML cru');
    assert.ok(content.includes(XSS_ESCAPED));
    assert.ok(!content.includes('<i>Corpo</i>'), 'rótulo sem HTML cru');
    assert.ok(content.includes('&lt;i&gt;Corpo&lt;/i&gt;'));
    assert.ok(!content.includes('" onmouseover="'), 'uuid não quebra o atributo');
    assert.match(content, /data-path="system\.health\.value"/);
});

test('A-02: cartão de dano sem alvos também escapa o rótulo da habilidade', async () => {
    damageScenario({ targets: [] });

    await new ChatMessageMarvel()._handleDamageChatButton('m1', 'Atributo: Melee', false);

    const { content } = created[0];
    assert.ok(!content.includes('<i>Corpo</i>'));
    assert.ok(content.includes('&lt;i&gt;Corpo&lt;/i&gt;'));
});

function makeTarget({ owners = [], documentName = 'Actor', isOwner = true } = {}) {
    return {
        documentName,
        isOwner,
        updates: [],
        system: { health: { max: 30 }, focus: { max: 30 } },
        async update(data) {
            this.updates.push(data);
        },
        async syncDamageStatuses() {},
        testUserPermission(user, permission) {
            return permission === 'OWNER' && Boolean(user?.isGM || owners.includes(user?.id));
        },
    };
}

async function clickUndo({ dataset, author = { id: 'u-owner', isGM: false }, isGM = true }) {
    setGame({ user: { isGM, targets: new Set() } });
    const message = Object.assign(new ChatMessageMarvel(), { author });
    const btn = { dataset, disabled: false, textContent: '' };
    await message._onClickUndoDamageButton({
        preventDefault() {},
        stopPropagation() {},
        currentTarget: btn,
    });
    return btn;
}

test('A-11: undo recusa data-path fora da allowlist', async () => {
    const target = makeTarget({ owners: ['u-owner'] });
    registry.set('Actor.t1', target);

    for (const path of ['ownership.u-player', 'system.attributes.rank.value', 'name', 'system.health.max']) {
        await clickUndo({ dataset: { uuid: 'Actor.t1', path, prev: '3' } });
    }

    assert.deepEqual(target.updates, []);
});

test('A-11: undo aceita Saúde e Foco quando o autor da mensagem é dono do alvo', async () => {
    const target = makeTarget({ owners: ['u-owner'] });
    registry.set('Actor.t2', target);

    const btn = await clickUndo({ dataset: { uuid: 'Actor.t2', path: 'system.health.value', prev: '12' } });
    await clickUndo({ dataset: { uuid: 'Actor.t2', path: 'system.focus.value', prev: '-5' } });

    assert.deepEqual(target.updates, [{ 'system.health.value': 12 }, { 'system.focus.value': -5 }]);
    assert.equal(btn.disabled, true);
});

test('A-11: undo recusa botão forjado por quem não é dono do alvo', async () => {
    const target = makeTarget({ owners: ['u-owner'] });
    registry.set('Actor.t3', target);

    await clickUndo({
        dataset: { uuid: 'Actor.t3', path: 'system.health.value', prev: '999' },
        author: { id: 'u-player', isGM: false },
    });
    assert.deepEqual(target.updates, []);

    await clickUndo({
        dataset: { uuid: 'Actor.t3', path: 'system.health.value', prev: '20' },
        author: { id: 'u-gm', isGM: true },
    });
    assert.deepEqual(target.updates, [{ 'system.health.value': 20 }]);
});

test('A-11: undo recusa valor não inteiro, documento que não é Actor e usuário sem permissão', async () => {
    const target = makeTarget({ owners: ['u-owner'] });
    registry.set('Actor.t4', target);
    for (const prev of ['abc', '7.5', '', 'Infinity']) {
        await clickUndo({ dataset: { uuid: 'Actor.t4', path: 'system.health.value', prev } });
    }
    assert.deepEqual(target.updates, []);

    const item = makeTarget({ owners: ['u-owner'], documentName: 'Item' });
    registry.set('Item.i1', item);
    await clickUndo({ dataset: { uuid: 'Item.i1', path: 'system.health.value', prev: '3' } });
    assert.deepEqual(item.updates, []);

    const foreign = makeTarget({ owners: ['u-owner'], isOwner: false });
    registry.set('Actor.t5', foreign);
    await clickUndo({ dataset: { uuid: 'Actor.t5', path: 'system.health.value', prev: '3' }, isGM: false });
    assert.deepEqual(foreign.updates, []);
});

test('A-11: uuid de Token resolve para o Actor sintético', async () => {
    const actor = makeTarget({ owners: ['u-owner'] });
    registry.set('Scene.s.Token.k', { documentName: 'Token', actor });

    await clickUndo({ dataset: { uuid: 'Scene.s.Token.k', path: 'system.health.value', prev: '8' } });

    assert.deepEqual(actor.updates, [{ 'system.health.value': 8 }]);
});
