import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ARQUITETURAS, MATIZES, MUNDO_VERSAO, TERRENOS, LOTE, naMainDaHolding, obraDe, predios, ritmoDe, situacaoDoPredio, vizinhosDaHolding } from "../plugin.js";

const ler = (c) => readFileSync(fileURLToPath(new URL(`../${c}`, import.meta.url)), "utf8");
const MANUAL = ler("docs/MANUAL_DO_MUNDO.md"), PASTA = "src/factory/codeden-floor/floor/";
const empresa = (slug, x = {}) => ({ slug, nome: slug, agentes: [{ name: "A", pubkey: slug }], ...x });
const cidade = (es) => predios(vizinhosDaHolding(es, {}));

describe("Manual do mundo", () => {
  it("manual e código falam da mesma versão e do mesmo catálogo", () => {
    assert.match(MANUAL, new RegExp(`Versão ${MUNDO_VERSAO}\\.`));
    const doManual = MANUAL.split("## Catálogo de prédios")[1].split("## ")[0].match(/^\| `(\w+)`/gm).map((l) => l.slice(3, -1));
    assert.deepEqual(doManual, [...ARQUITETURAS]);
  });

  it("empresa nova ganha prédio e cor sem ninguém desenhar nada, e sempre os mesmos", () => {
    const novas = ["padaria-do-ze", "clinica-sol", "frota-sul", "escola-mar", "agro-norte"].map((s) => empresa(s)), a = cidade(novas), b = cidade(novas);
    assert.deepEqual(a, b);
    const semSede = a.filter((p) => !p.torre);
    assert.equal(semSede.length, novas.length);
    assert.equal(new Set(semSede.map((p) => p.arquitetura)).size, novas.length, "prédios repetidos com catálogo livre");
    assert.equal(new Set(semSede.map((p) => p.matiz)).size, novas.length, "cores repetidas com matiz livre");
    assert.ok(semSede.every((p) => p.arquitetura !== "torre"), "a torre é só da holding");
  });

  it("o cadastro escolhe, e escolha inválida não deixa a empresa sem prédio", () => {
    const [a, b] = cidade([empresa("x", { mundo: { predio: "anel", cor: 12 } }), empresa("y", { mundo: { predio: "castelo" } })]);
    assert.deepEqual([a.arquitetura, a.matiz], ["anel", 12]);
    assert.ok(ARQUITETURAS.includes(b.arquitetura) && b.arquitetura !== "anel");
  });

  it("o estágio do cadastro vira obra, e a cidade cheia não some com ninguém antes da hora", () => {
    assert.deepEqual(["operacional", undefined, "onboarding", "planejado", "congelado"].map(obraDe), ["pronta", "pronta", "construindo", "construindo", "parada"]);
    assert.equal(cidade(Array.from({ length: 20 }, (_, i) => empresa(`e${i}`))).length, TERRENOS.length);
    assert.ok(MATIZES.length >= TERRENOS.length - 1);
  });

  it("no mapa, nenhum prédio encosta em outro e todos cabem na quadra", () => {
    const ps = cidade(Array.from({ length: 11 }, (_, i) => empresa(`e${i}`)));
    assert.equal(ps.length, 12);
    for (const [i, p] of ps.entries()) for (const q of ps.slice(i + 1)) assert.ok(Math.abs(p.x - q.x) > LOTE.w || Math.abs(p.z - q.z) > LOTE.d, `${p.slug} encosta em ${q.slug}`);
  });

  it("os números do mapa só somam o que foi lido", () => {
    const linhas = { a: { naMainHoje: 3 }, b: { naMainHoje: 4 } };
    assert.equal(naMainDaHolding(["a", "b", "c"], (s) => linhas[s] ?? null), 7);
    assert.equal(naMainDaHolding(["c"], () => null), null, "sem leitura não vira zero");
    const [v] = vizinhosDaHolding([empresa("x", { estagio: "onboarding" })], {});
    assert.equal(situacaoDoPredio(v), "em implantação");
  });

  it("a fábrica descansa sem foco ou sem toque, e não congela", () => {
    assert.ok(ritmoDe(0, true) > ritmoDe(0, false));
    assert.equal(ritmoDe(61_000, true), ritmoDe(0, false));
    assert.ok(ritmoDe(1e9, false) > 0);
  });

  it("nenhuma peça nova nasce de quina viva", () => {
    const permitidas = { "mundo.ts": 1, "world.ts": 1 };
    for (const f of ["acabamento", "arquitetura", "lote", "nucleo", "predios", "cidade", "mapa", "mundo", "robo", "transporte", "caixas", "world"].map((n) => `${n}.ts`)) {
      const usos = (ler(PASTA + f).match(/new BoxGeometry\(/g) || []).length;
      assert.ok(usos <= (permitidas[f] ?? 0), `${f}: ${usos} BoxGeometry; use Lote.caixa`);
    }
  });

  it("a skill aponta para o manual e a porta única existe", () => {
    const skill = ler("skills/mundo-orgfy/SKILL.md");
    for (const c of ["docs/MANUAL_DO_MUNDO.md", "src/mundo/index.ts"]) { assert.ok(skill.includes(c)); assert.ok(ler(c).length > 0); }
    assert.ok(readdirSync(fileURLToPath(new URL("../skills/mundo-orgfy", import.meta.url))).includes("SKILL.md"));
  });
});
