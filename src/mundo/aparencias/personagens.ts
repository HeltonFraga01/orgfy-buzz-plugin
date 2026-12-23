// Os personagens da casa: Pintinho, Mago e Gente. Desenho próprio, corpo macio, e a cor de cada um vem da variante.
import { type BufferGeometry, CapsuleGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from "three";
import type { Rgb } from "../../factory/codeden-floor/oklch";
import { merged, placed } from "../../factory/codeden-floor/floor/crew-geometry";
import { caixaRedonda } from "../../factory/codeden-floor/floor/lote";
import { ESCALA, type Ossos, QUEDA, ossos, posar } from "./esqueleto";
import { misturar } from "./matriz";
import type { Aparencia, Poe, Quadro } from "./tipos";

const D90 = Math.PI / 2;
type V3 = [number, number, number];
const bola = (r: number, x: number, y: number, z: number, e: V3 = [1, 1, 1], v = 16): BufferGeometry => placed(new SphereGeometry(r, v, Math.round(v * 0.65)), x, y, z, undefined, e);
const capsula = (r: number, l: number, x: number, y: number, z: number, giro?: V3): BufferGeometry => placed(new CapsuleGeometry(r, l, 3, 9), x, y, z, giro);
const torno = (perfil: V3[] | [number, number][], z = 1): BufferGeometry => new LatheGeometry(perfil.map(([r, y]) => new Vector2(r, y)), 20).scale(1, 1, z);
const par = (f: (s: number) => BufferGeometry): BufferGeometry[] => [f(-1), f(1)];
function estrela(r: number): BufferGeometry {
  const s = new Shape();
  for (let i = 0; i < 10; i++) { const a = D90 + (i * Math.PI) / 5, k = i % 2 ? r * 0.48 : r; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(Math.cos(a) * k, Math.sin(a) * k); }
  return new ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 });
}

/** O que os três têm em comum: olhos vivos, crachá, a luz do estado e membros macios. */
const comuns = (peito: number) => ({
  olhos: merged(par((s) => bola(0.0125, s * 0.025, 0.868, 0.058, [0.85, 1.15, 0.6], 12))),
  brilho: merged(par((s) => bola(0.0038, s * 0.025 + 0.004, 0.875, 0.0655, [1, 1, 0.6], 6))),
  aroDoCracha: placed(new TorusGeometry(0.0172, 0.0024, 5, 16), -0.046, 0.68, peito),
  cracha: placed(new CircleGeometry(0.0165, 20), -0.046, 0.68, peito + 0.001),
  luzDoPeito: merged([bola(0.0135, 0.046, 0.68, peito, [1, 1, 0.5], 10)]),
  manga: merged([capsula(0.031, 0.115, 0, 0.076, 0), bola(0.029, 0, 0.168, 0, [1, 1.16, 1], 10)]), punho: capsula(0.027, 0.115, 0, 0.074, 0),
  luva: merged([bola(0.027, 0, 0.026, 0, [1, 1.15, 0.8], 12), bola(0.0105, 0.021, 0.018, -0.008, [1, 1.3, 1], 8)]),
  coxa: merged([capsula(0.038, 0.15, 0, 0.095, 0), bola(0.034, 0, 0.21, 0, [1, 1.6, 1], 10)]), canela: capsula(0.033, 0.16, 0, 0.09, 0),
  sapato: merged([placed(caixaRedonda(0.056, 0.04, 0.11, 0.018, 2), 0, 0.022, 0.018), placed(new CylinderGeometry(0.024, 0.028, 0.03, 12), 0, 0.05, -0.008)]),
});
interface Roupa { corpo: Rgb; braco: Rgb; mao: Rgb; perna: Rgb; pe: Rgb }
const PRETO: Rgb = [0.05, 0.05, 0.07], BRANCO: Rgb = [0.95, 0.95, 0.94], MEDIDA = (y: number): number => (0.786 - QUEDA + (y - 0.786) * 1.46) * ESCALA;

