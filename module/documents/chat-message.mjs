import {
    MAX_REROLLS_PER_MODE,
    getD616Faces,
    getD616Outcome,
    getD616RerollCount,
    isRollFantastic,
    isUltimateFantastic,
    pickEdgeIndex,
    pickTroubleIndex,
    rerollAllD616Dice,
    rerollD616Die,
} from '../dice/roll.mjs';
import { getMarvelFantasticFace, getUltimateUniverse } from '../helpers/settings.mjs';
import { MARVEL_MULTIVERSE } from '../config.mjs';

const SYSTEM_ID = 'marvel-multiverso-rpg';

/**
 * Messages whose roll is being changed on this client (Edge, Trouble or Offensive Lv. 2 reroll).
 * Checked and filled synchronously, before the first await, so a double click cannot reroll twice.
 * @type {Set<string>}
 */
const ROLL_ACTIONS_IN_FLIGHT = new Set();

/**
 * Independent copy of an evaluated Roll, made the way v14 rebuilds chat rolls from their stored JSON
 * (client/documents/chat-message.mjs:127-134, client/dice/roll.mjs:1063-1104). `toJSON` shares result
 * objects by reference (client/dice/terms/term.mjs:246-247), so the copy goes through a JSON string.
 * @param {Roll} roll
 * @returns {Roll|null}
 */
