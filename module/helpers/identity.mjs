/**
 * Pure helpers for Civilian <-> Suit identity toggling (4 separate image slots + token name sync).
 * Kept Foundry-free so unit tests run directly in Node without a VTT runtime.
 */

export const IDENTITY_MODES = Object.freeze({
    SUIT: 'suit',
    CIVILIAN: 'civilian',
});

/**
 * Normalize an identity mode value to `'suit'` or `'civilian'`.
 * @param {unknown} mode
 * @returns {'suit'|'civilian'}
 */
export function normalizeIdentityMode(mode) {
    return String(mode ?? '').trim().toLowerCase() === IDENTITY_MODES.CIVILIAN
        ? IDENTITY_MODES.CIVILIAN
        : IDENTITY_MODES.SUIT;
}

/**
 * Return the opposite identity mode.
 * @param {unknown} mode
 * @returns {'suit'|'civilian'}
 */
export function oppositeIdentityMode(mode) {
    return normalizeIdentityMode(mode) === IDENTITY_MODES.CIVILIAN
        ? IDENTITY_MODES.SUIT
        : IDENTITY_MODES.CIVILIAN;
}

/**
 * Return the schema field path for the portrait slot matching the active mode.
 * @param {unknown} mode
 * @returns {'system.identity.suitImg'|'system.identity.civilianImg'}
 */
export function activePortraitSlotField(mode) {
    return normalizeIdentityMode(mode) === IDENTITY_MODES.CIVILIAN
        ? 'system.identity.civilianImg'
        : 'system.identity.suitImg';
}

function cleanPath(value) {
    return String(value ?? '').trim();
}

/**
 * Resolve the token display name for the requested identity mode.
 * Suit mode prefers `system.codename`, Civilian mode prefers `system.realname`;
 * both fall back to `actor.name` so a token never loses its name.
 * @param {object} actorLike
 * @param {unknown} targetMode
 * @returns {string}
 */
export function resolveIdentityTokenName(actorLike, targetMode) {
    const mode = normalizeIdentityMode(targetMode);
    const actorName = String(actorLike?.name ?? '').trim();
    const codename = String(actorLike?.system?.codename ?? '').trim();
    const realname = String(actorLike?.system?.realname ?? '').trim();
    if (mode === IDENTITY_MODES.CIVILIAN) {
        return realname || actorName;
    }
    return codename || actorName;
}

/**
 * Compute the single-call Actor update payload and TokenDocument update payload
 * for switching or saving an actor's Suit / Civilian identity.
 *
 * Auto-seeds the departing mode's empty slots from the live actor/prototypeToken
 * images on the first toggle so legacy actors never lose their original artwork.
 *
 * @param {object} actorLike
 * @param {unknown} targetMode
 * @param {object|null} [overrides]  Explicit slot values from the 4-slot config dialog
 * @returns {{
 *   nextMode: 'suit'|'civilian',
 *   targetImg: string,
 *   targetTokenImg: string,
 *   targetTokenName: string,
 *   actorUpdate: Record<string, unknown>,
 *   tokenUpdate: Record<string, unknown>,
 *   seededSuit: boolean,
 *   seededCivilian: boolean,
 * }}
 */
