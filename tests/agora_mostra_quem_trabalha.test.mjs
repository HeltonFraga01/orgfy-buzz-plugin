// O "Agora" da Visão geral mostra o cartão de todo agente trabalhando na empresa, tenha card no nome ou não.
import assert from "node:assert/strict";
import { it } from "node:test";
import { renderFactoryOverviewPanel } from "../plugin.js";

const h = (tag, props, ...children) => ({ tag, props, children: children.flat(3) });
const nos = (n) => (n && typeof n === "object" ? (Array.isArray(n) ? n.flatMap(nos) : [n, ...(n.children || []).flatMap(nos)]) : []);
const agora = Date.now(), nada = () => {};
const turno = (agentName, agentPubkey, channelId) => ({ agentName, agentPubkey, channelId, state: "working", startedAt: agora - 60_000, stepLabel: `${agentName} lendo o PR` });

function cartoes(activeTurns, inProgress = []) {
  const status = {
    projectId: "orgfy", tenant: "orgfy", loopState: "building", limits: { maxConcurrentSessions: 4, maxMergesPerDay: 20, dailyBudget: { usd: 50 } }, spendToday: { tokens: 0, usd: 0 },
    stats: {}, wip: { openPrs: 0, limit: 6 }, backlog: [], inProgress, mergeChecks: [], pullRequests: [], recent: [], viewRecent: [], ignored: [], held: [], lessons: [],
    tenantManifest: { canal: "canal-orgfy", agentes: [{ name: "OrgFy Teo", pubkey: "pk-teo", papel: "qa" }, { name: "OrgFy Hugo", pubkey: "pk-hugo", papel: "seguranca" }] },
  };
  const arvore = nos(renderFactoryOverviewPanel({ h, tenant: "orgfy", isBoardTenant: false, status, telemetry: { activeTurns }, automations: [], otherTenantChannels: ["canal-lumen"], scorecardView: "builders", scorecardDays: 7, setConfirmKill: nada, onToggleHelp: nada, onSelectItem: nada, setScorecardView: nada, setScorecardDays: nada, onOpenTurnInSideChat: nada }));
  const secao = arvore.find((n) => n.props?.className === "of-now-next");
  const dentro = nos(secao), rotulo = nos(dentro.find((n) => n.props?.className === "of-section-label"));
  return {
    nomes: dentro.filter((n) => String(n.props?.className).includes("ov-turno")).map((n) => nos(n).find((x) => x.props?.["data-agent-profile-trigger"]).props["data-agent-profile-trigger"]),
    contador: Number(rotulo.find((n) => n.props?.className === "of-pill").children[0]), textos: dentro.flatMap((n) => (n.children || []).filter((c) => typeof c === "string")),
  };
}

it("o revisor sem card no nome tem cartão, e o número do título é o de cartões", () => {
  const r = cartoes([turno("OrgFy Teo", "pk-teo", "canal-orgfy"), turno("OrgFy Hugo", "pk-hugo", "canal-orgfy")]);
  assert.deepEqual(r.nomes, ["OrgFy Teo", "OrgFy Hugo"]);
  assert.equal(r.contador, r.nomes.length);
});

it("agente trabalhando no canal de outra empresa continua de fora", () => {
  assert.deepEqual(cartoes([turno("OrgFy Teo", "pk-teo", "canal-orgfy"), turno("OrgFy Hugo", "pk-hugo", "canal-lumen")]).nomes, ["OrgFy Teo"]);
});

it("card bloqueado fala português", () => {
  const { textos } = cartoes([], [{ id: "orgfy/orgfy#1", title: "Card", stage: "escalated", updatedAt: agora }]);
  assert.ok(textos.some((t) => t.includes("bloqueado")) && !textos.some((t) => t.includes("escalated")), textos.join("|"));
});
