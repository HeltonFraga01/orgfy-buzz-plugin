// FM8-LINHA: a linha do Forgejo na cena. Boneco é agente de verdade; card pronto e PR aberto são caixas que as máquinas levam de uma estação à outra.
import type { Box, Point, WorkshopLayout, ZoneId } from "./layout";
import { DESK, FRENTE, faixaDaEsteira } from "./layout";
import type { TipoCard } from "./tipos";

export type LugarCaixa = "ideia" | "pronto" | "conserto" | "fila" | "rodando" | "revisao" | "aprovado" | "main";
export type FaixaCi = "main" | "prs";
export type CorCaixa = "papel" | "espera" | "rodando" | "verde" | "vermelho";
/** `id` é o do item no quadro (`dono/repo#n`), para o clique abrir a ficha. `rotulo` troca o número na etiqueta. `tipo` é o do card, também quando a caixa é o PR dele. */
export interface Caixa { id: string; numero: number; titulo: string; lugar: LugarCaixa; cor: CorCaixa; motivo: string; rotulo?: string; faixa?: FaixaCi; tipo?: TipoCard | null; urgente?: boolean }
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

/** Vagas de cada runner do Forgejo: `capacity` nas stacks `orgfy-ci-main` e `orgfy-forgejo-runner`. Mudou lá, muda aqui. */
export const FAIXAS_CI: Record<FaixaCi, number> = { main: 1, prs: 2 };
export const VAGAS_CI = FAIXAS_CI.main + FAIXAS_CI.prs;
/** Só a main do orgfy tem runner próprio; a dos outros repositórios usa o dos PRs. */
export const faixaDoCi = (c: Pick<Caixa, "id">): FaixaCi => (c.id === "main:orgfy/orgfy" ? "main" : "prs");
export const noCiAgora = (e: Pick<Esteira, "caixas">, faixa: FaixaCi): number => e.caixas.filter((c) => c.lugar === "rodando" && (c.faixa ?? "prs") === faixa).length;
export const ESTEIRA_VAZIA: Esteira = { caixas: [], ideias: 0, naMainHoje: 0, esperandoVoce: 0, main: null, parada: false };
export const NOME_LUGAR: Record<LugarCaixa, string> = { ideia: "Ideia", pronto: "Pronto para um agente", conserto: "No conserto", fila: "Na fila do CI", rodando: "CI rodando", revisao: "Em revisão", aprovado: "Aprovado", main: "Entrou na main hoje" };
/** Quantas caixas cada lugar desenha; o resto aparece só no número da placa. */
export const CABEM: Record<LugarCaixa, number> = { ideia: 28, pronto: 6, conserto: 6, fila: 6, rodando: VAGAS_CI, revisao: 4, aprovado: 2, main: 48 };
export const LADO_CAIXA = 0.32;
export const ALTURA_ESTEIRA = 0.32;
/** A zona de cada lugar, na ordem do processo. */
export const ZONA_DO_LUGAR: Record<LugarCaixa, ZoneId> = { ideia: "intake", pronto: "pronto", conserto: "conserto", fila: "fila", rodando: "ci", revisao: "review", aprovado: "merge", main: "ship" };

export const zona = (l: WorkshopLayout, id: string): Box => {
  const z = l.zones.find((x) => x.id === id)!;
  return { x0: z.x0, x1: z.x1, z0: l.bounds.z0, z1: l.bounds.z1 };
};
export const meio = (l: WorkshopLayout, id: string): number => (zona(l, id).x0 + zona(l, id).x1) / 2;
const grade = (x0: number, z: number, colunas: number, i: number, passoX: number, passoZ: number): Point => ({ x: x0 + (i % colunas) * passoX, z: z - Math.floor(i / colunas) * passoZ });
const FUNDO = -(FRENTE + 0.35);
/** A estante das ideias, na parede da esquerda: vagas por prateleira e altura de cada uma. */
export const ESTANTE = { porAndar: 7, andares: 4, passo: 0.4, alto: 0.4, base: 0.08, x: 0.32 } as const;
/** A estante encosta na parede da esquerda, de frente para o braço das ideias e longe da escada do Mirante. */
export const fimDaEstante = (_l: WorkshopLayout): number => -0.16;

