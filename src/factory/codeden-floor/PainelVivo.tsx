// Os cartões por cima da cena: três números lidos e a linha inteira, estação por estação. Clicar numa estação leva a câmera até ela.
import { FAIXAS_CI, type Esteira, numerosDaLinha, quantas } from "./scene/esteira";
import { prsNaLinha } from "../torre/telao";
import type { ZoneId } from "./scene/layout";

export interface CartaoVivo { chave: string; rotulo: string; valor: string; detalhe: string; tom: "neutro" | "bom" | "atencao" | "ruim" }

export function cartoesVivos(e: Esteira, trabalhando: number, equipe: number): CartaoVivo[] {
  const rodando = quantas(e, "rodando"), fila = quantas(e, "fila"), vagas = Math.max(FAIXAS_CI.main + FAIXAS_CI.prs, rodando), conserto = quantas(e, "conserto");
  const naPonte = e.naPonte ?? 0;
  const lista: CartaoVivo[] = [
    { chave: "main", rotulo: "Na main hoje", valor: String(e.naMainHoje), detalhe: e.main ? { verde: "main verde", vermelha: "main vermelha: nada entra", rodando: "CI da main rodando" }[e.main] : "main ainda não lida", tom: e.main === "vermelha" ? "ruim" : e.main === "verde" ? "bom" : "neutro" },
    { chave: "linha", rotulo: "PRs na linha", valor: String(prsNaLinha(e)), detalhe: `CI ${rodando} de ${vagas}${fila ? ` · ${fila} na fila` : ""}${conserto ? ` · ${conserto} no conserto` : ""}`, tom: conserto ? "atencao" : "neutro" },
    { chave: "equipe", rotulo: "Equipe", valor: String(trabalhando), detalhe: `trabalhando agora, de ${equipe}${naPonte ? ` · ${naPonte} na ponte` : ""}`, tom: trabalhando || naPonte ? "bom" : "neutro" },
  ];
  if (e.esperandoVoce) lista.push({ chave: "voce", rotulo: "Esperam você", valor: String(e.esperandoVoce), detalhe: "cards bloqueados", tom: "ruim" });
  return lista;
}

const TOM = { neutro: "#8b95a5", bom: "#3ecf8e", atencao: "#f0b43c", ruim: "#ff6b60" } as const;
/** Sem borrão de fundo: ele seria refeito a cada quadro da cena. */
export const VIDRO = { border: "1px solid rgba(255, 255, 255, 0.11)", background: "rgba(17, 20, 27, 0.88)", boxShadow: "0 10px 30px rgba(8, 12, 24, 0.28)", color: "#f4f5f7" } as const;

export function painelVivo(h: any, p: { esteira: Esteira; trabalhando: number; comAgente: number; equipe: number; estreito: boolean; recuo: number; irPara: (z: ZoneId) => void }): any {
  const linha = numerosDaLinha(p.esteira, p.comAgente);
  return [
    h("div", { key: "cartoes", "data-painel-vivo": "cartoes", style: { position: "absolute", top: 12, left: 12 + p.recuo, zIndex: 16, display: "flex", flexWrap: "wrap", gap: 8, maxWidth: `calc(100% - ${334 + p.recuo}px)`, pointerEvents: "none" } },
      cartoesVivos(p.esteira, p.trabalhando, p.equipe).map((c) => h("div", { key: c.chave, "data-cartao-vivo": c.chave, style: { ...VIDRO, borderRadius: 12, padding: "9px 13px 10px", minWidth: 128 } },
        h("div", { style: { fontSize: 11.5, fontWeight: 500, color: "rgba(244,245,247,0.68)" } }, c.rotulo),
        h("div", { style: { fontSize: 25, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" } }, c.valor),
        h("div", { style: { display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "rgba(244,245,247,0.82)", whiteSpace: "nowrap" } }, h("span", { style: { width: 6, height: 6, borderRadius: 6, background: TOM[c.tom], flexShrink: 0 } }), c.detalhe)))),
    h("div", { key: "fluxo", "data-painel-vivo": "fluxo", role: "group", "aria-label": "A linha, estação por estação", style: { ...VIDRO, position: "absolute", left: 12 + p.recuo, bottom: 12, zIndex: 16, display: "flex", alignItems: "stretch", borderRadius: 14, padding: 5, maxWidth: `calc(100% - ${70 + p.recuo}px)`, overflowX: "auto" } },
      linha.map((n, i) => h("button", { key: n.id, type: "button", "data-fluxo-estacao": n.id, title: `Ver ${n.nome} de perto`, onClick: () => p.irPara(n.id), style: { position: "relative", border: 0, borderRadius: 10, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer", padding: p.estreito ? "5px 8px" : "6px 12px", textAlign: "left", flexShrink: 0, borderLeft: i ? "1px solid rgba(255,255,255,0.08)" : 0, borderTopLeftRadius: i ? 0 : 10, borderBottomLeftRadius: i ? 0 : 10 } },
        h("div", { style: { fontSize: 17, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: "tabular-nums", color: n.alerta ? TOM.ruim : n.total ? "#f4f5f7" : "rgba(244,245,247,0.42)" } }, n.total),
        h("div", { style: { fontSize: 11, color: "rgba(244,245,247,0.7)", whiteSpace: "nowrap" } }, n.nome)))),
  ];
}
