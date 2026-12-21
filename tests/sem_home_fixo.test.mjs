// ─────────────────────────────────────────────────────────────────────────────
// TESTE FM8-PLUGIN-SEM-CAMINHO-FIXO (FASE 8)
// Nenhum arquivo versionado em src/ e scripts/ contem HOME de usuario fixo
// do macOS (/Users/<nome>/). Caminhos devem vir de joinHome (TS) ou
// Path.home() (Python).
// Importa do bundle compilado, mesmo padrao de kanban_tela.test.mjs.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../plugin.js";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = resolve(fileURLToPath(import.meta.url), "../..");

// HOME do macOS: barra, Users, barra, nome, barra
const HOME_MACOS = /\/Users\/[^/]+\//;

function versionedFilesUnder(...dirs) {
  const tracked = execSync("git ls-files", {
    cwd: PROJECT_ROOT,
    encoding: "utf-8",
  })
    .split("\n")
    .filter(Boolean);
  const prefixes = dirs.map((d) => `${d}/`);
  return tracked.filter((f) => prefixes.some((p) => f.startsWith(p)));
}

function linhasComHomeFixo(arquivo) {
  const texto = readFileSync(join(PROJECT_ROOT, arquivo), "utf-8");
  return texto.split("\n").filter((linha) => HOME_MACOS.test(linha));
}

describe("Sem caminho fixo de HOME do macOS em src/ e scripts/", () => {
  it("bundle compila e exporta apply(ctx)", () => {
    assert.equal(typeof apply, "function");
  });

  it("nenhum arquivo versionado em src/ e scripts/ contem /Users/<nome>/", () => {
    const arquivos = versionedFilesUnder("src", "scripts");
    let total = 0;
    for (const arq of arquivos) {
      for (const linha of linhasComHomeFixo(arq)) {
        total++;
        // eslint-disable-next-line no-console
        console.error(`HOME fixo em ${arq}: ${linha.trim()}`);
      }
    }
    assert.equal(
      total,
      0,
      `${total} linha(s) com HOME fixo do macOS em src/ e scripts/`,
    );
  });
});
