// FM9-12-NOTA-LEGIVEL: separa a nota de um item do plano em "falta", "feito" e "prova".
// Lê as marcas que já existem nas notas do plano: "Falta", "Pronto quando" e "PR #"
// (com ou sem dois pontos). Só o "falta" aparece na tabela; o resto abre no clique.
// Nota sem marca aparece inteira.
// Nada se perde: trechos.map(t => t.texto).join("") reconstitui a nota original byte a byte.

export type NotaTipo = "feito" | "falta" | "prova" | "contexto";

export interface NotaTrecho {
  tipo: NotaTipo;
  texto: string;
}

export interface NotaPartes {
  /** Nota original, íntegra. */
  original: string;
  /** Trechos da nota, classificados por marca. Juntando os textos, nada se perde. */
  trechos: NotaTrecho[];
  /** O que falta: frase após a primeira marca "Falta"; a nota inteira quando não há marca. */
  falta: string;
  /** O que já consta como feito: texto antes da primeira marca e segmentos "Pronto quando". */
  feito: string;
  /** Prova: segmentos "PR #". */
  prova: string;
}

const MARCA = /(Falta|Pronto quando|PR #):?\s*/gi;

function tipoDaMarca(marca: string): NotaTipo {
  const m = marca.toLowerCase();
  if (m === "falta") return "falta";
  if (m === "pronto quando") return "feito";
  if (m.startsWith("pr #")) return "prova";
  return "contexto";
}

/** Divide a nota preservando cada byte: marcas abrem um novo trecho, nunca somem. */
export function partirNota(nota: string): NotaTrecho[] {
  const trechos: NotaTrecho[] = [];
  let campo: NotaTipo = "contexto";
  let ultimo = 0;
  const correspondencias = [...nota.matchAll(MARCA)];
  for (const [posicao, correspondencia] of correspondencias.entries()) {
    const inicio = correspondencia.index!;
    if (inicio > ultimo) {
      trechos.push({ tipo: campo, texto: nota.slice(ultimo, inicio) });
    }
    campo = tipoDaMarca(correspondencia[1]);
    const fim = correspondencias[posicao + 1] ? correspondencias[posicao + 1].index! : nota.length;
    trechos.push({ tipo: campo, texto: nota.slice(inicio, fim) });
    ultimo = fim;
  }
  if (ultimo < nota.length) trechos.push({ tipo: campo, texto: nota.slice(ultimo) });
  if (trechos.length === 0) trechos.push({ tipo: "contexto", texto: nota });
  return trechos;
}

/** Primeira frase do que falta: para no fim da frase ou no próximo segmento (" | "). */
function fraseFalta(texto: string): string {
  let fim = texto.length;
  const ponto = texto.search(/[.!?] /);
  if (ponto >= 0) fim = Math.min(fim, ponto + 1);
  const pipe = texto.indexOf(" | ");
  if (pipe >= 0) fim = Math.min(fim, pipe);
  return texto.slice(0, fim).trimEnd();
}

function semMarcaInicial(texto: string): string {
  return texto.replace(/^(Falta|Pronto quando|PR #):?\s*/i, "");
}

export function lerNota(nota: string | null | undefined): NotaPartes {
  const texto = nota ?? "";
  const trechos = partirNota(texto);
  const temMarcas = trechos.some((t) => t.tipo !== "contexto");
  let falta = "";
  let feito = "";
  let prova = "";
  for (const trecho of trechos) {
    if (trecho.tipo === "falta" && !falta) {
      falta = fraseFalta(semMarcaInicial(trecho.texto));
    } else if (temMarcas && (trecho.tipo === "contexto" || trecho.tipo === "feito")) {
      feito += trecho.texto;
    } else if (temMarcas && trecho.tipo === "prova") {
      prova += trecho.texto;
    }
  }
  if (!falta) falta = texto;
  return { original: texto, trechos, falta, feito, prova };
}
