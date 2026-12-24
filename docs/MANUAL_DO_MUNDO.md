# Manual do mundo OrgFy

Versão 6. É o padrão visual de toda empresa, fábrica e cidade da holding. O código que ele descreve entra por `src/mundo/index.ts`, e `tests/mundo_padrao.test.mjs` reprova o PR em que manual e código se separam.

## Como uma empresa nova entra

Não há passo de design. O cadastro em `empresas/<slug>.json`, criado por `holding_scaffold.py`, basta: a fábrica, o Mirante, o andar na Torre e o prédio no mapa saem do mesmo código. Quem quiser escolher põe no cadastro:

```json
"mundo": { "predio": "anel", "cor": 250 }
```

`predio` é um nome do catálogo e `cor` é o matiz do letreiro, de 0 a 360. Sem o campo, a cidade escolhe pelo nome da empresa, sempre igual, sem repetir prédio nem cor enquanto houver opção livre.

## As três telas

| Tela | O que é | Onde mora |
| --- | --- | --- |
| Mapa da holding | A cidade. Cada empresa é um prédio, e entrar nele abre a fábrica | `floor/cidade.ts`, `floor/mapa.ts`, `src/mundo/MapaDaHolding.tsx` |
| Torre | A sede por dentro, um andar por empresa. Abre pelo prédio da holding | `HoldingTower3DCanvas.tsx` |
| Fábrica | A esteira de uma empresa, com o Mirante em cima | `floor/world.ts`, `Floor3DCanvas.tsx` |

A cidade fica só no mapa. Em volta da fábrica há rua, doca e umas árvores, nada mais: cada tela gasta só com o que conta.

## Como evoluir

Melhorou uma peça aqui, melhorou em todas as empresas na instalação seguinte: nenhuma tem cópia. Mudança que se vê sobe `MUNDO_VERSAO` e a versão deste manual.

- **Prédio novo:** um nome em `ARQUITETURAS`, uma função em `PROJETOS` que só usa o `Canteiro`, e uma linha no catálogo abaixo.
- **Peça nova:** nasce em `floor/`, montada com `Lote`, e é exportada em `src/mundo/index.ts`.
- **Cor nova:** entra em `palette.ts`, nunca solta no meio do código.

## A aparência do agente

Cada aparência é um pacote em `src/mundo/aparencias/`. A Fábrica, a Torre e a Sala não conhecem peça nenhuma: perguntam ao registro e mandam o pacote montar. Por isso trocar, somar ou tirar uma aparência não mexe na fábrica.

| Pacote | O que é |
| --- | --- |
| `androide` | O padrão. Casco claro, junta escura, rosto de vidro com filete de luz |
| `pintinho` | Corpo redondo, bico e cachecol na cor da função |
| `mago` | Túnica, chapéu com estrela acesa no estado; barba nas variantes pares, cabelo comprido nas ímpares |
| `gente` | Pessoa de moletom, com quatro cortes de cabelo |

O agente escolhe pelo cadastro: `mago` ou, com a cor, `mago:3` (de 0 a 5). Sem escolha, a casa sorteia pelo nome, sempre igual em toda tela. Nome desconhecido usa o padrão:

```json
"agentes": { "OrgFy Iris": { "papel": "ceo", "aparencia": "mago:2" } }
```

- **Pacote novo:** um arquivo que devolve `Aparencia` (contrato em `tipos.ts`) e uma linha de `registrarAparencia`. Quem vem de fora chama a mesma função quando terminar de carregar; até lá o agente aparece com o padrão.
- **Só o que é usado pesa:** a geometria é feita quando o primeiro agente usa o pacote, e uma vez por cena.
- **O pacote não cria material:** escolhe entre os de `materiais.ts`. É isso que mantém uma chamada de desenho por peça, com 1 ou com 50 agentes.
- **Proporção:** quatro cabeças e meia de altura, ombro largo e perna curta. Corpo de proporção real fica miúdo ao lado de mesas, cadeiras e máquinas. Tudo isso está em `esqueleto.ts`, com as poses: personagem de duas pernas só desenha as peças por cima.
- **Tom:** personagem pode ser divertido; o estado é sério. Ele aparece na postura, na luz e no sinal, igual em todos. Desenho próprio, sem personagem de terceiros.

### O que se lê no agente

| Função | Equipamento | | Estado | Sinal ao lado da cabeça |
| --- | --- | --- | --- | --- |
| Coordena | Fone com microfone | | Sem tarefa | Cadeira |
| Revisa ou analisa | Ocular no rosto | | Pensando | Lupa |
| Constrói | Cinto de ferramentas | | Espera você | Mão |
| Integra | Bobina nas costas | | Espera outra coisa | Ampulheta, cabo, ficha ou pessoa |
| Pesquisa | Antena | | Falhou | Exclamação |
| | | | Entrou na main | Visto |

Trabalhando não leva sinal: a luz verde e as mãos no teclado já dizem. O equipamento é do pacote de aparência; o sinal é da fábrica e vale para qualquer pacote.

## Claro, entardecer e noite

