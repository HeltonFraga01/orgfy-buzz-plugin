// Defeito: AUD-E-M6 — manifest.json com networkOrigins a mais e scripts de host sem pin SHA-256.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PLUGIN_ROOT, localizarRepoOrgfy, MOTIVO_SEM_ORGFY, lerTexto, listarFontes } from "./_orgfy_repo.mjs";

const manifest = JSON.parse(lerTexto("manifest.json"));
const integridade = lerTexto("src/services/command-integrity.ts");
const sha256 = (abs) => crypto.createHash("sha256").update(fs.readFileSync(abs)).digest("hex");

/** Pins declarados em command-integrity.ts (mesmo formato que ferramentas/validar_pins_plugin.py lê). */
function pins() {
  const out = [];
  const rx = /id:\s*"([^"]+)"[^}]+?\b(scriptPath|pluginScriptPath):\s*"([^"]+)"[^}]+sha256:\s*"([0-9a-fA-F]{64})"/g;
  for (const m of integridade.matchAll(rx))
    out.push({ id: m[1], raiz: m[2] === "scriptPath" ? "orgfy" : "plugin", rel: m[3], sha256: m[4].toLowerCase() });
  return out;
}

/** Script que cada host.command executa via runpy, com a raiz (orgfy ou plugin). */
function scriptsDosComandos() {
  const out = [];
  for (const c of manifest.host?.commands || []) {
    const codigo = (c.args || []).join(" ");
    let m = codigo.match(/REPOS\/orgfy'\).*?r\+'\/(ferramentas\/[\w./-]+)'/);
    if (m) out.push({ id: c.id, raiz: "orgfy", rel: m[1] });
    m = codigo.match(/REPOS\/orgfy-buzz-plugin\/(scripts\/[\w./-]+)'/);
    if (m) out.push({ id: c.id, raiz: "plugin", rel: m[1] });
  }
  return out;
}

test("AUD-E-M6: networkOrigins só tem origens que o código de fato chama", () => {
  const usadas = new Set();
  for (const arq of listarFontes("src")) {
    for (const m of fs.readFileSync(arq, "utf8").matchAll(/["'`]https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?=[/"'`])/g))
      usadas.add(`https://${m[1]}`);
  }
  const sobrando = (manifest.host?.networkOrigins || []).filter((o) => !usadas.has(o));
  assert.deepEqual(sobrando, [], "origens no manifest sem uso no código");
});

test("AUD-E-M6: todo host.command que roda script tem pin SHA-256 com o mesmo id e caminho", () => {
  const porId = new Map(pins().map((p) => [p.id, p]));
  const faltando = scriptsDosComandos().filter((s) => {
    const p = porId.get(s.id);
    return !p || p.raiz !== s.raiz || p.rel !== s.rel;
  });
  assert.deepEqual(faltando, []);
});

test("AUD-E-M6: pins dos scripts do próprio plugin batem com os arquivos de scripts/", () => {
  const plug = pins().filter((p) => p.raiz === "plugin");
  assert.ok(plug.length > 0, "nenhum pin de script do plugin");
  const drift = plug.filter((p) => sha256(path.join(PLUGIN_ROOT, p.rel)) !== p.sha256).map((p) => p.id);
  assert.deepEqual(drift, []);
});

test("AUD-E-M6: pins do orgfy batem com o repo e o validador do orgfy só enxerga pins do orgfy", (t) => {
  const repo = localizarRepoOrgfy();
  if (!repo) return t.skip(MOTIVO_SEM_ORGFY);
  // Mesmo regex de ferramentas/validar_pins_plugin.py (lido da fonte), aplicado a command-integrity.ts.
  const py = fs.readFileSync(path.join(repo, "ferramentas/validar_pins_plugin.py"), "utf8");
  const fonte = py.match(/PIN_ENTRY_RE = re\.compile\(\s*r'([^']+)'/)[1];
  const vistos = [...integridade.matchAll(new RegExp(fonte, "g"))].map((m) => ({ id: m[1], rel: m[2], sha: m[3].toLowerCase() }));
  assert.ok(vistos.length > 0);
  const problemas = [];
  for (const v of vistos) {
    const abs = path.join(repo, v.rel);
    if (!fs.existsSync(abs)) problemas.push(`${v.id}: ${v.rel} ausente no orgfy (validador do orgfy quebraria)`);
    else if (sha256(abs) !== v.sha) problemas.push(`${v.id}: drift ${v.rel}`);
  }
  assert.deepEqual(problemas, []);
});
