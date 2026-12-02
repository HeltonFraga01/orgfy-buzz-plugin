// ─────────────────────────────────────────────────────────────────────────────
// TAB ERROR BOUNDARY (SPEC-0027 FR-001)
// Isola falhas de renderização em abas individuais da OrgFy Factory para que um
// campo inesperado ou schema divergente nunca derrube a página inteira no Buzz.
// Usa exclusivamente ctx.react (zero import runtime de React).
// ─────────────────────────────────────────────────────────────────────────────

import type { Context } from "@buzz/author";

export interface TabErrorBoundaryProps {
  tabKey: string;
  onRetry?: () => void;
  children?: any;
}

export function createTabErrorBoundary(ctx: Context | any): any {
  const React = ctx?.react;
  const h = React?.createElement;
  const BaseComponent = React?.Component;

  if (!BaseComponent || !h) {
    return function PassthroughBoundary(props: TabErrorBoundaryProps) {
      return props.children ?? null;
    };
  }

  return class OrgFyTabErrorBoundary extends BaseComponent<
    TabErrorBoundaryProps,
    { hasError: boolean; errorMessage: string; errorTab: string }
  > {
    constructor(props: TabErrorBoundaryProps) {
      super(props);
      this.state = { hasError: false, errorMessage: "", errorTab: props.tabKey };
    }

    static getDerivedStateFromError(error: any) {
      return {
        hasError: true,
        errorMessage: error instanceof Error ? error.message : String(error || "Erro desconhecido na aba"),
      };
    }

    componentDidUpdate(prevProps: TabErrorBoundaryProps) {
      if (this.state.hasError && prevProps.tabKey !== this.props.tabKey) {
        this.setState({ hasError: false, errorMessage: "", errorTab: this.props.tabKey });
      }
    }

    componentDidCatch(error: any) {
      console.error(`[ORGFY TabErrorBoundary:${this.props.tabKey}]`, error);
    }

    render() {
      if (!this.state.hasError) {
        return this.props.children ?? null;
      }
      return h(
        "div",
        {
          className: "of-card-pad",
          "data-orgfy-tab-error-boundary": this.props.tabKey,
          style: {
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            borderColor: "var(--status-failed, #ef4444)",
            maxWidth: "680px",
          },
        },
        h(
          "div",
          { style: { display: "flex", alignItems: "center", gap: "8px" } },
          h("span", { className: "of-pill", "data-tone": "failed" }, "Aba isolada com erro"),
          h("strong", { style: { fontSize: "13.5px" } }, `Falha ao renderizar "${this.props.tabKey}"`)
        ),
        h(
          "div",
          { className: "of-muted", style: { fontSize: "12px", lineHeight: 1.5 } },
          "O Error Boundary isolou esta aba para evitar que o plugin inteiro trave no Buzz Desktop. Você pode navegar normalmente pelas outras abas ou tentar recarregar."
        ),
        h(
          "pre",
          {
            className: "of-mono",
            style: {
              margin: 0,
              padding: "10px 12px",
              borderRadius: "8px",
              background: "var(--muted, rgba(0,0,0,0.25))",
              fontSize: "11px",
              overflowX: "auto",
              whiteSpace: "pre-wrap",
            },
          },
          this.state.errorMessage
        ),
        h(
          "div",
          { style: { display: "flex", gap: "8px" } },
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "primary",
              onClick: () => {
                this.setState({ hasError: false, errorMessage: "", errorTab: this.props.tabKey });
                try {
                  this.props.onRetry?.();
                } catch {}
              },
            },
            "↻ Tentar novamente"
          )
        )
      );
    }
  };
}
