import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// SPECSFY: FM12-3 (AC-007 instrução sem esteira antiga; AC-008 cabe no limite; AC-009 cita as seis regras)
const INSTRUCAO_PATH = new URL("../src/agents/instrucao.ts", import.meta.url).pathname;
const REGISTRO_PATH = new URL("../src/tools/registry.ts", import.meta.url).pathname;

const TERMOS_ANTIGOS = [
  "push relay",
  "gate:qa",
  "buzz__repo",
  "molde_v4.py",
  "Esteira OrgFy v13.5",
];

// Seis regras que o texto do turno deve citar (card FM12-3).
const SEIS_REGRAS = ["L-01", "L-22", "L-41", "L-90", "card V4", "prova negativa"];

function lerInstrucao() {
  return readFileSync(INSTRUCAO_PATH, "utf8");
}

function lerRegistro() {
  return readFileSync(REGISTRO_PATH, "utf8");
}

describe("instrucao do turno (FM12-3)", () => {
  it("AC-007: nao cita nenhum termo da esteira antiga", () => {
    const texto = lerInstrucao();
    for (const termo of TERMOS_ANTIGOS) {
      assert.ok(!texto.includes(termo), `termo antigo ainda presente: ${termo}`);
    }
  });

  it("AC-008: cabe no limite de 1200 caracteres", () => {
    const texto = lerInstrucao();
    assert.ok(texto.length <= 1200, `instrucao com ${texto.length} chars, limite 1200`);
  });

  it("AC-009: cita as seis regras do card", () => {
    const texto = lerInstrucao();
    for (const regra of SEIS_REGRAS) {
      assert.ok(texto.includes(regra), `regra ausente: ${regra}`);
    }
  });

  it("AC-009: nomes de ferramenta citados existem no registro do plugin", () => {
    const texto = lerInstrucao();
    const registro = lerRegistro();
    const citados = [...texto.matchAll(/orgfy_[a-z_]+/g)].map((m) => m[0]);
    for (const nome of citados) {
      assert.ok(
        registro.includes(`name: "${nome}"`) || registro.includes(`'${nome}'`),
        `ferramenta citada nao registrada: ${nome}`,
      );
    }
  });

  it("prova negativa: devolver 'git push relay' ao texto faz o teste falhar", () => {
    const texto = lerInstrucao();
    assert.ok(!texto.includes("git push relay"), "prova negativa: push relay nao deve estar no texto");
  });
});
