// SPECSFY: AUTORIDADE-ITEM-17
// Teste hermético do Item 17: tools do plugin que publicam no Buzz (orgfy_gate, orgfy_despachar, orgfy_porteiro_sync)
// assinam exclusivamente com o BuzzClient do agente chamador (client.publish -> pubkey === client.pubkey)
// e recusam fail-closed com mensagem acionável quando o client está ausente.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginUrl = pathToFileURL(path.resolve(__dirname, "plugin.js")).href;
const orgfyMod = await import(pluginUrl);

function makeClientTestHarness(spawnImpl) {
  const tools = new Map();
  const spawned = [];
  const artifacts = new Map();
  const fakeKpis = JSON.stringify({
    schema_version: "1.0.0",
    gerado_em: new Date().toISOString(),
    janela_dias: 30,
    fluxo: { vazao_total_feito: 10, fila_revisao_atual: 0 },
    qualidade: { fpy_real_pct: 100 },
    economia: { status_orcamento: "OK", uso_teto_diario_pct: 10 },
    higiene: { wip_total_ativo: 0, orphan_wip_count: 0, estagnados_nivel_3: 0 },
    alertas_ativos: [],
  });

  const ctx = {
    react: { createElement: () => null },
    pages: { register: () => {} },
    settingsCards: { register: () => {} },
    panels: { register: () => {} },
    navigation: { open: async () => ({ status: "opened" }) },
    notifications: { notify: async () => {} },
    artifactStorage: {
      get: async (k) => artifacts.get(k) ?? null,
      set: async (k, v) => artifacts.set(k, v),
    },
    agents: {
      addInstructions: () => {},
      addTool: (t) => tools.set(t.name, t),
      registerHook: () => {},
      snapshot: () => ({ agents: [], running: [] }),
    },
    host: {
      readFile: async (p) => {
        if (String(p).endsWith("kpis-esteira.json")) {
          return new TextEncoder().encode(fakeKpis);
        }
        throw new Error("ENOENT");
      },
      writeFile: async (p, c) => artifacts.set(`fs:${p}`, c),
      serveMcp: async () => ({ url: "mcp://test-item17", close: () => {} }),
      spawn: async (program, opts = {}) => {
        spawned.push({ program, args: opts.args || [], cwd: opts.cwd });
        const out = spawnImpl({ program, args: opts.args || [], cwd: opts.cwd });
        if (out.stdout && typeof opts.onStdout === "function") opts.onStdout(out.stdout);
        if (out.stderr && typeof opts.onStderr === "function") opts.onStderr(out.stderr);
        return { exited: Promise.resolve(out.code ?? 0) };
      },
    },
  };

  orgfyMod.apply(ctx);
  return { tools, spawned };
}

function makeFakeClient(pubkey) {
  const published = [];
  return {
    pubkey,
    key: `local:agente-${pubkey.slice(0, 8)}`,
    published,
    async publish(template) {
      const event = {
        id: "ev" + pubkey.slice(2),
        pubkey,
        kind: template.kind,
        content: template.content,
        tags: template.tags,
        created_at: Math.floor(Date.now() / 1000),
      };
      published.push(event);
      return event;
    },
  };
}

test("Item 17: orgfy_gate publica via client.publish com pubkey === client.pubkey e sem chamar buzz do host", async () => {
  const prId = "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0";
  const sha = "1234567890abcdef1234567890abcdef12345678";
  const teoPk = "3a4b5c6d7e8f90123456789abcdef0123456789abcdef0123456789abcdef012";
  const fakeClient = makeFakeClient(teoPk);

  const { tools, spawned } = makeClientTestHarness(() => {
    const evento = {
      kind: 9,
      content: `GATE: aceito | OrgFy Teo | PR ${prId} | ${sha}`,
      tags: [
        ["h", "canal-esteira"],
        ["orgfy-gate", prId, sha, "aceito"],
      ],
    };
    return {
      code: 0,
      stdout: JSON.stringify({ evento, linha: evento.content, decisao: "aceito", pr_id: prId, sha }) + "\n",
      stderr: "",
    };
  });

  const gateTool = tools.get("orgfy_gate");
  assert.ok(gateTool, "orgfy_gate deve estar registrada");

  const raw = await gateTool.call(
    fakeClient,
    { channel: "canal-esteira" },
    { pr_id: prId, decisao: "aceito", revisor: "OrgFy Teo", empresa: "orgfy" }
  );
  const res = JSON.parse(raw);
  assert.equal(res.status, "ok", raw);
  assert.equal(res.signerPubkey, teoPk);
  assert.equal(res.publishedEvent.pubkey, fakeClient.pubkey);
  assert.equal(fakeClient.published.length, 1);
  assert.equal(fakeClient.published[0].pubkey, teoPk);
  assert.equal(fakeClient.published[0].kind, 9);
  assert.ok(fakeClient.published[0].content.includes(`GATE: aceito | OrgFy Teo | PR ${prId}`));

  // Verifica que o processo de host recebeu --emitir-evento-json e --assinante-pubkey (não publicou por fora)
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0].program, "orgfy-gate");
  assert.ok(spawned[0].args.includes("--emitir-evento-json"));
  assert.ok(spawned[0].args.includes("--assinante-pubkey"));
  assert.ok(spawned[0].args.includes(teoPk));
  assert.notEqual(spawned[0].program, "buzz");
});

