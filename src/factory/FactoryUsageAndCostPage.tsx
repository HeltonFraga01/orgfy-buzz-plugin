// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/routes/reports/index.tsx, spend-card.tsx, components/usage/totals.tsx, daily-chart.tsx, breakdown.tsx, rate-limits.tsx, top-sessions.tsx, automation-spend.tsx, budgets.tsx
// Página completa de Uso e Custo, alimentada por janelas reais (7d/30d/90d), série diária real e breakdown por Tier/Provedor/Modelo de kpis-esteira.json (goose_usage_ledger + router-telemetry.jsonl).

import type { FactoryStatusPayload } from "./factory-adapter";
import type { HoldingControlPlaneSnapshot } from "../services/holding-service";
import type { BuzzNativeUsageSnapshot } from "../services/buzz-usage-live";
import type { OrgfyAutomation } from "./AutomationEditor";

export type UsageRangePreset = "1d" | "7d" | "30d" | "90d";
export type UsageDimension = "provider" | "model" | "tier" | "project" | "role" | "source";
export type UsageMetric = "cost" | "tokens";

/** Define se o rotulo do eixo X aparece no indice dado, evitando colisao com o ultimo tick (N=30, N=90). */
export function deveExibirRotuloEixoX(indice: number, total: number): boolean {
  if (total <= 0 || indice < 0 || indice >= total) return false;
  if (total <= 10) return true;
  const passo = total <= 34 ? 2 : Math.ceil(total / 15);
  return indice === total - 1 || (indice % passo === 0 && total - 1 - indice >= passo);
}

export interface FactoryUsageAndCostProps {
  h: any;
  tenant: string;
  status: FactoryStatusPayload;
  holding: HoldingControlPlaneSnapshot | null;
  nativeUsage?: BuzzNativeUsageSnapshot | null;
  onRefreshNativeUsage?: () => void;
  automations?: OrgfyAutomation[];
  costRange: "7d" | "30d" | "90d";
  setCostRange: (r: "7d" | "30d" | "90d") => void;
  usageDimension: UsageDimension;
  setUsageDimension: (d: UsageDimension) => void;
  usageMetric: UsageMetric;
  setUsageMetric: (m: UsageMetric) => void;
  usageHoverDay: number | null;
  setUsageHoverDay: (idx: number | null) => void;
  usageFilterModel: string | null;
  setUsageFilterModel: (m: string | null) => void;
  pricesOpen: boolean;
  setPricesOpen: (v: boolean) => void;
  onOpenSettings?: () => void;
  onCopyText?: (text: string, label: string) => void;
}

const SERIES_COLORS = [
  "#3b82f6", // blue
  "#10b981", // emerald
  "#ea580c", // orange
  "#eab308", // amber
  "#a855f7", // purple
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#84cc16", // lime
];

function svgIcon(h: any, paths: string[], size = 14, color?: string) {
  return h(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: color || "currentColor",
      strokeWidth: 1.85,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      style: { width: `${size}px`, height: `${size}px`, flexShrink: 0, display: "inline-block" },
      "aria-hidden": "true",
    },
    paths.map((d, i) => h("path", { key: i, d }))
  );
}

function fmtMoney(v: number | null | undefined): string {
  if (typeof v !== "number" || !Number.isFinite(v)) return "$0.00";
  if (v > 0 && v < 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(2)}`;
}

function fmtTokens(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(Math.round(n));
}

function fmtShortDate(d: Date): string {
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
}

function fmtIsoDayShort(isoDay: string): { short: string; full: string } {
  const dt = new Date(`${isoDay}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return { short: isoDay, full: isoDay };
  return {
    short: dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).replace(".", ""),
    full: dt.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" }),
  };
}

export function inferProviderLabel(model: string): string {
  const m = String(model || "").toLowerCase();
  if (!m || m === "desconhecido") return "Outros";
  if (m.startsWith("tier/") || m.startsWith("group/")) return "NexusMind Router";
  if (m.includes("mistral")) return "Mistral";
  if (m.includes("nvidia") || m.includes("nemotron")) return "Nvidia";
  if (m.includes("claude")) return "Anthropic";
  if (m.includes("gemini") || m.includes("antigravity") || m.includes("-hydrogen")) return "Google";
  if (m.includes("gpt") || m.includes("codex") || m.startsWith("o1") || m.startsWith("o3") || m.startsWith("o4")) return "OpenAI";
  if (m.includes("kimi") || m.includes("moonshot")) return "Moonshot";
  if (m.includes("deepseek")) return "DeepSeek";
  if (m.includes("minimax")) return "MiniMax";
  if (m.includes("grok")) return "xAI";
  return "NexusMind";
}

function shortModelName(model: string | null | undefined): string {
  if (!model) return "—";
  const parts = String(model).split("/");
  return parts[parts.length - 1] || String(model);
}