function cloneRoll(roll) {
    if (!roll || typeof roll.constructor?.fromJSON !== 'function') return null;
    return roll.constructor.fromJSON(JSON.stringify(roll));
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Escape user-controlled text before interpolating it into HTML (A-02).
 * Delegates to `foundry.utils.escapeHTML` (v14) and never falls back to the raw text.
 * @param {unknown} value
 * @returns {string}
 */
function escapeHTML(value) {
    const text = String(value ?? '');
    const coreEscape = globalThis.foundry?.utils?.escapeHTML;
    if (typeof coreEscape === 'function') return coreEscape(text);
    return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

export class ChatMessageMarvel extends ChatMessage {
    /**
     * Resource paths the undo-damage button may restore (A-11). The damage card only ever
     * writes these two paths (`_handleDamageChatButton` / `_onClickApplyDamageButton`).
     * @type {Set<string>}
     */
    static UNDO_DAMAGE_PATHS = new Set(['system.health.value', 'system.focus.value']);

    /**
     * Can the user change the rolls of a message? Updating a ChatMessage needs OWNER, which only its
     * author and GMs have (common/documents/chat-message.mjs:94-99, common/abstract/document.mjs:407-414).
     * @param {ChatMessage} message
     * @param {User} [user]
     * @returns {boolean}
     */
    static canModifyRolls(message, user = game.user) {
        if (!message || !user) return false;
        if (user.isGM) return true;
        const authorId = message.author?.id;
        return Boolean(authorId && authorId === user.id);
    }

    /** @inheritDoc */
    _initialize(options = {}) {
        super._initialize(options);
        Object.defineProperty(this, 'user', {
            value: this.author,
            configurable: true,
        });
    }

    /* -------------------------------------------- */
    /*  Rendering                                   */
    /* -------------------------------------------- */

    /** @inheritDoc */
    async renderHTML(options = {}) {
        const html = await super.renderHTML(options);
        this._displayChatActionButtons(html);

        this._enrichChatCard(html);

        /**
         * A hook event that fires after marvel-multiverse-specific chat message modifications have completed.
         * @function marvel-multiverse.renderChatMessage
         * @memberof hookEvents
         * @param {ChatMessageMarvel} message  Chat message being rendered.
         * @param {HTMLElement} html       HTML contents of the message.
         */
        Hooks.callAll('marvel-multiverse.renderChatMessage', this, html);

        return html;
    }

    /**
     * Optionally hide the display of chat card action buttons which cannot be performed by the user
     * @param {HTMLElement} html     Rendered contents of the message.
     * @protected
     */
    _displayChatActionButtons(html) {
        const chatCard = html.querySelector('.marvel-multiverse.chat-card');
        if (chatCard) {
            const flavor = html.querySelector('.flavor-text');
            const itemName = html.querySelector('.item-name');
            if (flavor && itemName && flavor.textContent === itemName.textContent) {
                flavor.remove();
            }

            if (this.shouldDisplayChallenge) chatCard.dataset.displayChallenge = '';

            // Conceal effects that the user cannot apply.
            for (const el of chatCard.querySelectorAll('.effects-tray .effect')) {
                if (
                    !game.user.isGM &&
                    (el.dataset.transferred === 'false' || this.user.id !== game.user.id)
                ) {
                    el.remove();
                }
            }

            // If the user is the message author or the actor owner, proceed
            const actor = game.actors.get(this.speaker.actor);
            if (game.user.isGM || actor?.isOwner || this.user.id === game.user.id) {
                const summonsButton = chatCard.querySelector('button[data-action="summon"]');
                if (summonsButton && typeof SummonsData !== 'undefined' && !SummonsData.canSummon)
                    summonsButton.style.display = 'none';
                const template = chatCard.querySelector('button[data-action="placeTemplate"]');
                if (template && !game.user.can('TEMPLATE_CREATE')) template.style.display = 'none';
                return;
            }

            // Otherwise conceal action buttons except for saving throw
            for (const btn of chatCard.querySelectorAll('button[data-action]:not(.apply-effect)')) {
                if (['save', 'rollRequest', 'concentration'].includes(btn.dataset.action)) {
                    continue;
                }
                btn.style.display = 'none';
            }
        }
    }

    /* -------------------------------------------- */

    /**
     * Augment the chat card markup for additional styling.
     * @param {HTMLElement} html  The chat card markup.
     * @protected
     */
    _enrichChatCard(html) {
        // Header matter
        const { scene: sceneId, token: tokenId, actor: actorId } = this.speaker;
        const actor =
            game.scenes.get(sceneId)?.tokens.get(tokenId)?.actor ?? game.actors.get(actorId);
        // let img;
        let nameText;
        if (this.isContentVisible) {
            nameText = this.alias;
        } else {
            nameText = this.user.name;
        }

        const avatar = document.createElement('div');
        const name = document.createElement('span');
        name.classList.add('name-stacked');
        const title = document.createElement('span');
        title.classList.add('title');
        title.textContent = nameText ?? '';
        name.replaceChildren?.(title);

        const sender = html.querySelector('.message-sender');
        sender?.replaceChildren(avatar, name);
        html.querySelector('.whisper-to')?.remove();

        // Context menu
        const metadata = html.querySelector('.message-metadata');
        metadata.querySelector('.message-delete')?.remove();
        const anchor = document.createElement('a');
        anchor.setAttribute(
            'aria-label',
            game.i18n.localize('MARVEL_MULTIVERSE.AdditionalControls')
        );
        anchor.classList.add('chat-control');
        anchor.dataset.contextMenu = '';
        anchor.innerHTML = '<i class="fas fa-ellipsis-vertical fa-fw"></i>';
        metadata.appendChild(anchor);

        // SVG icons
        for (const el of html.querySelectorAll('i.marvel-multiverse-icon')) {
            const icon = document.createElement('marvel-multiverse-icon');
            icon.src = el.dataset.src;
            el.replaceWith(icon);
        }

        // Enriched roll flavor
        const [roll] = this.rolls;

        if (this.isContentVisible) {
            const chatCard = document.createElement('div');
            chatCard.classList.add('marvel-multiverse', 'chat-card');
            chatCard.innerHTML = `
        <section class="card-header description">
          <header class="summary">
            <div class="name-stacked">
              <span class="title">${escapeHTML(this.title)}</span>
            </div>
          </header>
        </section>
      `;
            html.querySelector('.message-content').insertAdjacentElement('afterbegin', chatCard);

            const flavorText = html.querySelector('span.flavor-text');
            const edgeModes = this.#getRollEdgeModes(roll);
            const rollResult = html.querySelector('.dice-result');
            if (rollResult && edgeModes.length) {
                const label = document.createElement('div');
                label.classList.add('roll-edge-mode');
                label.textContent = edgeModes
                    .map((mode) => game.i18n.localize(`MARVEL_MULTIVERSE.chatEdgeMode.${mode}`))
                    .join(' · ');
                rollResult.prepend(label);
            }

            const isInitiative =
                Boolean(this.flags?.core?.initiativeRoll) ||
                /(?:initiative|iniciativa)/i.test(flavorText?.textContent ?? '');
            const troubleIndices = this._getTroubleCandidates(roll);
            // p. 36: a recovery check cannot be rerolled with another Karma.
            const isRecovery = Boolean(this.flags?.[SYSTEM_ID]?.recovery);
            // A-22: only the author or a GM can update the message, so the reroll buttons are hidden
            // from everyone else (their update would be refused by the server).
            const canReroll = ChatMessageMarvel.canModifyRolls(this);
            const edgeUsed = getD616RerollCount(roll, 'edge');
            const troubleUsed = getD616RerollCount(roll, 'trouble');
            for (const el of html.querySelectorAll('button.retroEdgeMode')) {
                if (isRecovery) {
                    el.disabled = true;
                    continue;
                }
                if (!canReroll) {
                    el.disabled = true;
                    if (el.style) el.style.display = 'none';
                    continue;
                }
                if (isInitiative) {
                    el.setAttribute('data-initiative', true);
                }
                const btnAction = el.dataset?.retroAction;
                if (btnAction === 'edge' && edgeUsed >= MAX_REROLLS_PER_MODE) {
                    el.disabled = true;
                    el.title =
                        game.i18n.format?.('MARVEL_MULTIVERSE.RerollLimitReached', {
                            mode: game.i18n.localize('MARVEL_MULTIVERSE.chatEdgeMode.edge'),
                            max: MAX_REROLLS_PER_MODE,
                        }) ?? '';
                    continue;
                }
                if (btnAction === 'trouble' && troubleUsed >= MAX_REROLLS_PER_MODE) {
                    el.disabled = true;
                    el.title =
                        game.i18n.format?.('MARVEL_MULTIVERSE.RerollLimitReached', {
                            mode: game.i18n.localize('MARVEL_MULTIVERSE.chatEdgeMode.trouble'),
                            max: MAX_REROLLS_PER_MODE,
                        }) ?? '';
                    continue;
                }
                // p. 15: Trouble must reroll the best die (M is the best); an Ultimate Fantastic ignores Trouble.
                if (troubleIndices && btnAction === 'trouble') {
                    const hasExplicitIndex = el.dataset.index !== undefined && el.dataset.index !== '';
                    if (
                        troubleIndices.length === 0 ||
                        (hasExplicitIndex && !troubleIndices.includes(Number(el.dataset.index)))
                    ) {
                        el.disabled = true;
                    }
                }
                el.addEventListener('click', this._onClickRetroButton.bind(this));
            }
            this._renderRerollHistory(html, roll);
            this._renderOutcomeBanner(html, roll);
            this._addOffensiveRerollButton(html);
            html.querySelector('button.damage')?.addEventListener(
                'click',
                this._onClickDamageButton.bind(this)
            );
            for (const btn of html.querySelectorAll('button[data-action="applyDamage"]')) {
                btn.addEventListener('click', this._onClickApplyDamageButton.bind(this));
            }
            for (const btn of html.querySelectorAll('button[data-action="undoDamage"]')) {
                btn.addEventListener('click', this._onClickUndoDamageButton.bind(this));
            }

            this._enrichAttackTargets(html);
        }
    }

    _renderOutcomeBanner(html, roll) {
        const outcome = getD616Outcome(roll);
        if (!outcome) return;
        const rollResult = html.querySelector?.('.dice-result');
        if (!rollResult) return;

        const banner = document.createElement('div');
        banner.classList.add('mm-roll-banner', `-${outcome}`);
        const titleEl = document.createElement('strong');
        titleEl.classList.add('mm-roll-banner-title');
        const subEl = document.createElement('span');
        subEl.classList.add('mm-roll-banner-sub');

        if (outcome === 'ultimate') {
            const { code } = getUltimateUniverse();
            titleEl.textContent =
                game.i18n.format?.('MARVEL_MULTIVERSE.RollOutcome.UltimateTitle', {
                    universe: code,
                }) ?? `SUCESSO ULTIMATE — TERRA-${code}!`;
            subEl.textContent = game.i18n.localize('MARVEL_MULTIVERSE.RollOutcome.UltimateSubtitle');
        } else if (outcome === 'botch') {
            titleEl.textContent = game.i18n.localize('MARVEL_MULTIVERSE.RollOutcome.BotchTitle');
            subEl.textContent = game.i18n.localize('MARVEL_MULTIVERSE.RollOutcome.BotchSubtitle');
        } else {
            titleEl.textContent = game.i18n.localize('MARVEL_MULTIVERSE.RollOutcome.FantasticTitle');
            subEl.textContent = game.i18n.localize('MARVEL_MULTIVERSE.RollOutcome.FantasticSubtitle');
        }

        banner.appendChild?.(titleEl);
        banner.appendChild?.(subEl);

        const diceTotal = html.querySelector?.('.dice-total');
        if (typeof diceTotal?.insertAdjacentElement === 'function') {
            diceTotal.insertAdjacentElement('beforebegin', banner);
        } else {
            rollResult.appendChild?.(banner);
        }
        html.querySelector?.('.marvel-roll')?.classList?.add(`mm-outcome-${outcome}`);
    }

    _renderRerollHistory(html, roll) {
        const log = roll?.options?.rerollLog;
        if (!Array.isArray(log) || !log.length) return;
        const diceTotal = html.querySelector?.('.dice-total');
        const rollResult = html.querySelector?.('.dice-result');
        if (!diceTotal && !rollResult) return;

        const list = document.createElement('ul');
        list.classList.add('mm-reroll-history');

        const mFace = getMarvelFantasticFace();
        const formatFace = (val, index) => (index === 1 && val === mFace ? 'M' : String(val));
        const dieLabel = (index) =>
            index === 1
                ? game.i18n.localize('MARVEL_MULTIVERSE.RerollLog.DieMarvel')
                : game.i18n.format?.('MARVEL_MULTIVERSE.RerollLog.DieNumber', { n: index + 1 }) ??
                  `Dado ${index + 1}`;

        for (const entry of log) {
            const li = document.createElement('li');
            li.classList.add('mm-reroll-entry', `-${entry.mode === 'trouble' ? 'trouble' : 'edge'}`);
            const modeLabel = game.i18n.localize(
                `MARVEL_MULTIVERSE.chatEdgeMode.${entry.mode === 'trouble' ? 'trouble' : 'edge'}`
            );
            const oldFace = formatFace(entry.oldResult, entry.index);
            const newFace = formatFace(entry.newResult, entry.index);
            const keptFace = entry.keptNew ? newFace : oldFace;
            li.textContent =
                game.i18n.format?.('MARVEL_MULTIVERSE.RerollLog.Entry', {
                    mode: modeLabel,
                    die: dieLabel(entry.index),
                    old: oldFace,
                    new: newFace,
                    kept: keptFace,
                }) ?? `${modeLabel} · ${dieLabel(entry.index)}: ${oldFace} → ${newFace} (${keptFace})`;
            list.appendChild?.(li);
        }

        if (typeof diceTotal?.insertAdjacentElement === 'function') {
            diceTotal.insertAdjacentElement('beforebegin', list);
        } else {
            rollResult?.appendChild?.(list);
        }
    }

    #getRollEdgeModes(roll) {
        const modes = new Set();
        if (roll?.hasEdge) modes.add('edge');
        if (roll?.hasTrouble) modes.add('trouble');

        let pool = roll?.terms?.[0];
        if (pool instanceof foundry.dice.terms.ParentheticalTerm) pool = pool.roll.terms[0];
        if (pool instanceof foundry.dice.terms.PoolTerm && pool.rolls.length === 3) {
            const dice = pool.rolls.map((entry) => entry.terms.length === 1 ? entry.terms[0] : null);
            const [left, middle, right] = dice;
            const MarvelDie = game.MarvelMultiverse.dice.MarvelDie;
            const isNormalD6 = (die) =>
                die instanceof foundry.dice.terms.Die && die.faces === 6 && !(die instanceof MarvelDie);
            if (isNormalD6(left) && middle instanceof MarvelDie && isNormalD6(right)) {
                // Chat rerolls persist the selected keep modifier on the rerolled die.
                for (const die of dice) {
                    if (!(die.number >= 2)) continue;
                    if (die.modifiers.includes('kh')) modes.add('edge');
                    if (die.modifiers.includes('kl')) modes.add('trouble');
                }
            }
        }

        return ['edge', 'trouble'].filter((mode) => modes.has(mode));
    }

    /* -------------------------------------------- */

    /**
     * Augment attack cards with additional information.
     * @param {HTMLLIElement} html   The chat card.
     * @protected
     */
    _enrichAttackTargets(html) {
        const attackRoll = this.rolls[0];
        const targets = this.getFlag('marvel-multiverso-rpg', 'targets');
        if (!attackRoll || !targets?.length) return;

        // The Marvel die is identified by its class DENOMINATION ("m"); v14 `Die#denomination` is "d6".
        const isFantastic = isRollFantastic(attackRoll);
        const evaluation = document.createElement('ul');
        evaluation.classList.add('marvel-multiverse', 'evaluation', 'mm-target-eval');
        const esc = escapeHTML;
        evaluation.innerHTML = targets
            .map(({ name, img, ac, autoHit, uuid }) => {
                const isHit = autoHit || attackRoll.total >= ac;
                const verdict = autoHit
                    ? game.i18n.localize('MARVEL_MULTIVERSE.AttackResult.AutoHit')
                    : !isHit
                      ? game.i18n.localize('MARVEL_MULTIVERSE.AttackResult.Miss')
                      : isFantastic
                        ? game.i18n.localize('MARVEL_MULTIVERSE.AttackResult.FantasticHit')
                        : game.i18n.localize('MARVEL_MULTIVERSE.AttackResult.Hit');
                const cls = !isHit ? 'miss' : isFantastic ? 'hit fantastic' : 'hit';
                const acHtml = game.user.isGM
                    ? `<div class="ac"><i class="fas fa-shield-halved"></i><span>${esc(ac)}</span></div>`
                    : '';
                return [
                    `
        <li data-uuid="${esc(uuid)}" class="target ${cls}">
          <img src="${esc(img)}" alt="${esc(name)}">
          <div class="name-stacked">
            <span class="title">${esc(name)}</span>
          </div>
          <span class="mm-verdict-badge ${cls}">${esc(verdict)}</span>
          ${acHtml}
        </li>
      `,
                    !isHit,
                ];
            })
            .sort((a, b) => (a[1] === b[1] ? 0 : a[1] ? 1 : -1))
            .reduce((str, [li]) => str + li, '');
        for (const target of evaluation.querySelectorAll('li.target')) {
            target.addEventListener('click', async () => {
                const doc = await fromUuid(target.dataset.uuid).catch(() => null);
                const tokenObj = doc?.object;
                if (tokenObj && canvas?.animatePan) {
                    canvas.animatePan({ x: tokenObj.center.x, y: tokenObj.center.y, duration: 250 });
                }
            });
        }
        html.querySelector('.message-content')?.appendChild(evaluation);
    }

    /* -------------------------------------------- */

    /**
     * Handle dice roll expansion.
     * @param {PointerEvent} event  The triggering event.
     * @protected
     */
    _onClickDiceRoll(event) {
        event.stopPropagation();
        const eventTarget = event.currentTarget;
        eventTarget.classList.toggle('expanded');
    }

    /**
     * Handle clicking damage button.
     * @param {PointerEvent} event      The initiating click event.
     */
    _onClickDamageButton(event) {
        event.stopPropagation();
        const eventTarget = event.currentTarget;
        const messageId = eventTarget.closest('[data-message-id]').dataset.messageId;
        // A-08 (p. 13, 34): double damage only if the M is still the kept Marvel die result.
        // Read it from the Roll, not from the tooltip DOM (a discarded M keeps the `fantastic` CSS class).
        const message = game.messages?.get(messageId) ?? this;
        const fantastic = isRollFantastic(message.rolls?.[0]);

        const messageHeader = eventTarget.closest('li.chat-message');
        const flavorText = messageHeader.querySelector('span.flavor-text').innerHTML;

        return this._handleDamageChatButton(messageId, flavorText, fantastic);
    }

    /**
     * Handles the damage from the chat log
     * @param {string} messageId
     * @param {string} ability
     * @param {string} fantastic
     */
    async _handleDamageChatButton(messageId, flavorText, fantastic) {
        const re = /(?:ability|atributo):\s*(?<ability>[^<\n]+)/i;
        const dmgTypeRe = /(?:damagetype|tipo de dano):\s*(?<damageType>[^<\n]+)/i;
        const rawAbility = (re.exec(flavorText ?? '')?.groups?.ability ?? 'mle').trim();
        const rawDamageType = (dmgTypeRe.exec(flavorText ?? '')?.groups?.damageType ?? 'health').trim();
        const isFocusDamage = /focus|foco/i.test(rawDamageType);
        const damageTypeLabel = isFocusDamage
            ? game.i18n.localize('MARVEL_MULTIVERSE.DamageType.focus')
            : game.i18n.localize('MARVEL_MULTIVERSE.DamageType.health');
        const chatMessage = game.messages.get(messageId);
        const actor =
            game.actors.get(chatMessage?.speaker?.actor) ??
            game.actors.contents.find((a) => a.name === chatMessage?.alias);
        if (!actor || !chatMessage?.rolls?.length) return;

        let abilityAbr = MARVEL_MULTIVERSE.damageAbilityAbr[rawAbility] ?? rawAbility.toLowerCase();
        if (!actor.system.abilities?.[abilityAbr]) {
            const matched = Object.entries(actor.system.abilities ?? {}).find(
                ([, abl]) => abl.label?.toLowerCase() === rawAbility.toLowerCase() || abl.label?.toLowerCase().startsWith(rawAbility.toLowerCase())
            );
            abilityAbr = matched ? matched[0] : 'mle';
        }
        // Escaped once here: only interpolated into the HTML content below.
        const ability = escapeHTML(actor.system.abilities[abilityAbr]?.label ?? abilityAbr);

        const sixOneSixPool = chatMessage.rolls[0].terms[0];
        const marvelRoll = sixOneSixPool.rolls[1];

        const [marvelDie] = marvelRoll.dice;
        const itemId = chatMessage.getFlag('marvel-multiverso-rpg', 'itemId');
        const rolledItem = itemId ? actor.items.get(itemId) : null;
        const rank = Math.max(1, Number(actor.system.attributes?.rank?.value) || 1);
        const baseAbilityMult = actor.system.abilities[abilityAbr].damageMultiplier;
        const actorBonus = Math.max(0, baseAbilityMult - rank);

        const rawWeaponBonus = String(
            rolledItem?.system?.damageMultiplierBonus ??
                rolledItem?.system?.attackMultiplier ??
                '0'
        ).trim();
        const isMultiplierDouble = /^[x×]\s*2$/i.test(rawWeaponBonus);
        const itemBonus = isMultiplierDouble
            ? 0
            : Number.parseInt(rawWeaponBonus.replace(/[^\d-]/g, ''), 10) || 0;

        // Core Rulebook p. 34: Damage multiplier bonuses do NOT stack — largest bonus wins.
        const bestBonus = Math.max(actorBonus, itemBonus);
        let damageMultiplier = rank + bestBonus;
        if (isMultiplierDouble) {
            damageMultiplier = Math.max(1, damageMultiplier) * 2;
        }
        const multFormulaNote = isMultiplierDouble
            ? `(Ranque ${rank}${bestBonus ? ` +${bestBonus}` : ''}) &times;2`
            : `Ranque ${rank}${bestBonus ? ` + maior bônus (+${bestBonus})` : ''}`;

        // Core Rulebook p. 34: Holding Back — attacker with Heroic tag stops 1 pt short of killing/shattering.
        const hasHeroicTag = actor.items.some(
            (i) => i.type === 'tag' && /^(heroic|heroico|heróico)$/i.test(i.name.trim())
        );

        const targetTokens =
            Array.from(game.user.targets ?? []).length > 0
                ? Array.from(game.user.targets)
                : (canvas?.tokens?.objects?.children?.filter((t) => t.isTargeted) ?? []);

        const abilityValue = actor.system.abilities[abilityAbr].value;
        const seenUuids = new Set();
        const targets = targetTokens
            .map((t) => t.actor)
            .filter((t) => {
                if (!t || seenUuids.has(t.uuid)) return false;
                seenUuids.add(t.uuid);
                return true;
            });

        const resourcePath = isFocusDamage ? 'system.focus.value' : 'system.health.value';
        const fantasticLabel = fantastic ? ` (${game.i18n.localize('MARVEL_MULTIVERSE.fantasticRoll')})` : '';
        const undoLabel = game.i18n.localize('MARVEL_MULTIVERSE.Sheet.UndoDamage');
        const applyLabel = game.i18n.localize('MARVEL_MULTIVERSE.Sheet.ApplyDamageSelected');
        const damageContent = [];

        for (const t of targets) {
            const damageReduction = isFocusDamage
                ? (t.system.focusDamageReduction || 0)
                : (t.system.healthDamageReduction || 0);
            const dmgMultiplier = Math.max(0, damageMultiplier - damageReduction);
            let dmg = dmgMultiplier === 0 ? 0 : marvelDie.total * dmgMultiplier + abilityValue;
            if (fantastic) dmg = dmg * 2;
            dmg = Math.max(0, dmg);

            let appliedHtml = '';
            if (t.isOwner || game.user.isGM) {
                const prev = Number(foundry.utils.getProperty(t, resourcePath)) || 0;
                const maxRes = isFocusDamage
                    ? (t.system.focus?.max || 10)
                    : (t.system.health?.max || 10);
                // A-16 (p. 33–34): no fixed floor, so death/shattering stays reachable when max > 300.
                let next = prev - dmg;
                let heldBack = false;
                if (hasHeroicTag && prev > -maxRes && next <= -maxRes) {
                    next = -maxRes + 1;
                    heldBack = true;
                }
                await t.update({ [resourcePath]: next });
                if (typeof t.syncDamageStatuses === 'function') {
                    await t.syncDamageStatuses(isFocusDamage, next, maxRes);
                }

                let statusBadge = '';
                if (heldBack) {
                    statusBadge = ` <strong>(${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.HoldingBack')})</strong>`;
                } else if (!isFocusDamage && next <= -maxRes) {
                    statusBadge = ` <strong>(${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.StatusDead')})</strong>`;
                } else if (!isFocusDamage && next <= 0) {
                    statusBadge = ` <strong>(${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.StatusUnconscious')})</strong>`;
                } else if (isFocusDamage && next <= -maxRes) {
                    statusBadge = ` <strong>(${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.StatusShattered')})</strong>`;
                } else if (isFocusDamage && next <= 0) {
                    statusBadge = ` <strong>(${game.i18n.localize('MARVEL_MULTIVERSE.Sheet.StatusDemoralized')})</strong>`;
                }

                appliedHtml = `<br/>${damageTypeLabel}: <b>${prev} &rarr; ${next}</b>${statusBadge} <button type="button" class="mm-chat-action-btn" data-action="undoDamage" data-uuid="${escapeHTML(t.uuid)}" data-path="${resourcePath}" data-prev="${prev}">${undoLabel}</button>`;
            }

            damageContent.push(
                `<p><b>${escapeHTML(t.name)}</b> sofre <b>${dmg}${fantasticLabel}</b> de dano em ${damageTypeLabel}.<br/>Dado Marvel: ${marvelDie.total} &times; (${multFormulaNote} - RD ${damageReduction} = ${dmgMultiplier}) + ${ability} (${abilityValue}).${appliedHtml}</p>`
            );
        }

        if (damageContent.length === 0) {
            let dmg = Math.max(0, marvelDie.total * damageMultiplier + abilityValue);
            if (fantastic) dmg = dmg * 2;
            damageContent.push(
                `<p>Alvo(s) sofre(m) <b>${dmg}${fantasticLabel}</b> de dano em ${damageTypeLabel}.<br/>Dado Marvel: ${marvelDie.total} &times; (${multFormulaNote} = ${damageMultiplier}) + ${ability} (${abilityValue}).<br/><button type="button" class="mm-chat-action-btn" data-action="applyDamage" data-focus="${isFocusDamage ? '1' : '0'}" data-base-mult="${damageMultiplier}" data-marvel="${marvelDie.total}" data-ability-val="${abilityValue}" data-fantastic="${fantastic ? '1' : '0'}">${applyLabel}</button></p>`
            );
        }

        // The damage card keeps the visibility of the attack card (whisper/blind), not the current
        // global mode. v14 only applies a mode when the `messageMode` creation option is passed
        // (client/documents/chat-message.mjs:552-555), so the copied whisper/blind are kept as they are.
        const msgData = {
            speaker: ChatMessageMarvel.getSpeaker({ actor: actor }),
            flavor: flavorText,
            content: damageContent.join(''),
            whisper: Array.from(chatMessage.whisper ?? []),
            blind: Boolean(chatMessage.blind),
        };
        return await ChatMessageMarvel.create(msgData);
    }

    /**
     * Apply calculated damage to currently selected canvas tokens.
     * @param {PointerEvent} event
     */
    async _onClickApplyDamageButton(event) {
        event.preventDefault();
        event.stopPropagation();
        const btn = event.currentTarget;
        const controlled = canvas?.tokens?.controlled ?? [];
        if (controlled.length === 0) {
            ui.notifications.warn(game.i18n.localize('MARVEL_MULTIVERSE.Sheet.NoTokensSelected'));
            return;
        }
        const isFocusDamage = btn.dataset.focus === '1';
        const baseMult = Number(btn.dataset.baseMult) || 0;
        const marvelTotal = Number(btn.dataset.marvel) || 0;
        const abilityVal = Number(btn.dataset.abilityVal) || 0;
        const isFantastic = btn.dataset.fantastic === '1';
        const resourcePath = isFocusDamage ? 'system.focus.value' : 'system.health.value';
        const damageTypeLabel = isFocusDamage
            ? game.i18n.localize('MARVEL_MULTIVERSE.DamageType.focus')
            : game.i18n.localize('MARVEL_MULTIVERSE.DamageType.health');

        for (const token of controlled) {
            const targetActor = token.actor;
            if (!targetActor || (!targetActor.isOwner && !game.user.isGM)) continue;
            const dr = isFocusDamage
                ? (targetActor.system.focusDamageReduction || 0)
                : (targetActor.system.healthDamageReduction || 0);
            const finalMult = Math.max(0, baseMult - dr);
            let dmg = finalMult === 0 ? 0 : marvelTotal * finalMult + abilityVal;
            if (isFantastic) dmg *= 2;
            dmg = Math.max(0, dmg);

            const prev = Number(foundry.utils.getProperty(targetActor, resourcePath)) || 0;
            const maxRes = isFocusDamage
                ? (targetActor.system.focus?.max || 10)
                : (targetActor.system.health?.max || 10);
            const next = prev - dmg;
            await targetActor.update({ [resourcePath]: next });
            if (typeof targetActor.syncDamageStatuses === 'function') {
                await targetActor.syncDamageStatuses(isFocusDamage, next, maxRes);
            }
            ui.notifications.info(
                `${escapeHTML(targetActor.name)}: ${damageTypeLabel} ${prev} → ${next} (-${dmg})`
            );
        }
    }

    /**
     * Revert previously applied damage on a target actor.
     * @param {PointerEvent} event
     */
    async _onClickUndoDamageButton(event) {
        event.preventDefault();
        event.stopPropagation();
        const btn = event.currentTarget;
        const uuid = btn.dataset.uuid;
        const resourcePath = btn.dataset.path;
        const rawPrev = String(btn.dataset.prev ?? '');
        // A-11: any message can carry a forged button. Accept only the paths the damage card
        // writes, integer values and Actor targets.
        if (!uuid || !ChatMessageMarvel.UNDO_DAMAGE_PATHS.has(resourcePath)) return;
        if (!/^-?\d+$/.test(rawPrev)) return;
        const prev = Number(rawPrev);

        const targetDoc = await fromUuid(uuid);
        const targetActor = targetDoc?.actor ?? targetDoc;
        if (targetActor?.documentName !== 'Actor') return;
        if (!targetActor.isOwner && !game.user.isGM) return;
        // A legitimate undo button is created by whoever applied the damage (GM or target owner).
        if (!this.author || !targetActor.testUserPermission(this.author, 'OWNER')) return;

        await targetActor.update({ [resourcePath]: prev });
        if (typeof targetActor.syncDamageStatuses === 'function') {
            const isFocusDamage = resourcePath === 'system.focus.value';
            const maxRes = isFocusDamage
                ? (targetActor.system.focus?.max || 10)
                : (targetActor.system.health?.max || 10);
            await targetActor.syncDamageStatuses(isFocusDamage, prev, maxRes);
        }
        btn.disabled = true;
        btn.textContent = game.i18n.localize('MARVEL_MULTIVERSE.Sheet.DamageUndone');
    }

    /**
     * Handle clicking a retro button.
     * @param {PointerEvent} event      The initiating click event.
     */
    _onClickRetroButton(event) {
        event.stopPropagation();
        const eventTarget = event.currentTarget;

        const action = eventTarget.dataset.retroAction;
        const isInit = eventTarget.dataset.initiative;
        const messageId = eventTarget.closest('[data-message-id]').dataset.messageId;
        const rawIndex = eventTarget.dataset.index;
        let dieIndex;
        if (rawIndex !== undefined && rawIndex !== '') {
            dieIndex = Math.round(Number(rawIndex));
        } else {
            const currentRoll = game.messages?.get(messageId)?.rolls?.[0] ?? this.rolls?.[0];
            const faces = getD616Faces(currentRoll);
            dieIndex = faces
                ? action === 'trouble'
                    ? pickTroubleIndex(faces)
                    : pickEdgeIndex(faces)
                : 0;
        }

        const messageHeader = eventTarget.closest('li.chat-message');
        const flavorText = messageHeader.querySelector('span.flavor-text')?.innerHTML;
        this._handleChatButton(action, messageId, dieIndex, isInit, flavorText);
    }

    async _handleEdge(active, rollResult) {
        if (active) {
            rollResult.active = true;
            rollResult.discarded = undefined;
        } else {
            rollResult.active = false;
            rollResult.discarded = true;
        }
    }

    /**
     * Die indices a Trouble button may target on this roll: only the best die (M is the best),
     * none on a 6 M 6 (Core Rulebook p. 14–15). Returns null when the roll is not a d616.
     * @param {Roll} roll
     * @returns {number[]|null}
     * @protected
     */
    _getTroubleCandidates(roll) {
        const faces = getD616Faces(roll);
        if (!faces) return null;
        if (!roll?.options?.ultimateSuppressed && isUltimateFantastic(faces)) return [];
        const best = Math.max(...faces.map((f) => f.rank));
        return faces.flatMap((f, i) => (f.rank === best ? [i] : []));
    }

    /**
     * Handles our button clicks from the chat log.
     * Edge: the player picks the die and keeps the better number. Trouble: the best die is always
     * rerolled (M counts as the best) and the worse number is kept; a 6 M 6 ignores Trouble (p. 14–15).
     * @param {string} action      "edge" or "trouble"
     * @param {string} messageId
     * @param {number} dieIndex    Clicked die (0 = left d6, 1 = Marvel die, 2 = right d6)
     * @param {boolean} [isInit]   Whether the roll is an initiative check
     */
    async _handleChatButton(action, messageId, dieIndex, isInit, _flavor) {
        if (!action || !messageId) throw new Error('Missing Information');

        const chatMessage = game.messages.get(messageId);
        if (!chatMessage) return;
        if (!ChatMessageMarvel.canModifyRolls(chatMessage)) {
            ui.notifications?.warn(game.i18n.localize('MARVEL_MULTIVERSE.RerollNotAllowed'));
            return;
        }
        // One roll change per message at a time: a double click must not reroll twice.
        if (ROLL_ACTIONS_IN_FLIGHT.has(messageId)) return;
        ROLL_ACTIONS_IN_FLIGHT.add(messageId);
        try {
            const faces = getD616Faces(chatMessage.rolls?.[0]);
            if (!faces) return;

            const mode = action === 'edge' ? 'edge' : 'trouble';
            if (getD616RerollCount(chatMessage.rolls?.[0], mode) >= MAX_REROLLS_PER_MODE) {
                ui.notifications?.warn(
                    game.i18n.format?.('MARVEL_MULTIVERSE.RerollLimitReached', {
                        mode: game.i18n.localize(`MARVEL_MULTIVERSE.chatEdgeMode.${mode}`),
                        max: MAX_REROLLS_PER_MODE,
                    }) ?? `Limite de ${MAX_REROLLS_PER_MODE} re-rolagens atingido.`
                );
                return;
            }
            let index = [0, 1, 2].includes(dieIndex) ? dieIndex : 0;
            if (mode === 'trouble') {
                if (!chatMessage.rolls?.[0]?.options?.ultimateSuppressed && isUltimateFantastic(faces)) {
                    ui.notifications?.info(
                        game.i18n.localize('MARVEL_MULTIVERSE.StatusEffectNote.UltimateIgnoresTrouble')
                    );
                    return;
                }
                index = pickTroubleIndex(faces, index);
            }

            // Reroll a copy: the message keeps its current roll until the new one is written.
            const roll = cloneRoll(chatMessage.rolls[0]);
            const result = roll ? await rerollD616Die(roll, index, mode) : null;
            if (!result) return;

            if (isInit) await this._updateInitiativeFromRoll(chatMessage, roll);

            // Keep the original visibility (whisper/blind): only the roll and its total change.
            return await chatMessage.update({ rolls: [JSON.stringify(roll)], content: String(roll.total) });
        } finally {
            ROLL_ACTIONS_IN_FLIGHT.delete(messageId);
        }
    }

    /**
     * Update the combatant of an initiative card after a reroll, matching the token first.
     * @param {ChatMessage} chatMessage
     * @param {Roll} roll
     * @protected
     */
    async _updateInitiativeFromRoll(chatMessage, roll) {
        const { token, actor } = chatMessage.speaker ?? {};
        const combatants = game.combat?.combatants?.contents ?? [];
        const combatant =
            (token && combatants.find((c) => c.tokenId === token)) ||
            (actor && combatants.find((c) => c.actorId === actor));
        if (combatant) await combatant.update({ initiative: roll.total });
    }

    /**
     * Offensive Team Maneuver Lv. 2 (p. 39): offer "reroll all dice" once on the attack card.
     * @param {HTMLElement} html
     * @protected
     */
    _addOffensiveRerollButton(html) {
        if (this.getFlag?.(SYSTEM_ID, 'offensiveReroll') !== 'available') return;
        if (!ChatMessageMarvel.canModifyRolls(this)) return;
        const result = html.querySelector('.dice-result');
        if (!result || typeof document === 'undefined') return;
        const button = document.createElement('button');
        button.type = 'button';
        button.classList.add('mm-chat-action-btn', 'mm-offensive-reroll');
        button.dataset.action = 'offensiveReroll';
        button.textContent = game.i18n.localize('MARVEL_MULTIVERSE.TeamManeuver.RerollAll');
        button.addEventListener('click', this._onClickOffensiveReroll.bind(this));
        result.appendChild?.(button);
    }

    /**
     * Reroll all three dice of this attack and keep the better result (Offensive Lv. 2), once.
     * The single use is reserved first (in-memory lock + `offensiveReroll: "used"` written before any
     * die is rolled), the dice are rerolled on a copy of the roll, and only then is the result written.
     * If anything fails after the reservation, the flag goes back to "available".
     * Across two clients this narrows but cannot close the race: Foundry has no compare-and-set.
     * @param {PointerEvent} event
     * @returns {Promise<ChatMessage|void>}
     */
    async _onClickOffensiveReroll(event) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        if (!ChatMessageMarvel.canModifyRolls(this)) return;
        const key = this.id;
        if (ROLL_ACTIONS_IN_FLIGHT.has(key)) return;
        if (this.getFlag?.(SYSTEM_ID, 'offensiveReroll') !== 'available') return;
        ROLL_ACTIONS_IN_FLIGHT.add(key);

        const flagPath = `flags.${SYSTEM_ID}.offensiveReroll`;
        let reserved = false;
        try {
            await this.update({ [flagPath]: 'used' });
            reserved = true;

            const roll = cloneRoll(this.rolls?.[0]);
            const outcome = roll ? await rerollAllD616Dice(roll) : null;
            if (!outcome) {
                reserved = false;
                await this.update({ [flagPath]: 'available' });
                return;
            }
            const note = game.i18n.format('MARVEL_MULTIVERSE.TeamManeuver.RerollAllResult', {
                old: outcome.oldSum,
                new: outcome.newSum,
            });
            const updated = await this.update({
                rolls: [JSON.stringify(roll)],
                content: String(roll.total),
                flavor: `${this.flavor ?? ''}<br/><em>${note}</em>`,
            });
            reserved = false;
            return updated;
        } catch (err) {
            if (reserved) await this.update({ [flagPath]: 'available' }).catch(() => {});
            throw err;
        } finally {
            ROLL_ACTIONS_IN_FLIGHT.delete(key);
        }
    }

    /* -------------------------------------------- */
    /**
     * Wait to apply appropriate element heights until after the chat log has completed its initial batch render.
     * @param {jQuery} html  The chat log HTML.
     */
    static onRenderChatLog(html) {
        // if ( !game.settings.get("marvel", "autoCollapseItemCards") ) {
        if (false) {
            requestAnimationFrame(() => {
                // FIXME: Allow time for transitions to complete. Adding a transitionend listener does not appear to work, so
                // the transition time is hard-coded for now.
                setTimeout(() => ui.chat.scrollBottom(), 250);
            });
        }
    }
}
