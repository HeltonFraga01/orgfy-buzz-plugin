// O registro das aparências. O agente diz o nome da sua em `aparencia`; quem não diz, ou diz uma que não está instalada, usa a padrão e nunca some da cena.
import { androide } from "./androide";
import { seeded } from "../../factory/codeden-floor/floor/figure-look";
import { gente, mago, pintinho } from "./personagens";
import type { Aparencia } from "./tipos";

/** Muda a distribuição de todo mundo de uma vez. */
const SORTE = 56852;
const registro = new Map<string, Aparencia>();

/** Um pacote que chega depois, baixado ou de outro plugin, chama isto quando estiver pronto: a figura troca no quadro seguinte. */
export function registrarAparencia(a: Aparencia): void {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(a.id)) throw new Error(`id de aparência inválido: ${a.id}`);
  registro.set(a.id, a);
}
for (const a of [androide, pintinho, mago, gente]) registrarAparencia(a);

export const APARENCIA_PADRAO = androide.id;
export const aparencias = (): readonly Aparencia[] => [...registro.values()];
/** O cadastro escreve `mago` ou, para escolher também a cor, `mago:3`. */
export const aparenciaDe = (escolha?: string | null): Aparencia => registro.get((escolha ?? "").split(":")[0]!) ?? androide;
export const VARIANTES = 6;
export const varianteDe = (escolha?: string | null): number => Math.abs(Math.trunc(Number((escolha ?? "").split(":")[1]) || 0)) % VARIANTES;
/** Quem não escolheu ganha um personagem da casa e uma cor pelo nome: sempre os mesmos, em toda tela. */
export const aparenciaSorteada = (nome: string): string => `${[androide, pintinho, mago, gente][Math.floor(seeded(nome, SORTE) * 4)]!.id}:${Math.floor(seeded(nome, SORTE + 1) * VARIANTES)}`;
export type { Aparencia, Cores, Material, Momento, Poe, Quadro } from "./tipos";
