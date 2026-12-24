// ─────────────────────────────────────────────────────────────────────────────
// KANBAN FORGEJO (FASE 5): o quadro do plugin lê primeiro o snapshot ao vivo do
// Forgejo em ~/.local/state/orgfy/estado/orgfy/kanban-forgejo.json
// (SnapshotEsteiraV1 com `prioridade` e `url` a mais em cada card, gravado pelo
// exportador ferramentas/kanban/exportar_quadro.py do repositório orgfy).
// Existindo e com menos de 10 min, e a UNICA fonte do quadro: nao mistura com a
// esteira antiga. Mais velho que isso: avisa "quadro sem atualizacao desde HH:MM".
// Ausente: comportamento de hoje. Clicar no card abre `url`.
// ─────────────────────────────────────────────────────────────────────────────
import { joinHome } from "../config";
import type { LiveCrewAgent } from "../factory/FactoryBoardAndFloor";
import type { PipelineCard } from "../types/orgfy";

/**
 * Cards de métricas derivados do snapshot do Forgejo.
 * Quando não há snapshot, todos os valores são "sem dados".
 */
export const CARTAO_SEM_DADOS = "sem dados";

export interface MetricaForgejoCard {
  label: string;
  valor: string | number;
  detalhe?: string;
  fonte: "forgejo" | "sem-dados";
}

export interface CartoesMetricasForgejo {
  mergesHoje: MetricaForgejoCard;
  precisamDeVoce: MetricaForgejoCard;
  prsParados2h: MetricaForgejoCard;
  falhas: MetricaForgejoCard;
  trabalhadoresPonte: MetricaForgejoCard;
  fpyReal: MetricaForgejoCard;
}

/**
 * Constrói os 6 cards de métricas a partir de um SnapshotEsteiraV1.
 * Se `snap` for nulo ou não tiver `kpis`/`agentes`, todos os cards mostram "sem dados".
 */
export function montarCartoesMetricasForgejo(
  snap: ForgejoSnapshot | null
): CartoesMetricasForgejo {
  if (!snap) {
    const semFonte = "sem-dados";
    const semValor = CARTAO_SEM_DADOS;
    return {
      mergesHoje: { label: "Merges hoje", valor: semValor, fonte: semFonte },
      precisamDeVoce: { label: "Precisam de você", valor: semValor, fonte: semFonte },
      prsParados2h: { label: "PRs parados > 2h", valor: semValor, fonte: semFonte },
      falhas: { label: "Falhas", valor: semValor, fonte: semFonte },
      trabalhadoresPonte: { label: "Trabalhadores da ponte", valor: semValor, fonte: semFonte },
      fpyReal: { label: "FPY real", valor: semValor, fonte: semFonte },
    };
  }

  const kpis = (snap.kpis && typeof snap.kpis === "object" ? snap.kpis : {}) as Record<string, unknown>;
  const ag = Array.isArray(snap.agentes) ? snap.agentes : [];

  const kpiCard = (label: string, raw: unknown): MetricaForgejoCard => {
    if (typeof raw === "number" && Number.isFinite(raw)) {
      return { label, valor: raw, fonte: "forgejo" };
    }
    return { label, valor: CARTAO_SEM_DADOS, fonte: "sem-dados" };
  };

  const trabalhadoresPonte: MetricaForgejoCard =
    ag.length > 0
      ? {
          label: "Trabalhadores da ponte",
          valor: `${ag.filter((a) => String(a.etapa_atual ?? "").trim().toLowerCase() !== "sumido").length}/${ag.length}`,
          fonte: "forgejo",
        }
      : { label: "Trabalhadores da ponte", valor: CARTAO_SEM_DADOS, fonte: "sem-dados" };

  return {
    mergesHoje: kpiCard("Merges hoje", kpis.merges_hoje),
    precisamDeVoce: kpiCard("Precisam de você", kpis.precisam_de_voce),
    prsParados2h: kpiCard("PRs parados > 2h", kpis.prs_parados_2h),
    falhas: kpiCard("Falhas", kpis.falhas),
    trabalhadoresPonte,
    fpyReal: kpiCard("FPY real", kpis.fpy_real_pct),
  };
}



export const KANBAN_FORGEJO_MAX_AGE_MS = 10 * 60 * 1000;

export interface ForgejoCard {
  id: string;
  titulo: string;
  tipo?: string | null;
  etapa?: string | null;
  etiquetas?: string[] | null;
  labels?: Array<string | { name?: string | null }> | null;
  rotulos?: string[] | null;
  prioridade?: string | null;
  url?: string | null;
  executor?: string | null;
  revisores?: string[] | null;
  dono_atual?: string | null;
  motivo_bloqueio?: string | null;
  ultimo_efeito_em?: number | string | null;
  sessoes?: unknown[];
}

