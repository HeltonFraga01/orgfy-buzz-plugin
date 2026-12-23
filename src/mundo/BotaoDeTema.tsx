// O botão de sol e lua. Mostra o tema para onde vai: sol no escuro, lua no claro.
import type { Context } from "@buzz/author";
import { aoMudarTema, temaAtual, trocarTema } from "./tema";

export function usarTema(React: any): ReturnType<typeof temaAtual> {
  const [tema, setTema] = React.useState(temaAtual);
  React.useEffect(() => aoMudarTema(() => setTema(temaAtual())), []);
  return tema;
}

const RAIOS = [0, 45, 90, 135, 180, 225, 270, 315].map((g) => { const a = (g * Math.PI) / 180, p = (r: number) => `${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`; return `M${p(7.6)}L${p(10)}`; }).join("");

export function createBotaoDeTema(ctx: Context) {
  const React = ctx.react, h = React.createElement;
  /** `naCena`: entre os botões de uma cena 3D, com o vidro escuro deles. */
  return function BotaoDeTema({ naCena }: { naCena?: boolean }) {
    const claro = usarTema(React) === "claro", rotulo = claro ? "Mudar para o modo escuro" : "Mudar para o modo claro";
    return h("button", { type: "button", className: naCena ? "of-btn" : "of-icon-circle-btn", ...(naCena ? { style: { background: "rgba(18, 20, 26, 0.88)", display: "inline-flex", alignItems: "center" } } : {}), "data-botao-tema": claro ? "claro" : "escuro", title: rotulo, "aria-label": rotulo, onClick: trocarTema },
      h("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        claro ? h("path", { d: "M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z" }) : [h("circle", { key: "c", cx: 12, cy: 12, r: 4.1 }), h("path", { key: "r", d: RAIOS })]));
  };
}
