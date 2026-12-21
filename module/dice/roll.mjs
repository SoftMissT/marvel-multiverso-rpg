import { appendConditionNotes } from '../helpers/roll-support.mjs';
import {
    getMarvelFantasticFace,
    getUltimateUniverse,
    parseUltimateUniverse,
} from '../helpers/settings.mjs';

/** Maximum number of Edge rerolls and maximum number of Trouble rerolls allowed per roll. */
export const MAX_REROLLS_PER_MODE = 3;

/**
 * Count how many rerolls of `mode` ("edge" or "trouble") have already been applied to `roll`.
 * @param {Roll} roll
 * @param {'edge'|'trouble'} mode
 * @returns {number}
 */
export function getD616RerollCount(roll, mode) {
    const log = roll?.options?.rerollLog;
    if (!Array.isArray(log)) return 0;
    return log.filter((entry) => entry?.mode === mode).length;
}

/* -------------------------------------------- */
/*  d616 helpers (Core Rulebook p. 12–15)        */
/* -------------------------------------------- */

/**
 * Is this dice term the Marvel die? In v14 `Die#denomination` returns `d${faces}`
 * (client/dice/terms/die.mjs:51), so a MarvelDie reports "d6": identify it by its class DENOMINATION.
 * @param {object} die
 * @returns {boolean}
 */
export function isMarvelDie(die) {
    return die?.constructor?.DENOMINATION === 'm';
}

/**
 * Rank of a die face for Edge/Trouble comparisons. p. 15: "An M is always considered to be the best
 * die number", so the Marvel face (middle digit of `ultimateUniverse`, default 1) ranks above a 6.
 * @param {number} result
 * @param {boolean} marvel
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {number}
 */
export function d616FaceRank(result, marvel, universe) {
    if (marvel && result === getMarvelFantasticFace(universe)) return 7;
    return Number(result) || 0;
}

/**
 * Should the new result replace the kept one? Edge keeps the better number, Trouble the worse (p. 15).
 * Ties keep the result already in place.
 * @param {'edge'|'trouble'} mode
 * @param {number} oldRank
 * @param {number} newRank
 * @returns {boolean}
 */
export function keepNewResult(mode, oldRank, newRank) {
    return mode === 'edge' ? newRank > oldRank : newRank < oldRank;
}

/**
 * Index of the die a Trouble must reroll: the best die, with M as the best (p. 15).
 * When several dice tie for best, the preferred index is kept if it is one of them.
 * @param {{rank: number}[]} faces
 * @param {number} [preferred]
 * @returns {number}
 */
export function pickTroubleIndex(faces, preferred) {
    const best = Math.max(...faces.map((f) => f.rank));
    const candidates = faces.flatMap((f, i) => (f.rank === best ? [i] : []));
    return candidates.includes(preferred) ? preferred : candidates[0];
}

/**
 * Index of the die an automatic Edge rerolls: the worst die (lowest rank, with M as best).
 * When several dice tie for worst, prefers `preferred`, then a die not yet matching the GM's
 * configured Ultimate Universe digit, then the Marvel die (which can still upgrade to M).
 * @param {{result?: number, rank: number}[]} faces
 * @param {number} [preferred]
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {number}
 */
export function pickEdgeIndex(faces, preferred, universe) {
    const worst = Math.min(...faces.map((f) => f.rank));
    const candidates = faces.flatMap((f, i) => (f.rank === worst ? [i] : []));
    if (candidates.includes(preferred)) return preferred;
    if (candidates.length > 1) {
        const { digits } =
            universe && typeof universe === 'object' && Array.isArray(universe.digits)
                ? universe
                : universe !== undefined
                  ? parseUltimateUniverse(universe)
                  : getUltimateUniverse();
        const nonUltimate = candidates.filter((i) => faces[i]?.result !== digits[i]);
        const pool = nonUltimate.length > 0 ? nonUltimate : candidates;
        if (pool.includes(1)) return 1;
        return pool[0];
    }
    return candidates[0];
}

