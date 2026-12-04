// ─────────────────────────────────────────────────────────────────────────────
// ORGFY BANCADA POLICY & TOOL EXECUTORS (SPEC-0030 · Fase C)
// Checagem fail-closed de identidade (client.pubkey) e capacidades por papel
// antes de iniciar qualquer processo host (<50ms, NFR-005) + redação L-41.
// ─────────────────────────────────────────────────────────────────────────────

export interface PapelCapacidades {
  ferramentas: string[];
  bancada: string[];
}

export interface ManifestoCapacidades {
  empresa?: string;
  agentes?: Record<string, { papel?: string; pubkey?: string }>;
  capacidades?: {
    papeis?: Record<string, PapelCapacidades>;
  };
}

export interface PolicyEvaluationResult {
  allowed: boolean;
  papel?: string;
  codigo?: "identidade_ausente" | "politica_ausente" | "capacidade_ausente";
  correcao?: string;
}

export interface BancadaRuntimeDeps {
  loadManifest: (empresa: string) => Promise<ManifestoCapacidades | null>;
  runDriver: (argv: string[]) => Promise<{ ok: boolean; stdout: string; stderr?: string }>;
}

const HEX64_RE = /^[0-9a-f]{64}$/i;

const PADROES_SEGREDO: Array<{ nome: string; regex: RegExp }> = [
  {
    nome: "env_credencial",
    regex: /\b([A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|ACCESS_KEY))\s*=\s*([^\s'"]{8,})/gi,
  },
  {
    nome: "bearer_token",
    regex: /\bBearer\s+[A-Za-z0-9._-]{16,}\b/g,
  },
  {
    nome: "chave_prefixada",
    regex: /\b(?:sk-(?:proj|live|test)-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g,
  },
  {
    nome: "bloco_chave_privada",
    regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  },
  {
    nome: "dsn_com_credencial",
    regex: /\b(?:postgres|postgresql|mysql|mongodb|redis)s?:\/\/[^:\s/@]+:[^@\s/]+@[^\s'"]+/gi,
  },
];

export function redactBancadaOutput(text: string): string {
  if (!text) return text;
  let out = text;
  for (const p of PADROES_SEGREDO) {
    p.regex.lastIndex = 0;
    if (p.nome === "env_credencial") {
      out = out.replace(p.regex, "$1=[REDIGIDO]");
    } else {
      out = out.replace(p.regex, "[REDIGIDO]");
    }
  }
  return out;
}

function normalizeRoleForPolicy(rawRole: string, papeisPolicy: Record<string, PapelCapacidades>): string {
  const role = rawRole.trim().toLowerCase();
  if (role in papeisPolicy) return role;
  if (role.startsWith("revisor") || role === "qa") {
    if ("revisor" in papeisPolicy) return "revisor";
  }
  if (["executor", "backend", "frontend", "infra"].includes(role)) {
    if ("executor" in papeisPolicy) return "executor";
  }
  return role;
}

export function evaluateBancadaPolicy(params: {
  callerPubkey?: string;
  toolKind: "bancada" | "nav";
  backend?: string;
  manifesto: ManifestoCapacidades | null;
}): PolicyEvaluationResult {
  const pk = String(params.callerPubkey || "").trim().toLowerCase();
  if (!HEX64_RE.test(pk)) {
    return {
      allowed: false,
      codigo: "identidade_ausente",
      correcao:
        "Identidade do chamador (client.pubkey) ausente ou inválida. Chame via sessão autenticada do Buzz (fail closed, AC-009).",
    };
  }

  const papeisPolicy = params.manifesto?.capacidades?.papeis;
  if (!papeisPolicy || typeof papeisPolicy !== "object") {
    return {
      allowed: false,
      codigo: "politica_ausente",
      correcao:
        "Manifesto da empresa não declara 'capacidades.papeis'. Defina capacidades no manifesto antes de usar a Bancada (fail closed, AC-009).",
    };
  }

  const agentes = params.manifesto?.agentes || {};
  let rawRole = "";
  for (const info of Object.values(agentes)) {
    if (String(info?.pubkey || "").trim().toLowerCase() === pk) {
      rawRole = String(info?.papel || "");
      break;
    }
  }
  if (!rawRole) {
    return {
      allowed: false,
      codigo: "identidade_ausente",
      correcao: `Pubkey ${pk.slice(0, 12)} não encontrada em agentes do manifesto da empresa (fail closed).`,
    };
  }

  const roleKey = normalizeRoleForPolicy(rawRole, papeisPolicy);
  const policy = papeisPolicy[roleKey];
  const backend = params.backend || "local";
  const ferramentas = Array.isArray(policy?.ferramentas) ? policy.ferramentas : [];
  const backends = Array.isArray(policy?.bancada) ? policy.bancada : [];

  if (!ferramentas.includes(params.toolKind)) {
    return {
      allowed: false,
      papel: roleKey,
      codigo: "capacidade_ausente",
      correcao: `Papel '${roleKey}' não possui a capacidade ferramentas:'${params.toolKind}'. Solicite ampliação via card de alçada (L1 COO Bento -> L2 Conselho -> L3 Iris).`,
    };
  }

  if (!backends.includes(backend)) {
    return {
      allowed: false,
      papel: roleKey,
      codigo: "capacidade_ausente",
      correcao: `Papel '${roleKey}' não possui a capacidade bancada:'${backend}'. Solicite ampliação via card de alçada (L1 COO Bento -> L2 Conselho -> L3 Iris).`,
    };
  }

  return { allowed: true, papel: roleKey };
}

export const ORGFY_BANCADA_INPUT_SCHEMA = {
  type: "object",
  oneOf: [
    {
      properties: {
        acao: { const: "doctor" },
        empresa: { type: "string" },
        backend: { type: "string", enum: ["local"] },
      },
      required: ["acao"],
    },
    {
      properties: {
        acao: { const: "up" },
        card: { type: "string" },
        repo: { type: "string" },
        ref: { type: "string" },
        servicos: { type: "array", items: { type: "string" } },
        ttl_min: { type: "number" },
        empresa: { type: "string" },
        backend: { type: "string", enum: ["local"] },
      },
      required: ["acao", "card", "repo", "ref"],
    },
    {
      properties: {
        acao: { const: "down" },
        card: { type: "string" },
        empresa: { type: "string" },
      },
      required: ["acao", "card"],
    },
    {
      properties: {
        acao: { const: "status" },
        card: { type: "string" },
        empresa: { type: "string" },
      },
      required: ["acao"],
    },
    {
      properties: {
        acao: { const: "exec" },
        card: { type: "string" },
        servico: { type: "string" },
        argv: { type: "array", items: { type: "string" } },
        empresa: { type: "string" },
      },
      required: ["acao", "card", "servico", "argv"],
    },
    {
      properties: {
        acao: { const: "logs" },
        card: { type: "string" },
        servico: { type: "string" },
        linhas: { type: "number" },
        empresa: { type: "string" },
      },
      required: ["acao", "card"],
    },
    {
      properties: {
        acao: { const: "evidencia" },
        card: { type: "string" },
        agente: { type: "string" },
        base: { type: "string" },
        empresa: { type: "string" },
      },
      required: ["acao", "card"],
    },
  ],
};

export const ORGFY_NAV_INPUT_SCHEMA = {
  type: "object",
  oneOf: [
    {
      properties: { acao: { const: "open" }, card: { type: "string" }, url: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card", "url"],
    },
    {
      properties: { acao: { const: "snapshot" }, card: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card"],
    },
    {
      properties: { acao: { const: "click" }, card: { type: "string" }, ref: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card", "ref"],
    },
    {
      properties: {
        acao: { const: "type" },
        card: { type: "string" },
        ref: { type: "string" },
        texto: { type: "string" },
        empresa: { type: "string" },
      },
      required: ["acao", "card", "ref", "texto"],
    },
    {
      properties: { acao: { const: "press" }, card: { type: "string" }, tecla: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card", "tecla"],
    },
    {
      properties: { acao: { const: "screenshot" }, card: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card"],
    },
    {
      properties: { acao: { const: "console" }, card: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card"],
    },
    {
      properties: { acao: { const: "network" }, card: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card"],
    },
    {
      properties: { acao: { const: "wait-settle" }, card: { type: "string" }, empresa: { type: "string" } },
      required: ["acao", "card"],
    },
  ],
};

export function buildBancadaArgv(args: Record<string, any>): string[] {
  const acao = String(args?.acao || "").trim();
  const argv: string[] = [acao];
  if (args?.card) argv.push("--card", String(args.card));
  if (acao === "up") {
    if (args?.repo) argv.push("--repo", String(args.repo));
    if (args?.ref) argv.push("--ref", String(args.ref));
    if (Array.isArray(args?.servicos) && args.servicos.length > 0) {
      argv.push("--servicos", args.servicos.map(String).join(","));
    }
    if (typeof args?.ttl_min === "number") argv.push("--ttl-min", String(args.ttl_min));
  } else if (acao === "exec") {
    if (args?.servico) argv.push("--servico", String(args.servico));
    if (Array.isArray(args?.argv) && args.argv.length > 0) {
      argv.push("--", ...args.argv.map(String));
    }
  } else if (acao === "logs") {
    if (args?.servico) argv.push("--servico", String(args.servico));
    if (typeof args?.linhas === "number") argv.push("--linhas", String(args.linhas));
  } else if (acao === "evidencia") {
    if (args?.agente) argv.push("--agente", String(args.agente));
    if (args?.base) argv.push("--base", String(args.base));
  }
  return argv;
}

export function buildNavArgv(args: Record<string, any>): string[] {
  const acao = String(args?.acao || "").trim();
  const argv: string[] = ["nav", "--card", String(args?.card || ""), acao];
  if (acao === "open" && args?.url) argv.push(String(args.url));
  else if (acao === "click" && args?.ref) argv.push(String(args.ref));
  else if (acao === "type") argv.push(String(args?.ref || ""), String(args?.texto || ""));
  else if (acao === "press" && args?.tecla) argv.push(String(args.tecla));
  return argv;
}

export function createHostBancadaDeps(ctx: any): BancadaRuntimeDeps {
  return {
    async loadManifest(empresa: string): Promise<ManifestoCapacidades | null> {
      const slug = (empresa || "orgfy").trim().toLowerCase();
      const readFile = ctx?.host?.readFile;
      if (typeof readFile !== "function") return null;
      const candidates = [
        `/Users/heltonfraga/.buzz/REPOS/orgfy/empresas/${slug}.json`,
        `~/.buzz/REPOS/orgfy/empresas/${slug}.json`,
      ];
      for (const p of candidates) {
        try {
          const raw = await readFile(p);
          const text = typeof raw === "string" ? raw : typeof raw?.text === "string" ? raw.text : typeof raw?.content === "string" ? raw.content : null;
          if (text) return JSON.parse(text) as ManifestoCapacidades;
        } catch {
          // try next
        }
      }
      return null;
    },
    async runDriver(argv: string[]): Promise<{ ok: boolean; stdout: string; stderr?: string }> {
      const spawnFn = ctx?.host?.spawn;
      if (typeof spawnFn !== "function") {
        return {
          ok: false,
          stdout: JSON.stringify({
            ok: false,
            codigo: "host_spawn_indisponivel",
            correcao: "ctx.host.spawn indisponível neste runtime.",
          }),
        };
      }
      const res = await spawnFn("orgfy-bancada", { args: argv, cwd: "/Users/heltonfraga/.buzz/REPOS/orgfy" });
      const stdout = String(res?.stdout || "");
      const stderr = String(res?.stderr || "");
      const ok = Number(res?.exitCode ?? res?.code ?? 0) === 0;
      return { ok, stdout: stdout || stderr, stderr };
    },
  };
}

export async function executeOrgfyBancadaTool(
  args: Record<string, any>,
  meta: { client?: any; context?: any } | undefined,
  deps: BancadaRuntimeDeps
): Promise<{ text: string; isError: boolean }> {
  const empresa = String(args?.empresa || "lumen-iptv");
  const manifesto = await deps.loadManifest(empresa);
  const policy = evaluateBancadaPolicy({
    callerPubkey: meta?.client?.pubkey,
    toolKind: "bancada",
    backend: String(args?.backend || "local"),
    manifesto,
  });
  if (!policy.allowed) {
    return {
      text: JSON.stringify({ ok: false, codigo: policy.codigo, correcao: policy.correcao }, null, 2),
      isError: true,
    };
  }
  const argv = buildBancadaArgv(args);
  const res = await deps.runDriver(argv);
  return { text: redactBancadaOutput(res.stdout), isError: !res.ok };
}

export async function executeOrgfyNavTool(
  args: Record<string, any>,
  meta: { client?: any; context?: any } | undefined,
  deps: BancadaRuntimeDeps
): Promise<{ text: string; isError: boolean }> {
  const empresa = String(args?.empresa || "lumen-iptv");
  const manifesto = await deps.loadManifest(empresa);
  const policy = evaluateBancadaPolicy({
    callerPubkey: meta?.client?.pubkey,
    toolKind: "nav",
    backend: String(args?.backend || "local"),
    manifesto,
  });
  if (!policy.allowed) {
    return {
      text: JSON.stringify({ ok: false, codigo: policy.codigo, correcao: policy.correcao }, null, 2),
      isError: true,
    };
  }
  const argv = buildNavArgv(args);
  const res = await deps.runDriver(argv);
  return { text: redactBancadaOutput(res.stdout), isError: !res.ok };
}
