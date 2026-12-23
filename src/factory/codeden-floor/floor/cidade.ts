// O mapa da holding: a malha de avenidas, os prédios das empresas e o bairro em volta. Tudo parado é uma malha por material; só os carros e o balão andam.
import { CanvasTexture, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector2 } from "three";
import { type Rgb, srgbToHex } from "../oklch";
import { type Kit, canvasOf } from "./kit";
import { Lote, caixaRedonda, tubo } from "./lote";
import { acaso, montarCarro } from "./mundo";
import type { FloorPalette } from "./palette";
import { CARRO, Transito } from "./transito";
import { type Predio, QUADRA, construirPredios } from "./predios";
import type { Tintas } from "./transporte";

export const CIDADE = { x: 19.6, z: 13.6, avenida: 1.5 } as const;
const COLUNAS = [-2, -1, 0, 1, 2].map((i) => i * QUADRA.x), LINHAS = [-1.5, -0.5, 0.5, 1.5].map((i) => i * QUADRA.z);

/** Onde o asfalto acaba, no mapa. */
const PONTA = { x: CIDADE.x - 0.9, z: CIDADE.z - 0.9 };

/** As mãos de cada avenida, com as esquinas e os carros delas. */
export function ruasDaCidade() {
  const ruas = [true, false].flatMap((vertical) => (vertical ? COLUNAS : LINHAS).flatMap((rua, i) => [false, true].map((volta) => {
    const meia = vertical ? PONTA.z : PONTA.x;
    return { vertical, rua, volta, L: 2 * meia, carros: [] as { s: number; ritmo: number }[], esquinas: (vertical ? LINHAS : COLUNAS).map((o, j) => ({ id: vertical ? `${i},${j}` : `${j},${i}`, s: meia + (volta ? -1 : 1) * (vertical ? -o : o) })).filter((e) => e.s > CARRO && e.s < 2 * meia - CARRO) };
  })));
  const carros = Array.from({ length: 14 }, (_, i) => {
    const vertical = i % 3 === 2, volta = i % 2 === 1, rua = vertical ? COLUNAS[(i * 2 + 1) % 5]! : LINHAS[i % 4]!, f = ruas.find((r) => r.vertical === vertical && r.rua === rua && r.volta === volta)!;
    const onde = { s: 0, ritmo: (0.018 + (i % 4) * 0.004) * f.L };
    f.carros.push(onde);
    return { vertical, rua, volta, onde };
  });
  for (const [k, f] of ruas.entries()) f.carros.forEach((c, i) => { c.s = ((i + 0.5 + (k % 3) * 0.12) / f.carros.length) * f.L; });
  return { ruas, carros };
}

