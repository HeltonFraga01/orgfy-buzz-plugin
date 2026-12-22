// Adaptado de CodeDen (MIT) commit b0b2a5a — estética PhoneBox Liquid Glass aplicada ao Placar versionado da Holding.
// Placar Liquid Glass versionado (Holding · OrgFy · NexusMind · Lumen) dentro da Dark Factory.
// Lê ~/.local/state/orgfy/placar-holding-v1.json e enriquece ao vivo com telemetria do Buzz/NexusMind.
// Zero dependências externas / CDN — SVG inline puro com estética Apple Liquid Glass sobre obsidian.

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

export interface PlacarAgente {
  id: string;
  pubkey?: string;
  papel?: string;
  executor?: boolean;
  provider?: string;
  tier?: string;
  modelo: string;
  estado: "ocupada" | "ociosa" | "sumida" | string;
  tarefa_titulo: string;
  duracao_s: number | null;
  idade_visto_s: number | null;
  hoje: number;
}

export interface PlacarPr {
  numero: number;
  repo: string;
  repo_curto: string;
  titulo: string;
  autor: string;
  aberto: boolean;
  mesclado: boolean;
  mergeable: boolean;
  ci: string;
  rev: string;
  etapa: string;
  lead_s: number | null;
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
    fases: PlacarFase[];
    tot_feitos: number;
    tot_itens: number;
    pct_geral: number;
    fase_atual: string;
    proximas: Array<{ item: string; estado: string; origem: string; dono: string; nota: string }>;
  };
  forgejo: {
    main: { sha: string; ci: string; msg: string; url: string };
    merges_7d: number;
    abertos_count: number;
    lead_p50_s: number | null;
    ci_open_ok: number;
    ci_open_total: number;
    ci_green_open_pct: number;
    daily_merges: Array<{ dia: string; qtd: number }>;
    open_counts: Record<string, number>;
    donut_counts: Record<string, number>;
    prs: PlacarPr[];
  };
  agentes: {
    lista: PlacarAgente[];
    ocupados: number;
    recentes: number;
    fila: number;
    total_buzz: number;
    sessoes_ativas_2m: number;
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
    version: string | null;
    total_requests: number;
    ok_requests: number;
    fallback_recoveries: number;
    failed_requests?: number;
    open_circuits: string[];
    tiers: Record<string, string>;
  };
  nexusmind_live?: PlacarCategoriaData["infra"];
  vagas_fallback?: {
    lista: PlacarAgente[];
    ocupadas: number;
    fila: number;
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
  if (s === "nexusmind") return "nexusmind";
  if (s === "orgfy") return "orgfy";
  return "holding";
}

export function selecionarCategoriaPlacar(
  snapshot: PlacarSnapshotV1 | null | undefined,
  categoria: CategoriaPlacar
): PlacarCategoriaData | null {
  if (!snapshot?.categorias) return null;
  return snapshot.categorias[categoria] ?? snapshot.categorias.holding ?? null;
}

export function particionarFasesPlacar(fases: PlacarFase[] | null | undefined): {
  abertas: PlacarFase[];
  concluidas: PlacarFase[];
} {
  const list = Array.isArray(fases) ? fases : [];
  const abertas: PlacarFase[] = [];
  const concluidas: PlacarFase[] = [];
  for (const f of list) {
    if (f && f.pct >= 100) concluidas.push(f);
    else if (f) abertas.push(f);
  }
  return { abertas, concluidas };
}

