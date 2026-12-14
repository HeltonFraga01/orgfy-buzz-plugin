import type { Context } from "@buzz/author";

export interface DailySeriesPoint {
  dia: string;
  merges: number;
  retrabalhos: number;
  conflitos: number;
}

export interface ModelUsageRow {
  modelo: string;
  grupo: string;
  requisicoes: number;
  custo_usd: number;
  tokens_totais: number;
  cache_hit_pct: number;
  latencia_media_ms: number;
}

export interface OrphanCardEntry {
  issue_id: string;
  titulo: string;
  estado: string;
}

export interface StagnatedEntry {
  chave: string;
  ciclos: number;
  nivel: number;
}

export interface ActiveKpiAlert {
  codigo: string;
  severidade: "info" | "warn" | "critical";
  mensagem: string;
  acao_sugerida: string;
}

export interface KpisEsteiraPayload {
  schema_version: string;
  gerado_em: string;
  janela_dias: number;
  fontes: {
    scratch_dir?: string;
    transicoes_linhas: number;
    nm_usage_itens: number;
    placar_arquivo: string | null;
    sentinela_entradas: number;
  };
  fluxo: {
    vazao_total_feito: number;
    vazao_7d: number;
    vazao_30d: number;
    fila_revisao_atual: number;
    revisao_espera_p50_min: number | null;
    revisao_espera_p90_min: number | null;
    lead_time_p50_min: number | null;
    lead_time_p90_min: number | null;
    taxa_conflito_pct: number;
    serie_diaria_14d: DailySeriesPoint[];
  };
  qualidade: {
    fpy_real_pct: number | null;
    cards_aceitos_primeira: number;
    cards_com_retrabalho: number;
    taxa_retrabalho_pct: number;
    total_loops_revisao_execucao: number;
    total_conflitos_integracao: number;
  };
  economia: {
    teto_diario_tokens: number;
    tokens_hoje: number;
    tokens_7d: number;
    tokens_30d: number;
    tokens_historico_acumulado?: number;
    uso_teto_diario_pct: number;
    status_orcamento: "OK" | "ALERTA_80" | "BLOQUEADO_100";
    cards_integrados_30d: number;
    tokens_por_card_integrado: number | null;
    cpi_real: number | null;
    custo_usd_total_amostra: number;
    cache_hit_ratio_pct: number;
    por_modelo: ModelUsageRow[];
  };
  higiene: {
    wip_total_ativo: number;
    wip_atribuido: number;
    orphan_wip_count: number;
    orphan_wip_pct: number;
    top_orfaos: OrphanCardEntry[];
    estagnados_nivel_3: number;
    estagnados_nivel_2: number;
    top_estagnados: StagnatedEntry[];
  };
  alertas_ativos: ActiveKpiAlert[];
}

export interface KpiHistoryPoint {
  ts: string;
  fpy_real_pct: number | null;
  fila_revisao_atual: number;
  orphan_wip_count: number;
  uso_teto_diario_pct: number;
  vazao_7d: number;
}

export interface KpiReadResult {
  disponivel: boolean;
  error: string | null;
  sourcePath: string;
  kpis: KpisEsteiraPayload | null;
  history: KpiHistoryPoint[];
}

import { ORGFY_REPO_ROOT, ORGFY_PLUGIN_ROOT, KPI_SNAPSHOT_PATH, KPI_SCRIPT_PATH, GOOSE_LOOP_RADAR_SCRIPT_PATH, GOOSE_LOOP_RADAR_SNAPSHOT_PATH } from "../config";
export { KPI_SNAPSHOT_PATH, KPI_SCRIPT_PATH, GOOSE_LOOP_RADAR_SCRIPT_PATH, GOOSE_LOOP_RADAR_SNAPSHOT_PATH };
const ARTIFACT_COLLECTION = "orgfy_kpi_history_v1";
const LOCAL_STORAGE_KEY = "orgfy_kpi_history_v1";
const MAX_HISTORY_POINTS = 60;

async function readHistory(ctx: Context): Promise<KpiHistoryPoint[]> {
  try {
    const store = (ctx as any).artifactStorage;
    if (store?.list) {
      const items = await store.list(ARTIFACT_COLLECTION);
      if (Array.isArray(items)) {
        return items
          .map((it: any) => it?.value ?? it)
          .filter((p: any) => p && typeof p.ts === "string")
          .slice(-MAX_HISTORY_POINTS);
      }
    }
  } catch {
    // Fallback silencioso para localStorage
  }

  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(-MAX_HISTORY_POINTS);
      }
    }
  } catch {
    // Ignore storage errors in headless tests
  }
  return [];
}

