// ─────────────────────────────────────────────────────────────────────────────
// HOLDING SYSTEM HEALTH & PROACTIVE ASSURANCE ENGINE (SPEC-0027 FR-004)
// Inspirado em OpenAI Harness Engineering (2026), Signadot Control Loop (2026),
// OpenTelemetry GenAI (2026) e arXiv 2610.12463 (Proactive Assurance).
// Avalia continuamente integridade, frescor de sensores, governança e ecossistema
// Buzz, apontando inconsistências acionáveis no Conselho da Holding.
// ─────────────────────────────────────────────────────────────────────────────

import type { FactoryStatusPayload } from "../factory/factory-adapter";
import type { HoldingControlPlaneSnapshot } from "./holding-service";
import type { CommandIntegrityAuditSummary } from "./command-integrity";
import type { BuzzDocsCatalogSnapshot } from "./buzz-docs-live";
import type { BuzzNativeState } from "./buzz-native";

export type HealthSeverity = "critical" | "warn" | "info";

export interface SystemHealthFinding {
  id: string;
  pillar: "integrity" | "sensors" | "governance" | "ecosystem";
  severity: HealthSeverity;
  title: string;
  detail: string;
  actionLabel?: string;
  actionKind?: "audit_sha" | "run_holdout" | "open_vision" | "open_docs" | "open_agents" | "open_settings" | "refresh";
}

export interface SystemHealthPillar {
  id: "integrity" | "sensors" | "governance" | "ecosystem";
  label: string;
  score: number;
  status: "healthy" | "degraded" | "critical";
  summary: string;
}

export interface HoldingSystemHealthReport {
  score: number;
  status: "healthy" | "degraded" | "critical";
  pillars: SystemHealthPillar[];
  findings: SystemHealthFinding[];
  evaluatedAt: string;
}

