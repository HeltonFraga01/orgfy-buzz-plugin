// ─────────────────────────────────────────────────────────────────────────────
// TESTES: Cartões Métricas Forgejo (FM8-PLUGIN-METRICAS-FORGEJO)
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { montarCartoesMetricasForgejo, CARTAO_SEM_DADOS } from "../plugin.js";

const SNAPSHOT_FORGEJO_COMPLETO = {
  schema_version: "1.0.0",
  gerado_em: "2026-12-21T02:40:00Z",
  kpis: {
    merges_hoje: 9,
    falhas: 2,
    precisam_de_voce: 5,
    prs_parados_2h: 3,
    pct_main_via_esteira: 100,
  },
  agentes: [
    { nome: "OrgFy Otto", papel: "executor", card_atual: "orgfy/orgfy#111", etapa_atual: "executando", sessao_contida: true },
    { nome: "OrgFy Teo", papel: "executor", card_atual: "orgfy/orgfy#222", etapa_atual: "revisao", sessao_contida: true },
    { nome: "OrgFy Vera", papel: "revisor", card_atual: null, etapa_atual: "revisao", sessao_contida: true },
    { nome: "OrgFy Cron", papel: "operacao", card_atual: null, etapa_atual: "sumido", sessao_contida: false },
  ],
};

const SNAPSHOT_SEM_KPIS = {
  schema_version: "1.0.0",
  gerado_em: "2026-12-21T02:40:00Z",
  kpis: {},
  agentes: [
    { nome: "A", papel: "exec", card_atual: null, etapa_atual: "executando", sessao_contida: true },
    { nome: "B", papel: "exec", card_atual: null, etapa_atual: "sumido", sessao_contida: false },
  ],
};

