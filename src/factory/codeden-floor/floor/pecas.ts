// FM8-BANCADA: a peça 3D de cada tipo de card, montada com blocos simples, para se ler pela silhueta e pela cor.
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Rgb } from "../oklch";
import { COR_TIPO, SEM_TIPO, type TipoCard } from "../scene/tipos";

export type Forma = "cubo" | "esfera" | "cilindro" | "cone";
export interface Pedaco { forma: Forma; m: Matrix4; cor: Rgb }

const ESCURO: Rgb = [0.09, 0.1, 0.13], CLARO: Rgb = [0.92, 0.92, 0.9], ACO: Rgb = [0.66, 0.69, 0.74];
/** Pedaço com centro, tamanho e giro, em uma peça de altura 1 com a base em y = 0. */
const parte = (forma: Forma, cor: Rgb, p: [number, number, number], t: [number, number, number], giro: [number, number, number] = [0, 0, 0]): Pedaco =>
  ({ forma, cor, m: new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...giro)), new Vector3(...t)) });
const tom = (c: Rgb, k: number): Rgb => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

function montar(tipo: TipoCard): Pedaco[] {
  const cor = COR_TIPO[tipo];
  switch (tipo) {
    // Peça nova de montar.
    case "execucao": return [parte("cubo", cor, [0, 0.3, 0], [0.86, 0.6, 0.86]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => parte("cilindro", tom(cor, 1.25), [x! * 0.21, 0.68, z! * 0.21], [0.26, 0.17, 0.26]))];
    // Besouro.
    case "bug": return [
      parte("esfera", cor, [0, 0.36, -0.08], [0.72, 0.56, 0.86]), parte("esfera", ESCURO, [0, 0.32, 0.4], [0.42, 0.36, 0.34]), parte("cubo", ESCURO, [0, 0.52, -0.08], [0.05, 0.3, 0.8]),
      ...[-0.34, -0.04, 0.24].flatMap((z) => [-1, 1].map((s) => parte("cubo", ESCURO, [s * 0.44, 0.17, z], [0.34, 0.06, 0.07], [0, 0, s * -0.7]))),
      ...[-1, 1].map((s) => parte("cubo", ESCURO, [s * 0.12, 0.56, 0.52], [0.035, 0.26, 0.035], [0.5, 0, s * -0.35])),
    ];
    // Cadeado.
    case "seguranca": return [parte("cubo", cor, [0, 0.3, 0], [0.8, 0.58, 0.42]), ...[-1, 1].map((s) => parte("cilindro", ACO, [s * 0.23, 0.74, 0], [0.13, 0.36, 0.13])), parte("cubo", ACO, [0, 0.94, 0], [0.59, 0.13, 0.13]), parte("cilindro", ESCURO, [0, 0.36, 0.215], [0.17, 0.02, 0.17], [Math.PI / 2, 0, 0]), parte("cubo", ESCURO, [0, 0.22, 0.215], [0.07, 0.2, 0.02])];
    // Frasco de laboratório.
    case "pesquisa": return [parte("cone", cor, [0, 0.36, 0], [0.86, 0.72, 0.86]), parte("cilindro", CLARO, [0, 0.74, 0], [0.24, 0.42, 0.24]), parte("cilindro", tom(cor, 1.3), [0, 0.96, 0], [0.34, 0.07, 0.34])];
    // Dois blocos ligados.
    case "integracao": return [parte("cubo", cor, [-0.33, 0.24, 0], [0.38, 0.46, 0.46]), parte("cubo", tom(cor, 0.62), [0.33, 0.24, 0], [0.38, 0.46, 0.46]), parte("cilindro", ACO, [0, 0.24, 0], [0.16, 0.4, 0.16], [0, 0, Math.PI / 2]), parte("esfera", CLARO, [0, 0.6, 0], [0.2, 0.2, 0.2]), ...[-1, 1].map((s) => parte("cubo", ACO, [s * 0.17, 0.53, 0], [0.32, 0.05, 0.05], [0, 0, s * -0.5]))];
    // Prancheta com o visto.
    case "revisao": return [parte("cubo", CLARO, [0, 0.47, 0], [0.72, 0.92, 0.09], [-0.16, 0, 0]), parte("cubo", ESCURO, [0, 0.9, -0.03], [0.3, 0.12, 0.14], [-0.16, 0, 0]), parte("cubo", cor, [-0.14, 0.39, 0.085], [0.1, 0.26, 0.05], [-0.16, 0, 0.75]), parte("cubo", cor, [0.09, 0.47, 0.075], [0.1, 0.5, 0.05], [-0.16, 0, -0.65])];
    // Caixa aberta com os cards filhos dentro.
    case "mae": return [parte("cubo", cor, [0, 0.07, 0], [1, 0.14, 1]), ...[-1, 1].flatMap((s) => [parte("cubo", cor, [s * 0.47, 0.25, 0], [0.07, 0.36, 1]), parte("cubo", cor, [0, 0.25, s * 0.47], [1, 0.36, 0.07])]), ...([[-0.2, -0.2, 0.52, "execucao"], [0.2, -0.2, 0.72, "integracao"], [-0.2, 0.2, 0.36, "bug"], [0.2, 0.2, 0.5, "revisao"]] as const).map(([x, z, h, t]) => parte("cubo", COR_TIPO[t], [x, 0.14 + h / 2, z], [0.34, h, 0.34]))];
  }
}

const PECAS = new Map<TipoCard | null, Pedaco[]>();
/** Os pedaços da peça de um tipo. Sem tipo, uma folha em branco. */
export function pecaDoTipo(tipo: TipoCard | null | undefined): readonly Pedaco[] {
  const chave = tipo ?? null;
  let p = PECAS.get(chave);
  if (!p) PECAS.set(chave, (p = chave ? montar(chave) : [parte("cubo", SEM_TIPO, [0, 0.07, 0], [0.8, 0.14, 1])]));
  return p;
}
