// FM8-ANDAR: os ajudantes que levam as caixas. Caixa só muda de estação no colo de um deles; dentro da estação, desliza na esteira.
import type { SceneAgent } from "../scene/agents";
import { type Caixa, type LugarCaixa, caixasNoLugar, pontoDaCaixa } from "../scene/esteira";
import { DESK, type Point, type WorkshopLayout, cellAt, cellCentre } from "../scene/layout";
import { cellId, findPath, nearestFree, walkable } from "../scene/walk";
import type { FigureFrame } from "./frames";
import { footprint } from "./motion";

export type Ponto = { x: number; y: number; z: number };
/** `onde` é a estação em que a caixa está de fato; difere de `caixa.lugar` enquanto espera alguém levar. */
export interface CaixaEmCena { caixa: Caixa; pos: Ponto; destino: Ponto; onde: LugarCaixa; mao: boolean }
interface Ajudante { nome: string; casa: Point; pos: Point; caminho: Point[]; angulo: number; andou: number; fase: "livre" | "buscando" | "levando" | "voltando"; caixa: string | null; pausa: number; rumo: Ponto | null }

const PASSO = 2.7;
const ESTEIRA = 1.4;
const PAUSA_S = 0.3;
/** Com mais que isto de uma vez (app que dormiu horas), o resto vai direto para o lugar. */
const MAX_ESPERA = 9;

const agente = (nome: string): SceneAgent => ({ key: nome, role: "integrator", sessionId: null, card: null, step: null, activity: "Leva as caixas entre as estações", status: "working", blockedOn: null, failed: false, provider: null, providerId: null, model: null, progress: null, since: null, seed: nome, area: null });

export class Carregadores {
  readonly cena = new Map<string, CaixaEmCena>();
  private ajudantes: Ajudante[] = [];
  private layout: WorkshopLayout | null = null;
  private ocupado: Set<number> = new Set();
  private antes = 0;

  atualizar(layout: WorkshopLayout, caixas: readonly Caixa[], parado: boolean): void {
    const primeira = !this.layout;
    if (this.layout !== layout) {
      this.layout = layout;
      this.ocupado = new Set(Object.values(layout.seats).flat().filter((s) => !s.offFloor).flatMap((s) => footprint(layout.walk, s.stand)));
      const depoisDe = ["bench", "ci", "merge"].map((id) => ({ x: layout.zones.find((z) => z.id === id)!.x1 + 0.5, z: -1.6 }));
      this.ajudantes = depoisDe.map((casa, i) => ({ ...(this.ajudantes[i] ?? { caminho: [], angulo: 0, andou: 0, fase: "livre" as const, caixa: null, pausa: 0, rumo: null, pos: casa }), nome: `ajudante-${i + 1}`, casa }));
    }
    const agora = new Map(caixasNoLugar(layout, caixas).map((c) => [c.caixa.id, c]));
    for (const [id, { caixa, x, y, z }] of agora) {
      const destino = { x, y, z }, tinha = this.cena.get(id);
      if (tinha) Object.assign(tinha, { caixa, destino });
      else this.cena.set(id, primeira ? { caixa, destino, pos: destino, onde: caixa.lugar, mao: false } : { caixa, destino, ...this.origem(layout, caixa.lugar), mao: false });
    }
    for (const id of [...this.cena.keys()]) if (!agora.has(id)) this.cena.delete(id);
    const esperando = [...this.cena.values()].filter((c) => c.onde !== c.caixa.lugar && !c.mao);
    for (const c of parado ? this.cena.values() : esperando.slice(MAX_ESPERA)) Object.assign(c, { pos: c.destino, onde: c.caixa.lugar, mao: false });
    if (parado) for (const a of this.ajudantes) Object.assign(a, { pos: a.casa, caminho: [], fase: "livre", caixa: null });
  }

  /** De onde sai uma caixa que acabou de surgir: ideia liberada sai do palete; PR novo, da bancada; entrada na main, dos aprovados. */
  private origem(l: WorkshopLayout, lugar: LugarCaixa): { pos: Ponto; onde: LugarCaixa } {
    if (lugar === "pronto") return { pos: { x: (l.pallet.x0 + l.pallet.x1) / 2, y: 0.12, z: l.pallet.z1 - 0.2 }, onde: "main" };
    if (lugar === "main") return { pos: pontoDaCaixa(l, "aprovado", 0), onde: "aprovado" };
    const mesa = l.seats.bench[Math.min(3, l.seats.bench.length - 1)]!.desk!;
    return { pos: { x: mesa.x + 0.2, y: DESK.h, z: mesa.z + 0.05 }, onde: "pronto" };
  }

