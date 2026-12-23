// O catálogo de prédios da cidade. Cada empresa tem uma silhueta própria: reconhecer de longe vale mais do que ler o nome.
// Regras: fachada clara e neutra, telhado com vida, uma cor só no letreiro. Janela acesa é agente trabalhando.
import { type BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, InstancedMesh, type Group, Matrix4, Mesh, MeshStandardMaterial, Path, PlaneGeometry, Quaternion, Shape, SphereGeometry, Vector3 } from "three";
import type { Rgb } from "../oklch";
import { srgbToHex } from "../oklch";
import { type Kit, canvasOf } from "./kit";
import { Lote, caixaRedonda, chapa, extrudar } from "./lote";
import type { FloorPalette } from "./palette";
import type { Tintas } from "./transporte";

export const ARQUITETURAS = ["campus", "anel", "terracos", "onda", "cubos", "cupula", "galpao", "torre"] as const;
export type Arquitetura = (typeof ARQUITETURAS)[number];
export type Obra = "pronta" | "construindo" | "parada";
/** Lado do terreno que todo prédio respeita. */
export const LOTE = { w: 5.2, d: 4.2 } as const;

interface Janela { m: Matrix4 }
/** O que um prédio pode usar: peças, janelas, árvores e painéis. Quem escreve um prédio novo só mexe com isto. */
export class Canteiro {
  readonly janelas: Janela[] = [];
  constructor(readonly l: Lote, readonly t: Tintas, readonly casca: MeshStandardMaterial, readonly detalhe: MeshStandardMaterial, readonly verde: MeshStandardMaterial[], readonly solar: MeshStandardMaterial, readonly piso: MeshStandardMaterial) {}
  private readonly X = new Vector3(1, 1, 1);
  /** Uma janela de `w` por `h`, com a face virada para o ângulo `giro` (0 olha para +z). */
  janela(x: number, y: number, z: number, giro: number, w = 0.3, h = 0.3): this {
    this.janelas.push({ m: new Matrix4().multiplyMatrices(this.l.onde, new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), giro), this.X.clone().set(w, h, 1))) });
    return this;
  }
  /** Volume com andares: laje aparente e uma faixa de janelas por andar, nas duas faces que a câmera vê. */
  volume(w: number, h: number, d: number, x: number, y: number, z: number, andares: number, passo = 0.42): this {
    this.l.caixa(this.casca, w, h, d, x, y, z, 0.05);
    const pe = h / andares, alto = Math.min(0.34, pe * 0.56);
    for (let a = 0; a < andares; a++) {
      const jy = y + pe * (a + 0.52), nx = Math.max(1, Math.floor((w - 0.22) / passo)), nz = Math.max(1, Math.floor((d - 0.22) / passo));
      for (let i = 0; i < nx; i++) this.janela(x + (i - (nx - 1) / 2) * passo, jy, z + d / 2 + 0.004, 0, passo * 0.76, alto);
      for (let i = 0; i < nz; i++) this.janela(x + w / 2 + 0.004, jy, z + (i - (nz - 1) / 2) * passo, Math.PI / 2, passo * 0.76, alto);
      if (a) this.l.caixa(this.detalhe, w + 0.05, 0.035, d + 0.05, x, y + pe * a - 0.018, z, 0.012);
    }
    return this;
  }
  /** Platibanda com o piso da cobertura rebaixado. */
  cobertura(w: number, d: number, x: number, y: number, z: number): this {
    const s = chapa(w + 0.08, d + 0.08, 0.06) as Shape;
    s.holes.push(chapa(w - 0.14, d - 0.14, 0.04));
    this.l.poe(this.casca, extrudar(s, 0.13, 0.012, 4).rotateX(-Math.PI / 2), x, y + 0.05, z);
    this.l.caixa(this.piso, w - 0.1, 0.02, d - 0.1, x, y - 0.004, z, 0.004);
    return this;
  }
  paineis(nx: number, nz: number, x: number, y: number, z: number): this {
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) this.l.poe(this.solar, caixaRedonda(0.38, 0.018, 0.24, 0.005, 1).rotateX(0.24), x + (i - (nx - 1) / 2) * 0.42, y + 0.07, z + (k - (nz - 1) / 2) * 0.34);
    return this;
  }
  arvore(x: number, y: number, z: number, k = 1): this {
    const f = this.verde[Math.abs(Math.round(x * 7 + z * 11)) % this.verde.length]!;
    this.l.cil(this.detalhe, 0.028 * k, 0.16 * k, x, y, z, "y", 0.02 * k, 8);
    this.l.poe(f, new IcosahedronGeometry(0.17 * k, 2), x, y + 0.27 * k, z).poe(f, new IcosahedronGeometry(0.12 * k, 2), x + 0.1 * k, y + 0.2 * k, z + 0.06 * k);
    return this;
  }
  maquinas(x: number, y: number, z: number): this {
    this.l.caixa(this.t.branco, 0.42, 0.2, 0.34, x, y, z, 0.025).caixa(this.t.grafite, 0.3, 0.02, 0.22, x, y + 0.2, z, 0.006).cil(this.t.aco, 0.07, 0.16, x + 0.36, y, z, "y", 0.07, 16);
    return this;
  }
}

