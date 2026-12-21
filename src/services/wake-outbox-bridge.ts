// Consumidor de wake_outbox — FM6-PLUGIN-WAKE-OUTBOX
// Lê os JSONs gravados por `despachante --acao buzz` em `wake_outbox/`,
// vincula o contexto do card (bindContextFn) quando o worktree existe,
// acorda o agente via wake(key, wake) de 2 args (sem `current`),
// preservando o sinal keepAwake, e remove o arquivo consumido.
// Falha fechada: erro de wake mantém o arquivo no outbox para retentativa.
// Sem imports de runtime: o sistema de arquivos é injetado (hermético em tmp_path).
import type { Context } from "@buzz/author";

export interface Wake {
  channel: string;
  root?: string;
  topLevel?: boolean;
  text: string;
  keepAwake?: boolean;
}

export interface OutboxFS {
  listar: (diretorio: string) => Promise<string[]>;
  ler: (caminho: string) => Promise<string>;
  remover: (caminho: string) => Promise<void>;
  mkdir: (diretorio: string, opts?: { recursive?: boolean }) => Promise<void>;
  renomear: (origem: string, destino: string) => Promise<void>;
}

export interface RegistroConsumido {
  arquivo: string;
  card_id?: string;
}

export interface RegistroInvalido extends RegistroConsumido {
  motivo: string;
}

export interface RegistroFalha extends RegistroConsumido {
  erro: string;
}

export interface ConsumirOpcoes {
  fs: OutboxFS;
  bindContextFn?: (cardId: string) => void | Promise<void>;
  wakeFn: (key: string, wake: Wake) => void | Promise<void>;
  /** Quando true, bindContextFn é invocado (worktree do card presente). */
  worktreePresente?: boolean;
}

