import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Evita ExperimentalWarning do Node v22+ ao inspecionar globalThis.localStorage sem --localstorage-file
const _memStore = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  writable: true,
  value: {
    getItem: (k) => (_memStore.has(String(k)) ? _memStore.get(String(k)) : null),
    setItem: (k, v) => _memStore.set(String(k), String(v)),
    removeItem: (k) => _memStore.delete(String(k)),
    clear: () => _memStore.clear(),
  },
});

// Ambiente hermético: nenhuma leitura de ~/.buzz ou ~/.local real do host
const REAL_HOST_HOME = process.env.HOME || os.homedir();
const HERMETIC_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "orgfy-plugin-hermetic-"));
process.env.ORGFY_HOME = HERMETIC_HOME;
process.on("exit", () => {
  try {
    fs.rmSync(HERMETIC_HOME, { recursive: true, force: true });
  } catch {}
});

function writeHermeticFixture(relPath, content) {
  const full = path.join(HERMETIC_HOME, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content, null, 2), "utf8");
  return full;
}

function hermeticReadFileSync(filePath) {
  const raw = String(filePath || "");
  const expanded = raw.startsWith("~/") ? path.join(REAL_HOST_HOME, raw.slice(2)) : raw;
  const resolved = path.resolve(expanded);
  const forbiddenRoots = [
    path.resolve(REAL_HOST_HOME, ".buzz"),
    path.resolve(REAL_HOST_HOME, ".local"),
  ];
  for (const root of forbiddenRoots) {
    if (resolved === root || resolved.startsWith(root + path.sep)) {
      throw new Error(`HERMETIC_VIOLATION: tentativa de ler estado real do host: ${filePath}`);
    }
  }
  return new Uint8Array(fs.readFileSync(resolved));
}

const FIXTURE_OWNER = "7fd58ab9885bcf7fb69f6e4e51a4009470ce5ecea48b3ed33398cfce6da86d20";
const FIXTURE_ISSUE_1 = "1111111111111111111111111111111111111111111111111111111111111111";
const FIXTURE_ISSUE_2 = "2222222222222222222222222222222222222222222222222222222222222222";

writeHermeticFixture(".buzz/.scratch/placar-20h.json", {
  abertos_na_tela: 2,
  divergencia_relay_tela: 0,
  voltas_revisao: 1,
  pct_aceito_primeira_revisao: 94.5,
  cards_por_estado: { triagem: 1, execucao: 1, feito: 3 },
});
writeHermeticFixture(".buzz/.scratch/kpis-esteira.json", {
  schema_version: "1.0.0",
  gerado_em: new Date().toISOString(),
  janela_dias: 30,
  fluxo: { vazao_total_feito: 12, fila_revisao_atual: 1 },
  qualidade: { fpy_real_pct: 94.5 },
  economia: { status_orcamento: "OK", uso_teto_diario_pct: 12.5, cpi_real: 1.4 },
  higiene: { wip_total_ativo: 2, orphan_wip_count: 0, estagnados_nivel_3: 0 },
  alertas_ativos: [],
});
writeHermeticFixture(".buzz/.scratch/goose-loop-radar.json", {
  ok: true,
  error: null,
  gerado_em: new Date().toISOString(),
  resumo: { total_recentes: 1, ativas_total: 0, criticos: 0, criticos_ativos: 0, criticos_historico_3h: 0, avisos: 0, duplicadas: 0 },
  sessoes: [],
});
writeHermeticFixture(".buzz/.scratch/resolved-issues-archive.json", {
  schema_version: "1.0.0",
  atualizado_em: new Date().toISOString(),
  total_resolvidas: 2,
  itens: [
    {
      issueId: "aaaa1111",
      fullIssueId: "a".repeat(64),
      code: "PORTEIRO-01",
      titulo: "Isolar lock do porteiro",
      spec: "SPEC-0011",
      commitSha: "abc1234",
      resolvidoEm: new Date().toISOString(),
      causaRaiz: "porteiro sem isolamento de lock",
      arquivosAlterados: ["ferramentas/esteira/porteiro.py"],
      deepLink: `buzz://issue?id=${"a".repeat(64)}&owner=${FIXTURE_OWNER}&d=orgfy`,
    },
    {
      issueId: "bbbb2222",
      fullIssueId: "b".repeat(64),
      code: "PORTEIRO-02",
      titulo: "Dry-run deterministico do porteiro",
      spec: "SPEC-0011",
      commitSha: "def5678",
      resolvidoEm: new Date().toISOString(),
      causaRaiz: "porteiro dry-run gravava estado",
      arquivosAlterados: ["ferramentas/esteira/porteiro.py"],
      deepLink: `buzz://issue?id=${"b".repeat(64)}&owner=${FIXTURE_OWNER}&d=orgfy`,
    },
  ],
});
writeHermeticFixture(".buzz/REPOS/orgfy/.esteira/estado/esteira-minima-state.json", {
  cutover_at: 1700000000,
  aceites: {
    [FIXTURE_ISSUE_1]: { comando: "pytest -q", hash_comando: "h1" },
  },
  aceite_cache: {},
  ci: {},
  ci_cache: {},
  merged: [FIXTURE_ISSUE_2],
});
writeHermeticFixture(".buzz/REPOS/orgfy/.esteira/estado/porteiro-state.json", {
  v87_reentregas: {},
});
writeHermeticFixture(".buzz/REPOS/orgfy/.esteira/estado/regras-probatorias.json", {
  regras: {},
});
writeHermeticFixture(".buzz/REPOS/orgfy/.scratch/metricas_turnos.json", {
  governanca_orcamento: { cpi_tokens: 1.4, cpi_minimo: 0.8 },
});
writeHermeticFixture(
  ".buzz/REPOS/orgfy/.scratch/canvas_atual.md",
  [
    "## Em execução",
    "| Card | Spec | Executor | Revisor | Estado | Branch / PR |",
    "| --- | --- | --- | --- | --- | --- |",
    `| [SPEC-0099 T001 Teste Hermético](buzz://issue?id=${FIXTURE_ISSUE_1}&owner=${FIXTURE_OWNER}&d=orgfy) | SPEC-0099 | OrgFy Otto | OrgFy Teo | Em andamento | \`feat/hermetico\` |`,
    "",
    "## Feito hoje",
    "| Card | Spec | Executor | Revisor | Estado | Branch / PR |",
    "| --- | --- | --- | --- | --- | --- |",
    `| [SPEC-0099 T000 Concluído](buzz://issue?id=${FIXTURE_ISSUE_2}&owner=${FIXTURE_OWNER}&d=orgfy) | SPEC-0099 | OrgFy Val | OrgFy Teo | Integrado em origin/main | \`feat/done\` |`,
  ].join("\n")
);
writeHermeticFixture(".buzz/REPOS/orgfy/empresas/orgfy.json", {
  empresa: "orgfy",
  repo_owner: FIXTURE_OWNER,
  repo_id: "orgfy",
  canal: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
  agentes: {},
});
writeHermeticFixture(".buzz/REPOS/orgfy/empresas/lumen-iptv.json", {
  empresa: "lumen-iptv",
  canal: "41315b4e-6d9a-42e9-9521-f8ce1f9dbc15",
  hierarquia: { ceo: "Lumen Lara", coo: "OrgFy Bento" },
});
writeHermeticFixture(".buzz/REPOS/orgfy/empresas/board.json", {
  ceo_holding: { nome: "OrgFy Iris", bestie: true },
  conselho: [
    { id: "arquitetura", nome: "Comitê de Arquitetura" },
    { id: "seguranca", nome: "Comitê de Segurança" },
    { id: "produto", nome: "Comitê de Produto" },
    { id: "finops", nome: "Comitê de FinOps" },
    { id: "qualidade", nome: "Comitê de Qualidade" },
    { id: "operacoes", nome: "Comitê de Operações" },
  ],
});
writeHermeticFixture(
  ".buzz/REPOS/orgfy/cards/HYG-ROSTER-MODEL-UNSUPPORTED.md",
  [
    "# HYG-ROSTER-MODEL-UNSUPPORTED",
    "## Objetivo",
    "Garantir flag de modelo não suportado apenas com erro real de API no último turno.",
    "- **Contexto:** Diagnóstico hermético de roster para validação do modal zero-mock.",
    "- **Autoridade:** OrgFy Iris",
  ].join("\n")
);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginUrl = pathToFileURL(path.resolve(__dirname, "plugin.js")).href;
const orgfyMod = await import(pluginUrl);

assert.ok(Array.isArray(orgfyMod.inject), "inject deve ser array");
assert.equal(typeof orgfyMod.apply, "function", "apply deve ser function");

function makeHarness(failReads = false) {
  const tools = new Map();
  const panels = new Map();
  const hooks = [];
  const notifications = [];
  const wakes = [];
  const sessionActions = [];
  const assignedFolders = [];
  const injectedSections = [];
  const artifacts = new Map();
  let mcpHandler = null;

  const ctx = {
    react: { createElement: () => null },
    pages: { register: () => {} },
    settingsCards: { register: () => {} },
    panels: {
      register: (p) => panels.set(p.id, p),
    },
    artifactStorage: {
      get: async (k) => artifacts.get(k) ?? null,
      set: async (k, v) => {
        artifacts.set(k, v);
      },
    },
    notifications: {
      notify: async (n) => {
        notifications.push(n);
      },
    },
    navigation: { open: async () => ({ status: "opened" }) },
    agents: {
      addInstructions: () => {},
      addTool: (t) => tools.set(t.name, t),
      registerHook: (h) => hooks.push(h),
      wake: async (w) => {
        wakes.push(w);
      },
      snapshot: () => ({
        agents: [
          { key: "local:orgfy-teo", pubkey: "23fa72f980088b18344c7a2d836f723e92f21709be998a7c8cc2a77812002ce8", name: "OrgFy Teo", place: "here" },
          { key: "local:orgfy-bento-arq", pubkey: "6d2ab612cc8e091e5c4381694728ce3f8873661156adeeda1522737af334b271", name: "OrgFy Bento Arquiteto", place: "here" },
        ],
        running: [
          { key: "local:orgfy-teo", pubkey: "23fa72f980088b18344c7a2d836f723e92f21709be998a7c8cc2a77812002ce8", name: "OrgFy Teo", place: "here" },
        ],
      }),
      sessionState: () => "active",
      session: async (agentKey, place, action) => {
        sessionActions.push({ agentKey, place, action });
      },
      assignConversationFolder: async (convId, folder) => {
        assignedFolders.push({ convId, folder });
      },
      setConversationSections: async (convId, sections) => {
        injectedSections.push({ convId, sections });
      },
      ui: {
        Transcript: () => null,
      },
    },
    host: {
      readFile: async (filePath) => {
        if (failReads) throw new Error("ENOENT simulated");
        // Simula o retorno real do Buzz Desktop (Uint8Array) restrito ao ambiente hermético
        return hermeticReadFileSync(filePath);
      },
      writeFile: async (filePath, content) => {
        if (failReads) throw new Error("EACCES simulated");
        // Isola escritas de teste em memória para não sujar .scratch/orgfy-locks.json
        artifacts.set(`fs:${filePath}`, content);
      },
      serveMcp: async (handler) => {
        mcpHandler = handler;
        return { url: "mcp://test", close: () => {} };
      },
    },
  };

  orgfyMod.apply(ctx);
  return { tools, panels, hooks, notifications, wakes, sessionActions, assignedFolders, injectedSections, artifacts, getMcp: () => mcpHandler };
}

// 1. Testes Originais (Kanban & Status Positivo/Negativo + MCP)
const h1 = makeHarness(false);
assert.equal(h1.tools.size, 24, "devem existir exatamente 24 agentTools registradas");
assert.ok(h1.tools.has("orgfy_ajustar_limites"), "agentTool orgfy_ajustar_limites deve estar registrada");
assert.ok(h1.panels.has("orgfy-channel-pulse"), "sidebar panel orgfy-channel-pulse deve ser registrado");
assert.ok(h1.hooks.length >= 1, "hooks de governança devem ser registrados");

const kanban = JSON.parse(await h1.tools.get("orgfy_kanban_read").call({}, {}, { empresa: "orgfy" }));
assert.equal(kanban.ok, true);
assert.ok(Array.isArray(kanban.cards));
assert.equal(kanban.total, kanban.cards.length);
assert.ok(!kanban.cards.some((c) => c.id === "card-104"));

const status = JSON.parse(await h1.tools.get("orgfy_status").call({}, {}, { empresa: "orgfy" }));
const sumRaias = Object.values(status.cards_por_raia).reduce((a, b) => a + b, 0);
assert.equal(sumRaias, status.total_cards_kanban);
assert.equal(status.total_cards_kanban, kanban.total);
assert.equal(status.placar_20h.disponivel, true);
assert.equal(status.esteira_runtime.disponivel, true);
console.log("[ORGFY POSITIVO OK]", JSON.stringify({ total: kanban.total, cards_por_raia: status.cards_por_raia, fpy: status.fpy_percent, cpi: status.cpi_tokens }));

const h2 = makeHarness(true);
const kanbanFail = JSON.parse(await h2.tools.get("orgfy_kanban_read").call({}, {}, { empresa: "orgfy" }));
assert.equal(kanbanFail.ok, false);
assert.equal(kanbanFail.total, 0);
assert.deepEqual(kanbanFail.cards, []);

const statusFail = JSON.parse(await h2.tools.get("orgfy_status").call({}, {}, { empresa: "orgfy" }));
assert.equal(statusFail.fpy_percent, null);
assert.equal(statusFail.cpi_tokens, null);
assert.equal(statusFail.total_merged_gate, null);
assert.deepEqual(statusFail.cards_por_raia, { triagem: 0, despachado: 0, execucao: 0, revisao: 0, feito: 0 });
console.log("[ORGFY NEGATIVO OK] zero fallbacks hardcoded");

const mcp = h1.getMcp();
assert.ok(mcp);
const badDispatch = await mcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "orgfy_despachar", arguments: { executor: "OrgFy Atlas" } } });
assert.equal(badDispatch.result.isError, true);
const badGate = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "orgfy_gate", arguments: {} } });
assert.equal(badGate.result.isError, true);
console.log("[ORGFY MCP VALIDATION OK]");

// 2. Onda 1 & 2: orgfy_kpis (Positivo + Negativo + Persistência de Histórico)
const kpisOk = JSON.parse(await h1.tools.get("orgfy_kpis").call({}, {}, {}));
assert.equal(kpisOk.disponivel, true, "kpis-esteira.json real deve estar disponível");
assert.equal(typeof kpisOk.kpis.qualidade.fpy_real_pct, "number");
assert.equal(kpisOk.kpis.economia.status_orcamento, "OK");
assert.ok(kpisOk.kpis.fluxo.vazao_total_feito > 0);
assert.ok(kpisOk.history_points >= 1, "artifactStorage deve gravar histórico de KPIs");
console.log("[ONDA 1/2 KPIS POSITIVO OK]", JSON.stringify({
  fpy_real: kpisOk.kpis.qualidade.fpy_real_pct,
  vazao_total: kpisOk.kpis.fluxo.vazao_total_feito,
  status_orcamento: kpisOk.kpis.economia.status_orcamento,
  alertas: kpisOk.kpis.alertas_ativos.length,
}));

const kpisFail = JSON.parse(await h2.tools.get("orgfy_kpis").call({}, {}, {}));
assert.equal(kpisFail.disponivel, false);
assert.equal(kpisFail.kpis, null);
console.log("[ONDA 1/2 KPIS NEGATIVO OK] sem dados sintéticos em caso de erro");

// 3. Onda 3: orgfy_checkout_lock (Acquire -> Conflict -> Release -> Re-acquire)
const lockTool = h1.tools.get("orgfy_checkout_lock");
const testIssue = `test-lock-${Date.now()}`;
const acq1 = JSON.parse(await lockTool.call({}, {}, { action: "acquire", issue_id: testIssue, agent_id: "OrgFy Atlas", ttl_minutes: 30 }));
assert.equal(acq1.ok, true);
assert.equal(acq1.code, "ACQUIRED");

const acqConflict = JSON.parse(await lockTool.call({}, {}, { action: "acquire", issue_id: testIssue, agent_id: "OrgFy Val", ttl_minutes: 30 }));
assert.equal(acqConflict.ok, false);
assert.equal(acqConflict.code, "LOCK_CONFLICT");

const rel1 = JSON.parse(await lockTool.call({}, {}, { action: "release", issue_id: testIssue, agent_id: "OrgFy Atlas" }));
assert.equal(rel1.ok, true);
assert.equal(rel1.code, "RELEASED");

const acq2 = JSON.parse(await lockTool.call({}, {}, { action: "acquire", issue_id: testIssue, agent_id: "OrgFy Val", ttl_minutes: 30 }));
assert.equal(acq2.ok, true);
assert.equal(acq2.code, "ACQUIRED");
await lockTool.call({}, {}, { action: "release", issue_id: testIssue, agent_id: "OrgFy Val" });
console.log("[ONDA 3 CHECKOUT LOCK OK]");

// 4. Onda 3: orgfy_governanca_avaliar (Snapshot real + cenário sintético de alertas com cooldown anti-spam)
const govTool = h1.tools.get("orgfy_governanca_avaliar");
const govDryReal = JSON.parse(await govTool.call({}, {}, { dry_run: true, auto_wake: true }));
assert.equal(govDryReal.ok, true);
assert.equal(h1.notifications.length, 0, "dry_run não pode disparar notificações");

// Harness dedicado com alerta sintético para validar disparo + cooldown independentemente da esteira estar zerada
const hAlert = makeHarness(false);
const origRead = hAlert.tools;
const alertCtxNotifications = [];
const alertCtxWakes = [];
const alertTools = new Map();
const fakeKpisWithAlert = JSON.stringify({
  schema_version: "1.0.0",
  gerado_em: new Date().toISOString(),
  janela_dias: 30,
  fluxo: { vazao_total_feito: 10, fila_revisao_atual: 12 },
  qualidade: { fpy_real_pct: 95 },
  economia: { status_orcamento: "OK", uso_teto_diario_pct: 10 },
  higiene: { wip_total_ativo: 12, orphan_wip_count: 0, estagnados_nivel_3: 2 },
  alertas_ativos: [
    { codigo: "REVIEW_QUEUE_BOTTLENECK", severidade: "warn", mensagem: "Teste fila 12", acao_sugerida: "Acordar revisor" },
  ],
});
orgfyMod.apply({
  react: { createElement: () => null },
  pages: { register: () => {} },
  settingsCards: { register: () => {} },
  panels: { register: () => {} },
  navigation: { open: async () => ({ status: "opened" }) },
  notifications: { notify: async (n) => alertCtxNotifications.push(n) },
  agents: {
    addInstructions: () => {},
    addTool: (t) => alertTools.set(t.name, t),
    registerHook: () => {},
    wake: async (w) => alertCtxWakes.push(w),
  },
  host: {
    readFile: async () => new TextEncoder().encode(fakeKpisWithAlert),
    writeFile: async () => {},
    serveMcp: async () => ({ url: "mcp://test-alert", close: () => {} }),
  },
});
const govAlertTool = alertTools.get("orgfy_governanca_avaliar");
const govReal1 = JSON.parse(await govAlertTool.call({}, {}, { dry_run: false, auto_wake: true }));
assert.equal(govReal1.ok, true);
assert.ok(govReal1.notificationsSent.length >= 1, "execução real deve disparar notificação para alerta ativo");

const govReal2 = JSON.parse(await govAlertTool.call({}, {}, { dry_run: false, auto_wake: true }));
assert.equal(govReal2.ok, true);
assert.equal(govReal2.notificationsSent.length, 0, "segunda execução imediata deve ser bloqueada por cooldown anti-spam");
assert.ok(govReal2.skippedByCooldown.length >= 1);
console.log("[ONDA 3 GOVERNANCA & COOLDOWN OK]", JSON.stringify({
  real_alerts: govDryReal.alertsDetected,
  notifications: govReal1.notificationsSent.length,
  wakes: govReal1.wakesTriggered.length,
  cooldown_skipped: govReal2.skippedByCooldown.length,
}));

// 5. Onda 3: orgfy_lint_card (Reprova violações L-01/L-22 e aprova card válido)
const lintTool = h1.tools.get("orgfy_lint_card");
const lintBad = JSON.parse(await lintTool.call({}, {}, {
  title: "Fix",
  executor: "OrgFy Atlas",
  revisor: "OrgFy Atlas",
  acceptance_command: "",
}));
assert.equal(lintBad.approved, false);
assert.ok(lintBad.issues.length >= 2);

const lintGood = JSON.parse(await lintTool.call({}, {}, {
  title: "Implementar validação determinística de webhook de pagamento",
  objective: "Validar assinatura HMAC-SHA256 e idempotência no endpoint /webhooks/stripe",
  done_when: "Todos os testes unitários e de integração de assinatura passam com exit code 0",
  acceptance_command: "npm test -- webhook-hmac.test.ts",
  executor: "OrgFy Atlas",
  revisor: "OrgFy Bento",
}));
assert.equal(lintGood.approved, true);
assert.equal(lintGood.issues.length, 0);

const lintBadTemplate = JSON.parse(await lintTool.call({}, {}, {
  title: "CI-PORTEIRO-LOCK-ISOLADO Isolar lock do porteiro.py nos testes de CI",
  acceptance_command: "python3 -m pytest -q testes/esteira-0002/test_porteiro_dry_run.py",
  executor: "OrgFy Val",
  revisor: "OrgFy Teo",
  card_markdown: "## Objetivo\nIsolar lock\n## Papéis\n- Executor: OrgFy Val",
}));
assert.equal(lintBadTemplate.approved, false, "card fora do template OrgFy/Spec-Kit deve ser recusado");
assert.ok(lintBadTemplate.issues.some((i) => i.includes("Template OrgFy")), "deve acusar ausência de marcador de template");
assert.ok(lintBadTemplate.issues.some((i) => i.includes("Spec-Kit")), "deve acusar ausência de Spec-Kit");

const lintGoodTemplate = JSON.parse(await lintTool.call({}, {}, {
  title: "SPEC-0011 T001 Isolar lock do porteiro.py nos testes de CI",
  acceptance_command: "python3 -m pytest -q testes/esteira-0002/test_porteiro_dry_run.py",
  executor: "OrgFy Val",
  revisor: "OrgFy Teo",
  card_markdown: [
    "<!-- orgfy:card v4 -->",
    "# SPEC-0011 T001 Isolar lock do porteiro.py",
    "## Objetivo / Goal",
    "Isolar --state-file em tmp_path.",
    "## Papéis e ambiente",
    "- **Autoridade:** specs/planned/0011-porteiro/spec.md",
    "- **Executor:** OrgFy Val",
    "- **Revisor:** OrgFy Teo",
    "- **Decisor:** OrgFy Iris",
    "## Escopo",
    "### Paths",
    "- **Leitura:** ferramentas/esteira/porteiro.py",
    "- **Escrita exclusiva:** testes/esteira-0002/test_porteiro_dry_run.py",
  ].join("\n"),
}));
assert.equal(lintGoodTemplate.approved, true, "card no template OrgFy/Spec-Kit completo deve ser aprovado");
console.log("[ONDA 3 LINT CARD OK]", JSON.stringify({ bad_issues: lintBad.issues.length, bad_tpl_issues: lintBadTemplate.issues.length, good_score: lintGood.score }));

// 6. Onda 3+: orgfy_bind_context (assignConversationFolder + setConversationSections)
const bindTool = h1.tools.get("orgfy_bind_context");
const bindRes = JSON.parse(await bindTool.call({}, {}, {
  conversation_id: "conv-test-001",
  issue_id: "5c569a9e",
  worktree_path: "/Users/heltonfraga/.buzz/REPOS/orgfy/.worktrees/5c569a9e",
  title: "Validar contexto injetado na sessão",
  acceptance_command: "pytest tests/test_ok.py",
  acceptance_hash: "abc123def456",
  executor: "OrgFy Atlas",
  revisor: "OrgFy Bento",
}));
assert.equal(bindRes.ok, true);
assert.equal(bindRes.folderAssigned, true);
assert.equal(bindRes.sectionsInjected, true);
assert.equal(bindRes.sectionsCount, 2);
assert.equal(h1.assignedFolders.length, 1);
assert.equal(h1.injectedSections.length, 1);
console.log("[ONDA 3+ BIND CONTEXT OK]", JSON.stringify({ folderAssigned: bindRes.folderAssigned, sectionsCount: bindRes.sectionsCount }));

// 7. Arquivo de Resolvidas sob demanda: orgfy_historico_buscar (Positivo + Negativo)
const histTool = h1.tools.get("orgfy_historico_buscar");
const histOk = JSON.parse(await histTool.call({}, {}, { query: "porteiro", limit: 5 }));
assert.equal(histOk.disponivel, true);
assert.ok(histOk.total_encontrados >= 2, "deve encontrar issues resolvidas do porteiro");
assert.ok(histOk.resultados[0].deepLink.startsWith("buzz://issue?"));
const histFail = JSON.parse(await h2.tools.get("orgfy_historico_buscar").call({}, {}, { query: "porteiro" }));
assert.equal(histFail.disponivel, false);
assert.equal(histFail.total_encontrados, 0);
console.log("[ARQUIVO RESOLVIDAS OK]", JSON.stringify({ total_arquivo: histOk.total_arquivo, porteiro_hits: histOk.total_encontrados }));

// 8. Radar de Loops & Sessões Zumbis: orgfy_loop_radar (agentTool + MCP + negativo)
const radarTool = h1.tools.get("orgfy_loop_radar");
assert.ok(radarTool, "agentTool orgfy_loop_radar deve estar registrada");
const radarAll = JSON.parse(await radarTool.call({}, {}, { apenas_ativos: false }));
assert.equal(radarAll.ok, true, "snapshot goose-loop-radar.json deve ser lido");
assert.ok(typeof radarAll.resumo.criticos_ativos === "number");
assert.ok(Array.isArray(radarAll.protocolo_resolucao) && radarAll.protocolo_resolucao.length >= 3);

const mcpToolsList = await mcp({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} });
assert.ok(mcpToolsList.result.tools.some((t) => t.name === "orgfy_loop_radar"), "MCP deve expor orgfy_loop_radar");
const mcpRadarRes = await mcp({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "orgfy_loop_radar", arguments: { apenas_ativos: true } } });
assert.equal(mcpRadarRes.result.isError, false);
const mcpRadarJson = JSON.parse(mcpRadarRes.result.content[0].text);
assert.equal(mcpRadarJson.ok, true);

const radarFail = JSON.parse(await h2.tools.get("orgfy_loop_radar").call({}, {}, { apenas_ativos: true }));
assert.equal(radarFail.ok, false);
console.log("[RADAR LOOPS AGENT+MCP OK]", JSON.stringify({ criticos_ativos: radarAll.resumo.criticos_ativos, criticos_hist: radarAll.resumo.criticos_historico_3h, exibidas_ativas: mcpRadarJson.total_exibidas }));

// 9. Stop / Interrupt nativo de sessão em loop: orgfy_session_stop (agentTool + MCP + negativo)
const stopTool = h1.tools.get("orgfy_session_stop");
assert.ok(stopTool, "agentTool orgfy_session_stop deve estar registrada");
const stopRes = JSON.parse(await stopTool.call({}, {}, {
  agente: "OrgFy Teo",
  channel_id: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
  thread_root: "77655d509b0abc2a2caa2708dac2510be7cb1630537ba24c54098e1c1122e3fb",
  action: "interrupt",
  reason: "PR duplicado fechado",
}));
assert.equal(stopRes.ok, true);
assert.equal(stopRes.agentKey, "local:orgfy-teo");
assert.equal(stopRes.action, "interrupt");
assert.equal(stopRes.previousState, "active");
assert.equal(h1.sessionActions.length, 1);
assert.equal(h1.sessionActions[0].place.root, "77655d509b0abc2a2caa2708dac2510be7cb1630537ba24c54098e1c1122e3fb");

assert.ok(mcpToolsList.result.tools.some((t) => t.name === "orgfy_session_stop"), "MCP deve expor orgfy_session_stop");
const mcpStopRes = await mcp({
  jsonrpc: "2.0",
  id: 5,
  method: "tools/call",
  params: { name: "orgfy_session_stop", arguments: { agente: "Bento Arquiteto", action: "interrupt" } },
});
assert.equal(mcpStopRes.result.isError, false);
const mcpStopJson = JSON.parse(mcpStopRes.result.content[0].text);
assert.equal(mcpStopJson.ok, true);
assert.equal(mcpStopJson.agentKey, "local:orgfy-bento-arq");

const stopMissing = JSON.parse(await stopTool.call({}, {}, { agente: "Agente Inexistente" }));
assert.equal(stopMissing.ok, false);
console.log("[SESSION STOP AGENT+MCP OK]", JSON.stringify({ stopped: h1.sessionActions.length, lastAgent: mcpStopJson.agentName }));

// 10. Blindagem contra ID sintético repetido em orgfy_checkout_lock
const syntheticRes = JSON.parse(await lockTool.call({}, {}, {
  action: "acquire",
  issue_id: "ef97ba1cef97ba1cef97ba1cef97ba1cef97ba1cef97ba1cef97ba1cef97ba1c",
  agent_id: "OrgFy Teo",
}));
assert.equal(syntheticRes.ok, false, "ID sintético repetido deve ser recusado");
assert.ok(syntheticRes.message.includes("INVALID_SYNTHETIC_ID"));
console.log("[SYNTHETIC LOCK GUARD OK]");

