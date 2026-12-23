import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cartoesVivos, janelasAcesas, predios, vizinhosDaHolding, workshopLayout } from "../plugin.js";

const EMPRESAS = [
  { slug: "orgfy", nome: "OrgFy", canal: "c1", agentes: [{ name: "Iris", pubkey: "A1" }, { name: "Lia", pubkey: "a2" }] },
  { slug: "lumen", nome: "Lumen", canal: "c2", agentes: [{ name: "Iris", pubkey: "a1" }, { name: "Dev", pubkey: "a3" }] },
  { slug: "sem", nome: "Sem equipe", agentes: [], agentesTotal: 0 },
];
const TURNOS = { a1: { state: "running", channelId: "C1" }, a3: { state: "error", channelId: "c2" } };

describe("Os prédios são as outras empresas", () => {
  it("cada um conta só quem trabalha no canal dele, e a Torre conta cada agente uma vez", () => {
    assert.deepEqual(vizinhosDaHolding(EMPRESAS, "orgfy", TURNOS).map((v) => [v.slug, v.trabalhando, v.agentes]), [["lumen", 0, 2], ["sem", 0, 0], ["tower", 1, 3]]);
    assert.deepEqual(vizinhosDaHolding(EMPRESAS, "lumen", TURNOS).map((v) => [v.slug, v.trabalhando]), [["orgfy", 1], ["sem", 0], ["tower", 1]]);
    assert.deepEqual(vizinhosDaHolding([], "orgfy", {}), [], "sem leitura da holding não há prédio inventado");
  });

  it("janela acesa é agente trabalhando: ninguém trabalhando, tudo apagado", () => {
    assert.deepEqual([janelasAcesas({ agentes: 10, trabalhando: 0 }, 120), janelasAcesas({ agentes: 10, trabalhando: 5 }, 120), janelasAcesas({ agentes: 200, trabalhando: 1 }, 120), janelasAcesas({ agentes: 2, trabalhando: 9 }, 120)], [0, 60, 1, 120]);
  });

  it("ficam atrás do galpão e não se encostam", () => {
    const l = workshopLayout(4, {}, null), ps = predios(l, vizinhosDaHolding(EMPRESAS, "orgfy", TURNOS));
    for (const [i, p] of ps.entries()) {
      assert.ok(p.z + p.d / 2 < l.bounds.z0, `${p.slug} dentro do galpão`);
      for (const q of ps.slice(i + 1)) assert.ok(Math.abs(p.x - q.x) > (p.w + q.w) / 2, `${p.slug} encosta em ${q.slug}`);
    }
  });
});

describe("Os cartões só mostram número lido", () => {
  const caixa = (id, lugar) => ({ id, numero: 1, titulo: "", lugar, cor: "verde", motivo: "" });
  const e = { caixas: [caixa("a", "rodando"), caixa("b", "fila"), caixa("c", "conserto"), caixa("d", "main")], ideias: 0, naMainHoje: 7, esperandoVoce: 0, main: null, parada: false };
  it("main sem leitura aparece como não lida, e quem espera você só aparece quando existe", () => {
    const c = cartoesVivos(e, 2, 16);
    assert.deepEqual(c.map((x) => [x.chave, x.valor]), [["main", "7"], ["linha", "3"], ["equipe", "2"]]);
    assert.equal(c[0].detalhe, "main ainda não lida");
    assert.equal(c[1].detalhe, "CI 1 de 3 · 1 na fila · 1 no conserto");
    assert.equal(cartoesVivos({ ...e, esperandoVoce: 2 }, 0, 16).at(-1).chave, "voce");
  });
});
