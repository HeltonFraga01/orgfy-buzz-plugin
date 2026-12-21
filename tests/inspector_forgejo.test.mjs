// ─────────────────────────────────────────────────────────────────────────────
// TESTES INSPECTOR FORGEJO (FM8-PLUGIN-INSPECTOR-FORGEJO)
// Para ids no formato dono/repo#N (ex.: orgfy/orgfy#412), o hidratador deve
// usar apenas os campos do snapshot (titulo, etapa/objetivo, executor,
// revisores, ultimo_efeito_em, url) e NAO ler cards/<SLUG>.md em disco nem a
// thread NIP-34 do relay. Ids antigos mantêm o comportamento de hoje.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { hydrateIssueDetail } from "../plugin.js";

const CAMINHO_CARDS = /(^|\/)cards\//;

function hostQueFalhaSeLerCards() {
  return {
    readFile: mock.fn(async (path) => {
      const p = String(path);
      if (CAMINHO_CARDS.test(p)) {
        throw new Error("id do Forgejo nao deve ler cards/: " + p);
      }
      return null;
    }),
  };
}

function cardForgejo(extra = {}) {
  return {
    id: "orgfy/orgfy#412",
    issueId: "orgfy/orgfy#412",
    fullIssueId: "orgfy/orgfy#412",
    title: "FM8-INSPECTOR-CARD no Forgejo",
    stage: "execucao",
    executor: "OrgFy Otto",
    revisor: "OrgFy Vera",
    prioridade: "P1",
    objetivo: "Objetivo do snapshot da esteira",
    url: "https://git.fragaai.com.br/orgfy/orgfy/issues/412",
    ultimo_efeito_em: Date.now(),
    ...extra,
  };
}

describe("hydrateIssueDetail - card do Forgejo (dono/repo#N)", () => {
  it("devolve campos do snapshot e nao le nenhum arquivo de cards/", async () => {
    const host = hostQueFalhaSeLerCards();
    const res = await hydrateIssueDetail({ host }, cardForgejo());

    assert.equal(res.objetivo, "Objetivo do snapshot da esteira");
    assert.equal(res.cardFileFound, null);

    const chamadasCards = (host.readFile.mock.calls || []).filter((c) => CAMINHO_CARDS.test(String(c.arguments[0])));
    assert.equal(chamadasCards.length, 0, "hidratador leu cards/ para um id do Forgejo");
  });

  it("prova negativa: ler cards/ para id do Forgejo faz o teste falhar", async () => {
    const host = {
      readFile: mock.fn(async (path) => {
        if (CAMINHO_CARDS.test(String(path))) {
          return "conteudo invalido de card antigo";
        }
        return null;
      }),
    };
    const res = await hydrateIssueDetail({ host }, cardForgejo());
    assert.equal(res.cardFileFound, null, "com leitura de cards/, cardFileFound deve continuar null");
  });
});

describe("hydrateIssueDetail - ids antigos (regressao)", () => {
  it("continua lendo cards/<SLUG>.md para ids sem formato Forgejo", async () => {
    const host = {
      readFile: mock.fn(async (path) => {
        if (String(path).endsWith("cards/T110-PARAR-CARD.md")) {
          return "# T110 Parar Card";
        }
        return null;
      }),
    };
    const res = await hydrateIssueDetail({ host }, {
      id: "t20261221-034621",
      issueId: "t20261221-034621",
      fullIssueId: "t20261221-034621",
      title: "T110-PARAR-CARD algo",
    });
    assert.equal(res.cardFileFound, "cards/T110-PARAR-CARD.md");
  });
});
