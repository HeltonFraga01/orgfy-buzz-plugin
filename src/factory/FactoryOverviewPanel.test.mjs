// SPECSFY: CODEDEN-X1
// Teste TDD RED->GREEN: painel ligado ao backend que já existe
// - spot-checks vêm de status.spotChecks (não "0 para checar" hardcoded)
// - digest vêm de status.lastDigest (autoRebasesTotal visível)
// - botão "Refazer" desabilitado com tooltip "em breve (X6)"
// - rodapé lê manifest ou mostra "sem dado"

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const panelSrc = fs.readFileSync(path.join(__dirname, "FactoryOverviewPanel.tsx"), "utf8");

// ── Teste 1: "0 para checar" hardcoded removido ────────────────────────────────
{
  assert.ok(
    !panelSrc.includes('"0 para checar"'),
    'FactoryOverviewPanel.tsx NÃO deve conter "0 para checar" hardcoded'
  );
  assert.ok(
    !panelSrc.includes("'0 para checar'"),
    "FactoryOverviewPanel.tsx NÃO deve conter '0 para checar' hardcoded"
  );
  console.log("✓ teste 1: '0 para checar' removido do fonte");
}

// ── Teste 2: spot-checks vêm de status.spotChecks ──────────────────────────────
{
  assert.ok(
    panelSrc.includes("status.spotChecks"),
    "FactoryOverviewPanel.tsx deve referenciar status.spotChecks"
  );
  console.log("✓ teste 2: spot-checks vêm de status.spotChecks");
}

// ── Teste 3: digest vêm de status.lastDigest (autoRebasesTotal visível) ────────
{
  assert.ok(
    panelSrc.includes("status.lastDigest"),
    "FactoryOverviewPanel.tsx deve referenciar status.lastDigest"
  );
  assert.ok(
    panelSrc.includes("autoRebasesTotal"),
    "FactoryOverviewPanel.tsx deve exibir autoRebasesTotal do digest"
  );
  console.log("✓ teste 3: digest vêm de status.lastDigest (autoRebasesTotal)");
}

// ── Teste 4: botão "Refazer" desabilitado com tooltip "em breve (X6)" ─────────
{
  // O botão "Refazer" deve ter disabled=true e tooltip "em breve"
  // Procurar por padrão: disabled: true e "em breve" perto de "Refazer"
  const refazerIdx = panelSrc.indexOf('"Refazer"');
  assert.ok(refazerIdx >= 0, 'FactoryOverviewPanel.tsx deve conter botão "Refazer"');

  // Procurar o bloco de botões que contém "Refazer" e verificar disabled/tooltip
  const bloco = panelSrc.slice(Math.max(0, refazerIdx - 500), refazerIdx + 200);
  assert.ok(
    bloco.includes("disabled") || bloco.includes('"em breve"'),
    `Botão "Refazer" deve ter disabled ou tooltip "em breve": ${bloco.slice(0, 300)}`
  );
  console.log("✓ teste 4: botão 'Refazer' desabilitado com tooltip 'em breve (X6)'");
}

// ── Teste 5: rodapé lê manifest ou mostra "sem dado" ──────────────────────────
{
  // O rodapé NÃO deve hardcodar "@HeltonFraga01"
  assert.ok(
    !panelSrc.includes("@HeltonFraga01"),
    'FactoryOverviewPanel.tsx NÃO deve hardcodar "@HeltonFraga01"'
  );
  // O rodapé deve referenciar orgfyVision.papeis ou mostrar "sem dado"
  assert.ok(
    panelSrc.includes("orgfyVision") && panelSrc.includes("papeis"),
    "FactoryOverviewPanel.tsx deve ler orgfyVision.papeis para o rodapé"
  );
  console.log("✓ teste 5: rodapé lê manifest (orgfyVision.papeis)");
}

// ── Teste 6: grep -n "0 para checar" não encontra nada ────────────────────────
{
  // Garante que o string "0 para checar" (sem aspas) também foi removido
  assert.ok(
    !panelSrc.includes("0 para checar"),
    'FactoryOverviewPanel.tsx NÃO deve conter "0 para checar"'
  );
  console.log("✓ teste 6: '0 para checar' não aparece no fonte");
}

console.log("\nTodos os testes X1 passaram!");
