import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { ShaderLib } from "three";
import { APARENCIA_PADRAO, Folego, Kit, Luminarias, NITIDEZ, aparenciaDe, luminariasDe, pontosDeLuz } from "../plugin.js";

const raiz = new URL("../src/", import.meta.url), ler = (c) => readFileSync(new URL(c, raiz), "utf8");

describe("Cena leve", () => {
  it("a tela 3D diz a própria largura: sem isso ela sai maior que a casa e as etiquetas descolam", () => {
    const palco = ler("factory/codeden-floor/floor/stage.ts");
    assert.match(palco, /ESTILO_DA_TELA = "[^"]*inset:0;width:100%;height:100%/);
    assert.match(palco, /canvas\.style\.cssText = ESTILO_DA_TELA;/);
    assert.doesNotMatch(palco, /canvas\.className/, "classe do CodeDen não existe no app");
  });

  it("a rua fica, sem carro de enfeite", () => {
    const pasta = "factory/codeden-floor/floor/";
    for (const f of [...readdirSync(new URL(pasta, raiz)).map((n) => pasta + n), "factory/torre/cenario.ts"]) assert.doesNotMatch(ler(f), /montarCarro|Transito|m\.carros/, f);
    assert.match(ler(`${pasta}mundo.ts`), /this\.caminhao/, "o caminhão mostra o merge e continua");
  });

  it("máquina que não acompanha perde um degrau de nitidez por vez, e a que acompanha não perde nada", () => {
    const boa = new Folego(), fraca = new Folego();
    for (let i = 0; i < 500; i++) boa.quadro(i % 10 ? 16 : 45);
    assert.equal(boa.nitidez, NITIDEZ[0], "um engasgo solto não conta");
    for (let i = 0; i < 40; i++) { for (let j = 0; j < 15; j++) boa.quadro(48); boa.descansa(); }
    assert.equal(boa.nitidez, NITIDEZ[0], "vários engasgos curtos, com a câmera parando entre eles, não somam");
    let trocas = 0;
    for (let i = 0; i < 500; i++) if (fraca.quadro(48)) trocas++;
    assert.deepEqual([trocas, fraca.nitidez], [NITIDEZ.length - 1, NITIDEZ.at(-1)]);
  });

  it("à noite o salão tem uma fileira de luminárias numa conta só, e de dia nada acende", () => {
    const salao = { x0: 0, x1: 29, y0: 0, y1: 1.6, z0: -4, z1: 2 }, l = new Luminarias(), xs = pontosDeLuz(salao);
    assert.equal(xs.length, 10);
    assert.ok(xs[0] > 0 && xs.at(-1) < 29);
    l.acender([salao], [1, 0.9, 0.7], 4);
    assert.deepEqual([l.uniforms.uLumN.value, l.uniforms.uLumB.value[0].z], [1, 2.9], "o material repete no mesmo passo dos aparelhos");
    l.acender([], [1, 1, 1], 4);
    assert.equal(l.uniforms.uLumN.value, 0);
    assert.doesNotMatch(ler("factory/codeden-floor/floor/lights.ts"), /PointLight/, "lâmpada do motor pesa em todo pixel");
  });

  it("a luz chega de verdade ao material: o sombreador do three recebe a conta e as luminárias daquela cena", () => {
    const cena = {}, outra = {}, s = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    new Kit().matte([1, 1, 1]).onBeforeCompile(s, cena);
    assert.match(s.vertexShader, /vLum = \(modelMatrix \* pLum\)\.xyz/);
    assert.match(s.fragmentShader, /#include <lights_fragment_end>\nif \(uLumN > 0\) reflectedLight\.directDiffuse \+= /);
    luminariasDe(cena).acender([{ x0: 0, x1: 6, y0: 0, y1: 2, z0: 0, z1: 4 }], [1, 1, 1], 4);
    assert.equal(s.uniforms.uLumN.value, 1, "acender depois alcança o material já montado");
    assert.equal(luminariasDe(outra).uniforms.uLumN.value, 0, "e não vaza para outra cena");
  });

  it("o androide cabe no orçamento de malha", () => {
    const total = Object.values(aparenciaDe(APARENCIA_PADRAO).pecas()).reduce((s, g) => s + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
    assert.ok(total < 11_000, `${total} triângulos`);
  });
});