export class Cidade {
  readonly grupo = new Group();
  private readonly carros: { g: Group; vertical: boolean; rua: number; volta: boolean; onde: { s: number } }[] = [];
  private readonly transito: Transito;
  private readonly balao = new Group();
  constructor(readonly predios: Predio[], p: FloorPalette, kit: Kit, t: Tintas, naMain: number | null) {
    const l = new Lote(), m = p.mundo, X = CIDADE.x, Z = CIDADE.z, a = CIDADE.avenida;
    const terra = kit.matte(m.terra, { roughness: 1 }), grama = kit.matte(m.grama, { roughness: 1 }), asfalto = kit.matte(m.asfalto, { roughness: 0.95 }), guia = kit.matte(m.guia, { roughness: 0.8 }), sinal = kit.matte([0.96, 0.96, 0.94], { roughness: 0.9 }), solar = kit.matte([0.13, 0.2, 0.36], { roughness: 0.22, metalness: 0.35 }), vidro = kit.matte([0.2, 0.29, 0.38], { roughness: 0.12, metalness: 0.35 });
    l.caixa(terra, X * 2 - 0.3, 1.5, Z * 2 - 0.3, 0, -1.75, 0, 0.5).caixa(grama, X * 2, 0.6, Z * 2, 0, -0.645, 0, 0.28);
    for (const x of COLUNAS) l.caixa(asfalto, a, 0.03, Z * 2 - 0.5, x, -0.05, 0, 0.01);
    for (const z of LINHAS) l.caixa(asfalto, X * 2 - 0.5, 0.03, a, 0, -0.0497, z, 0.01);
    // Meio-fio de cada quadra, inteira e de canto redondo, e as faixas entre os cruzamentos.
    const bx = [-X + 0.25, ...COLUNAS.flatMap((x) => [x - a / 2, x + a / 2]), X - 0.25], bz = [-Z + 0.25, ...LINHAS.flatMap((z) => [z - a / 2, z + a / 2]), Z - 0.25];
    for (let i = 0; i < bx.length; i += 2) for (let k = 0; k < bz.length; k += 2) { const w = bx[i + 1]! - bx[i]!, d = bz[k + 1]! - bz[k]!, x = (bx[i]! + bx[i + 1]!) / 2, z = (bz[k]! + bz[k + 1]!) / 2; l.caixa(guia, w, 0.045, d, x, -0.05, z, 0.02).caixa(grama, w - 0.5, 0.05, d - 0.5, x, -0.046, z, 0.02); }
    const longe = (v: number, cs: readonly number[]) => cs.every((c) => Math.abs(v - c) > 1.25);
    for (const z of LINHAS) for (let x = -X + 0.9; x < X - 0.8; x += 1.05) if (longe(x, COLUNAS)) l.poe(sinal, caixaRedonda(0.5, 0.01, 0.05, 0.003, 1), x, -0.015, z);
    for (const x of COLUNAS) for (let z = -Z + 0.9; z < Z - 0.8; z += 1.05) if (longe(z, LINHAS)) l.poe(sinal, caixaRedonda(0.05, 0.01, 0.5, 0.003, 1), x, -0.015, z);
    for (const x of COLUNAS) for (const z of LINHAS) for (let i = 0; i < 4; i++) l.poe(sinal, caixaRedonda(0.14, 0.01, 0.34, 0.003, 1), x - a / 2 + 0.22 + i * 0.35, -0.015, z + a / 2 + 0.26);
    // O bairro na borda: casas com painel solar, estacionamentos, bosque e o lago.
    const paredes = ([[0.95, 0.94, 0.91], [0.9, 0.88, 0.84], [0.86, 0.88, 0.9]] as Rgb[]).map((c) => kit.matte(c, { roughness: 0.7 })), telhado = kit.matte([0.97, 0.97, 0.96], { roughness: 0.6 }), papelao = kit.matte(p.wood, { roughness: 0.8 }), tronco = kit.matte(m.tronco, { roughness: 1 }), folhas = m.folhas.map((f) => kit.matte(f, { roughness: 0.95 }));
    let n = 0;
    const casa = (x: number, z: number) => {
      const i = ++n, h = 0.42 + acaso(i * 3) * 0.32, w = 1.02 + acaso(i * 5) * 0.2;
      l.em(x, z).poe(paredes[i % 3]!, caixaRedonda(w, h, 0.8, 0.02, 1), 0, h / 2 - 0.03, 0).poe(telhado, caixaRedonda(w + 0.12, 0.05, 0.92, 0.015, 1), 0, h, 0).poe(vidro, caixaRedonda(w - 0.3, 0.18, 0.012, 0.003, 1), 0, h * 0.5, 0.402).poe(vidro, caixaRedonda(0.012, 0.18, 0.4, 0.003, 1), w / 2 + 0.002, h * 0.5, 0);
      for (let k = 0; k < 3; k++) l.poe(solar, caixaRedonda(0.27, 0.014, 0.44, 0.004, 1).rotateX(0.16), -0.31 + k * 0.31, h + 0.075, -0.05);
    };
    const vagas = (x: number, z: number, vs: number) => {
      l.em(x, z).caixa(asfalto, vs * 0.62 + 0.3, 0.03, 2.7, 0, -0.012, 0, 0.02);
      for (const f of [-1, 1]) for (let k = 0; k <= vs; k++) l.poe(sinal, caixaRedonda(0.03, 0.008, 0.92, 0.002, 1), (k - vs / 2) * 0.62, 0.02, f * 0.72);
      for (const f of [-1, 1]) for (let k = 0; k < vs; k++) if (acaso(k * 7 + f * 13 + x) > 0.32) { const px = (k + 0.5 - vs / 2) * 0.62, cor = [t.branco, t.grafite, papelao, t.acento, solar][Math.floor(acaso(k * 3 + f * 5 + z) * 4.6)]!; l.poe(cor, caixaRedonda(0.36, 0.13, 0.8, 0.05, 1), px, 0.13, f * 0.72).poe(vidro, caixaRedonda(0.31, 0.12, 0.42, 0.045, 1), px, 0.23, f * 0.72 - 0.03); }
    };
    const arvore = (x: number, z: number, i: number) => { const k = 0.75 + acaso(i * 17) * 0.6, f = folhas[Math.floor(acaso(i * 23) * folhas.length)]!; l.em(x, z).poe(tronco, new CylinderGeometry(0.035 * k, 0.05 * k, 0.45 * k, 6), 0, 0.2 * k, 0); if (acaso(i * 29) > 0.35) l.poe(f, bolaLeve(0.33 * k), 0, 0.68 * k, 0).poe(f, bolaLeve(0.23 * k), 0.18 * k, 0.52 * k, 0.12 * k); else l.poe(f, new CylinderGeometry(0.01, 0.34 * k, 0.6 * k, 9), 0, 0.58 * k, 0).poe(f, new CylinderGeometry(0.01, 0.25 * k, 0.5 * k, 9), 0, 0.92 * k, 0); };
    const dentroX = 2 * QUADRA.x + a / 2, dentroZ = 1.5 * QUADRA.z + a / 2;
    // Direita e frente: casas em fileira. Esquerda e fundo: bosque, para a silhueta dos prédios respirar.
    for (let x = dentroX + 1.35; x < X - 0.8; x += 1.62) for (let z = -Z + 1.2; z < Z - 0.8; z += 1.55) if (longe(z, LINHAS) && acaso(++n) > 0.14) casa(x, z);
    for (let x = -X + 1.6; x < dentroX - 0.6; x += 1.68) for (const z of [dentroZ + 1.45, dentroZ + 3.05, dentroZ + 4.65]) if (z < Z - 0.8 && longe(x, COLUNAS) && !(x > -6.9 && x < -0.9) && acaso(++n) > 0.12) casa(x, z);
    vagas(-3.85, dentroZ + 2.5, 8);
    for (let i = 0; i < 130; i++) {
      const fundo = i % 2, x = fundo ? -X + 1 + acaso(i) * (X * 2 - 2) : -X + 0.8 + acaso(i) * (X - dentroX - 1.4), z = fundo ? -Z + 0.8 + acaso(i + 400) * (Z - dentroZ - 1.4) : -Z + 1 + acaso(i + 400) * (Z * 2 - 2);
      if (longe(x, COLUNAS) && longe(z, LINHAS) && !(x > dentroX && fundo)) arvore(x, z, i);
    }
    // Árvores de calçada, na beira de cada quadra do centro.
    for (const x of COLUNAS.slice(0, 4)) for (const z of LINHAS.slice(0, 3)) for (let k = 0; k < 5; k++) arvore(x + a / 2 + 0.75 + k * 1.18, z + a / 2 + 0.42, k * 31 + x * 7 + z);
    const poste = kit.own(new MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffd9a0, emissiveIntensity: p.poste, roughness: 0.4 }));
    for (const z of LINHAS.slice(1, 3)) for (let x = -X + 3; x < X - 2; x += 4.4) if (longe(x, COLUNAS)) l.em(x, z - a / 2 - 0.16).poe(t.grafite, new CylinderGeometry(0.014, 0.026, 1.05, 8), 0, 0.5, 0).poe(t.grafite, tubo([[0, 1.02, 0], [0, 1.14, 0.05], [0, 1.18, 0.26]], 0.012, 8)).poe(poste, caixaRedonda(0.07, 0.025, 0.2, 0.01, 1), 0, 1.165, 0.32);
    l.fechar(this.grupo, kit);
    this.grupo.add(construirPredios(predios, p, kit, t));

    const modelos = m.carros.map((cor) => { const c = new Group(); montarCarro(c, kit, t, kit.matte(cor, { roughness: 0.3, metalness: 0.1 })); c.traverse((o) => { o.castShadow = false; }); return c; });
    const { ruas, carros } = ruasDaCidade();
    this.transito = new Transito(ruas, a / 2);
    carros.forEach((c, i) => { const g = modelos[i % 3]!.clone(); this.carros.push({ g, ...c }); this.grupo.add(g); });
    if (naMain !== null) this.montarBalao(kit, t, p, naMain);
  }

  /** O balão da holding: quantos PRs entraram na main hoje, somando as empresas lidas. */
  private montarBalao(kit: Kit, t: Tintas, p: FloorPalette, naMain: number): void {
    const b = this.balao, c = canvasOf(1024, 512), x = c.getContext("2d");
    if (x) {
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? "#f4f5f7" : srgbToHex(p.lane); x.fillRect(i * 64, 0, 65, 512); }
      x.fillStyle = "#1b2130"; x.fillRect(0, 176, 1024, 150); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
      for (const u of [0.125, 0.375, 0.625, 0.875]) { x.font = "800 104px -apple-system, system-ui, sans-serif"; x.fillText(String(naMain), u * 1024, 236); x.font = "600 30px -apple-system, system-ui, sans-serif"; x.fillText("na main hoje", u * 1024, 302); }
    }
    const tex = kit.own(new CanvasTexture(c)); tex.colorSpace = SRGBColorSpace;
    const perfil = [[0.001, -1.05], [0.2, -1], [0.42, -0.78], [0.78, -0.3], [0.96, 0.2], [0.9, 0.62], [0.6, 0.95], [0.001, 1.1]].map(([r, y]) => new Vector2(r, y));
    const envelope = new Mesh(kit.own(new LatheGeometry(perfil, 48)), kit.own(new MeshStandardMaterial({ map: tex, roughness: 0.55 })));
    const cesto = new Lote();
    cesto.caixa(kit.matte(p.wood, { roughness: 0.9 }), 0.3, 0.22, 0.3, 0, -1.72, 0, 0.04).caixa(t.grafite, 0.33, 0.03, 0.33, 0, -1.52, 0, 0.01);
    for (const a of [-1, 1]) for (const d of [-1, 1]) cesto.poe(t.grafite, tubo([[a * 0.14, -1.5, d * 0.14], [a * 0.16, -1.2, d * 0.16], [a * 0.22, -0.98, d * 0.22]], 0.008, 6));
    cesto.fechar(b, kit);
    b.add(envelope);
    this.grupo.add(b);
  }

  andar(t: number): void {
    this.transito.andar(t);
    for (const { g, vertical, rua, volta, onde: { s } } of this.carros) {
      const meia = vertical ? PONTA.z : PONTA.x, p = (volta ? -1 : 1) * (s - meia), desvio = (volta ? -1 : 1) * CIDADE.avenida * 0.24;
      if (vertical) { g.position.set(rua + desvio, -0.015, -p); g.rotation.y = volta ? -Math.PI / 2 : Math.PI / 2; }
      else { g.position.set(p, -0.015, rua + desvio); g.rotation.y = volta ? Math.PI : 0; }
      g.scale.setScalar(Math.max(0.001, Math.min(1, (Math.min(s, 2 * meia - s) / meia) * 12)));
    }
    this.balao.position.set(-11.2 + Math.sin(t * 0.05) * 1.2, 6.4 + Math.sin(t * 0.5) * 0.16, -7.4);
    this.balao.rotation.y = t * 0.06;
  }
}
const bolaLeve = (r: number) => new LatheGeometry(Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + (i / 6) * Math.PI; return new Vector2(Math.max(0.0005, Math.cos(a) * r), Math.sin(a) * r); }), 9);
