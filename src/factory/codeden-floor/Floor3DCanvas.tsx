// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/floor/floor-scene.tsx, roster.tsx, cards.tsx
// Componente React que monta o motor 3D Three.js oficial do CodeDen (Workshop + Lookout isométrico) 1:1 isolado por empresa do OrgFy.

import { createBotaoDeTema } from "../../mundo/BotaoDeTema";
import { aparenciaSorteada } from "../../mundo/aparencias";
import { aoMudarTema } from "../../mundo/tema";
import type { Context } from "@buzz/author";
import type { FactoryStatusPayload, FactoryWorkItem as OrgfyWorkItem } from "../factory-adapter";
import type { BuzzLiveTelemetrySnapshot, LiveAgentTurn } from "../buzz-live-telemetry";
import type { LiveCrewAgent } from "../FactoryBoardAndFloor";
import type { RevisaoEmCurso } from "../../services/kanban-forgejo";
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
import { VIDRO, painelVivo } from "./PainelVivo";
import { botaoDaCena, colunaDeBotoes, telaCheia } from "../../mundo/BotaoDaCena";
import { type Pessoa, acoesDoBuzz, colunaDaEquipe, equipeAoVivo, prenderNaCena, rostosNaCena } from "../../mundo/EquipeAoVivo";
import { workshopLayout, type WorkshopLayout } from "./scene/layout";
import { vagasPara } from "./scene/vagas";
import { lookoutLayout, type LookoutPodSpec } from "./scene/lookout";
import { sceneOf, sceneSummary } from "./scene/scene-model";
import { corDoTipo, nomeDoTipo } from "./scene/tipos";
import { ESTEIRA_VAZIA, NOME_LUGAR, type Caixa, type Esteira, zona } from "./scene/esteira";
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
const DEMO_PASSO_MS = 4500;
const caixasEm = (e: Esteira): Caixa[] => [...e.caixas, ...(e.comAgente ?? [])];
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
  { texto: () => "CI verde: espera revisor na bancada", caixa: { lugar: "revisao", cor: "verde", motivo: "espera revisor" } },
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
          aparencia: a.aparencia ?? null,
        }))
      : liveCrew.map((a) => ({ ...a, pubkey: a.pubkey || "", papel: "", aparencia: aparenciaSorteada(a.name) }));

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
      aparencia: agent.aparencia,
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
  const comAgente: Caixa[] = [];
  for (const item of inProgress) {
    if (item.stage !== "building") continue;
    const dono = pool.find((a) => item.note && item.note.toLowerCase().includes(a.name.toLowerCase()));
    if (!dono) continue;
    stages.building.push(cartao(item, "building", dono.key));
    const caixa = real.comAgente?.find((c) => c.id === String(item.id));
    if (caixa) comAgente.push({ ...caixa, motivo: `com ${dono.name}` });
  }

  const passo = demoPhase ? DEMO_PASSOS[demoPhase - 1] : undefined;
  const demoItem: FactoryWorkItem = { id: DEMO_CARD_ID, title: "Demonstração", workKey: "demo:01", stage: passo?.agente ? "building" : passo ? "backlog" : "merged", step: "implement", type: "feature", attempts: 0, sessionId: null, activeSessionId: null, reason: null, note: "Demonstração", updatedAt: Date.now() };
  const naMain = demoPhase === DEMO_PASSOS.length;
  if (demoPhase === 1) stages.intake.unshift(cartao(demoItem, "intake", null));
  if (naMain) stages.merged.push(cartao({ ...demoItem, stage: "merged" }, "merged", null));
  if (passo?.agente && primaryExec) {
    sessions.set(primaryExec.key, { status: "running", progress: demoItem.title, progressAt: new Date().toISOString(), provider: primaryExec.provider, providerId: primaryExec.provider, model: primaryExec.model, workKey: null });
    stages.building.push(cartao(demoItem, "building", primaryExec.key));
    if (!passo.caixa) comAgente.push({ id: DEMO_CARD_ID, numero: 0, titulo: "Demonstração", tipo: "execucao", lugar: "agente", cor: "papel", motivo: `com ${primaryExec.name}` });
  }
  const esteira: Esteira = {
    ...real,
    comAgente,
    ideias: real.ideias + (demoPhase === 1 ? 1 : 0),
    naMainHoje: real.naMainHoje + (naMain ? 1 : 0),
    caixas: passo?.caixa ? [...real.caixas, { id: DEMO_CARD_ID, numero: 0, titulo: "Demonstração", tipo: "execucao", ...passo.caixa }] : real.caixas,
  };
  // Quem está revisando cada PR: lido de revisoes-em-curso.json do estado do orgfy.
  // Sem arquivo, sem item ou sem agente conhecido da equipe: ninguém na bancada.
  const revisoesEmCurso: RevisaoEmCurso[] = status.revisoesEmCurso || [];
  const caixasRevisao = new Map(esteira.caixas.filter((c) => c.lugar === "revisao").map((c) => [c.numero, c]));
  for (const rc of revisoesEmCurso) {
    const caixa = caixasRevisao.get(rc.pr);
    if (!caixa) continue;
    const agente = pool.find((a) => a.name === rc.agente);
    if (!agente) continue;
    const id = `${rc.repo}#${rc.pr}`;
    if (stages.reviewing.some((c) => c.item.id === id)) continue;
    const sessId = agente.key;
    sessions.set(sessId, { status: "idle", progress: null, progressAt: null, provider: agente.provider, providerId: agente.provider, model: agente.model, workKey: `review:${id}`, aparencia: agente.aparencia });
    stages.reviewing.push(cartao({ ...demoItem, id, title: `${caixa.titulo} · ${rc.agente}`, workKey: `review:${id}`, stage: "verifying", step: "review", note: `Revisando com ${rc.agente}`, updatedAt: Number(rc.desde) || Date.now() }, "reviewing", sessId));
    caixa.motivo = `Revisão com ${rc.agente}`;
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
}

