// FM8-MIRANTE-E-TORRE: o que o telão de cada andar diz. Só número lido; o que não foi lido aparece como "—".
import type { HoldingControlPlaneSnapshot } from "../../services/holding-service";
import { type Esteira, VAGAS_CI, quantas } from "../codeden-floor/scene/esteira";

export interface Cartao { k: string; v: string; sub: string }
export type ModoTelao = 0 | 1 | 2 | 3;
export const MODOS: readonly string[] = ["RESUMO", "LINHA", "ENTREGAS", "PROTOCOLO"];
export interface AndarDoTelao { slug: string; isBoard?: boolean; estagio: string; agentesCount: number; workingCount: number; linha: Esteira | null }

export const SEM_DADO = "—";
const n = (x: number | null | undefined): string => (x == null || !Number.isFinite(x) ? SEM_DADO : String(x));
/** PRs abertos: tudo o que saiu da mesa do agente e ainda não entrou na main. A rodada da main não é PR. */
export const prsNaLinha = (e: Esteira): number => e.caixas.filter((c) => c.numero > 0 && !["ideia", "pronto", "main"].includes(c.lugar)).length;

export function cartoes(a: AndarDoTelao, modo: ModoTelao, gastoHoje: number | null | undefined, holding?: HoldingControlPlaneSnapshot | null): Cartao[] {
  const e = a.linha, semRepo = "sem repo no Forgejo";
  if (modo === 1) return [
    { k: "CI RODANDO", v: e ? `${quantas(e, "rodando")}/${Math.max(VAGAS_CI, quantas(e, "rodando"))}` : SEM_DADO, sub: e ? `${quantas(e, "fila")} na fila` : semRepo },
    { k: "NO CONSERTO", v: n(e && quantas(e, "conserto")), sub: e ? "voltam ao agente" : semRepo },
    { k: "EM REVISÃO", v: n(e && quantas(e, "revisao")), sub: e ? `${quantas(e, "aprovado")} aprovados` : semRepo },
  ];
  if (modo === 2) return [
    { k: "NA MAIN HOJE", v: n(e?.naMainHoje), sub: e ? "PRs integrados" : semRepo },
    { k: "CI DA MAIN", v: e?.main ? { verde: "VERDE", vermelha: "VERMELHO", rodando: "RODANDO" }[e.main] : SEM_DADO, sub: e?.main === "vermelha" ? "nada entra até consertar" : e ? "última rodada" : semRepo },
    { k: "ESPERAM VOCÊ", v: n(e?.esperandoVoce), sub: e ? "cards bloqueados" : semRepo },
  ];
  if (modo === 3) {
    const p = holding?.protocolSummary;
    return [
      { k: "NIP-99 (30402)", v: n(a.isBoard ? p?.nip99Total : p?.servicesByUnit?.[a.slug.toLowerCase()]), sub: a.isBoard ? "serviços no catálogo" : "serviços deste andar" },
      { k: "NIP-89 (31990)", v: n(p?.nip89Total), sub: "unidades na Holding" },
      { k: "ENTRE EMPRESAS", v: p ? `${p.intercompanyActive}/${p.intercompanyTotal}` : SEM_DADO, sub: "contratos ativos" },
    ];
  }
  return [
    { k: a.isBoard ? "CONSELHEIROS" : "AGENTES", v: n(a.agentesCount), sub: `${a.workingCount} em turno` },
    { k: "PRS NA LINHA", v: n(e && prsNaLinha(e)), sub: e ? `${e.ideias + quantas(e, "pronto")} cards esperando` : semRepo },
    a.isBoard ? { k: "GASTO HOJE", v: gastoHoje == null ? SEM_DADO : `$${gastoHoje.toFixed(2)}`, sub: "da empresa aberta" } : { k: "NA MAIN HOJE", v: n(e?.naMainHoje), sub: e ? a.estagio : semRepo },
  ];
}