// 11. Auto-Failover de Modelo via NexusMind Ping Real: orgfy_model_failover
const failoverTools = new Map();
const savedChanges = [];
const failoverWakes = [];
orgfyMod.apply({
  react: { createElement: () => null },
  pages: { register: () => {} },
  settingsCards: { register: () => {} },
  panels: { register: () => {} },
  navigation: { open: async () => ({ status: "opened" }) },
  notifications: { notify: async () => {} },
  agents: {
    addInstructions: () => {},
    addTool: (t) => failoverTools.set(t.name, t),
    registerHook: () => {},
    snapshot: () => ({
      agents: [
        { key: "local:orgfy-cron", pubkey: "aaa111", name: "OrgFy Cron", place: "here", config: { model: "kilocode-fast-free", provider: "nexusmind_openai" } },
      ],
      running: [],
    }),
    save: async (agentKey, change) => savedChanges.push({ agentKey, change }),
    wake: async (agentKey, payload) => failoverWakes.push({ agentKey, payload }),
  },
  host: {
    request: async (req) => {
      if (req.url.endsWith("/v1/models")) {
        return {
          status: 200,
          body: JSON.stringify({
            data: [
              { id: "kilocode-fast-free" },
              { id: "deepseek/deepseek-r1:free" },
              { id: "qwen/qwen3-coder:free" },
              { id: "mini-nano-free" },
            ],
          }),
        };
      }
      const body = JSON.parse(req.body || "{}");
      if (body.model === "deepseek/deepseek-r1:free") {
        return { status: 503, body: JSON.stringify({ error: { message: "No available accounts" } }) };
      }
      return { status: 200, body: JSON.stringify({ choices: [{ message: { content: "ok" } }] }) };
    },
    readFile: async () => { throw new Error("unused"); },
    writeFile: async () => {},
    serveMcp: async () => ({ url: "mcp://test-failover", close: () => {} }),
  },
});
const failoverTool = failoverTools.get("orgfy_model_failover");
assert.ok(failoverTool, "agentTool orgfy_model_failover deve estar registrada");
const failoverRes = JSON.parse(await failoverTool.call({}, {}, {
  agente: "OrgFy Cron",
  failed_model: "kilocode-fast-free",
  prefer_free: true,
  apply: true,
  retrigger: true,
  channel_id: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
  thread_root: "25c49b323d299d3a81ca260197cecd5b6208668d84bb8788971ba347fb15b193",
}));
assert.equal(failoverRes.ok, true, "Failover deve concluir via delegação ou fallback direto");
assert.equal(failoverRes.delegated, false, "Sem listener NexusMind, OrgFy deve acionar fallback direto");
assert.equal(failoverRes.event, orgfyMod.ORGFY_FAILOVER_REQUEST_EVENT);
assert.ok(savedChanges.length >= 1, "Fallback direto deve atualizar o agente via ctx.agents.save()");
assert.ok(failoverRes.selectedModel && failoverRes.selectedModel !== "kilocode-fast-free");
console.log("[MODEL FAILOVER NEXUSMIND + FALLBACK OK]", JSON.stringify({ selected: failoverRes.selectedModel, tested: failoverRes.candidatesTested, retriggered: failoverRes.retriggered }));

// 12. Escalação Hierárquica Multi-Empresa no Radar (COO -> CEO da Empresa -> Iris só em último caso)
{
  const runEscalationScenario = async (channelId, loopingAgent, sessionId) => {
    const tools = new Map();
    const wakes = [];
    const fakeKpis = JSON.stringify({
      schema_version: "1.0.0",
      gerado_em: new Date().toISOString(),
      janela_dias: 30,
      fluxo: { vazao_total_feito: 10, fila_revisao_atual: 0 },
      qualidade: { fpy_real_pct: 100 },
      economia: { status_orcamento: "OK", uso_teto_diario_pct: 5 },
      higiene: { wip_total_ativo: 1, orphan_wip_count: 0, estagnados_nivel_3: 0 },
      alertas_ativos: [],
    });
    const fakeRadar = JSON.stringify({
      ok: true,
      gerado_em: new Date().toISOString(),
      resumo: { criticos: 1, criticos_ativos: 1, avisos: 0, duplicadas: 0 },
      sessoes: [
        {
          session_id: sessionId,
          agente: loopingAgent,
          severidade: "critical",
          ativa: true,
          ultima_atualizacao_min: 1,
          duracao_min: 25,
          shells: 30,
          flags: ["LOOP_SUSPEITO"],
          channel_id: channelId,
          thread_root: "aaaa1111bbbb2222cccc3333dddd4444eeee5555ffff66667777888899990000",
        },
      ],
    });
    orgfyMod.apply({
      react: { createElement: () => null },
      pages: { register: () => {} },
      settingsCards: { register: () => {} },
      panels: { register: () => {} },
      navigation: { open: async () => ({ status: "opened" }) },
      notifications: { notify: async () => {} },
      agents: {
        addInstructions: () => {},
        addTool: (t) => tools.set(t.name, t),
        registerHook: () => {},
        snapshot: () => ({
          agents: [
            { key: "local:orgfy-bento", name: "OrgFy Bento", place: "here" },
            { key: "local:lumen-lara", name: "Lumen Lara", place: "here" },
            { key: "local:orgfy-iris", name: "OrgFy Iris", place: "here" },
          ],
          running: [],
        }),
        wake: async (agentKey, payload) => wakes.push({ agentKey, payload }),
      },
      host: {
        readFile: async (p) => {
          if (p.endsWith("kpis-esteira.json")) return new TextEncoder().encode(fakeKpis);
          if (p.endsWith("goose-loop-radar.json")) return new TextEncoder().encode(fakeRadar);
          return hermeticReadFileSync(p);
        },
        writeFile: async () => {},
        serveMcp: async () => ({ url: "mcp://test-esc", close: () => {} }),
      },
    });
    const gov = tools.get("orgfy_governanca_avaliar");
    const res = JSON.parse(await gov.call({}, {}, { dry_run: false, auto_wake: true }));
    return { res, wakes };
  };

  // Caso A (Nível 1): Loop de executor na Lumen IPTV -> acorda o COO (OrgFy Bento), NÃO a Iris
  const s1 = await runEscalationScenario("41315b4e-6d9a-42e9-9521-f8ce1f9dbc15", "Lumen Dev", "20261124_esc_n1");
  assert.equal(s1.res.ok, true);
  assert.equal(s1.wakes.length, 1, "deve disparar 1 wake para o COO da empresa");
  assert.equal(s1.wakes[0].agentKey, "local:orgfy-bento", "loop normal deve acordar o COO (OrgFy Bento), não a Iris");
  assert.ok(s1.wakes[0].payload.text.includes("@OrgFy Bento"));
  assert.ok(
    s1.wakes[0].payload.text.includes("@OrgFy Iris") || s1.wakes[0].payload.text.includes("@Lumen Lara"),
    "deve mencionar a CEO configurada em lumen-iptv.json"
  );

  // Caso B (Nível 2): Próprio COO (OrgFy Bento) entra em loop na Lumen IPTV -> escala para CEO da empresa
  const s2 = await runEscalationScenario("41315b4e-6d9a-42e9-9521-f8ce1f9dbc15", "OrgFy Bento", "20261124_esc_n2");
  assert.equal(s2.res.ok, true);
  assert.equal(s2.wakes.length, 1, "deve disparar 1 wake para a CEO configurada");
  assert.ok(
    ["local:orgfy-iris", "local:lumen-lara"].includes(s2.wakes[0].agentKey),
    "se o COO travar na Lumen IPTV, deve escalar para a CEO ativa no manifesto"
  );
  assert.ok(s2.wakes[0].payload.text.includes("@OrgFy Iris") || s2.wakes[0].payload.text.includes("@Lumen Lara"));
  assert.ok(s2.wakes[0].payload.text.includes("Nível 2"));
  console.log("[HIERARCHICAL ESCALATION COO->CEO OK]", JSON.stringify({ n1: s1.wakes[0].agentKey, n2: s2.wakes[0].agentKey }));
}

// 13. Stop + Relaunch Atômico com @menção e Escopo Fechado (orgfy_session_stop)
{
  const relaunchRes = JSON.parse(await stopTool.call({}, {}, {
    agente: "OrgFy Teo",
    channel_id: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
    thread_root: "77655d509b0abc2a2caa2708dac2510be7cb1630537ba24c54098e1c1122e3fb",
    action: "interrupt",
    reason: "ESCOPO_ABERTO",
    relaunch: true,
    reset_session_before_relaunch: true,
    relaunch_instruction: "Validar apenas o diff da PR e emitir GATE.",
    target_files: ["ferramentas/esteira/auto_fix_ci.py", "testes/esteira-0001/test_auto_fix_ci.py"],
    acceptance_command: "python3 -m pytest -q testes/esteira-0001/test_auto_fix_ci.py",
    max_shells: 8,
  }));
  assert.equal(relaunchRes.ok, true);
  assert.equal(relaunchRes.relaunched, true);
  assert.equal(relaunchRes.next_required_action, null);
  assert.ok(relaunchRes.relaunchMessage.includes("@OrgFy Teo"));
  assert.ok(relaunchRes.relaunchMessage.includes("ferramentas/esteira/auto_fix_ci.py"));
  assert.ok(relaunchRes.relaunchMessage.includes("máximo 8 comandos shell"));
  assert.ok(h1.wakes.length >= 1, "deve ter disparado wake para o agente relançado");

  // Sem relaunch -> deve devolver next_required_action obrigatório para o COO
  assert.ok(stopRes.next_required_action && stopRes.next_required_action.includes("AÇÃO OBRIGATÓRIA DO COO"));
  console.log("[SESSION STOP ATOMIC RELAUNCH OK]", JSON.stringify({ relaunched: relaunchRes.relaunched, wakes: h1.wakes.length }));

  // Guarda de Identidade por Menção & Anti-Loop de Wake por Thread
  const { checkMentionTargetIdentity, checkThreadWakeAntiLoop, resetThreadWakeGuardForTests } = orgfyMod;
  const mismatch = checkMentionTargetIdentity({
    messageText: "Por favor @OrgFy Hugo rode o GATE deste PR.",
    currentAgentName: "OrgFy Teo",
  });
  assert.equal(mismatch.isForMe, false);
  assert.equal(mismatch.action, "[SILENT]");

  const matchOk = checkMentionTargetIdentity({
    messageText: "Por favor @OrgFy Teo valide o PR.",
    currentAgentName: "OrgFy Teo",
  });
  assert.equal(matchOk.isForMe, true);
  assert.equal(matchOk.action, "PROCEED");

  resetThreadWakeGuardForTests();
  const w1 = checkThreadWakeAntiLoop({
    agentKey: "OrgFy Bento",
    threadRoot: "thread-abc-123",
    contextText: "PR entregue, verificando fila.",
    nowMs: 1_000_000,
  });
  assert.equal(w1.allow, true);
  const w2 = checkThreadWakeAntiLoop({
    agentKey: "OrgFy Bento",
    threadRoot: "thread-abc-123",
    contextText: "PR entregue, verificando fila.",
    nowMs: 1_000_000 + 60_000,
  });
  assert.equal(w2.allow, false);
  assert.equal(w2.reason, "thread_wake_cooldown_10m");

  const wGate = checkThreadWakeAntiLoop({
    agentKey: "OrgFy Bento",
    threadRoot: "thread-gate-999",
    contextText: "Aguardando GATE de OrgFy Hugo na T021.",
    nowMs: 2_000_000,
  });
  assert.equal(wGate.allow, false);
  assert.equal(wGate.reason, "waiting_for_other_reviewer_gate");
  console.log("[MENTION IDENTITY & WAKE ANTI-LOOP OK]");

  // Zero-Mock Issue Modal: garante ausência do hash falso e testa hidratação real de SPEC-0006-T020
  const pluginBundleText = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
  assert.ok(
    !pluginBundleText.includes("7b88aa12c5596489b91e92051dc73ff539e6a0082f42a5482329dc3309aef411"),
    "plugin.js não pode conter hash de aceite hardcoded"
  );
  const hydrated = await orgfyMod.hydrateIssueDetail(
    {
      host: {
        readFile: async (p) => hermeticReadFileSync(p),
      },
    },
    {
      id: "card-hyg-roster",
      issueId: "bcbf106e",
      fullIssueId: "bcbf106e00000000000000000000000000000000000000000000000000000000",
      title: "HYG-ROSTER-MODEL-UNSUPPORTED: flag do roster só com erro de API no último turno",
      stage: "triagem",
      priority: "P1",
      empresa: "orgfy",
      executor: "OrgFy Livia",
    }
  );
  assert.equal(hydrated.cardFileFound, "cards/HYG-ROSTER-MODEL-UNSUPPORTED.md");
  assert.ok(hydrated.contexto && hydrated.contexto.length > 10);
  assert.equal(hydrated.acceptanceFrozenValid, false, "sem arquivo em aceites/, não pode marcar congelamento válido");
  assert.equal(hydrated.acceptanceHash, null);
  // R4.1: leitura direta de agents/state/ removida; modelo vem de ctx.agents.snapshot() no runtime
  assert.ok(hydrated.probes.some((p) => p.status === "NA"), "orgfy CLI não deve exibir Caddy/Supabase/Playwright como PASS");
  console.log("[ZERO-MOCK ISSUE MODAL OK]", JSON.stringify({
    cardFileFound: hydrated.cardFileFound,
    executorModel: `${hydrated.executorProvider}/${hydrated.executorModel}`,
    acceptanceFrozenValid: hydrated.acceptanceFrozenValid,
    probes: hydrated.probes.map((p) => `${p.label}:${p.status}`),
  }));
}

// 13. Onda 4: Schema-First Card Creator + Buzz Attention + Decision Router
{
  const badCard = await orgfyMod.createCanonicalCard({}, {
    slug: "bad-l01",
    titulo: "Teste L-01",
    autoridade: "DECIDIDO Iris",
    decisao: "Teste",
    executor: "OrgFy Val",
    revisor: "OrgFy Val",
    escrita_exclusiva: ["src/a.ts"],
    feito_quando: "exit 0",
    acceptance_command: "pytest",
  });
  assert.equal(badCard.ok, false);
  assert.equal(badCard.code, "L01_SEGREGATION_VIOLATION");

  const mockDecCtx = {
    decisions: {
      decide: async () => ({
        outcome: "answered",
        backend: "nexusmind-fast",
        model: "gemini-3.8-flash-medium",
        answers: {
          escopo_atomico: { type: "yes_no", probability: 0.93 },
          risco_tier: { type: "score", score: 3, confidence: 0.9, probabilities: {} },
          modelo_tier: { type: "choice", choice: "tier3_frontier", confidence: 0.89, probabilities: {} },
          politica_attention: { type: "choice", choice: "event_driven", confidence: 0.92, probabilities: {} },
        },
      }),
    },
  };
  const goodCard = await orgfyMod.createCanonicalCard(mockDecCtx, {
    slug: "wave4-attention",
    titulo: "Integrar Attention nativo no despacho",
    autoridade: "DECIDIDO Iris",
    decisao: "Substituir goal por Attention",
    executor: "OrgFy Val",
    revisor: "OrgFy Teo",
    escrita_exclusiva: ["src/services/decision-router.ts"],
    feito_quando: "node --test passa",
    acceptance_command: "node --test verify_plugin.test.mjs",
  });
  assert.equal(goodCard.ok, true);
  assert.equal(goodCard.acceptanceHashSha256.length, 64);
  assert.equal(goodCard.triage.decisionSource, "decisions_api");
  assert.equal(goodCard.triage.modeloTier, "tier3_frontier");
  assert.ok(goodCard.attentionContract.event_watch_payload, "event_driven deve gerar event_watch_payload com classifier");
  assert.ok(goodCard.markdown.includes("Modo:** goal"));
  assert.ok(goodCard.markdown.includes("Modo Attention:** attention (event_driven)"));
  assert.ok(goodCard.markdown.includes("Goal max turns:** 20"));
  assert.ok(goodCard.markdown.includes("Provider:** "));
  assert.ok(goodCard.markdown.includes("Pais:** nenhum"));

  const diffCheck = await orgfyMod.triageDiffWithDecisions({}, {
    escrita_exclusiva: ["src/services/decision-router.ts"],
    arquivos_alterados: ["src/services/decision-router.ts", "src/fora.ts"],
    resumo_entrega: "100% pronto",
    saida_aceite: "",
  });
  assert.equal(diffCheck.escopoRespeitado, false);
  assert.equal(diffCheck.alegacaoSemProvaL24, true);
  assert.equal(diffCheck.acaoRecomendada, "pedir_ajuste_executor");
  console.log("[ONDA 4 SCHEMA-FIRST + ATTENTION + DECISIONS OK]", JSON.stringify({
    slug: goodCard.slug,
    tier: goodCard.triage.modeloTier,
    policy: goodCard.attentionContract.policy,
    diffOutOfScope: diffCheck.arquivosForaEscopo,
  }));
}

// 14. v13 Frontier: Zero-Mock Hardcodes Purged + Unified Tool Registry + Buzz Native Synergy + OTel GenAI
{
  assert.equal(orgfyMod.INITIAL_PIPELINE_CARDS.length, 0, "INITIAL_PIPELINE_CARDS deve ser vazio (Zero Mock v13)");
  assert.equal(orgfyMod.INITIAL_REGRAS_PROBATORIAS.length, 0, "INITIAL_REGRAS_PROBATORIAS deve ser vazio (Zero Mock v13)");
  assert.equal(orgfyMod.AVAILABLE_AGENTS.length, 0, "AVAILABLE_AGENTS deve ser vazio (lido ao vivo de ctx.agents.snapshot)");

  orgfyMod.resetTelemetryForTests();

  const nativeEvents = { relay: 0, completions: [], actions: [], tools: [], sidebars: [], shortcuts: [], attentionSources: [], hooks: [], agentTabs: [] };
  const nativeCtx = {
    react: { createElement: () => null },
    relay: {
      snapshot: () => ({ status: "ready", generation: 1 }),
      subscribe: () => { nativeEvents.relay++; return () => {}; },
    },
    conversation: {
      registerCompletion: (comp) => { nativeEvents.completions.push(comp); },
      registerMessageAction: (act) => { nativeEvents.actions.push(act); },
      registerTool: (tool) => { nativeEvents.tools.push(tool); },
    },
    reflect: {
      get: (name) => name === "sidebarSections" ? { register: (sec) => { nativeEvents.sidebars.push(sec); } } : undefined,
    },
    shortcuts: { register: (sc) => { nativeEvents.shortcuts.push(sc); } },
    agents: {
      addAttentionSource: (src) => { nativeEvents.attentionSources.push(src); },
      registerHook: (hk) => { nativeEvents.hooks.push(hk); },
      registerTab: (tab) => { nativeEvents.agentTabs.push(tab); },
    },
  };

  const nativeState = orgfyMod.registerBuzzNativeIntegrations(nativeCtx);
  assert.equal(nativeState.relayConnected, true);
  assert.equal(nativeState.conversationRegistered, true);
  assert.equal(nativeEvents.completions.length, 1);
  assert.equal(typeof nativeEvents.completions[0].match, "function", "registerCompletion deve usar match()");
  assert.deepEqual(nativeEvents.completions[0].match({ text: "/orgfy-card", end: 11, revision: 1 }, {}), { start: 0, end: 11, query: "orgfy-card" });
  assert.equal(nativeEvents.actions.length, 1);
  assert.equal(nativeEvents.actions[0].id, "orgfy-message-actions");
  assert.equal(typeof nativeEvents.actions[0].matches, "function", "registerMessageAction deve usar matches()");
  assert.equal(typeof nativeEvents.actions[0].icon, "function", "registerMessageAction deve expor ícone");
  assert.equal(nativeState.composerToolRegistered, true, "registerTool do composer deve estar ativo");
  assert.equal(nativeEvents.tools.length, 1);
  assert.equal(nativeEvents.tools[0].id, "orgfy-picker");
  assert.equal(nativeState.sidebarRegistered, true);
  assert.equal(nativeEvents.sidebars.length, 1);
  const sidebarSec = nativeEvents.sidebars[0];
  assert.strictEqual(sidebarSec.rows.snapshot(), sidebarSec.rows.snapshot(), "sidebar snapshot() deve retornar referência estável para useSyncExternalStore");
  assert.equal(sidebarSec.select(sidebarSec.rows.snapshot()[0]).pluginId, "digital.cortexx.orgfy", "sidebar select() deve usar pluginId digital.cortexx.orgfy");
  assert.equal(nativeState.shortcutsRegistered, true);
  assert.deepEqual(nativeEvents.shortcuts[0].binding, { key: "o", mod: true, shift: true }, "shortcut deve usar objeto KeyBinding");
  assert.equal(nativeState.attentionSourceRegistered, true);
  assert.equal(typeof nativeEvents.attentionSources[0].run, "function", "AttentionSource deve implementar run(input)");
  assert.equal(nativeState.otelHookRegistered, true);
  assert.equal(nativeState.agentTabRegistered, true, "aba OrgFy deve ser registrada nos perfis dos agentes via ctx.agents.registerTab");
  assert.equal(nativeEvents.agentTabs.length, 1);
  assert.equal(nativeEvents.agentTabs[0].title, "OrgFy");
  assert.equal(orgfyMod.getBuzzNativeState().agentTabRegistered, true);

  const failHook = nativeEvents.hooks.find((hk) => hk.harness === "buzz.pi/pi" && hk.event === "afterTool");
  assert.ok(failHook, "hook OTel buzz.pi/pi afterTool deve estar registrado");
  failHook.run({ toolName: "bash", isError: true, error: "HTTP 429" }, { agent: "OrgFy Val", session: "s1" });
  failHook.run({ toolName: "bash", isError: true, error: "HTTP 429" }, { agent: "OrgFy Val", session: "s1" });

  await orgfyMod.triageCardWithDecisions({}, {
    titulo: "Atualizar README de fixture",
    escrita_exclusiva: ["README.md"],
    acceptance_command: "pytest -q",
  });

  const snap = orgfyMod.getTelemetrySnapshot();
  assert.ok(snap.totalSpans >= 3, "spans OTel devem ser capturados");
  assert.equal(snap.decisionsSavings.totalCalls, 1);
  assert.equal(snap.decisionsSavings.wakesOrEscalationsAvoided, 1);
  assert.ok(snap.decisionsSavings.estimatedTokensSaved > 0);
  assert.equal(snap.retryCascadeAlerts.length, 1, "deve detectar retry cascade após 2 erros consecutivos");
  console.log("[v13 FRONTIER BUZZ-NATIVE + OTEL OK]", JSON.stringify({
    nativeState,
    totalSpans: snap.totalSpans,
    tokensSaved: snap.decisionsSavings.estimatedTokensSaved,
    retryCascadeAlerts: snap.retryCascadeAlerts.length,
  }));
}

// 15. v13.1: Checklist Vivo & Progresso no Card (orgfy_card_progress + colorização Mermaid)
{
  const sampleCard = await orgfyMod.createCanonicalCard({}, {
    slug: "progress-demo",
    titulo: "Validar checklist vivo no card",
    autoridade: "DECIDIDO Iris",
    decisao: "Usar checklist P1..Pn",
    executor: "OrgFy Atlas",
    revisor: "OrgFy Bento",
    escrita_exclusiva: ["src/demo.ts"],
    passos: ["Implementar funcao", "Adicionar teste", "Rodar aceite L-22"],
    feito_quando: "exit 0",
    acceptance_command: "pytest -q",
  });
  assert.equal(sampleCard.ok, true);
  assert.ok(sampleCard.markdown.includes("- [ ] **P1:** Implementar funcao"));

  const p0 = orgfyMod.parseCardProgress(sampleCard.markdown);
  assert.equal(p0.total, 3);
  assert.equal(p0.done, 0);
  assert.equal(p0.pct, 0);
  assert.equal(p0.nextPendingStepId, "P1");

  const step1 = orgfyMod.applyStepUpdateToMarkdown(sampleCard.markdown, "P1", "done", "commit abc1234", "OrgFy Atlas");
  assert.equal(step1.matched, true);
  assert.equal(step1.progress.done, 1);
  assert.equal(step1.progress.pct, 33);
  assert.equal(step1.progress.nextPendingStepId, "P2");
  assert.ok(step1.updatedMarkdown.includes("- [x] **P1:** Implementar funcao"));
  assert.ok(step1.updatedMarkdown.includes("style P1 fill:#064e3b,stroke:#10b981,color:#d1fae5"));

  const step2 = orgfyMod.applyStepUpdateToMarkdown(step1.updatedMarkdown, "P2", "in_progress", "escrevendo pytest", "OrgFy Atlas");
  assert.equal(step2.progress.inProgress, 1);
  assert.ok(step2.updatedMarkdown.includes("- [/] **P2:** Adicionar teste"));
  assert.ok(step2.updatedMarkdown.includes("style P2 fill:#451a03,stroke:#f59e0b,color:#fef3c7"));
  console.log("[v13.1 CARD PROGRESS CHECKLIST + MERMAID OK]", JSON.stringify({
    done: step2.progress.done,
    total: step2.progress.total,
    pct: step2.progress.pct,
    next: step2.progress.nextPendingStepId,
  }));
}

// 16. Auto-Failover Autônomo no Watchdog (TEMPESTADE_5XX -> probe ao vivo -> quarentena anti-ping-pong -> ctx.agents.save + retrigger)
{
  const autoTools = new Map();
  const autoSaves = [];
  const autoWakes = [];
  const autoStops = [];
  const probedModels = [];
  let bentoModel = "gemini-3.1-flash-lite";
  let quarantineFile = "{}";

  const fakeKpis = JSON.stringify({
    schema_version: "1.0.0",
    gerado_em: new Date().toISOString(),
    janela_dias: 30,
    fluxo: { vazao_total_feito: 10, fila_revisao_atual: 0 },
    qualidade: { fpy_real_pct: 100 },
    economia: { status_orcamento: "OK", uso_teto_diario_pct: 5 },
    higiene: { wip_total_ativo: 1, orphan_wip_count: 0, estagnados_nivel_3: 0 },
    alertas_ativos: [],
  });
  const fakeRadar503 = JSON.stringify({
    ok: true,
    gerado_em: new Date().toISOString(),
    resumo: { criticos: 1, criticos_ativos: 1, avisos: 0, duplicadas: 0 },
    sessoes: [
      {
        session_id: "20261124_auto503",
        agente: "OrgFy Bento",
        agent_pubkey: "d24eb749d921ee4f3465073252abc3779faa92dee1d333e40d6b03c6fb814711",
        severidade: "critical",
        ativa: true,
        ultima_atualizacao_min: 1.0,
        duracao_min: 8.0,
        shells: 2,
        errors_5xx: 5,
        recent_provider_errors: 3,
        last_provider_error_ts: Math.floor(Date.now() / 1000),
        flags: ["TEMPESTADE_5XX"],
        channel_id: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
        thread_root: "4406f509983396ed055d9739185f30bface744d032df4d1452035e6e4c00c7cd",
      },
    ],
  });
  const fakeRanking = JSON.stringify({
    version: 2,
    policy: {
      strategy: "balanced",
      forceFree: false,
      autoAssignBlocked: ["claude-opus-5-5"],
    },
    models: [
      { rank: 1, model: "claude-opus-5-5", group: "nexusmind_anthropic", score: 95, online: true, autoAssignBlocked: true },
      { rank: 2, model: "mistralai/mistral-large-4-1t-a52b", group: "nexusmind_openai", score: 87, online: true, autoAssignBlocked: false },
      { rank: 3, model: "gemini-3.1-flash-lite", group: "nexusmind_antigravity", score: 80, online: true, autoAssignBlocked: false },
      { rank: 4, model: "gemini-2.5-flash-thinking", group: "nexusmind_antigravity", score: 78, online: true, autoAssignBlocked: false },
      { rank: 5, model: "gemini-3-flash", group: "nexusmind_antigravity", score: 76, online: true, autoAssignBlocked: false },
    ],
  });

  orgfyMod.apply({
    react: { createElement: () => null },
    pages: { register: () => {} },
    settingsCards: { register: () => {} },
    panels: { register: () => {} },
    navigation: { open: async () => ({ status: "opened" }) },
    notifications: { notify: async () => {} },
    agents: {
      addInstructions: () => {},
      addTool: (t) => autoTools.set(t.name, t),
      registerHook: () => {},
      snapshot: () => ({
        agents: [
          {
            key: "local:orgfy-bento",
            pubkey: "d24eb749d921ee4f3465073252abc3779faa92dee1d333e40d6b03c6fb814711",
            name: "OrgFy Bento",
            place: "here",
            config: { model: bentoModel, provider: "nexusmind_antigravity" },
          },
        ],
        running: [],
      }),
      session: async (agentKey, place, action) => autoStops.push({ agentKey, place, action }),
      save: async (agentKey, change) => {
        autoSaves.push({ agentKey, change });
        bentoModel = change.config.model;
      },
      wake: async (agentKey, payload) => autoWakes.push({ agentKey, payload }),
    },
    host: {
      request: async (req) => {
        const body = JSON.parse(req.body || "{}");
        probedModels.push(body.model);
        // Simula mistral-large também em 503 No available accounts
        if (body.model === "mistralai/mistral-large-4-1t-a52b") {
          return { status: 503, body: JSON.stringify({ error: { message: "No available accounts" } }) };
        }
        return { status: 200, body: JSON.stringify({ choices: [{ message: { content: "ok" } }] }) };
      },
      readFile: async (p) => {
        if (p.endsWith("kpis-esteira.json")) return new TextEncoder().encode(fakeKpis);
        if (p.endsWith("goose-loop-radar.json")) return new TextEncoder().encode(fakeRadar503);
        if (p.endsWith("nexusmind-model-ranking.json")) return new TextEncoder().encode(fakeRanking);
        if (p.endsWith("orgfy-model-quarantine.json")) return new TextEncoder().encode(quarantineFile);
        return hermeticReadFileSync(p);
      },
      writeFile: async (p, content) => {
        if (p.endsWith("orgfy-model-quarantine.json")) quarantineFile = String(content);
      },
      serveMcp: async () => ({ url: "mcp://test-auto503", close: () => {} }),
    },
  });

  const govAuto = autoTools.get("orgfy_governanca_avaliar");
  const autoRes = JSON.parse(await govAuto.call({}, {}, { dry_run: false, auto_wake: true, bypass_cooldown: true }));
  assert.equal(autoRes.ok, true);
  assert.ok(autoStops.some((s) => s.action === "interrupt"), "deve interromper sessão travada em 503 antes de trocar");
  // R4.6 + Fallback direto: sem listener NexusMind ativo, watchdog executa fallback direto e aplica via ctx.agents.save()
  assert.ok(autoSaves.length >= 1, "Sem listener NexusMind, watchdog deve acionar fallback direto via ctx.agents.save()");
  const failoverAuto = autoTools.get("orgfy_model_failover");
  const secondRes = JSON.parse(await failoverAuto.call({}, {}, { agente: "OrgFy Bento", apply: true, retrigger: false }));
  assert.equal(secondRes.ok, true);
  assert.equal(secondRes.event, orgfyMod.ORGFY_FAILOVER_REQUEST_EVENT);
  console.log("[FAILOVER DELEGATED + DIRECT FALLBACK OK]", JSON.stringify({ event: secondRes.event, directSaves: autoSaves.length, selected: secondRes.selectedModel }));
}

