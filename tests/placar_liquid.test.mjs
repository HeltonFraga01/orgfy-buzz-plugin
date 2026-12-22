// FM8-PLACAR-LIQUID-HOLDING — testa helpers reais exportados do bundle para o Placar Liquid Glass v1.0
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PLACAR_SCHEMA_VERSION,
  CATEGORIAS_PLACAR,
  PLACAR_LIQUID_CSS,
  tenantParaCategoriaPlacar,
  selecionarCategoriaPlacar,
  particionarFasesPlacar,
  isAgentTurnActive,
  formatarDuracaoPlacar,
  decodePlacarBytes,
  readPlacarSnapshotV1,
} from "../plugin.js";

describe("FM8-PLACAR-LIQUID-HOLDING", () => {
  it("expoe schema v1.0 e as 4 categorias versionadas", () => {
    assert.equal(PLACAR_SCHEMA_VERSION, "1.0");
    assert.deepEqual(CATEGORIAS_PLACAR, ["holding", "orgfy", "nexusmind", "lumen"]);
  });

  it("mapeia tenant do Buzz para a categoria correta do placar", () => {
    assert.equal(tenantParaCategoriaPlacar("lumen-iptv"), "lumen");
    assert.equal(tenantParaCategoriaPlacar("orgfy"), "orgfy");
    assert.equal(tenantParaCategoriaPlacar("nexusmind"), "nexusmind");
    assert.equal(tenantParaCategoriaPlacar("board"), "holding");
    assert.equal(tenantParaCategoriaPlacar(""), "holding");
  });

  it("seleciona categoria pedida com fallback seguro para holding", () => {
    const snap = {
      schema_version: "1.0",
      gerado_em: "21/12 22:00",
      gerado_em_ts: 1,
      categorias: {
        holding: { id: "holding", label: "Holding" },
        nexusmind: { id: "nexusmind", label: "NexusMind" },
      },
    };
    assert.equal(selecionarCategoriaPlacar(snap, "nexusmind").label, "NexusMind");
    assert.equal(selecionarCategoriaPlacar(snap, "lumen").label, "Holding");
    assert.equal(selecionarCategoriaPlacar(null, "orgfy"), null);
  });

  it("recolhe fases 100% concluidas e mantem abertas visiveis", () => {
    const { abertas, concluidas } = particionarFasesPlacar([
      { id: "F0", nome: "Parar", feitos: 4, andamento: 0, bloqueados: 0, total: 4, pct: 100, pct_parcial: 100 },
      { id: "F7", nome: "NexusMind", feitos: 8, andamento: 5, bloqueados: 0, total: 13, pct: 61.5, pct_parcial: 80.8 },
    ]);
    assert.deepEqual(concluidas.map((f) => f.id), ["F0"]);
    assert.deepEqual(abertas.map((f) => f.id), ["F7"]);
  });

  it("formata duracoes de forma legivel", () => {
    assert.equal(formatarDuracaoPlacar(null), "n/d");
    assert.equal(formatarDuracaoPlacar(45), "45s");
    assert.equal(formatarDuracaoPlacar(125), "2m 05s");
    assert.equal(formatarDuracaoPlacar(3720), "1h 02m");
    assert.equal(formatarDuracaoPlacar(90000), "1d 1h");
  });

  it("decodifica Uint8Array, ArrayBuffer, string e objeto {text} do host.readFile", () => {
    const sample = '{"ok":true}';
    const bytes = new TextEncoder().encode(sample);
    assert.equal(decodePlacarBytes(sample), sample);
    assert.equal(decodePlacarBytes(bytes), sample);
    assert.equal(decodePlacarBytes(bytes.buffer), sample);
    assert.equal(decodePlacarBytes({ text: sample }), sample);
    assert.equal(decodePlacarBytes(null), null);
  });

  it("preserva `this` ao chamar ctx.host.readFile em readPlacarSnapshotV1", async () => {
    const payload = JSON.stringify({
      schema_version: "1.0",
      gerado_em: "21/12 22:45",
      gerado_em_ts: 1797903900,
      categorias: { holding: { id: "holding", label: "Holding" } },
    });
    const host = {
      ctx: { ok: true },
      async readFile(_path) {
        if (!this || !this.ctx?.ok) throw new TypeError("undefined is not an object (evaluating 'this.ctx')");
        return new TextEncoder().encode(payload).buffer;
      },
    };
    const res = await readPlacarSnapshotV1({ host });
    assert.equal(res.error, null);
    assert.equal(res.snapshot?.schema_version, "1.0");
  });

  it("usa visual nativo da Dark Factory sem Liquid Glass (zero gradientes/blur/box-shadow)", () => {
    assert.ok(PLACAR_LIQUID_CSS.includes("var(--border)"));
    assert.ok(PLACAR_LIQUID_CSS.includes("var(--muted-foreground)"));
    assert.equal(/gradient|backdrop-filter|box-shadow|--nm-glow/i.test(PLACAR_LIQUID_CSS), false);
  });

  it("nao marca agente ocioso como ativo apenas por estar online (live.running)", () => {
    const activePubkeys = new Set(["deadbeef"]);
    assert.equal(isAgentTurnActive({ pubkey: "abc123", estado: "ociosa", running: true }, undefined, activePubkeys), false);
    assert.equal(isAgentTurnActive({ pubkey: "deadbeef", estado: "ociosa" }, undefined, activePubkeys), true);
    assert.equal(isAgentTurnActive({ pubkey: "abc123", estado: "ociosa" }, { stepLabel: "shell" }, activePubkeys), true);
    assert.equal(isAgentTurnActive({ pubkey: "abc123", estado: "ocupada" }, undefined, new Set()), true);
  });
});
