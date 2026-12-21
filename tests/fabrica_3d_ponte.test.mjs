import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Importa o bundle construido em plugin.js (mesmo padrao de verify_plugin.test.mjs).
// Em RED a exportacao ainda nao existe; em GREEN ja esta no bundle apos `pnpm build`.
const PLUGIN_URL = new URL("../plugin.js", import.meta.url).href;

let mod;
let buildLiveCrewPonte;

describe("fabrica_3d_ponte: trabalhadores da ponte no liveCrew da cena 3D", () => {
  it("carrega plugin.js e expõe buildLiveCrewPonte", async () => {
    mod = await import(PLUGIN_URL);
    buildLiveCrewPonte = mod.buildLiveCrewPonte;
  });

  it("sem snapshot devolve lista vazia", () => {
    assert.deepEqual(buildLiveCrewPonte(undefined), []);
    assert.deepEqual(buildLiveCrewPonte(null), []);
    assert.deepEqual(buildLiveCrewPonte({}), []);
    assert.deepEqual(buildLiveCrewPonte({ cards: [] }), []);
    assert.deepEqual(buildLiveCrewPonte({ agentes: [] }), []);
  });

  it("converte agentes 'ponte' com card corrente em LiveCrewAgent e ignora o 'sumido'", () => {
    const snap = {
      schema_version: "SnapshotEsteiraV1",
      gerado_em: Date.now(),
      agentes: [
        { nome: "ponte-alfa", papel: "ponte", card_atual: "orgfy/orgfy#1", etapa_atual: "executando" },
        { nome: "ponte-beta", papel: "ponte", card_atual: "orgfy/orgfy#2", etapa_atual: "revisao" },
        { nome: "ponte-gama", papel: "ponte", card_atual: null, etapa_atual: "sumido" },
        { nome: "dev-delta", papel: "executor", card_atual: "orgfy/orgfy#1", etapa_atual: "executando" },
      ],
      cards: [
        { id: "orgfy/orgfy#1", titulo: "Card 1", etapa: "executando" },
        { id: "orgfy/orgfy#2", titulo: "Card 2", etapa: "revisao" },
      ],
    };
    const crew = buildLiveCrewPonte(snap);
    assert.equal(crew.length, 2, "deve ignorar quem nao tem papel ponte e quem esta sumido (sem card)");
    const alfa = crew.find((c) => c.key === "ponte-alfa");
    const beta = crew.find((c) => c.key === "ponte-beta");
    assert.ok(alfa, "ponte-alfa deve integrar a crew");
    assert.ok(beta, "ponte-beta deve integrar a crew");
    assert.equal(alfa.name, "ponte-alfa");
    assert.equal(beta.name, "ponte-beta");
    assert.equal(alfa.config.etapa, "executando", "etapa do card atual de alfa");
    assert.equal(beta.config.etapa, "revisao", "etapa do card atual de beta");
    assert.equal(alfa.running, true);
    assert.equal(beta.running, true);
    assert.equal(alfa.provider, "forgejo");
    assert.equal(beta.provider, "forgejo");
    assert.equal(crew.find((c) => c.key === "ponte-gama"), undefined, "sumido sem card fica de fora");
    assert.equal(crew.find((c) => c.key === "dev-delta"), undefined, "papel diferente de ponte fica de fora");
  });
});
