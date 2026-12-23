// O núcleo que liga o Mirante ao galpão: elevador panorâmico no centro e a escada em volta. A ideia aprovada lá em cima desce por aqui até a estante.
import { CatmullRomCurve3, type Group, Matrix4, Mesh, Path, Shape, TorusGeometry, TubeGeometry, Vector3 } from "three";
import type { LookoutLayout } from "../scene/lookout";
import type { Kit } from "./kit";
import { Lote, caixaRedonda, extrudar } from "./lote";
import type { Tintas } from "./transporte";

/** Raios do elevador, da escada e do vão aberto na laje. */
export const NUCLEO = { cabine: 0.27, tubo: 0.35, dentro: 0.41, fora: 0.79, vao: 0.88 } as const;
/** Por onde a escada chega em cima, em radianos a partir do eixo x. */
const CHEGADA = -0.35;

const helice = (r: number, h: number, voltas: number, dy: number, n: number): CatmullRomCurve3 =>
  new CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => { const a = CHEGADA - Math.PI * 2 * voltas * (1 - i / n); return new Vector3(Math.cos(a) * r, (h * i) / n + dy, -Math.sin(a) * r); }));

/** Piso do Mirante com o vão do núcleo recortado, centrado em y. */
export function lajeComVao(l: LookoutLayout, h: number, folga: number) {
  const { x0, x1, z0, z1 } = l.bounds, s = new Shape();
  s.moveTo(x0 + folga, -z1 + folga); s.lineTo(x1 - folga, -z1 + folga); s.lineTo(x1 - folga, -z0 - folga); s.lineTo(x0 + folga, -z0 - folga); s.closePath();
  const vao = new Path();
  vao.absarc(l.chute.x, -l.chute.z, NUCLEO.vao, 0, Math.PI * 2, true);
  s.holes.push(vao);
  return extrudar(s, h, Math.min(0.012, h / 4), 40).rotateX(-Math.PI / 2);
}

export function construirNucleo(l: LookoutLayout, kit: Kit, t: Tintas, g: Group): void {
  const o = new Lote(), N = NUCLEO, H = l.chute.top, voltas = 1.75, degraus = 32, { x, z } = l.chute;
  o.em(x, z).cil(t.grafite, 0.98, 0.03, 0, -0.005, 0, "y", 0.96, 56).cil(t.branco, 0.92, 0.05, 0, 0.02, 0, "y", 0.9, 56);
  o.poe(t.acento, new TorusGeometry(0.93, 0.014, 8, 72).rotateX(Math.PI / 2), 0, 0.06, 0);
  // Elevador: montantes, anéis e o vidro; a cabine é da cena, porque anda.
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; o.caixa(t.grafite, 0.022, H + 1.05, 0.022, Math.cos(a) * N.tubo, 0.05, Math.sin(a) * N.tubo, 0.006); }
  for (const y of [0.08, 1.2, 2.35, 3.5, H, H + 1.05]) o.poe(t.grafite, new TorusGeometry(N.tubo, 0.014, 8, 40).rotateX(Math.PI / 2), 0, y, 0);
  o.cil(t.vidro, N.tubo - 0.012, H + 0.95, 0, 0.08, 0, "y", N.tubo - 0.012, 40).cil(t.branco, N.tubo + 0.05, 0.07, 0, H + 1.05, 0, "y", N.tubo + 0.02, 40).cil(t.acento, 0.12, 0.03, 0, H + 1.12, 0, "y", 0.1, 24);
  // Escada: degraus em leque presos na longarina de fora.
  const larg = N.fora - N.dentro;
  for (let i = 0; i < degraus; i++) {
    const k = (i + 0.5) / degraus, a = CHEGADA - Math.PI * 2 * voltas * (1 - k), y = 0.06 + H * k;
    const m = new Matrix4().makeRotationY(a).setPosition(x + Math.cos(a) * (N.dentro + larg / 2), y, z - Math.sin(a) * (N.dentro + larg / 2)), guarda = o.onde;
    o.onde = m;
    o.poe(t.branco, caixaRedonda(larg, 0.03, 0.225, 0.01)).poe(t.acento, caixaRedonda(larg - 0.05, 0.007, 0.018, 0.002), 0, 0.017, 0.095);
    if (i % 2 === 0) o.poe(t.grafite, caixaRedonda(0.014, 0.33, 0.014, 0.004), larg / 2 - 0.01, 0.17, 0);
    o.onde = guarda;
  }
  for (const [r, dy, esp, mat] of [[N.fora, 0.0, 0.026, t.branco], [N.fora, 0.35, 0.016, t.grafite], [N.dentro + 0.01, 0.0, 0.016, t.branco]] as const) o.poe(mat, new TubeGeometry(helice(r, H, voltas, 0.06 + dy, 90), 180, esp, 8));
  // Guarda-corpo do vão, aberto onde a escada chega.
  const abre = 0.62, arco = Math.PI * 2 - abre * 2;
  for (const [y, esp, mat] of [[H + 0.33, 0.016, t.grafite], [H + 0.02, 0.012, t.acento]] as const) o.poe(mat, new TorusGeometry(N.vao + 0.03, esp, 8, 64, arco).rotateX(-Math.PI / 2).rotateY(CHEGADA + abre), 0, y, 0);
  for (let i = 0; i <= 10; i++) { const a = CHEGADA + abre + (arco * i) / 10; o.caixa(t.grafite, 0.016, 0.33, 0.016, Math.cos(a) * (N.vao + 0.03), H, -Math.sin(a) * (N.vao + 0.03), 0.004); }
  o.fechar(g, kit);
}

/** A cabine, com a ideia dentro quando desce. Devolve o grupo e a caixa que ela leva. */
export function construirCabine(kit: Kit, t: Tintas, g: Group): Mesh {
  const o = new Lote(), r = NUCLEO.cabine;
  o.cil(t.branco, r, 0.04, 0, 0, 0, "y", r, 36).cil(t.branco, r, 0.04, 0, 0.62, 0, "y", r * 0.92, 36).cil(t.acento, r + 0.004, 0.018, 0, 0.6, 0, "y", r + 0.004, 36).cil(t.tela, r * 0.5, 0.008, 0, 0.612, 0, "y", r * 0.5, 24);
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; o.caixa(t.aco, 0.018, 0.6, 0.018, Math.cos(a) * (r - 0.02), 0.03, Math.sin(a) * (r - 0.02), 0.005); }
  o.fechar(g, kit);
  const ideia = new Mesh(kit.own(caixaRedonda(0.2, 0.2, 0.2, 0.03)), t.acento);
  ideia.position.y = 0.15;
  ideia.castShadow = true;
  g.add(ideia);
  return ideia;
}

/** Altura da cabine e se leva a ideia: desce carregada, para um instante embaixo e volta vazia. */
export function viagem(k: number | null, topo: number): { y: number; cheia: boolean } {
  if (k === null || k <= 0 || k >= 1) return { y: topo, cheia: false };
  const suave = (v: number) => v * v * (3 - 2 * v), chao = 0.08;
  if (k < 0.48) return { y: topo - (topo - chao) * suave(k / 0.48), cheia: true };
  if (k < 0.58) return { y: chao, cheia: true };
  return { y: chao + (topo - chao) * suave((k - 0.58) / 0.42), cheia: false };
}
