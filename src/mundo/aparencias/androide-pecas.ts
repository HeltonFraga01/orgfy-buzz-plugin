// As peças do androide: casco claro, junta escura e rosto de vidro com um filete de luz. Desenho próprio, sem marca de terceiros.
// Medidas em altura cheia (0,945 do chão ao topo); `androide.ts` reduz tudo pela mesma escala.
import { type BufferGeometry, CapsuleGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { merged, placed } from "../../factory/codeden-floor/floor/crew-geometry";
import { caixaRedonda as caixaCheia, tubo } from "../../factory/codeden-floor/floor/lote";

export const OSSO = { braco: 0.168, antebraco: 0.16, coxa: 0.21, canela: 0.2 } as const;
export const JUNTA = { ombro: [0.134, 0.733, -0.004], quadril: [0.056, 0.462, 0], pescoco: 0.786, tornozelo: 0.058 } as const;
export const CABECA = { y: 0.86, x: 0.0575, alto: 0.0695, z: 0.065 } as const;
const D90 = Math.PI / 2, CORTE = 1.13;

/** Voltas de uma peça redonda. Um boneco tem uns 40 pixels de altura e entra três vezes em cada quadro: triângulo a mais só pesa. */
const voltas = (n: number, minimo = 8): number => Math.max(minimo, Math.round(n * 0.55));
const caixaRedonda = (w: number, h: number, d: number, r: number, seg: number): BufferGeometry => caixaCheia(w, h, d, r, Math.max(w, h, d) < 0.075 ? 1 : Math.min(seg, 2));
const torno = (perfil: [number, number][]): BufferGeometry => new LatheGeometry(perfil.map(([r, y]) => new Vector2(r, y)), 13);
const cil = (r: number, h: number, seg = 18, r2 = r): BufferGeometry => new CylinderGeometry(r2, r, h, voltas(seg));
const aro = (r: number, t: number, seg = 26, arco = Math.PI * 2): BufferGeometry => new TorusGeometry(r, t, 5, voltas(seg, 12), arco);
const bola = (r: number, x: number, y: number, z: number, e: [number, number, number] = [1, 1, 1]): BufferGeometry => placed(new SphereGeometry(r, 11, 7), x, y, z, undefined, e);

/** Placa de contorno convexo; a borda macia cresce para fora, e é o que dá cara de carroceria ao peito. */
function placa(pontos: [number, number][], raio: number, fundo: number, borda: number): BufferGeometry {
  const s = new Shape(), n = pontos.length;
  for (let i = 0; i < n; i++) {
    const p = new Vector2(...pontos[i]!), a = new Vector2(...pontos[(i + n - 1) % n]!).sub(p).normalize().multiplyScalar(raio).add(p), b = new Vector2(...pontos[(i + 1) % n]!).sub(p).normalize().multiplyScalar(raio).add(p);
    if (i) s.lineTo(a.x, a.y); else s.moveTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  s.closePath();
  return new ExtrudeGeometry(s, { depth: fundo, bevelEnabled: true, bevelSize: borda, bevelThickness: borda, bevelSegments: 3, curveSegments: 4 }).translate(0, 0, -fundo / 2);
}
/** Calota da cabeça voltada para a frente; `k` afasta a casca, `corte` é a abertura. */
const calota = (k: number, corte: number): BufferGeometry => new SphereGeometry(1, 24, 9, 0, Math.PI * 2, 0, corte).rotateX(D90).scale(CABECA.x * k, CABECA.alto * k, CABECA.z * k).translate(0, CABECA.y, 0);
const nosDois = (f: (s: number) => BufferGeometry[]): BufferGeometry[] => [-1, 1].flatMap(f);

export function pecasDoAndroide() {
  const anelDoRosto = placed(aro(1, 0.03, 44), 0, 0, 0).scale(CABECA.x * Math.sin(CORTE) * 1.045, CABECA.alto * Math.sin(CORTE) * 1.045, CABECA.z * 0.9).translate(0, CABECA.y, CABECA.z * Math.cos(CORTE) * 1.03);
  return {
    // Tronco: a carroceria do peito, a chapa das costas e o miolo escuro que aparece nas frestas.
    peito: merged([
      placed(placa([[-0.081, 0.054], [0.081, 0.054], [0.09, 0.028], [0.064, -0.053], [-0.064, -0.053], [-0.09, 0.028]], 0.014, 0.052, 0.022), 0, 0.68, 0.014),
      placed(placa([[-0.071, 0.051], [0.071, 0.051], [0.079, 0.024], [0.048, -0.048], [-0.048, -0.048], [-0.079, 0.024]], 0.013, 0.03, 0.019), 0, 0.68, -0.032),
    ]),
    miolo: merged([
      placed(caixaRedonda(0.2, 0.14, 0.086, 0.035, 4), 0, 0.684, -0.006), placed(caixaRedonda(0.158, 0.056, 0.094, 0.024, 4), 0, 0.592, 0.002),
      placed(cil(0.034, 0.08, 20), 0, 0.54, 0), ...[0.524, 0.54, 0.556].map((y) => placed(aro(0.036, 0.0052, 22), 0, y, 0, [D90, 0, 0])),
      // Bacia com os dois motores do quadril.
      placed(caixaRedonda(0.112, 0.05, 0.08, 0.02, 3), 0, 0.493, 0), ...nosDois((s) => [placed(cil(0.034, 0.05, 22), s * 0.066, 0.476, 0, [0, 0, D90]), placed(cil(0.022, 0.012, 18), s * 0.096, 0.476, 0, [0, 0, D90])]),
      // Pescoço e ombros.
      placed(cil(0.036, 0.05, 20, 0.027), 0, 0.782, -0.004), placed(caixaRedonda(0.13, 0.026, 0.06, 0.012, 3), 0, 0.757, -0.006), ...nosDois((s) => [bola(0.034, s * 0.127, 0.733, -0.004)]),
    ]),
    faixaDoPapel: merged([placed(caixaRedonda(0.05, 0.0065, 0.006, 0.0028, 1), 0.047, 0.722, 0.0655)]),
    luzDoPeito: merged([placed(caixaRedonda(0.07, 0.0055, 0.006, 0.0026, 1), 0, 0.59, 0.05), placed(caixaRedonda(0.0075, 0.088, 0.006, 0.003, 1), 0, 0.69, -0.0685)]),
    cracha: placed(new CircleGeometry(0.0165, 24), -0.052, 0.717, 0.0668),
    aroDoCracha: placed(aro(0.0172, 0.0022, 26), -0.052, 0.717, 0.0662),
    // Cabeça: casco atrás, vidro na frente e o filete de luz na divisa.
    casco: merged([new SphereGeometry(1, 24, 14).scale(CABECA.x, CABECA.alto, CABECA.z).translate(0, CABECA.y, 0), ...nosDois((s) => [placed(cil(0.017, 0.012, 20), s * 0.0545, CABECA.y - 0.004, -0.008, [0, 0, D90])])]),
    rosto: calota(1.045, CORTE),
    anelDoRosto,
    /** Olhar: um traço de luz dentro do vidro. */
    olhar: placed(new CapsuleGeometry(0.0042, 0.03, 4, 10), 0, CABECA.y + 0.012, CABECA.z * 1.036, [0, 0, D90]),
    nuca: merged([placed(caixaRedonda(0.045, 0.034, 0.02, 0.009, 3), 0, 0.806, -0.036)]),
    // Braço: ombreira e casco; a junta escura fica à mostra no cotovelo.
    braco: merged([placed(torno([[0.001, -0.03], [0.022, -0.027], [0.037, -0.012], [0.0415, 0.012], [0.0385, 0.05], [0.033, 0.09], [0.0285, 0.128], [0.0245, 0.136], [0.001, 0.136]]), 0, 0, 0, undefined, [1, 1, 1.08])]),
    bracoMiolo: merged([placed(cil(0.0205, 0.05, 16), 0, 0.146, 0), bola(0.0262, 0, OSSO.braco, 0), placed(cil(0.0185, 0.058, 18), 0, OSSO.braco, 0, [0, 0, D90])]),
    bracadeira: placed(torno([[0.0365, 0.066], [0.0374, 0.067], [0.0362, 0.077], [0.0352, 0.077]]), 0, 0, 0, undefined, [1, 1, 1.08]),
    antebraco: merged([placed(torno([[0.001, 0.02], [0.021, 0.022], [0.0275, 0.034], [0.029, 0.058], [0.0255, 0.1], [0.0205, 0.134], [0.017, 0.138], [0.001, 0.138]]), 0, 0, 0, undefined, [0.92, 1, 1.1])]),
    antebracoMiolo: merged([placed(cil(0.0145, 0.036, 14), 0, 0.148, 0), placed(caixaRedonda(0.02, 0.062, 0.014, 0.006, 2), 0, 0.078, 0.0265), placed(aro(0.0165, 0.0032, 18), 0, 0.15, 0, [D90, 0, 0])]),
    // Mão com palma, quatro dedos em duas falanges e polegar. +Y é o rumo do braço, +Z as costas da mão.
    mao: merged([
      placed(caixaRedonda(0.037, 0.036, 0.0175, 0.007, 2), 0, 0.021, 0),
      ...[-0.0138, -0.0046, 0.0046, 0.0138].flatMap((x, i) => { const l = [0.015, 0.0185, 0.0175, 0.013][i]!; return [placed(new CapsuleGeometry(0.0041, l, 2, 5), x, 0.047 + l * 0.2, -0.001, [-0.18, 0, 0]), placed(new CapsuleGeometry(0.0037, l * 0.72, 2, 5), x, 0.063 + l * 0.72, -0.0072, [-0.52, 0, 0])]; }),
    ]),
    polegar: merged([placed(new CapsuleGeometry(0.0046, 0.017, 3, 7), 0.0225, 0.026, -0.006, [-0.3, 0, -0.62])]),
    // Perna: cascos com a frente mais cheia, joelho e tornozelo escuros.
    coxa: placed(torno([[0.001, 0.018], [0.031, 0.02], [0.0415, 0.036], [0.044, 0.062], [0.0405, 0.112], [0.0345, 0.156], [0.0285, 0.178], [0.001, 0.178]]), 0, 0, 0.002, undefined, [0.94, 1, 1.12]),
    coxaMiolo: merged([bola(0.032, 0, 0.004, 0), placed(cil(0.024, 0.04, 16), 0, 0.186, 0), bola(0.0275, 0, OSSO.coxa, 0), placed(cil(0.02, 0.06, 18), 0, OSSO.coxa, 0, [0, 0, D90])]),
    joelheira: placed(new SphereGeometry(0.0315, 12, 5, 0, Math.PI * 2, 0, 1.05), 0, OSSO.coxa - 0.002, 0.0035, [D90, 0, 0], [0.86, 1, 1.05]),
    canela: placed(torno([[0.001, 0.03], [0.022, 0.031], [0.031, 0.045], [0.0355, 0.072], [0.031, 0.112], [0.0235, 0.156], [0.0195, 0.172], [0.001, 0.172]]), 0, 0, -0.002, undefined, [0.92, 1, 1.14]),
    canelaMiolo: merged([placed(cil(0.0165, 0.04, 14), 0, 0.182, 0), bola(0.019, 0, OSSO.canela, 0), placed(caixaRedonda(0.024, 0.07, 0.018, 0.007, 2), 0, 0.088, -0.036)]),
    pe: merged([placed(caixaRedonda(0.056, 0.038, 0.118, 0.018, 4), 0, 0.027, 0.02), placed(caixaRedonda(0.06, 0.012, 0.13, 0.0055, 2), 0, 0.006, 0.02), placed(cil(0.022, 0.03, 16, 0.018), 0, 0.05, -0.008)]),
    // Função: equipamento de trabalho, sempre no lugar. A cor vem do papel.
    fone: merged([placed(aro(0.0625, 0.0052, 26, Math.PI), 0, 0, 0).scale(1, 1.24, 1).translate(0, CABECA.y - 0.002, -0.006), ...nosDois((s) => [placed(cil(0.0235, 0.017, 24), s * 0.0645, CABECA.y - 0.006, -0.006, [0, 0, D90])])]),
    haste: merged([placed(tubo([[-0.07, CABECA.y - 0.018, 0.004], [-0.066, CABECA.y - 0.046, 0.044], [-0.034, CABECA.y - 0.056, 0.082]], 0.0034, 12), 0, 0, 0), bola(0.0098, -0.03, CABECA.y - 0.056, 0.084, [1.35, 0.9, 0.9])]),
    ocular: merged([placed(cil(0.0195, 0.02, 24), 0.0265, CABECA.y + 0.012, 0.064, [D90, 0, 0]), placed(aro(0.0195, 0.0042, 24), 0.0265, CABECA.y + 0.012, 0.075), placed(caixaRedonda(0.034, 0.008, 0.009, 0.003, 1), 0.05, CABECA.y + 0.012, 0.036, [0, 0.95, 0])]),
    lenteDaOcular: placed(new CircleGeometry(0.0165, 22), 0.0265, CABECA.y + 0.012, 0.0762),
    cinto: merged([placed(caixaRedonda(0.126, 0.02, 0.094, 0.009, 2), 0, 0.51, 0), ...[-0.043, 0.004, 0.042].map((x, i) => placed(caixaRedonda(0.03, 0.034, 0.02, 0.006, 2), x, 0.497, 0.052 - i * 0.001)), placed(cil(0.0052, 0.052, 8), 0.05, 0.528, 0.05, [0.12, 0, -0.12])]),
    bobina: merged([placed(caixaRedonda(0.084, 0.09, 0.034, 0.012, 3), 0, 0.69, -0.086), ...[-0.012, 0, 0.012].map((z) => placed(aro(0.031, 0.006, 24), 0, 0.69, -0.112 + z * 0.8))]),
    antena: merged([placed(cil(0.0032, 0.085, 8), 0.0625, CABECA.y + 0.05, -0.01), bola(0.0075, 0.0625, CABECA.y + 0.094, -0.01), placed(cil(0.0165, 0.014, 20), 0.0625, CABECA.y - 0.002, -0.01, [0, 0, D90])]),
    // Painel do pulso: moldura e três linhas de dado, só de luz.
    painel: merged([new PlaneGeometry(0.12, 0.074)]),
    linhas: merged([[0.02, 0.07], [0.004, 0.086], [-0.012, 0.05]].map(([y, w]) => placed(new PlaneGeometry(w!, 0.005), (w! - 0.092) / 2, y!, 0.001))),
  };
}
