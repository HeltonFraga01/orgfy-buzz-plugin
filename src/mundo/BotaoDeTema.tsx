// O botão de tema: sol, pôr do sol e lua. Mostra o tema de agora; cada clique passa para o próximo.
import type { Context } from "@buzz/author";
import { TEMAS, type Tema, aoMudarTema, temaAtual, trocarTema } from "./tema";

export function usarTema(React: any): ReturnType<typeof temaAtual> {
  const [tema, setTema] = React.useState(temaAtual);
  React.useEffect(() => aoMudarTema(() => setTema(temaAtual())), []);
  return tema;
}

const raios = (de: number, ate: number, y: number): string => { let d = ""; for (let g = de; g <= ate; g += 45) { const a = (g * Math.PI) / 180, p = (r: number) => `${(12 + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}`; d += `M${p(7.4)}L${p(9.8)}`; } return d; };
const TEMA: Record<Tema, { nome: string; traco: string }> = {
  claro: { nome: "claro", traco: `M16.1 12a4.1 4.1 0 1 1-8.2 0a4.1 4.1 0 1 1 8.2 0${raios(0, 315, 12)}` },
  entardecer: { nome: "entardecer", traco: `M7.9 16a4.1 4.1 0 0 1 8.2 0M2.5 16h2.6M18.9 16h2.6M6 20.2h12${raios(225, 315, 16)}` },
  noite: { nome: "noite", traco: "M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z" },
};

export function createBotaoDeTema(ctx: Context) {
  const React = ctx.react, h = React.createElement;
  /** `naCena`: entre os botões de uma cena 3D, com o vidro escuro deles. */
  return function BotaoDeTema({ naCena }: { naCena?: boolean }) {
    const tema: Tema = usarTema(React), proximo = TEMAS[(TEMAS.indexOf(tema) + 1) % TEMAS.length]!, rotulo = `Modo ${TEMA[tema].nome}. Clique para o modo ${TEMA[proximo].nome}`;
    return h("button", { type: "button", className: naCena ? "of-btn" : "of-icon-circle-btn", ...(naCena ? { style: { background: "rgba(18, 20, 26, 0.88)", display: "inline-flex", alignItems: "center" } } : {}), "data-botao-tema": tema, title: rotulo, "aria-label": rotulo, onClick: trocarTema },
      h("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: TEMA[tema].traco })));
  };
}
