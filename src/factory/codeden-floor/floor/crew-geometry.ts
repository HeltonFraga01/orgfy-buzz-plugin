// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/crew-geometry.ts
// Geometrias dos bonecos da Fábrica, da Oficina e do Mirante.
import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Quaternion,
  RingGeometry,
  CapsuleGeometry,
  SphereGeometry,
  TorusGeometry,
  TorusKnotGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BlockedIcon, Mouth } from "./figure-look";
import { caixaRedonda } from "./lote";

export const DEPTH = 0.9;
/** Centro do pino LEGO luminoso de status no topo da cabeça. */
export const TIP_Y = 0.685;
/** Altura central dos olhos na face plana da cabeça cúbica LEGO. */
export const EYE_Y = 0.5;
/** Topo do bonequinho LEGO para ancoragem do balão. */
export const HEAD_Y = 0.76;

/** Superfície frontal (+z) da silhueta LEGO (tronco = 0.09, cabeça cúbica = 0.12). */
export const frontZ = (_x: number, y: number) => (y >= 0.36 ? 0.12 : 0.09);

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

export function rod(from: [number, number, number], to: [number, number, number], r: number) {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const dir = b.clone().sub(a);
  const g = new CylinderGeometry(r, r, dir.length(), 6);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
  const mid = a.add(b).multiplyScalar(0.5);
  return g.translate(mid.x, mid.y, mid.z);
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

function mouths(): Record<Mouth, BufferGeometry> {
  const z = 0.124;
  return {
    smile: arco(0.034, 1.7, 0.452, z - 0.003),
    "wide-smile": arco(0.044, 2.1, 0.46, z - 0.003),
    "flat-short": placed(new BoxGeometry(0.042, 0.014, 0.01), 0, 0.43, z),
    flat: placed(new BoxGeometry(0.068, 0.014, 0.01), 0, 0.43, z),
    o: placed(new BoxGeometry(0.028, 0.028, 0.01), 0, 0.43, z),
    frown: arco(0.034, 1.6, 0.396, z - 0.003, true),
  };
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

const bola = (r: number, x: number, y: number, z: number, escala: [number, number, number] = [1, 1, 1]) => placed(new SphereGeometry(r, 22, 16), x, y, z, undefined, escala);
/** Meia-lua achatada para a boca: o arco de um toro. */
const arco = (r: number, abre: number, y: number, z: number, vira = false) => placed(new TorusGeometry(r, 0.0065, 6, 14, abre), 0, y, z, [0, 0, (vira ? Math.PI / 2 : -Math.PI / 2) - abre / 2]);

/** Peças do boneco: um brinquedo de vinil, de volumes redondos, com as mesmas medidas de encaixe do anterior. */
export function crewGeometry() {
  const eyeZ = 0.123;
  // Tronco em gota: quadril, peito e ombros num volume só, com a barra do casaco e o pescoço.
  const torso = merged([
    placed(caixaRedonda(0.27, 0.27, 0.19, 0.085, 5), 0, 0.232, 0),
    placed(caixaRedonda(0.262, 0.05, 0.186, 0.024, 3), 0, 0.112, 0),
    placed(new CylinderGeometry(0.046, 0.058, 0.05, 20), 0, 0.368, 0),
  ]);

  return {
    body: torso,
    head: merged([placed(caixaRedonda(0.25, 0.232, 0.238, 0.1, 6), 0, 0.487, 0), bola(0.03, -0.126, 0.478, 0, [0.6, 1, 0.9]), bola(0.03, 0.126, 0.478, 0, [0.6, 1, 0.9])]),
    /** Cabelo em calota, com franja de lado e nuca. */
    hair: merged([
      placed(new SphereGeometry(0.139, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.47), 0, 0.522, -0.008, undefined, [1, 0.86, 0.99]),
      placed(caixaRedonda(0.248, 0.16, 0.07, 0.034, 4), 0, 0.522, -0.1),
      placed(new CapsuleGeometry(0.03, 0.1, 6, 12), -0.03, 0.583, 0.101, [0, 0, Math.PI / 2 - 0.22]),
      placed(new CapsuleGeometry(0.022, 0.045, 6, 10), 0.075, 0.578, 0.094, [0, 0, Math.PI / 2 + 0.35]),
    ]),
    /** Luz de status no topo da cabeça. */
    tip: merged([placed(new CylinderGeometry(0.03, 0.036, 0.02, 18), 0, TIP_Y - 0.03, 0), bola(0.034, 0, TIP_Y - 0.008, 0, [1, 0.85, 1])]),
    foot: merged([placed(caixaRedonda(0.094, 0.075, 0.15, 0.034, 4), 0, 0.012, 0.016), placed(caixaRedonda(0.1, 0.022, 0.158, 0.01, 2), 0, -0.022, 0.016), placed(new CylinderGeometry(0.036, 0.038, 0.06, 14), 0, 0.055, -0.01)]),
    hand: new SphereGeometry(0.041, 16, 12),
    /** Manga unitária (+Y de 0 a 1), esticada do ombro até a mão. */
    sleeve: placed(new CylinderGeometry(0.035, 0.044, 1, 16), 0, 0.5, 0),
    shirtCollar: merged([-1, 1].map((s) => placed(caixaRedonda(0.062, 0.03, 0.014, 0.006), s * 0.03, 0.342, 0.082, [0, 0, s * 0.42]))),
    tie: placed(caixaRedonda(0.013, 0.16, 0.012, 0.005), 0, 0.245, 0.096),
    eyes: merged([-0.056, 0.056].map((x) => bola(0.021, x, EYE_Y - 0.006, eyeZ - 0.006, [0.86, 1.18, 0.5]))),
    catchlights: merged([-0.056, 0.056].map((x) => bola(0.0065, x + 0.007, EYE_Y + 0.006, eyeZ + 0.005, [1, 1, 0.5]))),
    rim: placed(caixaRedonda(0.09, 0.09, 0.012, 0.02), -0.062, 0.262, 0.095),
    badge: placed(new CircleGeometry(0.036, 28), -0.062, 0.262, 0.1025),
    shadow: placed(new CircleGeometry(0.24, 24), 0, 0.004, 0.02, [-Math.PI / 2, 0, 0]),
    // Construtor: colete aberto com ombreiras.
    neckerchief: merged([
      ...[-1, 1].map((s) => placed(caixaRedonda(0.092, 0.23, 0.206, 0.04, 3), s * 0.094, 0.242, 0)),
      placed(caixaRedonda(0.27, 0.2, 0.05, 0.022, 3), 0, 0.245, -0.082),
    ]),
    // Revisor: óculos redondos.
    glasses: merged([
      ...[-0.056, 0.056].map((x) => placed(new TorusGeometry(0.036, 0.0062, 8, 26), x, EYE_Y - 0.004, eyeZ + 0.007)),
      placed(caixaRedonda(0.042, 0.009, 0.01, 0.004), 0, EYE_Y + 0.006, eyeZ + 0.007),
      ...[-1, 1].map((s) => placed(caixaRedonda(0.008, 0.009, 0.12, 0.003), s * 0.122, EYE_Y, 0.065)),
    ]),
    // Rebaser / Integrator: gola técnica LEGO
    collar: placed(new TorusGeometry(0.066, 0.021, 10, 26), 0, 0.352, 0, [Math.PI / 2, 0, 0]),
    wrench: merged([
      placed(new BoxGeometry(0.022, 0.15, 0.022), 0.02, 0.07, 0.03),
      placed(new BoxGeometry(0.055, 0.045, 0.024), 0.02, 0.16, 0.03),
    ]),
    // Coordenação: fone de arco.
    headset: merged([
      placed(new TorusGeometry(0.139, 0.0105, 8, 30, Math.PI), 0, 0.5, 0),
      ...[-0.137, 0.137].map((x) => placed(new CylinderGeometry(0.043, 0.043, 0.034, 22), x, 0.485, 0, [0, 0, Math.PI / 2])),
    ]),
    mic: merged([
      rod([-0.14, 0.47, 0.03], [-0.045, 0.43, 0.135], 0.007),
      placed(new BoxGeometry(0.026, 0.02, 0.02), -0.045, 0.43, 0.135),
    ]),
    spyglass: merged([
      placed(new CylinderGeometry(0.018, 0.024, 0.16, 8), 0.02, 0.06, 0.04, [0.5, 0, 0]),
      placed(new CylinderGeometry(0.026, 0.026, 0.02, 8), 0.02, 0.13, 0.08, [0.5, 0, 0]),
    ]),
    magnifier: merged([
      placed(new BoxGeometry(0.018, 0.09, 0.018), 0.02, 0.05, 0.03),
      placed(new TorusGeometry(0.04, 0.009, 6, 12), 0.02, 0.135, 0.03),
    ]),
    lens: placed(new CircleGeometry(0.036, 12), 0.02, 0.135, 0.032),
    dots: merged(
      [0, 1, 2].map((i) => {
        const a = (i * Math.PI * 2) / 3;
        return placed(new BoxGeometry(0.026, 0.026, 0.026), Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
      }),
    ),
    halo: placed(new TorusGeometry(0.07, 0.008, 6, 24), 0, 0, 0, [Math.PI / 2, 0, 0]),
    mug: merged([
      placed(new BoxGeometry(0.065, 0.075, 0.065), 0.03, 0.035, 0.03),
      placed(new BoxGeometry(0.022, 0.045, 0.016), 0.07, 0.035, 0.03),
    ]),
    ticket: placed(new BoxGeometry(0.2, 0.012, 0.14), 0, 0, 0),
    crate: placed(new BoxGeometry(0.22, 0.17, 0.22), 0, 0, 0),
    confetti: new BoxGeometry(0.03, 0.004, 0.018),
    puff: new SphereGeometry(0.05, 8, 6),
    ring: dashedRing(0.32, 0.36, 16),
    ...prefixed(mouths()),
    ...prefixedIcons(icons()),
  };
}

function prefixed(m: Record<Mouth, BufferGeometry>) {
  const out = {} as Record<`mouth:${Mouth}`, BufferGeometry>;
  for (const [k, g] of Object.entries(m)) out[`mouth:${k as Mouth}`] = g;
  return out;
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