export function formatarDuracaoPlacar(sec: number | null | undefined): string {
  if (typeof sec !== "number" || !Number.isFinite(sec) || sec < 0) return "n/d";
  const s = Math.floor(sec);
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
  const readFile = ctx?.host?.readFile;
  if (typeof readFile !== "function") {
    return { snapshot: null, error: "ctx.host.readFile indisponível" };
  }
  let lastErr = "placar-holding-v1.json não encontrado";
  for (const path of [getPlacarJsonPath(), getPlacarJsonFallbackPath()]) {
    try {
      const raw = await readFile(path);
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
.nm-placar-wrap { display: flex; flex-direction: column; gap: 12px; color: #f1f5f9; }
.nm-placar-bar {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  padding: 12px 14px; border-radius: 16px;
  background: linear-gradient(135deg, rgba(16,185,129,.10), rgba(15,23,42,.72) 48%, rgba(6,182,212,.08));
  border: 1px solid rgba(255,255,255,.10);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 10px 28px rgba(0,0,0,.35);
}
.nm-placar-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.nm-placar-mark {
  width: 34px; height: 34px; border-radius: 10px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: rgba(16,185,129,.14); border: 1px solid rgba(16,185,129,.32);
}
.nm-placar-tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 3px; border-radius: 12px; background: rgba(2,6,23,.55); border: 1px solid rgba(255,255,255,.08); }
.nm-placar-tab {
  border: 0; background: transparent; color: #94a3b8; font-size: 11.5px; font-weight: 600;
  padding: 5px 11px; border-radius: 9px; cursor: pointer; transition: all .15s ease;
}
.nm-placar-tab:hover { color: #f8fafc; background: rgba(255,255,255,.06); }
.nm-placar-tab[data-active="true"] { color: #04130f; background: linear-gradient(135deg, #34d399, #22d3ee); box-shadow: 0 2px 10px rgba(16,185,129,.35); }
.nm-placar-pill {
  display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; font-weight: 600;
  padding: 4px 9px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12);
  background: rgba(15,23,42,.7); color: #cbd5e1; white-space: nowrap;
}
.nm-placar-pill[data-tone="ok"] { color: #6ee7b7; border-color: rgba(16,185,129,.35); background: rgba(16,185,129,.12); }
.nm-placar-pill[data-tone="warn"] { color: #fcd34d; border-color: rgba(245,158,11,.35); background: rgba(245,158,11,.12); }
.nm-placar-pill[data-tone="err"] { color: #fda4af; border-color: rgba(244,63,94,.35); background: rgba(244,63,94,.12); }
.nm-placar-kpis { display: grid; grid-template-columns: 1.45fr repeat(4, minmax(0, 1fr)); gap: 10px; }
.nm-placar-card {
  position: relative; padding: 13px 14px; border-radius: 15px; min-width: 0;
  background: radial-gradient(120% 90% at 0% 0%, var(--nm-glow, rgba(16,185,129,.11)), transparent 55%), rgba(12,16,24,.78);
  border: 1px solid rgba(255,255,255,.09);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.07), 0 8px 24px rgba(0,0,0,.28);
}
.nm-placar-eye { display: flex; align-items: center; gap: 6px; font-size: 9.5px; letter-spacing: .09em; text-transform: uppercase; color: #94a3b8; font-weight: 700; margin-bottom: 6px; }
.nm-placar-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--nm-acc, #10b981); box-shadow: 0 0 8px var(--nm-acc, #10b981); }
.nm-placar-num { font-size: 24px; font-weight: 700; letter-spacing: -.02em; line-height: 1.05; color: #f8fafc; font-variant-numeric: tabular-nums; }
.nm-placar-unit { font-size: 11px; color: #94a3b8; font-weight: 500; margin-left: 4px; }
.nm-placar-sub { font-size: 10.5px; color: #94a3b8; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nm-placar-charts { display: grid; grid-template-columns: 1.25fr 1fr 1.1fr; gap: 10px; }
.nm-placar-fase { display: flex; flex-direction: column; gap: 5px; padding: 7px 9px; border-radius: 10px; background: rgba(255,255,255,.025); border: 1px solid rgba(255,255,255,.06); cursor: pointer; }
.nm-placar-fase:hover { border-color: rgba(255,255,255,.16); background: rgba(255,255,255,.05); }
.nm-placar-fase[data-active="true"] { border-color: rgba(16,185,129,.55); background: rgba(16,185,129,.09); }
.nm-placar-track { height: 6px; border-radius: 999px; background: rgba(255,255,255,.08); overflow: hidden; position: relative; }
.nm-placar-fill { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: var(--nm-acc, #10b981); transition: width .35s ease; }
.nm-placar-fill-p { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: rgba(56,189,248,.28); }
.nm-placar-details { margin-top: 6px; border-top: 1px solid rgba(255,255,255,.07); padding-top: 6px; }
.nm-placar-details > summary {
  cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between;
  padding: 6px 10px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #6ee7b7;
  background: rgba(16,185,129,.08); border: 1px solid rgba(16,185,129,.22);
}
.nm-placar-details > summary::-webkit-details-marker { display: none; }
.nm-placar-agents { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 8px; }
.nm-placar-ag {
  padding: 9px 10px; border-radius: 12px; border: 1px solid rgba(255,255,255,.08);
  background: rgba(255,255,255,.025); display: flex; flex-direction: column; gap: 5px; cursor: pointer;
  transition: border-color .15s, background .15s;
}
.nm-placar-ag:hover { border-color: rgba(56,189,248,.38); background: rgba(56,189,248,.06); }
.nm-placar-ag[data-live="true"] { border-color: rgba(16,185,129,.55); background: radial-gradient(100% 100% at 0% 0%, rgba(16,185,129,.16), transparent 70%), rgba(12,16,24,.88); }
.nm-placar-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.nm-placar-table th { text-align: left; padding: 7px 8px; color: #94a3b8; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; border-bottom: 1px solid rgba(255,255,255,.08); }
.nm-placar-table td { padding: 7px 8px; border-bottom: 1px solid rgba(255,255,255,.05); vertical-align: top; }
.nm-placar-pulse { width: 7px; height: 7px; border-radius: 999px; background: #10b981; box-shadow: 0 0 10px #10b981; display: inline-block; }
.nm-placar-pulse[data-state="live"] { background: #38bdf8; box-shadow: 0 0 12px #38bdf8; }
.nm-placar-pulse[data-state="sumida"] { background: #f59e0b; box-shadow: 0 0 8px rgba(245,158,11,.6); }
@media (max-width: 1180px) {
  .nm-placar-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .nm-placar-charts { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 820px) {
  .nm-placar-kpis { grid-template-columns: 1fr 1fr; }
  .nm-placar-charts { grid-template-columns: 1fr; }
}
`;

function ringSvg(h: any, pct: number, size: number, stroke: number, color: string) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const off = c * (1 - clamped / 100);
  return h(
    "svg",
    { width: size, height: size, viewBox: `0 0 ${size} ${size}`, style: { flexShrink: 0 } },
    h("circle", { cx: size / 2, cy: size / 2, r, fill: "none", stroke: "rgba(255,255,255,.10)", strokeWidth: stroke }),
    h("circle", {
      cx: size / 2,
      cy: size / 2,
      r,
      fill: "none",
      stroke: color,
      strokeWidth: stroke,
      strokeLinecap: "round",
      strokeDasharray: c.toFixed(2),
      strokeDashoffset: off.toFixed(2),
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    })
  );
}

const FASE_CORES: Record<string, string> = {
  F0: "#10b981",
  F1: "#10b981",
  F2: "#38bdf8",
  F3: "#818cf8",
  F4: "#a78bfa",
  F5: "#f59e0b",
  F6: "#06b6d4",
  F7: "#2dd4bf",
  F8: "#10b981",
  F9: "#ec4899",
};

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
      { className: "nm-placar-wrap", "data-placar-liquid": "empty" },
      h("style", null, PLACAR_LIQUID_CSS),
      h(
        "div",
        { className: "nm-placar-bar" },
        h(
          "div",
          { style: { fontSize: "11.5px", color: loadError ? "#fda4af" : "#94a3b8" } },
          loadError ? `Placar v1.0 indisponível: ${loadError}` : "Carregando placar versionado (placar-holding-v1.json)…"
        ),
        props.onRefresh &&
          h(
            "button",
            { type: "button", className: "nm-placar-tab", onClick: props.onRefresh },
            "Atualizar"
          )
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
    const isLiveTurn = Boolean(turn || (pk && activePubkeys.has(pk)) || live?.running);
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
  const totalExec = agentesEnriquecidos.length || 1;
  const { abertas, concluidas } = particionarFasesPlacar(cat.plano.fases);
  const doneItens = concluidas.reduce((acc, f) => acc + f.total, 0);
  const doneIds = concluidas.map((f) => f.id).join(", ");

  const f = cat.forgejo;
  const oc = f.open_counts || {};
  const dc = f.donut_counts || {};
  const segs = (
    donutModo === "abertos"
      ? [
          { label: "Aprovados", val: Number(oc.aprovado || 0), color: "#10b981" },
          { label: "CI verde", val: Number(oc.ci_verde || 0), color: "#38bdf8" },
          { label: "Conflito", val: Number(oc.conflito || 0), color: "#f59e0b" },
          { label: "CI vermelho", val: Number(oc.ci_vermelho || 0), color: "#f43f5e" },
          { label: "Rodando / sem CI", val: Number(oc.rodando || 0) + Number(oc.sem_ci || 0), color: "#818cf8" },
        ]
      : [
          { label: "Mesclados (7d)", val: Number(dc.mesclados || 0), color: "#10b981" },
          { label: "Aprovados", val: Number(dc.aprovados || 0), color: "#38bdf8" },
          { label: "CI verde", val: Number(dc.ci_verde || 0), color: "#818cf8" },
          { label: "CI vermelho", val: Number(dc.ci_vermelho || 0), color: "#f43f5e" },
          { label: "Pendente", val: Number(dc.pendente || 0), color: "#f59e0b" },
        ]
  ).filter((s) => s.val > 0);
  const somaSegs = segs.reduce((a, b) => a + b.val, 0);
  const totalSeg = somaSegs || 1;
  const dR = 46;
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
    { className: "nm-placar-wrap", "data-placar-liquid": modo, "data-placar-cat": cat.id },
    h("style", null, PLACAR_LIQUID_CSS),

    // Top bar: compacto no modo complemento (sem duplicar cabeçalho da empresa)
    h(
      "div",
      { className: "nm-placar-bar" },
      h(
        "div",
        { className: "nm-placar-brand" },
        modo !== "complemento" &&
          h(
            "div",
            { className: "nm-placar-mark" },
            h(
              "svg",
              { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "#34d399", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
              h("path", { d: "M12 2L2 7l10 5 10-5-10-5z" }),
              h("path", { d: "M2 17l10 5 10-5" }),
              h("path", { d: "M2 12l10 5 10-5" })
            )
          ),
        h(
          "div",
          { style: { minWidth: 0 } },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" } },
            h("span", { style: { fontSize: "12.5px", fontWeight: 700, color: "#f8fafc" } }, modo === "complemento" ? `Roadmap & Telemetria · ${cat.label}` : `Placar · ${cat.label}`),
            h("span", { className: "nm-placar-pill", "data-tone": "ok" }, `v${snapshot.schema_version}`),
            h("span", { className: "nm-placar-pill" }, `${f.main.sha} · ${f.main.ci === "success" ? "verde" : f.main.ci}`)
          ),
          h("div", { style: { fontSize: "10px", color: "#94a3b8", marginTop: "2px" } }, `${cat.subtitulo} · ${snapshot.gerado_em} (SP)`)
        )
      ),
      h(
        "div",
        { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
        h(
          "div",
          { className: "nm-placar-tabs", role: "tablist", "aria-label": "Categorias do placar" },
          CATEGORIAS_PLACAR.map((cid) =>
            h(
              "button",
              {
                key: cid,
                type: "button",
                role: "tab",
                "aria-selected": cid === cat.id ? "true" : "false",
                className: "nm-placar-tab",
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
              className: "nm-placar-pill",
              "data-tone": openCircuits.length > 0 ? "warn" : router.ok ? "ok" : "err",
              title: openCircuits.length ? `Circuit breaker aberto: ${openCircuits.join(", ")}` : `Roteador v${router.version || ""}`,
            },
            `Router ${router.version ? `v${router.version}` : ""} · ${routerPct}% OK${openCircuits.length ? ` · ⚠ ${openCircuits.length} circuito` : ""}`
          ),
        modo === "compacto" &&
          props.onOpenFullPlacar &&
          h(
            "button",
            { type: "button", className: "nm-placar-pill", style: { cursor: "pointer" }, onClick: props.onOpenFullPlacar },
            "Abrir completo →"
          )
      )
    ),

    // KPI Bento row (5 cards)
    h(
      "div",
      { className: "nm-placar-kpis" },
      h(
        "div",
        { className: "nm-placar-card", style: { "--nm-glow": "rgba(16,185,129,.16)", display: "flex", alignItems: "center", gap: "12px" } },
        ringSvg(h, cat.plano.pct_geral, 56, 6, "#10b981"),
        h(
          "div",
          { style: { minWidth: 0 } },
          h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "Progresso"),
          h("div", { className: "nm-placar-num" }, String(cat.plano.tot_feitos), h("span", { className: "nm-placar-unit" }, `/ ${cat.plano.tot_itens} (${cat.plano.pct_geral}%)`)),
          h("div", { className: "nm-placar-sub" }, `Fase atual: ${cat.plano.fase_atual || "—"}`)
        )
      ),
      isNm && nmInfra
        ? h(
            "div",
            { className: "nm-placar-card", style: { "--nm-glow": nmInfra.online ? "rgba(16,185,129,.14)" : "rgba(244,63,94,.16)", "--nm-acc": nmInfra.online ? "#10b981" : "#f43f5e" } },
            h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "Gateway Prod"),
            h("div", { className: "nm-placar-num" }, nmInfra.online ? "HTTP 200" : `HTTP ${nmInfra.health_code}`),
            h("div", { className: "nm-placar-sub" }, `backend ${nmInfra.backend_head.sha} · desktop ${nmInfra.desktop_head.sha}`)
          )
        : h(
            "div",
            { className: "nm-placar-card", style: { "--nm-glow": "rgba(56,189,248,.14)", "--nm-acc": "#38bdf8" } },
            h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "Lead Time p50 (7d)"),
            h("div", { className: "nm-placar-num" }, formatarDuracaoPlacar(f.lead_p50_s)),
            h("div", { className: "nm-placar-sub" }, "Mediana abertura → merge")
          ),
      isNm && nmInfra
        ? h(
            "div",
            { className: "nm-placar-card", style: { "--nm-glow": "rgba(129,140,248,.14)", "--nm-acc": "#818cf8" } },
            h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "Rotas Soberanas"),
            h("div", { className: "nm-placar-num" }, nmInfra.speech_route_code === 401 && nmInfra.backup_route_code === 401 ? "2/2" : `${[nmInfra.speech_route_code, nmInfra.backup_route_code].filter((c) => c === 401 || c === 200).length}/2`),
            h("div", { className: "nm-placar-sub" }, `speech=${nmInfra.speech_route_code} · backup=${nmInfra.backup_route_code}`)
          )
        : h(
            "div",
            { className: "nm-placar-card", style: { "--nm-glow": "rgba(129,140,248,.14)", "--nm-acc": "#818cf8" } },
            h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "PRs Mesclados (7d)"),
            h("div", { className: "nm-placar-num" }, String(f.merges_7d), h("span", { className: "nm-placar-unit" }, "PRs")),
            h("div", { className: "nm-placar-sub" }, `${f.abertos_count} abertos · ${Number(oc.aprovado || 0)} aprovados`)
          ),
      h(
        "div",
        { className: "nm-placar-card", style: { "--nm-glow": f.ci_green_open_pct >= 80 ? "rgba(16,185,129,.12)" : "rgba(244,63,94,.16)", "--nm-acc": f.ci_green_open_pct >= 80 ? "#10b981" : "#f43f5e", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
        h(
          "div",
          null,
          h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "CI Verde"),
          h("div", { className: "nm-placar-num" }, `${f.ci_green_open_pct.toFixed(0)}%`),
          h("div", { className: "nm-placar-sub" }, `${f.ci_open_ok}/${f.ci_open_total} status final`)
        ),
        ringSvg(h, f.ci_green_open_pct, 40, 4.5, f.ci_green_open_pct >= 80 ? "#10b981" : "#f43f5e")
      ),
      h(
        "div",
        { className: "nm-placar-card", style: { "--nm-glow": liveCount > 0 ? "rgba(56,189,248,.16)" : "rgba(148,163,184,.10)", "--nm-acc": liveCount > 0 ? "#38bdf8" : "#94a3b8", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
        h(
          "div",
          null,
          h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "Agentes Buzz"),
          h("div", { className: "nm-placar-num" }, `${liveCount}`, h("span", { className: "nm-placar-unit" }, `/ ${agentesEnriquecidos.length}`)),
          h("div", { className: "nm-placar-sub" }, `${cat.agentes.total_buzz} no app · fila ${cat.agentes.fila}`)
        ),
        ringSvg(h, (liveCount / totalExec) * 100, 40, 4.5, liveCount > 0 ? "#38bdf8" : "#64748b")
      )
    ),

    // Charts row: Fases | Donut PRs | Cadência 7d (or Infra/Router on NexusMind)
    h(
      "div",
      { className: "nm-placar-charts" },
      // Roadmap fases (collapsible 100%)
      h(
        "div",
        { className: "nm-placar-card", style: { "--nm-glow": "rgba(16,185,129,.08)" } },
        h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), `Roadmap · ${cat.label}`),
        h(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: "6px" } },
          abertas.map((fase) => {
            const acc = FASE_CORES[fase.id] || "#38bdf8";
            return h(
              "div",
              {
                key: fase.id,
                className: "nm-placar-fase",
                "data-active": filtroFase === fase.id ? "true" : "false",
                style: { "--nm-acc": acc },
                onClick: () => props.onSetFiltroFase(filtroFase === fase.id ? "todas" : fase.id),
              },
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "11px" } },
                h("span", { style: { fontWeight: 600, color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, `${fase.id} · ${fase.nome}`),
                h("span", { style: { color: "#cbd5e1", flexShrink: 0, fontVariantNumeric: "tabular-nums" } }, `${fase.feitos}/${fase.total} (${fase.pct}%)`)
              ),
              h(
                "div",
                { className: "nm-placar-track" },
                h("div", { className: "nm-placar-fill-p", style: { width: `${fase.pct_parcial}%` } }),
                h("div", { className: "nm-placar-fill", style: { width: `${fase.pct}%` } })
              )
            );
          }),
          abertas.length === 0 && h("div", { style: { fontSize: "11.5px", color: "#6ee7b7", padding: "6px 0" } }, "✓ Todas as fases desta categoria estão em 100%!"),
          concluidas.length > 0 &&
            h(
              "details",
              { className: "nm-placar-details", open: concluidas.some((x) => x.id === filtroFase) || undefined },
              h(
                "summary",
                null,
                h("span", null, `✓ ${concluidas.length} fase(s) concluída(s) · ${doneIds}`),
                h("span", null, `${doneItens}/${doneItens} ▾`)
              ),
              h(
                "div",
                { style: { display: "flex", flexDirection: "column", gap: "5px", marginTop: "6px" } },
                concluidas.map((fase) =>
                  h(
                    "div",
                    {
                      key: fase.id,
                      className: "nm-placar-fase",
                      style: { "--nm-acc": "#10b981" },
                      onClick: () => props.onSetFiltroFase(filtroFase === fase.id ? "todas" : fase.id),
                    },
                    h(
                      "div",
                      { style: { display: "flex", justifyContent: "space-between", fontSize: "11px" } },
                      h("span", { style: { color: "#cbd5e1" } }, `${fase.id} · ${fase.nome}`),
                      h("span", { style: { color: "#6ee7b7" } }, `${fase.feitos}/${fase.total}`)
                    ),
                    h("div", { className: "nm-placar-track" }, h("div", { className: "nm-placar-fill", style: { width: "100%" } }))
                  )
                )
              )
            )
        )
      ),

      // Donut saúde PRs
      h(
        "div",
        { className: "nm-placar-card", style: { "--nm-glow": "rgba(129,140,248,.10)", "--nm-acc": "#818cf8" } },
        h(
          "div",
          { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", marginBottom: "8px" } },
          h("div", { className: "nm-placar-eye", style: { marginBottom: 0 } }, h("span", { className: "nm-placar-dot" }), "Saúde & PRs"),
          h(
            "div",
            { style: { display: "flex", gap: "3px" } },
            (["abertos", "7d"] as const).map((m) =>
              h(
                "button",
                {
                  key: m,
                  type: "button",
                  className: "nm-placar-tab",
                  style: { padding: "2px 7px", fontSize: "10px" },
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
          { style: { display: "flex", alignItems: "center", gap: "14px" } },
          h(
            "div",
            { style: { position: "relative", width: "118px", height: "118px", flexShrink: 0 } },
            h(
              "svg",
              { width: 118, height: 118, viewBox: "0 0 118 118" },
              segs.length
                ? segs.map((s) => {
                    const len = (s.val / totalSeg) * dCirc;
                    const dash = Math.max(0, len - (segs.length > 1 ? 2.5 : 0));
                    const node = h("circle", {
                      key: s.label,
                      cx: 59,
                      cy: 59,
                      r: dR,
                      fill: "none",
                      stroke: s.color,
                      strokeWidth: 14,
                      strokeDasharray: `${dash.toFixed(2)} ${(dCirc - dash).toFixed(2)}`,
                      strokeDashoffset: (-dOff).toFixed(2),
                      transform: "rotate(-90 59 59)",
                    });
                    dOff += len;
                    return node;
                  })
                : h("circle", { cx: 59, cy: 59, r: dR, fill: "none", stroke: "rgba(16,185,129,.25)", strokeWidth: 14 })
            ),
            h(
              "div",
              { style: { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" } },
              h("span", { style: { fontSize: "20px", fontWeight: 700, color: "#f8fafc" } }, String(somaSegs)),
              h("span", { style: { fontSize: "9px", color: "#94a3b8", textTransform: "uppercase" } }, donutModo === "abertos" ? "abertos" : "ciclo 7d")
            )
          ),
          h(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: "5px", flex: 1, minWidth: 0 } },
            segs.length
              ? segs.map((s) =>
                  h(
                    "div",
                    { key: s.label, style: { display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#cbd5e1" } },
                    h("span", { style: { display: "inline-flex", alignItems: "center", gap: "6px" } }, h("span", { style: { width: "7px", height: "7px", borderRadius: "999px", background: s.color } }), s.label),
                    h("b", null, String(s.val))
                  )
                )
              : h("div", { style: { fontSize: "11px", color: "#6ee7b7" } }, "● Fila zerada (0 abertos)")
          )
        )
      ),

      // Cadência 7d OU Roteador & Rotas NexusMind
      isNm
        ? h(
            "div",
            { className: "nm-placar-card", style: { "--nm-glow": "rgba(45,212,191,.10)", "--nm-acc": "#2dd4bf" } },
            h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), "Roteador Local · Tiers Reais"),
            h(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: "5px", fontSize: "11px" } },
              Object.entries(router?.tiers || {}).map(([tier, resolved]) =>
                h(
                  "div",
                  { key: tier, style: { display: "flex", justifyContent: "space-between", gap: "8px", padding: "4px 6px", borderRadius: "7px", background: "rgba(255,255,255,.03)" } },
                  h("span", { style: { color: "#6ee7b7", fontWeight: 600 } }, tier),
                  h("span", { style: { color: "#cbd5e1", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, String(resolved))
                )
              ),
              openCircuits.length > 0 &&
                h("div", { style: { fontSize: "10.5px", color: "#fcd34d", marginTop: "4px" } }, `⚠ Circuito aberto: ${openCircuits.join(", ")}`)
            )
          )
        : h(
            "div",
            { className: "nm-placar-card", style: { "--nm-glow": "rgba(56,189,248,.10)", "--nm-acc": "#38bdf8" } },
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", marginBottom: "6px" } },
              h("div", { className: "nm-placar-eye", style: { marginBottom: 0 } }, h("span", { className: "nm-placar-dot" }), "Cadência 7d"),
              h("span", { style: { fontSize: "10px", color: "#94a3b8" } }, `média ${avgBar.toFixed(1)}/dia`)
            ),
            h(
              "div",
              { style: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "6px", height: "102px", paddingTop: "14px" } },
              dias.length
                ? dias.map((d, i) => {
                    const pctH = Math.max(6, Math.round((d.qtd / maxBar) * 76));
                    const isLast = i === dias.length - 1;
                    return h(
                      "div",
                      { key: d.dia, style: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }, title: `${d.dia}: ${d.qtd} merges` },
                      h("span", { style: { fontSize: "9.5px", color: isLast ? "#6ee7b7" : "#94a3b8", fontWeight: 700 } }, String(d.qtd)),
                      h("div", {
                        style: {
                          width: "100%",
                          maxWidth: "24px",
                          height: `${pctH}px`,
                          borderRadius: "6px 6px 3px 3px",
                          background: isLast ? "linear-gradient(180deg, #34d399, rgba(5,150,105,.55))" : "linear-gradient(180deg, #38bdf8, rgba(29,78,216,.45))",
                        },
                      }),
                      h("span", { style: { fontSize: "9px", color: "#64748b" } }, d.dia)
                    );
                  })
                : h("div", { style: { fontSize: "11px", color: "#64748b" } }, "Sem merges registrados nos últimos 7d.")
            )
          )
    ),

    // Agentes nativos do Buzz/NexusMind (com enriquecimento live!)
    h(
      "div",
      { className: "nm-placar-card", style: { "--nm-glow": "rgba(56,189,248,.07)", "--nm-acc": "#10b981" } },
      h(
        "div",
        { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px", flexWrap: "wrap" } },
        h("div", { className: "nm-placar-eye", style: { marginBottom: 0 } }, h("span", { className: "nm-placar-dot" }), `Agentes do Buzz · ${cat.label} (${agentesEnriquecidos.length})`),
        h("span", { style: { fontSize: "10.5px", color: "#94a3b8" } }, `Ativos agora: ${liveCount} · Sessões <2m: ${Math.max(cat.agentes.sessoes_ativas_2m, activeTurns.length)} · Fila: ${cat.agentes.fila}`)
      ),
      h(
        "div",
        { className: "nm-placar-agents" },
        agentesEnriquecidos.map((ag) =>
          h(
            "div",
            {
              key: ag.id,
              className: "nm-placar-ag",
              "data-live": ag.isLiveTurn || ag.estado === "ocupada" ? "true" : "false",
              onClick: () => props.onOpenAgentDm?.({ key: ag.key, pubkey: ag.pubkey, name: ag.id }),
              title: `Abrir DM com ${ag.id}${ag.provider ? ` (${ag.provider})` : ""}`,
            },
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" } },
              h("span", { style: { fontSize: "12px", fontWeight: 700, color: "#f8fafc", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, ag.id),
              h("span", { className: "nm-placar-pulse", "data-state": ag.isLiveTurn || ag.estado === "ocupada" ? "live" : ag.estado === "sumida" ? "sumida" : "idle" })
            ),
            h("div", { style: { fontSize: "10px", color: "#6ee7b7", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, ag.modelo),
            h("div", { style: { fontSize: "10.5px", color: "#cbd5e1", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, ag.liveLabel || ag.tarefa_titulo),
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", fontSize: "9.5px", color: "#64748b", marginTop: "2px" } },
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
          { className: "nm-placar-details", style: { marginTop: "10px" } },
          h(
            "summary",
            { style: { color: "#94a3b8", background: "rgba(255,255,255,.03)", borderColor: "rgba(255,255,255,.08)" } },
            h("span", null, `Fallback · PONTE_GEMINI (${fallback.lista.length} trabalhadores externos de reserva)`),
            h("span", null, `Ocupadas ${fallback.ocupadas} · Fila ${fallback.fila} ▾`)
          ),
          h(
            "div",
            { className: "nm-placar-agents", style: { marginTop: "8px" } },
            fallback.lista.map((vg) =>
              h(
                "div",
                { key: vg.id, className: "nm-placar-ag", style: { cursor: "default" } },
                h("div", { style: { display: "flex", justifyContent: "space-between" } }, h("span", { style: { fontSize: "11px", fontWeight: 600 } }, vg.id), h("span", { className: "nm-placar-pulse", "data-state": vg.estado === "ocupada" ? "live" : vg.estado === "sumida" ? "sumida" : "idle" })),
                h("div", { style: { fontSize: "9.5px", color: "#94a3b8" } }, vg.modelo),
                h("div", { style: { fontSize: "10px", color: "#cbd5e1", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, vg.tarefa_titulo)
              )
            )
          )
        )
    ),

    // Modo complemento ou completo: Próximas Tarefas (colapsável se > 6 no dashboard)
    (modo === "completo" || modo === "complemento") &&
      h(
        "details",
        { className: "nm-placar-card", open: modo === "completo" || filtroFase !== "todas" || undefined, style: { "--nm-glow": "rgba(245,158,11,.08)", "--nm-acc": "#f59e0b" } },
        h(
          "summary",
          { style: { cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
          h("div", { className: "nm-placar-eye", style: { marginBottom: 0 } }, h("span", { className: "nm-placar-dot" }), `Próximas Tarefas · ${cat.label} (${tasksFiltradas.length})`),
          filtroFase !== "todas"
            ? h("button", { type: "button", className: "nm-placar-tab", "data-active": "true", onClick: (ev: any) => { ev.preventDefault(); props.onSetFiltroFase("todas"); } }, `Limpar filtro (${filtroFase})`)
            : h("span", { style: { fontSize: "10.5px", color: "#94a3b8" } }, "clique para expandir ▾")
        ),
        h(
          "table",
          { className: "nm-placar-table", style: { marginTop: "8px" } },
          h("thead", null, h("tr", null, h("th", null, "Item"), h("th", null, "Fase"), h("th", null, "Estado"), h("th", null, "Dono"), h("th", null, "Nota"))),
          h(
            "tbody",
            null,
            tasksFiltradas.length
              ? tasksFiltradas.map((t, idx) =>
                  h(
                    "tr",
                    { key: `${t.origem}-${idx}` },
                    h("td", { style: { fontWeight: 600, color: "#f8fafc", minWidth: "200px" } }, t.item),
                    h("td", null, h("span", { className: "nm-placar-pill" }, t.origem)),
                    h("td", null, h("span", { className: "nm-placar-pill", "data-tone": t.estado === "andamento" ? "ok" : t.estado === "bloqueado" ? "err" : undefined }, t.estado)),
                    h("td", { style: { color: "#94a3b8" } }, t.dono),
                    h("td", { style: { color: "#94a3b8", fontSize: "10.5px", maxWidth: "460px" } }, t.nota)
                  )
                )
              : h("tr", null, h("td", { colSpan: 5, style: { color: "#6ee7b7", padding: "12px 8px" } }, "Nenhum item pendente neste filtro."))
          )
        )
      ),

    modo === "completo" &&
      f.prs.length > 0 &&
      h(
        "div",
        { className: "nm-placar-card", style: { "--nm-glow": "rgba(129,140,248,.08)", "--nm-acc": "#818cf8" } },
        h("div", { className: "nm-placar-eye" }, h("span", { className: "nm-placar-dot" }), `Pull Requests recentes (${f.prs.length})`),
        h(
          "table",
          { className: "nm-placar-table" },
          h("thead", null, h("tr", null, h("th", null, "PR"), h("th", null, "Título"), h("th", null, "Etapa"), h("th", null, "CI"), h("th", null, "Lead"), h("th", null, "Criado"))),
          h(
            "tbody",
            null,
            f.prs.slice(0, 25).map((pr) =>
              h(
                "tr",
                { key: `${pr.repo}#${pr.numero}` },
                h("td", null, h("a", { href: pr.url, target: "_blank", rel: "noopener noreferrer", style: { color: "#38bdf8", fontWeight: 600, textDecoration: "none" } }, `#${pr.numero}`), " ", h("span", { style: { fontSize: "9.5px", color: "#64748b" } }, pr.repo_curto)),
                h("td", { style: { color: "#e2e8f0" } }, pr.titulo),
                h("td", null, h("span", { className: "nm-placar-pill", "data-tone": pr.etapa === "mesclado" || pr.etapa === "aprovado" ? "ok" : pr.etapa === "ci-vermelho" ? "err" : undefined }, pr.etapa)),
                h("td", null, h("span", { className: "nm-placar-pill", "data-tone": pr.ci === "success" ? "ok" : pr.ci === "failure" ? "err" : "warn" }, pr.ci)),
                h("td", { style: { color: "#94a3b8", whiteSpace: "nowrap" } }, pr.lead_fmt),
                h("td", { style: { color: "#94a3b8", whiteSpace: "nowrap" } }, pr.criado_fmt)
              )
            )
          )
        )
      )
  );
}
