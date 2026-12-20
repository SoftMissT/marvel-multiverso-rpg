// Regressão A-12: Incendiado/Sangrando (Core Rulebook p. 37) só no GM ativo e só ao avançar o turno.
// v14.367: o hook público `combatTurnChange(combat, prior, current)` roda em todos os clientes depois
// do update (client/hooks.mjs:1194-1204, client/documents/combat.mjs:878-889); `Users#activeGM`
// escolhe um único GM (client/documents/collections/users.mjs:70).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { isTurnAdvance, onCombatTurnChange } = await import('../module/helpers/combat-turn.mjs');

const state = (round, turn, combatantId = `c${turn}`) => ({ round, turn, combatantId, tokenId: null });

test('isTurnAdvance: só avanço estrito de turno ou rodada com combate já iniciado', () => {
    assert.equal(isTurnAdvance(state(1, 0), state(1, 1)), true, 'próximo turno');
    assert.equal(isTurnAdvance(state(1, 3), state(2, 0)), true, 'próxima rodada');
    assert.equal(isTurnAdvance(state(1, 1), state(3, 2)), true, 'salto de rodadas');
    assert.equal(isTurnAdvance(state(1, 2), state(1, 1)), false, 'turno anterior');
    assert.equal(isTurnAdvance(state(2, 0), state(1, 3)), false, 'rodada anterior');
    assert.equal(isTurnAdvance(state(1, 1, 'a'), state(1, 1, 'b')), false, 'reordenação de iniciativa');
    assert.equal(isTurnAdvance(state(0, 0), state(1, 0)), false, 'início do combate');
    assert.equal(isTurnAdvance(state(1, 0, null), state(1, 1)), false, 'sem combatente anterior');
    assert.equal(isTurnAdvance(undefined, state(1, 1)), false);
    assert.equal(isTurnAdvance(state(1, 0), undefined), false);
});

function setup({ activeGM }) {
    const calls = [];
    const self = { id: 'me', isSelf: true };
    const other = { id: 'other', isSelf: false };
    globalThis.game = {
        users: { activeGM: activeGM === 'self' ? self : activeGM === 'other' ? other : null },
    };
    const actor = {
        async applyTurnEndConditions() {
            calls.push('tick');
        },
    };
    const combat = { combatants: new Map([['c0', { actor }], ['c1', { actor: {} }]]) };
    return { calls, combat };
}

test('onCombatTurnChange: o GM ativo aplica o tick do combatente cujo turno terminou, uma vez', async () => {
    const { calls, combat } = setup({ activeGM: 'self' });
    await onCombatTurnChange(combat, state(1, 0), state(1, 1));
    assert.deepEqual(calls, ['tick']);
});

test('onCombatTurnChange: outros clientes (inclusive GM/Assistente não designado) não aplicam', async () => {
    for (const activeGM of ['other', null]) {
        const { calls, combat } = setup({ activeGM });
        await onCombatTurnChange(combat, state(1, 0), state(1, 1));
        assert.deepEqual(calls, [], `activeGM=${activeGM}`);
    }
});

test('onCombatTurnChange: voltar turno ou rodada não aplica', async () => {
    const { calls, combat } = setup({ activeGM: 'self' });
    await onCombatTurnChange(combat, state(1, 0), state(0, 0));
    await onCombatTurnChange(combat, state(2, 0), state(1, 1));
    assert.deepEqual(calls, []);
});

test('o sistema registra o tick em combatTurnChange e não mais em updateCombat', () => {
    const entry = readFileSync(new URL('../module/marvel-multiverso-rpg.mjs', import.meta.url), 'utf8');
    assert.match(entry, /Hooks\.on\(\s*['"]combatTurnChange['"]\s*,\s*onCombatTurnChange\s*\)/);
    assert.doesNotMatch(entry, /Hooks\.on\(\s*['"]updateCombat['"]/);
});
