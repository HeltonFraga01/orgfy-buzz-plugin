// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/crew-geometry.ts
// Peças comuns em volta das figuras. O corpo delas mora em src/mundo/aparencias.
import { BoxGeometry, type BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, RingGeometry, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Sinal } from "./figure-look";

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

/** Desenhos do sinal ao lado da cabeça: traço grosso e plano, de frente para +Z, dentro de um círculo de raio 0,05. */
function icons(): Record<Sinal, BufferGeometry> {
  const barra = (w: number, h: number, x: number, y: number, giro = 0) => placed(new BoxGeometry(w, h, 0.008), x, y, 0, [0, 0, giro]), aro = (r: number, t: number, x = 0, y = 0) => placed(new TorusGeometry(r, t, 6, 22), x, y, 0);
  return {
    hourglass: merged([placed(new ConeGeometry(0.021, 0.028, 12), 0, 0.013, 0, [Math.PI, 0, 0]), placed(new ConeGeometry(0.021, 0.028, 12), 0, -0.013, 0), barra(0.05, 0.007, 0, 0.03), barra(0.05, 0.007, 0, -0.03)]),
    cable: merged([aro(0.013, 0.0042, -0.012, 0.012), aro(0.013, 0.0042, 0.012, -0.012), barra(0.03, 0.008, 0, 0, -0.785)]),
    ticket: merged([barra(0.062, 0.008, 0, 0.018), barra(0.062, 0.008, 0, 0), barra(0.04, 0.008, -0.011, -0.018)]),
    person: merged([placed(new CylinderGeometry(0.0125, 0.0125, 0.008, 18), 0, 0.017, 0, [Math.PI / 2, 0, 0]), placed(new CircleGeometry(0.026, 20, 0, Math.PI), 0, -0.027, 0.004)]),
    chair: merged([barra(0.0075, 0.06, -0.018, 0.004), barra(0.04, 0.0085, 0.001, -0.004), barra(0.0075, 0.026, 0.017, -0.016), barra(0.0075, 0.026, -0.018, -0.02)]),
    lupa: merged([aro(0.0185, 0.0045, -0.006, 0.007), barra(0.028, 0.0095, 0.0165, -0.0165, -0.785)]),
    mao: merged([barra(0.034, 0.026, 0, -0.016), ...[-0.0128, -0.0043, 0.0043, 0.0128].map((x, i) => barra(0.0066, 0.026 + (i === 1 || i === 2 ? 0.007 : 0), x, 0.0115 + (i === 1 || i === 2 ? 0.003 : 0))), barra(0.0068, 0.022, 0.0215, -0.008, -0.6)]),
    alerta: merged([barra(0.0105, 0.032, 0, 0.01), barra(0.0105, 0.0105, 0, -0.021)]),
    certo: merged([barra(0.022, 0.0095, -0.0145, -0.0085, -0.785), barra(0.043, 0.0095, 0.0085, 0.001, 0.785)]),
  };
}

/** O que cerca a figura e vale para qualquer aparência: sombra, seleção, carga e o sinal do que ela faz ou espera. */
export function crewGeometry() {
  return {
    /** Fundo e aro do sinal. */
    sinal: placed(new CircleGeometry(0.052, 30), 0, 0, -0.006),
    aroDoSinal: placed(new TorusGeometry(0.052, 0.0042, 6, 34), 0, 0, -0.003),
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

function prefixedIcons(m: Record<Sinal, BufferGeometry>) {
  const out = {} as Record<`icon:${Sinal}`, BufferGeometry>;
  for (const [k, g] of Object.entries(m)) out[`icon:${k as Sinal}`] = g;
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
