// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/lookout.ts
import {
  type BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rgb } from "../oklch";
import { LOOKOUT_DEPTH, LOOKOUT_WALL_H, type LookoutLayout, POD, SLAB_H, TABLE } from "../scene/lookout";
import { at, colour, type Kit } from "./kit";
import type { FloorPalette } from "./palette";
import { type Esteira, ZONA_DO_LUGAR, numerosDaLinha } from "../scene/esteira";
import { corDoTipo } from "../scene/tipos";
import { corDaCaixa } from "./caixas";
import { signAtlas, telaoDaLinha } from "./textures";
import { Lote, caixaRedonda } from "./lote";
import { tintas } from "./transporte";

/** O que o Mirante mostra da linha lá embaixo. */
export interface LinhaVista { esteira: Esteira; comAgente: number }
import { type BoxSpec, boxes } from "./workshop";

/**
 * The Lookout storey's build (#476): a slab with a back and left wall and glass railings on the
 * open sides, eight pods (a console with its area's name and a lamp, lit while that area's
 * reviewer works this round), the scout's map table and the hopper the filing chute starts
 * from. Built in the storey's own frame (its floor at y = 0); the stage lifts it into place.
 * The chute itself spans both storeys, so it's built apart (`buildChute`).
 */

/** What the Lookout shows, to tell whether it needs rebuilding. */
export function lookoutKey(l: LookoutLayout, lit: ReadonlySet<string>, p: FloorPalette): string {
  return JSON.stringify([l.bounds, l.y, l.pods.map((pod) => [pod.area, pod.label]), [...lit].sort(), p]);
}