export interface RevisaoEmCurso {
  repo: string;
  pr: number;
  commit?: string | null;
  agente: string;
  desde?: number | string | null;
}

export interface ForgejoAgent {
  nome: string;
  papel?: string | null;
  card_atual?: string | null;
  etapa_atual?: string | null;
  label_status?: string | null;
  sessao_contida?: boolean;
}

export interface ForgejoSnapshot {
  schema_version?: string | null;
  gerado_em?: number | string | null;
  cards: ForgejoCard[];
  /** Agentes da esteira (papel, card corrente e etapa). Origem: exportacao do quadro Forgejo. */
  agentes?: ForgejoAgent[] | null;
  [k: string]: unknown;
}

export interface ForgejoKanbanView {
  fonte: "ausente" | "forgejo";
  cards: PipelineCard[];
  /** Somente quando fonte === "forgejo" e o snapshot esta desatualizado. */
  aviso?: string;
  /** Somente quando fonte === "forgejo" e o snapshot nao tem gerado_em. */
  avisoSemGeradoEm?: boolean;
}

/** Caminho do snapshot ao vivo (resolvido na chamada para respeitar ORGFY_HOME do momento). */
export function getKanbanForgejoPath(): string {
  return `${joinHome(".local", "state", "orgfy", "estado", "orgfy")}/kanban-forgejo.json`;
}

export function getRevisoesEmCursoPath(): string {
  return `${joinHome(".local", "state", "orgfy", "estado", "orgfy")}/revisoes-em-curso.json`;
}

export function parseRevisoesEmCurso(raw: unknown): RevisaoEmCurso[] {
  const lista = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as any).revisoes) ? (raw as any).revisoes : [];
  return lista.filter(
    (r: any): r is RevisaoEmCurso =>
      Boolean(r && typeof r === "object" && typeof r.repo === "string" && r.repo && Number.isFinite(Number(r.pr)) && typeof r.agente === "string" && r.agente.trim()),
  ).map((r: any) => ({ repo: r.repo.trim(), pr: Number(r.pr), commit: r.commit ?? null, agente: r.agente.trim(), desde: r.desde ?? null }));
}

function paraMs(valor: number | string | null | undefined): number | null {
  if (valor == null) return null;
  const ms = typeof valor === "number" ? valor : Date.parse(String(valor));
  return Number.isFinite(ms) ? ms : null;
}

