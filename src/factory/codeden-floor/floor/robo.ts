// O braço das estações: base fundida, ombro com garfo, dois elos de perfil osso, cabo e garra de ventosas.
import { type BufferGeometry, type Group, Matrix4, Vector3 } from "three";
import type { Rgb } from "../oklch";
import type { Ponto } from "../scene/esteira";
import { type Kit, Pool } from "./kit";
import { caixaRedonda, cilindro, osso, tubo, unir } from "./lote";

export const OMBRO = 0.5;
export const ELO = 0.56;
const CIMA = new Vector3(0, 1, 0);
type Tinta = "pintura" | "escuro" | "metal";
type Peca = Partial<Record<Tinta, BufferGeometry>>;

function pecas(): Record<"base" | "elo1" | "elo2" | "garra", Peca> {
  const em = (g: BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
  const junta = (y: number, r: number, l: number) => [em(cilindro(r, l, "z", r, 28), 0, y, 0)];
  const parafuso = (y: number, r: number, l: number) => [-1, 1].map((s) => em(cilindro(r, 0.014, "z", r, 24), 0, y, (s * l) / 2));
  return {
    base: {
      escuro: unir([em(cilindro(0.215, 0.05, "y", 0.2, 36), 0, 0.025, 0), em(cilindro(0.15, 0.05, "y", 0.15, 32), 0, 0.075, 0), ...Array.from({ length: 6 }, (_, i) => em(cilindro(0.014, 0.02, "y", 0.014, 8), Math.cos((i * Math.PI) / 3) * 0.18, 0.055, Math.sin((i * Math.PI) / 3) * 0.18))]),
      pintura: unir([em(cilindro(0.15, 0.2, "y", 0.115, 32), 0, 0.2, 0), ...[-1, 1].map((s) => em(osso(OMBRO - 0.27, 0.1, 0.085, 0.045, 0.01), 0, 0.27, s * 0.085))]),
      metal: unir(parafuso(OMBRO, 0.05, 0.236)),
    },
    elo1: { pintura: osso(ELO, 0.088, 0.066, 0.115), escuro: unir([...junta(0, 0.06, 0.2), ...junta(ELO, 0.058, 0.17), em(osso(ELO * 0.5, 0.035, 0.028, 0.125, 0.004), 0, ELO * 0.24, 0)]), metal: unir(parafuso(ELO, 0.034, 0.184)) },
    elo2: {
      pintura: osso(ELO, 0.066, 0.042, 0.085),
      escuro: unir([...junta(ELO, 0.036, 0.12), tubo([[0.05, 0.05, 0.05], [0.13, 0.18, 0.055], [0.1, 0.36, 0.05], [0.035, ELO - 0.03, 0.04]], 0.013)]),
      metal: unir(parafuso(ELO, 0.022, 0.128)),
    },
    // A garra fica sempre a prumo: a caixa pende dela.
    garra: {
      metal: unir([em(cilindro(0.026, 0.07), 0, -0.02, 0)]),
      escuro: unir([em(caixaRedonda(0.21, 0.028, 0.21, 0.012), 0, -0.062, 0), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => em(cilindro(0.03, 0.026, "y", 0.014, 16), a * 0.07, -0.088, b * 0.07)))]),
    },
  };
}

/** Matriz de um elo: +y vai de `a` a `b`, e o eixo das juntas fica na horizontal. */
function elo(a: Ponto, b: Ponto, lado: Vector3): Matrix4 {
  const y = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize(), x = new Vector3().crossVectors(y, lado).normalize();
  return new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)).setPosition(a.x, a.y, a.z);
}

export class Robos {
  private readonly pools: { parte: string; tinta: Tinta; pool: Pool }[] = [];
  constructor(grupo: Group, kit: Kit) {
    const mat = { pintura: kit.matte(null, { roughness: 0.34, metalness: 0.05 }), escuro: kit.matte([0.17, 0.18, 0.21], { roughness: 0.55, metalness: 0.2 }), metal: kit.matte([0.82, 0.84, 0.87], { roughness: 0.28, metalness: 0.7 }) };
    for (const [parte, tintas] of Object.entries(pecas())) for (const [tinta, g] of Object.entries(tintas) as [Tinta, BufferGeometry][]) this.pools.push({ parte, tinta, pool: new Pool(grupo, kit.own(g), mat[tinta], { colours: tinta === "pintura", cast: true, receive: true }) });
  }
  begin(): void { for (const p of this.pools) p.pool.begin(); }
  end(): void { for (const p of this.pools) p.pool.end(); }
  dispose(): void { for (const p of this.pools) p.pool.dispose(); }
  por(base: { x: number; z: number }, dobra: Ponto, garra: Ponto, cor: Rgb): void {
    const ombro = { x: base.x, y: OMBRO, z: base.z }, frente = new Vector3(garra.x - base.x, 0, garra.z - base.z);
    if (frente.lengthSq() < 1e-6) frente.set(0, 0, 1);
    const lado = new Vector3().crossVectors(frente.normalize(), CIMA).normalize(), giro = Math.atan2(-frente.z, frente.x);
    const m: Record<string, Matrix4> = { base: new Matrix4().makeRotationY(giro).setPosition(base.x, 0, base.z), elo1: elo(ombro, dobra, lado), elo2: elo(dobra, garra, lado), garra: new Matrix4().makeRotationY(giro).setPosition(garra.x, garra.y, garra.z) };
    for (const { parte, pool } of this.pools) pool.push(m[parte]!, cor);
  }
}
