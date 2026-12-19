import { MarvelMultiverseActorSheetBase } from './actor-sheet-base.mjs';

/**
 * Character sheet extending the shared ActorSheetV2 base.
 * @extends {MarvelMultiverseActorSheetBase}
 */
export class MarvelMultiverseCharacterSheet extends MarvelMultiverseActorSheetBase {
    /** @override */
    static DEFAULT_OPTIONS = {
        position: {
            width: 690,
            height: 980,
        },
    };

    /** @override */
    static PARTS = {
        sheet: {
            template: 'systems/marvel-multiverso-rpg/templates/actor/actor-character-sheet.hbs',
            scrollable: ['', '.window-content'],
        },
    };
}
