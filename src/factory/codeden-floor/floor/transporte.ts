// Transportadores e túneis do CI: longarina, pés com sapata, rolo de ponta, motor, sensor e a lona que corre.
import { type CanvasTexture, Group, type Material, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, Shape } from "three";
import { ALTURA_ESTEIRA, PALETEIRO, maquinas, xDaEstante, zona } from "../scene/esteira";
import { FUNDO_ESPERA, POR_ESTANTE, colunasDe } from "../scene/vagas";
import { FRENTE, type WorkshopLayout, faixaDaEsteira } from "../scene/layout";
import { type Kit, canvasOf } from "./kit";
import { Lote, chapa, extrudar } from "./lote";
import type { FloorPalette } from "./palette";
import { srgbToHex } from "../oklch";

const A = ALTURA_ESTEIRA;
/** Boca do túnel do CI, em coordenadas da máquina: o anel de luz de `caixas.ts` usa a mesma medida. */
export const TUNEL = { w: 1.32, h: 0.98, boca: 0.86, bocaH: 0.6, y: 0.62, fundo: 0.74 } as const;

/** Lona com a seta do sentido da linha: um passo da textura vale `PASSO` na cena. */
const PASSO = 1.1;
function lona(p: FloorPalette): HTMLCanvasElement {
  const c = canvasOf(256, 96), x = c.getContext("2d");
  if (!x) return c;
  x.fillStyle = "#26282d";
  x.fillRect(0, 0, 256, 96);
  for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? "#2d3036" : "#23252a"; x.fillRect(i * 8, 0, 4, 96); }
  x.strokeStyle = srgbToHex(p.lane);
  x.globalAlpha = 0.85;
  x.lineWidth = 7;
  x.lineJoin = x.lineCap = "round";
  x.beginPath(); x.moveTo(116, 28); x.lineTo(138, 48); x.lineTo(116, 68); x.stroke();
  return c;
}

export interface Tintas { branco: Material; grafite: Material; aco: Material; acento: Material; borracha: Material; vidro: Material; tela: Material }
export function tintas(p: FloorPalette, kit: Kit): Tintas {
  return {
    branco: kit.matte([0.93, 0.94, 0.95], { roughness: 0.42 }), grafite: kit.matte([0.24, 0.26, 0.3], { roughness: 0.55, metalness: 0.15 }), aco: kit.matte([0.7, 0.73, 0.77], { roughness: 0.32, metalness: 0.55 }),
    acento: kit.matte(p.lane, { roughness: 0.38 }), borracha: kit.matte([0.14, 0.15, 0.17], { roughness: 0.9 }),
    vidro: kit.own(new MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })),
    tela: kit.own(new MeshStandardMaterial({ color: 0x0c1420, emissive: 0x67d4ff, emissiveIntensity: 0.75, roughness: 0.25 })),
  };
}

/** Um trecho reto centrado na origem do lote, ao longo de x. */
export function trecho(lote: Lote, t: Tintas, L: number, w: number, topo: Material | null, A = ALTURA_ESTEIRA): void {
  if (topo) lote.caixa(topo, L - 0.04, 0.02, w - 0.08, 0, A - 0.02, 0, 0.006);
  lote.caixa(t.borracha, L - 0.06, 0.035, w - 0.1, 0, A - 0.075, 0, 0.01);
  for (const s of [-1, 1]) {
    lote.caixa(t.branco, L, 0.085, 0.036, 0, A - 0.075, s * (w / 2 - 0.018), 0.012).caixa(t.acento, L - 0.02, 0.014, 0.04, 0, A - 0.05, s * (w / 2 - 0.018), 0.005);
    lote.cil(t.aco, 0.04, w - 0.05, (s * L) / 2, A - 0.042, 0, "z");
  }
  const n = Math.max(1, Math.round(L / 1.35));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + 0.14 + ((L - 0.28) * i) / n;
    for (const s of [-1, 1]) lote.caixa(t.grafite, 0.036, A - 0.07, 0.036, x, 0, s * (w / 2 - 0.03), 0.008).cil(t.aco, 0.036, 0.014, x, 0, s * (w / 2 - 0.03), "y", 0.03, 16);
    lote.caixa(t.grafite, 0.026, 0.026, w - 0.08, x, 0.075, 0, 0.006);
  }
}

/** Túnel de teste (sem `parada`, a esteira de quem chama passa por dentro dele): casca de canto redondo com a boca vazada, painel, tela e o respiro no teto. */
export function tunel(lote: Lote, t: Tintas, daMain: boolean, parada: Material | null): void {
  const T = TUNEL, casca = chapa(T.w, T.h, 0.17) as Shape;
  casca.holes.push(chapa(T.boca, T.bocaH, 0.1));
  const corpo = daMain ? t.acento : t.branco, frente = T.fundo / 2;
  if (parada) trecho(lote, t, 1.2, 0.5, parada);
  lote.poe(corpo, extrudar(casca, T.fundo, 0.022, 12), 0, T.y, 0);
  const moldura = chapa(T.boca + 0.13, T.bocaH + 0.13, 0.14) as Shape;
  moldura.holes.push(chapa(T.boca + 0.015, T.bocaH + 0.015, 0.105));
  lote.poe(t.grafite, extrudar(moldura, 0.04, 0.01, 12), 0, T.y, frente + 0.012);
  lote.caixa(t.grafite, T.w - 0.1, 0.11, T.fundo - 0.08, 0, 0.03, 0, 0.03);
  if (parada) lote.caixa(t.grafite, T.boca + 0.1, T.bocaH + 0.1, 0.03, 0, T.y - T.bocaH / 2 - 0.05, -frente + 0.02, 0.01);
  // Respiro, duto e a tela do operador.
  const topo = T.y + T.h / 2;
  lote.caixa(t.grafite, 0.5, 0.07, 0.36, 0.26, topo + 0.005, -0.08, 0.02);
  for (let i = 0; i < 5; i++) lote.caixa(t.aco, 0.42, 0.012, 0.03, 0.26, topo + 0.075, -0.2 + i * 0.06, 0.004);
  lote.cil(t.aco, 0.06, 0.16, -0.36, topo, -0.14, "y", 0.06, 20).cil(t.grafite, 0.075, 0.03, -0.36, topo + 0.16, -0.14, "y", 0.075, 20);
  lote.caixa(t.grafite, 0.14, 0.2, 0.035, T.w / 2 - 0.1, T.y - 0.02, frente + 0.03, 0.014).caixa(t.tela, 0.105, 0.115, 0.01, T.w / 2 - 0.1, T.y + 0.045, frente + 0.045, 0.004);
  lote.onde = new Matrix4();
}

