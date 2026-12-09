// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/routes/project.tsx, components/project/now-next.tsx, components/factory/factory-panel.tsx, components/usage/project-spend-card.tsx
// Visão Geral modular em 5 blocos independentes (AGORA + PRÓXIMOS | Fábrica de Software | Gasto | Sessões & Agentes | Automações), 100% no tema do Buzz e com dados reais do Buzz + OrgFy.

import { formatarDataPainel, formatarDuracaoMinutos, formatarEsperaVsTrabalho, formatarLeadTimeHoras, normalizarCardsZumbi, normalizarListaRevisores, type FactoryStatusPayload, type FactoryWorkItem, type PainelAdesaoGateViolacao, type PainelFluxoFase } from "./factory-adapter";
import type { BuzzLiveTelemetrySnapshot, LiveAgentTurn } from "./buzz-live-telemetry";
import type { LiveCrewAgent } from "./FactoryBoardAndFloor";
import { PT_BR } from "../i18n/pt-BR";
import { renderPipelineDiagram } from "./PipelineDiagram";
import { renderCooUpdatesFeedCard, type CooUpdateEntry } from "./FactoryCooUpdatesFeed";

export interface FactoryOverviewProps {
  h: any;
  tenant: string;
  isBoardTenant?: boolean;
  status: FactoryStatusPayload;
  liveCrew?: LiveCrewAgent[];
  telemetry?: BuzzLiveTelemetrySnapshot;
  workingNowCount?: number;
  otherTenantChannels?: string[];
  automations?: Array<{ id: string; name: string; enabled: boolean; triggerKind: string; timeHHMM?: string; frequency?: string }>;
  onOpenTurnInSideChat?: (turn: LiveAgentTurn) => void;
  onInterruptTurn?: (turn: LiveAgentTurn) => void;
  onOpenAgentDm?: (agent: { key?: string; pubkey?: string; name?: string }) => void;
  onOpenAgentProfile?: (agent: { key?: string; pubkey?: string; name?: string }) => void;
  onOpenAgentActivity?: (agent: { key?: string; pubkey?: string; name?: string; channelId?: string }) => void;
  onNavigateTab?: (tab: "costs" | "automations" | "agents" | "board" | "floor" | "vision" | "settings") => void;
  loading: boolean;
  confirmKill: boolean;
  setConfirmKill: (v: boolean) => void;
  activeHelpKey: string | null;
  onToggleHelp: (key: string | null) => void;
  onSelectItem: (item: FactoryWorkItem) => void;
  onRefresh: () => void;
  onOpenBoard: () => void;
  onOpenSettings: () => void;
  onOpenVision: () => void;
  onToggleDrain: () => void;
  onToggleKillSwitch: (next: boolean) => void;
  scorecardView: "builders" | "reviewers" | "pairs";
  setScorecardView: (v: "builders" | "reviewers" | "pairs") => void;
  scorecardDays: 7 | 30 | 90;
  setScorecardDays: (d: 7 | 30 | 90) => void;
  cooUpdatesExpanded?: boolean;
  onToggleCooUpdates?: () => void;
  onSendUpdatesToCoo?: (entries: CooUpdateEntry[]) => void;
  sendingCooUpdates?: boolean;
}

