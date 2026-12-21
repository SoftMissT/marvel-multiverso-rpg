import { getMarvelFantasticFace } from './settings.mjs';
import { MARVEL_MULTIVERSE } from '../config.mjs';

const { DialogV2 } = foundry.applications.api;

/**
 * Open a PT-BR reference dialog with Objects, Sizes & Plowing Through Things (Core Rulebook p. 39–41).
 */
export async function openObjectsTable() {
    const rows = MARVEL_MULTIVERSE.plowingThresholds
        .map(
            (r) =>
                `<tr><td><strong>${r.name}</strong></td><td style="text-align:center;">${r.damage}</td><td>${r.notes}</td></tr>`
        )
        .join('');
    const content = `
    <div style="font-size:13px;line-height:1.45;">
      <p><strong>Carregar / Arremessar (p. 39–40):</strong> um personagem pode erguer, carregar, balançar ou arremessar qualquer objeto do <strong>seu tamanho ou menor</strong> (alcance base: 5 espaços). Com teste Desafiador de Corpo a Corpo, pode apenas erguer 1 tamanho acima. Cada nível de <em>Poderoso (Mighty)</em> ou traço <em>Grande (Big)</em> conta como +1 categoria de tamanho.</p>
      <p><strong>Atravessando Obstáculos (Knockback, p. 41):</strong> em Sucesso Fantástico corpo a corpo com <em>Mighty</em>, o alvo é arremessado <strong>5 × Multiplicador de Dano</strong> espaços. Subtraia o limite abaixo do dano inicial a cada barreira atravessada (sem dano extra ao alvo):</p>
      <table style="width:100%;border-collapse:collapse;margin-top:8px;">
        <thead><tr><th style="text-align:left;">Obstáculo</th><th style="text-align:center;">Limite</th><th style="text-align:left;">Exemplos</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
    return DialogV2.wait({
        window: { title: 'Objetos, Tamanhos & Obstáculos (Livro p. 39–41)' },
        content,
        buttons: [{ action: 'ok', label: 'Fechar', default: true }],
        rejectClose: false,
        modal: false,
    });
}

/**
 * Open TN by Rank & Adjectives Table (Core Rulebook p. 13).
 */
export async function openTNTable() {
    const adjRows = [
        ['Trivial', '-6'],
        ['Fácil', '-4'],
        ['Rotineiro', '-2'],
        ['Desafiador (Base)', '0'],
        ['Difícil', '+2'],
        ['Ridículo', '+4'],
        ['Absurdo', '+6'],
    ]
        .map(
            ([name, mod]) =>
                `<tr><td><strong>${name}</strong></td><td style="text-align:center;">${mod}</td></tr>`
        )
        .join('');

    const rankRows = [1, 2, 3, 4, 5, 6]
        .map(
            (r) =>
                `<tr><td><strong>Ranque ${r}</strong></td><td style="text-align:center;">${r + 10}</td><td style="text-align:center;">${r + 6}</td><td style="text-align:center;">${r + 12}</td><td style="text-align:center;">${r + 16}</td></tr>`
        )
        .join('');

    const content = `
    <div style="font-size:13px;line-height:1.45;">
      <p><strong>Fórmula (p. 13):</strong> <code>TN Desafiador = Ranque + 10</code></p>
      <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
        <thead><tr><th style="text-align:left;">Ranque</th><th>Desafiador</th><th>Fácil (-4)</th><th>Difícil (+2)</th><th>Absurdo (+6)</th></tr></thead>
        <tbody>${rankRows}</tbody>
      </table>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr><th style="text-align:left;">Adjetivo</th><th>Modificador</th></tr></thead>
        <tbody>${adjRows}</tbody>
      </table>
    </div>
  `;
    return DialogV2.wait({
        window: { title: 'Tabela de TN por Ranque & Adjetivos (Livro p. 13)' },
        content,
        buttons: [{ action: 'ok', label: 'Fechar', default: true }],
        rejectClose: false,
        modal: false,
    });
}

/**
 * Open Falling & Knockback Calculator (Core Rulebook p. 32, 34, 41).
 */
export async function openPhysicsCalculator() {
    const content = `
    <div style="font-size:13px;line-height:1.45;display:flex;flex-direction:column;gap:8px;">
      <div class="form-group">
        <label><strong>Queda — Espaços caídos (p. 32):</strong></label>
        <input type="number" name="fallSpaces" value="9" min="0" max="500"/>
      </div>
      <div class="form-group">
        <label><strong>Knockback — Mult. de Dano após RD (p. 34):</strong></label>
        <input type="number" name="kbMult" value="4" min="0" max="50"/>
      </div>
      <p style="font-size:12px;opacity:.85;">
        • Queda: máx. 100 espaços/turno; <strong>1 multiplicador a cada 3 espaços</strong> (teto: 20).<br/>
        • Knockback: alvo voa <strong>5 × Multiplicador</strong> espaços (sem dano extra ao bater em paredes).
      </p>
    </div>
  `;
    return DialogV2.wait({
        window: { title: 'Calculadora: Queda & Knockback (Livro p. 32, 34)' },
        content,
        buttons: [
            {
                action: 'fall',
                label: 'Rolar Queda',
                icon: 'fas fa-arrow-down',
                callback: async (_ev, _btn, dialog) => {
                    const spaces =
                        Number(dialog.element.querySelector('[name="fallSpaces"]')?.value) || 0;
                    const mult = Math.min(20, Math.floor(Math.max(0, spaces) / 3));
                    const roll = await new Roll('1dm').evaluate();
                    const activeResult = roll.dice[0]?.results?.find((r) => r.active)?.result;
                    const dieVal = activeResult === getMarvelFantasticFace() ? 6 : roll.total;
                    const dmg = dieVal * mult;
                    await ChatMessage.create({
                        content: `<div class="mm-condition-card"><strong>Dano de Queda (${spaces} espaços)</strong><p>Dado Marvel: <b>${dieVal}</b> × <b>${mult}</b> = <b>${dmg} de Saúde</b></p></div>`,
                    });
                },
            },
            {
                action: 'kb',
                label: 'Calcular Knockback',
                icon: 'fas fa-wind',
                callback: async (_ev, _btn, dialog) => {
                    const mult = Math.max(
                        0,
                        Number(dialog.element.querySelector('[name="kbMult"]')?.value) || 0
                    );
                    const dist = mult * 5;
                    await ChatMessage.create({
                        content: `<div class="mm-condition-card"><strong>Knockback (Livro p. 34)</strong><p>Multiplicador efetivo: <b>${mult}</b> → arremessado por <b>${dist} espaços</b> (${(dist * 1.5).toFixed(1)} m).</p></div>`,
                    });
                },
            },
        ],
        rejectClose: false,
        modal: false,
    });
}

/**
 * Open Encounter Combat Balancer (Core Rulebook p. 300).
 * Scaling: 1 character of Rank R equals 2^(R-1) threat points (2 of R-1 = 4 of R-2).
 */
export async function openCombatBalancer() {
    const tokens = canvas?.tokens?.placeables ?? [];
    let heroPower = 0;
    let foePower = 0;
    const heroList = [];
    const foeList = [];

    for (const t of tokens) {
        const a = t.actor;
        if (!a) continue;
        const rank = Math.max(1, Math.min(6, Number(a.system?.attributes?.rank?.value) || 1));
        const power = 2 ** (rank - 1);
        if (a.type === 'character') {
            heroPower += power;
            heroList.push(`${a.name} (R${rank})`);
        } else if (a.type === 'npc') {
            foePower += power;
            foeList.push(`${a.name} (R${rank})`);
        }
    }

    const ratio = heroPower > 0 ? foePower / heroPower : foePower > 0 ? 99 : 1;
    let verdict = 'Equilibrado';
    if (heroPower === 0 && foePower === 0)
        verdict = 'Coloque tokens na cena para calcular automaticamente';
    else if (ratio < 0.65) verdict = 'Fácil para os Heróis';
    else if (ratio <= 1.25) verdict = 'Equilibrado (Desafio Justo)';
    else if (ratio <= 1.75) verdict = 'Difícil';
    else verdict = 'Mortal / Muito Acima do Grupo';

    const content = `
    <div style="font-size:13px;line-height:1.5;">
      <p><strong>Regra Oficial (p. 300):</strong> 1 herói de Ranque R equivale a <strong>2 inimigos de Ranque R−1</strong> ou <strong>4 de Ranque R−2</strong>.</p>
      <p><strong>Heróis na cena (${heroList.length}):</strong> ${heroList.join(', ') || '—'}<br/>Força total: <strong>${heroPower} pts</strong></p>
      <p><strong>Inimigos na cena (${foeList.length}):</strong> ${foeList.join(', ') || '—'}<br/>Força total: <strong>${foePower} pts</strong></p>
      <hr/>
      <p style="font-size:14px;"><strong>Veredicto:</strong> ${verdict}</p>
    </div>
  `;
    return DialogV2.wait({
        window: { title: 'Balanceador de Combates (Livro p. 300)' },
        content,
        buttons: [{ action: 'ok', label: 'Fechar', default: true }],
        rejectClose: false,
        modal: false,
    });
}

/**
 * Open interactive Power Trees viewer (Core Rulebook Appendix p. 306–313).
 */
export async function openPowerTrees() {
  const pack = game.packs.get("marvel-multiverso-rpg.poderes");
  if (!pack) {
    ui.notifications.warn("Compêndio de Poderes não encontrado.");
    return;
  }
  const docs = await pack.getDocuments();
  const bySet = new Map();
  for (const d of docs) {
    const psKey = String(d.system?.powerSet || "Basic").split(",")[0].trim() || "Basic";
    if (!bySet.has(psKey)) bySet.set(psKey, []);
    bySet.get(psKey).push(d);
  }

  const labelOf = (psKey) => {
    const setId = MARVEL_MULTIVERSE.reverseSetList[psKey];
    const i18nKey = setId ? MARVEL_MULTIVERSE.powersets[setId]?.i18n : null;
    return i18nKey ? game.i18n.localize(i18nKey) : psKey;
  };

  const sortedSets = [...bySet.keys()].sort((a, b) => {
    if (a === "Basic") return -1;
    if (b === "Basic") return 1;
    return labelOf(a).localeCompare(labelOf(b), "pt-BR");
  });

  const sectionsHtml = sortedSets
    .map((psKey) => {
      const list = bySet.get(psKey).sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
      const items = list
        .map((p) => {
          const prereq = String(p.system?.prerequisites || "").trim();
          const badge = prereq ? `<span style="opacity:.8;font-size:11px;"> — <em>Prér.: ${prereq}</em></span>` : "";
          return `<li style="margin:2px 0;"><strong>${p.name}</strong>${badge}</li>`;
        })
        .join("");
      return `<details style="margin-bottom:6px;border:1px solid rgba(255,255,255,.15);border-radius:4px;padding:4px 8px;">
        <summary style="cursor:pointer;font-weight:700;">${labelOf(psKey)} (${list.length})</summary>
        <ul style="margin:4px 0 2px 16px;padding:0;font-size:12px;">${items}</ul>
      </details>`;
    })
    .join("");

  return DialogV2.wait({
    window: { title: "Árvore de Poderes & Pré-requisitos (Apêndice p. 306–313)", resizable: true },
    position: { width: 620, height: 560 },
    content: `<div style="max-height:440px;overflow-y:auto;padding-right:6px;">${sectionsHtml}</div>`,
    buttons: [{ action: "ok", label: "Fechar", default: true }],
    rejectClose: false,
    modal: false,
  });
}

/**
 * Open a single GM Hub dialog linking all rules tools.
 */
export async function openRulesHub() {
  return DialogV2.wait({
    window: { title: "Painel do Mestre — Marvel Multiverso RPG" },
    content: `<p style="font-size:13px;">Escolha uma ferramenta oficial de referência rápida:</p>`,
    buttons: [
      { action: "tn", label: "Tabela TN (p. 13)", icon: "fas fa-dice-d6", callback: () => openTNTable() },
      { action: "phys", label: "Queda & Knockback", icon: "fas fa-wind", callback: () => openPhysicsCalculator() },
      { action: "obj", label: "Objetos (p. 39–41)", icon: "fas fa-cube", callback: () => openObjectsTable() },
      { action: "trees", label: "Árvore de Poderes", icon: "fas fa-diagram-project", callback: () => openPowerTrees() },
      { action: "bal", label: "Balanceador (p. 300)", icon: "fas fa-scale-balanced", callback: () => openCombatBalancer() },
    ],
    rejectClose: false,
    modal: false,
  });
}