O botão de tema fica entre os botões de cada cena e passa pelos três modos. Sem escolha, o OrgFy acompanha o aplicativo: claro ou entardecer. Quem desenha usa `readPalette()` e escuta `aoMudarTema`. O que tem luz própria multiplica por `brilho`, e nunca pergunta o tema. À noite, quem ilumina por dentro é a fileira de `floor/luminarias.ts`: a conta fica no material, uma vez por pixel, e dez luminárias custam o mesmo que uma. Lâmpada do motor (`PointLight`) pesa uma vez cada e não volta. Fora do salão fica a noite, e o poste não tem halo. O que fica por cima da cena é vidro escuro em todo tema e leva `data-sobre-cena`, para o texto nunca sumir.

## O que fica por cima da cena

- **Equipe ao vivo** (`src/mundo/EquipeAoVivo.ts`), no canto de cima à direita: rosto, nome e o que o agente faz, em português. Erro vem primeiro, depois resposta para ler, depois quem trabalha. Na cena fica só o rosto por cima do boneco; balão de texto solto se empilha e não volta.
- **Etiqueta** anda presa à caixa por `prenderNaCena`, no mesmo quadro do desenho. Quem cobriria outra sobe, e a haste mostra de quem ela é.
- **Botões** (`src/mundo/BotaoDaCena.ts`) em coluna, embaixo à direita, só com desenho.

## O que não se negocia

1. **Só dado lido vira cena.** Figura é agente do cadastro. Prédio com letreiro é empresa. Janela acesa é agente trabalhando. O que não foi lido aparece como não lido.
2. **Enfeite não tem letreiro.** Casas e árvores são bairro e não dizem nada.
3. **Nada de quina viva.** Toda peça sai do `Lote`, com chanfro.
4. **Uma cor de destaque.** É a do tema de quem usa. A base é branco, grafite e aço. Cor forte só em letreiro de empresa, tipo de card e estado.
5. **Silhueta antes de detalhe.** De longe, cada empresa se reconhece pela forma.
6. **Um número aparece num lugar só, e nada o tapa.** Na fábrica, cartões, barra e rodapé somem todos no botão Números. Número solto sobre a linha polui e não volta.
7. **Tem que ser leve.** Orçamento: 16 ms por quadro a 1600 por 930 com nitidez 1,6, medido na sua máquina antes do PR. Tela parada também gasta: a fábrica cai de 24 para 10 quadros por segundo sem foco ou após um minuto sem toque, e o mapa para de vez. Máquina que não acompanha a câmera perde um degrau de nitidez (`floor/folego.ts`) em vez de travar.
8. **A baia tem o tamanho do trabalho.** Mesa, esteira, máquina e estante nascem de `vagasPara` (`scene/vagas.ts`), que conta os cards de cada etapa. Cresce na hora e encolhe deixando uma fileira de folga. Quantidade fixa no desenho esconde trabalho e não volta.
9. **Veículo só com motivo.** A rua fica vazia: o caminhão sai quando um PR entra na main, e carro de enfeite não volta. Outro veículo só entra quando levar um pedido de verdade de um setor a outro.
10. **O caminho fica livre.** Estante, placa e máquina não ficam na frente nem atrás da escada do Mirante.
11. **A cena conta uma coisa de cada vez.** Luz, caminhão e passo seguinte esperam a caixa chegar, e não o dado mudar (`Linha.noLugar`). Card pronto quem leva é o agente: ele busca na bancada e volta para a mesa (`floor/encenar.ts`). `tests/cena_em_ordem.test.mjs` segue um card do começo ao fim.

## Catálogo de prédios

| Nome | Forma |
| --- | --- |
| `campus` | Pavilhões baixos em volta de um pátio, com painéis solares |
| `anel` | Anel de vidro com jardim no meio |
| `terracos` | Lajes deslocadas, com jardim em cada sobra |
| `onda` | Fita curva em camadas |
| `cubos` | Cubos empilhados fora de prumo |
| `cupula` | Base quadrada com cúpula de vidro e árvores dentro |
| `galpao` | Fábrica de telhado em dentes de serra |
| `torre` | A sede da holding; nenhuma outra empresa usa |

## O que cada coisa conta

| Dado | O que aparece |
| --- | --- |
| Estágio em implantação ou planejado | Terreno em obra, com guindaste |
| Estágio congelado, pausado ou suspenso | Obra coberta, sem guindaste |
| Tamanho da equipe | Número de andares |
| Agentes trabalhando | Parte das janelas acesas |
| Quadra sem empresa | Praça |
| PRs na main hoje, somando as empresas lidas | Número no balão do mapa |
| PR entra na main | Caixa no porta-paletes da fábrica, e o caminhão sai |
| Main vermelha | Fumaça escura na chaminé |
| Ideia registrada | O elevador desce do Mirante com ela |

## Referências

- Abertura de *Silicon Valley* (HBO), do estúdio yU+co: cidade isométrica em que empresas nascem, crescem e somem. Ficou a ideia de que cada empresa tem silhueta própria e a cidade conta a história. Nenhuma marca ou desenho foi copiado.
- Factory Skill, da Air Supply Technologies (MIT): sombra de contato, cor e peças chanfradas.
