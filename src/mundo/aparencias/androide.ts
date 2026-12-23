// O androide: o operário da casa. Postura de gente, sem enfeite; o estado aparece no filete do rosto, na luz do peito e no que ele faz com as mãos.
import { Matrix4 } from "three";
import { DONE_HOP, type FigurePose, type Vec3, phaseOf, seeded } from "../../factory/codeden-floor/floor/figure-look";
import type { Rgb } from "../../factory/codeden-floor/oklch";
import { CABECA, JUNTA, OSSO, pecasDoAndroide } from "./androide-pecas";
import { em, membro, misturar, osso, rampa } from "./matriz";
import type { Aparencia, Momento } from "./tipos";

/** Do desenho para a cena: a mesa da fábrica pede alguém deste tamanho. */
export const ESCALA = 0.92;
/**
 * As peças têm medida de gente; o corpo é estilizado para o tamanho deste mundo, onde mesa, cadeira e máquina são compactas:
 * quatro cabeças e meia de altura, ombro largo, perna curta e membro grosso. Mude a proporção aqui, e não nas peças.
 */
export const PROPORCAO = { cabeca: 1.46, tronco: [1.17, 1, 1.2], braco: 0.86, perna: 0.62, grossura: 1.24, mao: 1.42, pe: 1.22 } as const;
const G = PROPORCAO.grossura, BRACO = OSSO.braco * PROPORCAO.braco, ANTE = OSSO.antebraco * PROPORCAO.braco, COXA = OSSO.coxa * PROPORCAO.perna, CANELA = OSSO.canela * PROPORCAO.perna;
/** Tornozelo e quadril do corpo estilizado, e quanto o tronco desceu com a perna curta. */
const PISO = JUNTA.tornozelo * PROPORCAO.pe, QUADRIL = PISO + (COXA + CANELA) * 0.985, QUEDA = JUNTA.quadril[1] - QUADRIL;
const OMBRO_Y = JUNTA.ombro[1] - QUEDA, OMBRO_X = JUNTA.ombro[0] * PROPORCAO.tronco[0];
const TOPO = JUNTA.pescoco - QUEDA + (CABECA.y + CABECA.alto - JUNTA.pescoco) * PROPORCAO.cabeca;
const PEROLA: Rgb = [0.92, 0.925, 0.935], PRATA: Rgb = [0.7, 0.73, 0.77], ACO: Rgb = [0.55, 0.64, 0.73], JUNTA_COR: Rgb = [0.15, 0.16, 0.185], VIDRO: Rgb = [0.025, 0.028, 0.035];
/** O casco diz a função de longe: dirige em pérola, executa em prata, revisa em aço azulado. */
const CASCO: Record<Momento["papel"], Rgb> = { pm: PEROLA, scout: PEROLA, area: PEROLA, builder: PRATA, rebaser: PRATA, integrator: PRATA, reviewer: ACO };
/** O que cada função carrega: coordena com fone, revisa com ocular, constrói com cinto, integra com bobina, pesquisa com antena. */
const EQUIPAMENTO: Record<Momento["papel"], readonly string[]> = { pm: ["fone", "haste"], reviewer: ["ocular"], builder: ["cinto"], rebaser: ["bobina"], integrator: ["bobina"], scout: ["antena"], area: ["ocular"] };
const NA_CABECA = new Set(["fone", "haste", "ocular", "antena"]);
const LADO = [-1, 1] as const;
const VOLTA_S = 22;

/** Onde fica o pulso, contado a partir do ombro: x do centro do corpo, y para cima, z para a frente. */
const pulso = (x: number, y: number, z: number): Vec3 => [x, OMBRO_Y + y, z];
const SOLTA = pulso(0.212, -0.262, 0.03), NO_TECLADO = pulso(0.078, -0.172, 0.205), NA_CAIXA = pulso(0.15, -0.2, 0.17), NO_JOELHO = pulso(0.085, -0.2, 0.14);
const medir = (m: Matrix4, x: number, y = x, z = x): Matrix4 => m.multiply(new Matrix4().makeScale(x, y, z));
const espelho = ([x, y, z]: Vec3): Vec3 => [-x, y, z];

/** De tempos em tempos, quem está sem tarefa confere o painel do pulso. É função do relógio e do nome. */
export function consulta(semente: string, t: number): number {
  const corrido = t + phaseOf(semente) * VOLTA_S, volta = Math.floor(corrido / VOLTA_S);
  return seeded(semente, 3000 + volta) < 0.6 ? rampa(corrido - volta * VOLTA_S, 1, 2, 7, 8) : 0;
}
const conferindo = (m: Momento): number => (m.status === "idle" && !m.parado && !m.carregando && m.passada === null && !m.sentado ? consulta(m.semente, m.t) : 0);

