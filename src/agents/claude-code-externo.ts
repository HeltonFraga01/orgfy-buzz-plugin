// ───────────────────────────────────────────────────────────
// TIPO DE AGENTE HOSPEDADO: "Claude Code (externo)"
// O Claude Code roda fora do Buzz Desktop, no Mac do Fundador. A chave fica no
// Keychain do macOS (serviço buzz-orgfy-claude-code) e nunca entra no plugin.
// O Desktop cria o agente pela tela normal: `provision` devolve a pubkey,
// `activate` recebe a atestação do dono (NIP-OA) e a grava via comando de host
// `orgfy-claude-identidade`. Daí em diante o wrapper `buzz-claude` assina como
// o próprio Claude Code, com a atestação anexada.
// ───────────────────────────────────────────────────────────

export const CLAUDE_EXTERNO_TYPE_ID = "claude-code-externo";
const COMANDO = "orgfy-claude-identidade";

type Resposta = { ok?: boolean; erro?: string; pubkey?: string; [k: string]: unknown };

export async function chamarIdentidade(ctx: any, pedido: Record<string, unknown>): Promise<Resposta> {
  if (!ctx?.host?.runCommand) throw new Error("host.runCommand indisponível: identidade do Claude Code exige o Buzz Desktop.");
  const out = await ctx.host.runCommand(COMANDO, JSON.stringify(pedido));
  let parsed: Resposta | null = null;
  try {
    parsed = out ? (JSON.parse(out) as Resposta) : null;
  } catch {
    parsed = null;
  }
  if (!parsed) throw new Error(`${COMANDO} não respondeu JSON.`);
  if (!parsed.ok) throw new Error(parsed.erro || `${COMANDO} recusou: ${JSON.stringify(parsed).slice(0, 300)}`);
  return parsed;
}

export function buildClaudeExternoAgentType(ctx: any) {
  return {
    id: CLAUDE_EXTERNO_TYPE_ID,
    title: "Claude Code (externo)",
    description:
      "Sessão do Claude Code no Mac do Fundador. Fala no canal com a própria chave (Keychain) e a sua atestação; não roda dentro do Buzz.",
    defaults: () => ({ config: {} }),
    summary: () => "Claude Code · externo",
    remote: {
      async provision(_input: { name: string; community: string; signal: AbortSignal }) {
        const res = await chamarIdentidade(ctx, { acao: "pubkey" });
        const pubkey = String(res.pubkey || "");
        if (!/^[0-9a-f]{64}$/.test(pubkey)) throw new Error("pubkey do Claude Code inválida.");
        return { pubkey };
      },
      async activate(input: { pubkey: string; name: string; community: string; auth: readonly string[]; signal: AbortSignal }) {
        await chamarIdentidade(ctx, { acao: "ativar", pubkey: input.pubkey, name: input.name, auth: [...input.auth] });
      },
      async profile(input: { pubkey: string; community: string; name: string; picture?: string; signal: AbortSignal }) {
        await chamarIdentidade(ctx, { acao: "perfil", pubkey: input.pubkey, name: input.name, picture: input.picture || "" });
      },
      async remove(input: { pubkey: string; community: string; signal: AbortSignal }) {
        await chamarIdentidade(ctx, { acao: "remover", pubkey: input.pubkey });
      },
    },
  };
}

export function registerClaudeExternoAgentType(ctx: any): boolean {
  const agents = ctx?.agents;
  if (!agents?.register || typeof agents.register !== "function") return false;
  try {
    agents.register(buildClaudeExternoAgentType(ctx));
    return true;
  } catch (err) {
    console.warn("[ORGFY] Falha ao registrar tipo de agente Claude Code (externo):", err);
    return false;
  }
}
