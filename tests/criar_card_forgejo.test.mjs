import { describe, it } from "node:test";
import assert from "node:assert/strict";

// SPECSFY: FM12-4 (AC-010 chama o comando certo; AC-011 erro do lint por campo e nada criado; AC-012 comando ausente não finge sucesso)
import { criarCardNoForgejo } from "../plugin.js";

const ARQUIVO = "cards/FM12-4-CRIAR-CARD-NO-FORGEJO.md";
const AUTOR = "OrgFy Bento";

function spawnFake(resposta) {
  let chamadas = [];
  const spawn = (cmd, opts = {}) => {
    chamadas.push({ cmd, args: opts.args, cwd: opts.cwd });
    // entrega os chunks síncronamente, antes de exited resolver, para que a
    // saida esteja preenchida quando await proc.exited retornar.
    if (opts.onStdout) (resposta.onStdout || []).forEach((s) => opts.onStdout(s));
    if (opts.onStderr) (resposta.onStderr || []).forEach((s) => opts.onStderr(s));
    const proc = { exited: Promise.resolve(resposta.codigo) };
    return proc;
  };
  spawn.chamadas = chamadas;
  return spawn;
}

describe("criarCardNoForgejo (FM12-4)", () => {
  it("AC-010: chama o comando certo e devolve o card criado", async () => {
    const ctx = { host: { spawn: spawnFake({ codigo: 0, onStdout: ["Card criado: #64 - Criar card pelo app"] }) } };
    const res = await criarCardNoForgejo(ctx, { arquivo: ARQUIVO, autor: AUTOR });
    assert.equal(res.ok, true, `esperava ok, recebeu: ${JSON.stringify(res)}`);
    assert.equal(res.code, "OK");
    assert.ok(res.criado, "deveria devolver o card criado");
    assert.equal(res.criado.numero, 64);
    assert.equal(res.criado.titulo, "Criar card pelo app");
    const [ch] = ctx.host.spawn.chamadas;
    assert.equal(ch.cmd, "python3");
    assert.ok(ch.args.includes("-m"), "deve chamar python3 -m");
    assert.ok(ch.args.includes("ferramentas.kanban.card"), "deve usar o modulo kanban.card");
    assert.ok(ch.args.includes("criar"), "deve invocar o subcomando criar");
    assert.ok(ch.args.includes("--aplicar"), "deve aplicar (gravar no Forgejo), nao apenas simular");
    assert.ok(ch.args.includes("--por") && ch.args.includes(AUTOR), "deve passar o autor");
    assert.ok(ch.args.includes(ARQUIVO), "deve passar o arquivo do card");
  });

  it("AC-011: erro do lint aparece por campo e nada e criado", async () => {
    const saidaLint = "card-lint falhou:\nTitulo nao encontrado (linha #)\nPrioridade obrigatoria (p0..p3)\n";
    const ctx = { host: { spawn: spawnFake({ codigo: 1, onStdout: [saidaLint] }) } };
    const res = await criarCardNoForgejo(ctx, { arquivo: ARQUIVO, autor: AUTOR });
    assert.equal(res.ok, false, "nao deve criar quando o lint falha");
    assert.equal(res.code, "LINT_FALHOU");
    assert.ok(res.message.includes("Titulo nao encontrado"), "o erro do lint deve aparecer na mensagem");
    assert.equal(res.criado, undefined, "nada criado quando o lint falha");
  });

  it("AC-012: comando ausente nao finge sucesso", async () => {
    const ctx = {
      host: {
        spawn: () => {
          throw new Error("python3: comando nao encontrado");
        },
      },
    };
    const res = await criarCardNoForgejo(ctx, { arquivo: ARQUIVO, autor: AUTOR });
    assert.equal(res.ok, false, "comando ausente nao finge sucesso");
    assert.equal(res.code, "COMANDO_NAO_DISPONIVEL");
    assert.equal(res.criado, undefined);
  });

  it("AC-010: sem spawn no host, retorna erro sem fingir sucesso", async () => {
    const ctx = {};
    const res = await criarCardNoForgejo(ctx, { arquivo: ARQUIVO, autor: AUTOR });
    assert.equal(res.ok, false);
    assert.equal(res.code, "HOST_SEM_SPAWN");
  });
});
