// A ilha em volta do galpão: gramado, rua, caminhão na doca, árvores, postes e os prédios das outras empresas. Tudo por código, sem arquivo externo.
import { AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Shape, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Rgb } from "../oklch";
import type { WorkshopLayout } from "../scene/layout";
import { type Kit, Pool, at, canvasOf } from "./kit";
import { Lote, caixaRedonda, extrudar, tubo } from "./lote";
import { Transito } from "./transito";
import type { Tintas } from "./transporte";
import type { FloorPalette } from "./palette";

export const MARGEM = { esq: 3.2, dir: 7, fundo: 3.4, frente: 3.7 } as const;
export const acaso = (i: number): number => { const x = Math.sin(i * 91.17 + 4.7) * 43758.5453; return x - Math.floor(x); };

/** Halo barato no lugar de pós-processamento: um disco que soma luz, sempre de frente para a câmera isométrica. */
export function halo(): HTMLCanvasElement {
  const c = canvasOf(128, 128), x = c.getContext("2d");
  if (!x) return c;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.25, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}
export const DE_FRENTE = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(1, 0.8165, 1), new Vector3(), new Vector3(0, 1, 0)));
export const disco = (x: number, y: number, z: number, r: number): Matrix4 => new Matrix4().compose(new Vector3(x, y, z), DE_FRENTE, new Vector3(r, r, r));

/** Medidas da rua, a partir da parede do galpão: perto o bastante para a rua fazer parte da cena. */
export const RUA = { centro: 2.05, lateral: 5.1, largura: 1.75 } as const;

function rodas(lote: Lote, t: Tintas, xs: number[], z: number, r: number): void {
  for (const x of xs) for (const s of [-1, 1]) lote.cil(t.borracha, r, r * 0.62, x, r, s * z, "z", r, 28).cil(t.aco, r * 0.56, r * 0.66, x, r, s * z, "z", r * 0.56, 20).cil(t.grafite, r * 0.2, r * 0.7, x, r, s * z, "z", r * 0.2, 12);
}

/** Carreta de perfil contínuo, com a lateral de vidro: dá para ver a carga. A traseira fica na origem e a cabine aponta para +x. */
export function montarCaminhao(g: Group, kit: Kit, t: Tintas, corVidro: Rgb): void {
  const l = new Lote(), escuro = kit.matte(corVidro, { roughness: 0.08, metalness: 0.5 }), papel = kit.matte([0.8, 0.66, 0.48], { roughness: 0.85 }), W = 0.94, piso = 0.36, B = 2.35, H = 0.98;
  l.caixa(t.grafite, B, 0.07, W - 0.06, B / 2, piso - 0.08, 0, 0.02).caixa(t.branco, B, 0.05, W, B / 2, piso - 0.01, 0, 0.012).caixa(t.branco, B, 0.055, W, B / 2, piso + H - 0.05, 0, 0.022).caixa(t.branco, 0.05, H, W, B - 0.025, piso, 0, 0.02);
  l.caixa(t.acento, B - 0.06, 0.03, W + 0.012, B / 2, piso + 0.035, 0, 0.008);
  for (const x of [0.03, B / 3, (2 * B) / 3]) for (const s of [-1, 1]) l.caixa(t.branco, 0.036, H, 0.036, x, piso, s * (W / 2 - 0.02), 0.008);
  for (const s of [-1, 1]) l.caixa(t.vidro, B - 0.06, H - 0.12, 0.012, B / 2, piso + 0.07, s * (W / 2 - 0.02), 0.004);
  for (let i = 0; i < 6; i++) for (let n = 0; n < 2; n++) for (const s of [-1, 1]) if (!(n === 1 && i > 3)) l.caixa(i === 2 && n === 1 ? t.acento : papel, 0.33, 0.36, 0.37, 0.24 + i * 0.36, piso + 0.05 + n * 0.385, s * 0.205, 0.02);
  const c = new Shape();
  c.moveTo(0, 0); c.lineTo(0, 1.0); c.quadraticCurveTo(0.01, 1.1, 0.14, 1.1); c.lineTo(0.3, 1.09); c.quadraticCurveTo(0.5, 1.05, 0.62, 0.74); c.quadraticCurveTo(0.76, 0.5, 0.78, 0.24); c.quadraticCurveTo(0.79, 0, 0.7, 0); c.closePath();
  l.poe(t.branco, extrudar(c, W, 0.05, 14), B + 0.1, 0.24, 0);
  const v = new Shape();
  v.moveTo(0.16, 0.52); v.lineTo(0.16, 0.86); v.quadraticCurveTo(0.17, 0.93, 0.26, 0.93); v.lineTo(0.32, 0.92); v.quadraticCurveTo(0.43, 0.88, 0.52, 0.66); v.lineTo(0.565, 0.52); v.closePath();
  l.poe(escuro, extrudar(v, W + 0.03, 0.01, 10), B + 0.1, 0.24, 0);
  l.poe(escuro, caixaRedonda(0.03, 0.46, W - 0.16, 0.012).rotateZ(0.47), B + 0.1 + 0.6, 0.24 + 0.73, 0);
  l.caixa(t.grafite, 0.86, 0.13, W - 0.02, B + 0.48, 0.17, 0, 0.04).caixa(t.acento, 0.8, 0.028, W + 0.02, B + 0.47, 0.46, 0, 0.008);
  for (const s of [-1, 1]) l.caixa(t.tela, 0.03, 0.05, 0.17, B + 0.87, 0.43, s * 0.29, 0.012).caixa(t.grafite, 0.05, 0.15, 0.03, B + 0.62, 0.78, s * (W / 2 + 0.06), 0.012);
  rodas(l, t, [0.34, 0.7, B + 0.05, B + 0.62], W / 2 - 0.1, 0.165);
  l.fechar(g, kit);
}

