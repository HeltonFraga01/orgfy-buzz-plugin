// FM11: qualidade em números na Visão geral. Regras em qualidade.ts; aqui só desenho.
import type { Boletim, Indicador } from "./qualidade";
import { partesDoBoletim } from "./qualidade";

export const QUALIDADE_CSS = `
.oq-grade { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0; }
.oq-ind { min-width: 0; padding: 2px 16px; border-left: 1px solid var(--border); } .oq-ind:first-child { border-left: 0; padding-left: 0; }
.oq-nome { font-size: 12px; color: var(--muted-foreground); }
.oq-valor { display: flex; align-items: baseline; gap: 8px; margin: 3px 0 8px; font-size: 26px; font-weight: 600; letter-spacing: -.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }
.oq-valor small { font-size: 12px; font-weight: 600; letter-spacing: 0; }
.oq-valor[data-vazio="true"] { font-size: 14px; font-weight: 500; line-height: 28px; color: var(--muted-foreground); }
.oq-barras { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; height: 38px; align-items: end; }
.oq-barras i { display: block; border-radius: 3px 3px 1px 1px; min-height: 2px; background: var(--border-strong); transition: height .4s cubic-bezier(.2,.8,.2,1); }
.oq-barras i[data-hoje="true"] { background: var(--oq-cor); } .oq-barras i[data-n="0"] { background: var(--border); }
.oq-selo { display: inline-grid; grid-template-columns: repeat(4, 13px); gap: 3px; vertical-align: middle; cursor: help; }
.oq-selo i { height: 15px; border-radius: 3px; background: var(--border); }
.oq-selo i[data-t="done"] { background: var(--status-done); } .oq-selo i[data-t="waiting"] { background: var(--status-waiting); } .oq-selo i[data-t="failed"] { background: var(--status-failed); }
@media (max-width: 1080px) { .oq-grade { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 18px; } .oq-ind:nth-child(4) { border-left: 0; padding-left: 0; } }
`;

const n1 = (v: number, u: string) => `${u === "%" ? Math.round(v) : (Math.round(v * 10) / 10).toString().replace(".", ",")}${u}`;

export function renderSelo(h: any, b: Boletim | undefined) {
  const p = partesDoBoletim(b);
  const texto = p.map((x) => `${x.nome}: ${x.texto}`).join("\n");
  return h("span", { className: "oq-selo", role: "img", title: texto, "aria-label": texto }, p.map((x) => h("i", { key: x.id, "data-t": x.tom })));
}

export function renderQualidade(h: any, itens: Indicador[], medidoHa: string) {
  return h("section", { className: "ov-card", "data-qualidade": itens.length },
    h("style", null, QUALIDADE_CSS),
    h("h2", { className: "ov-tit" }, "Qualidade", h("small", null, itens.length ? `PRs que entraram em 7 dias, medido ${medidoHa}` : "")),
    itens.length === 0
      ? h("p", { className: "ov-mudo", style: { margin: 0 } }, "O boletim dos PRs ainda não foi medido neste Mac.")
      : h("div", { className: "oq-grade" }, itens.map((i) => {
          const teto = i.unidade === "%" ? 100 : Math.max(1, ...i.serie.map((s) => Math.abs(s.valor || 0)));
          const parado = i.mudou == null || Math.abs(i.mudou) < (i.unidade === "%" ? 1 : 0.05);
          const bom = !parado && (i.mudou! > 0) === (i.melhorSe === "sobe");
          return h("div", { key: i.id, className: "oq-ind", title: i.ajuda, style: { "--oq-cor": parado ? "var(--foreground)" : bom ? "var(--status-done)" : "var(--status-failed)" } },
            h("div", { className: "oq-nome" }, i.nome),
            h("div", { className: "oq-valor", "data-vazio": String(i.valor == null) }, i.valor == null ? "não medido" : n1(i.valor, i.unidade),
              i.valor != null && i.mudou != null && h("small", { style: { color: parado ? "var(--muted-foreground)" : bom ? "var(--status-done)" : "var(--status-failed)" }, title: "3 últimos dias contra os 4 anteriores" }, parado ? "estável" : `${bom ? "melhorou" : "piorou"} ${n1(Math.abs(i.mudou), i.unidade === "%" ? " pontos" : "").replace(/^(\d+) pontos$/, "$1 pontos")}`)),
            h("div", { className: "oq-barras", "aria-hidden": true }, i.serie.map((s, k) => h("i", { key: s.dia, "data-hoje": String(k === 6), "data-n": s.valor == null ? "0" : "1", title: `${s.dia}: ${s.valor == null ? "sem medição" : `${n1(s.valor, i.unidade)} em ${s.n} PRs`}`, style: { height: s.valor == null ? "2px" : `${Math.max(3, (Math.abs(s.valor) / teto) * 38)}px` } }))));
        })));
}
