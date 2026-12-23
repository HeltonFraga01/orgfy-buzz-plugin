// FM8-LINHA: quem move as caixas. Para a frente, braço, esteira, braço; para trás, o carro do trilho. Ninguém atravessa o salão.
import { type Caixa, type LugarCaixa, type Meio, type Ponto, type Trecho, ZONA_DO_LUGAR, caixasNoLugar, pontoDaCaixa, trajeto } from "../scene/esteira";
import { DESK, type WorkshopLayout, type ZoneId } from "../scene/layout";

/** `onde` é a zona em que a caixa está; `null` enquanto viaja na esteira ou no trilho. */
export interface CaixaEmCena { caixa: Caixa; pos: Ponto; destino: Ponto; onde: ZoneId | null; rota: Trecho[]; de: Ponto; andou: number; espera: number }

const VELOCIDADE: Record<Meio, number> = { desliza: 1.7, braco: 1.25, esteira: 2.1, sobe: 1.2, trilho: 2.6, desce: 1.2 };
/** Altura do arco que o braço faz por cima da beira. */
const ARCO = 0.42;
const INTERVALO_S = 0.7;
/** Com mais que isto de uma vez (app que dormiu horas), o resto vai direto para o lugar. */
const MAX_VIAGENS = 9;

const distancia = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const mistura = (a: Ponto, b: Ponto, k: number): Ponto => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });

export class Linha {
  readonly cena = new Map<string, CaixaEmCena>();
  private layout: WorkshopLayout | null = null;
  private antes = 0;
  private planta = "";

  atualizar(layout: WorkshopLayout, caixas: readonly Caixa[], parado: boolean): void {
    const primeira = !this.layout, mudouPlanta = this.layout !== layout, chave = JSON.stringify([layout.bounds, layout.vagas, layout.zones]), obra = chave !== this.planta;
    this.planta = chave;
    this.layout = layout;
    const agora = new Map(caixasNoLugar(layout, caixas).map((c) => [c.caixa.id, c]));
    let viagens = 0;
    for (const [id, { caixa, x, y, z }] of agora) {
      const destino = { x, y, z }, para = ZONA_DO_LUGAR[caixa.lugar], tinha = this.cena.get(id);
      const nasce = (): CaixaEmCena => ({ caixa, destino, ...this.origem(layout, caixa.lugar), rota: [], de: destino, andou: 0, espera: 0 });
      const c = tinha ?? (primeira ? { caixa, destino, pos: destino, onde: para, rota: [], de: destino, andou: 0, espera: 0 } : nasce());
      this.cena.set(id, c);
      c.caixa = caixa;
      const novoRumo = distancia(c.destino, destino) > 0.001 || (!tinha && !primeira);
      c.destino = destino;
      if (!novoRumo && !mudouPlanta) continue;
      // A baia mudou de tamanho: quem já está nela vai junto com o móvel.
      if (parado || primeira || (obra && c.onde === para && !c.rota.length) || (c.onde !== para && ++viagens > MAX_VIAGENS)) { Object.assign(c, { pos: destino, onde: para, rota: [], andou: 0 }); continue; }
      const noAr = c.rota[0] && c.rota[0].meio !== "esteira" && c.rota[0].meio !== "desliza";
      // No meio de um braço ou do trilho, termina o trecho antes de mudar de rumo.
      if (noAr) { const t = c.rota[0]!; c.rota = [t, ...trajeto(layout, t.ate, t.zona ?? null, para, destino)]; }
      else Object.assign(c, { rota: trajeto(layout, c.pos, c.onde, para, destino), de: c.pos, andou: 0, espera: c.onde === para ? 0 : (viagens - 1) * INTERVALO_S });
    }
    for (const id of [...this.cena.keys()]) if (!agora.has(id)) this.cena.delete(id);
    if (parado) for (const c of this.cena.values()) Object.assign(c, { pos: c.destino, onde: ZONA_DO_LUGAR[c.caixa.lugar], rota: [], andou: 0 });
  }

  /** De onde sai uma caixa que acabou de surgir: ideia liberada sai do palete; entrada na main, dos aprovados; PR novo, da mesa do agente. */
  private origem(l: WorkshopLayout, lugar: LugarCaixa): { pos: Ponto; onde: ZoneId } {
    // Ideia nova desce pela calha do Mirante.
    if (lugar === "ideia") return { pos: { x: (l.pallet.x0 + l.pallet.x1) / 2, y: 1.7, z: (l.pallet.z0 + l.pallet.z1) / 2 }, onde: "intake" };
    if (lugar === "pronto") return { pos: { x: (l.pallet.x0 + l.pallet.x1) / 2, y: 0.12, z: l.pallet.z1 - 0.2 }, onde: "intake" };
    if (lugar === "main") return { pos: pontoDaCaixa(l, "aprovado", 0), onde: "merge" };
    const mesa = l.seats.bench[Math.min(1, l.seats.bench.length - 1)]!.desk!;
    return { pos: { x: mesa.x + 0.2, y: DESK.h, z: mesa.z + 0.05 }, onde: "bench" };
  }

  passo(t: number, parado: boolean): void {
    const dt = Math.min(0.1, Math.max(0, t - this.antes));
    this.antes = t;
    if (parado || !this.layout) return;
    const bracos = new Set([...this.cena.values()].filter((c) => c.andou > 0 && c.rota[0]?.meio === "braco").map((c) => c.rota[0]!.zona));
    for (const c of this.cena.values()) {
      const trecho = c.rota[0];
      if (!trecho) continue;
      if (c.espera > 0) { c.espera -= dt; continue; }
      // Um braço leva uma caixa por vez; a próxima espera na esteira ou na beira.
      if (trecho.meio === "braco" && c.andou === 0) { if (bracos.has(trecho.zona)) continue; bracos.add(trecho.zona); }
      const total = distancia(c.de, trecho.ate);
      c.andou += VELOCIDADE[trecho.meio] * dt;
      const k = total > 0.001 ? Math.min(1, c.andou / total) : 1, suave = trecho.meio === "esteira" || trecho.meio === "desliza" ? k : k * k * (3 - 2 * k);
      c.pos = mistura(c.de, trecho.ate, suave);
      if (trecho.meio === "braco") c.pos.y += Math.sin(Math.PI * suave) * ARCO;
      if (trecho.meio === "esteira" || trecho.meio === "trilho") c.onde = null;
      if (k < 1) continue;
      c.rota.shift();
      Object.assign(c, { pos: trecho.ate, de: trecho.ate, andou: 0 });
      if (!c.rota.length) c.onde = ZONA_DO_LUGAR[c.caixa.lugar];
    }
  }

  /** A caixa que o braço de uma estação segura agora. */
  noBraco(zona: ZoneId): CaixaEmCena | null {
    return [...this.cena.values()].find((c) => c.andou > 0 && c.rota[0]?.meio === "braco" && c.rota[0].zona === zona) ?? null;
  }

  /** As caixas penduradas no trilho. */
  noTrilho(): CaixaEmCena[] {
    return [...this.cena.values()].filter((c) => c.espera <= 0 && ["sobe", "trilho", "desce"].includes(c.rota[0]?.meio ?? ""));
  }

  ocupada(): boolean {
    return [...this.cena.values()].some((c) => c.rota.length > 0);
  }
}
