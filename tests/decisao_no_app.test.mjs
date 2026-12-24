// FM12-10-DECISAO-NO-APP — Decisão que é do Fundador aparece no app com botões.
// Cobre: US-003, FR-010, AC-028, AC-029, AC-030 (spec 0043).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  registrarDecisaoNoApp,
  registrarBadgeDecisoes,
} from "../plugin.js";

function criarCtxMock(opts = {}) {
  const noticesChamadas = [];
  const badgesRegistrados = [];
  const respostasGravadas = [];

  const notices = opts.semNotices
    ? undefined
    : {
        show: async (content, options) => {
          noticesChamadas.push({ content, options });
          return opts.escolha;
        },
      };

  const notifications = opts.semDockBadge
    ? {}
    : {
        dockBadge: (badge) => {
          badgesRegistrados.push(badge);
          return () => {
            badge._removido = true;
          };
        },
      };

  const ctx = {
    reflect: {
      get: (nome) => (nome === "notices" ? notices : undefined),
    },
    notifications,
  };

  return { ctx, noticesChamadas, badgesRegistrados, respostasGravadas };
}

function criarGravador(respostasGravadas) {
  const ids = new Set();
  return async (decisaoId, resposta) => {
    if (ids.has(decisaoId)) {
      throw new Error(`resposta duplicada para ${decisaoId}`);
    }
    ids.add(decisaoId);
    respostasGravadas.push({ decisaoId, resposta });
    return { ok: true, id: decisaoId };
  };
}

