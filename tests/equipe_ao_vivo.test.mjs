import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emOrdem, equipeAoVivo, fraseDoPasso, haQuanto, semCobrir } from "../plugin.js";

const passo = (toolName, toolTarget) => fraseDoPasso({ toolName, toolTarget, stepLabel: toolTarget ? `${toolName} · ${toolTarget}` : toolName, startedAt: 0 }).frase;
const pessoa = (chave, estado, desde, x = {}) => ({ chave, nome: `OrgFy ${chave}`, estado, desde, turnos: [{ stepLabel: "Thinking", toolName: "Thinking", startedAt: desde }], ...x });
const h = (tag, props, ...filhos) => ({ tag, props: props ?? {}, filhos: filhos.flat(Infinity).filter((f) => f || f === 0) });
const nos = (n) => (typeof n === "object" ? [n, ...n.filhos.flatMap(nos)] : []), texto = (n) => (typeof n === "object" ? n.filhos.map(texto).join(" ") : String(n));
const painel = (gente, x = {}) => equipeAoVivo(h, { gente, total: 16, aberto: true, foco: null, escolhido: null, abrir() {}, aponta() {}, escolhe() {}, acoes: { conversa() {}, atividade() {}, dispensa() {} }, ...x });

describe("Equipe ao vivo", () => {
  it("diz em português o que o agente faz, e não inventa quando não conhece", () => {
    assert.deepEqual([passo("Thinking"), passo("Writing reply"), passo("shell", "cd ~/x && node --test a.mjs"), passo("Bash", "git push forgejo"), passo("shell", "python3 x.py"), passo("edit", "a.ts")],
      ["Pensando", "Escrevendo a resposta", "Rodando os testes", "Enviando o trabalho", "Rodando um comando", "Editando um arquivo"]);
    assert.equal(passo("ferramenta_nova", "alvo"), "ferramenta_nova · alvo");
    assert.equal(fraseDoPasso({ state: "error", stepLabel: "Erro: limite de uso", startedAt: 0 }).frase, "limite de uso");
  });

  it("erro vem primeiro, depois resposta para ler, depois quem trabalha há mais tempo", () => {
    const gente = [pessoa("a", "trabalhando", 50), pessoa("b", "pronto", 90), pessoa("c", "trabalhando", 10), pessoa("d", "erro", 99)];
    assert.deepEqual(emOrdem(gente).map((p) => p.chave), ["d", "b", "c", "a"]);
    assert.deepEqual([haQuanto(0, 42_000), haQuanto(0, 180_000), haQuanto(0, 4_140_000)], ["42 s", "3 min", "1h09"]);
  });

  it("mostra todos, com rosto ou iniciais, e as ações só em quem foi aberto", () => {
    const gente = [pessoa("Lia", "trabalhando", 1, { foto: "x.png" }), pessoa("Teo", "pronto", 2)], tela = painel(gente, { escolhido: "Teo" });
    assert.deepEqual(nos(tela).filter((n) => n.props["data-pessoa"]).map((n) => n.props["data-pessoa"]), ["Teo", "Lia"]);
    assert.ok(nos(tela).some((n) => n.tag === "img" && n.props.src === "x.png") && texto(tela).includes("OT"));
    assert.ok(texto(tela).includes("Abrir resposta") && !texto(tela).includes("Conversa"));
    assert.match(texto(painel([])), /Ninguém trabalhando agora/);
    assert.equal(nos(painel(gente, { aberto: false })).filter((n) => n.props.className === "eq-pino").length, 2, "fechado, sobram os rostos");
  });

  it("marcas próximas não se cobrem, e a mais perto de quem olha não sai do lugar", () => {
    const m = Array.from({ length: 14 }, (_, i) => ({ x: 100 + (i % 5) * 12, y: 200 + (i % 4) * 7, w: 34, h: 18 })), sobe = semCobrir(m), fim = m.map((p, i) => ({ ...p, y: p.y - sobe[i] }));
    assert.equal(Math.min(...sobe), 0);
    for (const [i, a] of fim.entries()) for (const b of fim.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 34 || Math.abs(a.y - b.y) >= 18, `${i} coberta`);
    assert.deepEqual(semCobrir([{ x: 0, y: 0, w: 34, h: 18 }, { x: 80, y: 0, w: 34, h: 18 }]), [0, 0]);
  });
});
