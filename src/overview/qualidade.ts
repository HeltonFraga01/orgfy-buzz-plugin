// FM11: boletim de qualidade por PR. Lê boletins.json, gravado por ferramentas/qualidade/boletim.py (repositório orgfy).
// O que não foi medido é null e aparece como "não medido", nunca como zero.
import { joinHome } from "../config";
import { decodePlacarBytes } from "../factory/FactoryLiquidPlacar";

export interface Boletim {
  sha: string; medido_em: number; mesclado_em: number | null; agente: string | null; modelo: string | null;
  caminho: { de_primeira: boolean | null; devolucoes: number | null; ci_vermelhos: number | null; lead_s: number | null };
  prova: { mexe_em_codigo: boolean | null; tem_teste: boolean | null; testes_novos: number | null; negativa: "passou" | "falhou" | null };
  codigo: { linhas: number | null; complexidade: number | null; comentarios: number | null };
  depois: { revertido: boolean | null };
}
export interface Boletins { schema: number; gerado_em: number; prs: Record<string, Boletim> }

export async function lerBoletins(ctx: any): Promise<Boletins | null> {
  if (typeof ctx?.host?.readFile !== "function") return null;
  try {
    const d = JSON.parse(decodePlacarBytes(await ctx.host.readFile(joinHome(".local", "state", "orgfy", "estado", "orgfy", "boletins.json"))) || "null");
    return d?.schema === 1 && d.prs && typeof d.prs === "object" ? (d as Boletins) : null;
  } catch {
    return null;
  }
}

export type NotaTom = "done" | "waiting" | "failed" | "nada";
export interface NotaParte { id: "prova" | "codigo" | "caminho" | "depois"; nome: string; tom: NotaTom; texto: string }
const sinal = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Quatro partes, sem nota única: a soma esconderia o que precisa melhorar. */
export function partesDoBoletim(b: Boletim | undefined): NotaParte[] {
  const p = b?.prova, c = b?.codigo, k = b?.caminho, d = b?.depois;
  const prova: [NotaTom, string] = !p ? ["nada", "não medido"]
    : p.negativa === "falhou" ? ["failed", "o teste passa mesmo sem a mudança"]
    : p.mexe_em_codigo === false ? ["done", "não mexe em código"]
    : p.tem_teste === false ? ["failed", "mexe em código sem teste"]
    : p.negativa === "passou" ? ["done", "o teste cai sem a mudança"]
    : p.tem_teste ? ["waiting", `tem teste${p.testes_novos ? `, ${p.testes_novos} ${p.testes_novos === 1 ? "novo" : "novos"}` : ""}; falta provar que ele cai sem a mudança`] : ["nada", "não medido"];
  const codigo: [NotaTom, string] = c?.complexidade == null ? ["nada", "complexidade não medida"]
    : [c.complexidade <= 0 ? "done" : c.complexidade <= 10 ? "waiting" : "failed", `complexidade ${sinal(c.complexidade)}${c.linhas == null ? "" : `, linhas ${sinal(c.linhas)}`}`];
  const caminho: [NotaTom, string] = k?.de_primeira == null ? ["nada", "não medido"]
    : k.de_primeira ? ["done", "passou de primeira"]
    : [(k.devolucoes || 0) >= 3 ? "failed" : "waiting", [`${k.devolucoes || 0} ${k.devolucoes === 1 ? "devolução" : "devoluções"}`, k.ci_vermelhos ? `CI vermelho em ${k.ci_vermelhos}` : ""].filter(Boolean).join(", ")];
  const depois: [NotaTom, string] = d?.revertido == null || !b?.mesclado_em ? ["nada", "ainda não dá para saber"] : d.revertido ? ["failed", "foi desfeito"] : ["done", "segue na main"];
  return [["prova", "Prova", prova], ["codigo", "Código", codigo], ["caminho", "Caminho", caminho], ["depois", "Depois", depois]].map(([id, nome, [tom, texto]]: any) => ({ id, nome, tom, texto }));
}

