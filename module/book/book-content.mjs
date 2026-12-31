/**
 * Bilingual (PT-BR & EN) structured rules reference chapters and pure search/pagination
 * helpers for the Marvel Multiverso RPG Book (shortcut `J`).
 * Zero Foundry globals, unit-testable directly in Node.
 */
export const BOOK_LANGS = Object.freeze({
    PT: 'pt-BR',
    EN: 'en',
});
/**
 * Normalize a language tag to `'pt-BR'` or `'en'`.
 * @param {unknown} raw
 * @returns {'pt-BR'|'en'}
 */
export function normalizeBookLang(raw) {
    const s = String(raw ?? '')
        .trim()
        .toLowerCase();
    return s.startsWith('en') ? BOOK_LANGS.EN : BOOK_LANGS.PT;
}
/**
 * Strip accents and lowercase for accent-insensitive search.
 * @param {unknown} text
 * @returns {string}
 */
export function normalizeSearchText(text) {
    return String(text ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}
/**
 * Return the built-in structured reference chapters (Chapters I–V and X) in PT-BR or EN.
 * Chapters VI–IX are populated live from the system's compendiums by `book-compendium.mjs`.
 * @param {'pt-BR'|'en'} lang
 * @param {{ universeCode?: string }} [opts]
 * @returns {Array<object>}
 */
export function getStaticBookChapters(lang = BOOK_LANGS.PT, { universeCode = '616' } = {}) {
    const isEn = normalizeBookLang(lang) === BOOK_LANGS.EN;
    const u = String(universeCode || '616');
    if (isEn) {
        return [
            {
                id: 'ch-d616',
                roman: 'I',
                title: 'd616 System & Marvel Die',
                subtitle: 'Core dice mechanics, Fantastic results, Edge & Trouble',
                pages: [
                    {
                        key: 'ch-d616:core',
                        title: 'The d616 Roll & Marvel Die',
                        tags: ['d616', 'marvel die', 'fantastic', 'ultimate', 'roll'],
                        html: `
<p>Every action check rolls <strong>three six-sided dice</strong>: two standard d6 and one central <strong>Marvel Die (1dm)</strong>, plus the relevant Ability score (<code>{1d6, 1dm, 1d6} + Ability</code>).</p>
<h4>Marvel Die &amp; Fantastic Success</h4>
<ul>
  <li>The Marvel face (<strong>M</strong>, face <code>${u[1] ?? '1'}</code> in Earth-${u}) counts as <strong>6</strong> and triggers a <strong>Fantastic</strong> result when the check meets or beats the Target Number (TN).</li>
  <li><strong>Ultimate Fantastic:</strong> rolling the configured universe sequence (currently <strong>Earth-${u}</strong>) without Trouble grants an Ultimate Fantastic result.</li>
  <li><strong>Fantastic Failure:</strong> rolling <strong>1-M-1</strong> triggers a Fantastic Failure even with the M face.</li>
</ul>
<h4>Target Numbers (TN)</h4>
<p>Compare the total against the target's Defense score (in combat) or an Action TN set by the Narrator based on difficulty and Rank.</p>`,
                    },
                    {
                        key: 'ch-d616:edge-trouble',
                        title: 'Edge, Trouble & Rerolls',
                        tags: ['edge', 'trouble', 'reroll', 'advantage', 'disadvantage'],
                        html: `
<p><strong>Edge</strong> lets you reroll one die of your choice and keep the better result. <strong>Trouble</strong> forces you to reroll one die and keep the worse result.</p>
<ul>
  <li><strong>1-for-1 Cancellation:</strong> Each Edge cancels one Trouble before rolling. Only net Edge or net Trouble applies.</li>
  <li><strong>Chat Reroll Limit:</strong> In the system chat card, each roll supports up to <strong>3 Edge</strong> and <strong>3 Trouble</strong> rerolls.</li>
  <li><strong>Auto-Edge &amp; Conditions:</strong> Ability Edge flags, Offensive Team Maneuver Lv. 1, and target conditions automatically compute net Edge/Trouble.</li>
</ul>`,
                    },
                ],
            },
            {
                id: 'ch-creation',
                roman: 'II',
                title: 'Character Creation & Ranks',
                subtitle: 'Ranks 1 to 6, Rank X, Ability budgets, Powers, Health & Focus',
                pages: [
                    {
                        key: 'ch-creation:budgets',
                        title: 'Rank Budgets & Vitals',
                        tags: [
                            'rank',
                            'creation',
                            'budget',
                            'health',
                            'focus',
                            'karma',
                            'abilities',
                        ],
                        html: `
<p>A character's <strong>Rank (1 to 6, or Cosmic Rank X)</strong> governs their starting budgets and power ceiling:</p>
<table class="mm-book-table">
  <thead><tr><th>Resource / Limit</th><th>Formula</th></tr></thead>
  <tbody>
    <tr><td>Ability Points</td><td><strong>Rank × 5</strong> (max per Ability: <strong>Rank + 3</strong>)</td></tr>
    <tr><td>Starting Powers</td><td><strong>Rank × 4</strong> (+ Thematic Bonus if using fewer non-Basic sets than Rank)</td></tr>
    <tr><td>Extra Traits</td><td><strong>+1 Trait per Rank</strong> (plus Origin &amp; Occupation traits)</td></tr>
    <tr><td>Health Max</td><td><strong>Resilience × 30</strong> (minimum 10)</td></tr>
    <tr><td>Focus Max</td><td><strong>Vigilance × 30</strong> (minimum 10)</td></tr>
    <tr><td>Karma Max</td><td><strong>Equal to Rank</strong> (plus Trait/Effect bonuses)</td></tr>
    <tr><td>Defense Score</td><td><strong>10 + Ability Score</strong></td></tr>
  </tbody>
</table>`,
                    },
                    {
                        key: 'ch-creation:abilities-movement',
                        title: 'Abilities, Sizes & Movement',
                        tags: [
                            'melee',
                            'agility',
                            'resilience',
                            'vigilance',
                            'ego',
                            'logic',
                            'speed',
                            'size',
                        ],
                        html: `
<h4>The Six Abilities (M.A.R.V.E.L.)</h4>
<ul>
  <li><strong>Melee (MLE):</strong> Close combat, lifting, physical force.</li>
  <li><strong>Agility (AGL):</strong> Ranged attacks, dodging, acrobatics, speed bonus (+1 Run per 5 Agility).</li>
  <li><strong>Resilience (RES):</strong> Toughness, Health pool, resisting physical trauma.</li>
  <li><strong>Vigilance (VIG):</strong> Initiative, awareness, Focus pool.</li>
  <li><strong>Ego (EGO):</strong> Willpower, persuasion, ego-based powers.</li>
  <li><strong>Logic (LOG):</strong> Intellect, tech, science, logic-based powers.</li>
</ul>
<h4>Derived Speeds</h4>
<p>Base Run Speed starts at <strong>5 spaces</strong> (+1 per 5 Agility). Climb, Jump, and Swim default to <strong>half Run Speed (rounded up)</strong> unless modified by powers or size.</p>`,
                    },
                ],
            },
            {
                id: 'ch-combat',
                roman: 'III',
                title: 'Combat, Damage & Recovery',
                subtitle: 'Initiative, Damage Multiplier, Karma, Team Maneuvers & Rest',
                pages: [
                    {
                        key: 'ch-combat:flow',
                        title: 'Initiative, Attacks & Damage',
                        tags: ['combat', 'initiative', 'damage', 'multiplier', 'dr', 'reduction'],
                        html: `
<ul>
  <li><strong>Initiative:</strong> <code>{1d6, 1dm, 1d6} + Vigilance</code> (with Edge/Trouble from Initiative traits or Surprised).</li>
  <li><strong>Damage Formula:</strong> <code>(Marvel Die × Damage Multiplier) + Ability Score</code>. A <strong>Fantastic</strong> hit doubles total damage (and triggers special power effects).</li>
  <li><strong>Damage Reduction (DR):</strong> Subtracts from the attacker's Damage Multiplier before multiplying (Health DR for Health damage; Focus DR for Focus damage).</li>
  <li><strong>Thresholds:</strong> Reaching <strong>0 Health/Focus</strong> inflicts <em>Unconscious / Demoralized</em>; reaching <strong>−Max</strong> inflicts <em>Dead / Shattered</em>.</li>
</ul>`,
                    },
                    {
                        key: 'ch-combat:karma-rest',
                        title: 'Karma, Team Maneuvers & Rest',
                        tags: ['karma', 'team maneuver', 'rest', 'sleep', 'recovery'],
                        html: `
<h4>Spending Karma</h4>
<ul>
  <li>Grant <strong>Edge</strong> on an action check.</li>
  <li>Roll a <strong>Recovery Check</strong> (Resilience for Health, Vigilance for Focus vs. TN 10) to recover vital points.</li>
</ul>
<h4>Team Maneuvers (Levels 1 to 3)</h4>
<p>Activated at the start of a combat round, granting Offensive, Defensive, or Rally benefits for that round (including Level 3 forced Fantastic on eligible attacks).</p>
<h4>Rest &amp; Sleep</h4>
<ul>
  <li><strong>Short Rest:</strong> Recovers <strong>Rank</strong> Health and Focus per hour (does not change Karma).</li>
  <li><strong>8-Hour Sleep:</strong> Recovers <strong>2 × Rank</strong> per hour and resets Karma to Rank max.</li>
</ul>`,
                    },
                ],
            },
            {
                id: 'ch-conditions',
                roman: 'IV',
                title: 'The 16 Official Conditions',
                subtitle: 'Status effects & automated Foundry system behaviors',
                pages: [
                    {
                        key: 'ch-conditions:list-a',
                        title: 'Conditions (A to I)',
                        tags: [
                            'conditions',
                            'status',
                            'ablaze',
                            'bleeding',
                            'blind',
                            'deafened',
                            'demoralized',
                            'grabbed',
                            'invisible',
                        ],
                        html: `
<table class="mm-book-table">
  <thead><tr><th>Condition</th><th>Effect &amp; Automation</th></tr></thead>
  <tbody>
    <tr><td><strong>Ablaze</strong></td><td>Takes <strong>5 Health damage</strong> at end of turn (automated tick + persistent flame FX).</td></tr>
    <tr><td><strong>Bleeding</strong></td><td>Takes <strong>5 Health damage</strong> at end of turn; auto-clears upon recovering 1+ Health.</td></tr>
    <tr><td><strong>Blind</strong></td><td>Speed halved (automated); automatic Trouble on sight-dependent checks.</td></tr>
    <tr><td><strong>Dead</strong></td><td>Incapacitated / defeated (auto-applied at −Max Health).</td></tr>
    <tr><td><strong>Deafened</strong></td><td>Cannot hear; fails hearing-based Vigilance checks.</td></tr>
    <tr><td><strong>Demoralized</strong></td><td>Trouble on all action checks (auto-applied at 0 Focus).</td></tr>
    <tr><td><strong>Grabbed</strong></td><td>Movement reduced to <strong>0</strong> (automated) until escaping the grapple.</td></tr>
    <tr><td><strong>Invisible</strong></td><td>Concealed from sight; grants visual stealth and combat advantages.</td></tr>
  </tbody>
</table>`,
                    },
                    {
                        key: 'ch-conditions:list-b',
                        title: 'Conditions (P to U)',
                        tags: [
                            'conditions',
                            'status',
                            'paralyzed',
                            'pinned',
                            'prone',
                            'shattered',
                            'stunned',
                            'surprised',
                            'troubled',
                            'unconscious',
                        ],
                        html: `
<table class="mm-book-table">
  <thead><tr><th>Condition</th><th>Effect &amp; Automation</th></tr></thead>
  <tbody>
    <tr><td><strong>Paralyzed</strong></td><td>Speed <strong>0</strong>; Agility Defense becomes <strong>10</strong> vs. ranged; close attacks auto-hit.</td></tr>
    <tr><td><strong>Pinned</strong></td><td>Movement <strong>0</strong> and Trouble on Melee/Agility checks (automated).</td></tr>
    <tr><td><strong>Prone</strong></td><td>On the ground; close attackers gain Edge while ranged attackers suffer Trouble.</td></tr>
    <tr><td><strong>Shattered</strong></td><td>Mentally broken / incapacitated (auto-applied at −Max Focus).</td></tr>
    <tr><td><strong>Stunned</strong></td><td>Cannot take actions until recovery.</td></tr>
    <tr><td><strong>Surprised</strong></td><td>Trouble on Initiative checks (automated).</td></tr>
    <tr><td><strong>Troubled</strong></td><td>General Trouble applied to action checks.</td></tr>
    <tr><td><strong>Unconscious</strong></td><td>All Defenses become <strong>10</strong> (automated); close attacks auto-hit.</td></tr>
  </tbody>
</table>`,
                    },
                ],
            },
            {
                id: 'ch-tables',
                roman: 'V',
                title: 'Narrator Tables & Foundry Tools',
                subtitle: 'Quick shortcuts to TN, Physics, Objects, Balancer & Power Trees',
                pages: [
                    {
                        key: 'ch-tables:tools',
                        title: 'Interactive Table Tools',
                        tags: [
                            'tn',
                            'physics',
                            'knockback',
                            'objects',
                            'balancer',
                            'power trees',
                            'gm',
                        ],
                        html: `
<p>Open any built-in Narrator calculator or reference window directly from this book:</p>
<div class="mm-book-tools-grid">
  <button type="button" class="mm-book-tool-btn" data-book-tool="tn"><i class="fas fa-bullseye"></i> Target Numbers (TN)</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="physics"><i class="fas fa-meteor"></i> Fall &amp; Knockback</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="objects"><i class="fas fa-cubes"></i> Objects &amp; Durability</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="balancer"><i class="fas fa-scale-balanced"></i> Combat Balancer</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="trees"><i class="fas fa-diagram-project"></i> Power Trees</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="forge"><i class="fas fa-hammer"></i> Marvel Forge</button>
</div>
<h4>Focus Spending Rules</h4>
<p>A character cannot spend more than <strong>5 × Rank Focus</strong> on a single power use, and cannot voluntarily spend Focus below <strong>1</strong>. Both limits are enforced automatically on every power roll.</p>`,
                    },
                ],
            },
            {
                id: 'ch-guide',
                roman: 'X',
                title: 'Foundry VTT System Guide',
                subtitle: 'Civilian/Suit toggle, Token VFX, Dark Mode & Custom World Chapters',
                pages: [
                    {
                        key: 'ch-guide:features',
                        title: 'Shortcuts & System Features',
                        tags: [
                            'shortcuts',
                            'civilian',
                            'suit',
                            'fx',
                            'teleport',
                            'dark mode',
                            'journal',
                        ],
                        html: `
<ul>
  <li><strong>Book Shortcut (<code>J</code>):</strong> Press <code>J</code> anywhere on the canvas to open or close this book; use <code>←</code> / <code>→</code> to flip spreads and <code>Esc</code> to close.</li>
  <li><strong>Civilian ↔ Suit Toggle:</strong> Use the chamfered toggle under any Character or NPC portrait to switch between 4 independent slots (Suit/Civilian Portrait &amp; Token) plus token display name.</li>
  <li><strong>Token Visual Effects (FX):</strong> Powers trigger automatic Teleport (interactive map target), 14 Elemental beams/bursts, and persistent condition overlays (native PIXI engine, automatically upgraded if Sequencer + JB2A / Token Magic FX are active).</li>
  <li><strong>Private World Chapters:</strong> Create a Journal Folder named <code>System Book</code> or <code>Livro do Sistema</code> in your world. Every Journal Entry inside appears automatically as an extra chapter here (respecting GM/player permissions).</li>
</ul>`,
                    },
                ],
            },
        ];
    }
    // --- PT-BR (Default) ---
    return [
        {
            id: 'ch-d616',
            roman: 'I',
            title: 'Sistema d616 & Dado Marvel',
            subtitle: 'Mecânica central de dados, Fantástico, Ultimate, Vantagem e Problema',
            pages: [
                {
                    key: 'ch-d616:core',
                    title: 'A Rolagem d616 e o Dado Marvel',
                    tags: ['d616', 'dado marvel', 'fantastico', 'ultimate', 'rolagem'],
                    html: `
<p>Todo teste de ação rola <strong>três dados de seis faces</strong>: dois d6 comuns e um <strong>Dado Marvel (1dm)</strong> central, somados ao valor do Atributo correspondente (<code>{1d6, 1dm, 1d6} + Atributo</code>).</p>
<h4>Dado Marvel e Sucesso Fantástico</h4>
<ul>
  <li>A face Marvel (<strong>M</strong>, face <code>${u[1] ?? '1'}</code> na Terra-${u}) vale <strong>6</strong> e ativa um resultado <strong>Fantástico</strong> sempre que o total iguala ou supera o Número-Alvo (TN).</li>
  <li><strong>Sucesso Ultimate:</strong> tirar a sequência do universo configurado (atualmente <strong>Terra-${u}</strong>) sem Problema ativo gera um Sucesso Ultimate.</li>
  <li><strong>Falha Fantástica:</strong> rolar <strong>1-M-1</strong> resulta em Falha Fantástica mesmo com a face M.</li>
</ul>
<h4>Número-Alvo (TN)</h4>
<p>Compare o total com a Defesa do alvo (em combate) ou com o TN definido pelo Narrador conforme dificuldade e Ranque.</p>`,
                },
                {
                    key: 'ch-d616:edge-trouble',
                    title: 'Vantagem (Edge), Problema (Trouble) e Rerrolagens',
                    tags: ['vantagem', 'edge', 'problema', 'trouble', 'rerrolagem'],
                    html: `
<p><strong>Vantagem (Edge)</strong> permite rerrolar um dado à escolha e ficar com o melhor resultado. <strong>Problema (Trouble)</strong> obriga a rerrolar um dado e ficar com o pior resultado.</p>
<ul>
  <li><strong>Cancelamento 1 para 1:</strong> cada Vantagem cancela um Problema antes da rolagem; aplica-se apenas o saldo líquido.</li>
  <li><strong>Limite no Chat:</strong> no cartão de rolagem do sistema, cada teste permite até <strong>3 rerrolagens de Edge</strong> e <strong>3 de Trouble</strong>.</li>
  <li><strong>Automação:</strong> flags de Vantagem em atributos, Manobra Ofensiva Nv. 1 e condições do alvo calculam automaticamente o saldo líquido.</li>
</ul>`,
                },
            ],
        },
        {
            id: 'ch-creation',
            roman: 'II',
            title: 'Criação de Personagem & Ranques',
            subtitle: 'Ranques 1 a 6, Ranque X Cósmico, orçamento de pontos, Saúde e Foco',
            pages: [
                {
                    key: 'ch-creation:budgets',
                    title: 'Orçamentos por Ranque e Recursos Vitais',
                    tags: ['ranque', 'criacao', 'orcamento', 'saude', 'foco', 'karma', 'atributos'],
                    html: `
<p>O <strong>Ranque (1 a 6 ou Ranque X Cósmico)</strong> define os orçamentos iniciais e o teto de poder do personagem:</p>
<table class="mm-book-table">
  <thead><tr><th>Recurso / Limite</th><th>Fórmula</th></tr></thead>
  <tbody>
    <tr><td>Pontos de Atributo</td><td><strong>Ranque × 5</strong> (teto por Atributo: <strong>Ranque + 3</strong>)</td></tr>
    <tr><td>Poderes Iniciais</td><td><strong>Ranque × 4</strong> (+ Bônus Temático se usar menos conjuntos não-Básicos que o Ranque)</td></tr>
    <tr><td>Traços Extras</td><td><strong>+1 Traço por Ranque</strong> (além dos da Origem e Ocupação)</td></tr>
    <tr><td>Saúde Máxima</td><td><strong>Resiliência × 30</strong> (mínimo 10)</td></tr>
    <tr><td>Foco Máximo</td><td><strong>Vigilância × 30</strong> (mínimo 10)</td></tr>
    <tr><td>Karma Máximo</td><td><strong>Igual ao Ranque</strong> (mais bônus de Traços/Efeitos)</td></tr>
    <tr><td>Defesa do Atributo</td><td><strong>10 + Valor do Atributo</strong></td></tr>
  </tbody>
</table>`,
                },
                {
                    key: 'ch-creation:abilities-movement',
                    title: 'Os 6 Atributos, Tamanhos e Deslocamento',
                    tags: [
                        'corpo a corpo',
                        'agilidade',
                        'resiliencia',
                        'vigilancia',
                        'ego',
                        'logica',
                        'deslocamento',
                        'tamanho',
                    ],
                    html: `
<h4>Os Seis Atributos (M.A.R.V.E.L.)</h4>
<ul>
  <li><strong>Corpo a Corpo (MLE):</strong> ataques corpo a corpo, força física e levantamento.</li>
  <li><strong>Agilidade (AGL):</strong> ataques à distância, esquiva, acrobacia e bônus de corrida (+1 Correr a cada 5 de Agilidade).</li>
  <li><strong>Resiliência (RES):</strong> vigor físico, total de Saúde e resistência a trauma.</li>
  <li><strong>Vigilância (VIG):</strong> Iniciativa, percepção e total de Foco.</li>
  <li><strong>Ego (EGO):</strong> força de vontade, persuasão e poderes de Ego.</li>
  <li><strong>Lógica (LOG):</strong> intelecto, ciência, tecnologia e poderes de Lógica.</li>
</ul>
<h4>Deslocamentos Derivados</h4>
<p>Correr base inicia em <strong>5 espaços</strong> (+1 por 5 de Agilidade). Escalar, Saltar e Nadar correspondem a <strong>metade de Correr (arredondado para cima)</strong>, salvo poderes ou tamanho.</p>`,
                },
            ],
        },
        {
            id: 'ch-combat',
            roman: 'III',
            title: 'Combate, Dano & Recuperação',
            subtitle: 'Iniciativa, Multiplicador de Dano, Karma, Manobras em Equipe e Descanso',
            pages: [
                {
                    key: 'ch-combat:flow',
                    title: 'Iniciativa, Ataques e Cálculo de Dano',
                    tags: ['combate', 'iniciativa', 'dano', 'multiplicador', 'rd', 'reducao'],
                    html: `
<ul>
  <li><strong>Iniciativa:</strong> <code>{1d6, 1dm, 1d6} + Vigilância</code> (com Vantagem/Problema de traços ou condição Surpreso).</li>
  <li><strong>Fórmula de Dano:</strong> <code>(Dado Marvel × Multiplicador) + Atributo</code>. Um acerto <strong>Fantástico</strong> dobra o dano total e ativa efeitos especiais do poder.</li>
  <li><strong>Redução de Dano (RD):</strong> reduz o Multiplicador do atacante antes da multiplicação (RD de Saúde contra dano de Saúde; RD de Foco contra dano de Foco).</li>
  <li><strong>Limiares:</strong> chegar a <strong>0 Saúde/Foco</strong> aplica <em>Inconsciente / Desmoralizado</em>; chegar a <strong>−Máximo</strong> aplica <em>Morto / Destroçado</em>.</li>
</ul>`,
                },
                {
                    key: 'ch-combat:karma-rest',
                    title: 'Karma, Manobras em Equipe e Descanso',
                    tags: ['karma', 'manobra', 'equipe', 'descanso', 'sono', 'recuperacao'],
                    html: `
<h4>Ações de Karma</h4>
<ul>
  <li>Conceder <strong>Vantagem (Edge)</strong> em um teste de ação.</li>
  <li>Rolar <strong>Teste de Recuperação</strong> (Resiliência para Saúde ou Vigilância para Foco contra TN 10).</li>
</ul>
<h4>Manobras em Equipe (Níveis 1 a 3)</h4>
<p>Ativadas no início da rodada de combate, concedendo bônus Ofensivos, Defensivos ou de Reagrupamento na rodada (incluindo Fantástico forçado no Nível 3 Ofensivo).</p>
<h4>Descanso e Sono</h4>
<ul>
  <li><strong>Repouso:</strong> recupera <strong>Ranque</strong> por hora em Saúde e Foco (não altera Karma).</li>
  <li><strong>Sono de 8h:</strong> recupera <strong>2 × Ranque</strong> por hora e repõe/ajusta o Karma para o máximo do Ranque.</li>
</ul>`,
                },
            ],
        },
        {
            id: 'ch-conditions',
            roman: 'IV',
            title: 'As 16 Condições Oficiais',
            subtitle: 'Efeitos de status e automações ativas no sistema',
            pages: [
                {
                    key: 'ch-conditions:list-a',
                    title: 'Condições (A a I)',
                    tags: [
                        'condicoes',
                        'status',
                        'em chamas',
                        'incendiado',
                        'sangrando',
                        'cego',
                        'surdo',
                        'desmoralizado',
                        'agarrado',
                        'invisivel',
                    ],
                    html: `
<table class="mm-book-table">
  <thead><tr><th>Condição</th><th>Efeito &amp; Automação</th></tr></thead>
  <tbody>
    <tr><td><strong>Em Chamas (Ablaze)</strong></td><td>Sofre <strong>5 de dano na Saúde</strong> no fim do turno (tick automático + FX de chamas).</td></tr>
    <tr><td><strong>Sangrando (Bleeding)</strong></td><td>Sofre <strong>5 de dano na Saúde</strong> no fim do turno; estanca sozinho ao curar 1+ Saúde.</td></tr>
    <tr><td><strong>Cego (Blind)</strong></td><td>Deslocamento reduzido à metade (automático); Problema em testes visuais.</td></tr>
    <tr><td><strong>Morto (Dead)</strong></td><td>Incapacitado / derrotado (aplicado automaticamente em −Saúde Máx.).</td></tr>
    <tr><td><strong>Surdo (Deafened)</strong></td><td>Não ouve; falha em testes de Vigilância baseados em audição.</td></tr>
    <tr><td><strong>Desmoralizado</strong></td><td>Problema em todos os testes de ação (aplicado em 0 Foco).</td></tr>
    <tr><td><strong>Agarrado (Grabbed)</strong></td><td>Deslocamento reduzido a <strong>0</strong> (automático) até escapar.</td></tr>
    <tr><td><strong>Invisível (Invisible)</strong></td><td>Oculto da visão; vantagens de furtividade e combate.</td></tr>
  </tbody>
</table>`,
                },
                {
                    key: 'ch-conditions:list-b',
                    title: 'Condições (P a U)',
                    tags: [
                        'condicoes',
                        'status',
                        'paralisado',
                        'imobilizado',
                        'caido',
                        'destrocado',
                        'atordoado',
                        'surpreso',
                        'inconsciente',
                    ],
                    html: `
<table class="mm-book-table">
  <thead><tr><th>Condição</th><th>Efeito &amp; Automação</th></tr></thead>
  <tbody>
    <tr><td><strong>Paralisado</strong></td><td>Deslocamento <strong>0</strong>; Defesa de Agilidade vira <strong>10</strong> contra ataques à distância; corpo a corpo acerta automático.</td></tr>
    <tr><td><strong>Imobilizado (Pinned)</strong></td><td>Deslocamento <strong>0</strong> e Problema em Corpo a Corpo e Agilidade (automático).</td></tr>
    <tr><td><strong>Caído (Prone)</strong></td><td>No chão; ataques corpo a corpo ganham Vantagem, ataques à distância sofrem Problema.</td></tr>
    <tr><td><strong>Destroçado (Shattered)</strong></td><td>Mentalmente quebrado / incapacitado (aplicado em −Foco Máx.).</td></tr>
    <tr><td><strong>Atordoado (Stunned)</strong></td><td>Não pode realizar ações até se recuperar.</td></tr>
    <tr><td><strong>Surpreso (Surprised)</strong></td><td>Problema em testes de Iniciativa (automático).</td></tr>
    <tr><td><strong>Com Problema (Troubled)</strong></td><td>Problema geral aplicado aos testes de ação.</td></tr>
    <tr><td><strong>Inconsciente</strong></td><td>Todas as Defesas viram <strong>10</strong> (automático); ataques corpo a corpo acertam automático.</td></tr>
  </tbody>
</table>`,
                },
            ],
        },
        {
            id: 'ch-tables',
            roman: 'V',
            title: 'Tabelas de Mesa & Ferramentas do Mestre',
            subtitle: 'Atalhos diretos para TN, Física, Objetos, Balanceador e Árvores',
            pages: [
                {
                    key: 'ch-tables:tools',
                    title: 'Ferramentas Interativas do Narrador',
                    tags: [
                        'tn',
                        'fisica',
                        'queda',
                        'empurrao',
                        'objetos',
                        'balanceador',
                        'arvores',
                        'forja',
                    ],
                    html: `
<p>Abra qualquer calculadora ou tabela interativa do sistema diretamente por este livro:</p>
<div class="mm-book-tools-grid">
  <button type="button" class="mm-book-tool-btn" data-book-tool="tn"><i class="fas fa-bullseye"></i> Números-Alvo (TN)</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="physics"><i class="fas fa-meteor"></i> Queda &amp; Empurrão</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="objects"><i class="fas fa-cubes"></i> Objetos &amp; Resistência</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="balancer"><i class="fas fa-scale-balanced"></i> Balanceador de Combate</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="trees"><i class="fas fa-diagram-project"></i> Árvores de Poderes</button>
  <button type="button" class="mm-book-tool-btn" data-book-tool="forge"><i class="fas fa-hammer"></i> Forja Marvel</button>
</div>
<h4>Regras de Gasto de Foco</h4>
<p>Um personagem não pode gastar mais de <strong>5 × Ranque de Foco</strong> em um único uso de poder e nunca pode reduzir voluntariamente o Foco abaixo de <strong>1</strong>. Ambas as travas são aplicadas automaticamente pelo sistema.</p>`,
                },
            ],
        },
        {
            id: 'ch-guide',
            roman: 'X',
            title: 'Guia do Sistema no Foundry',
            subtitle: 'Troca Civil/Traje, FX nos Tokens, Modo Escuro e Capítulos Locais',
            pages: [
                {
                    key: 'ch-guide:features',
                    title: 'Atalhos e Recursos da Mesa',
                    tags: ['atalhos', 'civil', 'traje', 'fx', 'teleporte', 'modo escuro', 'diario'],
                    html: `
<ul>
  <li><strong>Atalho do Livro (<code>J</code>):</strong> pressione <code>J</code> no mapa para abrir/fechar este livro; use <code>←</code> / <code>→</code> para virar folhas e <code>Esc</code> para fechar.</li>
  <li><strong>Troca Civil ↔ Traje:</strong> use o botão chanfrado sob o retrato (Personagem e NPC) para alternar entre 4 slots separados (Retrato/Token de Traje e Civil) e nome do token.</li>
  <li><strong>Efeitos Visuais nos Tokens (FX):</strong> poderes disparam Teleporte BAMF (com mira no mapa), 14 raios/explosões elementais e condições persistentes (motor PIXI nativo, ou Sequencer + JB2A / Token Magic FX quando instalados).</li>
  <li><strong>Capítulos Privados do Mundo:</strong> crie uma pasta de Diários chamada <code>Livro do Sistema</code> ou <code>System Book</code> no mundo. Cada Diário lá dentro entra automaticamente como capítulo extra neste livro (respeitando permissões de GM/jogador).</li>
</ul>`,
                },
            ],
        },
    ];
}
/**
 * Flatten all chapters into a sequential 1-based page list for book spread navigation.
 * @param {Array<object>} chapters
 * @returns {Array<object>}
 */
export function flattenBookPages(chapters = []) {
    const out = [];
    let num = 1;
    for (const ch of chapters) {
        const pages = ch.pages ?? [];
        pages.forEach((p, idx) => {
            out.push({
                ...p,
                chapterId: ch.id,
                chapterRoman: ch.roman,
                chapterTitle: ch.title,
                chapterSubtitle: ch.subtitle || '',
                isChapterStart: idx === 0,
                pageNumber: num++,
            });
        });
    }
    return out;
}
/**
 * Filter chapters/pages by an accent-insensitive search query.
 * @param {Array<object>} chapters
 * @param {string} query
 * @returns {Array<object>}
 */
export function searchBookChapters(chapters = [], query = '') {
    const q = normalizeSearchText(query).trim();
    if (!q) return chapters;
    const result = [];
    for (const ch of chapters) {
        const chMatch = normalizeSearchText(`${ch.title} ${ch.subtitle ?? ''}`).includes(q);
        const matchedPages = (ch.pages ?? []).filter((p) => {
            if (chMatch) return true;
            const hay = normalizeSearchText(
                `${p.title} ${(p.tags ?? []).join(' ')} ${String(p.html ?? '').replace(/<[^>]+>/g, ' ')}`
            );
            return hay.includes(q);
        });
        if (matchedPages.length > 0) {
            result.push({
                ...ch,
                pages: matchedPages,
            });
        }
    }
    return result;
}
