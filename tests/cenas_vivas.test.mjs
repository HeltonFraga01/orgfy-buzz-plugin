import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { aplicarForgejo, buildEmptyFactoryStatus, caixasDoAndar, caminho, cartoes, linhaDaEmpresa, numerosDaLinha, statusEmTodasAsAbas } from "../plugin.js";

const AGORA = new Date(2026, 11, 22, 12, 0, 0).getTime(), S = AGORA / 1000;
const ci = (estado, fase) => ({ estado, fase, checks: [] });
const pr = (repo, numero, x = {}) => ({ repo, numero, titulo: `PR ${numero}`, ramo: "r", sha: "s", autor: "a", url: "u", criado: S - 600, mesclado: null, rotulos: [], ci: ci("success"), conflito: false, tentativas: 1, revisao: null, ...x });
const repo = (nome, main, abertos, mesclados = []) => ({ repo: nome, main: { sha: "a", ci: main, historico: [] }, abertos, mesclados });
const V = { lido_em: S, despachante: true, repos: [
  repo("orgfy/orgfy", ci("pending", "rodando"), [pr("orgfy/orgfy", 1, { ci: ci("pending", "fila") }), pr("orgfy/orgfy", 2, { ci: ci("failure") })], [pr("orgfy/orgfy", 3, { mesclado: S - 60 })]),
  repo("orgfy/lumen-iptv", ci("success"), [pr("orgfy/lumen-iptv", 7)]),
] };
const CARDS = [["orgfy/orgfy#20", "triagem", "bug"], ["orgfy/orgfy#21", "despacho", "execucao"], ["orgfy/lumen-iptv#5", "triagem", "seguranca"]].map(([id, etapa, tipo]) => ({ id, titulo: id, etapa, tipo, prioridade: "p1", executor: null }));
const totais = (e) => numerosDaLinha(e, 0).map((n) => n.total);

describe("Fábrica, Mirante e Torre contam a mesma história", () => {
  it("o andar da empresa aberta tem a mesma linha da fábrica dela", () => {
    const vivo = { ...V, repos: [V.repos[0]] }, s = { ...buildEmptyFactoryStatus("orgfy"), forgejoSnapshot: { cards: CARDS }, backlog: CARDS.map((c) => ({ id: c.id, title: c.titulo, stage: "candidate", step: "intake" })) };
    const fabrica = statusEmTodasAsAbas(aplicarForgejo(s, vivo, AGORA), vivo, AGORA).andar, andar = linhaDaEmpresa(V, CARDS, "orgfy", AGORA);
    assert.deepEqual(andar, fabrica);
    assert.deepEqual(totais(andar), [1, 1, 1, 0, 1, 1, 0, 0, 1]);
  });

  it("cada empresa só vê o que é dela, o Conselho vê tudo, e sem repositório não há linha", () => {
    assert.deepEqual(linhaDaEmpresa(V, CARDS, "lumen-iptv", AGORA).caixas.map((c) => c.id), ["orgfy/lumen-iptv#5", "orgfy/lumen-iptv#7"]);
    const soma = totais(linhaDaEmpresa(V, CARDS, "orgfy", AGORA)).map((n, i) => n + totais(linhaDaEmpresa(V, CARDS, "lumen-iptv", AGORA))[i]);
    assert.deepEqual(totais(linhaDaEmpresa(V, CARDS, "board", AGORA)), soma);
    assert.equal(linhaDaEmpresa(V, CARDS, "saas-tributario", AGORA), null);
    assert.equal(linhaDaEmpresa(null, CARDS, "orgfy", AGORA), null);
  });

  it("telão: o que não foi lido aparece como traço, nunca como número", () => {
    const andar = { slug: "saas-tributario", estagio: "planejado", agentesCount: 0, workingCount: 0, linha: null };
    for (const modo of [1, 2, 3]) assert.deepEqual(cartoes(andar, modo, null, null).map((c) => c.v), ["—", "—", "—"], `modo ${modo}`);
    assert.deepEqual(cartoes({ ...andar, isBoard: true }, 0, undefined, null).map((c) => c.v), ["0", "—", "—"]);
    const vivo = { ...andar, slug: "orgfy", linha: linhaDaEmpresa(V, CARDS, "orgfy", AGORA) };
    assert.deepEqual(cartoes(vivo, 1).map((c) => c.v), ["1/3", "1", "0"]);
    assert.deepEqual(cartoes(vivo, 2).map((c) => c.v), ["1", "RODANDO", "0"]);
    assert.deepEqual(cartoes(vivo, 0).map((c) => c.v), ["0", "2", "1"], "a rodada da main não conta como PR");
  });

  it("nenhum texto de enfeite sobrou nas cenas", () => {
    for (const f of ["HoldingTower3DCanvas.tsx", "torre/telao.ts", "codeden-floor/floor/lookout.ts", "codeden-floor/scene/lookout.ts"]) {
      const fonte = readFileSync(new URL(`../src/factory/${f}`, import.meta.url), "utf8");
      for (const x of ["PAUTA-0002", "100% LIVE", "99.9%", "96%+", ">75%", "MRR", "PROTOCOLO A2A", "Conselho CTO", "PR #${i + 1}", "CFO / EVM"]) assert.ok(!fonte.includes(x), `${f} ainda diz "${x}"`);
    }
  });

  it("no andar, a caixa vai pela esteira e volta pelo alto, sem sobrepor nem saltar", () => {
    const caixas = ["ideia", "fila", "conserto", "main"].flatMap((lugar) => Array.from({ length: 12 }, (_, i) => ({ id: `${lugar}${i}`, numero: i + 1, titulo: "", lugar, cor: "verde", motivo: "" })));
    const e = { caixas, ideias: 12, naMainHoje: 12, esperandoVoce: 0, main: null, parada: false }, postas = caixasDoAndar(e);
    assert.equal(postas.length, 32);
    assert.equal(postas.at(-1).caixa.id, "main11", "da main ficam as mais novas");
    for (const [i, a] of postas.entries()) for (const b of postas.slice(i + 1)) assert.ok(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) > 0.35 || Math.abs(a.pos.y - b.pos.y) > 0.2, `${a.caixa.id} em cima de ${b.caixa.id}`);
    const [ida] = caixasDoAndar({ ...e, caixas: [caixas[12]] }, new Map([["fila0", 3]])), [volta] = caixasDoAndar({ ...e, caixas: [caixas[24]] }, new Map([["conserto0", 5]]));
    for (const c of [ida, volta]) {
      let antes = caminho(c, 0), alto = 0;
      for (let t = 0; t < 5; t += 1 / 30) { const q = caminho(c, t); assert.ok(Math.hypot(q.x - antes.x, q.y - antes.y, q.z - antes.z) < 0.25, "saltou"); alto = Math.max(alto, q.y); antes = q; }
      assert.deepEqual([antes.x, antes.y, antes.z], [c.pos.x, c.pos.y, c.pos.z]);
      assert.equal(alto > 0.8, c === volta, "só a volta usa o trilho");
    }
  });
});
