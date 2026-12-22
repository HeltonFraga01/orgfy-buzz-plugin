// FM8-ANDAR: desenha as caixas da esteira, as luzes das máquinas do CI e os giroflex. Quem move as caixas é `carregadores.ts`.
import { AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, type Group, Matrix4, MeshBasicMaterial, MeshStandardMaterial } from "three";
import type { Rgb } from "../oklch";
import { type Caixa, type CorCaixa, type Esteira, LADO_CAIXA, maquinas } from "../scene/esteira";
import type { WorkshopLayout } from "../scene/layout";
import { Carregadores } from "./carregadores";
import type { FigureFrame } from "./frames";
import { Kit, Pool } from "./kit";
import type { FloorPalette } from "./palette";

export const corDaCaixa = (cor: CorCaixa, p: FloorPalette): Rgb => ({ papel: p.paper, espera: p.lamp.amber, rodando: p.blueprint, verde: p.lamp.green, vermelho: p.lamp.red })[cor];
const GIRO = 4.2;

/** Cor de cada giroflex: vermelho no conserto com PR reprovado; no semáforo, vermelho se a main quebrou e verde se há aprovado para entrar. */
export function giroflex(caixas: readonly Caixa[], main: Esteira["main"]): { conserto: "vermelho" | null; semaforo: "vermelho" | "verde" | null } {
  return { conserto: caixas.some((c) => c.lugar === "conserto" && c.cor === "vermelho") ? "vermelho" : null, semaforo: main === "vermelha" ? "vermelho" : caixas.some((c) => c.lugar === "aprovado") ? "verde" : null };
}

export class Caixas {
  private readonly kit = new Kit();
  private readonly corpo: Pool;
  private readonly fita: Pool;
  private readonly luz: Pool;
  private readonly facho: Pool;
  private readonly gente = new Carregadores();
  private layout: WorkshopLayout | null = null;
  private sinais: ReturnType<typeof giroflex> = { conserto: null, semaforo: null };

  constructor(grupo: Group) {
    const cubo = this.kit.own(new BoxGeometry(1, 1, 1)), material = this.kit.own(new MeshStandardMaterial({ roughness: 0.75 }));
    const cone = this.kit.own(new ConeGeometry(0.2, 0.95, 14, 1, true));
    cone.translate(0, -0.475, 0);
    cone.rotateZ(Math.PI / 2);
    this.corpo = new Pool(grupo, cubo, material, { colours: true, cast: true });
    this.fita = new Pool(grupo, cubo, material, { colours: true });
    this.luz = new Pool(grupo, this.kit.own(new CylinderGeometry(0.075, 0.085, 0.13, 16)), this.kit.own(new MeshBasicMaterial()), { colours: true });
    this.facho = new Pool(grupo, cone, this.kit.own(new MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })), { colours: true, order: 3 });
  }

  atualizar(layout: WorkshopLayout, e: Esteira, parado: boolean): void {
    this.layout = layout;
    this.sinais = giroflex(e.caixas, e.main);
    this.gente.atualizar(layout, e.caixas, parado);
  }

  animando(): boolean {
    return this.gente.ocupados() || Boolean(this.sinais.conserto || this.sinais.semaforo) || this.rodando() > 0;
  }

  /** Só conta a caixa que já está dentro da máquina. */
  private rodando(): number {
    return [...this.gente.cena.values()].filter((c) => c.caixa.lugar === "rodando" && c.onde === "rodando").length;
  }

  bonecos(t: number, parado: boolean): FigureFrame[] {
    this.gente.passo(t, parado);
    return this.gente.bonecos();
  }

  private girar(x: number, y: number, z: number, cor: Rgb | null, apagada: Rgb, t: number, tamanho: number): void {
    this.luz.push(new Matrix4().makeScale(tamanho, tamanho, tamanho).setPosition(x, y, z), cor ?? [apagada[0] * 0.5, apagada[1] * 0.5, apagada[2] * 0.5]);
    if (cor) for (const meia of [0, Math.PI]) this.facho.push(new Matrix4().makeRotationY(t * GIRO + meia).scale({ x: tamanho, y: tamanho, z: tamanho } as any).setPosition(x, y, z), cor);
  }

  desenhar(p: FloorPalette, t: number, luz: number, parado: boolean): void {
    const tom = (rgb: Rgb): Rgb => [rgb[0] * luz, rgb[1] * luz, rgb[2] * luz], giro = parado ? 0.6 : t;
    for (const q of [this.corpo, this.fita, this.luz, this.facho]) q.begin();
    for (const { caixa, pos: { x, y, z } } of this.gente.cena.values()) {
      const papel = caixa.cor === "papel", alto = LADO_CAIXA * (papel ? 0.3 : 0.8), cor = corDaCaixa(caixa.cor, p);
      this.corpo.push(new Matrix4().makeScale(LADO_CAIXA, alto, LADO_CAIXA).setPosition(x, y + alto / 2, z), tom(papel ? p.paper : p.wood));
      if (papel) continue;
      this.fita.push(new Matrix4().makeScale(LADO_CAIXA + 0.012, alto * 0.34, LADO_CAIXA + 0.012).setPosition(x, y + alto * 0.55, z), tom(cor));
      this.fita.push(new Matrix4().makeScale(LADO_CAIXA * 0.34, 0.012, LADO_CAIXA + 0.014).setPosition(x, y + alto + 0.002, z), tom(cor));
    }
    const l = this.layout;
    if (l && luz === 1) {
      const { conserto, semaforo } = this.sinais, rodando = this.rodando();
      this.girar(l.bay.x1, 1.0, l.bay.z0, conserto && corDaCaixa(conserto, p), p.lamp.red, giro, 1.25);
      this.girar(l.signalTower.x, 1.46, l.signalTower.z, semaforo && corDaCaixa(semaforo, p), p.steel, giro, 1.25);
      maquinas(l).forEach((m, i) => this.girar(m.x + 0.36, 0.955, m.z, i < rodando ? p.lamp.amber : null, p.steel, giro + i, 0.75));
    }
    for (const q of [this.corpo, this.fita, this.luz, this.facho]) q.end();
  }

  alvos(): { key: string; x: number; y: number; z: number }[] {
    return [...this.gente.cena.values()].map((c) => ({ key: `caixa:${c.caixa.id}`, ...c.pos }));
  }

  dispose(): void {
    for (const q of [this.corpo, this.fita, this.luz, this.facho]) q.dispose();
    this.kit.dispose();
  }
}