/**
 * Ultimate Fantastic roll: matches the GM's configured universe number (default 6-M-6 / "616", p. 14).
 * Succeeds automatically and ignores any Trouble.
 * @param {{result?: number, rank: number}[]|null} faces
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {boolean}
 */
export function isUltimateFantastic(faces, universe) {
    if (!faces || faces.length !== 3) return false;
    const { digits } =
        universe && typeof universe === 'object' && Array.isArray(universe.digits)
            ? universe
            : universe !== undefined
              ? parseUltimateUniverse(universe)
              : getUltimateUniverse();
    const faceValue = (f, idx) => {
        if (typeof f?.result === 'number') return f.result;
        return idx === 1 && f?.rank === 7 ? digits[1] : f?.rank;
    };
    return (
        faceValue(faces[0], 0) === digits[0] &&
        faceValue(faces[1], 1) === digits[1] &&
        faceValue(faces[2], 2) === digits[2]
    );
}

/**
 * Fantastic Failure (Botch): outer dice show 1 and Marvel die shows M (1 - M - 1).
 * Never collides if the GM intentionally configured that exact combination as the Ultimate Universe.
 * @param {{result?: number, rank: number}[]|null} faces
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {boolean}
 */
export function isFantasticFailure(faces, universe) {
    if (!faces || faces.length !== 3) return false;
    if (isUltimateFantastic(faces, universe)) return false;
    const mFace = getMarvelFantasticFace(universe);
    const faceValue = (f, idx) => {
        if (typeof f?.result === 'number') return f.result;
        return idx === 1 && f?.rank === 7 ? mFace : f?.rank;
    };
    return (
        faceValue(faces[0], 0) === 1 &&
        faceValue(faces[1], 1) === mFace &&
        faceValue(faces[2], 2) === 1
    );
}

/**
 * Classify a d616 roll outcome for chat banners: 'ultimate' | 'botch' | 'fantastic' | null.
 * @param {Roll} roll
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {'ultimate'|'botch'|'fantastic'|null}
 */
export function getD616Outcome(roll, universe) {
    if (!roll) return null;
    const faces = getD616Faces(roll, universe);
    if (faces) {
        if (!roll.options?.ultimateSuppressed && isUltimateFantastic(faces, universe)) return 'ultimate';
        if (isFantasticFailure(faces, universe)) return 'botch';
    }
    if (isRollFantastic(roll, universe)) return 'fantastic';
    return null;
}

/**
 * The d616 PoolTerm (`{1d6,1dm,1d6}`) of a roll, directly or inside a ParentheticalTerm.
 * @param {Roll} roll
 * @returns {foundry.dice.terms.PoolTerm|null}
 */
export function getD616Pool(roll) {
    const { PoolTerm, ParentheticalTerm } = foundry.dice.terms;
    let pool = roll?.terms?.[0];
    if (ParentheticalTerm && pool instanceof ParentheticalTerm) pool = pool.roll?.terms?.[0];
    if (!PoolTerm || !(pool instanceof PoolTerm) || pool.rolls?.length !== 3) return null;
    if (!isMarvelDie(pool.rolls[1]?.terms?.[0])) return null;
    return pool;
}

/**
 * The kept face of each die of an evaluated d616 roll, in order (left d6, Marvel die, right d6).
 * @param {Roll} roll
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {{result: number, marvel: boolean, rank: number}[]|null}
 */
export function getD616Faces(roll, universe) {
    const pool = getD616Pool(roll);
    if (!pool) return null;
    const faces = pool.rolls.map((inner) => {
        const die = inner.terms?.[0];
        const kept = die?.results?.find((r) => r.active);
        if (!kept) return null;
        const marvel = isMarvelDie(die);
        return { result: kept.result, marvel, rank: d616FaceRank(kept.result, marvel, universe) };
    });
    return faces.every(Boolean) ? faces : null;
}

/**
 * Sum of the three kept d616 dice (M counts as 6), without ability or other modifiers.
 * @param {Roll} roll
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {number}
 */