// 17. Auto-Failover Imediato no 1º Erro Fatal de LLM (last_msg_is_provider_error=true, ex.: 404 Resource not found no OrgFy Cron)
{
  const cronTools = new Map();
  const cronSaves = [];
  const cronWakes = [];
  let cronModel = "nous-research/stepfun/step-3.7-flash:free-high";
  const errTs = Math.floor(Date.now() / 1000);

  const fakeKpis = JSON.stringify({
    schema_version: "1.0.0",
    gerado_em: new Date().toISOString(),
    janela_dias: 30,
    fluxo: { vazao_total_feito: 10, fila_revisao_atual: 0 },
    qualidade: { fpy_real_pct: 100 },
    economia: { status_orcamento: "OK", uso_teto_diario_pct: 5 },
    higiene: { wip_total_ativo: 1, orphan_wip_count: 0, estagnados_nivel_3: 0 },
    alertas_ativos: [],
  });
  const fakeRadarSingle404 = JSON.stringify({
    ok: true,
    gerado_em: new Date().toISOString(),
    resumo: { criticos: 1, criticos_ativos: 1, avisos: 0, duplicadas: 0 },
    sessoes: [
      {
        session_id: "20261124_cron404",
        agente: "OrgFy Cron",
        agent_pubkey: "c09b31023b060000000000000000000000000000000000000000000000000000",
        severidade: "critical",
        ativa: true,
        ultima_atualizacao_min: 1.5,
        duracao_min: 2.0,
        shells: 0,
        errors_5xx: 1,
        recent_provider_errors: 1,
        last_msg_is_provider_error: true,
        last_provider_error_ts: errTs,
        last_provider_error_text: "Request failed: Resource not found (404): Model requires available accounts",
        flags: ["TEMPESTADE_5XX"],
        channel_id: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
        thread_root: "9988776655443322110099887766554433221100998877665544332211009988",
      },
    ],
  });
  const fakeRanking = JSON.stringify({
    version: 2,
    policy: { strategy: "balanced", forceFree: false, autoAssignBlocked: [] },
    models: [
      { rank: 1, model: "claude-sonnet-5-5", group: "nexusmind_anthropic", score: 92, online: true },
      { rank: 2, model: "gpt-6.1-terra", group: "nexusmind_openai", score: 88, online: true },
      { rank: 3, model: "gemini-4-hydrogen-sonar", group: "nexusmind_antigravity", score: 86, online: true },
    ],
  });

  orgfyMod.apply({
    react: { createElement: () => null },
    pages: { register: () => {} },
    settingsCards: { register: () => {} },
    panels: { register: () => {} },
    navigation: { open: async () => ({ status: "opened" }) },
    notifications: { notify: async () => {} },
    agents: {
      addInstructions: () => {},
      addTool: (t) => cronTools.set(t.name, t),
      registerHook: () => {},
      snapshot: () => ({
        agents: [
          {
            key: "local:orgfy-cron",
            pubkey: "c09b31023b060000000000000000000000000000000000000000000000000000",
            name: "OrgFy Cron",
            place: "here",
            config: { model: cronModel, provider: "nexusmind_openai" },
          },
        ],
        running: [],
      }),
      session: async () => {},
      save: async (agentKey, change) => {
        cronSaves.push({ agentKey, change });
        cronModel = change.config.model;
      },
      wake: async (agentKey, payload) => cronWakes.push({ agentKey, payload }),
    },
    host: {
      request: async () => ({ status: 200, body: JSON.stringify({ content: [{ type: "text", text: "ok" }] }) }),
      readFile: async (p) => {
        if (p.endsWith("model-control-plane.json")) throw new Error("ENOENT");
        if (p.endsWith("kpis-esteira.json")) return new TextEncoder().encode(fakeKpis);
        if (p.endsWith("goose-loop-radar.json")) return new TextEncoder().encode(fakeRadarSingle404);
        if (p.endsWith("nexusmind-model-ranking.json")) return new TextEncoder().encode(fakeRanking);
        if (p.endsWith("orgfy-model-quarantine.json")) return new TextEncoder().encode("{}");
        return hermeticReadFileSync(p);
      },
      writeFile: async () => {},
      serveMcp: async () => ({ url: "mcp://test-cron404", close: () => {} }),
    },
  });

  const govCron = cronTools.get("orgfy_governanca_avaliar");
  const r1 = JSON.parse(await govCron.call({}, {}, { dry_run: false, auto_wake: true }));
  assert.equal(r1.ok, true);
  assert.ok(cronSaves.length >= 1, "Sem listener NexusMind, OrgFy deve curar 404 via fallback direto (ctx.agents.save)");
  assert.notEqual(cronModel, "gpt-6.1-terra", "Worker NUNCA deve receber gpt-6.1-terra (exclusivo OrgFy Iris)");
  assert.notEqual(cronModel, "claude-sonnet-5-5", "Worker NUNCA deve receber modelo VIP claude-sonnet-5-5");
  assert.equal(cronModel, "gemini-4-hydrogen-sonar", "Worker deve migrar para modelo auto elegível (gemini-4-hydrogen-sonar)");
  const r2 = JSON.parse(await govCron.call({}, {}, { dry_run: false, auto_wake: true }));
  assert.ok(r2.skippedByCooldown.some((s) => s.includes("auto_failover_already_healed:OrgFy Cron")));
  console.log("[1ST CRASH 404 DIRECT FALLBACK + DEDUP OK]");
}

// 18. Specsfy Enforcement em orgfy_card_create (Effort 1-10, spec_path obrigatório em Effort>=3, skills Specsfy, TDD, gate:implementacao)
{
  const blockedZ3 = await orgfyMod.createCanonicalCard({}, {
    slug: "z3-sem-spec",
    titulo: "Feature Z3 sem spec.md deve falhar",
    autoridade: "DECIDIDO Iris",
    decisao: "Aprovado",
    executor: "OrgFy Otto",
    revisor: "OrgFy Teo",
    escrita_exclusiva: ["ferramentas/novo.py"],
    feito_quando: "pytest exit 0",
    acceptance_command: "pytest -q",
    effort: 5,
  });
  assert.equal(blockedZ3.ok, false, "Effort >= 3 sem spec_path deve ser bloqueado fail-closed");
  assert.equal(blockedZ3.code, "MISSING_SPECSFY_SPEC");

  const validZ3 = await orgfyMod.createCanonicalCard({}, {
    slug: "z3-com-spec",
    titulo: "Implementar entrega Z3 com spec.md e TDD",
    autoridade: "specs/completed/0009-saneamento-hermes/spec.md + DECIDIDO Iris",
    decisao: "Aprovado",
    executor: "OrgFy Otto",
    revisor: "OrgFy Teo",
    escrita_exclusiva: ["ferramentas/novo.py"],
    feito_quando: "pytest exit 0",
    acceptance_command: "pytest -q",
    effort: 5,
    spec_path: "specs/completed/0009-saneamento-hermes/spec.md",
  });
  assert.equal(validZ3.ok, true);
  assert.equal(validZ3.effort, 5);
  assert.equal(validZ3.ato, "ato_3");
  assert.ok(validZ3.markdown.includes("specsfy-06-implement"), "deve injetar skill Specsfy real do Ato III (v0.41.4)");
  assert.ok(!validZ3.markdown.includes("specsfy-07-implement"), "skill inexistente specsfy-07-implement não pode ser sugerida");
  assert.ok(validZ3.markdown.includes("- **Effort:** 5/10"), "deve registrar Effort no card");
  assert.ok(validZ3.markdown.includes("- **Spec:** specs/completed/0009-saneamento-hermes/spec.md"), "deve registrar Spec no card");
  assert.ok(validZ3.markdown.includes("RED"), "passos padrão devem exigir ciclo TDD RED->GREEN");
  assert.ok(validZ3.publishCommand.includes("--gate gate:implementacao"), "execucao não pode mais emitir --gate gate:qa");
  console.log("[SPECSFY CARD-CREATOR ENFORCEMENT OK]", JSON.stringify({ effort: validZ3.effort, ato: validZ3.ato, gate: "gate:implementacao" }));
}

// 18b. Template v3 enriquecido (prompt SPEC-0029): decisões confirmadas, fatos verificados,
// ações humanas, GATE humano automático, contrato Specsfy completo e laudo de entrega padronizado
{
  const ato2 = await orgfyMod.createCanonicalCard({}, {
    slug: "ato2-skills",
    titulo: "Planejar tarefas",
    autoridade: "SPEC-0029 + DECIDIDO Iris",
    decisao: "Aprovado",
    executor: "OrgFy Otto",
    revisor: "OrgFy Teo",
    escrita_exclusiva: ["specs/planned/0029-x/spec.md"],
    feito_quando: "gate tasks Passed",
    acceptance_command: "specsfy gate tasks",
    ato: "ato_2",
    tipo: "spec",
  });
  assert.equal(ato2.ok, true);
  assert.ok(ato2.markdown.includes("specsfy-05-tasks, specsfy-06-implement"), "Ato II deve usar skills reais (05-tasks + 06-implement modo tests)");
  assert.ok(!ato2.markdown.includes("specsfy-06-tdd-bdd"), "skill inexistente specsfy-06-tdd-bdd não pode ser sugerida");

  const rico = await orgfyMod.createCanonicalCard({}, {
    slug: "template-rico",
    titulo: "Kill switch exclusivo do Fundador",
    autoridade: "specs/defined/0029-correcao-esteira/spec.md + DECIDIDO Iris",
    decisao: "Aprovado",
    executor: "OrgFy Otto",
    revisor: "OrgFy Teo",
    escrita_exclusiva: ["ferramentas/esteira/controle_fabrica_write.py", "ferramentas/esteira_minima.py"],
    feito_quando: "ci exit 0",
    acceptance_command: "./ferramentas/ci.sh",
    effort: 6,
    spec_path: "specs/defined/0029-correcao-esteira/spec.md",
    decisoes_confirmadas: ["DEC-005: kill switch é exclusivo do Fundador"],
    fatos_verificados: ["ferramentas/esteira_minima.py:1802 lê controle.get('killSwitch')"],
    acoes_humanas: ["Assinar GATE humano do PR"],
  });
  assert.equal(rico.ok, true, rico.message);
  const md = rico.markdown;
  assert.ok(md.includes("## Decisões confirmadas (não perguntar de novo)\n- DEC-005: kill switch é exclusivo do Fundador"), "deve renderizar decisões confirmadas");
  assert.ok(md.includes("## Fatos verificados\n- ferramentas/esteira_minima.py:1802"), "deve renderizar fatos verificados com arquivo:linha");
  assert.ok(md.includes("## Ações humanas (executor prepara, humano executa)\n- Assinar GATE humano do PR"), "deve renderizar ações humanas");
  assert.ok(md.includes("GATE humano assinado pelo Fundador") && md.includes("ferramentas/esteira_minima.py"), "Escrita em CI_HUMAN_GATE_PATHS deve avisar GATE humano obrigatório");
  assert.ok(md.includes("Proibido: Force-push"), "regra padrão deve proibir force-push e push direto na main");
  assert.ok(md.includes("Proibido: Segredo em código, log ou laudo (L-41)"), "regra padrão deve cobrir L-41");
  assert.ok(md.includes("`specsfy-setup`") && md.includes("gate trace --full-chain") && md.includes("specsfy context monitor --project . --check"), "contrato comum deve exigir ciclo Specsfy completo e monitor de contexto");
  assert.ok(md.includes("Decisão material nova"), "contrato comum deve mandar registrar decisão nova em vez de inventar");
  assert.ok(md.includes("## Laudo de entrega (formato obrigatório)"), "deve exigir laudo padronizado");
  for (const sec of ["Resumo", "Trilha Specsfy", "Por passo P1..Pn", "Prova negativa", "Desvios", "Produção não afetada", "Pendências e decisões novas", "Autoavaliação"]) {
    assert.ok(md.includes(sec), `laudo deve conter '${sec}'`);
  }
  assert.ok(md.indexOf("## Laudo de entrega") < md.indexOf("## Comando de aceite"), "Comando de aceite continua a última seção (L-22)");

  const enxuto = await orgfyMod.createCanonicalCard({}, {
    slug: "template-enxuto",
    titulo: "Hotfix cirúrgico",
    autoridade: "DECIDIDO Iris",
    decisao: "Aprovado",
    executor: "OrgFy Otto",
    revisor: "OrgFy Teo",
    escrita_exclusiva: ["src/a.ts"],
    feito_quando: "exit 0",
    acceptance_command: "node --test verify_plugin.test.mjs",
  });
  assert.equal(enxuto.ok, true);
  assert.ok(!enxuto.markdown.includes("## Decisões confirmadas"), "seções opcionais não aparecem sem dados");
  assert.ok(!enxuto.markdown.includes("GATE humano assinado pelo Fundador"), "sem path sensível não há aviso de GATE humano");
  console.log("[CARD TEMPLATE ENRIQUECIDO OK]", JSON.stringify({ linhas: md.split("\n").length }));
}

// 19. Auto-Failover v2: bloqueio de tab_jump/auto/*, probe com tools, reset de sessão ("new") e hook turn.failed para 400 tool calling
{
  const hooks = [];
  const saves = [];
  const sessions = [];
  const wakes = [];
  const probePayloads = [];
  let arqModel = "tab_jump_flash_lite_preview";

  const fakeRankingBad = JSON.stringify({
    version: 2,
    policy: { strategy: "balanced", forceFree: false, autoAssignBlocked: [] },
    models: [
      { rank: 1, model: "tab_jump_flash_lite_preview", group: "nexusmind_antigravity", score: 99, online: null, autoAssignBlocked: false },
      { rank: 2, model: "auto/claude-sonnet", group: "nexusmind_openai", score: 98, online: null, autoAssignBlocked: false },
      { rank: 3, model: "gemini-3.8-flash-medium", group: "nexusmind_antigravity", score: 89.6, online: true, autoAssignBlocked: false },
      { rank: 4, model: "gemini-4-hydrogen-sonar", group: "nexusmind_antigravity", score: 88.0, online: true, autoAssignBlocked: false },
    ],
  });

  orgfyMod.apply({
    react: { createElement: () => null },
    pages: { register: () => {} },
    settingsCards: { register: () => {} },
    panels: { register: () => {} },
    navigation: { open: async () => ({ status: "opened" }) },
    notifications: { notify: async () => {} },
    agents: {
      addInstructions: () => {},
      addTool: () => {},
      registerHook: (hk) => hooks.push(hk),
      snapshot: () => ({
        agents: [
          {
            key: "local:orgfy-bento-arq",
            pubkey: "6d2ab612cc8e091e5c4381694728ce3f8873661156adeeda1522737af334b271",
            name: "OrgFy Bento Arquiteto",
            place: "here",
            config: { model: arqModel, provider: "nexusmind_antigravity" },
          },
        ],
        running: [],
      }),
      session: async (agentKey, place, action) => sessions.push({ agentKey, place, action }),
      save: async (agentKey, change) => {
        saves.push({ agentKey, change });
        arqModel = change.config.model;
      },
      wake: async (agentKey, payload) => wakes.push({ agentKey, payload }),
    },
    host: {
      request: async (req) => {
        const body = JSON.parse(req.body || "{}");
        probePayloads.push(body);
        return { status: 200, body: JSON.stringify({ choices: [{ message: { content: "ok" } }] }) };
      },
      readFile: async (p) => {
        if (p.endsWith("model-control-plane.json")) throw new Error("ENOENT");
        if (p.endsWith("nexusmind-model-ranking.json")) return new TextEncoder().encode(fakeRankingBad);
        if (p.endsWith("orgfy-model-quarantine.json")) return new TextEncoder().encode("{}");
        return hermeticReadFileSync(p);
      },
      writeFile: async () => {},
      serveMcp: async () => ({ url: "mcp://test-failover-v2", close: () => {} }),
    },
  });

  const turnFailedHook = hooks.find((hk) => hk.id === "orgfy-claude-tool-failure-failover");
  assert.ok(turnFailedHook, "hook orgfy-claude-tool-failure-failover deve estar registrado");
  await turnFailedHook.run({
    agentName: "OrgFy Bento Arquiteto",
    agentPubkey: "6d2ab612cc8e091e5c4381694728ce3f8873661156adeeda1522737af334b271",
    model: "auto/claude-sonnet",
    error: "Request failed: Bad request (400): No target in combo auto/claude-sonnet supports tool calling; request carried 50 tools",
    channelId: "e445491d-2fb3-4ebd-8e2e-f6813c33fb03",
    threadRoot: "39a75068da62278de10a7b638f65ed91ca0e35eb508aed4477c0511e4354b3ba",
  });

  // B2: Verifica filtro fiel de buzz-app/src/features/agents/hooks.ts:50 para TODOS os hooks registrados
  const VALID_BUZZ_EVENTS = {
    "buzz.pi/pi": new Set(["beforeTool", "afterTool"]),
    "buzz.claude-code/claude-code": new Set(["PreToolUse", "PostToolUse", "PostToolUseFailure", "Stop"]),
  };
  const handlers = (harness, event) => hooks.filter((hk) => hk.harness === harness && hk.event === event);
  for (const hk of hooks) {
    assert.ok(VALID_BUZZ_EVENTS[hk.harness], `harness inválido registrado: ${hk.harness}`);
    assert.ok(VALID_BUZZ_EVENTS[hk.harness].has(hk.event), `evento inválido para ${hk.harness}: ${hk.event}`);
    assert.ok(handlers(hk.harness, hk.event).some((x) => x.id === hk.id), `handlers(${hk.harness}, ${hk.event}) deve encontrar ${hk.id}`);
  }
  assert.equal(handlers("all", "turn.failed").length, 0, "não deve existir hook harness=all/turn.failed");
  assert.equal(handlers("buzz.claude-code/claude-code", "beforeTool").length, 0, "claude-code não usa beforeTool");

  assert.ok(saves.length >= 1, "Sem listener NexusMind, hook deve acionar fallback direto via ctx.agents.save()");
  assert.notEqual(arqModel, "gpt-6.1-terra", "OrgFy Bento Arquiteto NUNCA deve receber gpt-6.1-terra (exclusivo Iris)");
  console.log("[HOOK DIRECT FALLBACK OK]", JSON.stringify({ directSaves: saves.length, newModel: arqModel }));
}

// 20. SOTA AAA: Write-Set Conflict Guard (WRITE_SET_CONFLICT) em orgfy_checkout_lock
{
  const wsIssueA = "1111222233334444555566667777888899990000aaaabbbbccccddddeeee0001";
  const wsIssueB = "1111222233334444555566667777888899990000aaaabbbbccccddddeeee0002";
  const wsIssueC = "1111222233334444555566667777888899990000aaaabbbbccccddddeeee0003";

  const lockA = JSON.parse(await lockTool.call({}, {}, {
    action: "acquire",
    issue_id: wsIssueA,
    agent_id: "OrgFy Otto",
    exclusive_paths: ["ferramentas/esteira/"],
  }));
  assert.equal(lockA.ok, true);

  // Card B toca arquivo dentro do diretório de A -> WRITE_SET_CONFLICT (impede conflito de merge antes de executar!)
  const lockB = JSON.parse(await lockTool.call({}, {}, {
    action: "acquire",
    issue_id: wsIssueB,
    agent_id: "OrgFy Val",
    exclusive_paths: ["ferramentas/esteira/porteiro.py"],
  }));
  assert.equal(lockB.ok, false);
  assert.equal(lockB.code, "WRITE_SET_CONFLICT");
  assert.ok(lockB.conflictingPaths.includes("ferramentas/esteira/porteiro.py"));

  // Card C toca caminho independente -> liberado em paralelo!
  const lockC = JSON.parse(await lockTool.call({}, {}, {
    action: "acquire",
    issue_id: wsIssueC,
    agent_id: "OrgFy Atlas",
    exclusive_paths: ["docs/NOVO_GUIA.md"],
  }));
  assert.equal(lockC.ok, true);

  await lockTool.call({}, {}, { action: "release", issue_id: wsIssueA, agent_id: "OrgFy Otto" });
  await lockTool.call({}, {}, { action: "release", issue_id: wsIssueC, agent_id: "OrgFy Atlas" });
  console.log("[SOTA WRITE-SET CONFLICT GUARD OK]", JSON.stringify({ blockedCode: lockB.code, independentParallelOk: lockC.ok }));
}

// 21. v13.5: Presence & Lease Reconciler (mata estado 'trabalhando zumbi' após Stop/crash/restart)
{
  orgfyMod.resetPresenceStateForTests();
  const baseNow = Date.now();
  const zombieIssue = "aaaa111122223333444455556666777788889999aaaabbbbccccddddeeee0021";
  const liveIssue = "aaaa111122223333444455556666777788889999aaaabbbbccccddddeeee0022";
  const memFiles = new Map();
  const mockPresenceCtx = {
    agents: {
      snapshot: () => ({
        agents: [
          { key: "local:orgfy-otto", name: "OrgFy Otto", config: { model: "gemini-3.8-flash-medium", provider: "nexusmind_antigravity" } },
          { key: "local:orgfy-val", name: "OrgFy Val", config: { model: "gemini-3.8-flash-medium", provider: "nexusmind_antigravity" } },
        ],
        running: [
          { key: "local:orgfy-otto", name: "OrgFy Otto", config: { model: "gemini-3.8-flash-medium", provider: "nexusmind_antigravity" } },
        ],
      }),
      sessionState: (k) => (k === "local:orgfy-otto" ? "active" : "idle"),
    },
    host: {
      readFile: async (p) => {
        if (memFiles.has(p)) return new TextEncoder().encode(memFiles.get(p));
        throw new Error("ENOENT");
      },
      writeFile: async (p, c) => memFiles.set(p, String(c)),
    },
  };

  await lockTool.call({}, {}, { action: "acquire", issue_id: zombieIssue, agent_id: "OrgFy Val", exclusive_paths: ["src/zumbi.ts"] });
  await lockTool.call({}, {}, { action: "acquire", issue_id: liveIssue, agent_id: "OrgFy Otto", exclusive_paths: ["src/ativo.ts"] });

  const recon = await orgfyMod.reconcileAgentPresenceAndLocks(mockPresenceCtx, {
    nowMs: baseNow + 5 * 60 * 1000,
    orphanGraceMs: 3 * 60 * 1000,
  });
  assert.equal(recon.ok, true);
  assert.ok(recon.orphanedReleased.some((o) => o.issueId === zombieIssue && o.agentKey === "OrgFy Val"), "lock zumbi de Val deve ser liberado automaticamente");
  assert.ok(recon.activeLocks.some((l) => l.issueId === liveIssue && l.agentKey === "OrgFy Otto"), "lock real de Otto (running) deve ser preservado/renovado");
  assert.ok(orgfyMod.getOrgfyPipelineEvents(10).some((e) => e.type === "lock.orphaned_released" && e.issueId === zombieIssue));
  await lockTool.call({}, {}, { action: "release", issue_id: liveIssue, agent_id: "OrgFy Otto" });
  console.log("[v13.5 PRESENCE & LEASE RECONCILER OK]", JSON.stringify({ orphanedReleased: recon.orphanedReleased.length, renewed: recon.renewedCount }));
}

// 22. v13.5: orgfy_roster_live (Raio-X unificado de presença real em 1 chamada)
{
  const rosterTool = h1.tools.get("orgfy_roster_live");
  assert.ok(rosterTool, "agentTool orgfy_roster_live deve estar registrada");
  const rosterRes = await orgfyMod.buildLiveAgentRoster(
    {
      agents: {
        snapshot: () => ({
          agents: [
            { key: "local:orgfy-teo", name: "OrgFy Teo", config: { model: "claude-sonnet-5-5", provider: "nexusmind_anthropic" } },
            { key: "local:orgfy-bento-arq", name: "OrgFy Bento Arquiteto", config: { model: "gemini-3.8-flash-medium", provider: "nexusmind_antigravity" } },
          ],
          running: [
            { key: "local:orgfy-teo", name: "OrgFy Teo", config: { model: "claude-sonnet-5-5", provider: "nexusmind_anthropic" } },
          ],
        }),
        sessionState: (k) => (k === "local:orgfy-teo" ? "active" : "idle"),
      },
      host: {
        readFile: async () => { throw new Error("ENOENT"); },
        writeFile: async () => {},
      },
    },
    { empresa: "orgfy", reconcile: true }
  );
  assert.equal(rosterRes.ok, true);
  assert.equal(rosterRes.resumo.total, 2);
  assert.ok(rosterRes.agentes.some((a) => a.name === "OrgFy Teo" && a.status === "WORKING_REAL"), "OrgFy Teo (running) deve aparecer WORKING_REAL");
  assert.ok(rosterRes.agentes.some((a) => a.name === "OrgFy Bento Arquiteto" && a.status === "FREE"), "OrgFy Bento Arquiteto (idle) deve aparecer FREE");
  console.log("[v13.5 ROSTER LIVE OK]", JSON.stringify(rosterRes.resumo));
}

// 23. v13.5: orgfy_handoff_pack (Pacote de retomada P1..Pn + L-22 + Escrita exclusiva)
{
  const handoffTool = h1.tools.get("orgfy_handoff_pack");
  assert.ok(handoffTool, "agentTool orgfy_handoff_pack deve estar registrada");
  const sampleMd = [
    "<!-- orgfy:card v4 -->",
    "# SPEC-9999 T001 Teste Handoff",
    "- **Escrita exclusiva:** `src/a.ts`, `src/b.ts`",
    "- **Comando de aceite (L-22):** `pytest -q tests/test_a.py`",
    "## O que fazer",
    "- [x] **P1:** Criar teste RED",
    "- [ ] **P2:** Implementar código GREEN",
  ].join("\n");
  const pack = JSON.parse(await handoffTool.call({}, {}, { slug: "SPEC-9999-T001", card_markdown: sampleMd }));
  assert.equal(pack.ok, true);
  assert.equal(pack.progress.done, 1);
  assert.equal(pack.progress.nextPendingStepId, "P2");
  assert.deepEqual(pack.exclusivePaths, ["src/a.ts", "src/b.ts"]);
  assert.ok(pack.resumePrompt.includes("P2"));
  assert.ok(pack.resumePrompt.includes("pytest -q tests/test_a.py"));
  console.log("[v13.5 HANDOFF PACK OK]", JSON.stringify({ next: pack.progress.nextPendingStepId, paths: pack.exclusivePaths }));
}

// 24. v13.5: One-Shot Decision Dispatcher (orgfy_smart_dispatch com L-01 + ctx.decisions + auto-execute + Attention cleanup)
{
  const smartWakes = [];
  const smartCtx = {
    agents: {
      snapshot: () => ({
        agents: [
          { key: "local:orgfy-otto", name: "OrgFy Otto", config: { model: "gemini-3.8-flash-medium", provider: "nexusmind_antigravity" } },
          { key: "local:orgfy-atlas", name: "OrgFy Atlas", config: { model: "gemini-3.8-flash-medium", provider: "nexusmind_antigravity" } },
          { key: "local:orgfy-teo", name: "OrgFy Teo", config: { model: "claude-sonnet-5-5", provider: "nexusmind_anthropic" } },
        ],
        running: [],
      }),
      sessionState: () => "idle",
      wake: async (agentKey, payload) => smartWakes.push({ agentKey, payload }),
    },
    decisions: {
      decide: async (req) => {
        if (req?.questions?.best_executor) {
          return {
            outcome: "answered",
            backend: "nexusmind-fast",
            model: "gemini-3.8-flash-medium",
            answers: {
              best_executor: { type: "choice", choice: "OrgFy Atlas", confidence: 0.93 },
            },
          };
        }
        return {
          outcome: "answered",
          backend: "nexusmind-fast",
          model: "gemini-3.8-flash-medium",
          answers: {
            escopo_atomico: { type: "yes_no", probability: 0.95 },
            risco_tier: { type: "score", score: 1, confidence: 0.9, probabilities: {} },
            modelo_tier: { type: "choice", choice: "tier1_fast", confidence: 0.9 },
            politica_attention: { type: "choice", choice: "event_driven", confidence: 0.9 },
          },
        };
      },
    },
    host: {
      readFile: async () => { throw new Error("ENOENT"); },
      writeFile: async () => {},
    },
  };

  const smartIssue = "bbbb111122223333444455556666777788889999aaaabbbbccccddddeeee0024";
  const dispRes = await orgfyMod.runOneShotDecisionDispatch(smartCtx, {
    issue_id: smartIssue,
    slug: "smart-demo",
    titulo: "Ajuste pontual de fixture de teste",
    revisor: "OrgFy Teo",
    exclusive_paths: ["testes/fixture_demo.py"],
    acceptance_command: "pytest -q testes/fixture_demo.py",
    auto_execute: true,
  });
  assert.equal(dispRes.ok, true);
  assert.equal(dispRes.action, "AUTO_DISPATCHED");
  assert.equal(dispRes.decisionSource, "decisions_api");
  assert.equal(dispRes.selectedAgent, "OrgFy Atlas");
  assert.ok(!dispRes.candidatesEvaluated.includes("OrgFy Teo"), "L-01: revisor não pode entrar como candidato a executor");
  assert.equal(dispRes.wokeAgent, true);
  assert.equal(smartWakes.length, 1);

  const cleanup = await orgfyMod.cleanupAttentionOnStageChange(smartCtx, {
    issueId: smartIssue,
    slug: "smart-demo",
    newStage: "feito",
  });
  assert.equal(cleanup.ok, true);
  assert.equal(cleanup.lockReleased, true);
  assert.equal(cleanup.event.type, "attention.cleaned_up");
  console.log("[v13.5 ONE-SHOT DECISION DISPATCHER + ATTENTION CLEANUP OK]", JSON.stringify({
    selected: dispRes.selectedAgent,
    confidence: dispRes.confidence,
    woke: dispRes.wokeAgent,
    cleaned: cleanup.lockReleased,
  }));

  // R5.1: Cadeia de failover baseada no eval real de 10 cards (docs/eval-modelos-onda5.md)
  assert.ok(Array.isArray(orgfyMod.VERIFIED_TOOLCALL_FAILOVER_CHAIN), "R5.1: VERIFIED_TOOLCALL_FAILOVER_CHAIN deve ser exportada");
  const chainModels = orgfyMod.VERIFIED_TOOLCALL_FAILOVER_CHAIN.map((c) => c.model);
  assert.deepEqual(chainModels, [
    "gemini-2.5-flash",
    "claude-sonnet-4-6",
  ]);
  assert.equal(orgfyMod.isUnsupportedAgentModel("grok-4.5"), true, "B3: grok-4.5 (503) deve ser bloqueado no failover");
  assert.equal(
    orgfyMod.isUnsupportedAgentModel("mistralai/mistral-large-4-1t-a52b"),
    true,
    "B3: mistral-large-4-1t-a52b (timeout >20s) deve ser bloqueado no failover"
  );
  assert.equal(orgfyMod.isUnsupportedAgentModel("claude-sonnet-4-6"), false);
  assert.equal(orgfyMod.isUnsupportedAgentModel("claude-haiku-5-5"), false);
  console.log("[B3 FAILOVER CHAIN VERIFIED OK]", JSON.stringify({ chainModels }));
}