export function resolveIdentityTarget(actorLike, targetMode, overrides = null) {
    const nextMode = normalizeIdentityMode(targetMode);
    const currentMode = normalizeIdentityMode(actorLike?.system?.identity?.mode);
    const stored = actorLike?.system?.identity ?? {};

    let suitImg = cleanPath(overrides?.suitImg ?? stored.suitImg);
    let suitTokenImg = cleanPath(overrides?.suitTokenImg ?? stored.suitTokenImg);
    let civilianImg = cleanPath(overrides?.civilianImg ?? stored.civilianImg);
    let civilianTokenImg = cleanPath(overrides?.civilianTokenImg ?? stored.civilianTokenImg);

    const liveImg = cleanPath(actorLike?.img);
    const liveTokenImg = cleanPath(actorLike?.prototypeToken?.texture?.src) || liveImg;

    let seededSuit = false;
    let seededCivilian = false;

    if (!overrides) {
        if (currentMode === IDENTITY_MODES.SUIT && nextMode === IDENTITY_MODES.CIVILIAN) {
            if (!suitImg && liveImg) {
                suitImg = liveImg;
                seededSuit = true;
            }
            if (!suitTokenImg && liveTokenImg) {
                suitTokenImg = liveTokenImg;
                seededSuit = true;
            }
        } else if (currentMode === IDENTITY_MODES.CIVILIAN && nextMode === IDENTITY_MODES.SUIT) {
            if (!civilianImg && liveImg) {
                civilianImg = liveImg;
                seededCivilian = true;
            }
            if (!civilianTokenImg && liveTokenImg) {
                civilianTokenImg = liveTokenImg;
                seededCivilian = true;
            }
        }
    }

    const targetImg =
        nextMode === IDENTITY_MODES.CIVILIAN
            ? civilianImg || liveImg
            : suitImg || liveImg;

    const targetTokenImg =
        nextMode === IDENTITY_MODES.CIVILIAN
            ? civilianTokenImg || civilianImg || liveTokenImg
            : suitTokenImg || suitImg || liveTokenImg;

    const nameSource =
        overrides && Object.prototype.hasOwnProperty.call(overrides, 'realname')
            ? {
                  ...actorLike,
                  system: { ...(actorLike?.system ?? {}), realname: overrides.realname },
              }
            : actorLike;
    const targetTokenName = resolveIdentityTokenName(nameSource, nextMode);

    const actorUpdate = {
        'system.identity.mode': nextMode,
    };

    if (overrides || seededSuit) {
        actorUpdate['system.identity.suitImg'] = suitImg;
        actorUpdate['system.identity.suitTokenImg'] = suitTokenImg;
    }
    if (overrides || seededCivilian) {
        actorUpdate['system.identity.civilianImg'] = civilianImg;
        actorUpdate['system.identity.civilianTokenImg'] = civilianTokenImg;
    }
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, 'realname')) {
        actorUpdate['system.realname'] = String(overrides.realname ?? '').trim();
    }
    if (targetImg) {
        actorUpdate.img = targetImg;
    }
    if (targetTokenImg) {
        actorUpdate['prototypeToken.texture.src'] = targetTokenImg;
    }
    if (targetTokenName) {
        actorUpdate['prototypeToken.name'] = targetTokenName;
    }

    const tokenUpdate = {};
    if (targetTokenImg) tokenUpdate['texture.src'] = targetTokenImg;
    if (targetTokenName) tokenUpdate.name = targetTokenName;

    return {
        nextMode,
        targetImg,
        targetTokenImg,
        targetTokenName,
        actorUpdate,
        tokenUpdate,
        seededSuit,
        seededCivilian,
    };
}

/**
 * Group TokenDocument updates by their parent Scene so each scene is updated
 * in a single `scene.updateEmbeddedDocuments("Token", batch)` call.
 *
 * @param {Iterable<object>} tokenDocs
 * @param {Record<string, unknown>} tokenUpdate
 * @returns {Map<object, Array<Record<string, unknown>>>}
 */
export function groupTokenUpdatesByScene(tokenDocs, tokenUpdate) {
    const grouped = new Map();
    if (!tokenDocs || !tokenUpdate || Object.keys(tokenUpdate).length === 0) {
        return grouped;
    }

    const seenPerScene = new Map();
    for (const doc of tokenDocs) {
        const scene = doc?.parent;
        const id = doc?.id;
        if (!scene || !id) continue;

        let seen = seenPerScene.get(scene);
        if (!seen) {
            seen = new Set();
            seenPerScene.set(scene, seen);
        }
        if (seen.has(id)) continue;
        seen.add(id);

        let batch = grouped.get(scene);
        if (!batch) {
            batch = [];
            grouped.set(scene, batch);
        }
        batch.push({ _id: id, ...tokenUpdate });
    }
    return grouped;
}
