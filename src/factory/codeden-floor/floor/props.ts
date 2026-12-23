// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/props.ts
import {
  type BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";
import type { Rgb } from "../oklch";
import type { WorkshopLayout, ZoneId } from "../scene/layout";
import { NOME_LUGAR, type LugarCaixa, VAGAS_CI, maquinas, quantas, xDaPlaca } from "../scene/esteira";
import type { Scene } from "../scene/scene-model";
import { buildDeskProps } from "./desk-meshes";
import { type SeatUse, seatKey } from "./desk-props";
import { colour, type Kit } from "./kit";
import type { FloorPalette } from "./palette";
import { contarTipos } from "../scene/tipos";
import { boardCanvas, closedCanvas, dialCanvas, displayCanvas, placaDaMaquina, quadroDeTipos } from "./textures";
import { type BoxSpec, boxes } from "./workshop";

/**
 * Floor mode's live props (#420): what follows the factory's state rather than the layout. The
 * the board with the ideas waiting by type, the signal
 * tower (amber while CI runs), a crate on the belt for each agent merging, the status board over
 * the dock door (merges today, agents working, items waiting on you), the repair bay's crates
 * (at most 3, by kind), the budget dial (hidden without a budget) and, on each occupied desk, the
 * prop for its agent's step (`desk-props.ts`). Rebuilt when any of it changes.
 */

/** What the props show, to tell whether they need rebuilding. */
export function propsKey(
  scene: Scene,
  layout: WorkshopLayout,
  p: FloorPalette,
  occupied: ReadonlyMap<string, SeatUse>,
): string {
  return JSON.stringify([
    scene.tickets.ids.length,
    contarTipos(scene.esteira.caixas.filter((c) => c.lugar === "ideia")),
    scene.esteira.main,
    (Object.keys(NOME_LUGAR) as LugarCaixa[]).map((l) => quantas(scene.esteira, l)),
    scene.shipped,
    scene.board,
    scene.gauge === null ? null : Math.round(scene.gauge * 100),
    scene.draining !== null,
    [...occupied],
    layout.bounds,
    layout.vagas,
    p,
  ]);
}

/** A sign facing the camera: a plane with a canvas, turned 45° toward the viewer. */
function display(
  kit: Kit,
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  turn = Math.PI / 4,
) {
  const mesh = new Mesh(
    kit.own(new PlaneGeometry(w, h)),
    kit.own(
      new MeshStandardMaterial({
        map: kit.canvasTexture(canvas),
        roughness: 0.5,
        emissive: 0xffffff,
        emissiveIntensity: 0.12,
      }),
    ),
  );
  const material = mesh.material as MeshStandardMaterial;
  material.emissiveMap = material.map;
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  return mesh;
}

/** A repair bay crate's size. */
export const BAY_CRATE = { w: 0.42, h: 0.34, d: 0.42 };

export function buildProps(
  scene: Scene,
  layout: WorkshopLayout,
  p: FloorPalette,
  kit: Kit,
  unit: BoxGeometry,
  occupied: ReadonlyMap<string, SeatUse>,
): Group {
  const group = new Group();
  const add = (...meshes: (Mesh | null)[]) => {
    for (const m of meshes) if (m) group.add(m);
  };

  // Quantas ideias de cada tipo esperam. A soma é a mesma da placa do chão.
  const tipos = contarTipos(scene.esteira.caixas.filter((c) => c.lugar === "ideia"));
  add(
    display(
      kit,
      quadroDeTipos(scene.esteira.ideias, tipos, p),
      1.3,
      0.13 * (tipos.length + 2),
      layout.countSign.x - 0.25,
      0.62 + 0.065 * (tipos.length + 2),
      layout.countSign.z,
    ),
  );

  // O semáforo da main: verde passou, âmbar com CI em curso, vermelho falhou. Apagado, o Forgejo não informou.
  const tower = layout.signalTower;
  const lampGeo = kit.own(new CylinderGeometry(0.06, 0.06, 0.1, 20));
  const lamps: [Rgb, boolean][] = [
    [p.lamp.green, scene.esteira.main === "verde"],
    [p.lamp.amber, scene.esteira.main === "rodando"],
    [p.lamp.red, scene.esteira.main === "vermelha"],
  ];
  lamps.forEach(([rgb, lit], i) => {
    const m = new MeshStandardMaterial({
      color: colour(lit ? rgb : ([rgb[0] * 0.45, rgb[1] * 0.45, rgb[2] * 0.45] as Rgb)),
      emissive: colour(rgb),
      emissiveIntensity: lit ? 1.6 : 0.04,
      roughness: 0.3,
    });
    const lamp = new Mesh(lampGeo, kit.own(m));
    lamp.position.set(tower.x, 1.03 + i * 0.105, tower.z);
    group.add(lamp);
  });
  const cap = new Mesh(lampGeo, kit.matte(p.sign));
  cap.scale.set(1.05, 0.3, 1.05);
  cap.position.set(tower.x, 1.03 + 3 * 0.105 - 0.035, tower.z);
  group.add(cap);

  // The status board over the dock door: today's merges, agents working, items waiting on you.
  const door = layout.shipDoor;
  add(
    display(
      kit,
      boardCanvas(scene.shipped, scene.board.working, scene.board.waiting, p),
      1.8,
      0.55,
      layout.bounds.x1 + 0.15,
      1.62,
      door.z + 0.2,
    ),
  );

  // Uma placa com o número de cada estação de caixas, sob o nome dela na parede.
  const e = scene.esteira;
  const placas: [string, number, string][] = [["pronto", quantas(e, "pronto"), "PRONTOS"], ["conserto", quantas(e, "conserto"), "NO CONSERTO"], ["bench", scene.board.working, "TRABALHANDO"], ["fila", quantas(e, "fila"), "NA FILA"], ["ci", quantas(e, "rodando"), `DE ${Math.max(VAGAS_CI, quantas(e, "rodando"))} VAGAS`], ["review", quantas(e, "revisao"), "PARA REVISAR"], ["merge", quantas(e, "aprovado"), "APROVADOS"], ["ship", e.naMainHoje, "HOJE"]];
  for (const [id, total, nome] of placas) {
    add(display(kit, displayCanvas(String(total), nome, p), 1.08, 0.54, xDaPlaca(layout, id as ZoneId), 0.79, layout.bounds.z0 + 0.05, 0));
  }

  for (const m of maquinas(layout)) add(display(kit, placaDaMaquina(m.nome, m.faixa === "main", p), 0.72, 0.2, m.x - 0.14, 1.19, m.z + 0.33, 0));

  // Draining: a CLOSED sign hangs on intake's roll-up door until the factory resumes.
  if (scene.draining !== null)
    group.add(
      display(kit, closedCanvas(p), 0.9, 0.3, layout.inDoor.x, 0.75, layout.bounds.z0 + 0.06, 0),
    );

  // The budget dial on the back wall in its dark ring, when there is a budget.
  if (scene.gauge !== null) {
    const ring = new Mesh(kit.own(new CircleGeometry(0.27, 32)), kit.matte(p.sign));
    ring.position.set(layout.budgetDial.x, 0.78, layout.bounds.z0 + 0.008);
    group.add(ring);
    const dial = new Mesh(
      kit.own(new CircleGeometry(0.24, 40)),
      kit.matte(null, { map: kit.canvasTexture(dialCanvas(scene.gauge, p)) }),
    );
    dial.position.set(layout.budgetDial.x, 0.78, layout.bounds.z0 + 0.012);
    group.add(dial);
  }

  // Each occupied desk's prop for its agent's step (the laptops are part of the hall).
  group.add(buildDeskProps(layout, p, kit, unit, occupied));
  return group;
}
