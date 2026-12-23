// FM8-EMPRESA-SO-COM-DADO-DELA — cada empresa mostra só o que é dela, e diz quando não há dado
// RED: antes da correção, o painel herda números de outra empresa e conta o total da fábrica em "Com agente".
// GREEN: após a correção, empresa sem repositório mostra "sem dado" e "Com agente" conta só agentes com card dela.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chavesComCardDaEmpresa, renderFactoryOverviewPanel } from "../plugin.js";

const h = (tag, props, ...children) => ({ tag, props, children: children.flat(2) });
const texto = (n) => {
  if (n == null) return "";
  if (typeof n !== "object") return String(n);
  if (typeof n.children !== "undefined") return (n.children || []).map(texto).join("");
  if (Array.isArray(n)) return n.map(texto).join("");
  return "";
};

const agora = Date.now();
const baseStatus = (tenant, overrides = {}) => ({
  projectId: tenant,
  tenant,
  mode: "software_factory",
  experimental: true,
  loopState: "stopped",
  killSwitch: false,
  globalKillSwitch: false,
  drain: null,
  pausedReason: null,
  limits: {
    maxConcurrentSessions: 4,
    maxMergesPerDay: 20,
    dailyBudget: { usd: 50 },
    pauseAfterConsecutiveFailures: 3,
    autoMerge: false,
    mergePolicy: "strict",
  },
  spendToday: { tokens: 0, usd: 25.69 },
  kpis: { qualidade: { fpy_real_pct: 97.1 } },
  mergesToday: 0,
  stats: { mergedToday: 0, failedToday: 0, revertedToday: 0, medianMergeMs7d: null, merged7d: 0 },
  consecutiveFailures: 1,
  activeSessions: 0,
  wip: { openPrs: 4, limit: 6, holding: false, waitingOnProvider: 0, note: null },
  backlog: [],
  inProgress: [],
  mergeChecks: [],
  pullRequests: [],
  recent: [],
  viewRecent: [],
  ignored: [],
  held: [],
  visionExists: false,
  lessons: [],
  lastDigest: null,
  lastTickAt: null,
  coordenador: "ativo",
  launchAgent: undefined,
  quarentenaCount: 0,
  ...overrides,
});

const panelProps = (overrides = {}) => ({
  h,
  tenant: "tributario",
  isBoardTenant: false,
  status: baseStatus("tributario"),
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
  scorecardView: "builders",
  setScorecardView: () => {},
  scorecardDays: 7,
  setScorecardDays: () => {},
  telemetry: { activeTurns: [] },
  automations: [],
  otherTenantChannels: [],
  onOpenTurnInSideChat: () => {},
  onInterruptTurn: () => {},
  onOpenAgentDm: () => {},
  onOpenAgentProfile: () => {},
  onOpenAgentActivity: () => {},
  ...overrides,
});

describe("FM8 empresa só com dado dela", () => {
  it("chavesComCardDaEmpresa devolve só donos de card/PR da empresa", () => {
    const st = baseStatus("orgfy", {
      inProgress: [{ id: "orgfy/orgfy#9", title: "Card da OrgFy", executorPubkeys: ["pk-hugo-orgfy"], stage: "building", updatedAt: agora }],
      pullRequests: [{ repo: "orgfy/lumen-iptv", numero: 41, autor: "pk-ravi-lumen" }],
    });
    assert.ok(chavesComCardDaEmpresa(st, "orgfy").has("pk-hugo-orgfy"), "dono de card da empresa entra");
    assert.ok(chavesComCardDaEmpresa(st, "lumen-iptv").has("pk-ravi-lumen"), "autor de PR da empresa entra");
    assert.ok(!chavesComCardDaEmpresa(st, "orgfy").has("pk-ravi-lumen"), "card de outra empresa não conta");
    assert.deepEqual([...chavesComCardDaEmpresa(st, "tributario")], [], "empresa sem repositório não tem donos");
  });

  it("painel da empresa sem repositório mostra 'sem dado', nunca o número herdado", () => {
    const t = texto(renderFactoryOverviewPanel(panelProps()));
    assert.ok(!t.includes("$25.69"), "gasto hoje não herda o de outra empresa");
    assert.ok(!t.includes("97.1%"), "FPY real não herda o de outra empresa");
    assert.ok(t.includes("sem dado"), "metros da empresa sem medição dizem 'sem dado'");
    assert.ok(!t.includes("esteira-minima"), "não mostra o serviço antigo da esteira");
    assert.ok(t.includes("xyz.orgfy.despachante"), "o coordenador é o despachante, o mesmo da OrgFy");
  });

  it("'Com agente' conta só agente com card da empresa; Lumen não vê o agente da OrgFy", () => {
    const st = baseStatus("lumen-iptv", {
      tenantManifest: {
        canal: "#lumen",
        agentes: [
          { name: "Agente Lumen", pubkey: "pk-lumen", papel: "execucao" },
          { name: "OrgFy Hugo", pubkey: "pk-hugo", papel: "execucao" },
        ],
      },
      inProgress: [{ id: "orgfy/lumen-iptv#41", title: "Card da Lumen", executorPubkeys: ["pk-lumen"], stage: "building", updatedAt: agora }],
    });
    const t = texto(renderFactoryOverviewPanel(panelProps({
      tenant: "lumen-iptv",
      status: st,
      workingNowCount: 99,
      telemetry: {
        activeTurns: [
          { agentPubkey: "pk-lumen", agentName: "Agente Lumen", state: "working", channelId: "#lumen", startedAt: agora, stepLabel: "trabalhando" },
          { agentPubkey: "pk-hugo", agentName: "OrgFy Hugo", state: "working", channelId: "#lumen", startedAt: agora, stepLabel: "trabalhando" },
        ],
      },
    })));
    assert.ok(t.includes("Com agente · 1"), "conta só quem tem card da empresa (Lumen, 1 agente)");
    assert.ok(!t.includes("Ativos · 2"), "não conta o total da fábrica");
  });
});