export interface Indicador { id: string; nome: string; valor: number | null; unidade: string; amostra: number; mudou: number | null; melhorSe: "sobe" | "desce"; serie: Array<{ dia: string; valor: number | null; n: number }>; ajuda: string }
const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const pct = (v: Array<boolean | null | undefined>) => { const s = v.filter((x) => x != null); return s.length ? (100 * s.filter(Boolean).length) / s.length : null; };

/** Sete dias por indicador. A seta compara os 3 últimos dias com os 4 anteriores e só aparece com 5 PRs de cada lado. */
export function indicadores(d: Boletins | null, repos: string[], agoraMs: number): Indicador[] {
  if (!d) return [];
  const prs = Object.entries(d.prs).filter(([id, b]) => repos.includes(id.split("#")[0]) && b.mesclado_em).map(([, b]) => b);
  const dias = Array.from({ length: 7 }, (_, i) => { const x = new Date(agoraMs); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - 6 + i); return x; });
  const porDia = dias.map((x) => prs.filter((b) => new Date(b.mesclado_em! * 1000).toDateString() === x.toDateString()));
  const semana = porDia.flat();
  const monta = (id: string, nome: string, unidade: string, melhorSe: Indicador["melhorSe"], ajuda: string, calc: (l: Boletim[]) => number | null, conta: (b: Boletim) => boolean): Indicador => {
    const antes = porDia.slice(0, 4).flat().filter(conta), agora = porDia.slice(4).flat().filter(conta);
    const a = calc(antes), b = calc(agora);
    return { id, nome, unidade, melhorSe, ajuda, valor: calc(semana), amostra: semana.filter(conta).length, mudou: antes.length >= 5 && agora.length >= 5 && a != null && b != null ? b - a : null, serie: porDia.map((l, i) => ({ dia: `${String(dias[i].getDate()).padStart(2, "0")}/${String(dias[i].getMonth() + 1).padStart(2, "0")}`, valor: calc(l), n: l.filter(conta).length })) };
  };
  const codigo = (b: Boletim) => b.prova.mexe_em_codigo === true;
  return [
    monta("primeira", "Passou de primeira", "%", "sobe", "Sem devolução e sem CI vermelho", (l) => pct(l.map((b) => b.caminho.de_primeira)), (b) => b.caminho.de_primeira != null),
    monta("devolucoes", "Devoluções por PR", "", "desce", "Quantas vezes a revisão pediu mudança", (l) => media(l.map((b) => b.caminho.devolucoes).filter((x): x is number => x != null)), (b) => b.caminho.devolucoes != null),
    monta("negativa", "Teste que prova", "%", "sobe", "O teste novo cai quando a mudança é desfeita", (l) => pct(l.filter(codigo).map((b) => (b.prova.negativa == null ? null : b.prova.negativa === "passou"))), (b) => codigo(b) && b.prova.negativa != null),
    monta("teste", "Código com teste", "%", "sobe", "PRs que mexem em código e trazem teste", (l) => pct(l.filter(codigo).map((b) => b.prova.tem_teste)), (b) => codigo(b) && b.prova.tem_teste != null),
    monta("complexidade", "Complexidade por PR", "", "desce", "Quanto cada PR soma ou tira de complexidade", (l) => media(l.map((b) => b.codigo.complexidade).filter((x): x is number => x != null)), (b) => b.codigo.complexidade != null),
    monta("desfeitos", "Desfeitos", "%", "desce", "PRs revertidos depois de entrar", (l) => pct(l.map((b) => b.depois.revertido)), (b) => b.depois.revertido != null),
  ];
}

/** Desempenho por agente nos 7 dias; só entra quem tem autoria registrada. */
export function porAgente(d: Boletins | null, repos: string[]): Map<string, { prs: number; primeira: number | null }> {
  const m = new Map<string, Boletim[]>();
  for (const [id, b] of Object.entries(d?.prs || {})) if (b.agente && b.mesclado_em && repos.includes(id.split("#")[0])) m.set(b.agente, [...(m.get(b.agente) || []), b]);
  return new Map([...m].map(([a, l]) => [a, { prs: l.length, primeira: pct(l.map((b) => b.caminho.de_primeira)) }]));
}
