// FM8: desenha em SVG o fluxo que o card traz em Mermaid (`flowchart`). Só o subconjunto que os cards usam.
import type { Ficha } from "./card";

export interface NoFluxo { id: string; texto: string; decisao: boolean; x: number; y: number; w: number; h: number; linhas: string[] }
export interface LigaFluxo { de: string; para: string; rotulo: string; volta: boolean }
export interface Fluxo { nos: NoFluxo[]; ligas: LigaFluxo[]; largura: number; altura: number }

const NO = /^([A-Za-z_][\w-]*)\s*(?:(\{\{?|\[\[?|\(\(?|\(\[)\s*"?([\s\S]*?)"?\s*(\}\}?|\]\)|\]\]?|\)\)?))?/;
const LIGA = /^\s*(?:(?:--|==|-\.)\s*"?([^">|]*?)"?\s*(?:-->|==>|\.->)|(?:-->|---|==>|-\.->))\s*(?:\|\s*"?([^|]*?)"?\s*\|)?\s*/;

function quebrar(t: string, max: number): string[] {
  const linhas: string[] = [];
  for (const p of t.replace(/<br\s*\/?>/gi, " ").split(/\s+/)) { const u = linhas[linhas.length - 1]; if (u != null && (u + " " + p).length <= max) linhas[linhas.length - 1] = u + " " + p; else linhas.push(p); }
  return linhas.length > 4 ? [...linhas.slice(0, 3), linhas[3] + "…"] : linhas;
}

export function lerFluxo(fonte: string): Fluxo | null {
  const nos = new Map<string, NoFluxo>(), ligas: LigaFluxo[] = [];
  const linhas = fonte.split("\n").flatMap((l) => l.split(/;\s*$/)).map((l) => l.trim()).filter(Boolean);
  if (!/^(flowchart|graph)\b/.test(linhas[0] || "")) return null;
  for (const l of linhas.slice(1)) {
    if (/^(%%|style|classDef|class|subgraph|end|direction|linkStyle|click)\b/.test(l) || l.startsWith("%%")) continue;
    let resto = l, antes: string[] = [], rotulo = "";
    while (resto) {
      const grupo: string[] = [];
      for (;;) {
        const m = NO.exec(resto); if (!m) return nos.size ? montar(nos, ligas) : null;
        if (!nos.has(m[1]) || m[3]) nos.set(m[1], { id: m[1], texto: (m[3] || nos.get(m[1])?.texto || m[1]).trim(), decisao: m[2] ? m[2].startsWith("{") : Boolean(nos.get(m[1])?.decisao), x: 0, y: 0, w: 0, h: 0, linhas: [] });
        grupo.push(m[1]); resto = resto.slice(m[0].length).trim();
        if (!resto.startsWith("&")) break; resto = resto.slice(1).trim();
      }
      for (const a of antes) for (const b of grupo) ligas.push({ de: a, para: b, rotulo, volta: false });
      const e = LIGA.exec(resto); if (!e || !e[0]) break;
      rotulo = (e[1] || e[2] || "").trim(); antes = grupo; resto = resto.slice(e[0].length);
    }
  }
  return nos.size > 1 ? montar(nos, ligas) : null;
}