export function getD616DiceTotal(roll, universe) {
    const faces = getD616Faces(roll, universe);
    if (!faces) return 0;
    return faces.reduce((sum, f) => sum + (f.rank === 7 ? 6 : f.result), 0);
}

/**
 * Whether the kept Marvel die of a roll shows the universe's M face (Fantastic), falling back to `isFantastic`.
 * @param {Roll} roll
 * @param {string|{code: string, digits: [number, number, number]}} [universe]
 * @returns {boolean}
 */
export function isRollFantastic(roll, universe) {
    if (!roll) return false;
    if (universe === undefined && typeof roll.isFantastic === 'boolean') return roll.isFantastic;
    if (roll.options?.forceFantastic) return true;
    const mFace = getMarvelFantasticFace(universe);
    return Boolean(
        roll.dice?.some((d) => isMarvelDie(d) && d.results?.some((r) => r.active && r.result === mFace))
    );
}

function setKept(result, kept) {
    result.active = kept;
    if (kept) delete result.discarded;
    else result.discarded = true;
}

/**
 * Recompute the inner totals, the pool results, the formula and the total after a reroll.
 * @param {Roll} roll
 * @param {foundry.dice.terms.PoolTerm} pool
 * @param {number[]} indices
 */
function refreshD616Totals(roll, pool, indices) {
    for (const index of indices) {
        const inner = pool.rolls[index];
        inner._total = inner._evaluateTotal();
        inner.resetFormula?.(); // v14 Roll#resetFormula (client/dice/roll.mjs:486)
        if (pool.results?.[index]) pool.results[index].result = inner.total;
        const innerFormula = inner.formula;
        if (Array.isArray(pool.terms) && typeof innerFormula === 'string') pool.terms[index] = innerFormula;
    }
    const first = roll.terms[0];
    if (first !== pool && first?.roll) {
        first.roll._total = first.roll._evaluateTotal();
        if (typeof first.roll.formula === 'string') first.term = first.roll.formula;
    }
    roll._total = roll._evaluateTotal();
    if (typeof roll.constructor.getFormula === 'function') {
        roll._formula = roll.constructor.getFormula(roll.terms);
    }
}

/**
 * Roll one fresh die of the same kind as `die`.
 * @param {foundry.dice.terms.DiceTerm} die
 * @returns {Promise<object>} The new result.
 */
async function rollFreshResult(die) {
    const fresh = new die.constructor({ number: 1, faces: die.faces });
    await fresh.evaluate();
    return fresh.results[0];
}

/**
 * Reroll one die of an evaluated d616 roll and keep the better (Edge) or worse (Trouble) number,
 * with M as the best number (Core Rulebook p. 15). On an Edge reroll, completing the GM's
 * configured Ultimate Fantastic universe sequence always replaces the die even if the digit is
 * numerically lower; on a Trouble reroll, landing on the configured sequence never grants
 * Ultimate Fantastic (`roll.options.ultimateSuppressed = true`).
 * @param {Roll} roll
 * @param {number} index           0 = left d6, 1 = Marvel die, 2 = right d6
 * @param {'edge'|'trouble'} mode
 * @param {{universe?: string|{code: string, digits: [number, number, number]}}} [options]
 * @returns {Promise<{index: number, keptNew: boolean, oldResult: number, newResult: number}|null>}
 */
