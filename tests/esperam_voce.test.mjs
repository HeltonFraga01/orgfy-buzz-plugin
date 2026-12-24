// FM8-VISUAL-24-ESPERAM-VOCE-DE-VERDADE: o número de "Esperam você" é o de
// decisões que só o Fundador pode tomar (perguntas abertas da Inbox), e não o
// total de cards `bloqueado`. Cards bloqueados com trabalho na ponte (executor)
// ou com `SÓ COMEÇAR com` saem da conta; o bloqueado sem dono nem motivo segue
// em alerta ("sem dono").
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kpisVivos } from "../plugin.js";

const AGORA = Date.parse("2026-12-24T02:59:00-03:00");
const vivo = () => ({
  lido_em: AGORA / 1000,
  despachante: true,
  repos: [{ repo: "orgfy/orgfy", main: { sha: "a", ci: { estado: "success", checks: [], fase: null }, historico: [] }, abertos: [], mesclados: [] }],
});
const card = (id, etapa, executor) => ({ id, titulo: `Card ${id}`, etapa, executor, motivo_bloqueio: null });

describe("Esperam você — só o que é do Fundador", () => {
  it("RED: 5 cards com a ponte (executor) e nenhuma pergunta aberta mostram 0", () => {
    const cards = Array.from({ length: 5 }, (_, i) => card(`orgfy/orgfy#${i + 1}`, "bloqueado", "OrgFy Otto"));
    assert.equal(kpisVivos(vivo(), cards, AGORA).precisam_de_voce, 0);
  });

  it("uma pergunta aberta (bloqueado sem dono nem motivo) mostra 1", () => {
    const cards = [card("orgfy/orgfy#1", "bloqueado", null)];
    assert.equal(kpisVivos(vivo(), cards, AGORA).precisam_de_voce, 1);
  });

  it("prova negativa: voltar a contar todo card bloqueado faz o teste falhar", () => {
    const cards = Array.from({ length: 5 }, (_, i) => card(`orgfy/orgfy#${i + 1}`, "bloqueado", "OrgFy Otto"));
    assert.equal(kpisVivos(vivo(), cards, AGORA).precisam_de_voce, 0);
  });
});
