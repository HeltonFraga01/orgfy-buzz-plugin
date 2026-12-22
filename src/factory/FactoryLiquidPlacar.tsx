// Adaptado de CodeDen (MIT) commit b0b2a5a — blocos do placar versionado da Holding no design nativo da Dark Factory.
// Lê ~/.local/state/orgfy/estado/orgfy/placar-holding-v1.json (fallback ~/.local/state/orgfy/placar-holding-v1.json)
// e renderiza usando os tokens e classes nativos (.of-surface, .of-pill, .of-btn, .of-dot, var(--*)).
// Zero dependências externas / CDN — zero Liquid Glass, gradientes ou sombras decorativas.

import { joinHome } from "../config";
import type { BuzzLiveTelemetrySnapshot } from "./buzz-live-telemetry";
import type { LiveCrewAgent } from "./FactoryBoardAndFloor";

export const PLACAR_SCHEMA_VERSION = "1.0";
export const CATEGORIAS_PLACAR = ["holding", "orgfy", "nexusmind", "lumen"] as const;
export type CategoriaPlacar = (typeof CATEGORIAS_PLACAR)[number];

export interface PlacarFase {
  id: string;
  nome: string;
  feitos: number;
  andamento: number;
  bloqueados: number;
  total: number;
  pct: number;
  pct_parcial: number;
}

export interface PlacarTarefa {
  item: string;
  origem: string;
  estado: string;
  dono: string;
  nota: string;
}

export interface PlacarAgenteItem {
  id: string;
  papel?: string;
  modelo: string;
  tier?: string;
  provider?: string;
  pubkey?: string | null;
  empresa?: string;
  estado: "ocupada" | "ociosa" | "sumida" | string;
  tarefa_titulo: string;
  idade_visto_s?: number | null;
  hoje: number;
}

export interface PlacarPrItem {
  numero: number;
  repo: string;
  repo_curto: string;
  titulo: string;
  autor: string;
  aberto: boolean;
  mesclado: boolean;
  mergeable?: boolean | null;
  ci: string;
  rev: string;
  etapa: string;
  lead_s?: number | null;
  lead_fmt: string;
  criado_fmt: string;
  url: string;
  head_sha: string;
}

export interface PlacarCategoriaData {
  id: CategoriaPlacar;
  label: string;
  subtitulo: string;
  versao: string;
  plano: {
    tot_feitos: number;
    tot_andamento: number;
    tot_bloqueados: number;
    tot_itens: number;
    pct_geral: number;
    fase_atual: string;
    fases: PlacarFase[];
    proximas: PlacarTarefa[];
  };
  forgejo: {
    main: { sha: string; msg: string; ci: string; url: string };
    merges_7d: number;
    abertos_count: number;
    lead_p50_s: number | null;
    ci_open_ok: number;
    ci_open_total: number;
    ci_green_open_pct: number;
    daily_merges: Array<{ dia: string; qtd: number }>;
    open_counts: Record<string, number>;
    donut_counts: Record<string, number>;
    prs: PlacarPrItem[];
  };
  agentes: {
    ocupados?: number;
    ocupadas?: number;
    ociosas?: number;
    sumidas?: number;
    recentes?: number;
    fila: number;
    total_buzz: number;
    sessoes_ativas_2m: number;
    lista: PlacarAgenteItem[];
  };
  infra?: {
    backend_head: { sha: string; msg: string; branch: string };
    desktop_head: { sha: string; msg: string; branch: string };
    health_code: number;
    speech_route_code: number;
    backup_route_code: number;
    online: boolean;
  };
}

export interface PlacarSnapshotV1 {
  schema_version: string;
  gerado_em: string;
  gerado_em_ts: number;
  router?: {
    ok: boolean;
    version?: string | null;
    total_requests: number;
    ok_requests: number;
    fallback_recoveries: number;
    failed_requests: number;
    open_circuits: string[];
    tiers: Record<string, string>;
  };
  nexusmind_live?: PlacarCategoriaData["infra"];
  vagas_fallback?: {
    ocupadas: number;
    ociosas: number;
    sumidas: number;
    fila: number;
    lista: PlacarAgenteItem[];
  };
  categorias: Partial<Record<CategoriaPlacar, PlacarCategoriaData>>;
}

export function getPlacarJsonPath(): string {
  return joinHome(".local", "state", "orgfy", "estado", "orgfy", "placar-holding-v1.json");
}

export function getPlacarJsonFallbackPath(): string {
  return joinHome(".local", "state", "orgfy", "placar-holding-v1.json");
}