/** Veste o esqueleto. `extra` põe o que é só daquele personagem. */
function personagem(id: string, nome: string, topo: number, ombro: number, pecas: () => Record<string, BufferGeometry>, roupa: (v: number) => Roupa, extra: (o: Ossos, q: Quadro, poe: Poe, r: Roupa, v: number) => void): Aparencia {
  return {
    id, nome, pecas, posar,
    medidas: { luz: MEDIDA(topo) + 0.015, topo: MEDIDA(topo) + 0.03, peito: [-0.061 * ESCALA, (0.69 - QUEDA) * ESCALA, 0.12 * ESCALA], sentado: 1.3 },
    montar(q, poe) {
      const o = ossos(q, ombro), v = q.variante ?? 0, r = roupa(v), dorme = q.status === "failed";
      poe("corpo", "fosco", o.tronco, r.corpo);
      poe("olhos", "verniz", o.olhar, PRETO);
      if (!dorme) poe("brilho", "branco", o.olhar);
      poe("aroDoCracha", "metal", o.tronco, q.cores.aro);
      poe("cracha", "cracha", o.tronco);
      poe("luzDoPeito", "luz", o.tronco, q.pose.tip.colour);
      for (const b of o.bracos) { poe("manga", "fosco", b.cima, r.braco); poe("punho", "fosco", b.fora, r.braco); poe("luva", "fosco", b.palma, r.mao); }
      for (const p of o.pernas) { poe("coxa", "fosco", p.coxa, r.perna); poe("canela", "fosco", p.canela, r.perna); poe("sapato", "fosco", p.pe, r.pe); }
      extra(o, q, poe, r, v);
    },
  };
}
const da = <T>(lista: readonly T[], v: number): T => lista[v % lista.length]!;

const PENAS: Rgb[] = [[0.98, 0.79, 0.2], [0.97, 0.94, 0.86], [0.98, 0.62, 0.42], [0.55, 0.78, 0.93], [0.62, 0.4, 0.27], [0.72, 0.86, 0.45]], LARANJA: Rgb = [0.95, 0.49, 0.13];
export const pintinho = personagem("pintinho", "Pintinho", 0.985, 0.8, () => ({
  ...comuns(0.114),
  corpo: torno([[0.001, 0.455], [0.075, 0.468], [0.112, 0.53], [0.12, 0.6], [0.108, 0.68], [0.084, 0.745], [0.05, 0.79], [0.001, 0.8]], 0.94),
  barriga: bola(0.1, 0, 0.59, 0.056, [0.84, 0.95, 0.7]),
  cabeca: merged([bola(0.079, 0, 0.872, 0, [1, 0.98, 0.96], 20), capsula(0.008, 0.028, 0, 0.966, 0), capsula(0.007, 0.022, -0.014, 0.96, 0, [0, 0, 0.6]), capsula(0.007, 0.022, 0.014, 0.96, 0, [0, 0, -0.6])]),
  olhos: merged(par((s) => bola(0.0135, s * 0.033, 0.884, 0.065, [0.85, 1.15, 0.6], 12))), brilho: merged(par((s) => bola(0.0042, s * 0.033 + 0.004, 0.891, 0.0735, [1, 1, 0.6], 6))),
  bico: merged([placed(new ConeGeometry(0.021, 0.036, 10), 0, 0.862, 0.088, [D90, 0, 0], [1.25, 1, 0.62])]),
  bochechas: merged(par((s) => bola(0.013, s * 0.052, 0.856, 0.055, [1, 0.75, 0.4], 10))),
  cachecol: merged([placed(new TorusGeometry(0.062, 0.017, 7, 20), 0, 0.782, 0, [D90, 0, 0]), placed(caixaRedonda(0.028, 0.07, 0.014, 0.006, 1), 0.03, 0.745, 0.084, [-0.3, 0, 0.12])]),
  rabo: merged([placed(new ConeGeometry(0.034, 0.07, 10), 0, 0.56, -0.118, [-2.1, 0, 0])]),
  coxa: capsula(0.013, 0.2, 0, 0.1, 0), canela: capsula(0.012, 0.2, 0, 0.09, 0),
  sapato: merged([...[-0.5, 0, 0.5].map((a) => placed(new CapsuleGeometry(0.0105, 0.05, 3, 7), Math.sin(a) * 0.036, 0.0105, 0.012 + Math.cos(a) * 0.036, [D90, 0, -a])), bola(0.015, 0, 0.02, -0.004, [1, 1, 1], 8)]),
}), (v) => { const c = da(PENAS, v); return { corpo: c, braco: misturar(c, PRETO, 0.08), mao: misturar(c, PRETO, 0.16), perna: LARANJA, pe: LARANJA }; }, ({ tronco, cabeca }, q, poe, r) => {
  poe("barriga", "fosco", tronco, misturar(r.corpo, BRANCO, 0.5));
  poe("rabo", "fosco", tronco, r.mao);
  poe("cachecol", "fosco", tronco, q.cores.papel);
  poe("cabeca", "fosco", cabeca, r.corpo);
  poe("bico", "esmalte", cabeca, LARANJA);
  poe("bochechas", "fosco", cabeca, [0.97, 0.5, 0.45]);
});