export async function rerollD616Die(roll, index, mode, { universe } = {}) {
    if (getD616RerollCount(roll, mode) >= MAX_REROLLS_PER_MODE) return null;
    const pool = getD616Pool(roll);
    const die = pool?.rolls?.[index]?.terms?.[0];
    const oldResult = die?.results?.find((r) => r.active);
    if (!oldResult) return null;

    const currentFaces = getD616Faces(roll, universe);
    const marvel = isMarvelDie(die);
    const mFace = getMarvelFantasticFace(universe);
    const newResult = await rollFreshResult(die);
    const newRank = d616FaceRank(newResult.result, marvel, universe);
    const candidateFaces = currentFaces
        ? currentFaces.map((f, i) =>
              i === index ? { result: newResult.result, marvel, rank: newRank } : f
          )
        : null;
    const completesUltimate = isUltimateFantastic(candidateFaces, universe);

    let keptNew = keepNewResult(mode, d616FaceRank(oldResult.result, marvel, universe), newRank);
    if (mode === 'edge' && completesUltimate) {
        keptNew = true;
    }

    setKept(oldResult, !keptNew);
    setKept(newResult, keptNew);
    die.results.push(newResult);
    die.number = die.results.length;
    die.modifiers = [mode === 'edge' ? 'kh' : 'kl'];

    // A forced Fantastic (Offensive Lv. 3) ends when its M is no longer the kept Marvel die result.
    if (marvel && keptNew && oldResult.result === mFace && newResult.result !== mFace) {
        roll.options.forceFantastic = false;
    }

    // Ultimate Fantastic via reroll only counts on Edge, never on Trouble.
    if (keptNew) {
        if (completesUltimate) {
            roll.options.ultimateSuppressed = mode !== 'edge';
        } else {
            roll.options.ultimateSuppressed = false;
        }
    }

    roll.options.rerollLog = Array.isArray(roll.options.rerollLog) ? [...roll.options.rerollLog] : [];
    roll.options.rerollLog.push({
        mode,
        index,
        oldResult: oldResult.result,
        newResult: newResult.result,
        keptNew,
    });

    refreshD616Totals(roll, pool, [index]);
    return { index, keptNew, oldResult: oldResult.result, newResult: newResult.result };
}

/**
 * Apply `count` Edge rerolls to an evaluated d616 roll (capped at MAX_REROLLS_PER_MODE = 3):
 * each one rerolls the worst die and keeps the better number (p. 15). Stops early on Ultimate Fantastic.
 * @param {Roll} roll
 * @param {number} count
 * @param {{universe?: string|{code: string, digits: [number, number, number]}}} [options]
 * @returns {Promise<{applied: number}>}
 */
export async function applyD616Edge(roll, count, { universe } = {}) {
    let applied = 0;
    const remaining = Math.max(0, MAX_REROLLS_PER_MODE - getD616RerollCount(roll, 'edge'));
    const limit = Math.min(Math.max(0, Number(count) || 0), remaining);
    for (let i = 0; i < limit; i++) {
        const faces = getD616Faces(roll, universe);
        if (!faces || (!roll.options?.ultimateSuppressed && isUltimateFantastic(faces, universe))) break;
        const out = await rerollD616Die(roll, pickEdgeIndex(faces, undefined, universe), 'edge', { universe });
        if (!out) break;
        applied++;
    }
    return { applied };
}

/**
 * Apply `count` Trouble rerolls to an evaluated d616 roll (capped at MAX_REROLLS_PER_MODE = 3):
 * each one rerolls the best die and keeps the worse number (p. 15). Ultimate Fantastic ignores Trouble (p. 14).
 * @param {Roll} roll
 * @param {number} count
 * @param {{universe?: string|{code: string, digits: [number, number, number]}}} [options]
 * @returns {Promise<{applied: number, ignored: boolean}>}
 */
export async function applyD616Trouble(roll, count, { universe } = {}) {
    let applied = 0;
    let ignored = false;
    const remaining = Math.max(0, MAX_REROLLS_PER_MODE - getD616RerollCount(roll, 'trouble'));
    const limit = Math.min(Math.max(0, Number(count) || 0), remaining);
    for (let i = 0; i < limit; i++) {
        const faces = getD616Faces(roll, universe);
        if (!faces) break;
        if (!roll.options?.ultimateSuppressed && isUltimateFantastic(faces, universe)) {
            ignored = true;
            break;
        }
        const out = await rerollD616Die(roll, pickTroubleIndex(faces), 'trouble', { universe });
        if (!out) break;
        applied++;
    }
    return { applied, ignored };
}

