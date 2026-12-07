// SPEC-0039 FR-7: contrato entre orgfy (gerador do snapshot) e plugin (leitor).
// Por padrão usa fixture hermética embutida (sem ler arquivos do host em ~/.buzz).
// Quando ORGFY_SNAPSHOT_FIXTURE é definida explicitamente, valida também o arquivo informado.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fs from "node:fs";
import { parseSnapshotEsteira } from "./plugin.js";

const HERMETIC_SNAPSHOT_FIXTURE = {
  schema_version: "1.0.0",
  gerado_em: "2026-12-06T22:00:00Z",
  modo_efetivo: "software_factory",
  modo_origem: "controle",
  controle: { killSwitch: false, drain: false },
  aviso_controle: null,
  fila_ci: { tamanho: 0, parada: false },
  fila_por_revisor: {},
  cards: [
    {
      id: "card-hermetic-001",
      titulo: "feat(esteira): validar contrato do snapshot",
      tipo: "feature",
      etapa: "revisao",
      motivo_bloqueio: null,
      dono_atual: "OrgFy QA",
      executor: "OrgFy Dev",
      revisores: ["OrgFy QA"],
      alcada: null,
      ultimo_efeito_em: "2026-12-06T21:55:00Z",
      sessoes: [],
    },
  ],
  agentes: [
    {
      nome: "OrgFy Dev",
      papel: "executor",
      card_atual: "card-hermetic-001",
      etapa_atual: "revisao",
      sessao_contida: true,
    },
  ],
  kpis: {
    precisam_de_voce: 0,
    falhas: 0,
    prs_parados_2h: 0,
    pct_main_via_esteira: 100,
    merges_hoje: 3,
  },
};

test("plugin aceita o snapshot de referência do orgfy (schema_version idêntico)", () => {
  const fixturePath = process.env.ORGFY_SNAPSHOT_FIXTURE;
  const raw = fixturePath
    ? JSON.parse(fs.readFileSync(fixturePath, "utf-8"))
    : HERMETIC_SNAPSHOT_FIXTURE;
  const snap = parseSnapshotEsteira(raw);
  assert.ok(snap.cards.length >= 1);
  assert.ok(snap.agentes.length >= 1);
  assert.equal(typeof snap.kpis.precisam_de_voce, "number");
});
