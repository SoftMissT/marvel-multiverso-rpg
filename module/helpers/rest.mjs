import { actorLockKey, escapeText, getMessageMode, runExclusive } from './roll-support.mjs';

/**
 * Temporary combat conditions cleared after a full night's sleep (>= 8h) or GM full restore.
 * Permanent/lethal states (`dead`, `shattered`) are intentionally preserved.
 */
export const FULL_SLEEP_CLEAR_STATUSES = Object.freeze([
    'unconscious',
    'demoralized',
    'bleeding',
    'ablaze',
    'stunned',
    'surprised',
    'frightened',
    'prone',
    'pinned',
    'grabbed',
]);

/**
 * Compute Health, Focus, and Karma recovery per Core Rulebook p. 36:
 * - Rest (Repouso): Rank per hour in Health and Focus.
 * - Sleep (Sono): 2 * Rank per hour in Health and Focus.
 * - Good night's sleep (Sleep >= 8h): Karma resets to standard value (karma.max, losing excess or refilling).
 * @param {object} actor
 * @param {object} [options]
 * @param {'rest'|'sleep'} [options.mode='sleep']
 * @param {number} [options.hours=8]
 * @returns {{
 *   mode: 'rest'|'sleep',
 *   hours: number,
 *   rank: number,
 *   ratePerHour: number,
 *   amount: number,
 *   karmaReset: boolean,
 *   health: {prev: number, next: number, max: number, gained: number},
 *   focus: {prev: number, next: number, max: number, gained: number},
 *   karma: {prev: number, next: number, max: number},
 * }}
 */
export function computeRestRecovery(actor, { mode = 'sleep', hours = 8 } = {}) {
    const sys = actor?.system ?? {};
    const restMode = mode === 'rest' ? 'rest' : 'sleep';
    const cleanHours = Math.max(1, Math.trunc(Number(hours) || 1));
    const rank = Math.max(1, Math.trunc(Number(sys.attributes?.rank?.value) || 1));
    const ratePerHour = restMode === 'sleep' ? rank * 2 : rank;
    const amount = ratePerHour * cleanHours;

    const prevHealth = Number(sys.health?.value) || 0;
    const maxHealth = Math.max(10, Number(sys.health?.max) || 0);
    const prevFocus = Number(sys.focus?.value) || 0;
    const maxFocus = Math.max(10, Number(sys.focus?.max) || 0);
    const prevKarma = Number(sys.karma?.value) || 0;
    const maxKarma = Math.max(0, Number(sys.karma?.max) || 0);

    const nextHealth = Math.min(maxHealth, prevHealth + amount);
    const nextFocus = Math.min(maxFocus, prevFocus + amount);
    const karmaReset = restMode === 'sleep' && cleanHours >= 8;
    const nextKarma = karmaReset ? maxKarma : prevKarma;

    return {
        mode: restMode,
        hours: cleanHours,
        rank,
        ratePerHour,
        amount,
        karmaReset,
        health: {
            prev: prevHealth,
            next: nextHealth,
            max: maxHealth,
            gained: Math.max(0, nextHealth - prevHealth),
        },
        focus: {
            prev: prevFocus,
            next: nextFocus,
            max: maxFocus,
            gained: Math.max(0, nextFocus - prevFocus),
        },
        karma: {
            prev: prevKarma,
            next: nextKarma,
            max: maxKarma,
        },
    };
}

/**
 * Execute Rest (Repouso) or Sleep (Sono) on an actor (Core Rulebook p. 36) under the actor lock.
 * @param {Actor} actor
 * @param {object} [options]
 * @param {'rest'|'sleep'} [options.mode='sleep']
 * @param {number} [options.hours=8]
 * @param {boolean} [options.postChat=true]
 */
