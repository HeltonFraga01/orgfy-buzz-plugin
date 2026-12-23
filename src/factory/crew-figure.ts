// Adaptado de CodeDen (MIT) commit b0b2a5a — uma figura solta, para a Torre e a Sala do Conselho. A aparência, a pose e a rotina são as mesmas
// da Fábrica: aqui só muda quem segura as malhas.
import * as THREE from "three";
import type { Avatar3DHandle, AvatarTierKind } from "./Avatar3DBuilder";
import { dashedRing } from "./codeden-floor/floor/crew-geometry";
import { type FigureStatus, poseAt } from "./codeden-floor/floor/figure-look";
import { colour, type Kit, Pool } from "./codeden-floor/floor/kit";
import { caixaRedonda } from "./codeden-floor/floor/lote";
import type { FloorPalette } from "./codeden-floor/floor/palette";
import { tierBadgeCanvas } from "./codeden-floor/floor/textures";
import type { Rgb } from "./codeden-floor/oklch";
import type { AgentRole } from "./codeden-floor/scene/agents";
import { type Aparencia, type Poe, aparenciaDe, varianteDe } from "../mundo/aparencias";
import { JEITO, materiaisDaFigura } from "../mundo/aparencias/materiais";

export const TIER_RIM: Record<AvatarTierKind, Rgb> = {
  reviewer_l01: [0.22, 0.74, 0.97],
  persistent: [0.98, 0.8, 0.08],
  ephemeral_t1: [0.2, 0.83, 0.6],
};

export interface CrewFigureInput {
  status: "active" | "working" | "planned" | "error";
  tierKind: AvatarTierKind;
  badgeLabel: string;
  /** Diz quem é: dá a cada um a sua rotina. */
  semente: string;
  aparencia?: string | null;
}

export function roleForTier(tier: AvatarTierKind): AgentRole {
  return tier === "reviewer_l01" ? "reviewer" : tier === "persistent" ? "pm" : "builder";
}

/** O que cada cena já montou: as peças de cada pacote e um jogo de materiais, divididos por todas as figuras. */
interface Oficina { pecas: Map<Aparencia, Record<string, THREE.BufferGeometry>>; vivos: ReturnType<typeof materiaisDaFigura> | null; fantasmas: ReturnType<typeof materiaisDaFigura> | null; anel: THREE.BufferGeometry }
const oficinas = new WeakMap<Kit, Oficina>();
const badges = new WeakMap<Kit, Map<string, THREE.Material>>();

function oficinaDe(kit: Kit): Oficina {
  let o = oficinas.get(kit);
  if (!o) oficinas.set(kit, (o = { pecas: new Map(), vivos: null, fantasmas: null, anel: kit.own(dashedRing(0.32, 0.36, 16)) }));
  return o;
}

function badgeOf(kit: Kit, tier: AvatarTierKind, label: string): THREE.Material {
  const cache = badges.get(kit) ?? new Map<string, THREE.Material>();
  badges.set(kit, cache);
  const key = `${tier}:${label}`;
  let m = cache.get(key);
  if (!m) {
    m = kit.own(new THREE.MeshStandardMaterial({ map: kit.canvasTexture(tierBadgeCanvas(tier, label)), roughness: 0.45 }));
    cache.set(key, m);
  }
  return m;
}

const mistura = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const APAGADA: Rgb = [0.42, 0.43, 0.46];
/** Quanto dura o pulo de comemoração antes de repetir. */
const FESTA_S = 0.9;

