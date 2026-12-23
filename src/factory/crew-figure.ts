// Adaptado de CodeDen (MIT) commit b0b2a5a — boneco único do OrgFy: o crewGeometry da Fábrica em malhas comuns
// para a Torre e a Sala do Conselho, com as cores do arquétipo, o crachá de tier e o acessório do papel.
import * as THREE from "three";
import type { Avatar3DHandle, AvatarTierKind } from "./Avatar3DBuilder";
import { crewGeometry, EYE_Y, type CrewGeometry, type Part } from "./codeden-floor/floor/crew-geometry";
import { colour, type Kit } from "./codeden-floor/floor/kit";
import type { FloorPalette } from "./codeden-floor/floor/palette";
import { tierBadgeCanvas } from "./codeden-floor/floor/textures";
import type { Rgb } from "./codeden-floor/oklch";
import type { AgentRole } from "./codeden-floor/scene/agents";

type Vec3 = [number, number, number];
type AccentColour = "accent" | "steel" | "ink";

/** Acessórios vestidos por papel; a Fábrica (crew.ts) lê a mesma tabela. */
export const WORN: Partial<Record<AgentRole, { part: Part; colour: AccentColour }[]>> = {
  builder: [{ part: "neckerchief", colour: "accent" }],
  reviewer: [{ part: "glasses", colour: "accent" }],
  rebaser: [{ part: "collar", colour: "accent" }],
  integrator: [{ part: "collar", colour: "accent" }],
  pm: [
    { part: "headset", colour: "accent" },
    { part: "mic", colour: "ink" },
  ],
};

export const TIER_RIM: Record<AvatarTierKind, Rgb> = {
  reviewer_l01: [0.22, 0.74, 0.97],
  persistent: [0.98, 0.8, 0.08],
  ephemeral_t1: [0.2, 0.83, 0.6],
};

const REST_L: Vec3 = [-0.215, 0.22, 0.03];
const REST_R: Vec3 = [0.215, 0.22, 0.03];
const TYPE_L: Vec3 = [-0.09, 0.33, 0.33];
const TYPE_R: Vec3 = [0.09, 0.33, 0.33];
const CHEER_L: Vec3 = [-0.24, 0.62, 0.04];
const CHEER_R: Vec3 = [0.24, 0.62, 0.04];
const SHOULDER_L: Vec3 = [-0.185, 0.315, 0];
const SHOULDER_R: Vec3 = [0.185, 0.315, 0];

export interface CrewFigureInput {
  status: "active" | "working" | "planned" | "error";
  tierKind: AvatarTierKind;
  badgeLabel: string;
  shirt: Rgb;
  skin: Rgb;
  hair: Rgb;
  feet: Rgb;
  accent: Rgb;
}

export function roleForTier(tier: AvatarTierKind): AgentRole {
  return tier === "reviewer_l01" ? "reviewer" : tier === "persistent" ? "pm" : "builder";
}

const geometries = new WeakMap<Kit, CrewGeometry>();
const badges = new WeakMap<Kit, Map<string, THREE.Material>>();

