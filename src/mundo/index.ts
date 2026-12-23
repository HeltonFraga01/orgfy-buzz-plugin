// A porta única do mundo OrgFy. Quem desenha empresa, fábrica ou cidade importa daqui; o manual é `docs/MANUAL_DO_MUNDO.md`.
/** Sobe a cada mudança que se vê. Toda empresa usa este código, então a versão nova chega a todas na mesma instalação. */
export const MUNDO_VERSAO = 6;

/** Cor e luz: `readPalette` segue o tema do aplicativo. */
export { readPalette, type FloorPalette } from "../factory/codeden-floor/floor/palette";
export { Acabamento } from "../factory/codeden-floor/floor/acabamento";
export { ritmoDe } from "../factory/codeden-floor/floor/stage";
export { Lights } from "../factory/codeden-floor/floor/lights";
/** Peças: a oficina de formas chanfradas, os materiais e as máquinas. */
export { Lote, caixaRedonda, chapa, cilindro, extrudar, osso, tubo } from "../factory/codeden-floor/floor/lote";
export { tintas, trecho, tunel, Transporte, type Tintas } from "../factory/codeden-floor/floor/transporte";
export { Robos } from "../factory/codeden-floor/floor/robo";
/** Agentes: o registro das aparências e o contrato de um pacote. */
export { crewGeometry } from "../factory/codeden-floor/floor/crew-geometry";
export { APARENCIA_PADRAO, VARIANTES, type Aparencia, aparenciaDe, aparenciaSorteada, aparencias, registrarAparencia, varianteDe } from "./aparencias";
export { poseAt, sinalDe } from "../factory/codeden-floor/floor/figure-look";
/** Claro, entardecer e noite. */
export { TEMAS, aoMudarTema, escolhaDeTema, temaAtual, temaDoApp, trocarTema } from "./tema";
export { createBotaoDeTema, usarTema } from "./BotaoDeTema";
export { construirNucleo } from "../factory/codeden-floor/floor/nucleo";
/** Cidade: o catálogo de prédios, a escolha por empresa e o bairro. */
export { ARQUITETURAS, Canteiro, LOTE, levantar, type Arquitetura, type Obra } from "../factory/codeden-floor/floor/arquitetura";
export { MATIZES, TERRENOS, construirPredios, janelasAcesas, obraDe, predios, vizinhosDaHolding, type Vizinho } from "../factory/codeden-floor/floor/predios";
export { CIDADE, Cidade } from "../factory/codeden-floor/floor/cidade";
export { MapaDaCidade } from "../factory/codeden-floor/floor/mapa";
export { naMainDaHolding, situacaoDoPredio } from "./MapaDaHolding";
/** Entorno enxuto da fábrica: rua, doca e umas árvores. */
export { MARGEM, Mundo, RUA } from "../factory/codeden-floor/floor/mundo";
/** Quantas vagas cada baia tem agora. */
export { REGRA, vagasPara, type Vagas } from "../factory/codeden-floor/scene/vagas";
/** Painel por cima da cena. */
export { cartoesVivos, painelVivo } from "../factory/codeden-floor/PainelVivo";
export { type Pessoa, colunaDaEquipe, emOrdem, equipeAoVivo, fraseDoPasso, haQuanto, prenderNaCena, rostosNaCena, semCobrir } from "./EquipeAoVivo";
export { botaoDaCena, colunaDeBotoes } from "./BotaoDaCena";
export { Luminarias, luminariasDe, pontosDeLuz } from "../factory/codeden-floor/floor/luminarias";
export { Folego, NITIDEZ } from "../factory/codeden-floor/floor/folego";
