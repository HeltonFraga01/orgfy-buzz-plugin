// FM8-HOME-SEM-NIP34-LEGADO — testa a funcao real filtrarOpenIssuesLegados exportada do bundle
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filtrarOpenIssuesLegados } from "../plugin.js";

describe("FM8-HOME-SEM-NIP34-LEGADO", () => {
  it("descarta open_issues NIP-34 legadas quando Forgejo e autoritativo", () => {
    const legadas = [{ id: "82b0ccce47b0427dcac7d900b31a6173ec3ce53811151b6c05a6df4da676c64f", title: "NOTA10-CAMADA9-CI" }];
    assert.deepEqual(filtrarOpenIssuesLegados(legadas, true), []);
  });

  it("preserva open_issues como fallback quando kanban-forgejo.json nao esta presente", () => {
    const legadas = [{ id: "12345", title: "Issue legado" }];
    assert.deepEqual(filtrarOpenIssuesLegados(legadas, false), legadas);
  });

  it("retorna array vazio para entradas invalidas", () => {
    assert.deepEqual(filtrarOpenIssuesLegados(null, false), []);
    assert.deepEqual(filtrarOpenIssuesLegados(undefined, false), []);
    assert.deepEqual(filtrarOpenIssuesLegados("invalido", false), []);
  });
});