const TUNICAS: Rgb[] = [[0.3, 0.24, 0.62], [0.12, 0.42, 0.5], [0.55, 0.16, 0.29], [0.16, 0.36, 0.24], [0.2, 0.28, 0.55], [0.6, 0.36, 0.12]];
const PELES: Rgb[] = [[0.96, 0.8, 0.68], [0.56, 0.36, 0.25], [0.85, 0.63, 0.46], [0.36, 0.23, 0.17], [0.92, 0.72, 0.58]], OURO: Rgb = [0.93, 0.72, 0.25];
export const mago = personagem("mago", "Mago", 1.04, 0.76, () => ({
  ...comuns(0.082),
  corpo: torno([[0.001, 0.4], [0.142, 0.402], [0.146, 0.42], [0.112, 0.52], [0.092, 0.59], [0.1, 0.68], [0.098, 0.735], [0.06, 0.78], [0.001, 0.785]], 0.86),
  barra: placed(new TorusGeometry(0.144, 0.006, 5, 26), 0, 0.412, 0, [D90, 0, 0], [1, 0.86, 1]),
  cinto: merged([placed(new TorusGeometry(0.094, 0.0085, 6, 22), 0, 0.588, 0, [D90, 0, 0], [1, 0.86, 1]), placed(caixaRedonda(0.032, 0.026, 0.012, 0.004, 1), 0, 0.588, 0.086)]),
  punho: merged([placed(new CylinderGeometry(0.047, 0.026, 0.13, 14), 0, 0.075, 0), bola(0.026, 0, 0.012, 0, [1, 1, 1], 10)]),
  cabeca: merged([bola(0.06, 0, 0.858, 0, [1, 1.05, 0.98], 18), bola(0.013, 0, 0.852, 0.062, [1, 0.9, 1], 10), ...par((s) => bola(0.013, s * 0.058, 0.858, 0, [0.6, 1, 0.9], 8))]),
  barba: merged([bola(0.05, 0, 0.815, 0.03, [1.02, 0.95, 0.72], 14), placed(new ConeGeometry(0.04, 0.085, 12), 0, 0.762, 0.05, [Math.PI - 0.12, 0, 0], [1, 1, 0.65]), ...par((s) => capsula(0.0085, 0.024, s * 0.017, 0.838, 0.063, [0, 0, s * 1.15]))]),
  cabelo: merged([bola(0.066, 0, 0.862, -0.012, [1.04, 1.02, 0.95], 16), placed(caixaRedonda(0.118, 0.15, 0.045, 0.021, 2), 0, 0.795, -0.042), ...par((s) => capsula(0.014, 0.085, s * 0.058, 0.8, 0.012))]),
  chapeu: merged([placed(new CylinderGeometry(0.108, 0.112, 0.009, 24), 0, 0.905, -0.002, [-0.06, 0, 0]), placed(new CylinderGeometry(0.036, 0.066, 0.082, 18), 0, 0.948, -0.004, [-0.07, 0, 0]), placed(new ConeGeometry(0.0355, 0.062, 16), 0.008, 1.011, -0.015, [-0.3, 0, -0.32])]),
  faixa: placed(new CylinderGeometry(0.0625, 0.068, 0.017, 20), 0, 0.918, -0.002, [-0.07, 0, 0]),
  estrela: placed(estrela(0.017), 0, 0.945, 0.054, [-0.38, 0, 0]),
}), (v) => { const c = da(TUNICAS, v); return { corpo: c, braco: c, mao: da(PELES, v), perna: [0.25, 0.2, 0.2], pe: [0.32, 0.2, 0.13] }; }, ({ tronco, cabeca }, q, poe, r, v) => {
  poe("barra", "metal", tronco, OURO);
  poe("cinto", "metal", tronco, OURO);
  poe("cabeca", "fosco", cabeca, r.mao);
  // Uma variante sim, outra não: mago de barba, maga de cabelo comprido.
  if (v % 2) poe("cabelo", "fosco", cabeca, da(CABELOS, v)); else poe("barba", "fosco", cabeca, v % 4 ? [0.72, 0.72, 0.75] : BRANCO);
  poe("chapeu", "fosco", cabeca, r.corpo);
  poe("faixa", "fosco", cabeca, q.cores.papel);
  poe("estrela", "luz", cabeca, q.pose.tip.colour);
});

