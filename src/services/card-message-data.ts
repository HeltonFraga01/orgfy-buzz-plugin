// T112 — Fusão com o Buzz, passo 1: card e status como dado no evento (messageData, schema orgfy.card.v1)
// Contrato Buzz v1.0.14:
// - src/features/relay/fold.ts:524-533 (única tag ["message-data", json], só preservada em edições pela mesma pubkey)
// - src/features/relay/contracts.ts:184-188 (ChannelMessage.messageData?: string, signerId ?? authorId)
// - src/features/conversation/contracts.ts:311-324 (MessageRenderer)

import type {
  FactoryItemStage,
  FactoryStatusPayload,
  FactoryWorkItem,
  SnapshotEtapa,
} from "../factory/factory-adapter";

export const ORGFY_CARD_SCHEMA = "orgfy.card.v1" as const;
export const ORGFY_CARD_MAX_BYTES = 8192;

export type OrgfyCardEstado =
  | "triagem"
  | "despachado"
  | "execucao"
  | "revisao"
  | "pronto_merge"
  | "feito"
  | "bloqueado"
  | "quarentena";

export type OrgfyCardCiStatus = "pendente" | "rodando" | "verde" | "vermelho" | "ausente";
export type OrgfyCardGateStatus = "pendente" | "aprovado" | "reprovado" | "aguardando_humano" | "na";

export interface OrgfyCardDono {
  nome?: string;
  pubkey?: string;
  papel?: string;
}

export interface OrgfyCardMessageDataV1 {
  schema: typeof ORGFY_CARD_SCHEMA;
  id: string;
  workKey?: string;
  titulo: string;
  estado: OrgfyCardEstado;
  tip?: string | null;
  pr_id?: string | null;
  ci?: OrgfyCardCiStatus;
  gate?: OrgfyCardGateStatus;
  dono?: OrgfyCardDono | string | null;
  motivo_bloqueio?: string | null;
  atualizado_em: number | string;
}

export interface ParsedOrgfyCardEvent {
  card: OrgfyCardMessageDataV1;
  messageId: string;
  channelId: string;
  signerId: string;
  updatedAtMs: number;
}

export interface RelayCardMergeResult {
  status: FactoryStatusPayload;
  source: "relay_message_data" | "hybrid" | "host_fallback";
  relayCardCount: number;
}

const VALID_ESTADOS = new Set<string>([
  "triagem",
  "despachado",
  "execucao",
  "revisao",
  "pronto_merge",
  "feito",
  "bloqueado",
  "quarentena",
]);

const VALID_CI = new Set<string>(["pendente", "rodando", "verde", "vermelho", "ausente"]);
const VALID_GATE = new Set<string>(["pendente", "aprovado", "reprovado", "aguardando_humano", "na"]);

function normalizeHex(raw: unknown): string {
  return String(raw || "").trim().toLowerCase();
}

export function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw > 1e12 ? Math.floor(raw) : Math.floor(raw * 1000);
  }
  if (typeof raw === "string" && raw.trim()) {
    const num = Number(raw.trim());
    if (Number.isFinite(num) && num > 0) {
      return num > 1e12 ? Math.floor(num) : Math.floor(num * 1000);
    }
    const parsed = Date.parse(raw.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function normalizeDono(raw: unknown): OrgfyCardDono | string | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    const clean = raw.trim();
    return clean || null;
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const nome = typeof obj.nome === "string" ? obj.nome.trim() : undefined;
    const pubkey = typeof obj.pubkey === "string" ? obj.pubkey.trim().toLowerCase() : undefined;
    const papel = typeof obj.papel === "string" ? obj.papel.trim() : undefined;
    if (!nome && !pubkey && !papel) return null;
    return { ...(nome ? { nome } : {}), ...(pubkey ? { pubkey } : {}), ...(papel ? { papel } : {}) };
  }
  return null;
}

/**
 * Faz parsing defensivo do JSON vindo de `message.messageData` (tag `["message-data", json]`).
 * Quando `allowedSigners` é fornecido e não-vazio, aplica verificação fail-closed do assinante
 * (`signerId ?? authorId`), garantindo que apenas a credencial da esteira possa publicar o estado.
 */