export function performRest(actor, { mode = 'sleep', hours = 8, postChat = true } = {}) {
    return runExclusive(actorLockKey(actor), async () => {
        if (!actor) return { ok: false, reason: 'no-actor' };
        if (actor.statuses?.has?.('dead')) {
            ui?.notifications?.warn?.(
                game.i18n.format('MARVEL_MULTIVERSE.Rest.CannotRestDead', { actor: actor.name })
            );
            return { ok: false, reason: 'dead' };
        }

        const recovery = computeRestRecovery(actor, { mode, hours });
        const updateData = {
            'system.health.value': recovery.health.next,
            'system.focus.value': recovery.focus.next,
        };
        if (recovery.karmaReset) {
            updateData['system.karma.value'] = recovery.karma.next;
        }
        await actor.update(updateData);

        const clearedStatuses = [];
        const toClear = recovery.karmaReset ? FULL_SLEEP_CLEAR_STATUSES : ['bleeding'];
        for (const statusId of toClear) {
            if (statusId === 'bleeding' && !recovery.karmaReset && recovery.health.gained <= 0) continue;
            if (actor.statuses?.has?.(statusId)) {
                await actor.toggleStatusEffect?.(statusId, { active: false });
                clearedStatuses.push(statusId);
            }
        }

        const titleKey =
            recovery.mode === 'sleep'
                ? 'MARVEL_MULTIVERSE.Rest.SleepTitle'
                : 'MARVEL_MULTIVERSE.Rest.RestTitle';
        const title = game.i18n.format(titleKey, { hours: recovery.hours });
        const summary = game.i18n.format('MARVEL_MULTIVERSE.Rest.Summary', {
            actor: actor.name,
            health: `${recovery.health.next}/${recovery.health.max}`,
            focus: `${recovery.focus.next}/${recovery.focus.max}`,
            karma: `${recovery.karma.next}/${recovery.karma.max}`,
        });
        const deltaNote = game.i18n.format('MARVEL_MULTIVERSE.Rest.DeltaNote', {
            healthGained: recovery.health.gained,
            focusGained: recovery.focus.gained,
            amount: recovery.amount,
        });

        ui?.notifications?.info?.(`${title} — ${summary}`);

        if (postChat && typeof ChatMessage?.create === 'function') {
            const karmaHtml = recovery.karmaReset
                ? `<p><small>${escapeText(
                      game.i18n.format('MARVEL_MULTIVERSE.Rest.KarmaResetNote', {
                          prev: recovery.karma.prev,
                          next: recovery.karma.next,
                      })
                  )}</small></p>`
                : '';
            const clearedHtml = clearedStatuses.length
                ? `<p><small>${escapeText(
                      game.i18n.format('MARVEL_MULTIVERSE.Rest.ClearedConditions', {
                          count: clearedStatuses.length,
                      })
                  )}</small></p>`
                : '';
            const content = `
                <div class="marvel-multiverse chat-card mm-rest-card">
                    <strong>${escapeText(title)}</strong>
                    <p>${escapeText(summary)}</p>
                    <p><small>${escapeText(deltaNote)}</small></p>
                    ${karmaHtml}
                    ${clearedHtml}
                </div>
            `;
            const messageOptions = {};
            const messageMode = getMessageMode();
            if (messageMode) messageOptions.messageMode = messageMode;
            await ChatMessage.create(
                {
                    speaker: ChatMessage.getSpeaker?.({ actor }) ?? { actor: actor.id, alias: actor.name },
                    content,
                },
                messageOptions
            );
        }

        return { ok: true, recovery, clearedStatuses };
    });
}

/**
 * Instant 100% resource restore for GM NPC combat reset.
 * @param {Actor} actor
 */
export function performFullRestore(actor) {
    return runExclusive(actorLockKey(actor), async () => {
        if (!actor) return { ok: false, reason: 'no-actor' };
        const sys = actor.system ?? {};
        const maxHealth = Math.max(10, Number(sys.health?.max) || 0);
        const maxFocus = Math.max(10, Number(sys.focus?.max) || 0);
        const maxKarma = Math.max(0, Number(sys.karma?.max) || 0);
        await actor.update({
            'system.health.value': maxHealth,
            'system.focus.value': maxFocus,
            'system.karma.value': maxKarma,
        });
        const clearedStatuses = [];
        for (const statusId of FULL_SLEEP_CLEAR_STATUSES) {
            if (actor.statuses?.has?.(statusId)) {
                await actor.toggleStatusEffect?.(statusId, { active: false });
                clearedStatuses.push(statusId);
            }
        }
        const summary = game.i18n.format('MARVEL_MULTIVERSE.Rest.Summary', {
            actor: actor.name,
            health: `${maxHealth}/${maxHealth}`,
            focus: `${maxFocus}/${maxFocus}`,
            karma: `${maxKarma}/${maxKarma}`,
        });
        ui?.notifications?.info?.(summary);
        return { ok: true, clearedStatuses };
    });
}