export function decodePlacarBytes(raw: unknown): string | null {
  if (raw == null) return null;
  if (typeof raw === "string") return raw;
  try {
    if (ArrayBuffer.isView(raw)) {
      const view = raw as ArrayBufferView;
      return new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    }
    if (raw instanceof ArrayBuffer) return new TextDecoder().decode(new Uint8Array(raw));
    if (typeof (raw as any)?.text === "string") return (raw as any).text;
    if (typeof (raw as any)?.content === "string") return (raw as any).content;
    if (Array.isArray(raw)) return new TextDecoder().decode(Uint8Array.from(raw));
    // Fallback cross-realm TypedArray
    if (typeof (raw as any)?.byteLength === "number" && (raw as any)?.buffer) {
      return new TextDecoder().decode(new Uint8Array((raw as any).buffer, (raw as any).byteOffset || 0, (raw as any).byteLength));
    }
  } catch {
    return null;
  }
  return null;
}

export function tenantParaCategoriaPlacar(tenant: string | null | undefined): CategoriaPlacar {
  const s = String(tenant || "").trim().toLowerCase();
  if (s === "lumen-iptv" || s === "lumen") return "lumen";
  if (s === "orgfy" || s === "orgfy-core") return "orgfy";
  if (s === "nexusmind") return "nexusmind";
  return "holding";
}

export function selecionarCategoriaPlacar(
  snapshot: PlacarSnapshotV1 | null | undefined,
  categoria: CategoriaPlacar
): PlacarCategoriaData | null {
  if (!snapshot?.categorias) return null;
  return snapshot.categorias[categoria] || snapshot.categorias.holding || snapshot.categorias.orgfy || null;
}

export function isAgentTurnActive(
  ag: { pubkey?: string | null; estado?: string | null },
  turn: unknown,
  activePubkeys: Set<string>
): boolean {
  if (turn) return true;
  const pk = String(ag?.pubkey || "").toLowerCase();
  if (pk && activePubkeys.has(pk)) return true;
  return ag?.estado === "ocupada";
}

export function particionarFasesPlacar(fases: PlacarFase[] | null | undefined): {
  abertas: PlacarFase[];
  concluidas: PlacarFase[];
} {
  const lista = Array.isArray(fases) ? fases : [];
  return {
    abertas: lista.filter((f) => f.pct < 100 || f.total === 0),
    concluidas: lista.filter((f) => f.total > 0 && f.pct >= 100),
  };
}

