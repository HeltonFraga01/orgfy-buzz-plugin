// FM8-VISAO-GERAL-VIVA: dados do Forgejo lidos na hora pelo comando `orgfy-forgejo` e ligados aos blocos da Visão geral.
// O que a esteira antiga deixou parado não entra: sem dado vivo, o bloco diz que não tem dado.
import type { FactoryStatusPayload, FactoryWorkItem } from "../factory/factory-adapter";

export interface CheckVivo { nome: string; estado: string; texto: string; duracao_s: number | null; url: string; em: number | null }
export interface CiVivo { estado: string; checks: CheckVivo[] }
export interface PrVivo {
  repo: string; numero: number; titulo: string; ramo: string; sha: string; autor: string; url: string;
  criado: number | null; mesclado: number | null; mais?: number | null; menos?: number | null; arquivos?: number | null; rotulos: string[];
  ci?: CiVivo; conflito?: boolean; tentativas?: number;
  revisao?: { estado: string; vale: boolean; por: string; texto: string; em: number | null } | null;
}
export interface RodadaMain { sha: string; titulo: string; em: number | null; url: string; ci: CiVivo }
export interface RepoVivo { repo: string; main: { sha: string; ci: CiVivo; titulo?: string; url?: string; historico: RodadaMain[] }; abertos: PrVivo[]; mesclados: PrVivo[] }
export interface ForgejoVivo { lido_em: number; despachante: boolean; repos: RepoVivo[] }
export type AcaoForgejo = { acao: "liberar" | "guardar" | "refazer_ci"; repo: string; numero: number } | { acao: "corrigir"; repo: string; numero: number; agente: string };

export async function pedirAoForgejo(ctx: any, pedido: AcaoForgejo | { acao: "ler" }): Promise<any> {
  if (typeof ctx?.host?.runCommand !== "function") throw new Error("Este app não permite falar com o Forgejo");
  const r = JSON.parse(await ctx.host.runCommand("orgfy-forgejo", JSON.stringify(pedido)));
  if (!r?.ok) throw new Error(r?.erro || "O Forgejo não respondeu");
  return r;
}

export function reposDaEmpresa(tenant: string): string[] {
  if (tenant === "orgfy") return ["orgfy/orgfy", "orgfy/orgfy-buzz-plugin"];
  if (tenant === "lumen-iptv") return ["orgfy/lumen-iptv"];
  if (tenant === "board") return ["orgfy/orgfy", "orgfy/orgfy-buzz-plugin", "orgfy/lumen-iptv"];
  return [];
}

export const filtrarVivo = (v: ForgejoVivo | null, tenant: string): ForgejoVivo | null => (v ? { ...v, repos: v.repos.filter((r) => reposDaEmpresa(tenant).includes(r.repo)) } : null);

const falhou = (e?: string) => e === "failure" || e === "error";
export const nomeCurto = (repo: string) => repo.split("/").pop() || repo;
export function tituloLimpo(bruto: string): string {
  const t = String(bruto || "").trim();
  const r = t.replace(/^F[A-Z]?\d+[A-Z0-9-]*(?:\s+—\s+|:\s+)/, "").trim() || t;
  return r.charAt(0).toUpperCase() + r.slice(1);
}
export function duracao(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s) || s < 0) return "—";
  const t = Math.floor(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : m > 0 ? `${m}m ${String(t % 60).padStart(2, "0")}s` : `${t}s`;
}

export function estadoPr(pr: PrVivo): { rotulo: string; tom: "failed" | "waiting" | "running" | "done"; corrigir: boolean } {
  if (pr.conflito) return { rotulo: "conflito com a main", tom: "failed", corrigir: true };
  if (falhou(pr.ci?.estado)) return { rotulo: "CI vermelho", tom: "failed", corrigir: true };
  if (pr.revisao?.estado === "REQUEST_CHANGES" && pr.revisao.vale) return { rotulo: "mudança pedida", tom: "waiting", corrigir: true };
  if (pr.ci?.estado === "pending") return { rotulo: "CI rodando", tom: "running", corrigir: false };
  if (pr.revisao?.estado === "APPROVED" && pr.revisao.vale) return { rotulo: "aprovado, vai entrar", tom: "done", corrigir: false };
  return { rotulo: pr.ci?.estado === "success" ? "espera revisão" : "sem CI", tom: "running", corrigir: false };
}

