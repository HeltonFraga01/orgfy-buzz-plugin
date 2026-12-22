// FM8-VISAO-GERAL-VIVA: os blocos da Visão geral contam o que está no Forgejo agora, não o que a esteira antiga deixou.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aplicarForgejo, buildEmptyFactoryStatus, estadoPr, filtrarVivo, pedirAoForgejo } from "../plugin.js";

const AGORA = new Date(2026, 11, 22, 12, 0, 0).getTime(), S = AGORA / 1000;
const ci = (estado, x = {}) => ({ estado, checks: estado === "sem_ci" ? [] : [{ nome: "orgfy/ci (push)", estado, texto: "", duracao_s: 440, url: "https://f/r/1", em: S - 60, ...x }] });
const pr = (numero, x = {}) => ({ repo: "orgfy/orgfy", numero, titulo: `FM1-X — corrigir ${numero}`, ramo: "r", sha: "s", autor: "agentes", url: "https://f/p", criado: S - 7200, mesclado: null, mais: 10, menos: 2, arquivos: 1, rotulos: [], ci: ci("success"), conflito: false, tentativas: 1, revisao: null, ...x });
const repo = (nome, x = {}) => ({ repo: nome, main: { sha: `${nome.slice(-4)}0001`, ci: ci("success"), historico: [{ sha: "a", titulo: "t", em: S, url: "u", ci: ci("success") }] }, abertos: [], mesclados: [], ...x });
const vivo = (...repos) => ({ lido_em: S, despachante: true, repos });
const status = (x = {}) => ({ ...buildEmptyFactoryStatus("orgfy"), ...x });
const revisao = (estado) => ({ estado, vale: true, por: "esteira", texto: "trocar X", em: S - 600 });

describe("Visão geral viva", () => {
  it("troca os números parados pelos do Forgejo e descarta o painel velho", () => {
    const v = vivo(repo("orgfy/orgfy", { abertos: [pr(1), pr(2, { ci: ci("failure") })], mesclados: [pr(3, { mesclado: S - 60 }), pr(4, { mesclado: S - 3 * 86400 })] }));
    const s = aplicarForgejo(status({ painel: { gerado_em: "2026-12-16T19:40:29Z", andons: { ativo: true, ativos: [{ componente: "merge", motivo: "velho" }] } } }), v, AGORA);
    assert.deepEqual([s.wip.openPrs, s.mergesToday, s.stats.merged7d, s.pullRequests.length], [2, 1, 2, 2]);
    assert.equal(s.painel, null);
    assert.equal(s.launchAgent, "xyz.orgfy.despachante");
    const velho = aplicarForgejo(status({ inProgress: [{ id: "ee08576c", title: "antigo" }, { id: "orgfy/orgfy#9", title: "vivo" }] }), v, AGORA);
    assert.deepEqual(velho.inProgress.map((w) => w.title), ["vivo"]);
  });

  it("checks de merge vêm do CI e da revisão, sem selo nem revisor inventado", () => {
    const [c] = aplicarForgejo(status(), vivo(repo("orgfy/orgfy", { abertos: [pr(1, { revisao: revisao("REQUEST_CHANGES") })] })), AGORA).mergeChecks;
    assert.equal(c.reviewerProvider, "esteira");
    assert.deepEqual(c.checks.map((k) => [k.label, k.state]), [["orgfy/ci 7m 20s", "pass"], ["Revisão", "fail"], ["Sem conflito", "pass"], ["+10 −2", "pass"]]);
  });

  it("sem leitura do Forgejo não mostra PR antigo", () => {
    assert.deepEqual(aplicarForgejo(status({ pullRequests: [{ id: "x" }] }), null, AGORA).pullRequests, []);
  });

  it("diz o estado de cada PR e se dá para mandar corrigir", () => {
    assert.deepEqual([pr(1, { conflito: true }), pr(1, { ci: ci("failure") }), pr(1, { revisao: revisao("REQUEST_CHANGES") }), pr(1, { revisao: revisao("APPROVED") }), pr(1, { ci: ci("pending") }), pr(1)].map((p) => [estadoPr(p).tom, estadoPr(p).corrigir]), [["failed", true], ["failed", true], ["waiting", true], ["done", false], ["running", false], ["running", false]]);
    assert.equal(estadoPr(pr(1, { revisao: { ...revisao("APPROVED"), vale: false } })).rotulo, "espera revisão");
  });

  it("cada empresa vê só o que é dela", () => {
    const v = vivo(repo("orgfy/orgfy"), repo("orgfy/lumen-iptv", { mesclados: [pr(9, { repo: "orgfy/lumen-iptv", mesclado: S - 60 })] }));
    assert.deepEqual(filtrarVivo(v, "lumen-iptv").repos.map((r) => r.repo), ["orgfy/lumen-iptv"]);
    assert.deepEqual(filtrarVivo(v, "growth-studio").repos, []);
  });

  it("erro do comando chega à tela com a mensagem dele", async () => {
    const ctx = { host: { runCommand: async (id, corpo) => { assert.equal(id, "orgfy-forgejo"); assert.equal(JSON.parse(corpo).acao, "liberar"); return JSON.stringify({ ok: false, erro: "Guardado: só começa com a F7 fechada" }); } } };
    await assert.rejects(pedirAoForgejo(ctx, { acao: "liberar", repo: "orgfy/orgfy", numero: 1 }), /Guardado/);
  });
});