  private rota(de: Point, ate: Point): Point[] {
    const g = this.layout!.walk, inicio = cellAt(g, de), fim = nearestFree(g, cellAt(g, ate), this.ocupado);
    const celulas = fim && findPath(g, inicio, fim, this.ocupado);
    if (!celulas) return [ate];
    // Corta os degraus da grade: anda reto enquanto o caminho estiver livre.
    const pontos = celulas.map((c) => cellCentre(g, c)), livre = (a: Point, b: Point) => {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      return Array.from({ length: n }, (_, i) => cellAt(g, { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })).every((c) => walkable(g, c) && !this.ocupado.has(cellId(g, c)));
    };
    const saida: Point[] = [];
    for (let i = 0; i < pontos.length - 1; ) {
      let j = pontos.length - 1;
      while (j > i + 1 && !livre(pontos[i]!, pontos[j]!)) j--;
      saida.push(pontos[j]!);
      i = j;
    }
    return saida;
  }

  passo(t: number, parado: boolean): void {
    const dt = Math.min(0.1, Math.max(0, t - this.antes));
    this.antes = t;
    if (parado || !this.layout) return;
    for (const c of this.cena.values()) if (!c.mao && c.onde === c.caixa.lugar) {
      const d = Math.hypot(c.destino.x - c.pos.x, c.destino.y - c.pos.y, c.destino.z - c.pos.z), k = d > 0.001 ? Math.min(1, (ESTEIRA * dt) / d) : 1;
      c.pos = { x: c.pos.x + (c.destino.x - c.pos.x) * k, y: c.pos.y + (c.destino.y - c.pos.y) * k, z: c.pos.z + (c.destino.z - c.pos.z) * k };
    }
    const pegas = new Set(this.ajudantes.map((a) => a.caixa));
    for (const [id, c] of this.cena) {
      if (c.onde === c.caixa.lugar || c.mao || pegas.has(id)) continue;
      const perto = this.ajudantes.filter((a) => !a.caixa).sort((a, b) => Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) - Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z))[0];
      if (!perto) break;
      Object.assign(perto, { caixa: id, fase: "buscando", caminho: this.rota(perto.pos, c.pos) });
    }
    for (const a of this.ajudantes) this.andar(a, dt);
  }

  private andar(a: Ajudante, dt: number): void {
    const c = a.caixa ? this.cena.get(a.caixa) : undefined;
    if (a.caixa && !c) Object.assign(a, { caixa: null, fase: "voltando", caminho: this.rota(a.pos, a.casa) });
    if (a.fase === "levando" && c && a.rumo !== c.destino) Object.assign(a, { rumo: c.destino, caminho: this.rota(a.pos, c.destino) });
    if (a.pausa > 0) a.pausa -= dt;
    else {
      let resta = PASSO * dt;
      while (resta > 0 && a.caminho.length) {
        const alvo = a.caminho[0]!, dx = alvo.x - a.pos.x, dz = alvo.z - a.pos.z, d = Math.hypot(dx, dz), anda = Math.min(d, resta);
        if (d > 0.001) {
          a.pos = { x: a.pos.x + (dx / d) * anda, z: a.pos.z + (dz / d) * anda };
          this.virar(a, Math.atan2(dx, dz), dt);
        }
        a.andou += anda; resta -= anda;
        if (anda >= d - 0.001) a.caminho.shift();
        else break;
      }
      if (!a.caminho.length) this.chegar(a, c);
    }
    if (a.fase === "levando" && c) c.pos = { x: a.pos.x + Math.sin(a.angulo) * 0.3, y: 0.2, z: a.pos.z + Math.cos(a.angulo) * 0.3 };
  }

  private virar(a: Ajudante, para: number, dt: number): void {
    const falta = Math.atan2(Math.sin(para - a.angulo), Math.cos(para - a.angulo));
    a.angulo += falta * Math.min(1, dt * 12);
  }

  private chegar(a: Ajudante, c: CaixaEmCena | undefined): void {
    if (a.fase === "buscando" && c) {
      c.mao = true;
      Object.assign(a, { fase: "levando", pausa: PAUSA_S, rumo: c.destino, caminho: this.rota(a.pos, c.destino), angulo: Math.atan2(c.pos.x - a.pos.x, c.pos.z - a.pos.z) });
    } else if (a.fase === "levando" && c) {
      Object.assign(c, { mao: false, onde: c.caixa.lugar });
      Object.assign(a, { caixa: null, fase: "voltando", pausa: PAUSA_S, caminho: this.rota(a.pos, a.casa) });
    } else if (a.fase === "voltando") Object.assign(a, { fase: "livre", angulo: 0 });
  }

  ocupados(): boolean {
    return this.ajudantes.some((a) => a.fase !== "livre") || [...this.cena.values()].some((c) => c.onde !== c.caixa.lugar || c.pos.x !== c.destino.x || c.pos.z !== c.destino.z || c.pos.y !== c.destino.y);
  }

  bonecos(): FigureFrame[] {
    return this.ajudantes.map((a) => ({
      key: a.nome, agent: agente(a.nome), status: a.fase === "livre" ? "idle" : "working", ghost: true, x: a.pos.x, y: 0, z: a.pos.z, facing: a.angulo, desk: false,
      stride: a.caminho.length && a.pausa <= 0 ? a.andou * 1.6 : null, carry: a.fase === "levando" ? "crate" : null, caixaPropria: true, stamping: false, celebrateAt: null,
    }));
  }
}
