// O contrato de uma aparência de agente. Um pacote é um arquivo ou pasta que devolve isto; a Fábrica, a Torre e a Sala desenham qualquer um pelo mesmo caminho.
import type { BufferGeometry, Matrix4 } from "three";
import type { FigurePose, FigureStatus, Vec3 } from "../../factory/codeden-floor/floor/figure-look";
import type { FloorPalette } from "../../factory/codeden-floor/floor/palette";
import type { Rgb } from "../../factory/codeden-floor/oklch";
import type { AgentRole } from "../../factory/codeden-floor/scene/agents";

/** Materiais que a cena oferece. O pacote escolhe pelo nome e não cria material próprio: é o que mantém uma chamada de desenho por peça. */
export type Material = "fosco" | "esmalte" | "metal" | "verniz" | "tinta" | "branco" | "luz" | "vidro" | "holo" | "cracha";

/** O que o cadastro diz da figura. Casco, roupa e rosto são do pacote. */
export interface Cores { /** Cor da função do agente. */ papel: Rgb; /** Moldura do crachá, pelo nível. */ aro: Rgb }

/** O instante: quem é, o que faz e em que situação. */
export interface Momento {
  t: number;
  status: FigureStatus;
  semente: string;
  papel: AgentRole;
  /** Cor e corte escolhidos dentro do pacote, de 0 a 5. */
  variante?: number;
  /** Sem movimento: preferência do sistema ou fábrica parada. */
  parado: boolean;
  /** Mãos ocupadas com caixa ou papel. */
  carregando: boolean;
  /** Andando: quanto do passo já foi, de 0 a 1. */
  passada: number | null;
  /** Tem mesa na frente. */
  mesa: boolean;
  /** Em cadeira: a origem da figura é o assento, e não o chão. */
  sentado: boolean;
}

export interface Quadro extends Momento {
  pose: FigurePose;
  /** Dos pés, só com o pulo. */
  inferior: Matrix4;
  /** Do corpo, com inclinação e respiração. */
  superior: Matrix4;
  cores: Cores;
  paleta: FloorPalette;
}

export type Poe = (peca: string, material: Material, onde: Matrix4, cor?: Rgb) => void;

export interface Aparencia {
  readonly id: string;
  readonly nome: string;
  /** `luz`: altura da luz de estado. `topo`: onde o balão se apoia. `peito`: onde se prende broche. */
  readonly medidas: { luz: number; topo: number; peito: Vec3; /** Quanto cresce em cadeira, onde só o tronco aparece. */ sentado?: number };
  /** Construída uma vez por cena, e só se algum agente usar este pacote. */
  pecas(): Record<string, BufferGeometry>;
  /** Muda a pose que o estado pede. O estado continua sendo o do agente. */
  posar?(pose: FigurePose, m: Momento): FigurePose;
  montar(q: Quadro, poe: Poe): void;
}
