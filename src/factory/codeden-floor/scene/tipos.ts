// FM8-BANCADA: os tipos de card do molde V4 (`- **Tipo:**` em `contratos/card-v4.md`), iguais nas três cenas.
import type { Rgb } from "../oklch";

export type TipoCard = "execucao" | "bug" | "seguranca" | "pesquisa" | "integracao" | "revisao" | "mae";
export const TIPOS: readonly TipoCard[] = ["mae", "execucao", "bug", "seguranca", "pesquisa", "integracao", "revisao"];
/** `execucao` é trabalho novo: na tela, "Feature". Mãe é o plano que se divide em cards filhos. */
export const NOME_TIPO: Record<TipoCard, string> = { mae: "Issue-mãe", execucao: "Feature", bug: "Bug", seguranca: "Segurança", pesquisa: "Pesquisa", integracao: "Integração", revisao: "Revisão" };
export const COR_TIPO: Record<TipoCard, Rgb> = { mae: [0.93, 0.76, 0.3], execucao: [0.24, 0.5, 0.95], bug: [0.9, 0.22, 0.22], seguranca: [0.96, 0.52, 0.14], pesquisa: [0.62, 0.36, 0.92], integracao: [0.12, 0.72, 0.76], revisao: [0.3, 0.74, 0.42] };
export const SEM_TIPO: Rgb = [0.82, 0.82, 0.8];

/** Tipo escrito no card, ou `null`. Texto fora da lista não vira outro tipo. */
export const tipoDoCard = (t: unknown): TipoCard | null => (TIPOS as readonly unknown[]).includes(t) ? (t as TipoCard) : null;
export const nomeDoTipo = (t: TipoCard | null | undefined): string => (t ? NOME_TIPO[t] : "Sem tipo");
export const corDoTipo = (t: TipoCard | null | undefined): Rgb => (t ? COR_TIPO[t] : SEM_TIPO);

/** Quantos cards de cada tipo, na ordem de `TIPOS`, sem os zerados; os sem tipo por último. */
export function contarTipos(itens: readonly { tipo?: TipoCard | null }[]): [TipoCard | null, number][] {
  return ([...TIPOS, null] as (TipoCard | null)[]).map((t): [TipoCard | null, number] => [t, itens.filter((i) => (i.tipo ?? null) === t).length]).filter(([, n]) => n > 0);
}
