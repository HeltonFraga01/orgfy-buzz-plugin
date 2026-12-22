import test from "node:test";
import assert from "node:assert/strict";
import { FLUXO_PADRAO, abrirLista, blocos, lerFluxo, lerMedidas, lerPassos, lerSecoes, noAtual, percurso, situacao, tempoPorFase } from "../plugin.js";

const T = 1_797_900_000, base = { repo: "orgfy/orgfy", numero: 481, titulo: "FM6-X — pasta por card", fechado: false, etiquetas: ["andamento", "p0"], url: "u", corpo: "", autor: "agentes", criado: T, terminou: null, historico: [{ etapa: "ideia", em: T }], conversa: [], antes: [], mae: null, filhas: [], prs: [], pasta: null, sessao: null };
const pr = (x = {}) => ({ repo: "orgfy/orgfy", numero: 492, titulo: "FM6-X: pasta", ramo: "ponte/orgfy-orgfy-481", sha: "a", autor: "agentes", url: "u", criado: T + 100, mesclado: null, rotulos: [], aberto: true, corpo: "", conflito: false, ci: { estado: "success", checks: [{ nome: "orgfy/ci", estado: "success", duracao_s: 68, url: "u" }] }, revisoes: [], arquivos: [{ nome: "a/b.py", mais: 3, menos: 1, estado: "changed", trecho: "@@ -1 +1 @@\n-velho\n+novo" }], commits: [], ...x });
const V4 = `<!-- orgfy:card v4 -->
# X — y

## Objetivo
Levar a main ao app.
- **Medida:** passos manuais: 5 → 0; entrega sem backup: possível → impossível

## Aceite
- **Feito quando:** o teste passa
- **Comando:** \`python3 -m pytest -q testes/x.py\` → exit 0

## Escopo
### O que fazer
1. PREP: ler
   continua aqui.
2. RED

## Fluxo
\`\`\`mermaid
flowchart TD
  A["Com minhas palavras"] --> B{"CI"}
  B -- "vermelho" --> A
  B -->|verde| C["Merge"]
\`\`\`
`;

test("percurso soma o vaivém por etapa e para quando o card fecha", () => {
  const f = { criado: T, terminou: T + 1000, historico: [{ etapa: "andamento", em: T + 100 }, { etapa: "revisao", em: T + 300 }, { etapa: "devolvido", em: T + 400 }, { etapa: "revisao", em: T + 900 }, { etapa: "ideia", em: T + 5000 }] };
  const t = percurso(f, T + 99999);
  assert.equal(t[0].de, T); assert.equal(t.at(-1).ate, T + 1000);
  assert.deepEqual(tempoPorFase(t), [{ fase: "andamento", s: 300, vezes: 1 }, { fase: "revisao", s: 200, vezes: 2 }, { fase: "devolvido", s: 500, vezes: 1 }]);
});

test("card V4: medida, passos e fluxo com a volta marcada", () => {
  const s = lerSecoes(V4), de = (n) => s.find((x) => x.nome === n).texto;
  assert.deepEqual(lerMedidas("passos manuais: 5 → 0; entrega: possível → impossível"), [{ rotulo: "passos manuais", de: "5", para: "0" }, { rotulo: "entrega", de: "possível", para: "impossível" }]);
  assert.deepEqual(lerMedidas("tempo de 8 s para 5 s, medido por `x`"), [{ rotulo: "tempo", de: "8 s", para: "5 s" }]);
  assert.deepEqual(lerPassos(de("O que fazer")).map((p) => p.texto), ["PREP: ler continua aqui.", "RED"]);
  const f = lerFluxo(/```mermaid\n([\s\S]*?)```/.exec(de("Fluxo"))[1]);
  assert.deepEqual(f.nos.map((n) => [n.texto, n.decisao]), [["Com minhas palavras", false], ["CI", true], ["Merge", false]]);
  assert.deepEqual(f.ligas.map((l) => [l.de, l.para, l.rotulo, l.volta]), [["A", "B", "", false], ["B", "A", "vermelho", true], ["B", "C", "verde", false]]);
  assert.ok(f.nos.every((a) => f.nos.every((b) => a === b || a.y + a.h <= b.y || b.y + b.h <= a.y || a.x + a.w <= b.x || b.x + b.w <= a.x)), "caixas não se cobrem");
  assert.equal(lerFluxo("sequenceDiagram\nA->>B: x"), null);
});

