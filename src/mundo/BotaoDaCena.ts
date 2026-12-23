// Os botões por cima de uma cena: quadrados, de vidro, só com desenho. O nome aparece ao apontar e para quem usa leitor de tela.
export const ESTILO_DO_BOTAO = { width: 34, height: 34, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.13)", borderRadius: 10, background: "rgba(17, 20, 27, 0.82)", color: "#f4f5f7", cursor: "pointer" } as const;
const TRACO = {
  simular: "M7 4.5v15l12-7.5Z", parar: "M7 7h10v10H7Z", numeros: "M4 20V11M10 20V4M16 20v-6M21 20H2", enquadrar: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M9 12h6M12 9v6",
  cheia: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7", sair: "M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6",
} as const;
export function botaoDaCena(h: any, b: { icone: keyof typeof TRACO; nome: string; ligado?: boolean; clique: () => void } & Record<`data-${string}`, string>): any {
  const { icone, nome, ligado, clique, ...dados } = b;
  return h("button", { key: icone, type: "button", title: nome, "aria-label": nome, ...(ligado === undefined ? {} : { "aria-pressed": ligado }), ...dados, onClick: clique, style: { ...ESTILO_DO_BOTAO, ...(ligado ? { background: "rgba(92, 100, 118, 0.95)" } : {}) } },
    h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: TRACO[icone] })));
}
export const colunaDeBotoes = (h: any, ...botoes: any[]): any => h("div", { role: "toolbar", "aria-label": "Controles da cena", "aria-orientation": "vertical", style: { position: "absolute", right: 12, bottom: 12, zIndex: 20, display: "grid", gap: 6 } }, ...botoes);
export const telaCheia = (casa: HTMLElement | null, cheia: boolean, avisa: (sim: boolean) => void) => ({
  icone: cheia ? "sair" as const : "cheia" as const, nome: cheia ? "Sair da tela cheia" : "Tela cheia",
  clique: () => { try { const sim = !document.fullscreenElement; void (sim ? casa?.requestFullscreen?.() : document.exitFullscreen?.()); avisa(sim); } catch { /* sem suporte, fica como está */ } },
});
