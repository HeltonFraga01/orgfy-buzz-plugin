// Adaptado de CodeDen (MIT) commit b0b2a5a: packages/contracts/src/factory-api.ts
import type { Context } from "@buzz/author";
import { FABRICA_STATUS_SCRIPT_PATH, getControlePath } from "../config";
import { fetchKpisEsteira } from "../services/kpi-service";
import { fetchLiveKanbanCards, readOrgfyJson, readOrgfyText } from "../services/orgfy-bridge";
import { findBuzzChannelIdByName } from "../services/buzz-channel-live";

export type AutonomyMode = "manual" | "assisted" | "software_factory" | "dark_factory";
export type FactoryLoopState = "idle" | "discovering" | "building" | "verifying" | "paused" | "stopped" | "draining";
export type FactoryItemStage =
  | "candidate"
  | "ignored"
  | "backlog"
  | "building"
  | "verifying"
  | "watching"
  | "merged"
  | "reverted"
  | "rejected"
  | "failed"
  | "escalated";

export const SNAPSHOT_SCHEMA_VERSION = "1.0.0" as const;

export const SNAPSHOT_ETAPAS_VALIDAS = [
  "entrada",
  "triagem",
  "despacho",
  "executando",
  "entrega",
  "ci_fila",
  "revisao",
  "fila_merge",
  "promocao",
  "vigilancia",
  "integrado",
  "bloqueado",
] as const;

export type SnapshotEtapa = (typeof SNAPSHOT_ETAPAS_VALIDAS)[number];

const SNAPSHOT_ETAPAS_SET = new Set<string>(SNAPSHOT_ETAPAS_VALIDAS);

export interface SnapshotAlcada {
  nivel: string;
  prazo_restante_min?: number | null;
  acao_padrao?: string | null;
}

export interface SnapshotCard {
  id: string;
  titulo: string;
  tipo: string;
  etapa: SnapshotEtapa;
  motivo_bloqueio: string | null;
  dono_atual: string | null;
  executor: string | null;
  revisores: string[];
  alcada: SnapshotAlcada | null;
  ultimo_efeito_em: number | string | null;
  sessoes: unknown[];
}

export interface SnapshotAgente {
  nome: string;
  papel: string;
  card_atual: string | null;
  etapa_atual: SnapshotEtapa | null;
  label_status?: string;
  sessao_contida: boolean;
}

export interface SnapshotEsteiraV1 {
  schema_version: typeof SNAPSHOT_SCHEMA_VERSION;
  gerado_em: string;
  modo_efetivo: string;
  modo_origem: string;
  controle: Record<string, any>;
  aviso_controle: string | null;
  fila_ci: { tamanho: number; parada: boolean; mensagem?: string };
  fila_por_revisor: Record<string, unknown>;
  cards: SnapshotCard[];
  agentes: SnapshotAgente[];
  kpis: {
    precisam_de_voce: number;
    falhas: number;
    prs_parados_2h: number;
    pct_main_via_esteira: number;
    merges_hoje: number;
  };
}

export function parseSnapshotEsteira(raw: unknown): SnapshotEsteiraV1 {
  if (!raw || typeof raw !== "object") {
    throw new Error("SnapshotEsteira inválido: objeto esperado");
  }
  const obj = raw as Record<string, any>;
  if (obj.schema_version !== SNAPSHOT_SCHEMA_VERSION) {
    throw new Error(
      `SnapshotEsteira incompatível: schema_version=${String(obj.schema_version)} (esperado ${SNAPSHOT_SCHEMA_VERSION})`
    );
  }
  if (!Array.isArray(obj.cards)) {
    throw new Error("SnapshotEsteira inválido: cards deve ser array");
  }
  for (const card of obj.cards) {
    if (!card || typeof card !== "object" || !SNAPSHOT_ETAPAS_SET.has(String(card.etapa))) {
      throw new Error(`SnapshotEsteira inválido: etapa desconhecida '${String(card?.etapa)}'`);
    }
  }
  if (!Array.isArray(obj.agentes)) {
    throw new Error("SnapshotEsteira inválido: agentes deve ser array");
  }
  if (!obj.kpis || typeof obj.kpis !== "object") {
    throw new Error("SnapshotEsteira inválido: kpis obrigatório");
  }
  if (typeof obj.kpis.precisam_de_voce !== "number" || typeof obj.kpis.falhas !== "number") {
    throw new Error("SnapshotEsteira inválido: kpis.precisam_de_voce e kpis.falhas devem ser números");
  }
  return obj as SnapshotEsteiraV1;
}

/** SPEC-0039 FR-5: formata alçada do card em pt-BR (ex.: "L1 · 31 min → L2") ou null sem escalada. */
export function formatarAlcadaCard(alcada: SnapshotAlcada | null | undefined): string | null {
  if (!alcada || typeof alcada !== "object") return null;
  const nivel = String(alcada.nivel || "").trim();
  if (!nivel) return null;
  const partes: string[] = [nivel];
  if (typeof alcada.prazo_restante_min === "number" && Number.isFinite(alcada.prazo_restante_min)) {
    partes.push(`${Math.max(0, Math.round(alcada.prazo_restante_min))} min`);
  }
  const base = partes.join(" · ");
  const acao = alcada.acao_padrao ? String(alcada.acao_padrao).trim() : "";
  return acao ? `${base} → ${acao}` : base;
}