const W = 176, VAO_X = 22, VAO_Y = 46, MARGEM = 10;
function montar(mapa: Map<string, NoFluxo>, ligas: LigaFluxo[]): Fluxo {
  const nos = [...mapa.values()], cor = new Map<string, number>(), nivel = new Map(nos.map((n) => [n.id, 0]));
  const visitar = (id: string) => { cor.set(id, 1); for (const l of ligas) if (l.de === id) { if (cor.get(l.para) === 1) l.volta = true; else if (!cor.get(l.para)) visitar(l.para); } cor.set(id, 2); };
  for (const n of nos) if (!cor.get(n.id)) visitar(n.id);
  for (let i = 0; i < nos.length; i++) for (const l of ligas) if (!l.volta) nivel.set(l.para, Math.max(nivel.get(l.para)!, nivel.get(l.de)! + 1));
  const camadas: NoFluxo[][] = [];
  for (const n of nos) { n.linhas = quebrar(n.texto, 25); n.w = W; n.h = 18 + n.linhas.length * 15; (camadas[nivel.get(n.id)!] ||= []).push(n); }
  const ordem = new Map<string, number>();
  for (const c of camadas) {
    const centro = (n: NoFluxo) => { const p = ligas.filter((l) => l.para === n.id && !l.volta).map((l) => ordem.get(l.de) ?? 0); return p.length ? p.reduce((a, b) => a + b, 0) / p.length : 0; };
    c.sort((a, b) => centro(a) - centro(b)); c.forEach((n, i) => ordem.set(n.id, i - (c.length - 1) / 2));
  }
  const maior = Math.max(...camadas.map((c) => c.length)), util = maior * W + (maior - 1) * VAO_X;
  let y = MARGEM;
  for (const c of camadas) {
    const larg = c.length * W + (c.length - 1) * VAO_X, alt = Math.max(...c.map((n) => n.h));
    c.forEach((n, i) => { n.x = MARGEM + (util - larg) / 2 + i * (W + VAO_X); n.y = y + (alt - n.h) / 2; });
    y += alt + VAO_Y;
  }
  const voltas = ligas.filter((l) => l.volta).length, rot = Math.max(0, ...ligas.filter((l) => l.volta).map((l) => (l.rotulo ? l.rotulo.length * 6.1 + 18 : 0)));
  return { nos, ligas, largura: util + MARGEM * 2 + (voltas ? 26 + voltas * 12 + rot : 0), altura: y - VAO_Y + MARGEM };
}

export function tracado(f: Fluxo, l: LigaFluxo): { d: string; x: number; y: number } {
  const a = f.nos.find((n) => n.id === l.de)!, b = f.nos.find((n) => n.id === l.para)!;
  if (l.volta || b.y <= a.y) {
    const k = f.ligas.filter((x) => x.volta).indexOf(l), x = Math.max(...f.nos.map((n) => n.x + n.w)) + 14 + Math.max(0, k) * 12, ya = a.y + a.h / 2, yb = b.y + b.h / 2, r = 8;
    return { d: `M${a.x + a.w},${ya} H${x - r} Q${x},${ya} ${x},${ya - r} V${yb + r} Q${x},${yb} ${x - r},${yb} H${b.x + b.w + 5}`, x, y: (ya + yb) / 2 + (k % 2 ? 24 : 0) };
  }
  const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y - 5, m = (y1 + y2) / 2;
  const pula = f.nos.some((n) => n.y > a.y + a.h && n.y + n.h < b.y && Math.min(x1, x2) - 4 < n.x + n.w && Math.max(x1, x2) + 4 > n.x);
  if (!pula) return { d: `M${x1},${y1} C${x1},${m} ${x2},${m} ${x2},${y2}`, x: x1 + (x2 - x1) * 0.5, y: m };
  const lado = Math.min(...f.nos.filter((n) => n.y > a.y && n.y < b.y).map((n) => n.x)) - 9, sx = Math.max(3, lado);
  return { d: `M${x1},${y1} C${x1},${y1 + 24} ${sx},${y1 + 10} ${sx},${y1 + 40} V${y2 - 34} C${sx},${y2 - 6} ${x2},${y2 - 24} ${x2},${y2}`, x: sx, y: (y1 + y2) / 2 };
}

/** O ciclo que todo card percorre, para o card que não trouxe o próprio desenho. */
export const FLUXO_PADRAO = `flowchart TD
  A["Card pronto, espera agente"] --> B["Agente lê o card e prepara a pasta"]
  B --> C["RED: teste falha pelo motivo certo"]
  C --> D["GREEN: menor mudança"]
  D --> F["PR no Forgejo"]
  F --> G{"CI do Forgejo"}
  G -- "vermelho" --> D
  G -- "verde" --> R{"Robô revisor"}
  R -- "reprovado" --> D
  R -- "aprovado" --> H["Merge automático na main"]`;

