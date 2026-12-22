// FM8-VISAO-GERAL-VIVA: blocos novos da Visão geral, ligados ao Forgejo e aos turnos do app.
// Movimento só onde algo está acontecendo de verdade: agente em turno, CI rodando, número que mudou.
import type { LiveAgentTurn } from "../factory/buzz-live-telemetry";
import { atividade, duracao, estadoPr, linhaDeProducao, mapaDeRitmo, nomeCurto, tituloLimpo, type AcaoForgejo, type Alerta, type Etapa, type ForgejoVivo, type PrVivo } from "./forgejo-vivo";
import type { ForgejoSnapshot } from "../services/kanban-forgejo";

export interface AcoesVivas { ocupado: string | null; agir: (a: AcaoForgejo) => void; livres: string[] }
interface Rosto { nome: string; foto?: string }

export const BLOCOS_VIVOS_CSS = `
.ov-card { border: 1px solid var(--border); border-radius: 12px; background: var(--card); padding: 14px 16px; min-width: 0; }
.ov-tit { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; font-size: 13px; font-weight: 600; }
.ov-tit > small { margin-left: auto; font-size: 11.5px; font-weight: 400; color: var(--muted-foreground); }
.ov-corta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.ov-num { font-variant-numeric: tabular-nums; }
.ov-mudo { color: var(--muted-foreground); }
.ov-lk { color: inherit; text-decoration: none; } .ov-lk:hover { text-decoration: underline; text-underline-offset: 3px; }

.ov-rosto { position: relative; width: 44px; height: 44px; flex-shrink: 0; border-radius: 13px; display: grid; place-items: center; font-weight: 700; font-size: 15px; color: var(--foreground); background: var(--accent); }
.ov-rosto img { width: 100%; height: 100%; object-fit: cover; border-radius: inherit; display: block; }
.ov-rosto[data-p="true"] { width: 24px; height: 24px; border-radius: 8px; font-size: 10px; }
.ov-rosto[data-vivo="true"]::before { content: ""; position: absolute; inset: -4px; border-radius: 17px; padding: 2px; background: conic-gradient(from var(--ov-a, 0deg), transparent 20%, var(--primary) 60%, transparent 82%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; animation: ov-gira 2.2s linear infinite; }
.ov-rosto[data-p="true"][data-vivo="true"]::before { inset: -3px; border-radius: 11px; padding: 1.5px; }
.ov-turno { position: relative; display: flex; gap: 14px; align-items: flex-start; cursor: pointer; transition: border-color .15s, transform .15s; overflow: hidden; }
.ov-turno:hover { border-color: var(--primary-border); transform: translateY(-1px); }
.ov-turno[data-tom="failed"] { border-color: color-mix(in srgb, var(--status-failed) 50%, transparent); }
.ov-relogio { font-size: 20px; font-weight: 600; letter-spacing: -.02em; line-height: 1; font-variant-numeric: tabular-nums; }
.ov-passo { margin-top: 8px; padding: 7px 10px; border-radius: 8px; background: var(--bg-inset); font-family: var(--font-mono); font-size: 11.5px; line-height: 1.45; }
.ov-passo span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; min-height: 2.9em; }
.ov-turno[data-tom="running"]::after { content: ""; position: absolute; left: 0; bottom: 0; height: 2px; width: 34%; background: var(--primary); animation: ov-varre 1.9s cubic-bezier(.45,.05,.55,.95) infinite alternate; }

.ov-alerta { display: grid; grid-template-columns: 92px minmax(0, 1fr) auto auto; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid var(--border); font-size: 12.5px; }
.ov-alerta:first-of-type { border-top: 0; }
.ov-acoes { display: inline-flex; gap: 5px; align-items: center; flex-wrap: wrap; }
.ov-acoes .of-btn { font-size: 11.5px; padding: 4px 10px; }
.ov-sel { appearance: none; border: 1px solid var(--primary-border); background: var(--primary-soft); color: var(--foreground); border-radius: 7px; padding: 4px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
.ov-sel:hover { border-color: var(--primary); } .ov-sel:disabled { opacity: .5; cursor: default; }
.ov-sel option { color: #111; background: #fff; }

.ov-linha { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); position: relative; }
.ov-et { min-width: 0; position: relative; padding-right: 12px; }
.ov-trilho { position: relative; height: 14px; margin-bottom: 10px; }
.ov-et:not(:last-child) .ov-trilho::before { content: ""; position: absolute; top: 6px; left: 20px; right: -6px; height: 2px; border-radius: 2px; background: var(--border-strong); }
.ov-et[data-corre="true"]:not(:last-child) .ov-trilho::after { content: ""; position: absolute; top: 4px; left: 20px; width: 6px; height: 6px; border-radius: 50%; background: var(--primary); animation: ov-anda 1.8s linear infinite; }
.ov-no { position: absolute; top: 0; left: 0; width: 14px; height: 14px; box-sizing: border-box; border-radius: 50%; border: 2px solid var(--border-strong); }
.ov-et[data-cheia="true"] .ov-no { background: var(--ov-cor, var(--foreground)); border-color: var(--ov-cor, var(--foreground)); }
.ov-conta { height: 34px; overflow: hidden; display: flex; font-size: 30px; line-height: 34px; font-weight: 600; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.ov-et[data-cheia="false"] .ov-conta { color: var(--muted-foreground); opacity: .5; }
.ov-conta span { display: inline-block; animation: ov-rola .45s cubic-bezier(.2,.8,.2,1) backwards; }
.ov-et details > summary { list-style: none; cursor: pointer; } .ov-et details > summary::-webkit-details-marker { display: none; }
.ov-et summary:hover .ov-ver { color: var(--foreground); text-decoration: underline; text-underline-offset: 3px; }
.ov-gaveta { margin: 10px 0 0; padding: 0; list-style: none; max-height: 260px; overflow: auto; display: flex; flex-direction: column; gap: 8px; animation: ov-abre .18s ease-out; }
.ov-gaveta li { font-size: 12px; line-height: 1.35; }

.ov-grade2 { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 12px; align-items: stretch; }
.ov-ci { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; align-items: end; height: 84px; }
.ov-ci a { position: relative; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; text-decoration: none; color: inherit; font-size: 10.5px; text-align: center; }
.ov-ci i { display: block; border-radius: 5px 5px 2px 2px; min-height: 4px; background: var(--status-done); opacity: .85; transition: opacity .12s, height .4s; } .ov-ci a:hover i { opacity: 1; }
.ov-ci i[data-e="failure"], .ov-ci i[data-e="error"] { background: var(--status-failed); }
.ov-ci i[data-e="pending"] { background: repeating-linear-gradient(-45deg, var(--status-running) 0 6px, color-mix(in srgb, var(--status-running) 45%, transparent) 6px 12px); background-size: 17px 17px; animation: ov-listra .7s linear infinite; }
.ov-ci i[data-e="sem_ci"] { background: var(--border-strong); }
.ov-calor { display: grid; grid-template-columns: 46px repeat(24, minmax(0, 1fr)) 34px; gap: 3px; align-items: center; font-size: 10.5px; }
.ov-calor b { display: block; height: 17px; border-radius: 4px; background: color-mix(in srgb, var(--status-done) calc(var(--f) * 1%), var(--bg-inset)); }
.ov-calor b[data-agora="true"] { outline: 1.5px solid var(--foreground); outline-offset: 1px; }
.ov-feed, .ov-gaveta { scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
.ov-feed { list-style: none; margin: 0; padding: 0 12px 0 0; max-height: 316px; overflow: auto; }
.ov-feed li { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; gap: 10px; align-items: baseline; padding: 6px 0; font-size: 12.5px; animation: ov-abre .3s ease-out; }
.ov-pr { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 11px 14px; border-top: 1px solid var(--border); font-size: 12.5px; }
.ov-pr:first-child { border-top: 0; }

@property --ov-a { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes ov-gira { to { --ov-a: 360deg; } }
@keyframes ov-varre { from { transform: translateX(-20%); } to { transform: translateX(215%); } }
@keyframes ov-anda { from { left: 18px; opacity: 0; } 15%, 80% { opacity: 1; } to { left: 100%; opacity: 0; } }
@keyframes ov-rola { from { transform: translateY(80%); opacity: 0; } }
@keyframes ov-abre { from { opacity: 0; transform: translateY(-5px); } }
@keyframes ov-listra { to { background-position: 17px 0; } }
@media (max-width: 1080px) { .ov-grade2 { grid-template-columns: minmax(0, 1fr); } .ov-linha { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 18px; } }
@media (prefers-reduced-motion: reduce) { .ov-card *, .ov-card *::before, .ov-card *::after { animation: none !important; transition: none !important; } }
`;

