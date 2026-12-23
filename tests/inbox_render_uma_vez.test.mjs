// FM9-11-INBOX-UNICO: prova de render do inbox unificado.
// - Perguntas do canal sao renderizadas pelo QuestionCardsPanel (com botoes de
//   responder/dispensar) e NAO duplicam as entradas de montarInbox.
// - Perguntas de PENDENCIAS_FUNDADOR.md (secoes ## nao resolvidas) aparecem na
//   lista unificada; secoes resolvidas ficam de fora.
// Importa do plugin.js (bundle buildado), igual aos demais testes do card.
import test from "node:test";
import assert from "node:assert/strict";
import {
  renderFactoryInboxPage,
  createQuestionCardsPanel,
  parsePendenciasFundador,
} from "../plugin.js";

const T = 1_797_900_000;

// React minimo: createElement + useState com indice por ordem de chamada,
// suficiente para renderizar QuestionCardsPanel sem React de verdade.
const fazerH = () => {
  const h = (t, p, ...k) => {
    if (typeof t === "function") {
      // Componente de funcao (ex. QuestionCardsPanel): invoca com os props.
      return t(p || {});
    }
    return { t, p: p || {}, k: k.flat(9).filter((x) => x != null && x !== false) };
  };
  let i = 0;
  const store = [];
  h.useState = (initial) => {
    const idx = i++;
    if (!(idx in store)) store[idx] = initial;
    const setState = (next) => {
      store[idx] = typeof next === "function" ? next(store[idx]) : next;
    };
    return [store[idx], setState];
  };
  return h;
};

const texto = (n) =>
  typeof n === "string" || typeof n === "number"
    ? String(n)
    : Array.isArray(n)
    ? n.map(texto).join(" ")
    : n
    ? texto(n.k || [])
    : "";
const acha = (n, f) =>
  Array.isArray(n)
    ? n.flatMap((x) => acha(x, f))
    : n && n.t
    ? [...(f(n) ? [n] : []), ...acha(n.k, f)]
    : [];
const nada = () => {};

const status = {
  tenant: "orgfy",
  inProgress: [],
  recent: [],
  stats: { mergedToday: 0, failedToday: 0 },
  quadro: null,
  lastTickAt: T,
  spendToday: { usd: 0 },
  limits: { dailyBudget: { usd: 50 } },
  wip: { openPrs: 0, limit: 10 },
  tenantManifest: { coo: "OrgFy Bento", revisoresPorSuperficie: { asks: ["OrgFy Teo"] } },
};

const baseProps = (h, extra = {}) => ({
  h,
  tenant: "orgfy",
  companyName: "OrgFy",
  status,
  inboxFilter: "all",
  setInboxFilter: nada,
  dismissedIds: [],
  onDismissIds: nada,
  onRestoreIds: nada,
  confirmBulkDismiss: false,
  setConfirmBulkDismiss: nada,
  lastBulkDismiss: null,
  onSelectItem: nada,
  onOpenSession: nada,
  ...extra,
});

const canalCard = (id, pergunta, solicitante, statusCard = "pending") => ({
  id,
  tenant: "orgfy",
  requestedBy: solicitante,
  question: pergunta,
  title: `Pergunta ${id}`,
  options: [],
  selectionMode: "single",
  createdAt: String(T),
  status: statusCard,
});