export interface PassoAgora { id: string; tom: "running" | "waiting" | "failed" | "done" }
/** O passo em que o card está agora, pelo estado no Forgejo. Sem passo que corresponda, nenhum é marcado. */
export function noAtual(f: Pick<Ficha, "fechado" | "etiquetas" | "prs">, fluxo: Fluxo): PassoAgora | null {
  const acha = (tom: PassoAgora["tom"], ...res: RegExp[]) => { for (const r of res) { const n = fluxo.nos.find((x) => r.test(x.texto)); if (n) return { id: n.id, tom }; } return null; };
  const CI = /\bCI\b/, REVISAO = /revis(or|ão)/i, FAZER = /\bGREEN\b/, ENTRAR = /merge/i;
  const pr = [...f.prs].reverse().find((p) => p.aberto);
  if (f.fechado) return f.prs.some((p) => p.mesclado) ? acha("done", ENTRAR) : null;
  if (pr) {
    const rev = [...pr.revisoes].reverse().find((r) => r.estado !== "COMMENT" && r.vale);
    if (pr.ci.estado === "failure" || pr.ci.estado === "error") return acha("failed", CI);
    if (rev?.estado === "REQUEST_CHANGES") return acha("waiting", FAZER);
    if (pr.ci.estado === "pending") return acha(pr.ci.fase === "rodando" ? "running" : "waiting", CI);
    return rev?.estado === "APPROVED" ? acha("done", ENTRAR) : acha("running", REVISAO);
  }
  if (f.etiquetas.includes("devolvido") || f.etiquetas.includes("andamento")) return acha("running", FAZER);
  return f.etiquetas.includes("pronto") ? acha("waiting", /espera agente/) : null;
}

export function renderFluxo(h: any, f: Fluxo, agora: PassoAgora | null = null) {
  return h("div", { className: "fc-fluxo" }, h("svg", { width: f.largura, height: f.altura, viewBox: `0 0 ${f.largura} ${f.altura}`, role: "img", "aria-label": `Fluxo com ${f.nos.length} passos`, "data-fluxo": f.nos.length },
    h("defs", null, h("marker", { id: "fc-seta", viewBox: "0 0 8 8", refX: 6, refY: 4, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, h("path", { d: "M0,0.5 L7,4 L0,7.5 z", fill: "var(--muted-foreground)" }))),
    f.ligas.map((l, i) => { const t = tracado(f, l); return h("path", { key: `l${i}`, d: t.d, fill: "none", stroke: l.volta ? "var(--status-waiting)" : "var(--muted-foreground)", strokeWidth: 1.4, strokeDasharray: l.volta ? "5 4" : undefined, opacity: 0.8, markerEnd: "url(#fc-seta)" }); }),
    f.nos.map((n) => h("g", { key: n.id, transform: `translate(${n.x},${n.y})`, "data-agora": agora?.id === n.id ? agora.tom : undefined },
      agora?.id === n.id && h("rect", { className: "fc-agora", x: -5, y: -5, width: n.w + 10, height: n.h + 10, rx: 13, fill: `color-mix(in srgb, var(--status-${agora.tom}) 18%, transparent)`, stroke: `var(--status-${agora.tom})`, strokeWidth: 2 }),
      n.decisao ? h("path", { d: `M12,0 H${n.w - 12} L${n.w},${n.h / 2} L${n.w - 12},${n.h} H12 L0,${n.h / 2} z`, fill: "color-mix(in srgb, var(--status-running) 16%, var(--background))", stroke: "var(--status-running)", strokeWidth: 1.4 }) : h("rect", { width: n.w, height: n.h, rx: 9, fill: "var(--background)", stroke: "var(--border-strong)", strokeWidth: 1.4 }),
      n.linhas.map((t, i) => h("text", { key: i, x: n.w / 2, y: n.h / 2 + 4 + (i - (n.linhas.length - 1) / 2) * 15, textAnchor: "middle", fontSize: 12, fill: "var(--foreground)" }, t)))),
    f.ligas.map((l, i) => { if (!l.rotulo) return null; const t = tracado(f, l), w = l.rotulo.length * 6.1 + 12, x = l.volta ? t.x + w / 2 + 5 + (f.ligas.filter((z) => z.volta).length - 1 - f.ligas.filter((z) => z.volta).indexOf(l)) * 12 : Math.min(Math.max(t.x, w / 2 + 2), f.largura - w / 2 - 2); return h("g", { key: `r${i}` }, h("rect", { x: x - w / 2, y: t.y - 9, width: w, height: 18, rx: 6, fill: "var(--card)", stroke: "var(--border)" }), h("text", { x, y: t.y + 4, textAnchor: "middle", fontSize: 11, fill: "var(--muted-foreground)" }, l.rotulo)); })));
}
