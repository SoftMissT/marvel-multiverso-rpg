// Import document classes.
import { MarvelMultiverseActor } from './documents/actor.mjs';
import { MarvelMultiverseItem } from './documents/item.mjs';
import { ChatMessageMarvel } from './documents/chat-message.mjs';
import { MarvelMultiverseCombatant } from './documents/combatant.mjs';
// Import sheet classes.
import { MarvelMultiverseCharacterSheet } from './sheets/character-sheet.mjs';
import { MarvelMultiverseNPCSheet } from './sheets/npc-sheet.mjs';
import { MarvelMultiverseItemSheet } from './sheets/item-sheet.mjs';
import { MarvelMultiverseItemForge } from './sheets/item-forge.mjs';
import { MarvelMultiverseCharacterWizard } from './sheets/character-wizard.mjs';
import { MarvelBookApp, toggleMarvelBook } from './book/marvel-book-app.mjs';
// Import helper/utility classes and constants.
import { preloadHandlebarsTemplates } from './helpers/templates.mjs';
import {
  openObjectsTable,
  openTNTable,
  openPhysicsCalculator,
  openCombatBalancer,
  openPowerTrees,
  openRulesHub,
} from "./helpers/rules-tools.mjs";
import { errorLogger, openErrorLog } from "./helpers/error-logger.mjs";
import { onCombatTurnChange } from "./helpers/combat-turn.mjs";
import { buildMarvelDieLabels, registerSystemSettings } from "./helpers/settings.mjs";
import {
  FX_PRESETS,
  playPowerFx,
  registerFxHooks,
  resolveConditionFx,
  resolvePowerFx,
  syncConditionFx,
} from "./fx/index.mjs";
import { MARVEL_MULTIVERSE } from "./config.mjs";
// Import DataModel classes
import * as models from './data/_module.mjs';
import * as dice from './dice/_module.mjs';

globalThis.MarvelMultiverse = {
  MarvelMultiverseActor,
  MarvelMultiverseItem,
  rollItemMacro,
  config: MARVEL_MULTIVERSE,
  dice,
  models,
  MarvelMultiverseCharacterSheet,
  MarvelMultiverseNPCSheet,
  MarvelMultiverseItemSheet,
  MarvelMultiverseItemForge,
  MarvelMultiverseCharacterWizard,
  MarvelBookApp,
  openBook: toggleMarvelBook,
  openItemForge: (options = {}) =>
    new MarvelMultiverseItemForge(options).render(true),
  openObjectsTable,
  openTNTable,
  openPhysicsCalculator,
  openCombatBalancer,
  openPowerTrees,
  openRulesHub,
  errorLogger,
  openErrorLog,
  ChatMessageMarvel,
  fx: {
    presets: FX_PRESETS,
    resolvePowerFx,
    resolveConditionFx,
    playPowerFx,
    syncConditionFx,
  },
};

Hooks.on('renderItemDirectory', (_app, html) => {
    if (!game.user?.can('ITEM_CREATE')) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector('.mm-forge-dir-btn')) return;
    const headerActions = root.querySelector('.header-actions');
    if (!headerActions) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mm-forge-dir-btn';
    btn.innerHTML = `<i class="fas fa-hammer"></i> ${game.i18n.localize('MARVEL_MULTIVERSE.Forge.DirButton')}`;
    btn.addEventListener('click', () => new MarvelMultiverseItemForge().render(true));
    headerActions.appendChild(btn);
});

/* -------------------------------------------- */
/*  Init Hook                                   */
/* -------------------------------------------- */

