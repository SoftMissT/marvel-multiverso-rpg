import { getMarvelFantasticFace } from '../../helpers/settings.mjs';

/**
 * Establish each MMRPG dice type here as extensions of DiceTerm.
 * @extends {foundry.dice.terms.Die}
 */
export class MarvelDie extends foundry.dice.terms.Die {
    static DENOMINATION = 'm';

    constructor(termData) {
        super({ ...termData, faces: 6 });
    }

    /**
     * Face number (1–6) that counts as the Marvel ("M") face for the current world universe.
     * Defaults to 1 (Earth-616) and follows the middle digit of `ultimateUniverse`.
     * @type {number}
     */
    get fantasticFace() {
        return getMarvelFantasticFace();
    }

    /**
     * CSS classes to apply based on the result of the die.
     * @param {DiceTermResult} result
     */
    getResultCSS(result) {
        const resultStyles = ['marvel-roll', 'die', 'd6'];

        if (result.result === this.fantasticFace) {
            resultStyles.push('fantastic');
        } else if (result.result === 6) {
            resultStyles.push('max');
        }

        if (result.discarded) {
            resultStyles.push('discarded');
        }
        return resultStyles;
    }

    /**
     * Returns an 'm' in place of the universe's Marvel face (middle digit, default 1).
     *
     * @param {DiceTermResult} result
     * @returns {string}
     */
    getResultLabel(result) {
        if (result.result === this.fantasticFace) {
            return 'm';
        }

        return result.result.toString();
    }

    /**
     * Override default roll behavior for this die so the Marvel face counts as a value of 6.
     */
    roll({ minimize = false, maximize = false } = {}) {
        const roll = super.roll({ minimize, maximize });

        if (roll.result === this.fantasticFace) {
            this.results[this.results.length - 1].count = 6;
        }

        return roll;
    }

    get total() {
        const active = this.results?.filter((r) => r.active) ?? [];
        if (active.length) {
            const mFace = this.fantasticFace;
            return active.reduce((sum, r) => sum + (r.result === mFace ? 6 : (r.count ?? r.result)), 0);
        }
        const total = super.total;
        return total === this.fantasticFace ? 6 : total;
    }
}