export function formatarDuracaoPlacar(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return "n/d";
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rs = s % 60;
  if (m < 60) return `${m}m ${String(rs).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 24) return `${h}h ${String(rm).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export async function readPlacarSnapshotV1(
  ctx: any
): Promise<{ snapshot: PlacarSnapshotV1 | null; error: string | null }> {
  if (typeof ctx?.host?.readFile !== "function") {
    return { snapshot: null, error: "ctx.host.readFile indisponível" };
  }
  let lastErr = "placar-holding-v1.json não encontrado";
  for (const path of [getPlacarJsonPath(), getPlacarJsonFallbackPath()]) {
    try {
      // Preserva `this` em ctx.host.readFile (evita `evaluating 'this.ctx'`).
      const raw = await ctx.host.readFile(path);
      const text = decodePlacarBytes(raw);
      if (!text) {
        lastErr = `resposta vazia ou formato inesperado em ${path}`;
        continue;
      }
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || !parsed.categorias) {
        lastErr = `schema inválido em ${path}`;
        continue;
      }
      return { snapshot: parsed as PlacarSnapshotV1, error: null };
    } catch (err: any) {
      lastErr = `${path}: ${String(err?.message || err)}`;
    }
  }
  return { snapshot: null, error: lastErr };
}

export const PLACAR_LIQUID_CSS = `
.of-placar-wrap { display: flex; flex-direction: column; gap: 10px; color: var(--foreground); }
.of-placar-bar {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
  padding: 9px 12px;
}
.of-placar-tabs {
  display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px;
  padding: 2px; border-radius: 7px; border: 1px solid var(--border); background: var(--bg-inset);
}
.of-placar-tab {
  border: 0; background: transparent; color: var(--muted-foreground);
  font-size: 11px; font-weight: 500; padding: 3px 9px; border-radius: 5px; cursor: pointer;
}
.of-placar-tab:hover { color: var(--foreground); }
.of-placar-tab[data-active="true"] { background: var(--accent); color: var(--foreground); font-weight: 600; }
.of-placar-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.of-placar-kpi { padding: 10px 12px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.of-placar-eye {
  font-size: 10px; letter-spacing: .05em; text-transform: uppercase;
  color: var(--muted-foreground); font-weight: 600;
}
.of-placar-num {
  font-size: 18px; font-weight: 600; letter-spacing: -.01em; line-height: 1.1;
  color: var(--foreground); font-family: var(--font-mono); font-variant-numeric: tabular-nums;
}
.of-placar-unit { font-size: 11px; color: var(--muted-foreground); font-weight: 400; margin-left: 4px; }
.of-placar-sub {
  font-size: 10.5px; color: var(--muted-foreground);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.of-placar-grid { display: grid; grid-template-columns: 1.25fr 1fr 1.1fr; gap: 10px; }
.of-placar-panel { padding: 10px 12px; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.of-placar-fase {
  display: flex; flex-direction: column; gap: 4px; padding: 6px 8px;
  border-radius: 6px; border: 1px solid var(--border); background: var(--bg-inset); cursor: pointer;
}
.of-placar-fase:hover { border-color: var(--border-strong); background: var(--accent); }
.of-placar-fase[data-active="true"] { border-color: var(--primary-border); background: var(--primary-soft); }
.of-placar-track { height: 4px; border-radius: 999px; background: var(--border); overflow: hidden; position: relative; }
.of-placar-fill { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: var(--df-acc, var(--status-done)); }
.of-placar-fill-p { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: var(--status-running); opacity: 0.35; }
.of-placar-summary {
  cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between;
  gap: 8px; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--border);
  background: var(--bg-inset); font-size: 11px; color: var(--muted-foreground);
}
.of-placar-summary::-webkit-details-marker { display: none; }
.of-placar-summary:hover { color: var(--foreground); border-color: var(--border-strong); }
.of-placar-agents { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 6px; }
.of-placar-ag {
  padding: 8px 10px; border-radius: 7px; border: 1px solid var(--border);
  background: var(--bg-inset); display: flex; flex-direction: column; gap: 3px; cursor: pointer;
}
.of-placar-ag:hover { border-color: var(--border-strong); background: var(--accent); }
.of-placar-ag[data-live="true"] { border-color: var(--primary-border); }
.of-placar-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.of-placar-table th {
  text-align: left; padding: 6px 8px; color: var(--muted-foreground);
  font-size: 10px; text-transform: uppercase; letter-spacing: .05em;
  border-bottom: 1px solid var(--border); font-weight: 600;
}
.of-placar-table td { padding: 6px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
.of-placar-table tr:last-child td { border-bottom: 0; }
@media (max-width: 1180px) {
  .of-placar-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .of-placar-grid { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 820px) {
  .of-placar-kpis { grid-template-columns: 1fr 1fr; }
  .of-placar-grid { grid-template-columns: 1fr; }
}
`;

function faseToneColor(fase: PlacarFase): string {
  if (fase.pct >= 100) return "var(--status-done)";
  if (fase.bloqueados > 0) return "var(--status-failed)";
  if (fase.id === "F5") return "var(--status-waiting)";
  return "var(--status-running)";
}

export interface FactoryLiquidPlacarProps {
  h: any;
  snapshot: PlacarSnapshotV1 | null;
  loadError?: string | null;
  categoria: CategoriaPlacar;
  onSelectCategoria: (cat: CategoriaPlacar) => void;
  modo: "compacto" | "completo" | "complemento";
  donutModo: "abertos" | "7d";
  onSetDonutModo: (m: "abertos" | "7d") => void;
  filtroFase: string;
  onSetFiltroFase: (f: string) => void;
  liveCrew?: LiveCrewAgent[];
  telemetry?: BuzzLiveTelemetrySnapshot;
  onOpenAgentDm?: (agent: { key?: string; pubkey?: string; name?: string }) => void;
  onOpenFullPlacar?: () => void;
  onRefresh?: () => void;
}

export function renderFactoryLiquidPlacar(props: FactoryLiquidPlacarProps) {
  const { h, snapshot, loadError, categoria, modo, donutModo, filtroFase } = props;
  const cat = selecionarCategoriaPlacar(snapshot, categoria);
  if (!snapshot || !cat) {
    return h(
      "section",
      { className: "of-placar-wrap", "data-placar-darkfactory": "empty" },
      h("style", null, PLACAR_LIQUID_CSS),
      h(
        "div",
        { className: "of-surface of-placar-bar" },
        h(
          "div",
          {
            className: loadError ? "of-mono" : "of-muted",
            style: { fontSize: "11.5px", color: loadError ? "var(--status-failed)" : undefined },
          },
          loadError ? `Placar v1.0 indisponível: ${loadError}` : "Carregando placar versionado (placar-holding-v1.json)…"
        ),
        props.onRefresh &&
          h("button", { type: "button", className: "of-btn", onClick: props.onRefresh }, "Atualizar")
      )
    );
  }

  const activeTurns = props.telemetry?.activeTurns ?? [];
  const activePubkeys = new Set(activeTurns.map((t) => String(t.agentPubkey || "").toLowerCase()).filter(Boolean));
  const liveByName = new Map<string, LiveCrewAgent>();
  for (const ag of props.liveCrew || []) {
    if (ag.name) liveByName.set(ag.name.toLowerCase(), ag);
  }

  const agentesEnriquecidos = cat.agentes.lista.map((ag) => {
    const live = liveByName.get(ag.id.toLowerCase());
    const pk = String(ag.pubkey || live?.pubkey || "").toLowerCase();
    const turn = pk ? activeTurns.find((t) => String(t.agentPubkey || "").toLowerCase() === pk) : undefined;
    // live?.running indica runner online/ocioso no Buzz, não turno executando agora.
    const isLiveTurn = isAgentTurnActive({ pubkey: pk, estado: ag.estado }, turn, activePubkeys);
    return {
      ...ag,
      pubkey: pk || undefined,
      key: live?.key,
      isLiveTurn,
      liveLabel: turn?.stepLabel || null,
      liveModel: live?.model || ag.tier || ag.modelo,
    };
  });

  const liveCount = agentesEnriquecidos.filter((a) => a.isLiveTurn || a.estado === "ocupada").length;
  const { abertas, concluidas } = particionarFasesPlacar(cat.plano.fases);
  const doneItens = concluidas.reduce((acc, f) => acc + f.total, 0);
  const doneIds = concluidas.map((f) => f.id).join(", ");

  const f = cat.forgejo;
  const oc = f.open_counts || {};
  const dc = f.donut_counts || {};
  const segs = (
    donutModo === "abertos"
      ? [
          { label: "Aprovados", val: Number(oc.aprovado || 0), color: "var(--status-done)" },
          { label: "CI verde", val: Number(oc.ci_verde || 0), color: "var(--status-running)" },
          { label: "Conflito", val: Number(oc.conflito || 0), color: "var(--status-waiting)" },
          { label: "CI vermelho", val: Number(oc.ci_vermelho || 0), color: "var(--status-failed)" },
          { label: "Rodando / sem CI", val: Number(oc.rodando || 0) + Number(oc.sem_ci || 0), color: "var(--muted-foreground)" },
        ]
      : [
          { label: "Mesclados (7d)", val: Number(dc.mesclados || 0), color: "var(--status-done)" },
          { label: "Aprovados", val: Number(dc.aprovados || 0), color: "var(--status-running)" },
          { label: "CI verde", val: Number(dc.ci_verde || 0), color: "var(--chart-4)" },
          { label: "CI vermelho", val: Number(dc.ci_vermelho || 0), color: "var(--status-failed)" },
          { label: "Pendente", val: Number(dc.pendente || 0), color: "var(--status-waiting)" },
        ]
  ).filter((s) => s.val > 0);
  const somaSegs = segs.reduce((a, b) => a + b.val, 0);
  const totalSeg = somaSegs || 1;
  const dR = 40;
  const dCirc = 2 * Math.PI * dR;
  let dOff = 0;

  const dias = f.daily_merges || [];
  const maxBar = Math.max(1, ...dias.map((d) => d.qtd));
  const avgBar = dias.length ? dias.reduce((a, b) => a + b.qtd, 0) / dias.length : 0;

  const router = snapshot.router;
  const routerPct = router && router.total_requests > 0 ? Math.round((router.ok_requests / router.total_requests) * 1000) / 10 : 100;
  const openCircuits = router?.open_circuits || [];
  const isNm = cat.id === "nexusmind";
  const nmInfra = cat.infra || snapshot.nexusmind_live;
  const tasksFiltradas = cat.plano.proximas.filter((t) => filtroFase === "todas" || t.origem === filtroFase);
  const fallback = snapshot.vagas_fallback;

  return h(
    "section",
    { className: "of-placar-wrap", "data-placar-darkfactory": modo, "data-placar-cat": cat.id },
    h("style", null, PLACAR_LIQUID_CSS),

    // Cabeçalho plano nativo Dark Factory
    h(
      "div",
      { className: "of-surface of-placar-bar" },
      h(
        "div",
        { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", minWidth: 0 } },
        h("strong", { style: { fontSize: "12px" } }, `Roadmap & Telemetria`),
        h("span", { className: "of-muted", style: { fontSize: "11.5px" } }, `· ${cat.label}`),
        h("span", { className: "of-pill" }, `v${snapshot.schema_version}`),
        h("span", { className: "of-pill", "data-tone": f.main.ci === "success" ? "ok" : "warn" }, `${f.main.sha} · ${f.main.ci === "success" ? "verde" : f.main.ci}`),
        h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, `${snapshot.gerado_em} SP`)
      ),
      h(
        "div",
        { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
        h(
          "div",
          { className: "of-placar-tabs", role: "tablist", "aria-label": "Categorias do placar" },
          CATEGORIAS_PLACAR.map((cid) =>
            h(
              "button",
              {
                key: cid,
                type: "button",
                role: "tab",
                "aria-selected": cid === cat.id ? "true" : "false",
                className: "of-placar-tab",
                "data-active": cid === cat.id ? "true" : "false",
                onClick: () => props.onSelectCategoria(cid),
              },
              snapshot.categorias[cid]?.label || cid
            )
          )
        ),
        router &&
          h(
            "span",
            {
              className: "of-pill",
              "data-tone": openCircuits.length > 0 ? "warn" : router.ok ? "ok" : "danger",
              title: openCircuits.length ? `Circuit breaker aberto: ${openCircuits.join(", ")}` : `Roteador v${router.version || ""}`,
            },
            `Router ${router.version ? `v${router.version}` : ""} · ${routerPct}%${openCircuits.length ? ` · ${openCircuits.length} circuito` : ""}`
          ),
        props.onRefresh &&
          h("button", { type: "button", className: "of-btn", "data-variant": "ghost", style: { padding: "3px 7px", fontSize: "11px" }, onClick: props.onRefresh }, "Atualizar")
      )
    ),

    // Faixa de KPIs (5 células planas, alinhadas com o painel de métricas acima)
    h(
      "div",
      { className: "of-placar-kpis" },
      h(
        "div",
        { className: "of-surface of-placar-kpi" },
        h("div", { className: "of-placar-eye" }, "Progresso"),
        h("div", { className: "of-placar-num" }, String(cat.plano.tot_feitos), h("span", { className: "of-placar-unit" }, `/ ${cat.plano.tot_itens} (${cat.plano.pct_geral}%)`)),
        h("div", { className: "of-placar-track" }, h("div", { className: "of-placar-fill", style: { width: `${cat.plano.pct_geral}%`, "--df-acc": "var(--status-done)" } })),
        h("div", { className: "of-placar-sub" }, `Fase atual: ${cat.plano.fase_atual || "—"}`)
      ),
      isNm && nmInfra
        ? h(
            "div",
            { className: "of-surface of-placar-kpi" },
            h("div", { className: "of-placar-eye" }, "Gateway Prod"),
            h("div", { className: "of-placar-num", style: { color: nmInfra.online ? "var(--status-done)" : "var(--status-failed)" } }, nmInfra.online ? "HTTP 200" : `HTTP ${nmInfra.health_code}`),
            h("div", { className: "of-placar-sub of-mono" }, `be ${nmInfra.backend_head.sha} · app ${nmInfra.desktop_head.sha}`)
          )
        : h(
            "div",
            { className: "of-surface of-placar-kpi" },
            h("div", { className: "of-placar-eye" }, "Lead Time p50 (7d)"),
            h("div", { className: "of-placar-num" }, formatarDuracaoPlacar(f.lead_p50_s)),
            h("div", { className: "of-placar-sub" }, "Mediana abertura → merge")
          ),
      isNm && nmInfra
        ? h(
            "div",
            { className: "of-surface of-placar-kpi" },
            h("div", { className: "of-placar-eye" }, "Rotas Soberanas"),
            h("div", { className: "of-placar-num" }, `${[nmInfra.speech_route_code, nmInfra.backup_route_code].filter((c) => c === 401 || c === 200).length}/2`),
            h("div", { className: "of-placar-sub of-mono" }, `speech=${nmInfra.speech_route_code} · backup=${nmInfra.backup_route_code}`)
          )
        : h(
            "div",
            { className: "of-surface of-placar-kpi" },
            h("div", { className: "of-placar-eye" }, "PRs Mesclados (7d)"),
            h("div", { className: "of-placar-num" }, String(f.merges_7d), h("span", { className: "of-placar-unit" }, "PRs")),
            h("div", { className: "of-placar-sub" }, `${f.abertos_count} abertos · ${Number(oc.aprovado || 0)} aprovados`)
          ),
      h(
        "div",
        { className: "of-surface of-placar-kpi" },
        h("div", { className: "of-placar-eye" }, "CI Verde"),
        h("div", { className: "of-placar-num", style: { color: f.ci_green_open_pct >= 80 ? "var(--status-done)" : "var(--status-failed)" } }, `${f.ci_green_open_pct.toFixed(0)}%`),
        h("div", { className: "of-placar-sub" }, `${f.ci_open_ok}/${f.ci_open_total} status final`)
      ),
      h(
        "div",
        { className: "of-surface of-placar-kpi" },
        h("div", { className: "of-placar-eye" }, "Agentes Buzz"),
        h("div", { className: "of-placar-num" }, String(liveCount), h("span", { className: "of-placar-unit" }, `/ ${agentesEnriquecidos.length}`)),
        h("div", { className: "of-placar-sub" }, `${cat.agentes.total_buzz} no app · fila ${cat.agentes.fila}`)
      )
    ),

    // 3 colunas planas: Roadmap | Saúde & PRs | Cadência 7d (ou Tiers do Roteador)
    h(
      "div",
      { className: "of-placar-grid" },
      // Roadmap fases (recolhíveis)
      h(
        "div",
        { className: "of-surface of-placar-panel" },
        h("div", { className: "of-placar-eye" }, `Roadmap · ${cat.label}`),
        h(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: "5px" } },
          abertas.map((fase) =>
            h(
              "div",
              {
                key: fase.id,
                className: "of-placar-fase",
                "data-active": filtroFase === fase.id ? "true" : "false",
                style: { "--df-acc": faseToneColor(fase) },
                onClick: () => props.onSetFiltroFase(filtroFase === fase.id ? "todas" : fase.id),
              },
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "11px" } },
                h("span", { style: { fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, `${fase.id} · ${fase.nome}`),
                h("span", { className: "of-mono of-muted", style: { flexShrink: 0 } }, `${fase.feitos}/${fase.total} (${fase.pct}%)`)
              ),
              h(
                "div",
                { className: "of-placar-track" },
                h("div", { className: "of-placar-fill-p", style: { width: `${fase.pct_parcial}%` } }),
                h("div", { className: "of-placar-fill", style: { width: `${fase.pct}%` } })
              )
            )
          ),
          abertas.length === 0 && h("div", { className: "of-muted", style: { fontSize: "11.5px", color: "var(--status-done)" } }, "Todas as fases desta categoria estão em 100%."),
          concluidas.length > 0 &&
            h(
              "details",
              { open: concluidas.some((x) => x.id === filtroFase) || undefined },
              h(
                "summary",
                { className: "of-placar-summary" },
                h("span", null, `${concluidas.length} fase(s) concluída(s) · ${doneIds}`),
                h("span", { className: "of-mono" }, `${doneItens}/${doneItens} ▾`)
              ),
              h(
                "div",
                { style: { display: "flex", flexDirection: "column", gap: "4px", marginTop: "5px" } },
                concluidas.map((fase) =>
                  h(
                    "div",
                    {
                      key: fase.id,
                      className: "of-placar-fase",
                      style: { "--df-acc": "var(--status-done)" },
                      onClick: () => props.onSetFiltroFase(filtroFase === fase.id ? "todas" : fase.id),
                    },
                    h(
                      "div",
                      { style: { display: "flex", justifyContent: "space-between", fontSize: "11px" } },
                      h("span", { className: "of-muted" }, `${fase.id} · ${fase.nome}`),
                      h("span", { className: "of-mono", style: { color: "var(--status-done)" } }, `${fase.feitos}/${fase.total}`)
                    ),
                    h("div", { className: "of-placar-track" }, h("div", { className: "of-placar-fill", style: { width: "100%" } }))
                  )
                )
              )
            )
        )
      ),

      // Saúde & PRs (donut plano)
      h(
        "div",
        { className: "of-surface of-placar-panel" },
        h(
          "div",
          { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" } },
          h("div", { className: "of-placar-eye" }, "Saúde & PRs"),
          h(
            "div",
            { className: "of-placar-tabs" },
            (["abertos", "7d"] as const).map((m) =>
              h(
                "button",
                {
                  key: m,
                  type: "button",
                  className: "of-placar-tab",
                  style: { padding: "2px 6px", fontSize: "10px" },
                  "data-active": donutModo === m ? "true" : "false",
                  onClick: () => props.onSetDonutModo(m),
                },
                m === "abertos" ? "Abertos" : "7d"
              )
            )
          )
        ),
        h(
          "div",
          { style: { display: "flex", alignItems: "center", gap: "14px", flex: 1 } },
          h(
            "div",
            { style: { position: "relative", width: "100px", height: "100px", flexShrink: 0 } },
            h(
              "svg",
              { width: 100, height: 100, viewBox: "0 0 100 100" },
              segs.length
                ? segs.map((s) => {
                    const len = (s.val / totalSeg) * dCirc;
                    const dash = Math.max(0, len - (segs.length > 1 ? 2 : 0));
                    const node = h("circle", {
                      key: s.label,
                      cx: 50,
                      cy: 50,
                      r: dR,
                      fill: "none",
                      stroke: s.color,
                      strokeWidth: 10,
                      strokeDasharray: `${dash.toFixed(2)} ${(dCirc - dash).toFixed(2)}`,
                      strokeDashoffset: (-dOff).toFixed(2),
                      transform: "rotate(-90 50 50)",
                    });
                    dOff += len;
                    return node;
                  })
                : h("circle", { cx: 50, cy: 50, r: dR, fill: "none", stroke: "var(--border-strong)", strokeWidth: 10 })
            ),
            h(
              "div",
              { style: { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" } },
              h("span", { className: "of-mono", style: { fontSize: "16px", fontWeight: 600 } }, String(somaSegs)),
              h("span", { className: "of-muted", style: { fontSize: "9px", textTransform: "uppercase" } }, donutModo === "abertos" ? "abertos" : "7d")
            )
          ),
          h(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: "4px", flex: 1, minWidth: 0 } },
            segs.length
              ? segs.map((s) =>
                  h(
                    "div",
                    { key: s.label, style: { display: "flex", justifyContent: "space-between", fontSize: "11px" } },
                    h("span", { className: "of-muted", style: { display: "inline-flex", alignItems: "center", gap: "6px" } }, h("span", { style: { width: "6px", height: "6px", borderRadius: "999px", background: s.color } }), s.label),
                    h("span", { className: "of-mono" }, String(s.val))
                  )
                )
              : h("div", { className: "of-muted", style: { fontSize: "11px", color: "var(--status-done)" } }, "Fila zerada (0 abertos)")
          )
        )
      ),

      // Cadência 7d OU Roteador Local · Tiers Reais
      isNm
        ? h(
            "div",
            { className: "of-surface of-placar-panel" },
            h("div", { className: "of-placar-eye" }, "Roteador Local · Tiers Reais"),
            h(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: "4px", fontSize: "11px" } },
              Object.entries(router?.tiers || {}).map(([tier, resolved]) =>
                h(
                  "div",
                  { key: tier, style: { display: "flex", justifyContent: "space-between", gap: "8px", padding: "4px 7px", borderRadius: "5px", border: "1px solid var(--border)", background: "var(--bg-inset)" } },
                  h("span", { className: "of-mono", style: { fontWeight: 600 } }, tier),
                  h("span", { className: "of-mono of-muted", style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, String(resolved))
                )
              ),
              openCircuits.length > 0 &&
                h("div", { style: { fontSize: "10.5px", color: "var(--status-waiting)", marginTop: "3px" } }, `Circuito aberto: ${openCircuits.join(", ")}`)
            )
          )
        : h(
            "div",
            { className: "of-surface of-placar-panel" },
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
              h("div", { className: "of-placar-eye" }, "Cadência 7d"),
              h("span", { className: "of-mono of-muted", style: { fontSize: "10px" } }, `média ${avgBar.toFixed(1)}/dia`)
            ),
            h(
              "div",
              { style: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "6px", height: "98px", paddingTop: "10px" } },
              dias.length
                ? dias.map((d, i) => {
                    const pctH = Math.max(4, Math.round((d.qtd / maxBar) * 68));
                    const isLast = i === dias.length - 1;
                    return h(
                      "div",
                      { key: d.dia, style: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }, title: `${d.dia}: ${d.qtd} merges` },
                      h("span", { className: "of-mono", style: { fontSize: "9.5px", color: isLast ? "var(--status-done)" : "var(--muted-foreground)" } }, String(d.qtd)),
                      h("div", {
                        style: {
                          width: "100%",
                          maxWidth: "22px",
                          height: `${pctH}px`,
                          borderRadius: "3px 3px 0 0",
                          background: isLast ? "var(--status-done)" : "var(--status-running)",
                          opacity: isLast ? 1 : 0.72,
                        },
                      }),
                      h("span", { className: "of-mono of-muted", style: { fontSize: "9px" } }, d.dia)
                    );
                  })
                : h("div", { className: "of-muted", style: { fontSize: "11px" } }, "Sem merges registrados nos últimos 7d.")
            )
          )
    ),

    // Agentes nativos do Buzz / NexusMind
    h(
      "div",
      { className: "of-surface of-placar-panel" },
      h(
        "div",
        { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
        h("div", { className: "of-placar-eye" }, `Agentes do Buzz · ${cat.label} (${agentesEnriquecidos.length})`),
        h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, `ativos ${liveCount} · sessões <2m ${Math.max(cat.agentes.sessoes_ativas_2m, activeTurns.length)} · fila ${cat.agentes.fila}`)
      ),
      h(
        "div",
        { className: "of-placar-agents" },
        agentesEnriquecidos.map((ag) =>
          h(
            "div",
            {
              key: ag.id,
              className: "of-placar-ag",
              "data-live": ag.isLiveTurn || ag.estado === "ocupada" ? "true" : "false",
              onClick: () => props.onOpenAgentDm?.({ key: ag.key, pubkey: ag.pubkey, name: ag.id }),
              title: `Abrir DM com ${ag.id}${ag.provider ? ` (${ag.provider})` : ""}`,
            },
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" } },
              h("span", { style: { fontSize: "11.5px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, ag.id),
              h("span", { className: "of-dot", "data-tone": ag.isLiveTurn || ag.estado === "ocupada" ? "running" : ag.estado === "sumida" ? "waiting" : "done" })
            ),
            h("div", { className: "of-mono of-muted", style: { fontSize: "10px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, ag.modelo),
            h("div", { className: "of-muted", style: { fontSize: "10.5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, ag.liveLabel || ag.tarefa_titulo),
            h(
              "div",
              { className: "of-mono of-muted", style: { display: "flex", justifyContent: "space-between", fontSize: "9.5px", marginTop: "2px" } },
              h("span", null, ag.idade_visto_s != null ? `visto ${formatarDuracaoPlacar(ag.idade_visto_s)}` : "—"),
              h("span", null, `${ag.hoje} sess hoje`)
            )
          )
        )
      ),
      fallback &&
        fallback.lista.length > 0 &&
        h(
          "details",
          null,
          h(
            "summary",
            { className: "of-placar-summary" },
            h("span", null, `Fallback · PONTE_GEMINI (${fallback.lista.length} trabalhadores externos de reserva)`),
            h("span", { className: "of-mono" }, `ocupadas ${fallback.ocupadas} · fila ${fallback.fila} ▾`)
          ),
          h(
            "div",
            { className: "of-placar-agents", style: { marginTop: "6px" } },
            fallback.lista.map((vg) =>
              h(
                "div",
                { key: vg.id, className: "of-placar-ag", style: { cursor: "default" } },
                h(
                  "div",
                  { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                  h("span", { style: { fontSize: "11px", fontWeight: 600 } }, vg.id),
                  h("span", { className: "of-dot", "data-tone": vg.estado === "ocupada" ? "running" : vg.estado === "sumida" ? "waiting" : "idle" })
                ),
                h("div", { className: "of-mono of-muted", style: { fontSize: "9.5px" } }, vg.modelo),
                h("div", { className: "of-muted", style: { fontSize: "10px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, vg.tarefa_titulo)
              )
            )
          )
        )
    ),

    // Acordeão Próximas Tarefas (1:1 com Spot-checks / Lições)
    (modo === "completo" || modo === "complemento") &&
      h(
        "details",
        { className: "of-surface", open: modo === "completo" || filtroFase !== "todas" || undefined },
        h(
          "summary",
          { style: { cursor: "pointer", padding: "9px 12px", fontSize: "12px", display: "flex", alignItems: "center", gap: "8px", listStyle: "none" } },
          h("strong", null, "Próximas Tarefas"),
          h("span", { className: "of-muted", style: { fontWeight: 400 } }, `· ${cat.label}${filtroFase !== "todas" ? ` (filtro ${filtroFase})` : ""}`),
          filtroFase !== "todas"
            ? h("button", { type: "button", className: "of-btn", style: { marginLeft: "auto", padding: "2px 7px", fontSize: "10.5px" }, onClick: (ev: any) => { ev.preventDefault(); props.onSetFiltroFase("todas"); } }, "Limpar filtro")
            : h("span", { className: "of-mono of-muted", style: { marginLeft: "auto", fontSize: "11px" } }, String(tasksFiltradas.length))
        ),
        h(
          "div",
          { style: { borderTop: "1px solid var(--border)", padding: "4px 8px 8px" } },
          h(
            "table",
            { className: "of-placar-table" },
            h("thead", null, h("tr", null, h("th", null, "Item"), h("th", null, "Fase"), h("th", null, "Estado"), h("th", null, "Dono"), h("th", null, "Nota"))),
            h(
              "tbody",
              null,
              tasksFiltradas.length
                ? tasksFiltradas.map((t, idx) =>
                    h(
                      "tr",
                      { key: `${t.origem}-${idx}` },
                      h("td", { style: { fontWeight: 500, minWidth: "180px" } }, t.item),
                      h("td", null, h("span", { className: "of-pill" }, t.origem)),
                      h("td", null, h("span", { className: "of-pill", "data-tone": t.estado === "andamento" ? "running" : t.estado === "bloqueado" ? "danger" : "waiting" }, t.estado)),
                      h("td", { className: "of-muted" }, t.dono),
                      h("td", { className: "of-muted", style: { fontSize: "10.5px", maxWidth: "460px" } }, t.nota)
                    )
                  )
                : h("tr", null, h("td", { colSpan: 5, className: "of-muted", style: { padding: "10px 8px" } }, "Nenhum item pendente neste filtro."))
            )
          )
        )
      ),

    modo === "completo" &&
      f.prs.length > 0 &&
      h(
        "div",
        { className: "of-surface of-placar-panel" },
        h("div", { className: "of-placar-eye" }, `Pull Requests recentes (${f.prs.length})`),
        h(
          "table",
          { className: "of-placar-table" },
          h("thead", null, h("tr", null, h("th", null, "PR"), h("th", null, "Título"), h("th", null, "Etapa"), h("th", null, "CI"), h("th", null, "Lead"), h("th", null, "Criado"))),
          h(
            "tbody",
            null,
            f.prs.slice(0, 25).map((pr) =>
              h(
                "tr",
                { key: `${pr.repo}#${pr.numero}` },
                h("td", null, h("a", { href: pr.url, target: "_blank", rel: "noopener noreferrer", className: "of-mono", style: { color: "var(--status-running)", textDecoration: "none" } }, `#${pr.numero}`), " ", h("span", { className: "of-muted", style: { fontSize: "9.5px" } }, pr.repo_curto)),
                h("td", null, pr.titulo),
                h("td", null, h("span", { className: "of-pill", "data-tone": pr.etapa === "mesclado" || pr.etapa === "aprovado" ? "ok" : pr.etapa === "ci-vermelho" ? "danger" : undefined }, pr.etapa)),
                h("td", null, h("span", { className: "of-pill", "data-tone": pr.ci === "success" ? "ok" : pr.ci === "failure" ? "danger" : "warn" }, pr.ci)),
                h("td", { className: "of-mono of-muted", style: { whiteSpace: "nowrap" } }, pr.lead_fmt),
                h("td", { className: "of-mono of-muted", style: { whiteSpace: "nowrap" } }, pr.criado_fmt)
              )
            )
          )
        )
      )
  );
}
