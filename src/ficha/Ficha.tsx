// FM8: ficha do card. Tudo o que o Forgejo sabe dele, mais o que o agente está fazendo agora.
import { Corrigir, RefazerCi, type AcoesVivas } from "../overview/BlocosVivos";
import { duracao, nomeCurto, pedirAoForgejo, tituloLimpo } from "../overview/forgejo-vivo";
import { NOME_FASE, campo, lerMedidas, lerPassos, lerSecoes, percurso, semCampos, situacao, tempoPorFase, type Fase, type Ficha, type PrFicha, type Resumo, type Secao } from "./card";
import { FICHA_CSS } from "./estilo";
import { lerFluxo, tracado, type Fluxo } from "./fluxo";
import { blocos, emLinha } from "./texto";

const COR: Record<Fase, string> = { ideia: "var(--muted-foreground)", pronto: "var(--foreground)", andamento: "var(--primary)", revisao: "var(--status-running)", devolvido: "var(--status-waiting)", bloqueado: "var(--status-failed)", main: "var(--status-done)" };
const COR_CI: Record<string, string> = { success: "var(--status-done)", failure: "var(--status-failed)", error: "var(--status-failed)", pending: "var(--status-running)" };
export const longo = (s: number) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600); return d ? `${d} d${h ? ` ${h} h` : ""}` : duracao(s).replace(/ \d+s$/, ""); };
const hora = (s: number | null | undefined) => (s ? new Date(s * 1000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "") : "");
const bloco = (h: any, titulo: any, corpo: any, lado?: any) => h("section", { className: "fc-bl" }, h("h2", null, titulo, lado && h("small", null, lado)), corpo);
const chip = (h: any, r: Resumo) => h("a", { key: `${r.repo}#${r.numero}`, className: "fc-chip", "data-ok": String(r.fechado), href: r.url, target: "_blank", rel: "noopener noreferrer", title: r.titulo }, h("span", { className: "fc-num" }, `#${r.numero}`), h("span", { className: "fc-corta", style: { maxWidth: "340px" } }, tituloLimpo(r.titulo)));

export function renderPercurso(h: any, f: Ficha, agoraS: number) {
  const t = percurso(f, agoraS); if (!t.length) return null;
  const total = t.reduce((a, x) => a + x.ate - x.de, 0);
  return h("div", { className: "fc-perc", "data-percurso": t.length },
    h("div", { className: "fc-trilho", role: "img", "aria-label": tempoPorFase(t).map((x) => `${NOME_FASE[x.fase]}: ${longo(x.s)}`).join(", ") },
      t.map((x, i) => h("i", { key: i, "data-agora": String(!f.fechado && i === t.length - 1), title: `${NOME_FASE[x.fase]}: ${longo(x.ate - x.de)}, de ${hora(x.de)} a ${hora(x.ate)}`, style: { "--c": COR[x.fase], flex: `${Math.max(x.ate - x.de, total * 0.004)} 1 0` } }))),
    h("div", { className: "fc-leg" }, tempoPorFase(t).map((x) => h("span", { key: x.fase }, h("i", { className: "fc-ponto", style: { "--c": COR[x.fase] } }), NOME_FASE[x.fase], h("b", null, longo(x.s)), x.vezes > 1 && h("span", { className: "fc-mudo" }, `${x.vezes} vezes`)))));
}

