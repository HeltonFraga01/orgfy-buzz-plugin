import test from "node:test";
import assert from "node:assert/strict";
import { lerFluxo, lerMedidas, lerPassos, lerSecoes, linhaDoTempo, percurso, renderFicha, situacao, tempoPorFase } from "../plugin.js";

const T = 1_797_900_000, base = { repo: "orgfy/orgfy", numero: 481, titulo: "FM6-X — pasta por card", fechado: false, etiquetas: ["andamento", "p0"], url: "u", corpo: "", autor: "agentes", criado: T, terminou: null, historico: [{ etapa: "ideia", em: T }], conversa: [], antes: [], mae: null, filhas: [], prs: [], pasta: null, sessao: null };
const pr = (x = {}) => ({ repo: "orgfy/orgfy", numero: 492, titulo: "FM6-X: pasta", ramo: "ponte/orgfy-orgfy-481", sha: "a", autor: "agentes", url: "u", criado: T + 100, mesclado: null, rotulos: [], aberto: true, corpo: "", conflito: false, ci: { estado: "success", checks: [{ nome: "orgfy/ci", estado: "success", duracao_s: 68, url: "u" }] }, revisoes: [], arquivos: [{ nome: "a/b.py", mais: 3, menos: 1, estado: "changed", trecho: "@@ -1 +1 @@\n-velho\n+novo" }], commits: [], ...x });
const h = (t, p, ...k) => ({ t, p: p || {}, k: k.flat(9).filter((x) => x != null && x !== false) });
const texto = (n) => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(texto).join(" ") : texto(n?.k || []));
const acha = (n, f) => (Array.isArray(n) ? n.flatMap((x) => acha(x, f)) : n?.t ? [...(f(n) ? [n] : []), ...acha(n.k, f)] : []);
const nada = () => {};
const ficha = (f, aba = "resumo", mais = {}) => renderFicha(h, { f, erro: null, titulo: "", aba, agoraS: T + 7200, acoes: { ocupado: null, agir: nada, livres: ["OrgFy Ravi"] }, aberto: {}, virar: nada, ir: nada, foto: () => undefined, copiar: nada, onFechar: nada, ...mais });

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

test("resumo mostra agente, PR, medida, aceite, passos e fluxo do card", () => {
  const f = { ...base, corpo: V4, prs: [pr()], sessao: { agente: "OrgFy Atlas", visto: T + 7190, falas: [{ em: T, texto: "19 testes passam" }] }, pasta: { caminho: "/x", ramo: "r", mexidos: [{ estado: "M", nome: "a/pasta_do_card.py" }] } };
  const o = ficha(f), t = texto(o);
  for (const x of ["19 testes passam", "pasta_do_card.py", "passou em 1m 08s", "impossível", "python3 -m pytest -q testes/x.py", "continua aqui.", "Com minhas palavras"]) assert.ok(t.includes(x), x);
  assert.equal(acha(o, (n) => n.p["data-fluxo"] === 3).length, 1);
  assert.equal(acha(o, (n) => n.p["data-percurso"]).length, 1);
});

test("código colore a diferença, histórico junta tudo e nada quebra sem PR", () => {
  const f = { ...base, conversa: [{ por: "agentes", em: T + 50, texto: "**oi** em #12" }], prs: [pr({ revisoes: [{ por: "esteira", estado: "APPROVED", texto: "ok", em: T + 500, vale: true }] })] };
  assert.deepEqual(acha(ficha(f, "codigo"), (n) => n.p["data-t"]).map((n) => n.p["data-t"]), ["@", "-", "+"]);
  assert.deepEqual(linhaDoTempo(f).map((e) => e.titulo), ["esteira aprovou no PR #492", "PR #492 aberto", "agentes comentou", "Card criado por agentes"]);
  assert.ok(acha(ficha(f, "conversa"), (n) => n.t === "a").some((a) => a.p.href.endsWith("/orgfy/orgfy/issues/12")));
  for (const aba of ["resumo", "codigo", "conversa", "card"]) assert.ok(ficha(base, aba));
  assert.ok(ficha(null, "resumo", { erro: "Sem conexão com o Forgejo" }));
});

test("botão de liberar só em ideia de verdade, nunca em card-mãe", () => {
  const tem = (x) => texto(ficha({ ...base, etiquetas: ["ideia"], ...x })).includes("Liberar para agente");
  assert.equal(tem({}), true); assert.equal(tem({ corpo: "**Issue-mãe.** Não recebe" }), false); assert.equal(tem({ filhas: [{ numero: 1, titulo: "t", fechado: false, etiquetas: [], url: "u", repo: "orgfy/orgfy" }] }), false); assert.equal(tem({ etiquetas: ["andamento"] }), false);
});
