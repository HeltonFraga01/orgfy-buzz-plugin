// Quantas vagas cada baia tem agora. A planta nasce daqui: cresce com a demanda e encolhe quando ela passa.
import type { Esteira, FaixaCi, LugarCaixa } from "./esteira";

/** Vagas de cada runner do Forgejo: `capacity` nas stacks `orgfy-ci-main` e `orgfy-forgejo-runner`. É o mínimo: rodando mais que isto, a cena ganha máquina. */
export const FAIXAS_CI: Record<FaixaCi, number> = { main: 1, prs: 2 };
type Baia = Exclude<LugarCaixa, "rodando" | "agente">;
export type Vagas = Record<Baia | "ciMain" | "ciPrs", number>;

/** Lote (cresce de fileira em fileira), mínimo e até onde a cena desenha; a placa mostra sempre o total. */
export const REGRA: Record<keyof Vagas, readonly [lote: number, minimo: number, teto: number]> = {
  ideia: [4, 16, 56], pronto: [2, 4, 24], conserto: [3, 3, 24], fila: [2, 4, 24], revisao: [2, 2, 24], aprovado: [2, 2, 18], main: [24, 24, 96],
  ciMain: [1, FAIXAS_CI.main, 3], ciPrs: [1, FAIXAS_CI.prs, 12],
};

/** Cresce na hora. Ao encolher, guarda um lote de folga: uma caixa que entra e sai não faz a parede ir e voltar. */
export function vagasPara(e: Pick<Esteira, "caixas">, antes: Vagas | null = null): Vagas {
  const conta = (k: keyof Vagas) => e.caixas.filter((c) => (c.lugar === "rodando" ? (c.faixa === "main" ? "ciMain" : "ciPrs") : c.lugar) === k).length;
  return Object.fromEntries((Object.keys(REGRA) as (keyof Vagas)[]).map((k) => {
    const [lote, minimo, teto] = REGRA[k], quer = Math.min(teto, Math.max(minimo, Math.ceil(conta(k) / lote) * lote)), tinha = antes?.[k] ?? 0;
    return [k, quer < tinha ? Math.min(tinha, quer + lote) : quer];
  })) as Vagas;
}

/** Fileiras para o fundo primeiro; passou de `fundo`, a baia alarga. */
export const colunasDe = (vagas: number, colunas: number, fundo: number): number => Math.max(colunas, Math.ceil(vagas / fundo));
export const FUNDO_ESPERA = 4, FUNDO_MESAS = 3, FUNDO_CI = 3;
/** Uma estante da main guarda isto; cheia, abre outra ao lado. */
export const POR_ESTANTE = 24;
