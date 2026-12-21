/**
 * Shared pieces of the d616 roll pipeline used by Item#roll, the actor sheet and recovery checks.
 */

const EDGE_MODE = Object.freeze({ NORMAL: 0, EDGE: 1, TROUBLE: -1 });

/**
 * Current chat visibility mode. v14 replaced the `core.rollMode` client setting with
 * `core.messageMode` (client/game.mjs:1233-1259); its value is a key of CONFIG.ChatMessage.modes.
 * @returns {string|undefined}
 */
export function getMessageMode() {
    try {
        return game.settings.get('core', 'messageMode') || undefined;
    } catch {
        return undefined;
    }
}

/**
 * Net Edge/Trouble of a roll (Core Rulebook p. 15, "Mixing Things Up": they cancel one for one).
 * @param {{edgeMode?: number, edgeLevel?: number}} condInfo
 * @returns {{edgeMode: number, level: number}}
 */
export function netEdge(condInfo = {}) {
    const edgeMode = Math.sign(Number(condInfo.edgeMode) || 0);
    if (!edgeMode) return { edgeMode: EDGE_MODE.NORMAL, level: 0 };
    const level = Math.max(1, Math.trunc(Number(condInfo.edgeLevel) || 1));
    return { edgeMode, level };
}

/**
 * Roll options for a d616 roll from the condition analysis. Trouble is applied automatically when the
 * roll is evaluated (deterministic: always the best die, p. 15). Edge is a player choice, so it is
 * only recorded and offered by the Edge buttons of the chat card.
 * @param {{edgeMode?: number, edgeLevel?: number}} condInfo
 * @returns {{edgeMode?: number, autoTrouble?: number, edgeAvailable?: number}}
 */
export function buildD616RollOptions(condInfo = {}) {
    const { edgeMode, level } = netEdge(condInfo);
    if (edgeMode === EDGE_MODE.TROUBLE) return { edgeMode, autoTrouble: level };
    if (edgeMode === EDGE_MODE.EDGE) return { edgeMode, edgeAvailable: level, autoEdge: level };
    return {};
}

/**
 * Append the condition notes (reasons, net result and reminders) to a roll flavor.
 * Call after the roll is evaluated so the automatic Trouble outcome is known.
 * @param {string} label
 * @param {object} condInfo    Result of Actor#getRollConditionInfo
 * @param {object} [context]
 * @param {string} [context.actorName]
 * @param {Roll} [context.roll]
 * @returns {string}
 */
export function appendConditionNotes(label, condInfo = {}, { actorName = '', roll } = {}) {
    const i18n = game.i18n;
    const join = (list) => list.join(', ');
    let out = label;
    const edgeReasons = condInfo.edgeReasons ?? [];
    const troubleReasons = condInfo.troubleReasons ?? [];
    if (edgeReasons.length) {
        out += `<br/><em>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Edge', { status: join(edgeReasons) })}</em>`;
    }
    if (troubleReasons.length) {
        out += `<br/><em>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Trouble', { status: join(troubleReasons) })}</em>`;
    }

    const { edgeMode, level } = netEdge(condInfo);
    if (edgeMode === EDGE_MODE.EDGE) {
        const applied = roll?.options?.edgeApplied ?? 0;
        if (applied > 0) {
            out += `<br/><strong>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.EdgeApplied', { count: applied })}</strong>`;
        } else {
            out += `<br/><strong>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.EdgeAvailable', { count: level })}</strong>`;
        }
    } else if (edgeMode === EDGE_MODE.TROUBLE) {
        if (roll?.options?.troubleIgnored) {
            out += `<br/><strong>${i18n.localize('MARVEL_MULTIVERSE.StatusEffectNote.UltimateIgnoresTrouble')}</strong>`;
        }
        const applied = roll?.options?.troubleApplied ?? (roll ? 0 : level);
        if (applied > 0) {
            out += `<br/><strong>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.TroubleApplied', { count: applied })}</strong>`;
        }
    } else if (edgeReasons.length && troubleReasons.length) {
        out += `<br/><em>${i18n.localize('MARVEL_MULTIVERSE.StatusEffectNote.Cancelled')}</em>`;
    }

    if (condInfo.reminders?.length) {
        out += `<br/><em>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Reminder', { status: join(condInfo.reminders) })}</em>`;
    }
    if (condInfo.incapacitated?.length) {
        out += `<br/><strong>${i18n.format('MARVEL_MULTIVERSE.StatusEffectNote.Incapacitated', { actor: actorName, status: join(condInfo.incapacitated) })}</strong>`;
    }
    return out;
}

/* -------------------------------------------- */
/*  Concurrency                                 */
/* -------------------------------------------- */

const EXCLUSIVE_QUEUES = new Map();

/**
 * Run `task` after every task previously queued under the same key has settled (a FIFO mutex kept in
 * memory, per client). The lock is taken synchronously, before the first await, so two clicks in the
 * same tick are serialized. It is not re-entrant: a task must never queue another task on its own key.
 * @template T
 * @param {string} key
 * @param {() => Promise<T>|T} task
 * @returns {Promise<T>}
 */
export function runExclusive(key, task) {
    const previous = EXCLUSIVE_QUEUES.get(key) ?? Promise.resolve();
    const run = previous.then(() => task());
    const tail = run.catch(() => {});
    EXCLUSIVE_QUEUES.set(key, tail);
    tail.then(() => {
        if (EXCLUSIVE_QUEUES.get(key) === tail) EXCLUSIVE_QUEUES.delete(key);
    });
    return run;
}

/**
 * Key of the per-actor resource lock (Focus, Karma and recovery checks share it).
 * @param {Actor} actor
 * @returns {string}
 */
export function actorLockKey(actor) {
    return `actor:${actor?.uuid ?? actor?.id ?? ''}`;
}

/**
 * Spend `cost` from a numeric actor resource, re-reading the current value right before the update and
 * refusing when less than `minRemaining` would be left. Does not take the actor lock: call it only from
 * inside `runExclusive(actorLockKey(actor), …)`. v14 applies the change to the local document before
 * `update` resolves (client/data/client-backend.mjs:196-199, 323-336), so the next queued task sees it.
 * @param {Actor} actor
 * @param {string} path            e.g. "system.focus.value"
 * @param {number} cost
 * @param {object} [options]
 * @param {number} [options.minRemaining=0]
 * @returns {Promise<{ok: boolean, previous: number, remaining: number}>}
 */
export async function commitResourceSpend(actor, path, cost, { minRemaining = 0 } = {}) {
    const previous = Number(foundry.utils.getProperty(actor, path)) || 0;
    const amount = Math.max(0, Number(cost) || 0);
    const remaining = previous - amount;
    if (remaining < minRemaining) return { ok: false, previous, remaining: previous };
    if (amount > 0) await actor.update({ [path]: remaining });
    return { ok: true, previous, remaining };
}

/**
 * Escape user-controlled text for HTML (delegates to foundry.utils.escapeHTML in v14).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeText(value) {
    const text = String(value ?? '');
    const coreEscape = globalThis.foundry?.utils?.escapeHTML;
    if (typeof coreEscape === 'function') return coreEscape(text);
    return text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
