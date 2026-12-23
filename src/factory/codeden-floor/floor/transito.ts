// O trânsito da rua e da cidade: cada carro enxerga o da frente e só entra na esquina livre. Ninguém atravessa ninguém.
export interface Carro { s: number; ritmo: number }
/** Uma mão de rua, em anel: o carro que some numa ponta volta na outra. `esquinas`: por onde ela cruza com outra. */
export interface Faixa { L: number; carros: Carro[]; esquinas: { id: string; s: number }[] }
export const CARRO = 1.06;
/** De centro a centro: um carro e meio metro de respiro. */
export const DISTANCIA = CARRO + 0.5;
const FOLGA = 1.6, FREIO = 0.6;
const entre01 = (k: number) => Math.min(1, Math.max(0, k));

export class Transito {
  private antes = -1;
  private readonly dono = new Map<string, Carro>();
  /** `raio`: do centro da esquina até a beira dela. */
  constructor(readonly faixas: Faixa[], private readonly raio = 0) {
    for (const f of faixas) for (const c of f.carros) for (const e of f.esquinas) if (Math.abs(e.s - c.s) < this.alcance) c.s = e.s - this.alcance - 0.05;
  }
  get alcance(): number { return this.raio + CARRO / 2; }

  andar(t: number, parado = false): void {
    const dt = this.antes < 0 ? 0 : entre01((t - this.antes) * 10) / 10;
    this.antes = t;
    if (parado || !dt) return;
    for (const { L, carros, esquinas } of this.faixas) for (const c of carros) {
      const vao = Math.min(L, ...carros.filter((o) => o !== c).map((o) => (o.s - c.s + L) % L));
      let k = entre01((vao - DISTANCIA) / FOLGA);
      for (const { id, s } of esquinas) {
        const falta = s - c.s - this.alcance, meu = this.dono.get(id) === c;
        if (falta <= -2 * this.alcance) { if (meu) this.dono.delete(id); continue; }
        if (falta > FREIO || meu) continue;
        // Só entra se der para sair do outro lado: assim a esquina nunca trava.
        if (!this.dono.has(id) && vao > falta + 2 * this.alcance + DISTANCIA + 0.4) this.dono.set(id, c);
        else k = Math.min(k, entre01(falta / FREIO));
      }
      c.s = (c.s + c.ritmo * k * dt) % L;
      if (c.s < c.ritmo * dt) for (const [id, d] of this.dono) if (d === c) this.dono.delete(id);
    }
  }
}
