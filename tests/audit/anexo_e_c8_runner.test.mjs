// Defeito: AUD-E-C8 — o plugin lia empresas/ do checkout principal (~/.buzz/REPOS/orgfy),
// enquanto a esteira (esteira_minima.py) roda no runner promovido. O plugin deve ler o
// manifesto da empresa do mesmo lugar que a esteira usa.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PLUGIN_ROOT, localizarRepoOrgfy, MOTIVO_SEM_ORGFY, listarFontes } from "./_orgfy_repo.mjs";

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), "orgfy-c8-"));
process.env.ORGFY_HOME = HOME;
process.on("exit", () => fs.rmSync(HOME, { recursive: true, force: true }));
const config = await import(pathToFileURL(path.join(PLUGIN_ROOT, "src", "config.ts")).href);

const escrever = (abs, obj) => {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(obj));
};
const readFile = async (p) => fs.readFileSync(p);
const limpar = () => {
  for (const d of fs.readdirSync(HOME)) fs.rmSync(path.join(HOME, d), { recursive: true, force: true });
};

test("AUD-E-C8: caminhos do runner no plugin são os que a esteira grava (promover_runner/estado_vivo)", (t) => {
  const repo = localizarRepoOrgfy();
  if (!repo) return t.skip(MOTIVO_SEM_ORGFY);
  assert.equal(typeof config.ORGFY_RUNNER_META_PATH, "string", "config.ts deve expor ORGFY_RUNNER_META_PATH");
  assert.equal(typeof config.ORGFY_RUNNER_ROOT, "string", "config.ts deve expor ORGFY_RUNNER_ROOT");
  const promover = fs.readFileSync(path.join(repo, "ferramentas/esteira/promover_runner.py"), "utf8");
  const meta = path.basename(config.ORGFY_RUNNER_META_PATH);
  assert.ok(promover.includes(`state_dir / "${meta}"`), `promover_runner.py não grava ${meta} no estado`);
  assert.match(promover, /"runner_dir":\s*str\(runner_dir\)/);
  assert.equal(path.dirname(config.ORGFY_RUNNER_META_PATH), config.ORGFY_ESTADO_DIR);
  const vivo = fs.readFileSync(path.join(repo, "ferramentas/esteira/estado_vivo.py"), "utf8");
  assert.ok(vivo.includes('raiz / ".worktrees" / "_runner_esteira"'), "estado_vivo.py mudou o caminho legado do runner");
  assert.equal(config.ORGFY_RUNNER_ROOT, `${config.ORGFY_REPO_ROOT}/.worktrees/_runner_esteira`);
});

test("AUD-E-C8: manifesto de empresa vem do runner (meta > compat > checkout só como último recurso)", async () => {
  assert.equal(typeof config.readOrgfyRunnerText, "function", "config.ts deve expor readOrgfyRunnerText");
  const ler = async () => JSON.parse(await config.readOrgfyRunnerText(readFile, "empresas/orgfy.json")).marca;
  limpar();
  escrever(`${config.ORGFY_REPO_ROOT}/empresas/orgfy.json`, { marca: "checkout" });
  assert.equal(await ler(), "checkout", "sem runner, cai no checkout");
  escrever(`${config.ORGFY_REPO_ROOT}/.worktrees/_runner_esteira/empresas/orgfy.json`, { marca: "runner-legado" });
  assert.equal(await ler(), "runner-legado", "runner legado tem precedência sobre o checkout");
  const promovido = path.join(HOME, ".local/share/orgfy/runner/releases/abc");
  escrever(path.join(promovido, "empresas/orgfy.json"), { marca: "runner-promovido" });
  escrever(config.ORGFY_RUNNER_META_PATH, { runner_dir: promovido, sha: "a".repeat(40) });
  assert.equal(await ler(), "runner-promovido", "runner-promovido.json manda");
});

test("AUD-E-C8: nenhum leitor de empresas/<slug>.json no plugin lê o checkout direto", () => {
  const diretos = [];
  for (const arq of listarFontes("src")) {
    if (arq.endsWith(path.join("src", "config.ts"))) continue;
    const txt = fs.readFileSync(arq, "utf8");
    const padroes = [/readFile\(\s*`\$\{(?:EMPRESAS_DIR|ORGFY_EMPRESAS_DIR)\}\//g, /\$\{(?:ORGFY_REPO_ROOT|ORGFY_ABS_PATH)\}\/empresas\//g];
    for (const rx of padroes)
      for (const m of txt.matchAll(rx)) diretos.push(`${path.relative(PLUGIN_ROOT, arq)}: ${m[0]}`);
  }
  assert.deepEqual(diretos, []);
});

test("AUD-E-C8: readOrgfyJson('empresas/...') do bridge lê do runner", async () => {
  limpar();
  escrever(`${config.ORGFY_REPO_ROOT}/empresas/board.json`, { marca: "checkout" });
  escrever(`${config.ORGFY_REPO_ROOT}/.worktrees/_runner_esteira/empresas/board.json`, { marca: "runner" });
  const bridge = fs.readFileSync(path.join(PLUGIN_ROOT, "src/services/orgfy-bridge.ts"), "utf8");
  const corpo = bridge.slice(bridge.indexOf("export async function readOrgfyJson"));
  assert.match(corpo.slice(0, 1500), /readOrgfyRunnerText\(/, "readOrgfyJson deve passar por readOrgfyRunnerText para empresas/");
  assert.equal(JSON.parse(await config.readOrgfyRunnerText(readFile, "empresas/board.json")).marca, "runner");
});
