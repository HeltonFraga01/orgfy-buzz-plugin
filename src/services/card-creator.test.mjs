// SPECSFY: RAIZ-K1 — orgfy_card_create não pode dizer "gerado com sucesso" sem gravar o card.
import { test } from "node:test";
import assert from "node:assert/strict";

const mod = await import(new URL("../../plugin.js", import.meta.url).href);

const ENTRADA = {
  slug: "raiz-k1-prova",
  titulo: "BUG-K1: prova do card_create",
  autoridade: "DECIDIDO Iris hotfix",
  decisao: "Aprovado",
  executor: "OrgFy Otto",
  revisor: "OrgFy Teo",
  escrita_exclusiva: ["ferramentas/novo.py"],
  feito_quando: "pytest exit 0",
  acceptance_command: "pytest -q",
  effort: 2,
};

const recusaWriteFile = async () => { throw new Error("Only a bundled plugin can do this"); };

test("RAIZ-K1: writeFile recusado sem outro meio => ok false e CARD_WRITE_FAILED", async () => {
  const r = await mod.createCanonicalCard({ host: { writeFile: recusaWriteFile } }, ENTRADA);
  assert.equal(r.writtenToDisk, false);
  assert.equal(r.ok, false, r.message);
  assert.equal(r.code, "CARD_WRITE_FAILED");
  assert.doesNotMatch(r.message, /sucesso/);
});

test("RAIZ-K1: writeFile recusado cai no comando de host orgfy-card-write", async () => {
  const chamadas = [];
  const runCommand = async (id, stdin) => { chamadas.push([id, JSON.parse(stdin).rel_path]); return JSON.stringify({ ok: true }); };
  const r = await mod.createCanonicalCard({ host: { writeFile: recusaWriteFile, runCommand } }, ENTRADA);
  assert.deepEqual(chamadas, [["orgfy-card-write", r.cardPath]]);
  assert.equal(r.writtenToDisk, true);
  assert.equal(r.ok, true, r.message);
  assert.equal(r.published, false);
  assert.match(r.message, /AINDA NÃO PUBLICADO/);
});

test("RAIZ-K1: publishCommand sai completo (--repo-id orgfy) para o guard", async () => {
  const r = await mod.createCanonicalCard({}, { ...ENTRADA, write_file: false });
  assert.match(r.publishCommand, /--repo-id orgfy/);
});
