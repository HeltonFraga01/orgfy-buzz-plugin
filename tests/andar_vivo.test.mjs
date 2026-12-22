import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CABEM, aplicarForgejo, buildEmptyFactoryStatus, caixasNoLugar, placas, statusEmTodasAsAbas, workshopLayout } from "../plugin.js";

const AGORA = new Date(2026, 11, 22, 12, 0, 0).getTime(), S = AGORA / 1000;
const ci = (estado, fase) => ({ estado, fase, checks: [{ nome: "orgfy/ci", estado, texto: "", duracao_s: null, url: "", em: S }] });
const pr = (numero, x = {}) => ({ repo: "orgfy/orgfy", numero, titulo: `FM1-X — caso ${numero}`, ramo: "r", sha: "s", autor: "agentes", url: "u", criado: S - 7200, mesclado: null, rotulos: [], ci: ci("success"), conflito: false, tentativas: 1, revisao: null, ...x });
const rev = (estado) => ({ estado, vale: true, por: "esteira", texto: "", em: S - 60 });
const ABERTOS = [pr(1, { ci: ci("pending", "fila") }), pr(2, { ci: ci("pending", "rodando") }), pr(3, { ci: ci("failure") }), pr(4, { conflito: true }), pr(5, { revisao: rev("REQUEST_CHANGES") }), pr(6), pr(7, { revisao: rev("APPROVED") })];
const CARDS = [["triagem", 20], ["despacho", 21], ["executando", 22], ["bloqueado", 23]].map(([etapa, n]) => ({ id: `orgfy/orgfy#${n}`, titulo: `Card ${n}`, etapa, executor: etapa === "executando" ? "OrgFy Lia" : null, motivo_bloqueio: null }));
const AGENTES = [["OrgFy Lia", "frontend"], ["OrgFy Otto", "backend"]].map(([name, papel], i) => ({ agentKey: `a${i}`, pubkey: String(i + 1).repeat(64), name, papel, model: "m", provider: "p", running: true, inBuzz: true }));

function status(abertos = ABERTOS, x = {}) {
  const v = { lido_em: S, despachante: true, repos: [{ repo: "orgfy/orgfy", main: { sha: "a", ci: ci("success"), historico: [{ sha: "a", titulo: "t", em: S, url: "u", ci: ci("success") }] }, abertos, mesclados: [pr(9, { mesclado: S - 60 })] }], ...x };
  const s = { ...buildEmptyFactoryStatus("orgfy"), forgejoSnapshot: { cards: CARDS }, backlog: CARDS.map((c) => ({ id: c.id, title: c.titulo, stage: "candidate", step: "intake" })), tenantManifest: { nome: "OrgFy", agentes: AGENTES } };
  return statusEmTodasAsAbas(aplicarForgejo(s, v, AGORA), v, AGORA);
}

describe("Andar 3D com a linha do Forgejo", () => {
  it("cada PR fica na estação do estado dele, e a caixa abre a ficha certa", () => {
    const st = status();
    assert.deepEqual(st.andar.caixas.map((c) => [c.numero, c.lugar, c.cor]), [[21, "pronto", "papel"], [1, "fila", "espera"], [2, "rodando", "rodando"], [3, "conserto", "vermelho"], [4, "conserto", "vermelho"], [5, "conserto", "espera"], [6, "revisao", "verde"], [7, "aprovado", "verde"]]);
    const ids = new Set(Object.values(st.quadro).flat().map((i) => i.id));
    assert.deepEqual(st.andar.caixas.filter((c) => !ids.has(c.id)), [], "sem o mesmo id do quadro, o clique não abre nada");
    assert.deepEqual([st.andar.ideias, st.andar.naMainHoje, st.andar.esperandoVoce, st.andar.main, st.andar.parada], [1, 1, 1, "verde", false]);
  });

  it("caixas não se sobrepõem, ficam dentro do galpão e o excesso só conta na placa", () => {
    const layout = workshopLayout(4, {}, null);
    const muitas = Object.keys(CABEM).flatMap((lugar) => Array.from({ length: 9 }, (_, i) => ({ id: `${lugar}${i}`, numero: i, titulo: "", lugar, cor: "verde", motivo: "" })));
    const postas = caixasNoLugar(layout, muitas), b = layout.bounds;
    assert.equal(postas.length, Object.values(CABEM).reduce((a, n) => a + n, 0));
    for (const [i, p] of postas.entries()) {
      assert.ok(p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1, `${p.caixa.id} fora do galpão`);
      for (const q of postas.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.45, `${p.caixa.id} em cima de ${q.caixa.id}`);
    }
    assert.equal(placas(layout, { ...status().andar, caixas: muitas }, 0).find((p) => p.id === "fila").total, 9);
  });
});