export function renderFluxo(h: any, f: Fluxo) {
  return h("div", { className: "fc-fluxo" }, h("svg", { width: f.largura, height: f.altura, viewBox: `0 0 ${f.largura} ${f.altura}`, role: "img", "aria-label": `Fluxo com ${f.nos.length} passos`, "data-fluxo": f.nos.length },
    h("defs", null, h("marker", { id: "fc-seta", viewBox: "0 0 8 8", refX: 6, refY: 4, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, h("path", { d: "M0,0.5 L7,4 L0,7.5 z", fill: "var(--muted-foreground)" }))),
    f.ligas.map((l, i) => { const t = tracado(f, l); return h("path", { key: `l${i}`, d: t.d, fill: "none", stroke: l.volta ? "var(--status-waiting)" : "var(--muted-foreground)", strokeWidth: 1.4, strokeDasharray: l.volta ? "5 4" : undefined, opacity: 0.8, markerEnd: "url(#fc-seta)" }); }),
    f.nos.map((n) => h("g", { key: n.id, transform: `translate(${n.x},${n.y})` },
      n.decisao ? h("path", { d: `M12,0 H${n.w - 12} L${n.w},${n.h / 2} L${n.w - 12},${n.h} H12 L0,${n.h / 2} z`, fill: "color-mix(in srgb, var(--status-running) 16%, var(--background))", stroke: "var(--status-running)", strokeWidth: 1.4 }) : h("rect", { width: n.w, height: n.h, rx: 9, fill: "var(--background)", stroke: "var(--border-strong)", strokeWidth: 1.4 }),
      n.linhas.map((t, i) => h("text", { key: i, x: n.w / 2, y: n.h / 2 + 4 + (i - (n.linhas.length - 1) / 2) * 15, textAnchor: "middle", fontSize: 12, fill: "var(--foreground)" }, t)))),
    f.ligas.map((l, i) => { if (!l.rotulo) return null; const t = tracado(f, l), w = l.rotulo.length * 6.1 + 12, x = l.volta ? t.x + w / 2 + 5 + (f.ligas.filter((z) => z.volta).length - 1 - f.ligas.filter((z) => z.volta).indexOf(l)) * 12 : Math.min(Math.max(t.x, w / 2 + 2), f.largura - w / 2 - 2); return h("g", { key: `r${i}` }, h("rect", { x: x - w / 2, y: t.y - 9, width: w, height: 18, rx: 6, fill: "var(--card)", stroke: "var(--border)" }), h("text", { x, y: t.y + 4, textAnchor: "middle", fontSize: 11, fill: "var(--muted-foreground)" }, l.rotulo)); })));
}

export function renderDiff(h: any, trecho: string) {
  return h("div", { className: "fc-diff" }, trecho.split("\n").map((l, i) => h("div", { key: i, "data-t": /^[-+@]/.test(l) ? l[0] : " " }, l.startsWith("@@") ? l.replace(/^@@ -(\d+)[^+]*\+(\d+)\S* @@ ?/, "linha $2  ") : l || " ")));
}

/** Seção do card: pares "Chave: valor" viram tabela de definição; o resto, texto. */
export function renderSecao(h: any, texto: string, repo: string) {
  const pares: [string, string][] = [], linhas = texto.split("\n");
  for (const l of linhas) { const m = /^\s*[-*]\s+\*\*(.+?):?\*\*:?\s*(.*)$/.exec(l); if (m && m[2]) pares.push([m[1].replace(/:$/, ""), m[2]]); else if (pares.length && /^\s{2,}\S/.test(l)) pares[pares.length - 1][1] += " " + l.trim(); }
  const resto = pares.length > 1 ? semCampos(texto).split("\n").filter((l) => !/^\s{2,}\S/.test(l)).join("\n").trim() : texto;
  return h("div", null, pares.length > 1 && h("dl", { className: "fc-defs" }, pares.flatMap(([a, b], i) => [h("dt", { key: `a${i}` }, a), h("dd", { key: `b${i}` }, ...emLinha(h, b, repo))])), resto && blocos(h, resto, repo));
}

interface Ctx { h: any; f: Ficha; acoes: AcoesVivas; agoraS: number; aberto: Record<string, boolean>; virar: (k: string) => void; ir: (aba: string) => void; foto: (nome: string) => string | undefined; copiar: (t: string) => void }
const longoTexto = (c: Ctx, chave: string, corpo: any, grande: boolean) => c.h("div", null, c.h("div", { className: grande && !c.aberto[chave] ? "fc-dobra" : undefined }, corpo), grande && c.h("button", { type: "button", className: "fc-bt", onClick: () => c.virar(chave) }, c.aberto[chave] ? "Mostrar menos" : "Ler tudo"));

function cartaoPr(c: Ctx, p: PrFicha) {
  const { h, f } = c, rev = [...p.revisoes].reverse().find((r) => r.estado !== "COMMENT"), pediu = rev?.estado === "REQUEST_CHANGES";
  return h("div", { key: p.numero, className: "fc-pr" },
    h("div", { className: "fc-lin" }, h("a", { className: "fc-lk fc-num", href: p.url, target: "_blank", rel: "noopener noreferrer", style: { fontWeight: 650 } }, `#${p.numero}`), h("span", { className: "fc-corta", style: { flex: 1 }, title: p.titulo }, tituloLimpo(p.titulo)),
      h("span", { className: "fc-num" }, h("span", { style: { color: "var(--status-done)" } }, `+${p.arquivos.reduce((a, x) => a + x.mais, 0)}`), " ", h("span", { style: { color: "var(--status-failed)" } }, `−${p.arquivos.reduce((a, x) => a + x.menos, 0)}`)),
      h("button", { type: "button", className: "fc-bt", onClick: () => c.ir("codigo") }, `Ver ${p.arquivos.length === 1 ? "1 arquivo" : `${p.arquivos.length} arquivos`}`)),
    h("div", { className: "fc-checks" },
      p.ci.checks.map((x) => h("span", { key: x.nome, style: { "--c": COR_CI[x.estado] || "var(--border-strong)" } }, x.url ? h("a", { className: "fc-lk", style: { color: "inherit" }, href: x.url, target: "_blank", rel: "noopener noreferrer" }, x.nome.replace(/ \(.*\)$/, "")) : x.nome, h("span", { className: "fc-mudo" }, ` ${x.estado === "success" ? "passou" : x.estado === "pending" ? "rodando" : "falhou"}${x.duracao_s != null ? ` em ${duracao(x.duracao_s)}` : ""}`))),
      h("span", { style: { "--c": !rev ? "var(--border-strong)" : pediu ? "var(--status-waiting)" : "var(--status-done)" } }, !rev ? "Sem revisão ainda" : pediu ? "Mudança pedida" : "Aprovado", rev && h("span", { className: "fc-mudo" }, ` por ${rev.por}, ${hora(rev.em)}`)),
      p.aberto && h("span", { style: { "--c": p.conflito ? "var(--status-failed)" : "var(--status-done)" } }, p.conflito ? "Conflito com a main" : "Sem conflito"),
      p.mesclado && h("span", { style: { "--c": "var(--status-done)" } }, `Na main, ${hora(p.mesclado)}`)),
    p.aberto && (pediu || p.conflito || p.ci.estado === "failure") && h("div", { className: "ov-acoes", style: { marginTop: "12px" } }, Corrigir(h, p as any, c.acoes), RefazerCi(h, p as any, c.acoes)),
    rev?.texto && h("div", { className: "fc-laudo" }, longoTexto(c, `laudo-${p.numero}`, blocos(h, rev.texto, f.repo), rev.texto.length > 420)));
}

function abaResumo(c: Ctx, s: Secao[]) {
  const { h, f, agoraS } = c, pega = (...ks: string[]) => s.find((x) => ks.includes(x.chave));
  const objetivo = pega("objetivo", "problema", "ideia", "resultado"), problema = objetivo?.chave === "objetivo" ? null : pega("resultado", "o que fazer");
  const intro = s[0] && !s[0].nome ? s[0].texto.split("\n").filter((l) => !/^SÓ COMEÇAR/.test(l)).join("\n").trim() : "";
  const passos = lerPassos(pega("o que fazer", "o ciclo", "proposta de entregas")?.texto || ""), fazer = pega("o que fazer", "o ciclo", "proposta de entregas");
  const aceite = pega("aceite", "criterios de aceite", "meta e prova"), cmd = aceite && (campo(aceite.texto, "Comando") || /`([^`]*(?:pytest|pnpm|node |bash|\.sh)[^`]*)`/.exec(aceite.texto)?.[1] || ""), comando = String(cmd || "").replace(/^`([^`]+)`[\s\S]*$/, "$1");
  const quando = aceite && campo(aceite.texto, "Feito quando"), fonte = s.map((x) => /```mermaid\s*\n([\s\S]*?)```/.exec(x.texto)?.[1]).find(Boolean), fluxo = fonte ? lerFluxo(fonte) : null;
  const medidas = lerMedidas(objetivo ? campo(objetivo.texto, "Medida") : ""), vivo = f.sessao && !f.fechado && agoraS - f.sessao.visto < 900 ? f.sessao : null, mexidos = f.pasta?.mexidos || [], prontas = f.filhas.filter((x) => x.fechado).length;
  const risco = pega("risco", "risco a tratar antes"), fora = pega("anti-escopo", "nao fazer", "fora");
  return h("div", null,
    (vivo || (!f.fechado && mexidos.length > 0)) && h("section", { className: "fc-bl", "data-agente-agora": vivo?.agente || "" }, h("div", { className: "fc-agente" },
      vivo && h("span", { className: "ov-rosto", "data-vivo": "true" }, c.foto(vivo.agente) ? h("img", { src: c.foto(vivo.agente), alt: "" }) : vivo.agente.replace(/^OrgFy\s+/, "").slice(0, 2)),
      h("div", { style: { minWidth: 0, flex: 1 } }, h("div", { className: "fc-lin" }, h("strong", null, vivo ? `${vivo.agente} está neste card` : "Trabalho ainda não enviado"), vivo && h("span", { className: "fc-mudo", style: { marginLeft: "auto" } }, `visto há ${longo(Math.max(0, agoraS - vivo.visto)) || "instantes"}`)),
        vivo?.falas[0] && h("p", { className: "fc-fala" }, vivo.falas[0].texto.slice(0, 260)),
        mexidos.length > 0 && h("div", { className: "fc-mexe" }, h("span", { className: "fc-mudo", style: { alignSelf: "center", fontSize: "12px" } }, "Mexendo em"), mexidos.slice(0, 8).map((m) => h("span", { key: m.nome, className: "fc-chip", title: m.nome }, m.nome.replace(/\/$/, "").split("/").pop())), mexidos.length > 8 && h("span", { className: "fc-mudo" }, `e mais ${mexidos.length - 8}`))))),
    f.prs.length > 0 && bloco(h, f.prs.length === 1 ? "Pull request" : "Pull requests", [...f.prs].reverse().map((p) => cartaoPr(c, p))),
    (objetivo || intro) && bloco(h, objetivo?.nome || "Do que se trata", h("div", null, h("div", { className: "fc-lead" }, blocos(h, objetivo ? semCampos(objetivo.texto) || objetivo.texto : intro, f.repo)),
      medidas.length > 0 && h("div", { className: "fc-meds" }, medidas.map((m, i) => h("div", { key: i, className: "fc-med" }, h("div", null, m.rotulo), h("p", { "data-longo": String((m.de + m.para).length > 26) }, h("s", null, m.de), " → ", m.para)))))),
    f.mae && bloco(h, "Faz parte de", h("div", { className: "fc-mexe", style: { marginTop: 0 } }, chip(h, f.mae))),
    f.filhas.length > 0 && bloco(h, "Filhas", h("div", null, h("div", { className: "fc-prog" }, h("i", { style: { width: `${(prontas / f.filhas.length) * 100}%` } })), h("div", { className: "fc-mexe", style: { marginTop: 0 } }, f.filhas.map((x) => chip(h, x)))), `${prontas} de ${f.filhas.length} prontas`),
    f.antes.length > 0 && bloco(h, "Só começa depois de", h("div", { className: "fc-mexe", style: { marginTop: 0 } }, f.antes.map((x) => chip(h, x))), f.antes.every((x) => x.fechado) ? "tudo fechado, pode começar" : `falta ${f.antes.filter((x) => !x.fechado).length}`),
    problema && problema !== fazer && bloco(h, problema.nome, blocos(h, problema.texto, f.repo)),
    aceite && bloco(h, "Como saber que ficou pronto", h("div", null, quando ? h("p", { className: "fc-p" }, ...emLinha(h, quando, f.repo)) : !comando || aceite.texto.length < 900 ? blocos(h, aceite.texto, f.repo) : null, comando && h("div", { className: "fc-cmd" }, h("code", null, comando), h("button", { type: "button", className: "fc-bt", style: { padding: 0 }, onClick: () => c.copiar(comando) }, "Copiar")))),
    passos.length > 0 && bloco(h, fazer!.nome, longoTexto(c, "passos", h("ol", { className: "fc-passos" }, passos.map((p, i) => h("li", { key: i, "data-feito": String(p.feito === true) }, ...emLinha(h, p.texto, f.repo)))), passos.length > 5), `${passos.length} passos`),
    fluxo ? bloco(h, "Fluxo", renderFluxo(h, fluxo), "o pontilhado é o que volta") : fonte && bloco(h, "Fluxo", h("pre", { className: "fc-pre" }, fonte)),
    risco && bloco(h, "Risco", h("p", { className: "fc-p" }, ...emLinha(h, campo(risco.texto, "Risco principal") || risco.texto, f.repo))),
    fora && bloco(h, fora.nome, blocos(h, fora.texto, f.repo)),
    (() => { const usadas = new Set([objetivo, problema, fazer, aceite, risco, fora].filter(Boolean)), sobra = s.filter((x, i) => x.nome && x.texto && !usadas.has(x) && !(i === 0 && !x.nome) && !/^```mermaid[\s\S]*```$/.test(x.texto.replace(/<[^>]+>/g, "").trim()));
      return sobra.length > 0 && bloco(h, "Mais no card", h("div", null, sobra.map((x, i) => h("details", { key: i, className: "fc-sec" }, h("summary", null, x.nome), h("div", null, renderSecao(h, x.texto, f.repo)))))); })());
}

function abaCodigo(c: Ctx) {
  const { h, f } = c;
  if (!f.prs.length) return h("div", { className: "fc-vazio" }, f.pasta?.mexidos.length ? "O agente já mexeu em arquivos, mas ainda não abriu o PR." : "Ainda não há código. Ele aparece aqui quando o agente abrir o PR.");
  return [...f.prs].reverse().map((p) => { const maior = Math.max(1, ...p.arquivos.map((a) => a.mais + a.menos)); return h("section", { key: p.numero, className: "fc-bl" },
    h("h2", null, `PR #${p.numero}`, h("small", null, p.ramo)),
    p.arquivos.map((a, i) => h("details", { key: a.nome, className: "fc-sec fc-arq", open: i === 0 && Boolean(a.trecho) }, h("summary", null, h("span", { className: "fc-corta", style: { flex: 1, direction: "rtl", textAlign: "left" }, title: a.nome }, h("bdi", null, a.nome)), a.estado !== "changed" && h("span", { className: "fc-mudo" }, ({ added: "novo", deleted: "apagado", renamed: "renomeado" } as any)[a.estado] || a.estado), h("span", { className: "fc-num fc-mudo" }, `+${a.mais} −${a.menos}`), h("span", { className: "fc-barra", "aria-hidden": true }, h("i", { style: { width: `${(a.mais / maior) * 100}%` } }), h("b", { style: { width: `${(a.menos / maior) * 100}%` } }))),
      h("div", null, a.trecho ? renderDiff(h, a.trecho) : h("p", { className: "fc-mudo", style: { margin: 0 } }, a.nome === "plugin.js" ? "Pacote montado pela compilação. Leia os arquivos de src." : "Mudança grande demais ou sem texto. Abra no Forgejo.")))),
    p.commits.length > 0 && h("details", { className: "fc-sec" }, h("summary", null, p.commits.length === 1 ? "1 commit" : `${p.commits.length} commits`), h("div", null, p.commits.map((x) => h("div", { key: x.sha, className: "fc-lin", style: { padding: "4px 0" } }, h("code", { className: "fc-cod" }, x.sha), h("span", { className: "fc-corta", style: { flex: 1 } }, x.titulo), h("span", { className: "fc-mudo fc-num" }, hora(x.em))))))); });
}

