// SPECSFY: CODEDEN-X10
// Testes TDD (RED -> GREEN) para X10 no plugin:
// - factory-adapter extrai ignored e held do esteiraState (nao mais sempre [])
// - FactoryOverviewPanel renderiza colunas da aba pairs (Executor, Revisor, FPY, Recusas, Reverts)
// - FactoryOverviewPanel renderiza colunas Ignoradas e Em espera com motivo
import assert from "node:assert/strict";
import { test } from "node:test";
import * as plugin from "./plugin.js";

function flattenText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join(" ");
  if (typeof node === "object" && node.props && "children" in node.props) {
    return flattenText(node.props.children);
  }
  return "";
}

function fakeH(type, props, ...children) {
  return { type, props: { ...(props || {}), children } };
}

function findNodes(node, pred, acc = []) {
  if (!node || typeof node !== "object") return acc;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, pred, acc);
    return acc;
  }
  if (pred(node)) acc.push(node);
  if (node.props && "children" in node.props) {
    findNodes(node.props.children, pred, acc);
  }
  return acc;
}

test("X10: extractIgnoredAndHeldFromState le issues_ignoradas e issues_seguradas com motivo", () => {
  assert.equal(typeof plugin.extractIgnoredAndHeldFromState, "function");
  const { ignored, held } = plugin.extractIgnoredAndHeldFromState({
    issues_ignoradas: {
      "cards/lumen-001.md": {
        id: "ign-001",
        titulo: "Card de outro tenant",
        rel_path: "cards/lumen-001.md",
        motivo: "campo_empresa:lumen-iptv",
        ts: 1700000000,
      },
    },
    issues_seguradas: {
      "cards/orgfy-002.md": {
        id: "held-002",
        titulo: "Card retido por WIP",
        rel_path: "cards/orgfy-002.md",
        motivo: "wip_cheio:6/6",
        ts: 1700000100,
      },
    },
  });

  assert.equal(ignored.length, 1);
  assert.equal(ignored[0].title, "Card de outro tenant");
  assert.equal(ignored[0].reason, "campo_empresa:lumen-iptv");
  assert.equal(ignored[0].stage, "ignored");

  assert.equal(held.length, 1);
  assert.equal(held[0].title, "Card retido por WIP");
  assert.equal(held[0].reason, "wip_cheio:6/6");
});

test("X10: FactoryOverviewPanel renderiza aba pairs com colunas e dados, alem de Ignoradas e Em espera", () => {
  const status = {
    projectId: "orgfy",
    tenant: "orgfy",
    mode: "software_factory",
    experimental: true,
    loopState: "idle",
    pausedReason: null,
    killSwitch: false,
    globalKillSwitch: false,
    drain: null,
    coordenador: "ativo",
    limits: {
      maxConcurrentSessions: 4,
      maxMergesPerDay: 20,
      dailyBudget: { usd: 50 },
      pauseAfterConsecutiveFailures: 3,
      autoMerge: false,
      mergePolicy: "strict",
    },
    spendToday: { tokens: 0, usd: 0 },
    mergesToday: 0,
    stats: { mergedToday: 0, failedToday: 0, revertedToday: 0, medianMergeMs7d: null, merged7d: 2 },
    consecutiveFailures: 0,
    activeSessions: 0,
    wip: { openPrs: 0, limit: 6, holding: false, waitingOnProvider: 0, note: null },
    backlog: [],
    inProgress: [],
    mergeChecks: [],
    pullRequests: [],
    recent: [],
    viewRecent: [],
    ignored: [
      {
        id: "ign-001",
        title: "Card de outro tenant",
        workKey: "ignored:ign-001",
        stage: "ignored",
        step: "ignored",
        type: null,
        attempts: 0,
        sessionId: null,
        activeSessionId: null,
        reason: "campo_empresa:lumen-iptv",
        note: null,
        updatedAt: Date.now(),
      },
    ],
    held: [
      {
        id: "held-002",
        title: "Card retido por WIP",
        workKey: "held:held-002",
        stage: "backlog",
        step: "held",
        type: "feature",
        attempts: 0,
        sessionId: null,
        activeSessionId: null,
        reason: "wip_cheio:6/6",
        note: null,
        updatedAt: Date.now(),
      },
    ],
    visionExists: false,
    lessons: [],
    lastDigest: null,
    lastTickAt: Date.now(),
    modelos: [],
    indisponivel: [],
    painel: {
      schema_version: 1,
      empresa: "orgfy",
      gerado_em: "2026-12-10T20:00:00Z",
      scorecard: {
        janelas: {
          "7": {
            dias: 7,
            agentes: [],
            pares: [
              {
                executor: "OrgFy Dev",
                revisor: "OrgFy Teo",
                cards_entregues: 3,
                total_prs: 3,
                fpy_pct: 66.7,
                recusas: 1,
                recusas_por_card: 0.33,
                reverts: 0,
              },
            ],
          },
        },
        motivo: null,
      },
      fluxo: {
        despacho_pr: { amostras: 0, mediana_s: null, mediana_min: null, p90_s: null, p90_min: null, motivo: "sem_amostras" },
        pr_ci: { amostras: 0, mediana_s: null, mediana_min: null, p90_s: null, p90_min: null, motivo: "sem_amostras" },
        ci_verde_gate: { amostras: 0, mediana_s: null, mediana_min: null, p90_s: null, p90_min: null, motivo: "sem_amostras" },
        gate_merge: { amostras: 0, mediana_s: null, mediana_min: null, p90_s: null, p90_min: null, motivo: "sem_amostras" },
        meta_ci_verde_gate_min: 10,
        ci_verde_gate_dentro_meta: null,
        motivo: null,
      },
      andons: { ativo: false, total_ativos: 0, ativos: [], motivo: null },
      verificador: { total_avaliados: 0, total_comparados: 0, concordancias: 0, divergencias: 0, concordancia_pct: null, motivo: null },
    },
  };

  const tree = plugin.renderFactoryOverviewPanel({
    h: fakeH,
    tenant: "orgfy",
    status,
    loading: false,
    confirmKill: false,
    setConfirmKill: () => {},
    activeHelpKey: null,
    onToggleHelp: () => {},
    onSelectItem: () => {},
    onRefresh: () => {},
    onOpenBoard: () => {},
    onOpenSettings: () => {},
    onOpenVision: () => {},
    onToggleDrain: () => {},
    onToggleKillSwitch: () => {},
    scorecardView: "pairs",
    setScorecardView: () => {},
    scorecardDays: 7,
    setScorecardDays: () => {},
  });

  const pairsTables = findNodes(tree, (n) => n.props && n.props["data-scorecard-pairs"] === "true");
  assert.equal(pairsTables.length, 1, "deve renderizar tabela dedicada data-scorecard-pairs");
  const pairsText = flattenText(pairsTables[0]);
  assert.match(pairsText, /Executor/);
  assert.match(pairsText, /Revisor/);
  assert.match(pairsText, /FPY/);
  assert.match(pairsText, /Recusas/);
  assert.match(pairsText, /Reverts/);
  assert.match(pairsText, /OrgFy Dev/);
  assert.match(pairsText, /OrgFy Teo/);
  assert.match(pairsText, /66\.7%/);

  const fullText = flattenText(tree);
  assert.match(fullText, /Card de outro tenant/);
  assert.match(fullText, /campo_empresa:lumen-iptv/);
  assert.match(fullText, /Em espera/);
  assert.match(fullText, /Card retido por WIP/);
  assert.match(fullText, /wip_cheio:6\/6/);
});
