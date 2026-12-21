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

  it("converte agentes da ponte ('ponte' e 'executor' real do Forgejo) e ignora 'sumido' mesmo com card_atual", () => {
    const snap = {
      schema_version: "SnapshotEsteiraV1",
      gerado_em: Date.now(),
      agentes: [
        { nome: "opencode-01", papel: "executor", card_atual: "orgfy/orgfy#1", etapa_atual: "executando" },
        { nome: "ponte-beta", papel: "ponte", card_atual: "orgfy/orgfy#2", etapa_atual: "revisao" },
        { nome: "ponte-gama", papel: "ponte", card_atual: null, etapa_atual: "sumido" },
        { nome: "antigravity-02", papel: "executor", card_atual: "t20261221-184921-74fb", etapa_atual: "sumido" },
        { nome: "revisor-delta", papel: "revisor", card_atual: "orgfy/orgfy#1", etapa_atual: "revisao" },
      ],
      cards: [
        { id: "orgfy/orgfy#1", titulo: "Card 1", etapa: "executando" },
        { id: "orgfy/orgfy#2", titulo: "Card 2", etapa: "revisao" },
      ],
    };
    const crew = buildLiveCrewPonte(snap);
    assert.equal(crew.length, 2, "deve ignorar sumido (com ou sem card_atual) e papel diferente de ponte/executor");
    const alfa = crew.find((c) => c.key === "opencode-01");
    const beta = crew.find((c) => c.key === "ponte-beta");
    assert.ok(alfa, "opencode-01 (executor real do exportar_quadro.py) deve integrar a crew");
    assert.ok(beta, "ponte-beta deve integrar a crew");
    assert.equal(alfa.name, "opencode-01");
    assert.equal(beta.name, "ponte-beta");
    assert.equal(alfa.config.papel, "ponte");
    assert.equal(alfa.config.etapa, "executando", "etapa do card atual de opencode-01");
    assert.equal(beta.config.etapa, "revisao", "etapa do card atual de beta");
    assert.equal(alfa.running, true);
    assert.equal(beta.running, true);
    assert.equal(alfa.provider, "forgejo");
    assert.equal(beta.provider, "forgejo");
    assert.equal(crew.find((c) => c.key === "ponte-gama"), undefined, "sumido sem card fica de fora");
    assert.equal(crew.find((c) => c.key === "antigravity-02"), undefined, "sumido COM card_atual obsoleto fica de fora");
    assert.equal(crew.find((c) => c.key === "revisor-delta"), undefined, "papel revisor fica de fora");
  });
});
