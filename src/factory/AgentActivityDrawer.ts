// Adaptado de CodeDen (MIT) commit b0b2a5a: drawer lateral nativo de Atividade / Transcript ao vivo do agente no Buzz.
// Monta diretamente a aba nativa `role: "activity"` do tipo de agente registrado em `ctx.agents.types()`
// (ex.: Pi / Goose / Claude ActivityTab + TranscriptPanel) dentro de um `ctx.panels.ui.Workspace` próprio
// acoplado na lateral direita, isolando o `TabHost` para que o `PanelLocalTab` ("OrgFy · channel") abra
// sempre na barra de abas da DIREITA (nunca sobrescrevendo a aba OrgFy Factory na esquerda).

import type { Context } from "@buzz/author";
import type { LiveAgentTurn } from "./buzz-live-telemetry";

export interface AgentActivityTarget {
  agentKey?: string;
  pubkey?: string;
  name?: string;
  channelId?: string;
  rootId?: string;
  opening: number;
}

export interface AgentActivityDrawerProps {
  target: AgentActivityTarget | null;
  liveTurn?: LiveAgentTurn | null;
  onOpenChat?: () => void;
  onOpenProfileInBuzz?: () => void;
  onOpenConversation?: (channelId: string, threadRootId?: string) => void;
  onClose: () => void;
}

export function resolveNativeAgentActivityTab(
  ctx: Context,
  target: { agentKey?: string; pubkey?: string; name?: string } | null
): { rawAgent: any; ActivityTabComponent: any } | null {
  if (!target) return null;
  try {
    const agentsApi = (ctx as any)?.agents;
    const snapAgents: any[] = Array.isArray(agentsApi?.snapshot?.()?.agents)
      ? agentsApi.snapshot().agents
      : [];
    const pkLow = String(target.pubkey || "").trim().toLowerCase();
    const keyStr = String(target.agentKey || "").trim();
    const nameLow = String(target.name || "").trim().toLowerCase();

    const rawAgent =
      (keyStr ? snapAgents.find((a) => String(a?.key || "") === keyStr) : null) ||
      (pkLow ? snapAgents.find((a) => String(a?.pubkey || "").toLowerCase() === pkLow) : null) ||
      (nameLow ? snapAgents.find((a) => String(a?.name || "").toLowerCase() === nameLow) : null) ||
      null;
    if (!rawAgent) return null;

    const types: any[] = typeof agentsApi?.types === "function" ? agentsApi.types() : [];
    const agentType = types.find((t) => String(t?.key || "") === String(rawAgent.type || ""));
    const tabs: any[] = Array.isArray(agentType?.tabs) ? agentType.tabs : [];
    const activityTab =
      tabs.find((t) => t?.role === "activity" && typeof t?.component === "function") ||
      tabs.find(
        (t) =>
          typeof t?.component === "function" &&
          /activity|transcript/i.test(String(t?.id || t?.title || ""))
      ) ||
      null;

    if (!activityTab?.component) return null;
    return { rawAgent, ActivityTabComponent: activityTab.component };
  } catch {
    return null;
  }
}