export async function recordKpiSnapshotHistory(
  ctx: Context,
  kpis: KpisEsteiraPayload
): Promise<KpiHistoryPoint[]> {
  const point: KpiHistoryPoint = {
    ts: kpis.gerado_em || new Date().toISOString(),
    fpy_real_pct: kpis.qualidade?.fpy_real_pct ?? null,
    fila_revisao_atual: kpis.fluxo?.fila_revisao_atual ?? 0,
    orphan_wip_count: kpis.higiene?.orphan_wip_count ?? 0,
    uso_teto_diario_pct: kpis.economia?.uso_teto_diario_pct ?? 0,
    vazao_7d: kpis.fluxo?.vazao_7d ?? 0,
  };

  try {
    const store = (ctx as any).artifactStorage;
    if (store?.put) {
      await store.put(ARTIFACT_COLLECTION, point.ts, point);
    }
  } catch {
    // Continua com localStorage fallback
  }

  const prev = await readHistory(ctx);
  const filtered = prev.filter((p) => p.ts !== point.ts);
  const next = [...filtered, point].slice(-MAX_HISTORY_POINTS);

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore
  }
  return next;
}

function decodeHostFile(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw instanceof Uint8Array) return new TextDecoder("utf-8").decode(raw);
  if (raw instanceof ArrayBuffer) return new TextDecoder("utf-8").decode(new Uint8Array(raw));
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.content === "string") return obj.content;
    if (typeof obj.text === "string") return obj.text;
    if (obj.bytes instanceof Uint8Array) return new TextDecoder("utf-8").decode(obj.bytes);
    if (ArrayBuffer.isView(raw)) {
      return new TextDecoder("utf-8").decode(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
    }
  }
  return String(raw ?? "");
}

export async function fetchKpisEsteira(ctx: Context): Promise<KpiReadResult> {
  const host = (ctx as any).host;
  const history = await readHistory(ctx);

  if (!host?.readFile) {
    return {
      disponivel: false,
      error: "API ctx.host.readFile indisponível neste ambiente.",
      sourcePath: KPI_SNAPSHOT_PATH,
      kpis: null,
      history,
    };
  }

  try {
    const raw = await host.readFile(KPI_SNAPSHOT_PATH);
    const text = decodeHostFile(raw);
    const parsed = JSON.parse(text) as KpisEsteiraPayload;
    if (!parsed || typeof parsed !== "object" || !parsed.fluxo || !parsed.economia) {
      return {
        disponivel: false,
        error: "Arquivo kpis-esteira.json inválido ou incompleto.",
        sourcePath: KPI_SNAPSHOT_PATH,
        kpis: null,
        history,
      };
    }
    const updatedHistory = await recordKpiSnapshotHistory(ctx, parsed);
    return {
      disponivel: true,
      error: null,
      sourcePath: KPI_SNAPSHOT_PATH,
      kpis: parsed,
      history: updatedHistory,
    };
  } catch (err: any) {
    return {
      disponivel: false,
      error: err?.message || "Não foi possível ler kpis-esteira.json.",
      sourcePath: KPI_SNAPSHOT_PATH,
      kpis: null,
      history,
    };
  }
}

export async function recalculateKpisNow(ctx: Context): Promise<{
  ok: boolean;
  output: string;
  result: KpiReadResult;
}> {
  const host = (ctx as any).host;
  let output = "";

  try {
    // Usa o processo/comando declarado com args fixos "orgfy-kpis" no manifest.json (sem python irrestrito)
    if (host?.exec) {
      const res = await host.exec("orgfy-kpis", ["--output", KPI_SNAPSHOT_PATH]);
      output = [res?.stdout, res?.stderr].filter(Boolean).join("\n").trim();
    } else if (host?.spawn) {
      const proc = await host.spawn("orgfy-kpis", {
        args: ["--output", KPI_SNAPSHOT_PATH],
        cwd: ORGFY_REPO_ROOT,
      });
      if (proc?.exited) {
        await proc.exited;
      }
      output = "Recálculo executado via subprocesso restrito (orgfy-kpis).";
    }
  } catch (err: any) {
    output = `Aviso ao executar script: ${err?.message || err}`;
  }

  const result = await fetchKpisEsteira(ctx);
  return {
    ok: result.disponivel,
    output,
    result,
  };
}