test("Item 17: orgfy_gate, orgfy_despachar e orgfy_porteiro_sync sem client recusam fail-closed com mensagem acionável", async () => {
  const { tools, spawned } = makeClientTestHarness(() => {
    throw new Error("não deveria executar processo de host sem client");
  });

  const prId = "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0";
  const issueId = "b1c2d3e4f5061728394a5b6c7d8e9f0123456789abcdef0123456789abcdef01";

  const rGate = JSON.parse(
    await tools.get("orgfy_gate").call(undefined, {}, { pr_id: prId, decisao: "aceito", empresa: "orgfy" })
  );
  assert.equal(rGate.status, "error");
  assert.equal(rGate.code, "CLIENT_REQUIRED");
  assert.match(rGate.error, /no seu shell/i);

  const rDesp = JSON.parse(
    await tools.get("orgfy_despachar").call({}, {}, { issue_id: issueId, executor: "OrgFy Val", revisor: "OrgFy Teo" })
  );
  assert.equal(rDesp.status, "error");
  assert.equal(rDesp.code, "CLIENT_REQUIRED");
  assert.match(rDesp.error, /no seu shell/i);

  const rPort = JSON.parse(
    await tools.get("orgfy_porteiro_sync").call(null, {}, { empresa: "orgfy" })
  );
  assert.equal(rPort.status, "error");
  assert.equal(rPort.code, "CLIENT_REQUIRED");
  assert.match(rPort.error, /no seu shell/i);

  assert.equal(spawned.length, 0, "nenhum processo de host pode rodar quando client está ausente");
});

test("Item 17: orgfy_despachar e orgfy_porteiro_sync com client usam --dry-run no host e publicam via client.publish", async () => {
  const issueId = "c1d2e3f405162738495a6b7c8d9e0f123456789abcdef0123456789abcdef012";
  const bentoPk = "5c6d7e8f90123456789abcdef0123456789abcdef0123456789abcdef0123456";
  const fakeClient = makeFakeClient(bentoPk);

  const { tools, spawned } = makeClientTestHarness(() => {
    return { code: 0, stdout: "ok dry-run\n", stderr: "" };
  });

  const rDesp = JSON.parse(
    await tools.get("orgfy_despachar").call(
      fakeClient,
      { channel: "canal-esteira" },
      { issue_id: issueId, executor: "OrgFy Val", revisor: "OrgFy Teo", empresa: "orgfy" }
    )
  );
  assert.equal(rDesp.status, "ok", JSON.stringify(rDesp));
  assert.equal(rDesp.signerPubkey, bentoPk);
  assert.equal(rDesp.publishedEvent.pubkey, bentoPk);
  assert.equal(fakeClient.published.length, 1);
  assert.ok(spawned[0].args.includes("--dry-run"), "despachar via plugin deve rodar com --dry-run no host");

  const rPort = JSON.parse(
    await tools.get("orgfy_porteiro_sync").call(
      fakeClient,
      { channel: "canal-esteira" },
      { empresa: "orgfy" }
    )
  );
  assert.equal(rPort.status, "ok", JSON.stringify(rPort));
  assert.equal(rPort.signerPubkey, bentoPk);
  assert.ok(spawned[1].args.includes("--dry-run"), "porteiro_sync via plugin deve rodar com --dry-run no host");
});