/**
 * Offensive Team Maneuver Lv. 2 (p. 39): reroll all the dice of an attack and use the better result.
 * The better result is the higher dice sum; on a tie, a kept M wins, otherwise the original stays.
 * @param {Roll} roll
 * @param {{universe?: string|{code: string, digits: [number, number, number]}}} [options]
 * @returns {Promise<{keptNew: boolean, oldSum: number, newSum: number}|null>}
 */
export async function rerollAllD616Dice(roll, { universe } = {}) {
    const pool = getD616Pool(roll);
    const faces = getD616Faces(roll, universe);
    if (!pool || !faces) return null;

    const mFace = getMarvelFantasticFace(universe);
    const dice = pool.rolls.map((inner) => inner.terms[0]);
    const olds = dice.map((die) => die.results.find((r) => r.active));
    const news = [];
    for (const die of dice) news.push(await rollFreshResult(die));

    const value = (result, marvel) => (marvel && result.result === mFace ? 6 : result.result);
    const oldSum = olds.reduce((s, r, i) => s + value(r, i === 1), 0);
    const newSum = news.reduce((s, r, i) => s + value(r, i === 1), 0);
    const oldM = olds[1].result === mFace;
    const newM = news[1].result === mFace;
    const oldUltimate = !roll.options?.ultimateSuppressed && isUltimateFantastic(faces, universe);
    const newFaces = news.map((r, i) => ({
        result: r.result,
        marvel: i === 1,
        rank: d616FaceRank(r.result, i === 1, universe),
    }));
    const newUltimate = isUltimateFantastic(newFaces, universe);
    const keptNew =
        (newUltimate && !oldUltimate) ||
        (!oldUltimate && (newSum > oldSum || (newSum === oldSum && newM && !oldM)));

    dice.forEach((die, i) => {
        setKept(olds[i], !keptNew);
        setKept(news[i], keptNew);
        die.results.push(news[i]);
        die.number = die.results.length;
        die.modifiers = ['kh'];
    });
    if (keptNew && oldM && !newM) roll.options.forceFantastic = false;
    if (keptNew && newUltimate) roll.options.ultimateSuppressed = false;

    refreshD616Totals(roll, pool, [0, 1, 2]);
    return { keptNew, oldSum, newSum };
}

/**
 * Map a legacy rollMode to a v14 message mode (same table as `Roll._mapLegacyRollMode`,
 * client/dice/roll.mjs:1155). "roll" means "use the current default".
 * @param {string} rollMode
 * @returns {string|undefined}
 */
export function mapLegacyRollMode(rollMode) {
    if (!rollMode || rollMode === 'roll') return undefined;
    return { publicroll: 'public', gmroll: 'gm', blindroll: 'blind', selfroll: 'self' }[rollMode] ?? rollMode;
}

/**
 * Extend the base Roll document by defining a pool for evaluating rolls with the Marvel DiceTerms.
 * @extends {Roll}
 * A type of Roll specific to a mmrpg check, challenge, or attack roll in the mmrpg system.
 * @param {string} formula                       The string formula to parse
 * @param {object} data                          The data object against which to parse attributes within the formula
 * @param {object} [options={}]                  Extra optional arguments which describe or modify the MarvelMultiverseRoll
 * @param {number} [options.edgeMode]            What edge modifier to apply to the roll (none, edge,
 *                                               trouble)
 * @param {number} [options.fantastic=1]         The value of dM result which represents a fantastic success
 * @param {(number)} [options.targetValue]       Assign a target value against which the result of this roll should be
 *
 */
export class MarvelMultiverseRoll extends Roll {
    constructor(formula, data, options) {
        super(formula, data, options);
        if (!this.options.configured) this.configureModifiers();
    }

    /* -------------------------------------------- */

    /**
     * Create a MarvelMultiverseRoll from a standard Roll instance.
     * @param {Roll} roll
     * @returns {MarvelMultiverseRoll}
     */
    static fromRoll(roll) {
        // biome-ignore lint/complexity/noThisInStatic: <explanation>
        const newRoll = new this(roll.formula, roll.data, roll.options);
        Object.assign(newRoll, roll);
        return newRoll;
    }