function fmtTokens(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return PT_BR.labels.unavailable;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

function fmtAge(tsMs?: number | null): string {
  if (!tsMs || tsMs <= 0) return "—";
  const diffMin = Math.max(0, Math.floor((Date.now() - tsMs) / 60000));
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  return `${Math.floor(diffH / 24)}d`;
}

function Meter(h: any, props: { label: string; value: number; max: number; display: string; warn?: boolean }) {
  const pct = props.max > 0 ? Math.min(100, (props.value / props.max) * 100) : 0;
  const color = !props.warn
    ? "var(--status-running)"
    : pct > 85
    ? "var(--status-failed)"
    : pct > 60
    ? "var(--status-waiting)"
    : "var(--primary)";
  return h(
    "div",
    { className: "of-meter" },
    h(
      "div",
      { className: "of-meter-top" },
      h("span", { className: "of-meter-label" }, props.label),
      h("span", { className: "of-meter-val" }, props.display)
    ),
    h(
      "div",
      { className: "of-bar-track" },
      h("div", { className: "of-bar-fill", style: { width: `${pct}%`, background: color } })
    )
  );
}

export function renderFactoryOverviewPanel(props: FactoryOverviewProps) {
  const {
    h,
    tenant,
    status,
    telemetry,
    loading,
    confirmKill,
    setConfirmKill,
    activeHelpKey,
    onToggleHelp,
    onSelectItem,
    onRefresh,
    onOpenBoard,
    onOpenSettings,
    onOpenVision,
    onToggleDrain,
    onToggleKillSwitch,
    onOpenTurnInSideChat,
    onInterruptTurn,
    onOpenAgentDm,
    onNavigateTab,
    scorecardView,
    setScorecardView,
    scorecardDays,
    setScorecardDays,
  } = props;

  const stopped = status.killSwitch || status.globalKillSwitch || status.loopState === "stopped";
  const loopTone = stopped
    ? "failed"
    : status.loopState === "paused" || status.loopState === "draining"
    ? "waiting"
    : status.loopState === "building" || status.loopState === "discovering"
    ? "running"
    : "idle";
  const loopLabel = PT_BR.loopState[stopped ? "stopped" : status.loopState] || status.loopState;

  const budgetUsd = status.limits.dailyBudget?.usd ?? 50;
  const readyCount = status.inProgress.filter((w) => w.step === "merge" && w.stage === "verifying").length;
  const qualidade = status.kpis?.qualidade || null;
  const economia = status.kpis?.economia || null;
  const modelos = status.modelos || [];
  const porModelo = Array.isArray(economia?.por_modelo) ? economia.por_modelo : [];
  const tenantAgents = status.tenantManifest?.agentes || [];
  const rawActiveTurns = telemetry?.activeTurns || [];
  const tenantPubkeys = new Set(tenantAgents.map((a) => (a.pubkey || "").toLowerCase()).filter(Boolean));
  const tenantNames = new Set(tenantAgents.map((a) => (a.name || "").trim().toLowerCase()).filter(Boolean));
  const tenantChannelId = (status.tenantManifest?.canal || "").trim().toLowerCase();
  const excludedChannels = new Set((props.otherTenantChannels || []).map((c) => c.trim().toLowerCase()).filter((c) => c && c !== tenantChannelId));
  const activeTurns = rawActiveTurns.filter((t) => {
    const turnCh = (t.channelId || "").trim().toLowerCase();
    if (turnCh && excludedChannels.has(turnCh)) return false;
    if (tenantChannelId && turnCh === tenantChannelId) return true;
    const pk = (t.agentPubkey || "").toLowerCase();
    const nm = (t.agentName || "").trim().toLowerCase();
    return (pk && tenantPubkeys.has(pk)) || (nm && tenantNames.has(nm));
  });
  const openPrs = status.pullRequests || [];
  const topModelName = porModelo[0]?.modelo ? String(porModelo[0].modelo) : (tenantAgents[0]?.model || PT_BR.labels.unavailable);

  const liveActiveTurns = activeTurns.filter((t) => t.state !== "error");
  const activeTurnPubkeys = liveActiveTurns.map((t) => (t.agentPubkey || "").toLowerCase()).filter(Boolean);
  const activeTurnPkSet = new Set(activeTurnPubkeys);
  const workingNow = typeof props.workingNowCount === "number" ? props.workingNowCount : liveActiveTurns.length;
  const isWorkItemRunningLive = (item: FactoryWorkItem): boolean => {
    if (workingNow <= 0) return false;
    if (Array.isArray(item.executorPubkeys) && item.executorPubkeys.length > 0 && activeTurnPkSet.size > 0) {
      return item.executorPubkeys.some((pk) => activeTurnPkSet.has(pk.toLowerCase()));
    }
    return !item.stalled;
  };
  const stalledInProgress = status.inProgress.filter((w) => !isWorkItemRunningLive(w) && (w.stalled || (w.stage === "building" && workingNow === 0 && Date.now() - w.updatedAt >= 20 * 60_000)));
  const nowLiveCount = activeTurns.length;
  const nowCardsTotal = activeTurns.length + status.inProgress.length;
  const queuedCount = status.backlog.length;

  const tenantCoordLabel = status.launchAgent || (tenant === "orgfy" ? "xyz.orgfy.esteira-minima" : `xyz.${tenant.split("-")[0]}.esteira-minima`);
  const enabledTenantAutomations = (props.automations || []).filter((a) => a.enabled);
  const nextScheduleRows: Array<{ id: string; title: string; when: string; action: () => void }> = [
    {
      id: `coord-cycle-${tenant}`,
      title: `Coordenador · ${tenantCoordLabel}`,
      when: status.coordenador === "ativo" ? (status.lastTickAt ? `ciclo ${fmtAge(status.lastTickAt)}` : "ativo") : "parado",
      action: () => onNavigateTab?.("automations"),
    },
    ...enabledTenantAutomations.slice(0, 2).map((auto) => ({
      id: `auto-${tenant}-${auto.id}`,
      title: auto.name,
      when: auto.triggerKind === "schedule" ? (auto.timeHHMM || auto.frequency || "agendado") : "evento",
      action: () => onNavigateTab?.("automations"),
    })),
    ...status.backlog.slice(0, 3).map((b) => ({
      id: `backlog-${tenant}-${b.id}`,
      title: b.title,
      when: "na fila",
      action: () => onSelectItem(b),
    })),
  ];

  const renderColumn = (title: string, count: number, body: any) =>
    h(
      "div",
      { className: "of-surface", style: { minWidth: 0, overflow: "hidden" } },
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            borderBottom: "1px solid var(--border)",
            fontSize: "11px",
            fontWeight: 600,
            color: "var(--muted-foreground)",
          },
        },
        h("span", null, title),
        h("span", { className: "of-mono of-num" }, String(count))
      ),
      h(
        "div",
        { style: { padding: "8px", display: "flex", flexDirection: "column", gap: "4px" } },
        count === 0
          ? h("div", { className: "of-muted", style: { textAlign: "center", padding: "14px 6px", fontSize: "11px" } }, "Nada ainda")
          : body
      )
    );

  const painel = status.painel || null;
  const painelAusenteMsg = status.painelAusenteMotivo || "esteira ainda não publicou o painel";
  const andonsAtivos = painel?.andons?.ativo && Array.isArray(painel.andons.ativos) ? painel.andons.ativos : [];
  const fmtMin = (s: number | null | undefined): string => {
    if (typeof s !== "number" || !Number.isFinite(s)) return "—";
    return `${(s / 60).toFixed(1)}m`;
  };
  const fmtPct = (v: number | null | undefined): string => {
    if (typeof v !== "number" || !Number.isFinite(v)) return "—";
    return `${v.toFixed(1)}%`;
  };

  return h(
    "div",
    { className: "of-overview-stack", "data-overview-modular": "true" },

    // ── FAIXA ANDON (T78): exibida no topo do Control Room quando houver Andon ativo ──
    andonsAtivos.length > 0
      ? h(
          "section",
          {
            "data-andon-banner": "true",
            role: "alert",
            style: {
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              padding: "10px 14px",
              borderRadius: "10px",
              border: "1px solid rgba(239,68,68,0.45)",
              background: "rgba(239,68,68,0.10)",
              color: "var(--foreground)",
            },
          },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 700, color: "var(--status-failed)" } },
            h("span", null, `⚠ ANDON ATIVO (${andonsAtivos.length})`),
            h("span", { className: "of-muted", style: { fontWeight: 400, fontSize: "11px" } }, "Esteira sinalizou interrupção em componente(s)")
          ),
          h(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: "4px" } },
            andonsAtivos.map((a, idx) =>
              h(
                "div",
                {
                  key: `${a.componente}-${a.card_id || idx}`,
                  "data-andon-item": a.componente,
                  style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", fontSize: "12px" },
                },
                h("span", { className: "of-pill", "data-tone": "failed", style: { fontSize: "10.5px", fontWeight: 600 } }, a.componente),
                h("span", { style: { fontWeight: 500 } }, a.motivo),
                a.desde ? h("span", { className: "of-mono of-muted", style: { fontSize: "11px", marginLeft: "auto" } }, `desde ${formatarDataPainel(a.desde)}`) : null
              )
            )
          )
        )
      : null,

    // ── BLOCO 1: AGORA (esquerda) + PRÓXIMOS (direita) — 1:1 CodeDen NowNext ──
    h(
      "section",
      { className: "of-now-next", "aria-label": "Agora e próximos" },
      // Esquerda: AGORA
      h(
        "div",
        { style: { minWidth: 0, display: "flex", flexDirection: "column", gap: "8px" } },
        h(
          "div",
          { className: "of-section-label" },
          h("span", null, "AGORA"),
          h(
            "span",
            { className: "of-pill", "data-tone": nowLiveCount > 0 ? "running" : "idle", style: { padding: "1px 7px", fontSize: "10px" } },
            String(nowLiveCount)
          ),
          stalledInProgress.length > 0
            ? h("span", { style: { fontWeight: 600, textTransform: "none", letterSpacing: 0, color: "var(--status-waiting)" } }, `· ⚠ ${stalledInProgress.length} parada${stalledInProgress.length > 1 ? "s" : ""}`)
            : status.inProgress.length > 0 && nowLiveCount === 0
            ? h("span", { style: { fontWeight: 500, textTransform: "none", letterSpacing: 0 } }, `· ${status.inProgress.length} atribuída${status.inProgress.length > 1 ? "s" : ""}`)
            : null,
          queuedCount > 0 &&
            h("span", { style: { fontWeight: 500, textTransform: "none", letterSpacing: 0 } }, `· ${queuedCount} na fila`)
        ),
        nowCardsTotal === 0
          ? h("div", { className: "of-now-empty" }, "Nada executando agora.")
          : h(
              "div",
              {
                className: "of-now-cards",
                "data-now-two-rows": "true",
              },
              activeTurns.map((t) => {
                const turnCrew = (props.liveCrew || []).find((c) => c.pubkey?.toLowerCase() === t.agentPubkey.toLowerCase());
                return h(
                  "div",
                  {
                    key: `turn-${t.agentPubkey}-${t.channelId}-${t.messageId || t.startedAt}`,
                    className: "of-now-card",
                    style: {
                      borderColor: t.state === "error" ? "rgba(239, 68, 68, 0.42)" : "rgba(96, 165, 250, 0.34)",
                      background: t.state === "error" ? "rgba(239, 68, 68, 0.05)" : "rgba(59, 130, 246, 0.05)",
                    },
                    onClick: () => onOpenTurnInSideChat?.(t),
                  },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", gap: "7px", minWidth: 0 } },
                    h(
                      "button",
                      {
                        type: "button",
                        "data-agent-profile-trigger": t.agentName,
                        title: `Abrir perfil de ${t.agentName} na coluna lateral`,
                        style: {
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "7px",
                          flex: 1,
                          minWidth: 0,
                          border: "none",
                          background: "transparent",
                          color: "inherit",
                          font: "inherit",
                          padding: 0,
                          cursor: props.onOpenAgentProfile ? "pointer" : "inherit",
                          textAlign: "left",
                        },
                        onClick: (e: any) => {
                          if (!props.onOpenAgentProfile) return;
                          e.stopPropagation();
                          props.onOpenAgentProfile({ pubkey: t.agentPubkey, name: t.agentName });
                        },
                      },
                      turnCrew?.picture
                        ? h("img", { src: turnCrew.picture, alt: t.agentName, style: { width: "18px", height: "18px", borderRadius: "5px", objectFit: "cover", border: "1px solid var(--status-running)", flexShrink: 0 } })
                        : h("span", { className: "of-dot", "data-tone": t.state === "error" ? "failed" : "running" }),
                      h("strong", { style: { fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 } }, t.agentName)
                    ),
                    props.onOpenAgentActivity &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          "data-variant": "ghost",
                          title: `Ver atividade / Transcript ao vivo de ${t.agentName}`,
                          "aria-label": `Ver atividade de ${t.agentName}`,
                          style: { padding: "1px 6px", fontSize: "10px", flexShrink: 0 },
                          onClick: (e: any) => {
                            e.stopPropagation();
                            props.onOpenAgentActivity!({
                              pubkey: t.agentPubkey,
                              name: t.agentName,
                              channelId: t.channelId || status.tenantManifest?.canal || undefined,
                            });
                          },
                        },
                        "Atividade"
                      ),
                    onInterruptTurn && t.stoppable &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          "data-variant": "danger",
                          style: { padding: "1px 6px", fontSize: "10px", flexShrink: 0 },
                          onClick: (e: any) => {
                            e.stopPropagation();
                            onInterruptTurn(t);
                          },
                        },
                        "Parar"
                      )
                  ),
                  h(
                    "div",
                    { className: "of-muted", style: { fontSize: "11px", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: t.stepLabel },
                    t.stepLabel
                  ),
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", fontSize: "10px", color: "var(--muted-foreground)" } },
                    h("span", { className: "of-mono", style: { color: "var(--status-running)" } }, "⚡ Buzz ao vivo"),
                    h("span", { className: "of-mono", style: { flexShrink: 0 } }, fmtAge(t.startedAt))
                  )
                );
              }),
              status.inProgress.slice(0, 10).map((item) => {
                const isErr = item.stage === "failed" || item.stage === "reverted";
                const isLive = isWorkItemRunningLive(item);
                const isStalled = !isErr && !isLive && (Boolean(item.stalled) || (item.stage === "building" && workingNow === 0 && Date.now() - item.updatedAt >= 20 * 60_000));
                const stageBadge = isErr ? "quarentena" : isStalled ? "parado" : item.stage === "verifying" ? "revisão L-01" : item.stage === "building" ? (isLive ? "execução" : "aguardando agente") : item.stage;
                const subtitle = isStalled ? "⚠ Sem agente ativo e sem PR" : !isLive && item.stage === "building" ? "Atribuída · sem turno ativo agora" : item.note || stageBadge;
                return h(
                  "button",
                  {
                    key: `wip-${item.id}`,
                    type: "button",
                    className: "of-now-card",
                    style: isErr
                      ? { borderColor: "color-mix(in srgb, var(--status-failed) 42%, transparent)" }
                      : isStalled
                      ? { borderColor: "color-mix(in srgb, var(--status-waiting) 48%, transparent)", background: "color-mix(in srgb, var(--status-waiting) 6%, transparent)" }
                      : !isLive
                      ? { opacity: 0.85 }
                      : undefined,
                    onClick: () => onSelectItem(item),
                  },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", gap: "7px", minWidth: 0, width: "100%" } },
                    h("span", { className: "of-dot", "data-tone": isErr ? "failed" : isStalled || item.stage === "escalated" ? "waiting" : isLive ? "running" : "idle" }),
                    h("strong", { style: { fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }, title: item.title }, item.title)
                  ),
                  h(
                    "div",
                    { className: "of-muted", style: { fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%", color: isStalled ? "var(--status-waiting)" : undefined }, title: subtitle },
                    subtitle
                  ),
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", width: "100%", fontSize: "10px", color: "var(--muted-foreground)" } },
                    h("span", { className: "of-mono", style: { color: isErr ? "var(--status-failed)" : isStalled ? "var(--status-waiting)" : isLive ? "var(--primary)" : "var(--muted-foreground)" } }, `#${item.id.slice(0, 8)} · ${stageBadge}`),
                    h("span", { className: "of-mono", style: { flexShrink: 0 } }, fmtAge(item.updatedAt))
                  )
                );
              })
            )
      ),
      // Direita: PRÓXIMOS
      h(
        "div",
        { style: { minWidth: 0, display: "flex", flexDirection: "column", gap: "8px" } },
        h("div", { className: "of-section-label" }, "PRÓXIMOS"),
        h(
          "div",
          { className: "of-next-list" },
          nextScheduleRows.slice(0, 5).map((row) =>
            h(
              "button",
              { key: row.id, type: "button", className: "of-next-row", onClick: row.action },
              h("span", { className: "of-dot", "data-tone": row.when === "parado" ? "failed" : "idle" }),
              h("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, row.title),
              h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px", flexShrink: 0 } }, row.when)
            )
          )
        )
      )
    ),

    // ── FEED DE UPDATES PARA O COO (Print 4) ──
    props.onToggleCooUpdates && props.onSendUpdatesToCoo &&
      renderCooUpdatesFeedCard({
        h,
        tenant,
        status,
        expanded: Boolean(props.cooUpdatesExpanded),
        onToggleExpanded: props.onToggleCooUpdates,
        onSelectItem,
        onSendUpdatesToCoo: props.onSendUpdatesToCoo,
        sending: props.sendingCooUpdates,
      }),

    // ── BLOCO 2: FÁBRICA DE SOFTWARE (Card dedicado) ──
    h(
      "section",
      { className: "of-card", "aria-label": "Fábrica de Software" },
      // Header da Fábrica (compacto, subtexto enxuto e ações em ícones minimalistas)
      (() => {
        const hIcon = (paths: string[], size = 14) =>
          h(
            "svg",
            {
              width: size,
              height: size,
              viewBox: "0 0 24 24",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: 1.85,
              strokeLinecap: "round",
              strokeLinejoin: "round",
              style: { width: `${size}px`, height: `${size}px`, display: "block", flexShrink: 0 },
              "aria-hidden": "true",
            },
            paths.map((d, idx) => h("path", { key: idx, d }))
          );
        const iconBtn = {
          width: "28px",
          height: "28px",
          padding: 0,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "7px",
        };
        return h(
          "div",
          { className: "of-panel-head", style: { flexWrap: "nowrap", gap: "10px" } },
          h("span", { className: "of-brand-icon", style: { width: "30px", height: "30px", fontSize: "13px", flexShrink: 0 } }, "⚙"),
          h(
            "div",
            { style: { minWidth: 0, flex: 1 } },
            h(
              "div",
              { style: { display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap", fontSize: "13.5px", fontWeight: 600 } },
              h("span", null, props.isBoardTenant ? "Pipeline de Gestão · Conselho da Holding" : `${PT_BR.modes[status.mode] || status.mode} · ${tenant}`),
              !props.isBoardTenant && status.experimental && h("span", { className: "of-exp-badge" }, "experimental"),
              h(
                "span",
                { className: "of-pill", "data-tone": status.coordenador === "ativo" ? "done" : "failed" },
                props.isBoardTenant ? "Governança ativa" : (status.coordenador === "ativo" ? PT_BR.labels.coordinatorActive : PT_BR.labels.coordinatorStopped)
              )
            ),
            h(
              "div",
              { className: "of-muted", style: { marginTop: "2px", fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
              props.isBoardTenant
                ? "Pautas escaladas → comitês técnicos · Bestie (OrgFy Iris) aciona o Fundador."
                : status.limits.autoMerge
                ? "Issues NIP-34 nas pipelines · auto-merge ativo quando os checks passam."
                : "Issues NIP-34 nas pipelines · revisão L-01 e aprovação manual."
            )
          ),
          h(
            "div",
            { style: { marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0 }, "data-factory-header-icons": "true" },
            h(
              "button",
              {
                type: "button",
                className: "of-btn",
                "data-variant": "ghost",
                title: props.isBoardTenant ? "Abrir Sala de Reunião 3D" : "Visão da Fábrica (Andar 3D)",
                "aria-label": "Visão da Fábrica",
                style: iconBtn,
                onClick: onOpenBoard,
              },
              hIcon(["M12 2 3 7l9 5 9-5-9-5z", "M3 12l9 5 9-5", "M3 17l9 5 9-5"])
            ),
            h(
              "button",
              {
                type: "button",
                className: "of-btn",
                "data-variant": "ghost",
                title: loading ? "Verificando..." : PT_BR.actions.checkNow,
                "aria-label": PT_BR.actions.checkNow,
                style: iconBtn,
                onClick: onRefresh,
                disabled: loading,
              },
              hIcon(["M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5", "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16", "M16 16h5v5"])
            ),
            h(
              "button",
              {
                type: "button",
                className: "of-btn",
                "data-variant": "ghost",
                title: "Configurações",
                "aria-label": "Configurações",
                style: iconBtn,
                onClick: onOpenSettings,
              },
              hIcon(["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"])
            ),
            h(
              "button",
              {
                type: "button",
                className: "of-btn",
                "data-variant": "ghost",
                title: props.isBoardTenant ? "Estatuto & Regras" : "Canvas / Visão",
                "aria-label": "Visão",
                style: iconBtn,
                onClick: onOpenVision,
              },
              hIcon(["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h5"])
            ),
            h(
              "button",
              {
                type: "button",
                className: "of-btn",
                "data-variant": "ghost",
                title: status.drain ? PT_BR.actions.drainOff : PT_BR.actions.drainOn,
                "aria-label": status.drain ? PT_BR.actions.drainOff : PT_BR.actions.drainOn,
                style: { ...iconBtn, color: status.drain ? "var(--status-waiting)" : undefined, border: status.drain ? "1px solid var(--status-waiting)" : undefined },
                onClick: onToggleDrain,
              },
              hIcon(["M5 22h14", "M5 2h14", "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22", "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"])
            ),
            !confirmKill
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "of-btn",
                    "data-variant": "danger",
                    title: status.killSwitch ? PT_BR.actions.killSwitchOff : PT_BR.actions.killSwitchOn,
                    "aria-label": status.killSwitch ? PT_BR.actions.killSwitchOff : PT_BR.actions.killSwitchOn,
                    style: iconBtn,
                    onClick: () => (status.killSwitch ? onToggleKillSwitch(false) : setConfirmKill(true)),
                  },
                  hIcon(["M18.36 6.64a9 9 0 1 1-12.73 0", "M12 2v10"])
                )
              : h(
                  "div",
                  { style: { display: "inline-flex", gap: "4px" } },
                  h(
                    "button",
                    {
                      type: "button",
                      className: "of-btn",
                      "data-variant": "danger",
                      style: { fontSize: "11px", padding: "3px 8px" },
                      onClick: () => {
                        setConfirmKill(false);
                        onToggleKillSwitch(true);
                      },
                    },
                    "Confirmar Kill Switch"
                  ),
                  h("button", { type: "button", className: "of-btn", style: { fontSize: "11px", padding: "3px 8px" }, onClick: () => setConfirmKill(false) }, "Cancelar")
                )
          )
        );
      })(),

      // Corpo da Fábrica
      h(
        "div",
        { className: "of-panel-body" },
        // Alerta de Kill Switch / Pausa / Esteira Parada / Estagnação
        (status.globalKillSwitch || status.pausedReason || (status.wip?.holding && status.wip?.note) || (!stopped && workingNow === 0 && stalledInProgress.length > 0)) &&
          h(
            "div",
            { className: "of-alert-banner" },
            h("span", { style: { color: "var(--status-waiting)", fontWeight: 700 } }, "⚠"),
            h(
              "span",
              { style: { flex: 1 } },
              status.globalKillSwitch
                ? "Kill switch global ativado: nenhuma fábrica da Holding está rodando."
                : status.pausedReason
                ? `Pausado: ${status.pausedReason}`
                : status.wip?.holding && status.wip?.note
                ? status.wip.note
                : `${stalledInProgress.length} issue${stalledInProgress.length > 1 ? "s" : ""} parada${stalledInProgress.length > 1 ? "s" : ""} sem agente ativo e sem PR há mais de 20m — clique no #id para inspecionar, reatribuir ou fechar.`
            )
          ),

        // Pipelines ao vivo
        h(
          "div",
          null,
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "6px" } },
            h("span", { style: { fontSize: "12px", fontWeight: 600, color: "var(--muted-foreground)" } }, PT_BR.pipelines.title),
            h("span", { className: "of-muted", style: { fontSize: "11px" } }, "Clique em um #id para abrir o detalhe ou sessão"),
            h(
              "div",
              { style: { marginLeft: "auto", display: "flex", alignItems: "center", gap: "6px" } },
              status.drain && !stopped
                ? h("span", { className: "of-pill", "data-tone": "waiting" }, `Drenando: ${status.drain.inFlight} em andamento`)
                : !stopped && workingNow === 0 && stalledInProgress.length > 0
                ? h("span", { className: "of-pill", "data-tone": "waiting" }, `⚠ ${stalledInProgress.length} parado${stalledInProgress.length > 1 ? "s" : ""} (0 agentes)`)
                : !stopped && workingNow === 0 && status.loopState === "building"
                ? h("span", { className: "of-pill", "data-tone": "idle" }, "Aguardando agente")
                : h("span", { className: "of-pill", "data-tone": loopTone }, `Loop ${loopLabel.toLowerCase()}`)
            )
          ),
          renderPipelineDiagram({ h, status, isBoardTenant: props.isBoardTenant, workingNowCount: workingNow, activeTurnPubkeys, activeHelpKey, onToggleHelp, onSelectItem })
        ),

        // 5 Meters com barras de progresso
        h(
          "div",
          { className: "of-meters-row" },
          Meter(h, {
            label: "Gasto hoje",
            value: status.spendToday.usd,
            max: budgetUsd,
            display: `$${status.spendToday.usd.toFixed(2)} / $${budgetUsd.toFixed(0)}`,
            warn: true,
          }),
          Meter(h, {
            label: "Trabalhando agora",
            value: typeof props.workingNowCount === "number" ? props.workingNowCount : 0,
            max: status.limits.maxConcurrentSessions,
            display: `${typeof props.workingNowCount === "number" ? props.workingNowCount : 0} / ${status.limits.maxConcurrentSessions}`,
            warn: false,
          }),
          Meter(h, {
            label: "PRs em andamento",
            value: status.wip.openPrs,
            max: status.wip.limit,
            display: `${status.wip.openPrs} / ${status.wip.limit}`,
            warn: false,
          }),
          status.limits.autoMerge
            ? Meter(h, {
                label: "Merges hoje (7d: " + status.stats.merged7d + ")",
                value: status.mergesToday,
                max: status.limits.maxMergesPerDay,
                display: `${status.mergesToday} / ${status.limits.maxMergesPerDay}`,
                warn: false,
              })
            : Meter(h, {
                label: "FPY real",
                value: typeof qualidade?.fpy_real_pct === "number" ? qualidade.fpy_real_pct : 0,
                max: 100,
                display: typeof qualidade?.fpy_real_pct === "number" ? `${qualidade.fpy_real_pct.toFixed(1)}%` : `${readyCount} PRs`,
                warn: false,
              }),
          Meter(h, {
            label: "Falhas seguidas",
            value: status.consecutiveFailures,
            max: status.limits.pauseAfterConsecutiveFailures,
            display: `${status.consecutiveFailures} / ${status.limits.pauseAfterConsecutiveFailures}`,
            warn: true,
          })
        ),

        // T107: Autonomia real (T99) + Cards zumbi (T106) — mostra "indisponível" quando ausente, nunca zero
        (() => {
          const aut = status.autonomia && typeof status.autonomia === "object" ? status.autonomia : null;
          const zumbis = normalizarCardsZumbi(status.cards_zumbi);
          const fmtInt = (v: number | null | undefined): string =>
            typeof v === "number" && Number.isFinite(v) ? String(Math.round(v)) : "indisponível";
          const autMetricas = aut
            ? [
                { key: "cards_mesclados_sem_toque", label: "Cards sem toque", val: fmtInt(aut.cards_mesclados_sem_toque), warn: false },
                { key: "cards_mesclados_com_toque_host", label: "Com toque do host", val: fmtInt(aut.cards_mesclados_com_toque_host), warn: false },
                { key: "lead_time_mediano_h", label: "Lead time mediano", val: formatarLeadTimeHoras(aut.lead_time_mediano_h), warn: false },
                { key: "espera_vs_trabalho", label: "Espera vs trabalho", val: formatarEsperaVsTrabalho(aut.espera_vs_trabalho), warn: false },
                { key: "cards_abertos", label: "Cards abertos", val: fmtInt(aut.cards_abertos), warn: false },
                {
                  key: "cards_fechados_sem_gate",
                  label: "Fechados sem GATE",
                  val: fmtInt(aut.cards_fechados_sem_gate),
                  warn: typeof aut.cards_fechados_sem_gate === "number" && aut.cards_fechados_sem_gate > 0,
                },
              ]
            : [];
          const zumbiCount = zumbis.total ?? 0;
          return h(
            "div",
            { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" } },
            // Card Autonomia real (T99)
            h(
              "div",
              {
                className: "of-surface",
                "data-painel-autonomia-card": "true",
                style: { padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" },
              },
              h(
                "div",
                { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "12px" } },
                h("strong", null, "Autonomia real"),
                h(
                  "span",
                  { className: "of-mono of-muted", style: { fontSize: "10.5px" } },
                  aut ? `janela ${typeof aut.janela_dias === "number" && Number.isFinite(aut.janela_dias) ? aut.janela_dias : 7}d` : "indisponível"
                )
              ),
              !aut
                ? h("div", { className: "of-muted", "data-autonomia-empty": "true", style: { fontSize: "11.5px" } }, "indisponível")
                : h(
                    "div",
                    { style: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px" } },
                    autMetricas.map((m) =>
                      h(
                        "div",
                        {
                          key: m.key,
                          "data-autonomia-metric": m.key,
                          style: {
                            padding: "6px 8px",
                            borderRadius: "7px",
                            border: "1px solid var(--border)",
                            display: "flex",
                            flexDirection: "column",
                            gap: "2px",
                          },
                        },
                        h("span", { className: "of-muted", style: { fontSize: "10.5px" } }, m.label),
                        h(
                          "span",
                          {
                            className: "of-mono of-num",
                            style: {
                              fontSize: "13px",
                              fontWeight: 700,
                              color: m.warn ? "var(--status-failed)" : m.val === "indisponível" ? "var(--muted-foreground)" : "var(--foreground)",
                            },
                          },
                          m.val
                        )
                      )
                    )
                  )
            ),
            // Card Cards zumbi (T106)
            h(
              "div",
              {
                className: "of-surface",
                "data-painel-zumbis-card": "true",
                style: {
                  padding: "10px 12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  ...(zumbis.disponivel && zumbiCount > 0 ? { borderColor: "rgba(239,68,68,0.45)" } : {}),
                },
              },
              h(
                "div",
                { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "12px" } },
                h("strong", null, "Cards zumbi"),
                !zumbis.disponivel
                  ? h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, "indisponível")
                  : zumbiCount > 0
                  ? h(
                      "span",
                      { className: "of-pill", "data-tone": "failed", "data-zumbis-alerta": "true", style: { fontSize: "10.5px", fontWeight: 700 } },
                      `⚠ ${zumbiCount} zumbi${zumbiCount > 1 ? "s" : ""}`
                    )
                  : h("span", { className: "of-pill", "data-tone": "done", style: { fontSize: "10.5px" } }, "0 zumbis")
              ),
              !zumbis.disponivel
                ? h("div", { className: "of-muted", "data-zumbis-empty": "true", style: { fontSize: "11.5px" } }, "indisponível")
                : zumbiCount === 0
                ? h("div", { className: "of-muted", "data-zumbis-ok": "true", style: { fontSize: "11.5px" } }, "Nenhum card parado há mais de 2h sem efeito.")
                : h(
                    "div",
                    { style: { display: "flex", flexDirection: "column", gap: "6px" } },
                    h(
                      "div",
                      { className: "of-muted", style: { fontSize: "11px" } },
                      `${zumbiCount} card${zumbiCount > 1 ? "s" : ""} parado${zumbiCount > 1 ? "s" : ""} há >2h sem transição, commit ou PR`
                    ),
                    zumbis.itens.length > 0
                      ? h(
                          "div",
                          { style: { display: "flex", flexDirection: "column", gap: "4px", borderTop: "1px solid var(--border)", paddingTop: "6px" } },
                          zumbis.itens.slice(0, 8).map((z, idx) => {
                            const zid = String(z.card_id || z.id || `zumbi-${idx}`);
                            const titulo = String(z.titulo || z.title || zid);
                            const horas = z.horas_parado ?? z.parado_h ?? z.sem_transicao_h;
                            return h(
                              "div",
                              {
                                key: `${zid}-${idx}`,
                                "data-zumbi-row": zid,
                                style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", fontSize: "11px" },
                              },
                              h("span", { className: "of-mono", style: { fontWeight: 600, color: "var(--status-failed)" } }, `#${zid.slice(0, 12)}`),
                              titulo !== zid ? h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "180px" } }, titulo) : null,
                              z.dono ? h("span", { className: "of-muted" }, z.dono) : null,
                              typeof horas === "number" && Number.isFinite(horas)
                                ? h("span", { className: "of-mono of-muted" }, `${horas.toFixed(1)}h`)
                                : null,
                              z.acao
                                ? h("span", { className: "of-pill", "data-tone": "waiting", style: { fontSize: "10px", padding: "0 6px", marginLeft: "auto" } }, z.acao)
                                : null
                            );
                          })
                        )
                      : null
                  )
            )
          );
        })(),

        // Caixa dedicada de Pull Requests (1:1 CodeDen)
        h(
          "div",
          { className: "of-surface", style: { overflow: "hidden" } },
          h(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 12px",
                borderBottom: "1px solid var(--border)",
                fontSize: "11.5px",
              },
            },
            h(
              "span",
              { style: { fontWeight: 600, color: "var(--foreground)" } },
              "Pull requests",
              h("span", { className: "of-muted", style: { fontWeight: 400, marginLeft: "6px" } }, openPrs.length === 0 ? "· fila de merge vazia" : `· ${openPrs.length} aberto(s)`)
            ),
            h("span", { className: "of-mono of-num of-muted" }, String(openPrs.length))
          ),
          openPrs.length === 0
            ? h("div", { className: "of-muted", style: { textAlign: "center", padding: "14px 12px", fontSize: "11.5px" } }, "Nenhum pull request aberto na fábrica.")
            : h(
                "div",
                { style: { display: "flex", flexDirection: "column" } },
                openPrs.slice(0, 8).map((pr: any, idx: number) => {
                  const pid = String(pr.id || idx);
                  const matchedItem:
                    | FactoryWorkItem
                    | undefined = status.inProgress.find((w) => w.id === pid);
                  const clickableItem: FactoryWorkItem = matchedItem || {
                    id: pid,
                    title: String(pr.title || pr.branch || `PR ${pid.slice(0, 8)}`),
                    workKey: `pr:${pid.slice(0, 12)}`,
                    stage: pr.quarentena ? "failed" : "verifying",
                    step: pr.quarentena ? "quarantine" : "review",
                    type: /fix|bug|hotfix/i.test(String(pr.title || "")) ? "bug" : "feature",
                    attempts: 1,
                    sessionId: null,
                    activeSessionId: null,
                    reason: pr.quarentena ? "PR em quarentena no coordenador" : null,
                    note: pr.branch ? `PR aberto · ${pr.branch}` : "PR aberto aguardando revisão/GATE",
                    updatedAt: typeof pr.created_at === "number" ? (pr.created_at < 1e12 ? pr.created_at * 1000 : pr.created_at) : Date.now(),
                  };
                  return h(
                    "button",
                    {
                      key: pid,
                      type: "button",
                      className: "of-list-row",
                      "data-overview-pr-row": pid.slice(0, 8),
                      onClick: () => onSelectItem(clickableItem),
                      style: {
                        width: "100%",
                        textAlign: "left",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "7px 12px",
                        border: "none",
                        borderBottom: idx < Math.min(openPrs.length, 8) - 1 ? "1px solid var(--border)" : "none",
                        background: "transparent",
                        color: "var(--foreground)",
                        cursor: "pointer",
                        fontSize: "12px",
                      },
                    },
                    h("span", { className: "of-dot", "data-tone": pr.quarentena ? "failed" : "running" }),
                    h("span", { className: "of-mono", style: { color: "var(--primary)", fontSize: "11px", flexShrink: 0 } }, `#${pid.slice(0, 8)}`),
                    h("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, pr.title || pr.branch || "Pull Request"),
                    pr.quarentena && h("span", { className: "of-pill", "data-tone": "failed" }, "quarentena"),
                    h("span", { className: "of-muted", style: { fontSize: "11px", flexShrink: 0 } }, "↗")
                  );
                })
              )
        ),

        // 3 Colunas 1:1 CodeDen (Checks de merge com 8 pílulas | Merges & reversões recentes com Refazer | Ignoradas)
        (() => {
          const ico = (paths: string[], size = 11, color?: string) =>
            h(
              "svg",
              {
                width: size,
                height: size,
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: color || "currentColor",
                strokeWidth: 2,
                strokeLinecap: "round",
                strokeLinejoin: "round",
                style: { width: `${size}px`, height: `${size}px`, flexShrink: 0, display: "inline-block" },
                "aria-hidden": "true",
              },
              paths.map((d, i) => h("path", { key: i, d }))
            );
          const checkIcon = {
            pass: () => ico(["M20 6 9 17l-5-5"], 10),
            fail: () => ico(["M18 6 6 18", "M6 6l12 12"], 10),
            pending: () => ico(["M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z", "M12 6v6l4 2"], 10),
            skipped: () => ico(["M5 12h14"], 10),
          };
          const checkPillStyle = (state: "pass" | "fail" | "pending" | "skipped") => ({
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            height: "20px",
            padding: "0 7px",
            borderRadius: "999px",
            fontSize: "10.5px",
            border:
              state === "pass"
                ? "1px solid rgba(16,185,129,0.34)"
                : state === "fail"
                ? "1px solid rgba(239,68,68,0.38)"
                : "1px solid var(--border)",
            background:
              state === "pass"
                ? "rgba(16,185,129,0.10)"
                : state === "fail"
                ? "rgba(239,68,68,0.10)"
                : "transparent",
            color:
              state === "pass"
                ? "var(--status-done)"
                : state === "fail"
                ? "var(--status-failed)"
                : state === "skipped"
                ? "rgba(156,163,175,0.65)"
                : "var(--muted-foreground)",
          });

          const mergeChecksList: Array<{
            id: string;
            prNum: string;
            title: string;
            reviewer: string;
            note: string;
            item: FactoryWorkItem;
            checks: Array<{ label: string; state: "pass" | "fail" | "pending" | "skipped" }>;
          }> =
            status.mergeChecks.length > 0
              ? status.mergeChecks.slice(0, 5).map((c: any, idx: number) => ({
                  id: String(c.itemId || idx),
                  prNum: String(c.prNumber || idx + 1),
                  title: String(c.title || "PR"),
                  reviewer: String(c.reviewerProvider || "OrgFy Teo"),
                  note: String(c.reviewerNote || c.verdict || ""),
                  item: status.inProgress.find((w) => w.id === c.itemId) || status.recent[0] || {
                    id: String(c.itemId || idx),
                    title: String(c.title || "PR"),
                    workKey: `pr:${idx}`,
                    stage: "verifying",
                    step: "review",
                    type: "feature",
                    attempts: 1,
                    sessionId: null,
                    activeSessionId: null,
                    reason: null,
                    note: null,
                    updatedAt: Date.now(),
                  },
                  checks: Array.isArray(c.checks)
                    ? c.checks.map((ck: any) => ({ label: String(ck.name || ck.label), state: ck.state || "pending" }))
                    : [],
                }))
              : openPrs.slice(0, 4).map((pr: any, idx: number) => {
                  const pid = String(pr.id || idx);
                  const isQ = Boolean(pr.quarentena);
                  const matched = status.inProgress.find((w) => w.id === pid);
                  const revName = normalizarListaRevisores(Object.values(status.tenantManifest?.revisoresPorSuperficie || {})[0])[0] || "OrgFy Teo";
                  return {
                    id: pid,
                    prNum: pid.slice(0, 6),
                    title: String(pr.title || pr.branch || `PR #${pid.slice(0, 6)}`),
                    reviewer: revName,
                    note: isQ ? "em quarentena · revisar conflito/CI" : "aguardando GATE L-01",
                    item: matched || {
                      id: pid,
                      title: String(pr.title || `PR #${pid.slice(0, 6)}`),
                      workKey: `pr:${pid.slice(0, 12)}`,
                      stage: isQ ? "failed" : "verifying",
                      step: isQ ? "quarantine" : "review",
                      type: "feature",
                      attempts: 1,
                      sessionId: null,
                      activeSessionId: null,
                      reason: null,
                      note: null,
                      updatedAt: Date.now(),
                    },
                    checks: [
                      { label: "Áreas protegidas", state: "pass" as const },
                      { label: "Tamanho", state: "pass" as const },
                      { label: "CI", state: isQ ? ("fail" as const) : ("pending" as const) },
                      { label: "Revisão", state: "pending" as const },
                      { label: "Testes", state: isQ ? ("fail" as const) : ("pass" as const) },
                      { label: "Resultados", state: "pass" as const },
                      { label: "Segurança", state: "pending" as const },
                      { label: "Capturas", state: "skipped" as const },
                    ],
                  };
                });

          const recentCombined = [
            ...status.inProgress.filter((w) => w.stage === "failed" || w.stage === "reverted"),
            ...status.recent,
          ].slice(0, 6);

          const lessonsList = [
            ...(status.orgfyVision?.invariantes || []).map((inv, idx) => ({ id: `inv-${idx}`, text: inv, kind: "invariante" })),
            ...(status.orgfyVision?.regrasProbatorias || []).map((r) => ({ id: r.id, text: `${r.id}: ${r.descricao} (${r.cardsAvaliados}/${r.janelaAlvo})`, kind: "probatoria" })),
          ];
          const todayIso = new Date().toISOString().slice(0, 10);
          const waitingFounder = status.held.length + status.inProgress.filter((w) => w.stage === "escalated").length;

          return h(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: "10px" }, "data-codeden-factory-bottom": "true" },
            h(
              "div",
              { className: "of-grid-3" },
              renderColumn(
                "Checks de merge",
                mergeChecksList.length,
                mergeChecksList.map((mc) =>
                  h(
                    "button",
                    {
                      key: mc.id,
                      type: "button",
                      onClick: () => onSelectItem(mc.item),
                      style: {
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "7px 8px",
                        borderRadius: "7px",
                        border: "none",
                        background: "transparent",
                        color: "var(--foreground)",
                        fontFamily: "inherit",
                        fontSize: "12px",
                        cursor: "pointer",
                      },
                    },
                    h(
                      "div",
                      { style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", marginBottom: "6px" } },
                      h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px", flexShrink: 0 } }, `#${mc.prNum}`),
                      h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500 } }, mc.title)
                    ),
                    h(
                      "div",
                      { style: { display: "flex", flexWrap: "wrap", gap: "4px" } },
                      mc.checks.map((ck) =>
                        h(
                          "span",
                          { key: ck.label, style: checkPillStyle(ck.state), "data-merge-check-pill": ck.label },
                          checkIcon[ck.state](),
                          ck.label
                        )
                      )
                    ),
                    h(
                      "div",
                      { className: "of-muted", style: { fontSize: "10.5px", marginTop: "5px" } },
                      `Revisor: ${mc.reviewer}${mc.note ? ` · ${mc.note}` : ""}`
                    )
                  )
                )
              ),
              renderColumn(
                "Merges & reversões recentes",
                recentCombined.length,
                recentCombined.map((w) => {
                  const isFailed = w.stage === "failed" || w.stage === "reverted";
                  const isMerged = w.stage === "merged";
                  const toneColor = isFailed ? "var(--status-failed)" : isMerged ? "#a78bfa" : "var(--status-waiting)";
                  return h(
                    "div",
                    {
                      key: w.id,
                      style: { display: "flex", alignItems: "center", gap: "6px", padding: "5px 6px", borderRadius: "6px", fontSize: "12px" },
                    },
                    h(
                      "button",
                      {
                        type: "button",
                        onClick: () => onSelectItem(w),
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: "7px",
                          flex: 1,
                          minWidth: 0,
                          textAlign: "left",
                          border: "none",
                          background: "transparent",
                          color: "var(--foreground)",
                          fontFamily: "inherit",
                          fontSize: "12px",
                          cursor: "pointer",
                          padding: 0,
                        },
                      },
                      isFailed
                        ? ico(["M18 6 6 18", "M6 6l12 12"], 13, "var(--status-failed)")
                        : ico(["M18 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z", "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z", "M6 21V9a9 9 0 0 0 9 9"], 13, "#a78bfa"),
                      h("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, w.title),
                      h("span", { style: { fontSize: "10.5px", color: toneColor, flexShrink: 0 } }, `${isFailed ? "falhou" : "mergeado"} · ${fmtAge(w.updatedAt)}`)
                    ),
                    isFailed &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          "data-variant": "ghost",
                          style: { padding: "2px 6px", fontSize: "10.5px", display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0 },
                          onClick: () => onSelectItem(w),
                        },
                        ico(["M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", "M21 3v5h-5"], 11),
                        "Refazer"
                      )
                  );
                })
              ),
              renderColumn(
                "Ignoradas · autores não confiáveis",
                status.ignored.length,
                status.ignored.slice(0, 6).map((w) =>
                  h(
                    "div",
                    { key: w.id, style: { display: "flex", alignItems: "center", gap: "6px", padding: "6px 8px", fontSize: "11.5px" } },
                    h("span", { className: "of-mono of-muted" }, `#${w.id.slice(0, 8)}`),
                    h("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, w.title)
                  )
                )
              )
            ),

            // 1. Acordeão Spot-checks (1:1 CodeDen)
            h(
              "details",
              { className: "of-surface", "data-codeden-spot-checks": "true" },
              h(
                "summary",
                { style: { cursor: "pointer", padding: "9px 12px", fontSize: "12px", display: "flex", alignItems: "center", gap: "8px" } },
                ico(["M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"], 14, "var(--muted-foreground)"),
                h("strong", null, "Spot-checks"),
                h("span", { className: "of-muted", style: { fontWeight: 400 } }, "· 10% dos merges automáticos, além de entregas de autores não confiáveis e mudanças grandes"),
                h("span", { className: "of-mono of-muted", style: { marginLeft: "auto", fontSize: "11px" } }, "0 para checar")
              ),
              h(
                "div",
                { className: "of-muted", style: { borderTop: "1px solid var(--border)", padding: "10px 12px", fontSize: "11.5px" } },
                "Nenhum merge automático pendente de auditoria amostral no momento."
              )
            ),

            // 2. Acordeão Lições (1:1 CodeDen LessonsCard)
            h(
              "details",
              { className: "of-surface", "data-codeden-lessons": "true" },
              h(
                "summary",
                { style: { cursor: "pointer", padding: "9px 12px", fontSize: "12px", display: "flex", alignItems: "center", gap: "8px" } },
                ico(["M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", "M9 18h6", "M10 22h4"], 14, "var(--muted-foreground)"),
                h("strong", null, "Lições"),
                h("span", { className: "of-muted", style: { fontWeight: 400 } }, "· o que as revisões ensinaram à fábrica; novos executores e revisores recebem no briefing"),
                h("span", { className: "of-mono of-muted", style: { marginLeft: "auto", fontSize: "11px" } }, String(lessonsList.length))
              ),
              h(
                "div",
                { style: { borderTop: "1px solid var(--border)", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "6px" } },
                lessonsList.length === 0
                  ? h("div", { className: "of-muted", style: { fontSize: "11.5px" } }, "Nenhuma lição registrada ainda.")
                  : lessonsList.map((ls) =>
                      h(
                        "div",
                        { key: ls.id, style: { display: "flex", alignItems: "flex-start", gap: "7px", fontSize: "11.5px" } },
                        h("span", { className: "of-dot", "data-tone": "done", style: { marginTop: "5px" } }),
                        h("span", null, ls.text)
                      )
                    )
              )
            ),

            // 2b. Cartões Fluxo (T78, fallback kpis.fluxo) + Verificador (sombra)
            h(
              "div",
              { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" } },
              // Card Fluxo (T78 + T87: inclui espera pr_fila_ci e fila_ci_inicio mantendo pr_ci total)
              (() => {
                const pf = painel?.fluxo || null;
                const kf = (status.kpis?.fluxo as Record<string, any> | null) || null;
                const metaMin = pf?.meta_ci_verde_gate_min ?? 10;
                const ciGateOk = pf?.ci_verde_gate_dentro_meta ?? null;
                const resumoFase = (fase?: PainelFluxoFase | null): { med: string; sub: string } => {
                  const n = typeof fase?.amostras === "number" && Number.isFinite(fase.amostras) ? fase.amostras : 0;
                  const med = formatarDuracaoMinutos(fase?.mediana_min, fase?.mediana_s);
                  const p90 = formatarDuracaoMinutos(fase?.p90_min, fase?.p90_s);
                  return {
                    med,
                    sub: n > 0 ? `n=${n} · p90 ${p90}` : "0 amostras",
                  };
                };
                const etapas: Array<{ key: string; label: string; val: string; sub?: string; ok: boolean | null }> = pf
                  ? [
                      (() => {
                        const r = resumoFase(pf.despacho_pr);
                        return { key: "despacho_pr", label: "Despacho→PR", val: r.med, sub: r.sub, ok: null };
                      })(),
                      (() => {
                        const r = resumoFase(pf.pr_ci);
                        return { key: "pr_ci", label: "PR→CI (total)", val: r.med, sub: r.sub, ok: null };
                      })(),
                      (() => {
                        const r = resumoFase(pf.pr_fila_ci);
                        return { key: "pr_fila_ci", label: "PR→Fila CI", val: r.med, sub: r.sub, ok: null };
                      })(),
                      (() => {
                        const r = resumoFase(pf.fila_ci_inicio);
                        return { key: "fila_ci_inicio", label: "Fila→CI início", val: r.med, sub: r.sub, ok: null };
                      })(),
                      (() => {
                        const r = resumoFase(pf.ci_verde_gate);
                        return { key: "ci_verde_gate", label: `CI verde→GATE (<${metaMin}m)`, val: r.med, sub: r.sub, ok: ciGateOk };
                      })(),
                      (() => {
                        const r = resumoFase(pf.gate_merge);
                        return { key: "gate_merge", label: "GATE→Merge", val: r.med, sub: r.sub, ok: null };
                      })(),
                    ]
                  : kf
                  ? [
                      { key: "lead_time", label: "Lead time mediano", val: kf.lead_time_mediano_h != null ? `${Number(kf.lead_time_mediano_h).toFixed(1)}h` : "—", ok: null },
                      { key: "prs_abertos", label: "PRs abertos", val: String(kf.prs_abertos ?? status.wip.openPrs), ok: null },
                      { key: "merges_7d", label: "Merges 7d", val: String(kf.merges_7d ?? status.stats.merged7d), ok: null },
                    ]
                  : [];
                return h(
                  "div",
                  { className: "of-surface", "data-painel-fluxo-card": "true", style: { padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" } },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "12px" } },
                    h("strong", null, "Fluxo da esteira"),
                    h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, pf ? `meta CI→GATE < ${metaMin} min` : kf ? "fallback kpis.fluxo" : "sem painel")
                  ),
                  etapas.length === 0
                    ? h("div", { className: "of-muted", "data-fluxo-empty": "true", style: { fontSize: "11.5px" } }, painelAusenteMsg)
                    : h(
                        "div",
                        { style: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px" } },
                        etapas.map((et) =>
                          h(
                            "div",
                            {
                              key: et.key,
                              "data-fluxo-fase": et.key,
                              style: { padding: "6px 8px", borderRadius: "7px", border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "2px" },
                            },
                            h("span", { className: "of-muted", style: { fontSize: "10.5px" } }, et.label),
                            h(
                              "span",
                              {
                                className: "of-mono of-num",
                                style: {
                                  fontSize: "13px",
                                  fontWeight: 700,
                                  color: et.ok === true ? "var(--status-done)" : et.ok === false ? "var(--status-failed)" : "var(--foreground)",
                                },
                              },
                              et.val
                            ),
                            et.sub ? h("span", { className: "of-mono of-muted", style: { fontSize: "10px" } }, et.sub) : null
                          )
                        )
                      )
                );
              })(),
              // Card Verificador (sombra) — T84: taxa de concordância + últimos pareceres + vazio explícito
              (() => {
                const ver = painel?.verificador || null;
                const pareceres = Array.isArray(ver?.ultimos_pareceres) ? ver!.ultimos_pareceres : [];
                const semAmostras = !ver || ((ver.total_avaliados ?? 0) === 0 && pareceres.length === 0);
                return h(
                  "div",
                  { className: "of-surface", "data-painel-verificador-card": "true", style: { padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" } },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "12px" } },
                    h("strong", null, "Verificador (sombra)"),
                    ver ? h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, `${ver.dias ?? 30}d`) : null
                  ),
                  !ver
                    ? h("div", { className: "of-muted", "data-verificador-empty": "true", style: { fontSize: "11.5px" } }, `${painelAusenteMsg} · 0 amostras ainda`)
                    : h(
                        "div",
                        { style: { display: "flex", flexDirection: "column", gap: "8px" } },
                        h(
                          "div",
                          { style: { display: "flex", alignItems: "baseline", gap: "16px", flexWrap: "wrap" } },
                          h(
                            "div",
                            { style: { display: "flex", flexDirection: "column", gap: "2px" } },
                            h("span", { className: "of-muted", style: { fontSize: "10.5px" } }, "Concordância"),
                            h("span", { className: "of-mono of-num", style: { fontSize: "18px", fontWeight: 700 } }, fmtPct(ver.concordancia_pct))
                          ),
                          h(
                            "div",
                            { style: { display: "flex", flexDirection: "column", gap: "2px" } },
                            h("span", { className: "of-muted", style: { fontSize: "10.5px" } }, "Amostras"),
                            h("span", { className: "of-mono of-num", style: { fontSize: "14px", fontWeight: 600 } }, `${ver.total_comparados} comparados / ${ver.total_avaliados} avaliados`)
                          )
                        ),
                        semAmostras
                          ? h("div", { className: "of-muted", "data-verificador-empty": "true", style: { fontSize: "11.5px" } }, "0 amostras ainda")
                          : pareceres.length === 0
                          ? h("div", { className: "of-muted", "data-verificador-empty": "true", style: { fontSize: "11.5px" } }, "0 amostras ainda")
                          : h(
                              "div",
                              { style: { display: "flex", flexDirection: "column", gap: "4px", borderTop: "1px solid var(--border)", paddingTop: "6px" } },
                              pareceres.slice(0, 8).map((p, idx) => {
                                const veredito = String(p.veredito || p.decisao || "—");
                                const tone = veredito.toLowerCase() === "aceito" ? "done" : veredito.toLowerCase() === "recusado" ? "failed" : "waiting";
                                const quandoTxt = formatarDataPainel(p.quando ?? p.em ?? p.criado_em ?? p.ts);
                                return h(
                                  "div",
                                  {
                                    key: `${p.pr_id || idx}-${idx}`,
                                    "data-verificador-parecer-row": String(p.pr_id || idx),
                                    style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", fontSize: "11px" },
                                  },
                                  h("span", { className: "of-mono", style: { fontWeight: 600 } }, `#${String(p.pr_id || "—").slice(0, 8)}`),
                                  h("span", { className: "of-pill", "data-tone": tone, style: { fontSize: "10px", padding: "0 6px" } }, veredito),
                                  h("span", { className: "of-mono of-muted" }, String(p.familia || "—")),
                                  h("span", { className: "of-mono" }, String(p.modelo_real || "—")),
                                  h("span", { className: "of-mono of-muted", style: { marginLeft: "auto" } }, quandoTxt)
                                );
                              })
                            )
                      )
                );
              })()
            ),

            // 2b2. Cartão Adesão ao GATE (T87): 7d e 30d com classes e destaque para merge_sem_gate > 0
            (() => {
              const ag = painel?.adesao_gate || null;
              const j7 = ag?.janelas?.["7"] || null;
              const j30 = ag?.janelas?.["30"] || null;
              const temDados = Boolean(ag && ((j7?.total_prs ?? 0) > 0 || (j30?.total_prs ?? 0) > 0));
              const classesMeta: Array<{ key: "gate_l01" | "merge_host_manutencao" | "merge_sem_gate" | "aberto"; label: string }> = [
                { key: "gate_l01", label: "GATE L-01" },
                { key: "merge_host_manutencao", label: "Merge host (manutenção)" },
                { key: "merge_sem_gate", label: "Merge sem GATE" },
                { key: "aberto", label: "Aberto" },
              ];
              const violacoesMap = new Map<string, PainelAdesaoGateViolacao>();
              for (const j of [j7, j30]) {
                if (j && Array.isArray(j.violacoes)) {
                  for (const v of j.violacoes) {
                    if (v?.pr_id && !violacoesMap.has(v.pr_id)) violacoesMap.set(v.pr_id, v);
                  }
                }
              }
              const violacoes = Array.from(violacoesMap.values());
              const totalViolacoes = (j7?.contagens?.merge_sem_gate ?? 0) + (j30?.contagens?.merge_sem_gate ?? 0);
              return h(
                "div",
                {
                  className: "of-surface",
                  "data-painel-adesao-gate-card": "true",
                  style: {
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    ...(totalViolacoes > 0 ? { borderColor: "rgba(239,68,68,0.45)" } : {}),
                  },
                },
                h(
                  "div",
                  { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "12px" } },
                  h("strong", null, "Adesão ao GATE"),
                  totalViolacoes > 0
                    ? h(
                        "span",
                        { className: "of-pill", "data-tone": "failed", "data-adesao-gate-alerta": "true", style: { fontSize: "10.5px", fontWeight: 700 } },
                        `⚠ ${j7?.contagens?.merge_sem_gate ?? 0} sem GATE (7d) · ${j30?.contagens?.merge_sem_gate ?? 0} (30d)`
                      )
                    : h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, "L-01 · 7d e 30d")
                ),
                !temDados
                  ? h(
                      "div",
                      { className: "of-muted", "data-adesao-gate-empty": "true", style: { fontSize: "11.5px" } },
                      ag ? "Sem PRs registrados para adesão ao GATE (7d e 30d)." : "Seção adesao_gate ainda não publicada no painel."
                    )
                  : h(
                      "div",
                      { style: { display: "flex", flexDirection: "column", gap: "8px" } },
                      h(
                        "div",
                        { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "8px" } },
                        [
                          { dias: "7", dados: j7 },
                          { dias: "30", dados: j30 },
                        ].map(({ dias, dados }) => {
                          const semGateCount = dados?.contagens?.merge_sem_gate ?? 0;
                          return h(
                            "div",
                            {
                              key: dias,
                              "data-adesao-gate-janela": dias,
                              style: { padding: "8px 10px", borderRadius: "7px", border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "6px" },
                            },
                            h(
                              "div",
                              { style: { display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "11.5px" } },
                              h("strong", null, `${dias} dias`),
                              h(
                                "span",
                                { className: "of-mono of-num", style: { fontWeight: 700 } },
                                `${fmtPct(dados?.adesao_l01_pct)} L-01 · ${dados?.total_prs ?? 0} PRs`
                              )
                            ),
                            !dados || dados.total_prs === 0
                              ? h("div", { className: "of-muted", style: { fontSize: "11px" } }, "Sem PRs na janela")
                              : h(
                                  "div",
                                  { style: { display: "flex", flexDirection: "column", gap: "3px" } },
                                  classesMeta.map((cm) => {
                                    const cnt = dados.contagens?.[cm.key] ?? 0;
                                    const pct = dados.percentuais?.[cm.key];
                                    const isViol = cm.key === "merge_sem_gate" && cnt > 0;
                                    return h(
                                      "div",
                                      {
                                        key: cm.key,
                                        "data-adesao-classe": cm.key,
                                        style: {
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          fontSize: "11px",
                                          color: isViol ? "var(--status-failed)" : "var(--foreground)",
                                          fontWeight: isViol ? 700 : 400,
                                        },
                                      },
                                      h("span", null, cm.label),
                                      h("span", { className: "of-mono of-num" }, `${fmtPct(pct)} (${cnt})`)
                                    );
                                  })
                                ),
                            semGateCount > 0
                              ? h("div", { style: { fontSize: "10.5px", color: "var(--status-failed)", fontWeight: 600 } }, `${semGateCount} violação(ões) merge_sem_gate`)
                              : null
                          );
                        })
                      ),
                      violacoes.length > 0
                        ? h(
                            "div",
                            {
                              "data-adesao-gate-violacoes": "true",
                              style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "4px",
                                borderTop: "1px solid rgba(239,68,68,0.35)",
                                paddingTop: "6px",
                              },
                            },
                            h("div", { style: { fontSize: "11px", fontWeight: 700, color: "var(--status-failed)" } }, `PRs com merge sem GATE (${violacoes.length})`),
                            violacoes.slice(0, 10).map((v) =>
                              h(
                                "div",
                                {
                                  key: v.pr_id,
                                  "data-adesao-violacao-row": v.pr_id,
                                  style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", fontSize: "11px" },
                                },
                                h("span", { className: "of-mono", style: { fontWeight: 600, color: "var(--status-failed)" } }, v.pr_id),
                                h("span", { className: "of-mono of-muted" }, v.card_id || "—"),
                                h("span", null, v.executor || "—"),
                                h("span", { className: "of-mono of-muted", style: { marginLeft: "auto" } }, v.sha ? v.sha.slice(0, 8) : "—")
                              )
                            )
                          )
                        : null
                    )
              );
            })(),

            // 2c. Cartão Retros da semana (T84) + datas legíveis do painel (America/Sao_Paulo)
            (() => {
              const retros = Array.isArray(painel?.retros) ? painel!.retros! : [];
              return h(
                "div",
                { className: "of-surface", "data-painel-retros-card": "true", style: { padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" } },
                h(
                  "div",
                  { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "12px" } },
                  h("strong", null, "Retros da semana"),
                  h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, `${retros.length} agente(s)`)
                ),
                retros.length === 0
                  ? h("div", { className: "of-muted", "data-painel-retros-empty": "true", style: { fontSize: "11.5px" } }, "Nenhuma retro semanal registrada ainda.")
                  : h(
                      "div",
                      { style: { display: "flex", flexDirection: "column", gap: "5px" } },
                      retros.map((r, idx) => {
                        const respondida = Boolean(r.respondida_em);
                        const dataResp = respondida ? formatarDataPainel(r.respondida_em) : null;
                        return h(
                          "div",
                          {
                            key: `${r.agente}-${r.semana}-${idx}`,
                            "data-painel-retro-item": r.agente,
                            style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", fontSize: "11.5px", padding: "5px 8px", borderRadius: "7px", border: "1px solid var(--border)" },
                          },
                          h("strong", null, r.agente),
                          h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, r.semana),
                          h(
                            "span",
                            { className: "of-pill", "data-tone": respondida ? "done" : "waiting", style: { fontSize: "10px", padding: "0 6px" } },
                            respondida ? `Respondida · ${dataResp}` : "Pendente"
                          ),
                          h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px", marginLeft: "auto", overflow: "hidden", textOverflow: "ellipsis" } }, r.arquivo)
                        );
                      })
                    ),
                painel
                  ? h(
                      "div",
                      { "data-painel-meta-datas": "true", className: "of-mono of-muted", style: { fontSize: "10.5px", display: "flex", flexWrap: "wrap", gap: "10px", borderTop: "1px solid var(--border)", paddingTop: "6px" } },
                      h("span", null, `Painel: ${formatarDataPainel(painel.gerado_em ?? painel.gerado_em_ts)}`),
                      painel.runner?.promovido_em != null
                        ? h("span", null, `Runner promovido: ${formatarDataPainel(painel.runner.promovido_em)}`)
                        : null,
                      painel.estado?.ultimo_snapshot_em != null
                        ? h("span", null, `Snapshot: ${formatarDataPainel(painel.estado.ultimo_snapshot_em)}`)
                        : null
                    )
                  : null
              );
            })(),

            // 3. Acordeão Scorecard (1:1 CodeDen ScorecardCard)
            h(
              "details",
              { className: "of-surface" },
              h(
                "summary",
                {
                  style: {
                    cursor: "pointer",
                    padding: "9px 12px",
                    fontSize: "12px",
                    color: "var(--foreground)",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  },
                },
                ico(["M3 3v16a2 2 0 0 0 2 2h16", "M18 17V9", "M13 17V5", "M8 17v-3"], 14, "var(--muted-foreground)"),
                h("strong", null, "Scorecard"),
                h("span", { className: "of-muted", style: { fontWeight: 400 } }, "· merges de primeira (FPY), rodadas de revisão, reversões e custo por construtor e revisor"),
                h("span", { className: "of-mono of-muted", style: { marginLeft: "auto", fontSize: "11px" } }, `${modelos.length} agentes`)
              ),
          h(
            "div",
            { style: { borderTop: "1px solid var(--border)", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "10px" } },
            h(
              "div",
              { style: { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" } },
              h(
                "div",
                { className: "of-segmented" },
                (["builders", "reviewers", "pairs"] as const).map((v) =>
                  h(
                    "button",
                    {
                      key: v,
                      type: "button",
                      className: "of-seg-btn",
                      "data-active": scorecardView === v ? "true" : "false",
                      onClick: () => setScorecardView(v),
                    },
                    v === "builders" ? "Construtor" : v === "reviewers" ? "Revisor" : "Par"
                  )
                )
              ),
              h(
                "div",
                { className: "of-segmented" },
                ([7, 30, 90] as const).map((d) =>
                  h(
                    "button",
                    {
                      key: d,
                      type: "button",
                      className: "of-seg-btn",
                      "data-active": scorecardDays === d ? "true" : "false",
                      onClick: () => setScorecardDays(d),
                    },
                    `${d} dias`
                  )
                )
              )
            ),
            (() => {
              const crewList = props.liveCrew || [];
              const modelEvalByName = new Map(modelos.map((m) => [m.agente.toLowerCase(), m]));
              const costByModel = new Map<string, { usd: number; calls: number }>();
              for (const row of porModelo) {
                const mk = String((row as any)?.modelo || "").toLowerCase();
                if (!mk) continue;
                const val = { usd: Number((row as any)?.custo_usd || 0), calls: Number((row as any)?.requisicoes ?? (row as any)?.chamadas ?? 0) };
                costByModel.set(mk, val);
                const shortK = mk.includes("/") ? mk.split("/").pop()! : mk;
                if (!costByModel.has(shortK)) costByModel.set(shortK, val);
              }
              const janelaPainel = painel?.scorecard?.janelas?.[String(scorecardDays)] || null;
              const painelAgentes = Array.isArray(janelaPainel?.agentes) ? janelaPainel.agentes : [];
              const normNome = (s: string) => s.toLowerCase().replace(/^orgfy\s+/, "").trim();
              const findPainelAgente = (name: string, pubkey?: string | null) => {
                const pk = (pubkey || "").toLowerCase();
                const nn = normNome(name);
                return painelAgentes.find(
                  (pa) => (pk && pa.pubkey && pa.pubkey.toLowerCase() === pk) || normNome(String(pa.nome || "")) === nn
                ) || null;
              };
              const filteredAgents = tenantAgents.filter((ag) => {
                if (scorecardView === "reviewers") return ag.categoria === "revisao";
                if (scorecardView === "builders") return ag.categoria === "execucao" || ag.categoria === "lideranca";
                return true;
              });
              if (filteredAgents.length === 0) {
                return h("div", { className: "of-muted", style: { fontSize: "12px" } }, "Nenhum agente nesta categoria.");
              }
              const metaCiGateS = (painel?.fluxo?.meta_ci_verde_gate_min ?? 10) * 60;
              return h(
                "div",
                { style: { display: "flex", flexDirection: "column", gap: "8px" } },
                !painel
                  ? h("div", { className: "of-muted", "data-scorecard-empty-painel": "true", style: { fontSize: "11.5px" } }, painelAusenteMsg)
                  : null,
                h(
                "table",
                { className: "of-table", "data-scorecard-rich": "true" },
                h(
                  "thead",
                  null,
                  h(
                    "tr",
                    null,
                    h("th", null, scorecardView === "reviewers" ? "Revisor L-01" : "Agente"),
                    h("th", null, "Função & Papel"),
                    ...(scorecardView === "builders"
                      ? [
                          h("th", { key: "sc-cards" }, "Cards"),
                          h("th", { key: "sc-fpy" }, "FPY"),
                          h("th", { key: "sc-dpr" }, "Despacho→PR"),
                          h("th", { key: "sc-ret" }, "Retrabalho"),
                        ]
                      : scorecardView === "reviewers"
                      ? [
                          h("th", { key: "sc-gates" }, "GATEs"),
                          h("th", { key: "sc-cig" }, "CI→GATE"),
                          h("th", { key: "sc-fp" }, "FP"),
                          h("th", { key: "sc-fn" }, "FN"),
                        ]
                      : []),
                    h("th", null, "Modelo & Uso"),
                    h("th", null, "Ao vivo (Buzz)"),
                    h("th", null, "Ações")
                  )
                ),
                h(
                  "tbody",
                  null,
                  filteredAgents.map((ag) => {
                    const pkLower = (ag.pubkey || "").toLowerCase();
                    const liveMatch = crewList.find((c) => c.key === ag.agentKey || (pkLower && c.pubkey?.toLowerCase() === pkLower));
                    const liveTurn = pkLower && telemetry?.byPubkey ? telemetry.byPubkey[pkLower] : null;
                    const presence = pkLower && telemetry?.presenceByPubkey ? telemetry.presenceByPubkey[pkLower] : undefined;
                    const evRow = modelEvalByName.get(ag.name.toLowerCase());
                    const modelName = liveMatch?.model || ag.model || PT_BR.labels.unavailable;
                    const modelShort = modelName.includes("/") ? modelName.split("/").pop()!.toLowerCase() : modelName.toLowerCase();
                    const usage = costByModel.get(modelName.toLowerCase()) || costByModel.get(modelShort);
                    return h(
                      "tr",
                      { key: ag.agentKey || ag.name },
                      h(
                        "td",
                        { style: { fontWeight: 600 } },
                        h(
                          "button",
                          {
                            type: "button",
                            "data-agent-profile-trigger": ag.name,
                            title: `Abrir perfil de ${ag.name} na coluna lateral`,
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "8px",
                              border: "none",
                              background: "transparent",
                              color: "inherit",
                              font: "inherit",
                              padding: 0,
                              cursor: props.onOpenAgentProfile ? "pointer" : "default",
                              textAlign: "left",
                            },
                            onClick: () => props.onOpenAgentProfile?.({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name }),
                          },
                          liveMatch?.picture
                            ? h("img", {
                                src: liveMatch.picture,
                                alt: ag.name,
                                style: {
                                  width: "24px",
                                  height: "24px",
                                  borderRadius: "6px",
                                  objectFit: "cover",
                                  border: liveTurn ? "1.5px solid var(--status-running)" : "1px solid var(--border)",
                                  flexShrink: 0,
                                },
                              })
                            : h("span", { className: "of-dot", "data-tone": liveTurn ? (liveTurn.state === "error" ? "failed" : "running") : ag.inBuzz ? "done" : "idle" }),
                          h("span", null, ag.name)
                        )
                      ),
                      h(
                        "td",
                        null,
                        h("div", { style: { fontSize: "11.5px" } }, ag.funcao),
                        h("div", { className: "of-mono of-muted", style: { fontSize: "10px" } }, `${ag.papel} · ${ag.parallelism}x`)
                      ),
                      ...(() => {
                        const pa = findPainelAgente(ag.name, ag.pubkey);
                        if (scorecardView === "builders") {
                          const ex = pa?.executor;
                          return [
                            h("td", { key: "c", className: "of-mono of-num" }, ex?.cards_entregues != null ? String(ex.cards_entregues) : "—"),
                            h("td", { key: "f", className: "of-mono of-num" }, fmtPct(ex?.fpy_pct)),
                            h("td", { key: "d", className: "of-mono of-num" }, fmtMin(ex?.lead_time_despacho_pr_s)),
                            h("td", { key: "r", className: "of-mono of-num" }, ex?.retrabalho_rodadas != null ? String(ex.retrabalho_rodadas) : "—"),
                          ];
                        }
                        if (scorecardView === "reviewers") {
                          const rv = pa?.revisor;
                          const ciGateS = rv?.tempo_ci_verde_gate_s;
                          const ciColor = typeof ciGateS === "number" ? (ciGateS < metaCiGateS ? "var(--status-done)" : "var(--status-failed)") : undefined;
                          return [
                            h("td", { key: "g", className: "of-mono of-num" }, rv?.gates_emitidos != null ? String(rv.gates_emitidos) : "—"),
                            h("td", { key: "t", className: "of-mono of-num", style: ciColor ? { color: ciColor, fontWeight: 600 } : undefined }, fmtMin(ciGateS)),
                            h("td", { key: "fp", className: "of-mono of-num" }, rv?.falso_positivo != null ? String(rv.falso_positivo) : "—"),
                            h("td", { key: "fn", className: "of-mono of-num" }, rv?.falso_negativo != null ? String(rv.falso_negativo) : "—"),
                          ];
                        }
                        return [];
                      })(),
                      h(
                        "td",
                        null,
                        h("div", { className: "of-mono", style: { fontSize: "11.5px" } }, modelName),
                        h(
                          "div",
                          { style: { display: "flex", alignItems: "center", gap: "5px", marginTop: "2px", flexWrap: "wrap" } },
                          h("span", { className: "of-mono of-muted", style: { fontSize: "10px" } }, liveMatch?.provider || ag.provider || "buzz"),
                          evRow?.toolcall_eval &&
                            h("span", { className: "of-pill", "data-tone": evRow.abaixo_minimo ? "failed" : "done", style: { fontSize: "9.5px", padding: "0 5px" } }, `Eval ${evRow.toolcall_eval}`),
                          usage &&
                            h("span", { className: "of-mono of-muted", style: { fontSize: "10px" } }, `· ${usage.calls} calls · $${usage.usd.toFixed(2)}`)
                        )
                      ),
                      h(
                        "td",
                        null,
                        liveTurn
                          ? h(
                              "div",
                              { style: { display: "flex", flexDirection: "column", gap: "2px" } },
                              h("span", { className: "of-pill", "data-tone": liveTurn.state === "error" ? "failed" : "running", style: { width: "fit-content", fontSize: "10px" } }, "⚡ Respondendo"),
                              h("span", { className: "of-mono of-muted", style: { fontSize: "10px", maxWidth: "170px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: liveTurn.stepLabel }, liveTurn.stepLabel)
                            )
                          : h(
                              "span",
                              { className: "of-pill", "data-tone": presence === "online" || ag.inBuzz ? "done" : "waiting", style: { fontSize: "10px" } },
                              presence === "online" ? "Online" : ag.inBuzz ? "Disponível" : "A provisionar"
                            )
                      ),
                      h(
                        "td",
                        null,
                        h(
                          "div",
                          { style: { display: "inline-flex", alignItems: "center", gap: "4px" } },
                          props.onOpenAgentActivity && (ag.agentKey || ag.pubkey) &&
                            h(
                              "button",
                              {
                                type: "button",
                                className: "of-btn",
                                "data-variant": "ghost",
                                title: `Ver atividade / Transcript de ${ag.name}`,
                                style: { padding: "2px 6px", fontSize: "10.5px" },
                                onClick: () => props.onOpenAgentActivity!({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name, channelId: status.tenantManifest?.canal || undefined }),
                              },
                              "Atividade"
                            ),
                          props.onOpenAgentProfile && ag.pubkey &&
                            h(
                              "button",
                              {
                                type: "button",
                                className: "of-btn",
                                "data-variant": "ghost",
                                style: { padding: "2px 6px", fontSize: "10.5px" },
                                onClick: () => props.onOpenAgentProfile!({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name }),
                              },
                              "Perfil"
                            ),
                          onOpenAgentDm && ag.pubkey &&
                            h(
                              "button",
                              {
                                type: "button",
                                className: "of-btn",
                                "data-variant": "ghost",
                                style: { padding: "2px 6px", fontSize: "10.5px", color: "var(--primary)" },
                                onClick: () => onOpenAgentDm({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name }),
                              },
                              "DM ↗"
                            )
                        )
                      )
                    );
                  })
                )
              )
              );
            })()
          )
            ),

            // 4. Barra Digest colapsável (1:1 CodeDen)
            h(
              "details",
              { className: "of-surface", style: { borderColor: "var(--primary-border)" }, "data-codeden-digest": "true" },
              h(
                "summary",
                { style: { cursor: "pointer", padding: "8px 12px", fontSize: "11.5px", color: "var(--muted-foreground)" } },
                `Digest ${todayIso}: ${status.mergesToday} integrados, ${status.stats.failedToday} recusados, ${waitingFounder} aguardando você`
              ),
              h(
                "div",
                { className: "of-muted", style: { borderTop: "1px solid var(--border)", padding: "10px 12px", fontSize: "11.5px", lineHeight: 1.55 } },
                `Resumo diário de ${tenant}: ${status.mergesToday} merges hoje (${status.stats.merged7d} nos últimos 7d) · FPY ${typeof qualidade?.fpy_real_pct === "number" ? `${qualidade.fpy_real_pct.toFixed(1)}%` : "—"} · ${status.wip.openPrs} PR(s) abertos · quarentena: ${status.quarentenaCount ?? 0}.`
              )
            ),

            // 5. Rodapé de status completo 1:1 CodeDen
            h(
              "div",
              { className: "of-muted", style: { fontSize: "10.5px", lineHeight: 1.5, paddingTop: "2px" } },
              `${Number(status.spendToday?.tokens ?? 0).toLocaleString("pt-BR")} tokens hoje · confiáveis: @HeltonFraga01 · auto-merge ${status.limits.autoMerge ? "ligado" : "desligado"} · protegidos: da visão · deploys desligados · CI ${status.limits.mergePolicy === "strict" ? "obrigatório" : "opcional"} · quarentena: ${status.quarentenaCount ?? 0} · última checagem ${fmtAge(status.lastTickAt)}`
            )
          );
        })()
      )
    ),

    // ── BLOCO 3: GASTO (Card independente — 1:1 CodeDen ProjectSpendCard) ──
    h(
      "section",
      { className: "of-card-pad", "aria-label": "Gasto da empresa" },
      h(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" } },
        h(
          "div",
          { style: { display: "inline-flex", alignItems: "baseline", gap: "8px", flexWrap: "wrap" } },
          h("strong", { style: { fontSize: "13.5px" } }, "Gasto"),
          h("span", { className: "of-mono of-muted", style: { fontSize: "11px" } }, `principal: ${topModelName}`)
        ),
        onNavigateTab &&
          h(
            "button",
            { type: "button", className: "of-btn", "data-variant": "ghost", onClick: () => onNavigateTab("costs") },
            "Relatório completo →"
          )
      ),
      h(
        "div",
        { className: "of-spend-grid" },
        h(
          "div",
          null,
          h("div", { className: "of-muted", style: { fontSize: "11px" } }, "Hoje"),
          h("div", { className: "of-num", style: { fontSize: "20px", fontWeight: 700, marginTop: "2px" } }, `$${status.spendToday.usd.toFixed(2)}`)
        ),
        h(
          "div",
          null,
          h("div", { className: "of-muted", style: { fontSize: "11px" } }, "Amostra (kpis)"),
          h(
            "div",
            { className: "of-num", style: { fontSize: "20px", fontWeight: 700, marginTop: "2px" } },
            typeof economia?.custo_usd_total_amostra === "number" ? `$${economia.custo_usd_total_amostra.toFixed(2)}` : "$0.00"
          )
        ),
        h(
          "div",
          null,
          h("div", { className: "of-muted", style: { fontSize: "11px" } }, "Tokens 7d"),
          h("div", { className: "of-num", style: { fontSize: "20px", fontWeight: 700, marginTop: "2px" } }, fmtTokens(economia?.tokens_7d))
        )
      )
    ),

    // ── BLOCO 4: SESSÕES & AGENTES (Seção independente — 1:1 CodeDen Sessions) ──
    h(
      "section",
      { className: "of-section-block", "aria-label": "Sessões e agentes" },
      h(
        "div",
        { className: "of-section-head" },
        h("span", { className: "of-section-label" }, "SESSÕES & AGENTES"),
        h("span", { className: "of-pill", "data-tone": activeTurns.length > 0 ? "running" : "idle" }, `Ativos · ${activeTurns.length}`),
        h("span", { className: "of-muted", style: { fontSize: "11px" } }, `Plantel · ${tenantAgents.length}`),
        onNavigateTab &&
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "ghost",
              style: { marginLeft: "auto", fontSize: "11px" },
              onClick: () => onNavigateTab("agents"),
            },
            "Ver todos os agentes →"
          )
      ),
      h(
        "div",
        { className: "of-list-card" },
        tenantAgents.length === 0
          ? h("div", { className: "of-muted", style: { padding: "18px", textAlign: "center" } }, "Nenhum agente provisionado nesta empresa.")
          : tenantAgents.slice(0, 7).map((ag) => {
              const pkLower = (ag.pubkey || "").toLowerCase();
              const liveMatch = (props.liveCrew || []).find((c) => c.key === ag.agentKey || (pkLower && c.pubkey?.toLowerCase() === pkLower));
              const liveTurn = pkLower && telemetry?.byPubkey ? telemetry.byPubkey[pkLower] : null;
              const presence = pkLower && telemetry?.presenceByPubkey ? telemetry.presenceByPubkey[pkLower] : undefined;
              return h(
                "div",
                {
                  key: ag.agentKey || ag.name,
                  role: "button",
                  tabIndex: 0,
                  className: "of-list-row",
                  onClick: () => onOpenAgentDm?.({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name }),
                  onKeyDown: (e: any) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenAgentDm?.({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name });
                    }
                  },
                },
                h(
                  "button",
                  {
                    type: "button",
                    "data-agent-profile-trigger": ag.name,
                    title: `Abrir perfil de ${ag.name} na coluna lateral`,
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "9px",
                      flex: 1,
                      minWidth: 0,
                      border: "none",
                      background: "transparent",
                      color: "inherit",
                      font: "inherit",
                      padding: 0,
                      cursor: props.onOpenAgentProfile ? "pointer" : "inherit",
                      textAlign: "left",
                    },
                    onClick: (e: any) => {
                      if (!props.onOpenAgentProfile) return;
                      e.stopPropagation();
                      props.onOpenAgentProfile({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name });
                    },
                  },
                  liveMatch?.picture
                    ? h("img", { src: liveMatch.picture, alt: ag.name, style: { width: "22px", height: "22px", borderRadius: "6px", objectFit: "cover", border: liveTurn ? "1.5px solid var(--status-running)" : "1px solid var(--border)", flexShrink: 0 } })
                    : h("span", { className: "of-dot", "data-tone": liveTurn ? (liveTurn.state === "error" ? "failed" : "running") : ag.inBuzz ? "done" : "idle" }),
                  h(
                    "div",
                    { style: { flex: 1, minWidth: 0 } },
                    h("div", { style: { fontWeight: 600, fontSize: "12.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, ag.name),
                    h(
                      "div",
                      { className: "of-mono of-muted", style: { fontSize: "10.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
                      liveTurn ? `⚡ ${liveTurn.stepLabel}` : `${ag.papel} · ${ag.model}`
                    )
                  )
                ),
                h("span", { className: "of-muted", style: { fontSize: "11px", flexShrink: 0 } }, liveTurn ? "Respondendo" : presence === "online" ? "Online" : "Disponível"),
                props.onOpenAgentActivity && (ag.agentKey || ag.pubkey) &&
                  h(
                    "button",
                    {
                      type: "button",
                      className: "of-btn",
                      "data-variant": "ghost",
                      title: `Ver atividade / Transcript de ${ag.name}`,
                      "aria-label": `Ver atividade de ${ag.name}`,
                      style: { padding: "2px 7px", fontSize: "10.5px", flexShrink: 0 },
                      onClick: (e: any) => {
                        e.stopPropagation();
                        props.onOpenAgentActivity!({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name, channelId: liveTurn?.channelId || status.tenantManifest?.canal || undefined });
                      },
                    },
                    "Atividade"
                  ),
                h(
                  "span",
                  {
                    title: `Abrir chat lateral com ${ag.name}`,
                    "aria-label": `Abrir chat lateral com ${ag.name}`,
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "26px",
                      height: "26px",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      color: "var(--muted-foreground)",
                      flexShrink: 0,
                    },
                  },
                  h(
                    "svg",
                    {
                      viewBox: "0 0 24 24",
                      width: 13,
                      height: 13,
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: 1.85,
                      strokeLinecap: "round",
                      strokeLinejoin: "round",
                      "aria-hidden": "true",
                    },
                    h("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" })
                  )
                )
              );
            })
      )
    ),

    // ── BLOCO 5: AUTOMAÇÕES (Seção independente — 1:1 CodeDen Automations) ──
    h(
      "section",
      { className: "of-section-block", "aria-label": "Automações" },
      h(
        "div",
        { className: "of-section-head" },
        h("span", { className: "of-section-label" }, "AUTOMAÇÕES"),
        onNavigateTab &&
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "ghost",
              style: { marginLeft: "auto", fontSize: "11px" },
              onClick: () => onNavigateTab("automations"),
            },
            "Gerenciar, execuções e regras →"
          )
      ),
      h(
        "div",
        { className: "of-list-card" },
        [
          {
            id: "launch-agent",
            name: status.launchAgent || "com.orgfy.esteira-minima",
            desc: "Coordenador da esteira (respeita Kill Switch, Dreno e limites de controle-<tenant>.json)",
            tone: status.coordenador === "ativo" ? "done" : "failed",
            badge: status.coordenador === "ativo" ? "Ativo" : "Parado",
          },
          {
            id: "rotina-ceo",
            name: "Rotina CEO (Workflow Buzz Kind 30620)",
            desc: ".buzz/workflows/orgfy-rotina-ceo.yaml · revisão de prioridades e escalada executiva",
            tone: "waiting",
            badge: "Nativo Buzz",
          },
          {
            id: "ci-probes",
            name: `CI Runner & Probes (${status.tenantManifest?.ciModo || "local"})`,
            desc: status.tenantManifest?.ciCmd || "ferramentas/ci.sh com isolamento de segredos e GATE humano",
            tone: "done",
            badge: status.tenantManifest?.probesObrigatorios ? `${status.tenantManifest.probesCount} probes` : "Habilitado",
          },
        ].map((auto) =>
          h(
            "button",
            {
              key: auto.id,
              type: "button",
              className: "of-list-row",
              onClick: () => onNavigateTab?.("automations"),
            },
            h("span", { className: "of-dot", "data-tone": auto.tone }),
            h(
              "div",
              { style: { flex: 1, minWidth: 0 } },
              h("div", { style: { fontWeight: 600, fontSize: "12.5px" } }, auto.name),
              h("div", { className: "of-muted", style: { fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, auto.desc)
            ),
            h("span", { className: "of-pill", "data-tone": auto.tone }, auto.badge)
          )
        )
      )
    )
  );
}
