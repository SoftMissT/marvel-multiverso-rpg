/**
 * Full-screen two-page Classic Dark Book for Marvel Multiverso RPG (shortcut `J`).
 * ApplicationV2 + HandlebarsApplicationMixin (Foundry VTT v14+).
 */
import {
    BOOK_LANGS,
    flattenBookPages,
    getStaticBookChapters,
    normalizeBookLang,
    searchBookChapters,
} from './book-content.mjs';
import { loadLiveBookChapters } from './book-compendium.mjs';
import { getUltimateUniverse } from '../helpers/settings.mjs';
import {
    openCombatBalancer,
    openObjectsTable,
    openPhysicsCalculator,
    openPowerTrees,
    openTNTable,
} from '../helpers/rules-tools.mjs';
import { openErrorLog } from '../helpers/error-logger.mjs';
import { MarvelMultiverseItemForge } from '../sheets/item-forge.mjs';
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
let activeBookInstance = null;
/**
 * Toggle the full-screen Marvel Multiverso Book (`J`).
 * @param {object} [options]
 * @returns {Promise<MarvelBookApp>}
 */
export async function toggleMarvelBook(options = {}) {
    if (activeBookInstance?.rendered) {
        await activeBookInstance.close();
        return activeBookInstance;
    }
    if (!activeBookInstance) {
        activeBookInstance = new MarvelBookApp(options);
    }
    await activeBookInstance.render(true);
    return activeBookInstance;
}
export class MarvelBookApp extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(options = {}) {
        super(options);
        this.bookLang = normalizeBookLang(options.lang ?? game.i18n?.lang ?? BOOK_LANGS.PT);
        this.tocOpen = false;
        this.spreadIndex = 0;
        this.totalSpreads = 1;
        this.fontSize = 15;
        this.searchQuery = '';
        this._isFlipping = false;
        this._chaptersCache = new Map();
    }
    /** @override */
    static DEFAULT_OPTIONS = {
        id: 'marvel-multiverso-book',
        classes: ['marvel-multiverse', 'mm-book-app'],
        window: {
            frame: false,
            positioned: false,
            resizable: false,
        },
        actions: {
            closeBook: MarvelBookApp.#onClose,
            toggleToc: MarvelBookApp.#onToggleToc,
            prevSpread: MarvelBookApp.#onPrevSpread,
            nextSpread: MarvelBookApp.#onNextSpread,
            fontSmaller: MarvelBookApp.#onFontSmaller,
            fontLarger: MarvelBookApp.#onFontLarger,
            setLang: MarvelBookApp.#onSetLang,
            openPage: MarvelBookApp.#onOpenPage,
            openErrorLog: MarvelBookApp.#onOpenErrorLog,
        },
    };
    /** @override */
    static PARTS = {
        book: {
            template: 'systems/marvel-multiverso-rpg/templates/book/marvel-book.hbs',
        },
    };
    async _getChapters(lang) {
        const key = normalizeBookLang(lang);
        if (this._chaptersCache.has(key)) return this._chaptersCache.get(key);
        const universeCode = getUltimateUniverse().code;
        const staticChapters = getStaticBookChapters(key, {
            universeCode,
        });
        const { compendiumChapters, customChapters } = await loadLiveBookChapters(key);
        // Order: I–V (rules & tools), VI–IX (live compendiums), X (system guide), W1+ (world chapters)
        const rulesPart = staticChapters.filter((c) => c.id !== 'ch-guide');
        const guidePart = staticChapters.filter((c) => c.id === 'ch-guide');
        const all = [...rulesPart, ...compendiumChapters, ...guidePart, ...customChapters];
        this._chaptersCache.set(key, all);
        return all;
    }
    /** @override */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const isEn = this.bookLang === BOOK_LANGS.EN;
        const allChapters = await this._getChapters(this.bookLang);
        const filteredChapters = searchBookChapters(allChapters, this.searchQuery);
        const flatPages = flattenBookPages(allChapters);
        // Annotate filtered TOC chapters with real sequential page numbers
        const pageNumByKey = new Map(flatPages.map((p) => [p.key, p.pageNumber]));
        const tocChapters = filteredChapters.map((ch) => ({
            ...ch,
            pages: (ch.pages ?? []).map((p) => ({
                ...p,
                pageNumber: pageNumByKey.get(p.key) ?? 1,
            })),
        }));
        const totalSpreads = Math.max(1, Math.ceil(flatPages.length / 2));
        this.totalSpreads = totalSpreads;
        this.spreadIndex = Math.max(0, Math.min(totalSpreads - 1, this.spreadIndex));
        const leftPage = flatPages[this.spreadIndex * 2] ?? null;
        const rightPage = flatPages[this.spreadIndex * 2 + 1] ?? null;
    const universeCode = getUltimateUniverse().code;
    return {
        ...context,
        isEn,
        isPt: !isEn,
        isGM: Boolean(game.user?.isGM),
        universeCode,
        tocOpen: this.tocOpen,
        fontSize: this.fontSize,
        searchQuery: this.searchQuery,
        tocChapters,
        hasResults: tocChapters.length > 0,
        leftPage,
        rightPage,
        spreadCurrent: this.spreadIndex + 1,
        spreadTotal: totalSpreads,
        totalPages: flatPages.length,
        canPrev: this.tocOpen ? true : this.spreadIndex > 0,
        canNext: this.tocOpen ? true : this.spreadIndex < totalSpreads - 1,
        ui: isEn
            ? {
                  brand: 'MARVEL MULTIVERSE',
                  issueBadge: `EARTH-${universeCode}`,
                  title: 'Marvel Multiverse RPG: System Book',
                  toc: 'Contents',
                  backToBook: 'Back to Book',
                  prev: 'Previous page',
                  next: 'Next page',
                  searchPlaceholder: 'Search rules, powers, conditions, origins...',
                  noResults: 'No matching pages found.',
                  spreadLabel: `Spread ${this.spreadIndex + 1} / ${totalSpreads}`,
                  pagesLabel: `${flatPages.length} pages`,
                  close: 'Close (Esc / J)',
                  errorLog: 'Error Log',
                  openSheetHint: 'Click any entry to open its Foundry sheet.',
              }
            : {
                  brand: 'MARVEL MULTIVERSO',
                  issueBadge: `TERRA-${universeCode}`,
                  title: 'Marvel Multiverso RPG: Livro do Sistema',
                  toc: 'Sumário',
                  backToBook: 'Voltar ao Livro',
                  prev: 'Página anterior',
                  next: 'Próxima página',
                  searchPlaceholder: 'Buscar regras, poderes, condições, origens...',
                  noResults: 'Nenhuma página encontrada para essa busca.',
                  spreadLabel: `Folha ${this.spreadIndex + 1} / ${totalSpreads}`,
                  pagesLabel: `${flatPages.length} páginas`,
                  close: 'Fechar (Esc / J)',
                  errorLog: 'Registro de Erros',
                  openSheetHint: 'Clique em qualquer entrada para abrir a ficha no Foundry.',
              },
    };
    }
    /** @override */
    _onRender(context, options) {
        super._onRender(context, options);
        const root = this.element;
        if (!root) return;
        // Live search input (debounced gently to keep typing smooth)
        const searchInput = root.querySelector('.mm-book-search');
        if (searchInput) {
            searchInput.addEventListener('input', (ev) => {
                this.searchQuery = ev.target.value;
                this.tocOpen = true;
                clearTimeout(this._searchTimer);
                this._searchTimer = setTimeout(() => {
                    const pos = searchInput.selectionStart ?? this.searchQuery.length;
                    this.render().then(() => {
                        const nextInput = this.element?.querySelector('.mm-book-search');
                        if (nextInput) {
                            nextInput.focus();
                            nextInput.setSelectionRange(pos, pos);
                        }
                    });
                }, 140);
            });
        }
        // Open compendium sheets when clicking an entry card
        for (const card of root.querySelectorAll('[data-open-uuid]')) {
            card.addEventListener('click', async () => {
                const uuid = card.dataset.openUuid;
                if (!uuid) return;
                const doc = await fromUuid(uuid);
                doc?.sheet?.render(true);
            });
        }
        // Interactive GM / Narrator table tool buttons inside Chapter V
        for (const btn of root.querySelectorAll('[data-book-tool]')) {
            btn.addEventListener('click', () => {
                const tool = btn.dataset.bookTool;
                if (tool === 'tn') openTNTable();
                else if (tool === 'physics') openPhysicsCalculator();
                else if (tool === 'objects') openObjectsTable();
                else if (tool === 'balancer') openCombatBalancer();
                else if (tool === 'trees') openPowerTrees();
                else if (tool === 'forge') new MarvelMultiverseItemForge().render(true);
            });
        }
        // Clicking backdrop outside the book shell closes it cleanly
        const backdrop = root.querySelector('.mm-book-backdrop');
        backdrop?.addEventListener('click', (ev) => {
            if (ev.target === backdrop) this.close();
        });
        // Keyboard navigation (Escape, Left/Right arrows, PageUp/PageDown)
        if (!this._boundKeydown) {
            this._boundKeydown = (ev) => {
                if (!this.rendered) return;
                const tag = ev.target?.tagName;
                if (ev.key === 'Escape') {
                    ev.preventDefault();
                    this.close();
                    return;
                }
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                if (ev.key === 'ArrowRight' || ev.key === 'PageDown') {
                    ev.preventDefault();
                    MarvelBookApp.#onNextSpread.call(this);
                } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
                    ev.preventDefault();
                    MarvelBookApp.#onPrevSpread.call(this);
                }
            };
            window.addEventListener('keydown', this._boundKeydown);
        }
    }
    /** @override */
    async _onClose(options) {
        if (this._boundKeydown) {
            window.removeEventListener('keydown', this._boundKeydown);
            this._boundKeydown = null;
        }
        clearTimeout(this._searchTimer);
        return super._onClose(options);
    }
    /* -------------------------------------------- */
    /*  Action Handlers                             */
    /* -------------------------------------------- */
    static #onClose() {
        this.close();
    }
    static #onToggleToc() {
        this.tocOpen = !this.tocOpen;
        this.render();
    }
    /**
     * Animate a 3D physical page turn before rendering the target spread.
     * @param {number} targetSpread
     * @param {'next'|'prev'} direction
     */
    async _flipToSpread(targetSpread, direction) {
        if (this._isFlipping) return;
        const clamped = Math.max(0, Math.min(this.totalSpreads - 1, targetSpread));
        if (!this.tocOpen && clamped === this.spreadIndex) return;

        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        const spreadEl = this.element?.querySelector('.mm-book-spread');

        if (this.tocOpen || !spreadEl || reducedMotion) {
            this.tocOpen = false;
            this.spreadIndex = clamped;
            await this.render();
            return;
        }

        this._isFlipping = true;
        try {
            const sourcePage = spreadEl.querySelector(
                direction === 'next' ? '.mm-book-page.-right' : '.mm-book-page.-left'
            );
            const leaf = document.createElement('div');
            leaf.className = `mm-book-flip-leaf -${direction}`;
            const front = document.createElement('div');
            front.className = 'mm-book-flip-face -front';
            if (sourcePage) {
                front.innerHTML = sourcePage.innerHTML;
            }
            const back = document.createElement('div');
            back.className = 'mm-book-flip-face -back';
            leaf.append(front, back);
            spreadEl.appendChild(leaf);

            // Force reflow so the CSS keyframe plays cleanly
            void leaf.offsetWidth;
            leaf.classList.add('is-turning');

            await new Promise((resolve) => setTimeout(resolve, 360));
            this.spreadIndex = clamped;
            this.tocOpen = false;
            await this.render();
        } finally {
            this._isFlipping = false;
        }
    }

    static #onPrevSpread() {
        if (this.tocOpen) {
            void this._flipToSpread(this.spreadIndex, 'prev');
            return;
        }
        if (this.spreadIndex > 0) {
            void this._flipToSpread(this.spreadIndex - 1, 'prev');
        }
    }
    static #onNextSpread() {
        if (this.tocOpen) {
            void this._flipToSpread(this.spreadIndex, 'next');
            return;
        }
        if (this.spreadIndex < this.totalSpreads - 1) {
            void this._flipToSpread(this.spreadIndex + 1, 'next');
        }
    }
    static #onFontSmaller() {
        this.fontSize = Math.max(12, this.fontSize - 1);
        this.render();
    }
    static #onFontLarger() {
        this.fontSize = Math.min(20, this.fontSize + 1);
        this.render();
    }
    static #onSetLang(_ev, target) {
        const next = normalizeBookLang(target?.dataset?.lang);
        if (next === this.bookLang) return;
        this.bookLang = next;
        this.render();
    }
    static #onOpenPage(_ev, target) {
        const pageNum = Math.max(1, Number(target?.dataset?.pageNumber) || 1);
        this.spreadIndex = Math.floor((pageNum - 1) / 2);
        this.tocOpen = false;
        this.render();
    }
    static #onOpenErrorLog() {
        openErrorLog();
    }
}
