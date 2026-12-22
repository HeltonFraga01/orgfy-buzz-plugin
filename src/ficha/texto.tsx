// FM8: Markdown dos cards e comentários do Forgejo, sem HTML cru.
import { lerFluxo, renderFluxo } from "./fluxo";

const NO_TEXTO = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s)<>`]+)|(?<![\w/])#(\d{1,5})\b/g;
export function emLinha(h: any, texto: string, repo: string): any[] {
  const saida: any[] = []; let fim = 0, k = 0;
  for (const m of String(texto).matchAll(NO_TEXTO)) {
    if (m.index! > fim) saida.push(texto.slice(fim, m.index)); fim = m.index! + m[0].length;
    const lk = (url: string, t: string) => h("a", { key: k++, href: url, target: "_blank", rel: "noopener noreferrer", className: "fc-lk" }, t);
    saida.push(m[1] != null ? h("code", { key: k++, className: "fc-cod" }, m[1]) : m[2] != null ? h("strong", { key: k++ }, ...emLinha(h, m[2], repo)) : m[3] ? lk(m[4], m[3]) : m[5] ? lk(m[5].replace(/[.,;]$/, ""), m[5].replace(/^https?:\/\//, "")) : lk(`https://git.fragaai.com.br/${repo}/issues/${m[6]}`, `#${m[6]}`));
  }
  return fim < texto.length ? [...saida, texto.slice(fim)] : saida;
}

/** Laudo que chegou numa linha só, com "1. … 2. … 3. …", volta a ser lista. */
export function abrirLista(t: string): string {
  let n = 1, saida = "", resto = t;
  if (/\n\s*\d+[.)]\s/.test(t) || !/(^|\s)1\. [\s\S]*\s2\. /.test(t)) return t;
  for (;;) { const i = resto.search(new RegExp(`(^|\\s)${n}\\. `)); if (i < 0) return saida + resto; saida += resto.slice(0, i) + (saida || i ? "\n" : ""); resto = resto.slice(i).trimStart(); const p = `${n}. `; saida += p; resto = resto.slice(p.length); n++; }
}

export function blocos(h: any, md: string, repo: string): any {
  const linhas = abrirLista(String(md || "")).replace(/\r/g, "").split("\n"), saida: any[] = []; let i = 0, k = 0;
  const item = /^(\s*)(?:([-*])|(\d+)[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
  while (i < linhas.length) {
    const l = linhas[i];
    if (!l.trim()) { i++; continue; }
    if (/^\s*```/.test(l)) { const c: string[] = []; i++; while (i < linhas.length && !/^\s*```/.test(linhas[i])) c.push(linhas[i++]); i++; const desenho = /^\s*```\s*mermaid/.test(l) ? lerFluxo(c.join("\n")) : null; saida.push(desenho ? h("div", { key: k++, style: { margin: "0 0 12px" } }, renderFluxo(h, desenho)) : h("pre", { key: k++, className: "fc-pre" }, c.join("\n"))); continue; }
    const t = /^#{1,6}\s+(.*)$/.exec(l); if (t) { saida.push(h("h4", { key: k++, className: "fc-h4" }, ...emLinha(h, t[1], repo))); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const tab: string[][] = []; while (i < linhas.length && /^\s*\|.*\|\s*$/.test(linhas[i])) { const cel = linhas[i++].trim().slice(1, -1).split("|").map((c) => c.trim()); if (!cel.every((c) => /^:?-+:?$/.test(c))) tab.push(cel); }
      saida.push(h("div", { key: k++, className: "fc-rola" }, h("table", { className: "fc-tab" }, h("tbody", null, tab.map((r, y) => h("tr", { key: y }, r.map((c, x) => h(y ? "td" : "th", { key: x }, ...emLinha(h, c, repo)))))))));
      continue;
    }
    if (item.test(l)) {
      const its: any[] = [], num = Boolean(item.exec(l)![3]);
      while (i < linhas.length) {
        const m = item.exec(linhas[i]);
        if (!m) { if (linhas[i].trim() && /^\s{2,}/.test(linhas[i]) && its.length) { its[its.length - 1].t += " " + linhas[i++].trim(); continue; } break; }
        its.push({ nivel: Math.min(2, Math.floor(m[1].length / 2)), feito: m[4], t: m[5] }); i++;
      }
      saida.push(h(num ? "ol" : "ul", { key: k++, className: "fc-lista" }, its.map((x, y) => h("li", { key: y, style: x.nivel ? { marginLeft: `${x.nivel * 16}px` } : undefined }, x.feito != null ? (x.feito === " " ? "☐ " : "☑ ") : null, ...emLinha(h, x.t, repo)))));
      continue;
    }
    const p: string[] = []; while (i < linhas.length && linhas[i].trim() && !item.test(linhas[i]) && !/^\s*(```|#{1,6}\s|\|)/.test(linhas[i])) p.push(linhas[i++].replace(/^>\s?/, ""));
    saida.push(h("p", { key: k++, className: "fc-p" }, ...emLinha(h, p.join(" "), repo)));
  }
  return saida;
}
