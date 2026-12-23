// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/palette.ts
import { cssToSrgb, oklchToSrgb, type Rgb } from "../oklch";
import type { AgentRole } from "../scene/agents";
import { type Tema, temaAtual, temaDoApp } from "../../../mundo/tema";

/**
 * Floor mode's colours (#420), from the app's theme: the accents are the theme's own tokens, read
 * from its CSS variables, and the hall's surfaces follow the light or dark theme. Read at mount
 * and again whenever the theme changes, so both themes look right.
 */

export interface FloorPalette {
  dark: boolean;
  /** Noite fechada: quem ilumina são os postes, as janelas e as luzes do galpão. */
  noite: boolean;
  /** Força do que tem luz própria: janela e letreiro. */
  brilho: number;
  /** Lâmpada do poste: só enfeite, sem clarão em volta. */
  poste: number;
  floor: Rgb;
  wall: Rgb;
  /** Painted lane lines: the theme's primary colour. */
  lane: Rgb;
  /** Painted zone names on the floor. */
  paint: string;
  sky: Rgb;
  /** Steel: desk legs, frames, posts. */
  steel: Rgb;
  /** Desk and workbench tops. */
  desk: Rgb;
  bench: Rgb;
  laptop: Rgb;
  wood: Rgb;
  paper: Rgb;
  belt: Rgb;
  glass: Rgb;
  sign: Rgb;
  signInk: string;
  hazard: Rgb;
  /** Desk props: the bug in the jar and the reviewer's pen. */
  red: Rgb;
  /** Desk props: polished metal (a wrench, a jar's lid, a clip), bright against any desk top. */
  chrome: Rgb;
  /** Desk props: a blueprint roll. */
  blueprint: Rgb;
  /** Desk props: sticky notes, in turn. */
  notes: Rgb[];
  /** The signal tower's lamps, lit. */
  lamp: { green: Rgb; amber: Rgb; red: Rgb };
  /** The tip light at rest: warm white. */
  tip: Rgb;
  /** Eyes and mouth. */
  ink: Rgb;
  /** Accessory and badge rim colour per role. */
  accent: Record<AgentRole, Rgb>;
  /** Repair bay crates by kind. */
  crate: { retry: Rgb; stuck: Rgb; merge: Rgb };
  /** Luz do cenário: sol quente, céu e rebatida frios. */
  light: { hemi: number; sun: number; corSol: Rgb; corCeu: Rgb; corChao: Rgb; ceu: [string, string]; exposicao: number };
  /** Base das máquinas do CI e a faixa pintada na parede. */
  maquina: Rgb;
  rodape: Rgb;
  mundo: { grama: Rgb; terra: Rgb; asfalto: Rgb; calcada: Rgb; guia: Rgb; carros: Rgb[]; parede: Rgb; vidro: Rgb; tronco: Rgb; folhas: Rgb[]; predioA: Rgb; predioB: Rgb; predioC: Rgb; lampada: Rgb };
}

const ok = (l: number, c: number, h: number): Rgb => oklchToSrgb(l, c, h);

/** A theme variable's colour, else the fallback (the token's value in the issue's table). */
function token(style: CSSStyleDeclaration | null, name: string, fallback: Rgb): Rgb {
  const value = style?.getPropertyValue(name).trim();
  return (value && cssToSrgb(value)) || fallback;
}