/** Centro das placas de parede: a da main fica à direita do porta-paletes, que senão a taparia. */
export const xDaPlaca = (l: WorkshopLayout, id: ZoneId): number => meio(l, id) + (id === "ship" ? 0.46 : 0);

/** O estoque da main: duas estantes de frente para o corredor, na ordem em que os PRs entraram. */
export const PALETEIRO = { estantes: 2, colunas: 6, andares: 4, passo: 0.46, alto: 0.4, base: 0.07, fundo: 0.42 } as const;
export const xDaEstante = (l: WorkshopLayout, i: number): number => zona(l, "ship").x0 + 0.14 + i * 0.66;

/** As máquinas do CI: a coluna da esquerda é só da main; a da direita, dos PRs. */
export const maquinas = (l: WorkshopLayout): (Point & { faixa: FaixaCi; nome: string })[] => Array.from({ length: VAGAS_CI }, (_, i) => {
  const pr = i - FAIXAS_CI.main, faixa: FaixaCi = pr < 0 ? "main" : "prs";
  const daMain = faixa === "main";
  return { x: meio(l, "ci") + (daMain ? -0.85 : 0.85), z: FUNDO - 0.15 - (daMain ? i : pr) * 1.3, faixa, nome: daMain ? "MAIN" : `PR ${pr + 1}` };
});

/** Onde fica a caixa `i` de um lugar: chão, esteira, máquina ou mesa. */
export function pontoDaCaixa(l: WorkshopLayout, lugar: LugarCaixa, i: number): { x: number; y: number; z: number } {
  switch (lugar) {
    // Da frente para o fundo, de baixo para cima a partir da altura dos olhos: o mais urgente fica onde se vê primeiro.
    case "ideia": { const andar = [2, 3, 1, 0][Math.floor(i / ESTANTE.porAndar)]!; return { x: ESTANTE.x, y: ESTANTE.base + andar * ESTANTE.alto, z: fimDaEstante(l) - ESTANTE.passo / 2 - (i % ESTANTE.porAndar) * ESTANTE.passo }; }
    case "pronto": return { ...grade(zona(l, "pronto").x0 + 0.45, FUNDO, 2, i, 0.75, 0.85), y: ALTURA_ESTEIRA };
    case "conserto": return { ...grade(l.bay.x0 + 0.45, l.bay.z1 - 0.45, 3, i, 0.8, 0.9), y: 0 };
    case "fila": return { ...grade(zona(l, "fila").x0 + 0.45, FUNDO, 2, i, 0.75, 0.85), y: ALTURA_ESTEIRA };
    case "rodando": return { ...maquinas(l)[i]!, y: ALTURA_ESTEIRA };
    case "revisao": { const m = l.seats.review[i]!.desk!; return { x: m.x + 0.22, y: DESK.h, z: m.z }; }
    // Porta-paletes: enche o andar de baixo das duas estantes antes de subir.
    case "main": { const P = PALETEIRO, porAndar = P.estantes * P.colunas, n = i % porAndar; return { x: xDaEstante(l, Math.floor(n / P.colunas)), y: P.base + Math.floor(i / porAndar) * P.alto, z: l.bounds.z0 + P.fundo + (n % P.colunas) * P.passo }; }
    case "aprovado": { const m = l.seats.merge[i]!.desk!; return { ...m, y: ALTURA_ESTEIRA }; }
  }
}

/** Cada caixa desenhada com o seu ponto, na ordem recebida. */
export function caixasNoLugar(l: WorkshopLayout, caixas: readonly Caixa[]): { caixa: Caixa; x: number; y: number; z: number }[] {
  const usados = new Map<string, number>();
  return caixas.flatMap((caixa) => {
    const faixa = caixa.lugar === "rodando" ? caixa.faixa ?? "prs" : null, chave = faixa ? `ci:${faixa}` : caixa.lugar, n = usados.get(chave) || 0;
    usados.set(chave, n + 1);
    if (faixa && n >= FAIXAS_CI[faixa]) return [];
    const i = faixa === "prs" ? FAIXAS_CI.main + n : n;
    return i < CABEM[caixa.lugar] ? [{ caixa, ...pontoDaCaixa(l, caixa.lugar, i) }] : [];
  });
}

