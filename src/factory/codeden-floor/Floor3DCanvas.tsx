// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/floor-scene.tsx, roster.tsx, cards.tsx
// Componente React que monta o motor 3D Three.js oficial do CodeDen (Workshop + Lookout isométrico) 1:1 isolado por empresa do OrgFy.

import type { Context } from "@buzz/author";
import type { FactoryStatusPayload, FactoryWorkItem as OrgfyWorkItem } from "../factory-adapter";
import type { BuzzLiveTelemetrySnapshot, LiveAgentTurn } from "../buzz-live-telemetry";
import type { LiveCrewAgent } from "../FactoryBoardAndFloor";
import {
  AREA_LABEL,
  DISCOVERY_AREAS,
  type FactoryStatus,
  type FactoryWorkItem,
  type SessionInfo,
  type ViewCard,
  type ViewPipeline,
  type ViewStageId,
} from "./contracts-shim";
import { type Vizinho, vizinhosDaHolding } from "./floor/predios";
import { painelVivo } from "./PainelVivo";
import { workshopLayout, type WorkshopLayout } from "./scene/layout";
import { lookoutLayout, type LookoutPodSpec } from "./scene/lookout";
import { sceneOf, sceneSummary } from "./scene/scene-model";
import { corDoTipo, nomeDoTipo } from "./scene/tipos";
import { ESTEIRA_VAZIA, NOME_LUGAR, placas, type Caixa, type Esteira, FAIXAS_CI, zona } from "./scene/esteira";
import type { SceneAgent, WorkshopRosterAgent } from "./scene/agents";
import { NO_SEATING, type Seating } from "./scene/seating";
import type { StoreyFocus } from "./scene/storeys";
import { readPalette } from "./floor/palette";
import { FloorStage, type ScreenFigure } from "./floor/stage";

function podLabelForAgent(papel: string, name: string): string {
  const p = (papel || "").toLowerCase();
  const nomes: Record<string, string> = { revisor_codigo: "REVISÃO", qa: "TESTES", revisor_seguranca: "SEGURANÇA", seguranca: "SEGURANÇA", revisor_metodo: "MÉTODO", revisor_ui: "INTERFACE", growth: "CRESCIMENTO", arquiteto: "ARQUITETURA", ceo_empresa: "DIREÇÃO", ceo: "DIREÇÃO", ceo_holding: "DIREÇÃO", oraculo: "ORÁCULO", pesquisa: "PESQUISA", prompts: "PROMPTS", po: "PRODUTO", cron: "ROTINAS", analista_sped: "ANÁLISE SPED" };
  if (nomes[p]) return nomes[p];
  return name.replace(/^orgfy\s+/i, "").slice(0, 11).toUpperCase();
}

const DEMO_CARD_ID = "demo-cycle-card-01";
const ROBO_REVISOR = "robo-revisor";
const DEMO_PASSO_MS = 7500;
type Nomes = { po: string; dev: string; qa: string };
/** O ciclo de hoje, com a volta pelo conserto. `caixa` diz onde o PR está; sem ela, o trabalho está com alguém. */
const DEMO_PASSOS: Array<{ texto: (n: Nomes) => string; caixa?: Pick<Caixa, "lugar" | "cor" | "motivo">; agente?: boolean }> = [
  { texto: (n) => `${n.po} manda uma ideia para a fábrica`, caixa: { lugar: "ideia", cor: "papel", motivo: "demonstração" } },
  { texto: () => "A ideia é liberada e fica pronta para um agente", caixa: { lugar: "pronto", cor: "papel", motivo: "Espera um agente livre" } },
  { texto: (n) => `${n.dev} pega o card e programa`, agente: true },
  { texto: () => "O PR abre e espera vaga na fila do CI", caixa: { lugar: "fila", cor: "espera", motivo: "na fila do CI" } },
  { texto: () => "O CI roda os testes", caixa: { lugar: "rodando", cor: "rodando", motivo: "CI rodando" } },
  { texto: (n) => `CI vermelho: vai para o conserto e ${n.dev} corrige`, caixa: { lugar: "conserto", cor: "vermelho", motivo: "CI vermelho" }, agente: true },
  { texto: () => "O CI roda de novo", caixa: { lugar: "rodando", cor: "rodando", motivo: "CI rodando" } },
  { texto: () => "CI verde: o robô revisor lê o PR", caixa: { lugar: "revisao", cor: "verde", motivo: "espera revisão" } },
  { texto: () => "Aprovado, espera a vez de entrar", caixa: { lugar: "aprovado", cor: "verde", motivo: "aprovado, vai entrar" } },
  { texto: () => "Entrou na main e vai para a pilha do dia", caixa: { lugar: "main", cor: "verde", motivo: "demonstração" } },
];
const demoStepLabel = (fase: number, nomes: Nomes): string => (DEMO_PASSOS[fase - 1] ? `${fase}/${DEMO_PASSOS.length} · ${DEMO_PASSOS[fase - 1]!.texto(nomes)}` : "");

