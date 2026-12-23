import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DISTANCIA, Transito, ruasDaCidade } from "../plugin.js";

const CARRO = 1.06, LARGO = 0.5;
describe("trânsito", () => {
  it("o carro rápido alcança o lento e segue atrás, sem atravessar", () => {
    const lento = { s: 9, ritmo: 1 }, rapido = { s: 0, ritmo: 1.6 }, L = 24, rua = new Transito([{ L, carros: [lento, rapido], esquinas: [] }]);
    let menor = L, colado = 0;
    for (let t = 0; t < 600; t += 1 / 30) { rua.andar(t); const v = (lento.s - rapido.s + L) % L; menor = Math.min(menor, v, L - v); if (v < DISTANCIA + 1.6) colado++; }
    assert.ok(menor >= DISTANCIA - 0.02, `chegou a ${menor.toFixed(2)}`);
    assert.ok(colado > 1000, "o rápido chegou a alcançar o lento");
  });

  it("parado não anda, e a tela que dormiu não dá salto", () => {
    const c = { s: 1, ritmo: 1 }, rua = new Transito([{ L: 20, carros: [c], esquinas: [] }]);
    rua.andar(0); rua.andar(5, true); assert.equal(c.s, 1);
    rua.andar(500); assert.ok(c.s <= 1.1001);
  });

  it("na cidade ninguém se toca, nem na esquina, e ninguém trava", () => {
    const { ruas, carros } = ruasDaCidade(), rua = new Transito(ruas, 0.75), andou = carros.map(() => 0);
    const caixa = ({ vertical, rua: r, volta, onde: { s } }) => { const L = ruas.find((f) => f.carros.some((c) => c === carros.find((k) => k.onde.s === s && k.rua === r).onde)).L, p = (volta ? -1 : 1) * (s - L / 2), d = r + (volta ? -1 : 1) * 0.36; return vertical ? { x: d, z: -p, w: LARGO, h: CARRO } : { x: p, z: d, w: CARRO, h: LARGO }; };
    for (let n = 0; n < 30 * 600; n++) {
      const antes = carros.map((c) => c.onde.s);
      rua.andar(n / 30);
      carros.forEach((c, i) => { andou[i] += Math.max(0, c.onde.s - antes[i]); });
      if (n % 3) continue;
      const cs = carros.map(caixa);
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const a = cs[i], b = cs[j]; assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.h + b.h) / 2, `carros ${i} e ${j} aos ${(n / 30).toFixed(1)} s`); }
    }
    assert.ok(Math.min(...andou) > 60, `o mais lento andou ${Math.min(...andou).toFixed(0)}`);
  });
});
