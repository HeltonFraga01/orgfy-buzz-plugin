// FM8-MIRANTE-E-TORRE: a linha da fábrica em miniatura, em cada andar da torre. Mesmas estações, mesmas peças e mesmos números.
import { AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, type Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, Vector3 } from "three";
import type { Rgb } from "../codeden-floor/oklch";
import { barra, corDaCaixa, cotovelo } from "../codeden-floor/floor/caixas";
import { Kit, Pool, canvasOf } from "../codeden-floor/floor/kit";
import type { FloorPalette } from "../codeden-floor/floor/palette";
import { type Forma, pecaDoTipo } from "../codeden-floor/floor/pecas";
import { type Caixa, type Esteira, ZONA_DO_LUGAR, numerosDaLinha } from "../codeden-floor/scene/esteira";

/** A esteira do andar: centro em z, topo em y, e o x de cada estação, na ordem do processo. */
export const ESTEIRA_Z = 1.9, TOPO = 0.25, TRILHO_Y = 1.32;
export const xDaEstacao = (i: number): number => -3.15 + i * 1.0;
const LADO = 0.3, POR_ESTACAO = 8, VOLTA_S = 3.4, IDA_S = 2.2;
export interface NoAndar { caixa: Caixa; estacao: number; pos: { x: number; y: number; z: number }; de: number | null }

/** Onde cada caixa fica no andar: quatro por camada, duas camadas por estação; o resto só conta no número. */
export function caixasDoAndar(e: Esteira, antes: ReadonlyMap<string, number> = new Map()): NoAndar[] {
  const ordem = numerosDaLinha(e, 0).map((z) => z.id), usados = new Map<number, number>();
  // Da main, as mais novas.
  const daMain = e.caixas.filter((c) => c.lugar === "main").slice(-POR_ESTACAO);
  return [...e.caixas.filter((c) => c.lugar !== "main"), ...daMain].flatMap((caixa) => {
    const estacao = ordem.indexOf(ZONA_DO_LUGAR[caixa.lugar]), i = usados.get(estacao) || 0, de = antes.get(caixa.id);
    usados.set(estacao, i + 1);
    if (i >= POR_ESTACAO) return [];
    return [{ caixa, estacao, de: de !== undefined && de !== estacao ? de : null, pos: { x: xDaEstacao(estacao) + (i % 2 ? 0.2 : -0.2), y: TOPO + Math.floor(i / 4) * LADO * 0.82, z: ESTEIRA_Z + (i % 4 < 2 ? 0.2 : -0.2) } }];
  });
}

/** O ponto de uma caixa que muda de estação: para a frente, pela esteira; para trás, pelo trilho do alto. */
export function caminho(c: NoAndar, segundos: number): { x: number; y: number; z: number; andando: boolean; noAlto: boolean } {
  if (c.de === null) return { ...c.pos, andando: false, noAlto: false };
  const volta = c.estacao < c.de, k = Math.min(1, Math.max(0, segundos / (volta ? VOLTA_S : IDA_S))), x0 = xDaEstacao(c.de);
  if (k >= 1) return { ...c.pos, andando: false, noAlto: false };
  if (!volta) return { x: x0 + (c.pos.x - x0) * k, y: TOPO + (c.pos.y - TOPO) * k, z: ESTEIRA_Z + (c.pos.z - ESTEIRA_Z) * k, andando: true, noAlto: false };
  const sobe = Math.min(1, k / 0.25), corre = Math.min(1, Math.max(0, (k - 0.25) / 0.5)), desce = Math.max(0, (k - 0.75) / 0.25), alto = TRILHO_Y - 0.42;
  return { x: x0 + (c.pos.x - x0) * corre, y: desce > 0 ? alto + (c.pos.y - alto) * desce : TOPO + (alto - TOPO) * sobe, z: ESTEIRA_Z + (c.pos.z - ESTEIRA_Z) * desce, andando: true, noAlto: true };
}

const bloco = (x: number, y: number, z: number, w: number, h: number, d: number) => new Matrix4().makeScale(w, h, d).setPosition(x, y, z);