interface CompletedBubbleTurn {
  turn: LiveAgentTurn;
  finishedAt: number;
  dismissed?: boolean;
}

/** Quem aparece no painel e, se tiver boneco na cena, também por cima dele. */
interface AgenteVivo extends Pessoa<LiveAgentTurn> { agentKey: string; pubkey: string }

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

/** Os números por cima da cena começam ligados; quem desliga fica só com a fábrica. */
const CHAVE_NUMEROS = "orgfy.andar.painel", CHAVE_EQUIPE = "orgfy.andar.equipe";
const COR_ETIQUETA: Record<Caixa["cor"], string> = { papel: "#8b919c", espera: "#f0b43c", rodando: "#6aa0ff", verde: "#3ecf8e", vermelho: "#ff6b60" };

export function createFloor3DComponent(ctx: Context) {
  const React = ctx.react;
  const h = React.createElement;
  const BotaoDeTema = createBotaoDeTema(ctx);

  return function CodeDenFloor3D({ tenant, status, liveCrew, telemetry, focus, onSelectItem, onOpenAgentDm, onOpenAgentProfile, onOpenAgentActivity, onOpenTurnInSideChat }: Floor3DProps) {
    const hostRef = React.useRef<HTMLDivElement | null>(null);
    const stageRef = React.useRef<FloorStage | null>(null);
    const seatingRef = React.useRef<Seating>(NO_SEATING);
    const layoutRef = React.useRef<WorkshopLayout | null>(null);
    const rostosRef = React.useRef<Map<string, HTMLElement>>(new Map());
    const [painelAberto, setPainelAberto] = React.useState<boolean>(() => { try { return localStorage.getItem(CHAVE_EQUIPE) !== "0"; } catch { return true; } });
    const lastFiguresRef = React.useRef<readonly ScreenFigure[]>([]);
    const [numeros, setNumeros] = React.useState<boolean>(() => { try { return localStorage.getItem(CHAVE_NUMEROS) !== "0"; } catch { return true; } });
    const pxRef = React.useRef<number | undefined>(undefined);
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
      // O passo seguinte espera a cena acabar de contar este: ninguém pega a caixa antes de ela chegar.
      let timer = 0;
      const tenta = () => {
        if (stageRef.current?.contando()) { timer = window.setTimeout(tenta, 400); return; }
        // Chegou: um respiro para se ver o trabalho da estação.
        timer = window.setTimeout(() => setDemoPhase((cur) => (cur === null || cur >= DEMO_PASSOS.length ? null : cur + 1)), 1500);
      };
      timer = window.setTimeout(tenta, DEMO_PASSO_MS);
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
      const vagas = vagasPara(adapted.esteira, layoutRef.current?.vagas);
      let nextLayout: WorkshopLayout | null = null;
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
          nextLayout = workshopLayout(adapted.f.limits.maxConcurrentSessions, demand, vagas);
          return nextLayout.stations;
        }
      );
      const finalLayout = nextLayout || workshopLayout(adapted.f.limits.maxConcurrentSessions, {}, vagas);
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

    const positionBubbles = React.useCallback((figures: readonly ScreenFigure[], px?: number) => {
      const onde = new Map(figures.map((f) => [f.key, f.head]));
      prenderNaCena([...etiquetasRef.current, ...rostosRef.current], (chave) => onde.get(chave), px);
    }, []);

    // Refs sempre atualizados para evitar closure obsoleta no callback onTap/onFrame do Three.js
    const sceneRef = React.useRef(scene);
    const statusRef = React.useRef(status);
    const onSelectItemRef = React.useRef(onSelectItem);
    const positionBubblesRef = React.useRef(positionBubbles);
    const abrirCaixaRef = React.useRef<(id: string) => void>(() => {});
    abrirCaixaRef.current = (id) => {
      const item = Object.values(status.quadro || {}).flat().find((i) => String(i.id) === id);
      const c = caixasEm(scene.esteira).find((x) => x.id === id);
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
            lastFiguresRef.current = figures;
            pxRef.current = px;
            positionBubblesRef.current(figures, px);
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

    React.useEffect(() => aoMudarTema(() => setThemeVersion((v) => v + 1)), []);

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
      st.update({ layout, scene, palette, lookout });
    }, [layout, scene, lookout, themeVersion]);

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
    const aoVivo = React.useMemo<AgenteVivo[]>(() => {
      const now = Date.now();
      const entries: AgenteVivo[] = [];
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

        // Sem boneco na cena, continua no painel.
        const figura = resolveFigureKey(ag);
        if (figura) usedFigures.add(figura);
        const liveMatch = liveCrew.find((c) => c.key === ag.agentKey || (c.pubkey && c.pubkey.toLowerCase() === pk));
        const turnos = liveTurn ? liveTurnsList : [doneRec!.turn];
        entries.push({
          chave: figura ?? `painel:${pk}`, agentKey: ag.agentKey, pubkey: pk, nome: ag.name, foto: liveMatch?.picture, turnos,
          estado: !liveTurn ? "pronto" : liveTurnsList.some((t) => t.state === "error") ? "erro" : "trabalhando",
          desde: liveTurn ? Math.min(...turnos.map((t) => t.startedAt)) : doneRec!.finishedAt,
        });
      }
      return entries;
    }, [tenantAgents, telemetry, completedTurns, scene.agents, adapted.pmSessionId, adapted.f.scout?.sessionId, liveCrew, status.tenantManifest?.canal]);

    // Atualiza o relógio dos balões a cada 1s enquanto houver balão ativo/recente e expira balões antigos
    React.useEffect(() => {
      if (aoVivo.length === 0) return;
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
    }, [aoVivo.length]);

    // Posiciona imediatamente novos balões usando as coordenadas 3D do último frame
    React.useEffect(() => {
      if (lastFiguresRef.current.length > 0) {
        positionBubbles(lastFiguresRef.current, pxRef.current);
      }
    }, [aoVivo, positionBubbles]);

    if (webglLost) {
      return h(
        "div",
        { className: "of-card-pad", style: { textAlign: "center", padding: "32px" } },
        h("strong", null, "WebGL indisponível neste ambiente"),
        h("div", { className: "of-muted", style: { marginTop: "6px" } }, "O Andar 3D requer WebGL ativo; use a aba Board para acompanhar os cards.")
      );
    }

    const vivoDe = (chave: string | null) => (chave ? aoVivo.find((p) => p.chave === chave || p.agentKey === chave)?.chave ?? null : null);
    const escolhido = vivoDe(selectedKey), noFoco = vivoDe(hoveredKey) ?? escolhido;
    const escolher = (p: AgenteVivo) => { const novo = escolhido === p.chave ? null : p.chave; setSelectedKey(novo); stageRef.current?.select(novo); };
    const acoes = acoesDoBuzz<LiveAgentTurn, AgenteVivo>({ onOpenTurnInSideChat, onOpenAgentDm, onOpenAgentActivity, onOpenAgentProfile }, (p) => setCompletedTurns((prev) => (prev[p.pubkey] ? { ...prev, [p.pubkey]: { ...prev[p.pubkey]!, dismissed: true } } : prev)));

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
          "data-sobre-cena": "true",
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
          // Na estante cabem dezenas: ali o número só aparece no card urgente e no apontado.
          caixasEm(scene.esteira).filter((c) => !c.numero || (c.lugar !== "main" && (c.lugar !== "ideia" || c.urgente || hoveredKey === `caixa:${c.id}`))).map((c) =>
            h("button", {
              key: c.id, type: "button", ref: (no: HTMLButtonElement | null) => { if (no) etiquetasRef.current.set(`caixa:${c.id}`, no); else etiquetasRef.current.delete(`caixa:${c.id}`); },
              "aria-label": `${c.titulo}: ${c.motivo}. Abrir ficha`, onClick: () => abrirCaixaRef.current(c.id), onMouseEnter: () => setHoveredKey(`caixa:${c.id}`), onMouseLeave: () => setHoveredKey(null),
              style: { position: "absolute", top: 0, left: 0, opacity: 0, border: `1px solid ${COR_ETIQUETA[c.cor]}`, borderRadius: "5px", background: "rgba(12, 14, 19, 0.92)", color: "#f5f3ee", font: "600 10.5px/1.5 inherit", fontSize: "10.5px", padding: "0 5px", cursor: "pointer", fontVariantNumeric: "tabular-nums", transformOrigin: "50% 100%" },
            }, c.rotulo ?? (c.numero ? `#${c.numero}` : "demo"), h("i", { className: "eq-haste", style: { background: COR_ETIQUETA[c.cor] } })))
        ),
        ...(numeros ? painelVivo(h, {
          esteira: scene.esteira, trabalhando: workingNowCount, comAgente: scene.board.working, equipe: tenantAgents.length, estreito, recuo: rosterOpen ? 264 : 0,
          irPara: (id) => { const z = zona(layout, id); stageRef.current?.irPara({ x: (z.x0 + z.x1) / 2, y: 0.5, z: -2 }); },
        }) : []),
        rostosNaCena(h, { gente: aoVivo, foco: noFoco, no: (chave, el) => { if (el) rostosRef.current.set(chave, el); else rostosRef.current.delete(chave); }, aponta: setHoveredKey, escolhe: escolher }),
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
          : null,

        colunaDaEquipe(h,
        equipeAoVivo(h, { gente: aoVivo, total: tenantAgents.length, aberto: painelAberto, foco: noFoco, escolhido, aponta: setHoveredKey, escolhe: escolher, equipe: () => setRosterOpen((v) => !v), acoes,
          abrir: (sim) => { setPainelAberto(sim); try { localStorage.setItem(CHAVE_EQUIPE, sim ? "1" : "0"); } catch {} } }),
        (() => {
          const focusKey = selectedKey || hoveredKey;
          if (!focusKey || aoVivo.some((p) => p.chave === focusKey || p.agentKey === focusKey)) return null;
          if (focusKey.startsWith("caixa:")) {
            const c = caixasEm(scene.esteira).find((x) => `caixa:${x.id}` === focusKey);
            return c ? h("div", { "data-andar-caixa": c.id, style: { ...VIDRO, borderRadius: "10px", border: `1px solid ${COR_ETIQUETA[c.cor]}`, background: "rgba(18, 20, 26, 0.96)", color: "#f5f3ee", padding: "11px 13px", fontSize: "12px", pointerEvents: "none" } },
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
                pointerEvents: "auto",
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
        })()),

        colunaDeBotoes(h,
          botaoDaCena(h, { icone: demoPhase !== null ? "parar" : "simular", nome: demoPhase !== null ? "Parar a simulação e voltar ao vivo" : "Simular o ciclo de uma tarefa", ligado: demoPhase !== null, "data-floor3d-demo-toggle": "true", clique: () => setDemoPhase((cur) => (cur === null ? 1 : null)) }),
          botaoDaCena(h, { icone: "numeros", nome: numeros ? "Esconder os números e ficar só com a fábrica" : "Mostrar os números da linha", ligado: numeros, "data-andar-numeros": String(numeros), clique: () => { const novo = !numeros; setNumeros(novo); try { localStorage.setItem(CHAVE_NUMEROS, novo ? "1" : "0"); } catch {} } }),
          h(BotaoDeTema, { naCena: true }),
          botaoDaCena(h, { icone: "enquadrar", nome: "Enquadrar a fábrica inteira", clique: () => stageRef.current?.fit(true) }),
          botaoDaCena(h, telaCheia(hostRef.current, isFullscreen, setIsFullscreen)))
      ),
      // Repete em palavras o que os cartões mostram, então some junto com eles.
      numeros && h(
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
