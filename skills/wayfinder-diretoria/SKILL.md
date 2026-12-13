---
name: wayfinder-diretoria
description: Mapear decisões multidisciplinares da diretoria OrgFy ao longo de várias sessões, distinguindo destino, perguntas abertas, fronteira de decisões e alçadas de Iris, Bento e Helton.
---

# Wayfinder da Diretoria OrgFy

Use quando uma iniciativa tiver incertezas reais que atravessam várias sessões. Para uma decisão que cabe em uma conversa, pergunte diretamente à alçada responsável. Este fluxo mapeia decisões; não implementa o destino.

## Alçadas obrigatórias

Antes de formular ou encaminhar uma pergunta, classifique-a:

- **Rumo, visão, prioridade, escopo ou decisão estratégica:** encaminhe à **OrgFy Iris (CEO)**. Iris responde as perguntas de rumo dentro da alçada dela.
- **Operação, esteira, sequência operacional, limites operacionais ou execução da fábrica:** encaminhe ao **OrgFy Bento (COO)**. Bento responde as perguntas operacionais dentro da alçada dele.
- **Fechamento do mapa, confirmação do destino final ou qualquer caminho `FOUNDER_ONLY`:** encaminhe ao **Helton (Founder)**. Somente Helton fecha o mapa e decide os caminhos reservados ao Founder.

Não encaminhe todas as perguntas ao Founder. Não responda por Iris, Bento ou Helton, nem trate silêncio como aceite. Se uma pergunta misturar alçadas, divida-a em decisões menores e encaminhe cada uma à pessoa responsável. Use `authority.mjs` para a tabela canônica de roteamento; se a categoria não estiver clara, pare e peça que Iris/Bento definam o escopo antes de avançar.

## Chart the map

1. Nomeie um destino pequeno e verificável antes de listar perguntas. Um mapa deve fechar em uma decisão ou artefato definido, não em uma iniciativa inteira.
2. Registre o que já sabemos, a fronteira de perguntas respondíveis, a névoa ainda não formulável e o que fica fora do escopo.
3. Para cada pergunta aberta, registre título legível, uma pergunta decisória, tipo (`research`, `prototype`, `grilling` ou `task`), alçada responsável, bloqueios e critério de resolução.
4. Use research para fatos que podem ser verificados em fontes; grilling para decisões humanas; prototype para reduzir incerteza concreta, mantendo a escolha com a alçada humana; task para um impedimento do mundo real. Não disfarce implementação como task.
5. Mantenha uma pergunta de decisão por sessão. Research factual pode ocorrer em paralelo, sem decidir por uma pessoa.
6. Ao resolver uma pergunta, registre resposta, decisor e evidência no ticket e atualize o índice do mapa. O mapa é índice e histórico, não substitui a fonte primária.
7. Reavalie a fronteira e a névoa após cada resolução. Não crie tickets futuros em cascata quando as primeiras respostas podem mudar o plano.
8. Não escreva código nem altere sistemas durante o mapeamento. Notas do mapa não autorizam execução.
9. Quando a fronteira estiver vazia, apresente o destino, decisões e evidências a Helton. O mapa só fecha com aceite explícito de Helton; então encaminhe a síntese para o fluxo Specsfy. Fechar o mapa não aprova a implementação.

## Restrições operacionais

- O mapa vive no tracker privado aprovado pela diretoria. Não publique mapas ou perguntas abertas no canal Buzz.
- O canal Buzz pode anunciar decisões já fechadas, sem substituir o registro no tracker.
- Respeite limites de tentativas, orçamento, expiração e quantidade de mapas definidos pela governança vigente; não invente nem altere esses limites durante o charting.
- Não ligue agentes, automações, runner ou autoMerge como parte de um mapa.
- Registre dependências como bloqueios explícitos. Se o tracker não oferecer bloqueios nativos, use a convenção textual aprovada e acompanhe manualmente a fronteira.

## Trabalho através do mapa

Ao continuar um mapa existente, leia o mapa e a evidência ligada antes de agir. Trabalhe em uma pergunta desbloqueada por sessão, atribua-a à alçada correta, produza a resposta/evidência do tipo pedido e atualize o índice. Nunca feche uma decisão humana em nome da pessoa responsável.