/** O letreiro na frente da esteira: nome e número de cada estação. */
function letreiro(e: Esteira | null, comAgente: number, p: FloorPalette): HTMLCanvasElement {
  const c = canvasOf(2160, 60), g = c.getContext("2d");
  if (!g) return c;
  g.fillStyle = "#0d1016";
  g.fillRect(0, 0, 2160, 60);
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (!e) { g.fillStyle = "#94a3b8"; g.font = "500 30px -apple-system, sans-serif"; g.fillText("Sem repositório no Forgejo: não há linha para mostrar", 1080, 31); return c; }
  numerosDaLinha(e, comAgente).forEach(({ nome, total, alerta }, i) => {
    g.fillStyle = alerta ? "#ff7a70" : total ? "#f5f3ee" : "#6b7280";
    g.font = "700 34px -apple-system, sans-serif";
    const larg = g.measureText(String(total)).width;
    g.font = "500 25px -apple-system, sans-serif";
    const todo = larg + 10 + g.measureText(nome).width, x = 240 * i + 120 - todo / 2;
    g.textAlign = "left";
    g.fillText(nome, x + larg + 10, 32);
    g.font = "700 34px -apple-system, sans-serif";
    g.fillText(String(total), x, 31);
    if (i) { g.fillStyle = `rgb(${p.lane.map((v) => Math.round(v * 255)).join(",")})`; g.fillRect(240 * i - 1, 14, 2, 32); }
  });
  return c;
}

export class LinhaDoAndar {
  readonly itens: NoAndar[];
  private readonly kit = new Kit();
  private readonly pools: Record<Forma | "metal" | "luz", Pool>;
  private pronta = false;

  constructor(grupo: Group, private readonly e: Esteira | null, comAgente: number, private readonly p: FloorPalette, antes: ReadonlyMap<string, number>) {
    const k = this.kit, cubo = k.own(new BoxGeometry(1, 1, 1)), fosco = k.own(new MeshStandardMaterial({ roughness: 0.7 })), novo = (g: BoxGeometry | SphereGeometry | CylinderGeometry | ConeGeometry) => new Pool(grupo, k.own(g), fosco, { colours: true, cast: true });
    this.pools = {
      cubo: new Pool(grupo, cubo, fosco, { colours: true, cast: true }), esfera: novo(new SphereGeometry(0.5, 12, 9)), cilindro: novo(new CylinderGeometry(0.5, 0.5, 1, 12)), cone: novo(new ConeGeometry(0.5, 1, 14)),
      metal: new Pool(grupo, cubo, k.own(new MeshStandardMaterial({ roughness: 0.35, metalness: 0.3 })), { colours: true, cast: true }),
      luz: new Pool(grupo, cubo, k.own(new MeshBasicMaterial({ transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false })), { colours: true, order: 2 }),
    };
    this.itens = e ? caixasDoAndar(e, antes) : [];
    const placa = new Mesh(k.own(new PlaneGeometry(9, 0.25)), k.own(new MeshBasicMaterial({ map: k.canvasTexture(letreiro(e, comAgente, p)) })));
    placa.position.set(xDaEstacao(4), 0.125, ESTEIRA_Z + 0.475);
    grupo.add(placa);
  }

  /** Redesenha só enquanto algo se mexe. `t` são os segundos desde que o andar foi montado. */
  desenhar(t: number, parado: boolean): void {
    const seg = parado ? 99 : t, pontos = this.itens.map((c) => caminho(c, seg)), rodando = this.itens.some((c) => c.caixa.lugar === "rodando");
    if (this.pronta && !pontos.some((q) => q.andando) && (!rodando || parado)) return;
    this.pronta = !pontos.some((q) => q.andando);
    const { p, pools } = this;
    for (const q of Object.values(pools)) q.begin();
    if (this.e) this.maquinas(t, pontos, rodando);
    this.itens.forEach(({ caixa }, i) => {
      const { x, y, z, noAlto } = pontos[i]!, papel = caixa.cor === "papel";
      if (!papel) {
        pools.cubo.push(bloco(x, y + LADO * 0.4, z, LADO, LADO * 0.8, LADO), p.wood);
        pools.cubo.push(bloco(x, y + LADO * 0.44, z, LADO + 0.012, LADO * 0.28, LADO + 0.012), corDaCaixa(caixa.cor, p));
      }
      if (papel || (caixa.tipo && caixa.lugar !== "main")) {
        const lado = LADO * (papel ? 0.95 : 0.55), onde = new Matrix4().makeRotationY(Math.PI / 4).scale(new Vector3(lado, lado, lado)).setPosition(x, y + (papel ? 0 : LADO * 0.8), z);
        for (const { forma, m, cor } of pecaDoTipo(caixa.tipo)) pools[forma].push(new Matrix4().multiplyMatrices(onde, m), cor);
        if (papel && caixa.urgente) pools.luz.push(bloco(x, y + 0.012, z, LADO * 1.2, 0.03, LADO * 1.2), [1, 0.16, 0.12]);
      }
      if (noAlto) { pools.metal.push(bloco(x, TRILHO_Y - 0.03, ESTEIRA_Z, 0.32, 0.12, 0.22), p.chrome); pools.metal.push(bloco(x, (TRILHO_Y + y + LADO * 0.8) / 2, z, 0.02, Math.max(0.02, TRILHO_Y - y - LADO * 0.8), 0.02), p.steel); }
    });
    for (const q of Object.values(pools)) q.end();
  }

