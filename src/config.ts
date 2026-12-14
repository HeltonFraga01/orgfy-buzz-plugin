/**
 * Configuração centralizada de caminhos do OrgFy Control Room / Factory (R4.2 / Fase 2).
 * Resolve todos os caminhos dinamicamente a partir de `$HOME` (zero caminhos fixos de usuário).
 */

function resolveHomeDir(): string {
  try {
    const env = (globalThis as any)?.process?.env;
    if (env?.ORGFY_HOME && String(env.ORGFY_HOME).trim()) {
      return String(env.ORGFY_HOME).trim().replace(/\/+$/, "");
    }
    if (env?.HOME && String(env.HOME).trim()) {
      return String(env.HOME).trim().replace(/\/+$/, "");
    }
  } catch {
    // Ambiente browser sem process.env
  }
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem("orgfy_home_dir") : null;
    if (stored && stored.trim()) return stored.trim().replace(/\/+$/, "");
  } catch {
    // Ignore
  }
  return "~";
}

export function getHomeDir(): string {
  return resolveHomeDir();
}

export function joinHome(...parts: string[]): string {
  const base = resolveHomeDir();
  const clean = parts.map((p) => p.replace(/^\/+|\/+$/g, "")).filter(Boolean);
  return [base, ...clean].join("/");
}

export const BUZZ_ROOT = joinHome(".buzz");
export const SCRATCH_ROOT = joinHome(".buzz", ".scratch");
export const ORGFY_REPO_ROOT = joinHome(".buzz", "REPOS", "orgfy");
export const ORGFY_PLUGIN_ROOT = joinHome(".buzz", "REPOS", "orgfy-buzz-plugin");
// Estado VIVO da esteira: é onde o LaunchAgent xyz.orgfy.esteira-minima grava a cada ciclo (ORGFY_STATE_DIR).
// O .esteira/estado/ do checkout é resto antigo (sem board_snapshot, aceites defasados) — só fallback.
export const ORGFY_ESTADO_DIR = joinHome(".local", "state", "orgfy", "estado", "orgfy");
export const ORGFY_ESTADO_REPO_DIR = joinHome(".buzz", "REPOS", "orgfy", ".esteira", "estado");
// AUD-E-C8: a esteira (esteira_minima.py) roda no RUNNER promovido, não no checkout principal.
// promover_runner.py grava `runner-promovido.json` (com `runner_dir`) no estado vivo, e
// estado_vivo.atualizar_symlink_legado_runner mantém `<checkout>/.worktrees/_runner_esteira`
// apontando para o runner. Manifestos de empresa (empresas/*.json) são lidos de lá, como a esteira lê.
export const ORGFY_RUNNER_META_PATH = `${ORGFY_ESTADO_DIR}/runner-promovido.json`;
export const ORGFY_RUNNER_ROOT = `${ORGFY_REPO_ROOT}/.worktrees/_runner_esteira`;
export const ORGFY_EMPRESAS_DIR = `${ORGFY_RUNNER_ROOT}/empresas`;

type HostReadFile = (path: string) => Promise<any>;

function decodeHostText(raw: any): string | null {
  if (raw == null) return null;
  if (typeof raw === "string") return raw;
  try {
    if (ArrayBuffer.isView(raw)) return new TextDecoder().decode(raw as Uint8Array);
    if (raw instanceof ArrayBuffer) return new TextDecoder().decode(new Uint8Array(raw));
    if (Array.isArray(raw)) return new TextDecoder().decode(Uint8Array.from(raw));
  } catch {
    return null;
  }
  if (typeof raw?.text === "string") return raw.text;
  if (typeof raw?.content === "string") return raw.content;
  return null;
}

/** Raiz do runner da esteira: `runner_dir` de runner-promovido.json, senão o caminho legado do checkout. */
export async function resolveOrgfyRunnerRoots(readFile?: HostReadFile): Promise<string[]> {
  const roots: string[] = [];
  if (typeof readFile === "function") {
    try {
      const meta = JSON.parse(decodeHostText(await readFile(ORGFY_RUNNER_META_PATH)) || "null");
      const dir = typeof meta?.runner_dir === "string" ? meta.runner_dir.trim().replace(/\/+$/, "") : "";
      if (dir) roots.push(dir);
    } catch {
      // sem metadado de promoção: usa o caminho legado
    }
  }
  if (!roots.includes(ORGFY_RUNNER_ROOT)) roots.push(ORGFY_RUNNER_ROOT);
  return roots;
}

/**
 * Lê `rel` (ex.: `empresas/orgfy.json`) de onde a esteira lê: runner promovido, runner legado e,
 * só se não houver runner (instalação de desenvolvimento), o checkout principal. null se nada existir.
 */
export async function readOrgfyRunnerText(readFile: HostReadFile, rel: string): Promise<string | null> {
  if (typeof readFile !== "function") return null;
  const clean = String(rel || "").replace(/^\.?\/+/, "");
  const roots = [...(await resolveOrgfyRunnerRoots(readFile)), ORGFY_REPO_ROOT];
  for (const root of roots) {
    try {
      const text = decodeHostText(await readFile(`${root}/${clean}`));
      if (text !== null && text !== "") return text;
    } catch {
      // tenta a próxima raiz
    }
  }
  return null;
}
export const ORGFY_CARDS_DIR = joinHome(".buzz", "REPOS", "orgfy", "cards");
export const ORGFY_VAULT_ENV_PATH = joinHome(".buzz", "vault-forense", "sentinela-esteira.env");

export const KPI_SNAPSHOT_PATH = joinHome(".buzz", ".scratch", "kpis-esteira.json");
export const KPI_SCRIPT_PATH = joinHome(".buzz", "REPOS", "orgfy", "ferramentas", "esteira", "gerar_kpis_esteira.py");
export const GOOSE_LOOP_RADAR_SCRIPT_PATH = joinHome(".buzz", "REPOS", "orgfy-buzz-plugin", "scripts", "goose_loop_radar.py");
export const GOOSE_LOOP_RADAR_SNAPSHOT_PATH = joinHome(".buzz", ".scratch", "goose-loop-radar.json");
export const FABRICA_STATUS_SCRIPT_PATH = joinHome(".buzz", "REPOS", "orgfy", "ferramentas", "esteira", "fabrica_status.py");

export function getControlePath(tenant: string): string {
  const slug = (tenant || "orgfy").trim().toLowerCase() || "orgfy";
  // Controle VIVO (o mesmo que a esteira lê/escreve); o .esteira/estado do checkout é resto antigo.
  return `${ORGFY_ESTADO_DIR}/controle-${slug}.json`;
}

export function compactHomeDisplay(rawPath: string): string {
  const home = resolveHomeDir();
  if (home && home !== "~" && rawPath.startsWith(home + "/")) {
    return "~/" + rawPath.slice(home.length + 1);
  }
  return rawPath.replace(/^\/Users\/[^/]+\//, "~/");
}
