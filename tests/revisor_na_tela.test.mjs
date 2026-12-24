import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  adaptStatusFor3D,
  aplicarForgejo,
  buildEmptyFactoryStatus,
  cartoesVivos,
  kpisVivos,
  sceneOf,
  statusEmTodasAsAbas,
  workshopLayout,
} from "../plugin.js";

const AGORA = new Date(2026, 11, 23, 12, 0, 0).getTime();
const S = AGORA / 1000;
const ci = (estado = "success") => ({
  estado,
  fase: null,
  checks: [{ nome: "orgfy/ci", estado, texto: "", duracao_s: null, url: "", em: S }],
});
const pr = (numero, x = {}) => ({
  repo: "orgfy/orgfy",
  numero,
  titulo: `ES-19 — PR ${numero}`,
  ramo: "ponte/es-19",
  sha: "abc1234",
  autor: "agentes",
  url: `https://git.fragaai.com.br/orgfy/orgfy/pulls/${numero}`,
  criado: S - 3600,
  mesclado: null,
  rotulos: [],
  ci: ci("success"),
  conflito: false,
  tentativas: 1,
  revisao: null,
  ...x,
});
const AGENTES = [
  { agentKey: "exec-1", pubkey: "1".repeat(64), name: "OrgFy Otto", papel: "backend", model: "m", provider: "p", running: true, inBuzz: true, aparencia: "gente" },
  { agentKey: "rev-teo", pubkey: "2".repeat(64), name: "OrgFy Teo", papel: "revisor_codigo", model: "m-teo", provider: "p-teo", running: true, inBuzz: true, aparencia: "mago" },
  { agentKey: "rev-vera", pubkey: "3".repeat(64), name: "OrgFy Vera", papel: "qa", model: "m-vera", provider: "p-vera", running: true, inBuzz: true, aparencia: "pintinho" },
];

function montarStatus({ abertos = [], cards = [], revisoesEmCurso } = {}) {
  const v = {
    lido_em: S,
    despachante: true,
    repos: [{ repo: "orgfy/orgfy", main: { sha: "m", ci: ci("success"), historico: [] }, abertos, mesclados: [] }],
  };
  const base = {
    ...buildEmptyFactoryStatus("orgfy"),
    forgejoSnapshot: { cards },
    backlog: cards.map((c) => ({ id: c.id, title: c.titulo, stage: "candidate", step: "intake" })),
    tenantManifest: { nome: "OrgFy", agentes: AGENTES },
    ...(revisoesEmCurso !== undefined ? { revisoesEmCurso } : {}),
  };
  return statusEmTodasAsAbas(aplicarForgejo(base, v, AGORA), v, AGORA);
}

function montarCena(st) {
  const adapted = adaptStatusFor3D(st, [], undefined, null);
  let layout;
  const scene = sceneOf(
    { f: adapted.f, pipeline: adapted.pipeline, esteira: adapted.esteira, sessions: adapted.sessions, pmSessionId: adapted.pmSessionId, workshopRoster: adapted.workshopRoster },
    null,
    (d) => (layout = workshopLayout(4, d, null)).stations,
  );
  return { adapted, scene, layout };
}

describe("ES-19-REVISOR-NA-TELA — bancada de revisão e painel do alto", () => {
  it("ROBO_REVISOR não existe mais no código-fonte da cena", () => {
    const fonte = readFileSync(new URL("../src/factory/codeden-floor/Floor3DCanvas.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(fonte, /ROBO_REVISOR|robo-revisor|Robô revisor/);
  });

  it("revisoes-em-curso.json põe o agente real com nome e aparência da equipe na bancada do PR correspondente", () => {
    const st = montarStatus({
      abertos: [pr(101), pr(102)],
      revisoesEmCurso: [
        { repo: "orgfy/orgfy", pr: 102, commit: "abc1234", agente: "OrgFy Teo", desde: S - 60 },
      ],
    });
    const { scene } = montarCena(st);
    const revisores = scene.agents.filter((a) => a.role === "reviewer");
    assert.equal(revisores.length, 1, "só o PR com revisor em curso tem boneco na bancada");
    const teo = revisores[0];
    assert.equal(teo.sessionId, "rev-teo");
    assert.equal(teo.aparencia, "mago");
    assert.match(teo.card?.item.title || "", /OrgFy Teo/);
    assert.match(teo.card?.item.id || "", /orgfy\/orgfy#102/);
    assert.equal(scene.seating.seats.get(teo.key)?.station, "review");
    const semRevisor = scene.esteira.caixas.find((c) => c.numero === 101);
    assert.equal(semRevisor.motivo, "espera revisor");
  });

  it("sem revisoes-em-curso.json: nenhum boneco na bancada e PR verde mostra 'espera revisor', sem erro", () => {
    const st = montarStatus({ abertos: [pr(201)] });
    const { scene } = montarCena(st);
    assert.deepEqual(scene.agents.filter((a) => a.role === "reviewer"), []);
    const caixa = scene.esteira.caixas.find((c) => c.numero === 201);
    assert.equal(caixa.lugar, "revisao");
    assert.equal(caixa.motivo, "espera revisor");
  });

  it("revisoes-em-curso.json com agente desconhecido ou PR inexistente não inventa boneco", () => {
    const st = montarStatus({
      abertos: [pr(301)],
      revisoesEmCurso: [
        { repo: "orgfy/orgfy", pr: 301, commit: "abc1234", agente: "Fantasma", desde: S - 60 },
        { repo: "orgfy/orgfy", pr: 999, commit: "abc1234", agente: "OrgFy Vera", desde: S - 60 },
      ],
    });
    const { scene } = montarCena(st);
    assert.deepEqual(scene.agents.filter((a) => a.role === "reviewer"), []);
  });

  it("cards com etiqueta ponte saem de 'Esperam você' e entram em 'Equipe' como 'na ponte'", () => {
    const cards = [
      { id: "orgfy/orgfy#649", titulo: "Ponte 1", etapa: "bloqueado", etiquetas: ["ponte"] },
      { id: "orgfy/orgfy#650", titulo: "Ponte 2", etapa: "bloqueado", etiquetas: ["ponte"] },
      { id: "orgfy/orgfy#700", titulo: "Bloqueado humano", etapa: "bloqueado", etiquetas: [] },
    ];
    const v = {
      lido_em: S,
      despachante: true,
      repos: [{ repo: "orgfy/orgfy", main: { sha: "m", ci: ci("success"), historico: [] }, abertos: [], mesclados: [] }],
    };
    const kpis = kpisVivos(v, cards, AGORA);
    assert.equal(kpis.precisam_de_voce, 1);
    const st = montarStatus({ cards });
    assert.equal(st.andar.esperandoVoce, 1);
    assert.equal(st.andar.naPonte, 2);
    const cartoes = cartoesVivos(st.andar, 1, AGENTES.length);
    const equipe = cartoes.find((c) => c.chave === "equipe");
    const voce = cartoes.find((c) => c.chave === "voce");
    assert.match(equipe.detalhe, /2 na ponte/);
    assert.equal(voce.valor, "1");
  });
});
