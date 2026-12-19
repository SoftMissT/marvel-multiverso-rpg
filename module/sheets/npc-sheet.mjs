import { MarvelMultiverseActorSheetBase } from './actor-sheet-base.mjs';

/**
 * NPC sheet extending the shared ActorSheetV2 base.
 * @extends {MarvelMultiverseActorSheetBase}
 */
export class MarvelMultiverseNPCSheet extends MarvelMultiverseActorSheetBase {
    /** @override */
    static DEFAULT_OPTIONS = {
        position: {
            width: 800,
            height: 760,
        },
    };

    /** @override */
    static PARTS = {
        sheet: {
            template: 'systems/marvel-multiverso-rpg/templates/actor/actor-npc-sheet.hbs',
            scrollable: ['', '.window-content'],
        },
    };
}