// Um relógio só para a página inteira: escreve direto no texto, sem redesenhar o app a cada segundo.
const relogios = new Map<any, number>();
let batida: any = null;
function bater() {
  for (const [el, desde] of relogios) if (el.isConnected === false) relogios.delete(el); else el.textContent = duracao((Date.now() - desde) / 1000);
  if (!relogios.size && batida) { clearInterval(batida); batida = null; }
}
const Relogio = (h: any, desdeMs: number, className: string) =>
  h("span", { className, ref: (el: any) => { if (!el) return; relogios.set(el, desdeMs); if (!batida) batida = setInterval(bater, 1000); } }, duracao((Date.now() - desdeMs) / 1000));

const haQuanto = (s: number | null | undefined, agoraMs: number) => { if (!s) return ""; const m = Math.floor((agoraMs / 1000 - s) / 60); return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} d`; };
const Face = (h: any, r: Rosto, vivo: boolean, pequeno = false) =>
  h("span", { className: "ov-rosto", "data-vivo": String(vivo), "data-p": String(pequeno), title: r.nome }, r.foto ? h("img", { src: r.foto, alt: "" }) : r.nome.replace(/^(OrgFy|Lumen|Conselho)\s+/i, "").slice(0, 2));
const Link = (h: any, texto: string, url?: string | null, className = "ov-lk") => (url ? h("a", { className, href: url, target: "_blank", rel: "noopener noreferrer", title: texto, onClick: (e: any) => e.stopPropagation() }, texto) : h("span", { className, title: texto }, texto));

export function Corrigir(h: any, pr: PrVivo, a: AcoesVivas) {
  const ocupado = a.ocupado === `corrigir-${pr.repo}-${pr.numero}`;
  return h("select", { className: "ov-sel", "aria-label": `Escolher agente para corrigir o PR ${pr.numero}`, disabled: Boolean(a.ocupado) || !a.livres.length, value: "", onChange: (e: any) => e.target.value && a.agir({ acao: "corrigir", repo: pr.repo, numero: pr.numero, agente: e.target.value }) },
    h("option", { value: "" }, ocupado ? "Chamando…" : a.livres.length ? "Corrigir com…" : "Todos ocupados"), a.livres.map((n) => h("option", { key: n, value: n }, n)));
}
export const RefazerCi = (h: any, pr: PrVivo, a: AcoesVivas) =>
  h("button", { type: "button", className: "of-btn", disabled: Boolean(a.ocupado), title: "Traz a main para o ramo do PR e o CI recomeça", onClick: () => a.agir({ acao: "refazer_ci", repo: pr.repo, numero: pr.numero }) }, a.ocupado === `refazer_ci-${pr.repo}-${pr.numero}` ? "Pedindo…" : "Refazer CI");

export function renderAlertas(h: any, alertas: Alerta[], a: AcoesVivas, agoraMs: number) {
  if (!alertas.length) return null;
  const grave = alertas.some((x) => x.tom === "failed");
  const cor = grave ? "var(--status-failed)" : "var(--status-waiting)";
  return h("section", { className: "ov-card", "data-alertas-vivos": alertas.length, role: grave ? "alert" : "status", style: { borderColor: `color-mix(in srgb, ${cor} 45%, transparent)`, background: `color-mix(in srgb, ${cor} 7%, var(--card))` } },
    h("h2", { className: "ov-tit", style: { marginBottom: "6px", color: cor } }, alertas.length === 1 ? "1 ponto pede atenção" : `${alertas.length} pontos pedem atenção`),
    alertas.map((x) => h("div", { key: x.id, className: "ov-alerta" },
      h("span", { className: "of-pill", "data-tone": x.tom, style: { justifySelf: "start" } }, x.area),
      Link(h, x.texto, x.url, "ov-lk ov-corta"),
      h("span", { className: "ov-mudo ov-num" }, haQuanto(x.desde, agoraMs)),
      h("span", { className: "ov-acoes" }, x.pr && Corrigir(h, x.pr, a), x.pr && RefazerCi(h, x.pr, a)))));
}

export interface TurnoProps { turno: LiveAgentTurn; desempenho?: { prs: number; primeira: number | null }; foto?: string; papel?: string; modelo?: string; onAbrir: () => void; onPerfil?: () => void; onAtividade?: () => void; onParar?: () => void }
export function renderTurno(h: any, p: TurnoProps) {
  const t = p.turno, erro = t.state === "error";
  const estado = erro ? "com erro" : t.state === "waiting" ? "esperando" : t.state === "typing" ? "escrevendo" : "trabalhando";
  const para = (f?: () => void) => (e: any) => { e.stopPropagation(); f?.(); };
  return h("div", { key: `turn-${t.agentPubkey}-${t.channelId}-${t.messageId || t.startedAt}`, className: "ov-card ov-turno", "data-tom": erro ? "failed" : "running", role: "button", tabIndex: 0, onClick: p.onAbrir, onKeyDown: (e: any) => { if (e.key === "Enter") p.onAbrir(); } },
    h("button", { type: "button", "data-agent-profile-trigger": t.agentName, title: `Abrir perfil de ${t.agentName}`, onClick: para(p.onPerfil), style: { border: 0, background: "transparent", padding: 0, cursor: "pointer", color: "inherit" } }, Face(h, { nome: t.agentName, foto: p.foto }, !erro)),
    h("div", { style: { flex: 1, minWidth: 0 } },
      h("div", { style: { display: "flex", alignItems: "flex-start", gap: "10px" } },
        h("div", { style: { flex: 1, minWidth: 0 } }, h("div", { className: "ov-corta", style: { fontSize: "14px", fontWeight: 600 } }, t.agentName), h("div", { className: "ov-corta ov-mudo", style: { fontSize: "11.5px" } }, [p.papel, p.modelo].filter(Boolean).join(", ") || estado)),
        h("div", { style: { textAlign: "right" } }, Relogio(h, t.startedAt, "ov-relogio"), h("div", { style: { fontSize: "11px", color: erro ? "var(--status-failed)" : "var(--primary-text)" } }, estado))),
      h("div", { className: "ov-passo", title: t.stepLabel }, h("span", null, erro ? t.error || "O app não informou o motivo do erro" : t.stepLabel || "Pensando")),
      h("div", { className: "ov-acoes", style: { marginTop: "10px" } },
        p.onAtividade && h("button", { type: "button", className: "of-btn", "aria-label": `Ver atividade de ${t.agentName}`, onClick: para(p.onAtividade) }, "Atividade"),
        p.onParar && t.stoppable && h("button", { type: "button", className: "of-btn", "data-variant": "danger", onClick: para(p.onParar) }, "Parar"),
        p.desempenho?.primeira != null && h("span", { className: "ov-mudo ov-num", style: { fontSize: "11.5px" }, title: `${p.desempenho.prs} PRs em 7 dias` }, `${Math.round(p.desempenho.primeira)}% de primeira`),
        t.queuedCount ? h("span", { className: "ov-mudo", style: { fontSize: "11.5px" } }, `mais ${t.queuedCount} na fila dele`) : null)));
}

const COR: Record<string, string> = { agente: "var(--primary)", fila: "var(--status-waiting)", ci: "var(--status-running)", conserto: "var(--status-failed)", revisao: "var(--status-running)", aprovado: "var(--status-done)", main: "var(--status-done)" };
function EtapaViva(h: any, e: Etapa, rostos: Rosto[], corre: boolean, a: AcoesVivas) {
  const dig = String(e.total).split("");
  const acao = e.id === "ideia" ? "liberar" : e.id === "pronto" ? "guardar" : null;
  return h("div", { key: e.id, className: "ov-et", "data-cheia": String(e.total > 0), "data-corre": String(corre), style: { "--ov-cor": COR[e.id] } },
    h("div", { className: "ov-trilho", "aria-hidden": true }, h("span", { className: "ov-no" })),
    h("div", { className: "ov-conta", "aria-label": `${e.nome}: ${e.total}` }, dig.map((d, i) => h("span", { key: `${dig.length - i}-${d}`, "aria-hidden": true }, d))),
    e.nota && e.total > 0 && h("div", { className: "ov-mudo", style: { fontSize: "11px", marginBottom: "3px" } }, e.nota),
    e.id === "agente" || !e.cards.length
      ? h("div", { style: { fontSize: "12.5px", fontWeight: 500 } }, e.nome, rostos.length > 0 && h("div", { style: { display: "flex", flexWrap: "wrap", gap: "9px", marginTop: "10px", paddingLeft: "3px" } }, rostos.map((r) => h("span", { key: r.nome }, Face(h, r, true, true)))))
      : h("details", null, h("summary", { style: { fontSize: "12.5px", fontWeight: 500 } }, e.nome, h("span", { className: "ov-ver ov-mudo", style: { fontWeight: 400, marginLeft: "7px" } }, "ver")),
          h("ul", { className: "ov-gaveta" }, e.cards.slice(0, 40).map((c) => h("li", { key: c.id }, Link(h, c.titulo, c.url), h("div", { className: "ov-acoes", style: { marginTop: "3px" } }, h("span", { className: "ov-mudo ov-num" }, `${nomeCurto(c.repo)}#${c.numero}`),
            acao && !c.titulo.startsWith("Mãe:") && h("button", { type: "button", className: "of-btn", style: { padding: "1px 8px", fontSize: "11px" }, disabled: Boolean(a.ocupado), onClick: () => a.agir({ acao, repo: c.repo, numero: c.numero } as AcaoForgejo) }, a.ocupado === `${acao}-${c.repo}-${c.numero}` ? "Enviando…" : acao === "liberar" ? "Liberar para agente" : "Guardar de volta")))))));
}
export function renderLinha(h: any, v: ForgejoVivo | null, kanban: ForgejoSnapshot | null | undefined, tenant: string, rostos: Rosto[], a: AcoesVivas, agoraMs: number) {
  const etapas = linhaDeProducao(v, kanban, tenant, rostos.length, agoraMs);
  return h("section", { className: "ov-card", "data-linha-producao": true },
    h("h2", { className: "ov-tit" }, "Linha de produção", h("small", null, v ? `Forgejo lido ${haQuanto(v.lido_em, agoraMs)}` : "Lendo o Forgejo…")),
    h("div", { className: "ov-linha" }, etapas.map((e) => EtapaViva(h, e, e.id === "agente" ? rostos : [], (e.id === "agente" && rostos.length > 0) || (e.id === "ci" && e.total > 0), a))));
}

