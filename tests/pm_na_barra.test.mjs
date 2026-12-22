// FM9-10-PM-NA-BARRA — Um PM por produto na barra lateral.
// Testa helpers reais exportados pelo bundle plugin.js.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pubkeyDoAgente,
  montarPmInfo,
  rotuloPm,
  tituloPm,
} from "../plugin.js";

const liveCrew = [
  { key: "k-sol-po", pubkey: "pk-sol-po", name: "OrgFy Sol PO", model: "gpt-5", running: true },
  { key: "k-sol", pubkey: "pk-sol", name: "OrgFy Sol", model: "gpt-5", running: true },
  { key: "k-lumen-po", pubkey: "pk-lumen-po", name: "Lumen PO", model: "gpt-5", running: true },
  { key: "k-trib-po", pubkey: "pk-trib-po", name: "Tributario PO", model: "gpt-5", running: true },
  // Agente listado no manifesto mas NÃO presente no app (sem pubkey no liveCrew).
  { key: "k-saas", pubkey: "", name: "Tributario PO", model: "gpt-5", running: false },
];

describe("FM9-10-PM-NA-BARRA", () => {
  it("busca o agente por nome EXATO; nao confunde OrgFy Sol com OrgFy Sol PO", () => {
    assert.equal(pubkeyDoAgente("OrgFy Sol PO", liveCrew), "pk-sol-po");
    assert.equal(pubkeyDoAgente("OrgFy Sol", liveCrew), "pk-sol");
    assert.equal(pubkeyDoAgente("OrgFy Sol PO", []), "");
    assert.equal(pubkeyDoAgente("", liveCrew), "");
  });

  it("monta o PM de tres empresas com seus POs", () => {
    const orgfy = montarPmInfo("OrgFy Sol PO", liveCrew);
    const lumen = montarPmInfo("Lumen PO", liveCrew);
    const trib = montarPmInfo("Tributario PO", liveCrew);

    assert.equal(orgfy.nome, "OrgFy Sol PO");
    assert.equal(orgfy.pubkey, "pk-sol-po");
    assert.equal(orgfy.agenteNoApp, "done");
    assert.equal(orgfy.cliqueavel, true);

    assert.equal(lumen.nome, "Lumen PO");
    assert.equal(lumen.pubkey, "pk-lumen-po");
    assert.equal(lumen.cliqueavel, true);

    assert.equal(trib.nome, "Tributario PO");
    assert.equal(trib.pubkey, "pk-trib-po");
    assert.equal(trib.cliqueavel, true);
  });

  it("rotulo: manifesto sem po mostra 'sem PM'; dado nao chegado mostra 'sem dado'", () => {
    assert.equal(rotuloPm("", true), "sem PM");      // manifesto lido, sem po
    assert.equal(rotuloPm("OrgFy Sol PO", true), "OrgFy Sol PO");
    assert.equal(rotuloPm("", false), "sem dado");  // dado da empresa nao chegou
    assert.equal(rotuloPm("OrgFy Sol PO", false), "sem dado");
  });

  it("titulo: tem PM mas agente nao esta no app mostra o nome, botao desligado e motivo no title", () => {
    // Agente no app: title de abertura de DM.
    assert.equal(
      tituloPm("OrgFy Sol PO", true, "orgfy", "done"),
      "Abrir DM lateral com OrgFy Sol PO (PM de orgfy) no Buzz",
    );
    // Existe nome mas nao tem pubkey no app: title com motivo, nao e de abertura.
    assert.equal(
      tituloPm("Tributario PO", true, "saas-tributario", "idle"),
      "Tributario PO (PM de saas-tributario) — agente não está no app",
    );
    assert.equal(tituloPm("", true, "qualquer", "idle"), "sem PM");
    assert.equal(tituloPm("", false, "qualquer", "idle"), "sem dado");
  });

  it("nome parecido nao confunde o agent entre empresas", () => {
    const solPo = montarPmInfo("OrgFy Sol PO", liveCrew);
    const sol = montarPmInfo("OrgFy Sol", liveCrew);
    assert.notEqual(solPo.pubkey, sol.pubkey);
    assert.equal(solPo.pubkey, "pk-sol-po");
    assert.equal(sol.pubkey, "pk-sol");
  });
});
