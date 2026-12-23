// A equipe ao vivo: quem está trabalhando fica num painel no canto, com rosto e frase; na cena sobra só o rosto por cima do boneco.
import { VIDRO } from "../factory/codeden-floor/PainelVivo";

export interface Turno { stepLabel?: string; toolName?: string; toolTarget?: string; state?: string; startedAt: number }
export type Estado = "erro" | "pronto" | "trabalhando";
export interface Pessoa<T extends Turno = Turno> { chave: string; nome: string; foto?: string | null; estado: Estado; turnos: T[]; desde: number }

const COR: Record<Estado, string> = { erro: "#ff6b60", pronto: "#3ecf8e", trabalhando: "#6aa0ff" };
const PRIMEIRO: Record<Estado, number> = { erro: 0, pronto: 1, trabalhando: 2 };

/** Comandos que dá para reconhecer sem adivinhar; o resto é só "um comando". */
const COMANDOS: [RegExp, string][] = [
  [/\b(ci\.sh|pytest|node --test|(pnpm|npm|yarn)( run)? test|cargo test|vitest)\b/, "Rodando os testes"],
  [/\b(git push)\b/, "Enviando o trabalho"],
  [/\bgit (commit|add)\b/, "Guardando o trabalho"],
  [/\bgit (rebase|merge|fetch|pull)\b/, "Atualizando com a main"],
  [/^\s*(buzz|buzz-claude)\b/, "Falando no Buzz"],
  [/\b(pnpm|npm|yarn)( run)? (build|install|i)\b|\bcargo build\b|\bvite build\b/, "Montando o projeto"],
  [/^\s*(cat|sed -n|grep|rg|ls|find|head|tail|git (diff|log|show|status))\b/, "Lendo o código"],
];
const PASSOS: [RegExp, string][] = [
  [/^thinking$/, "Pensando"], [/^writing reply$/, "Escrevendo a resposta"], [/^compacting$/, "Organizando a memória"],
  [/^(read|text_editor_view|imageview)$/, "Lendo um arquivo"], [/^(write|edit|multiedit|notebookedit|text_editor|apply_patch)$/, "Editando um arquivo"],
  [/^(grep|glob|listfiles|search|tree|analyze)$/, "Procurando no código"], [/^webfetch$/, "Lendo uma página"], [/^websearch$/, "Pesquisando na web"],
  [/^(task|agent)$/, "Passando parte do trabalho adiante"], [/^todowrite$/, "Atualizando o plano"], [/^(send|send_message|reply)$/, "Mandando mensagem"], [/^nexusmind_decide$/, "Consultando a API de Decisões"],
];

/** O que o agente faz agora, em português. Tabela fixa sobre o nome da ferramenta; `detalhe` é o texto original. */
export function fraseDoPasso(t: Turno): { frase: string; detalhe: string } {
  const [antes = "", ...resto] = (t.stepLabel || "").split(" · "), nome = (t.toolName || antes).trim(), alvo = (t.toolTarget || resto.join(" · ")).trim();
  if (t.state === "error") return { frase: (t.stepLabel || "Falhou neste turno").replace(/^Erro: /, ""), detalhe: "" };
  if (/^(shell|bash|exec|exec_command|developer__shell)$/i.test(nome)) return { frase: COMANDOS.find(([r]) => r.test(alvo.replace(/^cd [^&;]+(&&|;)\s*/, "")))?.[1] ?? "Rodando um comando", detalhe: alvo };
  const frase = PASSOS.find(([r]) => r.test(nome.toLowerCase()))?.[1];
  return frase ? { frase, detalhe: alvo } : { frase: (t.stepLabel || "Pensando").replace(/\.{3}$/, ""), detalhe: "" };
}