const cardDoPr = (pr: PrVivo, stage: FactoryWorkItem["stage"], step: string, note: string): FactoryWorkItem =>
  ({ id: `${nomeCurto(pr.repo)}#${pr.numero}`, title: tituloLimpo(pr.titulo), workKey: `pr:${pr.repo}#${pr.numero}`, stage, step, type: "feature", attempts: Math.max(1, pr.tentativas || 1), sessionId: null, activeSessionId: null, reason: null, note, updatedAt: (pr.mesclado || pr.revisao?.em || pr.criado || 0) * 1000 }) as unknown as FactoryWorkItem;

/** Troca no status os blocos que vinham da esteira antiga pelos do Forgejo. O resto passa intacto. */
export function aplicarForgejo(status: FactoryStatusPayload, v: ForgejoVivo | null, agoraMs: number): FactoryStatusPayload {
  const painelVelho = status.painel && agoraMs - (Date.parse(String((status.painel as any).gerado_em || "")) || 0) > 3600_000;
  // Card do Forgejo tem id dono/repo#n; id em hexadecimal é sobra da esteira antiga.
  const inProgress = status.inProgress.filter((w) => /^[\w.-]+\/[\w.-]+#\d+$/.test(String(w.id)));
  const base = painelVelho ? { ...status, inProgress, painel: null, painelAusenteMotivo: "a esteira antiga parou de medir em 16/12; o Forgejo ainda não tem esse dado" } : { ...status, inProgress };
  if (!v || v.repos.length === 0) return { ...base, pullRequests: [], mergeChecks: [] };
  const abertos = v.repos.flatMap((r) => r.abertos);
  const mesclados = v.repos.flatMap((r) => r.mesclados).sort((a, b) => (b.mesclado || 0) - (a.mesclado || 0));
  const inicio = new Date(agoraMs).setHours(0, 0, 0, 0) / 1000;
  const hoje = mesclados.filter((p) => (p.mesclado || 0) >= inicio).length;
  const seguidas = Math.max(0, ...v.repos.map((r) => { const i = r.main.historico.findIndex((h) => !falhou(h.ci.estado)); return i < 0 ? r.main.historico.length : i; }));
  return {
    ...base,
    pullRequests: abertos,
    wip: { ...base.wip, openPrs: abertos.length },
    mergeChecks: abertos.map((pr) => ({
      itemId: `${nomeCurto(pr.repo)}#${pr.numero}`, prNumber: pr.numero, title: tituloLimpo(pr.titulo),
      reviewerProvider: pr.revisao?.por || "ainda sem revisão", reviewerNote: estadoPr(pr).rotulo,
      checks: [
        ...(pr.ci?.checks || []).map((c) => ({ label: `${c.nome.replace(/ \(.*\)$/, "")}${c.duracao_s != null ? ` ${duracao(c.duracao_s)}` : ""}`, state: c.estado === "success" ? "pass" : falhou(c.estado) ? "fail" : "pending" })),
        { label: "Revisão", state: !pr.revisao?.vale ? "pending" : pr.revisao.estado === "APPROVED" ? "pass" : "fail" },
        { label: "Sem conflito", state: pr.conflito ? "fail" : "pass" },
        ...(pr.mais != null ? [{ label: `+${pr.mais} −${pr.menos ?? 0}`, state: (pr.mais || 0) + (pr.menos || 0) > 800 ? "fail" : "pass" }] : []),
      ],
    })),
    recent: mesclados.slice(0, 12).map((pr) => cardDoPr(pr, "merged", "done", `Entrou na main de ${nomeCurto(pr.repo)}`)),
    mergesToday: hoje,
    stats: { ...base.stats, mergedToday: hoje, merged7d: mesclados.length },
    consecutiveFailures: seguidas,
    coordenador: v.despachante ? "ativo" : "parado",
    launchAgent: "xyz.orgfy.despachante",
    lastTickAt: v.lido_em * 1000,
  };
}