export function buildLookout(
  l: LookoutLayout,
  lit: ReadonlySet<string>,
  p: FloorPalette,
  kit: Kit,
  unit: BoxGeometry,
  linha: LinhaVista,
): Group {
  const group = new Group();
  const { x0, x1, z0, z1 } = l.bounds;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const add = (...meshes: (Mesh | null)[]) => {
    for (const m of meshes) if (m) group.add(m);
  };
  const piso = kit.matte(p.desk, { roughness: 0.55 }), t = tintas(p, kit), movel = new Lote();
  const slab = boxes(kit, unit, kit.matte([0.9, 0.91, 0.93], { roughness: 0.6 }), [
    { x: cx, y: -SLAB_H / 2, z: cz, w, h: SLAB_H, d },
  ]);
  if (slab) slab.receiveShadow = true;
  const steel: BoxSpec[] = [];
  const walls: BoxSpec[] = [
    { x: cx - 0.05, y: LOOKOUT_WALL_H / 2, z: z0 - 0.05, w: w + 0.1, h: LOOKOUT_WALL_H, d: 0.1 },
    { x: x0 - 0.05, y: LOOKOUT_WALL_H / 2, z: cz, w: 0.1, h: LOOKOUT_WALL_H, d },
  ];
  // Glass railings on the open sides, with a steel top rail.
  const railH = 0.32;
  const glass: BoxSpec[] = [
    { x: cx, y: railH / 2, z: z1, w, h: railH, d: 0.02 },
    { x: x1, y: railH / 2, z: cz, w: 0.02, h: railH, d },
  ];
  steel.push(
    { x: cx, y: railH, z: z1, w: w + 0.04, h: 0.03, d: 0.04 },
    { x: x1, y: railH, z: cz, w: 0.04, h: 0.03, d: d + 0.04 },
  );
  // The slab's edge, under the railings, in the lane colour.
  const trim: BoxSpec[] = [
    { x: cx, y: -SLAB_H / 2, z: z1 + 0.01, w: w + 0.02, h: SLAB_H + 0.01, d: 0.02 },
    { x: x1 + 0.01, y: -SLAB_H / 2, z: cz, w: 0.02, h: SLAB_H + 0.01, d: d + 0.02 },
  ];

  // Pods: a console with its label facing the hall, a lamp on a short post.
  const lampsOn: [number, number, number][] = [];
  const lampsOff: [number, number, number][] = [];
  const litScreens: BoxSpec[] = [];
  for (const pod of l.pods) {
    const { x, z } = pod.console;
    // Mesa da diretoria: painel frontal, tampo de madeira, monitor em pé próprio e a luz do posto.
    const aceso = lit.has(pod.area), pe = x + POD.w / 2 - 0.08;
    movel.caixa(t.branco, POD.w, POD.h - 0.03, 0.05, x, 0, z + POD.d / 2 - 0.025, 0.02).caixa(piso, POD.w + 0.06, 0.035, POD.d + 0.08, x, POD.h - 0.03, z, 0.014).caixa(t.acento, POD.w - 0.08, 0.016, 0.054, x, 0.035, z + POD.d / 2 - 0.025, 0.004);
    for (const s of [-1, 1]) movel.caixa(t.branco, 0.045, POD.h - 0.03, POD.d - 0.05, x + s * (POD.w / 2 - 0.03), 0, z - 0.01, 0.014);
    movel.cil(t.grafite, 0.06, 0.012, x - 0.06, POD.h + 0.004, z - 0.04).cil(t.grafite, 0.012, 0.1, x - 0.06, POD.h + 0.01, z - 0.04).caixa(t.grafite, 0.34, 0.2, 0.02, x - 0.06, POD.h + 0.07, z - 0.03, 0.012);
    if (aceso) litScreens.push({ x: x - 0.06, y: POD.h + 0.17, z: z - 0.042, w: 0.31, h: 0.17, d: 0.006 });
    movel.cil(t.aco, 0.011, 0.22, pe, POD.h, z + 0.05);
    (lit.has(pod.area) ? lampsOn : lampsOff).push([x + POD.w / 2 - 0.08, POD.h + 0.27, z + 0.05]);
  }
  // Labels: one atlas row per pod, on each console's front.
  const atlas = kit.canvasTexture(
    signAtlas(
      l.pods.map((pod) => pod.label.toUpperCase()),
      p,
      4,
    ),
  );
  const labelRows = l.pods.map((pod, i) => {
    const g = new PlaneGeometry(POD.w - 0.08, (POD.w - 0.08) / 4);
    const uv = g.getAttribute("uv");
    const n = l.pods.length;
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1) / n + uv.getY(k) / n);
    g.applyMatrix4(at(pod.console.x, POD.h * 0.55, pod.console.z + POD.d / 2 + 0.004));
    return g;
  });
  const labels = mergeGeometries(labelRows);
  for (const g of labelRows) g.dispose();
  if (labels) add(new Mesh(kit.own(labels), kit.matte(null, { map: atlas, roughness: 0.6 })));

  const lampGeo = kit.own(new CylinderGeometry(0.065, 0.065, 0.09, 16));
  const lamp = (rgb: Rgb, on: boolean) =>
    kit.own(
      new MeshStandardMaterial({
        color: colour(on ? rgb : ([rgb[0] * 0.35, rgb[1] * 0.35, rgb[2] * 0.35] as Rgb)),
        emissive: colour(rgb),
        emissiveIntensity: on ? 1.8 : 0.02,
        roughness: 0.3,
      }),
    );
  add(
    kit.instanced(
      lampGeo,
      lamp(p.lamp.green, true),
      lampsOn.map((v) => at(...v)),
      undefined,
      {
        cast: false,
      },
    ),
    kit.instanced(
      lampGeo,
      lamp(p.lamp.green, false),
      lampsOff.map((v) => at(...v)),
      undefined,
      {
        cast: false,
      },
    ),
    // A working pod's screen glows.
    boxes(
      kit,
      unit,
      kit.matte(p.glass, { emissive: colour(p.accent.area), emissiveIntensity: 0.9 }),
      litScreens,
    ),
  );

  // Sala viva: tapete, canto de conversa, plantas e o piso de madeira.
  const verde = kit.matte(p.mundo.folhas[0]!, { roughness: 0.9 }), tapete = kit.matte([0.3, 0.33, 0.4], { roughness: 1 });
  movel.caixa(piso, w - 0.16, 0.012, d - 0.16, cx, 0, cz, 0.004).caixa(tapete, TABLE.w + 1.1, 0.012, 1.25, l.table.x, 0.01, l.table.z - 0.02, 0.005);
  const sx = x1 - 0.62;
  movel.caixa(t.grafite, 0.42, 0.13, 1.05, sx, 0.04, z1 - 0.85, 0.05).caixa(t.grafite, 0.12, 0.32, 1.05, sx + 0.17, 0.06, z1 - 0.85, 0.05).cil(piso, 0.19, 0.025, sx - 0.52, 0.15, z1 - 0.85).cil(t.aco, 0.016, 0.15, sx - 0.52, 0, z1 - 0.85).cil(t.aco, 0.1, 0.012, sx - 0.52, 0.012, z1 - 0.85);
  for (const z of [-0.24, 0.24]) movel.caixa(t.acento, 0.1, 0.17, 0.2, sx + 0.06, 0.18, z1 - 0.85 + z, 0.045);
  for (const [px, pz, k] of [[x1 - 0.3, z0 + 0.35, 1.15], [x0 + 0.32, z0 + 0.35, 1], [x1 - 0.3, z1 - 0.2, 0.7], [x0 + 0.35, z1 - 0.3, 0.8]] as const) {
    movel.cil(t.branco, 0.1 * k, 0.17 * k, px, 0, pz, "y", 0.13 * k, 24).cil(t.grafite, 0.115 * k, 0.012, px, 0.158 * k, pz);
    for (const [ox, oy, oz, r] of [[0, 0.34, 0, 0.13], [0.07, 0.46, 0.04, 0.1], [-0.07, 0.43, -0.03, 0.1], [0, 0.55, 0, 0.08]] as const) movel.bola(verde, r * k, px + ox * k, oy * k, pz + oz * k);
  }
  movel.fechar(group, kit);

  // The map table: a top with the map, on a steel base.
  // A maquete da linha: uma peça por caixa, na cor do estado ou do tipo, na coluna da sua estação.
  const numeros = numerosDaLinha(linha.esteira, linha.comAgente), passo = (TABLE.w - 0.2) / numeros.length, cubo = 0.062;
  const xDe = (n: number) => l.table.x - TABLE.w / 2 + 0.1 + passo * (n + 0.5);
  const topo = TABLE.h + 0.026;
  const porCor = new Map<string, { cor: Rgb; blocos: BoxSpec[] }>();
  const por = (cor: Rgb, b: BoxSpec) => { const k = cor.join(); if (!porCor.has(k)) porCor.set(k, { cor, blocos: [] }); porCor.get(k)!.blocos.push(b); };
  numeros.forEach(({ id, total }, n) => {
    const caixas = linha.esteira.caixas.filter((c) => ZONA_DO_LUGAR[c.lugar] === id);
    for (let i = 0; i < Math.min(total, 48); i++) {
      const c = caixas[i], cor: Rgb = !c ? p.blueprint : c.cor === "papel" ? corDoTipo(c.tipo) : corDaCaixa(c.cor, p);
      por(cor, { x: xDe(n) + ((i % 4) - 1.5) * 0.07, y: topo + cubo / 2 + Math.floor(i / 16) * 0.066, z: l.table.z + 0.2 - (Math.floor(i / 4) % 4) * 0.08, w: cubo, h: cubo, d: cubo });
    }
    if (n) por(p.lane, { x: xDe(n) - passo / 2, y: topo + 0.003, z: l.table.z, w: 0.008, h: 0.006, d: TABLE.d - 0.16 });
  });
  for (const { cor, blocos } of porCor.values()) add(boxes(kit, unit, kit.matte(cor, { roughness: 0.5, emissive: colour(cor), emissiveIntensity: 0.25 }), blocos));
  const map = new Mesh(kit.own(new PlaneGeometry(TABLE.w - 0.08, TABLE.d - 0.08)), kit.matte([0.07, 0.08, 0.11], { roughness: 0.5 }));
  map.rotation.x = -Math.PI / 2;
  map.position.set(l.table.x, TABLE.h + 0.026, l.table.z);
  add(map);
  const woods: BoxSpec[] = [
    { x: l.table.x, y: TABLE.h + 0.01, z: l.table.z, w: TABLE.w, h: 0.03, d: TABLE.d },
  ];
  steel.push({ x: l.table.x, y: TABLE.h / 2, z: l.table.z, w: 0.3, h: TABLE.h, d: 0.3 });

  // The chute's hopper at the left end: a funnel on the slab.
  const hopper = new Mesh(
    kit.own(new ConeGeometry(0.32, 0.36, 20, 1, true)),
    kit.matte(p.steel, { roughness: 0.4, metalness: 0.3, side: 2 }),
  );
  hopper.rotation.x = Math.PI;
  hopper.position.set(l.chute.x, 0.2, l.chute.z);
  add(hopper);

  // Telão na parede do fundo: os mesmos números da linha lá embaixo.
  const boardCanvas = telaoDaLinha(linha.esteira, linha.comAgente, p);
  const wallBoardW = Math.min(6.4, w * 0.72);
  const wallBoardH = (wallBoardW * boardCanvas.height) / boardCanvas.width;
  const wallBoardY = LOOKOUT_WALL_H - wallBoardH / 2 - 0.14;
  const wallBezel = boxes(kit, unit, kit.matte(p.sign, { roughness: 0.45 }), [
    { x: cx, y: wallBoardY, z: z0 + 0.03, w: wallBoardW + 0.14, h: wallBoardH + 0.12, d: 0.06 },
  ]);
  const wallScreen = new Mesh(
    kit.own(new PlaneGeometry(wallBoardW, wallBoardH)),
    kit.matte(null, { map: kit.canvasTexture(boardCanvas), roughness: 0.45 }),
  );
  wallScreen.position.set(cx, wallBoardY, z0 + 0.065);
  add(wallBezel, wallScreen);

  const glassMat = kit.own(
    new MeshStandardMaterial({
      color: colour(p.glass),
      transparent: true,
      opacity: 0.22,
      roughness: 0.1,
      depthWrite: false,
    }),
  );
  const railings = boxes(kit, unit, glassMat, glass);
  if (railings) {
    railings.castShadow = false;
    railings.renderOrder = 2;
  }
  add(
    slab,
    boxes(kit, unit, kit.matte(p.wall, { roughness: 0.95 }), walls),
    boxes(kit, unit, kit.matte(p.steel, { roughness: 0.5, metalness: 0.3 }), steel),
    boxes(kit, unit, kit.matte([0.93, 0.94, 0.95], { roughness: 0.42 }), woods),
    boxes(kit, unit, kit.matte(p.lane, { roughness: 0.6 }), trim),
    railings,
  );
  return group;
}