export function renderPrsVivos(h: any, prs: PrVivo[], a: AcoesVivas, agoraMs: number) {
  return prs.map((pr) => { const e = estadoPr(pr); return h("div", { key: `${pr.repo}#${pr.numero}`, className: "ov-pr", "data-pr-vivo": pr.numero },
    h("span", { className: "of-dot", "data-tone": e.tom }),
    h("div", { style: { minWidth: 0 } },
      h("div", { className: "ov-corta", style: { fontWeight: 500 } }, Link(h, `#${pr.numero} ${tituloLimpo(pr.titulo)}`, pr.url)),
      h("div", { className: "ov-mudo ov-num", style: { display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: "3px", fontSize: "11.5px" } },
        h("span", { style: { color: `var(--status-${e.tom})` } }, e.rotulo), h("span", null, nomeCurto(pr.repo)), pr.mais != null && h("span", null, h("span", { style: { color: "var(--status-done)" } }, `+${pr.mais}`), " ", h("span", { style: { color: "var(--status-failed)" } }, `−${pr.menos ?? 0}`), ` em ${pr.arquivos} arquivos`),
        (pr.tentativas || 0) > 0 && h("span", null, pr.tentativas === 1 ? "1 revisão" : `${pr.tentativas} rodadas de revisão`), h("span", null, `aberto ${haQuanto(pr.criado, agoraMs)}`)),
      pr.revisao?.estado === "REQUEST_CHANGES" && h("details", { style: { marginTop: "6px", fontSize: "12px" } }, h("summary", { style: { cursor: "pointer" } }, `O que ${pr.revisao.por} pediu`), h("p", { className: "ov-mudo", style: { margin: "6px 0 0", whiteSpace: "pre-wrap", maxWidth: "80ch" } }, pr.revisao.texto))),
    h("div", { className: "ov-acoes" }, e.corrigir && Corrigir(h, pr, a), RefazerCi(h, pr, a))); });
}

