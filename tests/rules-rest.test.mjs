// Testes do Sistema de Descanso — Livro Básico p. 36 (Repouso, Sono, reset de Karma e Restaurar NPC).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeRestRecovery, performFullRestore, performRest } from '../module/helpers/rest.mjs';

function makeActor({
    rank = 3,
    health = 30,
    healthMax = 120,
    focus = 20,
    focusMax = 90,
    karma = 1,
    karmaMax = 3,
    statuses = [],
} = {}) {
    const statusSet = new Set(statuses);
    const updates = [];
    return {
        id: 'actor-rest-1',
        uuid: 'Actor.actor-rest-1',
        name: 'Sentinela',
        system: {
            attributes: { rank: { value: rank } },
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

test('Repouso (p. 36): recupera Ranque por hora em Saúde e Foco, sem alterar Karma', () => {
    const actor = makeActor({ rank: 3, health: 30, healthMax: 120, focus: 85, focusMax: 90, karma: 1, karmaMax: 3 });
    const rec = computeRestRecovery(actor, { mode: 'rest', hours: 2 });
    assert.equal(rec.ratePerHour, 3);
    assert.equal(rec.amount, 6);
    assert.equal(rec.health.next, 36);
    assert.equal(rec.focus.next, 90); // limitado ao máximo
    assert.equal(rec.karmaReset, false);
    assert.equal(rec.karma.next, 1);
});

test('Sono de 8h (p. 36): recupera 2 × Ranque por hora (+48 no Ranque 3) sem encher tudo automaticamente', async () => {
    const { messages } = installGlobals();
    const actor = makeActor({ rank: 3, health: 30, healthMax: 120, focus: 20, focusMax: 90, karma: 1, karmaMax: 3, statuses: ['bleeding', 'unconscious', 'shattered'] });
    const res = await performRest(actor, { mode: 'sleep', hours: 8 });
    assert.equal(res.ok, true);
    assert.equal(actor.system.health.value, 78); // 30 + 48
    assert.equal(actor.system.focus.value, 68); // 20 + 48
    assert.equal(actor.system.karma.value, 3); // retornou ao padrão (Ranque 3)
    assert.equal(actor.statuses.has('bleeding'), false);
    assert.equal(actor.statuses.has('unconscious'), false);
    assert.equal(actor.statuses.has('shattered'), true);
    assert.equal(messages.length, 1);
});

test('Karma após boa noite de sono (p. 36): perde excedente (6 → 4) e repõe se abaixo (1 → 4)', async () => {
    installGlobals();
    const highKarma = makeActor({ rank: 4, karma: 6, karmaMax: 4 });
    await performRest(highKarma, { mode: 'sleep', hours: 8 });
    assert.equal(highKarma.system.karma.value, 4);

    const lowKarma = makeActor({ rank: 4, karma: 1, karmaMax: 4 });
    await performRest(lowKarma, { mode: 'sleep', hours: 8 });
    assert.equal(lowKarma.system.karma.value, 4);

    // Menos de 8h de sono não altera Karma
    const nap = makeActor({ rank: 4, karma: 6, karmaMax: 4 });
    await performRest(nap, { mode: 'sleep', hours: 4 });
    assert.equal(nap.system.karma.value, 6);
});

test('performRest recusa descanso quando Morto/Destruído; performFullRestore restaura NPC', async () => {
    const { notices } = installGlobals();
    const deadActor = makeActor({ health: -60, healthMax: 60, statuses: ['dead'] });
    const res = await performRest(deadActor, { mode: 'sleep', hours: 8 });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'dead');
    assert.equal(notices[0]?.type, 'warn');

    const npc = makeActor({ health: 5, healthMax: 60, focus: 0, focusMax: 30, karma: 0, karmaMax: 2, statuses: ['stunned'] });
    await performFullRestore(npc);
    assert.equal(npc.system.health.value, 60);
    assert.equal(npc.system.focus.value, 30);
    assert.equal(npc.system.karma.value, 2);
    assert.equal(npc.statuses.has('stunned'), false);
});
