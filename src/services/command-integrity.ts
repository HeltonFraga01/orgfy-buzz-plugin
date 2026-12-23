// ─────────────────────────────────────────────────────────────────────────────
// HOST COMMANDS SHA-256 INTEGRITY PINNING (Onda 3 · v17.7)
// Pinagem criptográfica dos scripts Python declarados em manifest.json -> host.commands.
// Usa Web Crypto (SubtleCrypto) no Buzz Desktop com fallback Node crypto em testes.
// ─────────────────────────────────────────────────────────────────────────────

import { joinHome } from "../config";

export interface PinnedHostCommandSpec {
  id: string;
  scriptPath: string;
  sha256: string;
}

/**
 * Scripts do PRÓPRIO plugin (scripts/), rodados por host.commands a partir de ORGFY_PLUGIN_ROOT (AUD-E-M6).
 * A chave é `pluginScriptPath` (não `scriptPath`) de propósito: ferramentas/validar_pins_plugin.py do orgfy
 * só confere entradas com `scriptPath` contra o repo orgfy e não deve enxergar estas.
 */
export interface PinnedPluginCommandSpec {
  id: string;
  pluginScriptPath: string;
  sha256: string;
}

export interface CommandIntegrityCheckResult {
  id: string;
  scriptPath: string;
  expectedSha256: string;
  actualSha256?: string;
  status: "verified" | "mismatch" | "unreadable";
  detail?: string;
}

export interface CommandIntegrityAuditSummary {
  checkedAt: string;
  total: number;
  verified: number;
  mismatches: number;
  unreadable: number;
  results: CommandIntegrityCheckResult[];
}

export const PINNED_HOST_COMMANDS: readonly PinnedHostCommandSpec[] = Object.freeze([
  {
    id: "orgfy-status",
    scriptPath: "ferramentas/esteira/quadro.py",
    sha256: "21c7adff33e0610b956d018027d779f77ce9c7c1fd6fa3bf2ab05b3ab6df5786",
  },
  {
    id: "fabrica-status",
    scriptPath: "ferramentas/esteira/fabrica_status.py",
    sha256: "11a9837bbcdd0f8b30ceb115a5611b2a0f92961495ecfbe58e9f1fc40ec50b54",
  },
  {
    id: "orgfy-kpis",
    scriptPath: "ferramentas/esteira/gerar_kpis_esteira.py",
    sha256: "88c5a720d535763324ca19e7b25f4a15ade07cc55fd65311e2529ab5def20f38",
  },
  {
    id: "orgfy-controle-write",
    scriptPath: "ferramentas/esteira/controle_fabrica_write.py",
    sha256: "99a846a7ee3f289e7eccda725d4302dcf8063a5db716683f4bebe98251267c88",
  },
  {
    id: "orgfy-holdout",
    scriptPath: "ferramentas/esteira/holdout_runner.py",
    sha256: "175a27ab6c809c3dac785c9ff3fb32c40d71e86fde258c60e62f93b8f4280116",
  },
  {
    id: "orgfy-trust-engine",
    scriptPath: "ferramentas/esteira/trust_engine.py",
    sha256: "bcb972352231dc780111d4f2a60c57d4929e2da070a47abaf7b43df4b7905524",
  },
  {
    id: "orgfy-holding-scaffold",
    scriptPath: "ferramentas/esteira/holding_scaffold.py",
    sha256: "c74cfd7b4a5a050af433d533810bd79aa6f5b630853910ca5cd43aa19d1f9a72",
  },
  {
    id: "orgfy-card-write",
    scriptPath: "ferramentas/esteira/card_write.py",
    sha256: "12ba7a735a0432e59b4bca9a412432bc34c83ba6e873d14d698248ceebce10d2",
  },
]);

export const PINNED_PLUGIN_COMMANDS: readonly PinnedPluginCommandSpec[] = Object.freeze([
  {
    id: "orgfy-loop-radar",
    pluginScriptPath: "scripts/goose_loop_radar.py",
    sha256: "7166e36fb7aae4065dae11642c7359c554c054db0a679bac2bb92db627cd9bba",
  },
  {
    id: "orgfy-claude-identidade",
    pluginScriptPath: "scripts/claude_identidade.py",
    sha256: "ce56b333ceb92de42a1a6009dea7949c1bc6f57fb9bf1e8f552bfbcd0fea4a0d",
  },
  {
    id: "orgfy-mcp-descoberta-write",
    pluginScriptPath: "scripts/mcp_descoberta_write.py",
    sha256: "e9c27c0817abbb57406b5e97e5ef0500277520f701a7afb8ae881f9d04817294",
  },
  {
    id: "orgfy-wake-outbox",
    pluginScriptPath: "scripts/wake_outbox_io.py",
    sha256: "51f799c9549d90c7df13c49fd124fe26d945f7c60bad8cfbad4609bf9b4dfa26",
  },
  {
    id: "orgfy-forgejo",
    pluginScriptPath: "scripts/forgejo_painel.py",
    sha256: "37a9c9e49a639c367bf80001d411ae5382dacd7e9114a46e33c63eb425b0ed91",
  },
]);

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/**
 * Fallback puro-JS FIPS 180-4 SHA-256 para WebViews do Buzz Desktop onde
 * `crypto.subtle` não está disponível (ex.: origens não-HTTPS).
 */
