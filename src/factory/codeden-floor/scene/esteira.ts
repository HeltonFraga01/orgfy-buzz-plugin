// FM8-ANDAR: a linha do Forgejo na cena. Boneco é agente de verdade; card pronto e PR aberto são caixas que andam entre as estações.
import type { Box, Point, WorkshopLayout } from "./layout";
import { DESK } from "./layout";

export type LugarCaixa = "pronto" | "fila" | "rodando" | "conserto" | "revisao" | "aprovado" | "main";
export type CorCaixa = "papel" | "espera" | "rodando" | "verde" | "vermelho";
/** `id` é o do item no quadro (`dono/repo#n`), para o clique abrir a ficha. */
export interface Caixa { id: string; numero: number; titulo: string; lugar: LugarCaixa; cor: CorCaixa; motivo: string }
export interface Esteira {
  caixas: Caixa[];
  ideias: number;
  naMainHoje: number;
  /** Cards que só andam com decisão de uma pessoa. */
  esperandoVoce: number;
  main: "verde" | "vermelha" | "rodando" | null;
  /** O despachante, que chama os agentes, está fora do ar. */
  parada: boolean;
}

export const ESTEIRA_VAZIA: Esteira = { caixas: [], ideias: 0, naMainHoje: 0, esperandoVoce: 0, main: null, parada: false };
export const NOME_LUGAR: Record<LugarCaixa, string> = { pronto: "Pronto para um agente", fila: "Na fila do CI", rodando: "CI rodando", conserto: "No conserto", revisao: "Em revisão", aprovado: "Aprovado", main: "Entrou na main hoje" };
/** Quantas caixas cada lugar desenha; o resto aparece só no número da placa. */
export const CABEM: Record<LugarCaixa, number> = { pronto: 6, fila: 6, rodando: 3, conserto: 6, revisao: 4, aprovado: 2, main: 48 };
export const LADO_CAIXA = 0.32;
const ALTURA_ESTEIRA = 0.24;

export const zona = (l: WorkshopLayout, id: string): Box => {
  const z = l.zones.find((x) => x.id === id)!;
  return { x0: z.x0, x1: z.x1, z0: l.bounds.z0, z1: l.bounds.z1 };
};
const grade = (x0: number, z: number, colunas: number, i: number, passoX: number, passoZ: number): Point => ({ x: x0 + (i % colunas) * passoX, z: z - Math.floor(i / colunas) * passoZ });

/** As máquinas do CI, uma atrás da outra. */
export const maquinas = (l: WorkshopLayout): Point[] => Array.from({ length: CABEM.rodando }, (_, i) => ({ x: (zona(l, "ci").x0 + zona(l, "ci").x1) / 2, z: -1.35 - i * 1.05 }));

/** Onde fica a caixa `i` de um lugar: chão, esteira, máquina ou mesa. */
export function pontoDaCaixa(l: WorkshopLayout, lugar: LugarCaixa, i: number): { x: number; y: number; z: number } {
  switch (lugar) {
    case "pronto": return { ...grade(zona(l, "pronto").x0 + 0.45, -1.35, 2, i, 0.75, 0.85), y: 0.09 };
    case "fila": return { ...grade(zona(l, "fila").x0 + 0.45, -1.35, 2, i, 0.75, 0.85), y: ALTURA_ESTEIRA };
    case "rodando": return { ...maquinas(l)[i]!, y: ALTURA_ESTEIRA };
    case "conserto": return { ...grade(l.bay.x0 + 0.45, l.bay.z1 - 0.45, 3, i, 0.8, 0.8), y: 0 };
    case "revisao": { const m = l.seats.review[i]!.desk!; return { x: m.x + 0.22, y: DESK.h, z: m.z }; }
    // Pilhas de três, do fundo para a frente, na ordem em que entraram.
    case "main": { const pilha = Math.floor(i / 3); return { x: zona(l, "ship").x0 + 0.25 + (pilha % 4) * 0.5, y: (i % 3) * LADO_CAIXA * 0.82, z: l.bounds.z0 + 0.5 + Math.floor(pilha / 4) * 0.5 }; }
    case "aprovado": { const m = l.seats.merge[i]!.desk!; return { ...m, y: ALTURA_ESTEIRA }; }
  }
}

/** Cada caixa desenhada com o seu ponto, na ordem recebida. */
export function caixasNoLugar(l: WorkshopLayout, caixas: readonly Caixa[]): { caixa: Caixa; x: number; y: number; z: number }[] {
  const usados = new Map<LugarCaixa, number>();
  return caixas.flatMap((caixa) => {
    const i = usados.get(caixa.lugar) || 0;
    usados.set(caixa.lugar, i + 1);
    return i < CABEM[caixa.lugar] ? [{ caixa, ...pontoDaCaixa(l, caixa.lugar, i) }] : [];
  });
}

export interface Placa { id: string; nome: string; total: number; alerta: boolean; x: number; y: number; z: number }
/** Nome e número de cada estação, para ler a linha de longe. Ficam no chão, na frente da linha; a do conserto, ao lado da cerca. */
export function placas(l: WorkshopLayout, e: Esteira, comAgente: number): Placa[] {
  const lista: [string, string, number][] = [["intake", "Ideias", e.ideias], ["pronto", "Prontos", quantas(e, "pronto")], ["bench", "Com agente", comAgente], ["fila", "Fila do CI", quantas(e, "fila")], ["ci", "CI rodando", quantas(e, "rodando")], ["review", "Revisão", quantas(e, "revisao")], ["merge", "Aprovados", quantas(e, "aprovado")], ["ship", "Na main", e.naMainHoje]];
  const conserto = quantas(e, "conserto");
  return [
    ...lista.map(([id, nome, total]) => ({ id, nome, total, alerta: false, x: (zona(l, id).x0 + zona(l, id).x1) / 2, y: 0, z: 1.25 })),
    { id: "conserto", nome: "Conserto", total: conserto, alerta: conserto > 0, x: l.bay.x0 - 0.9, y: 0, z: 0.1 },
  ];
}

export const quantas = (e: Esteira, lugar: LugarCaixa): number => e.caixas.filter((c) => c.lugar === lugar).length;
