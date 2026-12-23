import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = resolve(fileURLToPath(import.meta.url), "../..");

/**
 * Teste para FM8-PLUGIN-CI
 * Verifica se o workflow de CI está configurado corretamente
 */
describe("CI Workflow - FM8-PLUGIN-CI", () => {
  it("workflow ci.yml existe na pasta .forgejo/workflows", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    assert.ok(existsSync(workflowPath), "ci.yml deve existir");
  });

  it("workflow ci.yml tem trigger pull_request para main", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("pull_request:"), "workflow deve ter trigger pull_request");
    assert.ok(content.includes("branches:"), "workflow deve ter branches");
    assert.ok(content.includes("main"), "workflow deve acionar em main");
  });

  it("workflow ci.yml tem trigger push para main", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("push:"), "workflow deve ter trigger push");
  });

  it("workflow ci.yml tem step de typecheck", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("tsc") || content.includes("check"), "workflow deve ter step de typecheck");
  });

  it("workflow ci.yml tem step de build", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("pnpm build") || content.includes("vite"), "workflow deve ter step de build");
  });

  it("workflow ci.yml verifica se plugin.js está atualizado", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("git diff") || content.includes("plugin.js"), "workflow deve verificar plugin.js");
  });

  it("o pnpm global é instalado por um job de cada vez", () => {
    const passo = readFileSync(join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml"), "utf-8").split("- name: Instalar pnpm")[1].split("- name:")[0];
    assert.ok(passo.indexOf("flock 9") > 0 && passo.indexOf("flock 9") < passo.indexOf("npm install -g"), "a trava vem antes da instalação");
  });

  it("workflow ci.yml tem step de testes Node.js", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("pnpm test") || content.includes("node --test"), "workflow deve ter step de testes Node");
  });

  it("workflow ci.yml tem step de testes Python", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(content.includes("pytest") || content.includes("python3 -m pytest"), "workflow deve ter step de testes Python");
  });

  it("script test em package.json cobre todos globs de teste", () => {
    const pkgPath = join(PROJECT_ROOT, "package.json");
    const pkgContent = readFileSync(pkgPath, "utf-8");
    const pkg = JSON.parse(pkgContent);
    
    assert.ok(pkg.scripts.test, "package.json deve ter script test");
    assert.ok(pkg.scripts.test.includes("\"*.test.mjs\""), "script test deve cobrir *.test.mjs na raiz");
    assert.ok(pkg.scripts.test.includes("src/**/*.test.mjs"), "script test deve cobrir src/**/*.test.mjs");
    assert.ok(pkg.scripts.test.includes("skills/**/*.test.mjs"), "script test deve cobrir skills/**/*.test.mjs");
    assert.ok(pkg.scripts.test.includes("tests/**/*.test.mjs"), "script test deve cobrir tests/**/*.test.mjs");
  });

  it("todos os passos após o Checkout rodam na pasta do checkout (working-directory)", () => {
    const workflowPath = join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml");
    const content = readFileSync(workflowPath, "utf-8");
    assert.ok(!content.includes("\n    defaults:"), "nao usar defaults.run.working-directory (quebra Checkout em 0s)");
    const ocorrencias = content.split("working-directory: run-${{ github.run_id }}/.buzz/REPOS/orgfy-buzz-plugin").length - 1;
    assert.ok(ocorrencias >= 6, `esperado >= 6 steps com working-directory relativo, achado ${ocorrencias}`);
    const checkoutIdx = content.indexOf("- name: Checkout");
    assert.ok(checkoutIdx >= 0, "passo Checkout deve existir");
    const aposCheckout = content.slice(checkoutIdx);
    assert.ok(!aposCheckout.includes("cd ${{ github.workspace }}"), "sem cd para a raiz do workspace após o Checkout");
    assert.ok(!aposCheckout.includes('cd "$GITHUB_WORKSPACE"'), "sem cd para $GITHUB_WORKSPACE após o Checkout");
  });

  it("duas rodadas ao mesmo tempo não dividem pasta nem log", () => {
    const content = readFileSync(join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml"), "utf-8");
    const soltos = content.split("\n").filter((l) => /workspace \}\}\/(?!run-\$)|working-directory: (?!run-\$)|\/tmp\/(?!plugin-ci-\$\{\{ github\.run_id)/.test(l));
    assert.deepEqual(soltos, []);
    assert.ok(/if: always\(\)\s+run: rm -rf "\$\{\{ github\.workspace \}\}\/run-/.test(content), "a pasta da rodada é apagada no fim");
  });
});

/**
 * Teste para FM9-24-PACOTE-FORA-DO-GIT
 * O pacote montado (plugin.js) não entra no git; o CI monta na hora e reprova se ele voltar versionado.
 */
describe("CI Workflow - FM9-24-PACOTE-FORA-DO-GIT", () => {
  const gitignore = readFileSync(join(PROJECT_ROOT, ".gitignore"), "utf8");
  const gitattributes = existsSync(join(PROJECT_ROOT, ".gitattributes"))
    ? readFileSync(join(PROJECT_ROOT, ".gitattributes"), "utf8")
    : "";
  const ci = readFileSync(join(PROJECT_ROOT, ".forgejo", "workflows", "ci.yml"), "utf8");

  function pluginVersionado() {
    try {
      execSync("git ls-files --error-unmatch plugin.js", {
        cwd: PROJECT_ROOT,
        stdio: "pipe",
      });
      return true;
    } catch {
      return false;
    }
  }

  const temLinha = (texto, testeLinha) => texto.split("\n").some(testeLinha);

  it(".gitignore ignora plugin.js (pacote montado por pnpm build)", () => {
    assert.ok(temLinha(gitignore, (l) => l.trim() === "plugin.js"), ".gitignore deve listar plugin.js");
  });

  it(".gitattributes não marca plugin.js como linguist-generated", () => {
    assert.ok(!temLinha(gitattributes, (l) => l.includes("plugin.js")), ".gitattributes não deve conter plugin.js");
  });

  it("plugin.js não está versionado no git", () => {
    assert.equal(pluginVersionado(), false, "plugin.js não deve ser rastreado pelo git");
  });

  it("ci.yml verifica que plugin.js não está versionado (não confia em diff de arquivo gerado)", () => {
    assert.ok(!ci.includes("git diff --exit-code plugin.js"), "ci.yml não deve usar git diff --exit-code em plugin.js");
    assert.ok(ci.includes("plugin.js") && ci.includes("ls-files"), "ci.yml deve verificar que plugin.js não está versionado");
  });
});