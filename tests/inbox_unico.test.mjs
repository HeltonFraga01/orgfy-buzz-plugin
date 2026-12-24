// FM9-11-INBOX-UNICO — Pergunta de agente passa pelo PM antes de chegar ao Fundador
// Usa saídas reais dos parsers (canal, comentario, PENDENCIAS_FUNDADOR.md) e
// montarInbox com dedup por texto/autor: mesma pergunta em mais de uma fonte
// aparece uma vez; dinheiro/senha/plano/prazo vencido vão ao Fundador; resto ao
// PO da empresa; resposta volta a quem perguntou.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  montarInbox,
  parseCanal,
  parseComentarios,
  comentarioOuSemDado,
  parsePendenciasFundador,
} from "../plugin.js";

const agora = Date.now();

const pendenciasTexto = `## Saldo da conta corrente
Qual o saldo da conta corrente da empresa?

## Plano vencido
O plano da empresa vence amanha e precisa ser renovado.

## RESOLVIDO: ajuste de senha
Ja foi tratado pela equipe de TI.
`;

const comentariosTexto = `Qual o saldo da conta corrente da empresa?
Onde edito a nota de rodape?
`;

const mensagensCanal = [
  { id: "evt-101", autor: "OrgFy Otto", texto: "Qual o saldo da conta corrente da empresa?", empresa: "lumen-iptv", criadoEm: agora },
  { id: "evt-102", autor: "OrgFy Iris", texto: "Quero mudar o plano da empresa", empresa: "orgfy", criadoEm: agora },
  { id: "evt-103", autor: "OrgFy Teo", texto: "Onde fica a documentacao da API?", empresa: "orgfy", criadoEm: agora },
];

const fontePendencias = parsePendenciasFundador(pendenciasTexto, "orgfy");
const fonteComentarios = parseComentarios(comentariosTexto, "orgfy");
const fonteCanal = parseCanal(mensagensCanal, "orgfy");

describe("inbox unico (tres fontes reais)", () => {
  it("parseCanal: leitor da fonte canal transforma mensagens em perguntas", () => {
    const lidos = parseCanal([{ id: "m-1", autor: "OrgFy Otto", texto: "Qual o saldo?", empresa: "lumen-iptv" }], "lumen-iptv");
    assert.equal(lidos.length, 1);
    assert.equal(lidos[0].fonte, "canal");
    assert.equal(lidos[0].empresa, "lumen-iptv");
    assert.equal(lidos[0].autor, "OrgFy Otto");
    assert.equal(lidos[0].texto, "Qual o saldo?");
    assert.equal(lidos[0].id, "canal-1");
  });

  it("três fontes viram uma lista sem repetir (dedup por texto/autor)", () => {
    const lista = montarInbox([...fontePendencias, ...fonteComentarios, ...fonteCanal]);
    assert.ok(lista.some((i) => i.fonte === "canal"), "canal aparece na lista");
    assert.ok(lista.some((i) => i.fonte === "comentario"), "comentario aparece na lista");
    assert.ok(lista.some((i) => i.fonte === "pendencias_fundador"), "pendencias_fundador aparece na lista");
    // mesma pergunta (mesmo texto+autor) em fontes diferentes nao se repete; textos distintos nao colidem
    assert.equal(
      lista.length,
      fontePendencias.length + fonteComentarios.length + fonteCanal.length,
      "uma entrada por pergunta das tres fontes, sem repetir"
    );
  });

  it("dedup por texto/autor: mesma pergunta em duas fontes com ids diferentes aparece uma vez", () => {
    const mesma = { id: "x-1", fonte: "canal", empresa: "orgfy", autor: "OrgFy Otto", texto: "Qual o saldo da conta?", criadoEm: agora };
    const lista = montarInbox([mesma, { ...mesma, fonte: "comentario", id: "y-2" }]);
    assert.equal(lista.length, 1, "mesmo texto+autor em duas fontes vira uma entrada");
    assert.equal(lista[0].id, "x-1", "primeira fonte vence o dedup");
  });

  it("dinheiro/senha/plano/prazo vencido vao ao Fundador; demais ao PO da empresa", () => {
    const lista = montarInbox([...fontePendencias, ...fonteComentarios, ...fonteCanal]);
    const porId = Object.fromEntries(lista.map((i) => [i.id, i]));
    assert.equal(porId["canal-2"].destino, "Fundador", "mudar o plano -> Fundador");
    assert.equal(porId["canal-3"].destino, "PO:orgfy", "documentacao -> PO:orgfy");
    assert.equal(porId["comentario-2"].destino, "PO:orgfy", "nota de rodape -> PO:orgfy");
    // pendencias com 'saldo' e 'vencido' no texto, sem categoria, vao ao Fundador
    const pend = lista.find((i) => i.fonte === "pendencias_fundador" && i.titulo.toLowerCase().includes("saldo"));
    assert.ok(pend, "pendencia de saldo existe");
    assert.equal(pend.destino, "Fundador");
  });

  it("resposta volta a quem perguntou", () => {
    const lista = montarInbox([...fonteCanal]);
    const otto = lista.find((i) => i.autor === "OrgFy Otto");
    assert.ok(otto, "pergunta do Otto esta na lista");
    assert.equal(otto.respostaPara, "OrgFy Otto");
    assert.equal(otto.empresa, "lumen-iptv");
    assert.equal(otto.destino, "Fundador", "saldo -> Fundador");
  });

  it("detecta area protegida pelo texto mesmo sem categoria", () => {
    const lista = montarInbox([{ id: "z", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "Preciso mudar o plano de pagamento", criadoEm: agora }]);
    assert.equal(lista[0].destino, "Fundador");
    assert.equal(lista[0].prioridade, "alta");
  });

  it("nao gera falso positivo em texto comum (conta/acesso/plano sozinhos)", () => {
    const lista = montarInbox([
      { id: "f1", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "Como conta o total?", criadoEm: agora },
      { id: "f2", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "plano de teste para o sprint", criadoEm: agora },
      { id: "f3", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "Qual o acesso ao sistema?", criadoEm: agora },
    ]);
    const porId = Object.fromEntries(lista.map((i) => [i.id, i]));
    assert.equal(porId.f1.destino, "PO:orgfy", "'conta' como verbo nao e area protegida");
    assert.equal(porId.f2.destino, "PO:orgfy", "'plano de teste' nao e mudança de plano");
    assert.equal(porId.f3.destino, "PO:orgfy", "'acesso' sozinho nao e area protegido");
    for (const i of lista) assert.equal(i.prioridade, "normal", `${i.id} deve ter prioridade normal`);
  });

  it("prova negativa: ignorar uma fonte faz essa fonte sumir da lista", () => {
    const semCanal = montarInbox([...fontePendencias, ...fonteComentarios]);
    assert.equal(semCanal.length, fontePendencias.length + fonteComentarios.length);
    assert.ok(!semCanal.some((i) => i.fonte === "canal"), "canal nao aparece quando omitido");
    assert.ok(semCanal.some((i) => i.fonte === "pendencias_fundador"), "pendencias ainda aparece");
    assert.ok(semCanal.some((i) => i.fonte === "comentario"), "comentario ainda aparece");

    const semComentario = montarInbox([...fontePendencias, ...fonteCanal]);
    assert.ok(!semComentario.some((i) => i.fonte === "comentario"), "comentario nao aparece quando omitido");
  });
});

