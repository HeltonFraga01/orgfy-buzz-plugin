// RED — FM6-PLUGIN-WAKE-OUTBOX (escrito antes de src/services/wake-outbox-bridge.ts)
// Critérios de aceite do card: (a) wake válido consome o arquivo, (b) wake com erro preserva o arquivo,
// (c) JSON sem args[0] ou card_id isolado como inválido.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { consumirOutboxWakes } from "./wake-outbox-bridge.ts";

const fsNode = await import("node:fs/promises");

function fsAdaptor() {
  return {
    listar: (d) => fsNode.readdir(d),
    ler: (c) => fsNode.readFile(c, "utf8"),
    remover: (c) => fsNode.unlink(c),
    mkdir: (d, { recursive } = {}) => fsNode.mkdir(d, { recursive }),
    renomear: (de, para) => fsNode.rename(de, para),
  };
}

async function fazerOutbox() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "wake-ob-"));
  const outbox = path.join(root, "wake_outbox");
  await fs.mkdir(outbox, { recursive: true });
  return { root, outbox };
}

async function arquivoExiste(caminho) {
  try {
    await fs.access(caminho);
    return true;
  } catch {
    return false;
  }
}

test("(a) wake válido: consome arquivo, bindContextFn (worktree presente) e wake(key, {channel, root, text}) 2-args sem current com keepAwake preservado", async () => {
  const { outbox } = await fazerOutbox();
  await fs.writeFile(
    path.join(outbox, "card-1.json"),
    JSON.stringify({
      card_id: "card-1",
      args: ["agente-alfa", { channel_id: "canal-x", root_id: "raiz-x", texto: "despacho um", keepAwake: true }],
    })
  );

  const ordem = [];
  const res = await consumirOutboxWakes(outbox, { fs: fsAdaptor(),
    worktreePresente: true,
    bindContextFn: (cardId) => ordem.push(["bind", cardId]),
    wakeFn: (key, wake) => ordem.push(["wake", key, wake]),
  });

  assert.deepEqual(res, {
    ok: true,
    processados: 1,
    consumidos: [{ arquivo: "card-1.json", card_id: "card-1" }],
    invalidos: [],
    falhas: [],
  });
  assert.deepEqual(ordem, [
    ["bind", "card-1"],
    ["wake", "agente-alfa", { channel: "canal-x", root: "raiz-x", text: "despacho um", keepAwake: true }],
  ]);
  assert.ok(!("current" in ordem[1][2]), "wake não deve conter campo current");
  assert.strictEqual(await arquivoExiste(path.join(outbox, "card-1.json")), false);
  await fs.rm(path.dirname(outbox), { recursive: true, force: true });
});

test("(a) wake sem keepAwake no payload: wake sem o campo keepAwake e arquivo consumido", async () => {
  const { outbox, root } = await fazerOutbox();
  await fs.writeFile(
    path.join(outbox, "card-2.json"),
    JSON.stringify({ card_id: "card-2", args: ["agente-beta", { channel_id: "c", root_id: "r", texto: "x" }] })
  );

  const wakeChamadas = [];
  const res = await consumirOutboxWakes(outbox, { fs: fsAdaptor(),
    worktreePresente: false,
    wakeFn: (key, wake) => wakeChamadas.push([key, wake]),
  });

  assert.deepEqual(res.ok, true);
  assert.deepEqual(res.consumidos, [{ arquivo: "card-2.json", card_id: "card-2" }]);
  assert.deepEqual(wakeChamadas, [["agente-beta", { channel: "c", root: "r", text: "x" }]]);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "card-2.json")), false);
  await fs.rm(root, { recursive: true, force: true });
});

test("(b) erro em wakeFn preserva o arquivo no outbox e registra falha no retorno", async () => {
  const { outbox } = await fazerOutbox();
  await fs.writeFile(
    path.join(outbox, "card-3.json"),
    JSON.stringify({ card_id: "card-3", args: ["agente-gama", { channel_id: "c", root_id: "r", texto: "x" }] })
  );

  const bindChamadas = [];
  const res = await consumirOutboxWakes(outbox, { fs: fsAdaptor(),
    worktreePresente: true,
    bindContextFn: (cardId) => bindChamadas.push(cardId),
    wakeFn: () => {
      throw new Error("runner fora do ar");
    },
  });

  assert.deepEqual(res.ok, false);
  assert.deepEqual(res.consumidos, []);
  assert.deepEqual(res.invalidos, []);
  assert.deepEqual(res.falhas, [{ arquivo: "card-3.json", card_id: "card-3", erro: "runner fora do ar" }]);
  assert.deepEqual(bindChamadas, ["card-3"], "bindContext roda antes do wake e não é desfeito pelo erro do wake");
  assert.strictEqual(await arquivoExiste(path.join(outbox, "card-3.json")), true);
  await fs.rm(path.dirname(outbox), { recursive: true, force: true });
});

test("(c) JSON sem card_id ou sem args[0] isolado como inválido sem chamar wakeFn", async () => {
  const { outbox } = await fazerOutbox();
  await fs.writeFile(path.join(outbox, "sem-card.json"), JSON.stringify({ args: ["x", { channel_id: "c", root_id: "r", texto: "x" }] }));
  await fs.writeFile(path.join(outbox, "sem-args.json"), JSON.stringify({ card_id: "card-x", args: [] }));
  await fs.writeFile(path.join(outbox, "lixo.json"), "não é json");

  let wakeChamou = false;
  const res = await consumirOutboxWakes(outbox, { fs: fsAdaptor(),
    worktreePresente: true,
    bindContextFn: () => {},
    wakeFn: () => {
      wakeChamou = true;
    },
  });

  assert.deepEqual(res.ok, false);
  assert.deepEqual(res.processados, 3);
  assert.deepEqual(res.consumidos, []);
  assert.deepEqual(res.invalidos.sort((a, b) => a.arquivo.localeCompare(b.arquivo)), [
    { arquivo: "lixo.json", motivo: "json_invalido" },
    { arquivo: "sem-args.json", card_id: "card-x", motivo: "sem_card_id_ou_args0_ou_wake_invalido" },
    { arquivo: "sem-card.json", motivo: "sem_card_id_ou_args0_ou_wake_invalido" },
  ]);
  assert.deepEqual(res.falhas, []);
  assert.strictEqual(wakeChamou, false);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "sem-card.json")), false);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "sem-args.json")), false);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "lixo.json")), false);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "invalidos", "sem-card.json")), true);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "invalidos", "sem-args.json")), true);
  assert.strictEqual(await arquivoExiste(path.join(outbox, "invalidos", "lixo.json")), true);
  await fs.rm(path.dirname(outbox), { recursive: true, force: true });
});

test("(d) outbox ausente não consome nada e não falha", async () => {
  const { root } = await fazerOutbox();
  const fora = path.join(root, "nao_existe");
  const res = await consumirOutboxWakes(fora, { fs: fsAdaptor(), wakeFn: () => { throw new Error("não deve chamar"); } });
  assert.deepEqual(res, { ok: true, processados: 0, consumidos: [], invalidos: [], falhas: [] });
  await fs.rm(root, { recursive: true, force: true });
});