export function linhaDoTempo(f: Ficha): { em: number; cor: string; titulo: string; texto?: string }[] {
  const e: { em: number; cor: string; titulo: string; texto?: string }[] = [];
  if (f.criado) e.push({ em: f.criado, cor: COR.ideia, titulo: `Card criado por ${f.autor}` });
  f.historico.forEach((x, i) => { if ((i === 0 && f.criado && Math.abs(x.em - f.criado) < 60) || (f.prs.length && (x.etapa === "revisao" || x.etapa === "devolvido"))) return; e.push({ em: x.em, cor: COR[x.etapa as Fase] || COR.ideia, titulo: `Foi para ${(NOME_FASE[x.etapa as Fase] || x.etapa).toLowerCase()}` }); });
  for (const x of f.conversa) if (x.em) e.push({ em: x.em, cor: "var(--foreground)", titulo: `${x.por} comentou`, texto: x.texto });
  for (const p of f.prs) {
    if (p.criado) e.push({ em: p.criado, cor: COR.revisao, titulo: `PR #${p.numero} aberto` });
    for (const r of p.revisoes) if (r.em) e.push({ em: r.em, cor: r.estado === "APPROVED" ? COR.main : r.estado === "COMMENT" ? COR.ideia : COR.devolvido, titulo: `${r.por} ${r.estado === "APPROVED" ? "aprovou" : r.estado === "COMMENT" ? "comentou" : "pediu mudança"} no PR #${p.numero}`, texto: r.texto });
    if (p.mesclado) e.push({ em: p.mesclado, cor: COR.main, titulo: `PR #${p.numero} entrou na main` });
  }
  return e.sort((a, b) => b.em - a.em);
}