describe("FM12-10-DECISAO-NO-APP", () => {
  it("SPECSFY: AC-028 — pergunta do Fundador abre aviso via notices com até 3 botões", async () => {
    const { ctx, noticesChamadas } = criarCtxMock({ escolha: "aprovar" });
    const gravadas = [];
    const pergunta = {
      id: "dec-028",
      titulo: "Aprovar plano de teste?",
      descricao: "Card #519 aguarda escolha.",
      destino: "Fundador",
      opcoes: [
        { id: "aprovar", label: "Aprovar", prominent: true },
        { id: "recusar", label: "Recusar" },
        { id: "depois", label: "Ver depois" },
        { id: "excedente", label: "Ignorada" },
      ],
    };

    const res = await registrarDecisaoNoApp(ctx, pergunta, criarGravador(gravadas));
    assert.equal(noticesChamadas.length, 1, "deve abrir 1 aviso via notices");
    assert.equal(noticesChamadas[0].content.title, pergunta.titulo);
    assert.equal(noticesChamadas[0].content.description, pergunta.descricao);
    assert.ok(
      noticesChamadas[0].content.actions.length <= 3,
      "notices aceita no máximo 3 botões"
    );
    assert.equal(res.modo, "notice");
    assert.equal(res.acaoId, "aprovar");
  });

  it("SPECSFY: AC-028 — pergunta que não é do Fundador (ex: PO) não abre aviso", async () => {
    const { ctx, noticesChamadas } = criarCtxMock({ escolha: "aprovar" });
    const gravadas = [];
    const res = await registrarDecisaoNoApp(
      ctx,
      {
        id: "dec-po-1",
        titulo: "Onde fica a doc?",
        destino: "PO:orgfy",
        opcoes: [{ id: "ok", label: "Ok" }],
      },
      criarGravador(gravadas)
    );
    assert.equal(noticesChamadas.length, 0, "PO não abre aviso no app do Fundador");
    assert.equal(res.modo, "ignorado");
    assert.equal(gravadas.length, 0);
  });

  it("SPECSFY: AC-029 — resposta grava no card uma vez só", async () => {
    const { ctx } = criarCtxMock({ escolha: "aprovar" });
    const gravadas = [];
    const gravar = criarGravador(gravadas);
    const pergunta = {
      id: "dec-029",
      titulo: "Liberar deploy?",
      destino: "Fundador",
      opcoes: [
        { id: "aprovar", label: "Aprovar" },
        { id: "recusar", label: "Recusar" },
      ],
    };

    const r1 = await registrarDecisaoNoApp(ctx, pergunta, gravar);
    assert.equal(r1.gravado, true);
    assert.equal(gravadas.length, 1);
    assert.equal(gravadas[0].decisaoId, "dec-029");
    assert.equal(gravadas[0].resposta.acaoId, "aprovar");

    // Prova negativa: segunda tentativa para a mesma decisão não grava duas vezes.
    const r2 = await registrarDecisaoNoApp(ctx, pergunta, gravar);
    assert.equal(r2.gravado, false, "segunda gravação deve ser bloqueada");
    assert.equal(r2.duplicada, true, "deve indicar que já foi gravada");
    assert.equal(gravadas.length, 1, "card continua com exatamente 1 comentário");
  });

  it("SPECSFY: AC-029 — prova negativa: gravar a resposta duas vezes direto no gravador falha", async () => {
    const gravadas = [];
    const gravar = criarGravador(gravadas);
    await gravar("dec-neg", { acaoId: "aprovar" });
    await assert.rejects(
      () => gravar("dec-neg", { acaoId: "aprovar" }),
      /resposta duplicada/
    );
  });

  it("SPECSFY: AC-029 — aviso dispensado (undefined) não grava comentário no card", async () => {
    const { ctx } = criarCtxMock({ escolha: undefined });
    const gravadas = [];
    const res = await registrarDecisaoNoApp(
      ctx,
      {
        id: "dec-dismiss",
        titulo: "Fechar sem escolher",
        destino: "Fundador",
        opcoes: [{ id: "ok", label: "Ok" }],
      },
      criarGravador(gravadas)
    );
    assert.equal(res.gravado, false);
    assert.equal(res.acaoId, undefined);
    assert.equal(gravadas.length, 0);
  });

  it("SPECSFY: AC-029 — risco principal: gasto e senha não aprovam com 1 clique no aviso", async () => {
    const { ctx, noticesChamadas } = criarCtxMock({ escolha: "aprovar" });
    const gravadas = [];
    const res = await registrarDecisaoNoApp(
      ctx,
      {
        id: "dec-dinheiro",
        titulo: "Pagar fatura de R$ 500",
        destino: "Fundador",
        categoria: "dinheiro",
        opcoes: [
          { id: "aprovar", label: "Aprovar" },
          { id: "recusar", label: "Recusar" },
        ],
      },
      criarGravador(gravadas)
    );
    assert.equal(noticesChamadas.length, 1, "avisa o Fundador");
    assert.ok(
      noticesChamadas[0].content.actions.every((a) => a.id !== "aprovar"),
      "não expõe botão de aprovar direto para gasto/senha"
    );
    assert.equal(res.exigeConfirmacao, true);
    assert.equal(res.gravado, false);
    assert.equal(gravadas.length, 0);
  });

  it("SPECSFY: AC-030 — app sem notices não quebra e mantém pergunta na lista", async () => {
    const { ctx } = criarCtxMock({ semNotices: true });
    const gravadas = [];
    const res = await registrarDecisaoNoApp(
      ctx,
      {
        id: "dec-030",
        titulo: "Decisão em app antigo",
        destino: "Fundador",
        opcoes: [{ id: "ok", label: "Ok" }],
      },
      criarGravador(gravadas)
    );
    assert.equal(res.modo, "lista");
    assert.equal(res.gravado, false);
    assert.equal(gravadas.length, 0);
  });

  it("SPECSFY: AC-028 — dockBadge conta apenas decisões pendentes do Fundador", () => {
    const { ctx, badgesRegistrados } = criarCtxMock();
    const lista = [
      { id: "1", destino: "Fundador", status: "pendente" },
      { id: "2", destino: "PO:orgfy", status: "pendente" },
      { id: "3", destino: "Fundador", status: "respondida" },
      { id: "4", destino: "Fundador", status: "pendente" },
    ];
    let ouvinte = null;
    const unsubscribe = registrarBadgeDecisoes(ctx, {
      listar: () => lista,
      subscribe: (fn) => {
        ouvinte = fn;
        return () => {
          ouvinte = null;
        };
      },
    });
    assert.equal(typeof unsubscribe, "function");
    assert.equal(badgesRegistrados.length, 1);
    const badge = badgesRegistrados[0];
    assert.equal(badge.id, "orgfy.decisoes.fundador");
    assert.equal(badge.count(() => true), 2, "deve contar só pendentes do Fundador");
    assert.equal(typeof badge.subscribe, "function");
    const stop = badge.subscribe(() => {});
    assert.equal(typeof ouvinte, "function");
    stop();
    unsubscribe();
    assert.equal(badge._removido, true);
  });

  it("SPECSFY: AC-030 — app sem dockBadge não quebra e devolve remover vazio", () => {
    const { ctx } = criarCtxMock({ semDockBadge: true });
    const remover = registrarBadgeDecisoes(ctx, {
      listar: () => [{ id: "1", destino: "Fundador", status: "pendente" }],
      subscribe: () => () => {},
    });
    assert.equal(typeof remover, "function");
    assert.doesNotThrow(() => remover());
  });
});