export function montarCarro(g: Group, kit: Kit, t: Tintas, pintura: MeshStandardMaterial): void {
  const l = new Lote(), escuro = kit.matte([0.12, 0.16, 0.22], { roughness: 0.08, metalness: 0.5 }), W = 0.46, s = new Shape(), v = new Shape();
  s.moveTo(-0.52, 0); s.lineTo(-0.52, 0.14); s.quadraticCurveTo(-0.52, 0.2, -0.45, 0.21); s.quadraticCurveTo(-0.32, 0.39, -0.14, 0.4); s.lineTo(0.06, 0.4); s.quadraticCurveTo(0.17, 0.38, 0.28, 0.22); s.quadraticCurveTo(0.5, 0.2, 0.53, 0.1); s.lineTo(0.53, 0); s.closePath();
  l.poe(pintura, extrudar(s, W, 0.03, 12), 0, 0.09, 0);
  v.moveTo(-0.37, 0.225); v.quadraticCurveTo(-0.28, 0.355, -0.14, 0.365); v.lineTo(0.05, 0.365); v.quadraticCurveTo(0.13, 0.35, 0.21, 0.225); v.closePath();
  l.poe(escuro, extrudar(v, W + 0.012, 0.004, 10), 0, 0.09, 0);
  l.caixa(t.tela, 0.02, 0.035, W - 0.12, 0.535, 0.2, 0, 0.008);
  rodas(l, t, [-0.31, 0.32], W / 2 - 0.01, 0.1);
  l.fechar(g, kit);
}

export class Mundo {
  readonly grupo = new Group();
  private readonly brilhos: Pool;
  private readonly fumaca: Pool;
  private readonly caminhao = new Group();
  private readonly carros: Group[] = [];
  private readonly rua: Transito;
  private readonly doca: { x: number; z: number };
  private partida = -1;
  private readonly chamine: Vector3;
  private readonly papelao: MeshStandardMaterial;