function abaConversa(c: Ctx) {
  const { h, f } = c;
  return h("ol", { className: "fc-hist" }, linhaDoTempo(f).map((e, i) => h("li", { key: `${e.em}-${i}`, style: { "--c": e.cor } }, h("div", { className: "fc-lin" }, h("strong", { style: { fontWeight: e.texto ? 620 : 500 } }, e.titulo), h("span", { className: "fc-mudo fc-num", style: { marginLeft: "auto", fontSize: "12px" } }, hora(e.em))), e.texto && h("div", { style: { marginTop: "6px" } }, longoTexto(c, `t${e.em}-${i}`, blocos(h, e.texto, f.repo), e.texto.length > 500)))));
}

const abaCard = (c: Ctx, s: Secao[]) => c.h("div", null, s.filter((x) => x.texto).map((x, i) => c.h("details", { key: i, className: "fc-sec", open: true }, c.h("summary", null, x.nome || "Começo"), c.h("div", null, renderSecao(c.h, x.texto, c.f.repo)))));

export interface PropsFicha { ctx: any; id: string; tituloInicial: string; acoes: AcoesVivas; fotoDe: (nome: string) => string | undefined; avisar: (t: string) => void; onFechar: () => void }
export function renderFicha(h: any, p: { f: Ficha | null; erro: string | null; titulo: string; aba: string; agoraS: number; acoes: AcoesVivas; aberto: Record<string, boolean>; virar: (k: string) => void; ir: (a: string) => void; foto: (n: string) => string | undefined; copiar: (t: string) => void; onFechar: () => void }) {
  const { f } = p, sit = f && situacao(f, p.agoraS), s = f ? lerSecoes(f.corpo) : [], codigo = /^(F[A-Z]?\d+[A-Z0-9-]*)/.exec(f?.titulo || p.titulo)?.[1];
  const c: Ctx | null = f && { h, f, acoes: p.acoes, agoraS: p.agoraS, aberto: p.aberto, virar: p.virar, ir: p.ir, foto: p.foto, copiar: p.copiar };
  const abas: [string, string][] = f ? [["resumo", "Resumo"], ["codigo", `Código${f.prs.length ? ` ${f.prs.reduce((a, x) => a + x.arquivos.length, 0)}` : ""}`], ["conversa", `Histórico ${linhaDoTempo(f).length}`], ["card", "Card inteiro"]] : [];
  const mexer = f && !f.fechado && !f.prs.some((x) => x.aberto) && !f.filhas.length && !/\*\*Issue-mãe/.test(f.corpo) && !/— Mãe:/.test(f.titulo) && (f.etiquetas.includes("ideia") ? "liberar" : f.etiquetas.includes("pronto") ? "guardar" : null);
  return [h("header", { key: "t", className: "fc-topo" },
    h("div", { className: "fc-lin", style: { fontSize: "12.5px" } }, h("span", { className: "fc-num", style: { fontWeight: 650 } }, f ? `#${f.numero}` : ""), h("span", { className: "fc-lin fc-mudo", style: { flex: 1, gap: "14px" } }, [f && nomeCurto(f.repo), codigo, f?.etiquetas.find((e) => /^p\d$/.test(e))?.toUpperCase()].filter(Boolean).map((x) => h("span", { key: x, className: "fc-corta" }, x))),
      mexer && h("button", { type: "button", className: "of-btn", disabled: Boolean(p.acoes.ocupado), onClick: () => p.acoes.agir({ acao: mexer, repo: f!.repo, numero: f!.numero } as any) }, mexer === "liberar" ? "Liberar para agente" : "Guardar de volta"),
      f && h("a", { className: "of-btn", href: f.url, target: "_blank", rel: "noopener noreferrer", style: { textDecoration: "none" } }, "Abrir no Forgejo"), h("button", { type: "button", className: "fc-x", "aria-label": "Fechar", onClick: p.onFechar }, "×")),
    h("h1", { id: "fc-titulo" }, tituloLimpo(f?.titulo || p.titulo)),
    sit && h("div", { className: "fc-lin" }, h("i", { className: "fc-ponto", "data-vivo": String(Boolean(f!.sessao && !f!.fechado && p.agoraS - f!.sessao.visto < 900)), style: { "--c": COR[sit.fase] } }), h("span", { className: "fc-sit" }, sit.texto), sit.desde && h("span", { className: "fc-mudo fc-num" }, f!.fechado ? hora(sit.desde) : `há ${longo(p.agoraS - sit.desde)}`)),
    f && renderPercurso(h, f, p.agoraS),
    h("div", { className: "fc-abas", role: "tablist" }, abas.map(([k, n]) => h("button", { key: k, type: "button", role: "tab", className: "fc-aba", "aria-selected": String(p.aba === k), onClick: () => p.ir(k) }, n)))),
  h("div", { key: "c", className: "fc-corpo", role: "tabpanel" },
    p.erro && h("p", { role: "alert", style: { margin: "0 0 18px", color: "var(--status-waiting)" } }, f ? `${p.erro}. O que está na tela é da última leitura.` : `${p.erro}. Tentando de novo.`),
    !c ? !p.erro && h("div", { "aria-label": "Lendo o card no Forgejo" }, [92, 78, 85, 40, 88, 62].map((w, i) => h("div", { key: i, className: "fc-osso", style: { width: `${w}%`, height: i ? undefined : "22px" } })))
      : p.aba === "codigo" ? abaCodigo(c) : p.aba === "conversa" ? abaConversa(c) : p.aba === "card" ? abaCard(c, s) : abaResumo(c, s))];
}