export function computeUtf8Sha256PureJs(content: string): string {
  const bytes = new TextEncoder().encode(content);
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 9 + 63) >> 6) << 6);
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = ((w[t - 15] >>> 7) | (w[t - 15] << 25)) ^ ((w[t - 15] >>> 18) | (w[t - 15] << 14)) ^ (w[t - 15] >>> 3);
      const s1 = ((w[t - 2] >>> 17) | (w[t - 2] << 15)) ^ ((w[t - 2] >>> 19) | (w[t - 2] << 13)) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, "0")).join("");
}

export async function computeUtf8Sha256(content: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    try {
      const bytes = new TextEncoder().encode(content);
      const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // Fallback seguro para WebViews sem contexto seguro
    }
  }
  return computeUtf8Sha256PureJs(content);
}

export function decodeReadFileResult(raw: any): string | null {
  if (raw == null) return null;
  if (typeof raw === "string") return raw;
  if (ArrayBuffer.isView(raw)) {
    return new TextDecoder().decode(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
  }
  if (raw instanceof ArrayBuffer || Object.prototype.toString.call(raw) === "[object ArrayBuffer]") {
    return new TextDecoder().decode(new Uint8Array(raw));
  }
  if (Array.isArray(raw) && (raw.length === 0 || typeof raw[0] === "number")) {
    return new TextDecoder().decode(Uint8Array.from(raw));
  }
  if (typeof raw?.text === "string") return raw.text;
  if (typeof raw?.content === "string") return raw.content;
  if (typeof raw?.data === "string") return raw.data;
  if (ArrayBuffer.isView(raw?.data)) {
    const v = raw.data;
    return new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  }
  return null;
}

export async function verifyHostCommandIntegrity(
  ctx: any,
  commandId: string,
  repoRoot = joinHome(".buzz", "REPOS", "orgfy")
): Promise<CommandIntegrityCheckResult> {
  const hostSpec = PINNED_HOST_COMMANDS.find((c) => c.id === commandId);
  const pluginSpec = hostSpec ? undefined : PINNED_PLUGIN_COMMANDS.find((c) => c.id === commandId);
  const spec = hostSpec || (pluginSpec ? { id: pluginSpec.id, scriptPath: pluginSpec.pluginScriptPath, sha256: pluginSpec.sha256 } : undefined);
  if (!spec) {
    return {
      id: commandId,
      scriptPath: "",
      expectedSha256: "",
      status: "unreadable",
      detail: "Comando não listado na tabela de pinagem SHA-256.",
    };
  }
  const readFile = typeof ctx?.host?.readFile === "function" ? (p: string) => ctx.host.readFile(p) : null;
  if (typeof readFile !== "function") {
    return {
      id: spec.id,
      scriptPath: spec.scriptPath,
      expectedSha256: spec.sha256,
      status: "unreadable",
      detail: "ctx.host.readFile indisponível neste host.",
    };
  }
  const candidates = pluginSpec
    ? [`${joinHome(".buzz", "REPOS", "orgfy-buzz-plugin")}/${spec.scriptPath}`, `~/.buzz/REPOS/orgfy-buzz-plugin/${spec.scriptPath}`]
    : [`${repoRoot.replace(/\/$/, "")}/${spec.scriptPath}`, `~/.buzz/REPOS/orgfy/${spec.scriptPath}`];
  let lastErr = "Leitura retornou conteúdo vazio.";
  for (const fullPath of candidates) {
    try {
      const raw = await readFile(fullPath);
      const text = decodeReadFileResult(raw);
      if (text === null) {
        lastErr = `Formato não suportado (${typeof raw})`;
        continue;
      }
      const actual = await computeUtf8Sha256(text);
      const ok = actual.toLowerCase() === spec.sha256.toLowerCase();
      return {
        id: spec.id,
        scriptPath: spec.scriptPath,
        expectedSha256: spec.sha256,
        actualSha256: actual,
        status: ok ? "verified" : "mismatch",
        detail: ok ? "SHA-256 íntegro" : `Drift detectado (${actual.slice(0, 12)} ≠ ${spec.sha256.slice(0, 12)})`,
      };
    } catch (err: any) {
      lastErr = err?.message ? String(err.message) : "Erro ao ler script";
    }
  }
  return {
    id: spec.id,
    scriptPath: spec.scriptPath,
    expectedSha256: spec.sha256,
    status: "unreadable",
    detail: lastErr,
  };
}

export async function auditAllHostCommandsIntegrity(
  ctx: any,
  repoRoot = joinHome(".buzz", "REPOS", "orgfy")
): Promise<CommandIntegrityAuditSummary> {
  const results = await Promise.all(
    [...PINNED_HOST_COMMANDS, ...PINNED_PLUGIN_COMMANDS].map((spec) => verifyHostCommandIntegrity(ctx, spec.id, repoRoot))
  );
  return {
    checkedAt: new Date().toISOString(),
    total: results.length,
    verified: results.filter((r) => r.status === "verified").length,
    mismatches: results.filter((r) => r.status === "mismatch").length,
    unreadable: results.filter((r) => r.status === "unreadable").length,
    results,
  };
}
