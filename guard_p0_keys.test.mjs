import assert from "node:assert/strict";
import { test } from "node:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const SK_RE = /sk-[0-9a-f]{20,}/;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );
}

// P0-KEYS-RUNTIME (L-41): teste de guarda — FALHA se aparecer chave literal sk- em src/ ou plugin.js.
test("guarda L-41: zero chave literal sk- em src/ e plugin.js", () => {
  const files = [...walk(path.join(root, "src")), path.join(root, "plugin.js")];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    assert.ok(!SK_RE.test(text), `chave literal sk- detectada em ${f} (L-41)`);
  }
});

test("guarda: resolveGroupKey presente no model-failover e le .pi/auth.json em runtime", () => {
  const src = fs.readFileSync(path.join(root, "src/services/model-failover.ts"), "utf8");
  assert.ok(src.includes("resolveGroupKey"), "model-failover.ts deve conter resolveGroupKey");
  assert.ok(src.includes(".pi/auth.json"), "model-failover.ts deve ler ~/.buzz/.pi/auth.json");
});
