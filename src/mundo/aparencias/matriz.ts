// Contas de encaixe que todo pacote usa.
import { Matrix4, Quaternion, Vector3 } from "three";
import type { Vec3 } from "../../factory/codeden-floor/floor/figure-look";

const CIMA = new Vector3(0, 1, 0), a = new Vector3(), d = new Vector3(), q = new Quaternion(), e = new Vector3();
export const em = (m: Matrix4, v: Vec3): Matrix4 => m.clone().multiply(new Matrix4().makeTranslation(...v));
export const misturar = (x: Vec3, y: Vec3, k: number): Vec3 => [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
export const lisa = (v: number): number => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x); };
/** Sobe de `a` até `b`, fica, e desce de `c` até `d`. */
export const rampa = (s: number, i: number, j: number, k: number, l: number): number => lisa((s - i) / (j - i)) * (1 - lisa((s - k) / (l - k)));

/** Peça de altura 1 em +Y, esticada de um ponto ao outro. */
export function esticar(pai: Matrix4, de: Vec3, ate: Vec3, grossura = 1, minimo = 0.004): Matrix4 {
  a.set(...de); d.set(...ate).sub(a);
  const comprimento = Math.max(minimo, d.length());
  q.setFromUnitVectors(CIMA, d.lengthSq() > 1e-10 ? d.normalize() : CIMA);
  return pai.clone().multiply(new Matrix4().compose(a, q, e.set(grossura, comprimento, grossura)));
}

/** Osso de tamanho fixo que nasce em `de`, com +Y apontado para `ate` e a frente (+Z) o mais perto possível de `frente`. */
export function osso(pai: Matrix4, de: Vec3, ate: Vec3, frente: Vec3): Matrix4 {
  const y = new Vector3(...ate).sub(new Vector3(...de)).normalize(), z = new Vector3(...frente);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-8) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  return pai.clone().multiply(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z).setPosition(...de));
}

/** Braço ou perna de dois ossos: onde fica a junta do meio e até onde a ponta alcança. `polo` diz para que lado ela dobra. */
export function membro(de: Vec3, ate: Vec3, l1: number, l2: number, polo: Vec3): { meio: Vec3; ponta: Vec3 } {
  const o = new Vector3(...de), dir = new Vector3(...ate).sub(o), longe = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
  if (dir.lengthSq() < 1e-10) dir.set(0, -1, 0);
  dir.normalize();
  const lado = new Vector3(...polo); lado.addScaledVector(dir, -lado.dot(dir));
  if (lado.lengthSq() < 1e-8) lado.set(dir.y, -dir.x, 0);
  lado.normalize();
  const x = (l1 * l1 - l2 * l2 + longe * longe) / (2 * longe), alto = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { meio: o.clone().addScaledVector(dir, x).addScaledVector(lado, alto).toArray() as Vec3, ponta: o.clone().addScaledVector(dir, longe).toArray() as Vec3 };
}
