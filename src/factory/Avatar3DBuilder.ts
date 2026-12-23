// Adaptado de CodeDen (MIT) commit b0b2a5a — personagens da Torre e da Sala do Conselho: o nível e a
// figura única do crew-figure, a mesma da Fábrica.

import { aparenciaSorteada } from "../mundo/aparencias";
import type * as THREE from "three";
import type { Kit } from "./codeden-floor/floor/kit";
import { buildCrewFigure } from "./crew-figure";
import type { FloorPalette } from "./codeden-floor/floor/palette";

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
  /** Nome do pacote de aparência escolhido no cadastro. */
  aparencia?: string | null;
}

export interface Avatar3DHandle {
  root: THREE.Group;
  animate: (t: number, phase: number, opts?: { working?: boolean; error?: boolean; celebrating?: boolean; parado?: boolean }) => void;
}

/** Monta a figura única, na aparência do agente e com o crachá do nível dele. */
export function buildCustomAvatar3D(
  kit: Kit,
  p: FloorPalette,
  input: Avatar3DInput,
  opts?: { seatHeight?: number; scale?: number; showPortraitMedallion?: boolean }
): Avatar3DHandle {
  const tier = resolveAvatarTierBadge(input.name, input.role);
  return buildCrewFigure(
    kit,
    p,
    {
      status: input.status,
      tierKind: tier.tierKind,
      badgeLabel: tier.badgeLabel,
      semente: input.name,
      aparencia: input.aparencia ?? aparenciaSorteada(input.name),
    },
    { seatHeight: opts?.seatHeight ?? 0.45, scale: opts?.scale ?? 1.05 }
  );
}