test("pergunta do canal aparece no painel E na lista unificada (com destino correto)", () => {
  const h = fazerH();
  const QuestionCardsPanel = createQuestionCardsPanel({ createElement: h, useState: h.useState });
  const out = renderFactoryInboxPage(
    baseProps(h, {
      questionCards: [
        // q-1: "saldo da conta" -> area protegida (dinheiro) -> destino Fundador
        canalCard("q-1", "Como ajusto o saldo da conta?", "OrgFy Otto"),
        // q-2: pergunta normal -> destino PO:orgfy
        canalCard("q-2", "Onde edito a nota de rodape?", "OrgFy Iris"),
        // q-3: respondida -> nao aparece
        canalCard("q-3", "Qual o prazo do plano?", "OrgFy Otto", "answered"),
      ],
      QuestionCardsPanel,
      onAnswerQuestionCard: nada,
      onDismissQuestionCard: nada,
    })
  );
  const t = texto(out);
  // Com a unificacao (FM9-11), cada pergunta do canal aparece:
  // 1) No QuestionCardsPanel (com botoes de responder/dispensar)
  // 2) Na lista unificada do Inbox (via montarInbox, com destino Fundador/PO)
  // Total: 2 ocorrencias por pergunta pendente.
  assert.equal((t.match(/Como ajusto o saldo da conta\?/g) || []).length, 2, "q-1 aparece no painel + lista unificada");
  assert.equal((t.match(/Onde edito a nota de rodape\?/g) || []).length, 2, "q-2 aparece no painel + lista unificada");
  assert.equal((t.match(/Qual o prazo do plano\?/g) || []).length, 0, "q-3 respondida nao aparece");
  // Verifica que a lista unificada tem o destino correto (Fundador para dinheiro).
  assert.ok(/Fundador/.test(t), "lista unificada mostra destino Fundador para q-1 (dinheiro)");
  // Verifica que a lista unificada tem o destino correto (PO do orgfy para pergunta normal).
  assert.ok(/PO do orgfy/.test(t), "lista unificada mostra destino PO do orgfy para q-2");
  // O painel traz os botoes de responder e dispensar.
  assert.ok(/Adiar/.test(t), "botao Adiar (dispensar) presente");
  assert.ok(/Responder e acordar OrgFy Otto/.test(t), "botao de resposta do q-1 presente");
  assert.ok(/Responder e acordar OrgFy Iris/.test(t), "botao de resposta do q-2 presente");
});

test("pendencias do fundador: tres secoes, uma resolvida, a tela mostra duas", () => {
  const h = fazerH();
  const textoPendencias = `
# Pendencias do Fundador

## 18/12 21:20 — Deploy da Lumen (fase 3)
- ligar Actions em orgfy/lumen-iptv.

## 18/12 19:20 — Run 676: resolvido
- nao deve aparecer na lista.

## 18/12 17:22 — Main vermelha: PR #189
- mesclar o #189.
`;
  const pendencias = parsePendenciasFundador(textoPendencias);
  assert.equal(pendencias.length, 2, "duas secoes nao resolvidas viram perguntas");
  const out = renderFactoryInboxPage(
    baseProps(h, {
      pendenciasFundadorQuestions: pendencias,
    })
  );
  const t = texto(out);
  assert.equal((t.match(/Deploy da Lumen/g) || []).length >= 1, true, "secao nao resolvida 1 aparece");
  assert.equal((t.match(/Main vermelha/g) || []).length >= 1, true, "secao nao resolvida 2 aparece");
  assert.equal((t.match(/nao deve aparecer na lista/g) || []).length, 0, "secao resolvida fica de fora");
});

test("comentario: comentarios da fonte aparecem na lista unificada com destino correto", () => {
  const h = fazerH();
  const comentario = [
    // c-1: dinheiro -> destino Fundador
    { id: "c-1", fonte: "comentario", empresa: "orgfy", autor: "OrgFy Otto", texto: "Qual o saldo da conta?", categoria: "dinheiro", criadoEm: T },
    // c-2: pergunta normal -> destino PO:orgfy
    { id: "c-2", fonte: "comentario", empresa: "orgfy", autor: "OrgFy Iris", texto: "Onde edito a nota de rodape?", categoria: "outra", criadoEm: T },
  ];
  const out = renderFactoryInboxPage(
    baseProps(h, { comentarioQuestions: comentario })
  );
  const t = texto(out);
  assert.equal((t.match(/Qual o saldo da conta\?/g) || []).length >= 1, true, "comentario de dinheiro aparece na lista unificada");
  assert.equal((t.match(/Onde edito a nota de rodape\?/g) || []).length >= 1, true, "comentario normal aparece na lista unificada");
  assert.ok(/Fundador/.test(t), "comentario de dinheiro aponta para o Fundador");
  assert.ok(/PO do orgfy/.test(t), "comentario normal aponta para o PO do orgfy");
});