test("a situação diz o que falta em cada momento", () => {
  const diz = (x) => situacao({ ...base, ...x }, T + 7200).texto;
  assert.equal(diz({ sessao: { agente: "OrgFy Atlas", visto: T + 7100, falas: [] } }), "OrgFy Atlas está trabalhando");
  assert.equal(diz({}), "Com agente, sem atividade nos últimos 15 minutos");
  const volta = { por: "esteira", estado: "REQUEST_CHANGES", texto: "x", em: T + 200, vale: true };
  assert.equal(diz({ prs: [pr({ revisoes: [{ ...volta, vale: false }, volta] })] }), "Voltou 2 vezes da revisão, espera conserto");
  assert.equal(diz({ prs: [pr({ ci: { estado: "failure", checks: [] } })] }), "CI vermelho no PR #492");
  assert.equal(diz({ prs: [pr({ revisoes: [{ ...volta, vale: false }] })] }), "PR #492 espera revisão");
  assert.equal(diz({ fechado: true, terminou: T + 9, prs: [pr({ aberto: false, mesclado: T + 8 })] }), "Na main pelo PR #492");
  assert.equal(diz({ etiquetas: ["ideia"], antes: [{ fechado: false }, { fechado: true }] }), "Ideia, espera 1 card fechar");
});

test("laudo numa linha só volta a ser lista; texto comum fica igual", () => {
  assert.equal(abrirLista("Faltam: 1. um ponto. 2. outro 3. fim"), "Faltam:\n1. um ponto.\n2. outro\n3. fim");
  assert.equal(abrirLista("versão 1.2 de 3 itens"), "versão 1.2 de 3 itens");
});

test("Mermaid vira desenho também no corpo do card; o que não dá para ler continua como texto", () => {
  const tags = (md) => { const t = []; blocos((n, p, ...f) => { t.push(n); return { n, f }; }, md, "orgfy/orgfy"); return t; };
  assert.ok(tags("```mermaid\nflowchart TD\n A[Um] --> B[Dois]\n```").includes("svg"));
  assert.deepEqual(tags("```mermaid\nsequenceDiagram\nA->>B: x\n```"), ["pre", "div"].filter((x) => tags("```\nx\n```").includes(x)));
});

test("o fluxo acende o passo em que o card está", () => {
  const f = lerFluxo(FLUXO_PADRAO), T = 1000;
  const pr = (estado, x = {}) => ({ aberto: true, mesclado: null, ci: { estado, checks: [], ...x.ci }, revisoes: x.rev ? [{ estado: x.rev, vale: true, em: T }] : [] });
  const em = (x) => { const a = noAtual({ fechado: false, etiquetas: [], prs: [], ...x }, f); return a && [f.nos.find((n) => n.id === a.id).texto, a.tom]; };
  assert.deepEqual(em({ etiquetas: ["pronto"] }), ["Card pronto, espera agente", "waiting"]);
  assert.deepEqual(em({ etiquetas: ["andamento"] }), ["GREEN: menor mudança", "running"]);
  assert.deepEqual(em({ prs: [pr("pending", { ci: { fase: "fila" } })] }), ["CI do Forgejo", "waiting"]);
  assert.deepEqual(em({ prs: [pr("pending", { ci: { fase: "rodando" } })] }), ["CI do Forgejo", "running"]);
  assert.deepEqual(em({ prs: [pr("failure")] }), ["CI do Forgejo", "failed"]);
  assert.deepEqual(em({ prs: [pr("success")] }), ["Robô revisor", "running"]);
  assert.deepEqual(em({ prs: [pr("success", { rev: "REQUEST_CHANGES" })] }), ["GREEN: menor mudança", "waiting"]);
  assert.deepEqual(em({ prs: [pr("success", { rev: "APPROVED" })] }), ["Merge automático na main", "done"]);
  assert.equal(em({ etiquetas: ["ideia"] }), null);
});
