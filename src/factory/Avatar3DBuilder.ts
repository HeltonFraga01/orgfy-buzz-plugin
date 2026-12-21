// Personagens da Torre e da Sala do Conselho: tier, cores por arquétipo e o boneco único do crew-figure,
// o mesmo da Fábrica (crewGeometry do CodeDen, MIT commit b0b2a5a).

import type * as THREE from "three";
import type { Kit } from "./codeden-floor/floor/kit";
import { buildCrewFigure } from "./crew-figure";
import type { FloorPalette } from "./codeden-floor/floor/palette";
import type { Rgb } from "./codeden-floor/oklch";

export type AvatarTierKind = "ephemeral_t1" | "reviewer_l01" | "persistent";
export type AvatarCarryKind = "spec_ticket" | "gate_crate" | null;

export function resolveAvatarTierBadge(
  name: string,
  role = ""
): { tierKind: AvatarTierKind; badgeLabel: string; carryDefault: AvatarCarryKind } {
  const txt = `${name} ${role}`.toLowerCase();
  if (/revisor|teo|hugo|vera|qa|auditor|l-01/.test(txt)) {
    return { tierKind: "reviewer_l01", badgeLabel: "L-01", carryDefault: "gate_crate" };
  }
  if (/iris|bento|sol|atlas|ravi|lia|otto|livia|or[aá]culo|ceo|coo|cto|cpo|cfo|cro|cgo/.test(txt)) {
    return { tierKind: "persistent", badgeLabel: "CORE", carryDefault: "spec_ticket" };
  }
  return { tierKind: "ephemeral_t1", badgeLabel: "T1-CLI", carryDefault: "spec_ticket" };
}

export interface Avatar3DInput {
  name: string;
  role?: string;
  picture?: string;
  status: "active" | "working" | "planned" | "error";
  index?: number;
}

export interface Avatar3DHandle {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  eyesGroup: THREE.Object3D;
  leftHand: THREE.Object3D;
  rightHand: THREE.Object3D;
  haloMesh: THREE.Object3D | null;
  ringMesh: THREE.Mesh;
  failoverRing: THREE.Mesh;
  baseY: number;
  animate: (t: number, phase: number, opts?: { working?: boolean; error?: boolean; celebrating?: boolean }) => void;
}

type ArchetypeKind =
  | "iris_ceo"
  | "bento_tall"
  | "giraffe_cro"
  | "hover_cgo"
  | "horned_cto"
  | "hat_cpo"
  | "stealth_dev"
  | "owl_oracle"
  | "classic_bot";

interface ArchetypeStyle {
  kind: ArchetypeKind;
  skinRgb: Rgb;
  shirtRgb: Rgb;
  pantsRgb: Rgb;
  hairRgb: Rgb;
  accentRgb: Rgb;
  faceStyle: "visor" | "glasses" | "smile" | "tactical";
}

function hashPick<T>(str: string, items: T[]): T {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return items[(h >>> 0) % items.length];
}