// 25. Fase 2 (PRD v15): Adaptador FactoryStatus real (orgfy + lumen-iptv), Kill Switch/Drain, Isolamento CSS Shadow DOM e Atribuição MIT
{
  for (const tenantSlug of ["orgfy", "lumen-iptv"]) {
    const parsed = orgfyMod.parseFactoryStatus({
      ...orgfyMod.buildEmptyFactoryStatus(tenantSlug),
      coordenador: "ativo",
    });
    assert.equal(parsed.projectId, tenantSlug);
    assert.equal(parsed.tenant, tenantSlug);
    assert.ok(Array.isArray(parsed.indisponivel));
    assert.ok(["ativo", "parado"].includes(parsed.coordenador));
  }

  // Teste de persistência real de Kill Switch + Drain + Limites via writeTenantControl
  const memControls = new Map();
  const ctrlCtx = {
    host: {
      readFile: async (p) => {
        if (memControls.has(p)) return new TextEncoder().encode(memControls.get(p));
        throw new Error("ENOENT");
      },
      writeFile: async (p, content) => {
        memControls.set(p, String(content));
      },
    },
  };
  const ksRes = await orgfyMod.writeTenantControl(ctrlCtx, "orgfy", {
    killSwitch: true,
    drain: true,
    mode: "assisted",
    pausedReason: "Teste Fase 2",
    limits: { gastoDiaUsd: 25, mergesDia: 10 },
  });
  assert.equal(ksRes.ok, true);
  assert.equal(ksRes.control.killSwitch, true);
  assert.equal(ksRes.control.drain, true);
  assert.equal(ksRes.control.mode, "assisted");
  assert.equal(ksRes.control.limits.gastoDiaUsd, 25);
  assert.ok(memControls.get(ksRes.path).includes("\"killSwitch\": true"));

  // Isolamento CSS Shadow DOM: zero seletores globais body/html vazando para o Buzz
  const css = orgfyMod.FACTORY_SHADOW_CSS;
  assert.equal(typeof css, "string");
  assert.ok(css.includes(":host"), "CSS da fábrica deve usar :host para Shadow DOM");
  assert.ok(!/(^|\n)\s*(html|body|\*)\s*\{/m.test(css), "CSS da fábrica não pode vazar seletores globais html/body/*");

  // Raia Docs mantém Revisor L-01 no diagrama pt-BR
  assert.ok(
    orgfyMod.PT_BR.pipelines.lanes.docs.steps.some((s) => s.id === "review_docs" && s.label === "Revisar"),
    "Raia de Documentação deve manter etapa de Revisor (L-01)"
  );

  // Atribuição MIT obrigatória (THIRD_PARTY_NOTICES.md + cabeçalho em src/factory/*)
  const noticesPath = path.resolve(__dirname, "THIRD_PARTY_NOTICES.md");
  assert.ok(fs.existsSync(noticesPath), "THIRD_PARTY_NOTICES.md obrigatório");
  assert.ok(fs.readFileSync(noticesPath, "utf8").includes("b0b2a5a"), "THIRD_PARTY_NOTICES.md deve citar commit b0b2a5a do CodeDen");
  const factoryDir = path.resolve(__dirname, "src", "factory");
  for (const f of fs.readdirSync(factoryDir).filter((n) => n.endsWith(".ts") || n.endsWith(".tsx"))) {
    const firstLine = fs.readFileSync(path.join(factoryDir, f), "utf8").split("\n")[0] || "";
    assert.ok(firstLine.includes("Adaptado de CodeDen (MIT) commit b0b2a5a"), `${f} deve conter atribuição MIT no cabeçalho`);
  }

  console.log("[FASE 2 FACTORY ADAPTER + KILL SWITCH + SHADOW CSS + MIT OK]");
}

// 26. Bloco D (v17): Segurança do manifest (sem osascript/python irrestrito) e fim da UI antiga
{
  const { test } = await import("node:test");
  test("manifest.json não permite osascript, open ou python irrestrito em host.processes", () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));
    const procs = manifest?.host?.processes || [];
    for (const p of procs) {
      assert.notEqual(p.program, "osascript", "osascript irrestrito é proibido");
      assert.notEqual(p.program, "open", "open irrestrito é proibido");
      if (p.program === "python3" || p.program === "python") {
        assert.ok(Array.isArray(p.args) && p.args.length > 0, "python irrestrito sem args fixos é proibido");
      }
    }
  });


  test("SEC-02: plugin.js não contém chaves sk- hardcoded", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const leaks = bundle.match(/sk-[A-Za-z0-9_-]{20,}/g) || [];
    const realLeaks = leaks.filter((k) => !/^sk-(test|fake|dummy|placeholder|example)-/i.test(k));
    assert.deepEqual(realLeaks, [], `Chaves sk- literais encontradas no bundle plugin.js: ${realLeaks.length}`);
  });

  test("plugin.js não contém spawn de osascript nem toggle da UI antiga Control Room clássico", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(!bundle.includes('spawn("osascript"'), "plugin.js não deve chamar host.spawn('osascript')");
    assert.ok(!bundle.includes("Control Room clássico"), "botão da UI antiga deve estar removido");
    assert.ok(!bundle.includes("orgfy.view.toggle"), "switcher da UI antiga deve estar removido");
  });

  test("sidebar CodeDen 1:1 recolhível (SidebarRail + Command Palette Cmd+K) presente no bundle", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("of-sidebar-rail"), "SidebarRail recolhida deve estar no bundle");
    assert.ok(bundle.includes("Buscar ou executar"), "barra de busca Command Palette deve estar no bundle");
    assert.ok(bundle.includes("of-sb-tree"), "árvore expansível de empresas estilo CodeDen deve estar no bundle");
    assert.ok(bundle.includes("of-sb-footer"), "footer com status e 4 utilitários deve estar no bundle");
  });

  test("v17.2: Overview modular 1:1 CodeDen + fix de scroll + header minimalista estilo Apple + Boardroom 3D + APIs de agentes", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const css = orgfyMod.FACTORY_SHADOW_CSS;
    assert.ok(css.includes("of-overview-stack"), "CSS deve conter wrapper .of-overview-stack");
    assert.ok(css.includes("overscroll-behavior: contain"), "CSS deve habilitar scroll suave em .of-main");
    assert.ok(css.includes("of-apple-chat-bar"), "CSS deve conter estilo minimalista .of-apple-chat-bar");
    assert.ok(bundle.includes("data-overview-modular"), "Overview deve renderizar blocos modulares individuais");
    assert.ok(bundle.includes("of-now-next"), "Overview deve renderizar bloco AGORA + PRÓXIMOS");
    assert.ok(bundle.includes("SESSÕES & AGENTES"), "Overview deve renderizar bloco Sessões & Agentes");
    assert.ok(bundle.includes("AUTOMAÇÕES"), "Overview deve renderizar bloco Automações");
    assert.ok(bundle.includes("data-apple-header-chat"), "Header superior direito deve usar controle minimalista estilo Apple");
    const factoryAppSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "FactoryApp.tsx"), "utf8");
    assert.ok(!factoryAppSrc.includes('"Canal no Buzz ↗"'), "botão redundante Canal no Buzz ↗ deve ter sido removido do header");
    assert.ok(!factoryAppSrc.includes("Andar 3D (${tenantTotalAgentsCount})"), "botão redundante Andar 3D no header deve ter sido removido");
    assert.ok(bundle.includes("data-boardroom-3d"), "Tema 3D leve boardroom deve estar presente no bundle");
    assert.ok(bundle.includes("data-reconcile-r51"), "Botão de reconciliação Eval R5.1 via ctx.agents.save deve estar presente");
  });

  test("v17.3: Buzz Repos nativo (session.repositories/projectGit), deep link 1-salto, Canvas editável, Thread e AgentProfileDrawer/Transcript", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const bridgeSrc = fs.readFileSync(path.resolve(__dirname, "src", "services", "orgfy-bridge.ts"), "utf8");
    assert.ok(bridgeSrc.includes("ctx?.relay?.snapshot"), "openIssueInBuzz deve resolver scope via ctx.relay.snapshot()");
    assert.ok(bundle.includes("data-buzz-repo-detail"), "ItemSheetDrawer deve renderizar detalhe NIP-34 do Buzz Repos");
    assert.ok(bundle.includes("data-embedded-buzz-thread"), "ItemSheetDrawer deve suportar ctx.conversation.ui.Thread");
    assert.ok(bundle.includes("data-canvas-live-editor"), "Aba Canvas deve suportar edição e salvamento via session.canvas.save");
    assert.ok(bundle.includes("data-agent-profile-drawer"), "Drawer de Perfil & Transcript do Agente deve estar presente");
    assert.ok(bundle.includes("data-agent-nip-ap-editor"), "Editor NIP-AP inline via ctx.agents.save deve estar presente");
  });

  test("Onda 3: addAttentionSource real (bus + polling dedup), MessageAction contextual e ComposerTool picker", async () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-orgfy-message-action-modal"), "Modal contextual de MessageAction deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-composer-picker"), "Picker de composer registerTool deve estar no bundle");
    assert.ok(bundle.includes("orgfy-picker"), "ID orgfy-picker deve estar registrado no bundle");

    // 1. AttentionSource real: entrega de eventos do barramento + filtro + dedup + polling real + abort limpo
    const emitted = [];
    const ac = new AbortController();
    const fakeRadar = JSON.stringify({
      ok: true,
      gerado_em: new Date().toISOString(),
      resumo: { criticos: 1, criticos_ativos: 1, avisos: 0, duplicadas: 0 },
      sessoes: [
        {
          session_id: "sess-onda3-loop",
          agente: "OrgFy Otto",
          severidade: "critical",
          ativa: true,
          ultima_atualizacao_min: 1,
          duracao_min: 19,
          shells: 24,
          flags: ["LOOP_SUSPEITO"],
        },
      ],
    });
    const fakeKpis = JSON.stringify({
      schema_version: "1.0.0",
      gerado_em: new Date().toISOString(),
      janela_dias: 30,
      fluxo: { vazao_total_feito: 10, fila_revisao_atual: 0 },
      qualidade: { fpy_real_pct: 96.5 },
      economia: { status_orcamento: "ALERTA", uso_teto_diario_pct: 84.2 },
      higiene: { wip_total_ativo: 1, orphan_wip_count: 0, estagnados_nivel_3: 0 },
      alertas_ativos: [
        { codigo: "CI_BROKEN", severidade: "critical", mensagem: "CI falhou na etapa pytest", acao_sugerida: "Checar log" },
      ],
    });
    const src = orgfyMod.createOrgfyPipelineAttentionSource({
      host: {
        readFile: async (p) => {
          if (p.endsWith("goose-loop-radar.json")) return new TextEncoder().encode(fakeRadar);
          if (p.endsWith("kpis-esteira.json")) return new TextEncoder().encode(fakeKpis);
          throw new Error("ENOENT");
        },
      },
    });
    const runPromise = src.run({
      id: "watch-onda3",
      agent: "local:orgfy-bento",
      watch: {
        config: {
          empresa: "orgfy",
          events: ["card.ready_for_review", "loop.detected", "ci.failed", "budget.80pct"],
          pollMs: 60000,
        },
      },
      signal: ac.signal,
      emit: (txt) => emitted.push(txt),
    });

    await new Promise((r) => setTimeout(r, 40));
    orgfyMod.emitOrgfyPipelineEvent({
      type: "card.ready_for_review",
      empresa: "orgfy",
      issueId: "abcd1234",
      agent: "OrgFy Teo",
      summary: "PR pronto para Gate",
    });
    orgfyMod.emitOrgfyPipelineEvent({
      type: "card.ready_for_review",
      empresa: "lumen-iptv",
      issueId: "ffff9999",
      summary: "Outro tenant deve ser filtrado",
    });
    ac.abort();
    await runPromise;

    assert.ok(emitted.some((t) => t.includes("card.ready_for_review") && t.includes("abcd1234")), "deve emitir evento do barramento em tempo real");
    assert.ok(!emitted.some((t) => t.includes("ffff9999")), "deve filtrar eventos de outra empresa");
    assert.ok(emitted.some((t) => t.includes("loop.detected") && t.includes("OrgFy Otto")), "deve emitir loop.detected do radar");
    assert.ok(emitted.some((t) => t.includes("budget.80pct") && t.includes("84.2%")), "deve emitir budget.80pct quando >=80%");
    assert.ok(emitted.some((t) => t.includes("ci.failed") && t.includes("CI_BROKEN")), "deve emitir ci.failed para alertas críticos");

    // 2. MessageAction contextual parser
    const fakeHex = "a1b2c3d4".repeat(8);
    const parsedPr = orgfyMod.parseOrgfyMessageContext({
      id: "msg-1",
      channelId: "ch-1",
      authorId: "pub-1",
      content: `DECIDIDO: revisar SPEC-0040-T002 em buzz://pr?id=${fakeHex}&owner=${fakeHex}&d=lumen-iptv\nGATE pendente`,
    });
    assert.equal(parsedPr.citedEntity?.type, "pr");
    assert.equal(parsedPr.citedEntity?.id, fakeHex);
    assert.equal(parsedPr.citedEntity?.dtag, "lumen-iptv");
    assert.equal(parsedPr.citedSlug, "SPEC-0040-T002");
    assert.equal(parsedPr.hasGateKeyword, true);
    assert.equal(parsedPr.hasDecidedKeyword, true);

    // 3. ComposerTool picker insertResource + fallback insertText + snippets
    assert.ok(orgfyMod.ORGFY_GATE_SNIPPETS.length >= 4, "deve oferecer snippets de Gate/Spec/Bloqueado");
    const uri = orgfyMod.buildBuzzEntityUri("issue", fakeHex, fakeHex, "orgfy");
    assert.ok(uri.startsWith(`buzz://issue?id=${fakeHex}&owner=${fakeHex}&d=orgfy`));
    let focused = false;
    let insertedRes = null;
    const resOk = orgfyMod.insertOrgfyPickerEntry(
      { id: "i1", category: "repos", badge: "ISSUE", title: "Card 1", subtitle: "orgfy", resource: { uri, label: "Card 1" }, insertText: `[Card 1](${uri}) ` },
      { insertResource: (r) => { insertedRes = r; return true; }, focus: () => { focused = true; } }
    );
    assert.equal(resOk.ok, true);
    assert.equal(insertedRes.uri, uri);
    assert.equal(focused, true);

    let fallbackTxt = "";
    const resFallback = orgfyMod.insertOrgfyPickerEntry(
      { id: "i2", category: "repos", badge: "ISSUE", title: "Card 2", subtitle: "orgfy", resource: { uri, label: "Card 2" }, insertText: `[Card 2](${uri}) ` },
      { insertResource: () => "Link rejeitado", insertText: (t) => { fallbackTxt = t; return true; } }
    );
    assert.equal(resFallback.ok, true);
    assert.ok(fallbackTxt.includes(uri), "fallback deve usar insertText se insertResource recusar");
  });

  test("v17.4: fix de persistência de Limites (WIP/mergePolicy), popover 3D interativo, guia Como funciona e card estruturado no Inspector", async () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-floor3d-agent-popover"), "Popover interativo ao clicar nos bonequinhos 3D deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-factory-guide"), "Modal Como funciona o loop da Fábrica deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-structured-card"), "Renderizador estruturado de campos do card OrgFy deve estar no bundle");

    // 1. writeTenantControl persiste prsAbertos (WIP), mergePolicy e autoMerge sem sobrescrever nem falhar silenciosamente
    const savedFiles = new Map();
    const okCtx = {
      host: {
        readFile: async (p) => {
          if (savedFiles.has(p)) return new TextEncoder().encode(savedFiles.get(p));
          throw new Error("ENOENT");
        },
        writeFile: async (p, content) => {
          savedFiles.set(p, String(content));
        },
      },
    };
    const saveRes = await orgfyMod.writeTenantControl(okCtx, "orgfy", {
      mode: "software_factory",
      mergePolicy: "fast",
      autoMerge: true,
      limits: { gastoDiaUsd: 80, mergesDia: 30, agentes: 5, prsAbertos: 12, falhasSeguidas: 4 },
    });
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.control.limits.prsAbertos, 12);
    assert.equal(saveRes.control.mergePolicy, "fast");
    assert.equal(saveRes.control.autoMerge, true);
    const writtenJson = JSON.parse(savedFiles.get(saveRes.path));
    assert.equal(writtenJson.limits.prsAbertos, 12);
    assert.equal(writtenJson.mergePolicy, "fast");
    assert.equal(writtenJson.autoMerge, true);

    // Erro de escrita retorna ok: false com mensagem explícita em error
    const failCtx = {
      host: {
        readFile: async () => { throw new Error("ENOENT"); },
        writeFile: async () => { throw new Error("EACCES: read-only"); },
      },
    };
    const failRes = await orgfyMod.writeTenantControl(failCtx, "orgfy", { limits: { prsAbertos: 9 } });
    assert.equal(failRes.ok, false);
    assert.ok(failRes.error && failRes.error.includes("EACCES"));

    // 2. parseOrgfyCardStructure extrai Estado, Papéis, Escrita exclusiva, Checklist e Aceite L-22
    const sampleCanonical = [
      "<!-- orgfy:card v4 -->",
      "## Objetivo",
      "Implementar P1: Main-CI Watchdog com auto-revert pós-merge na main.",
      "",
      "## Estado",
      "- **Contexto:** Pontos de inserção confirmados em ferramentas/esteira/porteiro.py.",
      "- **Autoridade:** OrgFy Iris",
      "- **Decisão:** DECIDIDO (01:28) - Relatório CodeDen vs OrgFy",
      "",
      "## Papéis e ambiente",
      "- **Tipo:** seguranca",
      "- **Executor:** OrgFy Otto",
      "- **Revisor:** OrgFy Vera",
      "- **Decisor:** OrgFy Iris",
      "- **Effort:** 4/10",
      "",
      "## Escopo",
      "- **Escrita exclusiva:** `ferramentas/esteira/porteiro.py`, `testes/test_watchdog.py`",
      "- [x] **P1:** Criar teste RED do watchdog",
      "- [ ] **P2:** Implementar auto-revert e pausa da esteira",
      "",
      "## Aceite (L-22)",
      "- **Feito quando:** pytest passa com exit 0",
      "- **Comando de aceite:** `python3 -m pytest -q testes/test_watchdog.py`",
    ].join("\n");

    const parsed = orgfyMod.parseOrgfyCardStructure(sampleCanonical);
    assert.ok(parsed, "parseOrgfyCardStructure deve reconhecer card canônico OrgFy");
    assert.ok(parsed.objetivo.includes("Main-CI Watchdog"));
    assert.equal(parsed.estado.autoridade, "OrgFy Iris");
    assert.ok(parsed.estado.decisao.includes("DECIDIDO"));
    assert.equal(parsed.papeis.tipo, "seguranca");
    assert.equal(parsed.papeis.executor, "OrgFy Otto");
    assert.equal(parsed.papeis.revisor, "OrgFy Vera");
    assert.equal(parsed.papeis.decisor, "OrgFy Iris");
    assert.equal(parsed.papeis.effort, "4/10");
    assert.deepEqual(parsed.escopo.escritaExclusiva, ["ferramentas/esteira/porteiro.py", "testes/test_watchdog.py"]);
    assert.equal(parsed.escopo.passos.length, 2);
    assert.equal(parsed.escopo.passos[0].done, true);
    assert.equal(parsed.escopo.passos[1].done, false);
    assert.equal(parsed.aceite.comandoAceite, "python3 -m pytest -q testes/test_watchdog.py");
  });

  test("v17.5: botão atualizar ícone fixo sem shift, ? minimalista em painel lateral, Perfil nativo do Buzz, Roster 3D CodeDen, Oráculo, checklist interativo e Editor Visual de Automações", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const css = orgfyMod.FACTORY_SHADOW_CSS;
    assert.ok(css.includes("@keyframes of-spin"), "CSS deve conter animação @keyframes of-spin");
    assert.ok(css.includes(".of-icon-circle-btn"), "CSS deve conter botão circular fixo .of-icon-circle-btn");
    assert.ok(bundle.includes("data-factory-refresh-icon"), "Botão de atualizar ícone fixo deve estar no bundle");
    assert.ok(bundle.includes("data-factory-guide-trigger"), "Botão ? minimalista deve estar no bundle");
    assert.ok(bundle.includes("data-guide-docked"), "Guia Como funciona deve abrir acoplado na lateral direita");
    assert.ok(bundle.includes("buzz.agents"), "Navegação para o Perfil nativo de agente no Buzz (pluginId: buzz.agents) deve estar no bundle");
    assert.ok(bundle.includes("data-codeden-floor-roster"), "Roster completo 1:1 CodeDen no Andar 3D deve estar no bundle");
    assert.ok(bundle.includes("data-run-scout-now"), "Botão Executar Oráculo agora deve estar no bundle");
    assert.ok(bundle.includes("data-interactive-checklist"), "Checklist P1..Pn interativo no Inspector deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-automation-editor"), "Editor Visual de Automações deve estar no bundle");

    const defaults = orgfyMod.buildDefaultAutomations("orgfy", "OrgFy Core");
    assert.ok(defaults.length >= 3, "deve inicializar automações padrão da OrgFy");
    const nextRuns = orgfyMod.computeNextAutomationRuns(defaults[0], 3, new Date("2026-11-26T10:00:00Z"));
    assert.equal(nextRuns.length, 3, "deve calcular exatamente as próximas 3 execuções");
    const yaml = orgfyMod.exportAutomationToBuzzWorkflowYaml(defaults[1], "orgfy");
    assert.ok(yaml.includes("cron:"), "YAML exportado deve incluir expressão cron");
    assert.ok(yaml.includes("OrgFy Oráculo"), "YAML exportado deve incluir agente alvo");
  });

  test("Onda 2 (v17.6): persistência real via host.runCommand orgfy-controle-write, Feed de Updates do COO, Chat Vivo (registerLink/Preview/CodeBlock) e Diff Review ancorado", async () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));
    assert.ok(
      (manifest.host?.commands || []).some((c) => c.id === "orgfy-controle-write" && c.maxInputBytes >= 16384),
      "manifest.json deve declarar comando seguro orgfy-controle-write com maxInputBytes"
    );
    assert.ok(bundle.includes("data-coo-updates-feed"), "Feed de Updates do COO deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-live-link"), "Chat Vivo registerLink deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-link-preview"), "Chat Vivo registerLinkPreview deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-codeblock-card"), "Chat Vivo registerCodeBlock deve estar no bundle");
    assert.ok(bundle.includes("data-diff-review-bar"), "Barra de revisão ancorada no Diff deve estar no bundle");
    assert.ok(bundle.includes("data-diff-anchor-composer"), "Compositor de comentário por linha no Diff deve estar no bundle");

    // 1. writeTenantControl via host.runCommand (caminho real do Buzz Desktop sem host.writeFile)
    let capturedStdin = "";
    const buzzDesktopCtx = {
      host: {
        runCommand: async (id, input) => {
          assert.equal(id, "orgfy-controle-write");
          capturedStdin = String(input || "");
          const parsed = JSON.parse(capturedStdin);
          return JSON.stringify({ ok: true, path: "/tmp/controle-orgfy.json", control: parsed.control });
        },
      },
    };
    const resCmd = await orgfyMod.writeTenantControl(buzzDesktopCtx, "orgfy", {
      limits: { prsAbertos: 10 },
      mergePolicy: "strict",
    });
    assert.equal(resCmd.ok, true);
    assert.equal(resCmd.control.limits.prsAbertos, 10);
    assert.ok(capturedStdin.includes("\"prsAbertos\":10"));

    // 2. Chat Vivo parser para buzz://pr e buzz://issue
    const p1 = orgfyMod.parseBuzzOrgfyEntityUrl("buzz://pr?id=abcdef123456&owner=7fd58ab9&d=orgfy");
    assert.equal(p1?.kind, "pr");
    assert.equal(p1?.id, "abcdef123456");
    assert.equal(p1?.dtag, "orgfy");
    assert.equal(orgfyMod.parseBuzzOrgfyEntityUrl("https://example.com"), null);

    // 3. Feed de Updates do COO gera entradas para killSwitch + itens merged/failed
    const st = orgfyMod.buildEmptyFactoryStatus("orgfy");
    st.killSwitch = true;
    st.recent = [{ id: "12345678", title: "PR #11 fix", workKey: "pr:11", stage: "merged", step: "done", type: "bug", attempts: 1, sessionId: null, activeSessionId: null, reason: null, note: null, updatedAt: Date.now() }];
    const feed = orgfyMod.buildCooUpdatesFeed(st, "orgfy");
    assert.ok(feed.some((e) => e.kind === "paused"));
    assert.ok(feed.some((e) => e.kind === "merged" && e.title.includes("PR #11")));
  });

  test("Onda 3 (v17.7): Preview visual (ctx.browser.View), CRDT sync (ctx.artifactStorage.open) e Question Cards no Inbox", async () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-orgfy-browser-preview"), "Aba Preview visual via ctx.browser.View deve estar no bundle");
    assert.ok(bundle.includes("data-visual-evidence-bar"), "Barra de evidência visual no Preview deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-question-cards"), "Painel de Question Cards estruturados no Inbox deve estar no bundle");
    assert.ok(bundle.includes("orgfy_question_card"), "agentTool orgfy_question_card deve estar no bundle");

    // 1. Mock fiel de ctx.artifactStorage.open() (ArtifactCollection oficial do Buzz)
    const entries = new Map();
    const listeners = new Set();
    let openedDef = null;
    const crdtCtx = {
      artifactStorage: {
        open(def) {
          openedDef = def;
          return {
            scope: { viewer: "pub-founder", relay: "wss://relay.cortexx.digital", partition: "default" },
            async get(id) {
              return entries.get(id);
            },
            async page({ index, value }) {
              const matched = [];
              for (const entry of entries.values()) {
                const projected = def.project(entry);
                if (projected.some((p) => p.index === index && p.value === value)) {
                  matched.push(entry);
                }
              }
              return { entries: matched };
            },
            subscribe(fn) {
              listeners.add(fn);
              return () => listeners.delete(fn);
            },
            preferences: {
              async get(id) {
                return entries.get(id)?.preference;
              },
              async update(id, change) {
                const cur = entries.get(id) || { record: { id, availability: { state: "available" } } };
                const nextPref = change(cur.preference);
                entries.set(id, { ...cur, preference: nextPref });
                for (const l of listeners) l();
              },
            },
            async importBatch(batch) {
              for (const r of batch.records || []) {
                entries.set(r.id, { record: { id: r.id, local: r.local, availability: { state: "available" } } });
              }
              for (const p of batch.preferences || []) {
                const cur = entries.get(p.id) || { record: { id: p.id, availability: { state: "available" } } };
                entries.set(p.id, { ...cur, preference: p.value });
              }
              for (const l of listeners) l();
            },
            async imported() {
              return false;
            },
            close() {},
          };
        },
      },
    };

    const store = orgfyMod.getOrgfyCrdtStore(crdtCtx);
    const info = store.getBackendInfo();
    assert.equal(info.mode, "buzz_artifact_collection", "deve usar ArtifactCollection oficial quando ctx.artifactStorage.open() existe");
    assert.equal(info.scope?.relay, "wss://relay.cortexx.digital");
    assert.equal(openedDef?.name, "orgfy_factory_state_v1");

    let notifyCount = 0;
    const unsub = store.subscribe(() => { notifyCount++; });

    const createdCard = await store.createQuestionCard({
      tenant: "orgfy",
      title: "Aprovar rollout do Gateway v2?",
      question: "Podemos ativar o novo roteador para 100% dos tenants?",
      requestedBy: "OrgFy Bento",
      selectionMode: "single",
      options: [
        { id: "sim", label: "Sim, ativar 100%" },
        { id: "canary", label: "Canary 20% primeiro" },
      ],
      timeoutMinutes: 60,
    });
    assert.equal(createdCard.status, "pending");
    assert.equal(createdCard.options.length, 2);
    assert.ok(notifyCount >= 1, "store.subscribe deve disparar ao criar Question Card");

    const listed = await store.listQuestionCards("orgfy");
    assert.ok(listed.some((c) => c.id === createdCard.id && c.status === "pending"));

    const answered = await store.answerQuestionCard(createdCard.id, {
      selectedIds: ["canary"],
      freeText: "Validar latência p95 por 2h antes de subir para 100%.",
      answeredBy: "Fundador",
    });
    assert.equal(answered?.status, "answered");
    assert.deepEqual(answered?.answer?.selectedIds, ["canary"]);

    // 2. Evidência visual sincronizada no mesmo CRDT store
    const ev = await store.recordVisualEvidence({
      tenant: "lumen-iptv",
      itemId: "pr-visual-01",
      url: "http://localhost:5173",
      note: "Player responsivo validado em 1440px",
      verdict: "approved",
    });
    assert.equal(ev.verdict, "approved");
    const evList = await store.listVisualEvidence("lumen-iptv", "pr-visual-01");
    assert.equal(evList.length, 1);

    unsub();

    // 3. agentTool orgfy_question_card registrada em h1 cria Question Card e auto-captura context.channel / client.pubkey
    const qTool = h1.tools.get("orgfy_question_card");
    assert.ok(qTool, "agentTool orgfy_question_card deve estar registrada");
    const realDmUuid = "11112222-3333-4444-5555-666677778888";
    const bentoPubkey = "a".repeat(64);
    const toolRes = JSON.parse(await qTool.call(
      { pubkey: bentoPubkey, name: "OrgFy Bento" },
      { channel: realDmUuid },
      {
        title: "Escolher estratégia de cache",
        question: "Qual TTL padrão usar no feed do COO?",
        channel_id: "Registered",
        tenant: "orgfy",
        options: [{ label: "5 minutos" }, { label: "15 minutos" }],
      }
    ));
    assert.equal(toolRes.ok, true);
    assert.equal(toolRes.card.requestedBy, "OrgFy Bento");
    assert.equal(toolRes.card.requestedByPubkey, bentoPubkey);
    assert.equal(toolRes.card.channelId, realDmUuid, "context.channel UUID deve prevalecer sobre channel_id inválido ('Registered')");
    assert.equal(toolRes.card.options.length, 2);

    // 4. Regressão: FactoryApp.tsx usa assinatura oficial AgentWake ({ channel, root?, topLevel?, text })
    const factoryAppSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "FactoryApp.tsx"), "utf8");
    assert.ok(factoryAppSrc.includes("wakeAgentInBuzz"), "FactoryApp deve centralizar wakes em wakeAgentInBuzz");
    assert.ok(!factoryAppSrc.includes("threadRoot: card.threadRoot } : {}"), "não deve passar threadRoot em vez de root para ctx.agents.wake");
  });

  test("v17.8: Balões de chat ao vivo no Andar 3D (pensando/executando -> concluído com Abrir resposta)", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-floor3d-speech-layer"), "Camada de balões de fala 3D deve estar no bundle");
    assert.ok(bundle.includes("data-floor3d-speech-bubble"), "Balões de fala individuais ancorados no 3D devem estar no bundle");
    assert.ok(bundle.includes("data-floor3d-open-response"), "Botão Abrir resposta no balão 3D deve estar no bundle");
    assert.ok(bundle.includes("Abrir resposta ↗"), "CTA Abrir resposta ↗ deve estar no bundle");
    assert.ok(bundle.includes("Resposta pronta no chat do Buzz"), "Estado concluído do balão 3D deve estar no bundle");
    const floorSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "codeden-floor", "Floor3DCanvas.tsx"), "utf8");
    assert.ok(floorSrc.includes("onOpenTurnInSideChat"), "Floor3DCanvas deve aceitar onOpenTurnInSideChat para abrir a resposta exata");
    assert.ok(floorSrc.includes("positionBubblesRef.current(figures)"), "FloorStage onFrame deve posicionar balões diretamente via DOM sem re-render");
  });

  test("v17.9: Resposta do Question Card posta mensagem real Kind 9 no DM/thread via session.messages.send/reply", async () => {
    const sent = [];
    const replies = [];
    const wakes = [];
    const dmId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const chanId = "11111111-2222-4333-8444-555555555555";
    const rootId = "b".repeat(64);
    const bentoPubkey = "c".repeat(64);

    const chatCtx = {
      relay: {
        snapshot: () => ({
          status: "ready",
          session: {
            channels: {
              list: () => ({
                channels: [
                  { id: dmId, channelType: "dm", name: "OrgFy Bento", members: [bentoPubkey, "d".repeat(64)] },
                  { id: chanId, channelType: "stream", name: "OrgFy", members: [bentoPubkey, "d".repeat(64)] },
                ],
              }),
            },
            channelWrites: {
              refreshMembership: async (id) =>
                id === dmId
                  ? { id: dmId, channelType: "dm", members: [bentoPubkey, "d".repeat(64)] }
                  : { id: chanId, channelType: "stream", members: [bentoPubkey, "d".repeat(64)] },
            },
            messages: {
              send: (cid, content, mentions) => {
                sent.push({ cid, content, mentions });
                return "e".repeat(64);
              },
              reply: (cid, root, content, mentions) => {
                replies.push({ cid, root, content, mentions });
                return "f".repeat(64);
              },
            },
          },
        }),
      },
      agents: {
        wake: async (key, payload) => wakes.push({ key, payload }),
      },
    };

    // 1. DM: deve chamar session.messages.send(dmId, text, [bentoPubkey]) (mensagem visível no DM + menção ao agente)
    const dmRes = await orgfyMod.sendBuzzChatMessageOrWake(chatCtx, {
      agentKey: "local:orgfy-bento",
      agentName: "OrgFy Bento",
      pubkey: bentoPubkey,
      channelId: dmId,
      preferDm: true,
      postInChat: true,
      text: "@OrgFy Bento **Teste**\n- **Escolha:** Sim",
    });
    assert.equal(dmRes.ok, true);
    assert.equal(dmRes.mode, "chat_message");
    assert.equal(dmRes.eventId, "e".repeat(64));
    assert.equal(sent.length, 1);
    assert.equal(sent[0].cid, dmId);
    assert.deepEqual(sent[0].mentions, [bentoPubkey]);
    assert.equal(wakes.length, 0, "quando session.messages.send funciona, não precisa de wake invisível duplicado");

    // 2. Thread de canal: deve chamar session.messages.reply(chanId, rootId, text, [bentoPubkey])
    const threadRes = await orgfyMod.sendBuzzChatMessageOrWake(chatCtx, {
      agentKey: "local:orgfy-bento",
      agentName: "OrgFy Bento",
      pubkey: bentoPubkey,
      channelId: chanId,
      threadRoot: rootId,
      postInChat: true,
      text: "@OrgFy Bento Resposta na thread",
    });
    assert.equal(threadRes.ok, true);
    assert.equal(threadRes.mode, "chat_message");
    assert.equal(threadRes.threadRoot, rootId);
    assert.equal(replies.length, 1);
    assert.equal(replies[0].cid, chanId);
    assert.equal(replies[0].root, rootId);
    assert.deepEqual(replies[0].mentions, [bentoPubkey]);

    // 3. Fallback quando session.messages indisponível -> cai para ctx.agents.wake
    const wakeOnlyCtx = {
      relay: { snapshot: () => ({ status: "ready", session: { channels: { list: () => ({ channels: [{ id: dmId, channelType: "dm", members: [bentoPubkey] }] }) } } }) },
      agents: { wake: async (key, payload) => wakes.push({ key, payload }) },
    };
    const fbRes = await orgfyMod.sendBuzzChatMessageOrWake(wakeOnlyCtx, {
      agentKey: "local:orgfy-bento",
      agentName: "OrgFy Bento",
      pubkey: bentoPubkey,
      channelId: dmId,
      postInChat: true,
      text: "Fallback wake",
    });
    assert.equal(fbRes.ok, true);
    assert.equal(fbRes.mode, "wake_fallback");
    assert.equal(wakes.length, 1);
    assert.equal(wakes[0].payload.channel, dmId);

    // 4. Thread dentro de DM: deve chamar session.messages.reply(dmId, rootId, text, [bentoPubkey]) na MESMA thread
    const dmThreadRes = await orgfyMod.sendBuzzChatMessageOrWake(chatCtx, {
      agentKey: "local:orgfy-bento",
      agentName: "OrgFy Bento",
      pubkey: bentoPubkey,
      channelId: dmId,
      threadRoot: rootId,
      preferDm: true,
      postInChat: true,
      text: "@OrgFy Bento Resposta na mesma thread do DM",
    });
    assert.equal(dmThreadRes.ok, true);
    assert.equal(dmThreadRes.mode, "chat_message");
    assert.equal(dmThreadRes.threadRoot, rootId, "reply dentro de DM deve preservar threadRoot");
    assert.equal(replies.length, 2);
    assert.equal(replies[1].cid, dmId);
    assert.equal(replies[1].root, rootId);
  });

  test("v17.10: Múltiplas sessões 3D sem sobreposição, caixas 3D de in_progress/open_prs e Merge sem PRs já mergeados", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-floor3d-multi-session"), "Floor3DCanvas deve agrupar múltiplas sessões num único balão");
    assert.ok(bundle.includes("sessões simultâneas"), "Balão multi-sessão deve exibir contagem de sessões simultâneas");
    assert.ok(bundle.includes("fila de merge vazia"), "PipelineDiagram deve exibir fila vazia quando não há PRs pendentes de merge");

    const floorSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "codeden-floor", "Floor3DCanvas.tsx"), "utf8");
    assert.ok(floorSrc.includes('st === "in_progress"'), "toCodeDenStage deve mapear in_progress para building no 3D");
    assert.ok(floorSrc.includes("const placed: Array<"), "positionBubbles deve resolver colisão entre balões de agentes vizinhos");

    const pdSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "PipelineDiagram.tsx"), "utf8");
    assert.ok(!pdSrc.includes("mergeItems.length > 0 ? mergeItems : recentMerged"), "PipelineDiagram não deve jogar PRs já mergeados no bloco Merge automático");

    const telSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "buzz-live-telemetry.ts"), "utf8");
    assert.ok(telSrc.includes("turnsByPubkey"), "buzz-live-telemetry deve preservar todos os turnos simultâneos em turnsByPubkey");

    const adapterSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "factory-adapter.ts"), "utf8");
    assert.ok(adapterSrc.includes("esteira-minima-state.json"), "factory-adapter deve hidratar open_prs e open_issues reais de esteira-minima-state.json");
  });

  test("v17.11: Hierarquia OrgFy (quarentena -> COO, nunca direto para Aguardando você) + Ações no Drawer + Automações 1:1 CodeDen", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-orgfy-escalation-bar"), "CodeDenInspectorDrawer deve exibir barra de ações e cadeia de escalada OrgFy");
    assert.ok(bundle.includes("Acionar COO (OrgFy Bento) ↗"), "Drawer deve oferecer ação direta para o COO OrgFy Bento");
    assert.ok(bundle.includes("Escalar para OrgFy Iris ↗"), "Drawer deve oferecer ação direta para OrgFy Iris");
    assert.ok(bundle.includes("data-codeden-automation-v2"), "Editor de Automações 1:1 CodeDen v2 deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-automation-templates"), "Catálogo de 7 templates de Automações deve estar no bundle");
    assert.ok(bundle.includes("Conjunto inicial (Starter set)"), "Banner de Starter Set 1:1 CodeDen deve estar no bundle");
    assert.ok(bundle.includes("Opções avançadas"), "Seção colapsável de Guardas/Opções avançadas deve estar no bundle");

    const adapterSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "factory-adapter.ts"), "utf8");
    assert.ok(adapterSrc.includes('stage: isQuarantined ? "failed" :'), "PR em quarentena deve ir para failed (COO), não escalated (Fundador)");

    const appSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "FactoryApp.tsx"), "utf8");
    assert.ok(appSrc.includes("waitingItems: [...status.held, ...founderEscalatedItems]"), "Aguardando você deve listar apenas itens do Fundador/Iris");
    assert.ok(appSrc.includes("useState<boolean>(false);") && appSrc.includes("cooUpdatesExpanded"), "Status para o COO deve iniciar recolhido por padrão");

    assert.ok(bundle.includes("data-overview-pr-row"), "Linhas de Pull Requests na Visão Geral devem ser clicáveis");
    assert.ok(bundle.includes("data-scorecard-rich"), "Scorecard deve exibir versão rica com avatares, função, uso e ações");
    assert.ok(bundle.includes("data-now-two-rows"), "Seção AGORA deve usar layout em 2 filas");
  });

  test("v17.12 (Pacote v17.7 completo · 100% Ondas 2 + 3): Automation-from-Session, bundled/usage, Modo Focus, SHA-256 host.commands, Holdout e CRDT Conselho/Locks", async () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));

    // 1. manifest.json declara orgfy-holdout + UI exibe blocos v17.7
    assert.ok((manifest.host?.commands || []).some((c) => c.id === "orgfy-holdout"), "manifest.json deve declarar comando orgfy-holdout");
    assert.ok(bundle.includes("data-automate-from-session"), "Botão Automation-from-Session deve estar no bundle");
    assert.ok(bundle.includes("data-buzz-native-usage"), "Card de Telemetria Nativa (bundled/usage) deve estar no bundle");
    assert.ok(bundle.includes("data-orgfy-crdt-council"), "Deliberações do Conselho e Locks CRDT devem estar no bundle");
    assert.ok(bundle.includes("data-orgfy-security-v177"), "Card de Segurança v17.7 (Holdout + SHA-256 + Focus) deve estar no bundle");

    // 2. Automation-from-Session (Onda 2 · 5/5)
    const fromSess = orgfyMod.buildAutomationFromSession({
      tenant: "orgfy",
      companyName: "OrgFy Core",
      agentName: "OrgFy Otto",
      stepLabel: "rodar pytest",
    });
    assert.ok(fromSess.name && fromSess.name.includes("rodar pytest"));
    assert.equal(fromSess.targetAgent, "OrgFy Otto");
    assert.equal(fromSess.triggerKind, "schedule");
    assert.ok(fromSess.prompt && fromSess.prompt.includes("OrgFy Otto"));

    // 3. Telemetria nativa do Buzz (bundled/usage · ctx.agents.types()[...].usage)
    const nowSec = Math.floor(Date.now() / 1000);
    const usageSnap = await orgfyMod.collectBuzzNativeUsage({
      agents: {
        types: () => [
          {
            key: "buzz.pi/pi",
            usage: async () => [
              {
                id: "s1",
                observations: [
                  { input: 1200, output: 300, cacheRead: 800, at: nowSec, model: "claude-sonnet-5-5" },
                ],
              },
            ],
          },
        ],
        snapshot: () => ({
          agents: [
            { key: "local:orgfy-bento", pubkey: "11".repeat(32), name: "OrgFy Bento", type: "buzz.pi/pi", place: "here" },
          ],
        }),
      },
    }, 7);
    assert.equal(usageSnap.available, true);
    assert.equal(usageSnap.sessionsCount, 1);
    assert.equal(usageSnap.tokensToday, 2300);
    assert.equal(usageSnap.tokensPeriod, 2300);
    assert.equal(usageSnap.byAgent[0]?.name, "OrgFy Bento");

    // 4. Modo Focus (buzz-focus.v1) silencia notificações normais e libera críticas
    orgfyMod.clearDeferredFocusNotices();
    const fakeFocusMap = new Map();
    const fakeStorage = {
      getItem: (k) => fakeFocusMap.get(k) ?? null,
      setItem: (k, v) => fakeFocusMap.set(k, v),
      removeItem: (k) => fakeFocusMap.delete(k),
    };
    fakeStorage.setItem(orgfyMod.BUZZ_FOCUS_STORAGE_KEY, JSON.stringify({ until: nowSec + 3600 }));
    const fState = orgfyMod.readBuzzFocusState(Date.now(), fakeStorage);
    assert.equal(fState.active, true);
    const delivered = [];
    const notifCtx = { notifications: { notify: (p) => delivered.push(p) } };
    const rNormal = orgfyMod.notifyRespectingFocus(notifCtx, { title: "Info", body: "Não crítico" }, { priority: "normal", storage: fakeStorage });
    assert.equal(rNormal.delivered, false);
    assert.equal(rNormal.deferredByFocus, true);
    assert.equal(orgfyMod.getDeferredFocusNotices().length, 1);
    const rCrit = orgfyMod.notifyRespectingFocus(notifCtx, { title: "Kill Switch", body: "P0" }, { priority: "critical", storage: fakeStorage });
    assert.equal(rCrit.delivered, true);
    assert.equal(delivered.length, 1);

    // 5. Pinagem SHA-256 dos 8 scripts em host.commands (hermético, sem ler ~/.buzz real)
    assert.equal(orgfyMod.PINNED_HOST_COMMANDS.length, 8);
    assert.equal(await orgfyMod.computeUtf8Sha256(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    assert.equal(orgfyMod.computeUtf8Sha256PureJs("hello"), "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
    const auditMissing = await orgfyMod.auditAllHostCommandsIntegrity({
      host: {
        readFile: async (p) => hermeticReadFileSync(p),
      },
    });
    assert.equal(auditMissing.total, 8);
    assert.equal(auditMissing.unreadable, 8);
    for (const spec of orgfyMod.PINNED_HOST_COMMANDS) {
      assert.match(spec.sha256, /^[0-9a-f]{64}$/);
      writeHermeticFixture(`.buzz/REPOS/orgfy/${spec.scriptPath}`, `# fixture ${spec.id}\n`);
    }
    const auditDrift = await orgfyMod.auditAllHostCommandsIntegrity({
      host: {
        readFile: async (p) => hermeticReadFileSync(p),
      },
    });
    assert.equal(auditDrift.total, 8);
    assert.equal(auditDrift.mismatches, 8);
    assert.equal(auditDrift.unreadable, 0);

    // 6. CRDT Conselho & Locks Distribuídos
    const store = orgfyMod.getOrgfyCrdtStore(null);
    const del = await store.createCouncilDeliberation({
      tenant: "orgfy",
      title: "Aprovar v17.7",
      summary: "Liberar pacote Ondas 2+3",
    });
    assert.equal(del.status, "pendente");
    const voted = await store.voteCouncilDeliberation(del.id, "aprovada", "Fundador");
    assert.equal(voted?.status, "aprovada");
    const lock = await store.acquireDistributedLock({
      tenant: "orgfy",
      resourceKey: "card:v17.7",
      owner: "OrgFy Bento",
      ttlMinutes: 15,
    });
    assert.equal(lock.status, "active");
    const activeLocks = await store.listDistributedLocks("orgfy", true);
    assert.ok(activeLocks.some((l) => l.id === lock.id));
    const rel = await store.releaseDistributedLock(lock.id);
    assert.equal(rel?.status, "released");
  });

  test("v18.0 (Onda 4): Motor de Confiança & Escape Rate (Autonomia Graduada) + Holding-as-Code 1-clique", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));
    const cmds = manifest.host?.commands || [];

    assert.ok(cmds.some((c) => c.id === "orgfy-trust-engine" && c.maxInputBytes >= 16384), "manifest.json deve declarar orgfy-trust-engine");
    assert.ok(cmds.some((c) => c.id === "orgfy-holding-scaffold" && c.maxInputBytes >= 16384), "manifest.json deve declarar orgfy-holding-scaffold");
    assert.ok(bundle.includes("data-orgfy-trust-engine"), "Card do Motor de Confiança & Escape Rate deve estar no bundle");
    assert.ok(bundle.includes("data-holding-as-code-wizard"), "Wizard 1-clique Holding-as-Code deve estar no bundle");
    assert.ok(bundle.includes("data-open-holding-wizard"), "Botão + Nova Subsidiária (1-clique) deve estar no Conselho");
    assert.ok(bundle.includes("DARK AUTO-MERGE"), "Badge DARK AUTO-MERGE do Motor de Confiança deve estar no bundle");
    assert.ok(bundle.includes("GATE HUMANO"), "Badge GATE HUMANO 🔒 para segurança deve estar no bundle");
  });

  test("v18.1: Redesign UX/UI das 4 telas (Eval R5.1 real, Revisores L-01 + Alçadas, MCP 22 tools + SHA-256, Configurações 2 colunas)", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-eval-r51-view"), "Tela redesenhada de Eval & Modelos R5.1 deve estar no bundle");
    assert.ok(bundle.includes("data-reviewers-l01-view"), "Tela redesenhada de Revisores L-01 deve estar no bundle");
    assert.ok(bundle.includes("data-mcp-registry-view"), "Catálogo interativo MCP + SHA-256 deve estar no bundle");
    assert.ok(bundle.includes("data-settings-grid-layout"), "Layout 2 colunas de Configurações deve estar no bundle");
    assert.ok(!bundle.includes("MCP (21 tools)"), "Rótulo antigo estático MCP (21 tools) deve ter sido substituído pelo contador real");

    const realEvalMd = [
      "| Provider | Model | Resposta | Tool Call | Card concluído | Latência Média (ms) | Custo Total (USD) |",
      "| :--- | :--- | ---: | ---: | :--- | ---: | ---: |",
      "| nexusmind_anthropic | claude-sonnet-4-6 | 10/10 | 10/10 | indisponível | 4064 | $0.0815 |",
      "| nexusmind_antigravity | gemini-2.5-flash | 10/10 | 10/10 | indisponível | 2045 | $0.0022 |",
      "| nexusmind_antigravity | gemini-3.8-flash-medium | 10/10 | 0/10 | indisponível | 4956 | $0.0046 |",
    ].join("\n");
    const parsed = orgfyMod.parseEvalTable(realEvalMd);
    assert.equal(parsed.get("claude-sonnet-4-6")?.score, "10/10");
    assert.equal(parsed.get("claude-sonnet-4-6")?.abaixo, false);
    assert.equal(parsed.get("claude-sonnet-4-6")?.latencyMs, 4064);
    assert.equal(parsed.get("gemini-2.5-flash")?.score, "10/10");
    assert.equal(parsed.get("gemini-2.5-flash")?.costUsd, "$0.0022");
    assert.equal(parsed.get("gemini-3.8-flash-medium")?.score, "0/10");
    assert.equal(parsed.get("gemini-3.8-flash-medium")?.abaixo, true);
  });

  test("v18.2: Port 1:1 CodeDen (Uso e Custo completo + Bloco inferior da Fábrica com Checks, Spot-checks, Lições e Digest)", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-codeden-usage-page"), "Página 1:1 CodeDen Uso e Custo deve estar no bundle");
    assert.ok(bundle.includes("data-daily-spend-card"), "Card Gasto diário com gráfico SVG empilhado deve estar no bundle");
    assert.ok(bundle.includes("data-export-usage-csv"), "Botão Exportar CSV deve estar no bundle");
    assert.ok(bundle.includes("data-subscription-limits"), "Seção Limites de assinatura deve estar no bundle");
    assert.ok(bundle.includes("data-top-sessions-table"), "Tabela Principais sessões por custo deve estar no bundle");
    assert.ok(bundle.includes("data-background-work-panel"), "Painel Trabalho em segundo plano + Orçamentos deve estar no bundle");
    assert.ok(bundle.includes("data-codeden-factory-bottom"), "Bloco inferior 1:1 CodeDen da Fábrica deve estar no bundle");
    assert.ok(bundle.includes("data-codeden-spot-checks"), "Acordeão Spot-checks deve estar no bundle");
    assert.ok(bundle.includes("data-codeden-lessons"), "Acordeão Lições deve estar no bundle");
    assert.ok(bundle.includes("data-codeden-digest"), "Barra colapsável Digest deve estar no bundle");
  });

  test("v18.3: Inbox 1:1 CodeDen + Herança real do sistema de cores e acento personalizado do Buzz Desktop", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const css = orgfyMod.FACTORY_SHADOW_CSS;

    // 1. Herança real dos tokens do Buzz Desktop (tokens.css)
    assert.ok(css.includes("--affordance-accent-prominent"), "CSS deve herdar --affordance-accent-prominent do Buzz");
    assert.ok(css.includes("--affordance-accent-prominent-hover"), "CSS deve herdar --affordance-accent-prominent-hover do Buzz");
    assert.ok(css.includes("--text-on-accent"), "CSS deve herdar --text-on-accent do Buzz para contraste automático");
    assert.ok(css.includes("--accent-3"), "CSS deve herdar --accent-3 do Buzz para fundos suaves");
    assert.ok(css.includes("--surface-inset"), "CSS deve herdar --surface-inset do Buzz");
    assert.ok(!css.includes("--accent-primary"), "Variável inexistente --accent-primary não deve mais existir em shadow-shell.ts");

    // 2. Estrutura 1:1 CodeDen do Inbox
    assert.ok(bundle.includes("data-orgfy-inbox-v183"), "Página Inbox 1:1 CodeDen v18.3 deve estar no bundle");
    assert.ok(bundle.includes("data-inbox-header"), "Cabeçalho Inbox com contagem e Dispensar N deve estar no bundle");
    assert.ok(bundle.includes("data-inbox-filters"), "Abas segmentadas de filtro do Inbox devem estar no bundle");
    assert.ok(bundle.includes("PULL REQUESTS PRONTOS"), "Grupo Pull Requests Prontos deve estar no bundle");
    assert.ok(bundle.includes("EXECUÇÕES COM FALHA"), "Grupo Execuções com Falha deve estar no bundle");
    assert.ok(bundle.includes("RESULTADOS DE AUTOMAÇÃO"), "Grupo Resultados de Automação deve estar no bundle");
    assert.ok(bundle.includes("Digest da Fábrica"), "Card Digest da Fábrica deve estar no bundle");
  });

  test("v18.4: Herança estrita da fonte padrão do Buzz em botões/inputs + fix de abertura segura de Thread vs Canal em AGORA", () => {
    const css = orgfyMod.FACTORY_SHADOW_CSS;
    assert.ok(css.includes('[data-orgfy-factory-root="true"] button'), "CSS deve forçar font-family/font-size inherit em botões");
    const appSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "FactoryApp.tsx"), "utf8");
    assert.ok(appSrc.includes("verifiedThreadId"), "handleOpenTurnInSideChat deve validar threadRootId antes de abrir aba Thread");
  });

  test("v18.5: Sweep 100% Buzz Theme (Automações, Andar 3D live observer, Digest, shadow-shell) + Doc canônica", () => {
    const docPath = path.resolve(__dirname, "docs", "BUZZ_THEME_INHERITANCE.md");
    assert.ok(fs.existsSync(docPath), "docs/BUZZ_THEME_INHERITANCE.md deve existir");
    const docContent = fs.readFileSync(docPath, "utf8");
    assert.ok(docContent.includes("--affordance-accent-prominent"), "doc deve documentar --affordance-accent-prominent");
    assert.ok(docContent.includes("--text-on-accent"), "doc deve documentar --text-on-accent");

    const autoSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "AutomationEditor.tsx"), "utf8");
    assert.ok(!autoSrc.includes("#f59e0b"), "AutomationEditor.tsx não deve conter #f59e0b hardcoded");
    assert.ok(!autoSrc.includes("rgba(245, 158, 11"), "AutomationEditor.tsx não deve conter rgba(245, 158, 11 hardcoded");

    const paletteSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "codeden-floor", "floor", "palette.ts"), "utf8");
    assert.ok(paletteSrc.includes("--affordance-accent-prominent"), "palette.ts deve ler --affordance-accent-prominent do Buzz");
    assert.ok(paletteSrc.includes("colorMode"), "palette.ts deve detectar data-color-mode=light do Buzz");
    assert.ok(!paletteSrc.includes("--accent-primary"), "palette.ts não deve ler --accent-primary inexistente");
    assert.ok(!paletteSrc.includes("--green-11"), "palette.ts não deve fixar --green-11 no Andar 3D");

    const floorSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "codeden-floor", "Floor3DCanvas.tsx"), "utf8");
    assert.ok(floorSrc.includes("MutationObserver") && floorSrc.includes("data-accent"), "Floor3DCanvas.tsx deve observar trocas de data-accent em tempo real");

    const overviewSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "FactoryOverviewPanel.tsx"), "utf8");
    assert.ok(!overviewSrc.includes("rgba(245, 158, 11"), "FactoryOverviewPanel.tsx não deve conter borda âmbar hardcoded no Digest");
  });

  test("v18.6: Boardroom 3D reconstruído 1:1 com motor isométrico CodeDen (crewGeometry, Lights, readPalette + MutationObserver)", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const boardSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "Boardroom3DCanvas.tsx"), "utf8");
    assert.ok(bundle.includes("data-boardroom-codeden-v2"), "Novo Boardroom 3D CodeDen v2 deve estar no bundle");
    assert.ok(boardSrc.includes("crewGeometry"), "Boardroom3DCanvas deve usar os bonequinhos oficiais crewGeometry do Andar 3D");
    assert.ok(boardSrc.includes("readPalette"), "Boardroom3DCanvas deve herdar a paleta dinâmica do Buzz via readPalette()");
    assert.ok(boardSrc.includes("MutationObserver") && boardSrc.includes("data-accent"), "Boardroom3DCanvas deve reagir ao vivo à troca de acento do Buzz");
    assert.ok(boardSrc.includes("OrthographicCamera"), "Boardroom3DCanvas deve usar câmera ortográfica isométrica igual ao Andar 3D");
    assert.ok(boardSrc.includes("PCFSoftShadowMap"), "Boardroom3DCanvas deve ativar sombras suaves PCFSoftShadowMap");
  });

  test("v18.7: Conselho da Holding com 6 comitês técnicos, Pipeline de Deliberação próprio e Organograma de Escalada (Bestie Iris -> Fundador)", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("data-council-pipeline"), "Pipeline de Deliberação do Conselho deve estar no bundle");
    assert.ok(bundle.includes("data-holding-orgchart"), "Organograma & Cadeia de Escalada por Permissão deve estar no bundle");
    assert.ok(bundle.includes("Bestie · Orquestradora Buzz"), "OrgFy Iris deve ocupar a cabeceira como Bestie Orquestradora");

    const boardJsonPath = path.resolve(process.env.ORGFY_HOME || process.env.HOME || "", ".buzz", "REPOS", "orgfy", "empresas", "board.json");
    if (fs.existsSync(boardJsonPath)) {
      const board = JSON.parse(fs.readFileSync(boardJsonPath, "utf8"));
      assert.equal(board.ceo_holding?.bestie, true, "board.json deve marcar OrgFy Iris como Bestie");
      assert.ok(Array.isArray(board.conselho) && board.conselho.length >= 6, "board.json deve declarar os 6 comitês do Conselho");
    }
  });

  test("v18.8: Torre da Holding 3D Multi-Andares + Avatares 3D Personalizados + Holograma & Telão 3-Slides no Conselho", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const boardSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "Boardroom3DCanvas.tsx"), "utf8");
    const towerSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "HoldingTower3DCanvas.tsx"), "utf8");
    assert.ok(bundle.includes("data-holding-tower-3d"), "Torre da Holding 3D multi-andares deve estar no bundle");
    assert.ok(bundle.includes("Torre Holding"), "Botão Torre Holding deve estar no seletor 3D");
    assert.ok(bundle.includes("FINOPS & NEXUSMIND GATEWAY"), "Telão 3-slides interativo do Conselho deve estar no bundle");
    assert.ok(boardSrc.includes("buildCustomAvatar3D"), "Boardroom3DCanvas deve usar avatares 3D personalizados");
    assert.ok(boardSrc.includes("holoCore"), "Boardroom3DCanvas deve renderizar holograma central de reunião");
    assert.ok(towerSrc.includes("conveyorPackets"), "HoldingTower3DCanvas deve animar pacotes trafegando nas esteiras");
    assert.ok(towerSrc.includes("dataCapsules"), "HoldingTower3DCanvas deve animar elevador de dados entre andares");
  });

  test("v18.9: Mesa Missão Mônaco 5F (Capacete Senna + F1 + Iate), Telões Dinâmicos 3-Slides (Executivo / Mônaco / NIPs) e Refino de Bonequinhos", () => {
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const towerSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "HoldingTower3DCanvas.tsx"), "utf8");
    const avatarSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "Avatar3DBuilder.ts"), "utf8");
    const holdingSrc = fs.readFileSync(path.resolve(__dirname, "src", "services", "holding-service.ts"), "utf8");

    assert.ok(towerSrc.includes("buildMonacoDisplayTable"), "5F Conselho deve construir a mesa expositora Missão Mônaco");
    assert.ok(towerSrc.includes("sennaHelmet"), "Mesa Mônaco deve incluir o capacete inspirado no Ayrton Senna");
    assert.ok(towerSrc.includes("monaco_table"), "Clique na Mesa Mônaco deve alternar o telão 5F para Missão Mônaco");
    assert.ok(bundle.includes("ROTA MÔNACO"), "Telão dinâmico deve renderizar KPIs da Missão Mônaco");
    assert.ok(bundle.includes("NIP-99 (30402)"), "Telão dinâmico deve exibir KPIs de serviços NIP-99 (Kind 30402)");
    assert.ok(bundle.includes("NIP-89 (31990)"), "Telão dinâmico deve exibir KPIs de handlers NIP-89 (Kind 31990)");
    assert.ok(bundle.includes("data-tower-screen-cycle-btn"), "Card inspetor do andar deve oferecer botão de alternância do telão");
    assert.ok(holdingSrc.includes("catalogo-servicos.json"), "holding-service deve ler empresas/catalogo-servicos.json");
    assert.ok(holdingSrc.includes("protocolSummary"), "holding-service deve expor protocolSummary (NIP-99/89 + Intercompany)");
    assert.ok(avatarSrc.includes("Pin dourado") && avatarSrc.includes("const neck"), "Avatar3DBuilder deve incluir refinos de pescoço, sapatos e pin Mônaco");
  });

  test("v18.10: Auto-Cura anti-loop (supressão pós-stop no radar) + Proteção VIP Escalonada da OrgFy Iris (retry 5s+5s antes de failover e prioridade VIP)", async () => {
    const channelId = "c074653c-200f-4cdb-9005-cd230538d811";
    const threadRoot = "fc69cf97945d7766322c6bcd1634299689b150120fb026d998d270da092cd706";
    const irisPubkey = "1fae49a2a9836feaeed54650c0314324e6c9c2bf7138ab17855fcaa399a0406b";

    // 1. Auto-Cura anti-loop: após orgfy_session_stop, a sessão interrompida é suprimida no orgfy_loop_radar
    const antiLoopTools = new Map();
    const fakeStaleRadar = JSON.stringify({
      ok: true,
      error: null,
      gerado_em: new Date().toISOString(),
      resumo: { total_recentes: 1, ativas_total: 1, criticos: 1, criticos_ativos: 1, avisos: 0, duplicadas: 0 },
      sessoes: [
        {
          session_id: "20261127_535_stale",
          agente: "OrgFy Bento",
          nome: "OrgFy Bento · Community",
          agent_pubkey: "d24eb749d921ee4f3465073252abc3779faa92dee1d333e40d6b03c6fb814711",
          channel_id: channelId,
          thread_root: threadRoot,
          ativa: true,
          ultima_atualizacao_min: 3.0,
          duracao_min: 10.0,
          msgs: 12,
          shells: 4,
          help_calls: 0,
          severidade: "critical",
          flags: ["TEMPESTADE_5XX"],
          ultimo_shell: "",
        },
      ],
    });
    orgfyMod.apply({
      react: { createElement: () => null },
      pages: { register: () => {} },
      settingsCards: { register: () => {} },
      panels: { register: () => {} },
      navigation: { open: async () => ({ status: "opened" }) },
      notifications: { notify: async () => {} },
      agents: {
        addInstructions: () => {},
        addTool: (t) => antiLoopTools.set(t.name, t),
        registerHook: () => {},
        snapshot: () => ({
          agents: [{ key: "local:orgfy-bento", pubkey: "d24eb749d921ee4f3465073252abc3779faa92dee1d333e40d6b03c6fb814711", name: "OrgFy Bento", place: "here" }],
          running: [],
        }),
        session: async () => {},
      },
      host: {
        readFile: async (p) => {
          if (p.endsWith("goose-loop-radar.json")) return new TextEncoder().encode(fakeStaleRadar);
          throw new Error("ENOENT");
        },
        writeFile: async () => {},
        serveMcp: async () => ({ url: "mcp://test-antiloop", close: () => {} }),
      },
    });
    const beforeStop = JSON.parse(await antiLoopTools.get("orgfy_loop_radar").call({}, {}, { apenas_ativos: true }));
    assert.equal(beforeStop.total_exibidas, 1, "antes do stop, sessão crítica aparece ativa no radar");
    const stopOk = JSON.parse(await antiLoopTools.get("orgfy_session_stop").call({}, {}, {
      agente: "OrgFy Bento",
      agent_pubkey: "d24eb749d921ee4f3465073252abc3779faa92dee1d333e40d6b03c6fb814711",
      channel_id: channelId,
      thread_root: threadRoot,
      action: "interrupt",
      reason: "Teste anti-loop",
    }));
    assert.equal(stopOk.ok, true);
    const afterStop = JSON.parse(await antiLoopTools.get("orgfy_loop_radar").call({}, {}, { apenas_ativos: true }));
    assert.equal(afterStop.total_exibidas, 0, "após stop, mesma sessão em cache deve ser suprimida para não gerar loop de auto-cura");
    assert.equal(afterStop.suprimidas_auto_cura_recente, 1);

    // 2. OrgFy Iris Retry Escalonado (Cenário A): falha na 1ª tentativa (503) e recupera na 2ª (200) -> preserva modelo VIP sem chamar save()
    let irisProbesA = 0;
    const irisSavesA = [];
    const irisWakesA = [];
    const irisCtxA = {
      agents: {
        snapshot: () => ({
          agents: [
            {
              key: "local:orgfy-iris",
              pubkey: irisPubkey,
              name: "OrgFy Iris",
              place: "here",
              config: { model: "claude-opus-4-6-thinking", provider: "nexusmind_antigravity" },
            },
          ],
          running: [],
        }),
        save: async (k, ch) => irisSavesA.push({ k, ch }),
        wake: async (k, pl) => irisWakesA.push({ k, pl }),
      },
      host: {
        request: async () => {
          irisProbesA += 1;
          if (irisProbesA === 1) return { status: 503, body: '{"error":"transient"}' };
          return { status: 200, body: '{"choices":[{"message":{"content":"ok"}}]}' };
        },
        readFile: async () => { throw new Error("ENOENT"); },
        writeFile: async () => {},
      },
    };
    const resRetryOk = await orgfyMod.requestModelFailover(irisCtxA, {
      agente: "OrgFy Iris",
      agent_pubkey: irisPubkey,
      failed_model: "claude-opus-4-6-thinking",
      apply: true,
      retrigger: true,
      channel_id: channelId,
      thread_root: threadRoot,
      vipRetryDelaysMs: [0, 0],
    });
    assert.equal(resRetryOk.ok, true);
    assert.equal(resRetryOk.selectedModel, "claude-opus-4-6-thinking", "Iris deve manter o modelo VIP quando recupera no retry escalonado");
    assert.equal(irisProbesA, 2, "deve ter feito exatamente 2 tentativas escalonadas antes de recuperar");
    assert.equal(irisSavesA.length, 0, "não deve chamar save() para trocar modelo se recuperou no retry");
    assert.equal(irisWakesA.length, 1, "deve acordar a Iris na thread exata para continuar de onde parou");

    // 3. OrgFy Iris Retry Escalonado (Cenário B): falha em todas as tentativas -> faz failover para outro modelo VIP/flagship (NUNCA rebaixa para gemini-2.5-flash se houver VIP online)
    const irisSavesB = [];
    const fakeCpVip = JSON.stringify({
      policy: { forceFree: false },
      models: [
        { model: "gemini-2.5-flash", provider: "nexusmind_antigravity", online: true, evalApproved: true, evalScore: 99.2, policyState: "auto", isFree: false },
        { model: "gpt-6.1-terra", provider: "nexusmind_openai", online: true, evalApproved: true, evalScore: 98.2, policyState: "auto", isFree: false },
        { model: "claude-sonnet-4-6", provider: "nexusmind_anthropic", online: true, evalApproved: true, evalScore: 93.0, policyState: "vip", isFree: false },
      ],
    });
    const irisCtxB = {
      agents: {
        snapshot: () => ({
          agents: [
            {
              key: "local:orgfy-iris",
              pubkey: irisPubkey,
              name: "OrgFy Iris",
              place: "here",
              config: { model: "claude-opus-4-6-thinking", provider: "nexusmind_antigravity" },
            },
          ],
          running: [],
        }),
        save: async (k, ch) => irisSavesB.push({ k, ch }),
        wake: async () => {},
      },
      host: {
        request: async (req) => {
          const body = JSON.parse(req.body || "{}");
          if (body.model === "claude-opus-4-6-thinking") {
            return { status: 503, body: '{"error":"outage"}' };
          }
          return { status: 200, body: '{"content":[{"type":"text","text":"ok"}]}' };
        },
        readFile: async (p) => {
          if (p.endsWith("model-control-plane.json")) return new TextEncoder().encode(fakeCpVip);
          throw new Error("ENOENT");
        },
        writeFile: async () => {},
      },
    };
    const resVipFallback = await orgfyMod.requestModelFailover(irisCtxB, {
      agente: "OrgFy Iris",
      agent_pubkey: irisPubkey,
      failed_model: "claude-opus-4-6-thinking",
      apply: true,
      retrigger: true,
      channel_id: channelId,
      thread_root: threadRoot,
      vipRetryDelaysMs: [0, 0],
    });
    assert.equal(resVipFallback.ok, true);
    assert.equal(resVipFallback.selectedModel, "claude-sonnet-4-6", "quando VIP atual cai em definitivo, Iris deve migrar para outro modelo VIP (não gemini-2.5-flash)");
    assert.equal(irisSavesB.length, 1);
  });


  test("v18.12: botão de Atividade (View activity) abre diretamente no painel direito oficial do Buzz via ComposerAccessory bridge e limpa bonequinhos 3D da Sala/Torre", () => {
    const fbf = fs.readFileSync(path.resolve(__dirname, "src/factory/FactoryBoardAndFloor.tsx"), "utf8");
    const fa = fs.readFileSync(path.resolve(__dirname, "src/factory/FactoryApp.tsx"), "utf8");
    const bn = fs.readFileSync(path.resolve(__dirname, "src/services/buzz-native.ts"), "utf8");
    const av = fs.readFileSync(path.resolve(__dirname, "src/factory/Avatar3DBuilder.ts"), "utf8");
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    const wiredCount = (fbf.match(/if \(props\.onOpenAgentActivity\) props\.onOpenAgentActivity\(ag\)/g) || []).length;
    assert.equal(wiredCount, 2, "FactoryBoardAndFloor deve conectar onOpenAgentActivity em Boardroom3D e Floor3D");
    assert.ok(fa.includes("openAgentActivityInBuzzRightPane"), "FactoryApp deve abrir ViewActivity diretamente no painel direito oficial do Buzz");
    assert.ok(bn.includes("orgfy-activity-bridge") && bn.includes("registerAccessory"), "buzz-native.ts deve registrar ComposerAccessory orgfy-activity-bridge");
    assert.ok(!av.includes("ear.position.set(sx, 0.01, 0)"), "Avatar3DBuilder não deve mais renderizar cubos pretos soltos nas orelhas");
    assert.ok(!av.includes("crownMesh.rotation.y"), "Avatar3DBuilder não deve mais renderizar cubo amarelo giratório flutuando na cabeça da Iris");
    assert.ok(bundle.includes("data-floor3d-open-activity"), "bundle deve conter botão de atividade no balão do Floor3D");
    assert.ok(bundle.includes("data-boardroom-open-activity"), "bundle deve conter botão de atividade no balão do Boardroom3D");
    assert.ok(bundle.includes("data-floor3d-popover-activity"), "bundle deve conter botão Atividade no popover do Floor3D");
    assert.ok(bundle.includes("data-boardroom-popover-activity"), "bundle deve conter botão Atividade no popover do Boardroom3D");
  });

  test("v18.11: readBuzzLiveTelemetry agrupa múltiplos turnos enfileirados no mesmo agente+canal em 1 card (+N na fila)", () => {
    const irisPk = "1fae49a2a9836feaeed54650c0314324e6c9c2bf7138ab17855fcaa399a0406b";
    const orgfyCh = "e445491d-2fb3-4ebd-8e2e-f6813c33fb03";
    const baseTs = Date.now() - 22 * 60_000;
    const localRows = Array.from({ length: 25 }, (_, i) => ({
      agent: irisPk,
      channelId: orgfyCh,
      messageId: `msg-${i}`,
      state: "working",
      startedAt: baseTs + i * 30_000,
      stoppable: true,
    }));
    const mockCtx = {
      relay: {
        snapshot: () => ({
          status: "ready",
          session: {
            agentActivity: {
              snapshot: () => ({ status: "ready", local: localRows, typing: [], turns: [] }),
            },
          },
        }),
      },
    };
    const snap = orgfyMod.readBuzzLiveTelemetry(mockCtx, new Map([[irisPk, "OrgFy Iris"]]));
    assert.equal(snap.activeTurns.length, 1, "25 mensagens enfileiradas para o mesmo agente+canal devem renderizar 1 único card");
    assert.equal(snap.activeTurns[0].queuedCount, 24);
    assert.equal(snap.activeTurns[0].stepLabel, "Pensando... (+24 na fila)");
    assert.equal(snap.activeTurns[0].startedAt, baseTs, "deve preservar o startedAt mais antigo da fila contínua");
  });

  // SPECSFY: US-001, US-002, US-003, FR-001, FR-002, FR-003, FR-004, FR-005, NFR-001, AC-001
  test("SPEC-0020 T001: Pipeline Home exibe Specsfy Ato I/II + Gate III e card-creator resolve specsfy", () => {
    const pipelineSrc = fs.readFileSync(path.join(__dirname, "src/factory/PipelineDiagram.tsx"), "utf8");
    const creatorSrc = fs.readFileSync(path.join(__dirname, "src/services/card-creator.ts"), "utf8");
    assert.ok(pipelineSrc.includes("Specsfy Ato I/II"), "PipelineDiagram deve exibir estágio Specsfy Ato I/II");
    assert.ok(pipelineSrc.includes("Trace + Acceptance + Evidence"), "Revisor L-01 deve exibir checklist Specsfy Gate III");
    assert.ok(creatorSrc.includes("resolveSpecsfyMetadata"), "card-creator.ts deve expor resolveSpecsfyMetadata para Decision Model");
  });

  // SPECSFY: US-001, US-002, US-003, FR-001, FR-002, FR-003, FR-004, FR-005, NFR-001, AC-002
  test("SPEC-0020 T002: Lookout 8 pods Specsfy, trava da calha e Avatares por tier/carga", () => {
    const lookoutSrc = fs.readFileSync(path.join(__dirname, "src/factory/codeden-floor/scene/lookout.ts"), "utf8");
    const stationsSrc = fs.readFileSync(path.join(__dirname, "src/factory/codeden-floor/scene/stations.ts"), "utf8");
    const avatarSrc = fs.readFileSync(path.join(__dirname, "src/factory/Avatar3DBuilder.ts"), "utf8");
    assert.ok(lookoutSrc.includes("SPECSFY_POD_LABELS"), "lookout.ts deve mapear os 8 pods para Specsfy Ato I/II");
    assert.ok(stationsSrc.includes("canDescendChute"), "stations.ts deve condicionar descida da calha a Definition + Plan Gate Passed");
    assert.ok(avatarSrc.includes("resolveAvatarTierBadge"), "Avatar3DBuilder.ts deve distinguir tier_1, reviewer_l01 e persistent");
    assert.ok(avatarSrc.includes("spec_ticket") && avatarSrc.includes("gate_crate"), "Avatar3DBuilder.ts deve diferenciar spec_ticket vs gate_crate");
  });

  // SPECSFY: US-001, US-002, US-003, FR-001, FR-002, FR-003, FR-004, FR-005, NFR-001, AC-003
  test("SPEC-0020 T003: Torre Holding exibe saúde Specsfy e index.tsx expõe ORGFY_BASE_INSTRUCTION_SECTIONS", () => {
    const towerSrc = fs.readFileSync(path.join(__dirname, "src/factory/HoldingTower3DCanvas.tsx"), "utf8");
    const indexSrc = fs.readFileSync(path.join(__dirname, "src/index.tsx"), "utf8");
    assert.ok(towerSrc.includes("specsfyHealth") || towerSrc.includes("specsfyComplete"), "HoldingTower3DCanvas deve exibir saúde Specsfy por andar");
    assert.ok(indexSrc.includes("ORGFY_BASE_INSTRUCTION_SECTIONS"), "src/index.tsx deve exportar ORGFY_BASE_INSTRUCTION_SECTIONS para sectionPlugins");
  });

  // SPECSFY: US-001, FR-001, FR-002, NFR-001, AC-001, AC-002
  test("SPEC-0021 T001: crew.ts restaura motor LEGO/Voxel instanciado sem dupla escala, sem tipAnchor flutuante e com armMatrix nas mãos", () => {
    const crewSrc = fs.readFileSync(path.join(__dirname, "src/factory/codeden-floor/floor/crew.ts"), "utf8");
    assert.ok(!crewSrc.includes("buildCustomAvatar3D("), "crew.ts não deve instanciar buildCustomAvatar3D com dupla escala na Fábrica 3D");
    assert.ok(!crewSrc.includes("makeTranslation(0, 0.16, 0)"), "crew.ts não deve deslocar tip/rim em +0.16 flutuando acima da cabeça");
    assert.ok(crewSrc.includes("armMatrix(upper, [-0.185, 0.315, 0], pose.handL)"), "crew.ts deve articular o braço esquerdo via armMatrix até pose.handL");
    assert.ok(crewSrc.includes("armMatrix(upper, [0.185, 0.315, 0], pose.handR)"), "crew.ts deve articular o braço direito via armMatrix até pose.handR");
    assert.ok(crewSrc.includes('this.pool("tip", this.m.tip, { colours: true }).push(\n      upper,') || crewSrc.includes('this.pool("tip", this.m.tip, { colours: true }).push(upper,'), "farol tip deve ancorar diretamente em upper (TIP_Y = 0.685)");
    assert.ok(crewSrc.includes('this.pool("eyes", this.m.ink).push(eyes)'), "crew.ts deve renderizar olhos piscantes em EYE_Y");
    assert.ok(crewSrc.includes('this.pool(`mouth:${pose.mouth}`, this.m.ink).push(upper)'), "crew.ts deve renderizar bocas expressivas por status");
  });

  // SPECSFY: US-002, FR-003, FR-004, NFR-001, AC-003
  test("SPEC-0021 T002: crew.ts harmoniza paleta com resolveAvatarArchetype e crachá de tier no peito via tierBadgeCanvas", () => {
    const crewSrc = fs.readFileSync(path.join(__dirname, "src/factory/codeden-floor/floor/crew.ts"), "utf8");
    const texSrc = fs.readFileSync(path.join(__dirname, "src/factory/codeden-floor/floor/textures.ts"), "utf8");
    assert.ok(crewSrc.includes("resolveAvatarArchetype"), "crew.ts deve usar resolveAvatarArchetype para harmonizar uniformes e cabelos com a Torre");
    assert.ok(crewSrc.includes("resolveAvatarTierBadge"), "crew.ts deve usar resolveAvatarTierBadge para o crachá no peito");
    assert.ok(texSrc.includes("export function tierBadgeCanvas"), "textures.ts deve exportar tierBadgeCanvas para o crachá L-01/CORE/T1-C no peito");
    assert.ok(crewSrc.includes('this.pool("rim", this.m.clay, { colours: true }).push(upper,'), "moldura rim do crachá deve ancorar no peito em upper");
  });

  // === resolveKanbanStage: precedência autoritativa + fail-closed em divergência (L-22 fail-closed) ===
  // Não confiar cegamente em override local (local_overrides); autoridade (merged/relay) sempre vence.
  test("resolveKanbanStage é exportada pelo plugin (bundle re-export)", () => {
    assert.equal(typeof orgfyMod.resolveKanbanStage, "function", "resolveKanbanStage deve estar exportada pelo bundle");
  });

  test("autoridade merged -> feito (override 'despachado' divergente é descartado, divergencia=true)", () => {
    const r = orgfyMod.resolveKanbanStage({ merged: true, relayStatus: "open", hasFrozenAceite: true, localOverride: "despachado" });
    assert.equal(r.stage, "feito", JSON.stringify(r));
    assert.equal(r.divergencia, true, JSON.stringify(r));
  });

  test("relayStatus resolved/closed -> feito (autoridade, não depende de override)", () => {
    for (const s of ["resolved", "closed", "merged", "feito"]) {
      assert.equal(orgfyMod.resolveKanbanStage({ relayStatus: s, hasFrozenAceite: true }).stage, "feito", s);
    }
  });

  test("FAIL-CLOSED: override local 'resolved'/'feito' SEM confirmação da autoridade NÃO promove para feito", () => {
    const r = orgfyMod.resolveKanbanStage({ merged: false, relayStatus: "open", hasFrozenAceite: true, localOverride: "resolved" });
    assert.notEqual(r.stage, "feito", JSON.stringify(r));
    assert.equal(r.stage, "despachado", "autoridade conservadora: há aceite congelado -> despachado");
    assert.equal(r.divergencia, true, JSON.stringify(r));
  });

  test("precedência: statusText com 'gate'/'revisão'/'ci ok'/'aguardando ci' -> revisao", () => {
    for (const t of ["aguardando gate", "em revisão", "ci ok", "aguardando ci"]) {
      assert.equal(orgfyMod.resolveKanbanStage({ statusText: t, hasFrozenAceite: true }).stage, "revisao", t);
    }
  });

  test("precedência: seção fila ou 'aguardando despacho'/'aguardando reatrib' -> triagem", () => {
    assert.equal(orgfyMod.resolveKanbanStage({ section: "fila" }).stage, "triagem");
    assert.equal(orgfyMod.resolveKanbanStage({ statusText: "aguardando despacho", hasFrozenAceite: true }).stage, "triagem");
    assert.equal(orgfyMod.resolveKanbanStage({ statusText: "aguardando reatrib", hasFrozenAceite: true }).stage, "triagem");
  });

  test("aceite congelado sem marcadores -> despachado (sem divergência)", () => {
    const r = orgfyMod.resolveKanbanStage({ hasFrozenAceite: true });
    assert.equal(r.stage, "despachado", JSON.stringify(r));
    assert.equal(r.divergencia, false, JSON.stringify(r));
  });

  test("board_snapshot fresco vira o quadro: PR→revisao, atribuída→execucao, livre→triagem", () => {
    const now = Date.now();
    const H = (c) => c.repeat(64);
    const snap = {
      atualizado_em: now / 1000,
      open_issues: [
        { id: H("a"), assigned: true, has_pr: false, executors: [H("e")], title: "exec" },
        { id: H("b"), assigned: true, has_pr: true, title: "rev" },
        { id: H("c"), assigned: false, has_pr: false, title: "livre" },
      ],
      open_prs: [{ id: H("f"), issue_id: H("b"), commit: "1234567890", branch: "feat/x" }],
    };
    const cards = orgfyMod.buildCardsFromBoardSnapshot(snap, { empresa: "orgfy", resolveAgent: () => "Otto", nowMs: now });
    assert.deepEqual(cards.map((c) => c.stage), ["execucao", "revisao", "triagem"]);
    assert.equal(cards[0].executor, "Otto");
    assert.equal(cards[1].prId, H("f"));
  });

  test("board_snapshot velho (>30 min) ou ausente não é autoridade", () => {
    const now = Date.now();
    assert.equal(orgfyMod.buildCardsFromBoardSnapshot({ atualizado_em: now / 1000 - 3600, open_issues: [] }, { empresa: "orgfy", resolveAgent: () => "", nowMs: now }), null);
    assert.equal(orgfyMod.buildCardsFromBoardSnapshot(null, { empresa: "orgfy", resolveAgent: () => "" }), null);
  });

  test("state vivo (~/.local/state/orgfy/estado) é a fonte do quadro, não o .esteira/estado velho do repo", async () => {
    const now = Date.now();
    const H = (c) => c.repeat(64);
    const vivo = {
      board_snapshot: {
        atualizado_em: now / 1000,
        open_issues: [
          { id: H("a"), assigned: true, has_pr: false, title: "exec" },
          { id: H("b"), assigned: true, has_pr: true, title: "rev" },
          { id: H("c"), assigned: false, has_pr: false, title: "livre" },
        ],
        open_prs: [{ id: H("f"), issue_id: H("b"), commit: "1234567890" }],
      },
      aceites: {},
    };
    const repoVelho = { aceites: { [H("9")]: { comando: "x" } }, ci: {}, ci_cache: {}, aceite_cache: {} };
    const canvasVelho = Array.from({ length: 74 }, (_, i) => `- [execucao] card velho ${i} #${String(i).padStart(8, "0")}`).join("\n");
    const lidos = [];
    const ctx = {
      host: {
        readFile: async (p) => {
          lidos.push(p);
          if (p.endsWith("/.local/state/orgfy/estado/orgfy/esteira-minima-state.json")) return JSON.stringify(vivo);
          if (p.endsWith("/REPOS/orgfy/.esteira/estado/esteira-minima-state.json")) return JSON.stringify(repoVelho);
          if (p.endsWith("canvas_atual.md")) return canvasVelho;
          throw new Error("ENOENT " + p);
        },
      },
    };
    const cards = await orgfyMod.fetchLiveKanbanCards(ctx, { empresa: "orgfy", skipWorktreeScan: true });
    assert.equal(cards.length, 3, `esperava 3 cards do snapshot vivo, veio ${cards.length}`);
    assert.deepEqual(cards.map((c) => c.stage).sort(), ["execucao", "revisao", "triagem"]);
  });

  test("Kill Switch vem do controle VIVO da esteira (~/.local/state/orgfy/estado/orgfy/controle-orgfy.json)", async () => {
    const vivo = { tenant: "orgfy", mode: "dark_factory", killSwitch: false, drain: false, limits: { prsAbertos: 40 } };
    const ctx = {
      host: {
        readFile: async (p) => {
          if (p.endsWith("/.local/state/orgfy/estado/orgfy/controle-orgfy.json")) return JSON.stringify(vivo);
          if (p.endsWith("/REPOS/orgfy/.esteira/estado/controle-orgfy.json")) return JSON.stringify({ killSwitch: true });
          throw new Error("ENOENT " + p);
        },
      },
    };
    const r = await orgfyMod.fetchFactoryStatus(ctx, "orgfy");
    assert.equal(r.status.killSwitch, false, "killSwitch deveria vir do controle vivo (false)");
  });

  test("sem aceite e sem marcadores -> execucao (default neutro, fail-safe)", () => {
    const r = orgfyMod.resolveKanbanStage({});
    assert.equal(r.stage, "execucao", JSON.stringify(r));
    assert.equal(r.divergencia, false);
  });

  test("override alinhado à autoridade não gera divergência", () => {
    const r = orgfyMod.resolveKanbanStage({ merged: true, localOverride: "feito" });
    assert.equal(r.stage, "feito");
    assert.equal(r.divergencia, false, JSON.stringify(r));
  });

  test("autoridade feito vence override 'revisao' (divergência marcada)", () => {
    const r = orgfyMod.resolveKanbanStage({ merged: true, statusText: "aguardando gate", localOverride: "revisao" });
    assert.equal(r.stage, "feito");
    assert.equal(r.divergencia, true);
  });

  test("integração: fallback de aceites em orgfy-bridge.ts invoca resolveKanbanStage e consulta local_overrides/issue_statuses", () => {
    const bridgeSrc = fs.readFileSync(path.resolve(__dirname, "src", "services", "orgfy-bridge.ts"), "utf8");
    assert.ok(bridgeSrc.includes("export function resolveKanbanStage"), "orgfy-bridge.ts deve definir e exportar resolveKanbanStage");
    assert.ok(/localOverrides\[fullId\]/.test(bridgeSrc) || bridgeSrc.includes("local_overrides"), "fallback deve ler local_overrides");
    assert.ok(bridgeSrc.includes("issue_statuses") || bridgeSrc.includes("issueStatuses"), "fallback deve consultar status autoritativo");
    // O padrão antigo e inseguro não deve mais fixar o estágio sem precedência:
    assert.ok(!/stage:\s*isMerged\s*\?\s*"feito"\s*:\s*"despachado"/.test(bridgeSrc), "não deve fixar stage sem resolveKanbanStage");
  });

  // SPECSFY: SPEC-0027b (Correção real de abertura com.squareup.docs, isolamento multi-tenant de Docs e SHA-256 cross-realm)
  test("SPEC-0027b: openBuzzDoc usa com.squareup.docs + scope objeto, filterBuzzDocsForTenant isola empresas e decodeReadFileResult suporta cross-realm", async () => {
    const docId = "11111111-2222-4333-8444-555555555555";
    const chId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const navCalls = [];
    const opened = await orgfyMod.openBuzzDoc(
      {
        relay: {
          snapshot: () => ({
            scope: `https://orgfy.communities.buzz.xyz:${"d".repeat(64)}`,
            session: { viewer: "d".repeat(64), scope: `https://orgfy.communities.buzz.xyz:${"d".repeat(64)}` },
          }),
        },
        navigation: { open: async (t) => { navCalls.push(t); return { status: "opened" }; } },
      },
      { id: docId, channel: chId }
    );
    assert.equal(opened, true);
    assert.equal(navCalls[0].pluginId, "com.squareup.docs", "openBuzzDoc deve usar pluginId oficial com.squareup.docs");
    assert.equal(typeof navCalls[0].scope, "object", "scope de navigation.open deve ser objeto { viewer, communityOrigin }");
    assert.equal(navCalls[0].scope.communityOrigin, "https://orgfy.communities.buzz.xyz");
    assert.equal(navCalls[0].route.params.view, "doc");
    assert.equal(navCalls[0].route.params.id, docId);

    const sampleDocs = [
      { id: docId, channel: chId, revision: "r1", title: "Auditoria da holding, OrgFy e Buzz", excerpt: "Holding", updatedAt: 1, authorPubkey: "c".repeat(64), deleted: false, tags: [] },
      { id: "22222222-2222-4333-8444-555555555555", channel: chId, revision: "r2", title: "Campanha Growth Studio Q4", excerpt: "Ads", updatedAt: 2, authorPubkey: "e".repeat(64), deleted: false, tags: ["growth-studio"] },
    ];
    const growthDocs = orgfyMod.filterBuzzDocsForTenant(sampleDocs, {
      tenant: "growth-studio",
      tenantName: "Cortexx Growth & Media Studio",
      exclusiveAgentPubkeys: ["e".repeat(64)],
      sharedLeadershipPubkeys: ["c".repeat(64)],
    });
    assert.equal(growthDocs.length, 1, "Growth Studio só deve enxergar seus próprios Docs");
    assert.equal(growthDocs[0].title, "Campanha Growth Studio Q4");

    const lumenDocs = orgfyMod.filterBuzzDocsForTenant(sampleDocs, {
      tenant: "lumen-iptv",
      tenantName: "Lumen IPTV",
      exclusiveAgentPubkeys: ["f".repeat(64)],
      sharedLeadershipPubkeys: ["c".repeat(64)],
    });
    assert.equal(lumenDocs.length, 0, "Lumen IPTV não deve receber Docs da Holding nem do Growth Studio");

    const boardDocs = orgfyMod.filterBuzzDocsForTenant(sampleDocs, { tenant: "board" });
    assert.equal(boardDocs.length, 2, "Conselho da Holding enxerga visão consolidada");

    assert.equal(orgfyMod.decodeReadFileResult(Array.from(new TextEncoder().encode("ok-cross-realm"))), "ok-cross-realm");
  });

  // SPECSFY: SPEC-0028 (Persistência real de orgfy_card_progress via host.runCommand orgfy-card-write)
  test("SPEC-0028: executeCardProgress persiste em disco via host.runCommand('orgfy-card-write') quando host.writeFile não existe", async () => {
    const writes = [];
    const sampleMd = "# SPEC-0028\n\n## O que fazer\n- [ ] **P1:** Teste persistencia\n";
    const res = await orgfyMod.executeCardProgress(
      {
        host: {
          readFile: async () => new TextEncoder().encode(sampleMd),
          runCommand: async (id, stdin) => {
            writes.push({ id, stdin: JSON.parse(stdin) });
            return JSON.stringify({ ok: true, rel_path: "cards/DEMO.md" });
          },
        },
      },
      { slug: "DEMO", action: "update", step_id: "P1", status: "done", note: "ok" }
    );
    assert.equal(res.ok, true);
    assert.equal(res.writtenToDisk, true, "writtenToDisk deve ser true via orgfy-card-write no Buzz Desktop");
    assert.equal(writes.length, 1);
    assert.equal(writes[0].id, "orgfy-card-write");
    assert.ok(writes[0].stdin.content.includes("- [x] **P1:**"));
  });

  // Guarda permanente contra manifest inválido no Buzz Desktop (crates/plugin-manager/src/lib.rs)
  test("manifest.json respeita limites rígidos do Buzz Desktop (MAX_HOST_COMMAND_INPUT_BYTES=65536, OUTPUT<=1MiB, HTTPS origins)", () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));
    const host = manifest.host || {};
    const commands = host.commands || [];
    const processes = host.processes || [];
    const origins = host.networkOrigins || [];

    assert.ok(commands.length <= 16, `host.commands excede limite de 16 (${commands.length})`);
    assert.ok(processes.length <= 16, `host.processes excede limite de 16 (${processes.length})`);
    assert.ok(origins.length <= 16, `host.networkOrigins excede limite de 16 (${origins.length})`);

    const cmdIds = new Set();
    for (const c of commands) {
      assert.match(c.id, /^[a-z][a-z0-9.-]*$/, `command id inválido: ${c.id}`);
      assert.ok(!cmdIds.has(c.id), `command id duplicado: ${c.id}`);
      cmdIds.add(c.id);
      assert.ok(Array.isArray(c.args) && c.args.length <= 16, `args inválidos em ${c.id}`);
      for (const a of c.args) {
        assert.ok(typeof a === "string" && a.length <= 1024 && !a.includes("\0"), `arg excede 1024 bytes em ${c.id}`);
      }
      if (c.maxInputBytes !== undefined) {
        assert.ok(
          Number.isInteger(c.maxInputBytes) && c.maxInputBytes >= 1 && c.maxInputBytes <= 65536,
          `maxInputBytes de ${c.id} (${c.maxInputBytes}) excede o limite do Buzz Desktop (65536)`
        );
      }
      if (c.maxOutputBytes !== undefined) {
        assert.ok(
          Number.isInteger(c.maxOutputBytes) && c.maxOutputBytes >= 1 && c.maxOutputBytes <= 1048576,
          `maxOutputBytes de ${c.id} (${c.maxOutputBytes}) excede o limite do Buzz Desktop (1048576)`
        );
      }
    }

    for (const origin of origins) {
      const u = new URL(origin);
      assert.equal(u.protocol, "https:", `networkOrigin deve ser https: ${origin}`);
      assert.equal(u.origin, origin, `networkOrigin não pode ter path/query/porta redundante: ${origin}`);
    }
  });

  test("Bloco 1: addInstructions ensina Iris, Bento e Conselho a usar orgfy_question_card para decisões do Fundador", () => {
    const srcIndex = fs.readFileSync(path.resolve(__dirname, "src/index.tsx"), "utf8");
    assert.ok(srcIndex.includes("orgfy-governance-v13-lean"), "bloco de governança ausente");
    assert.ok(srcIndex.includes("orgfy_question_card"), "orgfy_question_card deve constar em addInstructions");
    assert.ok(srcIndex.includes("Decisões do Fundador (Inbox interativo OBRIGATÓRIO)"), "regra obrigatória de Question Card ausente");
  });

  test("Bloco 2: factory-adapter lê p.commit + missing_human_gate_notifications e awaiting_human_merge_notifications", async () => {
    const prA = "a".repeat(64);
    const shaA = "1".repeat(40);
    const prB = "b".repeat(64);
    const shaB = "2".repeat(40);
    const fakeState = {
      board_snapshot: {
        open_prs: [
          { id: prA, issue_id: "c".repeat(64), title: "PR área protegida", commit: shaA, branch: "feat/ci" },
          { id: prB, issue_id: "d".repeat(64), title: "PR pronto merge", commit: shaB, branch: "feat/ok" },
        ],
        open_issues: [],
      },
      ci: {
        [shaA]: { status: "ok", exit_code: 0, duration_seconds: 12 },
        [shaB]: { status: "ok", exit_code: 0, duration_seconds: 10 },
      },
      missing_human_gate_notifications: {
        [`${prA}:${shaA}`]: { sent_at: 1700000000 },
      },
      awaiting_human_merge_notifications: {
        [`${prB}:${shaB}`]: { sent_at: 1700000001 },
      },
      ultimo_ciclo: { timestamp: Math.floor(Date.now() / 1000) },
    };
    const fakeCtx = {
      host: {
        readFile: async (p) => {
          if (String(p).includes("esteira-minima-state.json")) {
            return new TextEncoder().encode(JSON.stringify(fakeState));
          }
          if (String(p).includes("controle-orgfy.json")) {
            return new TextEncoder().encode(JSON.stringify({ tenant: "orgfy", killSwitch: false, mode: "software_factory" }));
          }
          throw new Error("not found");
        },
      },
      agents: { snapshot: () => ({ agents: [], running: [] }) },
    };
    const res = await orgfyMod.fetchFactoryStatus(fakeCtx, "orgfy");
    assert.equal(res.ok, true);
    const itemA = res.status.inProgress.find((w) => w.prId === prA);
    const itemB = res.status.inProgress.find((w) => w.prId === prB);
    assert.ok(itemA, "PR A (área protegida) deve aparecer em inProgress");
    assert.equal(itemA.stage, "escalated", "PR com missing_human_gate_notifications deve subir para escalated");
    assert.equal(itemA.humanGateRequired, true);
    assert.equal(itemA.commitSha, shaA);
    assert.ok(itemB, "PR B (pronto para merge) deve aparecer em inProgress");
    assert.equal(itemB.stage, "verifying");
    assert.equal(itemB.readyToMerge, true);
    assert.equal(itemB.commitSha, shaB);
    assert.notEqual(itemB.reason, "Aguardando CI", "CI já passou via p.commit");
  });

  test("Bloco 3: Inbox, Drawer e FactoryApp expõem GATE Humano canônico, Inspecionar PR e Autorizar Retomada", () => {
    const inboxSrc = fs.readFileSync(path.resolve(__dirname, "src/factory/FactoryInboxPage.tsx"), "utf8");
    const drawerSrc = fs.readFileSync(path.resolve(__dirname, "src/components/CodeDenInspectorDrawer.tsx"), "utf8");
    const appSrc = fs.readFileSync(path.resolve(__dirname, "src/factory/FactoryApp.tsx"), "utf8");
    assert.ok(inboxSrc.includes("Aprovar GATE Humano & Liberar Merge"), "Inbox deve exibir ação real de GATE humano");
    assert.ok(inboxSrc.includes("Inspecionar PR"), "Inbox deve usar Inspecionar PR quando CI/L-01 pendente");
    assert.ok(inboxSrc.includes("Autorizar Retomada"), "Inbox deve usar Autorizar Retomada quando killSwitch ativo");
    assert.ok(drawerSrc.includes("Aprovar GATE Humano & Liberar Merge"), "Drawer deve exibir botão real de GATE humano");
    assert.ok(appSrc.includes("GATE: aceito | Fundador | PR ${prId} | ${commitSha}"), "FactoryApp deve publicar linha GATE canônica");
    assert.ok(appSrc.includes("[AUTORIZAÇÃO DO FUNDADOR · RETOMADA DA FÁBRICA"), "onResumeFactory deve publicar autorização formal no canal");
  });
  test("SPEC-0029 DEC-005: botão Kill Switch/Drain publica CONTROLE do Fundador no canal e repassa owner_event_id", async () => {
    const CANAL = "11111111-2222-4333-8444-555555555555";
    const mkId = (n) => String(n).repeat(64).slice(0, 64);
    const mkCtx = ({ current = { killSwitch: false, drain: false }, cmdReplies = [] } = {}) => {
      const sent = [];
      const cmds = [];
      let n = 0;
      const ctx = {
        relay: {
          snapshot: () => ({
            session: {
              messages: {
                send: (channel, text, mentions) => {
                  n += 1;
                  sent.push({ channel, text, mentions });
                  return mkId(n);
                },
              },
            },
          }),
        },
        host: {
          readFile: async () => new TextEncoder().encode(JSON.stringify(current)),
          runCommand: async (id, input) => {
            assert.equal(id, "orgfy-controle-write");
            const parsed = JSON.parse(String(input));
            cmds.push(parsed);
            const reply = cmdReplies.length > 0 ? cmdReplies.shift() : null;
            if (reply) return JSON.stringify(reply);
            return JSON.stringify({ ok: true, path: "/tmp/controle.json", control: parsed.control });
          },
        },
      };
      return { ctx, sent, cmds };
    };

    // 1. Ligar o kill switch: 1 mensagem CONTROLE no canal da empresa + owner_event_id no write
    {
      const { ctx, sent, cmds } = mkCtx();
      const res = await orgfyMod.writeTenantControl(ctx, "orgfy", { killSwitch: true }, { channelId: CANAL, retryDelaysMs: [0] });
      assert.equal(res.ok, true, res.error);
      assert.equal(sent.length, 1);
      assert.equal(sent[0].channel, CANAL);
      assert.equal(sent[0].text, "CONTROLE: orgfy killSwitch=true");
      assert.deepEqual(sent[0].mentions, []);
      assert.equal(cmds.length, 1);
      assert.equal(cmds[0].owner_event_id, mkId(1));
      assert.equal(cmds[0].control.killSwitch, true);
    }

    // 2. Sem canal vinculado: recusa (fail-closed) e não grava nada
    {
      const { ctx, sent, cmds } = mkCtx();
      const res = await orgfyMod.writeTenantControl(ctx, "orgfy", { killSwitch: true }, { retryDelaysMs: [0] });
      assert.equal(res.ok, false);
      assert.match(res.error, /canal/i);
      assert.equal(sent.length, 0);
      assert.equal(cmds.length, 0);
    }

    // 3. killSwitch e drain mudando juntos: um evento por campo, um write por evento
    {
      const { ctx, sent, cmds } = mkCtx();
      const res = await orgfyMod.writeTenantControl(ctx, "lumen-iptv", { killSwitch: true, drain: true }, { channelId: CANAL, retryDelaysMs: [0] });
      assert.equal(res.ok, true, res.error);
      assert.deepEqual(sent.map((m) => m.text), ["CONTROLE: lumen-iptv killSwitch=true", "CONTROLE: lumen-iptv drain=true"]);
      assert.equal(cmds.length, 2);
      assert.equal(cmds[0].owner_event_id, mkId(1));
      assert.equal(cmds[0].control.killSwitch, true);
      assert.equal(cmds[0].control.drain, false, "drain só muda no write do seu próprio evento");
      assert.equal(cmds[1].owner_event_id, mkId(2));
      assert.equal(cmds[1].control.drain, true);
    }

    // 4. Relay ainda não propagou o evento: tenta de novo e conclui
    {
      const { ctx, sent, cmds } = mkCtx({ current: { killSwitch: true, drain: false }, cmdReplies: [{ ok: false, status: "nao_encontrado", error: "evento não encontrado" }] });
      const res = await orgfyMod.writeTenantControl(ctx, "orgfy", { killSwitch: false }, { channelId: CANAL, retryDelaysMs: [0, 0] });
      assert.equal(res.ok, true, res.error);
      assert.equal(sent.length, 1, "não republica o evento a cada retry");
      assert.equal(sent[0].text, "CONTROLE: orgfy killSwitch=false");
      assert.equal(cmds.length, 2);
      assert.equal(cmds[1].owner_event_id, mkId(1));
    }

    // 5. Recusa definitiva do script (ex.: pubkey não é OWNER) é devolvida, sem retry
    {
      const { ctx, cmds } = mkCtx({ cmdReplies: [{ ok: false, status: "invalido", error: "pubkey não é OWNER" }] });
      const res = await orgfyMod.writeTenantControl(ctx, "orgfy", { killSwitch: true }, { channelId: CANAL, retryDelaysMs: [0, 0, 0] });
      assert.equal(res.ok, false);
      assert.match(res.error, /OWNER/);
      assert.equal(cmds.length, 1);
    }

    // 6. Ajuste só de limites não publica nada no canal
    {
      const { ctx, sent, cmds } = mkCtx();
      const res = await orgfyMod.writeTenantControl(ctx, "orgfy", { killSwitch: false, limits: { mergesDia: 7 } }, { channelId: CANAL, retryDelaysMs: [0] });
      assert.equal(res.ok, true, res.error);
      assert.equal(sent.length, 0);
      assert.equal(cmds.length, 1);
      assert.equal(cmds[0].owner_event_id, undefined);
    }

    // 7. Agente não alterna o freio: a tool orgfy_ajustar_limites não aceita killSwitch
    const tool = h1.tools.get("orgfy_ajustar_limites");
    assert.equal(tool.inputSchema.properties.killSwitch, undefined, "killSwitch não pode estar no schema da tool de agente");
    const out = JSON.parse(await tool.call({}, {}, { empresa: "orgfy", killSwitch: true }));
    assert.equal(out.ok, false);
    assert.match(out.error, /Fundador/);

    // 8. A UI passa o canal da empresa para o writeTenantControl
    const appSrc = fs.readFileSync(path.resolve(__dirname, "src/factory/FactoryApp.tsx"), "utf8");
    assert.ok(/writeTenantControl\(ctx, tenant, patch, \{ channelId: resolveActiveChannelId\(tenant\) \}\)/.test(appSrc), "FactoryApp deve passar o canal da empresa");
  });
}

