import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";

/** Largura mínima da janela em que nada pode passar da borda (card FM8-VISUAL-22). */
const LARGURA_MIN = 300;

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");

describe("Acabamento: painel e doca", () => {
  it("topo do painel não transborda em 300px (nada passa da borda)", () => {
    const fonte = ler("../src/factory/codeden-floor/PainelVivo.tsx");

    // O container de cartões tem maxWidth = calc(100% - Cpx). Em 300px, C deve ser <= 300.
    const match = fonte.match(/maxWidth:\s*`calc\(100% - \${\(p\.estreito \? (\d+) : (\d+)\) \+ p\.recuo}px\)`/);
    assert.ok(match, "PainelVivo.tsx deve definir maxWidth do container de cartões");
    const cestr = Number(match[1]); // constante quando estreito (janela estreita: onde ocorre o defeito)
    assert.ok(cestr <= LARGURA_MIN, `PainelVivo: constante estreito ${cestr}px > ${LARGURA_MIN}px (transborda em janelas estreitas)`);
  });

  it("canteiro entre a vaga da doca e a rua tem piso da doca (não grama; meio-fio só na rua)", () => {
    const fonte = ler("../src/factory/codeden-floor/floor/mundo.ts");

    // O mundo.ts deve criar um passeio cobrindo o canteiro entre o portão da doca e a rua.
    assert.ok(fonte.includes("canteiroZInicial"), "mundo.ts deve calcular canteiroZInicial (fim do portão da doca)");
    assert.ok(fonte.includes("canteiroZFim"), "mundo.ts deve calcular canteiroZFim (início da rua)");
    assert.ok(
      fonte.includes("chao.caixa(passeio") && fonte.includes("canteiroZInicial") && fonte.includes("canteiroZFim"),
      "mundo.ts deve chamar chao.caixa(passeio, ...) cobrindo o intervalo [canteiroZInicial, canteiroZFim]"
    );
    // O meio-fio (guia) permanece nos segmentos de calçada.
    const guiaChamadas = (fonte.match(/chao\.caixa\(guia/g) || []).length;
    assert.ok(guiaChamadas >= 2, `mundo.ts deve manter guia (meio-fio) nos segmentos de calçada; encontrou ${guiaChamadas}`);
  });
});
