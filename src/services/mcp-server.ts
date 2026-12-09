// ─────────────────────────────────────────────────────────────────────────────
// ORGFY MCP SERVER SERVICE (FASE 3: SERVIDOR MCP NATIVO VIA CTX.HOST.SERVEMCP)
// Servidor JSON-RPC 2.0 embutido para controle autônomo por agentes do Buzz
// ─────────────────────────────────────────────────────────────────────────────

import {
  executeDespachar,
  executeGate,
  executePorteiroSync,
  buildOrgfyStatus,
  fetchLiveKanbanSnapshot,
} from "./orgfy-bridge";
import {
  fetchGooseLoopRadar,
  filterGooseLoopRadar,
} from "./kpi-service";
import {
  stopAgentSession,
} from "./governance-engine";
import {
  createCanonicalCard,
} from "./card-creator";
import {
  triageCardWithDecisions,
  triageDiffWithDecisions,
  buildBuzzAttentionContract,
} from "./decision-router";

export interface McpServerStatus {
  active: boolean;
  port?: number;
  url?: string;
  error?: string;
  discoveryOk?: boolean;
  discoveryError?: string | null;
  toolCallsCount: number;
}

export interface McpDiscoveryWriteResult {
  ok: boolean;
  error: string | null;
}

export interface McpDiscoveryHeader {
  name: string;
  value: string;
}

export interface McpDiscoveryRecord {
  url: string;
  pid?: number;
  iniciado_em: string;
  headers: McpDiscoveryHeader[];
}

export const ORGFY_MCP_DISCOVERY_PATH = "~/.buzz/.scratch/orgfy-plugin-mcp.json";
export const ORGFY_MCP_DISCOVERY_COMMAND = "orgfy-mcp-descoberta-write";

let _lastMcpServerStatus: McpServerStatus = { active: false, toolCallsCount: 0 };
const _mcpStatusListeners = new Set<(status: McpServerStatus) => void>();

export function getLastMcpServerStatus(): McpServerStatus {
  return _lastMcpServerStatus;
}

export function subscribeMcpServerStatus(listener: (status: McpServerStatus) => void): () => void {
  _mcpStatusListeners.add(listener);
  return () => {
    _mcpStatusListeners.delete(listener);
  };
}

function publishMcpServerStatus(next: McpServerStatus, onStatusChange?: (status: McpServerStatus) => void) {
  _lastMcpServerStatus = next;
  for (const listener of _mcpStatusListeners) {
    try {
      listener(next);
    } catch (_err) {}
  }
  if (onStatusChange) {
    onStatusChange(next);
  }
}

/**
 * Normaliza headers de autenticação retornados por `ctx.host.serveMcp` (HostMcpServer.headers).
 * No Buzz Desktop, `serveMcp` gera um servidor loopback efêmero com headers de sessão/token
 * exigidos em cada requisição MCP Streamable HTTP; eles são salvos apenas com permissão `0600`
 * pelo comando de host `orgfy-mcp-descoberta-write` e removidos no encerramento do servidor.
 */
export function normalizeMcpHeaders(raw: unknown): McpDiscoveryHeader[] {
  const out: McpDiscoveryHeader[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === "object") {
        const name = String((item as any).name || "").trim();
        const value = String((item as any).value || "");
        if (name) out.push({ name, value });
      }
    }
  } else if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const name = String(k || "").trim();
      if (name) out.push({ name, value: String(v ?? "") });
    }
  }
  return out;
}

