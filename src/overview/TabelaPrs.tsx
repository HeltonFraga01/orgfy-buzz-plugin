// FM8-VISAO-GERAL-VIVA: tabela de PRs do Forgejo com busca, filtros e ações. Substitui a do placar em HTML.
import { ciPendente, duracao, estadoPr, nomeCurto, tituloLimpo, type PrVivo } from "./forgejo-vivo";
import type { Boletins } from "./qualidade";
import { renderSelo } from "./BlocoQualidade";
import { Corrigir, RefazerCi, type AcoesVivas } from "./BlocosVivos";

export type FiltroPr = "abertos" | "aprovados" | "fila" | "rodando" | "verde" | "vermelho" | "conflito" | "mesclados" | "todos";
const prComCiVermelho = (p: PrVivo) => p.ci?.estado === "failure" || p.ci?.estado === "error";
const REGRA_DO_FILTRO: Record<FiltroPr, (p: PrVivo) => boolean> = {
  abertos: (p) => !p.mesclado,
  aprovados: (p) => !p.mesclado && Boolean(p.revisao?.vale) && p.revisao?.estado === "APPROVED",
  fila: (p) => !p.mesclado && p.ci?.estado === "pending" && p.ci.fase !== "rodando",
  rodando: (p) => !p.mesclado && p.ci?.fase === "rodando",
  verde: (p) => !p.mesclado && p.ci?.estado === "success",
  vermelho: (p) => !p.mesclado && prComCiVermelho(p),
  conflito: (p) => !p.mesclado && Boolean(p.conflito),
  mesclados: (p) => Boolean(p.mesclado),
  todos: () => true,
};
const FILTROS_PR: Array<[FiltroPr, string]> = [["abertos", "Abertos"], ["aprovados", "Aprovados"], ["fila", "Na fila do CI"], ["rodando", "CI rodando"], ["verde", "CI verde"], ["vermelho", "CI vermelho"], ["conflito", "Conflito"], ["mesclados", "Mesclados em 7 dias"], ["todos", "Todos"]];

export function filtrarPrs(prs: PrVivo[], filtro: FiltroPr, busca: string): PrVivo[] {
  const termos = busca.toLowerCase().split(/\s+/).filter(Boolean);
  return prs
    .filter((p) => REGRA_DO_FILTRO[filtro](p) && termos.every((t) => `#${p.numero} ${p.titulo} ${p.autor} ${p.repo} ${p.ramo}`.toLowerCase().includes(t)))
    .sort((a, b) => Number(Boolean(a.mesclado)) - Number(Boolean(b.mesclado)) || (b.mesclado || b.criado || 0) - (a.mesclado || a.criado || 0));
}

export const TABELA_PRS_CSS = `
.ov-tb-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 10px 14px; }
.ov-busca { flex: 1 1 220px; min-width: 0; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-inset); color: var(--foreground); padding: 6px 11px; font: inherit; font-size: 12.5px; }
.ov-busca:focus-visible { outline: 2px solid var(--primary); outline-offset: 1px; }
.ov-chip { border: 1px solid var(--border); border-radius: 999px; background: transparent; color: var(--muted-foreground); padding: 4px 11px; font-size: 11.5px; cursor: pointer; font-variant-numeric: tabular-nums; }
.ov-chip:hover { color: var(--foreground); border-color: var(--border-strong); }
.ov-chip[aria-pressed="true"] { color: var(--foreground); background: var(--primary-soft); border-color: var(--primary-border); font-weight: 600; }
.ov-tb-rola { max-height: 460px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
.ov-tb { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.ov-tb th { position: sticky; top: 0; z-index: 1; background: var(--card); text-align: left; font-weight: 500; font-size: 11.5px; color: var(--muted-foreground); padding: 7px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; }
.ov-tb td { padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
.ov-tb .of-btn, .ov-tb .ov-sel { white-space: nowrap; }
.ov-tb th:first-child, .ov-tb td:first-child { padding-left: 14px; } .ov-tb tr:hover td { background: var(--bg-inset); }
`;

const dataCurta = (s: number | null) => (s ? new Date(s * 1000).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "") : "—");

