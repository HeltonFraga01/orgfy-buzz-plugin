// O quarteirão da Torre: a mesma ilha, rua, árvores e luz da Fábrica, na escala dos andares.
import { CanvasTexture, Color, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { type Kit, canvasOf } from "../codeden-floor/floor/kit";
import { Lote, tubo } from "../codeden-floor/floor/lote";
import { acaso, montarCarro } from "../codeden-floor/floor/mundo";
import type { FloorPalette } from "../codeden-floor/floor/palette";
import type { Tintas } from "../codeden-floor/floor/transporte";
import { srgbToHex } from "../codeden-floor/oklch";

export function ceuDaTorre(p: FloorPalette): CanvasTexture {
  const c = canvasOf(4, 256), x = c.getContext("2d");
  if (x) { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, p.light.ceu[0]); g.addColorStop(1, p.light.ceu[1]); x.fillStyle = g; x.fillRect(0, 0, 4, 256); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function letreiro(p: FloorPalette, texto: string): HTMLCanvasElement {
  const c = canvasOf(1024, 160), x = c.getContext("2d");
  if (!x) return c;
  x.fillStyle = srgbToHex(p.lane);
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = "800 104px -apple-system, system-ui, sans-serif";
  const largo = x.measureText(texto).width;
  if (largo > 980) x.font = `800 ${Math.floor((104 * 980) / largo)}px -apple-system, system-ui, sans-serif`;
  x.fillText(texto, 512, 86);
  return c;
}

/** Tudo em volta da Torre. `y` do chão é o topo do pódio. */
export class CenarioDaTorre {
  readonly grupo = new Group();
  private readonly carros: Group[] = [];
  constructor(p: FloorPalette, kit: Kit, t: Tintas, W: number, D: number, alturaTotal: number, escuro: boolean) {
    const g = this.grupo, m = p.mundo, l = new Lote(), Y = -0.28;
    const grama = kit.matte(m.grama, { roughness: 1 }), terra = kit.matte(m.terra, { roughness: 1 }), praca = kit.matte(m.calcada, { roughness: 0.85 }), junta = kit.matte(m.guia, { roughness: 0.85 }), asfalto = kit.matte(m.asfalto, { roughness: 0.95 }), sinal = kit.matte([0.96, 0.96, 0.94], { roughness: 0.9 });
    const x0 = -W / 2 - 7, x1 = W / 2 + 7.4, z0 = -D / 2 - 7, z1 = D / 2 + 7.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    l.caixa(terra, x1 - x0 - 0.4, 1.7, z1 - z0 - 0.4, cx, Y - 2.45, cz, 0.6).caixa(grama, x1 - x0, 0.95, z1 - z0, cx, Y - 0.98, cz, 0.42);
    // Praça de placas, com o degrau da entrada.
    l.caixa(praca, W + 4.2, 0.12, D + 4.4, 0.2, Y - 0.1, 0.35, 0.05);
    for (let x = -W / 2 - 1.2; x < W / 2 + 2; x += 1.9) l.caixa(junta, 0.03, 0.01, D + 4.2, x, Y + 0.017, 0.35, 0.003);
    for (let z = -D / 2 - 1.2; z < D / 2 + 2.4; z += 1.9) l.caixa(junta, W + 4, 0.01, 0.03, 0.2, Y + 0.017, z, 0.003);
    // Ruas em L, com meio-fio, faixa e travessia.
    const rz = D / 2 + 4.7, rx = W / 2 + 4.6, larg = 3.1, meia = larg / 2;
    l.caixa(asfalto, rx + meia - x0 - 0.3, 0.06, larg, (x0 + 0.3 + rx + meia) / 2, Y - 0.07, rz, 0.02).caixa(asfalto, larg, 0.06, rz - z0 - 0.3, rx, Y - 0.069, (z0 + 0.3 + rz) / 2, 0.02);
    l.caixa(junta, rx - meia - x0 - 0.4, 0.14, 0.15, (x0 + 0.4 + rx - meia) / 2, Y - 0.07, rz - meia - 0.07, 0.03).caixa(junta, rx + meia - x0 - 0.4, 0.14, 0.15, (x0 + 0.4 + rx + meia) / 2, Y - 0.07, rz + meia + 0.07, 0.03);
    l.caixa(junta, 0.15, 0.14, rz - meia - z0 - 0.4, rx - meia - 0.07, Y - 0.07, (z0 + 0.4 + rz - meia) / 2, 0.03).caixa(junta, 0.15, 0.14, rz + meia - z0 - 0.4, rx + meia + 0.07, Y - 0.07, (z0 + 0.4 + rz + meia) / 2, 0.03);
    for (let x = x0 + 1.4; x < rx - 2.4; x += 2.1) if (Math.abs(x - 0.4) > 1.8) l.caixa(sinal, 1.05, 0.012, 0.11, x, Y - 0.012, rz, 0.004);
    for (let z = z0 + 1.4; z < rz - 2.4; z += 2.1) l.caixa(sinal, 0.11, 0.012, 1.05, rx, Y - 0.012, z, 0.004);
    for (let i = 0; i < 6; i++) l.caixa(sinal, 0.28, 0.012, larg - 0.4, -0.95 + i * 0.54, Y - 0.012, rz, 0.004);
    // Canteiros, postes e árvores.
    const folhas = m.folhas.map((c) => kit.matte(c, { roughness: 0.95 })), tronco = kit.matte(m.tronco, { roughness: 1 });
    const difusor = kit.own(new MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffd9a0, emissiveIntensity: escuro ? 2.2 : 0.25, roughness: 0.4 }));
    for (const x of [-W / 2 + 0.4, -2.9, 3.6, W / 2 - 0.2]) {
      l.em(x, D / 2 + 1.75).caixa(t.branco, 2.1, 0.36, 0.62, 0, Y, 0, 0.07).caixa(terra, 1.92, 0.03, 0.44, 0, Y + 0.34, 0, 0.01);
      for (let k = 0; k < 6; k++) l.poe(folhas[k % 2]!, new IcosahedronGeometry(0.2 + acaso(k + x * 3) * 0.09, 2), -0.8 + k * 0.32, Y + 0.5 + acaso(k * 5 + x) * 0.07, 0);
    }
    for (const x of [-W / 2 - 1.6, -1.8, 2.8, W / 2 + 1.5]) {
      l.em(x, rz - meia - 0.42).cil(t.grafite, 0.13, 0.12, 0, Y, 0, "y", 0.1).cil(t.grafite, 0.065, 3, 0, Y + 0.1, 0, "y", 0.042, 16).poe(t.grafite, tubo([[0, Y + 3.1, 0], [0, Y + 3.48, 0.1], [0, Y + 3.66, 0.42], [0, Y + 3.7, 0.88]], 0.038));
      l.caixa(t.grafite, 0.25, 0.085, 0.64, 0, Y + 3.65, 1.08, 0.035).caixa(difusor, 0.18, 0.026, 0.5, 0, Y + 3.632, 1.08, 0.01);
    }
    const livre = (x: number, z: number) => !(x > -W / 2 - 2.6 && x < W / 2 + 2.9 && z > -D / 2 - 2.6 && z < rz) && Math.abs(z - rz) > meia + 0.7 && Math.abs(x - rx) > meia + 0.7;
    for (let i = 0; i < 120; i++) {
      const x = x0 + 1 + acaso(i + 7) * (x1 - x0 - 2), z = z0 + 1 + acaso(i + 311) * (z1 - z0 - 2), k = 0.8 + acaso(i + 90) * 0.55, folha = folhas[Math.floor(acaso(i + 55) * folhas.length)]!;
      if (!livre(x, z)) continue;
      const alto = (z > rz || x > rx ? 1.1 : 2.1) * k;
      l.em(x, z).cil(tronco, 0.12 * k, alto * 0.6, 0, Y, 0, "y", 0.08 * k, 10);
      if (acaso(i) > 0.4) l.bola(folha, alto * 0.38, 0, Y + alto * 0.85, 0).bola(folha, alto * 0.27, alto * 0.2, Y + alto * 0.68, alto * 0.14);
      else l.cil(folha, alto * 0.4, alto * 0.75, 0, Y + alto * 0.4, 0, "y", 0.02, 20).cil(folha, alto * 0.3, alto * 0.62, 0, Y + alto * 0.8, 0, "y", 0.02, 20);
    }
    // Letreiro na cobertura, em pé sobre a parede do fundo.
    l.onde.identity();
    const topo = alturaTotal - 0.28;
    for (const x of [-1.6, 3.6]) l.caixa(t.grafite, 0.09, 0.75, 0.09, x, topo, -D / 2 + 0.1, 0.02);
    l.caixa(t.grafite, 6, 0.07, 0.09, 1, topo + 0.28, -D / 2 + 0.1, 0.02);
    l.fechar(g, kit);
    const placa = new Mesh(kit.own(new PlaneGeometry(6.6, 1.03)), kit.own(new MeshBasicMaterial({ map: kit.canvasTexture(letreiro(p, "HOLDING CORTEXX")), transparent: true, depthWrite: false, side: 2, color: new Color(1.25, 1.25, 1.25) })));
    placa.position.set(1, topo + 0.88, -D / 2 + 0.12);
    placa.renderOrder = 3;
    g.add(placa);
    m.carros.forEach((cor, i) => { const c = new Group(); montarCarro(c, kit, t, kit.matte(cor, { roughness: 0.3, metalness: 0.1 })); c.scale.setScalar(1.95); c.userData = { de: x0 + 1.6, ate: rx - 2.6, z: rz, i }; this.carros.push(c); g.add(c); });
  }

  desenhar(t: number, parado: boolean): void {
    for (const c of this.carros) {
      const { de, ate, z, i } = c.userData as { de: number; ate: number; z: number; i: number }, volta = i === 1, k = ((parado ? 0 : t * (0.04 + i * 0.008)) + 0.12 + i * 0.36) % 1;
      c.position.set(volta ? ate - k * (ate - de) : de + k * (ate - de), -0.29, z + (volta ? -0.78 : 0.78));
      c.rotation.y = volta ? Math.PI : 0;
      c.scale.setScalar(Math.max(0.001, 1.95 * Math.min(1, Math.min(k, 1 - k) * 14)));
    }
  }
}
