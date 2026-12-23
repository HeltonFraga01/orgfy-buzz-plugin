// O fôlego da máquina: se a câmera anda aos trancos, a cena perde um degrau de nitidez em vez de travar. Só desce; volta ao topo quando a tela é aberta de novo.
/** Pixels desenhados por pixel da tela, o valor de `setPixelRatio`. O tamanho na tela vem do CSS e não muda. */
export const NITIDEZ = [1.6, 1.25, 1] as const;
const LENTO_MS = 30, JANELA = 30, LIMITE = 20;

export class Folego {
  private degrau = 0;
  private quadros: boolean[] = [];
  /** A câmera parou: o próximo movimento começa a contar do zero. */
  descansa(): void { if (this.quadros.length) this.quadros = []; }
  get nitidez(): number { return NITIDEZ[this.degrau]!; }
  /** Conta um quadro com a câmera em movimento. Diz se a nitidez acabou de mudar. */
  quadro(ms: number): boolean {
    this.quadros = [...this.quadros, ms > LENTO_MS].slice(-JANELA);
    if (this.quadros.filter(Boolean).length < LIMITE || this.degrau === NITIDEZ.length - 1) return false;
    this.degrau += 1;
    this.quadros = [];
    return true;
  }
}