    /**
     * Create a MarvelMultiverseRoll from a standard Roll Terms.
     * @param {RollTerm[]} terms
     * @returns {MarvelMultiverseRoll}
     */
    static fromTerms(terms) {
        // biome-ignore lint/complexity/noThisInStatic: <explanation>
        const newRoll = super.fromTerms(terms);
        Object.assign(newRoll, roll);
        return newRoll;
    }

    /* -------------------------------------------- */

    /**
     * Determine whether a d616 roll should be fast-forwarded, and whether edge or trouble should be applied.
     * @param {object} [options]
     * @param {Event} [options.event]                               The Event that triggered the roll.
     * @param {boolean} [options.edge]                         Is something granting this roll edge?
     * @param {boolean} [options.trouble]                      Is something granting this roll trouble?
     * @param {boolean} [options.fastForward]                       Should the roll dialog be skipped?
     * @returns {{edgeMode: MarvelMultiverseRoll.EDGE_MODE, isFF: boolean}}  Whether the roll is fast-forwarded, and its edge
     *                                                              mode.
     */
    static determineEdgeMode({ event, edge = false, trouble = false, fastForward } = {}) {
        const isFF =
            fastForward ?? (event?.shiftKey || event?.altKey || event?.ctrlKey || event?.metaKey);
        // biome-ignore lint/complexity/noThisInStatic: <explanation>
        let edgeMode = this.EDGE_MODE.NORMAL;
        // biome-ignore lint/complexity/noThisInStatic: <explanation>
        if (edge || event?.altKey) edgeMode = this.EDGE_MODE.EDGE;
        else if (trouble || event?.ctrlKey || event?.metaKey)
            // biome-ignore lint/complexity/noThisInStatic: <explanation>
            edgeMode = this.EDGE_MODE.TROUBLE;
        return { isFF: !!isFF, edgeMode };
    }

    /* -------------------------------------------- */

    /**
     * Edge mode of a mmrpg d616 roll
     * @enum {number}
     */
    static EDGE_MODE = {
        NORMAL: 0,
        EDGE: 1,
        TROUBLE: -1,
    };

    /* -------------------------------------------- */

    /**
     * The HTML template path used to configure evaluation of this Roll
     * @type {string}
     */
    static EVALUATION_TEMPLATE = 'systems/marvel-multiverso-rpg/templates/chat/roll-dialog.hbs';

    /**
     * The HTML template path used to configure evaluation of this Roll
     * @type {string}
     */
    static DAMAGE_EVALUATION_TEMPLATE =
        'systems/marvel-multiverso-rpg/templates/chat/damage-roll-dialog.hbs';

    /**
     * The  template path used to Roll in chat
     * @type {string}
     */
    static CHAT_TEMPLATE = 'systems/marvel-multiverso-rpg/templates/dice/roll.hbs';
    /* -------------------------------------------- */

    /**
     * Does this roll start with a d6 or dM?
     * @type {boolean}
     */
    get validD616Roll() {
        // return this.dice.length === 3 && this.dice[0].faces === 6 && this.dice[1] instanceof game.MarvelMultiverse.dice.MarvelDie && this.dice[2].faces === 6
        return this.dice.length === 3 && this.terms[0] instanceof foundry.dice.terms.PoolTerm;
    }

    /* -------------------------------------------- */

    /**
     * A convenience reference for whether this marvel or d6 Roll has edge
     * @type {boolean}
     */
    get hasEdge() {
        return this.options.edgeMode === MarvelMultiverseRoll.EDGE_MODE.EDGE;
    }

    /* -------------------------------------------- */

    /**
     * A convenience reference for whether this marvel or d6 Roll has trouble
     * @type {boolean}
     */
    get hasTrouble() {
        return this.options.edgeMode === MarvelMultiverseRoll.EDGE_MODE.TROUBLE;
    }

    /**
     * The Marvel die (denomination "m") of this roll, if any.
     * @type {foundry.dice.terms.DiceTerm|undefined}
     */
    get marvelDie() {
        return this.dice.find(isMarvelDie);
    }