export function renderPulso(h: any, v: ForgejoVivo | null, agoraMs: number) {
  if (!v || !v.repos.length) return null;
  const ritmo = mapaDeRitmo(v, agoraMs), pico = Math.max(1, ...ritmo.flatMap((d) => d.horas)), hora = new Date(agoraMs).getHours();
  const eventos = atividade(v).slice(0, 30);
  const total = ritmo.reduce((s, d) => s + d.total, 0);
  return h("div", { className: "ov-grade2", "data-pulso-forgejo": true },
    h("div", { style: { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 } },
      h("section", { className: "ov-card" }, h("h2", { className: "ov-tit" }, "CI da main", h("small", null, "altura é a duração; clique abre a rodada")),
        h("div", { style: { display: "grid", gridTemplateColumns: `repeat(${v.repos.length}, minmax(0, 1fr))`, gap: "22px" } }, v.repos.map((r) => { const h6 = [...r.main.historico].slice(0, 6).reverse(); const maior = Math.max(1, ...h6.map((x) => x.ci.checks[0]?.duracao_s || 0));
          return h("div", { key: r.repo, style: { minWidth: 0 } }, h("div", { className: "ov-ci" }, h6.map((x) => { const c = x.ci.checks[0], s = c?.duracao_s; return h("a", { key: x.sha, href: c?.url || x.url, target: "_blank", rel: "noopener noreferrer", title: `${x.sha}: ${x.titulo}\n${c?.texto || "sem CI"}` }, h("span", { className: "ov-mudo ov-num" }, x.ci.estado === "pending" ? "agora" : s ? (s < 60 ? `${s}s` : `${Math.round(s / 60)}m`) : "—"), h("i", { "data-e": x.ci.estado, style: { height: `${x.ci.estado === "pending" ? 46 : Math.max(5, ((s || 0) / maior) * 58)}px` } })); })), h("div", { className: "ov-corta", style: { marginTop: "7px", fontSize: "12px" } }, nomeCurto(r.repo))); }))),
      h("section", { className: "ov-card" }, h("h2", { className: "ov-tit" }, "Ritmo de entrega", h("small", { className: "ov-num" }, `${total} PRs na main em 7 dias, por hora`)),
        h("div", { className: "ov-calor ov-num" }, ritmo.flatMap((d, i) => [h("span", { key: `${d.dia}d`, className: "ov-mudo" }, d.dia), ...d.horas.map((n, k) => h("b", { key: `${d.dia}${k}`, title: `${d.dia}, ${k}h: ${n} ${n === 1 ? "PR" : "PRs"}`, "data-agora": String(i === 6 && k === hora), style: { "--f": n ? 22 + (n / pico) * 78 : 0 } })), h("span", { key: `${d.dia}t`, style: { textAlign: "right" } }, d.total)]), h("span", null), ...Array.from({ length: 24 }, (_, k) => h("span", { key: `h${k}`, className: "ov-mudo", style: { textAlign: "center" } }, k % 6 === 0 ? `${k}h` : ""))))),
    h("section", { className: "ov-card" }, h("h2", { className: "ov-tit" }, "Atividade do Forgejo"),
      eventos.length ? h("ul", { className: "ov-feed" }, eventos.map((x) => h("li", { key: x.id }, h("span", { className: "of-dot", "data-tone": x.tom }), h("span", { style: { minWidth: 0 } }, Link(h, x.texto, x.url), h("span", { className: "ov-mudo", style: { display: "block", fontSize: "11.5px" } }, x.quem)), h("span", { className: "ov-mudo ov-num", style: { fontSize: "11.5px" } }, haQuanto(x.em, agoraMs))))) : h("p", { className: "ov-mudo" }, "Nada aconteceu nos últimos 7 dias.")));
}