/** Onde o letreiro fica em pé: base, largura e altura das letras. */
export interface Base { x: number; y: number; z: number; w: number; alto: number; topo: number }
type Projeto = (c: Canteiro, andares: number) => Base;

const PROJETOS: Record<Arquitetura, Projeto> = {
  // Pavilhões baixos em volta de um pátio, com a cobertura cheia de painéis.
  campus(c) {
    c.volume(2.3, 0.92, 1.5, -1.3, 0, -1.1, 2).cobertura(2.3, 1.5, -1.3, 0.92, -1.1).paineis(4, 3, -1.4, 0.94, -1.1);
    c.volume(1.6, 0.92, 2.5, 1.35, 0, -0.55, 2).cobertura(1.6, 2.5, 1.35, 0.92, -0.55).paineis(2, 5, 1.3, 0.94, -0.75).maquinas(1.2, 0.94, 0.42);
    c.volume(1.5, 0.5, 1.15, -1.55, 0, 0.75, 1).cobertura(1.5, 1.15, -1.55, 0.5, 0.75).arvore(-1.8, 0.51, 0.7, 0.7).arvore(-1.35, 0.51, 0.85, 0.6);
    c.l.caixa(c.piso, 1.4, 0.03, 1.5, 0, 0, 0.6, 0.02);
    for (const [x, z] of [[-0.35, 0.3], [0.2, 0.75], [-0.3, 1.15]] as const) c.arvore(x, 0, z, 0.95);
    return { x: -0.1, y: 0.02, z: 1.72, w: 3.4, alto: 0.62, topo: 1.1 };
  },
  // Anel de vidro com jardim no meio.
  anel(c) {
    for (const [y, r1, r0, h] of [[0, 1.86, 1.2, 0.46], [0.46, 1.98, 1.1, 0.07], [0.53, 1.8, 1.26, 0.4], [0.93, 1.94, 1.12, 0.09]] as const) {
      const s = new Shape(), v = new Path();
      s.absarc(0, 0, r1, 0, Math.PI * 2, false); v.absarc(0, 0, r0, 0, Math.PI * 2, true); s.holes.push(v);
      c.l.poe(h < 0.1 ? c.casca : c.detalhe, new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 56 }).rotateX(-Math.PI / 2), 0, y, 0);
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, s = Math.sin(a), k = Math.cos(a);
      if (s + k > -0.35) for (const y of [0.24, 0.73]) c.janela(s * (y < 0.4 ? 1.865 : 1.805), y, k * (y < 0.4 ? 1.865 : 1.805), a, 0.25, 0.27);
      if (i % 2 === 0) c.l.poe(c.solar, caixaRedonda(0.3, 0.016, 0.3, 0.005, 1).rotateY(a), s * 1.53, 1.04, k * 1.53);
    }
    for (const [x, z, k] of [[0, 0, 1.5], [0.5, 0.3, 1], [-0.5, 0.25, 1.1], [0.2, -0.55, 1.15], [-0.35, -0.45, 0.95]] as const) c.arvore(x, 0, z, k);
    return { x: 0, y: 0.02, z: 2.12, w: 3.2, alto: 0.56, topo: 1.15 };
  },
  // Lajes deslocadas, cada uma com um jardim na sobra.
  terracos(c, n) {
    const andares = Math.max(3, Math.min(6, n + 1));
    let y = 0;
    for (let a = 0; a < andares; a++) {
      const w = 3.5 - a * 0.34, d = 2.5 - a * 0.22, x = (a % 2 ? 0.26 : -0.2) - 0.1, z = -0.35 - (a % 2) * 0.12;
      c.volume(w, 0.5, d, x, y, z, 1).cobertura(w, d, x, y + 0.5, z);
      const lado = a % 2 ? -1 : 1;
      if (a < andares - 1) for (let k = 0; k < 3; k++) c.arvore(x + lado * (w / 2 - 0.16), y + 0.51, z - d / 2 + 0.5 + k * 0.62, 0.55);
      y += 0.56;
    }
    c.paineis(3, 2, 0.05, y - 0.04, -0.6);
    return { x: 0, y: 0.02, z: 1.6, w: 3.3, alto: 0.58, topo: y + 0.1 };
  },
  // Fita curva que sobe numa ponta.
  onda(c, n) {
    const faixa = (r: number, esp: number, de: number, ate: number) => { const s = new Shape(); s.absarc(0, 0, r + esp, de, ate, false); s.absarc(0, 0, r, ate, de, true); s.closePath(); return s; };
    const lajes = Math.max(3, Math.min(5, n)), R = 1.7;
    for (let a = 0; a < lajes; a++) {
      const de = -2.85 + a * 0.26, ate = -0.25 - a * 0.1, y = a * 0.42;
      const corpo = new ExtrudeGeometry(faixa(R, 1.0, de, ate), { depth: 0.34, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2);
      const aba = new ExtrudeGeometry(faixa(R - 0.07, 1.16, de - 0.03, ate + 0.03), { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 40 }).rotateX(-Math.PI / 2);
      c.l.poe(c.detalhe, corpo, 0, y, -2.35).poe(c.casca, aba, 0, y + 0.35, -2.35);
      const passos = 15;
      for (let i = 0; i < passos; i++) { const t = de + ((ate - de) * (i + 0.5)) / passos, x = Math.cos(t), z = -Math.sin(t); if (x + z > -0.2) c.janela(x * (R + 1.005), y + 0.18, -2.35 + z * (R + 1.005), Math.atan2(x, z), 0.27, 0.25); }
    }
    const y = lajes * 0.42;
    for (let i = 0; i < 5; i++) { const t = -2.1 + i * 0.28; c.arvore(Math.cos(t) * 2.2, y, -2.35 - Math.sin(t) * 2.2, 0.6); }
    return { x: 0, y: 0.02, z: 1.6, w: 3.3, alto: 0.58, topo: y + 0.15 };
  },
  // Cubos empilhados fora de prumo.
  cubos(c, n) {
    const pilha: [number, number, number, number, number, number][] = [[1.7, 1.05, 1.6, -1.05, 0, -0.5], [1.5, 1.05, 1.5, 0.85, 0, -0.8], [1.2, 0.95, 1.2, 0.95, 0, 0.75], [1.6, 1, 1.5, -0.35, 1.07, -0.65], [1.25, 1, 1.25, 1.1, 1.07, -0.6], [1.3, 0.95, 1.2, 0.35, 2.09, -0.75]];
    const usa = pilha.slice(0, Math.max(4, Math.min(6, n + 2)));
    for (const [w, h, d, x, y, z] of usa) c.volume(w, h, d, x, y, z, 2).cobertura(w, d, x, y + h, z);
    c.arvore(-1.45, 1.06, -0.1, 0.7).arvore(-1.1, 1.06, 0.05, 0.55).paineis(2, 2, 0.95, 0.97, 0.75);
    const topo = Math.max(...usa.map(([, h, , , y]) => y + h));
    c.maquinas(0.2, topo, -0.85);
    return { x: -0.2, y: 0.02, z: 1.66, w: 3.2, alto: 0.6, topo: topo + 0.25 };
  },
  // Base quadrada com uma cúpula de vidro.
  cupula(c) {
    c.volume(3.3, 0.84, 2.6, 0, 0, -0.4, 2).cobertura(3.3, 2.6, 0, 0.84, -0.4);
    c.l.poe(c.casca, new CylinderGeometry(1.02, 1.06, 0.2, 48), 0, 0.96, -0.4).poe(c.t.vidro, new SphereGeometry(0.98, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.05, -0.4);
    for (let i = 0; i < 8; i++) c.l.poe(c.detalhe, new ExtrudeGeometry(arcoFino(0.98), { depth: 0.022, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -0.011).rotateY((i * Math.PI) / 8), 0, 1.05, -0.4);
    for (const [x, z, k] of [[0, -0.4, 1.7], [0.4, -0.1, 1.1], [-0.4, -0.2, 1.2], [0.1, -0.85, 1]] as const) c.arvore(x, 1.04, z, k);
    for (const x of [-1.38, 1.38]) c.paineis(1, 5, x, 0.86, -0.45);
    return { x: 0, y: 0.02, z: 1.52, w: 3.2, alto: 0.58, topo: 2.15 };
  },
  // Fábrica de telhado em dentes de serra.
  galpao(c) {
    c.volume(3.7, 0.95, 2.5, -0.15, 0, -0.45, 1, 0.5);
    for (let i = 0; i < 5; i++) {
      const s = new Shape(); s.moveTo(-0.37, 0); s.lineTo(0.37, 0); s.lineTo(0.37, 0.09); s.lineTo(-0.3, 0.47); s.lineTo(-0.37, 0.47); s.closePath();
      c.l.poe(c.casca, extrudar(s, 2.5, 0.015, 2), -1.63 + i * 0.74, 0.95, -0.45);
      c.l.poe(c.solar, caixaRedonda(0.52, 0.016, 2.1, 0.005, 1).rotateZ(-0.515), -1.59 + i * 0.74, 1.25, -0.45);
    }
    c.l.cil(c.casca, 0.17, 2.1, 1.95, 0, -1.2, "y", 0.13, 24).cil(c.t.acento, 0.15, 0.16, 1.95, 1.72, -1.2, "y", 0.14, 24);
    for (let i = 0; i < 3; i++) c.l.caixa(c.t.grafite, 0.62, 0.55, 0.03, -1.35 + i * 0.95, 0, 0.82, 0.012);
    return { x: -0.1, y: 0.02, z: 1.62, w: 3.3, alto: 0.58, topo: 1.6 };
  },
  // A sede da holding: três fatias de alturas diferentes.
  torre(c, n) {
    const h = 4.6 + Math.min(2, n * 0.18);
    c.volume(3.6, 0.6, 2.9, 0, 0, -0.3, 1).cobertura(3.6, 2.9, 0, 0.6, -0.3);
    for (const [w, k, d, x, z] of [[0.95, 0.82, 1.7, -0.92, -0.4], [1.05, 1, 1.95, 0.06, -0.4], [0.85, 0.68, 1.6, 0.98, -0.4]] as const) { c.volume(w, h * k, d, x, 0.6, z, Math.round((h * k) / 0.5)).cobertura(w, d, x, 0.6 + h * k, z); }
    c.maquinas(-0.95, 0.6 + h * 0.82, -0.6).arvore(1.0, 0.6 + h * 0.68, -0.1, 0.7).arvore(0.9, 0.6 + h * 0.68, -0.6, 0.6);
    c.l.cil(c.t.aco, 0.024, 1.1, 0.06, 0.6 + h, -0.5, "y", 0.01, 10).cil(c.t.acento, 0.05, 0.08, 0.06, 1.7 + h, -0.5);
    for (const x of [-1.5, 1.5]) for (const z of [0.75, 0.2]) c.arvore(x, 0.61, z, 0.7);
    return { x: 0, y: 0.02, z: 1.66, w: 3.6, alto: 0.7, topo: 1.9 + h };
  },
};

function arcoFino(r: number): Shape { const s = new Shape(); s.absarc(0, 0, r + 0.012, 0, Math.PI, false); s.absarc(0, 0, r - 0.012, Math.PI, 0, true); s.closePath(); return s; }

/** Terreno em obras: guindaste, estrutura e tapume. Empresa parada tem a obra coberta, sem guindaste. */
function canteiroDeObras(c: Canteiro, obra: Obra): Base {
  const andando = obra === "construindo", andares = andando ? 3 : 2;
  for (let a = 0; a <= andares; a++) {
    if (a) c.l.caixa(c.casca, 2.9, 0.09, 2.1, -0.3, a * 0.62 - 0.05, -0.4, 0.015);
    if (a < andares) for (const x of [-1.62, -0.3, 1.02]) for (const z of [-1.3, -0.4, 0.5]) c.l.caixa(c.detalhe, 0.1, 0.6, 0.1, x, a * 0.62, z, 0.012);
  }
  if (!andando) c.l.caixa(c.piso, 2.98, 0.02, 2.18, -0.3, andares * 0.62 + 0.05, -0.4, 0.006);
  for (let i = 0; i < 10; i++) c.l.caixa(i % 2 ? c.t.branco : c.t.acento, 0.42, 0.34, 0.03, -1.98 + i * 0.44, 0, 1.12, 0.008);
  for (let i = 0; i < 6; i++) c.l.caixa(i % 2 ? c.t.branco : c.t.acento, 0.03, 0.34, 0.42, 2.18, 0, 0.88 - i * 0.44, 0.008);
  if (andando) {
    const gx = 1.6, gz = -1.2, H = 3.5;
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) c.l.caixa(c.t.acento, 0.03, H, 0.03, gx + a * 0.11, 0, gz + b * 0.11, 0.006);
    for (let i = 0; i < 12; i++) c.l.poe(c.t.acento, caixaRedonda(0.3, 0.018, 0.018, 0.004, 1).rotateZ(i % 2 ? 0.75 : -0.75), gx, 0.2 + i * 0.28, gz + 0.11).poe(c.t.acento, caixaRedonda(0.018, 0.018, 0.3, 0.004, 1).rotateX(i % 2 ? 0.75 : -0.75), gx + 0.11, 0.2 + i * 0.28, gz);
    c.l.caixa(c.t.grafite, 0.32, 0.26, 0.3, gx, H, gz, 0.03).caixa(c.t.acento, 3.1, 0.07, 0.07, gx - 1.0, H + 0.3, gz, 0.01).caixa(c.t.grafite, 0.36, 0.26, 0.2, gx + 0.68, H + 0.1, gz, 0.02).caixa(c.t.aco, 0.012, 1.1, 0.012, gx - 1.9, H - 0.8, gz, 0.002).caixa(c.casca, 0.44, 0.06, 0.24, gx - 1.9, H - 0.86, gz, 0.01);
  }
  return { x: -0.1, y: 0.02, z: 1.66, w: 3.2, alto: 0.52, topo: andando ? 4 : 1.7 };
}

/** Letras em pé com espessura: camadas do mesmo desenho, com a da frente mais clara. */
export function letras(texto: string, cor: Rgb, w: number, alto: number, kit: Kit, brilho: number): Mesh[] {
  const escuro: Rgb = [cor[0] * 0.55, cor[1] * 0.55, cor[2] * 0.55], fonte = '900 200px -apple-system, "Helvetica Neue", Arial, sans-serif', regua = canvasOf(8, 8).getContext("2d");
  if (regua) regua.font = fonte;
  const c = canvasOf(Math.ceil((regua?.measureText(texto).width ?? 900) + 40), 256), x = c.getContext("2d"), prop = c.width / 256;
  if (x) { x.font = fonte; x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.fillText(texto, c.width / 2, 200); }
  const mapa = kit.canvasTexture(c), larg = Math.min(w, alto * prop), h = larg / prop, g = kit.own(new PlaneGeometry(larg, h).translate(0, h * 0.28, 0)), malhas: Mesh[] = [], n = 9;
  for (let i = 0; i < n; i++) {
    const frente = i === n - 1, tom = frente ? cor : escuro;
    const m = new Mesh(g, kit.own(new MeshStandardMaterial({ color: new Color(srgbToHex(tom)), alphaMap: mapa, map: null, alphaTest: 0.42, alphaToCoverage: true, roughness: 0.4, emissive: new Color(srgbToHex(tom)), emissiveIntensity: frente ? brilho : brilho * 0.3, side: 2 })));
    m.position.z = (i - n + 1) * 0.026;
    m.castShadow = frente;
    malhas.push(m);
  }
  return malhas;
}

const ORDEM = (n: number): number[] => Array.from({ length: n }, (_, i) => i).sort((a, b) => ((a * 7919) % 1009) - ((b * 7919) % 1009) || a - b);

export interface Encomenda { arquitetura: Arquitetura; obra: Obra; andares: number; nome: string; cor: Rgb; acesas: (janelas: number) => number; x: number; z: number }

/** Levanta o prédio no terreno e devolve a altura dele. */
export function levantar(e: Encomenda, p: FloorPalette, kit: Kit, t: Tintas, g: Group, tom: Rgb): number {
  const l = new Lote().em(e.x, e.z), m = p.mundo, c = new Canteiro(l, t, kit.matte(tom, { roughness: 0.62 }), kit.matte([tom[0] * 0.72, tom[1] * 0.74, tom[2] * 0.78], { roughness: 0.6 }), m.folhas.slice(0, 3).map((f) => kit.matte(f, { roughness: 0.95 })), kit.matte([0.13, 0.2, 0.36], { roughness: 0.22, metalness: 0.35 }), kit.matte([0.62, 0.64, 0.66], { roughness: 0.9 }));
  const base = e.obra === "pronta" ? PROJETOS[e.arquitetura](c, e.andares) : canteiroDeObras(c, e.obra);
  l.fechar(g, kit);
  const total = c.janelas.length, ligadas = new Set(ORDEM(total).slice(0, e.acesas(total))), plano = kit.own(new PlaneGeometry(1, 1));
  const apagada = kit.matte([0.2, 0.29, 0.38], { roughness: 0.12, metalness: 0.35 }), acesa = kit.own(new MeshStandardMaterial({ color: 0xffd694, emissive: 0xffc56e, emissiveIntensity: Math.max(0.5, 1.25 * p.brilho), roughness: 0.4 }));
  for (const [mat, usa] of [[apagada, (i: number) => !ligadas.has(i)], [acesa, (i: number) => ligadas.has(i)]] as const) {
    const lista = c.janelas.filter((_, i) => usa(i));
    if (!lista.length) continue;
    const q = kit.own(new InstancedMesh(plano as BufferGeometry, mat, lista.length));
    lista.forEach(({ m: onde }, i) => q.setMatrixAt(i, onde));
    q.computeBoundingSphere();
    g.add(q);
  }
  const linha = letras(e.nome, e.cor, LOTE.w - 0.5, base.alto * 1.75, kit, Math.max(0.12, 0.55 * p.brilho));
  for (const s of linha) { s.position.x += e.x + base.x; s.position.y += base.y; s.position.z += e.z + base.z; g.add(s); }
  return base.topo;
}