/** SPEC-0039 FR-6: normaliza revisor por superfície (string ou string[]) para string[]. */
export function normalizarListaRevisores(val: string | string[] | null | undefined): string[] {
  if (Array.isArray(val)) {
    return val.map((s) => String(s || "").trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    const t = val.trim();
    return t ? [t] : [];
  }
  return [];
}

export interface FactoryWorkItem {
  id: string;
  title: string;
  workKey: string;
  stage: FactoryItemStage;
  step: string;
  type: "bug" | "feature" | "docs" | null;
  etapa?: SnapshotEtapa;
  motivoBloqueio?: string | null;
  alcada?: SnapshotAlcada | null;
  attempts: number;
  sessionId: string | null;
  activeSessionId: string | null;
  reason: string | null;
  note: string | null;
  updatedAt: number;
  stalled?: boolean;
  stalledMinutes?: number;
  executorPubkeys?: string[];
  prId?: string;
  commitSha?: string;
  humanGateRequired?: boolean;
  readyToMerge?: boolean;
}

export interface AgentModelEvalRow {
  agente: string;
  papel: string | null;
  modelo: string | null;
  provider: string | null;
  toolcall_eval: string | null;
  abaixo_minimo: boolean;
  scoreNum?: number | null;
  latencyMs?: number | null;
  costUsd?: string | null;
  evalStatus?: "approved" | "below_min" | "untested" | "unsupported";
  agentKey?: string;
  inBuzz?: boolean;
}

export interface TenantAgentSpec {
  name: string;
  papel: string;
  funcao: string;
  categoria: "lideranca" | "execucao" | "revisao" | "operacao";
  pubkey: string;
  model: string;
  provider: string;
  parallelism: number;
  running: boolean;
  inBuzz: boolean;
  agentKey: string;
}

export interface TenantManifestInfo {
  slug: string;
  nome: string;
  repoId: string;
  nivel: string;
  canal: string | null;
  ceoEmpresa: string;
  coo: string;
  modoExecucao: string;
  ciModo: string;
  ciCmd: string;
  probesObrigatorios: boolean;
  probesCount: number;
  budgetTokensDiario: number | null;
  tokensPorCard: number | null;
  cpiMinimo: number | null;
  revisoresPorSuperficie: Record<string, string | string[]>;
  agentes: TenantAgentSpec[];
}

export const PAINEL_AUSENTE_MOTIVO = "esteira ainda não publicou o painel";

export interface PainelFluxoFase {
  amostras: number;
  mediana_s: number | null;
  mediana_min: number | null;
  p90_s: number | null;
  p90_min: number | null;
  motivo: string | null;
}

export interface PainelAndonItem {
  componente: string;
  motivo: string;
  desde: string | number | null;
  escopo?: string;
  card_id?: string | null;
  por?: string | null;
  incidente_id?: string | null;
}

export interface PainelVerificadorParecer {
  pr_id: string;
  issue_id?: string | null;
  veredito?: string | null;
  decisao?: string | null;
  familia?: string | null;
  modelo_real?: string | null;
  gate_humano?: string | null;
  resumo?: string | null;
  ts?: number | null;
  em?: string | number | null;
  quando?: string | number | null;
  criado_em?: string | number | null;
}

export interface PainelRetroItem {
  agente: string;
  semana: string;
  arquivo: string;
  respondida_em?: string | number | null;
}

export interface PainelAdesaoGateViolacao {
  pr_id: string;
  card_id?: string | null;
  executor?: string | null;
  sha?: string | null;
}

export interface PainelAdesaoGateJanela {
  dias: number;
  total_prs: number;
  total_mergeados: number;
  contagens: {
    gate_l01: number;
    merge_host_manutencao: number;
    merge_sem_gate: number;
    aberto: number;
  };
  percentuais: {
    gate_l01: number | null;
    merge_host_manutencao: number | null;
    merge_sem_gate: number | null;
    aberto: number | null;
  };
  adesao_l01_pct: number | null;
  violacoes: PainelAdesaoGateViolacao[];
  motivo: string | null;
}

export interface PainelAdesaoGate {
  janelas: Record<string, PainelAdesaoGateJanela>;
  motivo: string | null;
}

export interface PainelScorecardAgente {
  nome: string;
  pubkey?: string | null;
  papel?: string | null;
  modelo?: string | null;
  executor?: {
    cards_entregues?: number | null;
    fpy_pct?: number | null;
    recusas_por_card?: number | null;
    lead_time_despacho_pr_s?: number | null;
    lead_time_pr_gate_s?: number | null;
    retrabalho_rodadas?: number | null;
    motivos?: Record<string, string>;
  };
  revisor?: {
    gates_emitidos?: number | null;
    tempo_ci_verde_gate_s?: number | null;
    falso_negativo?: number | null;
    falso_positivo?: number | null;
    motivos?: Record<string, string>;
  };
  custos?: {
    tokens?: number | null;
    custo_usd?: number | null;
    motivos?: Record<string, string>;
  };
}

export interface PainelOrgfyPayload {
  schema_version: number;
  empresa: string;
  gerado_em: string | number;
  gerado_em_ts?: number;
  scorecard: {
    janelas: Record<string, { dias: number; agentes: PainelScorecardAgente[] }>;
    motivo: string | null;
  };
  fluxo: {
    janela_dias?: number;
    despacho_pr: PainelFluxoFase;
    pr_ci: PainelFluxoFase;
    pr_fila_ci?: PainelFluxoFase;
    fila_ci_inicio?: PainelFluxoFase;
    ci_verde_gate: PainelFluxoFase;
    gate_merge: PainelFluxoFase;
    meta_ci_verde_gate_min: number;
    meta_ci_verde_gate_s?: number;
    ci_verde_gate_dentro_meta: boolean | null;
    gargalo_atual?: string | null;
    wip?: { total: number; por_fase: Record<string, number> };
    motivo: string | null;
  };
  andons: {
    ativo: boolean;
    total_ativos: number;
    ativos: PainelAndonItem[];
    motivo: string | null;
  };
  verificador: {
    dias?: number;
    total_avaliados: number;
    total_comparados: number;
    concordancias: number;
    divergencias: number;
    escalados?: number;
    concordancia_pct: number | null;
    matriz?: Record<string, number> | null;
    ultimos_pareceres?: PainelVerificadorParecer[];
    motivo: string | null;
  };
  runner?: { sha: string | null; caminho: string | null; promovido_em?: string | number | null; motivo: string | null };
  estado?: { caminho: string; ultimo_snapshot: string | null; ultimo_snapshot_em?: string | number | null; motivo: string | null };
  retros?: PainelRetroItem[] | null;
  adesao_gate?: PainelAdesaoGate | null;
}

const PAINEL_DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** T84: formata epoch (s ou ms) ou ISO em America/Sao_Paulo (-03). */
export function formatarDataPainel(valor: number | string | Date | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  let ms: number;
  if (valor instanceof Date) {
    ms = valor.getTime();
  } else if (typeof valor === "number") {
    if (!Number.isFinite(valor) || valor <= 0) return "—";
    ms = valor < 1e12 ? valor * 1000 : valor;
  } else {
    const txt = String(valor).trim();
    if (!txt) return "—";
    if (/^\d+(\.\d+)?$/.test(txt)) {
      const num = Number(txt);
      if (!Number.isFinite(num) || num <= 0) return "—";
      ms = num < 1e12 ? num * 1000 : num;
    } else {
      ms = Date.parse(txt);
    }
  }
  if (!Number.isFinite(ms)) return "—";
  const parts = PAINEL_DATE_FORMATTER.formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const day = get("day");
  const month = get("month");
  const year = get("year");
  const hour = get("hour");
  const minute = get("minute");
  if (!day || !month || !year || !hour || !minute) return "—";
  return `${day}/${month}/${year} ${hour}:${minute} -03`;
}

/** T84/T87: formata duração em minutos (aceita valor em min ou fallback em s). */
export function formatarDuracaoMinutos(valorMin: number | null | undefined, valorSeg?: number | null | undefined): string {
  const min =
    typeof valorMin === "number" && Number.isFinite(valorMin)
      ? valorMin
      : typeof valorSeg === "number" && Number.isFinite(valorSeg)
      ? valorSeg / 60
      : null;
  if (min === null || min < 0) return "—";
  return `${min.toFixed(1)}m`;
}

export async function readPainelOrgfy(
  ctx: Context,
  slug: string
): Promise<{ painel: PainelOrgfyPayload | null; painelAusenteMotivo: string | null }> {
  const raw = await readOrgfyJson<PainelOrgfyPayload | null>(ctx, `.esteira/estado/painel-${slug}.json`, null).catch(() => null);
  if (!raw || typeof raw !== "object" || typeof raw.schema_version !== "number") {
    return { painel: null, painelAusenteMotivo: PAINEL_AUSENTE_MOTIVO };
  }
  return { painel: raw, painelAusenteMotivo: null };
}

export interface FactoryAutonomiaPayload {
  janela_dias?: number | null;
  cards_mesclados_sem_toque?: number | null;
  cards_mesclados_com_toque_host?: number | null;
  lead_time_mediano_h?: number | null;
  espera_vs_trabalho?: number | null;
  cards_abertos?: number | null;
  cards_fechados_sem_gate?: number | null;
}

export interface FactoryCardZumbiItem {
  id?: string;
  card_id?: string;
  titulo?: string;
  title?: string;
  dono?: string | null;
  acao?: string | null;
  horas_parado?: number | null;
  parado_h?: number | null;
  sem_transicao_h?: number | null;
}

export type FactoryCardsZumbiPayload =
  | number
  | Array<string | FactoryCardZumbiItem>
  | {
      total?: number | null;
      count?: number | null;
      cards?: Array<string | FactoryCardZumbiItem> | null;
      itens?: Array<string | FactoryCardZumbiItem> | null;
      items?: Array<string | FactoryCardZumbiItem> | null;
      acoes?: Record<string, number> | null;
    };

export interface NormalizedCardsZumbi {
  disponivel: boolean;
  total: number | null;
  itens: FactoryCardZumbiItem[];
}

export interface FactoryStatusPayload {
  projectId: string;
  mode: AutonomyMode;
  experimental: boolean;
  loopState: FactoryLoopState;
  pausedReason: string | null;
  killSwitch: boolean;
  globalKillSwitch: boolean;
  drain: { since: number; inFlight: number; total: number; deadline: number | null } | null;
  limits: {
    maxConcurrentSessions: number;
    maxMergesPerDay: number;
    dailyBudget: { tokens?: number; usd?: number };
    pauseAfterConsecutiveFailures: number;
    autoMerge: boolean;
    mergePolicy: "fast" | "strict";
  };
  spendToday: { tokens: number; usd: number };
  mergesToday: number;
  stats: {
    mergedToday: number;
    failedToday: number;
    revertedToday: number;
    medianMergeMs7d: number | null;
    merged7d: number;
  };
  consecutiveFailures: number;
  activeSessions: number;
  wip: { openPrs: number; limit: number; holding: boolean; waitingOnProvider: number; note: string | null };
  backlog: FactoryWorkItem[];
  inProgress: FactoryWorkItem[];
  mergeChecks: unknown[];
  pullRequests: unknown[];
  recent: FactoryWorkItem[];
  viewRecent: FactoryWorkItem[];
  ignored: FactoryWorkItem[];
  held: unknown[];
  visionExists: boolean;
  lessons: unknown[];
  lastDigest: unknown | null;
  lastTickAt: number | null;
  // Extensões OrgFy multi-tenant (PRD v15 §9)
  tenant: string;
  coordenador: "ativo" | "parado";
  launchAgent?: string;
  quarentenaCount?: number;
  holdoutStatus?: {
    status: "pass" | "fail" | "skipped";
    tenant?: string;
    external_verified?: boolean;
    suite_sha256?: string;
    passed?: number;
    failed?: number;
    total?: number;
    executed_at?: string;
    results?: Array<{ id: string; status: string; duration_ms?: number; detail?: string }>;
  } | null;
  trustEngine?: {
    schema_version?: string;
    tenant: string;
    evaluatedAt: string;
    sampleSize: number;
    totalEscapes: number;
    globalEscapeRatePct: number;
    darkCategoriesCount: number;
    totalCategoriesCount: number;
    categories: Array<{
      id: string;
      label: string;
      mode: "assisted" | "dark_auto_merge" | "gate_humano";
      locked: boolean;
      manualOverride?: string | null;
      deliveries: number;
      escapes: number;
      escapeRatePct: number;
      consecutiveClean: number;
      targetConsecutiveClean: number;
      maxEscapeRatePct: number;
      eligibleForDark: boolean;
      progressPct: number;
      reason: string;
    }>;
  } | null;
  kpis?: {
    disponivel: boolean;
    gerado_em?: string | null;
    fluxo?: Record<string, any> | null;
    qualidade?: Record<string, any> | null;
    economia?: Record<string, any> | null;
    higiene?: Record<string, any> | null;
  };
  painel?: PainelOrgfyPayload | null;
  painelAusenteMotivo?: string | null;
  autonomia?: FactoryAutonomiaPayload | null;
  cards_zumbi?: FactoryCardsZumbiPayload | null;
  modelos?: AgentModelEvalRow[];
  evalWinners?: Array<{ provider: string; model: string; score: string; scoreNum: number; latencyMs: number | null; costUsd: string | null }>;
  modelControlPlane?: {
    evalVersion?: string;
    updatedAt?: string;
    toolsTested?: number;
    summary?: {
      totalEvaluated: number;
      onlineCount: number;
      approvedCount: number;
      autoEligibleCount: number;
      vipCount: number;
      blockedCount: number;
      freeApprovedCount: number;
      prodTurns24h: number;
      prodErrors24h: number;
      prodSuccessRate24hPct: number | null;
    };
    bestByTier?: Record<string, string | null>;
    tierFallbackGroups?: Record<
      string,
      Array<{ model: string; provider?: string; score?: number }>
    >;
    providerHealth?: Array<{
      provider: string;
      total: number;
      online: number;
      approved: number;
      avgLatencyMs: number | null;
      healthPct: number;
    }>;
    models?: Array<{
      model: string;
      provider: string;
      online: boolean;
      evalApproved: boolean;
      eligibleForAuto: boolean;
      evalScore: number;
      toolCallRate: number;
      toolCall10: string;
      schemaFidelity: number;
      latencyMs: number | null;
      cost10CardsUsd: number;
      isFree: boolean;
      policyState: string;
      prod24h?: {
        sessions24h: number;
        turns24h: number;
        errorTurns24h: number;
        successRate24hPct: number | null;
      };
      error?: string | null;
    }>;
  } | null;
  tenantManifest?: TenantManifestInfo;
  alcadasPolitica?: {
    modo?: string;
    materiasReservadas?: Array<{ id: string; nome: string; alcada: string; padroes: string[] }>;
    regrasPath?: Array<{ padrao: string; alcada: string; descricao: string }>;
  } | null;
  orgfyVision?: {
    projectMd: string | null;
    agentsMd: string | null;
    invariantes: string[];
    cadeiaComando: string[];
    fluxoEscalada: Record<string, string>;
    regrasProbatorias: Array<{ id: string; descricao: string; status: string; cardsAvaliados: number; janelaAlvo: number }>;
    canalBuzz: string | null;
    papeis: Record<string, string>;
  };
  ciBySha?: Record<string, { status: "ok" | "falha"; exitCode?: number; durationSeconds?: number; finishedAt?: number; log?: string }>;
  spotChecks?: {
    tenant?: string;
    auditor?: string;
    percent?: number;
    items?: Array<{
      id: string;
      pr_id: string;
      issue_id?: string;
      sha?: string;
      merge_commit?: string;
      executor?: string;
      reviewer?: string;
      auditor?: string;
      status: string;
      score?: number | null;
      verdict?: string | null;
      notes?: string;
      merged_at?: string;
      evaluated_at?: string | null;
    }>;
  } | null;
  snapshot?: SnapshotEsteiraV1 | null;
  indisponivel: string[];
}

const VALID_MODES = new Set<string>(["manual", "assisted", "software_factory", "dark_factory"]);
const VALID_LOOP_STATES = new Set<string>(["idle", "discovering", "building", "verifying", "paused", "stopped", "draining"]);

export function parseFactoryStatus(raw: unknown): FactoryStatusPayload {
  if (!raw || typeof raw !== "object") {
    throw new Error("FactoryStatus inválido: objeto esperado");
  }
  const obj = raw as Record<string, any>;
  if (typeof obj.projectId !== "string" || !obj.projectId) {
    throw new Error("FactoryStatus inválido: projectId obrigatório");
  }
  if (!VALID_MODES.has(String(obj.mode))) {
    throw new Error(`FactoryStatus inválido: mode=${obj.mode}`);
  }
  if (!VALID_LOOP_STATES.has(String(obj.loopState))) {
    throw new Error(`FactoryStatus inválido: loopState=${obj.loopState}`);
  }
  if (typeof obj.killSwitch !== "boolean" || typeof obj.globalKillSwitch !== "boolean") {
    throw new Error("FactoryStatus inválido: killSwitch/globalKillSwitch boolean obrigatórios");
  }
  if (!obj.spendToday || typeof obj.spendToday.tokens !== "number" || typeof obj.spendToday.usd !== "number") {
    throw new Error("FactoryStatus inválido: spendToday.tokens/usd obrigatórios");
  }
  if (!Array.isArray(obj.backlog) || !Array.isArray(obj.inProgress) || !Array.isArray(obj.recent)) {
    throw new Error("FactoryStatus inválido: backlog/inProgress/recent devem ser arrays");
  }
  return obj as FactoryStatusPayload;
}

export function normalizarCardsZumbi(raw: FactoryCardsZumbiPayload | null | undefined): NormalizedCardsZumbi {
  if (raw == null) {
    return { disponivel: false, total: null, itens: [] };
  }
  const toItem = (entry: string | FactoryCardZumbiItem): FactoryCardZumbiItem =>
    typeof entry === "string" ? { id: entry, card_id: entry } : entry;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) return { disponivel: false, total: null, itens: [] };
    return { disponivel: true, total: Math.floor(raw), itens: [] };
  }
  if (Array.isArray(raw)) {
    const itens = raw.filter((x) => x != null).map(toItem);
    return { disponivel: true, total: itens.length, itens };
  }
  if (typeof raw === "object") {
    const listaRaw = Array.isArray(raw.cards)
      ? raw.cards
      : Array.isArray(raw.itens)
      ? raw.itens
      : Array.isArray(raw.items)
      ? raw.items
      : null;
    const itens = listaRaw ? listaRaw.filter((x) => x != null).map(toItem) : [];
    const total =
      typeof raw.total === "number" && Number.isFinite(raw.total) && raw.total >= 0
        ? Math.floor(raw.total)
        : typeof raw.count === "number" && Number.isFinite(raw.count) && raw.count >= 0
        ? Math.floor(raw.count)
        : listaRaw !== null
        ? itens.length
        : null;
    if (total === null) {
      return { disponivel: false, total: null, itens: [] };
    }
    return { disponivel: true, total, itens };
  }
  return { disponivel: false, total: null, itens: [] };
}