export function renderTabelaPrs(h: any, p: { prs: PrVivo[]; filtro: FiltroPr; busca: string; onFiltro: (f: FiltroPr) => void; onBusca: (b: string) => void; acoes: AcoesVivas; boletins?: Boletins | null }) {
  const vistos = filtrarPrs(p.prs, p.filtro, p.busca);
  return h("div", { "data-tabela-prs": vistos.length },
    h("style", null, TABELA_PRS_CSS),
    h("div", { className: "ov-tb-topo" },
      h("input", { type: "search", className: "ov-busca", value: p.busca, placeholder: "Buscar por número, título, autor ou ramo", "aria-label": "Buscar PR", onChange: (e: any) => p.onBusca(e.target.value) }),
      FILTROS_PR.map(([id, nome]) => h("button", { key: id, type: "button", className: "ov-chip", "aria-pressed": p.filtro === id ? "true" : "false", onClick: () => p.onFiltro(id) }, `${nome} ${filtrarPrs(p.prs, id, "").length}`))),
    vistos.length === 0
      ? h("p", { className: "ov-mudo", style: { padding: "14px", margin: 0 } }, p.busca ? "Nenhum PR com essa busca neste filtro." : "Nenhum PR neste filtro.")
      : h("div", { className: "ov-tb-rola" }, h("table", { className: "ov-tb ov-num" },
          h("thead", null, h("tr", null, ["PR", "Título", "Situação", "Qualidade", "CI", "Mudança", "Tempo", "Criado", ""].map((t, i) => h("th", { key: i, scope: "col" }, t)))),
          h("tbody", null, vistos.slice(0, 150).map((pr) => {
            const e = pr.mesclado ? { rotulo: "na main", tom: "done", corrigir: false } : estadoPr(pr);
            const c = pr.ci?.checks[0];
            return h("tr", { key: `${pr.repo}#${pr.numero}` },
              h("td", { style: { whiteSpace: "nowrap" } }, h("a", { className: "ov-lk", href: pr.url, target: "_blank", rel: "noopener noreferrer", style: { fontWeight: 600, color: "var(--primary-text)" } }, `#${pr.numero}`), h("span", { className: "ov-mudo", style: { display: "block", fontSize: "11px" } }, nomeCurto(pr.repo))),
              h("td", { style: { minWidth: "220px" }, title: pr.titulo }, tituloLimpo(pr.titulo), h("span", { className: "ov-mudo", style: { display: "block", fontSize: "11px" } }, pr.autor)),
              h("td", { style: { whiteSpace: "nowrap" } }, h("span", { className: "of-pill", "data-tone": e.tom }, e.rotulo)),
              h("td", null, renderSelo(h, p.boletins?.prs[`${pr.repo}#${pr.numero}`])),
              h("td", { style: { whiteSpace: "nowrap" } }, c ? h("a", { className: "ov-lk", href: c.url, target: "_blank", rel: "noopener noreferrer", title: c.texto }, c.estado === "success" ? "passou" : c.estado === "pending" ? ciPendente(pr.ci) : "falhou", c.duracao_s != null && h("span", { className: "ov-mudo" }, ` em ${duracao(c.duracao_s)}`)) : h("span", { className: "ov-mudo" }, pr.mesclado ? "—" : "sem CI")),
              h("td", { style: { whiteSpace: "nowrap" } }, pr.mais == null ? "—" : h("span", null, h("span", { style: { color: "var(--status-done)" } }, `+${pr.mais}`), " ", h("span", { style: { color: "var(--status-failed)" } }, `−${pr.menos ?? 0}`))),
              h("td", { style: { whiteSpace: "nowrap" }, title: pr.mesclado ? "Da abertura até a main" : "Aberto há" }, pr.criado ? duracao((pr.mesclado || Date.now() / 1000) - pr.criado) : "—"),
              h("td", { className: "ov-mudo", style: { whiteSpace: "nowrap" } }, dataCurta(pr.criado)),
              h("td", null, !pr.mesclado && h("span", { className: "ov-acoes", style: { flexWrap: "nowrap" } }, e.corrigir && Corrigir(h, pr, p.acoes), RefazerCi(h, pr, p.acoes))));
          })))),
    vistos.length > 150 && h("p", { className: "ov-mudo", style: { padding: "8px 14px", margin: 0 } }, `Mostrando 150 de ${vistos.length}. Use a busca para achar os outros.`));
}