export function createAgentActivityDrawer(ctx: Context) {
  const React = ctx.react;
  const h = React.createElement;

  const ActivityErrorBoundary: any =
    typeof React?.Component === "function"
      ? class ActivityErrorBoundaryImpl extends React.Component<
          { resetKey: string; onFallback?: () => void; children?: any },
          { error: string | null }
        > {
          constructor(props: any) {
            super(props);
            this.state = { error: null };
          }
          static getDerivedStateFromError(err: any) {
            return { error: err instanceof Error ? err.message : String(err || "Erro ao renderizar Transcript") };
          }
          componentDidUpdate(prevProps: any) {
            if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
              this.setState({ error: null });
            }
          }
          render() {
            if (this.state.error) {
              return h(
                "div",
                {
                  style: {
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    fontSize: "12px",
                  },
                },
                h("div", { style: { fontWeight: 600, color: "var(--status-failed, #f87171)" } }, "Não foi possível renderizar o Transcript nativo aqui."),
                h("div", { className: "of-muted of-mono", style: { fontSize: "11px" } }, this.state.error),
                this.props.onFallback &&
                  h(
                    "button",
                    { type: "button", className: "of-btn", "data-variant": "primary", onClick: this.props.onFallback },
                    "Abrir atividade no Buzz ↗"
                  )
              );
            }
            return this.props.children;
          }
        }
      : ({ children }: { children?: any }) => children ?? null;

  return function AgentActivityDrawer(props: AgentActivityDrawerProps) {
    const { target, liveTurn, onOpenChat, onOpenProfileInBuzz, onOpenConversation, onClose } = props;
    const panelRef = React.useRef<HTMLElement | null>(null);

    React.useEffect(() => {
      if (!target) return;
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key === "Escape") onClose();
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [target, onClose]);

    const resolved = React.useMemo(
      () => resolveNativeAgentActivityTab(ctx, target),
      [target?.agentKey, target?.pubkey, target?.name, target?.opening]
    );

    const noopDone = React.useCallback(() => {}, []);
    const noopSave = React.useCallback(async () => {}, []);

    const conversation = React.useMemo(() => {
      if (!target?.channelId) return undefined;
      return {
        channelId: target.channelId,
        ...(target.rootId ? { rootId: target.rootId } : {}),
      };
    }, [target?.channelId, target?.rootId]);

    const initialTranscript = React.useMemo(() => {
      if (!target?.channelId) return undefined;
      return { opening: target.opening, done: noopDone };
    }, [target?.channelId, target?.opening, noopDone]);

    // Pi ActivityTab ignora `initialTranscript` por design (lista conversas assincronamente e mostra o botão
    // "View transcript"). Observamos apenas este painel lateral direito por até 4s após cada clique em View Activity
    // para abrir o Transcript da conversa atual automaticamente em 1 clique, sem parar na lista intermediária.
    React.useEffect(() => {
      if (!target) return;
      const root = panelRef.current;
      if (!root) return;
      let fired = false;
      const tryAutoOpenTranscript = (): boolean => {
        if (fired) return true;
        // Se uma aba local de Transcript já foi aberta no PanelWorkspace, não dispara novamente
        if (root.querySelectorAll('[role="tab"]').length > 1) {
          fired = true;
          return true;
        }
        const btn = root.querySelector<HTMLButtonElement>('button[aria-label^="View transcript"]');
        if (btn && !btn.disabled) {
          fired = true;
          btn.click();
          return true;
        }
        return false;
      };

      if (tryAutoOpenTranscript()) return;
      const observer = new MutationObserver(() => {
        if (tryAutoOpenTranscript()) observer.disconnect();
      });
      observer.observe(root, { childList: true, subtree: true });
      const timer = setTimeout(() => observer.disconnect(), 4000);
      return () => {
        observer.disconnect();
        clearTimeout(timer);
      };
    }, [target?.opening, target?.agentKey, target?.pubkey, target?.channelId, target?.rootId]);

    if (!target) return null;

    const rawAgent = resolved?.rawAgent || null;
    const ActivityTabComponent = resolved?.ActivityTabComponent || null;
    const NativePanelWorkspace = (ctx as any)?.panels?.ui?.Workspace || null;
    const displayName = rawAgent?.name || target.name || target.agentKey || "Agente";
    const modelLabel = rawAgent?.config?.model
      ? `${rawAgent?.config?.provider || "pi"} · ${rawAgent.config.model}`
      : "";
    const resetKey = `${rawAgent?.key || target.agentKey || target.pubkey || ""}:${target.channelId || ""}:${target.rootId || ""}:${target.opening}`;

    const avatarNode = rawAgent?.picture
      ? h("img", {
          src: rawAgent.picture,
          alt: displayName,
          style: {
            width: "16px",
            height: "16px",
            borderRadius: "4px",
            objectFit: "cover",
            flexShrink: 0,
          },
        })
      : h(
          "span",
          {
            className: "of-brand-icon",
            style: { width: "16px", height: "16px", fontSize: "9px", flexShrink: 0 },
          },
          displayName.charAt(0).toUpperCase()
        );

    const activityBody = h(
      "div",
      {
        "data-orgfy-activity-body": "true",
        style: {
          position: "relative",
          flex: 1,
          minHeight: 0,
          height: "100%",
          overflowY: "auto",
          padding: "14px 16px",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box",
        },
      },
      ActivityTabComponent && rawAgent
        ? h(
            ActivityErrorBoundary,
            { resetKey, onFallback: onOpenProfileInBuzz },
            h(ActivityTabComponent, {
              key: `${rawAgent.key}:${target.channelId || ""}:${target.rootId || ""}`,
              agent: rawAgent,
              conversation,
              initialTranscript,
              close: onClose,
              openConversation: onOpenConversation,
              save: noopSave,
            })
          )
        : h(
            "div",
            {
              className: "of-surface",
              style: {
                padding: "14px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                fontSize: "12px",
              },
            },
            h(
              "div",
              { style: { fontWeight: 600 } },
              liveTurn ? liveTurn.stepLabel : `Transcript nativo indisponível para ${displayName}`
            ),
            h(
              "div",
              { className: "of-muted", style: { fontSize: "11.5px", lineHeight: 1.5 } },
              "O tipo de agente deste runner não expôs uma aba nativa de atividade neste dispositivo. Você pode abrir o perfil ou o chat lateral no Buzz."
            ),
            onOpenProfileInBuzz &&
              h(
                "button",
                {
                  type: "button",
                  className: "of-btn",
                  "data-variant": "primary",
                  style: { alignSelf: "flex-start" },
                  onClick: onOpenProfileInBuzz,
                },
                "Abrir perfil no Buzz ↗"
              )
          )
    );

    const compactToolbarActions = h(
      "div",
      { style: { display: "inline-flex", alignItems: "center", gap: "5px", flexShrink: 0, paddingRight: "4px" } },
      liveTurn &&
        h(
          "span",
          {
            className: "of-pill",
            "data-tone": liveTurn.state === "error" ? "failed" : "running",
            style: { fontSize: "10px", padding: "1px 6px", flexShrink: 0 },
          },
          liveTurn.state === "error" ? "Erro" : "Ao vivo"
        ),
      onOpenChat &&
        h(
          "button",
          {
            type: "button",
            className: "of-btn",
            style: { padding: "3px 8px", fontSize: "11px" },
            title: `Abrir chat lateral de ${displayName}`,
            onClick: onOpenChat,
          },
          "Chat ↗"
        ),
      onOpenProfileInBuzz &&
        h(
          "button",
          {
            type: "button",
            className: "of-btn",
            style: { padding: "3px 8px", fontSize: "11px" },
            title: `Abrir perfil de ${displayName} no Buzz`,
            onClick: onOpenProfileInBuzz,
          },
          "Perfil ↗"
        ),
      h(
        "button",
        {
          type: "button",
          className: "of-btn",
          style: { padding: "3px 8px", fontSize: "12px" },
          title: "Fechar atividade",
          "aria-label": "Fechar atividade",
          onClick: onClose,
        },
        "×"
      )
    );

    return h(
      "aside",
      {
        ref: panelRef,
        className: "of-sheet-panel",
        "data-agent-activity-drawer": "true",
        "data-activity-docked": "right",
        "data-activity-tab-host": NativePanelWorkspace ? "native-workspace" : "inline-fallback",
        role: "complementary",
        "aria-label": `Atividade de ${displayName}`,
        style: {
          width: "min(480px, 46vw)",
          minWidth: "min(340px, 90vw)",
          height: "100%",
          padding: 0,
          gap: 0,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          borderLeft: "1px solid var(--border-strong)",
          background: "var(--card)",
          boxShadow: "-8px 0 24px rgba(0, 0, 0, 0.22)",
        },
      },
      NativePanelWorkspace
        ? h(NativePanelWorkspace, {
            key: `activity-ws:${rawAgent?.key || target.agentKey || target.pubkey || "agent"}`,
            value: "activity",
            select: () => {},
            label: `Atividade de ${displayName}`,
            focusOnMount: false,
            actions: compactToolbarActions,
            items: [
              {
                id: "activity",
                label: displayName,
                icon: avatarNode,
                close: onClose,
                content: activityBody,
              },
            ],
          })
        : h(
            React.Fragment,
            null,
            h(
              "style",
              null,
              `
                [data-orgfy-activity-body="true"] > div {
                  min-height: 100%;
                }
                [data-orgfy-activity-body="true"] section[aria-label] {
                  position: absolute;
                  inset: 0;
                  z-index: 5;
                  display: flex;
                  flex-direction: column;
                  min-height: 0;
                  height: 100%;
                  overflow: hidden;
                  background: var(--surface-panel, var(--card, #111318));
                }
              `
            ),
            h(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--border)",
                  flexShrink: 0,
                },
              },
              avatarNode,
              h(
                "div",
                { style: { flex: 1, minWidth: 0 } },
                h("strong", { style: { fontSize: "13.5px" } }, `${displayName} · Atividade`),
                modelLabel && h("div", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, modelLabel)
              ),
              compactToolbarActions
            ),
            activityBody
          )
    );
  };
}
