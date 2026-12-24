import test from "node:test";
import assert from "node:assert/strict";
import { auditAllHostCommandsIntegrity, checksReais, idCurto, kpisVivos, statusEmTodasAsAbas } from "../plugin.js";

const AGORA = Date.parse("2026-12-22T09:00:00-03:00"), s = (h) => AGORA / 1000 - h * 3600;
const pr = (numero, x = {}) => ({ repo: "orgfy/orgfy", numero, titulo: `FM1-X: trabalho ${numero}`, ramo: `ponte/orgfy-orgfy-${numero + 100}`, sha: "a", autor: "agentes", url: "", criado: s(5), mesclado: null, rotulos: [], ci: { estado: "success", checks: [{ nome: "orgfy/ci", estado: "success", texto: "", duracao_s: 110, url: "", em: null }] }, conflito: false, revisao: null, ...x });
const verde = { sha: "m", ci: { estado: "success", checks: [] }, historico: [] };
const vivo = (abertos, mesclados = []) => ({ lido_em: AGORA / 1000, despachante: true, repos: [{ repo: "orgfy/orgfy", main: verde, abertos, mesclados }] });
const card = (n, etapa, x = {}) => ({ id: `orgfy/orgfy#${n}`, titulo: `Card ${n}`, etapa, ...x });
const item = (n) => ({ id: `orgfy/orgfy#${n}`, title: `Card ${n}`, stage: "candidate", step: "intake", attempts: 1 });

test("29 ideias não viram 29 pessoas esperando nem 29 PRs parados", () => {
  const cards = Array.from({ length: 29 }, (_, i) => card(i + 1, "triagem"));
  assert.deepEqual(kpisVivos(vivo([pr(50)]), cards, AGORA), { merges_hoje: 0, precisam_de_voce: 0, naPonte: 0, prs_parados_2h: 1, falhas: 0 });
});

test("só card bloqueado, PR vermelho e main vermelha contam como problema", () => {
  const v = vivo([pr(50, { criado: s(1), ci: { estado: "failure", checks: [] } })], [pr(40, { mesclado: s(2) }), pr(41, { mesclado: s(20) })]);
  v.repos[0].main = { ...verde, ci: { estado: "failure", checks: [] } };
  assert.deepEqual(kpisVivos(v, [card(1, "bloqueado"), { ...card(2, "bloqueado"), id: "orgfy/lumen-iptv#2" }], AGORA), { merges_hoje: 1, precisam_de_voce: 1, naPonte: 0, prs_parados_2h: 0, falhas: 2 });
});

test("card com PR aberto sai de Com agente e aparece uma vez, em Revisando ou na fila", () => {
  const cards = [card(1, "triagem"), card(2, "despacho"), card(3, "executando"), card(150, "executando")];
  const base = { backlog: [1, 2].map(item), inProgress: [3, 150].map(item), kpis: null, forgejoSnapshot: { cards, kpis: { falhas: 36 } } };
  const q = (p) => statusEmTodasAsAbas(base, vivo([p]), AGORA).quadro;
  const a = q(pr(50));
  assert.deepEqual(Object.fromEntries(Object.entries(a).map(([k, l]) => [k, l.map((i) => idCurto(i.id))])), { intake: ["#1"], classify: ["#2"], building: ["#3"], reviewing: ["#50"], merge: [], merged: [] });
  assert.equal(q(pr(50, { revisao: { estado: "APPROVED", vale: true, por: "esteira", texto: "", em: s(1) } })).merge.length, 1);
  assert.equal(statusEmTodasAsAbas(base, vivo([]), AGORA).forgejoSnapshot.kpis.falhas, 0);
});

test("sem leitura do Forgejo o status passa intacto", () => {
  const base = { backlog: [], inProgress: [], forgejoSnapshot: { cards: [] } };
  assert.equal(statusEmTodasAsAbas(base, null, AGORA), base);
});

test("gaveta não inventa check: sem PR a lista é vazia, com PR vem o que o Forgejo disse", () => {
  assert.deepEqual(checksReais(vivo([]), "orgfy/orgfy#481"), []);
  assert.equal(checksReais(vivo([]), "ab".repeat(32)), null);
  const c = checksReais(vivo([pr(50, { conflito: true, revisao: { estado: "REQUEST_CHANGES", vale: true, por: "esteira", texto: "", em: s(1) } })]), "orgfy/orgfy#150");
  assert.deepEqual(c.map((x) => x.state), ["passed", "failed", "failed"]);
  assert.equal(c[0].detail, "Passou em 1m 50s");
});

test("integridade lê pelo próprio host e procura os scripts na pasta certa quando a pasta do usuário só é conhecida depois", async () => {
  const antes = process.env.ORGFY_HOME; process.env.ORGFY_HOME = "/Users/depois";
  const lidos = [];
  const r = await auditAllHostCommandsIntegrity({ host: { lidos, async readFile(p) { this.lidos.push(p); return "x"; } } });
  if (antes === undefined) delete process.env.ORGFY_HOME; else process.env.ORGFY_HOME = antes;
  assert.equal(r.results.filter((x) => x.status === "unreadable").length, 0);
  assert.ok(lidos.length >= 13 && lidos.every((p) => p.startsWith("/Users/depois/.buzz/REPOS/")), lidos[0]);
});
