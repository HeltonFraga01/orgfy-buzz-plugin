// FM11: os números de qualidade não inventam, não viram nota única e não confundem falta de medição com zero.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aplicarForgejo, buildEmptyFactoryStatus, indicadores, lerBoletins, partesDoBoletim, porAgente, renderQualidade, renderSelo } from "../plugin.js";

const AGORA = new Date(2026, 11, 22, 12, 0, 0).getTime();
const boletim = (diasAtras, x = {}) => ({ sha: "a", medido_em: 1, mesclado_em: AGORA / 1000 - diasAtras * 86400, agente: null, modelo: null, ...x,
  caminho: { de_primeira: true, devolucoes: 0, ci_vermelhos: 0, lead_s: 60, ...x.caminho }, prova: { mexe_em_codigo: true, tem_teste: true, testes_novos: 1, negativa: null, ...x.prova },
  codigo: { linhas: 1, complexidade: null, comentarios: 0, ...x.codigo }, depois: { revertido: false, ...x.depois } });
const ruim = { caminho: { de_primeira: false, devolucoes: 2 } };
const junto = (l, repo = "orgfy/orgfy") => ({ schema: 1, gerado_em: 1, prs: Object.fromEntries(l.map((b, i) => [`${repo}#${i + 1}`, b])) });
const varios = (n, ...a) => Array.from({ length: n }, () => boletim(...a));
const por = (d, id) => indicadores(d, ["orgfy/orgfy"], AGORA).find((i) => i.id === id);
const tons = (x) => partesDoBoletim(boletim(0, x)).map((p) => p.tom);

describe("Qualidade em números", () => {
  it("mede a semana e só compara com amostra dos dois lados", () => {
    const d = junto([...varios(5, 5, ruim), ...varios(5, 1)]);
    assert.deepEqual([por(d, "primeira").valor, por(d, "primeira").mudou, por(d, "devolucoes").mudou], [50, 100, -2]);
    assert.equal(por(junto([...varios(4, 5, ruim), ...varios(5, 1)]), "primeira").mudou, null);
  });

  it("não medido é null, não zero", () => {
    const d = junto(varios(6, 1));
    assert.equal(por(d, "complexidade").valor, null);
    assert.equal(por(d, "negativa").valor, null);
    assert.equal(por(d, "primeira").serie[0].valor, null);
    assert.match(JSON.stringify(renderQualidade((t, p, ...f) => ({ t, p, f }), indicadores(d, ["orgfy/orgfy"], AGORA), "agora")), /não medido/);
    assert.deepEqual(indicadores(null, ["orgfy/orgfy"], AGORA), []);
  });

  it("não mistura repositórios, nem conta PR aberto ou velho", () => {
    const d = junto([boletim(1), boletim(20), { ...boletim(1), mesclado_em: null }]);
    d.prs["orgfy/lumen-iptv#1"] = boletim(1, ruim);
    assert.deepEqual([por(d, "primeira").amostra, por(d, "primeira").valor], [1, 100]);
  });

  it("o selo separa prova, código, caminho e depois", () => {
    assert.deepEqual(tons({ prova: { negativa: "passou" }, codigo: { complexidade: -1 } }), ["done", "done", "done", "done"]);
    assert.deepEqual(tons({ prova: { negativa: "falhou" }, codigo: { complexidade: 12 }, caminho: { de_primeira: false, devolucoes: 3 }, depois: { revertido: true } }), ["failed", "failed", "failed", "failed"]);
    assert.deepEqual(tons({}), ["waiting", "nada", "done", "done"]);
    assert.deepEqual(partesDoBoletim(undefined).map((p) => p.tom), ["nada", "nada", "nada", "nada"]);
    assert.match(renderSelo((t, p) => p, undefined)["aria-label"], /Prova: não medido/);
  });

  it("agente só aparece com autoria registrada", () => {
    const m = porAgente(junto([boletim(1, { agente: "OrgFy Lia" }), boletim(1, { agente: "OrgFy Lia", ...ruim }), boletim(1)]), ["orgfy/orgfy"]);
    assert.deepEqual([...m], [["OrgFy Lia", { prs: 2, primeira: 50 }]]);
  });

  it("o FPY da esteira antiga não sobrevive ao Forgejo", () => {
    const s = { ...buildEmptyFactoryStatus("orgfy"), kpis: { qualidade: { fpy_real_pct: 97.1 } } };
    assert.equal(aplicarForgejo(s, null, AGORA, 52).kpis.qualidade.fpy_real_pct, 52);
    assert.equal(aplicarForgejo(s, null, AGORA).kpis.qualidade.fpy_real_pct, null);
  });

  it("arquivo ausente, quebrado ou de outra versão vira sem dado", async () => {
    const ctx = (t) => ({ host: { readFile: async () => t } });
    assert.equal(await lerBoletins(ctx("{")), null);
    assert.equal(await lerBoletins(ctx('{"schema":2,"prs":{}}')), null);
    assert.equal(await lerBoletins({ host: { readFile: async () => { throw new Error("ausente"); } } }), null);
    assert.equal((await lerBoletins(ctx(JSON.stringify(junto([boletim(1)]))))).schema, 1);
  });
});
