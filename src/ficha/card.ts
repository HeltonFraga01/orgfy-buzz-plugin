// FM8: transforma o corpo do card (V4 ou curto) e a leitura do Forgejo no que a ficha mostra.
import { ciPendente, type CiVivo, type PrVivo } from "../overview/forgejo-vivo";

export interface Resumo { repo: string; numero: number; titulo: string; fechado: boolean; etiquetas: string[]; url: string }
export interface Revisao { por: string; estado: string; texto: string; em: number | null; vale: boolean }
export interface ArquivoPr { nome: string; mais: number; menos: number; estado: string; trecho?: string | null }
export interface PrFicha extends Omit<PrVivo, "arquivos"> { aberto: boolean; ci: CiVivo; revisoes: Revisao[]; arquivos: ArquivoPr[]; commits: { sha: string; titulo: string; em: number | null }[] }
export interface Ficha extends Resumo {
  corpo: string; autor: string; criado: number | null; terminou: number | null; historico: { etapa: string; em: number }[];
  conversa: { por: string; em: number | null; texto: string }[]; antes: Resumo[]; mae: Resumo | null; filhas: Resumo[]; prs: PrFicha[];
  pasta?: { caminho: string; ramo: string; mexidos: { estado: string; nome: string }[] } | null;
  sessao?: { agente: string; visto: number; falas: { em: number; texto: string }[] } | null;
}
export interface Secao { nome: string; chave: string; nivel: number; texto: string }
export interface Medida { rotulo: string; de: string; para: string }

export const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function lerSecoes(corpo: string): Secao[] {
  const saida: Secao[] = [];
  let atual: Secao = { nome: "", chave: "", nivel: 0, texto: "" }, codigo = false;
  for (const linha of String(corpo || "").replace(/\r/g, "").replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
    if (/^\s*```/.test(linha)) codigo = !codigo;
    const m = codigo ? null : /^(#{2,4})\s+(.+?)\s*$/.exec(linha);
    if (m) { saida.push(atual); atual = { nome: m[2], chave: semAcento(m[2]).replace(/\s*\(.*\)$/, ""), nivel: m[1].length, texto: "" }; }
    else if (codigo || !/^#\s/.test(linha)) atual.texto += linha + "\n";
  }
  return [...saida, atual].map((s) => ({ ...s, texto: s.texto.trim() })).filter((s) => s.texto || s.nome);
}

export const campo = (texto: string, nome: string): string => {
  const alvo = semAcento(nome);
  for (const l of texto.split("\n")) { const m = /^\s*[-*]\s+\*\*(.+?):?\*\*:?\s*(.*)$/.exec(l); if (m && semAcento(m[1].replace(/:$/, "")) === alvo) return m[2].trim(); }
  return "";
};
export const semCampos = (texto: string) => texto.split("\n").filter((l) => !/^\s*[-*]\s+\*\*.+?\*\*/.test(l)).join("\n").trim();

/** "passos manuais: 5 → 0; entrega: possível → impossível" e "tempo de 8 s para 5 s, medido por `x`". */
export function lerMedidas(texto: string): Medida[] {
  return String(texto || "").split(/;\s+/).flatMap((parte) => {
    const limpo = parte.replace(/,?\s*medid[oa] (?:por|com|em)[\s\S]*$/i, "").replace(/[`*]/g, "").trim();
    const seta = /^(.*?):\s*(.+?)\s*(?:→|->)\s*(.+)$/.exec(limpo) || /^(.*?)\s+de\s+(.+?)\s+para\s+(.+)$/i.exec(limpo);
    return seta && seta[2].length <= 60 && seta[3].length <= 60 ? [{ rotulo: seta[1].trim(), de: seta[2].trim(), para: seta[3].trim().replace(/\.$/, "") }] : [];
  }).slice(0, 4);
}

export function lerPassos(texto: string): { texto: string; feito: boolean | null }[] {
  const itens: { texto: string; feito: boolean | null }[] = [];
  for (const l of texto.split("\n")) {
    const m = /^\s{0,3}(?:\d+[.)]|[-*])\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(l);
    if (m) itens.push({ texto: m[2], feito: m[1] == null ? null : m[1] !== " " }); else if (l.trim() && itens.length) itens[itens.length - 1].texto += " " + l.trim();
  }
  return itens;
}

