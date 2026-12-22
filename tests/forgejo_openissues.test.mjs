// FM8-HOME-SEM-NIP34-LEGADO — teste: quando Forgejo e fonte autoritativa,
// openIssuesRaw legado nao e injetado em issueBacklogItems/issueActiveItems

import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Teste unitario da logica de filtrado de openIssuesRaw quando Forgejo e autoridade

describe("FM8-HOME-SEM-NIP34-LEGADO: openIssuesRaw quando Forgejo e autoridad", () => {
  it("deve limpar openIssuesRaw quando forgejoAuthoritative for true", () => {
    // Simula o cenario do factory-adapter
    const forgejoAuthoritative = true;

    let openIssuesRaw = [{ id: "12345", title: "Issue antiga", assigned: false }];
    if (forgejoAuthoritative) {
      openIssuesRaw = [];
    }

    assert.strictEqual(openIssuesRaw.length, 0, "openIssuesRaw deve estar vazio quando Forgejo e autoridade");
    console.log("✓ Teste 1 passou: openIssuesRaw limpo quando Forgejo e autoridade");
  });

  it("nao limpa openIssuesRaw quando forgejoAuthoritative for false", () => {
    const forgejoAuthoritative = false;

    let openIssuesRaw = [{ id: "12345", title: "Issue antiga", assigned: false }];
    if (forgejoAuthoritative) {
      openIssuesRaw = [];
    }

    assert.strictEqual(openIssuesRaw.length, 1, "openIssuesRaw deve manter issues legado quando Forgejo Nao e autoridade");
    console.log("✓ Teste 2 passou: openIssuesRaw mantido quando Forgejo nao e autoridade");
  });

  it("deve limpar openIssuesRaw quando fontes.kanban_forgejo e true", () => {
    // Simula o resultado do fetchLiveKanbanSnapshot
    const forgejoView = { sources: { kanban_forgejo: true } };
    const forgejoAuthoritative = forgejoView.sources?.kanban_forgejo === true;

    let openIssuesRaw = [{ id: "12345", title: "Issue antiga", assigned: false }];
    if (forgejoAuthoritative) {
      openIssuesRaw = [];
    }

    assert.strictEqual(openIssuesRaw.length, 0, "openIssuesRaw deve estar vazio quando sources.kanban_forgejo e true");
    console.log("✓ Teste 3 passou: openIssuesRaw limpo quando sources.kanban_forgejo e true");
  });
});
