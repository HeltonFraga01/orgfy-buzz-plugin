// FM11: o Scorecard conta só autoria confirmada e mostra quem trabalhou fora do app.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildEmptyFactoryStatus, foraDoApp, renderFactoryOverviewPanel, scorecardVivo } from "../plugin.js";

const AGORA = new Date(2026, 11, 22, 12, 0, 0).getTime(), S = AGORA / 1000;
const b = (agente, x = {}) => ({ sha: "a", medido_em: 1, mesclado_em: S - (x.dias ?? 1) * 86400, agente, modelo: null, caminho: { de_primeira: x.ok ?? true, devolucoes: x.dev ?? 0, ci_vermelhos: 0, lead_s: x.lead ?? 600 }, prova: {}, codigo: {}, depois: { revertido: x.rev ?? false }, revisao: { por: "esteira", vereditos: 1 + (x.dev ?? 0), espera_s: 120 } });
const d = (...l) => ({ schema: 1, gerado_em: 1, prs: Object.fromEntries(l.map((x, i) => [`orgfy/orgfy#${i + 1}`, x])) });
const sc = (dados, dias = 7) => scorecardVivo(dados, ["orgfy/orgfy"], dias, AGORA);

describe("Scorecard vivo", () => {
  it("soma por construtor e deixa sem autor fora das linhas", () => {
    const r = sc(d(b("OrgFy Otto"), b("OrgFy Otto", { ok: false, dev: 2, lead: 1200 }), b(null)));
    assert.deepEqual([r.total, r.semAutor], [3, 1]);
    assert.deepEqual(r.agentes[0], { nome: "OrgFy Otto", executor: { cards_entregues: 2, fpy_pct: 50, lead_time_despacho_pr_s: 1200, retrabalho_rodadas: 2 } });
    assert.deepEqual(r.pares, [{ construtor: "OrgFy Otto", revisor: "esteira", prs: 2, fpy: 50, devolucoes: 2 }]);
  });

  it("revisor soma vereditos; falso negativo é PR desfeito e falso positivo fica sem medir", () => {
    const rev = sc(d(b("x", { dev: 1 }), b("y", { rev: true }))).agentes.find((a) => a.revisor);
    assert.deepEqual([rev.nome, rev.revisor.gates_emitidos, rev.revisor.falso_negativo, rev.revisor.falso_positivo], ["esteira", 3, 1, null]);
  });

  it("respeita a janela e o repositório", () => {
    const dados = d(b("x"), b("x", { dias: 20 }));
    dados.prs["orgfy/lumen-iptv#9"] = b("x");
    assert.deepEqual([sc(dados).total, sc(dados, 30).total, sc(null)], [1, 2, null]);
  });

  it("mostra quem está fora do app sem repetir o plantel", () => {
    const r = sc(d(b("OrgFy Otto"), b("opencode-04")));
    assert.deepEqual(foraDoApp(r, ["OrgFy Otto"], "executor").map((a) => a.nome), ["opencode-04"]);
    assert.deepEqual(foraDoApp(r, ["OrgFy Otto"], "revisor").map((a) => a.nome), ["esteira"]);
  });

  it("na tela: quem tem dado vem antes, regra revertida não vira lição e o modelo é o do app", () => {
    const h = (tipo, props, ...filhos) => (typeof tipo === "function" ? tipo({ ...props, children: filhos }) : { tipo, props: props || {}, filhos: filhos.flat(9) });
    const texto = (n) => (n == null || typeof n === "boolean" ? "" : typeof n === "object" ? (n.filhos || []).map(texto).join(" ") : String(n));
    const agente = (name) => ({ name, agentKey: name, pubkey: null, papel: "backend", funcao: "f", categoria: "execucao", model: "velho-1", provider: "p", parallelism: 1, inBuzz: true });
    const status = { ...buildEmptyFactoryStatus("orgfy"), tenantManifest: { agentes: [agente("OrgFy Atlas"), agente("OrgFy Otto")] }, orgfyVision: { papeis: { a: "Iris", b: "Iris" }, invariantes: [], regrasProbatorias: ["REVERTIDA", "proposta", "ATIVA"].map((e) => ({ id: `R-${e}`, descricao: "d", status: e, cardsAvaliados: 0, janelaAlvo: 10 })) } };
    const n = () => {};
    const t = texto(renderFactoryOverviewPanel({ h, tenant: "orgfy", status, liveCrew: [{ key: "OrgFy Atlas", name: "OrgFy Atlas", model: "tier/code", provider: "r" }], workingNowCount: 0, automations: [], loading: false, scorecardView: "builders", scorecardDays: 7, setScorecardView: n, setScorecardDays: n, onSelectItem: n, scorecard: sc(d(b("OrgFy Otto"), b("opencode-04"))) }));
    const tabela = t.slice(t.indexOf("PR→main"));
    assert.ok(tabela.indexOf("OrgFy Otto") < tabela.indexOf("opencode-04") && tabela.indexOf("opencode-04") < tabela.indexOf("OrgFy Atlas"));
    assert.ok(t.includes("R-ATIVA") && !t.includes("R-REVERTIDA") && t.includes("1 revertida, 1 proposta, 1 ativa"));
    assert.ok(t.includes("backend · tier/code") && !t.includes("Iris, Iris"));
  });
});
