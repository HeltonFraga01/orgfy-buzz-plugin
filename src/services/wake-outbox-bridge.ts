// Consumidor de wake_outbox — FM6-PLUGIN-WAKE-OUTBOX
// Lê os JSONs gravados por `despachante --acao buzz` em `wake_outbox/`,
// vincula o contexto do card (bindContextFn) quando o worktree existe,
// acorda o agente via wake(key, wake) de 2 args (sem `current`),
// preservando o sinal keepAwake, e remove o arquivo consumido.
// Falha fechada: erro de wake mantém o arquivo no outbox para retentativa.
// Sem imports de runtime: o sistema de arquivos é injetado (hermético em tmp_path).

export interface Wake {
  channel: string;
  root: string;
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

function extrairWake(src: unknown): Wake | null {
  if (!ehObjeto(src)) return null;
  const channel = String(src.channel ?? src.channel_id ?? "");
  const root = String(src.root ?? src.root_id ?? "");
  const text = String(src.text ?? src.texto ?? "");
  if (!channel || !root) return null;
  const wake: Wake = { channel, root, text };
  if (src.keepAwake !== undefined) wake.keepAwake = Boolean(src.keepAwake);
  return wake;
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
        resultado.falhas.push({ arquivo: nome, card_id: cardId ?? undefined, erro: mensagemDe(err) });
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
