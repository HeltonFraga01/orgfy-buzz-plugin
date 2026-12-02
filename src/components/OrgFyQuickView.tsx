// ─────────────────────────────────────────────────────────────────────────────
// ORGFY QUICK SWITCHER — BUZZ DESKTOP v1.0.11 NATIVE QUICK VIEW (SPEC-0026)
// Registrado via ctx.pages.registerQuickView({ id: "orgfy-quick-switcher" })
// e acionado globalmente via Mod+Shift+K (ctx.pages.openQuickView).
// Zero imports runtime de React — usa estritamente ctx.react e tokens CSS do Buzz.
// ─────────────────────────────────────────────────────────────────────────────

import type { Context } from "@buzz/author";

export const ORGFY_QUICK_VIEW_ID = "orgfy-quick-switcher";
export const ORGFY_QUICK_NAV_EVENT = "orgfy:quick-navigate";
export const ORGFY_QUICK_NAV_STORAGE_KEY = "orgfy_pending_quick_nav_v1";

export interface OrgFyQuickNavPayload {
  tenant?: string;
  tab?:
    | "holding"
    | "inbox"
    | "costs"
    | "automations"
    | "overview"
    | "board"
    | "floor"
    | "agents"
    | "vision"
    | "settings";
  action?: "refresh";
  ts: number;
}

export interface QuickViewActionItem {
  id: string;
  group: "Empresas da Holding" | "Telas da Fábrica" | "Ações Rápidas";
  title: string;
  subtitle: string;
  keywords: string;
  badge?: string;
  payload: Omit<OrgFyQuickNavPayload, "ts">;
}

export function buildQuickViewItems(activeTurnsCount = 0): QuickViewActionItem[] {
  return [
    // Empresas da Holding
    {
      id: "tenant:orgfy",
      group: "Empresas da Holding",
      title: "OrgFy Core",
      subtitle: "Abrir Visão Geral da fábrica principal",
      keywords: "orgfy core empresa fabrica principal",
      badge: "Core",
      payload: { tenant: "orgfy", tab: "overview" },
    },
    {
      id: "tenant:lumen-iptv",
      group: "Empresas da Holding",
      title: "Lumen IPTV",
      subtitle: "Abrir Visão Geral da subsidiária Lumen IPTV",
      keywords: "lumen iptv empresa subsidiaria",
      badge: "Operacional",
      payload: { tenant: "lumen-iptv", tab: "overview" },
    },
    {
      id: "tenant:saas-tributario",
      group: "Empresas da Holding",
      title: "SaaS Tributário",
      subtitle: "Abrir Visão Geral do SaaS Tributário",
      keywords: "saas tributario fiscal empresa",
      badge: "Planejado",
      payload: { tenant: "saas-tributario", tab: "overview" },
    },
    {
      id: "tenant:board",
      group: "Empresas da Holding",
      title: "Conselho da Holding (Board)",
      subtitle: "Abrir Sala de Reunião 3D, Portfólio e Aprovações",
      keywords: "conselho board holding iris cto cfo cpo coo cro cgo",
      badge: "Board",
      payload: { tenant: "board", tab: "overview" },
    },
    // Telas da Fábrica
    {
      id: "tab:floor",
      group: "Telas da Fábrica",
      title: "Andar 3D / Torre da Holding",
      subtitle: "Visualização isométrica ao vivo dos agentes e esteiras",
      keywords: "andar 3d floor torre bonecos ao vivo",
      badge: activeTurnsCount > 0 ? `⚡ ${activeTurnsCount}` : "3D",
      payload: { tab: "floor" },
    },
    {
      id: "tab:board",
      group: "Telas da Fábrica",
      title: "Fábrica · Board (Kanban)",
      subtitle: "Raias determinísticas, PRs em revisão e fila de merge",
      keywords: "board kanban raias cards prs merge",
      payload: { tab: "board" },
    },
    {
      id: "tab:inbox",
      group: "Telas da Fábrica",
      title: "Inbox & Question Cards",
      subtitle: "Itens aguardando decisão, aprovações e alertas",
      keywords: "inbox question cards decisoes pendencias",
      payload: { tab: "inbox" },
    },
    {
      id: "tab:agents",
      group: "Telas da Fábrica",
      title: "Agentes, Eval & MCP Tools",
      subtitle: "Roster vivo, reconciliação de modelos e auditoria SHA-256",
      keywords: "agentes eval modelos mcp tools sha256",
      payload: { tab: "agents" },
    },
    {
      id: "tab:costs",
      group: "Telas da Fábrica",
      title: "Uso & Custos (FinOps)",
      subtitle: "Telemetria nativa de tokens, gasto diário e sessões",
      keywords: "uso custos finops tokens gasto diario",
      payload: { tab: "costs" },
    },
    {
      id: "tab:automations",
      group: "Telas da Fábrica",
      title: "Automações & Workflows",
      subtitle: "Rotinas agendadas, templates Starter e export YAML",
      keywords: "automacoes workflows cron rotinas",
      payload: { tab: "automations" },
    },
    {
      id: "tab:vision",
      group: "Telas da Fábrica",
      title: "Canvas / Visão",
      subtitle: "Documento vivo do canal e estatuto da empresa",
      keywords: "canvas visao estatuto regras documento",
      payload: { tab: "vision" },
    },
    {
      id: "tab:settings",
      group: "Telas da Fábrica",
      title: "Configurações & Limites",
      subtitle: "Autonomia, Kill Switch, WIP e orçamento diário",
      keywords: "configuracoes settings limites wip kill switch",
      payload: { tab: "settings" },
    },
    // Ações Rápidas
    {
      id: "action:refresh",
      group: "Ações Rápidas",
      title: "Recarregar Fábrica Agora",
      subtitle: "Sincronizar status, KPIs e controle da Holding ao vivo",
      keywords: "recarregar refresh atualizar sincronizar",
      badge: "⌘R",
      payload: { action: "refresh" },
    },
  ];
}