export interface GooseLoopSession {
  session_id: string;
  agente: string;
  nome: string;
  ativa?: boolean;
  channel_id?: string | null;
  thread_root?: string | null;
  agent_pubkey?: string | null;
  worktree?: string | null;
  gatilho_resumo?: string | null;
  item_fechado_evidencia?: string | null;
  compactions?: number;
  errors_5xx?: number;
  recent_provider_errors?: number;
  last_provider_error_ts?: number | null;
  last_provider_error_text?: string | null;
  last_msg_is_provider_error?: boolean;
  duracao_min: number;
  thread_lifetime_min?: number;
  ultima_atualizacao_min: number;
  msgs: number;
  shells: number;
  comandos_unicos_pct?: number;
  max_repeticao_recente?: number;
  erros_consecutivos?: number;
  help_calls: number;
  severidade: "ok" | "warn" | "critical";
  flags: string[];
  ultimo_shell: string;
  acao_sugerida?: string;
}

export interface GooseLoopRadarPayload {
  ok: boolean;
  error: string | null;
  gerado_em: string;
  resumo: {
    total_recentes: number;
    ativas_total?: number;
    criticos: number;
    criticos_ativos?: number;
    criticos_historico_3h?: number;
    avisos: number;
    avisos_ativos?: number;
    duplicadas: number;
    duplicadas_ativas?: number;
  };
  sessoes: GooseLoopSession[];
}

// Re-exported from ../config

export async function fetchGooseLoopRadar(ctx: Context): Promise<GooseLoopRadarPayload> {
  const host = (ctx as any).host;
  const empty: GooseLoopRadarPayload = {
    ok: false,
    error: "Leitura do radar Goose indisponível neste ambiente.",
    gerado_em: new Date().toISOString(),
    resumo: {
      total_recentes: 0,
      ativas_total: 0,
      criticos: 0,
      criticos_ativos: 0,
      criticos_historico_3h: 0,
      avisos: 0,
      avisos_ativos: 0,
      duplicadas: 0,
      duplicadas_ativas: 0,
    },
    sessoes: [],
  };

  // 1. Tenta atualizar o snapshot via processo restrito "orgfy-loop-radar" declarado no manifest.json
  try {
    if (host?.spawn) {
      // AUD-E-C6: o radar vive em scripts/ do plugin (não existe em ferramentas/esteira do orgfy).
      const proc = await host.spawn("orgfy-loop-radar", { args: [], cwd: ORGFY_PLUGIN_ROOT });
      if (proc?.exited) {
        await proc.exited;
      }
    } else if (host?.exec) {
      await host.exec("orgfy-loop-radar", []);
    }
  } catch {
    // Se falhar o spawn, segue para ler o último snapshot gravado em disco
  }

  // 2. Lê o JSON gravado em ~/.buzz/.scratch/goose-loop-radar.json via host.readFile
  try {
    if (host?.readFile) {
      const raw = await host.readFile(GOOSE_LOOP_RADAR_SNAPSHOT_PATH);
      const text = decodeHostFile(raw);
      const parsed = JSON.parse(text) as GooseLoopRadarPayload;
      if (parsed && typeof parsed === "object" && parsed.resumo) {
        return parsed;
      }
    }
    return empty;
  } catch (err: any) {
    return { ...empty, error: err?.message || "Snapshot goose-loop-radar.json ainda não gerado." };
  }
}

interface StoppedRadarRecord {
  sessionId?: string;
  agentKeyOrName: string;
  agentPubkey: string;
  channelId: string;
  threadRoot: string;
  stoppedAtMs: number;
}

const STOPPED_RADAR_TTL_MS = 15 * 60 * 1000; // 15 min (espelha janela ativa do radar)
const stoppedRadarRecords: StoppedRadarRecord[] = [];

export function resetStoppedSessionsForRadarForTests(): void {
  stoppedRadarRecords.length = 0;
}

export function recordStoppedSessionForRadar(input: {
  session_id?: string | null;
  agente?: string | null;
  agent_pubkey?: string | null;
  channel_id?: string | null;
  thread_root?: string | null;
  nowMs?: number;
}): void {
  const nowMs = input.nowMs ?? Date.now();
  // Purga expirados
  for (let i = stoppedRadarRecords.length - 1; i >= 0; i--) {
    if (nowMs - stoppedRadarRecords[i].stoppedAtMs > STOPPED_RADAR_TTL_MS) {
      stoppedRadarRecords.splice(i, 1);
    }
  }
  stoppedRadarRecords.push({
    sessionId: input.session_id ? String(input.session_id).trim() : undefined,
    agentKeyOrName: String(input.agente || "").trim().toLowerCase(),
    agentPubkey: String(input.agent_pubkey || "").trim().toLowerCase(),
    channelId: String(input.channel_id || "").trim(),
    threadRoot: String(input.thread_root || "").trim(),
    stoppedAtMs: nowMs,
  });
}

