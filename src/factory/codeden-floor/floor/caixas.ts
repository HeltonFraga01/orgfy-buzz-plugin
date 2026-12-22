// FM8-ANDAR: desenha as caixas da esteira e as faz deslizar de uma estação para a outra quando o Forgejo muda.
import { BoxGeometry, CylinderGeometry, type Group, Matrix4, MeshBasicMaterial, MeshStandardMaterial } from "three";
import type { Rgb } from "../oklch";
import { type Caixa, type CorCaixa, LADO_CAIXA, caixasNoLugar, maquinas } from "../scene/esteira";
import type { WorkshopLayout } from "../scene/layout";
import { Kit, Pool } from "./kit";
import type { FloorPalette } from "./palette";

type Ponto = { x: number; y: number; z: number };
interface EmCena { caixa: Caixa; de: Ponto; para: Ponto; inicio: number; sai: boolean }
const VIAGEM_S = 1.6;
const suave = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export const corDaCaixa = (cor: CorCaixa, p: FloorPalette): Rgb => ({ papel: p.paper, espera: p.lamp.amber, rodando: p.blueprint, verde: p.lamp.green, vermelho: p.lamp.red })[cor];

export class Caixas {
  private readonly kit = new Kit();
  private readonly corpo: Pool;
  private readonly fita: Pool;
  private readonly luz: Pool;
  private readonly cena = new Map<string, EmCena>();
  private layout: WorkshopLayout | null = null;
  private aberta = false;

  constructor(grupo: Group) {
    const cubo = this.kit.own(new BoxGeometry(1, 1, 1));
    const material = this.kit.own(new MeshStandardMaterial({ roughness: 0.75 }));
    this.corpo = new Pool(grupo, cubo, material, { colours: true, cast: true });
    this.fita = new Pool(grupo, cubo, material, { colours: true });
    this.luz = new Pool(grupo, this.kit.own(new CylinderGeometry(0.075, 0.075, 0.12, 16)), this.kit.own(new MeshBasicMaterial()), { colours: true });
  }

  /** Recebe a cena nova. Caixa que mudou de lugar viaja; a que entrou na main sai pela doca. */
  atualizar(layout: WorkshopLayout, caixas: readonly Caixa[], naMain: ReadonlySet<string>, t: number, parado: boolean): void {
    this.layout = layout;
    const agora = new Map(caixasNoLugar(layout, caixas).map((c) => [c.caixa.id, c]));
    const bancada = layout.seats.bench[0]?.desk;
    for (const [id, c] of agora) {
      const tinha = this.cena.get(id), para = { x: c.x, y: c.y, z: c.z };
      const de = tinha ? this.posicao(tinha, t) : this.aberta && bancada && c.caixa.lugar !== "pronto" ? { ...bancada, y: 0.3 } : para;
      const igual = tinha && !tinha.sai && tinha.para.x === para.x && tinha.para.z === para.z;
      this.cena.set(id, igual ? { ...tinha, caixa: c.caixa } : { caixa: c.caixa, de: parado ? para : de, para, inicio: t, sai: false });
    }
    for (const [id, c] of this.cena) {
      if (agora.has(id) || c.sai) continue;
      if (parado || !naMain.has(id)) this.cena.delete(id);
      else this.cena.set(id, { ...c, de: this.posicao(c, t), para: { x: layout.bounds.x1 + 0.8, y: 0.24, z: layout.shipDoor.z }, inicio: t, sai: true });
    }
    this.aberta = true;
  }

  private posicao(c: EmCena, t: number): Ponto {
    const k = suave(Math.min(1, Math.max(0, (t - c.inicio) / VIAGEM_S)));
    const longe = Math.hypot(c.para.x - c.de.x, c.para.z - c.de.z) > 0.01;
    const entre = (a: number, b: number) => a + (b - a) * k;
    return { x: entre(c.de.x, c.para.x), y: entre(c.de.y, c.para.y) + (longe ? Math.sin(k * Math.PI) * 0.9 : 0), z: entre(c.de.z, c.para.z) };
  }

  viajando(t: number): boolean {
    return [...this.cena.values()].some((c) => t < c.inicio + VIAGEM_S);
  }

  animando(t: number): boolean {
    return this.viajando(t) || [...this.cena.values()].some((c) => c.caixa.lugar === "rodando");
  }

  desenhar(p: FloorPalette, t: number, luz: number, parado: boolean): void {
    const tom = (rgb: Rgb, f = 1): Rgb => [rgb[0] * f * luz, rgb[1] * f * luz, rgb[2] * f * luz];
    this.corpo.begin(); this.fita.begin(); this.luz.begin();
    for (const [id, c] of this.cena) {
      if (c.sai && t >= c.inicio + VIAGEM_S) { this.cena.delete(id); continue; }
      const { x, y, z } = this.posicao(c, t), alto = LADO_CAIXA * (c.caixa.cor === "papel" ? 0.3 : 0.8), cor = corDaCaixa(c.caixa.cor, p);
      this.corpo.push(new Matrix4().makeScale(LADO_CAIXA, alto, LADO_CAIXA).setPosition(x, y + alto / 2, z), tom(c.caixa.cor === "papel" ? p.paper : p.wood));
      if (c.caixa.cor === "papel") continue;
      this.fita.push(new Matrix4().makeScale(LADO_CAIXA + 0.012, alto * 0.34, LADO_CAIXA + 0.012).setPosition(x, y + alto * 0.55, z), tom(cor));
      this.fita.push(new Matrix4().makeScale(LADO_CAIXA * 0.34, 0.012, LADO_CAIXA + 0.014).setPosition(x, y + alto + 0.002, z), tom(cor));
    }
    // A luz de cada máquina: acesa e pulsando só com um CI rodando dentro dela.
    if (this.layout) {
      const rodando = [...this.cena.values()].filter((c) => c.caixa.lugar === "rodando" && !c.sai).length;
      maquinas(this.layout).forEach((m, i) => {
        const pulso = parado ? 1 : 0.7 + 0.3 * Math.sin(t * 5 + i);
        this.luz.push(new Matrix4().makeTranslation(m.x + 0.36, 0.955, m.z), tom(i < rodando ? p.lamp.amber : p.steel, i < rodando ? pulso : 0.6));
      });
    }
    this.corpo.end(); this.fita.end(); this.luz.end();
  }

  alvos(t: number): { key: string; x: number; y: number; z: number }[] {
    return [...this.cena.values()].filter((c) => !c.sai).map((c) => ({ key: `caixa:${c.caixa.id}`, ...this.posicao(c, t) }));
  }

  dispose(): void {
    this.corpo.dispose(); this.fita.dispose(); this.luz.dispose(); this.kit.dispose();
  }
}
