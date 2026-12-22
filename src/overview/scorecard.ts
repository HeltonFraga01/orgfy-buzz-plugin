// FM11: Scorecard calculado do boletim de cada PR. Autor sem prova fica de fora da linha e entra na contagem "sem autor confirmado".
import type { PainelScorecardAgente } from "../factory/factory-adapter";
import type { Boletim, Boletins } from "./qualidade";

const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const numeros = (v: Array<number | null | undefined>) => v.filter((x): x is number => typeof x === "number");
const soma = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) : null);
const primeira = (l: Boletim[]) => { const s = l.filter((b) => b.caminho.de_primeira != null); return s.length ? (100 * s.filter((b) => b.caminho.de_primeira).length) / s.length : null; };
const agrupar = (l: Boletim[], chave: (b: Boletim) => string | null | undefined) => {
  const m = new Map<string, Boletim[]>();
  for (const b of l) { const k = chave(b); if (k) m.set(k, [...(m.get(k) || []), b]); }
  return [...m].sort((a, b) => b[1].length - a[1].length);
};

export interface ParVivo { construtor: string; revisor: string; prs: number; fpy: number | null; devolucoes: number | null }
export interface ScorecardVivo { agentes: PainelScorecardAgente[]; pares: ParVivo[]; total: number; semAutor: number; desde: number | null }

export function scorecardVivo(d: Boletins | null, repos: string[], dias: number, agoraMs: number): ScorecardVivo | null {
  if (!d) return null;
  const corte = agoraMs / 1000 - dias * 86400;
  const prs = Object.entries(d.prs).filter(([id, b]) => repos.includes(id.split("#")[0]) && b.mesclado_em && b.mesclado_em >= corte).map(([, b]) => b);
  const devolucoes = (l: Boletim[]) => soma(numeros(l.map((b) => b.caminho.devolucoes)));
  const construtores: PainelScorecardAgente[] = agrupar(prs, (b) => b.agente).map(([nome, l]) => ({
    nome, executor: { cards_entregues: l.length, fpy_pct: primeira(l), lead_time_despacho_pr_s: mediana(numeros(l.map((b) => b.caminho.lead_s))), retrabalho_rodadas: devolucoes(l) },
  }));
  const revisores: PainelScorecardAgente[] = agrupar(prs, (b) => b.revisao?.por).map(([nome, l]) => {
    const passou = l.filter((b) => b.depois.revertido != null);
    return { nome, revisor: { gates_emitidos: soma(numeros(l.map((b) => b.revisao?.vereditos))), tempo_ci_verde_gate_s: mediana(numeros(l.map((b) => b.revisao?.espera_s))), falso_positivo: null, falso_negativo: passou.length ? passou.filter((b) => b.depois.revertido).length : null } };
  });
  const pares = agrupar(prs, (b) => (b.agente && b.revisao?.por ? `${b.agente}\n${b.revisao.por}` : null)).map(([k, l]) => ({ construtor: k.split("\n")[0], revisor: k.split("\n")[1], prs: l.length, fpy: primeira(l), devolucoes: devolucoes(l) }));
  const datas = prs.map((b) => b.mesclado_em!);
  return { agentes: [...construtores, ...revisores], pares, total: prs.length, semAutor: prs.filter((b) => !b.agente).length, desde: datas.length ? Math.min(...datas) : null };
}

const semOrgfy = (s: string) => s.toLowerCase().replace(/^orgfy\s+/, "").trim();
/** Quem trabalhou e não está no plantel do app: trabalhadores da ponte e o revisor automático. */
export const foraDoApp = (s: ScorecardVivo | null, plantel: string[], papel: "executor" | "revisor"): PainelScorecardAgente[] =>
  (s?.agentes || []).filter((a) => a[papel] && !plantel.some((n) => semOrgfy(n) === semOrgfy(a.nome)));