export async function persistMcpDiscovery(ctx: any, record: McpDiscoveryRecord): Promise<McpDiscoveryWriteResult> {
  const payload: Record<string, unknown> = {
    action: "write",
    url: record.url,
    iniciado_em: record.iniciado_em,
    headers: record.headers,
  };
  if (typeof record.pid === "number" && Number.isInteger(record.pid) && record.pid > 0) {
    payload.pid = record.pid;
  }
  if (typeof ctx?.host?.runCommand !== "function") {
    return {
      ok: false,
      error: `Falha ao publicar descoberta MCP: ctx.host.runCommand('${ORGFY_MCP_DISCOVERY_COMMAND}') indisponível neste host.`,
    };
  }
  try {
    const raw = await ctx.host.runCommand(ORGFY_MCP_DISCOVERY_COMMAND, JSON.stringify(payload));
    if (typeof raw === "string" && raw.trim()) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ok === false) {
        return {
          ok: false,
          error: `Falha ao publicar descoberta MCP via ${ORGFY_MCP_DISCOVERY_COMMAND}: ${parsed.error || parsed.message || "erro desconhecido"}`,
        };
      }
    }
    return { ok: true, error: null };
  } catch (err: any) {
    return {
      ok: false,
      error: `Falha ao publicar descoberta MCP via ${ORGFY_MCP_DISCOVERY_COMMAND}: ${err?.message || err}`,
    };
  }
}

export async function clearMcpDiscovery(ctx: any): Promise<McpDiscoveryWriteResult> {
  if (typeof ctx?.host?.runCommand !== "function") {
    return {
      ok: false,
      error: `Falha ao limpar descoberta MCP: ctx.host.runCommand('${ORGFY_MCP_DISCOVERY_COMMAND}') indisponível neste host.`,
    };
  }
  try {
    const raw = await ctx.host.runCommand(ORGFY_MCP_DISCOVERY_COMMAND, JSON.stringify({ action: "delete" }));
    if (typeof raw === "string" && raw.trim()) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ok === false) {
        return {
          ok: false,
          error: `Falha ao limpar descoberta MCP via ${ORGFY_MCP_DISCOVERY_COMMAND}: ${parsed.error || parsed.message || "erro desconhecido"}`,
        };
      }
    }
    return { ok: true, error: null };
  } catch (err: any) {
    return {
      ok: false,
      error: `Falha ao limpar descoberta MCP via ${ORGFY_MCP_DISCOVERY_COMMAND}: ${err?.message || err}`,
    };
  }
}

/**
 * Envia notificação nativa do sistema operacional (macOS / Web) com som e banner.
 */
export async function sendDesktopNotification(ctx: any, title: string, body: string) {
  // 1. Tenta API Web Notification
  if (typeof window !== "undefined" && "Notification" in window) {
    if (Notification.permission === "granted") {
      try {
        new Notification(title, { body });
      } catch (_e) {}
    } else if (Notification.permission !== "denied") {
      try {
        Notification.requestPermission().then((perm) => {
          if (perm === "granted") {
            try {
              new Notification(title, { body });
            } catch (_err) {}
          }
        });
      } catch (_e) {}
    }
  }

  // 2. Usa API nativa de notificações do Buzz (sem osascript irrestrito — Bloco D v17)
  if (ctx?.notifications?.notify) {
    try {
      await ctx.notifications.notify({ title: String(title || ""), body: String(body || "") });
    } catch (_err) {}
  }
}

/**
 * Inicia o Servidor MCP Nativo do OrgFy via `ctx.host.serveMcp`.
 */