describe("comentarioOuSemDado (leitura falhou => 'sem dado', nao lista vazia)", () => {
  it("texto null vira entrada 'sem dado' com fonte comentario", () => {
    const lista = comentarioOuSemDado(null, "orgfy");
    assert.equal(lista.length, 1, "uma entrada");
    assert.equal(lista[0].fonte, "comentario", "fonte e comentario");
    assert.equal(lista[0].texto, "[sem dado — falha ao ler COMENTARIOS.md]", "marca falha de leitura");
    assert.equal(lista[0].empresa, "orgfy", "empresa preservada");
    assert.equal(lista[0].id, "sem-dado-comentarios", "id fixo para dedup");
  });

  it("texto undefined vira entrada 'sem dado'", () => {
    const lista = comentarioOuSemDado(undefined, "orgfy");
    assert.equal(lista.length, 1);
    assert.equal(lista[0].fonte, "comentario");
    assert.equal(lista[0].texto, "[sem dado — falha ao ler COMENTARIOS.md]");
  });

  it("arquivo vazio (string em branco) vira lista vazia, sem 'sem dado'", () => {
    for (const texto of ["", "   ", "\n\n"]) {
      const lista = comentarioOuSemDado(texto, "orgfy");
      assert.equal(lista.length, 0, `texto JSON ${JSON.stringify(texto)} deve gerar lista vazia`);
    }
  });

  it("conteudo valido vira comentarios normais, sem 'sem dado'", () => {
    const lista = comentarioOuSemDado("Qual o saldo da conta?\nOnde edito a nota?", "orgfy");
    assert.equal(lista.length, 2, "duas linhas nao vazias");
    assert.equal(lista[0].fonte, "comentario");
    assert.equal(lista[0].texto, "Qual o saldo da conta?");
    assert.equal(lista[1].texto, "Onde edito a nota?");
  });

  it("entrada 'sem dado' vai ao PO via montarInbox (comentario nao e area protegida)", () => {
    const lista = montarInbox(comentarioOuSemDado(null, "lumen-iptv"));
    assert.equal(lista.length, 1);
    assert.equal(lista[0].destino, "PO:lumen-iptv", "comentario sem dado vai ao PO, nao ao Fundador");
    assert.equal(lista[0].fonte, "comentario");
  });
});
