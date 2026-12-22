import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CABEM, adaptStatusFor3D, aplicarForgejo, buildEmptyFactoryStatus, caixasNoLugar, placas, sceneOf, sceneSummary, statusEmTodasAsAbas, workshopLayout } from "../plugin.js";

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
function cena(st, telemetria, demo) {
  const a = adaptStatusFor3D(st, [], telemetria, demo);
  let layout;
  const scene = sceneOf({ f: a.f, pipeline: a.pipeline, esteira: a.esteira, sessions: a.sessions, pmSessionId: null, workshopRoster: a.workshopRoster }, null, (d) => (layout = workshopLayout(4, d, null)).stations);
  return { scene, layout };
}

describe("Andar 3D com a linha do Forgejo", () => {
  it("cada PR fica na estação do estado dele, e a caixa abre a ficha certa", () => {
    const st = status();
    assert.deepEqual(st.andar.caixas.map((c) => [c.numero, c.lugar, c.cor]), [[21, "pronto", "papel"], [1, "fila", "espera"], [2, "rodando", "rodando"], [3, "conserto", "vermelho"], [4, "conserto", "vermelho"], [5, "conserto", "espera"], [6, "revisao", "verde"], [7, "aprovado", "verde"]]);
    const ids = new Set(Object.values(st.quadro).flat().map((i) => i.id));
    assert.deepEqual(st.andar.caixas.filter((c) => !ids.has(c.id)), [], "sem o mesmo id do quadro, o clique não abre nada");
    assert.deepEqual([st.andar.ideias, st.andar.naMainHoje, st.andar.esperandoVoce, st.andar.main, st.andar.parada], [1, 1, 1, "verde", false]);
  });

  it("agente ligado sem turno não aparece trabalhando", () => {
    const de = (t) => cena(status(), t).scene.agents.filter((a) => a.role === "builder").map((a) => [a.sessionId, a.status]);
    assert.deepEqual(de(undefined), [["a0", "blocked"], ["a1", "idle"]]);
    const turno = { agentPubkey: AGENTES[1].pubkey, state: "working", startedAt: AGORA, stepLabel: "shell" };
    assert.deepEqual(de({ activeTurns: [turno], byPubkey: { [AGENTES[1].pubkey]: turno } })[1], ["a1", "working"]);
  });

  it("revisor só está na mesa quando há PR para ler", () => {
    const tem = (st) => cena(st).scene.agents.some((a) => a.role === "reviewer");
    assert.deepEqual([tem(status()), tem(status([ABERTOS[0]]))], [true, false]);
  });

  it("caixas não se sobrepõem, ficam dentro do galpão e o excesso só conta na placa", () => {
    const { layout } = cena(status());
    const muitas = Object.keys(CABEM).flatMap((lugar) => Array.from({ length: 9 }, (_, i) => ({ id: `${lugar}${i}`, numero: i, titulo: "", lugar, cor: "verde", motivo: "" })));
    const postas = caixasNoLugar(layout, muitas), b = layout.bounds;
    assert.equal(postas.length, Object.values(CABEM).reduce((a, n) => a + n, 0));
    for (const [i, p] of postas.entries()) {
      assert.ok(p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1, `${p.caixa.id} fora do galpão`);
      for (const q of postas.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.45, `${p.caixa.id} em cima de ${q.caixa.id}`);
    }
    assert.equal(placas(layout, { ...status().andar, caixas: muitas }, 0).find((p) => p.id === "fila").total, 9);
  });

  it("legenda diz os mesmos números e avisa main vermelha e despachante parado", () => {
    assert.equal(sceneSummary(cena(status()).scene), "1 em ideia, 1 pronto, 1 na fila do CI, 1 com CI rodando, 3 no conserto, 1 em revisão, 1 aprovado, 1 na main hoje, 1 esperando você.");
    const ruim = status(ABERTOS, { despachante: false });
    ruim.andar.main = "vermelha";
    assert.match(sceneSummary(cena(ruim).scene), /main está vermelha.*despachante parou/);
  });

  it("sem leitura do Forgejo a cena não inventa trabalho", () => {
    assert.equal(sceneSummary(cena({ ...status(), andar: undefined, quadro: undefined, inProgress: [] }).scene), "Nada na linha agora.");
  });

  it("a simulação passa por fila, CI, conserto, revisão e main sem mexer nos números reais", () => {
    const lugar = (n) => adaptStatusFor3D(status([]), [], undefined, n).esteira.caixas.find((c) => c.titulo === "Demonstração")?.lugar;
    assert.deepEqual(Array.from({ length: 10 }, (_, i) => lugar(i + 1)), [undefined, "pronto", undefined, "fila", "rodando", "conserto", "rodando", "revisao", "aprovado", undefined]);
    assert.equal(adaptStatusFor3D(status([]), [], undefined, null).esteira.naMainHoje, 1);
  });
});