export type Ponto = { x: number; y: number; z: number };
/** `braco`: braço robótico entre a estação e a esteira. `sobe`, `trilho` e `desce`: a volta, pelo alto. */
export type Meio = "desliza" | "braco" | "esteira" | "sobe" | "trilho" | "desce";
export interface Trecho { meio: Meio; ate: Ponto; zona?: ZoneId }
export const TRILHO = { y: 1.3, z: -(FRENTE + 0.75) } as const;
const centroEsteira = (l: WorkshopLayout): number => { const f = faixaDaEsteira(l); return (f.z0 + f.z1) / 2; };
/** Ponto em que o braço de uma estação larga ou pega a caixa: na esteira e na beira da estação. */
export const naEsteira = (l: WorkshopLayout, id: ZoneId): Ponto => ({ x: meio(l, id), y: ALTURA_ESTEIRA, z: centroEsteira(l) });
export const naBeira = (l: WorkshopLayout, id: ZoneId): Ponto => ({ x: meio(l, id), y: ALTURA_ESTEIRA, z: -(FRENTE + 0.02) });
/** Onde o braço de cada estação é preso. */
export const baseDoBraco = (l: WorkshopLayout, id: ZoneId): Point => ({ x: meio(l, id) + 0.42, z: (naEsteira(l, id).z + naBeira(l, id).z) / 2 });

/** O caminho de uma caixa: para a frente, sempre pela esteira; para trás, sempre pelo trilho do alto. */
export function trajeto(l: WorkshopLayout, de: Ponto, zonaDe: ZoneId | null, para: ZoneId, destino: Ponto): Trecho[] {
  if (zonaDe === para) return [{ meio: "desliza", ate: destino }];
  if (meio(l, para) < de.x - 0.01 && (!zonaDe || meio(l, para) < meio(l, zonaDe)))
    return [{ meio: "sobe", ate: { x: de.x, y: TRILHO.y, z: TRILHO.z } }, { meio: "trilho", ate: { x: destino.x, y: TRILHO.y, z: TRILHO.z } }, { meio: "desce", ate: destino }];
  const chega: Trecho[] = [...(de.y > 1 ? [{ meio: "desce" as const, ate: { ...naEsteira(l, para), x: de.x } }] : []), { meio: "esteira", ate: naEsteira(l, para) }, { meio: "braco", ate: naBeira(l, para), zona: para }, { meio: "desliza", ate: destino }];
  return zonaDe ? [{ meio: "desliza", ate: naBeira(l, zonaDe) }, { meio: "braco", ate: naEsteira(l, zonaDe), zona: zonaDe }, ...chega] : chega;
}

export interface NumeroDaLinha { id: ZoneId; nome: string; total: number; alerta: boolean }
/** Nome e número de cada estação, na ordem do processo. Fábrica, Mirante e Torre leem daqui. */
export function numerosDaLinha(e: Esteira, comAgente: number): NumeroDaLinha[] {
  const lista: [ZoneId, string, number][] = [["intake", "Ideias", e.ideias], ["pronto", "Prontos", quantas(e, "pronto")], ["conserto", "Conserto", quantas(e, "conserto")], ["bench", "Com agente", comAgente], ["fila", "Fila do CI", quantas(e, "fila")], ["ci", "CI rodando", quantas(e, "rodando")], ["review", "Revisão", quantas(e, "revisao")], ["merge", "Aprovados", quantas(e, "aprovado")], ["ship", "Na main", e.naMainHoje]];
  return lista.map(([id, nome, total]) => ({ id, nome, total, alerta: id === "conserto" && total > 0 }));
}

export interface Placa extends NumeroDaLinha { x: number; y: number; z: number }
/** Os números da linha no chão, à frente de cada estação. */
export const placas = (l: WorkshopLayout, e: Esteira, comAgente: number): Placa[] => numerosDaLinha(e, comAgente).map((n) => ({ ...n, x: meio(l, n.id), y: 0, z: 1.25 }));

export const quantas = (e: Esteira, lugar: LugarCaixa): number => e.caixas.filter((c) => c.lugar === lugar).length;