const CABELOS: Rgb[] = [[0.13, 0.09, 0.08], [0.42, 0.24, 0.13], [0.78, 0.38, 0.17], [0.87, 0.71, 0.4], [0.24, 0.16, 0.14]], MOLETONS: Rgb[] = [[0.86, 0.36, 0.3], [0.2, 0.5, 0.62], [0.93, 0.7, 0.25], [0.48, 0.4, 0.75], [0.27, 0.58, 0.42], [0.88, 0.87, 0.84]];
const touca = (): BufferGeometry => placed(new SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, 1.72), 0, 0.868, -0.005, [-0.5, 0, 0], [0.065, 0.07, 0.065]);
const CORTES = ["curto", "comprido", "coque", "cacheado"] as const;
export const gente = personagem("gente", "Gente", 0.955, 0.76, () => ({
  ...comuns(0.079),
  corpo: torno([[0.001, 0.468], [0.082, 0.472], [0.095, 0.5], [0.094, 0.6], [0.102, 0.69], [0.092, 0.745], [0.05, 0.785], [0.001, 0.79]], 0.82),
  capuz: placed(new TorusGeometry(0.052, 0.021, 7, 18), 0, 0.775, -0.012, [D90 - 0.25, 0, 0], [1.1, 1, 1]),
  bolso: placed(caixaRedonda(0.098, 0.056, 0.024, 0.011, 2), 0, 0.548, 0.07),
  cabeca: merged([bola(0.058, 0, 0.86, 0, [1, 1.12, 0.98], 18), bola(0.0085, 0, 0.85, 0.059, [1, 0.9, 1], 8), ...par((s) => bola(0.0125, s * 0.058, 0.858, -0.002, [0.55, 1, 0.85], 8))]),
  boca: placed(new TorusGeometry(0.013, 0.0021, 4, 10, Math.PI), 0, 0.837, 0.0545, [0.1, 0, Math.PI]),
  curto: merged([touca(), bola(0.026, 0.022, 0.92, 0.036, [1.4, 0.6, 0.8], 10), bola(0.022, -0.022, 0.92, 0.038, [1.2, 0.6, 0.7], 10)]),
  comprido: merged([touca(), placed(caixaRedonda(0.122, 0.13, 0.042, 0.02, 2), 0, 0.812, -0.043), ...par((s) => capsula(0.0135, 0.07, s * 0.06, 0.825, 0.002)), bola(0.026, 0.018, 0.92, 0.036, [1.6, 0.55, 0.75], 10)]),
  coque: merged([touca(), bola(0.027, 0, 0.93, -0.045, [1.1, 0.95, 1], 12), bola(0.026, 0.014, 0.914, 0.03, [1.7, 0.6, 0.8], 10), ...par((s) => capsula(0.009, 0.03, s * 0.058, 0.862, 0.016))]),
  cacheado: merged(Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, y = 0.945 - i * 0.0068, r = 0.02 + i * 0.0036; return bola(0.027, Math.sin(a) * r, y, Math.cos(a) * r * 0.8 - 0.014, [1, 1, 1], 9); })),
  oculos: merged([...par((s) => placed(new TorusGeometry(0.0185, 0.0024, 5, 16), s * 0.0255, 0.868, 0.064)), placed(caixaRedonda(0.014, 0.004, 0.004, 0.001, 1), 0, 0.87, 0.065)]),
}), (v) => ({ corpo: da(MOLETONS, v), braco: da(MOLETONS, v), mao: da(PELES, v * 3 + 1), perna: v % 2 ? [0.2, 0.25, 0.36] : [0.28, 0.28, 0.31], pe: BRANCO }), ({ tronco, cabeca }, q, poe, r, v) => {
  poe("capuz", "fosco", tronco, misturar(r.corpo, PRETO, 0.12));
  poe("bolso", "fosco", tronco, q.cores.papel);
  poe("cabeca", "fosco", cabeca, r.mao);
  poe("boca", "tinta", cabeca);
  poe(da(CORTES, v), "fosco", cabeca, da(CABELOS, v));
  if (q.papel === "reviewer" || v === 4) poe("oculos", "metal", cabeca, [0.12, 0.13, 0.16]);
});