/** The glass filing chute from the Lookout's hopper down to intake's pallet (world frame). */
export function buildChute(l: LookoutLayout, p: FloorPalette, kit: Kit): Group {
  const group = new Group();
  const h = l.chute.top - l.chute.bottom;
  const tube = new Mesh(
    kit.own(new CylinderGeometry(0.16, 0.16, h, 24, 1, true)),
    kit.own(
      new MeshStandardMaterial({
        color: colour(p.glass),
        transparent: true,
        opacity: 0.28,
        roughness: 0.05,
        depthWrite: false,
        side: 2,
      }),
    ),
  );
  tube.position.set(l.chute.x, l.chute.bottom + h / 2, l.chute.z);
  tube.renderOrder = 2;
  group.add(tube);
  // O que segura o Mirante: pilares atrás do galpão, mãos-francesas sob a laje e o elevador de vidro.
  const t = tintas(p, kit), obra = new Lote(), { x0, x1, z0 } = l.bounds, base = l.y - SLAB_H, zp = z0 - 0.34, vao = x1 - x0 - 1.1;
  for (let i = 0; i < 4; i++) {
    const x = x0 + 0.55 + (vao * i) / 3;
    obra.caixa(t.branco, 0.15, base + 0.05, 0.15, x, -0.05, zp, 0.03).caixa(t.grafite, 0.3, 0.1, 0.3, x, -0.05, zp, 0.02);
    const ate = 2.15, altura = 1.05, giro = Math.atan2(altura, ate), comprido = Math.hypot(altura, ate);
    obra.poe(t.branco, caixaRedonda(0.07, 0.09, comprido, 0.018).rotateX(-giro), x, base - altura / 2 - 0.03, zp + ate / 2);
    obra.caixa(t.branco, 0.09, 0.1, LOOKOUT_DEPTH + 0.25, x, base - 0.1, zp + LOOKOUT_DEPTH / 2 + 0.12, 0.02);
  }
  const ex = x1 - 0.55, ez = z0 - 0.92, topo = l.y + 1.25;
  for (const a of [-1, 1]) for (const b of [-1, 1]) obra.caixa(t.grafite, 0.045, topo, 0.045, ex + a * 0.34, -0.05, ez + b * 0.34, 0.01);
  for (const y of [1.5, 3, l.y - 0.05, topo - 0.06]) for (const b of [-1, 1]) obra.caixa(t.grafite, 0.72, 0.04, 0.04, ex, y, ez + b * 0.34, 0.01).caixa(t.grafite, 0.04, 0.04, 0.72, ex + b * 0.34, y, ez, 0.01);
  obra.caixa(t.vidro, 0.66, topo - 0.1, 0.66, ex, 0, ez, 0.01).caixa(t.branco, 0.52, 0.78, 0.52, ex, l.y + 0.02, ez, 0.05).caixa(t.acento, 0.54, 0.05, 0.54, ex, l.y + 0.42, ez, 0.02).caixa(t.branco, 0.8, 0.09, 0.8, ex, topo - 0.02, ez, 0.03);
  obra.fechar(group, kit);

  const ringGeo = kit.own(new CylinderGeometry(0.18, 0.18, 0.04, 24));
  const rings = kit.instanced(
    ringGeo,
    kit.matte(p.steel, { roughness: 0.4, metalness: 0.3 }),
    [0, 0.33, 0.66, 1].map((k) =>
      new Matrix4().makeTranslation(l.chute.x, l.chute.bottom + 0.02 + k * (h - 0.04), l.chute.z),
    ),
    undefined,
    { cast: false },
  );
  if (rings) group.add(rings);
  return group;
}