Hooks.once('init', () => {
    // Add utility classes to the global game object so that they're more easily
    // accessible in global contexts.
    globalThis.MarvelMultiverse = game.MarvelMultiverse = Object.assign(
        game.system,
        globalThis.MarvelMultiverse
    );

    console.log(
        `Marvel Multiverso RPG | Inicializando sistema - Versão ${MarvelMultiverse.version}\n${MARVEL_MULTIVERSE.ASCII}`
    );

    // Record Configuration Values
    CONFIG.MARVEL_MULTIVERSE = MARVEL_MULTIVERSE;
    errorLogger.init();
    CONFIG.statusEffects = MARVEL_MULTIVERSE.statusEffects;
    CONFIG.specialStatusEffects.DEFEATED = 'dead';
    CONFIG.specialStatusEffects.BLIND = 'blind';
    CONFIG.specialStatusEffects.INVISIBLE = 'invisible';

    /**
     * Set an initiative formula for the system
     * @type {String}
     */
    CONFIG.Combat.initiative = {
        formula: '{1d6,1dm,1d6} + @attributes.init.value',
        decimals: 2,
    };

    // Define custom Document and DataModel classes
    CONFIG.Actor.documentClass = MarvelMultiverseActor;

    // Note that you don't need to declare a DataModel
    // for the base actor/item classes - they are included
    // with the Character/NPC as part of super.defineSchema()
    CONFIG.Actor.dataModels = {
        character: models.MarvelMultiverseCharacter,
        npc: models.MarvelMultiverseNPC,
    };
    CONFIG.ChatMessage.documentClass = ChatMessageMarvel;
    CONFIG.Combatant.documentClass = MarvelMultiverseCombatant;
    CONFIG.Item.documentClass = MarvelMultiverseItem;

    // World settings (Karma recovery mode, p. 36).
    registerSystemSettings();
    registerFxHooks();
    game.keybindings.register('marvel-multiverso-rpg', 'openBook', {
        name: 'MARVEL_MULTIVERSE.Book.KeybindingName',
        hint: 'MARVEL_MULTIVERSE.Book.KeybindingHint',
        editable: [{ key: 'KeyJ' }],
        onDown: () => {
            void toggleMarvelBook();
            return true;
        },
        restricted: false,
        precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL,
    });
    CONFIG.Item.dataModels = {
        item: models.MarvelMultiverseItem,
        weapon: models.MarvelMultiverseWeapon,
        trait: models.MarvelMultiverseTrait,
        origin: models.MarvelMultiverseOrigin,
        occupation: models.MarvelMultiverseOccupation,
        tag: models.MarvelMultiverseTag,
        power: models.MarvelMultiversePower,
    };

    // Active Effects are never copied to the Actor,
    // but will still apply to the Actor from within the Item
    // if the transfer property on the Active Effect is true.
    CONFIG.ActiveEffect.legacyTransferral = false;

    CONFIG.Dice.MarvelDie = dice.MarvelDie;
    CONFIG.Dice.types.push(dice.MarvelDie);

    Roll.TOOLTIP_TEMPLATE = 'systems/marvel-multiverso-rpg/templates/chat/roll-breakdown.hbs';
    Roll.CHAT_TEMPLATE = 'systems/marvel-multiverso-rpg/templates/dice/roll.hbs';
    CONFIG.Dice.MarvelMultiverseRoll = dice.MarvelMultiverseRoll;
    // Register Roll Extensions
    CONFIG.Dice.rolls.push(dice.MarvelMultiverseRoll);
    CONFIG.Dice.terms.m = dice.MarvelDie;

    // Add fonts
    _configureFonts();

    // Register sheet application classes (Foundry VTT v14 DocumentSheetConfig)
    const { DocumentSheetConfig } = foundry.applications.apps;
    DocumentSheetConfig.registerSheet(
        foundry.documents.Actor,
        game.system.id,
        MarvelMultiverseCharacterSheet,
        {
            types: ['character'],
            makeDefault: true,
            label: 'MARVEL_MULTIVERSE.SheetLabels.Actor',
        }
    );
    DocumentSheetConfig.registerSheet(
        foundry.documents.Actor,
        game.system.id,
        MarvelMultiverseNPCSheet,
        {
            types: ['npc'],
            makeDefault: true,
            label: 'MARVEL_MULTIVERSE.SheetLabels.NPC',
        }
    );
    DocumentSheetConfig.registerSheet(
        foundry.documents.Item,
        game.system.id,
        MarvelMultiverseItemSheet,
        {
            makeDefault: true,
            label: 'MARVEL_MULTIVERSE.SheetLabels.Item',
        }
    );

    // Preload Handlebars templates.
    return preloadHandlebarsTemplates();
});

/* -------------------------------------------- */
/*  Handlebars Helpers                          */
/* -------------------------------------------- */

// If you need to add Handlebars helpers, here is a useful example:
Handlebars.registerHelper('toLowerCase', (mle) => mle.toLowerCase());

/* -------------------------------------------- */

/**
 * Configure additional system fonts.
 */
