// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/scene/agent-card.ts
import { AREA_LABEL } from "../contracts-shim";
import type { AgentRole, AgentStatus, AgentStep, BlockedOn, SceneAgent } from "./agents";

/**
 * What an agent's card says about it on hover or keyboard focus (#264): its role, the item
 * with its issue and PR number, the step, provider and model, the latest progress line, the time
 * in this step and a plain status. Pure, so each role's and step's card is unit-tested; the
 * component only lays it out. The same facts name the agent's button for screen readers.
 */

export const ROLE_LABEL: Record<AgentRole, string> = {
  builder: "Executor",
  reviewer: "Revisor",
  rebaser: "Rebase",
  integrator: "Integrador",
  scout: "Oráculo",
  area: "Revisor de área",
  pm: "Gerente de projeto",
};

export const STEP_LABEL: Record<AgentStep, string> = {
  reproducing: "Reproduzindo",
  analyzing: "Analisando",
  implementing: "Implementando",
  revising: "Refazendo",
  reviewing: "Revisando",
  rebasing: "Fazendo rebase",
  merging: "Integrando",
  watching_ci: "Acompanhando CI",
};

export const STATUS_LABEL: Record<AgentStatus, string> = {
  working: "Trabalhando",
  thinking: "Pensando",
  approval: "Aguardando aprovação",
  blocked: "Bloqueado",
  done: "Concluído",
  idle: "Livre",
};

const BLOCKED_LABEL: Record<BlockedOn, string> = {
  ci: "aguardando CI",
  conflicts: "conflitos de merge",
  agent: "aguardando agente livre",
  turn: "aguardando vez na fila de merge",
  person: "aguardando decisão humana",
  failed: "sessão falhou",
  cut_off: "sessão interrompida",
};

export interface AgentCardModel {
  role: string;
  /** "#142 · PR #57", or null for agents without an item. */
  refs: string | null;
  /** The item's title, or null. */
  title: string | null;
  step: string;
  /** "Claude Code · opus", or "Sem sessão ainda". */
  model: string;
  progress: string | null;
  /** Time in this step ("12 min"), or null when unknown. */
  inStep: string | null;
  status: string;
  statusKind: AgentStatus;
}

/** A step's length in a few characters: "menos de 1 min", "12 min", "2 h 5 min", "3 days". */
export function stepTime(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "menos de 1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 dia" : `${d} dias`;
}

function stepOf(a: SceneAgent): string {
  if (!a.step) return a.activity ?? "—";
  const queued = a.step === "merging" ? a.card?.pr?.queuePosition : null;
  return queued ? `${STEP_LABEL[a.step]} (posição ${queued} na fila)` : STEP_LABEL[a.step];
}

export function agentCard(a: SceneAgent, now: number): AgentCardModel {
  const w = a.card?.item;
  const pr = a.card?.pr?.pr ?? w?.pr ?? w?.ownedPr ?? null;
  const refs = w
    ? [w.issue ? `#${w.issue.number}` : null, pr ? `PR #${pr.number}` : null]
        .filter(Boolean)
        .join(" · ") || null
    : null;
  const since = a.since ? Date.parse(a.since) : Number.NaN;
  return {
    role:
      a.role === "area" && a.area
        ? `${ROLE_LABEL.area} · ${AREA_LABEL[a.area]}`
        : ROLE_LABEL[a.role],
    refs,
    title: w?.title ?? null,
    step: stepOf(a),
    model: [a.provider, a.model].filter(Boolean).join(" · ") || "Sem sessão ainda",
    progress: a.progress,
    inStep: Number.isNaN(since) ? null : stepTime(Math.max(0, now - since)),
    status:
      a.status === "blocked" && a.blockedOn
        ? `${STATUS_LABEL.blocked}: ${BLOCKED_LABEL[a.blockedOn]}`
        : STATUS_LABEL[a.status],
    statusKind: a.status,
  };
}

/** The card in one line, for the agent's button: "Builder, #142 · PR #57 Fix the flake, …". */
export function agentLabel(card: AgentCardModel): string {
  const what = [card.refs, card.title].filter(Boolean).join(" ");
  return [card.role, what || null, card.step, card.status].filter(Boolean).join(", ");
}

const ETAPA_BONEQUINHO_PT_BR: Record<string, string> = {
  entrada: "Entrada",
  triagem: "Triagem",
  despacho: "Despacho",
  executando: "Executando",
  entrega: "Entrega",
  ci_fila: "Fila de CI",
  revisao: "Revisão",
  fila_merge: "Fila de merge",
  promocao: "Promoção",
  vigilancia: "Vigilância",
  integrado: "Integrado",
  bloqueado: "Bloqueado",
};

export interface BonequinhoSnapshotInput {
  nome?: string;
  papel?: string;
  card_atual?: string | null;
  etapa_atual?: string | null;
  sessao_contida?: boolean;
}

/** SPEC-0039 FR-4: rótulo fiel do bonequinho a partir do snapshot da esteira. */
export function formatarStatusBonequinho(agente: BonequinhoSnapshotInput | null | undefined): string {
  if (!agente) return "Livre";
  const card = agente.card_atual ? String(agente.card_atual).trim() : "";
  const etapaRaw = agente.etapa_atual ? String(agente.etapa_atual).trim().toLowerCase() : "";
  const etapaLabel = etapaRaw ? ETAPA_BONEQUINHO_PT_BR[etapaRaw] || etapaRaw : "";
  const base = card
    ? `${etapaLabel || "Em curso"} · #${card}`
    : "Livre";
  return agente.sessao_contida ? `${base} · Sessão contida` : base;
}
