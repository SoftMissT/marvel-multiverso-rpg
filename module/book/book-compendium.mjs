/**
 * Live Compendium & World Journal loader for the Marvel Multiverso RPG Book (`J`).
 * Compiles live chapters from the system's native compendiums (321 Powers, 30 Origins,
 * 18 Occupations, 57 Traits, 48 Tags, 12 Weapons, 12 Objects, 6 Enemies) plus any
 * private World Journal entries placed in a folder named "Livro do Sistema" / "System Book".
 */
import { BOOK_LANGS, normalizeBookLang } from './book-content.mjs';
const PRIVATE_FOLDER_NAMES = new Set(['livro do sistema', 'system book']);

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function stripTags(html) {
    return String(html ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s*[—–]\s*/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();
}
async function loadPackDocs(packName) {
    const pack = game.packs?.get(`marvel-multiverso-rpg.${packName}`);
    if (!pack) return [];
    try {
        return await pack.getDocuments();
    } catch {
        return [];
    }
}

function renderEntryCard(doc, metaParts = [], summary = '') {
    const meta = metaParts.filter(Boolean).join(' · ');
    const shortText = summary.length > 260 ? `${summary.slice(0, 257)}…` : summary;
    return `
<article class="mm-book-entry" data-open-uuid="${esc(doc.uuid)}">
  <header class="mm-book-entry-head">
    <strong>${esc(doc.name)}</strong>
    ${meta ? `<span class="mm-book-entry-meta">${esc(meta)}</span>` : ''}
  </header>
  ${shortText ? `<p class="mm-book-entry-desc">${esc(shortText)}</p>` : ''}
</article>`;
}

function buildSimplePackPage(key, title, docs, { isEn, tags = [] } = {}) {
    const sorted = [...docs].sort((a, b) =>
        String(a.name || '').localeCompare(String(b.name || ''), isEn ? 'en' : 'pt-BR', {
            numeric: true,
        })
    );
    const body = sorted.length
        ? sorted
              .map((doc) => {
                  const meta = [];
                  if (doc.type === 'weapon' && doc.system?.range)
                      meta.push(String(doc.system.range));
                  if (doc.type === 'npc' && doc.system?.attributes?.rank?.value) {
                      meta.push(`${isEn ? 'Rank' : 'Ranque'} ${doc.system.attributes.rank.value}`);
                  }
                  const desc = stripTags(
                      doc.system?.description || doc.system?.history || doc.system?.effect || ''
                  );
                  return renderEntryCard(doc, meta, desc);
              })
              .join('')
        : `<p class="mm-book-empty">${isEn ? 'No entries available in this compendium.' : 'Nenhuma entrada disponível neste compêndio.'}</p>`;
    return {
        key,
        title: `${title} (${sorted.length})`,
        tags,
        html: `<div class="mm-book-entries">${body}</div>`,
    };
}
/**
 * Load live Chapters VI–IX from the system's compendiums + optional World Journal chapters.
 * @param {'pt-BR'|'en'} lang
 * @returns {Promise<{ compendiumChapters: Array<object>, customChapters: Array<object> }>}
 */
export async function loadLiveBookChapters(lang = BOOK_LANGS.PT) {
    const isEn = normalizeBookLang(lang) === BOOK_LANGS.EN;
    const [powers, origins, occupations, traits, tags, weapons, objects, enemies] =
        await Promise.all([
            loadPackDocs('poderes'),
            loadPackDocs('origens'),
            loadPackDocs('ocupacoes'),
            loadPackDocs('tracos'),
            loadPackDocs('tags'),
            loadPackDocs('armas'),
            loadPackDocs('objetos'),
            loadPackDocs('inimigos'),
        ]);
    // Chapter VI: Powers grouped by Power Set (1 page per set)
    const bySet = new Map();
    for (const p of powers) {
        const rawSet =
            String(p.system?.powerSet || 'Basic')
                .split(',')[0]
                .trim() || 'Basic';
        if (!bySet.has(rawSet)) bySet.set(rawSet, []);
        bySet.get(rawSet).push(p);
    }
    const powerPages = [...bySet.entries()]
        .sort(([a], [b]) => {
            if (a === 'Basic') return -1;
            if (b === 'Basic') return 1;
            return a.localeCompare(b, isEn ? 'en' : 'pt-BR');
        })
        .map(([setName, list]) => {
            const setId = CONFIG.MARVEL_MULTIVERSE?.reverseSetList?.[setName];
            const i18nKey = setId ? CONFIG.MARVEL_MULTIVERSE?.powersets?.[setId]?.i18n : null;
            const rawLocalizedSet =
                !isEn && i18nKey && game.i18n?.has(i18nKey) ? game.i18n.localize(i18nKey) : setName;
            const localizedSet = String(rawLocalizedSet).replace(/\s*[—–]\s*/g, ': ');
            const sorted = [...list].sort((a, b) =>
                String(a.name || '').localeCompare(String(b.name || ''), isEn ? 'en' : 'pt-BR', {
                    numeric: true,
                })
            );
            const entriesHtml = sorted
                .map((p) => {
                    const meta = [
                        p.system?.action ? `${isEn ? 'Action' : 'Ação'}: ${p.system.action}` : '',
                        p.system?.cost ? `${isEn ? 'Cost' : 'Custo'}: ${p.system.cost}` : '',
                        p.system?.range ? `${isEn ? 'Range' : 'Alcance'}: ${p.system.range}` : '',
                    ];
                    const desc = stripTags(p.system?.effect || p.system?.description || '');
                    return renderEntryCard(p, meta, desc);
                })
                .join('');
            return {
                key: `ch-powers:${setName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                title: `${localizedSet} (${sorted.length})`,
                tags: ['powers', 'poderes', setName, localizedSet],
                html: `<div class="mm-book-entries">${entriesHtml}</div>`,
            };
        });
    const compendiumChapters = [
        {
            id: 'ch-powers',
            roman: 'VI',
            title: isEn
                ? `Powers Compendium (${powers.length})`
                : `Compêndio de Poderes (${powers.length})`,
            subtitle: isEn
                ? 'Live catalog grouped by Power Set. Click any card to open its sheet.'
                : 'Catálogo vivo por Conjunto de Poder. Clique em qualquer poder para abrir a ficha.',
            pages: powerPages,
        },
        {
            id: 'ch-origins-occupations',
            roman: 'VII',
            title: isEn ? 'Origins & Occupations' : 'Origens & Ocupações',
            subtitle: isEn
                ? `${origins.length} Origins and ${occupations.length} Occupations from the live compendiums`
                : `${origins.length} Origens e ${occupations.length} Ocupações dos compêndios vivos`,
            pages: [
                buildSimplePackPage('ch-oo:origins', isEn ? 'Origins' : 'Origens', origins, {
                    isEn,
                    tags: ['origins', 'origens'],
                }),
                buildSimplePackPage(
                    'ch-oo:occupations',
                    isEn ? 'Occupations' : 'Ocupações',
                    occupations,
                    {
                        isEn,
                        tags: ['occupations', 'ocupacoes'],
                    }
                ),
            ],
        },
        {
            id: 'ch-traits-tags',
            roman: 'VIII',
            title: isEn ? 'Traits & Tags' : 'Traços & Tags',
            subtitle: isEn
                ? `${traits.length} Traits and ${tags.length} Tags from the live compendiums`
                : `${traits.length} Traços e ${tags.length} Tags dos compêndios vivos`,
            pages: [
                buildSimplePackPage('ch-tt:traits', isEn ? 'Traits' : 'Traços', traits, {
                    isEn,
                    tags: ['traits', 'tracos'],
                }),
                buildSimplePackPage('ch-tt:tags', 'Tags', tags, {
                    isEn,
                    tags: ['tags'],
                }),
            ],
        },
        {
            id: 'ch-arsenal-enemies',
            roman: 'IX',
            title: isEn ? 'Weapons, Objects & Enemies' : 'Armas, Objetos & Inimigos',
            subtitle: isEn
                ? `${weapons.length} Weapons, ${objects.length} Objects & ${enemies.length} Ready Enemies`
                : `${weapons.length} Armas, ${objects.length} Objetos e ${enemies.length} Inimigos prontos`,
            pages: [
                buildSimplePackPage('ch-ae:weapons', isEn ? 'Weapons' : 'Armas', weapons, {
                    isEn,
                    tags: ['weapons', 'armas'],
                }),
                buildSimplePackPage('ch-ae:objects', isEn ? 'Objects' : 'Objetos', objects, {
                    isEn,
                    tags: ['objects', 'objetos'],
                }),
                buildSimplePackPage(
                    'ch-ae:enemies',
                    isEn ? 'Enemies & NPCs' : 'Inimigos & NPCs',
                    enemies,
                    {
                        isEn,
                        tags: ['enemies', 'inimigos', 'npc'],
                    }
                ),
            ],
        },
    ];
    // Optional private World Journal chapters (folder "Livro do Sistema" / "System Book")
    const customChapters = [];
    const bookFolders = (game.folders?.contents ?? []).filter(
        (f) =>
            f.type === 'JournalEntry' &&
            PRIVATE_FOLDER_NAMES.has(
                String(f.name || '')
                    .trim()
                    .toLowerCase()
            )
    );
    if (bookFolders.length > 0) {
        const folderIds = new Set(bookFolders.map((f) => f.id));
        const entries = (game.journal?.contents ?? [])
            .filter(
                (j) => folderIds.has(j.folder?.id) && j.testUserPermission?.(game.user, 'OBSERVER')
            )
            .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
        entries.forEach((entry, idx) => {
            const pages = (entry.pages?.contents ?? [])
                .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
                .map((pg) => ({
                    key: `world:${entry.id}:${pg.id}`,
                    title: pg.name,
                    tags: ['world', 'custom', entry.name],
                    html:
                        pg.type === 'image' && pg.src
                            ? `<figure class="mm-book-figure"><img src="${esc(pg.src)}" alt="${esc(pg.name)}" /></figure>`
                            : String(pg.text?.content || ''),
                }));
            if (pages.length > 0) {
                customChapters.push({
                    id: `world-${entry.id}`,
                    roman: `W${idx + 1}`,
                    title: entry.name,
                    subtitle: isEn ? 'World Book Chapter' : 'Capítulo do Mundo',
                    pages,
                });
            }
        });
    }
    return {
        compendiumChapters,
        customChapters,
    };
}
