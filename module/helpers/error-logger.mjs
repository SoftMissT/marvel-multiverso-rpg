const JOURNAL_NAME = "[LOG DE ERROS] Marvel Multiverso RPG";
const MAX_ENTRIES = 50;
const MAX_BREADCRUMBS = 10;

const entries = [];
const breadcrumbs = [];
let initialized = false;
let flushing = false;
let flushTimer = null;

function pushBreadcrumb(label) {
  breadcrumbs.push({
    time: new Date().toLocaleTimeString("pt-BR"),
    label: String(label).slice(0, 140),
  });
  if (breadcrumbs.length > MAX_BREADCRUMBS) breadcrumbs.shift();
}

function classifyError(message, stack, location = "") {
  const hay = `${location} ${message} ${stack}`.toLowerCase();
  if (/sheet|template|handlebars|render|actor-sheet|item-sheet|npc-sheet/.test(hay)) {
    return "SHEET";
  }
  if (/roll|chat|damage|initiative|marveldie|marvelmultiverseroll/.test(hay)) {
    return "ROLL_CHAT";
  }
  if (/compendium|pack|leveldb|fromuuid/.test(hay)) {
    return "COMPENDIUM";
  }
  if (/activeeffect|status|condition|toggleStatusEffect|effect/i.test(hay)) {
    return "ACTIVE_EFFECT";
  }
  if (/macro|forge|wizard|dialog|rules-tools/.test(hay)) {
    return "UI_MACRO";
  }
  if (/fetch|network|404|failed to load|import/.test(hay)) {
    return "NETWORK_RESOURCE";
  }
  return "SYSTEM_RUNTIME";
}

function collectContext(location = "", extra = {}) {
  const controlled = canvas?.tokens?.controlled ?? [];
  const targets = Array.from(game?.user?.targets ?? []);
  const ids = {
    userId: game?.user?.id ?? null,
    userName: game?.user?.name ?? null,
    isGM: Boolean(game?.user?.isGM),
    sceneId: canvas?.scene?.id ?? null,
    sceneName: canvas?.scene?.name ?? null,
    controlledActorIds: controlled.map((t) => t.actor?.id).filter(Boolean),
    targetActorIds: targets.map((t) => t.actor?.id).filter(Boolean),
    itemId: extra?.itemId ?? extra?.item?.id ?? null,
    documentId: extra?.document?.id ?? null,
    documentType: extra?.document?.documentName ?? null,
  };
  return {
    location: location || "window",
    systemVersion: game?.system?.version ?? "unknown",
    foundryVersion: game?.version ?? "unknown",
    ids,
  };
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function buildJournalHtml() {
  if (entries.length === 0) {
    return "<p><em>Nenhum erro registrado nesta sessão.</em></p>";
  }
  const rows = entries
    .slice()
    .reverse()
    .map((e) => {
      const steps = e.pipeline
        .map((b) => `<li><code>${escapeHtml(b.time)}</code> ${escapeHtml(b.label)}</li>`)
        .join("");
      const ctx = e.context;
      return `
        <section style="border:1px solid #991b1b;border-radius:4px;padding:8px;margin-bottom:10px;background:rgba(127,29,29,0.08);">
          <h3 style="margin:0 0 4px;">[${escapeHtml(e.category)}] ${escapeHtml(e.timestampLocal)}</h3>
          <p style="margin:2px 0;"><strong>Mensagem:</strong> ${escapeHtml(e.message)}</p>
          <p style="margin:2px 0;"><strong>Origem:</strong> <code>${escapeHtml(ctx.location)}</code> | <strong>Sistema:</strong> ${escapeHtml(ctx.systemVersion)} | <strong>Foundry:</strong> ${escapeHtml(ctx.foundryVersion)}</p>
          <p style="margin:2px 0;"><strong>Usuário:</strong> ${escapeHtml(ctx.ids.userName)} (<code>${escapeHtml(ctx.ids.userId)}</code>, GM: ${ctx.ids.isGM ? "Sim" : "Não"})</p>
          <p style="margin:2px 0;"><strong>Cena:</strong> ${escapeHtml(ctx.ids.sceneName || "—")} (<code>${escapeHtml(ctx.ids.sceneId || "—")}</code>) | <strong>Atores:</strong> <code>${escapeHtml([...ctx.ids.controlledActorIds, ...ctx.ids.targetActorIds].join(", ") || "—")}</code></p>
          ${ctx.ids.itemId ? `<p style="margin:2px 0;"><strong>Item ID:</strong> <code>${escapeHtml(ctx.ids.itemId)}</code></p>` : ""}
          <details style="margin-top:4px;">
            <summary><strong>Pipeline / Cascata (${e.pipeline.length} passos)</strong></summary>
            <ol style="margin:4px 0 0 18px;font-size:12px;">${steps || "<li>—</li>"}</ol>
          </details>
          <details style="margin-top:4px;">
            <summary><strong>Stack Trace</strong></summary>
            <pre style="white-space:pre-wrap;font-size:11px;max-height:180px;overflow:auto;">${escapeHtml(e.stack || "Sem stack trace")}</pre>
          </details>
        </section>
      `;
    })
    .join("");
  return `<p><strong>Total de erros registrados:</strong> ${entries.length} (última atualização: ${new Date().toLocaleString("pt-BR")})</p>${rows}`;
}

async function getOrCreateGMJournal() {
  if (!game?.user?.isGM || !game?.journal) return null;
  let journal = game.journal.find((j) => j.name === JOURNAL_NAME);
  if (!journal) {
    journal = await JournalEntry.create({
      name: JOURNAL_NAME,
      ownership: { default: 0 },
      pages: [
        {
          name: "Relatório de Erros",
          type: "text",
          text: { content: buildJournalHtml(), format: 1 },
        },
      ],
    });
  }
  return journal;
}

async function flushToJournal() {
  if (flushing || !game?.ready || !game?.user?.isGM) return;
  flushing = true;
  try {
    const journal = await getOrCreateGMJournal();
    if (!journal) return;
    const html = buildJournalHtml();
    const page = journal.pages.contents[0];
    if (page) {
      await page.update({ "text.content": html });
    } else {
      await journal.createEmbeddedDocuments("JournalEntryPage", [
        { name: "Relatório de Erros", type: "text", text: { content: html, format: 1 } },
      ]);
    }
  } catch (err) {
    console.warn("Marvel Multiverso RPG | Falha ao atualizar Journal de erros:", err);
  } finally {
    flushing = false;
  }
}

function scheduleFlush() {
  if (!game?.ready || !game?.user?.isGM) return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushToJournal();
  }, 400);
}