  constructor(private readonly l: WorkshopLayout, private readonly p: FloorPalette, kit: Kit, private readonly tinta: Tintas, antes?: Mundo | null) {
    const { x0, x1, z0, z1 } = l.bounds, m = p.mundo, g = this.grupo;
    // O galpão cresce com os carros na rua: cada um segue de onde estava, e o caminhão também.
    const L = x1 + RUA.lateral - 1.6 - (x0 - MARGEM.esq + 0.9), carro = (mao: number, i: number, k: number, ritmo: number) => ({ s: (antes ? antes.rua.faixas[mao]!.carros[i]!.s / antes.rua.faixas[mao]!.L : k) * L, ritmo: ritmo * L });
    this.rua = new Transito([{ L, esquinas: [], carros: [carro(0, 0, 0.13, 0.045), carro(0, 1, 0.87, 0.063)] }, { L, esquinas: [], carros: [carro(1, 0, 0.5, 0.054)] }]);
    if (antes) this.partida = antes.partida;
    const X0 = x0 - MARGEM.esq, X1 = x1 + MARGEM.dir, Z0 = z0 - MARGEM.fundo, Z1 = z1 + MARGEM.frente, larg = X1 - X0, fundo = Z1 - Z0, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    const cubo = kit.own(new BoxGeometry(1, 1, 1));
    const poe = (geo: BoxGeometry, rgb: Rgb, x: number, y: number, z: number, w: number, h: number, d: number, pai: Group = g, extra = {}) => {
      const mesh = new Mesh(geo, kit.matte(rgb, extra));
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      mesh.castShadow = mesh.receiveShadow = true;
      pai.add(mesh);
      return mesh;
    };
    // A ilha: terra embaixo, gramado em cima, com a borda arredondada.
    const ilha = (y: number, h: number, folga: number, rgb: Rgb) => {
      const mesh = new Mesh(kit.own(new RoundedBoxGeometry(larg + folga, h, fundo + folga, 4, Math.min(h / 2, 0.45))), kit.matte(rgb, { roughness: 1 }));
      mesh.position.set(cx, y, cz);
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    ilha(-0.95, 1.3, -0.25, m.terra);
    ilha(-0.32, 0.56, 0, m.grama);
    // Calçada colada no galpão, meio-fio e a rua logo depois; a doca liga a rua ao portão.
    const ruaZ = z1 + RUA.centro, ruaX = x1 + RUA.lateral, meia = RUA.largura / 2, chao = new Lote();
    const asfalto = kit.matte(m.asfalto, { roughness: 0.95 }), passeio = kit.matte(m.calcada, { roughness: 0.9 }), guia = kit.matte(m.guia, { roughness: 0.8 }), sinal = kit.matte([0.96, 0.96, 0.94], { roughness: 0.9 });
    chao.caixa(asfalto, ruaX + meia - X0 - 0.2, 0.03, RUA.largura, (X0 + 0.2 + ruaX + meia) / 2, -0.05, ruaZ, 0.01).caixa(asfalto, RUA.largura, 0.03, ruaZ - Z0 - 0.2, ruaX, -0.0495, (Z0 + 0.2 + ruaZ) / 2, 0.01);
    chao.caixa(passeio, x1 - x0 + 1.7, 0.05, ruaZ - meia - z1 - 0.2, (x0 + x1) / 2 + 0.05, -0.05, (z1 + 0.12 + ruaZ - meia - 0.08) / 2, 0.012);
    chao.caixa(guia, ruaX - meia - X0 - 0.3, 0.075, 0.08, (X0 + 0.3 + ruaX - meia) / 2, -0.05, ruaZ - meia - 0.04, 0.02).caixa(guia, ruaX + meia - X0 - 0.3, 0.075, 0.08, (X0 + 0.3 + ruaX + meia) / 2, -0.05, ruaZ + meia + 0.04, 0.02).caixa(guia, 0.08, 0.075, ruaZ + meia - Z0 - 0.3, ruaX + meia + 0.04, -0.05, (Z0 + 0.3 + ruaZ + meia) / 2, 0.02);
    const portao = l.shipDoor.z, larguraDoca = 2.5;
    chao.caixa(passeio, ruaX - meia - x1 - 0.12, 0.04, larguraDoca, (x1 + 0.12 + ruaX - meia) / 2, -0.045, portao, 0.012);
    for (const [de, ate] of [[Z0 + 0.3, portao - larguraDoca / 2], [portao + larguraDoca / 2, ruaZ - meia]] as const) if (ate > de) chao.caixa(guia, 0.08, 0.075, ate - de, ruaX - meia - 0.04, -0.05, (de + ate) / 2, 0.02);
    // Vaga da doca: faixas de parada no acento da casa.
    for (const s2 of [-1, 1]) chao.caixa(this.tinta.acento, ruaX - meia - x1 - 0.7, 0.012, 0.07, (x1 + 0.3 + ruaX - meia - 0.3) / 2, -0.012, portao + s2 * 0.78, 0.004);
    for (let x = X0 + 0.8; x < ruaX - 1.3; x += 1.15) chao.caixa(sinal, 0.55, 0.012, 0.06, x, -0.026, ruaZ, 0.004);
    for (let z = Z0 + 0.8; z < ruaZ - 1.3; z += 1.15) chao.caixa(sinal, 0.06, 0.012, 0.55, ruaX, -0.026, z, 0.004);
    for (let i = 0; i < 7; i++) chao.caixa(sinal, 0.15, 0.012, RUA.largura - 0.24, x1 - 0.2 - i * 0.29, -0.026, ruaZ, 0.004);

    this.papelao = kit.matte(p.wood, { roughness: 0.85 });
    this.verde(kit, X0, X1, Z0, Z1, ruaX, ruaZ);

    // Postes na guia: base, coluna que afina, braço em curva e a luminária por cima da rua.
    const zp = ruaZ - meia - 0.17, t0 = this.tinta;
    const difusor = kit.own(new MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffd9a0, emissiveIntensity: p.poste, roughness: 0.4 }));
    for (let x = x0 + 1.4; x < x1 + 0.6; x += 4.6) {
      chao.em(x, zp).cil(t0.grafite, 0.07, 0.07, 0, 0, 0, "y", 0.055).cil(t0.grafite, 0.034, 1.62, 0, 0.05, 0, "y", 0.022, 16);
      chao.poe(t0.grafite, tubo([[0, 1.62, 0], [0, 1.83, 0.05], [0, 1.93, 0.22], [0, 1.95, 0.46]], 0.02)).caixa(t0.grafite, 0.13, 0.045, 0.34, 0, 1.925, 0.56, 0.02).caixa(difusor, 0.095, 0.014, 0.27, 0, 1.913, 0.56, 0.005);
    }
    // Vida na calçada: canteiros, bancos e balizas. Nada disso finge ser gente: boneco é sempre agente de verdade.
    const terraVaso = kit.matte(m.terra, { roughness: 1 }), folhaVaso = kit.matte(m.folhas[0]!, { roughness: 0.95 });
    for (let x = x0 + 3.7, i = 0; x < x1 - 0.8; x += 4.6, i++) {
      chao.em(x, z1 + 0.42).caixa(t0.branco, 1.15, 0.2, 0.32, 0, 0, 0, 0.04).caixa(terraVaso, 1.05, 0.02, 0.23, 0, 0.19, 0, 0.005);
      for (let k = 0; k < 5; k++) chao.poe(folhaVaso, new IcosahedronGeometry(0.105 + acaso(i * 7 + k) * 0.05, 2), -0.42 + k * 0.21, 0.27 + acaso(i + k * 3) * 0.05, 0);
      if (i % 2) chao.em(x + 1.15, z1 + 0.42).caixa(t0.grafite, 0.62, 0.03, 0.2, 0, 0.14, 0, 0.012).caixa(t0.aco, 0.03, 0.14, 0.16, -0.24, 0, 0, 0.008).caixa(t0.aco, 0.03, 0.14, 0.16, 0.24, 0, 0, 0.008);
    }
    for (const s2 of [-1, 1]) for (const dx of [0.45, 1.15]) chao.em(x1 + dx, portao + s2 * 1.12).cil(t0.acento, 0.035, 0.3, 0, 0, 0, "y", 0.035, 16).cil(t0.grafite, 0.037, 0.05, 0, 0.17, 0, "y", 0.037, 16);
    this.estoque(chao, portao);
    chao.fechar(g, kit);

