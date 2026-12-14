// Localiza o checkout do repositório principal `orgfy` para os testes de auditoria (Anexo E).
// Ordem: $ORGFY_REPO_DIR, irmão ../orgfy deste plugin, ~/.buzz/REPOS/orgfy. null quando ausente.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function localizarRepoOrgfy() {
  const candidatos = [
    process.env.ORGFY_REPO_DIR,
    path.resolve(PLUGIN_ROOT, "..", "orgfy"),
    path.join(os.homedir(), ".buzz", "REPOS", "orgfy"),
  ].filter(Boolean);
  for (const c of candidatos) {
    if (fs.existsSync(path.join(c, "ferramentas", "esteira_minima.py"))) return c;
  }
  return null;
}

export const MOTIVO_SEM_ORGFY =
  "checkout do repo orgfy ausente (defina ORGFY_REPO_DIR ou ponha ../orgfy ao lado do plugin)";

export function lerTexto(rel) {
  return fs.readFileSync(path.join(PLUGIN_ROOT, rel), "utf8");
}

export function listarFontes(dirRel = "src") {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
    }
  };
  walk(path.join(PLUGIN_ROOT, dirRel));
  return out;
}
