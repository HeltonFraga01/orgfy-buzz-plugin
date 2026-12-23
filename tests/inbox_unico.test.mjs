// FM9-11-INBOX-UNICO — Pergunta de agente passa pelo PM antes de chegar ao Fundador
// RED: montarInbox ainda não existe em plugin.js; o módulo não carrega.
// GREEN: montarInbox une as três fontes (canal, comentario, PENDENCIAS_FUNDADOR.md)
// numa lista sem repetir; pergunta de dinheiro/senha/plano/prazo vencido vai ao
// Fundador; as demais vão ao PO da empresa; a resposta volta a quem perguntou.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { montarInbox, parseComentarios, comentarioOuSemDado } from "../plugin.js";

const agora = Date.now();

const fonte = (id, empresa, autor, texto, categoria, criadoEm = agora) => ({
  id,
  fonte: "canal",
  empresa,
  autor,
  texto,
  categoria,
  criadoEm,
});

const pp = (p) => ({ ...p });

describe("inbox unico", () => {
  it("três fontes viram uma lista sem repetir (dedup por id)", () => {
    const base = { empresa: "orgfy", autor: "OrgFy Otto", texto: "qualquer coisa", criadoEm: agora };
    const lista = montarInbox([
      pp({ id: "q-1", fonte: "canal", ...base }),
      pp({ id: "q-2", fonte: "comentario", ...base }),
      pp({ id: "q-3", fonte: "pendencias_fundador", ...base }),
    ]);
    assert.deepEqual(lista.map((i) => i.id), ["q-1", "q-2", "q-3"], "três fontes com ids diferentes aparecem todas");
    // prova negativa: se ignorasse uma fonte, o teste falharia (esperado 3, teria menos)
  });

  it("dedup por id: mesma pergunta em três fontes aparece uma vez", () => {
    const base = { id: "q-dup", empresa: "orgfy", autor: "OrgFy Otto", texto: "mesma pergunta", criadoEm: agora };
    const lista = montarInbox([
      pp({ ...base, fonte: "canal" }),
      pp({ ...base, fonte: "comentario" }),
      pp({ ...base, fonte: "pendencias_fundador" }),
    ]);
    assert.deepEqual(lista.map((i) => i.id), ["q-dup"], "id repetido em três fontes aparece uma vez");
  });

  it("pergunta de dinheiro vai ao Fundador; as demais ao PO da empresa", () => {
    const lista = montarInbox([
      pp({ id: "a", fonte: "canal", empresa: "lumen-iptv", autor: "Agente A", texto: "Qual o saldo da conta?", categoria: "dinheiro" }),
      pp({ id: "b", fonte: "comentario", empresa: "orgfy", autor: "Agente B", texto: "Onde edito a nota de rodapé?", categoria: "outra" }),
      pp({ id: "c", fonte: "pendencias_fundador", empresa: "board", autor: "Agente C", texto: "Senha do acesso admin", categoria: "senha" }),
      pp({ id: "d", fonte: "canal", empresa: "orgfy", autor: "Agente D", texto: "Prazo do plano vence amanhã", categoria: "prazo_vencido" }),
    ]);
    const porId = Object.fromEntries(lista.map((i) => [i.id, i]));
    assert.equal(porId.a.destino, "Fundador");
    assert.equal(porId.b.destino, "PO:orgfy");
    assert.equal(porId.c.destino, "Fundador");
    assert.equal(porId.d.destino, "Fundador");
  });

  it("resposta volta a quem perguntou", () => {
    const lista = montarInbox([pp({ id: "x", fonte: "canal", empresa: "orgfy", autor: "OrgFy Iris", texto: "duvida", categoria: "outra" })]);
    assert.equal(lista[0].respostaPara, "OrgFy Iris");
    assert.equal(lista[0].empresa, "orgfy");
  });

  it("detecta area protegida pelo texto mesmo sem categoria", () => {
    const lista = montarInbox([pp({ id: "z", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "Preciso mudar o plano de pagamento", categoria: undefined })]);
    assert.equal(lista[0].destino, "Fundador");
    assert.equal(lista[0].prioridade, "alta");
  });

  it("nao gera falso positivo em texto comum (conta/acesso/plano sozinhos)", () => {
    const lista = montarInbox([
      pp({ id: "f1", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "Como conta o total?", categoria: undefined }),
      pp({ id: "f2", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "plano de teste para o sprint", categoria: undefined }),
      pp({ id: "f3", fonte: "canal", empresa: "orgfy", autor: "Quem", texto: "Qual o acesso ao sistema?", categoria: undefined }),
    ]);
    const porId = Object.fromEntries(lista.map((i) => [i.id, i]));
    assert.equal(porId.f1.destino, "PO:orgfy", "'conta' como verbo nao e area protegida");
    assert.equal(porId.f2.destino, "PO:orgfy", "'plano de teste' nao e mudança de plano");
    assert.equal(porId.f3.destino, "PO:orgfy", "'acesso' sozinho nao e area protegida");
    for (const i of lista) assert.equal(i.prioridade, "normal", `${i.id} deve ter prioridade normal`);
  });

  it("parseComentarios: linhas nao vazias viram comentarios; linhas em branco sao ignoradas", () => {
    const lista = parseComentarios("Qual o saldo da conta?\n\nOnde edito a nota de rodape?\n   \n", "orgfy");
    assert.equal(lista.length, 2, "duas linhas nao vazias viram comentarios");
    assert.equal(lista[0].fonte, "comentario", "fonte e comentario");
    assert.equal(lista[0].origem, undefined, "parseComentarios nao seta origem (montarInbox faz)");
    assert.equal(lista[0].texto, "Qual o saldo da conta?", "texto preservado");
    assert.equal(lista[1].texto, "Onde edito a nota de rodape?", "segunda linha preservada");
  });

  it("montarInbox: comentario tem origem 'Comentario da empresa'", () => {
    const lista = montarInbox([{ id: "c", fonte: "comentario", empresa: "orgfy", autor: "OrgFy Otto", texto: "duvida", criadoEm: agora }]);
    assert.equal(lista[0].origem, "Coment\u00e1rio da empresa", "origem do comentario");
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
});
