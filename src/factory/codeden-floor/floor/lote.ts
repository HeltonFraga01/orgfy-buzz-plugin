// Peças fixas da cena: cada forma entra com o seu chanfro e o seu material, e no fim tudo do mesmo material vira uma malha só.
// O método (chanfro em toda quina, juntar por material) segue o Factory Skill, da Air Supply Technologies (MIT).
import { type BufferGeometry, CylinderGeometry, ExtrudeGeometry, type Group, type Material, Matrix4, Mesh, Path, Shape, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Kit } from "./kit";

export type Eixo = "x" | "y" | "z";
export const caixaRedonda = (w: number, h: number, d: number, r = 0.02, seg = 2): BufferGeometry => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, Math.min(r, w / 2.02, h / 2.02, d / 2.02)));
export function cilindro(r: number, h: number, eixo: Eixo = "y", r2 = r, seg = 24): BufferGeometry {
  const g = new CylinderGeometry(r2, r, h, seg);
  if (eixo === "x") g.rotateZ(Math.PI / 2);
  if (eixo === "z") g.rotateX(Math.PI / 2);
  return g;
}
/** Retângulo de cantos redondos, centrado na origem. */
export function chapa(w: number, h: number, r: number, forma: Shape | Path = new Shape()): Shape | Path {
  const x = -w / 2, y = -h / 2;
  forma.moveTo(x + r, y);
  forma.lineTo(x + w - r, y); forma.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  forma.lineTo(x + w, y + h - r); forma.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  forma.lineTo(x + r, y + h); forma.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  forma.lineTo(x, y + r); forma.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return forma;
}
/** Extrusão centrada em z, com chanfro. */
export function extrudar(forma: Shape, fundo: number, chanfro = 0.012, curvas = 10): BufferGeometry {
  const g = new ExtrudeGeometry(forma, { depth: Math.max(0.001, fundo - chanfro * 2), bevelEnabled: chanfro > 0, bevelSize: chanfro, bevelThickness: chanfro, bevelSegments: 2, curveSegments: curvas });
  g.translate(0, 0, -(fundo - chanfro * 2) / 2);
  return g;
}
/** Elo de braço fundido: dois círculos ligados pelas tangentes, do ponto 0 ao ponto L em y. */
export function osso(L: number, r1: number, r2: number, fundo: number, chanfro = 0.014): BufferGeometry {
  const a = Math.asin((r1 - r2) / L), s = new Shape();
  s.absarc(0, L, r2, a, Math.PI - a, false);
  s.absarc(0, 0, r1, Math.PI - a, Math.PI * 2 + a, false);
  s.closePath();
  return extrudar(s, fundo, chanfro, 12);
}
export const tubo = (pontos: [number, number, number][], r: number, seg = 24): BufferGeometry => new TubeGeometry(new CatmullRomCurve3(pontos.map((p) => new Vector3(...p))), seg, r, 8);

/** Une geometrias de origens diferentes: tira índice e o que nem todas têm. */
export function unir(partes: BufferGeometry[]): BufferGeometry {
  const limpas = partes.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") n.deleteAttribute(k); if (n !== g) g.dispose(); n.clearGroups(); return n; });
  const tudo = mergeGeometries(limpas)!;
  for (const g of limpas) g.dispose();
  return tudo;
}

export class Lote {
  private readonly partes = new Map<Material, BufferGeometry[]>();
  /** Origem somada a toda peça: dá para montar um objeto uma vez e repetir em vários lugares. */
  onde = new Matrix4();
  poe(m: Material, g: BufferGeometry, x = 0, y = 0, z = 0): this {
    g.translate(x, y, z).applyMatrix4(this.onde);
    this.partes.set(m, [...(this.partes.get(m) ?? []), g]);
    return this;
  }
  /** Caixa apoiada em `y`. */
  caixa(m: Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02): this { return this.poe(m, caixaRedonda(w, h, d, r), x, y + h / 2, z); }
  cil(m: Material, r: number, h: number, x: number, y: number, z: number, eixo: Eixo = "y", r2 = r, seg = 24): this { return this.poe(m, cilindro(r, h, eixo, r2, seg), x, eixo === "y" ? y + h / 2 : y, z); }
  bola(m: Material, r: number, x: number, y: number, z: number): this { return this.poe(m, new SphereGeometry(r, 20, 14), x, y, z); }
  em(x: number, z: number, giro = 0, y = 0): this { this.onde = new Matrix4().makeRotationY(giro).setPosition(x, y, z); return this; }
  fechar(grupo: Group, kit: Kit): void {
    for (const [material, partes] of this.partes) {
      const malha = new Mesh(kit.own(unir(partes)), material);
      const vidro = material.transparent;
      malha.castShadow = !vidro;
      malha.receiveShadow = !vidro;
      if (vidro) malha.renderOrder = 2;
      grupo.add(malha);
    }
    this.partes.clear();
  }
}
