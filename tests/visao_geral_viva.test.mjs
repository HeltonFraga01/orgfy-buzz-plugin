// FM8-VISAO-GERAL-VIVA: os blocos da Visão geral contam o que está no Forgejo agora, não o que a esteira antiga deixou.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aplicarForgejo, atividade, buildEmptyFactoryStatus, estadoPr, filtrarPrs, filtrarVivo, linhaDeProducao, mapaDeRitmo, montarAlertas, pedirAoForgejo, placarComForgejo, renderAlertas, renderLinha, renderTabelaPrs, sorteados } from "../plugin.js";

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
    assert.deepEqual([pr(1, { conflito: true }), pr(1, { ci: ci("failure") }), pr(1, { revisao: revisao("REQUEST_CHANGES") }), pr(1, { revisao: revisao("APPROVED") }), pr(1, { ci: ci("pending") }), pr(1)].map((p) => [estadoPr(p).tom, estadoPr(p).corrigir]), [["failed", true], ["failed", true], ["waiting", true], ["done", false], ["waiting", false], ["running", false]]);
    const rodando = (fase) => estadoPr(pr(1, { ci: { ...ci("pending"), fase } })).rotulo;
    assert.deepEqual([rodando("fila"), rodando("rodando"), rodando(null)], ["na fila do CI", "CI rodando", "CI sem terminar"]);
    assert.equal(estadoPr(pr(1, { revisao: { ...revisao("APPROVED"), vale: false } })).rotulo, "espera revisor");
  });

  it("cada empresa vê só o que é dela", () => {
    const v = vivo(repo("orgfy/orgfy"), repo("orgfy/lumen-iptv", { mesclados: [pr(9, { repo: "orgfy/lumen-iptv", mesclado: S - 60 })] }));
    assert.deepEqual(filtrarVivo(v, "lumen-iptv").repos.map((r) => r.repo), ["orgfy/lumen-iptv"]);
    assert.deepEqual(filtrarVivo(v, "growth-studio").repos, []);
    const cat = () => ({ forgejo: { prs: [], main: { sha: "errada" }, merges_7d: 0 } });
    const p = placarComForgejo({ categorias: { orgfy: cat(), lumen: cat() } }, v, AGORA).categorias;
    assert.deepEqual([p.lumen.forgejo.merges_7d, p.orgfy.forgejo.merges_7d], [1, 0]);
    assert.notEqual(p.lumen.forgejo.main.sha, p.orgfy.forgejo.main.sha);
  });

  it("alerta o que trava a fábrica, com o PR para agir", () => {
    const quebrada = repo("orgfy/orgfy", { abertos: [pr(7, { ci: ci("failure") })] });
    quebrada.main.ci = ci("failure");
    const turno = { agentPubkey: "h", agentName: "OrgFy Hugo", state: "working", startedAt: AGORA - 50 * 60_000 };
    const a = montarAlertas({ ...vivo(quebrada), despachante: false }, null, [], { activeTurns: [turno] }, null, AGORA);
    assert.deepEqual(a.map((x) => x.area).sort(), ["PR #7", "agente", "despachante", "main"]);
    assert.equal(a.find((x) => x.pr).pr.numero, 7);
    const h = (t, p, ...f) => ({ t, p, f });
    assert.match(JSON.stringify(renderAlertas(h, a, { ocupado: null, agir() {}, livres: ["OrgFy Otto"] }, AGORA)), /Corrigir com….*OrgFy Otto.*Refazer CI/);
  });

  it("avisa fila sem card só quando ninguém trabalha", () => {
    const cards = [{ id: "orgfy/orgfy#1", titulo: "X", etapa: "triagem" }];
    const fila = (t) => montarAlertas(vivo(repo("orgfy/orgfy")), null, cards, { activeTurns: t }, null, AGORA).some((x) => x.id === "fila");
    assert.equal(fila([]), true);
    assert.equal(fila([{ agentPubkey: "a", agentName: "A", state: "working", startedAt: AGORA }]), false);
  });

  it("põe cada coisa na etapa certa da linha e oferece liberar a ideia", () => {
    const kanban = { cards: [{ id: "orgfy/orgfy#1", titulo: "A", etapa: "triagem", prioridade: "p2" }, { id: "orgfy/orgfy#2", titulo: "B", etapa: "triagem", prioridade: "p0" }, { id: "orgfy/lumen-iptv#3", titulo: "C", etapa: "triagem" }] };
    const v = vivo(repo("orgfy/orgfy", { abertos: [pr(5, { ci: { ...ci("pending"), fase: "rodando" } }), pr(6), pr(7, { ci: { ...ci("pending"), fase: "fila" } }), pr(9, { ci: ci("pending") }), pr(10, { ci: ci("failure") }), pr(11, { conflito: true }), pr(12, { revisao: revisao("APPROVED") })], mesclados: [pr(8, { mesclado: S - 60 })] }));
    const l = linhaDeProducao(v, kanban, "orgfy", 2, AGORA);
    assert.deepEqual(l.map((e) => e.total), [2, 0, 2, 2, 1, 2, 1, 1, 1]);
    assert.deepEqual([l[3].nota, l[5].nota], ["1 pode já estar rodando", "1 com CI vermelho, 1 com conflito com a main"]);
    assert.equal(l[0].cards[0].numero, 2);
    assert.match(JSON.stringify(renderLinha((t, p, ...f) => ({ t, p, f }), v, kanban, "orgfy", [], { ocupado: null, agir() {}, livres: [] }, AGORA)), /Liberar para agente/);
  });

  it("ritmo e atividade batem com os PRs", () => {
    const v = vivo(repo("orgfy/orgfy", { mesclados: [pr(1, { mesclado: S - 60 }), pr(2, { mesclado: S - 30 })], abertos: [pr(3, { revisao: revisao("APPROVED") })] }));
    const m = mapaDeRitmo(v, AGORA);
    assert.deepEqual([m.length, m[6].total, m[6].horas[11]], [7, 2, 2]);
    assert.deepEqual(atividade(v).map((e) => e.texto.slice(0, 2)), ["#2", "#1", "#3", "#3"]);
  });

  it("tabela filtra, busca e mostra os mesclados", () => {
    const prs = [pr(1, { ci: ci("failure") }), pr(2, { revisao: revisao("APPROVED") }), pr(3, { conflito: true }), pr(4, { mesclado: S - 60, titulo: "Roteador justo" }), pr(5, { mesclado: S - 600 })];
    const n = (f, b = "") => filtrarPrs(prs, f, b).map((p) => p.numero);
    assert.deepEqual([n("abertos").length, n("aprovados"), n("vermelho"), n("conflito"), n("mesclados"), n("todos").length], [3, [2], [1], [3], [4, 5], 5]);
    assert.deepEqual([n("todos", "roteador"), n("todos", "#5"), n("abertos", "roteador")], [[4], [5], []]);
    const txt = JSON.stringify(renderTabelaPrs((t, p, ...f) => ({ t, p, f }), { prs, filtro: "abertos", busca: "", onFiltro() {}, onBusca() {}, acoes: { ocupado: null, agir() {}, livres: ["OrgFy Otto"] } }));
    assert.match(txt, /Mesclados em 7 dias 2/);
    assert.match(txt, /Corrigir com…/);
  });

  it("erro do comando chega à tela com a mensagem dele", async () => {
    const ctx = { host: { runCommand: async (id, corpo) => { assert.equal(id, "orgfy-forgejo"); assert.equal(JSON.parse(corpo).acao, "liberar"); return JSON.stringify({ ok: false, erro: "Guardado: só começa com a F7 fechada" }); } } };
    await assert.rejects(pedirAoForgejo(ctx, { acao: "liberar", repo: "orgfy/orgfy", numero: 1 }), /Guardado/);
  });

  it("digest e recusas saem do Forgejo, e o auto-merge segue o serviço real", () => {
    const v = { ...vivo(repo("orgfy/orgfy", { abertos: [pr(1, { revisao: revisao("REQUEST_CHANGES") }), pr(2, { revisao: { ...revisao("REQUEST_CHANGES"), em: S - 3 * 86400 } })], mesclados: [pr(3, { mesclado: S - 60 })] })), servicos: [{ nome: "xyz.orgfy.sincronizar-main", faz: "Mescla", estado: "em_espera", saida: null }] };
    const s = aplicarForgejo(status(), v, AGORA);
    assert.deepEqual([s.stats.failedToday, s.lastDigest.mergesToday, s.lastDigest.failuresToday, s.limits.autoMerge], [1, 1, 1, true]);
    v.servicos[0].estado = "falhou";
    assert.equal(aplicarForgejo(status(), v, AGORA).limits.autoMerge, false);
  });

  it("serviço caído vira alerta; serviço em espera não", () => {
    const v = { ...vivo(repo("orgfy/orgfy")), servicos: [{ nome: "a", faz: "Faz A", estado: "em_espera", saida: null }, { nome: "b", faz: "Faz B", estado: "falhou", saida: "1" }, { nome: "c", faz: "Faz C", estado: "ausente", saida: null }] };
    assert.deepEqual(montarAlertas(v, null, [], undefined, null, AGORA).filter((x) => x.area === "serviço").map((x) => x.texto), ["b terminou com erro 1. Faz B", "c não está instalado. Faz C"]);
  });

  it("sorteio pega um em dez e os grandes, sempre os mesmos", () => {
    const v = vivo(repo("orgfy/orgfy", { mesclados: [pr(10, { mesclado: S - 5 }), pr(11, { mesclado: S - 4 }), pr(12, { mesclado: S - 3, mais: 900 })] }));
    assert.deepEqual(sorteados(v).map((p) => p.numero), [12, 10]);
    assert.deepEqual(sorteados(null), []);
  });
});

