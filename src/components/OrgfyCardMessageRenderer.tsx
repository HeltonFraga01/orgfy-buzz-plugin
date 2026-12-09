// T112 — Renderizador nativo de mensagem para cards estruturados `orgfy.card.v1` via Buzz 1.0.14 `messageData`
// Registrado via `ctx.conversation.registerMessage(...)` (src/features/conversation/contracts.ts:311-324)

import {
  extractOrgfyCardFromMessage,
  formatCardDonoLabel,
  ORGFY_CARD_SCHEMA,
  type OrgfyCardCiStatus,
  type OrgfyCardEstado,
  type OrgfyCardGateStatus,
} from "../services/card-message-data";

const ESTADO_LABELS: Record<OrgfyCardEstado, { label: string; color: string }> = {
  triagem: { label: "Triagem", color: "var(--text-secondary, #8b949e)" },
  despachado: { label: "Despachado", color: "var(--accent, #58a6ff)" },
  execucao: { label: "Em execução", color: "var(--accent, #58a6ff)" },
  revisao: { label: "Em revisão", color: "var(--status-warn, #d29922)" },
  pronto_merge: { label: "Pronto p/ merge", color: "var(--status-done, #3dd68c)" },
  feito: { label: "Feito", color: "var(--status-done, #3dd68c)" },
  bloqueado: { label: "Bloqueado", color: "var(--status-error, #f85149)" },
  quarentena: { label: "Quarentena", color: "var(--status-error, #f85149)" },
};

const CI_LABELS: Record<OrgfyCardCiStatus, { label: string; color: string }> = {
  verde: { label: "CI verde", color: "var(--status-done, #3dd68c)" },
  vermelho: { label: "CI vermelho", color: "var(--status-error, #f85149)" },
  rodando: { label: "CI rodando", color: "var(--accent, #58a6ff)" },
  pendente: { label: "CI pendente", color: "var(--status-warn, #d29922)" },
  ausente: { label: "CI —", color: "var(--text-secondary, #8b949e)" },
};

const GATE_LABELS: Record<OrgfyCardGateStatus, { label: string; color: string }> = {
  aprovado: { label: "GATE aprovado", color: "var(--status-done, #3dd68c)" },
  reprovado: { label: "GATE reprovado", color: "var(--status-error, #f85149)" },
  aguardando_humano: { label: "GATE humano", color: "var(--status-warn, #d29922)" },
  pendente: { label: "GATE pendente", color: "var(--text-secondary, #8b949e)" },
  na: { label: "GATE —", color: "var(--text-secondary, #8b949e)" },
};

export interface OrgfyCardRendererOptions {
  allowedSigners?: readonly string[];
  onOpenCard?: (cardId: string) => void;
}

export function createOrgfyCardMessageRenderer(
  React: any,
  opts?: OrgfyCardRendererOptions
) {
  const h = React?.createElement;
  const allowedSigners = opts?.allowedSigners;

  const OrgfyCardMessageComponent = (props: {
    message: any;
    canOpen?: (target: string) => boolean;
    open?: (target: string) => boolean;
  }) => {
    if (!h) return null;
    const parsed = extractOrgfyCardFromMessage(props?.message, allowedSigners);
    if (!parsed) return null;
    const { card, updatedAtMs } = parsed;
    const est = ESTADO_LABELS[card.estado] || ESTADO_LABELS.execucao;
    const ci = CI_LABELS[card.ci || "ausente"] || CI_LABELS.ausente;
    const gate = GATE_LABELS[card.gate || "na"] || GATE_LABELS.na;
    const donoLabel = formatCardDonoLabel(card.dono);
    const updatedStr = new Date(updatedAtMs).toISOString().replace("T", " ").slice(0, 16) + "Z";

    const badgeStyle = (color: string) => ({
      display: "inline-flex",
      alignItems: "center",
      padding: "2px 7px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 600,
      color,
      border: `1px solid ${color}`,
      background: "transparent",
    });

    return h(
      "div",
      {
        "data-orgfy-card-message": "true",
        "data-orgfy-card-schema": ORGFY_CARD_SCHEMA,
        "data-orgfy-card-id": card.id,
        "data-orgfy-card-estado": card.estado,
        style: {
          border: "1px solid var(--border-subtle, rgba(128,128,128,0.28))",
          borderRadius: "8px",
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          gap: "6px",
          background: "var(--surface-secondary, rgba(128,128,128,0.06))",
          maxWidth: "560px",
        },
      },
      h(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } },
        h(
          "div",
          { style: { display: "flex", alignItems: "center", gap: "6px", minWidth: 0 } },
          card.workKey &&
            h(
              "span",
              { style: { fontFamily: "monospace", fontSize: "11px", opacity: 0.8 } },
              card.workKey
            ),
          h(
            "strong",
            { style: { fontSize: "13px", fontWeight: 600 } },
            card.titulo
          )
        ),
        h("span", { style: badgeStyle(est.color), "data-orgfy-card-badge": "estado" }, est.label)
      ),
      h(
        "div",
        { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", fontSize: "11px" } },
        h("span", { style: badgeStyle(ci.color), "data-orgfy-card-badge": "ci" }, ci.label),
        h("span", { style: badgeStyle(gate.color), "data-orgfy-card-badge": "gate" }, gate.label),
        card.tip &&
          h(
            "span",
            { style: { fontFamily: "monospace", opacity: 0.85 }, "data-orgfy-card-tip": card.tip },
            `tip ${card.tip.slice(0, 8)}`
          ),
        donoLabel &&
          h(
            "span",
            { style: { opacity: 0.85 }, "data-orgfy-card-dono": donoLabel },
            `dono: ${donoLabel}`
          ),
        h(
          "span",
          { style: { opacity: 0.65, marginLeft: "auto" }, "data-orgfy-card-updated": updatedStr },
          updatedStr
        )
      ),
      card.motivo_bloqueio &&
        h(
          "div",
          {
            "data-orgfy-card-bloqueio": "true",
            style: { fontSize: "11px", color: "var(--status-error, #f85149)" },
          },
          `Bloqueio: ${card.motivo_bloqueio}`
        )
    );
  };

  return {
    id: "orgfy-card-v1",
    title: "OrgFy Card (orgfy.card.v1)",
    matches: (message: any): boolean => {
      try {
        return Boolean(extractOrgfyCardFromMessage(message, allowedSigners));
      } catch {
        return false;
      }
    },
    component: OrgfyCardMessageComponent,
  };
}
