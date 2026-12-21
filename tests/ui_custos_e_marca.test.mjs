// FM8-UI-CUSTOS-EIXO-E-MARCA — evita colisão no eixo X (N=30, N=90) e remove Cortexx/NIP-34
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { deveExibirRotuloEixoX } from "../plugin.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bundle = fs.readFileSync(path.resolve(__dirname, "../plugin.js"), "utf8");

describe("FM8-UI-CUSTOS-EIXO-E-MARCA", () => {
  it("nao mantem 'Issues NIP-34 nas pipelines' nem '· Cortexx' no bundle", () => {
    assert.ok(!bundle.includes("Issues NIP-34 nas pipelines"), "bundle ainda cita 'Issues NIP-34 nas pipelines'");
    assert.ok(!bundle.includes("· Cortexx"), "bundle ainda exibe '· Cortexx' no cabecalho");
    assert.ok(bundle.includes("Cards Forgejo na esteira"), "bundle deve exibir 'Cards Forgejo na esteira'");
  });

  it("nunca emite rotulos sobrepostos para N=7, N=10, N=30 e N=90 barras", () => {
    for (const [n, minGap] of [[7, 1], [10, 1], [30, 2], [90, 6]]) {
      const idxs = [];
      for (let i = 0; i < n; i++) {
        if (deveExibirRotuloEixoX(i, n)) idxs.push(i);
      }
      assert.equal(idxs[idxs.length - 1], n - 1, `ultimo rotulo deve aparecer para N=${n}`);
      for (let k = 1; k < idxs.length; k++) {
        const gap = idxs[k] - idxs[k - 1];
        assert.ok(gap >= minGap, `N=${n}: rotulos ${idxs[k - 1]} e ${idxs[k]} proximos demais (gap=${gap} < ${minGap})`);
      }
    }
  });
});