export function isSessionRecentlyStoppedForRadar(
  session: GooseLoopSession,
  nowMs: number = Date.now()
): boolean {
  const sessId = String(session.session_id || "").trim();
  const sessAgent = String(session.agente || "").trim().toLowerCase();
  const sessPubkey = String(session.agent_pubkey || "").trim().toLowerCase();
  const sessChannel = String(session.channel_id || "").trim();
  const sessRoot = String(session.thread_root || "").trim();
  const lastUpdateMs = nowMs - Math.max(0, Number(session.ultima_atualizacao_min || 0)) * 60_000;

  for (let i = stoppedRadarRecords.length - 1; i >= 0; i--) {
    const rec = stoppedRadarRecords[i];
    if (nowMs - rec.stoppedAtMs > STOPPED_RADAR_TTL_MS) {
      stoppedRadarRecords.splice(i, 1);
      continue;
    }
    if (rec.sessionId && sessId && rec.sessionId === sessId) {
      return true;
    }
    const agentMatch =
      (rec.agentPubkey && sessPubkey && rec.agentPubkey === sessPubkey) ||
      (rec.agentKeyOrName && sessAgent && rec.agentKeyOrName === sessAgent);
    if (!agentMatch) continue;
    const channelMatch = !rec.channelId || !sessChannel || rec.channelId === sessChannel;
    const rootMatch = !rec.threadRoot || !sessRoot || rec.threadRoot === sessRoot;
    if (!channelMatch || !rootMatch) continue;
    // Se ocorreu um NOVO erro de provedor depois do stop/failover, nunca suprime — o watchdog precisa reagir no próximo ciclo!
    const errTsMs = typeof session.last_provider_error_ts === "number" ? session.last_provider_error_ts * 1000 : 0;
    if (errTsMs > rec.stoppedAtMs + 2_000) {
      continue;
    }
    // Se a última atividade da sessão no Goose é anterior (ou até 15s após) ao stop, é o "cadáver" da sessão antiga já curada.
    // Qualquer trabalho novo depois disso volta a ser monitorado normalmente.
    if (lastUpdateMs <= rec.stoppedAtMs + 15_000) {
      return true;
    }
  }
  return false;
}

export function filterGooseLoopRadar(
  payload: GooseLoopRadarPayload,
  opts?: { apenas_ativos?: boolean; agente?: string; incluir_recem_curadas?: boolean }
) {
  const onlyActive = opts?.apenas_ativos !== false;
  const agentFilter = (opts?.agente || "").trim().toLowerCase();
  const includeHealed = Boolean(opts?.incluir_recem_curadas);
  const nowMs = Date.now();

  let filtered = payload.sessoes || [];
  let suprimidasRecemCuradas = 0;
  if (onlyActive) {
    filtered = filtered.filter((s) => (typeof s.ativa === "boolean" ? s.ativa : s.ultima_atualizacao_min <= 15));
    if (!includeHealed) {
      const before = filtered.length;
      filtered = filtered.filter((s) => !isSessionRecentlyStoppedForRadar(s, nowMs));
      suprimidasRecemCuradas = before - filtered.length;
    }
  }
  if (agentFilter) {
    filtered = filtered.filter(
      (s) =>
        s.agente.toLowerCase().includes(agentFilter) ||
        s.nome.toLowerCase().includes(agentFilter)
    );
  }

  return {
    ok: payload.ok,
    error: payload.error,
    gerado_em: payload.gerado_em,
    filtro_aplicado: { apenas_ativos: onlyActive, agente: agentFilter || null },
    resumo: payload.resumo,
    suprimidas_auto_cura_recente: suprimidasRecemCuradas,
    total_exibidas: filtered.length,
    sessoes: filtered,
    protocolo_resolucao: [
      "ITEM_JA_FECHADO (critico): A sessão está trabalhando em issue/PR/branch já integrada na main ou fechada. INTERROMPA IMEDIATAMENTE com orgfy_session_stop({ agente, agent_pubkey, channel_id, thread_root, action: 'interrupt' }).",
      "CONTEXTO_COMPACTADO / TURNO_EXCESSIVO / COLISAO_WORKTREE (critico): Estouro de janela de contexto, turno contínuo >=35m/>=35 shells ou 2+ sessões do mesmo agente na mesma worktree. Inspecione gatilho_resumo e ultimo_shell e INTERROMPA com orgfy_session_stop(action='interrupt').",
      "COMANDO_REPETIDO / ERRO_REPETIDO / STALLED_THINKING / TEMPESTADE_5XX: Loop real ou tempestade 502/503 confirmada — interromper com orgfy_session_stop(action='interrupt') e liberar lock se necessário.",
      "ANTI-LOOP DE MENÇÃO: Se usou retrigger:true ou relaunch:true, a ferramenta já acordou o agente na thread exata para continuar de onde parou — NÃO mencione @Agente novamente no resumo de encerramento 'AUTO-CURA | ...'.",
    ],
  };
}