    // Chaminé atrás do galpão: solta vapor enquanto o CI roda e fumaça escura quando a main quebra.
    const chX = x1 - 2.2, chZ = z0 - 1.1;
    this.chamine = new Vector3(chX, 3.35, chZ);
    for (const [y, h, r, rgb] of [[1.5, 3.2, 0.34, m.parede], [2.75, 0.34, 0.36, p.lane], [3.2, 0.12, 0.4, [0.24, 0.26, 0.3] as Rgb]] as const) {
      const t = new Mesh(kit.own(new CylinderGeometry(r * 0.88, r, h, 24)), kit.matte(rgb));
      t.position.set(chX, y, chZ);
      t.castShadow = true;
      g.add(t);
    }

    // O caminhão da doca: sai quando algo entra na main.
    this.doca = { x: x1 + 0.42, z: portao };
    montarCaminhao(this.caminhao, kit, this.tinta, m.vidro);
    this.caminhao.position.set(this.doca.x, 0, this.doca.z);
    g.add(this.caminhao);
    for (const cor of [m.carros[0]!, m.carros[1]!, m.carros[2]!]) { const c = new Group(); montarCarro(c, kit, this.tinta, kit.matte(cor, { roughness: 0.3, metalness: 0.1 })); this.carros.push(c); g.add(c); }

    const plano = kit.own(new PlaneGeometry(1, 1)), textura = kit.canvasTexture(halo());
    const soma = kit.own(new MeshBasicMaterial({ map: textura, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.brilhos = kit.own(new Pool(g, plano, soma, { colours: true, order: 4 }));
    this.fumaca = kit.own(new Pool(g, kit.own(new IcosahedronGeometry(1, 2)), kit.own(new MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.55, depthWrite: false })), { colours: true, order: 3 }));
  }