// Claude Code (externo): tipo de agente hospedado com chave no Keychain e NIP-OA do dono
{
  const { test } = await import("node:test");
  test("Claude Code (externo): manifest declara orgfy-claude-identidade e o bundle registra o tipo hospedado", () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));
    const cmd = (manifest.host.commands || []).find((c) => c.id === "orgfy-claude-identidade");
    assert.ok(cmd, "comando orgfy-claude-identidade ausente");
    assert.ok(cmd.maxInputBytes > 0, "comando precisa aceitar stdin");
    assert.ok(cmd.args.join(" ").includes("scripts/claude_identidade.py"), "comando deve rodar scripts/claude_identidade.py");
    const bundle = fs.readFileSync(path.resolve(__dirname, "plugin.js"), "utf8");
    assert.ok(bundle.includes("claude-code-externo"), "bundle não registra o tipo claude-code-externo");
    assert.ok(!/BUZZ_PRIVATE_KEY|find-generic-password/.test(fs.readFileSync(path.resolve(__dirname, "src/agents/claude-code-externo.ts"), "utf8")), "o plugin não pode tocar a chave privada");
  });

  test("Descoberta MCP do plugin: manifest declara orgfy-mcp-descoberta-write, startOrgfyMcpServer grava/limpa e script aplica 0600", async () => {
    const { execFileSync } = await import("node:child_process");
    const os = await import("node:os");

    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "manifest.json"), "utf8"));
    const cmd = (manifest.host.commands || []).find((c) => c.id === "orgfy-mcp-descoberta-write");
    assert.ok(cmd, "manifest.json deve declarar comando host orgfy-mcp-descoberta-write");
    assert.ok(cmd.maxInputBytes >= 4096, "orgfy-mcp-descoberta-write deve aceitar stdin");
    const scriptPath = path.resolve(__dirname, "scripts/mcp_descoberta_write.py");
    assert.ok(fs.existsSync(scriptPath), "scripts/mcp_descoberta_write.py deve existir");

    // 1. Caminho real do Buzz Desktop: serveMcp + runCommand (write na subida, delete no close)
    const cmdCalls = [];
    let closedResolve = null;
    const closedPromise = new Promise((r) => { closedResolve = r; });
    const fakeUrl = new URL("/mcp", "http://localhost:54321").href;
    const fakeHeaders = [{ name: "X-Orgfy-Mcp", value: "tok-ephemeral-123" }];
    let closeCalls = 0;

    const srv = await orgfyMod.startOrgfyMcpServer({
      host: {
        serveMcp: async (_handler, opts) => {
          assert.equal(opts?.sharedSession, true);
          return {
            url: fakeUrl,
            headers: fakeHeaders,
            close: async () => {
              closeCalls += 1;
              if (closedResolve) closedResolve();
            },
            closed: closedPromise,
          };
        },
        runCommand: async (id, input) => {
          cmdCalls.push({ id, payload: JSON.parse(String(input || "{}")) });
          return JSON.stringify({ ok: true });
        },
      },
    });
    assert.ok(srv, "startOrgfyMcpServer deve retornar o handle do servidor");
    assert.equal(cmdCalls.length, 1, "subida do MCP deve gravar arquivo de descoberta via runCommand");
    assert.equal(cmdCalls[0].id, "orgfy-mcp-descoberta-write");
    assert.equal(cmdCalls[0].payload.action, "write");
    assert.equal(cmdCalls[0].payload.url, fakeUrl);
    assert.deepEqual(cmdCalls[0].payload.headers, fakeHeaders);
    assert.ok(cmdCalls[0].payload.iniciado_em, "iniciado_em deve estar presente");

    await srv.close();
    await closedPromise;
    assert.equal(closeCalls, 1, "close() original do servidor deve ser chamado");
    assert.ok(
      cmdCalls.some((c) => c.id === "orgfy-mcp-descoberta-write" && c.payload.action === "delete"),
      "encerramento do MCP deve limpar o arquivo de descoberta"
    );

    // 2. Fallback com host.writeFile (ambiente de teste / host alternativo)
    const memWrites = new Map();
    const srv2 = await orgfyMod.startOrgfyMcpServer({
      host: {
        serveMcp: async () => ({
          url: fakeUrl,
          headers: fakeHeaders,
          close: async () => {},
        }),
        writeFile: async (p, content) => {
          memWrites.set(p, String(content));
        },
      },
    });
    assert.ok(srv2);
    const savedRaw = memWrites.get(orgfyMod.ORGFY_MCP_DISCOVERY_PATH);
    assert.ok(savedRaw, "writeFile fallback deve persistir em ORGFY_MCP_DISCOVERY_PATH");
    const savedObj = JSON.parse(savedRaw);
    assert.equal(savedObj.url, fakeUrl);
    assert.equal(typeof savedObj.pid, "number");
    assert.deepEqual(savedObj.headers, fakeHeaders);

    // 3. Execução direta do script Python: escrita atômica com permissão 0600 e remoção no delete
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "orgfy-mcp-disc-"));
    try {
      const outWrite = JSON.parse(
        execFileSync("python3", [scriptPath], {
          input: JSON.stringify({
            action: "write",
            url: fakeUrl,
            pid: process.pid,
            iniciado_em: "2026-12-07T00:00:00Z",
            headers: fakeHeaders,
          }),
          encoding: "utf8",
          env: { ...process.env, ORGFY_BUZZ_DIR: tmpDir },
        })
      );
      assert.equal(outWrite.ok, true);
      const discPath = path.join(tmpDir, ".scratch", "orgfy-plugin-mcp.json");
      assert.ok(fs.existsSync(discPath), "arquivo de descoberta deve existir após write");
      const mode = fs.statSync(discPath).mode & 0o777;
      assert.equal(mode, 0o600, `permissão deve ser 0600, obtido 0${mode.toString(8)}`);
      const diskJson = JSON.parse(fs.readFileSync(discPath, "utf8"));
      assert.equal(diskJson.url, fakeUrl);
      assert.equal(diskJson.pid, process.pid);
      assert.deepEqual(diskJson.headers, fakeHeaders);

      const outDel = JSON.parse(
        execFileSync("python3", [scriptPath], {
          input: JSON.stringify({ action: "delete" }),
          encoding: "utf8",
          env: { ...process.env, ORGFY_BUZZ_DIR: tmpDir },
        })
      );
      assert.equal(outDel.ok, true);
      assert.equal(fs.existsSync(discPath), false, "arquivo de descoberta deve ser removido após delete");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("T78: readPainelOrgfy lê painel-<slug>.json e trata estado vazio sem inventar dados", async () => {
    const orgfyMod = await import("./plugin.js");
    assert.equal(typeof orgfyMod.readPainelOrgfy, "function");
    assert.equal(orgfyMod.PAINEL_AUSENTE_MOTIVO, "esteira ainda não publicou o painel");

    const samplePainel = {
      schema_version: 1,
      empresa: "orgfy",
      gerado_em: "2026-12-08T19:00:00Z",
      scorecard: {
        janelas: {
          "7": { dias: 7, agentes: [{ nome: "bolt", executor: { cards_entregues: 3, fpy_pct: 100, lead_time_despacho_pr_s: 360, retrabalho_rodadas: 0 } }] },
          "30": { dias: 30, agentes: [] },
          "90": { dias: 90, agentes: [] },
        },
        motivo: null,
      },
      fluxo: {
        despacho_pr: { amostras: 2, mediana_s: 600, mediana_min: 10, p90_s: 600, p90_min: 10, motivo: null },
        pr_ci: { amostras: 2, mediana_s: 400, mediana_min: 6.67, p90_s: 400, p90_min: 6.67, motivo: null },
        ci_verde_gate: { amostras: 2, mediana_s: 300, mediana_min: 5, p90_s: 300, p90_min: 5, motivo: null },
        gate_merge: { amostras: 2, mediana_s: 200, mediana_min: 3.33, p90_s: 200, p90_min: 3.33, motivo: null },
        meta_ci_verde_gate_min: 10,
        ci_verde_gate_dentro_meta: true,
        motivo: null,
      },
      andons: {
        ativo: true,
        total_ativos: 1,
        ativos: [{ componente: "merge", motivo: "falha ci", desde: "2026-12-08T18:55:00Z" }],
        motivo: null,
      },
      verificador: {
        dias: 30,
        total_avaliados: 4,
        total_comparados: 4,
        concordancias: 3,
        divergencias: 1,
        concordancia_pct: 75,
        matriz: { aceito_aceito: 3, aceito_recusado: 0, recusado_aceito: 1, recusado_recusado: 0 },
        ultimos_pareceres: [],
        motivo: null,
      },
    };

    const ctxComPainel = {
      host: {
        readFile: async (p) => {
          if (String(p).endsWith(".esteira/estado/painel-orgfy.json")) {
            return JSON.stringify(samplePainel);
          }
          throw new Error("ENOENT");
        },
      },
    };
    const resOk = await orgfyMod.readPainelOrgfy(ctxComPainel, "orgfy");
    assert.equal(resOk.painelAusenteMotivo, null);
    assert.ok(resOk.painel);
    assert.equal(resOk.painel.schema_version, 1);
    assert.equal(resOk.painel.andons.ativos[0].componente, "merge");
    assert.equal(resOk.painel.verificador.concordancia_pct, 75);

    const ctxSemPainel = {
      host: {
        readFile: async () => {
          throw new Error("ENOENT");
        },
      },
    };
    const resVazio = await orgfyMod.readPainelOrgfy(ctxSemPainel, "orgfy");
    assert.equal(resVazio.painel, null);
    assert.equal(resVazio.painelAusenteMotivo, "esteira ainda não publicou o painel");

    const bundle = fs.readFileSync(path.join(process.cwd(), "plugin.js"), "utf8");
    for (const marker of [
      "data-andon-banner",
      "data-painel-fluxo-card",
      "data-painel-verificador-card",
      "Verificador (sombra)",
      "esteira ainda não publicou o painel",
    ]) {
      assert.ok(bundle.includes(marker), `plugin.js deve conter marcador T78: ${marker}`);
    }
  });

  test("T84: formatarDataPainel (epoch/ISO em America/Sao_Paulo), cartão Retros da semana e pareceres do Verificador (com dados e vazio)", async () => {
    const orgfyMod = await import("./plugin.js");
    assert.equal(typeof orgfyMod.formatarDataPainel, "function", "formatarDataPainel deve ser exportado");
    assert.equal(typeof orgfyMod.renderFactoryOverviewPanel, "function", "renderFactoryOverviewPanel deve ser exportado");

    // 1. Helper único de datas: epoch (s), epoch string, epoch (ms), ISO UTC e inválidos
    // 2026-12-08T19:00:00Z = 1796756400s -> 08/12/2026 16:00 -03 (America/Sao_Paulo)
    const epochS = Date.UTC(2026, 11, 8, 19, 0, 0) / 1000;
    assert.equal(orgfyMod.formatarDataPainel(epochS), "08/12/2026 16:00 -03");
    assert.equal(orgfyMod.formatarDataPainel(String(epochS)), "08/12/2026 16:00 -03");
    assert.equal(orgfyMod.formatarDataPainel(epochS * 1000), "08/12/2026 16:00 -03");
    assert.equal(orgfyMod.formatarDataPainel("2026-12-08T19:00:00Z"), "08/12/2026 16:00 -03");
    assert.equal(orgfyMod.formatarDataPainel(null), "—");
    assert.equal(orgfyMod.formatarDataPainel(undefined), "—");
    assert.equal(orgfyMod.formatarDataPainel("data-invalida"), "—");

    const miniH = (tag, props, ...children) => ({ tag, props: props || {}, children: children.flat(Infinity) });
    const collectText = (node) => {
      if (node == null || typeof node === "boolean") return "";
      if (typeof node === "string" || typeof node === "number") return String(node);
      if (Array.isArray(node)) return node.map(collectText).join(" ");
      if (typeof node === "object" && Array.isArray(node.children)) return node.children.map(collectText).join(" ");
      return "";
    };
    const findByAttr = (node, attr) => {
      if (!node || typeof node !== "object") return null;
      if (Array.isArray(node)) {
        for (const item of node) {
          const hit = findByAttr(item, attr);
          if (hit) return hit;
        }
        return null;
      }
      if (node.props && attr in node.props) return node;
      if (Array.isArray(node.children)) return findByAttr(node.children, attr);
      return null;
    };

    const baseProps = (painel) => ({
      h: miniH,
      tenant: "orgfy",
      status: { ...orgfyMod.buildEmptyFactoryStatus("orgfy"), painel, painelAusenteMotivo: painel ? null : orgfyMod.PAINEL_AUSENTE_MOTIVO },
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });

    // 2. Estado COM DADOS: Retros, Verificador com pareceres, Andon e runner.promovido_em em epoch (s)
    const painelComDados = {
      schema_version: 1,
      empresa: "orgfy",
      gerado_em: "2026-12-08T19:00:00Z",
      scorecard: { janelas: { "7": { dias: 7, agentes: [] } }, motivo: null },
      fluxo: {
        despacho_pr: { amostras: 1, mediana_s: 300, mediana_min: 5, p90_s: 300, p90_min: 5, motivo: null },
        pr_ci: { amostras: 1, mediana_s: 240, mediana_min: 4, p90_s: 240, p90_min: 4, motivo: null },
        ci_verde_gate: { amostras: 1, mediana_s: 180, mediana_min: 3, p90_s: 180, p90_min: 3, motivo: null },
        gate_merge: { amostras: 1, mediana_s: 120, mediana_min: 2, p90_s: 120, p90_min: 2, motivo: null },
        meta_ci_verde_gate_min: 10,
        ci_verde_gate_dentro_meta: true,
        motivo: null,
      },
      andons: {
        ativo: true,
        total_ativos: 1,
        ativos: [{ componente: "merge", motivo: "falha ci", desde: "2026-12-08T19:00:00Z" }],
        motivo: null,
      },
      verificador: {
        dias: 30,
        total_avaliados: 4,
        total_comparados: 4,
        concordancias: 3,
        divergencias: 1,
        concordancia_pct: 75,
        ultimos_pareceres: [
          {
            pr_id: "pr-abcdef1234",
            veredito: "aceito",
            familia: "anthropic",
            modelo_real: "claude-sonnet-4-6",
            quando: epochS,
          },
          {
            pr_id: "pr-9876543210",
            veredito: "recusado",
            familia: "google",
            modelo_real: "gemini-2.5-flash",
            em: "2026-12-08T18:30:00Z",
          },
        ],
        motivo: null,
      },
      runner: {
        sha: "abc1234",
        caminho: ".worktrees/_runner_esteira",
        promovido_em: epochS,
        motivo: null,
      },
      retros: [
        {
          agente: "OrgFy Otto",
          semana: "2026-W50",
          arquivo: ".esteira/estado/retros/2026-W50/orgfy-otto.md",
          respondida_em: "2026-12-08T19:00:00Z",
        },
        {
          agente: "OrgFy Teo",
          semana: "2026-W50",
          arquivo: ".esteira/estado/retros/2026-W50/orgfy-teo.md",
          respondida_em: null,
        },
      ],
    };

    const treeComDados = orgfyMod.renderFactoryOverviewPanel(baseProps(painelComDados));
    const retrosCard = findByAttr(treeComDados, "data-painel-retros-card");
    assert.ok(retrosCard, "Cartão Retros da semana deve ser renderizado");
    const retrosTxt = collectText(retrosCard);
    assert.ok(retrosTxt.includes("Retros da semana"));
    assert.ok(retrosTxt.includes("OrgFy Otto"));
    assert.ok(retrosTxt.includes("2026-W50"));
    assert.ok(retrosTxt.includes("Respondida"));
    assert.ok(retrosTxt.includes("08/12/2026 16:00 -03"));
    assert.ok(retrosTxt.includes(".esteira/estado/retros/2026-W50/orgfy-otto.md"));
    assert.ok(retrosTxt.includes("OrgFy Teo"));
    assert.ok(retrosTxt.includes("Pendente"));

    const verCard = findByAttr(treeComDados, "data-painel-verificador-card");
    assert.ok(verCard, "Cartão Verificador deve ser renderizado");
    const verTxt = collectText(verCard);
    assert.ok(verTxt.includes("75.0%"));
    assert.ok(verTxt.includes("pr-abcde"));
    assert.ok(verTxt.includes("aceito"));
    assert.ok(verTxt.includes("anthropic"));
    assert.ok(verTxt.includes("claude-sonnet-4-6"));
    assert.ok(verTxt.includes("08/12/2026 16:00 -03"));
    assert.ok(verTxt.includes("gemini-2.5-flash"));
    assert.ok(verTxt.includes("08/12/2026 15:30 -03"));

    const andonBanner = findByAttr(treeComDados, "data-andon-banner");
    assert.ok(collectText(andonBanner).includes("08/12/2026 16:00 -03"), "Data do Andon deve ser formatada em America/Sao_Paulo");

    const metaDatas = findByAttr(treeComDados, "data-painel-meta-datas");
    assert.ok(metaDatas, "Metadados de data do painel (incluindo runner.promovido_em) devem ser renderizados");
    assert.ok(collectText(metaDatas).includes("08/12/2026 16:00 -03"), "runner.promovido_em epoch deve virar data/hora -03");

    // 3. Estado VAZIO: sem retros e verificador com 0 amostras
    const painelVazio = {
      schema_version: 1,
      empresa: "orgfy",
      gerado_em: "2026-12-08T19:00:00Z",
      scorecard: { janelas: {}, motivo: "sem_dados" },
      fluxo: painelComDados.fluxo,
      andons: { ativo: false, total_ativos: 0, ativos: [], motivo: "nenhum_andon_ativo" },
      verificador: {
        dias: 30,
        total_avaliados: 0,
        total_comparados: 0,
        concordancias: 0,
        divergencias: 0,
        concordancia_pct: null,
        ultimos_pareceres: [],
        motivo: "sem_pareceres_verificador",
      },
    };
    const treeVazio = orgfyMod.renderFactoryOverviewPanel(baseProps(painelVazio));
    const retrosVazio = findByAttr(treeVazio, "data-painel-retros-empty");
    assert.ok(retrosVazio, "Quando retros não existir, deve exibir estado vazio explícito");
    const verVazio = findByAttr(treeVazio, "data-verificador-empty");
    assert.ok(verVazio, "Quando verificador tiver 0 amostras, deve exibir estado vazio explícito");
    assert.ok(collectText(verVazio).includes("0 amostras ainda"), "Estado vazio do verificador deve exibir '0 amostras ainda'");

    const bundle = fs.readFileSync(path.join(process.cwd(), "plugin.js"), "utf8");
    for (const marker of [
      "data-painel-retros-card",
      "Retros da semana",
      "0 amostras ainda",
      "America/Sao_Paulo",
    ]) {
      assert.ok(bundle.includes(marker), `plugin.js deve conter marcador T84: ${marker}`);
    }
  });

  test("T87: formatarDuracaoMinutos, cartão Adesão ao GATE (7d/30d, 4 classes, alerta e violações) e Fluxo com pr_fila_ci/fila_ci_inicio (com e sem dados)", async () => {
    const orgfyMod = await import("./plugin.js");
    assert.equal(typeof orgfyMod.formatarDuracaoMinutos, "function", "formatarDuracaoMinutos deve ser exportado");

    // 1. Helper de duração em minutos (reutilizado no cartão Fluxo)
    assert.equal(orgfyMod.formatarDuracaoMinutos(12.5), "12.5m");
    assert.equal(orgfyMod.formatarDuracaoMinutos(null, 90), "1.5m");
    assert.equal(orgfyMod.formatarDuracaoMinutos(0), "0.0m");
    assert.equal(orgfyMod.formatarDuracaoMinutos(null, null), "—");
    assert.equal(orgfyMod.formatarDuracaoMinutos(-5), "—");

    const miniH = (tag, props, ...children) => ({ tag, props: props || {}, children: children.flat(Infinity) });
    const collectText = (node) => {
      if (node == null || typeof node === "boolean") return "";
      if (typeof node === "string" || typeof node === "number") return String(node);
      if (Array.isArray(node)) return node.map(collectText).join(" ");
      if (typeof node === "object" && Array.isArray(node.children)) return node.children.map(collectText).join(" ");
      return "";
    };
    const findByAttr = (node, attr, expectedVal) => {
      if (!node || typeof node !== "object") return null;
      if (Array.isArray(node)) {
        for (const item of node) {
          const hit = findByAttr(item, attr, expectedVal);
          if (hit) return hit;
        }
        return null;
      }
      if (node.props && attr in node.props && (expectedVal === undefined || String(node.props[attr]) === String(expectedVal))) {
        return node;
      }
      if (Array.isArray(node.children)) return findByAttr(node.children, attr, expectedVal);
      return null;
    };
    const findAllByAttr = (node, attr, acc = []) => {
      if (!node || typeof node !== "object") return acc;
      if (Array.isArray(node)) {
        for (const item of node) findAllByAttr(item, attr, acc);
        return acc;
      }
      if (node.props && attr in node.props) acc.push(node);
      if (Array.isArray(node.children)) findAllByAttr(node.children, attr, acc);
      return acc;
    };

    const baseProps = (painel) => ({
      h: miniH,
      tenant: "orgfy",
      status: { ...orgfyMod.buildEmptyFactoryStatus("orgfy"), painel, painelAusenteMotivo: painel ? null : orgfyMod.PAINEL_AUSENTE_MOTIVO },
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });

    // 2. Estado COM DADOS: Adesão ao GATE (7d e 30d com merge_sem_gate > 0) + Fluxo com pr_fila_ci e fila_ci_inicio
    const painelComDados = {
      schema_version: 1,
      empresa: "orgfy",
      gerado_em: "2026-12-08T19:00:00Z",
      scorecard: { janelas: { "7": { dias: 7, agentes: [] } }, motivo: null },
      fluxo: {
        despacho_pr: { amostras: 4, mediana_s: 360, mediana_min: 6, p90_s: 600, p90_min: 10, motivo: null },
        pr_ci: { amostras: 4, mediana_s: 540, mediana_min: 9, p90_s: 900, p90_min: 15, motivo: null },
        pr_fila_ci: { amostras: 3, mediana_s: 210, mediana_min: 3.5, p90_s: 360, p90_min: 6, motivo: null },
        fila_ci_inicio: { amostras: 3, mediana_s: 150, mediana_min: 2.5, p90_s: 270, p90_min: 4.5, motivo: null },
        ci_verde_gate: { amostras: 4, mediana_s: 240, mediana_min: 4, p90_s: 420, p90_min: 7, motivo: null },
        gate_merge: { amostras: 4, mediana_s: 120, mediana_min: 2, p90_s: 180, p90_min: 3, motivo: null },
        meta_ci_verde_gate_min: 10,
        ci_verde_gate_dentro_meta: true,
        motivo: null,
      },
      adesao_gate: {
        janelas: {
          "7": {
            dias: 7,
            total_prs: 5,
            total_mergeados: 4,
            contagens: { gate_l01: 2, merge_host_manutencao: 1, merge_sem_gate: 1, aberto: 1 },
            percentuais: { gate_l01: 40, merge_host_manutencao: 20, merge_sem_gate: 20, aberto: 20 },
            adesao_l01_pct: 50,
            violacoes: [
              {
                pr_id: "pr-violacao-1111",
                card_id: "card-8888",
                executor: "OrgFy Otto",
                sha: "deadbeef1234567890abcdef",
              },
            ],
            motivo: null,
          },
          "30": {
            dias: 30,
            total_prs: 10,
            total_mergeados: 8,
            contagens: { gate_l01: 5, merge_host_manutencao: 1, merge_sem_gate: 2, aberto: 2 },
            percentuais: { gate_l01: 50, merge_host_manutencao: 10, merge_sem_gate: 20, aberto: 20 },
            adesao_l01_pct: 62.5,
            violacoes: [
              {
                pr_id: "pr-violacao-1111",
                card_id: "card-8888",
                executor: "OrgFy Otto",
                sha: "deadbeef1234567890abcdef",
              },
              {
                pr_id: "pr-violacao-2222",
                card_id: "card-9999",
                executor: "OrgFy Val",
                sha: "cafebabe0987654321fedcba",
              },
            ],
            motivo: null,
          },
        },
        motivo: null,
      },
      andons: { ativo: false, total_ativos: 0, ativos: [], motivo: "nenhum_andon_ativo" },
      verificador: { dias: 30, total_avaliados: 0, total_comparados: 0, concordancias: 0, divergencias: 0, concordancia_pct: null, ultimos_pareceres: [], motivo: null },
    };

    const treeOk = orgfyMod.renderFactoryOverviewPanel(baseProps(painelComDados));

    // Cartão Adesão ao GATE
    const adesaoCard = findByAttr(treeOk, "data-painel-adesao-gate-card");
    assert.ok(adesaoCard, "Cartão Adesão ao GATE deve ser renderizado");
    const adesaoTxt = collectText(adesaoCard);
    assert.ok(adesaoTxt.includes("Adesão ao GATE"));
    assert.ok(findByAttr(adesaoCard, "data-adesao-gate-janela", "7"), "Deve renderizar janela 7d");
    assert.ok(findByAttr(adesaoCard, "data-adesao-gate-janela", "30"), "Deve renderizar janela 30d");
    for (const classe of ["gate_l01", "merge_host_manutencao", "merge_sem_gate", "aberto"]) {
      assert.ok(findByAttr(adesaoCard, "data-adesao-classe", classe), `Deve renderizar classe ${classe}`);
    }
    assert.ok(adesaoTxt.includes("40.0% (2)") && adesaoTxt.includes("50.0% (5)"), "Deve exibir % e contagem de gate_l01");
    assert.ok(adesaoTxt.includes("20.0% (1)") && adesaoTxt.includes("20.0% (2)"), "Deve exibir % e contagem de merge_sem_gate");
    assert.ok(findByAttr(adesaoCard, "data-adesao-gate-alerta", "true"), "merge_sem_gate > 0 deve ativar destaque de alerta");
    const violacoesEl = findByAttr(adesaoCard, "data-adesao-gate-violacoes");
    assert.ok(violacoesEl, "Deve listar PRs com merge_sem_gate");
    const violacaoRows = findAllByAttr(violacoesEl, "data-adesao-violacao-row");
    assert.equal(violacaoRows.length, 2, "Lista de violações deve deduplicar PR presente em 7d e 30d");
    const violTxt = collectText(violacoesEl);
    assert.ok(violTxt.includes("pr-violacao-1111") && violTxt.includes("card-8888") && violTxt.includes("OrgFy Otto") && violTxt.includes("deadbeef"));
    assert.ok(violTxt.includes("pr-violacao-2222") && violTxt.includes("card-9999") && violTxt.includes("OrgFy Val") && violTxt.includes("cafebabe"));

    // Cartão Fluxo: pr_ci total + pr_fila_ci + fila_ci_inicio
    const fluxoCard = findByAttr(treeOk, "data-painel-fluxo-card");
    assert.ok(fluxoCard, "Cartão Fluxo deve ser renderizado");
    const fasePrCi = findByAttr(fluxoCard, "data-fluxo-fase", "pr_ci");
    const fasePrFila = findByAttr(fluxoCard, "data-fluxo-fase", "pr_fila_ci");
    const faseFilaInicio = findByAttr(fluxoCard, "data-fluxo-fase", "fila_ci_inicio");
    assert.ok(fasePrCi, "Fase pr_ci (total) deve continuar presente");
    assert.ok(fasePrFila, "Fase pr_fila_ci deve ser renderizada");
    assert.ok(faseFilaInicio, "Fase fila_ci_inicio deve ser renderizada");
    const prCiTxt = collectText(fasePrCi);
    assert.ok(prCiTxt.includes("PR→CI (total)") && prCiTxt.includes("9.0m") && prCiTxt.includes("15.0m") && prCiTxt.includes("n=4"));
    const prFilaTxt = collectText(fasePrFila);
    assert.ok(prFilaTxt.includes("PR→Fila CI") && prFilaTxt.includes("3.5m") && prFilaTxt.includes("6.0m") && prFilaTxt.includes("n=3"));
    const filaInicioTxt = collectText(faseFilaInicio);
    assert.ok(filaInicioTxt.includes("Fila→CI início") && filaInicioTxt.includes("2.5m") && filaInicioTxt.includes("4.5m") && filaInicioTxt.includes("n=3"));

    // 3. Estado SEM DADOS: painel sem adesao_gate e painel ausente
    const painelSemAdesao = { ...painelComDados, adesao_gate: undefined };
    const treeSemAdesao = orgfyMod.renderFactoryOverviewPanel(baseProps(painelSemAdesao));
    assert.ok(findByAttr(treeSemAdesao, "data-adesao-gate-empty", "true"), "Quando adesao_gate não existir, deve exibir estado vazio explícito");
    assert.equal(findByAttr(treeSemAdesao, "data-adesao-gate-alerta", "true"), null, "Sem dados não deve exibir alerta");

    const treeSemPainel = orgfyMod.renderFactoryOverviewPanel(baseProps(null));
    assert.ok(findByAttr(treeSemPainel, "data-adesao-gate-empty", "true"), "Sem painel, Adesão ao GATE deve exibir estado vazio explícito");
    assert.ok(findByAttr(treeSemPainel, "data-fluxo-empty", "true"), "Sem painel, Fluxo deve exibir estado vazio explícito");

    // 4. Marcadores no bundle plugin.js
    const bundle = fs.readFileSync(path.join(process.cwd(), "plugin.js"), "utf8");
    for (const marker of [
      "data-painel-adesao-gate-card",
      "Adesão ao GATE",
      "PR→Fila CI",
      "Fila→CI início",
      "PR→CI (total)",
    ]) {
      assert.ok(bundle.includes(marker), `plugin.js deve conter marcador T87: ${marker}`);
    }
  });

  test("T152: fila de espera em conflito, wake idempotente no vencimento/liberação (sem assinar como Fundador) e WRITE_SET_TOO_BROAD", async () => {
    const orgfyMod = await import("./plugin.js");
    assert.equal(typeof orgfyMod.acquireCheckoutLock, "function");
    assert.equal(typeof orgfyMod.releaseCheckoutLock, "function");
    assert.equal(typeof orgfyMod.listActiveLocks, "function");
    assert.equal(typeof orgfyMod.findBroadWriteSetPaths, "function");
    assert.equal(typeof orgfyMod.resetGovernanceMemoryStateForTests, "function");

    const makeLockCtx = () => {
      const files = new Map();
      const wakes = [];
      const founderMessages = [];
      const ctx = {
        relay: {
          snapshot: () => ({
            status: "ready",
            session: {
              messages: {
                send: (...args) => {
                  founderMessages.push({ kind: "send", args });
                  return "unexpected";
                },
                reply: (...args) => {
                  founderMessages.push({ kind: "reply", args });
                  return "unexpected";
                },
              },
            },
          }),
        },
        agents: {
          snapshot: () => ({
            agents: [
              { key: "local:orgfy-otto", name: "OrgFy Otto", pubkey: "1".repeat(64) },
              { key: "local:orgfy-val", name: "OrgFy Val", pubkey: "2".repeat(64) },
              { key: "local:orgfy-atlas", name: "OrgFy Atlas", pubkey: "3".repeat(64) },
            ],
            running: [],
          }),
          sessionState: () => "idle",
          wake: async (agentKey, payload) => {
            wakes.push({ agentKey, payload });
          },
        },
        host: {
          readFile: async (p) => {
            if (files.has(p)) return new TextEncoder().encode(files.get(p));
            throw new Error("ENOENT");
          },
          writeFile: async (p, content) => {
            files.set(p, String(content));
          },
        },
      };
      return { ctx, files, wakes, founderMessages };
    };

    const chanId = "e445491d-2fb3-4ebd-8e2e-f6813c33fb03";
    const issueA = "a152000000000000000000000000000000000000000000000000000000000001";
    const issueB = "a152000000000000000000000000000000000000000000000000000000000002";
    const issueC = "a152000000000000000000000000000000000000000000000000000000000003";
    // 2026-12-08T19:00:00Z = 16:00 em America/Sao_Paulo (-03)
    const t0 = Date.UTC(2026, 11, 8, 19, 0, 0);

    // 1. Recusa de exclusive_paths amplos (WRITE_SET_TOO_BROAD) e aceitação de subpastas/arquivos específicos
    orgfyMod.resetGovernanceMemoryStateForTests();
    const hBroad = makeLockCtx();
    for (const broad of ["testes", "testes/", "testes/**", "ferramentas", "docs", "specs", "cards", "src", ".", "*", "**", "./**"]) {
      const r = await orgfyMod.acquireCheckoutLock(hBroad.ctx, issueA, "OrgFy Otto", 30, t0, {
        exclusivePaths: [broad],
      });
      assert.equal(r.ok, false, `path amplo '${broad}' deve ser recusado`);
      assert.equal(r.code, "WRITE_SET_TOO_BROAD", `código para '${broad}' deve ser WRITE_SET_TOO_BROAD`);
      assert.match(r.message, /arquivos específicos ou subpasta/i);
    }
    for (const okPath of ["testes/esteira-0002/test_x.py", "ferramentas/esteira/", "src/services/governance-engine.ts", "README.md", "package.json", "Makefile"]) {
      assert.deepEqual(orgfyMod.findBroadWriteSetPaths([okPath]), [], `path válido '${okPath}' deve ser aceito`);
    }

    // 2. Espera registrada em WRITE_SET_CONFLICT e LOCK_CONFLICT + vencimento por TTL notifica uma única vez (idempotente)
    orgfyMod.resetGovernanceMemoryStateForTests();
    const hTtl = makeLockCtx();
    const acqA = await orgfyMod.acquireCheckoutLock(hTtl.ctx, issueA, "OrgFy Otto", 30, t0, {
      exclusivePaths: ["src/services/governance-engine.ts"],
    });
    assert.equal(acqA.ok, true);

    const confWs = await orgfyMod.acquireCheckoutLock(hTtl.ctx, issueB, "OrgFy Val", 30, t0 + 1000, {
      exclusivePaths: ["src/services/governance-engine.ts"],
      channelId: chanId,
      threadRoot: issueB,
    });
    assert.equal(confWs.ok, false);
    assert.equal(confWs.code, "WRITE_SET_CONFLICT");
    assert.equal(confWs.waitRegistered, true);

    const confLock = await orgfyMod.acquireCheckoutLock(hTtl.ctx, issueA, "OrgFy Atlas", 30, t0 + 2000, {
      channelId: chanId,
      threadRoot: issueC,
    });
    assert.equal(confLock.ok, false);
    assert.equal(confLock.code, "LOCK_CONFLICT");
    assert.equal(confLock.waitRegistered, true);

    // Verifica persistência da fila waiters em disco
    const persistedRaw = Array.from(hTtl.files.values())[0];
    assert.ok(persistedRaw, "orgfy-locks.json deve ser persistido em disco");
    const persistedObj = JSON.parse(persistedRaw);
    assert.equal(persistedObj[issueA].waiters.length, 2, "2 esperas devem estar persistidas no lock");
    assert.equal(persistedObj[issueA].waiters[0].agentKey, "OrgFy Val");
    assert.deepEqual(persistedObj[issueA].waiters[0].paths, ["src/services/governance-engine.ts"]);
    assert.equal(persistedObj[issueA].waiters[0].desde, t0 + 1000);

    // Renovar lock preserva waiters
    const renewA = await orgfyMod.acquireCheckoutLock(hTtl.ctx, issueA, "OrgFy Otto", 30, t0 + 5000, {
      exclusivePaths: ["src/services/governance-engine.ts"],
    });
    assert.equal(renewA.ok, true);
    assert.equal(renewA.code, "RENEWED");
    assert.equal(renewA.lock.waiters.length, 2, "renovação deve preservar a fila de espera");

    // Vencimento por TTL (t0 + 35min = 16:35 -03) acorda os 2 waiters uma única vez
    const tExpired = t0 + 35 * 60 * 1000;
    const activeAfterExp = await orgfyMod.listActiveLocks(hTtl.ctx, tExpired);
    assert.equal(activeAfterExp.length, 0);
    assert.equal(hTtl.wakes.length, 2, "vencimento deve acordar exatamente os 2 agentes em espera");
    assert.equal(hTtl.founderMessages.length, 0, "NUNCA deve chamar session.messages.send/reply (evita assinar como Fundador)");

    const wakeVal = hTtl.wakes.find((w) => w.agentKey === "local:orgfy-val");
    assert.ok(wakeVal, "OrgFy Val deve ser acordado via ctx.agents.wake");
    assert.equal(wakeVal.payload.channel, chanId);
    assert.equal(wakeVal.payload.root, issueB);
    assert.equal(
      wakeVal.payload.text,
      "@OrgFy Val lock de `src/services/governance-engine.ts` liberado (vencido às 16:35); pode adquirir e seguir"
    );

    // Idempotência: chamar listActiveLocks de novo (e até recarregar o mesmo snapshot expirado do disco) NÃO notifica novamente
    const lockFileKey = Array.from(hTtl.files.keys())[0];
    hTtl.files.set(lockFileKey, persistedRaw);
    await orgfyMod.listActiveLocks(hTtl.ctx, tExpired + 60_000);
    assert.equal(hTtl.wakes.length, 2, "notificação deve ser idempotente por (lock, espera)");

    // 3. Liberação explícita acorda quem espera com "(solto às HH:MM)"
    orgfyMod.resetGovernanceMemoryStateForTests();
    const hRel = makeLockCtx();
    await orgfyMod.acquireCheckoutLock(hRel.ctx, issueA, "OrgFy Otto", 30, t0, {
      exclusivePaths: ["ferramentas/esteira/lock_helper.py"],
    });
    await orgfyMod.acquireCheckoutLock(hRel.ctx, issueB, "OrgFy Val", 30, t0 + 1000, {
      exclusivePaths: ["ferramentas/esteira/lock_helper.py"],
      channelId: chanId,
      threadRoot: issueB,
    });
    const relRes = await orgfyMod.releaseCheckoutLock(hRel.ctx, issueA, "OrgFy Otto", false, {
      reason: "solto",
      nowMs: t0 + 10 * 60 * 1000,
    });
    assert.equal(relRes.ok, true);
    assert.equal(relRes.code, "RELEASED");
    assert.equal(relRes.notifiedWaiters.length, 1);
    assert.equal(hRel.wakes.length, 1);
    assert.equal(hRel.founderMessages.length, 0);
    assert.equal(
      hRel.wakes[0].payload.text,
      "@OrgFy Val lock de `ferramentas/esteira/lock_helper.py` liberado (solto às 16:10); pode adquirir e seguir"
    );

    // 4. Vencimento por heartbeat parado / órfão (reconcileAgentPresenceAndLocks) acorda quem espera com "(vencido às HH:MM)"
    orgfyMod.resetGovernanceMemoryStateForTests();
    const hOrphan = makeLockCtx();
    await orgfyMod.acquireCheckoutLock(hOrphan.ctx, issueA, "OrgFy Otto", 30, t0, {
      exclusivePaths: ["src/services/presence-dispatcher.ts"],
    });
    await orgfyMod.acquireCheckoutLock(hOrphan.ctx, issueB, "OrgFy Val", 30, t0 + 1000, {
      exclusivePaths: ["src/services/presence-dispatcher.ts"],
      channelId: chanId,
      threadRoot: issueB,
    });
    const recon = await orgfyMod.reconcileAgentPresenceAndLocks(hOrphan.ctx, {
      nowMs: t0 + 5 * 60 * 1000,
      orphanGraceMs: 3 * 60 * 1000,
    });
    assert.equal(recon.orphanedReleased.length, 1);
    assert.equal(hOrphan.wakes.length, 1);
    assert.equal(hOrphan.founderMessages.length, 0);
    assert.equal(
      hOrphan.wakes[0].payload.text,
      "@OrgFy Val lock de `src/services/presence-dispatcher.ts` liberado (vencido às 16:05); pode adquirir e seguir"
    );
  });

  // SPECSFY: CODEDEN-X1 — painel ligado ao backend que JÁ existe
  test("T160: CODEDEN-X1 — spot-checks reais, digest com autoRebasesTotal, Refazer desabilitado e rodapé dinâmico", async () => {
    // ── REQUISITO ESTÁTICO ──
    // "0 para checar" nunca deve aparecer hardcoded no fonte; a contagem é calculada de status.spotChecks
    const panelSrc = fs.readFileSync(path.resolve(__dirname, "src", "factory", "FactoryOverviewPanel.tsx"), "utf8");
    assert.ok(!panelSrc.includes('"0 para checar"'), 'FactoryOverviewPanel.tsx não deve conter "0 para checar" hardcoded (CODEDEN-X1)');

    const orgfyMod = await import("./plugin.js");

    // ── HELPERS ──
    const miniH = (tag, props, ...children) => ({ tag, props: props || {}, children: children.flat(Infinity) });
    const collectText = (node) => {
      if (node == null || typeof node === "boolean") return "";
      if (typeof node === "string" || typeof node === "number") return String(node);
      if (Array.isArray(node)) return node.map(collectText).join(" ");
      if (typeof node === "object" && Array.isArray(node.children)) return node.children.map(collectText).join(" ");
      return "";
    };
    const findByAttr = (node, attr) => {
      if (!node || typeof node !== "object") return null;
      if (Array.isArray(node)) {
        for (const item of node) { const hit = findByAttr(item, attr); if (hit) return hit; }
        return null;
      }
      if (node.props && attr in node.props) return node;
      if (Array.isArray(node.children)) return findByAttr(node.children, attr);
      return null;
    };
    const findAllByAttr = (node, attr) => {
      const results = [];
      const walk = (n) => {
        if (!n || typeof n !== "object") return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (n.props && attr in n.props) results.push(n);
        if (Array.isArray(n.children)) n.children.forEach(walk);
      };
      walk(node);
      return results;
    };

    // ── FIXTURE BASE ──
    const baseStatus = orgfyMod.buildEmptyFactoryStatus("orgfy");

    // ── TESTE 1: 2 spot-checks pending_iris mostram "2 para checar" ──
    const statusComSpotChecks = {
      ...baseStatus,
      spotChecks: {
        tenant: "orgfy",
        auditor: "OrgFy Iris",
        percent: 10,
        items: [
          { id: "sc-aaa1", pr_id: "pr-aaaabbbb1111", issue_id: "iss-1", sha: "abc001", status: "pending_iris", score: null, verdict: null },
          { id: "sc-aaa2", pr_id: "pr-aaaabbbb2222", issue_id: "iss-2", sha: "abc002", status: "pending_iris", score: null, verdict: null },
          { id: "sc-aaa3", pr_id: "pr-aaaabbbb3333", issue_id: "iss-3", sha: "abc003", status: "evaluated", score: 8, verdict: "looks_good" },
        ],
      },
    };
    const treeSpotChecks = orgfyMod.renderFactoryOverviewPanel({
      h: miniH,
      tenant: "orgfy",
      status: statusComSpotChecks,
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });
    const scNode = findByAttr(treeSpotChecks, "data-codeden-spot-checks");
    assert.ok(scNode, "Acordeão spot-checks deve ser renderizado (CODEDEN-X1)");
    const scTxt = collectText(scNode);
    assert.ok(scTxt.includes("2 para checar"), `Spot-checks pendentes devem mostrar "2 para checar", got: ${scTxt.slice(0, 200)}`);
    assert.ok(!scTxt.includes("0 para checar"), 'Spot-checks não deve mostrar "0 para checar" hardcoded (CODEDEN-X1)');
    // os 2 pending_iris devem aparecer listados
    assert.ok(scTxt.includes("pr-aaaa"), "IDs dos PRs pendentes devem aparecer na lista (CODEDEN-X1)");

    // ── TESTE 2: digest com autoRebasesTotal=3 aparece no painel ──
    const statusComDigest = {
      ...baseStatus,
      lastDigest: {
        schema_version: "1.0.0",
        tenant: "orgfy",
        date: "2026-12-10",
        mergesToday: 5,
        merges7d: 10,
        failuresToday: 1,
        revertsToday: 0,
        autoRebasesTotal: 3,
        spotChecks: { auditor: "OrgFy Iris", total: 2, pendingIris: 0, evaluated: 2, avgScore: 8.5, problemsFound: 0 },
        lessons: { totalActive: 2, newToday: 0, highlights: [] },
        escalations: { l1Bento: 0, l2Conselho: 0, l3Iris: 0 },
        waitingOnFounder: 0,
      },
    };
    const treeDigest = orgfyMod.renderFactoryOverviewPanel({
      h: miniH,
      tenant: "orgfy",
      status: statusComDigest,
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });
    const digNode = findByAttr(treeDigest, "data-codeden-digest");
    assert.ok(digNode, "Acordeão digest deve ser renderizado (CODEDEN-X1)");
    const digTxt = collectText(digNode);
    assert.ok(digTxt.includes("3 auto-rebases"), `Digest deve exibir autoRebasesTotal=3, got: ${digTxt.slice(0, 300)}`);
    assert.ok(digTxt.includes("5 integrados"), `Digest deve exibir mergesToday=5, got: ${digTxt.slice(0, 300)}`);

    // ── TESTE 3: botão "Refazer" desabilitado com tooltip "em breve (X6)" ──
    const statusComFalha = {
      ...baseStatus,
      inProgress: [
        { id: "wip-fail-001", title: "Card com falha de merge", stage: "failed", updatedAt: Date.now() / 1000 - 3600 },
      ],
    };
    const treeFalha = orgfyMod.renderFactoryOverviewPanel({
      h: miniH,
      tenant: "orgfy",
      status: statusComFalha,
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });
    // Encontrar todos os botões "Refazer"
    const allButtons = findAllByAttr(treeFalha, "data-variant");
    const refazerButtons = allButtons.filter((b) => b.children && collectText(b).includes("Refazer"));
    assert.ok(refazerButtons.length > 0, "Deve haver pelo menos um botão Refazer quando há card com falha (CODEDEN-X1)");
    for (const btn of refazerButtons) {
      assert.strictEqual(btn.props.disabled, true, 'Botão "Refazer" deve estar disabled=true (CODEDEN-X1)');
      assert.ok(
        (btn.props.title || "").includes("em breve") && (btn.props.title || "").includes("X6"),
        `Botão "Refazer" deve ter title contendo "em breve" e "X6", got: ${btn.props.title}`
      );
    }

    // ── TESTE 4: rodapé lê papeis do manifesto ou mostra "sem dado" ──
    // Com orgfyVision.papeis populado
    const statusComPapeis = {
      ...baseStatus,
      orgfyVision: {
        papeis: { coo: "OrgFy Bento", revisor_codigo: "OrgFy Teo" },
        invariantes: ["ferramentas/esteira/"],
      },
    };
    const treePapeis = orgfyMod.renderFactoryOverviewPanel({
      h: miniH,
      tenant: "orgfy",
      status: statusComPapeis,
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });
    const footerTxtComPapeis = collectText(treePapeis);
    assert.ok(!footerTxtComPapeis.includes("@HeltonFraga01"), 'Rodapé não deve hardcodar "@HeltonFraga01" (CODEDEN-X1)');
    assert.ok(footerTxtComPapeis.includes("OrgFy Bento") || footerTxtComPapeis.includes("OrgFy Teo"), "Rodapé deve exibir papeis do manifesto (CODEDEN-X1)");

    // Com orgfyVision ausente → "sem dado"
    const treeSemdado = orgfyMod.renderFactoryOverviewPanel({
      h: miniH,
      tenant: "orgfy",
      status: { ...baseStatus, orgfyVision: null },
      loading: false,
      confirmKill: false,
      setConfirmKill: () => {},
      activeHelpKey: null,
      onToggleHelp: () => {},
      onSelectItem: () => {},
      onRefresh: () => {},
      onOpenBoard: () => {},
      onOpenSettings: () => {},
      onOpenVision: () => {},
      onToggleDrain: () => {},
      onToggleKillSwitch: () => {},
      scorecardView: "builders",
      setScorecardView: () => {},
      scorecardDays: 7,
      setScorecardDays: () => {},
    });
    const footerTxtSemDado = collectText(treeSemdado);
    assert.ok(!footerTxtSemDado.includes("@HeltonFraga01"), 'Rodapé sem manifesto não deve hardcodar "@HeltonFraga01" (CODEDEN-X1)');
    assert.ok(footerTxtSemDado.includes("sem dado"), 'Rodapé sem manifesto deve mostrar "sem dado" (CODEDEN-X1)');

    // ── VERIFICAÇÃO NO BUNDLE COMPILADO ──
    const bundle = fs.readFileSync(path.join(process.cwd(), "plugin.js"), "utf8");
    assert.ok(!bundle.includes('"0 para checar"'), 'plugin.js compilado não deve conter "0 para checar" hardcoded (CODEDEN-X1)');
    assert.ok(bundle.includes("data-codeden-spot-checks"), "plugin.js deve conter marcador data-codeden-spot-checks (CODEDEN-X1)");
    assert.ok(bundle.includes("data-codeden-digest"), "plugin.js deve conter marcador data-codeden-digest (CODEDEN-X1)");
    assert.ok(bundle.includes("em breve (X6)"), 'plugin.js deve conter tooltip "em breve (X6)" no Refazer (CODEDEN-X1)');
    assert.ok(bundle.includes("autoRebasesTotal"), "plugin.js deve referenciar autoRebasesTotal (CODEDEN-X1)");

    console.log("[CODEDEN-X1 OK] Spot-checks reais, digest com autoRebasesTotal, Refazer desabilitado, rodapé dinâmico.");
  });
}
