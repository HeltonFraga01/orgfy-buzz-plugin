// FM8-PLUGIN-SEM-PAINEIS-LEGADOS — teste RED: plugin.js nao contem paineis da esteira antiga
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginPath = path.resolve(__dirname, "../plugin.js");
const bundle = fs.readFileSync(pluginPath, "utf8");

const PROIBIDOS = [
  "Adesão ao GATE",
  "Verificador (sombra)",
  "Fluxo da esteira",
  "Pipelines ao vivo",
];

for (const proibido of PROIBIDOS) {
  assert.ok(
    !bundle.includes(proibido),
    `plugin.js NAO deve conter '${proibido}' (painel da esteira antiga)`
  );
  console.log(`✓ '${proibido}' ausente do plugin.js`);
}

console.log("\nTodos os testes sem_paineis_legados passaram!");
