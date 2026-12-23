// O registro das aparências. O agente diz o nome da sua em `aparencia`; quem não diz, ou diz uma que não está instalada, usa a padrão e nunca some da cena.
import { androide } from "./androide";
import type { Aparencia } from "./tipos";

const registro = new Map<string, Aparencia>();

/** Um pacote que chega depois, baixado ou de outro plugin, chama isto quando estiver pronto: a figura troca no quadro seguinte. */
export function registrarAparencia(a: Aparencia): void {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(a.id)) throw new Error(`id de aparência inválido: ${a.id}`);
  registro.set(a.id, a);
}
registrarAparencia(androide);

export const APARENCIA_PADRAO = androide.id;
export const aparencias = (): readonly Aparencia[] => [...registro.values()];
export const aparenciaDe = (id?: string | null): Aparencia => registro.get(id ?? "") ?? androide;
export type { Aparencia, Cores, Material, Momento, Poe, Quadro } from "./tipos";
