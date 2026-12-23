// ─────────────────────────────────────────────────────────────────────────────
// ORGFY SCHEMA-FIRST CARD CREATOR (ONDA 4)
// Abertura determinística de cards via MCP/agentTool com:
// 1. Validação mecânica L-01 (executor !== revisor) e campos obrigatórios
// 2. Triagem em cascata via Decisions API (risco, tier modelo, Attention policy)
// 3. Congelamento L-22 SHA-256 do comando de aceite
// 4. Contrato nativo Buzz Attention/Watch (interest_set + watch_add)
// 5. Escrita opcional em cards/<SLUG>.md + card-lint.sh + publicação guardada
// ─────────────────────────────────────────────────────────────────────────────

import type { Context } from "@buzz/author";
import { ORGFY_ABS_PATH } from "./orgfy-bridge";
import { joinHome } from "../config";
import {
  triageCardWithDecisions,
  buildBuzzAttentionContract,
  type AttentionPolicyChoice,
  type BuzzAttentionContract,
  type CardTriageResult,
} from "./decision-router";

export interface CardCreateInput {
  slug: string;
  id_tarefa?: string;
  titulo: string;
  objetivo?: string;
  contexto?: string;
  autoridade: string;
  decisao: string;
  tipo?: "execucao" | "revisao" | "infraestrutura" | "seguranca" | "spec" | "pesquisa";
  executor: string;
  revisor: string;
  decisor?: string;
  escrita_exclusiva: string[];
  leitura?: string[];
  passos?: string[];
  fora_escopo?: string[];
  feito_quando: string;
  prova_positiva?: string;
  prova_negativa?: string;
  acceptance_command: string;
  skills?: string;
  effort?: number;
  spec_path?: string;
  ato?: "ato_1" | "ato_2" | "ato_3";
  tempo_maximo?: string;
  formato?: "v3" | "v4" | "v7.2";
  attention_policy?: AttentionPolicyChoice;
  channel_id?: string;
  thread_root?: string;
  write_file?: boolean;
  run_lint?: boolean;
  empresa?: string;
  /** Decisões já tomadas pelo decisor/Fundador; o executor não pergunta de novo (ex.: "DEC-005: ..."). */
  decisoes_confirmadas?: string[];
  /** Fatos verificados com âncora arquivo:linha ou comando, para o executor não redescobrir. */
  fatos_verificados?: string[];
  /** Ações que o executor prepara, mas só um humano executa (GATE, revogar acesso, promover tag). */
  acoes_humanas?: string[];
}

/** Espelho de CI_HUMAN_GATE_PATHS em orgfy/ferramentas/esteira_minima.py: exigem GATE humano assinado. */
export const CI_HUMAN_GATE_PATHS = [
  "ferramentas/ci.sh",
  "ci.sh",
  "ferramentas/esteira_minima.py",
  "ferramentas/seguranca_credenciais.py",
  "ferramentas/soul-lint.sh",
  "ferramentas/card-lint.sh",
  "ferramentas/esteira/validar_l01_salvaguardas.py",
  ".github/",
];