export function haQuanto(desde: number, agora = Date.now()): string {
  const s = Math.max(0, Math.floor((agora - desde) / 1000)), m = Math.floor(s / 60);
  return !Number.isFinite(s) ? "" : s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

/** Erro primeiro, depois resposta esperando leitura, depois quem trabalha há mais tempo. */
export const emOrdem = <P extends Pessoa>(gente: readonly P[]): P[] => [...gente].sort((a, b) => PRIMEIRO[a.estado] - PRIMEIRO[b.estado] || a.desde - b.desde);

/** Quanto cada marca sobe para não cobrir outra. A de baixo na tela, que está mais perto, fica no lugar. */
export function semCobrir(marcas: readonly { x: number; y: number; w: number; h: number }[], folga = 3): number[] {
  const sobe = marcas.map(() => 0), postas: { x: number; y: number; w: number; h: number }[] = [];
  for (const i of marcas.map((_, i) => i).sort((a, b) => marcas[b]!.y - marcas[a]!.y)) {
    const m = marcas[i]!;
    let y = m.y;
    for (let n = 0; n <= postas.length; n++) {
      const bate = postas.find((p) => Math.abs(p.x - m.x) < (p.w + m.w) / 2 + folga && y - m.h < p.y + folga && y > p.y - p.h - folga);
      if (!bate) break;
      y = bate.y - bate.h - folga;
    }
    sobe[i] = m.y - y;
    postas.push({ ...m, y });
  }
  return sobe;
}

/** Pixels por metro em que a etiqueta tem o tamanho natural; ela cresce e encolhe um pouco com a câmera. */
const PX_NATURAL = 42;
/** Prende etiquetas e rostos ao ponto deles na cena, no mesmo quadro do desenho. Quem cobriria outro sobe, e a haste mostra de quem ele é. */
export function prenderNaCena(nos: Iterable<[string, HTMLElement]>, ponto: (chave: string) => { x: number; y: number; inView: boolean } | undefined, px = PX_NATURAL): void {
  const k = Math.min(1.35, Math.max(0.92, px / PX_NATURAL)), vistos: { no: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
  for (const [chave, no] of nos) {
    const p = ponto(chave), caixa = chave.startsWith("caixa:");
    no.style.opacity = p?.inView ? "1" : "0";
    no.style.pointerEvents = p?.inView ? "auto" : "none";
    if (p?.inView) vistos.push({ no, x: p.x, y: p.y, w: k * (caixa ? 13 + (no.textContent?.length ?? 4) * 6.3 : 34), h: k * (caixa ? 18 : 34) });
  }
  const sobe = semCobrir(vistos);
  vistos.forEach(({ no, x, y }, i) => {
    const haste = 7 * k + sobe[i]!;
    no.style.setProperty("--haste", `${haste / k}px`);
    no.style.transform = `translate3d(${x.toFixed(1)}px, ${(y - haste).toFixed(1)}px, 0) translate(-50%, -100%) scale(${k.toFixed(3)})`;
  });
}

const CSS = `.eq-linha{display:flex;gap:10px;align-items:center;width:100%;border:0;border-radius:11px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:7px 8px}
.eq-linha:hover,.eq-linha[data-foco=true]{background:rgba(255,255,255,.08)}
.eq-acao{border:1px solid rgba(255,255,255,.14);border-radius:8px;background:rgba(255,255,255,.06);color:#f4f5f7;font:inherit;font-size:12px;padding:5px 10px;cursor:pointer;white-space:nowrap}
.eq-acao:hover{background:rgba(255,255,255,.15)}.eq-acao[data-forte=true]{background:#f4f5f7;color:#14171f;border-color:transparent;font-weight:600}
.eq-rosto{position:relative;flex-shrink:0;border-radius:50%;display:grid;place-items:center;background:#2a303d;color:#f4f5f7;font-weight:700;box-shadow:0 0 0 2px #12151c,0 0 0 4px var(--eq)}
.eq-rosto img{width:100%;height:100%;border-radius:50%;object-fit:cover}
.eq-rosto[data-estado=trabalhando]::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:2px solid var(--eq);animation:eq-onda 2.4s ease-out infinite}
.eq-linha:focus-visible,.eq-acao:focus-visible,.eq-pino:focus-visible{outline:2px solid #f4f5f7;outline-offset:2px}
.eq-haste{position:absolute;left:50%;top:100%;width:1.5px;margin-left:-.75px;height:var(--haste,6px);opacity:.75;pointer-events:none}
@keyframes eq-onda{0%{transform:scale(1);opacity:.8}70%,100%{transform:scale(1.45);opacity:0}}
@media (prefers-reduced-motion:reduce){.eq-rosto::after{animation:none!important}}`;

const iniciais = (nome: string): string => nome.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
export function rosto(h: any, p: Pessoa, lado: number): any {
  return h("span", { className: "eq-rosto", "data-estado": p.estado, style: { width: lado, height: lado, fontSize: lado * 0.38, "--eq": COR[p.estado] } }, p.foto ? h("img", { src: p.foto, alt: "", draggable: false }) : iniciais(p.nome));
}

export interface Acoes<P> { conversa?: (p: P, turno?: number) => void; atividade?: (p: P, turno?: number) => void; perfil?: (p: P) => void; dispensa?: (p: P) => void }
export interface Painel<P extends Pessoa> { gente: readonly P[]; total: number; aberto: boolean; foco: string | null; escolhido: string | null; abrir: (sim: boolean) => void; aponta: (chave: string | null) => void; escolhe: (p: P) => void; equipe?: () => void; acoes: Acoes<P> }

const acao = (h: any, texto: string, fazer: (() => void) | undefined, extra: Record<string, unknown> = {}): any => fazer && h("button", { type: "button", className: "eq-acao", onClick: fazer, ...extra }, texto);

function aberta<P extends Pessoa>(h: any, p: P, a: Acoes<P>): any {
  const varias = p.estado === "trabalhando" && p.turnos.length > 1;
  return h("div", { style: { padding: "0 8px 9px 52px", display: "grid", gap: 7 } },
    varias && h("div", { "data-floor3d-multi-session": String(p.turnos.length), style: { fontSize: 11.5, opacity: 0.7 } }, `${p.turnos.length} sessões simultâneas`),
    varias ? p.turnos.map((t, i) => h("button", { key: i, type: "button", className: "eq-acao", style: { textAlign: "left", whiteSpace: "normal" }, title: "Abrir esta conversa", onClick: () => a.conversa?.(p, i) }, `${fraseDoPasso(t).frase}, há ${haQuanto(t.startedAt)}`))
      : fraseDoPasso(p.turnos[0]!).detalhe && p.estado === "trabalhando" && h("code", { style: { fontSize: 11, opacity: 0.66, overflowWrap: "anywhere" } }, fraseDoPasso(p.turnos[0]!).detalhe),
    h("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
      acao(h, p.estado === "pronto" ? "Abrir resposta" : "Conversa", a.conversa && (() => a.conversa!(p)), { "data-forte": p.estado === "pronto", "data-floor3d-open-response": p.chave }),
      acao(h, "Atividade", a.atividade && (() => a.atividade!(p)), { "data-floor3d-open-activity": p.chave }),
      acao(h, "Perfil", a.perfil && (() => a.perfil!(p))),
      p.estado === "pronto" && acao(h, "Já li", a.dispensa && (() => a.dispensa!(p)))));
}

/** O painel do canto. Fechado, vira a fila de rostos. */
export function equipeAoVivo<P extends Pessoa>(h: any, q: Painel<P>): any {
  const gente = emOrdem(q.gente), trabalhando = gente.filter((p) => p.estado === "trabalhando").length;
  return h("section", { key: "equipe-ao-vivo", "data-equipe-ao-vivo": q.aberto ? "aberta" : "fechada", "aria-label": "Equipe ao vivo", style: { ...VIDRO, borderRadius: 14, padding: 6, display: "flex", flexDirection: "column", minHeight: 0, alignSelf: "flex-end", width: q.aberto ? "100%" : "auto", pointerEvents: "auto" } },
    h("style", null, CSS),
    h("header", { style: { display: "flex", alignItems: "center", gap: 8, padding: "3px 4px 3px 8px", minHeight: 30 } },
      q.aberto || !gente.length ? h("strong", { style: { flex: 1, fontSize: 12.5, fontWeight: 650, whiteSpace: "nowrap" } }, trabalhando ? `${trabalhando} trabalhando agora` : gente.length ? "Respostas para ler" : "Ninguém trabalhando agora")
        : h("div", { style: { display: "flex", gap: 11, padding: "3px 6px 3px 0" } }, gente.slice(0, 7).map((p) => h("button", { key: p.chave, type: "button", className: "eq-pino", title: `${p.nome}: ${p.estado === "pronto" ? "respondeu" : fraseDoPasso(p.turnos[0]!).frase}`, style: { border: 0, background: "transparent", padding: 0, cursor: "pointer", borderRadius: "50%" }, onMouseEnter: () => q.aponta(p.chave), onMouseLeave: () => q.aponta(null), onClick: () => { q.abrir(true); q.escolhe(p); } }, rosto(h, p, 26)))),
      acao(h, `Equipe (${q.total})`, q.equipe, { title: "Ver todos os agentes, com função e modelo" }),
      gente.length > 0 && acao(h, q.aberto ? "Recolher" : "Abrir", () => q.abrir(!q.aberto), { "aria-expanded": q.aberto })),
    q.aberto && gente.length > 0 && h("div", { style: { overflowY: "auto", minHeight: 0 } }, gente.map((p) => {
      const passo = fraseDoPasso(p.turnos[0]!), sel = q.escolhido === p.chave;
      return h("div", { key: p.chave, "data-pessoa": p.chave, "data-estado": p.estado, onMouseEnter: () => q.aponta(p.chave), onMouseLeave: () => q.aponta(null), style: { borderRadius: 11, background: sel ? "rgba(255,255,255,0.06)" : "transparent" } },
        h("button", { type: "button", className: "eq-linha", "data-foco": q.foco === p.chave, "aria-expanded": sel, onClick: () => q.escolhe(p) }, rosto(h, p, 30),
          h("span", { style: { flex: 1, minWidth: 0 } },
            h("span", { style: { display: "flex", gap: 8, alignItems: "baseline" } }, h("strong", { style: { flex: 1, fontSize: 13, fontWeight: 650, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, p.nome), h("span", { style: { fontSize: 11.5, opacity: 0.62, fontVariantNumeric: "tabular-nums", flexShrink: 0 } }, haQuanto(p.desde))),
            h("span", { style: { display: sel ? "block" : "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 12, lineHeight: 1.4, color: p.estado === "trabalhando" ? "rgba(244,245,247,0.8)" : COR[p.estado] } }, p.estado === "pronto" ? "Resposta pronta no chat do Buzz" : p.turnos.length > 1 && !sel ? `${passo.frase}, e mais ${p.turnos.length - 1}` : passo.frase))),
        sel && aberta(h, p, q.acoes));
    })));
}

/** O canto de cima à direita: a equipe e, embaixo dela, a ficha de quem está apontado. */
export const colunaDaEquipe = (h: any, ...partes: any[]): any => h("div", { style: { position: "absolute", top: 10, right: 10, zIndex: 25, width: 300, maxHeight: "calc(100% - 236px)", display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" } }, ...partes);

/** O rosto por cima do boneco. O nome e a frase só abrem em quem está apontado. */
export function rostosNaCena<P extends Pessoa>(h: any, q: { gente: readonly P[]; foco: string | null; no: (chave: string, el: HTMLElement | null) => void; aponta: (chave: string | null) => void; escolhe: (p: P) => void }): any {
  return h("div", { key: "rostos", "data-floor3d-speech-layer": "true", style: { position: "absolute", inset: 0, zIndex: 14, pointerEvents: "none", overflow: "hidden" } },
    q.gente.map((p) => {
      const foco = q.foco === p.chave;
      return h("button", { key: p.chave, type: "button", className: "eq-pino", "data-floor3d-speech-bubble": p.chave, "data-bubble-state": p.estado, "aria-label": `${p.nome}: ${fraseDoPasso(p.turnos[0]!).frase}`, ref: (el: HTMLElement | null) => q.no(p.chave, el), onMouseEnter: () => q.aponta(p.chave), onMouseLeave: () => q.aponta(null), onClick: () => q.escolhe(p), style: { position: "absolute", top: 0, left: 0, opacity: 0, border: 0, padding: 0, background: "transparent", color: "#f4f5f7", font: "inherit", cursor: "pointer", transformOrigin: "50% 100%", zIndex: foco ? 2 : 1 } },
        rosto(h, p, foco ? 34 : 24), h("i", { className: "eq-haste", style: { background: COR[p.estado], marginTop: 4, height: "calc(var(--haste, 6px) - 4px)" } }),
        foco && h("span", { style: { ...VIDRO, position: "absolute", left: "50%", bottom: "calc(100% + 10px)", transform: "translateX(-50%)", borderRadius: 10, padding: "5px 10px", whiteSpace: "nowrap", fontSize: 12 } }, h("strong", { style: { fontWeight: 650 } }, p.nome), ` ${p.estado === "pronto" ? "respondeu" : fraseDoPasso(p.turnos[0]!).frase.toLowerCase()}`));
    }));
}

type Quem = { key?: string; pubkey?: string; name?: string };
interface Portas<T> { onOpenTurnInSideChat?: (t: T) => void; onOpenAgentDm?: (a: Quem) => void; onOpenAgentActivity?: (a: Quem & { channelId?: string; rootId?: string }) => void; onOpenAgentProfile?: (a: Quem) => void }
/** O que cada botão do painel abre no Buzz. Abrir a resposta já a marca como lida. */
export function acoesDoBuzz<T extends Turno & { channelId?: string; threadRootId?: string; messageId?: string }, P extends Pessoa<T> & { agentKey: string; pubkey: string }>(b: Portas<T>, lida: (p: P) => void): Acoes<P> {
  const quem = (p: P) => ({ key: p.agentKey, pubkey: p.pubkey, name: p.nome });
  return {
    conversa: (p, i = 0) => { const t = p.turnos[i]!; if (p.estado === "pronto") lida(p); if (t.channelId && b.onOpenTurnInSideChat) b.onOpenTurnInSideChat(t); else b.onOpenAgentDm?.(quem(p)); },
    atividade: b.onOpenAgentActivity && ((p, i = 0) => { const t = p.turnos[i]!; b.onOpenAgentActivity!({ ...quem(p), channelId: t.channelId || "", rootId: t.threadRootId || t.messageId || undefined }); }),
    perfil: b.onOpenAgentProfile && ((p) => b.onOpenAgentProfile!(quem(p))),
    dispensa: lida,
  };
}