export interface ConsumirResultado {
  ok: boolean;
  processados: number;
  consumidos: RegistroConsumido[];
  invalidos: RegistroInvalido[];
  falhas: RegistroFalha[];
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function mensagemDe(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}

const HEX64_RX = /^[0-9a-f]{64}$/i;

function extrairWake(src: unknown): Wake | null {
  if (!ehObjeto(src)) return null;
  const channel = String(src.channel ?? src.channel_id ?? "").trim();
  const root = String(src.root ?? src.root_id ?? "").trim();
  const text = String(src.text ?? src.texto ?? "");
  if (!channel) return null;
  let wake: Wake;
  if (src.topLevel === true && !HEX64_RX.test(root)) {
    wake = { channel, topLevel: true, text };
  } else if (root) {
    wake = { channel, root, text };
  } else {
    return null;
  }
  if (src.keepAwake !== undefined) wake.keepAwake = Boolean(src.keepAwake);
  return wake;
}

function resolverChaveAgenteWake(ctx: Context, chaveBruta: string): string {
  try {
    const snap = typeof (ctx.agents as any)?.snapshot === "function" ? (ctx.agents as any).snapshot() : null;
    const agentes: any[] = Array.isArray(snap?.agents) ? snap.agents : [];
    const alvo = chaveBruta.trim().toLowerCase();
    const encontrado = agentes.find(
      (a) =>
        String(a?.key || "").toLowerCase() === alvo ||
        String(a?.pubkey || "").toLowerCase() === alvo ||
        String(a?.name || "").trim().toLowerCase() === alvo
    );
    if (encontrado?.key) return String(encontrado.key);
  } catch {
    // Fallback para a chave original se snapshot indisponivel
  }
  return chaveBruta;
}

function validarPayload(cardId: string | undefined, payload: unknown): { chave: string; wake: Wake } | null {
  if (!cardId) return null;
  const args = Array.isArray((payload as { args?: unknown }).args) ? (payload as { args: unknown[] }).args : [];
  const chave = args[0];
  const wake = extrairWake(args[1]);
  if (typeof chave !== "string" || !chave || !wake) return null;
  return { chave, wake };
}

async function isolarArquivo(fs: OutboxFS, caminho: string, invalidosDir: string, nome: string): Promise<void> {
  await fs.mkdir(invalidosDir, { recursive: true });
  await fs.renomear(caminho, `${invalidosDir}/${nome}`);
}

/**
 * Consome todos os `*.json` do outbox de wake.
 * - inválido (JSON ruim, sem card_id, sem args[0] ou wake sem canal/raiz):
 *   isola em `outboxDir/invalidos/` e não chama wakeFn
 * - wakeFn com erro: mantém o arquivo no outbox e registra a falha
 * - sucesso: bindContextFn (quando worktreePresente), wake(key, wake) e deleta o arquivo
 */
export async function consumirOutboxWakes(
  outboxDir: string,
  opcoes: ConsumirOpcoes
): Promise<ConsumirResultado> {
  const resultado: ConsumirResultado = {
    ok: true,
    processados: 0,
    consumidos: [],
    invalidos: [],
    falhas: [],
  };
  const { fs: fsop, bindContextFn, wakeFn, worktreePresente = false } = opcoes;
  const invalidosDir = `${outboxDir}/invalidos`;

  let nomes: string[];
  try {
    nomes = await fsop.listar(outboxDir);
  } catch {
    return resultado;
  }

  for (const nome of nomes.filter((n) => n.endsWith(".json")).sort()) {
    const caminho = `${outboxDir}/${nome}`;
    resultado.processados++;

    let payload: unknown;
    try {
      payload = JSON.parse(await fsop.ler(caminho));
    } catch {
      await isolarArquivo(fsop, caminho, invalidosDir, nome);
      resultado.invalidos.push({ arquivo: nome, motivo: "json_invalido" });
      resultado.ok = false;
      continue;
    }

    const cardIdRaw = (payload as { card_id?: unknown }).card_id;
    const cardId = typeof cardIdRaw === "string" ? cardIdRaw : undefined;
    const valido = validarPayload(cardId, payload);
    if (!valido) {
      await isolarArquivo(fsop, caminho, invalidosDir, nome);
      const invalido: RegistroInvalido = { arquivo: nome, motivo: "sem_card_id_ou_args0_ou_wake_invalido" };
      if (cardId) invalido.card_id = cardId;
      resultado.invalidos.push(invalido);
      resultado.ok = false;
      continue;
    }
    const { chave, wake } = valido;

    if (worktreePresente && typeof bindContextFn === "function") {
      try {
        await bindContextFn(cardId!);
      } catch (err) {
        resultado.falhas.push({ arquivo: nome, card_id: cardId, erro: mensagemDe(err) });
        resultado.ok = false;
        continue;
      }
    }

    try {
      await wakeFn(chave, wake);
    } catch (err) {
      resultado.falhas.push({ arquivo: nome, card_id: cardId ?? undefined, erro: mensagemDe(err) });
      resultado.ok = false;
      continue;
    }

    await fsop.remover(caminho);
    resultado.consumidos.push({ arquivo: nome, card_id: cardId });
  }

  return resultado;
}

/**
 * Ponte do outbox de wake do host para `ctx.agents.wake`.
 * - Faz polling em `orgfy-wake-outbox` (listar -> ler -> remover) via
 *   `ctx.host.runCommand` (sem `node:fs` no renderer: `ctx.host.writeFile`
 *   e recusado pelo host).
 * - Para cada evento `.json` valido (`card_id`, `args: [chave, {channel, root, text}]`),
 *   acorda o agente via `wake(key, wake)` de 2 args e remove o arquivo consumido.
 * - Evento invalido (JSON ruim ou sem chave/wake): remove o arquivo (veneno)
 *   e avisa. `wake` com erro: mantem o arquivo no outbox para retentativa.
 * Retorna `{ stop() }` para desarmar o intervalo (chamado no `dispose` do plugin).
 */
export interface WakeOutboxBridgeOpts {
  /** Intervalo de polling em ms (default 2000). */
  intervalMs?: number;
}

export function startWakeOutboxBridge(ctx: Context, opts: WakeOutboxBridgeOpts = {}): { stop(): void } {
  // Falha fechada: se o host nao expor runCommand ou agentes (ex.: ctx de teste
  // do verify_plugin), nao inicia polling — apenas devolve um stop no-op.
  if (typeof ctx.host?.runCommand !== "function" || typeof ctx.agents?.wake !== "function") {
    return { stop: () => {} };
  }
  const intervalMs = Math.max(100, Number(opts.intervalMs ?? 2000));
  let running = true;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const ciclo = async (): Promise<void> => {
    if (!running) return;
    try {
      const listRaw = await ctx.host.runCommand("orgfy-wake-outbox", JSON.stringify({ action: "listar" }));
      const arquivos: string[] = listRaw
        ? (JSON.parse(listRaw) as { arquivos?: string[] }).arquivos ?? []
        : [];
      for (const nome of arquivos.filter((n) => n.endsWith(".json")).sort()) {
        await processarEventoWakeOutbox(ctx, nome);
      }
    } catch (err) {
      console.warn("[ORGFY] wake_outbox bridge tick falhou:", mensagemDe(err));
    } finally {
      if (running) timer = setTimeout(ciclo, intervalMs);
      (timer as any)?.unref?.();
    }
  };

  timer = setTimeout(ciclo, 0);
  (timer as any)?.unref?.();
  return {
    stop: () => {
      running = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}

async function processarEventoWakeOutbox(ctx: Context, nome: string): Promise<void> {
  const lerRaw = await ctx.host.runCommand("orgfy-wake-outbox", JSON.stringify({ action: "ler", caminho: nome }));
  if (!lerRaw) return;

  let conteudo = "";
  try {
    const cru = (JSON.parse(lerRaw) as { conteudo?: unknown }).conteudo;
    conteudo = typeof cru === "string" ? cru : "";
  } catch {
    await ctx.host.runCommand("orgfy-wake-outbox", JSON.stringify({ action: "remover", caminho: nome }));
    console.warn("[ORGFY] wake_outbox evento invalido (json) removido: " + nome);
    return;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(conteudo);
  } catch {
    await ctx.host.runCommand("orgfy-wake-outbox", JSON.stringify({ action: "remover", caminho: nome }));
    console.warn("[ORGFY] wake_outbox evento invalido (json) removido: " + nome);
    return;
  }

  const args = Array.isArray((payload as { args?: unknown }).args) ? (payload as { args: unknown[] }).args : [];
  const chave = typeof args[0] === "string" ? args[0] : undefined;
  const wake = extrairWake(args[1]);
  if (!chave || !wake) {
    await ctx.host.runCommand("orgfy-wake-outbox", JSON.stringify({ action: "remover", caminho: nome }));
    console.warn("[ORGFY] wake_outbox evento invalido (sem chave/wake) removido: " + nome);
    return;
  }

  try {
    const chaveResolvida = resolverChaveAgenteWake(ctx, chave);
    ctx.agents.wake(chaveResolvida, wake);
    await ctx.host.runCommand("orgfy-wake-outbox", JSON.stringify({ action: "remover", caminho: nome }));
  } catch (err) {
    console.warn("[ORGFY] wake falhou para " + nome + ": " + mensagemDe(err) + " — arquivo mantido para retentativa");
  }
}