function _configureFonts() {
    Object.assign(CONFIG.fontDefinitions, {
        Roboto: {
            editor: true,
            fonts: [
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto/Roboto-Regular.woff2',
                    ],
                },
                {
                    urls: ['systems/marvel-multiverso-rpg/assets/fonts/roboto/Roboto-Bold.woff2'],
                    weight: 'bold',
                },
                {
                    urls: ['systems/marvel-multiverso-rpg/assets/fonts/roboto/Roboto-Italic.woff2'],
                    style: 'italic',
                },
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto/Roboto-BoldItalic.woff2',
                    ],
                    weight: 'bold',
                    style: 'italic',
                },
            ],
        },
        'Roboto Condensed': {
            editor: true,
            fonts: [
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto-condensed/RobotoCondensed-Regular.woff2',
                    ],
                },
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto-condensed/RobotoCondensed-Bold.woff2',
                    ],
                    weight: 'bold',
                },
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto-condensed/RobotoCondensed-Italic.woff2',
                    ],
                    style: 'italic',
                },
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto-condensed/RobotoCondensed-BoldItalic.woff2',
                    ],
                    weight: 'bold',
                    style: 'italic',
                },
            ],
        },
        'Roboto Slab': {
            editor: true,
            fonts: [
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto-slab/RobotoSlab-Regular.ttf',
                    ],
                },
                {
                    urls: [
                        'systems/marvel-multiverso-rpg/assets/fonts/roboto-slab/RobotoSlab-Bold.ttf',
                    ],
                    weight: 'bold',
                },
            ],
        },
    });
}

/* -------------------------------------------- */
/*  Ready Hook                                  */
/* -------------------------------------------- */

Hooks.once('ready', () => {
    // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
    Hooks.on('hotbarDrop', (bar, data, slot) => createItemMacro(data, slot));
});
/* -------------------------------------------- */
/*  Render Settings Hook                                  */
/* -------------------------------------------- */

Hooks.on('renderSettings', (app, html) => {
    const heading = document.createElement('div');
    heading.classList.add('mmrpg', 'sidebar-heading');
    heading.innerHTML = `
    <h2 class='mmrpg-game-title'>${game.system.title}
      <ul class="links mmrpg-ul">
        <li>
          <a href="https://github.com/SoftMissT/marvel-multiverso-rpg" target="_blank">
            Marvel Multiverso RPG
          </a>
        </li>
        <li>
          <a href="https://github.com/SoftMissT/marvel-multiverso-rpg/issues" target="_blank">${game.i18n.localize(
              'MARVEL_MULTIVERSE.Issues'
          )}</a>
        </li>
      </ul>
    </h2>
  `;
    const badge = document.createElement('div');
    badge.classList.add('mmrpg', 'system-badge');
    badge.innerHTML = `
    <img src="systems/marvel-multiverso-rpg/assets/ui/mmrpg-badge-32.webp" data-tooltip="${game.system.title}" alt="${game.system.title}">
    <span class="system-info">${game.system.version}</span>
  `;
    if (game.release.generation < 13) {
        const details = html[0].querySelector('#game-details');
        const pip = details.querySelector('.system-info .update');
        // details.querySelector(".system").remove();
        if (pip) badge.querySelector('.system-info').insertAdjacentElement('beforeend', pip);
        heading.insertAdjacentElement('afterend', badge);
        details.insertAdjacentElement('afterend', heading);
    } else {
        const infoSection = html.querySelector('section.info');
        infoSection.insertAdjacentElement('beforeend', heading);
    }
});

Hooks.on('renderChatLog', (app, html, data) => {
    ChatMessageMarvel.onRenderChatLog(html);
});

// Core Rulebook p. 37: Ablaze & Bleeding deal 5 Health damage at the end of the affected character's turn.
// v14 public hook; only the active GM applies it, and only when the turn moves forward (A-12).
Hooks.on('combatTurnChange', onCombatTurnChange);

