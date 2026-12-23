// Os materiais de toda aparência, um jogo por cena. Quem desenha pede pelo nome do contrato.
import { AdditiveBlending, DoubleSide, type Material as MaterialThree, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { type Kit, colour } from "../../factory/codeden-floor/floor/kit";
import type { FloorPalette } from "../../factory/codeden-floor/floor/palette";
import type { Material } from "./tipos";

/** O que muda no desenho por material: cor por figura, sombra e ordem. */
export const JEITO: Record<Material, { colours?: boolean; cast?: boolean; order?: number }> = {
  fosco: { colours: true, cast: true }, esmalte: { colours: true, cast: true }, metal: { colours: true, cast: true }, verniz: { colours: true, cast: true }, tinta: {}, branco: {}, luz: { colours: true }, vidro: { order: 2 }, holo: { colours: true, order: 3 }, cracha: {},
};

/** `fantasma`: figura planejada, ainda sem agente, meio transparente. */
/* `cracha` fica de fora de propósito: a etiqueta muda de agente para agente, então quem a cria é a equipe da cena (`tierBadge`, em `floor/crew.ts`), que troca o material dessa peça. O tipo de retorno obriga a tratar o caso. */
export function materiaisDaFigura(kit: Kit, fantasma = false): Record<Exclude<Material, "cracha">, MaterialThree> & { pintar(p: FloorPalette): void } {
  const x = fantasma ? { transparent: true, opacity: 0.45 } : {}, tinta = kit.matte(null, { roughness: 0.5, ...x }), vidro = kit.own(new MeshStandardMaterial({ transparent: true, opacity: 0.4, roughness: 0.1, depthWrite: false }));
  return {
    fosco: kit.matte(null, x), tinta, vidro,
    esmalte: kit.matte(null, { roughness: 0.32, metalness: 0.08, envMapIntensity: 2.6, ...x }),
    metal: kit.matte(null, { roughness: 0.42, metalness: 0.35, envMapIntensity: 3, ...x }),
    verniz: kit.matte(null, { roughness: 0.09, metalness: 0.25, envMapIntensity: 6, ...x }),
    branco: kit.own(new MeshBasicMaterial({ color: 0xffffff, ...x })), luz: kit.own(new MeshBasicMaterial(x)),
    holo: kit.own(new MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })),
    pintar(p) { tinta.color = colour(p.ink); vidro.color = colour(p.glass); },
  };
}