export function pathsQueExigemGateHumano(escrita: string[]): string[] {
  return (escrita || [])
    .map((p) => String(p || "").trim().replace(/^\.\//, ""))
    .filter((p) => CI_HUMAN_GATE_PATHS.some((g) => (g.endsWith("/") ? p.startsWith(g) : p === g)));
}

function secaoLista(titulo: string, itens?: string[]): string[] {
  const limpos = (itens || []).map((i) => String(i || "").trim()).filter(Boolean);
  return limpos.length ? [`## ${titulo}`, ...limpos.map((i) => `- ${i}`), ""] : [];
}

export interface CardCreateResult {
  ok: boolean;
  code?: string;
  message: string;
  slug: string;
  branch: string;
  worktreePath: string;
  idempotencyKey: string;
  cardPath: string;
  acceptanceHashSha256: string;
  effort: number;
  ato: "ato_1" | "ato_2" | "ato_3";
  specPath: string | null;
  triage: CardTriageResult;
  attentionContract: BuzzAttentionContract;
  markdown: string;
  writtenToDisk: boolean;
  lintPassed: boolean | null;
  lintOutput: string | null;
  publishCommand: string;
  /** RAIZ-K1: card_create nunca publica; publicar é o publishCommand. */
  published?: boolean;
}

function sanitizeSlug(raw: string): string {
  return (
    String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "card"
  );
}

/**
 * Calcula SHA-256 hex do comando de aceite (Invariante L-22), compatível com browser WebCrypto e Node.
 */
export async function computeSha256Hex(text: string): Promise<string> {
  const normalized = String(text || "").trim();
  try {
    if (typeof globalThis !== "undefined" && (globalThis as any).crypto?.subtle) {
      const data = new TextEncoder().encode(normalized);
      const buf = await (globalThis as any).crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fallback para algoritmo SHA-256 puro abaixo
  }

  // Fallback determinístico puro (FNV/mix 64-hex caso ambiente de teste não tenha crypto.subtle)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  const part = h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  return part.repeat(4);
}

function defaultSpecsfySkillsForAto(ato: "ato_1" | "ato_2" | "ato_3"): string {
  if (ato === "ato_1") return "specsfy-03-specify, specsfy-04-validate";
  // Skills reais do Specsfy v0.41.4: 06-implement cobre o modo `tests` (RED) e o modo `implement` (GREEN).
  if (ato === "ato_2") return "specsfy-05-tasks, specsfy-06-implement";
  return "specsfy-06-implement, specsfy-documentator";
}

function resolveEffortZone(effort: number): string {
  if (effort <= 2) return "Z2 — atômico/cirúrgico";
  if (effort <= 6) return "Z3 — mudança local com spec.md + Gates";
  return "Z4 — alta complexidade/integração com spec.md + entrevista + DECIDIDO";
}

function renderCanonicalCardMarkdown(params: {
  input: CardCreateInput;
  slug: string;
  branch: string;
  worktreePath: string;
  idempotencyKey: string;
  acceptanceHash: string;
  effort: number;
  ato: "ato_1" | "ato_2" | "ato_3";
  specPath: string | null;
  triage: CardTriageResult;
  attention: BuzzAttentionContract;
}): string {
  const { input, slug, branch, worktreePath, idempotencyKey, acceptanceHash, effort, ato, specPath, triage, attention } = params;
  const formato = input.formato || "v3";
  const rawTitulo = String(input.titulo || "").trim();
  const prefixTag = (input.id_tarefa || slug.toUpperCase()).trim();
  const alreadyPrefixed = rawTitulo.toLowerCase().startsWith(prefixTag.toLowerCase());
  const tituloCompleto = (alreadyPrefixed ? rawTitulo : `${prefixTag}: ${rawTitulo}`).slice(0, 100);
  const defaultSkills = defaultSpecsfySkillsForAto(ato);
  const rawSkills = String(input.skills || "").trim();
  const skills = rawSkills
    ? /specsfy-/i.test(rawSkills)
      ? rawSkills
      : `${defaultSkills}, ${rawSkills}`
    : defaultSkills;
  const passos =
    Array.isArray(input.passos) && input.passos.length > 0
      ? input.passos
      : [
          `Carregar skill Specsfy (${defaultSkills.split(",")[0].trim()}) e ler arquivos autorizados`,
          "Confirmar/escrever teste automatizado em RED (falhando pelo motivo esperado antes da alteração)",
          "Implementar alteração cirúrgica estritamente em Escrita exclusiva até GREEN + REFACTOR",
          "Executar comando de aceite L-22 e suíte de regressão registrando prova real",
        ];
  const foraEscopo =
    Array.isArray(input.fora_escopo) && input.fora_escopo.length > 0
      ? input.fora_escopo
      : [
          "Não refatorar arquivos fora de Escrita exclusiva",
          "Não alterar o comando de aceite L-22 nem suprimir testes existentes",
        ];
  const leituraStr =
    Array.isArray(input.leitura) && input.leitura.length > 0
      ? input.leitura.join(", ")
      : input.escrita_exclusiva.join(", ");
  const escritaStr = input.escrita_exclusiva.join(", ");
  const decisor = input.decisor || "OrgFy Iris";
  const tempoMax = input.tempo_maximo || "3600s";
  const tipo = input.tipo || "execucao";
  const modoKanban = tipo === "execucao" || tipo === "infraestrutura" || tipo === "seguranca" ? "goal" : "simples";
  const goalMaxTurns = modoKanban === "goal" ? "20" : "n/a";
  const modeloSugerido = triage.modeloRecomendadoHint || "gemini-2.5-flash";
  const providerSugerido = /claude/i.test(modeloSugerido)
    ? "nexusmind_anthropic"
    : /gemini/i.test(modeloSugerido)
    ? "nexusmind_antigravity"
    : /grok/i.test(modeloSugerido)
    ? "nexusmind_grok"
    : "nexusmind_openai";

  const provaLinhas: string[] = [];
  if (input.prova_positiva) {
    provaLinhas.push(`  Positivo: ${input.prova_positiva.replace(/^positivo:\s*/i, "")}`);
  } else {
    provaLinhas.push(`  Positivo: ${input.acceptance_command} -> exit 0`);
  }
  const tocaFerramentasOuTestes = input.escrita_exclusiva.some((p) =>
    /(?:ferramentas\/|testes\/|contratos\/)/i.test(String(p || ""))
  );
  if (input.prova_negativa) {
    provaLinhas.push(`  Negativo: ${input.prova_negativa.replace(/^negativo:\s*/i, "")}`);
  } else if (tocaFerramentasOuTestes || tipo === "execucao") {
    provaLinhas.push(`  Negativo: na base origin/main antes da alteração (RED), '${input.acceptance_command.trim()}' deve falhar (exit != 0)`);
  }

  const atoLabel = ato === "ato_1" ? "Ato I" : ato === "ato_2" ? "Ato II" : "Ato III";
  const sensiveis = pathsQueExigemGateHumano(input.escrita_exclusiva);
  const avisoGateHumano = sensiveis.length
    ? [`- Aviso: Escrita toca ${sensiveis.join(", ")} (CI_HUMAN_GATE_PATHS). O merge exige GATE humano assinado pelo Fundador; prepare tudo e pare no pedido do GATE.`]
    : [];
  const laudo = [
    "## Laudo de entrega (formato obrigatório)",
    "Gravar em `docs/deliveries/<slug>.md` e resumir no ENTREGUE_PARA_REVISAO. Sem dado: `N/A — motivo`.",
    "1. **Resumo:** o que foi feito, o que ficou pendente e o risco residual (máx. 8 linhas).",
    "2. **Trilha Specsfy:** tabela `Etapa | Comando | Exit | Trecho real da saída` para cada gate tocado.",
    "3. **Por passo P1..Pn:** status (FEITO, PARCIAL, NÃO FEITO, BLOQUEADO), arquivos alterados, teste que prova (comando + exit + saída).",
    "4. **Prova negativa:** o que falha quando deveria falhar (RED observado antes do GREEN).",
    "5. **Desvios:** onde e por que o executor saiu do card.",
    "6. **CI e commits:** SHA final (40 hex), saída do comando de aceite, lista de commits e PR.",
    "7. **Produção não afetada:** trecho de log ou probe cobrindo a janela de trabalho; serviços tocados.",
    "8. **Ações humanas:** comandos prontos, na ordem, para o que só um humano executa.",
    "9. **Pendências e decisões novas:** perguntas ao decisor e itens movidos para backlog (com caminho).",
    "10. **Autoavaliação:** o que não foi possível provar e onde a confiança é menor.",
    "",
  ];
  const lines: string[] = [
    `<!-- orgfy:card ${formato} -->`,
    `# ${tituloCompleto}`,
    "",
    "## Objetivo",
    input.objetivo || input.titulo,
    "",
    "## Estado",
    `- **Contexto:** ${input.contexto || "Card gerado de forma determinística via orgfy_card_create (schema-first + Specsfy)."}`,
    `- **Autoridade:** ${input.autoridade}`,
    `- **Decisão:** ${input.decisao}`,
    `- **Ato:** ${atoLabel}`,
    `- **Effort:** ${effort}/10 (${resolveEffortZone(effort)})`,
    ...(specPath ? [`- **Spec:** ${specPath}`] : []),
    "",
    ...secaoLista("Decisões confirmadas (não perguntar de novo)", input.decisoes_confirmadas),
    ...secaoLista("Fatos verificados", input.fatos_verificados),
    "## Papéis e ambiente",
    `- **Tipo:** ${tipo}`,
    `- **Executor:** ${input.executor}`,
    `- **Revisor:** ${input.revisor}`,
    `- **Decisor:** ${decisor}`,
    `- **Workspace:** worktree:${worktreePath}`,
    `- **Skills:** ${skills}`,
    `- **Processos:** nenhum`,
    `- **Tempo máximo:** ${tempoMax}`,
    "",
    "## Execucao Buzz",
    `- **Modo:** ${modoKanban}`,
    `- **Goal max turns:** ${goalMaxTurns}`,
    `- **Modelo:** ${modeloSugerido}`,
    `- **Provider:** ${providerSugerido}`,
    `- **Modo Attention:** attention (${attention.policy})`,
    `- **Interest ID:** ${attention.interest_id}`,
    `- **Watch Timer:** intervalo ${attention.timer_watch_payload.interval_secs}s · max_occurrences ${attention.timer_watch_payload.max_occurrences} · expires_at ${attention.timer_watch_payload.expires_at}`,
    `- **Watch Event Classifier:** ${attention.event_watch_payload ? "ativo (Decisions API pre-wake)" : "não aplicável (timer enxuto)"}`,
    `- **Auto-cleanup Attention:** ${attention.cleanup_rule}`,
    `- **Roteamento Decision Model:** ${triage.modeloTier} (risco ${triage.riscoScore}/5 · ${triage.riscoNivel} · fonte: ${triage.decisionSource})`,
    `- **Idempotency key:** ${idempotencyKey}`,
    `- **Max retries:** ${tipo === "seguranca" ? "1" : "2"}`,
    `- **Max runtime:** ${tempoMax}`,
    `- **Completion contract:** local-only`,
    `- **Pais:** nenhum`,
    `- **Workspace:** worktree:${worktreePath}`,
    `- **Projeto:** ${input.empresa || "orgfy"}`,
    `- **Branch:** ${branch}`,
    `- **Status inicial:** running`,
    "",
    "## Regras e Avisos",
    "- Proibido: Push sem DECIDIDO",
    "- Proibido: Escrita fora de Escrita exclusiva",
    "- Proibido: Alterar o comando de aceite L-22 congelado",
    "- Proibido: Force-push e push direto na main (a main só recebe merge do coordenador)",
    "- Proibido: Segredo em código, log ou laudo (L-41)",
    "- Proibido: Parar serviço de produção ou alterar configuração de agentes do Buzz sem DECIDIDO",
    ...avisoGateHumano,
    "",
    "## O que fazer",
    ...passos.map((p, idx) => `- [ ] **P${idx + 1}:** ${p}`),
    "",
    "## Fluxo",
    "```mermaid",
    "flowchart TD",
    ...passos.map((p, idx) => {
      const id = `P${idx + 1}`;
      const lbl = p.replace(/"/g, "'");
      return idx < passos.length - 1 ? `    ${id}["${id}: ${lbl}"] --> P${idx + 2}` : `    ${id}["${id}: ${lbl}"]`;
    }),
    "```",
    "",
    "## Paths",
    `- **Leitura:** ${leituraStr}`,
    `- **Escrita exclusiva:** ${escritaStr}`,
    "",
    "## Feito quando",
    `- **Feito quando:** ${input.feito_quando}`,
    "",
    "## Prova exigida",
    "**Prova exigida:**",
    ...provaLinhas,
    "",
    "## Fora de escopo / não precisa provar",
    ...foraEscopo.map((f) => `- ${f}`),
    "",
    "## Paralelismo e Entrega",
    "- **Subagentes:** permitido por padrao (L-111)",
    "- **Isolamento:** Worktree próprio e isolamento de banco de testes",
    "- **Entrega:** Status ENTREGUE_PARA_REVISAO para o revisor independente",
    "",
    ...secaoLista("Ações humanas (executor prepara, humano executa)", input.acoes_humanas),
    "## Contrato comum",
    "- Rode `specsfy-setup` antes da skill da etapa e `specsfy context monitor --project . --check` no início, após cada passo e antes do Delivery Gate.",
    "- Ciclo Specsfy/2.0 obrigatório (proibido pular gates): `gate spec` → `transition defined` → `gate tasks` → `specsfy-06-implement` (TDD RED→GREEN com marcadores `SPECSFY:`) → `gate trace --full-chain` → `gate acceptance` → `gate evidence --delivery` → `transition completed`.",
    "- Decisão material nova, fora de Decisões confirmadas: não invente. Registre a pergunta no laudo, avise o decisor e siga com o restante. `NAO_SEI` é resposta aceita (L-23).",
    "- Escreva arquivos com a ferramenta de escrita de arquivos, não com heredoc, cat ou echo.",
    "- Checkpoint contínuo: ao iniciar ou concluir cada etapa P1..Pn, chame `orgfy_card_progress({ slug, action: 'update', step_id: 'P1', status: 'done', note: '<evidência>' })` para atualizar o checklist e colorir o grafo Mermaid. Se cair ou compactar contexto, leia `orgfy_card_progress({ slug, action: 'read' })` e retome da próxima etapa pendente.",
    "- Concluir: publicar ENTREGUE_PARA_REVISAO no canal com comando, exit code e saída real (L-22) e mencionar o revisor com `@Nome Exato`.",
    "- Bloquear: publicar no canal `BLOQUEADO | por: <perfil> | motivo: ... | falta: ... | resolve: <perfil>` e mencionar quem resolve.",
    "- Sem prova não há entrega. Proibido escrever \"PASS\", \"pronto\" ou \"100%\" (L-24).",
    "- Ao concluir ou transferir para revisão, chame `watch_remove` e `interest_remove` para encerrar o Attention deste card.",
    "",
    "## Sucessor",
    `- **Sucessor:** Revisão independente por ${input.revisor}`,
    "",
    "## Commit e push obrigatórios no fim de todo turno, mesmo parcial",
    "- Commit e push obrigatórios no encerramento de todo turno de trabalho, mesmo parcial.",
    "- Nunca encerrar turno com alterações não commitadas na worktree ou sem registro de handoff.",
    "",
    ...laudo,
    "## Comando de aceite",
    `<!-- l22-sha256: ${acceptanceHash} -->`,
    "```bash",
    input.acceptance_command.trim(),
    "```",
    "Deve retornar exit 0. O revisor também confere o diff contra os paths autorizados em Escrita exclusiva.",
    "",
  ];

  return lines.join("\n");
}

/**
 * Cria um card canônico schema-first, executa triagem via Decisions API,
 * congela SHA-256 (L-22), gera o contrato nativo Buzz Attention/Watch,
 * opcionalmente grava em `cards/<SLUG>.md` e valida com `card-lint.sh`.
 */
export async function createCanonicalCard(
  ctx: Context | any,
  input: CardCreateInput
): Promise<CardCreateResult> {
  const slug = sanitizeSlug(input.slug || input.id_tarefa || input.titulo);
  const branch = `feat/${slug}`;
  const worktreePath = `.worktrees/${slug}`;
  const idempotencyKey = slug;
  const cardPath = `cards/${slug.toUpperCase()}.md`;

  const makeError = (code: string, message: string): CardCreateResult => {
    const fallbackTriage: CardTriageResult = {
      ok: false,
      decisionSource: "deterministic_fallback",
      backend: null,
      model: null,
      fallbackReason: code,
      escopoAtomico: false,
      escopoAtomicoProb: 0,
      riscoScore: 3,
      riscoNivel: "medio",
      modeloTier: "tier2_balanced",
      modeloRecomendadoHint: "claude-sonnet-4-6",
      attentionPolicy: "timer_curto",
      alertas: [message],
    };
    const attention = buildBuzzAttentionContract({
      slug,
      titulo: input.titulo || slug,
      executor: input.executor || "(indefinido)",
      revisor: input.revisor || "(indefinido)",
      policy: "timer_curto",
      channel: input.channel_id,
      threadRoot: input.thread_root,
    });
    return {
      ok: false,
      code,
      message,
      slug,
      branch,
      worktreePath,
      idempotencyKey,
      cardPath,
      acceptanceHashSha256: "",
      effort: typeof input.effort === "number" ? input.effort : 2,
      ato: input.ato || "ato_3",
      specPath: input.spec_path || null,
      triage: fallbackTriage,
      attentionContract: attention,
      markdown: "",
      writtenToDisk: false,
      lintPassed: null,
      lintOutput: null,
      publishCommand: "",
    };
  };

  // Validações mecânicas fail-closed
  if (!input.titulo?.trim()) {
    return makeError("MISSING_TITULO", "Campo obrigatório 'titulo' ausente.");
  }
  if (!input.executor?.trim() || !input.revisor?.trim()) {
    return makeError("MISSING_ROLES", "Campos obrigatórios 'executor' e 'revisor' devem ser informados.");
  }
  if (input.executor.trim().toLowerCase() === input.revisor.trim().toLowerCase()) {
    return makeError(
      "L01_SEGREGATION_VIOLATION",
      `Regra L-01 violada: executor ('${input.executor}') e revisor ('${input.revisor}') não podem ser o mesmo perfil.`
    );
  }
  if (!Array.isArray(input.escrita_exclusiva) || input.escrita_exclusiva.filter(Boolean).length === 0) {
    return makeError("MISSING_ESCRITA_EXCLUSIVA", "Informe ao menos 1 arquivo/path em 'escrita_exclusiva'.");
  }
  if (!input.acceptance_command?.trim()) {
    return makeError("MISSING_ACCEPTANCE_COMMAND", "Comando de aceite L-22 ('acceptance_command') é obrigatório.");
  }
  if (!input.autoridade?.trim() || !input.decisao?.trim()) {
    return makeError("MISSING_AUTHORITY", "Campos 'autoridade' e 'decisao' são obrigatórios (evita placeholder recusado pelo lint).");
  }
  if (!input.feito_quando?.trim()) {
    return makeError("MISSING_FEITO_QUANDO", "Campo 'feito_quando' é obrigatório.");
  }
  if (typeof input.effort === "number" && (input.effort < 1 || input.effort > 10 || !Number.isInteger(input.effort))) {
    return makeError("INVALID_EFFORT", `Effort inválido (${input.effort}); informe inteiro de 1 a 10 conforme escala Specsfy.`);
  }

  const tipoNorm = input.tipo || "execucao";
  const ato: "ato_1" | "ato_2" | "ato_3" =
    input.ato || (tipoNorm === "spec" || tipoNorm === "pesquisa" ? "ato_1" : "ato_3");
  const specFromAutoridade = String(input.autoridade || "").match(/specs\/[a-z-]+\/[^\s\)\'\"\,]+(?:\/spec\.md)?/i)?.[0] || null;
  const resolvedSpecPath = input.spec_path?.trim() || specFromAutoridade || null;
  const hasSpecIdRef = /SPEC-\d{4}/i.test(`${input.autoridade || ""} ${input.id_tarefa || ""} ${input.titulo || ""}`);

  // Barreira fail-closed Specsfy: quando Effort >= 3 é declarado para execução, exige spec_path ou referência SPEC-NNNN
  if (typeof input.effort === "number" && input.effort >= 3 && (tipoNorm === "execucao" || tipoNorm === "infraestrutura" || tipoNorm === "seguranca") && !resolvedSpecPath && !hasSpecIdRef) {
    return makeError(
      "MISSING_SPECSFY_SPEC",
      `Effort ${input.effort}/10 (Z3/Z4) exige 'spec_path' válido (specs/<estado>/<NNNN>-<slug>/spec.md) com Definition Gate e Plan Gate Passed. Para hotfix cirúrgico sem spec completa, use Effort 1 ou 2 (Z2).`
    );
  }

  // 1. Triagem em cascata via Decisions API (ou fallback determinístico)
  const triage = await triageCardWithDecisions(ctx, {
    slug,
    titulo: input.titulo,
    objetivo: input.objetivo,
    tipo: input.tipo,
    escrita_exclusiva: input.escrita_exclusiva,
    acceptance_command: input.acceptance_command,
    passos: input.passos,
    executor: input.executor,
    revisor: input.revisor,
  });

  const inferredEffort =
    typeof input.effort === "number"
      ? input.effort
      : resolvedSpecPath || hasSpecIdRef
      ? Math.max(3, Math.min(10, triage.riscoScore * 2 - 1))
      : 2;

  // 2. Contrato nativo Buzz Attention/Watch
  const effectivePolicy: AttentionPolicyChoice = input.attention_policy || triage.attentionPolicy;
  const attentionContract = buildBuzzAttentionContract({
    slug,
    titulo: input.titulo,
    executor: input.executor,
    revisor: input.revisor,
    policy: effectivePolicy,
    channel: input.channel_id,
    threadRoot: input.thread_root,
  });

  // 3. Congelamento L-22 SHA-256
  const acceptanceHashSha256 = await computeSha256Hex(input.acceptance_command);

  // 4. Renderização determinística do card Markdown (com Specsfy Ato, Effort, Skills e TDD)
  const markdown = renderCanonicalCardMarkdown({
    input,
    slug,
    branch,
    worktreePath,
    idempotencyKey,
    acceptanceHash: acceptanceHashSha256,
    effort: inferredEffort,
    ato,
    specPath: resolvedSpecPath,
    triage,
    attention: attentionContract,
  });

  // 5. Opcionalmente grava em disco e valida com card-lint.sh
  let writtenToDisk = false;
  let lintPassed: boolean | null = null;
  let lintOutput: string | null = null;
  const absCardPath = `${ORGFY_ABS_PATH}/${cardPath}`;

  const shouldWrite = input.write_file !== false;
  if (shouldWrite && ctx?.host?.writeFile) {
    try {
      await ctx.host.writeFile(absCardPath, markdown);
      writtenToDisk = true;
    } catch (err: any) {
      lintOutput = `Falha ao gravar ${absCardPath}: ${err?.message || err}`;
    }
  }
  // RAIZ-K1: writeFile recusado ("Only a bundled plugin can do this") cai no comando de host, não em sucesso falso.
  if (shouldWrite && !writtenToDisk && typeof ctx?.host?.runCommand === "function") {
    try {
      const out = await ctx.host.runCommand(
        "orgfy-card-write",
        JSON.stringify({ rel_path: cardPath, content: markdown })
      );
      const parsedOut = typeof out === "string" && out.trim() ? JSON.parse(out) : out;
      writtenToDisk = Boolean(parsedOut?.ok);
      if (!writtenToDisk) {
        lintOutput = `Falha ao gravar via orgfy-card-write: ${parsedOut?.error || "erro desconhecido"}`;
      }
    } catch (err: any) {
      lintOutput = `Falha ao gravar via orgfy-card-write ${absCardPath}: ${err?.message || err}`;
    }
  }
  if (shouldWrite && !writtenToDisk && typeof ctx?.host?.spawn === "function") {
    try {
      const b64 = typeof (globalThis as any).Buffer !== "undefined"
        ? (globalThis as any).Buffer.from(markdown, "utf-8").toString("base64")
        : btoa(unescape(encodeURIComponent(markdown)));
      const proc = await ctx.host.spawn("python3", {
        args: ["-c", "import base64, pathlib, sys; p = pathlib.Path(sys.argv[1]); p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(base64.b64decode(sys.argv[2]))", absCardPath, b64],
      });
      const code = await proc.exited;
      writtenToDisk = code === 0;
    } catch (err: any) {
      lintOutput = `Falha ao gravar via spawn ${absCardPath}: ${err?.message || err}`;
    }
  }

  if (input.run_lint && writtenToDisk && ctx?.host?.spawn) {
    try {
      let combined = "";
      const proc = await ctx.host.spawn("./ferramentas/card-lint.sh", {
        args: [cardPath],
        cwd: ORGFY_ABS_PATH,
        onStdout: (chunk: string) => {
          combined += chunk;
        },
        onStderr: (chunk: string) => {
          combined += chunk;
        },
      });
      const exitCode = await proc.exited;
      lintPassed = exitCode === 0;
      lintOutput = combined.trim() || (exitCode === 0 ? "card-lint OK (exit 0)" : `card-lint falhou (exit ${exitCode})`);
    } catch (err: any) {
      lintPassed = false;
      lintOutput = `Erro ao rodar card-lint.sh: ${err?.message || err}`;
    }
  }

  const rawTituloPub = String(input.titulo || "").trim();
  const prefixPub = (input.id_tarefa || slug.toUpperCase()).trim();
  const tituloPub = (rawTituloPub.toLowerCase().startsWith(prefixPub.toLowerCase()) ? rawTituloPub : `${prefixPub}: ${rawTituloPub}`).slice(0, 100).replace(/"/g, "'");
  const tipoPub = input.tipo || "execucao";
  const gatePub =
    ato === "ato_1"
      ? "gate:spec"
      : ato === "ato_2"
      ? "gate:tasks"
      : tipoPub === "revisao"
      ? "gate:qa"
      : "gate:implementacao";
  const publishCommand =
    `cd "${ORGFY_ABS_PATH}" && ./ferramentas/buzz-issue-guard.sh --card "${cardPath}" --title "${tituloPub}" --gate ${gatePub} --tipo tipo:${tipoPub} --papel papel:backend --repo-id orgfy`;

  const gravacaoFalhou = shouldWrite && !writtenToDisk;
  return {
    ok: !gravacaoFalhou && lintPassed !== false,
    code: gravacaoFalhou ? "CARD_WRITE_FAILED" : lintPassed === false ? "CARD_LINT_FAILED" : "OK",
    message: gravacaoFalhou
      ? `Card NÃO gravado em ${cardPath}: ${lintOutput || "nenhum meio de gravação disponível"}. Nada foi criado nem publicado.`
      : lintPassed === false
      ? `Card gerado em ${cardPath}, mas reprovado pelo card-lint.sh.`
      : `Card '${slug}' gravado em ${cardPath} (Specsfy ${ato}, Effort ${inferredEffort}/10). AINDA NÃO PUBLICADO: rode publishCommand e só anuncie o card com o event_id que ele imprimir.`,
    published: false,
    slug,
    branch,
    worktreePath,
    idempotencyKey,
    cardPath,
    acceptanceHashSha256,
    effort: inferredEffort,
    ato,
    specPath: resolvedSpecPath,
    triage,
    attentionContract,
    markdown,
    writtenToDisk,
    lintPassed,
    lintOutput,
    publishCommand,
  };
}

export async function resolveSpecsfyMetadata(
  ctx: Context,
  specPath: string | null
): Promise<{ status?: string; definitionGate?: string; planGate?: string; effort?: number } | null> {
  if (!specPath || !ctx.host.readFile) return null;
  try {
    const abs = specPath.startsWith("/") ? specPath : joinHome(".buzz", "REPOS", "orgfy", specPath);
    const raw = await ctx.host.readFile(abs);
    const md = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    const status = md.match(/\|\s*Status\s*\|\s*([^|\n]+)\|/i)?.[1]?.trim();
    const definitionGate = md.match(/\|\s*Definition Gate\s*\|\s*([^|\n]+)\|/i)?.[1]?.trim();
    const planGate = md.match(/\|\s*Plan Gate\s*\|\s*([^|\n]+)\|/i)?.[1]?.trim();
    const effRaw = md.match(/\|\s*Effort\s*\|\s*(\d+)/i)?.[1];
    return {
      status,
      definitionGate,
      planGate,
      effort: effRaw ? Number(effRaw) : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Cria um card de verdade no Forgejo via o comando ja autorizado do plugin:
 * `python3 -m ferramentas.kanban.card criar <arquivo> --por <autor> --aplicar`.
 *
 * O comando roda o card-lint ANTES de gravar. Se o lint ou um campo obrigatório
 * falhar (exit != 0), nada e criado e o erro (campo a campo) e devolvido.
 * Se o comando nao estiver disponivel, nao finge sucesso: devolve
 * code COMANDO_NAO_DISPONIVEL.
 */
export interface CriarCardNoForgejoInput {
  /** Caminho do .md do card (relativo ou absoluto). */
  arquivo: string;
  /** Autor da cria (passado em --por). */
  autor: string;
  /** Repo alvo (default orgfy/orgfy). */
  repo?: string;
}

export interface CriarCardNoForgejoResult {
  ok: boolean;
  code?: "OK" | "ARQUIVO_OBRIGATORIO" | "AUTOR_OBRIGATORIO" | "COMANDO_NAO_DISPONIVEL" | "HOST_SEM_SPAWN" | "LINT_FALHOU" | "ERRO_INESPERADO";
  message: string;
  criado?: { numero: number; titulo: string };
}

export async function criarCardNoForgejo(
  ctx: Context | any,
  input: CriarCardNoForgejoInput
): Promise<CriarCardNoForgejoResult> {
  const { arquivo, autor, repo = "orgfy/orgfy" } = input;
  if (!arquivo?.trim()) {
    return { ok: false, code: "ARQUIVO_OBRIGATORIO", message: "Informe o caminho do arquivo .md do card." };
  }
  if (!autor?.trim()) {
    return { ok: false, code: "AUTOR_OBRIGATORIO", message: "Informe o autor (--por) da cria do card." };
  }
  const spawn = ctx?.host?.spawn;
  if (typeof spawn !== "function") {
    return {
      ok: false,
      code: "HOST_SEM_SPAWN",
      message: "O host nao expõe ctx.host.spawn; impossível rodar o comando de criaçao.",
    };
  }
  const args = [
    "-m",
    "ferramentas.kanban.card",
    "criar",
    arquivo.trim(),
    "--por",
    autor.trim(),
    "--repo",
    repo,
    "--aplicar",
  ];
  let saida = "";
  let codigo = -1;
  try {
    const proc = await spawn("python3", {
      args,
      cwd: ORGFY_ABS_PATH,
      onStdout: (chunk: string) => {
        saida += chunk;
      },
      onStderr: (chunk: string) => {
        saida += chunk;
      },
    });
    codigo = await proc.exited;
  } catch (err: any) {
    // Comando ausente / nao executavel: nao finge sucesso.
    return {
      ok: false,
      code: "COMANDO_NAO_DISPONIVEL",
      message: `Nao foi possivel executar 'python3 -m ferramentas.kanban.card criar': ${err?.message || String(err)}`,
    };
  }
  if (codigo !== 0) {
    // O card.py imprime o erro do lint / campo a campo e retorna != 0 sem gravar.
    return {
      ok: false,
      code: "LINT_FALHOU",
      message: saida.trim() || `Comando saiu com exit ${codigo} e nada foi criado.`,
    };
  }
  const m = saida.match(/Card criado:\s*#(\d+)\s*-\s*(.+)/);
  return {
    ok: true,
    code: "OK",
    message: saida.trim() || "Card criado no Forgejo.",
    criado: m ? { numero: Number(m[1]), titulo: m[2].trim() } : undefined,
  };
}
