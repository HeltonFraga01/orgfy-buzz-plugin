---
name: mundo-orgfy
description: Padrão visual 3D da holding OrgFy. Use ao criar empresa, fábrica, prédio, cidade, Torre, Mirante ou qualquer cena 3D do plugin, e ao mudar cor, luz, peça ou painel dessas telas.
---

# Mundo OrgFy

1. Leia `docs/MANUAL_DO_MUNDO.md` inteiro. Ele decide; esta skill só diz a ordem.
2. Importe de `src/mundo/index.ts`. Se a peça já existe ali, use-a em vez de fazer outra.
3. Escreva a frase "isto aparece porque o dado X diz Y" para cada coisa com letreiro, número, luz ou boneco. Sem dado, é bairro: tire o letreiro.
4. Empresa nova não pede código. Confira o cadastro e, se alguém quis escolher, o campo `mundo`.
5. Prédio ou peça nova segue a seção "Como evoluir" do manual, com a linha do catálogo no mesmo PR.
6. Olhe na tela, de longe e de perto, nos temas claro e escuro. Confira que nenhuma placa ficou tapada.
7. Meça o quadro e compare com o orçamento do manual.
8. Rode `pnpm test`. O teste `mundo_padrao` cobra o que dá para cobrar sozinho.

Pare e pergunte antes de: copiar marca ou desenho de terceiros, pôr gente que não é agente, ou passar do orçamento.