export function buildCrewFigure(kit: Kit, p: FloorPalette, input: CrewFigureInput, opts: { seatHeight: number; scale: number }): Avatar3DHandle {
  const planned = input.status === "planned", oficina = oficinaDe(kit), ap = aparenciaDe(input.aparencia);
  let pecas = oficina.pecas.get(ap);
  if (!pecas) { pecas = ap.pecas(); for (const g of Object.values(pecas)) kit.own(g); oficina.pecas.set(ap, pecas); }
  const materiais = planned ? (oficina.fantasmas ??= materiaisDaFigura(kit, true)) : (oficina.vivos ??= materiaisDaFigura(kit));
  materiais.pintar(p);
  const tone = input.status === "error" ? ([0.95, 0.3, 0.34] as Rgb) : input.status === "working" ? p.accent.reviewer : p.accent[roleForTier(input.tierKind)];
  const papel = roleForTier(input.tierKind), cores = { papel: p.accent[papel], aro: TIER_RIM[input.tierKind] };

  const root = new THREE.Group(), bodyGroup = new THREE.Group(), seated = opts.seatHeight > 0.1;
  bodyGroup.position.set(0, seated ? opts.seatHeight - 0.03 : opts.seatHeight, 0.04);
  bodyGroup.scale.setScalar(opts.scale * (seated ? ap.medidas.sentado ?? 1 : 1));
  root.add(bodyGroup);

  const pools = new Map<string, Pool>();
  const poe: Poe = (peca, material, onde, cor) => {
    const key = `${peca}:${material}`;
    let pool = pools.get(key);
    if (!pool) {
      const geo = pecas![peca];
      if (!geo) throw new Error(`a aparência ${ap.id} não tem a peça ${peca}`);
      const jeito = JEITO[material];
      pools.set(key, (pool = new Pool(bodyGroup, geo, material === "cracha" ? badgeOf(kit, input.tierKind, input.badgeLabel) : materiais[material], planned ? { ...jeito, cast: false } : jeito, kit)));
    }
    pool.push(onde, cor);
  };

  // Pin dourado "Mônaco" para a diretoria e o Conselho (tier persistente)
  const pin = new THREE.Group();
  pin.matrixAutoUpdate = false;
  if (input.tierKind === "persistent" && !planned) {
    bodyGroup.add(pin);
    const faixa = (rgb: Rgb, y: number, alto: number, fora: number) => {
      const m = new THREE.Mesh(kit.own(caixaRedonda(0.03, alto, 0.008, 0.002, 1)), kit.matte(rgb, { roughness: 0.4, metalness: 0.3 }));
      m.position.set(0, y, fora);
      pin.add(m);
    };
    faixa([0.98, 0.8, 0.08], 0, 0.03, 0);
    faixa([0.09, 0.64, 0.29], -0.002, 0.006, 0.001);
    faixa([0.11, 0.31, 0.85], -0.008, 0.006, 0.001);
  }

  const ring = (size: number, rgb: Rgb | number, opacity: number, y: number) => {
    const mesh = new THREE.Mesh(oficina.anel, kit.own(new THREE.MeshBasicMaterial({ color: typeof rgb === "number" ? rgb : colour(rgb), transparent: true, opacity, depthWrite: false })));
    mesh.scale.setScalar(size);
    mesh.position.y = y;
    root.add(mesh);
    return mesh;
  };
  const ringMesh = ring(1, tone, planned ? 0.22 : 0.72, 0.022);
  const failoverRing = ring(1.28, 0xf87171, input.status === "error" ? 0.85 : 0, 0.028);

  const animate: Avatar3DHandle["animate"] = (t, phase, o) => {
    const working = o?.working ?? input.status === "working", error = o?.error ?? input.status === "error";
    const status: FigureStatus = o?.celebrating ? "done" : error ? "failed" : working ? "working" : "idle";
    const momento = { t, status, semente: input.semente, papel, variante: varianteDe(input.aparencia), parado: planned || Boolean(o?.parado), carregando: false, passada: null, mesa: seated, sentado: seated };
    let pose = poseAt({ status, seed: input.semente, t, since: status === "done" ? t - ((t + phase) % FESTA_S) : Number.NEGATIVE_INFINITY, selectedAt: Number.NEGATIVE_INFINITY, still: momento.parado, reduced: momento.parado, desk: seated });
    pose = ap.posar?.(pose, momento) ?? pose;
    const glow = status === "done" || error ? 1 : Math.max(0.35, pose.tip.glow);
    pose = { ...pose, tip: { glow, colour: mistura(APAGADA, working || error || status === "done" ? pose.tip.colour : tone, glow) } };
    const inferior = new THREE.Matrix4().makeTranslation(0, pose.lift, 0);
    const superior = inferior.clone().multiply(new THREE.Matrix4().makeRotationX(pose.lean)).multiply(new THREE.Matrix4().makeRotationZ(pose.roll)).multiply(new THREE.Matrix4().makeTranslation(pose.shift, 0, 0)).multiply(new THREE.Matrix4().makeScale(1, pose.breath, 1));
    for (const pool of pools.values()) pool.begin();
    ap.montar({ ...momento, pose, inferior, superior, cores, paleta: p }, poe);
    for (const pool of pools.values()) pool.end();
    pin.matrix.copy(superior).multiply(new THREE.Matrix4().makeTranslation(...ap.medidas.peito));
    ringMesh.scale.setScalar(working ? 1 + Math.sin(t * 3.8 + phase) * 0.08 : 1);
    const fm = failoverRing.material as THREE.MeshBasicMaterial;
    if (error) {
      const k = (t * 1.4 + phase) % 1;
      failoverRing.scale.setScalar(1.28 * (1 + k * 0.35));
      fm.opacity = Math.max(0, 0.9 - k * 0.9);
    } else fm.opacity = 0;
  };
  animate(0, 0);

  return { root, animate };
}
