// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/crew.ts
import {
  AdditiveBlending,
  type BufferGeometry,
  Group,
  type Material,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { oklchToSrgb, type Rgb } from "../oklch";
import { PITCH, YAW } from "./camera";
import { crewGeometry, type Part } from "./crew-geometry";
import {
  beaconRing,
  blendPose,
  type FigurePose,
  type FigureStatus,
  POSE_EASE_S,
  phaseOf,
  poseAt,
  seeded,
  sinalDe,
  type Vec3,
} from "./figure-look";
import type { FigureFrame } from "./frames";
import { colour, Kit, Pool } from "./kit";
import type { FloorPalette } from "./palette";
import { shadowCanvas, tierBadgeCanvas } from "./textures";
import { resolveAvatarTierBadge, type AvatarTierKind } from "../../Avatar3DBuilder";
import { TIER_RIM } from "../../crew-figure";
import { type Aparencia, type Material as Acabamento, aparenciaDe, varianteDe } from "../../../mundo/aparencias";
import { JEITO, materiaisDaFigura } from "../../../mundo/aparencias/materiais";

/**
 * Floor mode's crew (#420, #476): every agent is drawn by its appearance pack (see
 * `src/mundo/aparencias`), from the pose its status asks for (see `figure-look.ts`). Every part is one instanced mesh refilled each frame, so the crew
 * costs the same few draw calls however many agents there are.
 */

/** A tip that's off: dull glass. */
const TIP_OFF = oklchToSrgb(0.5, 0.01, 260);

/** Uma placa com este giro fica de frente para a câmera da fábrica, que é fixa. */
const DE_FRENTE = new Matrix4().makeRotationY(YAW).multiply(new Matrix4().makeRotationX(-PITCH));

const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** What the crew remembers per figure between frames. */
interface Memory {
  status: FigureStatus;
  /** When the status began, on the stage's clock; minus infinity for the first scene's. */
  since: number;
  selectedAt: number;
  /** The pose at the change, to ease from. */
  from: FigurePose | null;
  last: FigurePose | null;
  tierKind: AvatarTierKind;
  badgeLabel: string;
  size: number;
  tilt: number;
}

export interface CrewFrame {
  /** Now, in seconds. */
  t: number;
  reduced: boolean;
  /** The factory is stopped: everyone stands still at their post. */
  still: boolean;
  selected: string | null;
  /** Crates riding out of the dock door. */
  crates: readonly { x: number; y: number; z: number; scale: number }[];
}

export class Crew {
  readonly group = new Group();
  private readonly kit = new Kit();
  private readonly geo = crewGeometry();
  private readonly pools = new Map<string, Pool>();
  private readonly badges = new Map<string, Material>();
  private readonly memory = new Map<string, Memory>();
  private readonly anchors = new Map<string, Vector3>();
  private readonly tops = new Map<string, number>();
  private readonly pacotes = new Map<Aparencia, Record<string, BufferGeometry>>();
  private readonly acabamentos = materiaisDaFigura(this.kit);
  private primed = false;
  private palette: FloorPalette | null = null;
  private readonly m = {
    clay: this.kit.matte(null),
    ink: this.kit.matte(null, { roughness: 0.5 }),
    luz: this.kit.own(new MeshBasicMaterial()),
    placa: this.kit.own(new MeshBasicMaterial({ color: 0x0b0e14, transparent: true, opacity: 0.86 })),
    halo: this.kit.own(
      new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false }),
    ),
    ring: this.kit.own(
      new MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false }),
    ),
    shadow: this.kit.own(
      new MeshBasicMaterial({
        color: 0x000000,
        map: this.kit.canvasTexture(shadowCanvas()),
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    ),
  };

  constructor() {
    for (const g of Object.values(this.geo)) this.kit.own(g as BufferGeometry);
  }

  /** The pool for a part in a material; made on first use. */
  private pool(
    part: Part,
    material: Material,
    opts: { colours?: boolean; cast?: boolean; order?: number } = {},
    key: string = part,
  ): Pool {
    let p = this.pools.get(key);
    if (!p) {
      p = new Pool(this.group, this.geo[part], material, opts);
      this.pools.set(key, p);
    }
    return p;
  }

  /** A peça de um pacote de aparência; a geometria dele só é feita quando alguém o usa. */
  private peca(ap: Aparencia, nome: string, acabamento: Acabamento, mem: Memory): Pool {
    const cracha = acabamento === "cracha", key = `${ap.id}:${nome}:${cracha ? `${mem.tierKind}:${mem.badgeLabel}` : acabamento}`;
    let pool = this.pools.get(key);
    if (!pool) {
      let pecas = this.pacotes.get(ap);
      if (!pecas) {
        pecas = ap.pecas();
        for (const g of Object.values(pecas)) this.kit.own(g);
        this.pacotes.set(ap, pecas);
      }
      const geo = pecas[nome];
      if (!geo) throw new Error(`a aparência ${ap.id} não tem a peça ${nome}`);
      pool = new Pool(this.group, geo, cracha ? this.tierBadge(mem.tierKind, mem.badgeLabel) : this.acabamentos[acabamento], JEITO[acabamento]);
      this.pools.set(key, pool);
    }
    return pool;
  }

  /** Altura do topo da figura, onde o balão se apoia. */
  top(key: string): number {
    return this.tops.get(key) ?? 0.76;
  }

  setPalette(p: FloorPalette): void {
    this.palette = p;
    this.acabamentos.pintar(p);
    this.m.ink.color = colour(p.ink);
    this.m.ring.color = colour(p.lane);
  }

  /** Marks `key` selected now: it hops. */
  select(key: string, t: number): void {
    const mem = this.memory.get(key);
    if (mem) mem.selectedAt = t;
  }

  /** Where a figure's feet are this frame (with its step aside and hop), for its tag and card. */
  anchor(key: string): Vector3 | undefined {
    return this.anchors.get(key);
  }

  private remember(f: FigureFrame, t: number): Memory {
    let mem = this.memory.get(f.key);
    if (!mem) {
      const seed = f.agent.seed;
      const agentLabel = (f.agent as { label?: string }).label || f.agent.seed || f.key;
      const tier = resolveAvatarTierBadge(agentLabel, f.agent.role);
      mem = {
        status: f.status,
        since: this.primed ? t : Number.NEGATIVE_INFINITY,
        selectedAt: Number.NEGATIVE_INFINITY,
        from: null,
        last: null,
        tierKind: tier.tierKind,
        badgeLabel: tier.badgeLabel,
        size: 0.96 + seeded(seed, 1) * 0.08,
        tilt: ((seeded(seed, 2) - 0.5) * 8 * Math.PI) / 180,
      };
      this.memory.set(f.key, mem);
    } else if (mem.status !== f.status) {
      mem.from = mem.last;
      mem.status = f.status;
      mem.since = t;
    }
    return mem;
  }

  /** Whether anything moves at `t`: loops while not reduced or stopped, and moments. */
  animating(frames: readonly FigureFrame[], ctx: CrewFrame): boolean {
    return frames.length > 0 && !ctx.reduced && !ctx.still;
  }

  /** Places every figure for this frame. */
  draw(frames: readonly FigureFrame[], ctx: CrewFrame): void {
    const p = this.palette;
    if (!p) return;
    for (const pool of this.pools.values()) pool.begin();
    this.anchors.clear();
    const keys = new Set<string>();
    for (const f of frames) {
      keys.add(f.key);
      this.figure(f, ctx, p);
    }
    for (const c of ctx.crates) {
      const s = 1.35 * c.scale;
      this.pool("crate", this.m.clay, { colours: true, cast: true }).push(
        new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new Matrix4().makeScale(s, s, s)),
        p.wood,
      );
    }
    for (const pool of this.pools.values()) pool.end();
    for (const key of this.memory.keys()) if (!keys.has(key)) this.memory.delete(key);
    this.primed = true;
  }

  private figure(f: FigureFrame, ctx: CrewFrame, p: FloorPalette): void {
    const { t } = ctx;
    const mem = this.remember(f, t);
    const still = ctx.still || ctx.reduced;
    // A celebration shows as the figure's `done`, from when it began.
    const status = f.celebrateAt !== null ? "done" : f.status;
    const since = f.celebrateAt ?? mem.since;
    let pose = poseAt({
      status,
      seed: f.agent.seed,
      t,
      since,
      selectedAt: mem.selectedAt,
      still: ctx.still,
      reduced: ctx.reduced,
      desk: f.desk && f.stride === null,
    });
    pose = this.moving(f, pose, t);
    const ap = aparenciaDe(f.agent.aparencia);
    const momento = { t, status, semente: f.agent.seed, papel: f.agent.role, variante: varianteDe(f.agent.aparencia), parado: still, carregando: Boolean(f.carry) || f.stamping, passada: f.stride, mesa: f.desk && f.stride === null, sentado: false };
    pose = ap.posar?.(pose, momento) ?? pose;
    if (mem.from && !still && t - mem.since < POSE_EASE_S)
      pose = blendPose(mem.from, pose, (t - mem.since) / POSE_EASE_S);
    mem.last = pose;

    const s = mem.size;
    const base = new Matrix4()
      .makeTranslation(f.x, f.y, f.z)
      .multiply(new Matrix4().makeRotationY(f.facing))
      .multiply(new Matrix4().makeTranslation(pose.step.x, 0, pose.step.z));
    this.anchors.set(f.key, new Vector3().setFromMatrixPosition(base));
    this.tops.set(f.key, ap.medidas.topo);
    const lifted = base.clone().multiply(new Matrix4().makeTranslation(0, pose.lift, 0));
    const lower = lifted.clone().multiply(new Matrix4().makeScale(s, s, s));
    const upper = lifted
      .clone()
      .multiply(new Matrix4().makeRotationX(pose.lean))
      .multiply(new Matrix4().makeRotationZ(pose.roll + mem.tilt))
      .multiply(new Matrix4().makeTranslation(pose.shift, 0, 0))
      .multiply(new Matrix4().makeScale(s, s * pose.breath, s));
    const atLocal = (m: Matrix4, v: Vec3) =>
      m.clone().multiply(new Matrix4().makeTranslation(...v));

    if (ctx.selected === f.key && !f.ghost) this.pool("ring", this.m.ring, { order: 1 }).push(base);
    const shrink = Math.max(0.6, 1 - pose.lift * 2.5);
    this.pool("shadow", this.m.shadow).push(
      base.clone().multiply(new Matrix4().makeScale(s * shrink, 1, s * shrink)),
    );

    const glow = pose.tip.glow;
    ap.montar(
      {
        ...momento,
        pose: { ...pose, tip: { glow, colour: mixRgb(mixRgb(TIP_OFF, pose.tip.colour, 0.18), pose.tip.colour, glow) } },
        inferior: lower,
        superior: upper,
        cores: { papel: p.accent[f.agent.role], aro: TIER_RIM[mem.tierKind] },
        paleta: p,
      },
      (peca, material, onde, cor) => this.peca(ap, peca, material, mem).push(onde, cor),
    );

    this.extras(f, status, pose, upper, ctx, p, ap);
  }

  /** Walking, carrying and stamping change the pose a figure's status gives it. */
  private moving(f: FigureFrame, pose: FigurePose, t: number): FigurePose {
    if (f.stride === null && !f.stamping && !f.carry) return pose;
    // A failed agent trudges, still slumped a little.
    const lean = f.status === "failed" ? pose.lean * 0.6 : 0;
    const out: FigurePose = { ...pose, step: { x: 0, z: 0 }, lean, roll: 0, shift: 0 };
    if (f.stride !== null) {
      // Feet alternate with a small lift; the body bobs twice a stride.
      const a = Math.sin(f.stride * Math.PI * 2);
      out.feet = [0.02 * Math.max(0, a), 0.02 * Math.max(0, -a)];
      out.lift = pose.lift + 0.015 * Math.abs(a);
      out.handL = [-0.215, 0.22, 0.03 - 0.04 * a];
      out.handR = [0.215, 0.22, 0.03 + 0.04 * a];
    }
    if (f.carry || f.stamping) {
      out.handL = [-0.13, 0.3, 0.22];
      out.handR = [0.13, 0.3, 0.22];
    }
    if (f.stamping) out.handR = [0.07, 0.4 + 0.05 * Math.abs(Math.sin(t * Math.PI * 3)), 0.3];
    return out;
  }

  /** The status extras around a figure and its moments. */
  private extras(
    f: FigureFrame,
    status: FigureStatus,
    pose: FigurePose,
    upper: Matrix4,
    ctx: CrewFrame,
    p: FloorPalette,
    ap: Aparencia,
  ): void {
    const { t } = ctx;
    const loops = !ctx.reduced && !ctx.still, luz = ap.medidas.luz;
    const phase = phaseOf(f.agent.seed);
    const tip = upper.clone().multiply(new Matrix4().makeTranslation(0, luz, 0));
    const at = (m: Matrix4, v: Vec3) => m.clone().multiply(new Matrix4().makeTranslation(...v));
    const carried = f.carry ?? (f.stamping ? "crate" : null);
    if (carried && !f.caixaPropria)
      this.pool(carried, this.m.clay, { colours: true, cast: true }).push(
        at(upper, carried === "crate" ? [0, 0.32, 0.27] : [0, 0.31, 0.24]),
        carried === "crate" ? p.wood : p.paper,
      );
    const sinal = sinalDe(status, f.agent.blockedOn);
    if (sinal && f.stride === null) {
      // De frente para a câmera, que na fábrica é fixa; sem balanço, para não distrair.
      const placa = new Matrix4().makeTranslation(...new Vector3(0.265, luz + 0.01, 0.02).applyMatrix4(upper).toArray()).multiply(DE_FRENTE).multiply(new Matrix4().makeScale(1.55, 1.55, 1.55)), cor = mixRgb(pose.tip.colour, [1, 1, 1], 0.12);
      this.pool("sinal", this.m.placa, { order: 2 }).push(placa);
      this.pool("aroDoSinal", this.m.luz, { colours: true }).push(placa, cor);
      this.pool(`icon:${sinal}`, this.m.luz, { colours: true }).push(placa, mixRgb(cor, [1, 1, 1], 0.6));
    }
    switch (status) {
      case "approval": {
        if (!loops) break;
        const k = beaconRing(t, phase);
        this.pool("halo", this.m.halo, { colours: true, order: 3 }).push(
          tip.clone().multiply(new Matrix4().makeScale(1 + 1.8 * k, 1, 1 + 1.8 * k)),
          mixRgb([0, 0, 0], pose.tip.colour, (1 - k) * 0.9),
        );
        break;
      }
      default:
        break;
    }
  }

  private tierBadge(tierKind: AvatarTierKind, badgeLabel: string): Material {
    const key = `${tierKind}:${badgeLabel}`;
    const cached = this.badges.get(key);
    if (cached) return cached;
    const map = this.kit.canvasTexture(tierBadgeCanvas(tierKind, badgeLabel));
    const material = this.kit.own(new MeshStandardMaterial({ map, roughness: 0.45 }));
    this.badges.set(key, material);
    return material;
  }

  dispose(): void {
    for (const pool of this.pools.values()) pool.dispose();
    this.pools.clear();
    this.group.clear();
    this.kit.dispose();
    this.badges.clear();
    this.memory.clear();
  }
}
