// Defeito: AUD-E-C6 — o plugin chamava ferramentas/esteira/porteiro.py e
// ferramentas/esteira/goose_loop_radar.py, que não existem no repo orgfy.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PLUGIN_ROOT, localizarRepoOrgfy, MOTIVO_SEM_ORGFY, lerTexto, listarFontes } from "./_orgfy_repo.mjs";

const manifest = JSON.parse(lerTexto("manifest.json"));
const processos = manifest.host?.processes || [];
const comandos = manifest.host?.commands || [];

/** Scripts citados no manifest, separados por raiz (orgfy x plugin). */
function scriptsDoManifest() {
  const orgfy = new Set();
  const plugin = new Set();
  for (const p of processos) {
    for (const a of p.args || []) {
      if (/^ferramentas\//.test(a)) orgfy.add(a);
      if (/^scripts\//.test(a)) plugin.add(a);
    }
  }
  for (const c of comandos) {
    const codigo = (c.args || []).join(" ");
    for (const m of codigo.matchAll(/REPOS\/orgfy'\).*?r\+'\/(ferramentas\/[\w./-]+)'/g)) orgfy.add(m[1]);
    for (const m of codigo.matchAll(/REPOS\/orgfy-buzz-plugin\/(scripts\/[\w./-]+)'/g)) plugin.add(m[1]);
  }
  return { orgfy: [...orgfy], plugin: [...plugin] };
}

test("AUD-E-C6: todo script do repo orgfy citado no manifest existe no orgfy", (t) => {
  const repo = localizarRepoOrgfy();
  if (!repo) return t.skip(MOTIVO_SEM_ORGFY);
  const { orgfy } = scriptsDoManifest();
  assert.ok(orgfy.length > 0, "manifest deveria citar scripts do orgfy");
  const ausentes = orgfy.filter((rel) => !fs.existsSync(path.join(repo, rel)));
  assert.deepEqual(ausentes, [], `scripts citados no manifest e ausentes em ${repo}`);
});

test("AUD-E-C6: todo script próprio do plugin citado no manifest existe em scripts/", () => {
  const { plugin } = scriptsDoManifest();
  const ausentes = plugin.filter((rel) => !fs.existsSync(path.join(PLUGIN_ROOT, rel)));
  assert.deepEqual(ausentes, []);
});

// Escopo: processos `orgfy-*` (os que rodam scripts do orgfy ou do plugin). Os spawns genéricos
// "python"/"python3" sem processo no manifest são outro achado, fora deste defeito.
test("AUD-E-C6: todo host.spawn orgfy-* do código usa processo declarado, com cwd na raiz do script", () => {
  const porId = new Map(processos.map((p) => [p.id, p]));
  const problemas = [];
  for (const arq of listarFontes("src")) {
    const txt = fs.readFileSync(arq, "utf8");
    for (const m of txt.matchAll(/host\.spawn\(\s*"([^"]+)"\s*,\s*\{([^}]*)\}/g)) {
      const [, id, opts] = m;
      if (!id.startsWith("orgfy-")) continue;
      const rel = path.relative(PLUGIN_ROOT, arq);
      const proc = porId.get(id);
      if (!proc) {
        problemas.push(`${rel}: spawn de "${id}" sem processo no manifest`);
        continue;
      }
      const alvo = (proc.args || [])[0] || "";
      const cwd = (opts.match(/cwd:\s*([\w.]+)/) || [])[1] || "";
      if (alvo.startsWith("scripts/") && cwd !== "ORGFY_PLUGIN_ROOT")
        problemas.push(`${rel}: "${id}" roda ${alvo} do plugin mas cwd=${cwd}`);
      if (alvo.startsWith("ferramentas/") && !["ORGFY_REPO_ROOT", "ORGFY_ABS_PATH"].includes(cwd))
        problemas.push(`${rel}: "${id}" roda ${alvo} do orgfy mas cwd=${cwd}`);
    }
  }
  assert.deepEqual(problemas, []);
});