function geometryOf(kit: Kit): CrewGeometry {
  let geo = geometries.get(kit);
  if (!geo) {
    geo = crewGeometry();
    for (const g of Object.values(geo)) kit.own(g as THREE.BufferGeometry);
    geometries.set(kit, geo);
  }
  return geo;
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

const _start = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

/** Manga do ombro até a mão, igual ao armMatrix da Fábrica. */
function placeSleeve(mesh: THREE.Mesh, shoulder: Vec3, hand: Vec3): void {
  _start.set(...shoulder);
  _dir.set(hand[0] - shoulder[0], hand[1] - shoulder[1], hand[2] - shoulder[2]);
  const len = Math.max(0.06, _dir.length());
  _quat.setFromUnitVectors(_up, _dir.multiplyScalar(1 / len));
  _scale.set(1, len, 1);
  mesh.matrix.compose(_start, _quat, _scale);
}

export function buildCrewFigure(
  kit: Kit,
  p: FloorPalette,
  input: CrewFigureInput,
  opts: { seatHeight: number; scale: number }
): Avatar3DHandle {
  const geo = geometryOf(kit);
  const planned = input.status === "planned";
  const ghost = planned ? { transparent: true, opacity: 0.45 } : {};
  const clay = (rgb: Rgb) => kit.matte(planned ? [0.52, 0.56, 0.62] : rgb, { roughness: 0.62, ...ghost });
  const ink = kit.matte(p.ink, { roughness: 0.5 });
  const white = kit.own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const tone = input.status === "error" ? ([0.95, 0.3, 0.34] as Rgb) : input.status === "working" ? p.accent.reviewer : input.accent;
  const role = roleForTier(input.tierKind);
  const roleAccent = p.accent[role];

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const seated = opts.seatHeight > 0.1;
  bodyGroup.position.set(0, seated ? opts.seatHeight - 0.03 : opts.seatHeight, 0.04);
  bodyGroup.scale.setScalar(opts.scale);
  root.add(bodyGroup);
  const upper = new THREE.Group();
  bodyGroup.add(upper);

  const add = (parent: THREE.Object3D, part: THREE.BufferGeometry, material: THREE.Material, cast = true) => {
    const mesh = new THREE.Mesh(part, material);
    mesh.castShadow = cast && !planned;
    parent.add(mesh);
    return mesh;
  };

  for (const x of [-0.1, 0.1]) add(bodyGroup, geo.foot, clay(input.feet)).position.set(x, 0.035, 0.04);
  add(upper, geo.body, clay(input.shirt));
  add(upper, geo.shirtCollar, white, false);
  add(upper, geo.tie, clay(roleAccent), false);
  add(upper, geo.head, clay(input.skin));
  add(upper, geo.hair, clay(input.hair));
  const eyesGroup = new THREE.Group();
  upper.add(eyesGroup);
  add(eyesGroup, geo.eyes, ink, false);
  add(eyesGroup, geo.catchlights, white, false);
  add(upper, geo[input.status === "error" ? "mouth:frown" : planned ? "mouth:flat-short" : "mouth:smile"], ink, false);
  add(upper, geo.tip, kit.own(new THREE.MeshBasicMaterial({ color: colour(tone) })), false);
  add(upper, geo.rim, clay(TIER_RIM[input.tierKind]), false);
  add(upper, geo.badge, badgeOf(kit, input.tierKind, input.badgeLabel), false);
  const tint = (c: AccentColour) => (c === "accent" ? roleAccent : c === "steel" ? p.steel : p.ink);
  for (const a of WORN[role] ?? []) add(upper, geo[a.part], clay(tint(a.colour)));
  // Pin dourado "Mônaco" na lapela para a diretoria e o Conselho (tier persistente)
  if (input.tierKind === "persistent" && !planned) {
    const pin = new THREE.Group();
    pin.position.set(-0.075, 0.245, 0.096);
    upper.add(pin);
    const stripe = (rgb: Rgb, y: number, h: number) => {
      const m = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.03, h, 0.008)), clay(rgb));
      m.position.y = y;
      pin.add(m);
    };
    stripe([0.98, 0.8, 0.08], 0, 0.03);
    stripe([0.09, 0.64, 0.29], -0.002, 0.006);
    stripe([0.11, 0.31, 0.85], -0.008, 0.006);
  }

  const sleeveL = add(upper, geo.sleeve, clay(input.shirt));
  const sleeveR = add(upper, geo.sleeve, clay(input.shirt));
  sleeveL.matrixAutoUpdate = false;
  sleeveR.matrixAutoUpdate = false;
  const leftHand = add(upper, geo.hand, clay(input.skin));
  const rightHand = add(upper, geo.hand, clay(input.skin));
  const setHands = (l: Vec3, r: Vec3) => {
    leftHand.position.set(...l);
    rightHand.position.set(...r);
    placeSleeve(sleeveL, SHOULDER_L, l);
    placeSleeve(sleeveR, SHOULDER_R, r);
  };
  setHands(REST_L, REST_R);

  const ring = (size: number, rgb: Rgb | number, opacity: number, y: number) => {
    const color = typeof rgb === "number" ? rgb : colour(rgb);
    const mesh = new THREE.Mesh(geo.ring, kit.own(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })));
    mesh.scale.setScalar(size);
    mesh.position.y = y;
    root.add(mesh);
    return mesh;
  };
  const ringMesh = ring(1, tone, planned ? 0.22 : 0.72, 0.022);
  const failoverRing = ring(1.28, 0xf87171, input.status === "error" ? 0.85 : 0, 0.028);

  const baseY = bodyGroup.position.y;
  const animate: Avatar3DHandle["animate"] = (t, phase, o) => {
    const working = o?.working ?? input.status === "working";
    const error = o?.error ?? input.status === "error";
    if (o?.celebrating) {
      bodyGroup.position.y = baseY + Math.abs(Math.sin(t * 7.5 + phase)) * 0.18;
      setHands(CHEER_L, CHEER_R);
    } else if (working && seated) {
      bodyGroup.position.y = baseY;
      const s = Math.sin(t * Math.PI * 5 + phase);
      setHands(
        [TYPE_L[0], TYPE_L[1] - 0.025 * Math.max(0, s), TYPE_L[2]],
        [TYPE_R[0], TYPE_R[1] - 0.025 * Math.max(0, -s), TYPE_R[2]]
      );
    } else {
      bodyGroup.position.y = baseY;
      setHands(REST_L, REST_R);
    }
    upper.scale.y = 1 + Math.sin(t * 1.6 + phase) * (planned ? 0.003 : 0.012);
    const open = (t + phase) % 4 < 0.1 ? 0.1 : 1;
    eyesGroup.scale.y = open;
    eyesGroup.position.y = EYE_Y * (1 - open);
    ringMesh.scale.setScalar(working ? 1 + Math.sin(t * 3.8 + phase) * 0.08 : 1);
    const fm = failoverRing.material as THREE.MeshBasicMaterial;
    if (error) {
      const k = (t * 1.4 + phase) % 1;
      failoverRing.scale.setScalar(1.28 * (1 + k * 0.35));
      fm.opacity = Math.max(0, 0.9 - k * 0.9);
    } else fm.opacity = 0;
  };

  return { root, bodyGroup, eyesGroup, leftHand, rightHand, haloMesh: null, ringMesh, failoverRing, baseY, animate };
}