  private maquinas(t: number, pontos: ReturnType<typeof caminho>[], rodando: boolean): void {
    const { p, pools } = this, claro = p.chrome, acento = p.lane;
    // Trilho da volta, do conserto à revisão.
    for (const s of [-0.08, 0.08]) pools.metal.push(bloco((xDaEstacao(2) + xDaEstacao(6)) / 2, TRILHO_Y + 0.05, ESTEIRA_Z + s, xDaEstacao(6) - xDaEstacao(2) + 0.6, 0.035, 0.025), p.steel);
    for (const i of [2, 4, 6]) pools.metal.push(bloco(xDaEstacao(i) + 0.5, (TRILHO_Y + 0.07) / 2, ESTEIRA_Z - 0.56, 0.05, TRILHO_Y + 0.07, 0.05), p.steel, ), pools.metal.push(bloco(xDaEstacao(i) + 0.5, TRILHO_Y + 0.08, ESTEIRA_Z - 0.26, 0.05, 0.04, 0.64), p.steel);
    // Um braço por estação, atrás da esteira; acompanha a caixa que passa por ele.
    for (let i = 0; i < 9; i++) {
      const x = xDaEstacao(i) + 0.46, z = ESTEIRA_Z - 0.66, passa = pontos.find((q) => q.andando && !q.noAlto && Math.abs(q.x - x) < 0.5);
      const ombro = { x, y: 0.36, z }, garra = passa ? { x: passa.x, y: passa.y + LADO + 0.02, z: passa.z - 0.05 } : { x: x - 0.04, y: 0.74, z: z + 0.36 }, meio = cotovelo(ombro, garra);
      pools.metal.push(bloco(x, 0.18, z, 0.14, 0.36, 0.14), claro);
      pools.metal.push(barra(ombro, meio, 0.075), claro);
      pools.metal.push(barra(meio, garra, 0.055), claro);
      for (const [q, r] of [[ombro, 0.15], [meio, 0.12]] as const) pools.esfera.push(bloco(q.x, q.y, q.z, r, r, r), acento);
      pools.metal.push(bloco(garra.x, garra.y - 0.03, garra.z, 0.16, 0.05, 0.07), p.sign);
    }
    // CI: o túnel e o leitor.
    const xc = xDaEstacao(5);
    for (const s of [-0.43, 0.43]) pools.cubo.push(bloco(xc + s, 0.6, ESTEIRA_Z, 0.06, 0.74, 0.96), p.sign);
    pools.cubo.push(bloco(xc, 0.99, ESTEIRA_Z, 0.92, 0.07, 0.96), p.sign);
    pools.luz.push(bloco(xc, 0.99, ESTEIRA_Z + 0.485, 0.8, 0.035, 0.012), rodando ? p.lamp.amber : ([acento[0] * 0.3, acento[1] * 0.3, acento[2] * 0.3] as Rgb));
    if (rodando) pools.luz.push(bloco(xc + Math.sin(t * 2.4) * 0.34, 0.6, ESTEIRA_Z, 0.03, 0.66, 0.9), p.glass);
  }

  dispose(): void {
    for (const q of Object.values(this.pools)) q.dispose();
    this.kit.dispose();
  }
}