export function filterQuickViewItems(items: QuickViewActionItem[], query: string): QuickViewActionItem[] {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.keywords.toLowerCase().includes(q)
  );
}

export function dispatchOrgFyQuickNavigate(ctx: Context | any, payload: Omit<OrgFyQuickNavPayload, "ts">): void {
  const fullPayload: OrgFyQuickNavPayload = { ...payload, ts: Date.now() };
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(ORGFY_QUICK_NAV_STORAGE_KEY, JSON.stringify(fullPayload));
    }
  } catch {}
  try {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(ORGFY_QUICK_NAV_EVENT, { detail: fullPayload }));
    }
  } catch {}
  try {
    if (ctx?.navigation?.open) {
      void ctx.navigation.open({
        version: 1,
        kind: "page",
        pluginId: "digital.cortexx.orgfy",
        pageId: "orgfy",
      });
    } else if (ctx?.navigation?.navigate) {
      ctx.navigation.navigate("orgfy");
    }
  } catch {}
}

export function createOrgFyQuickViewComponent(ctx: Context) {
  const React = ctx.react;
  const h = React.createElement;

  return function OrgFyQuickView({ close }: { close: () => void }) {
    const [query, setQuery] = React.useState<string>("");
    const [selectedIndex, setSelectedIndex] = React.useState<number>(0);
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    const activeTurnsCount = React.useMemo(() => {
      try {
        const snap = (ctx as any)?.relay?.snapshot?.()?.session?.agentActivity?.snapshot?.();
        if (!snap) return 0;
        const local = Array.isArray(snap.local) ? snap.local : [];
        return local.filter((r: any) => r?.state === "working").length;
      } catch {
        return 0;
      }
    }, []);

    const allItems = React.useMemo(() => buildQuickViewItems(activeTurnsCount), [activeTurnsCount]);
    const filtered = React.useMemo(() => filterQuickViewItems(allItems, query), [allItems, query]);

    React.useEffect(() => {
      setSelectedIndex(0);
    }, [query]);

    React.useEffect(() => {
      try {
        inputRef.current?.focus?.();
      } catch {}
    }, []);

    const executeItem = React.useCallback(
      (item: QuickViewActionItem | undefined) => {
        if (!item) return;
        dispatchOrgFyQuickNavigate(ctx, item.payload);
        try {
          close();
        } catch {}
      },
      [close]
    );

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((idx: number) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((idx: number) => (filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        executeItem(filtered[selectedIndex]);
      }
    };

    return h(
      "div",
      {
        "data-orgfy-quick-view": "true",
        style: {
          display: "flex",
          flexDirection: "column",
          width: "100%",
          minWidth: "420px",
          maxHeight: "460px",
          backgroundColor: "var(--surface, var(--bg-panel, #18181b))",
          color: "var(--foreground, var(--text-primary, #f4f4f5))",
          fontFamily: "inherit",
          overflow: "hidden",
        },
        onKeyDown: handleKeyDown,
      },
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "12px 14px",
            borderBottom: "1px solid var(--border, rgba(255,255,255,0.1))",
          },
        },
        h("span", { style: { fontSize: "12px", fontWeight: 700, color: "var(--affordance-accent-prominent, #10b981)" } }, "OrgFy"),
        h("input", {
          ref: inputRef,
          type: "text",
          value: query,
          placeholder: "Ir para empresa, tela da fábrica ou ação...",
          "aria-label": "Filtrar destinos do OrgFy",
          onChange: (e: any) => setQuery(e.target.value),
          style: {
            flex: 1,
            background: "transparent",
            border: "none",
            outline: "none",
            color: "inherit",
            fontSize: "13px",
            fontFamily: "inherit",
          },
        }),
        h(
          "span",
          {
            style: {
              fontSize: "10px",
              opacity: 0.6,
              fontFamily: "monospace",
            },
          },
          "↑↓ · Enter · Esc"
        )
      ),
      h(
        "div",
        {
          style: {
            overflowY: "auto",
            padding: "6px",
            display: "flex",
            flexDirection: "column",
            gap: "2px",
          },
        },
        filtered.length === 0
          ? h(
              "div",
              {
                style: {
                  padding: "24px 12px",
                  textAlign: "center",
                  fontSize: "12px",
                  opacity: 0.65,
                },
              },
              `Nenhum destino encontrado para "${query}".`
            )
          : filtered.map((item: QuickViewActionItem, idx: number) => {
              const active = idx === selectedIndex;
              return h(
                "button",
                {
                  key: item.id,
                  type: "button",
                  "data-quick-view-item": item.id,
                  onMouseEnter: () => setSelectedIndex(idx),
                  onClick: () => executeItem(item),
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    width: "100%",
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: "7px",
                    border: "none",
                    cursor: "pointer",
                    backgroundColor: active
                      ? "var(--affordance-selected, rgba(255,255,255,0.09))"
                      : "transparent",
                    color: "inherit",
                    fontFamily: "inherit",
                  },
                },
                h(
                  "div",
                  { style: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 } },
                  h("span", { style: { fontSize: "12.5px", fontWeight: 600 } }, item.title),
                  h("span", { style: { fontSize: "11px", opacity: 0.68 } }, item.subtitle)
                ),
                h(
                  "div",
                  { style: { display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 } },
                  item.badge &&
                    h(
                      "span",
                      {
                        style: {
                          fontSize: "10px",
                          padding: "2px 6px",
                          borderRadius: "999px",
                          backgroundColor: "var(--accent-3, rgba(16,185,129,0.16))",
                          color: "var(--affordance-accent-prominent, #10b981)",
                          fontWeight: 600,
                        },
                      },
                      item.badge
                    ),
                  h("span", { style: { fontSize: "10px", opacity: 0.5 } }, item.group)
                )
              );
            })
      )
    );
  };
}