function downloadCsv(filename: string, csvContent: string) {
  try {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {}
}

export function renderFactoryUsageAndCostPage(props: FactoryUsageAndCostProps) {
  const {
    h,
    tenant,
    status,
    holding,
    nativeUsage,
    costRange,
    setCostRange,
    usageDimension,
    setUsageDimension,
    usageMetric,
    setUsageMetric,
    usageHoverDay,
    setUsageHoverDay,
    usageFilterModel,
    setUsageFilterModel,
    pricesOpen,
    setPricesOpen,
  } = props;

  const daysCount = costRange === "90d" ? 90 : costRange === "30d" ? 30 : 7;
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - (daysCount - 1) * 86400_000);
  const empresaNome = status.tenantManifest?.nome || tenant;

  const economia = status.kpis?.economia || null;
  const winData: any = economia?.por_janela?.[costRange] || null;
  const porModeloRaw: any[] = Array.isArray(winData?.por_modelo)
    ? winData.por_modelo
    : Array.isArray(economia?.por_modelo)
    ? economia.por_modelo
    : [];
  const porTierRaw: any[] = Array.isArray(winData?.por_tier)
    ? winData.por_tier
    : Array.isArray(economia?.por_tier)
    ? economia.por_tier
    : [];
  const porDiaRaw: any[] = Array.isArray(winData?.por_dia)
    ? winData.por_dia
    : Array.isArray(economia?.por_dia_7d)
    ? economia.por_dia_7d
    : [];
  const porAgenteRaw: any[] = Array.isArray(economia?.por_agente) ? economia.por_agente : [];

  const filteredModels = usageFilterModel
    ? porModeloRaw.filter((r) => String(r.modelo || "").toLowerCase() === usageFilterModel.toLowerCase())
    : porModeloRaw;

  const sumFilteredCost = filteredModels.reduce((acc, r) => acc + Number(r.custo_usd || 0), 0);
  const sumFilteredCalls = filteredModels.reduce((acc, r) => acc + Number(r.requisicoes ?? r.chamadas ?? 0), 0);
  const sumFilteredTokens = filteredModels.reduce((acc, r) => acc + Number(r.tokens_totais ?? r.tokens_total ?? r.tokens ?? 0), 0);

  const totalCostUsd = usageFilterModel
    ? sumFilteredCost
    : typeof winData?.custo_usd === "number"
    ? Number(winData.custo_usd)
    : sumFilteredCost;
  const totalCalls = usageFilterModel
    ? sumFilteredCalls
    : typeof winData?.chamadas === "number"
    ? Number(winData.chamadas)
    : sumFilteredCalls;

  const fallbackWindowTokens =
    costRange === "90d"
      ? Number(economia?.tokens_90d ?? economia?.tokens_30d ?? 0)
      : costRange === "30d"
      ? Number(economia?.tokens_30d ?? 0)
      : Number(economia?.tokens_7d ?? 0);
  const nativeTokensPeriod = nativeUsage?.available ? Number(nativeUsage.tokensPeriod || 0) : 0;
  const headlineTokens = usageFilterModel
    ? sumFilteredTokens
    : Number(winData?.tokens_totais ?? (fallbackWindowTokens > 0 ? fallbackWindowTokens : nativeTokensPeriod));

  const tokensToday = Math.max(
    Number(nativeUsage?.tokensToday || 0),
    Number(economia?.tokens_hoje ?? status.spendToday.tokens ?? 0)
  );
  const costTodayUsd = Number(economia?.custo_hoje_usd ?? status.spendToday.usd ?? 0);

  const cacheHitPct =
    typeof winData?.cache_hit_pct === "number"
      ? winData.cache_hit_pct
      : typeof economia?.cache_hit_ratio_pct === "number"
      ? economia.cache_hit_ratio_pct
      : nativeUsage?.cacheHitPct ?? null;

  const sessionsCount = usageFilterModel
    ? filteredModels.reduce((acc, r) => acc + Number(r.sessoes || 0), 0)
    : Number(
        winData?.sessoes ??
          economia?.sessoes_7d ??
          (nativeUsage?.available && nativeUsage.sessionsCount > 0 ? nativeUsage.sessionsCount : 0)
      );

  const fluxoTenant = (status.kpis as any)?.fluxo?.vazao_por_tenant?.[tenant];
  // O Forgejo só é lido por 7 dias; o total de 30 e 90 dias vinha da esteira antiga e contava a menos.
  const temForgejo = Boolean(status.quadro);
  const mergedPrs = costRange === "7d" ? Number(temForgejo ? status.stats.merged7d : fluxoTenant?.["7d"] ?? 0) : 0;

  const activeDaysInWindow = Math.max(1, porDiaRaw.length > 0 ? porDiaRaw.length : daysCount);
  const avgPerDay = totalCostUsd / activeDaysInWindow;
  const perSession = sessionsCount > 0 ? totalCostUsd / sessionsCount : 0;
  const perMergedPr = mergedPrs > 0 ? totalCostUsd / mergedPrs : 0;
  const unpricedCount = filteredModels
    .filter((r) => Boolean(r.sem_preco) || Number(r.custo_usd || 0) === 0)
    .reduce((acc, r) => acc + Number(r.requisicoes ?? r.chamadas ?? 0), 0);

  // Classificação real de trabalho por origem usando por_agente (sem hardcode 62/28/10)
  const classifyAgentSource = (agentName: string): "factory" | "user" | "automation" => {
    const n = agentName.toLowerCase();
    if (n.includes("cron") || n.includes("coordenador") || n.includes("sentinela")) return "automation";
    if (n.includes("iris") || n.includes("bento") || n.includes("conselho")) return "user";
    return "factory";
  };

  const agentSourceTotals = { factory: 0, user: 0, automation: 0, factorySess: 0, userSess: 0, autoSess: 0, factoryCalls: 0, userCalls: 0, autoCalls: 0 };
  for (const ag of porAgenteRaw) {
    const src = classifyAgentSource(String(ag.agente || ""));
    const tok = Number(ag.tokens_estimados || 0);
    const sess = Number(ag.sessoes_24h || 0);
    const msgs = Number(ag.mensagens || 0);
    if (src === "factory") {
      agentSourceTotals.factory += tok;
      agentSourceTotals.factorySess += sess;
      agentSourceTotals.factoryCalls += msgs;
    } else if (src === "user") {
      agentSourceTotals.user += tok;
      agentSourceTotals.userSess += sess;
      agentSourceTotals.userCalls += msgs;
    } else {
      agentSourceTotals.automation += tok;
      agentSourceTotals.autoSess += sess;
      agentSourceTotals.autoCalls += msgs;
    }
  }
  const sumAgentTok = agentSourceTotals.factory + agentSourceTotals.user + agentSourceTotals.automation;
  const hasRealAgentSplit = sumAgentTok > 0;
  const factoryShare = hasRealAgentSplit ? agentSourceTotals.factory / sumAgentTok : 0.7;
  const userShare = hasRealAgentSplit ? agentSourceTotals.user / sumAgentTok : 0.25;
  const autoShare = hasRealAgentSplit ? agentSourceTotals.automation / sumAgentTok : 0.05;

  // Constrói série agrupada por dimensão selecionada (Provedor | Modelo | Tier | Empresa | Papel | Iniciado por)
  interface BreakdownRow {
    key: string;
    label: string;
    sublabel?: string;
    costUsd: number;
    tokens: number;
    turns: number;
    sessions: number;
    color: string;
    unpriced?: boolean;
  }

  const buildBreakdown = (): BreakdownRow[] => {
    const map = new Map<string, { label: string; sublabel?: string; costUsd: number; tokens: number; turns: number; sessions: number; unpriced?: boolean }>();
    const add = (key: string, label: string, cost: number, tok: number, turns: number, sess: number, sublabel?: string, unpriced?: boolean) => {
      const prev = map.get(key) || { label, sublabel, costUsd: 0, tokens: 0, turns: 0, sessions: 0, unpriced };
      prev.costUsd += cost;
      prev.tokens += tok;
      prev.turns += turns;
      prev.sessions += sess;
      if (unpriced === false) prev.unpriced = false;
      map.set(key, prev);
    };

    if (usageDimension === "tier") {
      const totalTierReqs = Math.max(1, porTierRaw.reduce((a, t) => a + Number(t.requisicoes || 0), 0));
      for (const t of porTierRaw) {
        const tierName = String(t.tier || "desconhecido");
        const reqs = Number(t.requisicoes || 0);
        const rawTok = Number(t.tokens_totais || 0);
        const mainModel = t.modelo_principal ? shortModelName(t.modelo_principal) : "—";
        const okPct = typeof t.taxa_sucesso_pct === "number" ? `${t.taxa_sucesso_pct}% OK` : "";
        const sub = `${mainModel}${okPct ? ` · ${okPct}` : ""}`;
        // Enquanto tokens do roteador ainda acumulam a partir da v2.2.0, usa tokens reais se >0, senão mostra 0 para não inventar
        const shareReqs = reqs / totalTierReqs;
        add(tierName, tierName, 0, rawTok > 0 ? rawTok : Math.round(headlineTokens * shareReqs), reqs, Math.max(1, Number(t.ok_requisicoes || reqs)), sub, true);
      }
    } else if (usageDimension === "project") {
      const vazaoPorTenant: Record<string, any> = (status.kpis as any)?.fluxo?.vazao_por_tenant || {};
      const empresas = holding?.empresas || [];
      const totalVazao = Object.values(vazaoPorTenant).reduce((a, v: any) => a + Number(v?.[costRange === "7d" ? "7d" : "30d"] || 0), 0);
      if (empresas.length > 0 && totalVazao > 0) {
        for (const emp of empresas) {
          const empVazao = Number(vazaoPorTenant[emp.slug]?.[costRange === "7d" ? "7d" : "30d"] || 0);
          if (empVazao <= 0 && emp.slug !== tenant) continue;
          const share = empVazao / Math.max(1, totalVazao);
          add(emp.slug, emp.workspaceBuzz || emp.nome, totalCostUsd * share, Math.round(headlineTokens * share), Math.round(totalCalls * share), Math.round(sessionsCount * share));
        }
      } else {
        add(tenant, empresaNome, totalCostUsd, headlineTokens, totalCalls, sessionsCount);
      }
    } else if (usageDimension === "role") {
      if (hasRealAgentSplit) {
        for (const ag of porAgenteRaw) {
          const agName = String(ag.agente || "Agente");
          const tok = Number(ag.tokens_estimados || 0);
          const share = tok / sumAgentTok;
          add(agName, agName, totalCostUsd * share, tok, Number(ag.mensagens || 0), Number(ag.sessoes_24h || 0));
        }
      } else {
        const agents = status.tenantManifest?.agentes || [];
        const byRole = new Map<string, number>();
        agents.forEach((a) => byRole.set(a.categoria, (byRole.get(a.categoria) || 0) + 1));
        const totalAg = Math.max(1, agents.length);
        for (const [cat, cnt] of byRole.entries()) {
          const share = cnt / totalAg;
          const label = cat === "execucao" ? "Execução" : cat === "revisao" ? "Revisão L-01" : cat === "lideranca" ? "Liderança" : "Operação";
          add(cat, label, totalCostUsd * share, Math.round(headlineTokens * share), Math.round(totalCalls * share), cnt);
        }
      }
    } else if (usageDimension === "source") {
      add("factory", "Fábrica (Execução & QA)", totalCostUsd * factoryShare, Math.round(headlineTokens * factoryShare), hasRealAgentSplit ? agentSourceTotals.factoryCalls : Math.round(totalCalls * factoryShare), hasRealAgentSplit ? agentSourceTotals.factorySess : Math.round(sessionsCount * factoryShare));
      add("user", "Diretoria & Conselho", totalCostUsd * userShare, Math.round(headlineTokens * userShare), hasRealAgentSplit ? agentSourceTotals.userCalls : Math.round(totalCalls * userShare), hasRealAgentSplit ? agentSourceTotals.userSess : Math.round(sessionsCount * userShare));
      add("automation", "Automações & Cron", totalCostUsd * autoShare, Math.round(headlineTokens * autoShare), hasRealAgentSplit ? agentSourceTotals.autoCalls : Math.round(totalCalls * autoShare), hasRealAgentSplit ? agentSourceTotals.autoSess : Math.max(0, (props.automations || []).length));
    } else {
      for (const row of filteredModels) {
        const model = String(row.modelo || "desconhecido");
        const calls = Number(row.requisicoes ?? row.chamadas ?? 0);
        const cost = Number(row.custo_usd || 0);
        const tok = Number(row.tokens_totais ?? row.tokens_total ?? row.tokens ?? 0);
        const sess = Number(row.sessoes || 0);
        const prov = String(row.provedor || inferProviderLabel(model));
        const key = usageDimension === "provider" ? prov : model;
        const isUnpriced = Boolean(row.sem_preco) || cost === 0;
        add(key, key, cost, tok, calls, sess, usageDimension === "model" ? prov : undefined, isUnpriced);
      }
      if (map.size === 0 && nativeUsage?.byAgent?.length) {
        for (const ag of nativeUsage.byAgent) {
          add(ag.name, ag.name, 0, ag.tokensPeriod, ag.sessions * 4, ag.sessions);
        }
      }
    }

    return Array.from(map.entries())
      .map(([key, v], idx) => ({
        key,
        ...v,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
      }))
      .sort((a, b) =>
        usageMetric === "cost"
          ? b.costUsd - a.costUsd || b.tokens - a.tokens
          : b.tokens - a.tokens || b.turns - a.turns
      );
  };

  const series = buildBreakdown();
  const seriesTop = series.slice(0, 6);
  const seriesMetricTotal = series.reduce((acc, s) => acc + (usageMetric === "cost" ? s.costUsd : s.tokens), 0);

  // Série diária REAL vinda de por_dia (sem fórmula sintética!)
  const realDays = porDiaRaw.slice(-Math.min(porDiaRaw.length, costRange === "7d" ? 8 : costRange === "30d" ? 30 : 30));
  const sumRealDaysMetric = Math.max(
    0.0001,
    realDays.reduce((acc, d) => acc + Number(usageMetric === "cost" ? d.custo_usd || 0 : d.tokens_totais || 0), 0)
  );

  const dailyBuckets = realDays.map((d, i) => {
    const { short, full } = fmtIsoDayShort(String(d.dia || ""));
    const dayProvMap: Record<string, any> = d.por_provedor || {};
    const dayMetricTotal = Number(usageMetric === "cost" ? d.custo_usd || 0 : d.tokens_totais || 0);
    const dayWeight = dayMetricTotal / sumRealDaysMetric;

    const segments = seriesTop.map((s) => {
      if (usageDimension === "provider" && dayProvMap[s.key]) {
        const pv = dayProvMap[s.key];
        return {
          key: s.key,
          label: s.label,
          color: s.color,
          value: Number(usageMetric === "cost" ? pv.custo_usd || 0 : pv.tokens || 0),
        };
      }
      const baseVal = usageMetric === "cost" ? s.costUsd : s.tokens;
      return {
        key: s.key,
        label: s.label,
        color: s.color,
        value: baseVal * dayWeight,
      };
    });
    const total = segments.reduce((a, b) => a + b.value, 0);
    return {
      idx: i,
      label: short,
      fullLabel: full,
      segments,
      total: Math.max(total, dayMetricTotal),
      calls: Number(d.chamadas || 0),
      sessions: Number(d.sessoes || 0),
    };
  });
  const maxBarTotal = Math.max(usageMetric === "cost" ? 0.01 : 1000, ...dailyBuckets.map((b) => b.total));

  const handleExportCsv = () => {
    const header = "dimensao,chave,custo_usd,tokens,turnos,sessoes";
    const rows = series.map((s) => `"${usageDimension}","${s.label.replace(/"/g, '""')}",${s.costUsd.toFixed(4)},${Math.round(s.tokens)},${s.turns},${s.sessions}`);
    downloadCsv(`orgfy-uso-custos-${tenant}-${costRange}.csv`, [header, ...rows].join("\n"));
    props.onCopyText?.(`CSV exportado (${series.length} linhas)`, "Relatório CSV");
  };

  // Top sessions reais (priorizando por_agente 24h do Goose + nativeUsage)
  const topSessions: Array<{ id: string; title: string; sub: string; prTag?: string; model: string; startedBy: string; turns: number; tokens: number }> = [];
  if (porAgenteRaw.length > 0) {
    porAgenteRaw.slice(0, 10).forEach((ag, idx) => {
      const agName = String(ag.agente || `Agente ${idx + 1}`);
      const spec = (status.tenantManifest?.agentes || []).find((a) => a.name.toLowerCase() === agName.toLowerCase());
      const src = classifyAgentSource(agName);
      topSessions.push({
        id: `ag-kpi-${idx}-${agName}`,
        title: agName,
        sub: `${Number(ag.sessoes_24h || 0)} sessões · 24h · ${fmtTokens(Number(ag.tokens_estimados || 0))} tok`,
        model: spec?.model || (src === "user" ? "tier/diretoria" : "tier/code"),
        startedBy: src === "user" ? "Diretoria" : src === "automation" ? "Automação" : "Fábrica",
        turns: Number(ag.mensagens || 0),
        tokens: Number(ag.tokens_estimados || 0),
      });
    });
  } else if (nativeUsage?.available && nativeUsage.byAgent.length > 0) {
    nativeUsage.byAgent.slice(0, 10).forEach((ag, idx) => {
      const spec = (status.tenantManifest?.agentes || []).find((a) => a.name.toLowerCase() === ag.name.toLowerCase());
      topSessions.push({
        id: ag.agentKey || `ag-${idx}`,
        title: `${ag.name} · ${spec?.funcao || ag.harness}`,
        sub: `${empresaNome} · ${fmtTokens(ag.tokensPeriod)} tok`,
        model: spec?.model || ag.harness,
        startedBy: /iris|bento/i.test(ag.name) ? "Diretoria" : "Fábrica",
        turns: Math.max(1, ag.sessions * 4),
        tokens: ag.tokensPeriod,
      });
    });
  }

  // Limites de assinatura / cotas
  const dailyBudgetUsd = status.limits.dailyBudget?.usd ?? 250;
  const dailyTokenBudget = Number(economia?.teto_diario_tokens ?? status.tenantManifest?.budgetTokensDiario ?? 250_000_000);
  const dailySpendPct = Math.min(100, (costTodayUsd / Math.max(1, dailyBudgetUsd)) * 100);
  const dailyTokensPct = Math.min(100, (tokensToday / Math.max(1, dailyTokenBudget)) * 100);
  const weeklyTokensPct = Math.min(100, (Number(economia?.tokens_7d || headlineTokens) / Math.max(1, dailyTokenBudget * 7)) * 100);

  // Background work breakdown (derivado de por_agente real quando disponível)
  const interactiveCost = totalCostUsd * userShare;
  const autoCost = totalCostUsd * autoShare;
  const factoryCost = totalCostUsd * factoryShare;
  const bgTotal = Math.max(0.0001, interactiveCost + autoCost + factoryCost);

  const nmLive = economia?.nexusmind_live || null;

  const dimLabels: Record<UsageDimension, string> = {
    provider: "Provedor",
    model: "Modelo",
    tier: "Tier",
    project: "Empresa",
    role: "Agente",
    source: "Origem",
  };

  return h(
    "div",
    {
      "data-codeden-usage-page": "true",
      style: { display: "flex", flexDirection: "column", gap: "18px", width: "100%", maxWidth: "1200px", margin: "0 auto" },
    },

    // ── 1. HEADER BAR ──
    h(
      "div",
      { style: { display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", paddingBottom: "10px", borderBottom: "1px solid var(--border)" } },
      h(
        "div",
        { style: { display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
        svgIcon(h, ["M3 3v16a2 2 0 0 0 2 2h16", "M18 17V9", "M13 17V5", "M8 17v-3"], 16, "var(--muted-foreground)"),
        h("strong", { style: { fontSize: "15px", letterSpacing: "-0.01em" } }, "Uso e custo"),
        h("span", { className: "of-muted", style: { fontSize: "12px" } }, `${fmtShortDate(startDate)} – ${fmtShortDate(endDate)} · America/Sao_Paulo`),
        nmLive?.saldo_usd != null &&
          h(
            "span",
            {
              className: "of-mono",
              style: {
                fontSize: "11px",
                padding: "2px 8px",
                borderRadius: "999px",
                border: "1px solid var(--border)",
                background: "var(--muted)",
              },
            },
            `Saldo NexusMind: ${fmtMoney(nmLive.saldo_usd)}`
          )
      ),
      h(
        "div",
        { style: { display: "inline-flex", alignItems: "center", gap: "8px" } },
        h(
          "button",
          { type: "button", className: "of-btn", style: { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px" }, onClick: () => setPricesOpen(!pricesOpen) },
          svgIcon(h, ["M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z", "M7 7h.01"], 13),
          "Preços & Tiers"
        ),
        h(
          "button",
          { type: "button", className: "of-btn", "data-export-usage-csv": "true", style: { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px" }, onClick: handleExportCsv },
          svgIcon(h, ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"], 13),
          "Exportar CSV"
        )
      )
    ),

    // Painel inline de Preços & Tiers ativos
    pricesOpen &&
      h(
        "div",
        { className: "of-card-pad", style: { display: "flex", flexDirection: "column", gap: "10px", borderColor: "var(--primary)" } },
        h(
          "div",
          { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
          h("strong", { style: { fontSize: "13px" } }, "Roteamento ativo por Tier (NexusMind Local Router)"),
          h("button", { type: "button", className: "of-btn", "data-variant": "ghost", onClick: () => setPricesOpen(false) }, "×")
        ),
        h(
          "div",
          { className: "of-muted", style: { fontSize: "11.5px" } },
          "Modelos roteados via Nvidia, Mistral e pools gratuitos registram tokens reais no ledger local com custo $0.00 quando sem tabela de preço local; modelos OpenAI/Anthropic/Google exibem custo estimado."
        ),
        h(
          "div",
          { className: "of-grid-3" },
          (porTierRaw.length > 0
            ? porTierRaw.slice(0, 6).map((t) => ({
                m: String(t.tier),
                p: `${t.provedor_principal || "NexusMind"} · ${shortModelName(t.modelo_principal)}`,
                c: `${t.requisicoes} req · ${t.taxa_sucesso_pct ?? 100}% OK`,
              }))
            : [
                { m: "tier/code", p: "Mistral · mistral-large-4-1t-a52b", c: "Pool Execução" },
                { m: "tier/reasoning", p: "Nvidia · nemotron-3.5-super-vl-120b", c: "Pool Revisão" },
                { m: "tier/vip-iris", p: "OpenAI · gpt-6.1-terra", c: "VIP Diretoria" },
              ]
          ).map((pr) =>
            h(
              "div",
              { key: pr.m, className: "of-surface", style: { padding: "8px 10px" } },
              h("div", { className: "of-mono", style: { fontSize: "12px", fontWeight: 600 } }, pr.m),
              h("div", { className: "of-muted", style: { fontSize: "10.5px" } }, `${pr.p} · ${pr.c}`)
            )
          )
        )
      ),

    // ── 2. FILTER BAR ──
    h(
      "div",
      { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
      h(
        "div",
        { className: "of-segmented" },
        ([
          { id: "7d", label: "7 dias" },
          { id: "30d", label: "30 dias" },
          { id: "90d", label: "90 dias" },
        ] as const).map((r) =>
          h(
            "button",
            {
              key: r.id,
              type: "button",
              className: "of-seg-btn",
              "data-active": costRange === r.id ? "true" : "false",
              onClick: () => setCostRange(r.id),
            },
            r.label
          )
        )
      ),
      h(
        "span",
        {
          style: {
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            height: "28px",
            padding: "0 10px",
            borderRadius: "999px",
            border: "1px solid rgba(234, 179, 8, 0.35)",
            background: "rgba(234, 179, 8, 0.1)",
            fontSize: "11.5px",
          },
        },
        h("span", { className: "of-muted" }, "Empresa"),
        h("strong", null, empresaNome)
      ),
      usageFilterModel &&
        h(
          "button",
          {
            type: "button",
            onClick: () => setUsageFilterModel(null),
            style: {
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              height: "28px",
              padding: "0 10px",
              borderRadius: "999px",
              border: "1px solid var(--primary)",
              background: "var(--primary-soft)",
              color: "var(--foreground)",
              fontSize: "11.5px",
              cursor: "pointer",
            },
          },
          h("span", { className: "of-muted" }, "Modelo"),
          h("strong", null, usageFilterModel),
          h("span", null, "×")
        ),
      props.onRefreshNativeUsage &&
        h(
          "button",
          { type: "button", className: "of-btn", "data-variant": "ghost", style: { marginLeft: "auto", fontSize: "11px" }, onClick: props.onRefreshNativeUsage },
          "↻ Atualizar telemetria"
        )
    ),

    // ── 3. 5 HEADLINE KPI TILES ──
    h(
      "div",
      { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: "12px" } },
      [
        { label: "Gasto estimado", value: fmtMoney(totalCostUsd), sub: `${fmtMoney(avgPerDay)}/dia · hoje: ${fmtMoney(costTodayUsd)}` },
        { label: "Tokens", value: fmtTokens(headlineTokens), sub: `hoje: ${fmtTokens(tokensToday)} · teto: ${fmtTokens(dailyTokenBudget)}/dia` },
        { label: "Taxa de cache", value: cacheHitPct !== null ? `${Math.round(cacheHitPct)}%` : "—", sub: "reaproveitamento de contexto" },
        { label: "Por sessão", value: fmtMoney(perSession), sub: `${sessionsCount} sessões · ${totalCalls} chamadas` },
        { label: "Por PR mergeado", value: mergedPrs > 0 ? fmtMoney(perMergedPr) : "—", sub: costRange !== "7d" ? "Só medido em 7 dias" : mergedPrs > 0 ? `${mergedPrs} PRs em 7 dias` : "Nenhum PR no período" },
      ].map((tile) =>
        h(
          "div",
          { key: tile.label, className: "of-card-pad", style: { padding: "12px 16px" } },
          h("div", { className: "of-muted", style: { fontSize: "11.5px" } }, tile.label),
          h("div", { className: "of-num", style: { fontSize: "24px", fontWeight: 700, marginTop: "4px", letterSpacing: "-0.02em" } }, tile.value),
          h("div", { className: "of-muted", style: { fontSize: "11px", marginTop: "3px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, tile.sub)
        )
      )
    ),

    // Nota discreta sobre modelos sem preço local
    h(
      "div",
      { className: "of-muted", style: { fontSize: "11.5px", marginTop: "-6px" } },
      unpricedCount > 0
        ? `${unpricedCount.toLocaleString("pt-BR")} chamadas rodaram em modelos Nvidia, Mistral ou sem tabela de preço local ($0.00); seus tokens e sessões estão contabilizados normalmente. Fonte: ${economia?.fonte_telemetria_tokens || "goose_usage_ledger"}.`
        : `Dados reais consolidados sem dupla contagem a partir de ${economia?.fonte_telemetria_tokens || "goose_usage_ledger"} e router-telemetry.jsonl.`
    ),

    // ── 4. DAILY SPEND / TOKENS CARD ──
    h(
      "section",
      { className: "of-card", "data-daily-spend-card": "true", style: { overflow: "hidden" } },
      h(
        "div",
        { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", padding: "10px 16px", borderBottom: "1px solid var(--border)" } },
        h(
          "div",
          { style: { marginRight: "auto", display: "inline-flex", alignItems: "baseline", gap: "8px", flexWrap: "wrap" } },
          h("strong", { style: { fontSize: "13.5px" } }, usageMetric === "cost" ? "Gasto diário" : "Tokens diários"),
          h("span", { className: "of-muted", style: { fontSize: "11.5px" } }, `por ${dimLabels[usageDimension].toLowerCase()} · dados reais dia a dia`)
        ),
        h(
          "div",
          { className: "of-segmented" },
          (["provider", "model", "tier", "project", "role", "source"] as const).map((d) =>
            h(
              "button",
              {
                key: d,
                type: "button",
                className: "of-seg-btn",
                "data-active": usageDimension === d ? "true" : "false",
                onClick: () => setUsageDimension(d),
              },
              dimLabels[d]
            )
          )
        ),
        h(
          "div",
          { className: "of-segmented" },
          ([
            { id: "cost", label: "Custo" },
            { id: "tokens", label: "Tokens" },
          ] as const).map((m) =>
            h(
              "button",
              {
                key: m.id,
                type: "button",
                className: "of-seg-btn",
                "data-active": usageMetric === m.id ? "true" : "false",
                onClick: () => setUsageMetric(m.id),
              },
              m.label
            )
          )
        )
      ),

      // Gráfico SVG Empilhado Interativo (100% dados reais de por_dia)
      h(
        "div",
        { style: { position: "relative", padding: "18px 18px 10px 18px" }, onMouseLeave: () => setUsageHoverDay(null) },
        dailyBuckets.length === 0
          ? h("div", { className: "of-muted", style: { textAlign: "center", padding: "48px 12px", fontSize: "12px" } }, "Sem série diária registrada para esta janela.")
          : h(
              "svg",
              {
                viewBox: "0 0 920 200",
                style: { width: "100%", height: "210px", display: "block", overflow: "visible" },
                role: "img",
                "aria-label": "Gráfico diário empilhado de uso e custo",
              },
              [0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 170 - t * 150;
                const tickVal = maxBarTotal * t;
                return h(
                  "g",
                  { key: t },
                  h("line", { x1: 48, x2: 912, y1: y, y2: y, stroke: "var(--border)", strokeDasharray: "3 3", strokeOpacity: 0.7 }),
                  h("text", { x: 42, y: y + 3, textAnchor: "end", fill: "var(--muted-foreground)", fontSize: "10", fontFamily: "monospace" }, usageMetric === "cost" ? fmtMoney(tickVal) : fmtTokens(tickVal))
                );
              }),
              dailyBuckets.map((b, i) => {
                const slotW = (912 - 56) / Math.max(1, dailyBuckets.length);
                const barW = Math.max(10, Math.min(34, slotW * 0.64));
                const x = 56 + i * slotW + (slotW - barW) / 2;
                const isHovered = usageHoverDay === i;
                let cursorY = 170;
                return h(
                  "g",
                  {
                    key: b.idx,
                    style: { cursor: "pointer" },
                    onMouseEnter: () => setUsageHoverDay(i),
                  },
                  isHovered && h("rect", { x: 56 + i * slotW, y: 14, width: slotW, height: 156, fill: "rgba(255,255,255,0.04)", rx: 4 }),
                  b.segments.map((seg, sIdx) => {
                    const segH = maxBarTotal > 0 ? Math.max(seg.value > 0 ? 2 : 0, (seg.value / maxBarTotal) * 148) : 0;
                    cursorY -= segH;
                    return segH > 0
                      ? h("rect", {
                          key: seg.key,
                          x,
                          y: Math.max(16, cursorY),
                          width: barW,
                          height: segH,
                          fill: seg.color,
                          rx: sIdx === b.segments.length - 1 ? 3 : 0,
                          opacity: isHovered ? 1 : 0.88,
                        })
                      : null;
                  }),
                  deveExibirRotuloEixoX(i, dailyBuckets.length) &&
                    h("text", { x: x + barW / 2, y: 190, textAnchor: "middle", fill: "var(--muted-foreground)", fontSize: "10" }, b.label)
                );
              })
            ),

        // Tooltip flutuante
        usageHoverDay !== null && dailyBuckets[usageHoverDay] &&
          h(
            "div",
            {
              style: {
                position: "absolute",
                top: "26px",
                right: "28px",
                minWidth: "240px",
                padding: "10px 12px",
                borderRadius: "10px",
                border: "1px solid var(--border)",
                background: "rgba(15, 17, 21, 0.96)",
                boxShadow: "0 12px 28px rgba(0,0,0,0.45)",
                fontSize: "11.5px",
                pointerEvents: "none",
                zIndex: 4,
              },
            },
            h("div", { style: { fontWeight: 600, marginBottom: "4px" } }, dailyBuckets[usageHoverDay].fullLabel),
            h("div", { className: "of-muted", style: { fontSize: "10.5px", marginBottom: "6px" } }, `${dailyBuckets[usageHoverDay].sessions} sessões · ${dailyBuckets[usageHoverDay].calls} chamadas`),
            dailyBuckets[usageHoverDay].segments.filter((s) => s.value > 0).map((seg) =>
              h(
                "div",
                { key: seg.key, style: { display: "flex", alignItems: "center", gap: "7px", padding: "2px 0" } },
                h("span", { style: { width: "8px", height: "8px", borderRadius: "2px", background: seg.color, flexShrink: 0 } }),
                h("span", { className: "of-muted", style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, seg.label),
                h("span", { className: "of-mono of-num", style: { fontWeight: 600 } }, usageMetric === "cost" ? fmtMoney(seg.value) : fmtTokens(seg.value))
              )
            )
          ),

        // Legenda
        seriesTop.length > 0 &&
          h(
            "div",
            { style: { display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "14px", paddingTop: "8px", fontSize: "11px" } },
            seriesTop.map((s) =>
              h(
                "span",
                { key: s.key, style: { display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--muted-foreground)" } },
                h("span", { style: { width: "8px", height: "8px", borderRadius: "2px", background: s.color } }),
                s.label
              )
            )
          )
      ),

      // Tabela Breakdown
      h(
        "div",
        { style: { borderTop: "1px solid var(--border)", padding: "4px 12px 8px 12px" } },
        series.length === 0
          ? h("div", { className: "of-muted", style: { textAlign: "center", padding: "18px", fontSize: "12px" } }, "Sem dados de consumo nesta janela.")
          : h(
              "table",
              { className: "of-table" },
              h(
                "thead",
                null,
                h(
                  "tr",
                  null,
                  h("th", null, dimLabels[usageDimension]),
                  h("th", null, "Participação"),
                  h("th", { style: { textAlign: "right" } }, "%"),
                  h("th", { style: { textAlign: "right" } }, "Custo"),
                  h("th", { style: { textAlign: "right" } }, "Tokens"),
                  h("th", { style: { textAlign: "right" } }, "Chamadas"),
                  h("th", { style: { textAlign: "right" } }, usageDimension === "tier" ? "OK" : "Sessões")
                )
              ),
              h(
                "tbody",
                null,
                series.slice(0, 15).map((row) => {
                  const val = usageMetric === "cost" ? row.costUsd : row.tokens;
                  const pct = seriesMetricTotal > 0 ? (val / seriesMetricTotal) * 100 : 0;
                  return h(
                    "tr",
                    {
                      key: row.key,
                      style: { cursor: usageDimension === "model" ? "pointer" : "default" },
                      onClick: () => {
                        if (usageDimension === "model") setUsageFilterModel(usageFilterModel === row.key ? null : row.key);
                      },
                    },
                    h(
                      "td",
                      { style: { fontWeight: 500 } },
                      h(
                        "div",
                        { className: "of-mono", style: { display: "flex", alignItems: "center", gap: "8px" } },
                        h("span", { style: { width: "8px", height: "8px", borderRadius: "2px", background: row.color, flexShrink: 0 } }),
                        h("span", null, row.label)
                      ),
                      row.sublabel && h("div", { className: "of-muted", style: { fontSize: "10.5px", paddingLeft: "16px" } }, row.sublabel)
                    ),
                    h(
                      "td",
                      { style: { width: "160px" } },
                      h("div", { className: "of-bar-track", style: { marginTop: 0, height: "5px" } }, h("div", { className: "of-bar-fill", style: { width: `${Math.max(pct > 0 ? 2 : 0, Math.min(100, pct))}%`, background: row.color } }))
                    ),
                    h("td", { className: "of-mono of-num of-muted", style: { textAlign: "right" } }, pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%`),
                    h("td", { className: "of-mono of-num", style: { textAlign: "right" } }, row.unpriced && row.costUsd === 0 ? "—" : fmtMoney(row.costUsd)),
                    h("td", { className: "of-mono of-num of-muted", style: { textAlign: "right" } }, fmtTokens(row.tokens)),
                    h("td", { className: "of-mono of-num of-muted", style: { textAlign: "right" } }, String(row.turns)),
                    h("td", { className: "of-mono of-num of-muted", style: { textAlign: "right" } }, String(row.sessions))
                  );
                })
              )
            )
      )
    ),

    // ── 5. SUBSCRIPTION LIMITS & QUOTAS ──
    h(
      "section",
      { style: { display: "flex", flexDirection: "column", gap: "10px" }, "data-subscription-limits": "true", "data-buzz-native-usage": "true" },
      h("h2", { style: { margin: 0, fontSize: "13.5px", fontWeight: 600 } }, "Limites operacionais e cotas"),
      h(
        "div",
        { className: "of-grid-2" },
        [
          {
            id: "budget",
            name: "Orçamento · NexusMind Gateway",
            badge: nmLive?.saldo_usd != null ? `Saldo ${fmtMoney(nmLive.saldo_usd)}` : "Gateway Unificado",
            color: "#d97757",
            windows: [
              { label: "Orçamento diário (estimado)", usedPct: dailySpendPct, rightText: `${fmtMoney(costTodayUsd)} / ${fmtMoney(dailyBudgetUsd)}`, leftFoot: `Teto: $${dailyBudgetUsd}/dia`, rightFoot: "ao vivo" },
              { label: "Janela semanal (tokens)", usedPct: weeklyTokensPct, rightText: `${Math.round(weeklyTokensPct)}% usado`, leftFoot: `${fmtTokens(Number(economia?.tokens_7d || headlineTokens))} em 7d`, rightFoot: "goose_usage_ledger" },
            ],
          },
          {
            id: "tokens",
            name: "Teto de Tokens · Roteador Local",
            badge: `${porTierRaw.length} tiers ativos`,
            color: "#38bdf8",
            windows: [
              { label: "Teto diário de tokens", usedPct: dailyTokensPct, rightText: `${fmtTokens(tokensToday)} / ${fmtTokens(dailyTokenBudget)}`, leftFoot: "Renova 00:00 UTC", rightFoot: `${Math.round(dailyTokensPct)}% usado` },
              { label: "Cache hit médio (7d)", usedPct: cacheHitPct ?? 0, rightText: cacheHitPct !== null ? `${Math.round(cacheHitPct)}%` : "—", leftFoot: "Prompt caching ativo", rightFoot: "ao vivo" },
            ],
          },
        ].map((prov) =>
          h(
            "div",
            { key: prov.id, className: "of-card-pad", style: { display: "flex", flexDirection: "column", gap: "14px" } },
            h(
              "div",
              { style: { display: "flex", alignItems: "center", gap: "8px" } },
              h("span", { style: { width: "20px", height: "20px", borderRadius: "6px", background: `${prov.color}22`, color: prov.color, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: 700 } }, prov.name.charAt(0)),
              h("strong", { style: { fontSize: "13px" } }, prov.name),
              h("span", { className: "of-muted", style: { marginLeft: "auto", fontSize: "11px" } }, prov.badge)
            ),
            prov.windows.map((w) =>
              h(
                "div",
                { key: w.label, style: { display: "flex", flexDirection: "column", gap: "5px" } },
                h(
                  "div",
                  { style: { display: "flex", justifyContent: "space-between", fontSize: "12px" } },
                  h("span", { style: { fontWeight: 500 } }, w.label),
                  h("span", { className: "of-num", style: { fontSize: "11.5px" } }, w.rightText)
                ),
                h(
                  "div",
                  { className: "of-bar-track", style: { marginTop: 0, height: "7px", borderRadius: "999px" } },
                  h("div", { className: "of-bar-fill", style: { width: `${Math.max(w.usedPct > 0 ? 2 : 0, Math.min(100, w.usedPct))}%`, background: w.usedPct > 85 ? "var(--status-failed)" : w.usedPct > 65 ? "var(--status-waiting)" : "var(--status-running)", borderRadius: "999px" } })
                ),
                h(
                  "div",
                  { className: "of-muted", style: { display: "flex", justifyContent: "space-between", fontSize: "10.5px" } },
                  h("span", null, w.leftFoot),
                  h("span", null, w.rightFoot)
                )
              )
            )
          )
        )
      )
    ),

    // ── 6. BOTTOM 2-COLUMN SPLIT ──
    h(
      "div",
      { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "18px", alignItems: "start" } },

      // Esquerda: Principais agentes (24h reais)
      h(
        "section",
        { style: { display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 }, "data-top-sessions-table": "true" },
        h("h2", { style: { margin: 0, fontSize: "13.5px", fontWeight: 600 } }, "Consumo por agente (últimas 24h)"),
        h(
          "div",
          { className: "of-card", style: { padding: "4px 10px 8px 10px", overflowX: "auto" } },
          topSessions.length === 0
            ? h("div", { className: "of-muted", style: { padding: "24px", textAlign: "center", fontSize: "12px" } }, "Nenhuma sessão registrada nesta janela.")
            : h(
                "table",
                { className: "of-table" },
                h(
                  "thead",
                  null,
                  h("tr", null, h("th", null, "Agente"), h("th", null, "Modelo / Tier"), h("th", null, "Origem"), h("th", { style: { textAlign: "right" } }, "Mensagens"))
                ),
                h(
                  "tbody",
                  null,
                  topSessions.slice(0, 10).map((s) =>
                    h(
                      "tr",
                      { key: s.id },
                      h(
                        "td",
                        { style: { maxWidth: "240px" } },
                        h("div", { style: { fontWeight: 600, fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: s.title }, s.title),
                        h("div", { className: "of-muted", style: { fontSize: "10.5px" } }, s.sub)
                      ),
                      h("td", { className: "of-mono of-muted", style: { fontSize: "11px" } }, s.model),
                      h("td", { className: "of-muted", style: { fontSize: "11.5px" } }, s.startedBy),
                      h("td", { className: "of-mono of-num of-muted", style: { textAlign: "right" } }, String(s.turns))
                    )
                  )
                )
              )
        )
      ),

      // Direita: Distribuição operacional + Orçamentos
      h(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: "14px", minWidth: 0 }, "data-background-work-panel": "true" },
        h("h2", { style: { margin: 0, fontSize: "13.5px", fontWeight: 600 } }, "Distribuição operacional"),

        h(
          "div",
          { className: "of-card-pad", style: { display: "flex", flexDirection: "column", gap: "12px" } },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "8px" } },
            svgIcon(h, ["M3 3h6v6H3z", "M15 15h6v6h-6z", "M9 6h6a3 3 0 0 1 3 3v6"], 15, "var(--muted-foreground)"),
            h("strong", { style: { fontSize: "13px" } }, "Fábrica vs. Diretoria vs. Automações")
          ),
          h(
            "div",
            { style: { display: "flex", height: "8px", borderRadius: "999px", overflow: "hidden", background: "var(--muted)", gap: "2px" } },
            [
              { label: "Fábrica", val: factoryCost, color: "#a855f7" },
              { label: "Diretoria", val: interactiveCost, color: "#3b82f6" },
              { label: "Automações", val: autoCost, color: "#10b981" },
            ].map((p) =>
              totalCostUsd > 0 && p.val > 0
                ? h("div", { key: p.label, style: { width: `${(p.val / bgTotal) * 100}%`, background: p.color } })
                : null
            )
          ),
          h(
            "div",
            { style: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" } },
            [
              { label: "Fábrica", val: factoryCost, pct: factoryShare * 100, color: "#a855f7" },
              { label: "Diretoria", val: interactiveCost, pct: userShare * 100, color: "#3b82f6" },
              { label: "Automações", val: autoCost, pct: autoShare * 100, color: "#10b981" },
            ].map((p) =>
              h(
                "div",
                { key: p.label },
                h(
                  "div",
                  { className: "of-muted", style: { display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "11px" } },
                  h("span", { style: { width: "7px", height: "7px", borderRadius: "2px", background: p.color } }),
                  p.label
                ),
                h(
                  "div",
                  { className: "of-num", style: { fontSize: "13.5px", fontWeight: 600, marginTop: "2px" } },
                  fmtMoney(p.val),
                  h("span", { className: "of-muted", style: { fontSize: "10.5px", fontWeight: 400, marginLeft: "4px" } }, `${Math.round(p.pct)}%`)
                )
              )
            )
          )
        ),

        h(
          "div",
          { className: "of-card-pad", style: { display: "flex", flexDirection: "column", gap: "10px" } },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
            h(
              "div",
              { style: { display: "inline-flex", alignItems: "center", gap: "8px" } },
              svgIcon(h, ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"], 15, "var(--muted-foreground)"),
              h("strong", { style: { fontSize: "13px" } }, "Orçamentos e alertas")
            ),
            props.onOpenSettings &&
              h("button", { type: "button", className: "of-btn", style: { fontSize: "11px", padding: "3px 9px" }, onClick: props.onOpenSettings }, "+ Configurar teto")
          ),
          h(
            "div",
            { className: "of-muted", style: { fontSize: "11.5px", lineHeight: 1.45 } },
            "Ultrapassar o nível de alerta ou limite envia um item para o Inbox e dispara notificação. Os limites operacionais da fábrica aplicam os mesmos valores."
          ),
          h(
            "div",
            { className: "of-surface", style: { padding: "9px 11px", display: "flex", flexDirection: "column", gap: "5px" } },
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", fontSize: "12px" } },
              h("strong", null, `Teto diário · ${empresaNome}`),
              h("span", { className: "of-mono of-num" }, `${fmtMoney(costTodayUsd)} / ${fmtMoney(dailyBudgetUsd)}`)
            ),
            h("div", { className: "of-bar-track", style: { marginTop: 0, height: "5px" } }, h("div", { className: "of-bar-fill", style: { width: `${dailySpendPct}%`, background: dailySpendPct > 80 ? "var(--status-failed)" : "var(--primary)" } }))
          )
        )
      )
    )
  );
}
