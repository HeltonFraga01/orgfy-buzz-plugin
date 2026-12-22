import assert from "node:assert/strict";
import { it } from "node:test";
import { Linha, workshopLayout } from "../plugin.js";

/** Sorteio com semente: a mesma falha se repete. */
const sorteio = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const LUGARES = ["pronto", "conserto", "fila", "rodando", "revisao", "aprovado", "main"];
const PARADO = { rodando: 2, aprovado: 2 };

it("mudanças ao acaso, no meio de qualquer trajeto: nada salta, um braço por caixa, e tudo chega", () => {
  const layout = workshopLayout(4, {}, null);
  for (let semente = 1; semente <= 60; semente++) {
    const r = sorteio(semente), g = new Linha(), onde = new Map(), dt = [1 / 60, 1 / 30, 1 / 12][semente % 3];
    let t = 0, proxima = 0;
    g.passo(0, false);
    const caixas = () => [...onde].map(([id, lugar]) => ({ id, numero: 1, titulo: "", lugar, cor: "verde", motivo: "" }));
    const conferir = () => {
      const antes = new Map([...g.cena].map(([id, c]) => [id, { ...c.pos }]));
      t += dt;
      g.passo(t, false);
      const bracos = [];
      for (const [id, c] of g.cena) {
        const a = antes.get(id), andou = Math.hypot(c.pos.x - a.x, c.pos.y - a.y, c.pos.z - a.z);
        assert.ok(Number.isFinite(andou) && andou <= 5.5 * dt + 0.02, `semente ${semente}: ${id} andou ${andou.toFixed(3)} em um quadro`);
        if (c.andou > 0 && c.rota[0]?.meio === "braco") bracos.push(c.rota[0].zona);
      }
      assert.equal(new Set(bracos).size, bracos.length, `semente ${semente}: braço com duas caixas`);
    };
    while (t < 40) {
      if (t >= proxima) {
        for (let k = 0; k < 2; k++) {
          const id = `c${Math.floor(r() * 9)}`, lugar = LUGARES[Math.floor(r() * LUGARES.length)];
          if (r() < 0.1) onde.delete(id);
          else if ([...onde.values()].filter((l) => l === lugar).length < (PARADO[lugar] ?? 4)) onde.set(id, lugar);
        }
        g.atualizar(layout, caixas(), false);
        proxima = t + r() * 3;
      }
      conferir();
    }
    for (const fim = t + 90; t < fim && g.ocupada();) conferir();
    assert.equal(g.ocupada(), false, `semente ${semente}: caixa presa no caminho`);
    assert.equal(g.cena.size, onde.size);
    for (const c of g.cena.values()) assert.deepEqual(c.pos, c.destino, `semente ${semente}: fora do lugar`);
  }
});