export function criarFichaDoCard(React: any) {
  const h = React.createElement;
  return function FichaDoCard(p: PropsFicha) {
    const [f, setF] = React.useState(null as Ficha | null), [erro, setErro] = React.useState(null as string | null), [aba, setAba] = React.useState("resumo"), [aberto, setAberto] = React.useState({} as Record<string, boolean>), caixa = React.useRef(null as any);
    React.useEffect(() => {
      let vivo = true, t: any; const [r, n] = p.id.split("#"), repo = r.includes("/") ? r : `orgfy/${r}`;
      setF(null); setErro(null); setAba("resumo"); setAberto({});
      const ler = async () => {
        let logo = false;
        try { const d = await pedirAoForgejo(p.ctx, { acao: "ficha", repo, numero: Number(n) }); if (!vivo) return; if (d.ficha) setF(d.ficha); setErro(d.erro_leitura || null); logo = Boolean(d.coletando) || !d.ficha; }
        catch (e: any) { if (vivo) setErro(String(e?.message || e)); }
        if (vivo) t = setTimeout(ler, logo ? 2500 : 20000);
      };
      void ler(); caixa.current?.focus?.();
      return () => { vivo = false; clearTimeout(t); };
    }, [p.id]);
    const copiar = (t: string) => { void navigator.clipboard?.writeText(t).then(() => p.avisar("Comando copiado"), () => p.avisar("Não consegui copiar")); };
    return h(React.Fragment, null, h("style", null, FICHA_CSS), h("div", { className: "fc-fundo", onClick: p.onFechar }),
      h("aside", { className: "fc", role: "dialog", "aria-modal": "true", "aria-labelledby": "fc-titulo", tabIndex: -1, ref: caixa, onKeyDown: (e: any) => { if (e.key === "Escape") { e.stopPropagation(); p.onFechar(); } } },
        renderFicha(h, { f, erro, titulo: p.tituloInicial, aba, agoraS: Date.now() / 1000, acoes: p.acoes, aberto, virar: (k) => setAberto((x: any) => ({ ...x, [k]: !x[k] })), ir: setAba, foto: p.fotoDe, copiar, onFechar: p.onFechar })));
  };
}