export function adaptStatusFor3D(
  status: FactoryStatusPayload,
  liveCrew: LiveCrewAgent[],
  telemetry?: BuzzLiveTelemetrySnapshot,
  demoPhase?: number | null,
): {
  f: FactoryStatus;
  pipeline: ViewPipeline;
  sessions: Map<string, SessionInfo>;
  pmSessionId: string | null;
  lookoutPods: LookoutPodSpec[];
  workshopRoster: WorkshopRosterAgent[];
  esteira: Esteira;
  demoNames: { po: string; dev: string; qa: string };
} {
  const sessions = new Map<string, SessionInfo>();
  let pmSessionId: string | null = null;
  let scoutSessionId: string | null = null;
  const tenantCanal = (status.tenantManifest?.canal || "").trim().toLowerCase();

  // Usa preferencialmente os agentes reais DAQUELA empresa (empresas/<tenant>.json × Buzz)
  const tenantAgents = status.tenantManifest?.agentes || [];
  const pool =
    tenantAgents.length > 0
      ? tenantAgents.map((a) => ({
          key: a.agentKey,
          pubkey: a.pubkey || "",
          name: a.name,
          model: a.model,
          provider: a.provider,
          running: a.running,
          papel: a.papel,
        }))
      : liveCrew.map((a) => ({ ...a, pubkey: a.pubkey || "", papel: "" }));

  // Prioridade estrita por papel real: COO no posto PM; PO (ou Oráculo) na mesa central do Mirante
  const cooAgent = pool.find((a) => a.papel === "coo") || pool.find((a) => /bento|coo/i.test(a.name)) || null;
  const poOrScoutAgent =
    pool.find((a) => a.papel === "po") ||
    pool.find((a) => a.papel === "oraculo") ||
    pool.find((a) => /\bpo\b|oraculo|oráculo|scout/i.test(a.name)) ||
    null;
  const primaryExec =
    pool.find((a) => ["executor", "backend", "frontend", "infra"].includes((a.papel || "").toLowerCase())) ||
    pool.find((a) => /dev|otto/i.test(a.name)) ||
    null;
  const primaryRev =
    pool.find((a) => ["revisor_codigo", "qa"].includes((a.papel || "").toLowerCase())) ||
    pool.find((a) => /qa|teo|vera/i.test(a.name)) ||
    null;

  pmSessionId = cooAgent?.key || null;
  scoutSessionId = poOrScoutAgent?.key || null;

  for (const agent of pool) {
    const sid = agent.key;
    const rawTurn = agent.pubkey && telemetry?.byPubkey ? telemetry.byPubkey[agent.pubkey.toLowerCase()] || null : null;
    const liveTurn =
      rawTurn && (!tenantCanal || !rawTurn.channelId || rawTurn.channelId.toLowerCase() === tenantCanal)
        ? rawTurn
        : null;
    sessions.set(sid, {
      status: liveTurn ? (liveTurn.state === "error" ? "failed" : "running") : "idle",
      progress: liveTurn?.stepLabel || "Aguardando",
      progressAt: new Date(liveTurn?.startedAt || Date.now()).toISOString(),
      provider: agent.provider || "claude",
      providerId: agent.provider || "claude",
      model: agent.model || null,
      workKey: null,
    });
  }

  const mapItem = (w: OrgfyWorkItem): FactoryWorkItem => ({
    id: w.id,
    title: w.title,
    workKey: w.workKey,
    stage: w.stage,
    step: (w.step as any) || "implement",
    type: w.type,
    attempts: w.attempts || 0,
    sessionId: w.sessionId,
    activeSessionId: w.activeSessionId,
    reason: w.reason,
    note: w.note,
    updatedAt: w.updatedAt || Date.now(),
  });

  const backlog = status.backlog.map(mapItem);
  const inProgress = status.inProgress.map(mapItem);
  const recent = status.recent.map(mapItem);
  const stages: Record<ViewStageId, ViewCard[]> = { intake: [], type: [], building: [], reviewing: [], merge: [], merged: [] };
  const cartao = (item: FactoryWorkItem, place: ViewStageId, sessionId: string | null): ViewCard => ({
    item, place, state: "running", need: null, activity: item.note || item.title, since: new Date(item.updatedAt || Date.now()).toISOString(), pr: null, session: sessionId ? sessions.get(sessionId) ?? null : null, sessionId,
  });
  const real = status.andar ?? ESTEIRA_VAZIA;
  for (const item of (status.quadro?.intake || []).map(mapItem)) stages.intake.push(cartao(item, "intake", null));
  for (const item of (status.quadro?.merged || []).map(mapItem)) stages.merged.push(cartao(item, "merged", null));
  // Card com agente: o boneco é quem o Forgejo aponta como executor. Sem nome, ninguém é inventado.
  for (const item of inProgress) {
    if (item.stage !== "building") continue;
    const dono = pool.find((a) => item.note && item.note.toLowerCase().includes(a.name.toLowerCase()));
    if (dono) stages.building.push(cartao(item, "building", dono.key));
  }

  const passo = demoPhase ? DEMO_PASSOS[demoPhase - 1] : undefined;
  const demoItem: FactoryWorkItem = { id: DEMO_CARD_ID, title: "Demonstração", workKey: "demo:01", stage: passo?.agente ? "building" : passo ? "backlog" : "merged", step: "implement", type: "feature", attempts: 0, sessionId: null, activeSessionId: null, reason: null, note: "Demonstração", updatedAt: Date.now() };
  const naMain = demoPhase === DEMO_PASSOS.length;
  if (demoPhase === 1) stages.intake.unshift(cartao(demoItem, "intake", null));
  if (naMain) stages.merged.push(cartao({ ...demoItem, stage: "merged" }, "merged", null));
  if (passo?.agente && primaryExec) {
    sessions.set(primaryExec.key, { status: "running", progress: demoItem.title, progressAt: new Date().toISOString(), provider: primaryExec.provider, providerId: primaryExec.provider, model: primaryExec.model, workKey: null });
    stages.building.push(cartao(demoItem, "building", primaryExec.key));
  }
  // A caixa da demonstração precisa de uma máquina: com todas ocupadas, a última de verdade sai da tela só enquanto ela está lá.
  const ocupadas = real.caixas.filter((c) => c.lugar === "rodando" && c.faixa !== "main");
  const reais = passo?.caixa?.lugar === "rodando" ? real.caixas.filter((c) => ocupadas.indexOf(c) < FAIXAS_CI.prs - 1) : real.caixas;
  const esteira: Esteira = {
    ...real,
    ideias: real.ideias + (demoPhase === 1 ? 1 : 0),
    naMainHoje: real.naMainHoje + (naMain ? 1 : 0),
    caixas: passo?.caixa ? [...reais, { id: DEMO_CARD_ID, numero: 0, titulo: "Demonstração", tipo: "execucao", ...passo.caixa }] : real.caixas,
  };
  // O robô revisor só aparece quando há PR para ler.
  const paraLer = esteira.caixas.filter((c) => c.lugar === "revisao").length;
  if (paraLer > 0) {
    sessions.set(ROBO_REVISOR, { status: "running", progress: null, progressAt: null, provider: "nexusmind", providerId: "nexusmind", model: null, workKey: `factory:review:${ROBO_REVISOR}` });
    stages.reviewing.push(cartao({ ...demoItem, id: ROBO_REVISOR, title: `Robô revisor · ${paraLer} PR${paraLer > 1 ? "s" : ""} para ler`, workKey: ROBO_REVISOR, stage: "verifying", step: "review", note: null }, "reviewing", ROBO_REVISOR));
  }

  // Executores reais da empresa que ficam permanentemente visíveis na Oficina (BUILD), mesmo quando não há card em building
  const EXECUTOR_ROLES = new Set(["executor", "backend", "frontend", "infra", "release"]);
  const workshopRoster: WorkshopRosterAgent[] = pool
    .filter((a) => EXECUTOR_ROLES.has((a.papel || "").toLowerCase()))
    .map((a) => ({ key: a.key, name: a.name, sessionId: a.key }));

  // Conta apenas agentes realmente em turno ativo agora naquele canal (evita inflar o placar AGENTS WORKING com agentes ociosos)
  let liveWorkingNow = 0;
  for (const agent of pool) {
    const rawTurn = agent.pubkey && telemetry?.byPubkey ? telemetry.byPubkey[agent.pubkey.toLowerCase()] || null : null;
    if (rawTurn && (!tenantCanal || !rawTurn.channelId || rawTurn.channelId.toLowerCase() === tenantCanal)) {
      liveWorkingNow += 1;
    }
  }

  const f: FactoryStatus = {
    projectId: status.projectId,
    mode: "dark_factory",
    experimental: status.experimental,
    loopState: demoPhase ? "building" : status.loopState,
    pausedReason: status.pausedReason,
    killSwitch: demoPhase ? false : status.killSwitch,
    globalKillSwitch: demoPhase ? false : status.globalKillSwitch,
    drain: demoPhase ? null : status.drain,
    limits: {
      ...status.limits,
      maxConcurrentSessions: Math.max(4, status.limits.maxConcurrentSessions || 4, workshopRoster.length),
    },
    spendToday: status.spendToday,
    mergesToday: status.mergesToday,
    stats: {
      ...status.stats,
      mergedToday: status.stats.mergedToday,
    },
    consecutiveFailures: status.consecutiveFailures,
    activeSessions: passo?.agente ? Math.max(1, liveWorkingNow) : liveWorkingNow,
    wip: status.wip,
    backlog,
    inProgress,
    pullRequests: [],
    recent,
    viewRecent: recent,
    ignored: status.ignored.map(mapItem),
    held: [],
    scout: undefined,
  };

  // Mirante dinâmico por papéis reais da empresa: apenas Revisão L-01, Growth, Arquitetura, Estratégia/CEO e Oráculo secundário.
  // Executores (executor/backend/frontend/infra/release) ficam exclusivamente na Oficina; COO fica no posto PM; PO na mesa central.
  const WORKSHOP_ROLES = new Set(["coo", "executor", "backend", "frontend", "infra", "release"]);
  const lookoutMembers = pool.filter(
    (a) => a.key !== pmSessionId && a.key !== scoutSessionId && !WORKSHOP_ROLES.has((a.papel || "").toLowerCase()),
  );
  const lookoutPods: LookoutPodSpec[] = lookoutMembers.slice(0, DISCOVERY_AREAS.length).map((ag, idx) => ({
    area: DISCOVERY_AREAS[idx],
    label: podLabelForAgent(ag.papel || "", ag.name),
  }));
  const scoutAgent = pool.find((a) => a.key === scoutSessionId) || null;
  const scoutSess = scoutSessionId ? sessions.get(scoutSessionId) : undefined;
  const scoutIsFiling =
    demoPhase === 1 || scoutSess?.status === "running";
  f.scout = {
    sessionId: scoutSessionId,
    phase: scoutIsFiling ? "filing" : "idle",
    rounds: 0,
    lenses: lookoutMembers.slice(0, DISCOVERY_AREAS.length).map((ag, idx) => {
      const area = DISCOVERY_AREAS[idx];
      const sess = sessions.get(ag.key);
      const isRunning = sess?.status === "running";
      return {
        area,
        sessionId: ag.key,
        status: isRunning ? "running" : "idle",
        active: isRunning,
        reported: false,
      };
    }),
    provider: scoutAgent?.provider || "nexusmind_antigravity",
    model: scoutAgent?.model || "gemini-2.5-flash",
    lastRoundAt: null,
  };

  return {
    f,
    pipeline: {
      stages,
      needsYou: [],
      needsPerson: 0,
      failed: 0,
    },
    sessions,
    pmSessionId,
    lookoutPods,
    workshopRoster,
    esteira,
    demoNames: {
      po: poOrScoutAgent?.name || "PO",
      dev: primaryExec?.name || "Dev",
      qa: primaryRev?.name || "QA",
    },
  };
}

export interface Floor3DProps {
  tenant: string;
  status: FactoryStatusPayload;
  liveCrew: LiveCrewAgent[];
  telemetry?: BuzzLiveTelemetrySnapshot;
  focus: StoreyFocus;
  onSelectItem: (item: OrgfyWorkItem) => void;
  onOpenAgentDm?: (agent: { key?: string; pubkey?: string; name?: string }) => void;
  onOpenAgentProfile?: (agent: { key?: string; pubkey?: string; name?: string }) => void;
  onOpenAgentActivity?: (agent: { key?: string; pubkey?: string; name?: string; channelId?: string; rootId?: string }) => void;
  onOpenTurnInSideChat?: (turn: LiveAgentTurn) => void;
  /** As empresas da holding: viram os prédios do fundo. */
  empresas?: readonly any[];
  /** Entrar em outra empresa, ou na Torre (`tower`). */
  onEnterTenant?: (slug: string) => void;
}

interface CompletedBubbleTurn {
  turn: LiveAgentTurn;
  finishedAt: number;
  dismissed?: boolean;
}

interface SpeechBubbleEntry {
  figureKey: string;
  agentKey: string;
  agentPubkey: string;
  agentName: string;
  picture?: string;
  kind: "working" | "error" | "done";
  turn: LiveAgentTurn;
  /** Todos os turnos simultâneos deste agente (evita empilhar vários balões no mesmo bonequinho) */
  turns: LiveAgentTurn[];
  finishedAt?: number;
}

const COMPLETED_BUBBLE_TTL_MS = 3 * 60 * 1000;

function formatElapsedStep(tsMs?: number | string | null): string {
  if (!tsMs) return "—";
  const ms = typeof tsMs === "number" ? tsMs : Date.parse(String(tsMs));
  if (!Number.isFinite(ms)) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return diffSec < 10 ? "agora" : `${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m`;
  return `${Math.floor(hours / 24)}d`;
}