export function formatarLeadTimeHoras(horas: number | null | undefined): string {
  if (typeof horas !== "number" || !Number.isFinite(horas) || horas < 0) return "indisponível";
  return `${horas.toFixed(1)}h`;
}

export function formatarEsperaVsTrabalho(fracao: number | null | undefined): string {
  if (typeof fracao !== "number" || !Number.isFinite(fracao) || fracao < 0) return "indisponível";
  const pct = fracao <= 1 ? fracao * 100 : fracao;
  return `${pct.toFixed(0)}% espera`;
}

export function buildEmptyFactoryStatus(tenant: string, reason?: string): FactoryStatusPayload {
  return {
    projectId: tenant,
    mode: "software_factory",
    experimental: true,
    loopState: "stopped",
    pausedReason: reason || null,
    killSwitch: false,
    globalKillSwitch: false,
    drain: null,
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
    stats: { mergedToday: 0, failedToday: 0, revertedToday: 0, medianMergeMs7d: null, merged7d: 0 },
    consecutiveFailures: 0,
    activeSessions: 0,
    wip: { openPrs: 0, limit: 6, holding: false, waitingOnProvider: 0, note: null },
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
    painel: null,
    painelAusenteMotivo: PAINEL_AUSENTE_MOTIVO,
    autonomia: null,
    cards_zumbi: null,
    tenant,
    coordenador: "parado",
    modelos: [],
    indisponivel: ["lastDigest", "lessons", "mergeChecks", "pullRequests", "scout", "spotChecks"],
  };
}

export interface ParsedEvalEntry {
  score: string;
  scoreNum: number;
  abaixo: boolean;
  latencyMs: number | null;
  costUsd: string | null;
  provider?: string | null;
  model?: string;
}

// Baseline de fallback quando docs/eval-modelos-onda5.md ainda não existe; sempre substituída pelo arquivo ao vivo quando legível.
const VERIFIED_R51_BASELINE: Record<string, ParsedEvalEntry> = {
  "claude-sonnet-4-6": { score: "10/10", scoreNum: 10, abaixo: false, latencyMs: 4064, costUsd: "$0.0815", provider: "nexusmind_anthropic", model: "claude-sonnet-4-6" },
  "gemini-2.5-flash": { score: "10/10", scoreNum: 10, abaixo: false, latencyMs: 2045, costUsd: "$0.0022", provider: "nexusmind_antigravity", model: "gemini-2.5-flash" },
  "claude-sonnet-5-5": { score: "9/10", scoreNum: 9, abaixo: false, latencyMs: 5143, costUsd: "$0.0715", provider: "nexusmind_anthropic", model: "claude-sonnet-5-5" },
  "claude-haiku-5-5": { score: "3/10", scoreNum: 3, abaixo: true, latencyMs: 3738, costUsd: "$0.0219", provider: "nexusmind_anthropic", model: "claude-haiku-5-5" },
  "gemini-3.8-flash-medium": { score: "0/10", scoreNum: 0, abaixo: true, latencyMs: 4956, costUsd: "$0.0046", provider: "nexusmind_antigravity", model: "gemini-3.8-flash-medium" },
};

export function parseEvalTable(md: string | null): Map<string, ParsedEvalEntry> {
  const liveMap = new Map<string, ParsedEvalEntry>();
  if (md) {
    let modelColIdx = 0;
    let providerColIdx = -1;
    for (const line of md.split("\n")) {
      if (!line.trim().startsWith("|")) continue;
      const cols = line.split("|").map((c) => c.trim()).filter(Boolean);
      if (cols.length < 3) continue;
      if (cols.every((c) => /^:?-+:?$/.test(c))) continue;
      const lowerCols = cols.map((c) => c.toLowerCase());
      const headerModelIdx = lowerCols.findIndex((c) => c === "model" || c === "modelo");
      if (headerModelIdx >= 0) {
        modelColIdx = headerModelIdx;
        providerColIdx = lowerCols.findIndex((c) => c === "provider" || c === "provedor");
        continue;
      }
      const model = (cols[modelColIdx] || cols[0] || "").replace(/`/g, "").trim();
      const provider = providerColIdx >= 0 ? (cols[providerColIdx] || "").replace(/`/g, "").trim() : null;
      const m = line.match(/(\d+)\s*\/\s*10(?!\d)/g);
      if (model && m && m.length >= 1) {
        const toolStr = m.length >= 2 ? m[1] : m[0];
        const num = parseInt(toolStr.split("/")[0], 10);
        if (!Number.isNaN(num)) {
          const latCol = cols.find((c) => /^\d{2,6}$/.test(c));
          const costCol = cols.find((c) => /^\$\d/.test(c));
          const entry: ParsedEvalEntry = {
            score: `${num}/10`,
            scoreNum: num,
            abaixo: num < 8,
            latencyMs: latCol ? parseInt(latCol, 10) : null,
            costUsd: costCol || null,
            provider: provider || null,
            model,
          };
          const shortName = model.includes("/") ? model.split("/").pop()! : model;
          liveMap.set(model.toLowerCase(), entry);
          if (!liveMap.has(shortName.toLowerCase())) {
            liveMap.set(shortName.toLowerCase(), entry);
          }
        }
      }
    }
  }
  if (liveMap.size > 0) return liveMap;
  const fallbackMap = new Map<string, ParsedEvalEntry>();
  for (const [k, v] of Object.entries(VERIFIED_R51_BASELINE)) {
    fallbackMap.set(k.toLowerCase(), v);
  }
  return fallbackMap;
}

function describeOrgfyRole(papelRaw: string | null | undefined): {
  funcao: string;
  categoria: "lideranca" | "execucao" | "revisao" | "operacao";
} {
  const p = String(papelRaw || "").trim().toLowerCase();
  const map: Record<string, { funcao: string; categoria: "lideranca" | "execucao" | "revisao" | "operacao" }> = {
    ceo: { funcao: "CEO Master · Orquestrador da Holding", categoria: "lideranca" },
    ceo_holding: { funcao: "CEO Master · Orquestrador da Holding", categoria: "lideranca" },
    ceo_empresa: { funcao: "CEO da Empresa · Direção & Decisão", categoria: "lideranca" },
    coo: { funcao: "COO · Operações, Despacho & Auto-cura", categoria: "lideranca" },
    arquiteto: { funcao: "Arquiteto · Design Técnico & Revisão Estrutural", categoria: "lideranca" },
    backend: { funcao: "Executor Backend · APIs & Serviços", categoria: "execucao" },
    frontend: { funcao: "Executor Frontend · Interface & UX", categoria: "execucao" },
    infra: { funcao: "Executor Infra · CI/CD, Deploy & Runtime", categoria: "execucao" },
    executor: { funcao: "Executor · Implementação em Worktree", categoria: "execucao" },
    release: { funcao: "Release · Empacotamento & Entrega", categoria: "execucao" },
    prompts: { funcao: "Engenharia de Prompts & Regras", categoria: "execucao" },
    growth: { funcao: "Growth & Aquisição", categoria: "execucao" },
    pesquisa: { funcao: "Pesquisa Técnica & Descoberta", categoria: "execucao" },
    qa: { funcao: "Revisor de Código & QA (Gate L-01)", categoria: "revisao" },
    revisor_codigo: { funcao: "Revisor de Código & QA (Gate L-01)", categoria: "revisao" },
    revisor_metodo: { funcao: "Revisor de Método & Specsfy (L-01)", categoria: "revisao" },
    revisor_seguranca: { funcao: "Revisor de Segurança & Auditoria", categoria: "revisao" },
    seguranca: { funcao: "Revisor de Segurança & Auditoria", categoria: "revisao" },
    revisor_ui: { funcao: "Revisor de UI & Acessibilidade", categoria: "revisao" },
    oraculo: { funcao: "Oráculo · Scout & Inteligência", categoria: "operacao" },
    po: { funcao: "Product Owner · Escopo & Critérios L-22", categoria: "operacao" },
    cron: { funcao: "Cron · Rotinas Agendadas da Esteira", categoria: "operacao" },
  };
  return map[p] || { funcao: p ? `Agente · ${p}` : "Agente da Esteira", categoria: "execucao" };
}

/**
 * Hidratação direta 100% viva via ctx.host.readFile (sem depender de host.spawn).
 * Funciona sempre dentro do Buzz Desktop, lendo kpis-esteira.json, controle-<tenant>.json,
 * empresas/<tenant>.json, docs/eval-modelos-onda5.md e cards reais do Kanban.
 */
