// FM9-12-NOTA-LEGIVEL — nota legível por item na tabela do plano.
// TDD: RED -> GREEN. Cinco notas reais do plano, lidas de fixture versionada
// dentro do repo (tests/fixtures/notas_plano.json) — nada de HOME nem de
// arquivo fora do repositório, então o teste roda em qualquer CI.
// Propriedades: a frase certa aparece; juntando as partes nada se perde;
// nota sem marca fica inteira.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lerNota } from "../plugin.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const plano = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/notas_plano.json"), "utf8"));
const notaDe = (titulo) => {
  const item = plano.find((x) => x.titulo === titulo);
  if (!item) throw new Error("nota da fixture não encontrada: " + titulo);
  return item.nota;
};

const notasReais = [
  "D3.1 Speech soberano (STT/TTS) via NexusMind",
  "D3.2 Backup criptografado de chaves nsec (RFC 9180 HPKE)",
  "D3.3 Auto-updater próprio + Managed Plugins Policy",
  "D3.4 Apps Control Plane soberano",
];

describe("FM9-12-NOTA-LEGIVEL — nota legível", () => {
  it("D3.1 mostra só a frase do que falta", () => {
    const p = lerNota(notaDe(notasReais[0]));
    assert.equal(p.falta, "expor faixa UDP/TURN e validar 1 áudio externo real.");
  });

  it("D3.2 mostra só a frase do que importa (a parte do meio)", () => {
    const p = lerNota(notaDe(notasReais[1]));
    assert.equal(p.falta, "1 chamada autenticada de enrollment/backup para fechar feito.");
    assert.ok(p.feito.includes("21/12 20h36: par X25519 real gerado"));
    assert.ok(p.prova.includes("PR #494"));
  });

  it("D3.3 mostra só a frase do que falta", () => {
    const p = lerNota(notaDe(notasReais[2]));
    assert.equal(p.falta, "publicar feed HTTPS (latest.json + managed-plugins.json assinados) nos servidores.");
  });

  it("D3.4 mostra só a frase do que falta", () => {
    const p = lerNota(notaDe(notasReais[3]));
    assert.equal(p.falta, "implementar apps_contract/visibility/community/status + SSO no control plane Swarm.");
  });

  it("nota sem marca aparece inteira", () => {
    const semMarca = "mesclados pelo auto-merge em 17/12 00h05";
    const p = lerNota(semMarca);
    assert.equal(p.falta, semMarca);
    assert.equal(p.feito, "");
    assert.equal(p.prova, "");
  });

  it("juntando as partes nada se perde em cada nota real", () => {
    const entradas = notasReais.map((titulo) => notaDe(titulo));
    entradas.push("mesclados pelo auto-merge em 17/12 00h05");
    for (const original of entradas) {
      const p = lerNota(original);
      assert.equal(p.trechos.map((t) => t.texto).join(""), p.original);
      assert.equal(p.original, original);
    }
  });
});