export const androide: Aparencia = {
  id: "androide",
  nome: "Androide",
  medidas: { luz: (TOPO + 0.015) * ESCALA, topo: (TOPO + 0.05) * ESCALA, peito: [-0.061 * ESCALA, (0.69 - QUEDA) * ESCALA, 0.08 * ESCALA], sentado: 1.36 },
  pecas: pecasDoAndroide,

  posar(pose: FigurePose, m: Momento): FigurePose {
    const vivo = !m.parado, onda = vivo ? Math.sin(m.t * 0.8 + phaseOf(m.semente) * 6.28) : 0;
    let L: Vec3 = espelho(SOLTA), R: Vec3 = SOLTA, lean = 0;
    if (m.carregando) { L = espelho(NA_CAIXA); R = NA_CAIXA; }
    else if (m.passada !== null) { const b = Math.sin(m.passada * Math.PI * 2) * 0.1; L = pulso(-0.21, -0.245, 0.03 - b); R = pulso(0.21, -0.245, 0.03 + b); lean = 0.05; }
    else switch (m.status) {
      case "working": {
        if (!m.mesa) break;
        // Digita sem levantar o braço: só o pulso desce.
        const tecla = vivo ? Math.sin(m.t * 15 + phaseOf(m.semente) * 6.28) : 0;
        L = [-NO_TECLADO[0], NO_TECLADO[1] - 0.01 * Math.max(0, tecla), NO_TECLADO[2]]; R = [NO_TECLADO[0], NO_TECLADO[1] - 0.01 * Math.max(0, -tecla), NO_TECLADO[2]]; lean = 0.13;
        break;
      }
      case "thinking": R = pulso(0.062, -0.03, 0.142); L = pulso(0.02, -0.118, 0.142); break;
      case "approval": R = pulso(0.216, 0.25 + 0.006 * onda, 0.05); break;
      case "blocked": L = pulso(0.02, -0.092, 0.138); R = pulso(-0.02, -0.118, 0.158); break;
      case "failed": lean = 0.15; L = pulso(-0.18, -0.25, 0.08); R = pulso(0.18, -0.25, 0.08); break;
      // Entrou na main: um punho erguido, uma vez, e volta à posição.
      case "done": R = misturar(SOLTA, pulso(0.21, 0.14, 0.1), Math.min(1, (pose.lift / DONE_HOP.h) * 1.6)); break;
      default: {
        if (m.sentado) { L = espelho(NO_JOELHO); R = NO_JOELHO; break; }
        const k = conferindo(m);
        L = misturar(L, pulso(-0.03, -0.1, 0.168), k); R = misturar(R, pulso(0.075, -0.075, 0.205), k);
      }
    }
    return { ...pose, handL: L, handR: R, lean, roll: 0, shift: m.status === "idle" ? 0.006 * onda : 0, breath: 1 + (pose.breath - 1) * 0.4, lift: m.status === "done" ? 0 : pose.lift * 0.4, step: m.status === "working" && m.mesa ? { x: 0, z: 0.04 } : pose.step };
  },

  montar(q, poe) {
    const { pose, cores, papel, status, t, semente, parado, passada, sentado } = q, fase = phaseOf(semente) * 6.28, luz = pose.tip.colour;
    const casco = CASCO[papel], miolo = JUNTA_COR, assento = new Matrix4().makeTranslation(0, sentado ? 0.06 - QUADRIL : 0, 0), escala = new Matrix4().makeScale(ESCALA, ESCALA, ESCALA);
    const baixo = q.inferior.clone().multiply(escala).multiply(assento), alto = q.superior.clone().multiply(escala).multiply(assento);
    const tronco = medir(em(alto, [0, JUNTA.quadril[1] - QUEDA, 0]), ...PROPORCAO.tronco).multiply(new Matrix4().makeTranslation(0, -JUNTA.quadril[1], 0));

    poe("peito", "esmalte", tronco, casco);
    poe("miolo", "metal", tronco, miolo);
    poe("faixaDoPapel", "luz", tronco, cores.papel);
    poe("luzDoPeito", "luz", tronco, luz);
    poe("aroDoCracha", "metal", tronco, cores.aro);
    poe("cracha", "cracha", tronco);

    // Cabeça: olha para o que está fazendo.
    const k = conferindo(q), ronda = parado ? 0 : Math.sin(t * 0.34 + fase) * 0.32 + Math.sin(t * 0.13 + fase * 2) * 0.16;
    const vira = status === "idle" ? ronda * (1 - k) - 0.1 * k : status === "thinking" ? 0.12 : 0, inclina = status === "working" ? 0.2 : status === "failed" ? 0.46 : status === "thinking" ? 0.06 : status === "approval" ? -0.1 : 0.34 * k;
    const cabeca = medir(em(alto, [0, JUNTA.pescoco - QUEDA, -0.004]).multiply(new Matrix4().makeRotationY(vira)).multiply(new Matrix4().makeRotationX(inclina)), PROPORCAO.cabeca).multiply(new Matrix4().makeTranslation(0, -JUNTA.pescoco, 0.004));
    poe("casco", "esmalte", cabeca, casco);
    poe("nuca", "metal", cabeca, miolo);
    poe("rosto", "verniz", cabeca, VIDRO);
    poe("anelDoRosto", "luz", cabeca, luz);
    // Pensando, o olhar varre o vidro; em falha, apaga.
    if (status !== "failed") {
      const varre = status === "thinking" && !parado ? Math.sin(t * 2.2 + fase) * 0.42 : 0;
      poe("olhar", "luz", em(cabeca, [0, CABECA.y, 0]).multiply(new Matrix4().makeRotationY(varre)).multiply(new Matrix4().makeScale(1, pose.eyes.open, 1)).multiply(new Matrix4().makeTranslation(0, -CABECA.y, 0)), misturar(luz, [1, 1, 1], 0.55));
    }

    for (const peca of EQUIPAMENTO[papel]) {
      const naCabeca = NA_CABECA.has(peca);
      poe(peca, peca === "haste" ? "metal" : "esmalte", naCabeca ? cabeca : tronco, peca === "haste" ? miolo : peca === "cinto" || peca === "bobina" ? misturar(cores.papel, miolo, 0.45) : cores.papel);
      if (peca === "ocular") poe("lenteDaOcular", "verniz", cabeca, VIDRO);
    }

    [pose.handL, pose.handR].forEach((mao, i) => {
      const x = LADO[i]!, ombro: Vec3 = [x * OMBRO_X, OMBRO_Y, JUNTA.ombro[2]], cruzado = status === "blocked" || status === "thinking";
      const { meio, ponta } = membro(ombro, mao, BRACO, ANTE, [x * (cruzado ? 0.5 : 0.35), -0.55, status === "approval" && i ? 0.4 : -0.75]);
      const rumo = osso(alto, meio, ponta, [x * 0.3, 0.35, 1]), cima = medir(osso(alto, ombro, meio, [0, 0, 1]), G, PROPORCAO.braco, G), fora = medir(rumo.clone(), G, PROPORCAO.braco, G);
      poe("braco", "esmalte", cima, casco); poe("bracoMiolo", "metal", cima, miolo);
      if (i) poe("bracadeira", "luz", cima, cores.papel);
      poe("antebraco", "esmalte", fora, casco); poe("antebracoMiolo", "metal", fora, miolo);
      const palma = medir(em(rumo, [0, ANTE, 0]).multiply(new Matrix4().makeRotationX(status === "working" && q.mesa && passada === null ? 0.55 : 0)), PROPORCAO.mao);
      poe("mao", "metal", palma, miolo);
      poe("polegar", "metal", x < 0 ? palma : palma.multiply(new Matrix4().makeRotationY(Math.PI)), miolo);
    });

    for (const [i, x] of LADO.entries()) {
      const quadril: Vec3 = [x * JUNTA.quadril[0] * PROPORCAO.tronco[0], QUADRIL, 0], ciclo = passada === null ? 0 : passada * Math.PI * 2 + i * Math.PI;
      const pe: Vec3 = sentado ? [x * 0.074, QUADRIL - CANELA * 0.96, COXA * 0.97] : passada === null ? [x * 0.076, PISO, status === "idle" ? x * 0.012 : 0] : [x * 0.066, PISO + 0.035 * Math.max(0, Math.sin(ciclo)), -0.065 * Math.cos(ciclo)];
      const { meio, ponta } = membro(quadril, pe, COXA, CANELA, [x * 0.08, 0.1, 1]), coxa = medir(osso(baixo, quadril, meio, [0, 0, 1]), G, PROPORCAO.perna, G), canela = medir(osso(baixo, meio, ponta, [0, 0, 1]), G, PROPORCAO.perna, G);
      poe("coxa", "esmalte", coxa, casco); poe("coxaMiolo", "metal", coxa, miolo); poe("joelheira", "esmalte", coxa, casco);
      poe("canela", "esmalte", canela, casco); poe("canelaMiolo", "metal", canela, miolo);
      poe("pe", "metal", medir(em(baixo, [ponta[0], ponta[1] - PISO, ponta[2]]).multiply(new Matrix4().makeRotationY(passada === null && !sentado ? x * 0.16 : 0)), PROPORCAO.pe), miolo);
    }

    if (k > 0.05) {
      const painel = em(alto, pulso(-0.005, -0.015, 0.235)).multiply(new Matrix4().makeRotationX(-0.7)).multiply(new Matrix4().makeScale(k, k, k));
      poe("painel", "holo", painel, misturar([0, 0, 0], cores.papel, 0.5));
      poe("linhas", "luz", painel, misturar(cores.papel, [1, 1, 1], 0.5));
    }
  },
};
