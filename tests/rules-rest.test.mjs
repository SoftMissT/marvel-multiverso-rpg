// Testes do Descanso Curto (5 min) e Descanso Completo (Core Rulebook p. 36-37).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeRestRecovery, performRest } from '../module/helpers/rest.mjs';

function makeActor({
    rank = 3,
    res = 2,
    vig = 3,
    health = 20,
    healthMax = 60,
    focus = 10,
    focusMax = 90,
    karma = 1,
    karmaMax = 3,
    statuses = [],
} = {}) {
    const statusSet = new Set(statuses);
    const updates = [];
    const actor = {
        id: 'actor-rest-1',
        uuid: 'Actor.actor-rest-1',
        name: 'Sentinela',
        system: {
            attributes: { rank: { value: rank } },
            abilities: { res: { value: res }, vig: { value: vig } },
            health: { value: health, max: healthMax },
            focus: { value: focus, max: focusMax },
            karma: { value: karma, max: karmaMax },
        },
        statuses: statusSet,
        async update(data) {
            updates.push(data);
            if ('system.health.value' in data) this.system.health.value = data['system.health.value'];
            if ('system.focus.value' in data) this.system.focus.value = data['system.focus.value'];
            if ('system.karma.value' in data) this.system.karma.value = data['system.karma.value'];
        },
        async toggleStatusEffect(id, { active }) {
            if (active) statusSet.add(id);
            else statusSet.delete(id);
        },
        _updates: updates,
    };
    return actor;
}

function installGlobals() {
    const messages = [];
    const notices = [];
    globalThis.game = {
        i18n: {
            localize: (k) => k,
            format: (k, d) => `${k}:${JSON.stringify(d)}`,
        },
        settings: { get: () => 'public' },
    };
    globalThis.ui = {
        notifications: {
            info: (m) => notices.push({ type: 'info', m }),
            warn: (m) => notices.push({ type: 'warn', m }),
        },
    };
    globalThis.ChatMessage = {
        getSpeaker: ({ actor }) => ({ actor: actor.id, alias: actor.name }),
        create: async (data, opts) => {
            messages.push({ data, opts });
        },
    };
    return { messages, notices };
}

test('computeRestRecovery: Descanso Curto soma Res*Ranque e Vig*Ranque sem ultrapassar o máximo', () => {
    const actor = makeActor({ rank: 3, res: 2, vig: 3, health: 20, healthMax: 60, focus: 85, focusMax: 90, karma: 1, karmaMax: 3 });
    const rec = computeRestRecovery(actor, 'short');
    assert.equal(rec.health.next, 26); // 20 + 2*3
    assert.equal(rec.health.gained, 6);
    assert.equal(rec.focus.next, 90); // 85 + 3*3 clamped to 90
    assert.equal(rec.karma.next, 1); // short rest does not refill Karma
});

test('performRest: Descanso Curto estanca sangramento e posta resumo no chat', async () => {
    const { messages, notices } = installGlobals();
    const actor = makeActor({ health: 20, healthMax: 60, statuses: ['bleeding', 'stunned'] });
    const res = await performRest(actor, 'short');
    assert.equal(res.ok, true);
    assert.equal(actor.system.health.value, 26);
    assert.equal(actor.statuses.has('bleeding'), false);
    assert.equal(actor.statuses.has('stunned'), true);
    assert.equal(messages.length, 1);
    assert.equal(notices.length, 1);
});

test('performRest: Descanso Completo restaura Saúde, Foco, Karma e limpa condições de combate', async () => {
    const { messages } = installGlobals();
    const actor = makeActor({
        health: 5,
        healthMax: 60,
        focus: 0,
        focusMax: 90,
        karma: 0,
        karmaMax: 3,
        statuses: ['unconscious', 'demoralized', 'bleeding', 'ablaze', 'shattered'],
    });
    const res = await performRest(actor, 'full');
    assert.equal(res.ok, true);
    assert.equal(actor.system.health.value, 60);
    assert.equal(actor.system.focus.value, 90);
    assert.equal(actor.system.karma.value, 3);
    assert.equal(actor.statuses.has('unconscious'), false);
    assert.equal(actor.statuses.has('demoralized'), false);
    assert.equal(actor.statuses.has('bleeding'), false);
    assert.equal(actor.statuses.has('ablaze'), false);
    assert.equal(actor.statuses.has('shattered'), true); // permanent condition preserved
    assert.equal(messages.length, 1);
});

test('performRest: recusa descanso quando o ator está Morto/Destruído', async () => {
    const { notices } = installGlobals();
    const actor = makeActor({ health: -60, healthMax: 60, statuses: ['dead'] });
    const res = await performRest(actor, 'full');
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'dead');
    assert.equal(actor._updates.length, 0);
    assert.equal(notices[0]?.type, 'warn');
});