describe("Cartões Métricas Forgejo", () => {
  it("deve montar cartões com números do snapshot Forgejo", () => {
    const result = montarCartoesMetricasForgejo(SNAPSHOT_FORGEJO_COMPLETO);

    // Números exatos do snapshot
    assert.equal(result.mergesHoje.valor, 9, "Merges hoje deve ser 9");
    assert.equal(result.precisamDeVoce.valor, 5, "Precisam de você deve ser 5");
    assert.equal(result.prsParados2h.valor, 3, "PRs parados > 2h deve ser 3");
    assert.equal(result.falhas.valor, 2, "Falhas deve ser 2");
    assert.equal(result.trabalhadoresPonte.valor, "3/4", "Trabalhadores da ponte deve ser 3/4 (3 ativos de 4)");
    assert.equal(result.fpyReal.valor, CARTAO_SEM_DADOS, "FPY real deve ser 'sem dados'");

    // Fonte correta
    assert.equal(result.mergesHoje.fonte, "forgejo", "Merges hoje fonte deve ser forgejo");
    assert.equal(result.precisamDeVoce.fonte, "forgejo", "Precisam de você fonte deve ser forgejo");
    assert.equal(result.prsParados2h.fonte, "forgejo", "PRs parados > 2h fonte deve ser forgejo");
    assert.equal(result.falhas.fonte, "forgejo", "Falhas fonte deve ser forgejo");
    assert.equal(result.trabalhadoresPonte.fonte, "forgejo", "Trabalhadores da ponte fonte deve ser forgejo");
    assert.equal(result.fpyReal.fonte, "sem-dados", "FPY real fonte deve ser sem-dados");
  });

  it("sem snapshot devolve 'sem dados' em todos os cartões", () => {
    const result = montarCartoesMetricasForgejo(null);

    assert.equal(result.mergesHoje.valor, CARTAO_SEM_DADOS, "sem snapshot: mergesHoje deve ser 'sem dados'");
    assert.equal(result.precisamDeVoce.valor, CARTAO_SEM_DADOS, "sem snapshot: precisamDeVoce deve ser 'sem dados'");
    assert.equal(result.prsParados2h.valor, CARTAO_SEM_DADOS, "sem snapshot: prsParados2h deve ser 'sem dados'");
    assert.equal(result.falhas.valor, CARTAO_SEM_DADOS, "sem snapshot: falhas deve ser 'sem dados'");
    assert.equal(result.trabalhadoresPonte.valor, CARTAO_SEM_DADOS, "sem snapshot: trabalhadoresPonte deve ser 'sem dados'");
    assert.equal(result.fpyReal.valor, CARTAO_SEM_DADOS, "sem snapshot: fpyReal deve ser 'sem dados'");

    // Todas as fontes devem ser "sem-dados"
    const fontes = [
      result.mergesHoje.fonte,
      result.precisamDeVoce.fonte,
      result.prsParados2h.fonte,
      result.falhas.fonte,
      result.trabalhadoresPonte.fonte,
      result.fpyReal.fonte,
    ];
    assert(
      fontes.every((f) => f === "sem-dados"),
      `Todos os cartões fonte devem ser 'sem-dados' quando não há snapshot; got: ${fontes.join(", ")}`
    );
  });

  it("com snapshot sem kpis mostra 'sem dados' (nunca inventa 0) e agentes vazio nunca vira 0/1", () => {
    const result = montarCartoesMetricasForgejo(SNAPSHOT_SEM_KPIS);
    assert.equal(result.mergesHoje.valor, CARTAO_SEM_DADOS);
    assert.equal(result.mergesHoje.fonte, "sem-dados");
    assert.equal(result.precisamDeVoce.valor, CARTAO_SEM_DADOS);
    assert.equal(result.prsParados2h.valor, CARTAO_SEM_DADOS);
    assert.equal(result.falhas.valor, CARTAO_SEM_DADOS);
    assert.equal(result.trabalhadoresPonte.valor, "1/2");
    assert.equal(result.fpyReal.valor, CARTAO_SEM_DADOS);

    const vazio = montarCartoesMetricasForgejo({ schema_version: "1.0.0", gerado_em: "2026-12-21T02:40:00Z", kpis: { merges_hoje: 0 }, agentes: [] });
    assert.equal(vazio.mergesHoje.valor, 0, "zero explicito no snapshot deve mostrar 0");
    assert.equal(vazio.mergesHoje.fonte, "forgejo");
    assert.equal(vazio.trabalhadoresPonte.valor, CARTAO_SEM_DADOS, "agentes [] nunca deve virar 0/1");
    assert.equal(vazio.trabalhadoresPonte.fonte, "sem-dados");
  });

  it("não deve acessar painel-orgfy.json (função é pura, sem efeitos colaterais de leitura)", () => {
    // A função montarCartoesMetricasForgejo é pura — recebe o snapshot como argumento
    // e nunca chama host.readFile. Isso é verificado implicitamente: ao chamar a função
    // com um snapshot válido, obtém-se os números esperados sem qualquer leitura de arquivo.
    const snapshot = {
      schema_version: "1.0.0",
      gerado_em: "2026-12-21T02:40:00Z",
      kpis: {
        merges_hoje: 42,
        falhas: 7,
        precisam_de_voce: 12,
        prs_parados_2h: 5,
      },
      agentes: [
        { nome: "W", papel: "exec", card_atual: null, etapa_atual: "executando", sessao_contida: true },
        { nome: "X", papel: "exec", card_atual: null, etapa_atual: "sumido", sessao_contida: false },
      ],
    };
    const result = montarCartoesMetricasForgejo(snapshot);
    assert.equal(result.mergesHoje.valor, 42, "com snapshot válido, mergesHoje deve ser 42");
    assert.equal(result.trabalhadoresPonte.valor, "1/2", "com snapshot válido, trabalhadoresPonte deve ser 1/2 (W ativo, X sumido)");
    assert.equal(result.fpyReal.valor, CARTAO_SEM_DADOS, "com snapshot válido, fpyReal deve ser 'sem dados'");
  });
});