describe("PR com agente na fila de lease", () => {
  it("aparece como 'em correção com NOME' em vez de sumir dos pontos de atencao", () => {
    const v = { ...vivo(repo("orgfy/orgfy", { abertos: [pr(1, { revisao: revisao("REQUEST_CHANGES") }), pr(2, { revisao: revisao("REQUEST_CHANGES") })] })), filaLease: { "orgfy/orgfy#1": "OrgFy Atlas" } };
    const alertas = montarAlertas(v, null, [], undefined, null, AGORA);
    const um = alertas.find((x) => x.area === "PR #1");
    assert.ok(um, "PR #1 com agente na fila de lease deve aparecer");
    assert.match(um.texto, /em correção com OrgFy Atlas/);
    assert.equal(um.tom, "waiting");
    assert.equal(alertas.filter((x) => x.area === "PR #2").length, 1);
  });
});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PAINEL = path.join(path.dirname(fileURLToPath(import.meta.url)), "../scripts/forgejo_painel.py");

describe("servico aposentado nao volta à lista", () => {
  it("com.orgfy.fila-ci nao esta na lista SERVICOS do painel", () => {
    const texto = fs.readFileSync(PAINEL, "utf8");
    assert.ok(!texto.includes("com.orgfy.fila-ci"), "com.orgfy.fila-ci nao pode constar da lista SERVICOS do forgejo_painel.py");
  });
});