/**
 * Record a structured error entry and auto-export it to the GM-only Journal.
 */
export function recordError(err, location = "", extra = {}) {
  if (flushing) return null;
  const now = new Date();
  const message = err?.message || String(err || "Erro desconhecido");
  const stack = String(err?.stack || "").split("\n").slice(0, 12).join("\n");
  const entry = {
    id: foundry.utils?.randomID?.() || String(Date.now()),
    timestampIso: now.toISOString(),
    timestampLocal: now.toLocaleString("pt-BR"),
    category: classifyError(message, stack, location),
    message,
    stack,
    pipeline: breadcrumbs.slice(),
    context: collectContext(location, extra),
  };
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.shift();
  scheduleFlush();
  return entry;
}

/**
 * Initialize global error listeners & lightweight breadcrumb tracking.
 */
export function initErrorLogger() {
  if (initialized) return;
  initialized = true;

  // Capture user button clicks (data-action) to build reproduction pipeline
  document.addEventListener(
    "click",
    (ev) => {
      const actionEl = ev.target?.closest?.("[data-action]");
      if (actionEl) {
        const appEl = actionEl.closest?.("[id]");
        pushBreadcrumb(`click [data-action="${actionEl.dataset.action}"]${appEl?.id ? ` em #${appEl.id}` : ""}`);
      }
    },
    true
  );

  // Capture Foundry v14 native error hook
  Hooks.on("error", (location, err, data) => {
    pushBreadcrumb(`hook:error (${location})`);
    recordError(err, location, data);
  });

  // Capture uncaught window errors
  window.addEventListener("error", (ev) => {
    const err = ev.error || new Error(ev.message || "Window error");
    recordError(err, ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : "window.error");
  });

  // Capture unhandled promise rejections
  window.addEventListener("unhandledrejection", (ev) => {
    const reason = ev.reason instanceof Error ? ev.reason : new Error(String(ev.reason));
    recordError(reason, "unhandledrejection");
  });
}

export function getErrorEntries() {
  return entries.slice();
}

export function clearErrorEntries() {
  entries.length = 0;
  breadcrumbs.length = 0;
  scheduleFlush();
}

export function exportErrorsJson() {
  const payload = JSON.stringify(
    {
      system: game?.system?.id ?? "marvel-multiverso-rpg",
      version: game?.system?.version ?? "unknown",
      exportedAt: new Date().toISOString(),
      total: entries.length,
      entries,
    },
    null,
    2
  );
  const filename = `marvel-multiverso-erros-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
  foundry.utils.saveDataToFile(payload, "application/json", filename);
}

/**
 * Open GM Error Log Viewer & Export DialogV2.
 */
export async function openErrorLog() {
  const counts = {};
  for (const e of entries) counts[e.category] = (counts[e.category] || 0) + 1;
  const summary =
    entries.length === 0
      ? "<p>Nenhum erro capturado nesta sessão.</p>"
      : `<p><strong>Total:</strong> ${entries.length} erro(s)</p><ul>${Object.entries(counts)
          .map(([k, v]) => `<li><strong>${k}:</strong> ${v}</li>`)
          .join("")}</ul>`;

  return foundry.applications.api.DialogV2.wait({
    window: { title: "Log de Erros — Diagnóstico do GM" },
    content: `<div style="font-size:13px;">${summary}<p style="font-size:12px;opacity:.85;">Todos os erros são exportados automaticamente para o Journal exclusivo do GM: <strong>${JOURNAL_NAME}</strong>.</p></div>`,
    buttons: [
      {
        action: "journal",
        label: "Abrir Journal GM",
        icon: "fas fa-book-open",
        callback: async () => {
          await flushToJournal();
          const j = await getOrCreateGMJournal();
          j?.sheet?.render(true);
        },
      },
      {
        action: "export",
        label: "Exportar JSON",
        icon: "fas fa-download",
        callback: () => exportErrorsJson(),
      },
      {
        action: "clear",
        label: "Limpar",
        icon: "fas fa-trash",
        callback: () => {
          clearErrorEntries();
          ui.notifications.info("Log de erros limpo.");
        },
      },
    ],
    rejectClose: false,
    modal: false,
  });
}

export const errorLogger = {
  init: initErrorLogger,
  record: recordError,
  getEntries: getErrorEntries,
  clear: clearErrorEntries,
  exportJson: exportErrorsJson,
  flush: flushToJournal,
  open: openErrorLog,
  JOURNAL_NAME,
};