  private verde(kit: Kit, X0: number, X1: number, Z0: number, Z1: number, ruaX: number, ruaZ: number): void {
    const { x0, x1, z0, z1 } = this.l.bounds, m = this.p.mundo, troncos: Matrix4[] = [], copas: Matrix4[] = [], pinhos: Matrix4[] = [], cores: Rgb[] = [], coresP: Rgb[] = [], moitas: Matrix4[] = [], coresM: Rgb[] = [];
    const livre = (x: number, z: number) => !(x > x0 - 0.9 && x < x1 + RUA.lateral && z > z0 - 0.9 && z < z1 + RUA.centro) && Math.abs(z - ruaZ) > RUA.largura / 2 + 0.5 && Math.abs(x - ruaX) > RUA.largura / 2 + 0.5;
    for (let i = 0; i < 90; i++) {
      const x = X0 + 0.7 + acaso(i) * (X1 - X0 - 1.4), z = Z0 + 0.7 + acaso(i + 500) * (Z1 - Z0 - 1.4), k = 0.7 + acaso(i + 900) * 0.6, cor = m.folhas[Math.floor(acaso(i + 77) * m.folhas.length)]!;
      if (!livre(x, z)) continue;
      // Na frente e à direita as árvores são baixas, para não tapar o galpão.
      const perto = z > z1 || x > x1 + 3, alto = perto ? 0.62 * k : 1.05 * k;
      if (acaso(i + 40) < 0.3) { moitas.push(at(x, 0.02, z, 0, [0.24 * k, 0.2 * k, 0.24 * k])); coresM.push(cor); continue; }
      troncos.push(at(x, alto * 0.3, z, 0, [0.05 * k, alto * 0.7, 0.05 * k]));
      if (acaso(i + 13) > 0.45) { copas.push(at(x, alto * 0.95, z, acaso(i) * 6, [0.42 * k, 0.48 * k, 0.42 * k]), at(x + 0.16 * k, alto * 0.78, z + 0.12 * k, acaso(i) * 3, [0.28 * k, 0.28 * k, 0.28 * k])); cores.push(cor, cor); }
      else { pinhos.push(at(x, alto * 0.8, z, 0, [0.42 * k, 0.75 * k, 0.42 * k]), at(x, alto * 1.25, z, 0, [0.3 * k, 0.6 * k, 0.3 * k])); coresP.push(cor, cor); }
    }
    const folha = () => kit.matte(null, { roughness: 1, flatShading: false });
    for (const q of [kit.instanced(kit.own(new CylinderGeometry(1, 1.2, 1, 7)), kit.matte(m.tronco), troncos), kit.instanced(kit.own(new IcosahedronGeometry(1, 2)), folha(), copas, cores), kit.instanced(kit.own(new ConeGeometry(1, 1, 14)), folha(), pinhos, coresP), kit.instanced(kit.own(new IcosahedronGeometry(1, 2)), folha(), moitas, coresM)]) if (q) this.grupo.add(q);
  }

  /** Um merge entrou: o caminhão parte, se não estiver na rua. */
  parte(t: number): void { if (this.partida < 0) this.partida = t; }

  desenhar(t: number, luz: number, parado: boolean, estado: { ci: boolean; quebrada: boolean; focos: readonly { x: number; y: number; z: number; r: number; cor: Rgb }[] }): void {
    this.brilhos.begin();
    const forca = (rgb: Rgb, k: number): Rgb => [rgb[0] * k * luz, rgb[1] * k * luz, rgb[2] * k * luz];
    for (const f of estado.focos) this.brilhos.push(disco(f.x, f.y, f.z, f.r), forca(f.cor, 0.5));
    this.dirigir(t, parado);
    this.transito(t, parado);
    this.brilhos.end();
    this.fumaca.begin();
    if ((estado.ci || estado.quebrada) && !parado) for (let i = 0; i < 7; i++) {
      const k = (t * 0.16 + i / 7) % 1, r = 0.16 + k * 0.62, some = Math.min(1, (1 - k) * 2.4), tom = estado.quebrada ? 0.2 : 0.96;
      this.fumaca.push(at(this.chamine.x + k * 1.5 + Math.sin(i * 2 + t * 0.5) * 0.12, this.chamine.y + k * 2.1, this.chamine.z - k * 0.5, i, [r * some, r * some, r * some]), [tom, tom, tom]);
    }
    this.fumaca.end();
  }