export async function startOrgfyMcpServer(
  ctx: any,
  onStatusChange?: (status: McpServerStatus) => void
) {
  if (!ctx?.host?.serveMcp) {
    publishMcpServerStatus({ active: false, error: "ctx.host.serveMcp não suportado", discoveryOk: false, discoveryError: null, toolCallsCount: 0 }, onStatusChange);
    return null;
  }

  let toolCalls = 0;

  const mcpTools = [
    {
      name: "orgfy_status",
      description: "Retorna a telemetria ao vivo da esteira determinística OrgFy (FPY, CPI, cards por raia alinhados ao Kanban e regras probatórias, sem fallbacks hardcoded).",
      inputSchema: {
        type: "object",
        properties: {
          empresa: { type: "string", description: "Slug da empresa (orgfy, lumen-iptv, saas-tributario ou all)" },
        },
      },
    },
    {
      name: "orgfy_despachar",
      description: "Despacha deterministamente um card de tarefa para um executor com revisor independente (Regra L-01).",
      inputSchema: {
        type: "object",
        properties: {
          empresa: { type: "string", description: "Slug da empresa (padrão: orgfy)" },
          issue_id: { type: "string", description: "Identificador da Issue (ex: 5c569a9e)" },
          issueId: { type: "string", description: "Alias camelCase para issue_id" },
          executor: { type: "string", description: "Nome do agente executor (ex: OrgFy Atlas)" },
          revisor: { type: "string", description: "Nome do agente revisor (ex: OrgFy Bento)" },
        },
        required: ["issue_id", "executor", "revisor"],
      },
    },
    {
      name: "orgfy_gate",
      description: "Emite o veredito oficial de Gate Caixa-Preta (aceito ou recusado) para um Pull Request com checagem DSAP.",
      inputSchema: {
        type: "object",
        properties: {
          empresa: { type: "string", description: "Slug da empresa (padrão: orgfy)" },
          pr_id: { type: "string", description: "Identificador do PR (ex: 42)" },
          prId: { type: "string", description: "Alias camelCase para pr_id" },
          decisao: { type: "string", enum: ["aceito", "recusado"], description: "Decisão do Gate" },
          acao: { type: "string", enum: ["aceito", "recusado"], description: "Alias para decisao" },
          motivo: { type: "string", description: "Justificativa técnica detalhada no caso de recusa" },
          revisor: { type: "string", description: "Nome do revisor independente (padrão: QA Sentinel)" },
        },
        required: ["pr_id", "decisao"],
      },
    },
    {
      name: "orgfy_porteiro_sync",
      description: "Dispara uma rodada única do demônio Porteiro para reconciliar fila de PRs e issues.",
      inputSchema: {
        type: "object",
        properties: {
          empresa: { type: "string", description: "Slug da empresa (padrão: orgfy)" },
        },
      },
    },
    {
      name: "orgfy_kanban_read",
      description: "Lê a matriz Kanban real da esteira OrgFy v10 categorizada pelas 5 raias determinísticas (triagem, despachado, execucao, revisao, feito) sem fallback mockado.",
      inputSchema: {
        type: "object",
        properties: {
          stage: { type: "string", description: "Filtrar por raia: 'triagem', 'despachado', 'execucao', 'revisao', 'feito' ou 'all' (default: 'all')" },
          empresa: { type: "string", description: "Slug da empresa (default: 'orgfy')" },
        },
      },
    },
    {
      name: "orgfy_loop_radar",
      description: "Consulta o Radar de Loops & Sessões Zumbis do Goose em tempo real (mode=ro), identificando LOOP_SUSPEITO, STALLED_THINKING, SESSAO_DUPLICADA e EXPLORACAO_CLI_HELP com channel_id, thread_root, agent_pubkey, ultimo_shell e acao_sugerida.",
      inputSchema: {
        type: "object",
        properties: {
          apenas_ativos: { type: "boolean", description: "Se true (padrão), retorna apenas sessões ativas nos últimos 15 min; se false, inclui histórico de 3h" },
          agente: { type: "string", description: "Filtrar por nome do agente (ex: 'Atlas', 'Lia', 'Bento')" },
        },
      },
    },
    {
      name: "orgfy_session_stop",
      description: "Interrompe (Stop) ou reinicia um turno/sessão de agente em loop ou fazendo trabalho inútil via API nativa do Buzz Desktop (ctx.agents.session interrupt/new/compact), opcionalmente liberando o checkout lock.",
      inputSchema: {
        type: "object",
        properties: {
          agente: { type: "string", description: "Nome, key ou pubkey do agente (ex: 'OrgFy Teo', 'OrgFy Bento Arquiteto')" },
          agent_pubkey: { type: "string", description: "Pubkey 64-hex do agente (retornado por orgfy_loop_radar)" },
          channel_id: { type: "string", description: "UUID do canal (default: canal #OrgFy)" },
          thread_root: { type: "string", description: "Event ID 64-hex da thread (retornado por orgfy_loop_radar)" },
          action: { type: "string", enum: ["interrupt", "new", "compact"], description: "Ação de controle (default: 'interrupt' = Stop imediato)" },
          release_issue_id: { type: "string", description: "Opcional: issue_id cujo checkout lock deve ser liberado após parar" },
          reason: { type: "string", description: "Motivo técnico da interrupção" },
          relaunch: { type: "boolean", description: "Se true, relança o agente automaticamente com @menção e escopo fechado" },
          reset_session_before_relaunch: { type: "boolean", description: "Se true, limpa a sessão ('new') antes do relaunch" },
          relaunch_instruction: { type: "string", description: "Instrução objetiva do que corrigir/executar" },
          target_files: { type: "array", items: { type: "string" }, description: "1 a 3 arquivos-alvo exatos" },
          acceptance_command: { type: "string", description: "Comando de aceite L-22" },
          max_shells: { type: "number", description: "Teto de shells (default: 10)" },
        },
        required: ["agente"],
      },
    },
    {
      name: "orgfy_card_create",
      description: "Abertura schema-first de card OrgFy com triagem em cascata via Decisions API (risco, tier modelo, política Attention), congelamento L-22 SHA-256, contrato nativo Buzz Attention/Watch (interest_set + watch_add) e card-lint.sh opcional.",
      inputSchema: {
        type: "object",
        properties: {
          slug: { type: "string", description: "Slug único do card (ex: spec-0010-t001)" },
          id_tarefa: { type: "string", description: "ID formal da tarefa (ex: SPEC-0010 T001)" },
          titulo: { type: "string", description: "Título objetivo em verbo imperativo" },
          objetivo: { type: "string", description: "Descrição detalhada do objetivo" },
          contexto: { type: "string", description: "Contexto operacional do card" },
          autoridade: { type: "string", description: "Spec de origem ou diretiva DECIDIDO" },
          decisao: { type: "string", description: "Decisão executiva/técnica registrada" },
          tipo: { type: "string", enum: ["execucao", "revisao", "infraestrutura", "seguranca", "spec", "pesquisa"] },
          executor: { type: "string", description: "Perfil executor (L-01: diferente do revisor)" },
          revisor: { type: "string", description: "Perfil revisor independente (L-01)" },
          decisor: { type: "string", description: "Decisor executivo (default: OrgFy Iris)" },
          escrita_exclusiva: { type: "array", items: { type: "string" }, description: "Lista exata de arquivos/paths autorizados para escrita" },
          leitura: { type: "array", items: { type: "string" }, description: "Arquivos/paths autorizados para leitura" },
          passos: { type: "array", items: { type: "string" }, description: "Passos ordenados de execução" },
          fora_escopo: { type: "array", items: { type: "string" }, description: "Itens explicitamente fora de escopo" },
          decisoes_confirmadas: { type: "array", items: { type: "string" }, description: "Decisões já tomadas pelo decisor/Fundador (ex.: 'DEC-005: ...'); o executor não pergunta de novo" },
          fatos_verificados: { type: "array", items: { type: "string" }, description: "Fatos com âncora arquivo:linha ou comando, para o executor não redescobrir" },
          acoes_humanas: { type: "array", items: { type: "string" }, description: "Ações que o executor prepara e só um humano executa (GATE, revogar acesso, promover tag)" },
          feito_quando: { type: "string", description: "Critério objetivo de conclusão" },
          prova_positiva: { type: "string", description: "Comando e saída esperada positiva" },
          prova_negativa: { type: "string", description: "Comando e saída esperada negativa" },
          acceptance_command: { type: "string", description: "Comando executável de aceite L-22" },
          effort: { type: "number", description: "Escala Specsfy Effort 1..10 (1-2: Z2 hotfix; 3-6: Z3 exige spec.md + Gates; 7-10: Z4)" },
          spec_path: { type: "string", description: "Caminho real da spec pai (specs/<estado>/<NNNN>-<slug>/spec.md)" },
          ato: { type: "string", enum: ["ato_1", "ato_2", "ato_3"], description: "Ato Specsfy (ato_1, ato_2 ou ato_3)" },
          skills: { type: "string", description: "Skills Specsfy do Ato (auto-preenchidas se omitido)" },
          attention_policy: { type: "string", enum: ["timer_curto", "event_driven", "watchdog_longo"] },
          write_file: { type: "boolean", description: "Se true, grava em cards/<SLUG>.md" },
          run_lint: { type: "boolean", description: "Se true e write_file=true, valida com ./ferramentas/card-lint.sh" },
          empresa: { type: "string", description: "Slug da empresa (default: orgfy)" },
        },
        required: ["slug", "titulo", "autoridade", "decisao", "executor", "revisor", "escrita_exclusiva", "feito_quando", "acceptance_command"],
      },
    },
    {
      name: "orgfy_decision_triage",
      description: "Executa classificação rápida em batch via Buzz Decisions API (yes_no + score + choice) com fallback determinístico offline para triagem de card (mode='card') ou pre-flight de diff/entrega (mode='diff').",
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["card", "diff"], description: "Modo de triagem: 'card' ou 'diff'" },
          titulo: { type: "string" },
          objetivo: { type: "string" },
          tipo: { type: "string" },
          escrita_exclusiva: { type: "array", items: { type: "string" } },
          arquivos_alterados: { type: "array", items: { type: "string" } },
          acceptance_command: { type: "string" },
          resumo_entrega: { type: "string" },
          saida_aceite: { type: "string" },
          recusas_anteriores: { type: "number" },
        },
        required: ["mode"],
      },
    },
  ];

  const handler = async (message: any) => {
    if (!message || typeof message !== "object") return undefined;

    const { id, method, params } = message;

    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: {
            name: "orgfy-control-room-mcp",
            version: "1.1.0",
          },
        },
      };
    }

    if (method === "notifications/initialized") {
      return undefined;
    }

    if (method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: mcpTools },
      };
    }

    if (method === "tools/call") {
      toolCalls += 1;
      const { name, arguments: args } = params || {};

      try {
        if (name === "orgfy_status") {
          const statusResult = await buildOrgfyStatus(ctx, args?.empresa);
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(statusResult, null, 2),
                },
              ],
            },
          };
        }

        if (name === "orgfy_kanban_read") {
          const snapshot = await fetchLiveKanbanSnapshot(ctx, {
            stage: args?.stage,
            empresa: args?.empresa,
          });
          const summarized = snapshot.cards.map((c) => ({
            id: c.id,
            issueId: c.issueId,
            fullIssueId: c.fullIssueId,
            title: c.title,
            stage: c.stage,
            priority: c.priority,
            empresa: c.empresa,
            executor: c.executor,
            revisor: c.revisor ?? null,
            decisor: c.decisor ?? null,
            acceptanceCommand: c.acceptanceCommand ?? null,
            acceptanceHash: c.acceptanceHash ?? null,
            worktreePath: c.worktreePath ?? null,
            objetivo: c.objetivo ?? null,
            feitoQuando: c.feitoQuando ?? null,
            provaExigida: c.provaExigida ?? null,
            deepLink: `buzz://issue?id=${c.fullIssueId || c.issueId}&owner=${c.owner || "7fd58ab9885bcf7fb69f6e4e51a4009470ce5ecea48b3ed33398cfce6da86d20"}&d=${c.empresa || "orgfy"}`,
          }));
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      ok: snapshot.ok,
                      error: snapshot.error,
                      sources: snapshot.sources,
                      total: summarized.length,
                      cards: summarized,
                    },
                    null,
                    2
                  ),
                },
              ],
              isError: !snapshot.ok,
            },
          };
        }

        if (name === "orgfy_despachar") {
          const issueId = (args?.issue_id || args?.issueId || "").trim();
          const executor = (args?.executor || "").trim();
          const revisor = (args?.revisor || "").trim();
          if (!issueId || !executor || !revisor) {
            return {
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: "Erro: issue_id, executor e revisor são obrigatórios." }],
                isError: true,
              },
            };
          }
          const empresa = args?.empresa || "orgfy";

          const res = await executeDespachar(ctx, {
            empresa,
            issueId,
            executor,
            revisor,
          });

          await sendDesktopNotification(
            ctx,
            "OrgFy: Novo Despacho",
            `Card ${issueId} despachado para ${executor} (Revisor: ${revisor})`
          );

          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: res.output }],
              isError: res.code !== 0,
            },
          };
        }

        if (name === "orgfy_gate") {
          const prId = (args?.pr_id || args?.prId || "").trim();
          const acao = (args?.decisao || args?.acao || "").trim();
          if (!prId || (acao !== "aceito" && acao !== "recusado")) {
            return {
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: "Erro: pr_id e decisao ('aceito' | 'recusado') são obrigatórios." }],
                isError: true,
              },
            };
          }
          const empresa = args?.empresa || "orgfy";
          const revisor = args?.revisor || "QA Sentinel";
          const motivo = args?.motivo || "Decisão emitida via MCP Server";

          const res = await executeGate(ctx, {
            empresa,
            prId,
            acao: acao as "aceito" | "recusado",
            motivo,
            revisor,
          });

          await sendDesktopNotification(
            ctx,
            `OrgFy: Gate ${acao.toUpperCase()}`,
            `PR #${prId} ${acao === "aceito" ? "homologado e integrado na main" : "recusado para correções"}`
          );

          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: res.output }],
              isError: res.code !== 0,
            },
          };
        }

        if (name === "orgfy_porteiro_sync") {
          const res = await executePorteiroSync(ctx, { empresa: args?.empresa || "orgfy" });
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: res.output }],
              isError: res.code !== 0,
            },
          };
        }

        if (name === "orgfy_loop_radar") {
          const radar = await fetchGooseLoopRadar(ctx);
          const filtered = filterGooseLoopRadar(radar, {
            apenas_ativos: args?.apenas_ativos,
            agente: args?.agente,
          });
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(filtered, null, 2) }],
              isError: !radar.ok,
            },
          };
        }

        if (name === "orgfy_session_stop") {
          const agente = String(args?.agente || args?.agent_pubkey || "").trim();
          if (!agente) {
            return {
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: "Erro: 'agente' (ou 'agent_pubkey') é obrigatório para orgfy_session_stop." }],
                isError: true,
              },
            };
          }
          const res = await stopAgentSession(ctx, {
            agente,
            agent_pubkey: args?.agent_pubkey,
            channel_id: args?.channel_id,
            thread_root: args?.thread_root,
            action: args?.action,
            release_issue_id: args?.release_issue_id,
            reason: args?.reason,
            relaunch: Boolean(args?.relaunch),
            reset_session_before_relaunch: Boolean(args?.reset_session_before_relaunch),
            relaunch_instruction: args?.relaunch_instruction,
            target_files: Array.isArray(args?.target_files) ? args.target_files : undefined,
            acceptance_command: args?.acceptance_command,
            max_shells: typeof args?.max_shells === "number" ? args.max_shells : undefined,
          });
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
              isError: !res.ok,
            },
          };
        }

        if (name === "orgfy_card_create") {
          const res = await createCanonicalCard(ctx, args || {});
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
              isError: !res.ok,
            },
          };
        }

        if (name === "orgfy_decision_triage") {
          const mode = String(args?.mode || "card");
          const res =
            mode === "diff"
              ? await triageDiffWithDecisions(ctx, {
                  issue_id: args?.issue_id,
                  titulo: args?.titulo,
                  escrita_exclusiva: Array.isArray(args?.escrita_exclusiva) ? args.escrita_exclusiva : [],
                  arquivos_alterados: Array.isArray(args?.arquivos_alterados) ? args.arquivos_alterados : [],
                  resumo_entrega: args?.resumo_entrega,
                  saida_aceite: args?.saida_aceite,
                  recusas_anteriores: args?.recusas_anteriores,
                })
              : await triageCardWithDecisions(ctx, {
                  slug: args?.slug,
                  titulo: String(args?.titulo || ""),
                  objetivo: args?.objetivo,
                  tipo: args?.tipo,
                  escrita_exclusiva: Array.isArray(args?.escrita_exclusiva) ? args.escrita_exclusiva : [],
                  acceptance_command: args?.acceptance_command,
                  passos: Array.isArray(args?.passos) ? args.passos : [],
                });
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
              isError: !res.ok,
            },
          };
        }

        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Tool desconhecida: ${name}` },
        };
      } catch (err: any) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32603, message: err?.message || String(err) },
        };
      }
    }

    return undefined;
  };

  try {
    const server = await ctx.host.serveMcp(handler, { sharedSession: true });
    const realUrl = typeof server?.url === "string" && server.url.trim() ? server.url.trim() : "";
    const headers = normalizeMcpHeaders(server?.headers);
    const nodePid =
      typeof (globalThis as any).process?.pid === "number" && (globalThis as any).process.pid > 0
        ? (globalThis as any).process.pid
        : undefined;

    let discoveryOk = false;
    let discoveryError: string | null = null;
    if (realUrl) {
      const discRes = await persistMcpDiscovery(ctx, {
        url: realUrl,
        ...(nodePid ? { pid: nodePid } : {}),
        iniciado_em: new Date().toISOString(),
        headers,
      });
      discoveryOk = discRes.ok;
      discoveryError = discRes.error;
      if (!discRes.ok && discRes.error) {
        console.error("[ORGFY MCP]", discRes.error);
      }
    }

    let cleaned = false;
    const cleanupDiscovery = async () => {
      if (cleaned) return;
      cleaned = true;
      const clearRes = await clearMcpDiscovery(ctx);
      if (!clearRes.ok && clearRes.error) {
        console.error("[ORGFY MCP]", clearRes.error);
        publishMcpServerStatus(
          {
            active: false,
            url: realUrl || undefined,
            discoveryOk: false,
            discoveryError: clearRes.error,
            error: clearRes.error,
            toolCallsCount: toolCalls,
          },
          onStatusChange
        );
      }
    };

    if (server?.closed && typeof server.closed.then === "function") {
      server.closed.then(
        () => { void cleanupDiscovery(); },
        () => { void cleanupDiscovery(); }
      );
    }

    const originalClose = typeof server?.close === "function" ? server.close.bind(server) : null;
    const wrappedServer = server
      ? {
          ...server,
          discoveryOk,
          discoveryError,
          close: async () => {
            try {
              await cleanupDiscovery();
            } finally {
              if (originalClose) {
                await originalClose();
              }
            }
          },
        }
      : server;

    publishMcpServerStatus(
      {
        active: true,
        url: realUrl || undefined,
        discoveryOk,
        discoveryError,
        ...(discoveryError ? { error: discoveryError } : {}),
        toolCallsCount: toolCalls,
      },
      onStatusChange
    );
    return wrappedServer;
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error("[ORGFY MCP] Falha ao iniciar servidor MCP:", errMsg);
    publishMcpServerStatus(
      { active: false, error: errMsg, discoveryOk: false, discoveryError: errMsg, toolCallsCount: 0 },
      onStatusChange
    );
    return null;
  }
}