export class Transporte {
  readonly grupo = new Group();
  private readonly textura: CanvasTexture;
  constructor(l: WorkshopLayout, p: FloorPalette, kit: Kit, private readonly t: Tintas) {
    const lote = new Lote(), f = faixaDaEsteira(l), parada = kit.matte([0.15, 0.16, 0.18], { roughness: 0.85 });
    this.textura = kit.canvasTexture(lona(p));
    this.textura.wrapS = RepeatWrapping;
    const correr = kit.own(new MeshStandardMaterial({ map: this.textura, roughness: 0.8 }));
    this.linha(lote, f.x0, f.x1, (f.z0 + f.z1) / 2, f.z1 - f.z0, correr, kit, true);
    // Estoques: uma esteira curta por coluna, de frente para o fundo, do tamanho da espera.
    for (const id of ["pronto", "fila"] as const) {
      const n = l.vagas[id], c = colunasDe(n, 2, FUNDO_ESPERA), L = Math.ceil(n / c) * 0.85 - 0.15;
      for (let i = 0; i < c; i++) { lote.em(zona(l, id).x0 + 0.45 + i * 0.75, -(FRENTE + L / 2), Math.PI / 2); trecho(lote, this.t, L, 0.46, parada); }
    }
    const linhas = new Map<number, number[]>();
    for (const s of l.seats.merge) if (s.desk) linhas.set(s.desk.z, [...(linhas.get(s.desk.z) ?? []), s.desk.x]);
    for (const [z, xs] of linhas) { const a = Math.min(...xs) - 0.45, b = Math.max(...xs) + 0.45; lote.em((a + b) / 2, z); trecho(lote, this.t, b - a, 0.46, parada); }
    for (const m of maquinas(l)) { lote.em(m.x, m.z); tunel(lote, this.t, m.faixa === "main", parada); }
    // Porta-paletes da main: montantes, longarinas no acento e a chapa de cada andar.
    const P = PALETEIRO, fundoP = P.colunas * P.passo, meioP = l.bounds.z0 + P.fundo + ((P.colunas - 1) * P.passo) / 2, altoP = P.base + P.andares * P.alto + 0.05;
    for (let e = 0; e < l.vagas.main / POR_ESTANTE; e++) {
      lote.em(xDaEstante(l, e), meioP);
      for (let k = 0; k <= 3; k++) for (const s of [-1, 1]) lote.caixa(this.t.grafite, 0.035, altoP, 0.035, s * 0.2, 0, -fundoP / 2 + (fundoP * k) / 3, 0.006);
      for (let a = 0; a < P.andares; a++) {
        const y = P.base + a * P.alto;
        for (const s of [-1, 1]) lote.caixa(this.t.acento, 0.028, 0.045, fundoP, s * 0.2, y - 0.05, 0, 0.006);
        lote.caixa(this.t.aco, 0.38, 0.012, fundoP - 0.02, 0, y - 0.012, 0, 0.004);
      }
    }
    lote.fechar(this.grupo, kit);
  }

  private linha(lote: Lote, x0: number, x1: number, z: number, w: number, m: MeshStandardMaterial, kit: Kit, motores: boolean): void {
    const L = x1 - x0, g = new PlaneGeometry(L, w - 0.08), uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (L / PASSO));
    const topo = new Mesh(kit.own(g.rotateX(-Math.PI / 2)), m);
    topo.position.set((x0 + x1) / 2, A, z);
    topo.receiveShadow = true;
    this.grupo.add(topo);
    lote.em((x0 + x1) / 2, z);
    trecho(lote, this.t, L, w, null);
    if (motores) for (let x = x0 + 2.2; x < x1 - 1; x += 5.4) {
      lote.em(x, z + w / 2 + 0.07).caixa(this.t.acento, 0.26, 0.13, 0.1, 0, A - 0.17, 0, 0.03).cil(this.t.grafite, 0.05, 0.16, 0.2, A - 0.1, 0, "x");
      // Sensor de passagem: haste e olho dos dois lados.
      for (const s of [-1, 1]) lote.em(x + 1.5, z + s * (w / 2 + 0.03)).caixa(this.t.aco, 0.02, 0.17, 0.02, 0, A - 0.06, 0, 0.004).caixa(this.t.grafite, 0.05, 0.05, 0.035, 0, A + 0.09, 0, 0.01);
    }
  }

  andar(t: number, ligada: boolean): void { if (ligada) this.textura.offset.x = -((t * 1.1) / PASSO) % 1; }
}