/** The palette for the document's current theme (Buzz Desktop defaults to dark). */
export function readPalette(
  root: HTMLElement | null = globalThis.document?.documentElement,
  tema: Tema = root === globalThis.document?.documentElement ? temaAtual() : temaDoApp(root),
): FloorPalette {
  const style = root ? getComputedStyle(root) : null;
  const dark = tema !== "claro", noite = tema === "noite";
  const primary =
    token(style, "--affordance-accent-prominent", null as any) ||
    token(style, "--accent-9", null as any) ||
    token(style, "--primary", ok(0.76, 0.14, 155));
  const chart2 = token(style, "--chart-2", ok(0.68, 0.13, 230));
  const chart3 = token(style, "--chart-3", ok(0.72, 0.14, 155));
  const chart4 = token(style, "--chart-4", ok(0.68, 0.16, 300));
  return {
    dark,
    noite,
    brilho: noite ? 1.9 : dark ? 1 : 0.12,
    poste: dark ? 0.45 : 0.1,
    floor: dark ? ok(0.64, 0.034, 252) : ok(0.9, 0.008, 220),
    wall: dark ? ok(0.84, 0.03, 225) : ok(0.96, 0.008, 215),
    lane: primary,
    paint: noite ? "rgba(150, 170, 205, 0.4)" : dark ? "rgba(28, 42, 58, 0.62)" : "rgba(40, 56, 70, 0.45)",
    sky: ok(0.98, 0.012, 85),
    steel: dark ? ok(0.62, 0.02, 250) : ok(0.68, 0.012, 255),
    desk: dark ? ok(0.74, 0.07, 70) : ok(0.76, 0.06, 70),
    bench: dark ? ok(0.9, 0.012, 240) : ok(0.62, 0.03, 240),
    laptop: ok(0.72, 0.012, 250),
    wood: dark ? ok(0.58, 0.08, 65) : ok(0.7, 0.08, 70),
    paper: ok(0.97, 0.01, 90),
    belt: ok(0.32, 0.014, 262),
    glass: ok(0.86, 0.04, 215),
    sign: ok(0.27, 0.012, 264),
    signInk: "#f5f3ee",
    hazard: ok(0.84, 0.16, 90),
    red: ok(0.6, 0.21, 27),
    chrome: ok(0.88, 0.008, 250),
    blueprint: ok(0.52, 0.13, 255),
    notes: [ok(0.9, 0.15, 98), ok(0.8, 0.12, 350), ok(0.84, 0.1, 200)],
    lamp: { green: ok(0.72, 0.17, 155), amber: ok(0.8, 0.16, 70), red: ok(0.65, 0.2, 25) },
    tip: ok(0.85, 0.02, 80),
    ink: cssToSrgb("#1D2129") as Rgb,
    accent: {
      builder: primary,
      reviewer: chart2,
      rebaser: chart4,
      integrator: chart4,
      pm: chart3,
      scout: ok(0.66, 0.11, 195),
      area: ok(0.74, 0.09, 195),
    },
    crate: { retry: ok(0.8, 0.16, 70), stuck: ok(0.65, 0.2, 25), merge: primary },
    light: noite
      ? { hemi: 0.5, sun: 0.62, corSol: ok(0.78, 0.07, 262), corCeu: ok(0.5, 0.1, 266), corChao: ok(0.3, 0.04, 266), ceu: ["#0b1126", "#27325c"], exposicao: 0.92 }
      : dark
      ? { hemi: 1.05, sun: 3.6, corSol: ok(0.85, 0.105, 64), corCeu: ok(0.68, 0.1, 264), corChao: ok(0.5, 0.05, 40), ceu: ["#4c62a0", "#f3b795"], exposicao: 0.92 }
      : { hemi: 1.7, sun: 3.2, corSol: ok(0.97, 0.035, 85), corCeu: ok(0.88, 0.05, 235), corChao: ok(0.75, 0.03, 90), ceu: ["#a9cfe6", "#eaf3f2"], exposicao: 1.0 },
    maquina: ok(0.52, 0.085, 214),
    rodape: ok(0.46, 0.022, 255),
    mundo: {
      grama: ok(0.55, 0.115, 145), terra: ok(0.45, 0.055, 48), asfalto: ok(0.43, 0.03, 268), calcada: ok(0.8, 0.01, 240), guia: ok(0.9, 0.006, 240), carros: [ok(0.62, 0.15, 30), ok(0.93, 0.005, 240), ok(0.55, 0.11, 245)], parede: ok(0.86, 0.02, 215), vidro: ok(0.35, 0.05, 240), tronco: ok(0.42, 0.05, 55),
      folhas: [ok(0.55, 0.1, 145), ok(0.6, 0.11, 132), ok(0.5, 0.08, 165), ok(0.7, 0.13, 78)],
      predioA: ok(0.5, 0.05, 220), predioB: ok(0.72, 0.045, 75), predioC: ok(0.6, 0.04, 170), lampada: ok(0.86, 0.12, 75),
    },
  };
}

/** The palette, read again whenever the theme changes (the root's `dark` class or style). */
