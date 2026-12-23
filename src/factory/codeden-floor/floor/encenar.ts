// Um quadro da história: quem precisa buscar card levanta, todos andam, e a caixa segue as mãos de quem a pegou.
import { type Ponto, naMesa } from "../scene/esteira";
import { seatAt, type WorkshopLayout } from "../scene/layout";
import type { LookoutLayout } from "../scene/lookout";
import type { Scene } from "../scene/scene-model";
import type { FigureFrame } from "./frames";
import type { Linha } from "./linha";
import type { FloorMotion } from "./motion";

export function encenar(linha: Linha, passos: FloorMotion, scene: Scene, layout: WorkshopLayout, t: number, lookout: LookoutLayout | null = null): FigureFrame[] {
  const jaVao = passos.maos([]);
  for (const { caixa, pos } of linha.aBuscar()) {
    const quem = jaVao.has(caixa.id) ? undefined : scene.agents.find((a) => a.card?.item.id === caixa.id);
    if (quem) passos.buscar(scene, layout, caixa.id, quem, pos);
  }
  const quadros = passos.frames(scene, layout, t, lookout);
  linha.seguir(passos.maos(quadros));
  return quadros;
}

/** Em que mesa está cada card que tem agente. */
export function mesasDosCards(scene: Scene, layout: WorkshopLayout): Map<string, Ponto> {
  return new Map(scene.agents.flatMap((a) => {
    const id = a.role === "builder" ? a.card?.item.id : undefined, ref = scene.seating.seats.get(a.key), mesa = id && ref ? seatAt(layout, ref.station, ref.tile)?.desk : null;
    return id && mesa ? [[id, naMesa(mesa)] as [string, Ponto]] : [];
  }));
}
