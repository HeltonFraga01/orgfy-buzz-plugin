// FM8-LINHA: desenha as caixas e as máquinas que se mexem: correia, braços, carro do trilho, leitor do CI e giroflex. Quem move as caixas é `linha.ts`.
import { AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, type Group, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, type Shape, SphereGeometry, Vector3 } from "three";
import type { Rgb } from "../oklch";
import { type Caixa, type CorCaixa, type Esteira, LADO_CAIXA, type Ponto, TRILHO, baseDoBraco, maquinas, meio, naBeira } from "../scene/esteira";
import { type WorkshopLayout, type ZoneId } from "../scene/layout";
import { corDoTipo } from "../scene/tipos";
import { Kit, Pool } from "./kit";
import { Linha } from "./linha";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FloorPalette } from "./palette";
import { type Forma, pecaDoTipo } from "./pecas";
import { ELO, OMBRO, Robos } from "./robo";
import { TUNEL } from "./transporte";
import { chapa, extrudar } from "./lote";

export const corDaCaixa = (cor: CorCaixa, p: FloorPalette): Rgb => ({ papel: p.paper, espera: p.lamp.amber, rodando: p.blueprint, verde: p.lamp.green, vermelho: p.lamp.red })[cor];
const GIRO = 4.2;
/** O conserto recebe pelo trilho e devolve pela esteira, por isso também tem braço. */
export const COM_BRACO: readonly ZoneId[] = ["intake", "pronto", "conserto", "bench", "fila", "ci", "review", "merge", "ship"];

/** Cor de cada giroflex: vermelho no conserto com PR reprovado; no semáforo, vermelho se a main quebrou e verde se há aprovado para entrar. */
export function giroflex(caixas: readonly Caixa[], main: Esteira["main"]): { conserto: "vermelho" | null; semaforo: "vermelho" | "verde" | null } {
  return { conserto: caixas.some((c) => c.lugar === "conserto" && c.cor === "vermelho") ? "vermelho" : null, semaforo: main === "vermelha" ? "vermelho" : caixas.some((c) => c.lugar === "aprovado") ? "verde" : null };
}

/** Cotovelo de um braço de dois elos iguais entre o ombro e a garra, dobrado para cima. */
export function cotovelo(ombro: Ponto, garra: Ponto): Ponto {
  const dx = garra.x - ombro.x, dy = garra.y - ombro.y, dz = garra.z - ombro.z, plano = Math.hypot(dx, dz) || 0.001, d = Math.min(2 * ELO - 0.02, Math.hypot(plano, dy) || 0.001);
  const alto = Math.sqrt(Math.max(0, ELO * ELO - (d / 2) ** 2)), nx = -dy / d, ny = plano / d;
  return { x: (ombro.x + garra.x) / 2 + (dx / plano) * nx * alto, y: (ombro.y + garra.y) / 2 + Math.abs(ny) * alto, z: (ombro.z + garra.z) / 2 + (dz / plano) * nx * alto };
}

const CIMA = new Vector3(0, 1, 0);
/** Uma barra entre dois pontos. */
export function barra(a: Ponto, b: Ponto, grossura: number): Matrix4 {
  const eixo = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z), comprimento = eixo.length() || 0.001;
  return new Matrix4().compose(new Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), new Quaternion().setFromUnitVectors(CIMA, eixo.normalize()), new Vector3(grossura, comprimento, grossura));
}
const bloco = (x: number, y: number, z: number, w: number, h: number, d: number) => new Matrix4().makeScale(w, h, d).setPosition(x, y, z);

export class Caixas {
  private readonly kit = new Kit();
  private readonly corpo: Pool;
  private readonly fita: Pool;
  private readonly metal: Pool;
  private readonly brilho: Pool;
  private readonly junta: Pool;
  private readonly luz: Pool;
  private readonly peca: Record<Forma, Pool>;
  private readonly facho: Pool;
  private readonly robos: Robos;
  private readonly anel: Pool;
  private readonly todos: Pool[];
  readonly linha = new Linha();
  private readonly garras = new Map<ZoneId, Ponto>();
  private layout: WorkshopLayout | null = null;
  private sinais: ReturnType<typeof giroflex> = { conserto: null, semaforo: null };
  private main: Esteira["main"] = null;