export interface EvaluateSystemHealthInput {
  tenant: string;
  status: FactoryStatusPayload;
  holding: HoldingControlPlaneSnapshot | null;
  commandIntegrity: CommandIntegrityAuditSummary | null;
  buzzDocs: BuzzDocsCatalogSnapshot | null;
  nativeState: BuzzNativeState;
  channelCanvas?: string | null;
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function statusFromScore(score: number): "healthy" | "degraded" | "critical" {
  if (score >= 80) return "healthy";
  if (score >= 55) return "degraded";
  return "critical";
}

export function evaluateHoldingSystemHealth(input: EvaluateSystemHealthInput): HoldingSystemHealthReport {
  const findings: SystemHealthFinding[] = [];
  const { status, holding, commandIntegrity, buzzDocs, nativeState, channelCanvas } = input;

  // ── PILAR 1: INTEGRIDADE & CONTRATOS (SHA-256 + Schemas) ──
  let integrityScore = 100;
  if (!commandIntegrity) {
    integrityScore -= 20;
    findings.push({
      id: "sha-not-audited",
      pillar: "integrity",
      severity: "warn",
      title: "Auditoria SHA-256 ainda não executada nesta sessão",
      detail: "Os 7 comandos de host pinados em manifest.json aguardam verificação criptográfica.",
      actionLabel: "Auditar SHA-256",
      actionKind: "audit_sha",
    });
  } else if (commandIntegrity.mismatches > 0) {
    integrityScore -= 60;
    findings.push({
      id: "sha-mismatch",
      pillar: "integrity",
      severity: "critical",
      title: `Drift criptográfico detectado (${commandIntegrity.mismatches}/${commandIntegrity.total} scripts)`,
      detail: "Um ou mais scripts de host.commands divergem do hash SHA-256 autorizado.",
      actionLabel: "Auditar SHA-256",
      actionKind: "audit_sha",
    });
  } else if (commandIntegrity.unreadable > 0) {
    integrityScore -= 35;
    findings.push({
      id: "sha-unreadable",
      pillar: "integrity",
      severity: "warn",
      title: `${commandIntegrity.unreadable}/${commandIntegrity.total} scripts ilegíveis na checagem SHA-256`,
      detail: "Verifique permissões de leitura ou recarregue a auditoria no Buzz Desktop.",
      actionLabel: "Reauditar",
      actionKind: "audit_sha",
    });
  }

  const belowModels = (status.modelos || []).filter((m) => m.evalStatus === "below_min" || m.evalStatus === "unsupported");
  if (belowModels.length > 0) {
    integrityScore -= Math.min(25, belowModels.length * 8);
    findings.push({
      id: "models-below-eval",
      pillar: "integrity",
      severity: "warn",
      title: `${belowModels.length} agente(s) com modelo abaixo do Eval mínimo`,
      detail: `Modelos sinalizados: ${belowModels.slice(0, 3).map((m) => m.agente).join(", ")}.`,
      actionLabel: "Abrir Eval",
      actionKind: "open_agents",
    });
  }

  // ── PILAR 2: SENSORES DA MALHA FECHADA (Coordenador, Holdout, Escape Rate) ──
  let sensorsScore = 100;
  if (status.killSwitch) {
    sensorsScore -= 40;
    findings.push({
      id: "kill-switch-active",
      pillar: "sensors",
      severity: "critical",
      title: "Kill Switch ativo na empresa selecionada",
      detail: status.pausedReason || "Novos despachos e merges estão pausados.",
      actionLabel: "Configurações",
      actionKind: "open_settings",
    });
  }
  if (status.coordenador !== "ativo" && input.tenant !== "board") {
    sensorsScore -= 30;
    findings.push({
      id: "coordinator-stopped",
      pillar: "sensors",
      severity: "warn",
      title: "Coordenador da esteira reportado como parado",
      detail: `LaunchAgent ${status.launchAgent || "xyz.orgfy.esteira-minima"} não reportou ciclo recente.`,
      actionLabel: "Recarregar",
      actionKind: "refresh",
    });
  }
  if (!status.holdoutStatus && input.tenant !== "board") {
    sensorsScore -= 15;
    findings.push({
      id: "holdout-missing",
      pillar: "sensors",
      severity: "warn",
      title: "Sensor Holdout (fora do repo) ainda não executado",
      detail: "Cenários independentes de validação não possuem execução recente registrada.",
      actionLabel: "Rodar Holdout",
      actionKind: "run_holdout",
    });
  } else if (status.holdoutStatus && status.holdoutStatus.status === "fail") {
    sensorsScore -= 45;
    findings.push({
      id: "holdout-failed",
      pillar: "sensors",
      severity: "critical",
      title: `Holdout falhou (${status.holdoutStatus.passed ?? 0}/${status.holdoutStatus.total ?? 0})`,
      detail: "Regressão detectada fora do repositório pelo sensor independente.",
      actionLabel: "Reexecutar",
      actionKind: "run_holdout",
    });
  }
  if (status.trustEngine && status.trustEngine.globalEscapeRatePct > 5) {
    sensorsScore -= 25;
    findings.push({
      id: "escape-rate-high",
      pillar: "sensors",
      severity: "warn",
      title: `Escape Rate elevada (${status.trustEngine.globalEscapeRatePct.toFixed(1)}%)`,
      detail: "Falhas escapando pós-merge acima do limite de 5% — recomenda-se reforçar os gates.",
      actionLabel: "Ver Trust Engine",
      actionKind: "open_settings",
    });
  }

  // ── PILAR 3: GOVERNANÇA & PORTFÓLIO DA HOLDING ──
  let governanceScore = 100;
  const empresas = holding?.empresas || [];
  const pendingCompanies = empresas.filter((e) => (e.pendenciasOnboarding || []).length > 0);
  if (pendingCompanies.length > 0) {
    governanceScore -= Math.min(35, pendingCompanies.length * 15);
    findings.push({
      id: "companies-onboarding",
      pillar: "governance",
      severity: "info",
      title: `${pendingCompanies.length} empresa(s) com onboarding pendente no portfólio`,
      detail: `${pendingCompanies.map((e) => e.nome).join(", ")} ainda possuem UUID de canal ou pubkeys em aberto.`,
    });
  }
  if (channelCanvas !== undefined && (!channelCanvas || channelCanvas.trim().length === 0)) {
    governanceScore -= 15;
    findings.push({
      id: "canvas-empty",
      pillar: "governance",
      severity: "warn",
      title: "Canvas / Visão do canal ativo está vazio (0 caracteres)",
      detail: "Sem Visão publicada no Canvas, agentes e Oráculo perdem o setpoint estratégico do canal.",
      actionLabel: "Abrir Canvas",
      actionKind: "open_vision",
    });
  }

  // ── PILAR 4: ECOSSISTEMA BUZZ NATIVO (Relay, Quick View 1.0.11, Buzz Docs) ──
  let ecosystemScore = 100;
  if (!nativeState.relayConnected) {
    ecosystemScore -= 35;
    findings.push({
      id: "relay-disconnected",
      pillar: "ecosystem",
      severity: "critical",
      title: "Assinatura em tempo real do Relay Buzz inativa",
      detail: "Atualizações event-driven, Buzz Docs e telemetria ao vivo dependem do relay conectado.",
      actionLabel: "Recarregar",
      actionKind: "refresh",
    });
  }
  if (buzzDocs && !buzzDocs.available) {
    ecosystemScore -= 15;
    findings.push({
      id: "buzz-docs-unavailable",
      pillar: "ecosystem",
      severity: "info",
      title: "Catálogo Buzz Docs indisponível nesta conexão",
      detail: buzzDocs.error || "Conecte-se à comunidade no Buzz para sincronizar Docs nativos (Kind 45010).",
      actionLabel: "Abrir Docs",
      actionKind: "open_docs",
    });
  }

  const pillars: SystemHealthPillar[] = [
    {
      id: "integrity",
      label: "Integridade & Contratos",
      score: clampScore(integrityScore),
      status: statusFromScore(integrityScore),
      summary: commandIntegrity
        ? `${commandIntegrity.verified}/${commandIntegrity.total} SHA-256 · ${belowModels.length} alerta(s) Eval`
        : "Auditoria SHA-256 pendente",
    },
    {
      id: "sensors",
      label: "Sensores da Esteira",
      score: clampScore(sensorsScore),
      status: statusFromScore(sensorsScore),
      summary: status.holdoutStatus
        ? `Holdout ${status.holdoutStatus.passed ?? 0}/${status.holdoutStatus.total ?? 0} · Coordenador ${status.coordenador}`
        : `Coordenador ${status.coordenador} · Escape ${status.trustEngine ? `${status.trustEngine.globalEscapeRatePct.toFixed(1)}%` : "n/d"}`,
    },
    {
      id: "governance",
      label: "Portfólio & Governança",
      score: clampScore(governanceScore),
      status: statusFromScore(governanceScore),
      summary: `${empresas.length - pendingCompanies.length}/${empresas.length || 1} empresas prontas`,
    },
    {
      id: "ecosystem",
      label: "Ecossistema Buzz",
      score: clampScore(ecosystemScore),
      status: statusFromScore(ecosystemScore),
      summary: `${buzzDocs?.available ? `${buzzDocs.docs.length} Docs` : "Docs offline"} · QuickView ${nativeState.quickViewRegistered ? "ON" : "OFF"}`,
    },
  ];

  const avgScore = clampScore(pillars.reduce((acc, p) => acc + p.score, 0) / pillars.length);
  const severityOrder: Record<HealthSeverity, number> = { critical: 0, warn: 1, info: 2 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    score: avgScore,
    status: statusFromScore(avgScore),
    pillars,
    findings,
    evaluatedAt: new Date().toISOString(),
  };
}
