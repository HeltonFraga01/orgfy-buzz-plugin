// FM5-PLUGIN-QUADRO (fase 5) — RED: o Kanban do plugin lê primeiro o snapshot do Forgejo
// ~/.local/state/orgfy/estado/orgfy/kanban-forgejo.json (SnapshotEsteiraV1 com `prioridade` e `url` a mais).
// Ambiente hermético: ORGFY_HOME apontado para tmpdir; nada de ~/.buzz ou ~/.local real do host.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HERMETIC_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "orgfy-fm5-"));
process.env.ORGFY_HOME = HERMETIC_HOME;
process.on("exit", () => {
  try {
    fs.rmSync(HERMETIC_HOME, { recursive: true, force: true });
  } catch {}
});

const FORGEJO_PATH = `${HERMETIC_HOME}/.local/state/orgfy/estado/orgfy/kanban-forgejo.json`;
const agora = Date.now();

// Importado depois de ORGFY_HOME: os caminhos são resolvidos no momento da chamada.
const { fetchLiveKanbanSnapshot, fetchFactoryStatus } = await import("./plugin.js");

function makeCtx(resolver) {
  const lidos = [];
  return {
    lidos,
    host: {
      readFile: async (p) => {
        lidos.push(p);
        const r = resolver(p);
        if (r === undefined) throw new Error("ENOENT " + p);
        return r;
      },
    },
  };
}

const snapNovo = {
  schema_version: "1.0.0",
  gerado_em: new Date(agora - 2 * 60 * 1000).toISOString(),
  cards: [
    {
      id: "orgfy/orgfy#12",
      titulo: "Kanban mostra cards do Forgejo",
      etapa: "executando",
      prioridade: "p1",
      url: "https://forgejo.local/orgfy/orgfy/issues/12",
      executor: "Otto",
      revisores: ["Vera"],
      ultimo_efeito_em: new Date(agora - 2 * 60 * 1000).toISOString(),
    },
    { id: "orgfy#7", titulo: "Triagem nova", etapa: "triagem", prioridade: "P2", ultimo_efeito_em: agora - 5000 },
    {
      id: "orgfy/orgfy#3",
      titulo: "Em revisao",
      etapa: "revisao",
      prioridade: "P0",
      url: "https://forgejo.local/orgfy/orgfy/issues/3",
      ultimo_efeito_em: agora,
    },
    { id: "orgfy/orgfy#8", titulo: "Integrado", etapa: "integrado", ultimo_efeito_em: agora - 90000 },
  ],
};

const snapVelho = {
  schema_version: "1.0.0",
  gerado_em: new Date(agora - 11 * 60 * 1000).toISOString(),
  cards: [{ id: "orgfy#1", titulo: "Card velho", etapa: "triagem", ultimo_efeito_em: agora }],
};

const vivo = {
  board_snapshot: {
    atualizado_em: agora / 1000,
    open_issues: [{ id: "a".repeat(64), assigned: true, has_pr: false, title: "velho" }],
    open_prs: [],
  },
  aceites: {},
};

describe("FM5-PLUGIN-QUADRO — Kanban lê snapshot do Forgejo (fase 5)", () => {
  it("forgejo fresco (<10 min): unica fonte, ids com '#', todas as etapas, url do clique, sem mistura", async () => {
    const ctx = makeCtx((p) => (p === FORGEJO_PATH ? JSON.stringify(snapNovo) : undefined));
    const res = await fetchLiveKanbanSnapshot(ctx);
    assert.equal(res.ok, true, JSON.stringify(res.error));
    assert.equal(res.cards.length, 4);

    const c12 = res.cards.find((c) => c.issueId === "orgfy/orgfy#12");
    assert.ok(c12, "card com id 'orgfy/orgfy#12' deve aparecer (sem filtro de 64 hex)");
    assert.equal(c12.title, "Kanban mostra cards do Forgejo");
    assert.equal(c12.stage, "execucao");
    assert.equal(c12.priority, "P1");
    assert.equal(c12.empresa, "orgfy");
    assert.equal(c12.executor, "Otto");
    assert.equal(c12.revisor, "Vera");
    assert.equal(c12.url, "https://forgejo.local/orgfy/orgfy/issues/12", "clicar no card abre a url");

    const c7 = res.cards.find((c) => c.issueId === "orgfy#7");
    assert.ok(c7);
    assert.equal(c7.stage, "triagem");
    assert.equal(c7.priority, "P2");

    const stages = new Set(res.cards.map((c) => c.stage));
    assert.ok(stages.has("execucao") && stages.has("triagem") && stages.has("revisao") && stages.has("feito"));

    // Unica fonte: nao leu canvas_atual.md nem esteira-minima-state.json (sem mistura).
    assert.equal(ctx.lidos.length, 1);
    assert.equal(ctx.lidos[0], FORGEJO_PATH);
    assert.ok(!ctx.lidos.some((p) => p.includes("canvas_atual") || p.includes("esteira-minima-state")));
  });

  it("forgejo velho (>10 min): cards com aviso 'quadro sem atualizacao desde HH:MM'", async () => {
    const ctx = makeCtx((p) => (p === FORGEJO_PATH ? JSON.stringify(snapVelho) : undefined));
    const res = await fetchLiveKanbanSnapshot(ctx);
    assert.equal(res.ok, true);
    assert.equal(res.cards.length, 1);
    assert.equal(res.cards[0].issueId, "orgfy#1");
    assert.ok(res.aviso, "esperava aviso de quadro desatualizado");
    assert.match(res.aviso, /^quadro sem atualizacao desde \d{2}:\d{2}$/);
  });

  it("forgejo ausente: cai no comportamento de hoje (canvas/esteira), sem aviso", async () => {
    const ctx = makeCtx((p) => {
      if (p.endsWith("/esteira-minima-state.json")) return JSON.stringify(vivo);
      if (p.endsWith("canvas_atual.md")) return "";
      return undefined;
    });
    const res = await fetchLiveKanbanSnapshot(ctx);
    assert.equal(res.ok, true, JSON.stringify(res.error));
    assert.equal(res.cards.length, 1);
    assert.equal(res.cards[0].issueId, "a".repeat(64).slice(0, 8));
    assert.equal(res.cards[0].stage, "execucao");
    assert.equal(res.aviso, undefined);
    assert.ok(ctx.lidos.some((p) => p.includes("esteira-minima-state")), `leu a esteira antiga: ${JSON.stringify(ctx.lidos)}`);
  });

  it("fetchFactoryStatus espelha os cards do Forgejo, incluindo id com '#'", async () => {
    const ctx = makeCtx((p) => (p === FORGEJO_PATH ? JSON.stringify(snapNovo) : undefined));
    const r = await fetchFactoryStatus(ctx, "orgfy");
    assert.equal(r.ok, true, JSON.stringify(r.error));
    const ids = [...r.status.backlog, ...r.status.inProgress, ...r.status.recent].map((w) => w.id);
    assert.ok(ids.includes("orgfy/orgfy#12"), `forgejo #12 nao veio no factory status: ${JSON.stringify(ids)}`);
    const wi = r.status.inProgress.find((w) => w.id === "orgfy/orgfy#12");
    assert.ok(wi, "card em execucao deve estar inProgress");
    assert.equal(wi.note.includes("Executor: Otto"), true);
  });
});