    /**
     * Is this roll a fantastic result? Returns undefined if roll isn't evaluated.
     * Core Rulebook p. 12–13: an M kept (active) on the Marvel die is a Fantastic success.
     * DiceTerm has no `result` in v14, only `results`; a discarded M does not count.
     * @type {boolean|void}
     */
    get isFantastic() {
        if (!this._evaluated) return undefined;
        if (this.options.forceFantastic) return true;
        const mFace = getMarvelFantasticFace();
        return Boolean(this.marvelDie?.results?.some((r) => r.active && r.result === mFace));
    }

    /* -------------------------------------------- */
    /*  D616 Roll Methods                            */
    /* -------------------------------------------- */

    /**
     * Apply optional modifiers which customize the behavior of the d616term
     * @private
     */
    configureModifiers() {
        const valid616 = this.validD616Roll;
        if (!valid616) return;
        const mFace = getMarvelFantasticFace();
        this.options.fantastic = mFace;

        if (this.isFantastic) {
            // `total` is a read-only getter on DiceTerm/MarvelDie (v14): the M already counts as 6.
            this.marvelDie?.results?.forEach((r) => {
                if (r.result === mFace) {
                    r.discarded = false;
                    r.active = true;
                } else {
                    r.discarded = true;
                    r.active = false;
                }
            });
        }

        // Mark configuration as complete
        this.options.configured = true;
    }

    /**
     * Turn the Marvel die of an evaluated d616 roll into a Fantastic success (M, counted as 6),
     * e.g. Offensive Team Maneuver Lv. 3 (Core Rulebook p. 39). Recomputes the totals in memory.
     * @returns {boolean} Whether the roll was changed.
     */
    applyForcedFantastic() {
        if (!this._evaluated || !this.validD616Roll) return false;
        const pool = this.terms[0];
        const mDie = this.marvelDie;
        const index = pool.rolls?.findIndex((r) => r.dice?.includes(mDie)) ?? -1;
        const result = mDie?.results?.find((r) => r.active) ?? mDie?.results?.[0];
        if (index < 0 || !result) return false;

        result.result = getMarvelFantasticFace();
        result.count = 6;
        result.active = true;
        result.discarded = false;
        this.options.forceFantastic = true;

        const inner = pool.rolls[index];
        inner._total = inner._evaluateTotal();
        if (pool.results?.[index]) pool.results[index].result = inner.total;
        this._total = this._evaluateTotal();
        return true;
    }

    /**
     * Evaluate the roll, then apply any automatic Trouble (`options.autoTrouble`) or automatic
     * Edge (`options.autoEdge`) from active conditions/bonuses (p. 15).
     * @inheritdoc
     */
    async evaluate(options = {}) {
        await super.evaluate(options);
        const pendingTrouble = Math.max(0, Math.trunc(Number(this.options.autoTrouble) || 0));
        if (pendingTrouble > 0) {
            const { applied, ignored } = await applyD616Trouble(this, pendingTrouble);
            this.options.troubleApplied = applied;
            this.options.troubleIgnored = ignored;
        }
        const pendingEdge = Math.max(0, Math.trunc(Number(this.options.autoEdge) || 0));
        if (pendingEdge > 0) {
            const { applied } = await applyD616Edge(this, pendingEdge);
            this.options.edgeApplied = applied;
        }
        return this;
    }

    /** @inheritdoc */
    async toMessage(messageData = {}, options = {}) {
        // Evaluate the roll now so we have the results available to determine edge mode
        if (!this._evaluated) await this.evaluate({});

        // Preserve roll flavor and attach the system flags.
        messageData.flavor = messageData.flavor || this.options.flavor;
        // Rolls built outside the sheets (initiative) carry their Edge/Trouble reasons in options.
        if (this.options.conditionInfo) {
            messageData.flavor = appendConditionNotes(messageData.flavor ?? '', this.options.conditionInfo, {
                roll: this,
            });
        }
        if (options.itemId) {
            foundry.utils.setProperty(
                messageData,
                'flags.marvel-multiverso-rpg.itemId',
                options.itemId
            );
        }

        // v14: `rollMode` is deprecated in favor of `messageMode` (client/dice/roll.mjs:926-932).
        const { itemId: _itemId, rollMode, ...messageOptions } = options;
        messageOptions.messageMode ??=
            this.options.messageMode ?? mapLegacyRollMode(rollMode ?? this.options.rollMode);
        if (!messageOptions.messageMode) delete messageOptions.messageMode;
        return super.toMessage(messageData, messageOptions);
    }