async function hydrateFactoryStatusFromFiles(ctx: Context, slug: string): Promise<FactoryStatusPayload> {
  const base = buildEmptyFactoryStatus(slug);
  const host = (ctx as any)?.host;

  const stateRelPath = slug === "orgfy" ? ".esteira/estado/esteira-minima-state.json" : `.esteira/estado/esteira-minima-${slug}-state.json`;
  const [kpiRes, cards, empresaJson, boardJson, evalMd, projectMd, agentsMd, regrasJson, esteiraState, alcadasJson, spotChecksJson, lessonsJson, digestJson, painelRes] = await Promise.all([
    fetchKpisEsteira(ctx).catch(() => ({ kpis: null, history: [], error: null })),
    fetchLiveKanbanCards(ctx, { empresa: slug, skipWorktreeScan: true }).catch(() => []),
    readOrgfyJson<any>(ctx, `empresas/${slug}.json`, null).catch(() => null),
    readOrgfyJson<any>(ctx, "empresas/board.json", null).catch(() => null),
    readOrgfyText(ctx, "docs/eval-modelos-onda5.md").catch(() => null),
    readOrgfyText(ctx, "PROJECT.md").catch(() => null),
    readOrgfyText(ctx, "AGENTS.md").catch(() => null),
    readOrgfyJson<any>(ctx, ".esteira/estado/regras-probatorias.json", null).catch(() => null),
    readOrgfyJson<any>(ctx, stateRelPath, null).catch(() => null),
    readOrgfyJson<any>(ctx, "contratos/alcadas_politica.json", null).catch(() => null),
    readOrgfyJson<any>(ctx, `.esteira/estado/spot-checks-${slug}.json`, null).catch(() => null),
    readOrgfyJson<any>(ctx, `.esteira/estado/licoes-dinamicas-${slug}.json`, null).catch(() => null),
    readOrgfyJson<any>(ctx, `.esteira/estado/digest-${slug}.json`, null).catch(() => null),
    readPainelOrgfy(ctx, slug),
  ]);

  let modelControlPlane: FactoryStatusPayload["modelControlPlane"] = null;
  if (typeof host?.readFile === "function") {
    for (const cpPath of ["~/.buzz/.scratch/model-control-plane.json", "/Users/heltonfraga/.buzz/.scratch/model-control-plane.json"]) {
      try {
        const rawCp = await host.readFile(cpPath);
        if (!rawCp) continue;
        const txtCp = rawCp instanceof Uint8Array ? new TextDecoder().decode(rawCp) : String(rawCp || "");
        const parsedCp = JSON.parse(txtCp);
        if (parsedCp && Array.isArray(parsedCp.models)) {
          modelControlPlane = parsedCp;
          break;
        }
      } catch {}
    }

    // Aplica ao vivo a política do NexusMind Gateway (blockedModels/disabledModels) sobre tierFallbackGroups,
    // mantendo paridade exata com local_router.py (RouterState.get_effective_tier_groups)
    if (modelControlPlane) {
      let routingPolicy: any = null;
      for (const polPath of ["~/.buzz/.scratch/nexusmind-routing-policy.json", "/Users/heltonfraga/.buzz/.scratch/nexusmind-routing-policy.json"]) {
        try {
          const rawPol = await host.readFile(polPath);
          if (!rawPol) continue;
          const txtPol = rawPol instanceof Uint8Array ? new TextDecoder().decode(rawPol) : String(rawPol || "");
          const parsedPol = JSON.parse(txtPol);
          if (parsedPol && typeof parsedPol === "object") {
            routingPolicy = parsedPol;
            break;
          }
        } catch {}
      }
      if (routingPolicy) {
        const blockedSet = new Set<string>();
        const vp = routingPolicy.vipPolicy && typeof routingPolicy.vipPolicy === "object" ? routingPolicy.vipPolicy : {};
        for (const arr of [routingPolicy.blockedModels, routingPolicy.disabledModels, vp.blockedModels]) {
          if (Array.isArray(arr)) {
            for (const x of arr) {
              const s = String(x || "").trim().toLowerCase();
              if (s) blockedSet.add(s);
            }
          }
        }
        if (blockedSet.size > 0) {
          for (const cm of modelControlPlane.models || []) {
            const ml = String(cm?.model || "").trim().toLowerCase();
            if (ml && blockedSet.has(ml)) {
              cm.policyState = "blocked";
              cm.eligibleForAuto = false;
            }
          }
          if (modelControlPlane.tierFallbackGroups && typeof modelControlPlane.tierFallbackGroups === "object") {
            const rawGroups = modelControlPlane.tierFallbackGroups;
            const filteredGroups: Record<string, Array<{ model: string; provider?: string; score?: number }>> = {};
            for (const [gkey, entries] of Object.entries(rawGroups)) {
              if (!Array.isArray(entries)) continue;
              const isIris = gkey === "group/vip-iris";
              filteredGroups[gkey] = entries.filter((e) => {
                const ml = String(e?.model || "").trim().toLowerCase();
                if (!ml || blockedSet.has(ml)) return false;
                if (!isIris && ml === "gpt-6.1-terra") return false;
                return true;
              });
            }
            const safetyPool = [...(filteredGroups["group/frontier"] || []), ...(filteredGroups["group/code"] || [])];
            for (const vipKey of ["group/vip-leadership", "group/vip-iris"]) {
              const cur = filteredGroups[vipKey];
              if (Array.isArray(cur) && cur.length < 5) {
                const seenV = new Set(cur.map((x) => String(x?.model || "").trim().toLowerCase()));
                for (const cand of safetyPool) {
                  const cm = String(cand?.model || "").trim().toLowerCase();
                  if (!cm || seenV.has(cm) || cm === "gpt-6.1-terra" || blockedSet.has(cm)) continue;
                  seenV.add(cm);
                  cur.push(cand);
                  if (cur.length >= 5) break;
                }
                filteredGroups[vipKey] = cur;
              }
            }
            modelControlPlane.tierFallbackGroups = filteredGroups;
          }
        }
      }
    }
  }

  let controle: Record<string, any> | null = null;
  try {
    if (host?.readFile) {
      const raw = await host.readFile(getControlePath(slug));
      const txt = raw instanceof Uint8Array ? new TextDecoder().decode(raw) : String(raw || "");
      controle = JSON.parse(txt);
    }
  } catch {
    controle = null;
  }
  if (!controle && typeof localStorage !== "undefined") {
    try {
      const cached = localStorage.getItem(`orgfy_controle_cache_${slug}`);
      if (cached) controle = JSON.parse(cached);
    } catch {}
  }

  const snap = (ctx as any)?.agents?.snapshot?.() || {};
  const runningList: any[] = Array.isArray(snap.running) ? snap.running : [];
  const allAgents: any[] = Array.isArray(snap.agents) ? snap.agents : [];
  const runningKeys = new Set(runningList.map((a: any) => String(a?.key || a?.name || "").toLowerCase()));
  const runningPubkeys = new Set(runningList.map((a: any) => String(a?.pubkey || "").toLowerCase()).filter(Boolean));
  const liveByName = new Map<string, any>();
  const liveByPubkey = new Map<string, any>();
  for (const a of allAgents) {
    if (a?.name) liveByName.set(String(a.name).toLowerCase(), a);
    if (a?.pubkey) liveByPubkey.set(String(a.pubkey).toLowerCase(), a);
  }

  const evalMap = parseEvalTable(evalMd);
  const cpModelMap = new Map<string, NonNullable<NonNullable<FactoryStatusPayload["modelControlPlane"]>["models"]>[number]>();
  for (const cm of modelControlPlane?.models || []) {
    const mid = String(cm?.model || "").trim();
    if (!mid) continue;
    cpModelMap.set(mid.toLowerCase(), cm);
    const shortMid = mid.includes("/") ? mid.split("/").pop()!.toLowerCase() : mid.toLowerCase();
    if (!cpModelMap.has(shortMid)) cpModelMap.set(shortMid, cm);
  }
  const isBlockedEvalModel = (mid: string): boolean => {
    const m = String(mid || "").trim().toLowerCase();
    if (!m) return true;
    return (
      m === "haiku" ||
      m === "flash" ||
      m === "nex-n2-pro" ||
      m === "grok-4.5" ||
      m === "grok-4.5-latest" ||
      m.startsWith("pol/") ||
      m.startsWith("pollinations/") ||
      m.startsWith("auto/") ||
      m.includes("tab_flash") ||
      m.includes("tab_jump") ||
      m.includes("autocomplete") ||
      m.includes("mistral-large-4-1t-a52b") ||
      m.includes("gemini-3.8-flash-medium") ||
      m.includes("gemini-4-hydrogen-medium") ||
      m.includes("claude-sonnet-5-5") ||
      m.includes("claude-opus-5-5") ||
      m.includes("minimax-m3.1-flash") ||
      m.includes("-image") ||
      m.endsWith(":batch")
    );
  };
  const modelos: AgentModelEvalRow[] = [];
  const tenantAgents: TenantAgentSpec[] = [];
  const isBoardSlug = slug === "board";
  const agentesObj: Record<string, any> =
    isBoardSlug && boardJson
      ? (() => {
          const out: Record<string, any> = {};
          const ceoNome = String(boardJson?.ceo_holding?.nome || "OrgFy Iris");
          out[ceoNome] = {
            papel: "ceo_holding",
            pubkey: boardJson?.ceo_holding?.pubkey || "",
            model: "gpt-6.1-terra",
            provider: "nexusmind_openai",
            parallelism: 1,
          };
          const conselhoList: any[] = Array.isArray(boardJson?.conselho) ? boardJson.conselho : [];
          for (const c of conselhoList) {
            const resp = String(c?.responsavel || "").trim();
            if (!resp || out[resp]) continue;
            const roleKey = String(c?.sigla || c?.id || "conselheiro").toLowerCase();
            out[resp] = {
              papel: roleKey,
              funcaoCustom: `${c?.sigla || "Board"} · ${c?.area || "Conselho"}`,
              pubkey: typeof c?.pubkey === "string" ? c.pubkey : "",
              model: c?.status === "ativo" ? "claude-sonnet-4-6" : "planejado",
              provider: "nexusmind_anthropic",
              parallelism: 1,
            };
          }
          return out;
        })()
      : empresaJson?.agentes && typeof empresaJson.agentes === "object"
      ? empresaJson.agentes
      : {};
  for (const [agName, info] of Object.entries(agentesObj as Record<string, any>)) {
    const manifestPk = typeof info?.pubkey === "string" ? info.pubkey.trim() : "";
    const live =
      (manifestPk && liveByPubkey.get(manifestPk.toLowerCase())) ||
      liveByName.get(agName.toLowerCase()) ||
      null;
    const modelo = String(live?.config?.model || info?.model || "").trim() || null;
    const provider = String(live?.config?.provider || info?.provider || "").trim() || null;
    const modelLower = String(modelo || "").toLowerCase();
    const shortLower = modelLower.includes("/") ? modelLower.split("/").pop()! : modelLower;
    const cpRow = modelo ? cpModelMap.get(modelLower) || cpModelMap.get(shortLower) : undefined;
    const ev = modelo ? evalMap.get(modelLower) || evalMap.get(shortLower) : undefined;
    const roleMeta = info?.funcaoCustom
      ? { funcao: String(info.funcaoCustom), categoria: "lideranca" as const }
      : describeOrgfyRole(info?.papel);
    const liveKey = String(live?.key || "");
    const livePk = String(live?.pubkey || manifestPk || "");
    const isRunning = Boolean(
      (liveKey && runningKeys.has(liveKey.toLowerCase())) ||
      (livePk && runningPubkeys.has(livePk.toLowerCase())) ||
      runningKeys.has(agName.toLowerCase())
    );

    const isUnsupported = Boolean(modelo && (isBlockedEvalModel(modelo) || cpRow?.policyState === "blocked"));
    let evalStatus: AgentModelEvalRow["evalStatus"];
    let scoreTxt: string | null = null;
    let scoreNum: number | null = null;
    let latencyMs: number | null = null;
    let costUsd: string | null = null;

    if (String(provider || "").toLowerCase() === "nexusmind_router" || modelLower.startsWith("tier/")) {
      scoreTxt = "10/10";
      scoreNum = 10;
      latencyMs = null;
      costUsd = "Auto-Fallback";
      evalStatus = "approved";
    } else if (cpRow) {
      scoreTxt = cpRow.toolCall10 || `${Math.round(Number(cpRow.toolCallRate || 0) * 10)}/10`;
      scoreNum = Math.round(Number(cpRow.toolCallRate || 0) * 10);
      latencyMs = typeof cpRow.latencyMs === "number" ? cpRow.latencyMs : null;
      costUsd = typeof cpRow.cost10CardsUsd === "number" ? `$${cpRow.cost10CardsUsd.toFixed(4)}` : null;
      evalStatus = isUnsupported
        ? "unsupported"
        : cpRow.evalApproved && cpRow.online
        ? "approved"
        : "below_min";
    } else if (ev) {
      scoreTxt = ev.score;
      scoreNum = ev.scoreNum;
      latencyMs = ev.latencyMs;
      costUsd = ev.costUsd;
      evalStatus = isUnsupported ? "unsupported" : ev.abaixo ? "below_min" : "approved";
    } else {
      evalStatus = isUnsupported ? "unsupported" : "untested";
    }

    modelos.push({
      agente: agName,
      papel: info?.papel || null,
      modelo,
      provider,
      toolcall_eval: scoreTxt,
      abaixo_minimo: evalStatus === "below_min" || evalStatus === "unsupported",
      scoreNum,
      latencyMs,
      costUsd,
      evalStatus,
      agentKey: liveKey || `manifest:${slug}:${agName}`,
      inBuzz: Boolean(live),
    });

    tenantAgents.push({
      name: agName,
      papel: String(info?.papel || "executor"),
      funcao: roleMeta.funcao,
      categoria: roleMeta.categoria,
      pubkey: livePk,
      model: modelo || "indisponível",
      provider: provider || "buzz",
      parallelism: Number(info?.parallelism ?? 1),
      running: isRunning,
      inBuzz: Boolean(live),
      agentKey: liveKey || `manifest:${slug}:${agName}`,
    });
  }

  const resolvedBoardChannel = isBoardSlug
    ? (typeof boardJson?.canal === "string" && boardJson.canal.trim()
        ? boardJson.canal.trim()
        : findBuzzChannelIdByName(ctx, [String(boardJson?.canal_nome || "Conselho"), "Conselho", "Board", "Conselho da Holding"]))
    : null;

  const tenantManifest: TenantManifestInfo = {
    slug,
    nome: isBoardSlug
      ? "Conselho da Holding"
      : String(empresaJson?.hierarquia?.workspace_buzz || empresaJson?.empresa || slug),
    repoId: isBoardSlug ? "board" : String(empresaJson?.repo_id || slug),
    nivel: isBoardSlug ? "holding" : String(empresaJson?.hierarquia?.nivel || "subsidiaria"),
    canal: isBoardSlug ? resolvedBoardChannel : (typeof empresaJson?.canal === "string" ? empresaJson.canal : null),
    ceoEmpresa: isBoardSlug
      ? String(boardJson?.ceo_holding?.nome || "OrgFy Iris")
      : String(empresaJson?.hierarquia?.ceo_empresa || empresaJson?.papeis?.ceo_empresa || "OrgFy Iris"),
    coo: isBoardSlug
      ? String(boardJson?.ceo_holding?.nome || "OrgFy Iris")
      : String(empresaJson?.papeis?.coo || "OrgFy Bento"),
    modoExecucao: String(empresaJson?.modo_execucao_workers || "efemero_headless"),
    ciModo: String(empresaJson?.ci_runner?.modo_padrao || "local"),
    ciCmd: Array.isArray(empresaJson?.ci_runner?.cmd) ? empresaJson.ci_runner.cmd.join(" ") : "—",
    probesObrigatorios: Boolean(empresaJson?.probes_caixa_preta?.obrigatorio_no_gate),
    probesCount: Array.isArray(empresaJson?.probes_caixa_preta?.probes_padrao) ? empresaJson.probes_caixa_preta.probes_padrao.length : 0,
    budgetTokensDiario: typeof empresaJson?.governanca_orcamento?.budget_tokens_diario === "number" ? empresaJson.governanca_orcamento.budget_tokens_diario : null,
    tokensPorCard: typeof empresaJson?.governanca_orcamento?.tokens_planejados_por_card === "number" ? empresaJson.governanca_orcamento.tokens_planejados_por_card : null,
    cpiMinimo: typeof empresaJson?.governanca_orcamento?.cpi_minimo === "number" ? empresaJson.governanca_orcamento.cpi_minimo : null,
    revisoresPorSuperficie: empresaJson?.revisores_por_superficie && typeof empresaJson.revisores_por_superficie === "object" ? empresaJson.revisores_por_superficie : {},
    agentes: tenantAgents,
  };

  const toWorkItem = (c: any): FactoryWorkItem => {
    const itemType: "bug" | "feature" | "docs" = /fix|bug|hotfix/i.test(String(c.title || "")) ? "bug" : /doc|readme|prd/i.test(String(c.title || "")) ? "docs" : "feature";
    return {
      id: String(c.fullIssueId || c.issueId || c.id),
      title: String(c.title || "Card"),
      workKey: String(c.issueId || c.id),
      stage:
        c.stage === "feito"
          ? "merged"
          : c.stage === "revisao"
          ? "verifying"
          : c.stage === "execucao" || c.stage === "despachado"
          ? "building"
          : "backlog",
      step:
        c.stage === "feito"
          ? "done"
          : c.stage === "revisao"
          ? "review"
          : c.stage === "execucao"
          ? "implement"
          : c.stage === "despachado"
          ? (itemType === "bug" ? "reproduce" : "analyze")
          : "intake",
      type: itemType,
      attempts: Array.isArray(c.rejectionHistory) ? c.rejectionHistory.length + 1 : 1,
      sessionId: null,
      activeSessionId: null,
      reason: null,
      note: c.executor ? `Executor: ${c.executor}${c.revisor ? ` · Revisor: ${c.revisor}` : ""}` : null,
      updatedAt: Date.now(),
    };
  };

  const localOverridesMap: Record<string, any> =
    esteiraState?.local_overrides && typeof esteiraState.local_overrides === "object"
      ? (esteiraState.local_overrides as Record<string, any>)
      : {};
  const isLocallyResolvedOrClosed = (rawId: string): boolean => {
    const low = String(rawId || "").trim().toLowerCase();
    if (!low) return false;
    for (const [ovKey, ovVal] of Object.entries(localOverridesMap)) {
      const st = String(typeof ovVal === "object" && ovVal ? ovVal.status : ovVal || "").trim().toLowerCase();
      if (st !== "resolved" && st !== "closed") continue;
      const kLow = ovKey.trim().toLowerCase();
      if (kLow === low || kLow.startsWith(low) || low.startsWith(kLow)) return true;
    }
    return false;
  };

  // Mescla snapshot real do coordenador (esteira-minima-state.json) para refletir open_prs e open_issues reais no 3D e no WIP
  const boardSnap = esteiraState?.board_snapshot && typeof esteiraState.board_snapshot === "object" ? esteiraState.board_snapshot : null;
  const openPrsRaw: any[] = Array.isArray(boardSnap?.open_prs) ? boardSnap.open_prs : [];
  const openIssuesRaw: any[] = Array.isArray(boardSnap?.open_issues) ? boardSnap.open_issues : [];
  const despachosMap: Record<string, any> = esteiraState?.despachos && typeof esteiraState.despachos === "object" ? esteiraState.despachos : {};
  const openPrIssueIds = new Set(
    openPrsRaw.map((p) => String(p?.issue_id || "").toLowerCase()).filter(Boolean)
  );
  const assignedIssueIds = new Set<string>(
    openIssuesRaw
      .filter((i) => i?.id && (i.assigned || Boolean(despachosMap[String(i.id)])))
      .map((i) => String(i.id).toLowerCase())
  );
  const isPromotedOutOfTriagem = (rawId: string): boolean => {
    const low = String(rawId || "").trim().toLowerCase();
    if (!low) return false;
    if (openPrIssueIds.has(low) || assignedIssueIds.has(low)) return true;
    for (const pid of openPrIssueIds) {
      if (pid.startsWith(low) || low.startsWith(pid)) return true;
    }
    for (const aid of assignedIssueIds) {
      if (aid.startsWith(low) || low.startsWith(aid)) return true;
    }
    return false;
  };

  const kanbanBacklog = cards
    .filter((c) => c.stage === "triagem")
    .map(toWorkItem)
    .filter((w) => !isLocallyResolvedOrClosed(w.id) && !isPromotedOutOfTriagem(w.id));
  const kanbanInProgress = cards
    .filter((c) => c.stage === "despachado" || c.stage === "execucao" || c.stage === "revisao")
    .map(toWorkItem)
    .filter((w) => !isLocallyResolvedOrClosed(w.id));
  const recent = cards.filter((c) => c.stage === "feito").slice(0, 20).map(toWorkItem);

  const seenIds = new Set<string>([...kanbanBacklog, ...kanbanInProgress].map((w) => w.id.toLowerCase()));
  const quarentenaMap =
    esteiraState?.quarentena && typeof esteiraState.quarentena === "object"
      ? (esteiraState.quarentena as Record<string, any>)
      : {};
  const ciMap: Record<string, any> =
    esteiraState?.ci && typeof esteiraState.ci === "object" ? (esteiraState.ci as Record<string, any>) : {};
  const timingsMap: Record<string, any> =
    esteiraState?.timings && typeof esteiraState.timings === "object" ? (esteiraState.timings as Record<string, any>) : {};
  const awaitingMergeMap: Record<string, any> =
    esteiraState?.awaiting_human_merge_notifications && typeof esteiraState.awaiting_human_merge_notifications === "object"
      ? (esteiraState.awaiting_human_merge_notifications as Record<string, any>)
      : {};
  const missingHumanGateMap: Record<string, any> =
    esteiraState?.missing_human_gate_notifications && typeof esteiraState.missing_human_gate_notifications === "object"
      ? (esteiraState.missing_human_gate_notifications as Record<string, any>)
      : {};
  const hasNotificationForPr = (map: Record<string, any>, pid: string, sha: string): boolean => {
    const pidLow = pid.toLowerCase();
    const shaLow = sha.toLowerCase();
    if (map[pid] || (sha && map[`${pid}:${sha}`])) return true;
    for (const k of Object.keys(map)) {
      const kLow = k.toLowerCase();
      if (kLow === pidLow || (shaLow && kLow === `${pidLow}:${shaLow}`) || kLow.startsWith(`${pidLow}:`)) {
        return true;
      }
    }
    return false;
  };
  const reviewerAgent =
    tenantAgents.find((a) => a.papel === "revisor_codigo" || a.papel === "qa") ||
    tenantAgents.find((a) => /qa|revis/i.test(a.name)) ||
    null;
  const defaultExecutorAgent =
    tenantAgents.find((a) => ["executor", "backend", "frontend", "infra"].includes(a.papel)) ||
    tenantAgents.find((a) => /dev|otto/i.test(a.name)) ||
    null;
  const agentByPubkey = new Map<string, TenantAgentSpec>();
  for (const ag of tenantAgents) {
    if (ag.pubkey) agentByPubkey.set(ag.pubkey.toLowerCase(), ag);
  }
  const openIssuesById = new Map<string, any>();
  for (const iss of openIssuesRaw) {
    if (iss?.id) openIssuesById.set(String(iss.id).toLowerCase(), iss);
  }

  // Usa o issue_id canônico quando o PR está vinculado a uma issue aberta, preservando identidade entre BUILD -> REVIEW -> MERGE -> SHIP para as animações 3D
  const prWorkItems: FactoryWorkItem[] = openPrsRaw
    .filter((p) => {
      if (!p?.id) return false;
      const canonicalId = (p.issue_id ? String(p.issue_id) : String(p.id)).toLowerCase();
      return !seenIds.has(String(p.id).toLowerCase()) && !seenIds.has(canonicalId);
    })
    .map((p) => {
      const pid = String(p.id);
      const canonicalId = p.issue_id ? String(p.issue_id) : pid;
      const linkedIssue = p.issue_id ? openIssuesById.get(String(p.issue_id).toLowerCase()) : null;
      const title = String(p.title || linkedIssue?.title || `PR ${pid.slice(0, 8)}`);
      const qEntry = quarentenaMap[pid];
      const isQuarantined = Boolean(p.quarentena || qEntry);
      const tipSha = String(p.commit || p.tip || "").toLowerCase();
      const ciEntry = tipSha ? ciMap[tipSha] : null;
      const ciOk = Boolean(ciEntry && String(ciEntry.status || "") === "ok");
      const timingEntry = timingsMap[pid] || timingsMap[pid.slice(0, 8)] || null;
      const humanGateRequired = Boolean(!isQuarantined && hasNotificationForPr(missingHumanGateMap, pid, tipSha));
      const awaitingHumanMerge = Boolean(!isQuarantined && hasNotificationForPr(awaitingMergeMap, pid, tipSha));
      const hasGateApproved = Boolean(
        !isQuarantined &&
          ((typeof timingEntry?.gate_at === "number" && timingEntry.gate_at > 0) || awaitingHumanMerge)
      );
      const ciWaiting = !isQuarantined && !hasGateApproved && !humanGateRequired && !ciOk;
      const readyToMerge = Boolean(!isQuarantined && (awaitingHumanMerge || (hasGateApproved && ciOk)));
      const qReason =
        typeof qEntry?.motivo === "string" && qEntry.motivo.trim()
          ? `Quarentena (COO): ${qEntry.motivo.trim().slice(0, 180)}`
          : isQuarantined
          ? "PR em quarentena no coordenador (requer ação do COO OrgFy Bento)"
          : humanGateRequired
          ? "Área protegida: requer GATE humano do Fundador para liberar merge"
          : awaitingHumanMerge
          ? "CI e revisão L-01 aprovados: pronto para aprovação final e merge"
          : ciWaiting
          ? "Aguardando CI"
          : null;
      const execPk = Array.isArray(linkedIssue?.executors) && linkedIssue.executors[0]
        ? String(linkedIssue.executors[0]).toLowerCase()
        : "";
      const execAg = (execPk ? agentByPubkey.get(execPk) : null) || defaultExecutorAgent;
      const revName = reviewerAgent?.name || "QA";
      const noteParts = [
        execAg ? `Executor: ${execAg.name}` : null,
        `Revisor: ${revName}`,
        humanGateRequired
          ? "GATE humano pendente (área protegida)"
          : readyToMerge
          ? "GATE aprovado · pronto para merge"
          : hasGateApproved
          ? "GATE aprovado · fila de merge"
          : ciWaiting
          ? "CI em execução"
          : p.branch
          ? `PR · ${p.branch}`
          : "PR aberto",
      ].filter(Boolean);
      return {
        id: canonicalId,
        title,
        workKey: `pr:${pid.slice(0, 12)}`,
        // Na governança OrgFy (board.json), falhas/quarentena da esteira vão para Problemas (COO Bento -> CEO Empresa -> Iris); apenas GATE humano em área protegida sobe para "Aguardando você" (Fundador)
        stage: isQuarantined ? "failed" : humanGateRequired ? "escalated" : "verifying",
        step: isQuarantined ? "quarantine" : humanGateRequired ? "human_gate" : hasGateApproved ? "merge" : ciWaiting ? "checks" : "review",
        type: /fix|bug|hotfix/i.test(title) ? "bug" : /doc|readme|prd/i.test(title) ? "docs" : "feature",
        attempts: 1,
        sessionId: reviewerAgent?.agentKey || null,
        activeSessionId: reviewerAgent?.agentKey || null,
        reason: qReason,
        note: noteParts.join(" · "),
        updatedAt: typeof p.created_at === "number" ? (p.created_at < 1e12 ? p.created_at * 1000 : p.created_at) : Date.now(),
        executorPubkeys: execPk ? [execPk] : execAg?.pubkey ? [execAg.pubkey.toLowerCase()] : [],
        prId: pid,
        commitSha: tipSha || undefined,
        humanGateRequired,
        readyToMerge,
      };
    });
  const issueBacklogItems: FactoryWorkItem[] = openIssuesRaw
    .filter((i) => i?.id && !i.assigned && !despachosMap[String(i.id)] && !seenIds.has(String(i.id).toLowerCase()))
    .map((i) => {
      const iid = String(i.id);
      const title = String(i.title || `Issue ${iid.slice(0, 8)}`);
      return {
        id: iid,
        title,
        workKey: `issue:${iid.slice(0, 12)}`,
        stage: "backlog",
        step: "intake",
        type: /fix|bug|hotfix/i.test(title) ? "bug" : /doc|readme|prd/i.test(title) ? "docs" : "feature",
        attempts: 0,
        sessionId: null,
        activeSessionId: null,
        reason: null,
        note: null,
        updatedAt: typeof i.created_at === "number" ? (i.created_at < 1e12 ? i.created_at * 1000 : i.created_at) : Date.now(),
      };
    });
  const STALL_THRESHOLD_MIN = 20;
  const nowMs = Date.now();
  // Ignora issues que já têm PR aberto em openPrsRaw (elas já foram promovidas para prWorkItems em revisão com o mesmo canonicalId)
  const issueActiveItems: FactoryWorkItem[] = openIssuesRaw
    .filter((i) => i?.id && (i.assigned || Boolean(despachosMap[String(i.id)])) && !seenIds.has(String(i.id).toLowerCase()) && !openPrIssueIds.has(String(i.id).toLowerCase()))
    .map((i) => {
      const iid = String(i.id);
      const title = String(i.title || `Issue ${iid.slice(0, 8)}`);
      const desp = despachosMap[iid];
      const rawTs = typeof i.despachado_em === "number" ? i.despachado_em : typeof desp?.despachado_em === "number" ? desp.despachado_em : typeof i.created_at === "number" ? i.created_at : 0;
      const updatedAt = rawTs > 0 ? (rawTs < 1e12 ? rawTs * 1000 : rawTs) : nowMs;
      const hasPr = Boolean(i.has_pr) || openPrIssueIds.has(iid.toLowerCase());
      const computedMin = Math.max(0, Math.floor((nowMs - updatedAt) / 60000));
      const stalledMinutes = typeof i.stalled_minutes === "number" ? i.stalled_minutes : computedMin;
      const stalled = typeof i.stalled === "boolean" ? i.stalled : (!hasPr && stalledMinutes >= STALL_THRESHOLD_MIN);
      const execPks: string[] = Array.isArray(i.executors)
        ? i.executors.map((x: any) => String(x || "").toLowerCase()).filter(Boolean)
        : desp?.dono_operacional
        ? [String(desp.dono_operacional).toLowerCase()]
        : [];
      const execAg = (execPks[0] ? agentByPubkey.get(execPks[0]) : null) || defaultExecutorAgent;
      const itemType: "bug" | "feature" | "docs" = /fix|bug|hotfix/i.test(title) ? "bug" : /doc|readme|prd/i.test(title) ? "docs" : "feature";
      // Issues recém-despachadas (< 3 min) aparecem em PREP antes de avançar para BUILD
      const inPrepPhase = !hasPr && !stalled && computedMin < 3;
      return {
        id: iid,
        title,
        workKey: `issue:${iid.slice(0, 12)}`,
        stage: "building",
        step: inPrepPhase ? (itemType === "bug" ? "reproduce" : "analyze") : "implement",
        type: itemType,
        attempts: 1,
        sessionId: execAg?.agentKey || null,
        activeSessionId: execAg?.agentKey || null,
        reason: stalled ? `Sem PR aberto há ${stalledMinutes}m` : null,
        note: stalled
          ? `${execAg ? `Executor: ${execAg.name} · ` : ""}Parada sem PR há ${stalledMinutes >= 60 ? `${Math.floor(stalledMinutes / 60)}h` : `${stalledMinutes}m`}`
          : execAg
          ? `Executor: ${execAg.name} · Em implementação`
          : "Issue atribuída no coordenador",
        updatedAt,
        stalled,
        stalledMinutes,
        executorPubkeys: execPks,
      };
    });

  const backlog = kanbanBacklog.length > 0 ? kanbanBacklog : issueBacklogItems;
  const inProgressSeen = new Set<string>();
  const inProgress: FactoryWorkItem[] = [];
  for (const w of [...kanbanInProgress, ...prWorkItems, ...issueActiveItems.slice(0, 12)]) {
    const k = w.id.toLowerCase();
    if (inProgressSeen.has(k)) continue;
    inProgressSeen.add(k);
    inProgress.push(w);
  }
  const wipLimit = Number(controle?.limits?.prsAbertos ?? 6);
  const realOpenPrs = openPrsRaw.length;
  const wipHolding = realOpenPrs >= wipLimit;
  const wipNote = wipHolding
    ? `WIP bloqueando novos despachos: ${realOpenPrs} PRs abertos (limite configurado: ${wipLimit})`
    : null;

  const kpis = kpiRes.kpis;
  const killSwitch = Boolean(controle?.killSwitch);
  const drainOn = Boolean(controle?.drain);
  const mode: AutonomyMode = VALID_MODES.has(String(controle?.mode)) ? controle!.mode : "software_factory";

  // Contagem real por empresa de merges de hoje, 7d, falhas e mediana de merge a partir de esteiraState
  const nowDate = new Date();
  const todayKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}-${String(nowDate.getDate()).padStart(2, "0")}`;
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const mergedMap: Record<string, any> =
    esteiraState?.merged && typeof esteiraState.merged === "object" ? (esteiraState.merged as Record<string, any>) : {};
  let stateMergedToday = 0;
  let stateMerged7d = 0;
  for (const entry of Object.values(mergedMap)) {
    if (!entry || typeof entry !== "object" || entry.exit !== 0) continue;
    const rawTs = Number(entry.finished_at ?? entry.merged_at ?? 0);
    if (!Number.isFinite(rawTs) || rawTs <= 0) continue;
    const tsMs = rawTs < 1e12 ? rawTs * 1000 : rawTs;
    if (tsMs >= sevenDaysAgoMs) stateMerged7d += 1;
    const d = new Date(tsMs);
    const dKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (dKey === todayKey) stateMergedToday += 1;
  }
  const mergeDurationsMs: number[] = [];
  for (const tEntry of Object.values(timingsMap)) {
    const durS = Number(tEntry?.merge_duration_seconds);
    if (Number.isFinite(durS) && durS > 0) mergeDurationsMs.push(Math.round(durS * 1000));
  }
  mergeDurationsMs.sort((a, b) => a - b);
  const medianMergeMs7d =
    mergeDurationsMs.length > 0 ? mergeDurationsMs[Math.floor(mergeDurationsMs.length / 2)] : null;

  const kpiMergedToday = Number((kpis as any)?.fluxo?.vazao_por_tenant?.[slug]?.hoje ?? (slug === "orgfy" ? (kpis as any)?.fluxo?.vazao_hoje : 0) ?? 0);
  const realMergesToday = Math.max(stateMergedToday, Number.isFinite(kpiMergedToday) ? kpiMergedToday : 0);
  const kpiMerged7d = Number(
    (kpis as any)?.fluxo?.vazao_por_tenant?.[slug]?.["7d"] ??
      (slug === "orgfy" ? ((kpis as any)?.fluxo?.merges_7d ?? (kpis as any)?.fluxo?.vazao_7d) : undefined) ??
      recent.length
  );
  const realMerged7d = Math.max(stateMerged7d, Number.isFinite(kpiMerged7d) ? kpiMerged7d : 0);
  const mergeFailuresCount =
    esteiraState?.merge_failures && typeof esteiraState.merge_failures === "object"
      ? Object.keys(esteiraState.merge_failures).length
      : 0;
  const realFailedToday = Object.keys(quarentenaMap).length + mergeFailuresCount;

  return {
    ...base,
    mode,
    killSwitch,
    drain: drainOn ? { since: Date.now(), inFlight: inProgress.length, total: inProgress.length, deadline: null } : null,
    loopState: killSwitch ? "stopped" : drainOn ? "draining" : inProgress.length > 0 || runningList.length > 0 ? "building" : "idle",
    pausedReason: controle?.pausedReason || null,
    limits: {
      maxConcurrentSessions: Number(controle?.limits?.agentes ?? 4),
      maxMergesPerDay: Number(controle?.limits?.mergesDia ?? 20),
      dailyBudget: { usd: Number(controle?.limits?.gastoDiaUsd ?? 50) },
      pauseAfterConsecutiveFailures: Number(controle?.limits?.falhasSeguidas ?? 3),
      autoMerge: Boolean(controle?.autoMerge ?? false),
      mergePolicy: controle?.mergePolicy === "fast" ? "fast" : "strict",
    },
    spendToday: {
      tokens: Number((kpis as any)?.economia?.tokens_hoje ?? 0),
      usd: Number((kpis as any)?.economia?.custo_hoje_usd ?? 0),
    },
    mergesToday: realMergesToday,
    stats: {
      mergedToday: realMergesToday,
      failedToday: realFailedToday,
      revertedToday: 0,
      medianMergeMs7d,
      merged7d: realMerged7d,
    },
    activeSessions: tenantAgents.filter((a) => a.running).length,
    wip: {
      openPrs: realOpenPrs,
      limit: wipLimit,
      holding: wipHolding,
      waitingOnProvider: 0,
      note: wipNote,
    },
    pullRequests: openPrsRaw,
    quarentenaCount: esteiraState?.quarentena && typeof esteiraState.quarentena === "object" ? Object.keys(esteiraState.quarentena).length : 0,
    backlog,
    inProgress,
    recent,
    viewRecent: recent,
    visionExists: Boolean(projectMd || boardJson || empresaJson),
    tenantManifest,
    alcadasPolitica: alcadasJson
      ? {
          modo: String(alcadasJson.modo || "observe"),
          materiasReservadas: Object.entries((alcadasJson.materias_reservadas || {}) as Record<string, any>).map(([id, m]) => ({
            id,
            nome: String(m?.nome || id),
            alcada: String(m?.alcada_minima || "fundador"),
            padroes: Array.isArray(m?.padroes) ? m.padroes.map(String) : [],
          })),
          regrasPath: Array.isArray(alcadasJson.regras_path)
            ? alcadasJson.regras_path.map((r: any) => ({
                padrao: String(r?.padrao || ""),
                alcada: String(r?.alcada_minima || "executor"),
                descricao: String(r?.descricao || ""),
              }))
            : [],
        }
      : null,
    orgfyVision: {
      projectMd: projectMd ? projectMd.slice(0, 2400) : null,
      agentsMd: agentsMd ? agentsMd.slice(0, 2400) : null,
      invariantes: Array.isArray(boardJson?.protocolo_governanca?.invariantes) ? boardJson.protocolo_governanca.invariantes : [],
      cadeiaComando: Array.isArray(boardJson?.protocolo_governanca?.cadeia_comando) ? boardJson.protocolo_governanca.cadeia_comando : [],
      fluxoEscalada: boardJson?.fluxo_escalada && typeof boardJson.fluxo_escalada === "object" ? boardJson.fluxo_escalada : {},
      regrasProbatorias: Object.entries((regrasJson?.regras || {}) as Record<string, any>).map(([id, r]) => ({
        id,
        descricao: String(r?.descricao || id),
        status: String(r?.status || "ATIVA"),
        cardsAvaliados: Number(r?.cards_avaliados || 0),
        janelaAlvo: Number(r?.janela_alvo || 10),
      })),
      canalBuzz: typeof empresaJson?.canal === "string" ? empresaJson.canal : null,
      papeis: empresaJson?.papeis && typeof empresaJson.papeis === "object" ? empresaJson.papeis : {},
    },
    lastTickAt: esteiraState?.ultimo_ciclo?.timestamp
      ? (Number(esteiraState.ultimo_ciclo.timestamp) < 1e12 ? Number(esteiraState.ultimo_ciclo.timestamp) * 1000 : Number(esteiraState.ultimo_ciclo.timestamp))
      : Date.now(),
    coordenador: !killSwitch && (slug === "board" || Boolean(esteiraState?.ultimo_ciclo?.timestamp)) ? "ativo" : "parado",
    kpis: kpis
      ? {
          disponivel: true,
          gerado_em: kpis.gerado_em || null,
          fluxo: kpis.fluxo || null,
          qualidade: kpis.qualidade || null,
          economia: kpis.economia || null,
          higiene: kpis.higiene || null,
        }
      : { disponivel: false },
    lessons: Array.isArray(lessonsJson?.lessons) ? lessonsJson.lessons.filter((l: any) => !l?.forgotten) : [],
    lastDigest: digestJson || null,
    painel: painelRes.painel,
    painelAusenteMotivo: painelRes.painelAusenteMotivo,
    ...(spotChecksJson ? { spotChecks: spotChecksJson } : {}),
    modelos,
    modelControlPlane,
    evalWinners: (() => {
      const seenW = new Set<string>();
      const out: Array<{ provider: string; model: string; score: string; scoreNum: number; latencyMs: number | null; costUsd: string | null }> = [];
      // Fonte única prioritária: modelControlPlane (respeitando Hard Gate + policyState != blocked + não-unsupported)
      if (modelControlPlane?.models?.length) {
        for (const cm of modelControlPlane.models) {
          if (!cm?.model || !cm.evalApproved || !cm.online || cm.policyState === "blocked" || isBlockedEvalModel(cm.model)) continue;
          const key = cm.model.toLowerCase();
          if (seenW.has(key)) continue;
          seenW.add(key);
          out.push({
            provider: cm.provider || "nexusmind_antigravity",
            model: cm.model,
            score: cm.toolCall10 || "10/10",
            scoreNum: Math.round(Number(cm.toolCallRate || 1) * 10),
            latencyMs: typeof cm.latencyMs === "number" ? cm.latencyMs : null,
            costUsd: typeof cm.cost10CardsUsd === "number" ? `$${cm.cost10CardsUsd.toFixed(4)}` : null,
          });
        }
        if (out.length > 0) return out;
      }
      for (const entry of evalMap.values()) {
        if (entry.abaixo || !entry.model || isBlockedEvalModel(entry.model)) continue;
        const key = entry.model.toLowerCase();
        if (seenW.has(key)) continue;
        seenW.add(key);
        out.push({
          provider: entry.provider || (entry.model.includes("/") || entry.model.includes(":free") ? "nexusmind_openai" : "nexusmind_antigravity"),
          model: entry.model,
          score: entry.score,
          scoreNum: entry.scoreNum,
          latencyMs: entry.latencyMs,
          costUsd: entry.costUsd,
        });
      }
      return out;
    })(),
    ciBySha: (() => {
      const rawCi = esteiraState?.ci;
      if (!rawCi || typeof rawCi !== "object") return {};
      const out: Record<string, { status: "ok" | "falha"; exitCode?: number; durationSeconds?: number; finishedAt?: number; log?: string }> = {};
      for (const [sha, entry] of Object.entries<any>(rawCi)) {
        if (!sha || !entry || typeof entry !== "object") continue;
        const st = String(entry.status || "").toLowerCase();
        if (st !== "ok" && st !== "falha") continue;
        out[sha.toLowerCase()] = {
          status: st,
          exitCode: typeof entry.exit_code === "number" ? entry.exit_code : undefined,
          durationSeconds: typeof entry.duration_seconds === "number" ? entry.duration_seconds : undefined,
          finishedAt: typeof entry.finished_at === "number" ? entry.finished_at : undefined,
          log: typeof entry.log === "string" ? entry.log : undefined,
        };
      }
      return out;
    })(),
    autonomia:
      esteiraState?.autonomia && typeof esteiraState.autonomia === "object"
        ? (esteiraState.autonomia as FactoryAutonomiaPayload)
        : null,
    cards_zumbi:
      esteiraState?.cards_zumbi !== undefined && esteiraState?.cards_zumbi !== null
        ? (esteiraState.cards_zumbi as FactoryCardsZumbiPayload)
        : null,
    indisponivel: [
      ...(!kpis ? ["kpis-esteira.json"] : []),
      ...(!digestJson ? ["lastDigest"] : []),
      ...(!esteiraState?.dark_factory ? ["scout"] : []),
    ],
  };
}

export async function fetchFactoryStatus(ctx: Context, tenant = "orgfy"): Promise<{
  ok: boolean;
  status: FactoryStatusPayload;
  error: string | null;
}> {
  const slug = (tenant || "orgfy").trim().toLowerCase() || "orgfy";
  const host = (ctx as any)?.host;

  // 1) Hidratação direta nativa via ctx.host.readFile (instantânea dentro do Buzz Desktop, sem overhead de spawn Python)
  if (typeof host?.readFile === "function") {
    try {
      const hydrated = await hydrateFactoryStatusFromFiles(ctx, slug);
      return { ok: true, status: hydrated, error: null };
    } catch {
      // Fallback para host.spawn abaixo se readFile falhar
    }
  }

  // 2) Fallback host.spawn quando readFile não está disponível
  try {
    if (host?.spawn) {
      const proc = await host.spawn("python", {
        args: [FABRICA_STATUS_SCRIPT_PATH, "--empresa", slug, "--json"],
      });
      let out = "";
      if (proc?.stdout && typeof proc.stdout.getReader === "function") {
        const reader = proc.stdout.getReader();
        const dec = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          out += typeof value === "string" ? value : dec.decode(value, { stream: true });
        }
      } else if (typeof proc?.stdout === "string") {
        out = proc.stdout;
      }
      if (proc?.exited) {
        await Promise.race([proc.exited, new Promise((r) => setTimeout(r, 6_000))]);
      }
      if (out.trim()) {
        const parsed = parseFactoryStatus(JSON.parse(out.trim()));
        return { ok: true, status: parsed, error: null };
      }
    }
  } catch (err: any) {
    return {
      ok: false,
      status: buildEmptyFactoryStatus(slug, err?.message || "Falha ao ler dados do tenant"),
      error: err?.message || String(err),
    };
  }

  try {
    const hydrated = await hydrateFactoryStatusFromFiles(ctx, slug);
    return { ok: true, status: hydrated, error: null };
  } catch (err: any) {
    return {
      ok: false,
      status: buildEmptyFactoryStatus(slug, err?.message || "Falha ao ler dados do tenant"),
      error: err?.message || String(err),
    };
  }
}

export interface WriteTenantControlOptions {
  /** Canal Buzz da empresa onde o Fundador publica `CONTROLE: <tenant> <campo>=<bool>` (kind 9). */
  channelId?: string | null;
  /** Esperas (ms) entre tentativas enquanto o relay ainda não propagou o evento. */
  retryDelaysMs?: number[];
}

const OWNER_CONTROL_FIELDS = ["killSwitch", "drain"] as const;
type OwnerControlField = (typeof OWNER_CONTROL_FIELDS)[number];
const CONTROL_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_HEX64_RE = /^[0-9a-f]{64}$/i;

export function buildOwnerControlContent(tenant: string, campo: OwnerControlField, valor: boolean): string {
  return `CONTROLE: ${tenant} ${campo}=${valor ? "true" : "false"}`;
}

async function publishOwnerControlMessage(
  ctx: Context,
  channelId: string,
  content: string
): Promise<{ ok: true; eventId: string } | { ok: false; error: string }> {
  const session = (ctx as any)?.relay?.snapshot?.()?.session;
  if (typeof session?.messages?.send !== "function") {
    return { ok: false, error: "Sessão do Buzz indisponível para publicar a mensagem CONTROLE no canal." };
  }
  try {
    const eventId = String((await session.messages.send(channelId, content, [])) || "").trim().toLowerCase();
    if (!CONTROL_HEX64_RE.test(eventId)) {
      return { ok: false, error: "O Buzz não devolveu o id do evento CONTROLE publicado no canal." };
    }
    return { ok: true, eventId };
  } catch (err: any) {
    return { ok: false, error: `Falha ao publicar CONTROLE no canal: ${err?.message || String(err)}` };
  }
}

const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

async function applyOwnerControlChanges(
  ctx: Context,
  slug: string,
  path: string,
  current: Record<string, any>,
  currentKnown: boolean,
  patch: Record<string, any>,
  next: Record<string, any>,
  opts: WriteTenantControlOptions
): Promise<{ handled: false } | { handled: true; result: { ok: boolean; path: string; control: Record<string, any>; error?: string } }> {
  const changed = OWNER_CONTROL_FIELDS.filter(
    (campo) => typeof patch[campo] === "boolean" && (!currentKnown || Boolean(current[campo]) !== patch[campo])
  );
  if (changed.length === 0) return { handled: false };

  const channelId = typeof opts.channelId === "string" ? opts.channelId.trim() : "";
  if (!CONTROL_UUID_RE.test(channelId)) {
    return {
      handled: true,
      result: {
        ok: false,
        path,
        control: current,
        error: `Canal da empresa ${slug} não vinculado: Kill Switch/Drain exigem mensagem do Fundador no canal (DEC-005).`,
      },
    };
  }
  const host = (ctx as any)?.host;
  const delays = Array.isArray(opts.retryDelaysMs) && opts.retryDelaysMs.length > 0 ? opts.retryDelaysMs : [0, 1500, 3000, 6000];
  // Cada campo tem seu próprio evento; o campo ainda não autorizado fica no valor anterior.
  let stepControl: Record<string, any> = { ...next };
  for (const campo of OWNER_CONTROL_FIELDS) stepControl[campo] = Boolean(current[campo]);
  for (const campo of changed) {
    const valor = Boolean(patch[campo]);
    const pub = await publishOwnerControlMessage(ctx, channelId, buildOwnerControlContent(slug, campo, valor));
    if (!pub.ok) return { handled: true, result: { ok: false, path, control: stepControl, error: pub.error } };
    stepControl = { ...stepControl, [campo]: valor };
    let lastError = "orgfy-controle-write não respondeu.";
    let applied = false;
    for (const delay of delays) {
      if (delay > 0) await sleepMs(delay);
      let parsed: any = null;
      try {
        const out = await host.runCommand(
          "orgfy-controle-write",
          JSON.stringify({ kind: "controle", tenant: slug, control: stepControl, owner_event_id: pub.eventId })
        );
        parsed = out ? JSON.parse(out) : null;
      } catch (err: any) {
        lastError = err?.message || String(err);
        continue;
      }
      if (parsed?.ok) {
        if (parsed.control && typeof parsed.control === "object") stepControl = { ...stepControl, ...parsed.control };
        applied = true;
        break;
      }
      lastError = parsed?.error || lastError;
      // Só o atraso de propagação no relay justifica nova tentativa; recusa de autoridade é definitiva.
      if (parsed?.status !== "nao_encontrado" && parsed?.status !== "indisponivel") break;
    }
    if (!applied) {
      return {
        handled: true,
        result: {
          ok: false,
          path,
          control: stepControl,
          error: `${lastError} (mensagem CONTROLE ${pub.eventId.slice(0, 12)} já está no canal; o coordenador aplica ao verificá-la).`,
        },
      };
    }
  }
  return { handled: true, result: { ok: true, path, control: stepControl } };
}

export async function writeTenantControl(
  ctx: Context,
  tenant: string,
  patch: {
    mode?: AutonomyMode;
    killSwitch?: boolean;
    drain?: boolean;
    autoMerge?: boolean;
    mergePolicy?: "fast" | "strict";
    pausedReason?: string | null;
    limits?: {
      gastoDiaUsd?: number;
      mergesDia?: number;
      agentes?: number;
      prsAbertos?: number;
      falhasSeguidas?: number;
    };
  },
  opts: WriteTenantControlOptions = {}
): Promise<{ ok: boolean; path: string; control: Record<string, any>; error?: string }> {
  const slug = (tenant || "orgfy").trim().toLowerCase() || "orgfy";
  const path = getControlePath(slug);
  const host = (ctx as any)?.host;
  let current: Record<string, any> = {
    tenant: slug,
    mode: "software_factory",
    killSwitch: false,
    drain: false,
    autoMerge: false,
    mergePolicy: "strict",
    limits: { gastoDiaUsd: 50, mergesDia: 20, agentes: 4, prsAbertos: 6, falhasSeguidas: 3 },
    pausedReason: null,
  };
  let currentKnown = false;
  try {
    if (host?.readFile) {
      const raw = await host.readFile(path);
      const txt = raw instanceof Uint8Array ? new TextDecoder().decode(raw) : String(raw || "");
      const parsed = JSON.parse(txt);
      if (parsed && typeof parsed === "object") {
        current = { ...current, ...parsed };
        currentKnown = true;
      }
    }
  } catch {
    // Arquivo ainda não existe
  }
  const mergedLimits = { ...(current.limits || {}), ...(patch.limits || {}) };
  const sanitizedLimits = {
    gastoDiaUsd: Math.max(0, Number.isFinite(Number(mergedLimits.gastoDiaUsd)) ? Number(mergedLimits.gastoDiaUsd) : 50),
    mergesDia: Math.max(0, Math.round(Number.isFinite(Number(mergedLimits.mergesDia)) ? Number(mergedLimits.mergesDia) : 20)),
    agentes: Math.max(1, Math.round(Number.isFinite(Number(mergedLimits.agentes)) ? Number(mergedLimits.agentes) : 4)),
    prsAbertos: Math.max(1, Math.round(Number.isFinite(Number(mergedLimits.prsAbertos)) ? Number(mergedLimits.prsAbertos) : 6)),
    falhasSeguidas: Math.max(1, Math.round(Number.isFinite(Number(mergedLimits.falhasSeguidas)) ? Number(mergedLimits.falhasSeguidas) : 3)),
  };
  const next = {
    ...current,
    ...patch,
    mergePolicy: (patch.mergePolicy || current.mergePolicy) === "fast" ? "fast" : "strict",
    limits: sanitizedLimits,
    tenant: slug,
    updatedAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(next, null, 2) + "\n";
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(`orgfy_controle_cache_${slug}`, serialized);
    }
  } catch {}
  try {
    if (typeof (ctx as any)?.artifactStorage?.set === "function") {
      await (ctx as any).artifactStorage.set(`orgfy:controle:${slug}`, next);
    }
  } catch {}

  // 1) Caminho oficial no Buzz Desktop: host.runCommand("orgfy-controle-write", stdin)
  if (typeof host?.runCommand === "function") {
    // SPEC-0029 DEC-005: killSwitch/drain só mudam com mensagem do Fundador no canal da empresa.
    const owner = await applyOwnerControlChanges(ctx, slug, path, current, currentKnown, patch, next, opts);
    if (owner.handled) return owner.result;
    try {
      const out = await host.runCommand(
        "orgfy-controle-write",
        JSON.stringify({ kind: "controle", tenant: slug, control: next })
      );
      if (out) {
        const parsed = JSON.parse(out);
        if (parsed?.ok) {
          return { ok: true, path: parsed.path || path, control: parsed.control || next };
        }
        return { ok: false, path, control: next, error: parsed?.error || "Falha em orgfy-controle-write" };
      }
      if (!host?.writeFile) {
        return {
          ok: false,
          path,
          control: next,
          error: "orgfy-controle-write retornou vazio no Buzz Desktop (reinstale/recarregue o plugin para aplicar o manifest.json).",
        };
      }
    } catch (err: any) {
      if (!host?.writeFile) {
        return { ok: false, path, control: next, error: err?.message || String(err) };
      }
    }
  }

  // 2) Caminho direto para testes unitários / hosts com writeFile
  if (typeof host?.writeFile === "function") {
    try {
      await host.writeFile(path, serialized);
      return { ok: true, path, control: next };
    } catch (err: any) {
      return { ok: false, path, control: next, error: err?.message || String(err) };
    }
  }

  return { ok: true, path, control: next };
}
