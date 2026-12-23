// Defeito: AUD-E-C7 — o prompt do plugin mandava emitir "GATE: OBSOLETO — FECHAR PR",
// formato que o leitor único de GATE (ferramentas/esteira/gate_verifier.py) não reconhece.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PLUGIN_ROOT, localizarRepoOrgfy, MOTIVO_SEM_ORGFY, lerTexto, listarFontes } from "./_orgfy_repo.mjs";

/** Regexes do leitor único (AUD2-B11), lidas da fonte de verdade no orgfy. */
function regexesDoLeitor(repo) {
  const py = fs.readFileSync(path.join(repo, "ferramentas", "esteira", "gate_verifier.py"), "utf8");
  const pegar = (nome) => {
    const m = py.match(new RegExp(`${nome}\\s*=\\s*re\\.compile\\(\\s*r"([^"]+)"`));
    assert.ok(m, `${nome} não encontrada em gate_verifier.py`);
    return new RegExp(m[1]);
  };
  const aceito = pegar("GATE_ACEITO_RE");
  const recusado = pegar("GATE_RECUSADO_RE");
  const vereditos = new Set(
    [aceito.source, recusado.source].map((s) => (s.match(/GATE:\\s\*(\w+)/) || [])[1]).filter(Boolean)
  );
  return { aceito, recusado, vereditos };
}

const PR = "a".repeat(64);
const SHA = "b".repeat(40);
function preencher(modelo) {
  return modelo
    .replace(/<revisor>/g, "OrgFy Teo")
    .replace(/<id-64>|<pr-id-64>|<pr_id>/g, PR)
    .replace(/<sha-40>|<sha>/g, SHA);
}

test("AUD-E-C7: todo veredito 'GATE: X' citado no plugin é um que o leitor reconhece", (t) => {
  const repo = localizarRepoOrgfy();
  if (!repo) return t.skip(MOTIVO_SEM_ORGFY);
  const { vereditos } = regexesDoLeitor(repo);
  assert.ok(vereditos.size > 0, "não consegui ler os vereditos de gate_verifier.py");
  const arquivos = [...listarFontes("src"), path.join(PLUGIN_ROOT, "plugin.js")];
  const estranhos = [];
  for (const arq of arquivos) {
    for (const linha of fs.readFileSync(arq, "utf8").split("\n")) {
      for (const m of linha.matchAll(/GATE:\s*([A-Za-zÀ-ÿ]+)/g)) {
        if (/INICIANDO\s+$/.test(linha.slice(0, m.index))) continue; // banner de log local, não é veredito
        if (!vereditos.has(m[1].toLowerCase())) estranhos.push(`${path.relative(PLUGIN_ROOT, arq)}: GATE: ${m[1]}`);
      }
    }
  }
  assert.deepEqual([...new Set(estranhos)], []);
});

test("AUD-E-C7: o prompt do Revisor só manda emitir GATE no formato normativo do leitor", (t) => {
  const repo = localizarRepoOrgfy();
  if (!repo) return t.skip(MOTIVO_SEM_ORGFY);
  const { aceito, recusado } = regexesDoLeitor(repo);
  const linha = lerTexto("src/agents/instrucao.ts").split("\n").find((l) => l.startsWith("- [Revisor]:"));
  assert.ok(linha, "linha do prompt do Revisor não encontrada em src/index.tsx");
  const modelos = [...linha.matchAll(/'(GATE:[^']*)'/g)].map((m) => m[1]);
  assert.ok(modelos.length > 0, "o prompt do Revisor deve citar o formato de GATE");
  const invalidos = modelos.filter((mod) => {
    const v = preencher(mod);
    return !aceito.test(v) && !recusado.test(v);
  });
  assert.deepEqual(invalidos, []);
});
