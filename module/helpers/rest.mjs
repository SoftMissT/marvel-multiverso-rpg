import { actorLockKey, escapeText, getMessageMode, runExclusive } from './roll-support.mjs';

/**
 * Combat/recovery conditions cleared by a Full Rest (Core Rulebook p. 36-37).
 * Permanent/lethal states (`dead`, `shattered`) are intentionally NOT auto-cleared by a normal rest.
 */
export const FULL_REST_CLEAR_STATUSES = Object.freeze([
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
 * Compute new resource values for a Short Rest (5 min, p. 36) or Full Rest (complete recovery).
 * @param {object} actor
 * @param {'short'|'full'} [mode='full']
 * @returns {{
 *   mode: 'short'|'full',
 *   health: {prev: number, next: number, max: number, gained: number},
 *   focus: {prev: number, next: number, max: number, gained: number},
 *   karma: {prev: number, next: number, max: number, gained: number},
 * }}
 */
export function computeRestRecovery(actor, mode = 'full') {
    const sys = actor?.system ?? {};
    const rank = Math.max(1, Math.trunc(Number(sys.attributes?.rank?.value) || 1));
    const res = Math.max(1, Math.trunc(Number(sys.abilities?.res?.value) || 0));
    const vig = Math.max(1, Math.trunc(Number(sys.abilities?.vig?.value) || 0));

    const prevHealth = Number(sys.health?.value) || 0;
    const maxHealth = Math.max(10, Number(sys.health?.max) || 0);
    const prevFocus = Number(sys.focus?.value) || 0;
    const maxFocus = Math.max(10, Number(sys.focus?.max) || 0);
    const prevKarma = Number(sys.karma?.value) || 0;
    const maxKarma = Math.max(0, Number(sys.karma?.max) || 0);

    if (mode === 'short') {
        const nextHealth = Math.min(maxHealth, prevHealth + res * rank);
        const nextFocus = Math.min(maxFocus, prevFocus + vig * rank);
        return {
            mode: 'short',
            health: { prev: prevHealth, next: nextHealth, max: maxHealth, gained: Math.max(0, nextHealth - prevHealth) },
            focus: { prev: prevFocus, next: nextFocus, max: maxFocus, gained: Math.max(0, nextFocus - prevFocus) },
            karma: { prev: prevKarma, next: prevKarma, max: maxKarma, gained: 0 },
        };
    }

    return {
        mode: 'full',
        health: { prev: prevHealth, next: maxHealth, max: maxHealth, gained: Math.max(0, maxHealth - prevHealth) },
        focus: { prev: prevFocus, next: maxFocus, max: maxFocus, gained: Math.max(0, maxFocus - prevFocus) },
        karma: { prev: prevKarma, next: maxKarma, max: maxKarma, gained: Math.max(0, maxKarma - prevKarma) },
    };
}

/**
 * Execute a Short Rest or Full Rest on an actor under the actor mutex lock:
 * updates Health/Focus/(Karma), clears eligible combat conditions, notifies the user and posts to chat.
 * @param {Actor} actor
 * @param {'short'|'full'} [mode='full']
 * @param {object} [options]
 * @param {boolean} [options.postChat=true]
 * @returns {Promise<{ok: boolean, reason?: string, recovery?: object, clearedStatuses?: string[]}>}
 */
export function performRest(actor, mode = 'full', { postChat = true } = {}) {
    return runExclusive(actorLockKey(actor), async () => {
        if (!actor) return { ok: false, reason: 'no-actor' };
        if (actor.statuses?.has?.('dead')) {
            ui?.notifications?.warn?.(
                game.i18n.format('MARVEL_MULTIVERSE.Rest.CannotRestDead', { actor: actor.name })
            );
            return { ok: false, reason: 'dead' };
        }

        const recovery = computeRestRecovery(actor, mode);
        const updateData = {
            'system.health.value': recovery.health.next,
            'system.focus.value': recovery.focus.next,
        };
        if (mode === 'full') {
            updateData['system.karma.value'] = recovery.karma.next;
        }
        await actor.update(updateData);

        const clearedStatuses = [];
        const toClear = mode === 'full' ? FULL_REST_CLEAR_STATUSES : ['bleeding'];
        for (const statusId of toClear) {
            if (statusId === 'bleeding' && mode === 'short' && recovery.health.gained <= 0) continue;
            if (actor.statuses?.has?.(statusId)) {
                await actor.toggleStatusEffect?.(statusId, { active: false });
                clearedStatuses.push(statusId);
            }
        }

        const titleKey =
            mode === 'short' ? 'MARVEL_MULTIVERSE.Rest.ShortTitle' : 'MARVEL_MULTIVERSE.Rest.FullTitle';
        const title = game.i18n.localize(titleKey);
        const summary = game.i18n.format('MARVEL_MULTIVERSE.Rest.Summary', {
            actor: actor.name,
            health: `${recovery.health.next}/${recovery.health.max}`,
            focus: `${recovery.focus.next}/${recovery.focus.max}`,
            karma: `${recovery.karma.next}/${recovery.karma.max}`,
        });

        ui?.notifications?.info?.(`${title} — ${summary}`);

        if (postChat && typeof ChatMessage?.create === 'function') {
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
