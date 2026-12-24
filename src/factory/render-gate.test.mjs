// SPECSFY: PLUGIN-3D-VELOCIDADE
// RED -> GREEN: a Torre e a Sala do Conselho só desenham quando estão na tela,
// e a 30 quadros por segundo quando ninguém mexe na cena.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gateFile = path.join(__dirname, "render-gate.ts");

class FakeObserver {
  static last = null;
  constructor(cb) {
    this.cb = cb;
    FakeObserver.last = this;
  }
  observe() {}
  disconnect() {
    this.disconnected = true;
  }
  fire(isIntersecting) {
    this.cb([{ isIntersecting }]);
  }
}

function fakeEnv() {
  const doc = new EventTarget();
  doc.hidden = false;
  const win = new EventTarget();
  const canvas = new EventTarget();
  let wakes = 0;
  return { doc, win, canvas, wake: () => (wakes += 1), wakes: () => wakes };
}

async function loadGate() {
  assert.ok(fs.existsSync(gateFile), "src/factory/render-gate.ts precisa existir");
  return import(gateFile);
}

test("fora da tela o laço para e volta a acordar quando a cena aparece", async () => {
  const { createRenderGate } = await loadGate();
  const env = fakeEnv();
  const gate = createRenderGate(env.canvas, env.wake, { doc: env.doc, win: env.win, Observer: FakeObserver });
  assert.equal(gate.drawable, true);
  FakeObserver.last.fire(false);
  assert.equal(gate.drawable, false, "fora da tela não desenha");
  FakeObserver.last.fire(true);
  assert.equal(gate.drawable, true);
  assert.equal(env.wakes(), 1, "voltar para a tela acorda o laço uma vez");
  gate.dispose();
});

test("aba escondida para o laço e acorda quando volta", async () => {
  const { createRenderGate } = await loadGate();
  const env = fakeEnv();
  const gate = createRenderGate(env.canvas, env.wake, { doc: env.doc, win: env.win, Observer: FakeObserver });
  env.doc.hidden = true;
  env.doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(gate.drawable, false);
  env.doc.hidden = false;
  env.doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(gate.drawable, true);
  assert.equal(env.wakes(), 1);
  gate.dispose();
});

test("parada, a cena desenha a 30 quadros por segundo; mexendo, desenha todo quadro", async () => {
  const { createRenderGate, IDLE_FPS } = await loadGate();
  assert.equal(IDLE_FPS, 30);
  const env = fakeEnv();
  const gate = createRenderGate(env.canvas, env.wake, { doc: env.doc, win: env.win, Observer: FakeObserver });
  let drawn = 0;
  for (let i = 0; i < 60; i += 1) if (gate.shouldDraw(10_000 + i * (1000 / 60))) drawn += 1;
  assert.ok(drawn <= 31 && drawn >= 29, `parada: esperava ~30 quadros em 1 s, veio ${drawn}`);

  env.canvas.dispatchEvent(new Event("pointermove"));
  const t0 = performance.now();
  drawn = 0;
  for (let i = 0; i < 30; i += 1) if (gate.shouldDraw(t0 + i * (1000 / 60))) drawn += 1;
  assert.equal(drawn, 30, "logo depois de mexer, desenha todo quadro");
  gate.dispose();
  assert.equal(FakeObserver.last.disconnected, true);
});

for (const file of ["HoldingTower3DCanvas.tsx", "Boardroom3DCanvas.tsx"]) {
  test(`${file} usa o portão de desenho e não gira o laço escondido`, () => {
    const src = fs.readFileSync(path.join(__dirname, file), "utf8");
    assert.match(src, /createRenderGate\(/, `${file} precisa usar createRenderGate`);
    assert.doesNotMatch(
      src,
      /requestAnimationFrame\(animate\);\s*if \(typeof document !== "undefined" && document\.hidden\) return;/,
      `${file} ainda agenda quadro antes de checar se pode desenhar`
    );
  });
}

const META_PACOTE_BYTES = 3_000_000;
const LIMITE_BUZZ_BYTES = 8_000_000;

test("plugin.js compilado fica abaixo da meta de 3 MB", () => {
  const bundle = path.join(__dirname, "..", "..", "plugin.js");
  const size = fs.statSync(bundle).size;
  assert.ok(
    size < META_PACOTE_BYTES,
    `plugin.js tem ${size} bytes; meta nossa ${META_PACOTE_BYTES}; limite do Buzz ${LIMITE_BUZZ_BYTES}`
  );
});