  /** Doca, rua da direita, some no fundo e volta de ré à doca. */
  private dirigir(t: number, parado: boolean): void {
    const c = this.caminhao, { x, z } = this.doca, ruaX = this.l.bounds.x1 + RUA.lateral, fim = this.l.bounds.z0 - MARGEM.fundo + 0.9, k = this.partida < 0 || parado ? 0 : (t - this.partida) / 10;
    if (k >= 1) this.partida = -1;
    const suave = (a: number, b: number) => { const s = Math.min(1, Math.max(0, (k - a) / (b - a))); return s * s * (3 - 2 * s); };
    const avanca = suave(0, 0.2), curva = suave(0.14, 0.26), sobe = suave(0.18, 0.5), volta = suave(0.72, 1), some = k > 0.5 && k < 0.72;
    c.visible = !some;
    if (k < 0.6) { c.position.set(x + (ruaX - x) * avanca, 0, z + (fim - z) * sobe); c.rotation.y = curva * (Math.PI / 2); }
    else { c.position.set(ruaX + (x - ruaX) * volta, 0, z); c.rotation.y = 0; }
    if (this.p.dark && !some && k > 0) { const a = c.rotation.y, fx = c.position.x + Math.cos(a) * 3.3, fz = c.position.z - Math.sin(a) * 3.3; this.brilhos.push(disco(fx, 0.35, fz, 0.9), [1, 0.86, 0.6]); }
  }
  /** Carros na rua da frente: a mão de ida e a de volta. */
  private transito(t: number, parado: boolean): void {
    this.rua.andar(t, parado);
    const { x0, x1, z1 } = this.l.bounds, de = x0 - MARGEM.esq + 0.9, ate = x1 + RUA.lateral - 1.6;
    this.carros.forEach((c, i) => {
      const volta = i === 1, f = this.rua.faixas[volta ? 1 : 0]!, s = f.carros[i >> 1]!.s, x = volta ? ate - s : de + s, ponta = Math.min(1, (Math.min(s, f.L - s) / f.L) * 16);
      c.position.set(x, -0.02, z1 + RUA.centro + (volta ? -1 : 1) * RUA.largura * 0.25);
      c.rotation.y = volta ? Math.PI : 0;
      c.scale.setScalar(Math.max(0.001, ponta));
      if (this.p.dark && ponta > 0.9) this.brilhos.push(disco(x + (volta ? -0.62 : 0.62), 0.16, c.position.z, 0.55), [0.75, 0.64, 0.44]);
    });
  }

  /** Porta-paletes e volumes soltos: o fundo do galpão deixa de ser parede nua. */
  private estoque(lote: Lote, portao: number): void {
    const { x0, x1, z0 } = this.l.bounds, t = this.tinta, papelao = this.papelao;
    // Do lado de fora, atrás da doca.
    for (let i = 0; i < 3; i++) lote.em(x1 + 0.75 + i * 0.62, portao - 1.75).caixa(t.grafite, 0.5, 0.05, 0.5, 0, 0, 0, 0.01).caixa(papelao, 0.44, 0.2 + (i % 2) * 0.16, 0.44, 0, 0.05, 0, 0.015);
    // Lá dentro, encostados na parede entre as placas.
    const vaos = this.l.zones.filter((z) => z.id === "bench" || z.id === "review" || z.id === "merge");
    for (const z of vaos) for (const lado of [-1, 1]) {
      const x = (z.x0 + z.x1) / 2 + lado * ((z.x1 - z.x0) / 2 - 0.36);
      if (x < x0 + 0.5) continue;
      lote.em(x, z0 + 0.36).caixa(t.grafite, 0.56, 0.05, 0.42, 0, 0, 0, 0.01);
      if (lado < 0) lote.caixa(papelao, 0.24, 0.2, 0.3, -0.13, 0.05, 0, 0.014).caixa(papelao, 0.24, 0.26, 0.3, 0.13, 0.05, 0.02, 0.014).caixa(papelao, 0.22, 0.16, 0.26, -0.12, 0.25, 0, 0.014);
      else for (const [dx, h] of [[-0.14, 0.34], [0.13, 0.34]] as const) lote.cil(t.branco, 0.11, h, dx, 0.05, 0).cil(t.acento, 0.112, 0.05, dx, 0.2, 0).cil(t.grafite, 0.06, 0.02, dx, 0.39, 0);
    }
  }

  get andando(): boolean { return this.partida >= 0; }
}