export function resolveAvatarArchetype(name: string, role = "", p: FloorPalette): ArchetypeStyle {
  const txt = `${name} ${role}`.toLowerCase();

  if (/iris|ceo\s*master|bestie/.test(txt)) {
    return {
      kind: "iris_ceo",
      skinRgb: [0.96, 0.84, 0.72],
      shirtRgb: [0.86, 0.24, 0.28],
      pantsRgb: [0.16, 0.18, 0.24],
      hairRgb: [0.18, 0.14, 0.18],
      accentRgb: [0.98, 0.8, 0.24],
      faceStyle: "visor",
    };
  }
  if (/bento|arquit/.test(txt)) {
    return {
      kind: "bento_tall",
      skinRgb: [0.95, 0.82, 0.68],
      shirtRgb: [0.22, 0.48, 0.88],
      pantsRgb: [0.16, 0.2, 0.28],
      hairRgb: [0.22, 0.16, 0.12],
      accentRgb: [0.56, 0.86, 1.0],
      faceStyle: "glasses",
    };
  }
  if (/cro|risco|compliance|auditor|hugo|segur/.test(txt)) {
    return {
      kind: "giraffe_cro",
      skinRgb: [0.92, 0.78, 0.64],
      shirtRgb: [0.2, 0.56, 0.82],
      pantsRgb: [0.15, 0.18, 0.24],
      hairRgb: [0.85, 0.72, 0.26],
      accentRgb: [0.96, 0.82, 0.28],
      faceStyle: "glasses",
    };
  }
  if (/cgo|growth|val\b/.test(txt)) {
    return {
      kind: "hover_cgo",
      skinRgb: [0.95, 0.82, 0.68],
      shirtRgb: [0.18, 0.66, 0.56],
      pantsRgb: [0.14, 0.18, 0.24],
      hairRgb: [0.28, 0.2, 0.14],
      accentRgb: [0.28, 0.9, 0.82],
      faceStyle: "smile",
    };
  }
  if (/cto|coo/.test(txt)) {
    return {
      kind: "horned_cto",
      skinRgb: [0.94, 0.8, 0.66],
      shirtRgb: [0.84, 0.36, 0.22],
      pantsRgb: [0.18, 0.18, 0.22],
      hairRgb: [0.16, 0.14, 0.16],
      accentRgb: [0.98, 0.74, 0.24],
      faceStyle: "glasses",
    };
  }
  if (/cpo|produto|po\b/.test(txt)) {
    return {
      kind: "hat_cpo",
      skinRgb: [0.95, 0.83, 0.7],
      shirtRgb: [0.54, 0.34, 0.84],
      pantsRgb: [0.18, 0.16, 0.26],
      hairRgb: [0.16, 0.14, 0.2],
      accentRgb: [0.76, 0.94, 0.36],
      faceStyle: "smile",
    };
  }
  if (/or[aá]culo|scout|sol\b/.test(txt)) {
    return {
      kind: "owl_oracle",
      skinRgb: [0.92, 0.8, 0.68],
      shirtRgb: [0.44, 0.36, 0.72],
      pantsRgb: [0.16, 0.16, 0.24],
      hairRgb: [0.88, 0.88, 0.92],
      accentRgb: [0.98, 0.82, 0.32],
      faceStyle: "glasses",
    };
  }
  if (/lumen/.test(txt)) {
    return {
      kind: "stealth_dev",
      skinRgb: [0.22, 0.25, 0.32],
      shirtRgb: [0.16, 0.19, 0.26],
      pantsRgb: [0.12, 0.14, 0.19],
      hairRgb: [0.14, 0.16, 0.22],
      accentRgb: [0.24, 0.9, 0.66],
      faceStyle: "tactical",
    };
  }

  const shirtPalette: Rgb[] = [
    [0.24, 0.56, 0.88],
    [0.2, 0.7, 0.52],
    [0.86, 0.54, 0.2],
    [0.62, 0.4, 0.86],
    [0.84, 0.72, 0.22],
    [0.22, 0.68, 0.78],
  ];
  const hairPalette: Rgb[] = [
    [0.18, 0.14, 0.12],
    [0.34, 0.22, 0.14],
    [0.14, 0.15, 0.18],
    [0.62, 0.44, 0.22],
  ];
  return {
    kind: "classic_bot",
    skinRgb: [0.96, 0.83, 0.68],
    shirtRgb: hashPick(name, shirtPalette),
    pantsRgb: [0.16, 0.19, 0.25],
    hairRgb: hashPick(`${name}_h`, hairPalette),
    accentRgb: p.lane,
    faceStyle: /atlas|otto|ravi|teo/.test(txt) ? "glasses" : "smile",
  };
}

/** Monta o boneco único com as cores do arquétipo e o crachá de tier do agente. */
export function buildCustomAvatar3D(
  kit: Kit,
  p: FloorPalette,
  input: Avatar3DInput,
  opts?: { seatHeight?: number; scale?: number; showPortraitMedallion?: boolean }
): Avatar3DHandle {
  const style = resolveAvatarArchetype(input.name, input.role, p);
  const tier = resolveAvatarTierBadge(input.name, input.role);
  return buildCrewFigure(
    kit,
    p,
    {
      status: input.status,
      tierKind: tier.tierKind,
      badgeLabel: tier.badgeLabel,
      shirt: style.shirtRgb,
      skin: style.skinRgb,
      hair: style.hairRgb,
      feet: style.pantsRgb,
      accent: style.accentRgb,
    },
    { seatHeight: opts?.seatHeight ?? 0.45, scale: opts?.scale ?? 1.05 }
  );
}
