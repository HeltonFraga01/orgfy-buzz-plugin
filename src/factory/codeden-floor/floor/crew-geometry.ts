// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/crew-geometry.ts
// Peças comuns em volta das figuras. O corpo delas mora em src/mundo/aparencias.
import { BoxGeometry, type BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, RingGeometry, TorusGeometry, TorusKnotGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BlockedIcon } from "./figure-look";

export const DEPTH = 0.9;
export function placed(
  g: BufferGeometry,
  x: number,
  y: number,
  z: number,
  rot?: [number, number, number],
  scale?: [number, number, number],
) {
  if (scale) g.scale(...scale);
  if (rot) {
    g.rotateX(rot[0]);
    g.rotateY(rot[1]);
    g.rotateZ(rot[2]);
  }
  g.translate(x, y, z);
  return g;
}

export function merged(parts: BufferGeometry[]): BufferGeometry {
  const indexed = parts.map((g) => {
    if (!g.index) {
      const count = g.getAttribute("position").count;
      g.setIndex(Array.from({ length: count }, (_, i) => i));
    }
    return g;
  });
  const out = mergeGeometries(indexed) as BufferGeometry;
  for (const g of indexed) g.dispose();
  return out;
}

function icons(): Record<BlockedIcon, BufferGeometry> {
  return {
    hourglass: merged([
      placed(new ConeGeometry(0.035, 0.05, 10), 0, 0.025, 0, [Math.PI, 0, 0]),
      placed(new ConeGeometry(0.035, 0.05, 10), 0, -0.025, 0),
      placed(new CylinderGeometry(0.04, 0.04, 0.008, 12), 0, 0.054, 0),
      placed(new CylinderGeometry(0.04, 0.04, 0.008, 12), 0, -0.054, 0),
    ]),
    cable: placed(new TorusKnotGeometry(0.03, 0.008, 40, 6, 2, 3), 0, 0, 0),
    ticket: merged([
      placed(new BoxGeometry(0.09, 0.055, 0.006), 0, 0, 0, [0, 0, 0.2]),
      placed(new CylinderGeometry(0.008, 0.008, 0.008, 8), 0.03, 0.006, 0.002, [Math.PI / 2, 0, 0]),
    ]),
    person: merged([
      placed(new BoxGeometry(0.036, 0.036, 0.036), 0, 0.03, 0),
      placed(new BoxGeometry(0.055, 0.04, 0.036), 0, -0.02, 0),
    ]),
    chair: merged([
      placed(new BoxGeometry(0.06, 0.008, 0.06), 0, 0, 0),
      placed(new BoxGeometry(0.06, 0.06, 0.008), 0, 0.03, -0.026),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) =>
          placed(new BoxGeometry(0.007, 0.045, 0.007), sx * 0.026, -0.024, sz * 0.026),
        ),
      ),
    ]),
  };
}

/** O que cerca a figura e vale para qualquer aparência: sombra, seleção, carga e o ícone do que ela espera. */
export function crewGeometry() {
  return {
    shadow: placed(new CircleGeometry(0.24, 24), 0, 0.004, 0.02, [-Math.PI / 2, 0, 0]),
    halo: placed(new TorusGeometry(0.07, 0.008, 6, 24), 0, 0, 0, [Math.PI / 2, 0, 0]),
    ticket: merged([
      placed(new BoxGeometry(0.09, 0.055, 0.006), 0, 0, 0, [0, 0, 0.2]),
      placed(new CylinderGeometry(0.008, 0.008, 0.008, 8), 0.03, 0.006, 0.002, [Math.PI / 2, 0, 0]),
    ]),
    crate: placed(new BoxGeometry(0.22, 0.17, 0.22), 0, 0, 0),
    ring: dashedRing(0.32, 0.36, 16),
    ...prefixedIcons(icons()),
  };
}

function prefixedIcons(m: Record<BlockedIcon, BufferGeometry>) {
  const out = {} as Record<`icon:${BlockedIcon}`, BufferGeometry>;
  for (const [k, g] of Object.entries(m)) out[`icon:${k as BlockedIcon}`] = g;
  return out;
}

export function dashedRing(inner: number, outer: number, n: number): BufferGeometry {
  const step = (Math.PI * 2) / n;
  return merged(
    Array.from({ length: n }, (_, i) =>
      placed(new RingGeometry(inner, outer, 4, 1, i * step, step * 0.6), 0, 0.006, 0, [
        -Math.PI / 2,
        0,
        0,
      ]),
    ),
  );
}

export type CrewGeometry = ReturnType<typeof crewGeometry>;
export type Part = keyof CrewGeometry;