export type Fase = "ideia" | "pronto" | "andamento" | "revisao" | "devolvido" | "bloqueado" | "main";
export interface Trecho { fase: Fase; de: number; ate: number }
export const NOME_FASE: Record<Fase, string> = { ideia: "Ideia", pronto: "Pronto", andamento: "Com agente", revisao: "Revisão", devolvido: "Conserto", bloqueado: "Bloqueado", main: "Na main" };

/** O caminho do card no tempo, a partir das trocas de etiqueta. */
export function percurso(f: Pick<Ficha, "historico" | "criado" | "terminou">, agoraS: number): Trecho[] {
  const fim = f.terminou || agoraS, eventos = [...f.historico].sort((a, b) => a.em - b.em).filter((e) => e.em <= fim);
  const saida: Trecho[] = [];
  eventos.forEach((e, i) => {
    const de = i === 0 && f.criado ? Math.min(f.criado, e.em) : e.em, ate = eventos[i + 1]?.em ?? fim, ultimo = saida[saida.length - 1];
    if (ate <= de) return;
    if (ultimo && ultimo.fase === e.etapa) ultimo.ate = ate; else saida.push({ fase: e.etapa as Fase, de, ate });
  });
  return saida;
}
export const tempoPorFase = (t: Trecho[]): { fase: Fase; s: number; vezes: number }[] => {
  const m = new Map<Fase, { fase: Fase; s: number; vezes: number }>();
  for (const x of t) { const a = m.get(x.fase) || { fase: x.fase, s: 0, vezes: 0 }; m.set(x.fase, { ...a, s: a.s + x.ate - x.de, vezes: a.vezes + 1 }); }
  return [...m.values()];
};

/** Uma frase: em que pé está e o que falta. */
export function situacao(f: Ficha, agoraS: number): { texto: string; fase: Fase; desde: number | null } {
  const pr = [...f.prs].reverse().find((p) => p.aberto) || null, mesclado = [...f.prs].reverse().find((p) => p.mesclado);
  const t = percurso(f, agoraS), ult = t[t.length - 1], desde = ult?.de ?? f.criado;
  if (f.fechado) return { texto: mesclado ? `Na main pelo PR #${mesclado.numero}` : "Fechado sem PR na main", fase: "main", desde: f.terminou };
  const quem = f.sessao && agoraS - f.sessao.visto < 900 ? f.sessao.agente : "";
  if (pr) {
    const rev = [...pr.revisoes].reverse().find((r) => r.estado !== "COMMENT" && r.vale);
    const vezes = pr.revisoes.filter((r) => r.estado === "REQUEST_CHANGES").length;
    if (pr.ci.estado === "failure" || pr.ci.estado === "error") return { texto: `CI vermelho no PR #${pr.numero}${quem ? `, ${quem} está mexendo` : ""}`, fase: "devolvido", desde };
    if (rev?.estado === "REQUEST_CHANGES") return { texto: `Voltou ${vezes === 1 ? "1 vez" : `${vezes} vezes`} da revisão${quem ? `, ${quem} está corrigindo` : ", espera conserto"}`, fase: "devolvido", desde: rev.em };
    if (rev?.estado === "APPROVED") return { texto: `PR #${pr.numero} aprovado, falta entrar na main`, fase: "revisao", desde: rev.em };
    return { texto: pr.ci.estado === "pending" ? `PR #${pr.numero}: ${ciPendente(pr.ci)}` : `PR #${pr.numero} espera revisão`, fase: "revisao", desde };
  }
  if (f.etiquetas.includes("bloqueado")) return { texto: "Bloqueado, precisa de decisão", fase: "bloqueado", desde };
  if (f.etiquetas.includes("andamento")) return { texto: quem ? `${quem} está trabalhando` : "Com agente, sem atividade nos últimos 15 minutos", fase: "andamento", desde };
  if (f.etiquetas.includes("pronto")) return { texto: "Pronto, espera agente livre", fase: "pronto", desde };
  if (f.filhas.length) return { texto: `${f.filhas.filter((x) => x.fechado).length} de ${f.filhas.length} filhas prontas`, fase: "ideia", desde };
  const falta = f.antes.filter((x) => !x.fechado).length;
  return { texto: falta ? `Ideia, espera ${falta === 1 ? "1 card" : `${falta} cards`} fechar` : "Ideia, ainda não liberada para agente", fase: "ideia", desde };
}