function formatBubbleClock(tsMs?: number | null): string {
  if (!tsMs || !Number.isFinite(tsMs)) return "0s";
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  const rem = diffSec % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

const CHAVE_NUMEROS = "orgfy_andar_numeros";
/** Acima deste zoom (px por unidade) as placas da parede já se leem sozinhas. */
const PX_PLACA_3D = 75;
const COR_ETIQUETA: Record<Caixa["cor"], string> = { papel: "#8b919c", espera: "#f0b43c", rodando: "#6aa0ff", verde: "#3ecf8e", vermelho: "#ff6b60" };

export function createFloor3DComponent(ctx: Context) {
  const React = ctx.react;
  const h = React.createElement;

  return function CodeDenFloor3D({ tenant, status, liveCrew, telemetry, focus, onSelectItem, onOpenAgentDm, onOpenAgentProfile, onOpenAgentActivity, onOpenTurnInSideChat, empresas, onEnterTenant }: Floor3DProps) {
    const hostRef = React.useRef<HTMLDivElement | null>(null);
    const stageRef = React.useRef<FloorStage | null>(null);
    const seatingRef = React.useRef<Seating>(NO_SEATING);
    const layoutRef = React.useRef<WorkshopLayout | null>(null);
    const bubbleNodesRef = React.useRef<Map<string, HTMLDivElement>>(new Map());
    const lastFiguresRef = React.useRef<readonly ScreenFigure[]>([]);
    const pxRef = React.useRef<number>(0);
    const [numeros, setNumeros] = React.useState<boolean>(() => { try { return localStorage.getItem(CHAVE_NUMEROS) === "1"; } catch { return false; } });
    const etiquetasRef = React.useRef<Map<string, HTMLElement>>(new Map());
    const prevActiveByPubkeyRef = React.useRef<Record<string, LiveAgentTurn>>({});
    const [webglLost, setWebglLost] = React.useState<boolean>(false);
    const [rosterOpen, setRosterOpen] = React.useState<boolean>(false);
    const [rosterFilter, setRosterFilter] = React.useState<"all" | "active">("all");
    const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);
    const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = React.useState<boolean>(false);
    const [demoPhase, setDemoPhase] = React.useState<number | null>(null);
    const [completedTurns, setCompletedTurns] = React.useState<Record<string, CompletedBubbleTurn>>({});
    const [, setClockTick] = React.useState<number>(0);
    const [themeVersion, setThemeVersion] = React.useState<number>(0);

    const tenantAgents = status.tenantManifest?.agentes || [];
    const empresaNome = status.tenantManifest?.nome || tenant;

    // Avança automaticamente os atos da simulação de demonstração e volta ao modo ao vivo ao concluir
    React.useEffect(() => {
      if (demoPhase === null) return;
      const delay = DEMO_PASSO_MS;
      const timer = window.setTimeout(() => {
        setDemoPhase((cur) => {
          if (cur === null) return null;
          return cur < DEMO_PASSOS.length ? cur + 1 : null;
        });
      }, delay);
      return () => window.clearTimeout(timer);
    }, [demoPhase]);

    // Encerra simulação se o usuário trocar de empresa
    React.useEffect(() => {
      setDemoPhase(null);
    }, [tenant]);

    const adapted = React.useMemo(
      () => adaptStatusFor3D(status, liveCrew, telemetry, demoPhase),
      [status, liveCrew, telemetry, demoPhase],
    );
    const { scene, layout } = React.useMemo(() => {
      let nextLayout = layoutRef.current;
      const nextScene = sceneOf(
        {
          f: adapted.f,
          pipeline: adapted.pipeline,
          esteira: adapted.esteira,
          sessions: adapted.sessions,
          pmSessionId: adapted.pmSessionId,
          workshopRoster: adapted.workshopRoster,
        },
        seatingRef.current,
        (demand) => {
          nextLayout = workshopLayout(adapted.f.limits.maxConcurrentSessions, demand, layoutRef.current);
          return nextLayout.stations;
        }
      );
      const finalLayout = nextLayout || workshopLayout(adapted.f.limits.maxConcurrentSessions, {}, layoutRef.current);
      layoutRef.current = finalLayout;
      seatingRef.current = nextScene.seating;
      return { scene: nextScene, layout: finalLayout };
    }, [adapted]);
    const lookout = React.useMemo(() => lookoutLayout(layout, adapted.lookoutPods), [layout, adapted.lookoutPods]);

    // Detecta transições ativo -> concluído para exibir balão "Respondeu · Abrir resposta ↗" acima do bonequinho 3D
    React.useEffect(() => {
      const currentMap = telemetry?.byPubkey || {};
      const prevMap = prevActiveByPubkeyRef.current;
      const now = Date.now();
      let changed = false;
      const updates: Record<string, CompletedBubbleTurn | null> = {};

      for (const [pk, prevTurn] of Object.entries(prevMap)) {
        if (!currentMap[pk]) {
          updates[pk] = { turn: prevTurn, finishedAt: now };
          changed = true;
        }
      }
      for (const pk of Object.keys(currentMap)) {
        updates[pk] = null;
        changed = true;
      }
      prevActiveByPubkeyRef.current = { ...currentMap };
      if (changed) {
        setCompletedTurns((prev) => {
          let mutated = false;
          const copy: Record<string, CompletedBubbleTurn> = { ...prev };
          for (const [pk, val] of Object.entries(updates)) {
            if (val === null) {
              if (copy[pk]) {
                delete copy[pk];
                mutated = true;
              }
            } else {
              copy[pk] = val;
              mutated = true;
            }
          }
          return mutated ? copy : prev;
        });
      }
    }, [telemetry]);

    // Posiciona os balões HTML sobre a cabeça dos bonequinhos 3D com anti-colisão entre agentes vizinhos (60fps)
    const positionBubbles = React.useCallback((figures: readonly ScreenFigure[]) => {
      const host = hostRef.current;
      if (!host) return;
      const hostW = host.clientWidth || 1;
      const hostH = host.clientHeight || 1;
      const byKey = new Map<string, ScreenFigure>();
      for (const f of figures) byKey.set(f.key, f);

      for (const [chave, no] of etiquetasRef.current) {
        const alvo = chave.startsWith("placa:") && pxRef.current > PX_PLACA_3D ? undefined : byKey.get(chave);
        no.style.opacity = alvo?.head.inView ? "1" : "0";
        no.style.pointerEvents = alvo?.head.inView && !chave.startsWith("placa:") ? "auto" : "none";
        if (alvo) no.style.transform = `translate3d(${Math.round(alvo.head.x)}px, ${Math.round(alvo.head.y)}px, 0) translate(-50%, -100%)`;
      }
      const candidates: Array<{ node: HTMLDivElement; cx: number; bottom: number; w: number; h: number }> = [];
      for (const [figKey, node] of bubbleNodesRef.current.entries()) {
        const fig = byKey.get(figKey);
        if (!fig || !fig.head.inView) {
          node.style.opacity = "0";
          node.style.pointerEvents = "none";
          continue;
        }
        const w = node.offsetWidth || 228;
        const h = node.offsetHeight || 88;
        const halfW = w / 2 + 8;
        const cx = Math.max(halfW, Math.min(hostW - halfW, fig.head.x));
        const bottom = Math.max(h + 12, Math.min(hostH - 20, fig.head.y - 16));
        candidates.push({ node, cx, bottom, w, h });
      }

      // Ordena da esquerda para a direita e resolve sobreposição de bounding boxes entre balões vizinhos
      candidates.sort((a, b) => a.cx - b.cx || b.bottom - a.bottom);
      const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
      const PAD = 10;
      for (const c of candidates) {
        let cx = c.cx;
        let bottom = c.bottom;
        const halfW = c.w / 2;
        for (let guard = 0; guard < 6; guard++) {
          const left = cx - halfW;
          const right = cx + halfW;
          const top = bottom - c.h;
          const hit = placed.find(
            (p) => left < p.right + PAD && right > p.left - PAD && top < p.bottom + PAD && bottom > p.top - PAD
          );
          if (!hit) break;
          const nextBottom = hit.top - PAD;
          if (nextBottom - c.h >= 12) {
            bottom = nextBottom;
          } else {
            const shiftRight = hit.right + PAD + halfW;
            const shiftLeft = hit.left - PAD - halfW;
            if (shiftRight + halfW <= hostW - 8) cx = shiftRight;
            else if (shiftLeft - halfW >= 8) cx = shiftLeft;
            else bottom = Math.max(c.h + 12, nextBottom);
          }
        }
        placed.push({ left: cx - halfW, right: cx + halfW, top: bottom - c.h, bottom });
        c.node.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(bottom)}px, 0) translate(-50%, -100%)`;
        c.node.style.opacity = "1";
        c.node.style.pointerEvents = "auto";
      }
    }, []);

    // Refs sempre atualizados para evitar closure obsoleta no callback onTap/onFrame do Three.js
    const sceneRef = React.useRef(scene);
    const statusRef = React.useRef(status);
    const onSelectItemRef = React.useRef(onSelectItem);
    const positionBubblesRef = React.useRef(positionBubbles);
    const abrirCaixaRef = React.useRef<(id: string) => void>(() => {});
    abrirCaixaRef.current = (id) => {
      const item = Object.values(status.quadro || {}).flat().find((i) => String(i.id) === id);
      const c = scene.esteira.caixas.find((x) => x.id === id);
      if (item) onSelectItem(item);
      else if (c?.numero) onSelectItem({ id, title: c.titulo, workKey: `pr:${id}`, stage: "merged", step: "done", type: null, attempts: 1, sessionId: null, activeSessionId: null, reason: null, note: c.motivo, updatedAt: Date.now() } as unknown as OrgfyWorkItem);
    };
    sceneRef.current = scene;
    statusRef.current = status;
    onSelectItemRef.current = onSelectItem;
    positionBubblesRef.current = positionBubbles;

    React.useEffect(() => {
      const el = hostRef.current;
      if (!el) return;
      try {
        const st = new FloorStage(el, {
          onLost: () => setWebglLost(true),
          onHover: (key) => setHoveredKey(key),
          onTap: (key) => {
            if (key?.startsWith("caixa:")) return abrirCaixaRef.current(key.slice(6));
            setSelectedKey(key);
            if (!key) return;
            const latestScene = sceneRef.current;
            const latestStatus = statusRef.current;
            const agent = latestScene.agents.find((a: SceneAgent) => a.key === key);
            if (agent?.card?.item) {
              const found = [...latestStatus.backlog, ...latestStatus.inProgress, ...latestStatus.recent].find(
                (i) => i.id === agent.card?.item.id
              );
              if (found) onSelectItemRef.current(found);
            }
          },
          onFrame: (figures, px) => {
            pxRef.current = px;
            lastFiguresRef.current = figures;
            positionBubblesRef.current(figures);
          },
        });
        stageRef.current = st;
        setWebglLost(false);
      } catch {
        setWebglLost(true);
        return;
      }
      return () => {
        stageRef.current?.dispose();
        stageRef.current = null;
      };
    }, []);

    React.useEffect(() => {
      const root = globalThis.document?.documentElement;
      if (!root || typeof MutationObserver === "undefined") return;
      const obs = new MutationObserver(() => setThemeVersion((v) => v + 1));
      obs.observe(root, {
        attributes: true,
        attributeFilter: ["class", "style", "data-accent", "data-color-mode", "data-color-level"],
      });
      return () => obs.disconnect();
    }, []);

    const vizinhosChave = JSON.stringify(vizinhosDaHolding(empresas || [], tenant, (telemetry?.byPubkey || {}) as any));
    const vizinhos = React.useMemo<Vizinho[]>(() => JSON.parse(vizinhosChave), [vizinhosChave]);
    const [estreito, setEstreito] = React.useState<boolean>(false);
    React.useEffect(() => {
      const el = hostRef.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(() => setEstreito(el.clientWidth < 1240));
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    React.useEffect(() => {
      const st = stageRef.current;
      if (!st) return;
      const palette = readPalette();
      st.update({ layout, scene, palette, lookout, vizinhos });
    }, [layout, scene, lookout, vizinhos, themeVersion]);

    React.useEffect(() => {
      stageRef.current?.setFocus(focus);
    }, [focus]);

    React.useEffect(() => {
      stageRef.current?.setInset(rosterOpen ? 248 : 0);
    }, [rosterOpen]);

    const leadershipAndExec = tenantAgents.filter((a) => a.categoria === "lideranca" || a.categoria === "execucao");
    const reviewAndOps = tenantAgents.filter((a) => a.categoria === "revisao" || a.categoria === "operacao");
    const turnOf = (ag: (typeof tenantAgents)[number]) =>
      ag.pubkey && telemetry?.byPubkey ? telemetry.byPubkey[ag.pubkey.toLowerCase()] || null : null;
    const workingNowCount = tenantAgents.filter((a) => Boolean(turnOf(a))).length;
    const inBuzzCount = tenantAgents.filter((a) => a.inBuzz).length;

    // Mapeia turnos ao vivo (pensando/executando) e turnos recém-concluídos para os bonequinhos 3D da cena
    const speechBubbles = React.useMemo<SpeechBubbleEntry[]>(() => {
      const now = Date.now();
      const entries: SpeechBubbleEntry[] = [];
      const usedFigures = new Set<string>();
      const areaFigures = scene.agents.filter((a: SceneAgent) => a.role === "area").map((a: SceneAgent) => a.key);
      const workerFigures = scene.agents.filter((a: SceneAgent) => a.role !== "pm" && a.role !== "scout" && a.role !== "area");
      let areaCursor = 0;

      const tenantCanal = (status.tenantManifest?.canal || "").trim().toLowerCase();
      const resolveFigureKey = (ag: (typeof tenantAgents)[number]): string | null => {
        const isPm = ag.agentKey === adapted.pmSessionId || ag.papel === "coo";
        if (isPm && !usedFigures.has("pm") && scene.agents.some((s: SceneAgent) => s.key === "pm")) {
          return "pm";
        }
        const isScout =
          ag.agentKey === adapted.f.scout?.sessionId ||
          ag.papel === "po" ||
          ag.papel === "oraculo";
        if (isScout && !usedFigures.has("scout") && scene.agents.some((s: SceneAgent) => s.key === "scout")) {
          return "scout";
        }
        // Prioriza o boneco na Oficina (BUILD / REVIEW / MERGE) quando o agente está trabalhando em um card ou bancada
        const directWorker = workerFigures.find(
          (w: SceneAgent) =>
            !usedFigures.has(w.key) &&
            (w.sessionId === ag.agentKey ||
              w.key === `worker:${ag.agentKey}` ||
              Boolean(w.card?.item.note && w.card.item.note.toLowerCase().includes(ag.name.toLowerCase())))
        );
        if (directWorker) return directWorker.key;
        const directArea = scene.agents.find(
          (a: SceneAgent) => a.role === "area" && !usedFigures.has(a.key) && a.sessionId === ag.agentKey
        );
        if (directArea) return directArea.key;
        while (areaCursor < areaFigures.length) {
          const candidate = areaFigures[areaCursor++];
          if (!usedFigures.has(candidate)) return candidate;
        }
        if (!usedFigures.has("pm") && scene.agents.some((s: SceneAgent) => s.key === "pm")) return "pm";
        return null;
      };

      for (const ag of tenantAgents) {
        const pk = (ag.pubkey || "").toLowerCase();
        if (!pk) continue;
        const rawTurnsList: LiveAgentTurn[] =
          telemetry?.turnsByPubkey?.[pk]?.length
            ? telemetry.turnsByPubkey[pk]
            : telemetry?.byPubkey?.[pk]
            ? [telemetry.byPubkey[pk]]
            : [];
        // Isolamento multi-empresa: agentes compartilhados (ex.: COO/CEO) só acendem balão na fábrica do canal daquele turno
        const liveTurnsList = tenantCanal
          ? rawTurnsList.filter((t) => !t.channelId || t.channelId.toLowerCase() === tenantCanal)
          : rawTurnsList;
        const liveTurn = liveTurnsList[0] || null;
        const doneRec = completedTurns[pk];
        const hasFreshDone = Boolean(doneRec && !doneRec.dismissed && now - doneRec.finishedAt < COMPLETED_BUBBLE_TTL_MS);
        if (!liveTurn && !hasFreshDone) continue;

        const figureKey = resolveFigureKey(ag);
        if (!figureKey) continue;
        usedFigures.add(figureKey);
        const liveMatch = liveCrew.find((c) => c.key === ag.agentKey || (c.pubkey && c.pubkey.toLowerCase() === pk));
        if (liveTurn) {
          const hasError = liveTurnsList.some((t) => t.state === "error");
          entries.push({
            figureKey,
            agentKey: ag.agentKey,
            agentPubkey: pk,
            agentName: ag.name,
            picture: liveMatch?.picture,
            kind: hasError ? "error" : "working",
            turn: liveTurn,
            turns: liveTurnsList,
          });
        } else if (doneRec) {
          entries.push({
            figureKey,
            agentKey: ag.agentKey,
            agentPubkey: pk,
            agentName: ag.name,
            picture: liveMatch?.picture,
            kind: "done",
            turn: doneRec.turn,
            turns: [doneRec.turn],
            finishedAt: doneRec.finishedAt,
          });
        }
      }
      return entries;
    }, [tenantAgents, telemetry, completedTurns, scene.agents, adapted.pmSessionId, adapted.f.scout?.sessionId, liveCrew, status.tenantManifest?.canal]);

    // Atualiza o relógio dos balões a cada 1s enquanto houver balão ativo/recente e expira balões antigos
    React.useEffect(() => {
      if (speechBubbles.length === 0) return;
      const timer = window.setInterval(() => {
        setClockTick((n) => n + 1);
        const now = Date.now();
        setCompletedTurns((prev) => {
          let expired = false;
          const next: Record<string, CompletedBubbleTurn> = {};
          for (const [pk, item] of Object.entries(prev)) {
            if (!item.dismissed && now - item.finishedAt < COMPLETED_BUBBLE_TTL_MS) {
              next[pk] = item;
            } else {
              expired = true;
            }
          }
          return expired ? next : prev;
        });
      }, 1000);
      return () => window.clearInterval(timer);
    }, [speechBubbles.length]);

    // Posiciona imediatamente novos balões usando as coordenadas 3D do último frame
    React.useEffect(() => {
      if (lastFiguresRef.current.length > 0) {
        positionBubbles(lastFiguresRef.current);
      }
    }, [speechBubbles, positionBubbles]);

    if (webglLost) {
      return h(
        "div",
        { className: "of-card-pad", style: { textAlign: "center", padding: "32px" } },
        h("strong", null, "WebGL indisponível neste ambiente"),
        h("div", { className: "of-muted", style: { marginTop: "6px" } }, "O Andar 3D requer WebGL ativo; use a aba Board para acompanhar os cards.")
      );
    }

    // Considera apenas tarefas ativas (em andamento ou na fila), nunca cards antigos concluídos de status.recent
    const activeWorkItems = [...status.inProgress, ...status.backlog];
    const findAssignedWork = (ag: (typeof tenantAgents)[number]) => {
      const pk = (ag.pubkey || "").toLowerCase();
      const nameLower = ag.name.toLowerCase();
      return (
        activeWorkItems.find(
          (w) =>
            (w.activeSessionId && w.activeSessionId === ag.agentKey) ||
            (w.sessionId && w.sessionId === ag.agentKey) ||
            (pk && Array.isArray(w.executorPubkeys) && w.executorPubkeys.includes(pk)) ||
            Boolean(w.note && w.note.toLowerCase().includes(nameLower))
        ) || null
      );
    };

    const renderCrewRow = (ag: (typeof tenantAgents)[number]) => {
      const liveTurn = turnOf(ag);
      const liveMatch = liveCrew.find((c) => c.key === ag.agentKey || (ag.pubkey && c.pubkey?.toLowerCase() === ag.pubkey.toLowerCase()));
      const assignedItem = findAssignedWork(ag);
      const isSelected = selectedKey === ag.agentKey;
      const statusLabel = liveTurn
        ? liveTurn.state === "error"
          ? "Erro"
          : "Respondendo"
        : ag.running || ag.inBuzz
        ? "Disponível"
        : "Pendente";
      const stepLine = liveTurn?.stepLabel || assignedItem?.step || ag.funcao;

      return h(
        "div",
        {
          key: ag.agentKey || ag.name,
          role: "button",
          tabIndex: 0,
          "data-floor3d-roster-row": ag.agentKey || ag.name,
          style: {
            display: "flex",
            flexDirection: "column",
            gap: "3px",
            padding: "8px 10px",
            borderBottom: "1px solid var(--border-subtle, rgba(255,255,255,0.06))",
            background: isSelected ? "var(--affordance-selected, rgba(255,255,255,0.08))" : "transparent",
            cursor: "pointer",
            textAlign: "left",
          },
          onMouseEnter: () => setHoveredKey(ag.agentKey),
          onMouseLeave: () => setHoveredKey((cur) => (cur === ag.agentKey ? null : cur)),
          onClick: () => {
            const fig = scene.agents.find(
              (a: SceneAgent) => a.sessionId === ag.agentKey || a.key === ag.agentKey || a.key === `worker:${ag.agentKey}`
            );
            setSelectedKey(fig ? fig.key : ag.agentKey);
            stageRef.current?.select(fig ? fig.key : ag.agentKey);
          },
        },
        h(
          "div",
          { style: { display: "flex", alignItems: "center", gap: "6px", minWidth: 0 } },
          h(
            "button",
            {
              type: "button",
              "data-agent-profile-trigger": ag.name,
              title: `Abrir perfil de ${ag.name} na coluna lateral`,
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                flex: 1,
                minWidth: 0,
                border: "none",
                background: "transparent",
                color: "inherit",
                font: "inherit",
                padding: 0,
                cursor: onOpenAgentProfile ? "pointer" : "inherit",
                textAlign: "left",
              },
              onClick: (ev: any) => {
                if (!onOpenAgentProfile) return;
                ev.stopPropagation();
                onOpenAgentProfile({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name });
              },
            },
            liveMatch?.picture
              ? h("img", { src: liveMatch.picture, alt: ag.name, style: { width: "16px", height: "16px", borderRadius: "4px", objectFit: "cover", flexShrink: 0 } })
              : h("span", {
                  className: "of-dot",
                  "data-tone": liveTurn ? (liveTurn.state === "error" ? "failed" : "running") : ag.inBuzz ? "done" : "idle",
                }),
            h("span", { style: { fontSize: "11.5px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 } }, ag.name)
          ),
          assignedItem &&
            h("span", { className: "of-mono of-muted", style: { fontSize: "9.5px", flexShrink: 0 } }, `#${assignedItem.id.slice(0, 6)}`)
        ),
        assignedItem &&
          h(
            "div",
            { style: { fontSize: "11px", color: "var(--foreground)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: assignedItem.title },
            assignedItem.title
          ),
        h(
          "div",
          { style: { fontSize: "10px", color: liveTurn ? "var(--status-running)" : "var(--muted-foreground)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: `${stepLine} · ${statusLabel}` },
          `${stepLine} · ${statusLabel}`
        ),
        h(
          "div",
          { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", marginTop: "1px" } },
          h("span", { className: "of-mono of-muted", style: { fontSize: "9.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 } }, `${ag.provider || liveMatch?.provider || "buzz"} · ${ag.model}`),
          h(
            "div",
            { style: { display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0 } },
            onOpenAgentProfile &&
              ag.pubkey &&
              h(
                "button",
                {
                  type: "button",
                  className: "of-btn",
                  "data-variant": "ghost",
                  title: `Abrir perfil nativo de ${ag.name} no Buzz`,
                  style: { padding: "1px 5px", fontSize: "9.5px" },
                  onClick: (e: any) => {
                    e.stopPropagation();
                    onOpenAgentProfile({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name });
                  },
                },
                "Perfil"
              ),
            onOpenAgentDm &&
              ag.pubkey &&
              h(
                "button",
                {
                  type: "button",
                  className: "of-btn",
                  "data-variant": "ghost",
                  title: `Abrir DM nativa com ${ag.name} no Buzz`,
                  style: { padding: "1px 5px", fontSize: "9.5px", color: "var(--primary)" },
                  onClick: (e: any) => {
                    e.stopPropagation();
                    onOpenAgentDm({ key: ag.agentKey, pubkey: ag.pubkey, name: ag.name });
                  },
                },
                "DM ↗"
              )
          )
        )
      );
    };

    const filterRows = (list: typeof tenantAgents) =>
      rosterFilter === "active" ? list.filter((a) => Boolean(turnOf(a))) : list;
    const workshopRows = filterRows(leadershipAndExec);
    const lookoutRows = filterRows(reviewAndOps);

    return h(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: "8px", flex: 1, minHeight: "560px" } },
      h(
        "div",
        {
          ref: hostRef,
          style: {
            position: "relative",
            flex: 1,
            minHeight: "520px",
            borderRadius: "12px",
            border: "1px solid var(--border)",
            background: "radial-gradient(circle at 50% 40%, #15171d, #0a0b0f)",
            overflow: "hidden",
          },
        },
        // Pílula minimalista no topo durante o modo de simulação
        demoPhase !== null &&
          h(
            "div",
            {
              "data-floor3d-demo-banner": "true",
              style: {
                position: "absolute",
                top: "12px",
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 24,
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 12px",
                borderRadius: "999px",
                border: "1px solid rgba(59, 130, 246, 0.55)",
                background: "rgba(15, 18, 24, 0.92)",
                backdropFilter: "blur(8px)",
                fontSize: "11.5px",
                fontWeight: 600,
                color: "var(--foreground)",
                boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
              },
            },
            h("span", {
              style: {
                width: "8px",
                height: "8px",
                borderRadius: "999px",
                background: "#60a5fa",
                boxShadow: "0 0 8px #60a5fa",
              },
            }),
            h("span", null, demoStepLabel(demoPhase, adapted.demoNames))
          ),

        // Número de cada caixa, preso a ela na cena. Clicar abre a ficha.
        h(
          "div",
          { "data-andar-etiquetas": "true", style: { position: "absolute", inset: 0, zIndex: 12, pointerEvents: "none", overflow: "hidden" } },
          numeros && placas(layout, scene.esteira, scene.board.working).map((p) =>
            h("div", {
              key: `placa-${p.id}`, "data-andar-placa": p.id, ref: (no: HTMLElement | null) => { if (no) etiquetasRef.current.set(`placa:${p.id}`, no); else etiquetasRef.current.delete(`placa:${p.id}`); },
              style: { position: "absolute", top: 0, left: 0, opacity: 0, textAlign: "center", whiteSpace: "nowrap", color: p.alerta ? COR_ETIQUETA.vermelho : "#f5f3ee", textShadow: "0 1px 4px #000" },
            }, h("div", { style: { fontSize: "17px", fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: "tabular-nums", opacity: p.total ? 1 : 0.45 } }, p.total), h("div", { style: { fontSize: "11px", fontWeight: 500 } }, p.nome))),
          vizinhos.map((v) =>
            h("button", {
              key: `predio-${v.slug}`, type: "button", "data-andar-predio": v.slug, ref: (no: HTMLButtonElement | null) => { if (no) etiquetasRef.current.set(`predio:${v.slug}`, no); else etiquetasRef.current.delete(`predio:${v.slug}`); },
              title: `${v.trabalhando} de ${v.agentes} agentes trabalhando. ${v.torre ? "Abrir a Torre da holding" : `Entrar em ${v.nome}`}`, onClick: () => onEnterTenant?.(v.slug),
              style: { position: "absolute", top: 0, left: 0, opacity: 0, border: "1px solid rgba(255,255,255,0.14)", borderRadius: "9px", background: "rgba(17, 20, 27, 0.78)", backdropFilter: "blur(12px)", color: "#f4f5f7", font: "inherit", fontSize: "11.5px", padding: "4px 9px", cursor: onEnterTenant ? "pointer" : "default", whiteSpace: "nowrap" },
            }, h("strong", { style: { fontWeight: 650 } }, v.nome), h("span", { style: { opacity: 0.75, marginLeft: "7px", fontVariantNumeric: "tabular-nums" } }, `${v.trabalhando} de ${v.agentes}`))),
          // Na estante cabem dezenas: ali o número só aparece no card urgente e no apontado.
          scene.esteira.caixas.filter((c) => !c.numero || (c.lugar !== "main" && (c.lugar !== "ideia" || c.urgente || hoveredKey === `caixa:${c.id}`))).map((c) =>
            h("button", {
              key: c.id, type: "button", ref: (no: HTMLButtonElement | null) => { if (no) etiquetasRef.current.set(`caixa:${c.id}`, no); else etiquetasRef.current.delete(`caixa:${c.id}`); },
              "aria-label": `${c.titulo}: ${c.motivo}. Abrir ficha`, onClick: () => abrirCaixaRef.current(c.id), onMouseEnter: () => setHoveredKey(`caixa:${c.id}`), onMouseLeave: () => setHoveredKey(null),
              style: { position: "absolute", top: 0, left: 0, opacity: 0, border: `1px solid ${COR_ETIQUETA[c.cor]}`, borderRadius: "5px", background: "rgba(12, 14, 19, 0.92)", color: "#f5f3ee", font: "600 10.5px/1.5 inherit", fontSize: "10.5px", padding: "0 5px", cursor: "pointer", fontVariantNumeric: "tabular-nums" },
            }, c.rotulo ?? (c.numero ? `#${c.numero}` : "demo")))
        ),
        ...painelVivo(h, {
          esteira: scene.esteira, trabalhando: workingNowCount, comAgente: scene.board.working, equipe: tenantAgents.length, estreito, recuo: rosterOpen ? 264 : 0,
          irPara: (id) => { const z = zona(layout, id); stageRef.current?.irPara({ x: (z.x0 + z.x1) / 2, y: 0.5, z: -2 }); },
        }),
        // Camada de balões de chat ao vivo ancorados sobre a cabeça dos bonequinhos 3D
        h(
          "div",
          {
            "data-floor3d-speech-layer": "true",
            style: {
              position: "absolute",
              inset: 0,
              zIndex: 18,
              pointerEvents: "none",
              overflow: "hidden",
            },
          },
          speechBubbles.map((b) => {
            const isDone = b.kind === "done";
            const isErr = b.kind === "error";
            const borderColor = isDone
              ? "rgba(16, 185, 129, 0.72)"
              : isErr
              ? "rgba(239, 68, 68, 0.72)"
              : "rgba(59, 130, 246, 0.65)";
            const accentColor = isDone ? "#34d399" : isErr ? "#f87171" : "#60a5fa";
            const handleOpenActivity = (e: any, channelOverride?: string, rootIdOverride?: string) => {
              e.stopPropagation();
              const ch = channelOverride || b.turn?.channelId || "";
              const rid = rootIdOverride || b.turn?.threadRootId || b.turn?.messageId || undefined;
              if (onOpenAgentActivity) {
                onOpenAgentActivity({ key: b.agentKey, pubkey: b.agentPubkey, name: b.agentName, channelId: ch, rootId: rid });
                return;
              }
              const pk = String(b.agentPubkey || "").trim().toLowerCase();
              if (/^[0-9a-f]{64}$/.test(pk) && (ctx as any)?.navigation?.open && ch) {
                const scope = (ctx as any)?.scope || (ctx as any)?.community?.scope;
                void (ctx as any).navigation.open({
                  version: 1,
                  kind: "conversation",
                  ...(scope ? { scope } : {}),
                  channelId: ch,
                  detail: { target: `buzz:profile?agent=${pk}&tab=activity` },
                });
              } else if (onOpenAgentProfile) {
                onOpenAgentProfile({ key: b.agentKey, pubkey: b.agentPubkey, name: b.agentName });
              }
            };
            const chatIconSvg = h(
              "svg",
              { width: 13, height: 13, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
              h("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" })
            );
            const activityIconSvg = h(
              "svg",
              { width: 13, height: 13, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
              h("line", { x1: "8", y1: "6", x2: "21", y2: "6" }),
              h("line", { x1: "8", y1: "12", x2: "21", y2: "12" }),
              h("line", { x1: "8", y1: "18", x2: "21", y2: "18" }),
              h("circle", { cx: "3.5", cy: "6", r: "1", fill: "currentColor" }),
              h("circle", { cx: "3.5", cy: "12", r: "1", fill: "currentColor" }),
              h("circle", { cx: "3.5", cy: "18", r: "1", fill: "currentColor" })
            );
            const handleOpenResponse = (e: any) => {
              e.stopPropagation();
              if (isDone) {
                setCompletedTurns((prev) => {
                  const cur = prev[b.agentPubkey];
                  if (!cur) return prev;
                  return { ...prev, [b.agentPubkey]: { ...cur, dismissed: true } };
                });
              }
              if (b.turn.channelId && onOpenTurnInSideChat) {
                onOpenTurnInSideChat(b.turn);
              } else if (onOpenAgentDm) {
                onOpenAgentDm({ key: b.agentKey, pubkey: b.agentPubkey, name: b.agentName });
              }
            };
            const handleDismiss = (e: any) => {
              e.stopPropagation();
              setCompletedTurns((prev) => {
                const cur = prev[b.agentPubkey];
                if (!cur) return prev;
                return { ...prev, [b.agentPubkey]: { ...cur, dismissed: true } };
              });
            };

            return h(
              "div",
              {
                key: `${b.figureKey}:${b.agentPubkey}`,
                "data-floor3d-speech-bubble": b.figureKey,
                "data-bubble-state": b.kind,
                ref: (el: HTMLDivElement | null) => {
                  if (el) bubbleNodesRef.current.set(b.figureKey, el);
                  else bubbleNodesRef.current.delete(b.figureKey);
                },
                style: {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  opacity: 0,
                  pointerEvents: "none",
                  willChange: "transform",
                  width: "224px",
                  maxWidth: "240px",
                },
                onClick: () => {
                  setSelectedKey(b.agentKey);
                  stageRef.current?.select(b.figureKey);
                },
              },
              h(
                "div",
                {
                  style: {
                    borderRadius: "10px",
                    border: `1px solid ${borderColor}`,
                    background: "rgba(15, 18, 24, 0.94)",
                    backdropFilter: "blur(10px)",
                    boxShadow: isDone
                      ? "0 10px 26px rgba(0,0,0,0.48), 0 0 18px rgba(16,185,129,0.16)"
                      : "0 10px 26px rgba(0,0,0,0.48), 0 0 18px rgba(59,130,246,0.16)",
                    padding: "7px 10px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "5px",
                    cursor: "pointer",
                  },
                },
                h(
                  "div",
                  { style: { display: "flex", alignItems: "center", gap: "6px", minWidth: 0 } },
                  isDone
                    ? h(
                        "span",
                        {
                          style: {
                            width: "14px",
                            height: "14px",
                            borderRadius: "999px",
                            background: "rgba(16, 185, 129, 0.22)",
                            color: "#34d399",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "9.5px",
                            fontWeight: 700,
                            flexShrink: 0,
                          },
                        },
                        "✓"
                      )
                    : h("span", {
                        style: {
                          width: "7px",
                          height: "7px",
                          borderRadius: "999px",
                          background: accentColor,
                          boxShadow: `0 0 8px ${accentColor}`,
                          animation: "of-pulse 1.5s ease-in-out infinite",
                          flexShrink: 0,
                        },
                      }),
                  h(
                    "span",
                    {
                      style: {
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "var(--foreground)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        flex: 1,
                        cursor: onOpenAgentProfile ? "pointer" : "inherit",
                      },
                      title: onOpenAgentProfile ? `Abrir perfil de ${b.agentName}` : b.agentName,
                      onClick: (ev: any) => {
                        if (!onOpenAgentProfile) return;
                        ev.stopPropagation();
                        onOpenAgentProfile({ key: b.agentKey, pubkey: b.agentPubkey, name: b.agentName });
                      },
                    },
                    b.agentName
                  ),
                  h(
                    "span",
                    {
                      className: "of-mono",
                      style: {
                        fontSize: "9.5px",
                        color: accentColor,
                        flexShrink: 0,
                      },
                    },
                    isDone ? "Respondeu" : formatBubbleClock(b.turn.startedAt)
                  ),
                  isDone &&
                    h(
                      "button",
                      {
                        type: "button",
                        title: "Dispensar balão",
                        "aria-label": "Dispensar balão",
                        onClick: handleDismiss,
                        style: {
                          border: "none",
                          background: "transparent",
                          color: "var(--muted-foreground)",
                          cursor: "pointer",
                          padding: "0 2px",
                          fontSize: "12px",
                          lineHeight: 1,
                          flexShrink: 0,
                        },
                      },
                      "×"
                    )
                ),
                !isDone && b.turns.length > 1
                  ? h(
                      "div",
                      {
                        "data-floor3d-multi-session": String(b.turns.length),
                        style: { display: "flex", flexDirection: "column", gap: "4px" },
                      },
                      h(
                        "div",
                        { style: { fontSize: "9.5px", color: accentColor, fontWeight: 600 } },
                        `${b.turns.length} sessões simultâneas`
                      ),
                      ...b.turns.slice(0, 3).map((t, idx) =>
                        h(
                          "div",
                          {
                            key: `${t.channelId}:${t.threadRootId || t.messageId || idx}`,
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "5px",
                              padding: "3px 6px",
                              borderRadius: "6px",
                              background: "rgba(255,255,255,0.04)",
                              fontSize: "10.5px",
                            },
                          },
                          h(
                            "span",
                            {
                              style: {
                                flex: 1,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                color: t.state === "error" ? "#fca5a5" : "rgba(229, 231, 235, 0.9)",
                              },
                              title: t.stepLabel,
                            },
                            t.stepLabel || "Pensando..."
                          ),
                          h("span", { className: "of-mono of-muted", style: { fontSize: "9px", flexShrink: 0 } }, formatBubbleClock(t.startedAt)),
                          h(
                            "div",
                            { style: { display: "inline-flex", alignItems: "center", gap: "3px", flexShrink: 0 } },
                            h(
                              "button",
                              {
                                type: "button",
                                title: `Ver chat desta sessão (${b.agentName})`,
                                "aria-label": `Ver chat desta sessão (${b.agentName})`,
                                onClick: (ev: any) => {
                                  ev.stopPropagation();
                                  if (t.channelId && onOpenTurnInSideChat) onOpenTurnInSideChat(t);
                                  else if (onOpenAgentDm) onOpenAgentDm({ key: b.agentKey, pubkey: b.agentPubkey, name: b.agentName });
                                },
                                style: {
                                  border: "1px solid rgba(255,255,255,0.12)",
                                  background: "rgba(255,255,255,0.05)",
                                  color: accentColor,
                                  cursor: "pointer",
                                  padding: "2px 4px",
                                  borderRadius: "5px",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  lineHeight: 1,
                                },
                              },
                              chatIconSvg
                            ),
                            h(
                              "button",
                              {
                                type: "button",
                                title: `Ver atividade desta sessão (${b.agentName})`,
                                "aria-label": `Ver atividade desta sessão (${b.agentName})`,
                                onClick: (ev: any) => handleOpenActivity(ev, t.channelId, t.threadRootId || t.messageId || undefined),
                                style: {
                                  border: "1px solid rgba(255,255,255,0.12)",
                                  background: "rgba(255,255,255,0.05)",
                                  color: "var(--foreground)",
                                  cursor: "pointer",
                                  padding: "2px 4px",
                                  borderRadius: "5px",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  lineHeight: 1,
                                },
                              },
                              activityIconSvg
                            )
                          )
                        )
                      ),
                      b.turns.length > 3 &&
                        h("span", { className: "of-muted", style: { fontSize: "9.5px" } }, `+${b.turns.length - 3} sessões ativas`)
                    )
                  : h(
                      "div",
                      {
                        style: {
                          fontSize: "11px",
                          color: isErr ? "#fca5a5" : "rgba(229, 231, 235, 0.88)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          lineHeight: 1.35,
                        },
                        title: b.turn.stepLabel,
                      },
                      isDone ? "Resposta pronta no chat do Buzz" : b.turn.stepLabel || "Pensando..."
                    ),
                isDone
                  ? h(
                      "button",
                      {
                        type: "button",
                        "data-floor3d-open-response": b.agentKey,
                        className: "of-btn",
                        "data-variant": "primary",
                        onClick: handleOpenResponse,
                        style: {
                          width: "100%",
                          justifyContent: "center",
                          padding: "4px 8px",
                          fontSize: "10.5px",
                          fontWeight: 600,
                          marginTop: "1px",
                        },
                      },
                      "Abrir resposta ↗"
                    )
                  : b.turns.length <= 1 &&
                    h(
                      "div",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: "9.5px",
                          color: "var(--muted-foreground)",
                        },
                      },
                      h("span", { className: "of-mono" }, "Buzz ao vivo"),
                      h(
                        "div",
                        { style: { display: "inline-flex", alignItems: "center", gap: "4px" } },
                        h(
                          "button",
                          {
                            type: "button",
                            title: `Ver chat de ${b.agentName}`,
                            "aria-label": `Ver chat de ${b.agentName}`,
                            "data-floor3d-open-chat": b.agentKey,
                            onClick: handleOpenResponse,
                            style: {
                              border: "1px solid rgba(255,255,255,0.12)",
                              background: "rgba(255,255,255,0.05)",
                              color: accentColor,
                              cursor: "pointer",
                              padding: "3px 5px",
                              borderRadius: "6px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              lineHeight: 1,
                            },
                          },
                          chatIconSvg
                        ),
                        h(
                          "button",
                          {
                            type: "button",
                            title: `Ver atividade do runner (${b.agentName})`,
                            "aria-label": `Ver atividade de ${b.agentName}`,
                            "data-floor3d-open-activity": b.agentKey,
                            onClick: (ev: any) => handleOpenActivity(ev, b.turn?.channelId),
                            style: {
                              border: "1px solid rgba(255,255,255,0.12)",
                              background: "rgba(255,255,255,0.05)",
                              color: "var(--foreground)",
                              cursor: "pointer",
                              padding: "3px 5px",
                              borderRadius: "6px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              lineHeight: 1,
                            },
                          },
                          activityIconSvg
                        )
                      )
                    )
              ),
              // Pontinha do balão de fala apontando para a cabeça do bonequinho 3D
              h("div", {
                style: {
                  width: 0,
                  height: 0,
                  margin: "0 auto",
                  borderLeft: "7px solid transparent",
                  borderRight: "7px solid transparent",
                  borderTop: `7px solid ${borderColor}`,
                },
              })
            );
          })
        ),
        rosterOpen
          ? h(
              "nav",
              {
                "aria-label": "Roster da equipe",
                "data-codeden-floor-roster": "true",
                style: {
                  position: "absolute",
                  top: "10px",
                  left: "10px",
                  bottom: "10px",
                  width: "256px",
                  zIndex: 20,
                  borderRadius: "10px",
                  border: "1px solid var(--border)",
                  background: "rgba(15, 17, 22, 0.93)",
                  backdropFilter: "blur(10px)",
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  boxShadow: "0 10px 28px rgba(0,0,0,0.4)",
                },
              },
              h(
                "div",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 10px",
                    borderBottom: "1px solid var(--border)",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    flexShrink: 0,
                  },
                },
                h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, `Equipe ${empresaNome}`),
                h("span", { className: "of-pill of-num", style: { fontSize: "10px", padding: "0 5px" } }, String(tenantAgents.length)),
                h(
                  "button",
                  {
                    type: "button",
                    className: "of-btn",
                    "data-variant": "ghost",
                    style: { marginLeft: "auto", padding: "1px 6px", fontSize: "10px" },
                    title: rosterFilter === "active" ? "Mostrar todos" : "Mostrar apenas ativos",
                    onClick: () => setRosterFilter((f) => (f === "all" ? "active" : "all")),
                  },
                  rosterFilter === "active" ? `Ativos (${workingNowCount})` : "Todos"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "of-btn",
                    "data-variant": "ghost",
                    style: { padding: "1px 6px" },
                    title: "Recolher roster",
                    onClick: () => setRosterOpen(false),
                  },
                  "‹"
                )
              ),
              h(
                "div",
                { style: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" } },
                h(
                  "div",
                  {
                    style: {
                      position: "sticky",
                      top: 0,
                      zIndex: 1,
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "5px 10px",
                      fontSize: "9.5px",
                      fontWeight: 700,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "var(--muted-foreground)",
                      background: "rgba(22, 25, 32, 0.94)",
                      borderBottom: "1px solid var(--border)",
                      backdropFilter: "blur(6px)",
                    },
                  },
                  h("span", null, "OFICINA & LIDERANÇA"),
                  h("span", { className: "of-num" }, String(workshopRows.length))
                ),
                workshopRows.length === 0
                  ? h("div", { className: "of-muted", style: { padding: "8px 10px", fontSize: "10.5px" } }, rosterFilter === "active" ? "Nenhum agente ativo na oficina." : "Sem agentes no manifesto.")
                  : workshopRows.map(renderCrewRow),
                h(
                  "div",
                  {
                    style: {
                      position: "sticky",
                      top: 0,
                      zIndex: 1,
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "5px 10px",
                      fontSize: "9.5px",
                      fontWeight: 700,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "var(--muted-foreground)",
                      background: "rgba(22, 25, 32, 0.94)",
                      borderTop: "1px solid var(--border)",
                      borderBottom: "1px solid var(--border)",
                      backdropFilter: "blur(6px)",
                    },
                  },
                  h("span", null, "MIRANTE & REVISORES L-01"),
                  h("span", { className: "of-num" }, String(lookoutRows.length))
                ),
                lookoutRows.length === 0
                  ? h("div", { className: "of-muted", style: { padding: "8px 10px", fontSize: "10.5px" } }, rosterFilter === "active" ? "Nenhum revisor ativo no mirante." : "Sem revisores definidos.")
                  : lookoutRows.map(renderCrewRow)
              )
            )
          : h(
              "button",
              {
                type: "button",
                className: "of-btn",
                style: { position: "absolute", top: "10px", left: "10px", zIndex: 20 },
                onClick: () => setRosterOpen(true),
              },
              `Equipe ${empresaNome} (${tenantAgents.length}) ›`
            ),

        (() => {
          const focusKey = selectedKey || hoveredKey;
          if (!focusKey) return null;
          if (focusKey.startsWith("caixa:")) {
            const c = scene.esteira.caixas.find((x) => `caixa:${x.id}` === focusKey);
            return c ? h("div", { "data-andar-caixa": c.id, style: { position: "absolute", top: "10px", right: "10px", zIndex: 25, width: "276px", borderRadius: "10px", border: `1px solid ${COR_ETIQUETA[c.cor]}`, background: "rgba(18, 20, 26, 0.96)", color: "#f5f3ee", padding: "11px 13px", fontSize: "12px", pointerEvents: "none" } },
              h("strong", { style: { display: "block", fontSize: "13px", lineHeight: 1.35 } }, `${c.numero ? `#${c.numero} ` : ""}${c.titulo}`),
              h("div", { style: { marginTop: "6px" } }, NOME_LUGAR[c.lugar], c.motivo.toLowerCase() !== NOME_LUGAR[c.lugar].toLowerCase() ? `: ${c.motivo}` : ""),
              (c.tipo || c.lugar === "ideia" || c.lugar === "pronto") && h("div", { style: { marginTop: "4px", display: "flex", alignItems: "center", gap: "6px" } }, h("span", { style: { width: "9px", height: "9px", borderRadius: "2px", background: `rgb(${corDoTipo(c.tipo).map((n) => Math.round(n * 255)).join(",")})` } }), `${nomeDoTipo(c.tipo)}${c.urgente ? ", urgente (p0)" : ""}`),
              h("div", { style: { marginTop: "4px", opacity: 0.7 } }, "Clique para abrir a ficha")) : null;
          }
          const sceneAg = scene.agents.find((a: SceneAgent) => a.key === focusKey || a.sessionId === focusKey) || null;
          const matchedTenantAg =
            (sceneAg?.sessionId ? tenantAgents.find((a) => a.agentKey === sceneAg.sessionId) : null) ||
            tenantAgents.find((a) => a.agentKey === focusKey || a.name === focusKey) ||
            (sceneAg?.role === "pm"
              ? tenantAgents.find((a) => a.papel === "coo" || /bento|coo/i.test(a.name))
              : sceneAg?.role === "scout"
              ? tenantAgents.find((a) => a.papel === "po" || a.papel === "oraculo" || /\bpo\b|oraculo|oráculo|scout/i.test(a.name))
              : null) ||
            null;
          const matchedLive = matchedTenantAg
            ? liveCrew.find((c) => c.key === matchedTenantAg.agentKey || (matchedTenantAg.pubkey && c.pubkey?.toLowerCase() === matchedTenantAg.pubkey.toLowerCase()))
            : liveCrew.find((c) => c.key === focusKey || (sceneAg?.sessionId && c.key === sceneAg.sessionId)) || null;
          const liveTurn = matchedTenantAg ? turnOf(matchedTenantAg) : null;
          const customPod = sceneAg?.area ? adapted.lookoutPods.find((p) => p.area === sceneAg.area) : null;
          const areaTag = sceneAg?.area ? `Mirante · ${customPod?.label || AREA_LABEL[sceneAg.area]}` : null;
          const displayTitle =
            matchedTenantAg?.name ||
            (sceneAg?.role === "pm"
              ? `${status.tenantManifest?.coo || "COO"} (${empresaNome})`
              : sceneAg?.role === "scout"
              ? "PO · Discovery"
              : sceneAg?.card?.item.title || areaTag || focusKey);
          const statusText = liveTurn
            ? "Respondendo"
            : sceneAg?.status === "working"
            ? "Trabalhando"
            : matchedTenantAg?.running || matchedTenantAg?.inBuzz
            ? "Disponível"
            : "Ocioso";
          const statusTone = liveTurn
            ? liveTurn.state === "error"
              ? "failed"
              : "running"
            : matchedTenantAg?.inBuzz
            ? "done"
            : "idle";
          const stepLabel =
            liveTurn?.stepLabel ||
            sceneAg?.card?.item.title ||
            (areaTag && matchedTenantAg?.funcao ? `${areaTag} — ${matchedTenantAg.funcao}` : areaTag) ||
            matchedTenantAg?.funcao ||
            sceneAg?.progress ||
            "Aguardando tarefa";
          const modelLabel = `${matchedLive?.provider || matchedTenantAg?.provider || "buzz"} · ${matchedLive?.model || matchedTenantAg?.model || sceneAg?.model || "padrão"}`;

          return h(
            "div",
            {
              "data-floor3d-agent-popover": "true",
              style: {
                position: "absolute",
                top: "10px",
                right: "10px",
                zIndex: 25,
                width: "276px",
                borderRadius: "10px",
                border: "1px solid var(--border-strong)",
                background: "rgba(18, 20, 26, 0.95)",
                backdropFilter: "blur(10px)",
                boxShadow: "0 12px 30px rgba(0,0,0,0.45)",
                padding: "11px 13px",
                fontSize: "11.5px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              },
            },
            h(
              "div",
              { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", borderBottom: "1px solid var(--border)", paddingBottom: "7px" } },
              h(
                "button",
                {
                  type: "button",
                  title: `Abrir perfil de ${displayTitle} na coluna lateral`,
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "7px",
                    minWidth: 0,
                    border: "none",
                    background: "transparent",
                    color: "inherit",
                    font: "inherit",
                    padding: 0,
                    cursor: onOpenAgentProfile && (matchedTenantAg || matchedLive) ? "pointer" : "default",
                    textAlign: "left",
                  },
                  onClick: () => {
                    if (onOpenAgentProfile && (matchedTenantAg || matchedLive)) {
                      onOpenAgentProfile({
                        key: matchedTenantAg?.agentKey || matchedLive?.key,
                        pubkey: matchedTenantAg?.pubkey || matchedLive?.pubkey,
                        name: displayTitle,
                      });
                    }
                  },
                },
                matchedLive?.picture && h("img", { src: matchedLive.picture, alt: displayTitle, style: { width: "20px", height: "20px", borderRadius: "5px", objectFit: "cover" } }),
                h("strong", { style: { fontSize: "12.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, displayTitle)
              ),
              h(
                "div",
                { style: { display: "inline-flex", alignItems: "center", gap: "6px", flexShrink: 0 } },
                h("span", { className: "of-pill", "data-tone": statusTone, style: { fontSize: "10px", padding: "1px 6px" } }, statusText),
                selectedKey &&
                  h(
                    "button",
                    {
                      type: "button",
                      className: "of-btn",
                      "data-variant": "ghost",
                      style: { padding: "1px 5px", fontSize: "12px" },
                      title: "Fechar",
                      onClick: () => setSelectedKey(null),
                    },
                    "×"
                  )
              )
            ),
            h(
              "div",
              { style: { display: "grid", gridTemplateColumns: "64px 1fr", gap: "4px 8px", fontSize: "11px" } },
              h("span", { className: "of-muted" }, "Etapa"),
              h("span", { style: { fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: stepLabel }, stepLabel),
              h("span", { className: "of-muted" }, "Na etapa"),
              h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px" } }, formatElapsedStep((liveTurn as any)?.startedAt || sceneAg?.since || status.lastTickAt)),
              h("span", { className: "of-muted" }, "Agente"),
              h("span", { className: "of-mono of-muted", style: { fontSize: "10.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: modelLabel }, modelLabel)
            ),
            h(
              "div",
              { style: { display: "flex", gap: "6px", paddingTop: "2px", flexWrap: "wrap" } },
              onOpenAgentDm && (matchedTenantAg || matchedLive) &&
                h(
                  "button",
                  {
                    type: "button",
                    className: "of-btn",
                    "data-variant": "primary",
                    style: { flex: 1, justifyContent: "center", fontSize: "11px", padding: "5px 8px" },
                    onClick: () =>
                      onOpenAgentDm({
                        key: matchedTenantAg?.agentKey || matchedLive?.key,
                        pubkey: matchedTenantAg?.pubkey || matchedLive?.pubkey,
                        name: displayTitle,
                      }),
                  },
                  "Chat lateral ↗"
                ),
              onOpenAgentActivity && (matchedTenantAg || matchedLive) &&
                h(
                  "button",
                  {
                    type: "button",
                    className: "of-btn",
                    "data-floor3d-popover-activity": matchedTenantAg?.agentKey || matchedLive?.key,
                    style: { fontSize: "11px", padding: "5px 8px" },
                    title: `Abrir Transcript / Atividade ao vivo de ${displayTitle}`,
                    onClick: () =>
                      onOpenAgentActivity({
                        key: matchedTenantAg?.agentKey || matchedLive?.key,
                        pubkey: matchedTenantAg?.pubkey || matchedLive?.pubkey,
                        name: displayTitle,
                        channelId: liveTurn?.channelId || undefined,
                        rootId: liveTurn?.threadRootId || liveTurn?.messageId || undefined,
                      }),
                  },
                  "Atividade"
                ),
              onOpenAgentProfile && (matchedTenantAg || matchedLive) &&
                h(
                  "button",
                  {
                    type: "button",
                    className: "of-btn",
                    style: { fontSize: "11px", padding: "5px 8px" },
                    onClick: () =>
                      onOpenAgentProfile({
                        key: matchedTenantAg?.agentKey || matchedLive?.key,
                        pubkey: matchedTenantAg?.pubkey || matchedLive?.pubkey,
                        name: displayTitle,
                      }),
                  },
                  "Perfil ↗"
                )
            )
          );
        })(),

        h(
          "div",
          { style: { position: "absolute", right: "12px", bottom: "12px", zIndex: 20, display: "inline-flex", gap: "6px" } },
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-floor3d-demo-toggle": "true",
              style: {
                background: demoPhase !== null ? "rgba(37, 99, 235, 0.9)" : "rgba(18, 20, 26, 0.88)",
                borderColor: demoPhase !== null ? "rgba(96, 165, 250, 0.8)" : undefined,
              },
              title: demoPhase !== null ? "Parar simulação e voltar ao modo ao vivo" : "Simular ciclo completo de uma tarefa na fábrica 3D",
              onClick: () => setDemoPhase((cur) => (cur === null ? 1 : null)),
            },
            demoPhase !== null ? "■ Parar" : "▶ Simular fluxo"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-andar-numeros": String(numeros),
              "aria-pressed": numeros,
              style: { background: numeros ? "rgba(70, 76, 90, 0.95)" : "rgba(18, 20, 26, 0.88)" },
              title: numeros ? "Esconder os números na frente da linha" : "Mostrar os números também na frente da linha",
              onClick: () => { const novo = !numeros; setNumeros(novo); try { localStorage.setItem(CHAVE_NUMEROS, novo ? "1" : "0"); } catch {} stageRef.current?.invalidate(); },
            },
            "Números"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              style: { background: "rgba(18, 20, 26, 0.88)" },
              title: isFullscreen ? "Sair da tela cheia" : "Tela cheia no Andar 3D",
              onClick: () => {
                const el = hostRef.current;
                if (!el) return;
                try {
                  if (document.fullscreenElement) {
                    void document.exitFullscreen?.();
                    setIsFullscreen(false);
                  } else {
                    void el.requestFullscreen?.();
                    setIsFullscreen(true);
                  }
                } catch {}
              },
            },
            isFullscreen ? "↙ Sair" : "⛶ Tela cheia"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              style: { background: "rgba(18, 20, 26, 0.88)" },
              title: "Enquadrar todo o andar 3D (ou clique duplo)",
              onClick: () => stageRef.current?.fit(true),
            },
            "⤢ Fit"
          )
        )
      ),
      h(
        "div",
        { className: "of-muted", style: { textAlign: "center", fontSize: "11px" } },
        (() => {
          const pendingIris = Array.isArray(status.spotChecks?.items)
            ? status.spotChecks!.items!.filter((s) => s.status === "pending_iris").length
            : 0;
          const scSuffix = pendingIris > 0 ? ` · ${pendingIris} em spot-check Iris (10%)` : "";
          return `Fábrica ${empresaNome} (${tenant}) · ${inBuzzCount}/${tenantAgents.length} no Buzz · ${workingNowCount} respondendo agora · ${sceneSummary(scene)}${scSuffix}`;
        })()
      )
    );
  };
}
