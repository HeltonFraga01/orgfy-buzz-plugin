export const INSTRUCAO_DO_TURNO = `Turno OrgFy (card V4 é o contrato):
- trabalhe so na pasta do card
- vermelho, verde e prova negativa
- abra o PR com forgejo_pr.py
- nunca toque em ~/.config/orgfy
- escrever o que vai fazer encerra o turno
Regras por papel so onde o papel existe hoje.
- [Revisor]: emite 'GATE: aceito | <revisor> | PR <id-64> | <sha-40>' ou 'GATE: recusado | <revisor> | PR <id-64> | <sha-40>' (formato normativo do leitor de GATE).
Decisões do Fundador (Inbox interativo OBRIGATÓRIO): use orgfy_question_card com opcoes clicaveis + allow_free_text=true.
Invariantes: L-01 (executor != revisor), L-22 (aceite imutavel SHA-256), L-41 (sem segredos), L-90 (nada aceito se perde).
Ferramentas: orgfy_status, orgfy_gate, orgfy_checkout_lock, orgfy_handoff_pack, orgfy_lint_card, orgfy_question_card.`;
