// A tela da holding: o mapa da cidade. Cada empresa é um prédio, e entrar nele abre a fábrica dela. A sede abre a Torre, com os andares.
import { createBotaoDeTema } from "./BotaoDeTema";
import { aoMudarTema } from "./tema";
import type { Context } from "@buzz/author";
import { type Etiqueta, MapaDaCidade } from "../factory/codeden-floor/floor/mapa";
import { readPalette } from "../factory/codeden-floor/floor/palette";
import { type Vizinho, obraDe, vizinhosDaHolding } from "../factory/codeden-floor/floor/predios";
import type { Esteira } from "../factory/codeden-floor/scene/esteira";

const ESCOLHA = "orgfy.mapa.animado";
/** Vale a escolha feita na tela; sem ela, a preferência de movimento do sistema. */
function animadoDeInicio(): boolean {
  try { const v = localStorage.getItem(ESCOLHA); if (v) return v === "sim"; } catch { /* sem armazenamento, segue a preferência */ }
  return !(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
}

const VIDRO = { border: "1px solid rgba(255,255,255,0.13)", background: "rgba(17,20,27,0.76)", backdropFilter: "blur(14px) saturate(1.3)", color: "#f4f5f7", boxShadow: "0 8px 24px rgba(8,12,24,0.3)" } as const;

/** Soma só o que foi lido: sem nenhuma linha lida, não há número. */
export function naMainDaHolding(slugs: readonly string[], linhaDe?: (slug: string) => Esteira | null): number | null {
  const lidas = slugs.map((s) => linhaDe?.(s) ?? null).filter((e): e is Esteira => Boolean(e));
  return lidas.length ? lidas.reduce((a, e) => a + e.naMainHoje, 0) : null;
}
export const situacaoDoPredio = (v: Vizinho): string => ({ construindo: "em implantação", parada: "parada", pronta: `${v.trabalhando} de ${v.agentes} trabalhando` })[v.torre ? "pronta" : obraDe(v.estagio)];

export function createHoldingViewComponent(ctx: Context, Torre: any) {
  const React = ctx.react, h = React.createElement, BotaoDeTema = createBotaoDeTema(ctx);

  function Mapa({ vizinhos, naMain, onEntrar }: { vizinhos: Vizinho[]; naMain: number | null; onEntrar: (slug: string) => void }) {
    const casa = React.useRef<HTMLDivElement | null>(null), palco = React.useRef<MapaDaCidade | null>(null), nos = React.useRef<Map<string, HTMLElement>>(new Map()), entrar = React.useRef(onEntrar);
    entrar.current = onEntrar;
    const [apontado, setApontado] = React.useState<string | null>(null), [semWebgl, setSemWebgl] = React.useState(false), [tema, setTema] = React.useState(0), [animado, setAnimado] = React.useState<boolean>(animadoDeInicio);
    React.useEffect(() => {
      if (!casa.current) return;
      try {
        palco.current = new MapaDaCidade(casa.current, {
          etiquetas: (es: Etiqueta[]) => { for (const e of es) { const no = nos.current.get(e.slug); if (no) { no.style.opacity = e.visivel ? "1" : "0"; no.style.transform = `translate3d(${Math.round(e.x)}px, ${Math.round(e.y)}px, 0) translate(-50%, -100%)`; } } },
          aponta: setApontado, entra: (s) => entrar.current(s),
        });
      } catch { setSemWebgl(true); }
      const desligar = aoMudarTema(() => setTema((v) => v + 1));
      return () => { desligar(); palco.current?.dispose(); palco.current = null; };
    }, []);
    const chave = JSON.stringify([vizinhos, naMain]);
    React.useEffect(() => { palco.current?.mostrar(vizinhos, readPalette(), naMain); }, [chave, tema]);
    React.useEffect(() => { palco.current?.animar(animado); }, [animado]);
    const trocar = () => { const v = !animado; setAnimado(v); try { localStorage.setItem(ESCOLHA, v ? "sim" : "nao"); } catch { /* vale só nesta visita */ } };
    const trabalhando = vizinhos.find((v) => v.torre)?.trabalhando ?? 0, equipe = vizinhos.find((v) => v.torre)?.agentes ?? 0, empresas = vizinhos.filter((v) => !v.torre);
    const cartoes: [string, string, string][] = [["Empresas", String(empresas.length), empresas.some((v) => obraDe(v.estagio) !== "pronta") ? `${empresas.filter((v) => obraDe(v.estagio) === "construindo").length} em implantação` : "todas operando"], ["Equipe", String(trabalhando), `trabalhando agora, de ${equipe}`], ...(naMain === null ? [] : [["Na main hoje", String(naMain), "somando as empresas lidas"] as [string, string, string]])];
    return h("div", { ref: casa, "data-mapa-holding": "true", "data-sobre-cena": "true", style: { position: "relative", flex: 1, minHeight: "520px", borderRadius: "12px", border: "1px solid var(--border)", overflow: "hidden", background: "#1b2438" } },
      semWebgl && h("div", { style: { padding: 32 } }, "O mapa precisa de WebGL. As empresas continuam no seletor do topo."),
      h("div", { style: { position: "absolute", top: 12, left: 12, zIndex: 6, display: "flex", gap: 8, flexWrap: "wrap", pointerEvents: "none" } },
        cartoes.map(([r, v, d]) => h("div", { key: r, style: { ...VIDRO, borderRadius: 12, padding: "9px 13px 10px", minWidth: 118 } }, h("div", { style: { fontSize: 11.5, opacity: 0.7 } }, r), h("div", { style: { fontSize: 25, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" } }, v), h("div", { style: { fontSize: 11.5, opacity: 0.82 } }, d)))),
      h("div", { style: { position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none", overflow: "hidden" } },
        vizinhos.map((v) => h("button", {
          key: v.slug, type: "button", "data-mapa-predio": v.slug, ref: (no: HTMLElement | null) => { if (no) nos.current.set(v.slug, no); else nos.current.delete(v.slug); },
          title: v.torre ? "Abrir a Torre, com os andares" : `Entrar na fábrica: ${v.nome}`, onClick: () => onEntrar(v.slug), onMouseEnter: () => setApontado(v.slug), onMouseLeave: () => setApontado(null),
          style: { ...VIDRO, ...(apontado === v.slug ? { background: "rgba(40,47,63,0.94)", borderColor: "rgba(255,255,255,0.38)" } : {}), position: "absolute", top: 0, left: 0, opacity: 0, pointerEvents: "auto", borderRadius: 999, padding: "4px 10px", font: "inherit", fontSize: 11.5, cursor: "pointer", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", zIndex: apontado === v.slug ? 2 : 1 },
          "aria-label": `${v.torre ? "Holding" : v.nome}: ${situacaoDoPredio(v)}`,
        }, apontado === v.slug && h("strong", { style: { fontWeight: 650, marginRight: 6 } }, v.torre ? "Abrir a Torre" : `Entrar em ${v.nome}`), situacaoDoPredio(v)))),
      h("div", { style: { position: "absolute", right: 12, bottom: 12, zIndex: 6, display: "flex", gap: 6 } },
        h("button", { type: "button", className: "of-btn", "aria-pressed": animado, "data-mapa-animar": "true", style: { background: "rgba(18,20,26,0.88)" }, title: animado ? "Parar os carros e o balão, para poupar bateria" : "Pôr os carros e o balão para andar", onClick: trocar }, animado ? "Pausar" : "Animar"),
        h(BotaoDeTema, { naCena: true }),
        h("button", { type: "button", className: "of-btn", style: { background: "rgba(18,20,26,0.88)" }, title: "Enquadrar a cidade inteira", onClick: () => palco.current?.enquadrar() }, "⤢ Fit")));
  }

  return function HoldingView(props: any) {
    const [naSede, setNaSede] = React.useState(false), empresas = props.holding?.empresas ?? [];
    const vizinhos = vizinhosDaHolding(empresas, (props.telemetry?.byPubkey || {}) as any);
    // Sem o cadastro lido não há cidade para desenhar: a Torre já sabe lidar com isso.
    if (naSede || !vizinhos.length) return h("div", { style: { display: "flex", flexDirection: "column", flex: 1, gap: 8, minHeight: "560px" } }, vizinhos.length > 0 && h("div", null, h("button", { type: "button", className: "of-btn", onClick: () => setNaSede(false) }, "← Mapa da holding")), h(Torre, props));
    return h("div", { style: { display: "flex", flexDirection: "column", flex: 1, minHeight: "560px" } }, h(Mapa, { vizinhos, naMain: naMainDaHolding(vizinhos.filter((v) => !v.torre).map((v) => v.slug), props.linhaDe), onEntrar: (s: string) => (s === "tower" ? setNaSede(true) : props.onEnterFloor?.(s)) }));
  };
}