export function parseOrgfyCardMessageData(
  raw: unknown,
  opts?: { signerId?: string | null; allowedSigners?: readonly string[] }
): OrgfyCardMessageDataV1 | null {
  if (typeof raw !== "string" || !raw.trim() || raw.length > ORGFY_CARD_MAX_BYTES) {
    return null;
  }
  if (opts?.allowedSigners && opts.allowedSigners.length > 0) {
    const signer = normalizeHex(opts.signerId);
    const allowed = new Set(opts.allowedSigners.map(normalizeHex).filter(Boolean));
    if (!signer || !allowed.has(signer)) {
      return null;
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== ORGFY_CARD_SCHEMA) return null;

  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  const titulo = typeof obj.titulo === "string" ? obj.titulo.trim() : "";
  const estado = typeof obj.estado === "string" ? obj.estado.trim().toLowerCase() : "";
  if (!id || !titulo || !VALID_ESTADOS.has(estado)) return null;

  const updatedMs = parseTimestampMs(obj.atualizado_em);
  if (updatedMs === null) return null;

  const ciRaw = typeof obj.ci === "string" ? obj.ci.trim().toLowerCase() : undefined;
  const gateRaw = typeof obj.gate === "string" ? obj.gate.trim().toLowerCase() : undefined;

  return {
    schema: ORGFY_CARD_SCHEMA,
    id,
    ...(typeof obj.workKey === "string" && obj.workKey.trim() ? { workKey: obj.workKey.trim() } : {}),
    titulo,
    estado: estado as OrgfyCardEstado,
    tip: typeof obj.tip === "string" && obj.tip.trim() ? obj.tip.trim() : null,
    pr_id: typeof obj.pr_id === "string" && obj.pr_id.trim() ? obj.pr_id.trim() : null,
    ci: ciRaw && VALID_CI.has(ciRaw) ? (ciRaw as OrgfyCardCiStatus) : "ausente",
    gate: gateRaw && VALID_GATE.has(gateRaw) ? (gateRaw as OrgfyCardGateStatus) : "na",
    dono: normalizeDono(obj.dono),
    motivo_bloqueio:
      typeof obj.motivo_bloqueio === "string" && obj.motivo_bloqueio.trim()
        ? obj.motivo_bloqueio.trim()
        : null,
    atualizado_em: obj.atualizado_em as number | string,
  };
}

/**
 * Extrai e valida um card `orgfy.card.v1` a partir de um `ChannelMessage` do Buzz 1.0.14.
 */
export function extractOrgfyCardFromMessage(
  message: any,
  allowedSigners?: readonly string[]
): ParsedOrgfyCardEvent | null {
  if (!message || typeof message !== "object") return null;
  const signerId = normalizeHex(message.signerId ?? message.authorId ?? message.pubkey);
  const card = parseOrgfyCardMessageData(message.messageData, {
    signerId,
    allowedSigners,
  });
  if (!card) return null;
  const updatedAtMs =
    parseTimestampMs(card.atualizado_em) ??
    parseTimestampMs(message.createdAt ?? message.created_at) ??
    Date.now();
  return {
    card,
    messageId: String(message.id || ""),
    channelId: String(message.channelId || ""),
    signerId,
    updatedAtMs,
  };
}

/**
 * Varre as mensagens de um canal no `relaySession` e retorna o snapshot mais recente por `card.id`.
 */
export function collectCardsFromRelayMessageData(
  relaySession: any,
  channelId: string | null | undefined,
  allowedSigners?: readonly string[]
): Map<string, ParsedOrgfyCardEvent> {
  const byId = new Map<string, ParsedOrgfyCardEvent>();
  if (!relaySession || !channelId) return byId;
  let rows: any[] = [];
  try {
    rows =
      (typeof relaySession.channels?.window === "function"
        ? relaySession.channels.window(channelId)?.rows
        : null) ||
      (typeof relaySession.messages?.snapshot === "function"
        ? relaySession.messages.snapshot(channelId)?.messages
        : null) ||
      (typeof relaySession.messages?.list === "function"
        ? relaySession.messages.list(channelId)?.messages
        : null) ||
      [];
  } catch {
    rows = [];
  }
  for (const row of Array.isArray(rows) ? rows : []) {
    const parsed = extractOrgfyCardFromMessage(row, allowedSigners);
    if (!parsed) continue;
    const key = parsed.card.id.toLowerCase();
    const prev = byId.get(key);
    if (!prev || parsed.updatedAtMs >= prev.updatedAtMs) {
      byId.set(key, parsed);
    }
  }
  return byId;
}

function mapEstadoToStage(estado: OrgfyCardEstado, gate?: OrgfyCardGateStatus): FactoryItemStage {
  if (gate === "aguardando_humano") return "escalated";
  switch (estado) {
    case "triagem":
      return "backlog";
    case "despachado":
    case "execucao":
      return "building";
    case "revisao":
    case "pronto_merge":
      return "verifying";
    case "feito":
      return "merged";
    case "bloqueado":
    case "quarentena":
      return "failed";
  }
}

function mapEstadoToEtapa(estado: OrgfyCardEstado): SnapshotEtapa {
  switch (estado) {
    case "triagem":
      return "triagem";
    case "despachado":
      return "despacho";
    case "execucao":
      return "executando";
    case "revisao":
      return "revisao";
    case "pronto_merge":
      return "fila_merge";
    case "feito":
      return "integrado";
    case "bloqueado":
    case "quarentena":
      return "bloqueado";
  }
}

export function formatCardDonoLabel(dono: OrgfyCardDono | string | null | undefined): string {
  if (!dono) return "";
  if (typeof dono === "string") return dono;
  return dono.nome || (dono.pubkey ? `#${dono.pubkey.slice(0, 8)}` : "");
}

export function cardMessageDataToFactoryWorkItem(parsed: ParsedOrgfyCardEvent): FactoryWorkItem {
  const { card, updatedAtMs } = parsed;
  const donoNome = formatCardDonoLabel(card.dono);
  const donoPk =
    typeof card.dono === "object" && card.dono && card.dono.pubkey
      ? card.dono.pubkey.toLowerCase()
      : "";
  const noteParts: string[] = [];
  if (donoNome) noteParts.push(`Executor: ${donoNome}`);
  if (card.ci && card.ci !== "ausente") noteParts.push(`CI: ${card.ci}`);
  if (card.gate && card.gate !== "na") noteParts.push(`GATE: ${card.gate}`);
  if (card.tip) noteParts.push(`Tip: ${card.tip.slice(0, 8)}`);

  return {
    id: card.id,
    title: card.titulo,
    workKey: card.workKey || `card:${card.id.slice(0, 8)}`,
    stage: mapEstadoToStage(card.estado, card.gate),
    step: `${card.estado} · CI:${card.ci || "ausente"} · GATE:${card.gate || "na"}`,
    type: null,
    etapa: mapEstadoToEtapa(card.estado),
    motivoBloqueio: card.motivo_bloqueio || null,
    attempts: 0,
    sessionId: null,
    activeSessionId: null,
    reason: card.motivo_bloqueio || null,
    note: noteParts.length > 0 ? noteParts.join(" · ") : null,
    updatedAt: Math.floor(updatedAtMs / 1000),
    ...(donoPk ? { executorPubkeys: [donoPk] } : {}),
    ...(card.pr_id ? { prId: card.pr_id } : {}),
    ...(card.tip ? { commitSha: card.tip } : {}),
    humanGateRequired: card.gate === "aguardando_humano",
    readyToMerge: card.estado === "pronto_merge" || (card.gate === "aprovado" && card.ci === "verde"),
  };
}

/**
 * Prioriza os cards lidos de `messageData` no relay quando disponíveis, mantendo os itens vindos
 * dos comandos de host (`quadro.py`/`fabrica_status.py`) apenas como reserva para cards ainda sem evento.
 */
export function mergeFactoryStatusWithRelayMessageData(
  status: FactoryStatusPayload,
  relaySession: any,
  channelId: string | null | undefined,
  allowedSigners?: readonly string[]
): RelayCardMergeResult {
  const relayCards = collectCardsFromRelayMessageData(relaySession, channelId, allowedSigners);
  if (relayCards.size === 0) {
    return { status, source: "host_fallback", relayCardCount: 0 };
  }

  const hostAll: FactoryWorkItem[] = [
    ...(Array.isArray(status.backlog) ? status.backlog : []),
    ...(Array.isArray(status.inProgress) ? status.inProgress : []),
    ...(Array.isArray(status.recent) ? status.recent : []),
  ];
  const hostById = new Map<string, FactoryWorkItem>();
  for (const item of hostAll) {
    const key = String(item.id || "").toLowerCase();
    if (key && !hostById.has(key)) hostById.set(key, item);
  }

  const mergedById = new Map<string, FactoryWorkItem>();
  let hostOnlyCount = 0;

  for (const [key, hostItem] of hostById.entries()) {
    const relayParsed = relayCards.get(key);
    if (relayParsed) {
      const fromRelay = cardMessageDataToFactoryWorkItem(relayParsed);
      mergedById.set(key, {
        ...hostItem,
        ...fromRelay,
        type: hostItem.type ?? fromRelay.type,
        attempts: hostItem.attempts || fromRelay.attempts,
        executorPubkeys: fromRelay.executorPubkeys?.length
          ? fromRelay.executorPubkeys
          : hostItem.executorPubkeys,
      });
    } else {
      mergedById.set(key, hostItem);
      hostOnlyCount += 1;
    }
  }

  for (const [key, relayParsed] of relayCards.entries()) {
    if (mergedById.has(key)) continue;
    mergedById.set(key, cardMessageDataToFactoryWorkItem(relayParsed));
  }

  const backlog: FactoryWorkItem[] = [];
  const inProgress: FactoryWorkItem[] = [];
  const recent: FactoryWorkItem[] = [];

  for (const item of mergedById.values()) {
    if (item.stage === "backlog" || item.stage === "candidate") {
      backlog.push(item);
    } else if (item.stage === "merged" || item.stage === "reverted" || item.stage === "rejected") {
      recent.push(item);
    } else {
      inProgress.push(item);
    }
  }

  return {
    status: {
      ...status,
      backlog,
      inProgress,
      recent,
      viewRecent: recent,
    },
    source: hostOnlyCount === 0 ? "relay_message_data" : "hybrid",
    relayCardCount: relayCards.size,
  };
}
