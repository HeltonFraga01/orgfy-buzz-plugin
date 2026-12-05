// SPEC-0039 FR-7: contrato entre orgfy (gerador do snapshot) e plugin (leitor).
// A fixture é gerada pelo orgfy (testes/fixtures/snapshot_referencia.json).
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSnapshotEsteira } from "./plugin.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const fallback = path.resolve(root, "../../../orgfy/.worktrees/esteira-autonoma/testes/fixtures/snapshot_referencia.json");
const fixturePath = process.env.ORGFY_SNAPSHOT_FIXTURE || fallback;

test("plugin aceita o snapshot de referência do orgfy (schema_version idêntico)", () => {
  const raw = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
  const snap = parseSnapshotEsteira(raw);
  assert.ok(snap.cards.length >= 1);
  assert.ok(snap.agentes.length >= 1);
  assert.equal(typeof snap.kpis.precisam_de_voce, "number");
});