    /* -------------------------------------------- */
    /*  Configuration Dialog                        */
    /* -------------------------------------------- */

    /**
     * Create a Dialog prompt used to configure evaluation of an existing MarvelMultiverseRoll instance.
     * @param {object} data                     Dialog configuration data
     * @param {string} [data.title]             The title of the shown dialog window
     * @param {boolean} [data.chooseModifier]   Choose which ability modifier should be applied to the roll?
     * @param {string} [data.defaultAbility]    For tool rolls, the default ability modifier applied to the roll
     * @param {string} [data.template]          A custom path to an HTML template to use instead of the default
     * @param {object} options                  Additional Dialog customization options
     * @returns {Promise<MarvelMultiverseRoll|null>}         A resulting MarvelMultiverseRoll object constructed with the dialog, or null if the
     *                                          dialog was closed
     */
    async configureDialog(
        { title, chooseModifier = false, defaultAbility, template } = {},
        options = {}
    ) {
        // Render the Dialog inner HTML
        const render = foundry.applications?.handlebars?.renderTemplate ?? renderTemplate;
        const content = await render(template ?? this.constructor.EVALUATION_TEMPLATE, {
            formulas: [{ formula: `${this.formula} + @bonus` }],
            chooseModifier,
            defaultAbility,
            abilities: Object.fromEntries(
                Object.entries(CONFIG.MARVEL_MULTIVERSE.abilities).map((abl) => [
                    abl[0],
                    game.i18n.localize(abl[1]),
                ])
            ),
        });

        // Create the Dialog window and await submission of the form
        const result = await foundry.applications.api.DialogV2.wait({
            window: { title },
            content,
            buttons: [
                {
                    action: 'normal',
                    label: game.i18n.localize('MARVEL_MULTIVERSE.Roll'),
                    default: true,
                    callback: (event, button) => this._onDialogSubmit(button.form),
                },
            ],
            close: () => null,
            ...options,
        });
        return result ?? null;
    }

    /* -------------------------------------------- */

    /**
     * Handle submission of the Roll evaluation configuration Dialog
     * @param {HTMLFormElement} form   The submitted dialog form
     * @returns {MarvelMultiverseRoll} This roll.
     * @private
     */

    _onDialogSubmit(form) {
        // Append a situational bonus term
        if (form.bonus.value) {
            const bonus = new Roll(form.bonus.value, this.data);
            if (!(bonus.terms[0] instanceof foundry.dice.terms.OperatorTerm))
                this.terms.push(new foundry.dice.terms.OperatorTerm({ operator: '+' }));
            this.terms = this.terms.concat(bonus.terms);
        }

        // Customize the modifier
        if (form.ability?.value) {
            const abl = this.data.abilities[form.ability.value];
            this.terms = this.terms.flatMap((t) => {
                if (t.term === '@mod')
                    return new foundry.dice.terms.NumericTerm({ number: abl.value });
                if (t.term === '@abilityCheckBonus') {
                    const bonus = abl.bonuses?.check;
                    if (bonus) return new Roll(bonus, this.data).terms;
                    return new foundry.dice.terms.NumericTerm({ number: 0 });
                }
                return t;
            });
            this.options.flavor += ` (${
                CONFIG.MARVEL_MULTIVERSE.abilities[form.ability.value]?.label ?? ''
            })`;
        }

        // Apply advantage or disadvantage
        this.configureModifiers();
        return this;
    }
}
