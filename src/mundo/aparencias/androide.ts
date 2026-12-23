// O androide: o operário da casa. Postura de gente, sem enfeite; o estado aparece no filete do rosto, na luz do peito e no que ele faz com as mãos.
import { Matrix4 } from "three";
import type { Rgb } from "../../factory/codeden-floor/oklch";
import { pecasDoAndroide } from "./androide-pecas";
import { ESCALA, LADO, QUEDA, TOPO, ossos, posar, pulso } from "./esqueleto";
import { em, misturar } from "./matriz";
import type { Aparencia, Momento } from "./tipos";

const PEROLA: Rgb = [0.92, 0.925, 0.935], PRATA: Rgb = [0.7, 0.73, 0.77], ACO: Rgb = [0.55, 0.64, 0.73], JUNTA_COR: Rgb = [0.15, 0.16, 0.185], VIDRO: Rgb = [0.025, 0.028, 0.035];
/** O casco diz a função de longe: dirige em pérola, executa em prata, revisa em aço azulado. */
const CASCO: Record<Momento["papel"], Rgb> = { pm: PEROLA, scout: PEROLA, area: PEROLA, builder: PRATA, rebaser: PRATA, integrator: PRATA, reviewer: ACO };
/** O que cada função carrega: coordena com fone, revisa com ocular, constrói com cinto, integra com bobina, pesquisa com antena. */
const EQUIPAMENTO: Record<Momento["papel"], readonly string[]> = { pm: ["fone", "haste"], reviewer: ["ocular"], builder: ["cinto"], rebaser: ["bobina"], integrator: ["bobina"], scout: ["antena"], area: ["ocular"] };
const NA_CABECA = new Set(["fone", "haste", "ocular", "antena"]);

export const androide: Aparencia = {
  id: "androide",
  nome: "Androide",
  medidas: { luz: (TOPO + 0.015) * ESCALA, topo: (TOPO + 0.05) * ESCALA, peito: [-0.061 * ESCALA, (0.69 - QUEDA) * ESCALA, 0.08 * ESCALA], sentado: 1.36 },
  pecas: pecasDoAndroide,
  posar,

  montar(q, poe) {
    const { cores, papel, status } = q, luz = q.pose.tip.colour, casco = CASCO[papel], miolo = JUNTA_COR, { tronco, cabeca, olhar, bracos, pernas, superior, confere } = ossos(q);
    poe("peito", "esmalte", tronco, casco);
    poe("miolo", "metal", tronco, miolo);
    poe("faixaDoPapel", "luz", tronco, cores.papel);
    poe("luzDoPeito", "luz", tronco, luz);
    poe("aroDoCracha", "metal", tronco, cores.aro);
    poe("cracha", "cracha", tronco);
    poe("casco", "esmalte", cabeca, casco);
    poe("nuca", "metal", cabeca, miolo);
    poe("rosto", "verniz", cabeca, VIDRO);
    poe("anelDoRosto", "luz", cabeca, luz);
    // Em falha, o olhar apaga.
    if (status !== "failed") poe("olhar", "luz", olhar, misturar(luz, [1, 1, 1], 0.55));
    for (const peca of EQUIPAMENTO[papel]) {
      const naCabeca = NA_CABECA.has(peca);
      poe(peca, peca === "haste" ? "metal" : "esmalte", naCabeca ? cabeca : tronco, peca === "haste" ? miolo : peca === "cinto" || peca === "bobina" ? misturar(cores.papel, miolo, 0.45) : cores.papel);
      if (peca === "ocular") poe("lenteDaOcular", "verniz", cabeca, VIDRO);
    }
    bracos.forEach(({ cima, fora, palma }, i) => {
      poe("braco", "esmalte", cima, casco); poe("bracoMiolo", "metal", cima, miolo);
      if (i) poe("bracadeira", "luz", cima, cores.papel);
      poe("antebraco", "esmalte", fora, casco); poe("antebracoMiolo", "metal", fora, miolo);
      poe("mao", "metal", palma, miolo);
      poe("polegar", "metal", LADO[i]! < 0 ? palma : palma.clone().multiply(new Matrix4().makeRotationY(Math.PI)), miolo);
    });
    for (const { coxa, canela, pe } of pernas) {
      poe("coxa", "esmalte", coxa, casco); poe("coxaMiolo", "metal", coxa, miolo); poe("joelheira", "esmalte", coxa, casco);
      poe("canela", "esmalte", canela, casco); poe("canelaMiolo", "metal", canela, miolo);
      poe("pe", "metal", pe, miolo);
    }
    if (confere > 0.05) {
      const painel = em(superior, pulso(-0.005, -0.015, 0.235)).multiply(new Matrix4().makeRotationX(-0.7)).multiply(new Matrix4().makeScale(confere, confere, confere));
      poe("painel", "holo", painel, misturar([0, 0, 0], cores.papel, 0.5));
      poe("linhas", "luz", painel, misturar(cores.papel, [1, 1, 1], 0.5));
    }
  },
};