  constructor(grupo: Group) {
    const cubo = this.kit.own(new RoundedBoxGeometry(1, 1, 1, 2, 0.07)), fosco = this.kit.own(new MeshStandardMaterial({ roughness: 0.75 })), polido = this.kit.own(new MeshStandardMaterial({ roughness: 0.35, metalness: 0.25 }));
    const aceso = this.kit.own(new MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
    const cone = this.kit.own(new ConeGeometry(0.2, 0.95, 14, 1, true));
    cone.translate(0, -0.475, 0);
    cone.rotateZ(Math.PI / 2);
    this.corpo = new Pool(grupo, cubo, fosco, { colours: true, cast: true });
    this.fita = new Pool(grupo, cubo, fosco, { colours: true });
    this.metal = new Pool(grupo, cubo, polido, { colours: true, cast: true });
    this.junta = new Pool(grupo, this.kit.own(new SphereGeometry(0.5, 14, 10)), polido, { colours: true, cast: true });
    this.brilho = new Pool(grupo, cubo, aceso, { colours: true, order: 2 });
    this.luz = new Pool(grupo, this.kit.own(new CylinderGeometry(0.075, 0.085, 0.13, 16)), this.kit.own(new MeshBasicMaterial()), { colours: true });
    this.facho = new Pool(grupo, cone, this.kit.own(new MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })), { colours: true, order: 3 });
    this.peca = {
      cubo: new Pool(grupo, cubo, fosco, { colours: true, cast: true }), esfera: new Pool(grupo, this.kit.own(new SphereGeometry(0.5, 16, 12)), fosco, { colours: true, cast: true }),
      cilindro: new Pool(grupo, this.kit.own(new CylinderGeometry(0.5, 0.5, 1, 16)), fosco, { colours: true, cast: true }), cone: new Pool(grupo, this.kit.own(new ConeGeometry(0.5, 1, 18)), fosco, { colours: true, cast: true }),
    };
    this.robos = new Robos(grupo, this.kit);
    const aro = chapa(TUNEL.boca + 0.035, TUNEL.bocaH + 0.035, 0.115) as Shape;
    aro.holes.push(chapa(TUNEL.boca - 0.005, TUNEL.bocaH - 0.005, 0.098));
    this.anel = new Pool(grupo, this.kit.own(extrudar(aro, 0.012, 0, 12)), this.kit.own(new MeshBasicMaterial()), { colours: true });
    this.todos = [this.anel, ...Object.values(this.peca), this.corpo, this.fita, this.metal, this.junta, this.brilho, this.luz, this.facho];
  }

  atualizar(layout: WorkshopLayout, e: Esteira, parado: boolean, mesas: ReadonlyMap<string, Ponto>): void {
    if (this.layout !== layout) this.garras.clear();
    this.layout = layout;
    this.main = e.main;
    this.linha.atualizar(layout, [...e.caixas, ...(e.comAgente ?? []).filter((c) => mesas.has(c.id))], parado, mesas);
  }

  /** Parada de verdade quando nada anda e nenhum CI roda: aí a tela não gasta bateria. */
  animando(): boolean {
    return this.linha.ocupada() || Boolean(this.sinais.conserto || this.sinais.semaforo) || this.rodando() > 0;
  }

  /** Só conta a caixa que já está dentro da máquina. */
  rodando(): number {
    return [...this.linha.cena.values()].filter((c) => c.onde === "ci" && c.caixa.lugar === "rodando").length;
  }

  passo(t: number, parado: boolean): void {
    this.linha.passo(t, parado);
    // A luz acende quando a caixa chega, e não quando o dado muda.
    this.sinais = giroflex([...this.linha.cena.values()].filter((c) => this.linha.noLugar(c)).map((c) => c.caixa), this.main);
  }

  /** A peça do tipo, virada para a câmera. */
  private montar(tipo: Caixa["tipo"], x: number, y: number, z: number, lado: number, tom: (c: Rgb) => Rgb): void {
    const onde = new Matrix4().makeRotationY(Math.PI / 4).scale(new Vector3(lado, lado, lado)).setPosition(x, y, z);
    for (const { forma, m, cor } of pecaDoTipo(tipo)) this.peca[forma].push(new Matrix4().multiplyMatrices(onde, m), tom(cor));
  }

  /** Card que ainda não virou PR: a peça sobre uma base com a luz do tipo; o urgente (p0) tem a base acesa em vermelho. */
  private card(caixa: Caixa, x: number, y: number, z: number, lado: number, tom: (c: Rgb) => Rgb, luz: number): void {
    const base = lado * 1.16;
    this.metal.push(bloco(x, y + 0.014, z, base, 0.028, base), tom([0.13, 0.14, 0.17]));
    if (luz === 1) this.brilho.push(bloco(x, y + 0.014, z, base + 0.025, caixa.urgente ? 0.036 : 0.012, base + 0.025), caixa.urgente ? [1, 0.16, 0.12] : corDoTipo(caixa.tipo));
    this.montar(caixa.tipo, x, y + 0.028, z, lado, tom);
  }

  private girar(x: number, y: number, z: number, cor: Rgb | null, apagada: Rgb, t: number, tamanho: number): void {
    this.luz.push(new Matrix4().makeScale(tamanho, tamanho, tamanho).setPosition(x, y, z), cor ?? [apagada[0] * 0.5, apagada[1] * 0.5, apagada[2] * 0.5]);
    if (cor) for (const meia of [0, Math.PI]) this.facho.push(new Matrix4().makeRotationY(t * GIRO + meia).scale(new Vector3(tamanho, tamanho, tamanho)).setPosition(x, y, z), cor);
  }

  private braco(l: WorkshopLayout, id: ZoneId, p: FloorPalette, tom: (c: Rgb) => Rgb, parado: boolean): void {
    const base = baseDoBraco(l, id), segura = this.linha.noBraco(id), beira = naBeira(l, id);
    const alvo: Ponto = segura ? { x: segura.pos.x, y: segura.pos.y + LADO_CAIXA + 0.03, z: segura.pos.z } : { x: beira.x + 0.12, y: 0.78, z: base.z };
    const antes = this.garras.get(id) ?? alvo, k = parado ? 1 : segura ? 0.35 : 0.08;
    const garra = { x: antes.x + (alvo.x - antes.x) * k, y: antes.y + (alvo.y - antes.y) * k, z: antes.z + (alvo.z - antes.z) * k };
    this.garras.set(id, garra);
    const punho = { x: garra.x, y: garra.y + 0.01, z: garra.z };
    this.robos.por(base, cotovelo({ x: base.x, y: OMBRO, z: base.z }, punho), punho, tom(p.lane));
  }

  desenhar(p: FloorPalette, t: number, luz: number, parado: boolean): void {
    const tom = (rgb: Rgb): Rgb => [rgb[0] * luz, rgb[1] * luz, rgb[2] * luz], giro = parado ? 0.6 : t;
    for (const q of this.todos) q.begin();
    this.robos.begin();
    for (const { caixa, pos: { x, y, z } } of this.linha.cena.values()) {
      const alto = LADO_CAIXA * 0.8, cor = corDaCaixa(caixa.cor, p);
      if (caixa.cor === "papel") { this.card(caixa, x, y, z, LADO_CAIXA * (caixa.lugar === "ideia" ? 0.84 : 1.15), tom, luz); continue; }
      this.corpo.push(bloco(x, y + alto / 2, z, LADO_CAIXA, alto, LADO_CAIXA), tom(p.wood));
      this.fita.push(bloco(x, y + alto * 0.55, z, LADO_CAIXA + 0.012, alto * 0.34, LADO_CAIXA + 0.012), tom(cor));
      this.fita.push(bloco(x, y + alto + 0.002, z, LADO_CAIXA * 0.34, 0.012, LADO_CAIXA + 0.014), tom(cor));
      if (caixa.tipo && caixa.lugar !== "main") this.montar(caixa.tipo, x, y + alto, z, LADO_CAIXA * 0.6, tom);
    }
    const l = this.layout;
    if (l && luz === 1) this.maquinas(l, p, giro, parado, tom);
    for (const q of this.todos) q.end();
    this.robos.end();
  }

  private maquinas(l: WorkshopLayout, p: FloorPalette, giro: number, parado: boolean, tom: (c: Rgb) => Rgb): void {
    for (const id of COM_BRACO) this.braco(l, id, p, tom, parado);
    // Carros do trilho: um por caixa pendurada; sem nenhuma, um espera na ponta da revisão.
    const pendurados = this.linha.noTrilho();
    for (const c of pendurados.length ? pendurados : [null]) {
      const x = c ? c.pos.x : meio(l, "review"), z = TRILHO.z;
      this.metal.push(bloco(x, TRILHO.y + 0.2, z, 0.36, 0.13, 0.24), tom(p.chrome));
      this.brilho.push(bloco(x, TRILHO.y + 0.2, z + 0.125, 0.22, 0.03, 0.01), c ? p.lamp.amber : p.lane);
      if (!c) continue;
      const topo = c.pos.y + LADO_CAIXA * 0.8;
      for (const s of [-1, 1]) this.metal.push(barra({ x: x + s * 0.12, y: TRILHO.y + 0.14, z }, { x: c.pos.x + s * 0.12, y: topo, z: c.pos.z }, 0.018), tom(p.steel));
      this.metal.push(bloco(c.pos.x, topo + 0.015, c.pos.z, 0.34, 0.03, 0.2), tom(p.sign));
    }
    // CI: o leitor varre a caixa enquanto os testes rodam.
    const vagas = maquinas(l);
    vagas.forEach((m, i) => {
      const cheia = [...this.linha.cena.values()].some((c) => c.onde === "ci" && c.caixa.lugar === "rodando" && Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < 0.2);
      this.girar(m.x + 0.52, 1.17, m.z + 0.22, cheia ? p.lamp.amber : null, p.steel, giro + i, 0.7);
      this.anel.push(new Matrix4().makeTranslation(m.x, TUNEL.y, m.z + TUNEL.fundo / 2 + 0.034), cheia ? [0.45, 0.86, 1] : [0.3, 0.33, 0.38]);
      if (!cheia) return;
      const varre = m.x + Math.sin(giro * 2.4 + i * 1.7) * 0.3, alto = TUNEL.bocaH - 0.04;
      this.brilho.push(bloco(varre, TUNEL.y, m.z, 0.016, alto, 0.52), p.glass);
      this.brilho.push(bloco(varre, TUNEL.y, m.z, 0.1, alto, 0.5), [p.blueprint[0] * 0.5, p.blueprint[1] * 0.5, p.blueprint[2] * 0.5]);
    });
    const { conserto, semaforo } = this.sinais;
    this.girar(l.bay.x1, 1.0, l.bay.z0, conserto && corDaCaixa(conserto, p), p.lamp.red, giro, 1.25);
    this.girar(l.signalTower.x, 1.46, l.signalTower.z, semaforo && corDaCaixa(semaforo, p), p.steel, giro, 1.25);
  }

  ligada(): boolean { return this.animando(); }

  /** Onde a cena brilha: cada máquina trabalhando e cada giroflex aceso. */
  focos(p: FloorPalette): { x: number; y: number; z: number; r: number; cor: Rgb }[] {
    const l = this.layout;
    if (!l) return [];
    const ocupadas = maquinas(l).filter((m) => [...this.linha.cena.values()].some((c) => c.caixa.lugar === "rodando" && Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < 0.2));
    return ocupadas.flatMap((m) => [{ x: m.x, y: 0.6, z: m.z + 0.45, r: 2.1, cor: p.blueprint }, { x: m.x + 0.5, y: 1.2, z: m.z, r: 1.1, cor: p.lamp.amber }]);
  }

  alvos(): { key: string; x: number; y: number; z: number }[] {
    return [...this.linha.cena.values()].map((c) => ({ key: `caixa:${c.caixa.id}`, ...c.pos }));
  }

  dispose(): void {
    for (const q of this.todos) q.dispose();
    this.robos.dispose();
    this.kit.dispose();
  }
}
