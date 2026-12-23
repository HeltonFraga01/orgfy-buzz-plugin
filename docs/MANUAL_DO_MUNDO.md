# Manual do mundo OrgFy

Versão 1. É o padrão visual de toda empresa, fábrica e cidade da holding. O código que ele descreve entra por `src/mundo/index.ts`, e `tests/mundo_padrao.test.mjs` reprova o PR em que manual e código se separam.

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

## O que não se negocia

1. **Só dado lido vira cena.** Boneco é agente do cadastro. Prédio com letreiro é empresa. Janela acesa é agente trabalhando. O que não foi lido aparece como não lido.
2. **Enfeite não tem letreiro.** Casas, carros e árvores são bairro e não dizem nada.
3. **Nada de quina viva.** Toda peça sai do `Lote`, com chanfro.
4. **Uma cor de destaque.** É a do tema de quem usa. A base é branco, grafite e aço. Cor forte só em letreiro de empresa, tipo de card e estado.
5. **Silhueta antes de detalhe.** De longe, cada empresa se reconhece pela forma.
6. **Nada tapa número.** Placa, cartão e etiqueta ficam livres em qualquer cena nova.
7. **Tem que ser leve.** Orçamento: 16 ms por quadro a 1600 por 930 com nitidez 1,6, medido na sua máquina antes do PR. Tela parada também gasta: a fábrica cai de 24 para 10 quadros por segundo sem foco ou após um minuto sem toque, e o mapa para de vez.
8. **O caminho fica livre.** Estante, placa e máquina não ficam na frente nem atrás da escada do Mirante.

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