Hooks.once('diceSoNiceReady', async (dice3d) => {
    const texWhite = 'systems/marvel-multiverso-rpg/assets/ui/marvel-default-die.png';
    const texRed = 'systems/marvel-multiverso-rpg/assets/ui/marvel-special-die.png';
    const logoFace = 'systems/marvel-multiverso-rpg/assets/ui/marvel-special-die-with-logo.png';

    await dice3d.addTexture('marvel-white-marble', {
        name: 'Marvel Mármore Branco',
        composite: 'source-over',
        source: texWhite,
    });
    await dice3d.addTexture('marvel-red-marble', {
        name: 'Marvel Mármore Vermelho',
        composite: 'source-over',
        source: texRed,
    });

    await dice3d.addColorset(
        {
            name: 'marvel-default',
            description: 'Marvel Multiverso (Branco)',
            category: 'Marvel Multiverso RPG',
            foreground: '#111111',
            background: '#ffffff',
            outline: '#ffffff',
            edge: '#222222',
            texture: 'marvel-white-marble',
            material: 'plastic',
            font: 'Roboto Condensed',
        },
        'default'
    );

    await dice3d.addColorset(
        {
            name: 'marvel-special',
            description: 'Marvel Multiverso (Dado Marvel)',
            category: 'Marvel Multiverso RPG',
            foreground: '#ffffff',
            background: '#cd2c1e',
            outline: '#5c0000',
            edge: '#7a0000',
            texture: 'marvel-red-marble',
            material: 'plastic',
            font: 'Roboto Condensed',
        },
        'default'
    );

    dice3d.addSystem({ id: 'marvel-multiverso-rpg', name: 'Marvel Multiverso RPG' }, 'preferred');

    const marvelLabels = buildMarvelDieLabels(logoFace);
    const d6Labels = ['1', '2', '3', '4', '5', '6'];

    dice3d.addDicePreset({
        type: 'dm',
        labels: marvelLabels,
        colorset: 'marvel-special',
        system: 'marvel-multiverso-rpg',
    });
    dice3d.addDicePreset({
        type: 'd6',
        labels: d6Labels,
        colorset: 'marvel-default',
        system: 'marvel-multiverso-rpg',
    });
    // Fallback para quem usar o sistema de dados 'standard'
    dice3d.addDicePreset({
        type: 'dm',
        labels: marvelLabels,
        colorset: 'marvel-special',
        system: 'standard',
    });
    dice3d.addDicePreset({
        type: 'd6',
        labels: d6Labels,
        colorset: 'marvel-default',
        system: 'standard',
    });
});
/* -------------------------------------------- */
/*  Hotbar Macros                               */
/* -------------------------------------------- */

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {Object} data     The dropped data
 * @param {number} slot     The hotbar slot to use
 * @returns {Promise}
 */
async function createItemMacro(data, slot) {
    // First, determine if this is a valid owned item.
    if (data.type !== 'Item') return;
    if (!data.uuid.includes('Actor.') && !data.uuid.includes('Token.')) {
        return ui.notifications.warn(game.i18n.localize('MARVEL_MULTIVERSE.Macro.OnlyOwnedItems'));
    }
    // If it is, retrieve it based on the uuid.
    const item = await Item.fromDropData(data);

    // Create the macro command using the uuid.
    const command = `game.MarvelMultiverse.rollItemMacro("${data.uuid}");`;
    let macro = game.macros.find((m) => m.name === item.name && m.command === command);
    if (!macro) {
        macro = await Macro.create({
            name: item.name,
            type: 'script',
            img: item.img,
            command: command,
            flags: { 'marvel-multiverso-rpg.itemMacro': true },
        });
    }
    game.user.assignHotbarMacro(macro, slot);
    return false;
}

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {string} itemUuid
 */
function rollItemMacro(itemUuid) {
    // Reconstruct the drop data so that we can load the item.
    const dropData = {
        type: 'Item',
        uuid: itemUuid,
    };
    // Load the item from the uuid.
    Item.fromDropData(dropData).then((item) => {
        // Determine if the item loaded and if it's an owned item.
        if (!item || !item.parent) {
            const itemName = item?.name ?? itemUuid;
            return ui.notifications.warn(
                game.i18n.format('MARVEL_MULTIVERSE.Macro.ItemNotFound', { name: itemName })
            );
        }

        // Trigger the item roll
        item.roll();
    });
}

export {
    MarvelMultiverseActor,
    MarvelMultiverseItem,
    rollItemMacro,
    MARVEL_MULTIVERSE,
    models,
    dice,
    MarvelMultiverseCharacterSheet,
    MarvelMultiverseNPCSheet,
    MarvelMultiverseItemSheet,
    MarvelMultiverseItemForge,
    MarvelMultiverseCharacterWizard,
    MarvelBookApp,
    toggleMarvelBook,
    ChatMessageMarvel,
};