function hhmm(ms: number): string {
  return new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Mapeia etapas do SnapshotEsteiraV1 para raias do PipelineCard. */
function etapaParaStage(etapa: string | undefined): PipelineCard["stage"] {
  const e = String(etapa || "").trim().toLowerCase();
  if (e === "triagem" || e === "entrada") return "triagem";
  if (e === "despacho" || e === "bloqueado") return "despachado";
  if (e === "executando" || e === "devolvido") return "execucao";
  if (e === "entrega" || e === "ci_fila" || e === "revisao" || e === "fila_merge") return "revisao";
  if (e === "promocao" || e === "integrado" || e === "vigilancia") return "feito";
  return "triagem";
}

function paraPrioridade(prioridade: string | null | undefined): "P0" | "P1" | "P2" | "P3" {
  const p = String(prioridade || "").trim().toUpperCase();
  if (p === "P0" || p === "P1" || p === "P2" || p === "P3") return p;
  return "P1";
}

/** Extrai empresa do ID do card (ex.: "orgfy/lumen-iptv#123" -> "lumen-iptv"). */
function extrairEmpresaDoId(id: string): string {
  const match = String(id).match(/^([^/]+)\/([^#]+)#/);
  if (match) return match[2];
  return "orgfy";
}

function cardDoForgejo(c: ForgejoCard): PipelineCard | null {
  const id = String(c.id || "").trim();
  if (!id) return null;
  const ts = paraMs(c.ultimo_efeito_em);
  const card: PipelineCard & { url?: string; motivoBloqueio?: string } = {
    id,
    issueId: id,
    fullIssueId: id,
    title: String(c.titulo || `Card ${id}`),
    priority: paraPrioridade(c.prioridade),
    empresa: extrairEmpresaDoId(id),
    tier: "tier_1_exec_barato",
    executor: c.executor ? String(c.executor) : "A definir",
    revisor:
      c.revisores && Array.isArray(c.revisores) && c.revisores.length > 0
        ? String(c.revisores.join(", "))
        : "A definir",
    stage: etapaParaStage(c.etapa ?? undefined),
    createdAt: ts || undefined,
    updatedAt: ts || undefined,
  };
  if (c.url) card.url = String(c.url);
  if (c.motivo_bloqueio) card.motivoBloqueio = String(c.motivo_bloqueio);
  return card;
}

export async function fetchLiveKanbanForgejo(
  ctx: any,
  opts: { nowMs?: number } = {}
): Promise<ForgejoKanbanView> {
  const now = opts.nowMs ?? Date.now();
  let raw: any;
  try {
    raw = await ctx.host.readFile(getKanbanForgejoPath());
  } catch {
    return { fonte: "ausente", cards: [] };
  }
  let snap: ForgejoSnapshot;
  try {
    snap = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
  } catch {
    return { fonte: "ausente", cards: [] };
  }
  if (!snap || typeof snap !== "object" || !Array.isArray(snap.cards)) {
    return { fonte: "ausente", cards: [] };
  }

  const geradoEmMs = paraMs(snap.gerado_em);
  const desatualizado = geradoEmMs != null && now - geradoEmMs > KANBAN_FORGEJO_MAX_AGE_MS;
  const aviso = desatualizado && geradoEmMs != null ? `quadro sem atualizacao desde ${hhmm(geradoEmMs)}` : undefined;
  const avisoSemGeradoEm = geradoEmMs == null;

  const cards: PipelineCard[] = [];
  for (const c of snap.cards) {
    const card = cardDoForgejo(c);
    if (card) cards.push(card);
  }
  return { fonte: "forgejo", cards, ...(aviso ? { aviso } : {}), ...(avisoSemGeradoEm ? { avisoSemGeradoEm: true } : {}) };
}

/** Etapas que indicam um agente com trabalho corrente (nao 'sumido' nem 'ocioso'). */
function etapaIndicaAtiva(etapa: string | null | undefined): boolean {
  const e = String(etapa || "").trim().toLowerCase();
  return e !== "" && e !== "sumido" && e !== "ocioso" && e !== "desconhecida";
}

/** Resolve a etapa a ser exibida para o agente: etapa do card corrente, com fallback para etapa_atual. */
function etapaDoCard(
  cardPorId: Map<string, ForgejoCard>,
  cardAtual: string,
  etapaFallback: string | null | undefined,
): string {
  const card = cardPorId.get(cardAtual);
  if (card && typeof card.etapa === "string" && card.etapa.trim() !== "") {
    return card.etapa.trim();
  }
  return String(etapaFallback || "").trim() || "desconhecida";
}

/**
 * Transforma os `agentes` da ponte do snapshot Forgejo em `LiveCrewAgent`.
 *
 * O exportador real (`ferramentas/kanban/exportar_quadro.py`) emite
 * `papel: "executor"` para todos os trabalhadores da ponte; tambem aceitamos
 * `papel: "ponte"`. Agentes com `etapa_atual: "sumido"` ficam SEMPRE de fora
 * (mesmo que ainda guardem `card_atual` obsoleto), assim como agentes sem
 * `card_atual`. A etapa do card corrente e' preservada em `config.etapa` e
 * `running` reflete se a etapa e' ativa. Sem snapshot (ou sem `agentes`),
 * devolve lista vazia.
 */
export function buildLiveCrewPonte(snapshot: ForgejoSnapshot | null | undefined): LiveCrewAgent[] {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return [];
  const agentes = snapshot.agentes;
  if (!Array.isArray(agentes)) return [];
  const cards = Array.isArray(snapshot.cards) ? snapshot.cards : [];
  const cardPorId = new Map<string, ForgejoCard>();
  for (const c of cards) {
    if (c && typeof c === "object" && typeof c.id === "string") {
      cardPorId.set(String(c.id), c as ForgejoCard);
    }
  }
  const crew: LiveCrewAgent[] = [];
  for (const a of agentes) {
    if (!a || typeof a !== "object") continue;
    const papelRaw = String(a.papel || "").trim().toLowerCase();
    if (papelRaw !== "ponte" && papelRaw !== "executor") continue;
    const etapaAtualRaw = String(a.etapa_atual || "").trim().toLowerCase();
    if (etapaAtualRaw === "sumido") continue;
    const cardAtual = String(a.card_atual || "").trim();
    if (!cardAtual) continue;
    const etapa = etapaDoCard(cardPorId, cardAtual, a.etapa_atual);
    crew.push({
      key: String(a.nome || cardAtual),
      name: String(a.nome || "Agente Ponte"),
      model: "ponte",
      provider: "forgejo",
      running: etapaIndicaAtiva(etapa),
      config: { papel: "ponte", etapa, card: cardAtual },
    });
  }
  return crew;
}
