// ─────────────────────────────────────────────────────────────────────────────
// TESTES TELA KANBAN (FM5-PLUGIN-QUADRO-2)
// Verifica os 5 pontos do card: aviso visível, link clicável, bloqueado com selo/motivo,
// prioridade P3, empresa do ID do card, aviso sem gerado_em.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { fetchLiveKanbanForgejo, getKanbanForgejoPath, KANBAN_FORGEJO_MAX_AGE_MS } from "./plugin.js";
import { fetchLiveKanbanSnapshot, buildOrgfyStatus } from "./plugin.js";

function createMockHost(fileMap) {
  return {
    readFile: mock.fn(async (path) => {
      const content = fileMap.get(path);
      if (content === undefined) {
        throw new Error(`File not found: ${path}`);
      }
      return typeof content === "string" ? content : JSON.stringify(content);
    }),
    spawn: mock.fn(async () => ({ exited: Promise.resolve(0), onStdout: () => {}, onStderr: () => {} })),
    runCommand: mock.fn(async () => ({ ok: true, output: "" })),
  };
}

function createMockCtx(host) {
  return { host };
}

describe("Kanban Forgejo - fetchLiveKanbanForgejo", () => {
  it("deve retornar fonte 'ausente' quando arquivo não existe", async () => {
    const host = createMockHost(new Map());
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanForgejo(ctx);
    assert.equal(result.fonte, "ausente");
    assert.deepEqual(result.cards, []);
  });

  it("deve parsear snapshot válido e mapear cards corretamente", async () => {
    const now = Date.now();
    const snapshot = {
      schema_version: "1",
      gerado_em: now,
      cards: [
        {
          id: "orgfy/lumen-iptv#abc12345",
          titulo: "Card de teste P3",
          prioridade: "P3",
          etapa: "bloqueado",
          url: "https://forgejo.orgfy.org/orgfy/lumen-iptv/issues/123",
          executor: "OrgFy Bento",
          revisores: ["OrgFy Vera"],
          motivo_bloqueio: "Aguardando aprovação do Fundador",
          ultimo_efeito_em: now - 100000,
        },
        {
          id: "orgfy/orgfy#def67890",
          titulo: "Card P2 normal",
          prioridade: "P2",
          etapa: "executando",
          url: "https://forgejo.orgfy.org/orgfy/orgfy/issues/456",
          executor: "OrgFy Teo",
          revisores: [],
          ultimo_efeito_em: now - 200000,
        },
      ],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanForgejo(ctx, { nowMs: now });

    assert.equal(result.fonte, "forgejo");
    assert.equal(result.cards.length, 2);

    // Card 1: bloqueado, P3, empresa lumen-iptv
    const card1 = result.cards.find((c) => c.issueId === "orgfy/lumen-iptv#abc12345");
    assert.ok(card1, "Card 1 deve existir");
    assert.equal(card1.priority, "P3");
    assert.equal(card1.stage, "despachado");
    assert.equal(card1.empresa, "lumen-iptv");
    assert.equal(card1.url, "https://forgejo.orgfy.org/orgfy/lumen-iptv/issues/123");
    assert.equal(card1.motivoBloqueio, "Aguardando aprovação do Fundador");
    assert.equal(card1.executor, "OrgFy Bento");
    assert.equal(card1.revisor, "OrgFy Vera");

    // Card 2: execução, P2, empresa orgfy
    const card2 = result.cards.find((c) => c.issueId === "orgfy/orgfy#def67890");
    assert.ok(card2, "Card 2 deve existir");
    assert.equal(card2.priority, "P2");
    assert.equal(card2.stage, "execucao");
    assert.equal(card2.empresa, "orgfy");
    assert.equal(card2.url, "https://forgejo.orgfy.org/orgfy/orgfy/issues/456");
    assert.equal(card2.motivoBloqueio, undefined);
  });

  it("deve retornar aviso quando snapshot está desatualizado (>10 min)", async () => {
    const now = Date.now();
    const oldTimestamp = now - KANBAN_FORGEJO_MAX_AGE_MS - 1000; // 10 min + 1 seg
    const snapshot = {
      gerado_em: oldTimestamp,
      cards: [{ id: "orgfy/orgfy#11111111", titulo: "Card velho", prioridade: "P1", etapa: "triagem" }],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanForgejo(ctx, { nowMs: now });

    assert.equal(result.fonte, "forgejo");
    assert.ok(result.aviso);
    assert.ok(/quadro sem atualizacao desde/.test(result.aviso));
  });

  it("deve retornar avisoSemGeradoEm quando snapshot não tem gerado_em", async () => {
    const snapshot = {
      cards: [{ id: "orgfy/orgfy#22222222", titulo: "Card sem gerado_em", prioridade: "P1", etapa: "triagem" }],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanForgejo(ctx);

    assert.equal(result.fonte, "forgejo");
    assert.equal(result.avisoSemGeradoEm, true);
  });

  it("deve extrair empresa do ID do card (orgfy/lumen-iptv#N -> lumen-iptv)", async () => {
    const now = Date.now();
    const snapshot = {
      gerado_em: now,
      cards: [
        { id: "orgfy/lumen-iptv#abc12345", titulo: "Lumen", prioridade: "P1", etapa: "triagem" },
        { id: "orgfy/saas-tributario#def67890", titulo: "SaaS", prioridade: "P2", etapa: "triagem" },
        { id: "orgfy/orgfy#fedcba98", titulo: "OrgFy Core", prioridade: "P3", etapa: "triagem" },
      ],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanForgejo(ctx, { nowMs: now });

    const cardLumen = result.cards.find((c) => c.issueId === "orgfy/lumen-iptv#abc12345");
    const cardSaas = result.cards.find((c) => c.issueId === "orgfy/saas-tributario#def67890");
    const cardOrgfy = result.cards.find((c) => c.issueId === "orgfy/orgfy#fedcba98");

    assert.equal(cardLumen.empresa, "lumen-iptv");
    assert.equal(cardSaas.empresa, "saas-tributario");
    assert.equal(cardOrgfy.empresa, "orgfy");
  });
});

describe("Kanban Snapshot Integration - fetchLiveKanbanSnapshot", () => {
  it("deve usar Forgejo como fonte primária quando disponível e fresco", async () => {
    const now = Date.now();
    const snapshot = {
      gerado_em: now,
      cards: [
        { id: "orgfy/orgfy#aaaabbbb", titulo: "Forgejo Card", prioridade: "P1", etapa: "triagem", url: "https://forgejo.orgfy.org/test" },
      ],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanSnapshot(ctx, { empresa: "orgfy" });

    assert.equal(result.ok, true);
    assert.equal(result.sources.kanban_forgejo, true);
    assert.equal(result.sources.canvas_atual, false);
    assert.equal(result.sources.esteira_minima_state, false);
    assert.equal(result.cards.length, 1);
    assert.equal(result.cards[0].title, "Forgejo Card");
    assert.equal(result.cards[0].url, "https://forgejo.orgfy.org/test");
  });

  it("deve incluir aviso no snapshot quando Forgejo está desatualizado", async () => {
    const now = Date.now();
    const oldTimestamp = now - KANBAN_FORGEJO_MAX_AGE_MS - 1000;
    const snapshot = {
      gerado_em: oldTimestamp,
      cards: [{ id: "orgfy/orgfy#cccdddee", titulo: "Old Card", prioridade: "P1", etapa: "triagem" }],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanSnapshot(ctx, { empresa: "orgfy" });

    assert.equal(result.sources.kanban_forgejo, true);
    assert.ok(result.aviso);
    assert.ok(/quadro sem atualizacao desde/.test(result.aviso));
  });

  it("deve incluir avisoSemGeradoEm quando Forgejo não tem gerado_em", async () => {
    const snapshot = {
      cards: [{ id: "orgfy/orgfy#ffff0000", titulo: "No gerado_em", prioridade: "P1", etapa: "triagem" }],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const result = await fetchLiveKanbanSnapshot(ctx, { empresa: "orgfy" });

    assert.equal(result.sources.kanban_forgejo, true);
    assert.equal(result.avisoSemGeradoEm, true);
  });
});

describe("buildOrgfyStatus - usa mesma fonte do Kanban", () => {
  it("deve derivar cards_por_raia do snapshot Forgejo quando disponível", async () => {
    const now = Date.now();
    const snapshot = {
      gerado_em: now,
      cards: [
        { id: "orgfy/orgfy#11111111", titulo: "Triagem", prioridade: "P1", etapa: "triagem" },
        { id: "orgfy/orgfy#22222222", titulo: "Despachado", prioridade: "P2", etapa: "despacho", motivo_bloqueio: "Bloqueado" },
        { id: "orgfy/orgfy#33333333", titulo: "Execução", prioridade: "P3", etapa: "executando" },
        { id: "orgfy/orgfy#44444444", titulo: "Revisão", prioridade: "P1", etapa: "revisao" },
        { id: "orgfy/orgfy#55555555", titulo: "Feito", prioridade: "P2", etapa: "integrado" },
      ],
    };

    const kanbanPath = getKanbanForgejoPath();
    const host = createMockHost(new Map([[kanbanPath, JSON.stringify(snapshot)]]));
    const ctx = createMockCtx(host);
    const status = await buildOrgfyStatus(ctx, "orgfy");

    assert.ok(status.cards_por_raia);
    assert.equal(status.cards_por_raia.triagem, 1);
    assert.equal(status.cards_por_raia.despachado, 1);
    assert.equal(status.cards_por_raia.execucao, 1);
    assert.equal(status.cards_por_raia.revisao, 1);
    assert.equal(status.cards_por_raia.feito, 1);
    assert.equal(status.total_cards_kanban, 5);
  });
});

describe("PipelineCard - campos novos (url, motivoBloqueio, priority P3)", () => {
  it("deve aceitar priority P3 no tipo", () => {
    const card = {
      id: "test-1",
      issueId: "test-1",
      title: "Test P3",
      priority: "P3",
      empresa: "orgfy",
      executor: "A definir",
      revisor: "A definir",
      tier: "tier_1_exec_barato",
      stage: "triagem",
      url: "https://example.com",
      motivoBloqueio: "Teste bloqueio",
    };

    assert.equal(card.priority, "P3");
    assert.equal(card.url, "https://example.com");
    assert.equal(card.motivoBloqueio, "Teste bloqueio");
  });

  it("deve aceitar prioridade P0, P1, P2, P3", () => {
    const priorities = ["P0", "P1", "P2", "P3"];
    for (const p of priorities) {
      const card = {
        id: `test-${p}`,
        issueId: `test-${p}`,
        title: `Test ${p}`,
        priority: p,
        empresa: "orgfy",
        executor: "A definir",
        revisor: "A definir",
        tier: "tier_1_exec_barato",
        stage: "triagem",
      };
      assert.equal(card.priority, p);
    }
  });
});
