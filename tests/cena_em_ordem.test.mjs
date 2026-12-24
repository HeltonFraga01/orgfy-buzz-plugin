import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { FloorMotion, Linha, adaptStatusFor3D, buildEmptyFactoryStatus, encenar, mesasDosCards, sceneOf, vagasPara, workshopLayout } from "../plugin.js";

const AGENTE = { agentKey: "a0", pubkey: "1".repeat(64), name: "OrgFy Otto", papel: "backend", model: "m", provider: "p", running: true, inBuzz: true };
const NA_MAIN = Array.from({ length: 17 }, (_, i) => ({ id: `m${i}`, numero: i + 1, titulo: "", lugar: "main", cor: "verde", motivo: "" }));
const status = { ...buildEmptyFactoryStatus("orgfy"), andar: { caixas: NA_MAIN, comAgente: [], ideias: 0, naMainHoje: 17, esperandoVoce: 0, main: "verde", parada: false }, tenantManifest: { nome: "OrgFy", agentes: [AGENTE] } };

/** Roda a simulação da tela, passo a passo, e anota onde a caixa e o agente estiveram. */
function contar(passos) {
  const linha = new Linha(), motion = new FloorMotion(), diario = [];
  let t = 1, seating = null, layout = null;
  linha.passo(t, false);
  for (const passo of passos) {
    const a = adaptStatusFor3D(status, [], undefined, passo);
    const scene = sceneOf({ f: a.f, pipeline: a.pipeline, esteira: a.esteira, sessions: a.sessions, pmSessionId: null, workshopRoster: a.workshopRoster }, seating, (d) => (layout = workshopLayout(4, d, vagasPara(a.esteira, layout?.vagas))).stations);
    seating = scene.seating;
    const mesas = mesasDosCards(scene, layout);
    linha.atualizar(layout, [...a.esteira.caixas, ...a.esteira.comAgente.filter((c) => mesas.has(c.id))], false, mesas);
    const inicio = t;
    let antes = linha.cena.get("demo-cycle-card-01")?.pos;
    do {
      t += 1 / 30;
      const quadros = encenar(linha, motion, scene, layout, t), c = linha.cena.get("demo-cycle-card-01"), otto = quadros.find((q) => q.agent.sessionId === "a0");
      linha.passo(t, false);
      const salto = antes ? Math.hypot(c.pos.x - antes.x, c.pos.y - antes.y, c.pos.z - antes.z) : 0;
      antes = { ...c.pos };
      diario.push({ passo, s: t - inicio, mao: c.mao, onde: c.onde, pos: antes, salto, otto: { x: otto.x, z: otto.z, segura: otto.carry }, entrou: linha.entrouNaMain(), livre: linha.noLugar(c), destino: c.destino });
    } while ((linha.ocupada() || motion.busy(t)) && t - inicio < 90);
    assert.ok(t - inicio < 60, `passo ${passo} não terminou`);
  }
  return diario;
}

describe("A cena conta a história na ordem", () => {
  const d = contar([1, 2, 3, 4, 5, 8, 9, 10]), do_ = (p) => d.filter((x) => x.passo === p);

  it("o agente levanta, vai até a bancada, e o card volta nas mãos dele até a mesa", () => {
    const busca = do_(3), mesa = busca[0].otto, bancada = busca[0].pos;
    const pegou = busca.find((x) => x.mao === "leva");
    assert.ok(pegou, "alguém pegou o card");
    assert.ok(busca.filter((x) => x.s < pegou.s).every((x) => Math.hypot(x.pos.x - bancada.x, x.pos.z - bancada.z) < 0.01), "o card espera parado até o agente chegar");
    assert.ok(Math.hypot(pegou.otto.x - bancada.x, pegou.otto.z - bancada.z) < 1.2, "pega de perto, e não do outro lado do salão");
    assert.ok(busca.some((x) => x.mao === "leva" && x.otto.segura === "crate"), "volta com as mãos ocupadas");
    const fim = busca.at(-1);
    assert.deepEqual([fim.pos, fim.livre], [fim.destino, true], "o card termina na mesa");
    assert.ok(Math.hypot(fim.otto.x - mesa.x, fim.otto.z - mesa.z) < 0.05, "e o agente, na cadeira dele");
  });

  it("o PR nasce na mesa em que o card estava", () => {
    const mesa = do_(3).at(-1).pos, primeiro = do_(4)[0].pos;
    assert.ok(Math.hypot(primeiro.x - mesa.x, primeiro.y - mesa.y, primeiro.z - mesa.z) < 0.3);
  });

  it("a caixa nunca some nem salta, do começo ao fim", () => {
    const pior = Math.max(...d.map((x) => x.salto));
    assert.ok(pior < 0.4, `saltou ${pior.toFixed(2)}`);
  });

  it("o caminhão só é chamado com a caixa guardada no estoque", () => {
    const chamadas = d.filter((x) => x.entrou);
    assert.equal(chamadas.length, 1);
    assert.deepEqual([chamadas[0].passo, chamadas[0].onde, chamadas[0].pos], [10, "ship", chamadas[0].destino]);
    assert.ok(chamadas[0].s > 3, "e isso leva alguns segundos depois do dado mudar");
    assert.match(readFileSync(new URL("../src/factory/codeden-floor/floor/world.ts", import.meta.url), "utf8"), /if \(this\.caixas\.linha\.entrouNaMain\(\)\) this\.mundo\?\.parte\(t\);/);
  });

  it("sem ninguém para buscar, as máquinas levam o card até a mesa", () => {
    const layout = workshopLayout(4, {}, null), g = new Linha(), c = (lugar) => ({ id: "x", numero: 1, titulo: "", lugar, cor: "papel", motivo: "" });
    g.atualizar(layout, [c("pronto")], false);
    g.atualizar(layout, [c("agente")], false);
    let t = 0;
    for (g.passo(0, false); t < 40 && g.ocupada(); t += 1 / 30) g.passo(t, false);
    assert.ok(t > 6 && t < 40);
    assert.deepEqual([g.cena.get("x").onde, g.cena.get("x").pos], ["bench", g.cena.get("x").destino]);
  });
});
