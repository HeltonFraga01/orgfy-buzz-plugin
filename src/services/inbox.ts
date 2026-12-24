// FM9-11-INBOX-UNICO: une as três fontes de pergunta aberta (canal, comentario,
// PENDENCIAS_FUNDADOR.md) numa lista única, sem repetir.
// Regras:
//  - dinheiros, senhas, mudança de plano e prazos vencidos vão ao Fundador (area protegida).
//  - tudo o mais vai ao PO da empresa.
//  - a resposta volta a quem perguntou (respostaPara = autor).
//  - dedup por id: a mesma pergunta em mais de uma fonte aparece uma vez.
export type FontePergunta = "canal" | "comentario" | "pendencias_fundador";

export interface PerguntaAberta {
  id: string;
  fonte: FontePergunta;
  empresa: string;
  autor: string;
  texto: string;
  categoria?: "dinheiro" | "senha" | "plano" | "prazo_vencido" | "outra";
  criadoEm?: number;
}

export interface ItemInbox {
  id: string;
  titulo: string;
  origem: string;
  empresa: string;
  autor: string;
  destino: "Fundador" | `PO:${string}`;
  respostaPara: string;
  prioridade: "alta" | "normal";
  fonte: FontePergunta;
  criadoEm: number;
}

const AREA_PROTEGIDA = new Set(["dinheiro", "senha", "plano", "prazo_vencido"]);
const TEXTO_PROTEGIDO = /\bdinheiro\b|\bsaldo\b|\bsenha\b|\bpagamento\b|prazo vencido|prazo vence|\bvencido\b|mudar o plano|trocar o plano|mudança de plano/i;

const ORIGEM: Record<FontePergunta, string> = {
  canal: "Canal da empresa",
  comentario: "Comentário da empresa",
  pendencias_fundador: "PENDENCIAS_FUNDADOR.md",
};

/** Verdade quando a pergunta é de área protegida (vai ao Fundador). */
export function ehAreaProtegida(p: PerguntaAberta): boolean {
  if (p.categoria && AREA_PROTEGIDA.has(p.categoria)) return true;
  return TEXTO_PROTEGIDO.test(p.texto);
}

/**
 * Transforma o texto de PENDENCIAS_FUNDADOR.md em perguntas abertas.
 * Divide por secoes `## `; cada secao cujo cabecalho NAO diga RESOLVIDO vira
 * uma pergunta (fonte "pendencias_fundador"). Secaes resolvidas sao ignoradas.
 */
export function parsePendenciasFundador(texto: string, empresa = "orgfy"): PerguntaAberta[] {
  const partes = texto.split(/^##\s+/m);
  const perguntas: PerguntaAberta[] = [];
  let seq = 1;
  // partes[0] e o preambulo antes da primeira secao; as secoes reais começam em partes[1].
  for (let i = 1; i < partes.length; i++) {
    const secao = partes[i];
    const quebra = secao.indexOf("\n");
    const header = quebra === -1 ? secao : secao.slice(0, quebra);
    const corpo = quebra === -1 ? "" : secao.slice(quebra + 1);
    if (/RESOLVIDO/i.test(header)) continue;
    const id = `pendencia-${seq++}`;
    const textoPergunta = (header + " " + corpo).trim();
    perguntas.push({
      id,
      fonte: "pendencias_fundador",
      empresa,
      autor: "Fundador",
      texto: textoPergunta,
      criadoEm: Date.now(),
    });
  }
  return perguntas;
}

/**
 * Transforma um arquivo de comentários (uma linha não vazia por comentário) em
 * perguntas abertas da fonte "comentario". É o espelho de parsePendenciasFundador
 * para comentários: cada linha vira uma PerguntaAberta; linhas em branco são ignoradas.
 * Os ids usam índice sequencial, suficiente para dedup dentro de uma leitura.
 */
export function parseComentarios(texto: string, empresa = "orgfy"): PerguntaAberta[] {
  return texto
    .split(/\n+/)
    .map((linha) => linha.trim())
    .filter((linha) => linha.length > 0)
    .map((linha, idx) => ({
      id: `comentario-${idx + 1}`,
      fonte: "comentario",
      empresa,
      autor: "Comentário",
      texto: linha,
      criadoEm: Date.now(),
    }));
}

/**
 * Leitor da fonte "canal": transforma mensagens de canal (já filtradas como
 * perguntas abertas por quem chama) em PerguntaAberta[]. O id e o criadoEm
 * vêm da mensagem; o dedup entre fontes e o destino (Fundador/PO) são feitos
 * por montarInbox.
 */
export interface MensagemCanal {
  id: string;
  autor: string;
  texto: string;
  empresa?: string;
  criadoEm?: number;
}

export function parseCanal(mensagens: MensagemCanal[], empresa = "orgfy"): PerguntaAberta[] {
  return mensagens.map((m, idx) => ({
    id: `canal-${idx + 1}`,
    fonte: "canal",
    empresa: m.empresa ?? empresa,
    autor: m.autor,
    texto: m.texto,
    criadoEm: m.criadoEm ?? Date.now(),
  }));
}

/**
 * Converte o texto bruto lido de COMENTARIOS.md em PerguntaAberta[] da fonte
 * "comentario". Quando a leitura falhar (texto null/undefined, i.e. arquivo não
 * lido), retorna uma entrada "[sem dado]" para o Fundador não perder a pergunta
 * sem aviso (risco principal do card FM9-11). Arquivo vazio (texto em branco)
 * retorna lista vazia: comentario é fonte opcional, não polui o inbox.
 */
export function comentarioOuSemDado(texto: string | null | undefined, empresa = "orgfy"): PerguntaAberta[] {
  if (texto === null || texto === undefined) {
    return [{ id: "sem-dado-comentarios", fonte: "comentario", empresa, autor: "Comentário", texto: "[sem dado — falha ao ler COMENTARIOS.md]", criadoEm: Date.now() }];
  }
  if (texto.trim() === "") {
    return [];
  }
  return parseComentarios(texto, empresa);
}

function normalizarTexto(texto: string): string {
  return texto.toLowerCase().trim().replace(/\s+/g, " ");
}

/** Chave de dedup: mesma pergunta (mesmo texto e autor) aparece uma vez, qualquer que seja a fonte ou o id gerado pelo parser. */
function chavePergunta(p: PerguntaAberta): string {
  return `${normalizarTexto(p.texto)}||${normalizarTexto(p.autor)}`;
}

/** Une as fontes (canal, comentario e pendencias_fundador) numa lista unica de inbox, sem repetir. */
export function montarInbox(perguntas: PerguntaAberta[]): ItemInbox[] {
  const porChave = new Map<string, ItemInbox>();
  for (const p of perguntas) {
    if (porChave.has(chavePergunta(p))) continue;
    const protegido = ehAreaProtegida(p);
    porChave.set(chavePergunta(p), {
      id: p.id,
      titulo: p.texto.trim().slice(0, 70) || "Sem título",
      origem: ORIGEM[p.fonte],
      empresa: p.empresa,
      autor: p.autor,
      destino: protegido ? "Fundador" : `PO:${p.empresa}`,
      respostaPara: p.autor,
      prioridade: protegido ? "alta" : "normal",
      fonte: p.fonte,
      criadoEm: p.criadoEm ?? Date.now(),
    });
  }
  return [...porChave.values()].sort((a, b) => b.criadoEm - a.criadoEm);
}
