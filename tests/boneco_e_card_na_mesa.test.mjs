import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adaptStatusFor3D } from "../plugin.js";

const AGORA = 1798082400000;
const orgfy = "manifest:orgfy";
const ESTEIRA_VAZIA = { caixas: [], comAgente: [], ideias: 0, naMainHoje: 0, esperandoVoce: 0, main: null, parada: false };

function agente(name, papel, pubkey) {
  return { name, papel, pubkey: String(pubkey).repeat(64).slice(0, 64), agentKey: `${orgfy}:${name}` };
}

/** Os 17 agentes da OrgFy no manifesto da empresa; nenhum escolheu aparência. */
const EQUIPE = [
  agente("OrgFy Bento", "coo", "b"),
  agente("OrgFy Teo", "revisor_codigo", "t"),
  agente("OrgFy Otto", "backend", "o"),
  agente("OrgFy Livia", "executor", "l"),
  agente("OrgFy Val", "frontend", "v"),
  agente("OrgFy Hugo", "executor", "h"),
  agente("OrgFy Cron", "cron", "c"),
  agente("OrgFy Ravi", "executor", "r"),
  agente("OrgFy Lia", "qa", "i"),
  agente("OrgFy Vera", "revisor_codigo", "e"),
  agente("OrgFy Iris", "oraculo", "x"),
  agente("OrgFy Atlas", "arquiteto", "q"),
  agente("OrgFy Sol PO", "po", "s"),
  agente("OrgFy Oráculo", "oraculo", "z"),
  agente("OrgFy Bento Arquiteto", "arquiteto", "a"),
  agente("OrgFy Sol", "executor", "u"),
  agente("OrgFy Helton", "executor", "n"),
];

function base({ inProgress = [], andar = ESTEIRA_VAZIA } = {}) {
  return {
    projectId: "orgfy",
    tenant: "orgfy",
    mode: "dark_factory",
    experimental: true,
    loopState: "stopped",
    killSwitch: false,
    globalKillSwitch: false,
    drain: null,
    pausedReason: null,
    limits: { maxConcurrentSessions: 4, maxMergesPerDay: 20, dailyBudget: { usd: 50 }, pauseAfterConsecutiveFailures: 3, autoMerge: false, mergePolicy: "strict" },
    spendToday: { tokens: 0, usd: 0 },
    mergesToday: 0,
    stats: { mergedToday: 0, failedToday: 0, revertedToday: 0, medianMergeMs7d: null, merged7d: 0 },
    consecutiveFailures: 0,
    activeSessions: 0,
    wip: { openPrs: 0, limit: 6, holding: false, waitingOnProvider: 0, note: null },
    backlog: [], inProgress, pullRequests: [], recent: [], viewRecent: [], ignored: [], held: [],
    tenantManifest: { nome: "OrgFy", canal: "#orgfy", coo: "OrgFy Bento", agentes: EQUIPE },
    andar,
  };
}

const cartaoEm = (stages, id) => stages.building.find((c) => c.item.id === id);

describe("FM8-VISUAL-21 — cada agente com seu personagem e o card na mesa", () => {
  it("equipe cadastrada sem aparência escolhida sai variada (>= 4), nunca null, e Bento/Teo/Otto são distintos", () => {
    const adapted = adaptStatusFor3D(base(), [], undefined);
    const aparencias = new Map();
    for (const ag of EQUIPE) {
      const sess = adapted.sessions.get(`${orgfy}:${ag.name}`);
      assert.ok(sess, `${ag.name} tem sessão`);
      assert.ok(sess.aparencia, `${ag.name} não fica sem aparência`);
      aparencias.set(ag.name, sess.aparencia);
    }
    const ids = new Set([...aparencias.values()].map((a) => String(a).split(":")[0]));
    assert.ok(ids.size >= 4, `pelo menos 4 aparências diferentes, obtidas ${ids.size}: ${[...ids]}`);
    assert.notEqual(aparencias.get("OrgFy Bento"), aparencias.get("OrgFy Teo"));
    assert.notEqual(aparencias.get("OrgFy Teo"), aparencias.get("OrgFy Otto"));
    assert.notEqual(aparencias.get("OrgFy Otto"), aparencias.get("OrgFy Bento"));
  });

  it("card executando com executor ganha placa #N na mesa de quem o pegou", () => {
    const otto = EQUIPE[2];
    const st = base({
      inProgress: [{ id: "orgfy/orgfy#102", title: "Card do Otto", workKey: "issue:102", stage: "building", step: "implement", type: "feature", attempts: 0, sessionId: otto.agentKey, activeSessionId: otto.agentKey, executor: "OrgFy Otto", executorPubkeys: [otto.pubkey], reason: null, note: null, updatedAt: AGORA }],
      andar: { ...ESTEIRA_VAZIA, comAgente: [{ id: "orgfy/orgfy#102", numero: 102, titulo: "Card do Otto", lugar: "agente", cor: "papel", motivo: "com um agente" }] },
    });
    const adapted = adaptStatusFor3D(st, [], undefined);
    assert.equal(adapted.esteira.comAgente.length, 1);
    const caixa = adapted.esteira.comAgente[0];
    assert.equal(caixa.id, "orgfy/orgfy#102");
    assert.equal(caixa.numero, 102);
    assert.equal(caixa.motivo, "OrgFy Otto");
    const cartao = cartaoEm(adapted.pipeline.stages, "orgfy/orgfy#102");
    assert.ok(cartao, "o card do executor aparece no quadro Building");
    assert.equal(cartao.sessionId, otto.agentKey);
  });

  it("card executando sem agente visível mostra a placa na bancada livre e não inventa boneco", () => {
    const st = base({
      inProgress: [{ id: "orgfy/orgfy#203", title: "Card sem agente", workKey: "issue:203", stage: "building", step: "implement", type: "feature", attempts: 0, sessionId: null, activeSessionId: null, executor: null, reason: null, note: null, updatedAt: AGORA }],
      andar: { ...ESTEIRA_VAZIA, comAgente: [{ id: "orgfy/orgfy#203", numero: 203, titulo: "Card sem agente", lugar: "agente", cor: "papel", motivo: "com um agente" }] },
    });
    const adapted = adaptStatusFor3D(st, [], undefined);
    assert.equal(adapted.esteira.comAgente.length, 1);
    const caixa = adapted.esteira.comAgente[0];
    assert.equal(caixa.numero, 203);
    assert.equal(caixa.motivo, "livre");
    assert.equal(cartaoEm(adapted.pipeline.stages, "orgfy/orgfy#203"), undefined, "sem agente visível, nenhum boneco inventado");
  });
});
