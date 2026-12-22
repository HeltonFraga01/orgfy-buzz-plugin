// Adaptado de CodeDen (MIT) commit b0b2a5a: apps/web/src/components/factory-view/scene/scene-model.ts
import { type FactoryStatus, type WorkType } from "../contracts-shim";
import type { ViewCard } from "../contracts-shim";
import { type AgentInputs, type SceneAgent, sceneAgents } from "./agents";
import { type Esteira, quantas } from "./esteira";
import { assignSeats, type Seating } from "./seating";
import { type StationId, type StationTable, stationOf } from "./stations";

/**
 * The Factory view's pipeline as a factory floor (#209, #264, #420), used by
 * Floor mode. This module maps the live state to what the scene shows: the agents and their
 * seats, the ticket pile at intake, the repair bay, the shipped counter and the wall's gauge and
 * CI lamp. Pure, so the mapping is unit-tested; the scene only paints it.
 */

/** Tickets drawn on the intake pallet; the rest show as "+N". */
export const TICKET_CAP = 8;

export interface SceneTicket {
  card: ViewCard;
  slot: number;
  /** Plain paper before the item is sorted; tinted by type once it is. */
  tint: "paper" | WorkType;
}

export interface TicketPile {
  items: SceneTicket[];
  more: number;
  ids: string[];
}

export interface Scene {
  /** Kill switch on or loop stopped: the lights dim and everyone sits down. */
  stopped: boolean;
  /**
   * Finishing current work, then stopping (`FactoryStatus.drain`): the items still in flight, and
   * a "CLOSED" sign on the IN door; null when not draining.
   */
  draining: number | null;
  agents: SceneAgent[];
  seating: Seating;
  tickets: TicketPile;
  esteira: Esteira;
  /** Items merged today: off the floor, only counted. */
  merged: string[];
  /** The counter by the shipping door: merges today, as the figures count them. */
  shipped: number;
  /**
   * The status board over the dock, beside `shipped`: agents working and items waiting on a
   * person, the same figures the stats strip and the header use.
   */
  board: { working: number; waiting: number };
  /** Spend against the daily budget, 0..1; null when no budget is set. */
  gauge: number | null;
  /** Dark factory only; `filing` while the scout files its round's issues (capsules drop). */
  scout: { round: number; active: boolean; filing: boolean } | null;
}

/** Spend today against the daily budget, as the figures measure it (USD first, else tokens). */
export function budgetGauge(f: FactoryStatus): number | null {
  const { usd, tokens } = f.limits.dailyBudget;
  const fraction = usd ? f.spendToday.usd / usd : tokens ? f.spendToday.tokens / tokens : null;
  return fraction === null ? null : Math.min(1, Math.max(0, fraction));
}

function ticketsOf(cards: readonly ViewCard[]): TicketPile {
  return {
    items: cards.slice(0, TICKET_CAP).map((card, slot) => ({
      card,
      slot,
      tint: card.place === "type" && card.item.type ? card.item.type : "paper",
    })),
    more: Math.max(0, cards.length - TICKET_CAP),
    ids: cards.map((c) => c.item.id),
  };
}

/** How many agents each station has to seat. */
export type StationDemand = Record<StationId, number>;

/**
 * The floor plan for a scene, given how many agents each station has to seat: a fixed plan is
 * fixed (`() => STATIONS`), Floor mode's layout grows until everyone has a seat.
 */
export type FloorPlan = (demand: StationDemand) => StationTable;

/** How many agents want each station. */
export function stationDemand(requests: readonly { station: StationId }[]): StationDemand {
  const out: StationDemand = {
    bench: 0,
    review: 0,
    merge: 0,
    ship: 0,
    pm: 0,
    scout: 0,
    area: 0,
  };
  for (const r of requests) out[r.station] += 1;
  return out;
}

/**
 * The scene for the current state. Seats follow `prev`, the seating of the scene before, so an
 * agent that stays at its station keeps its seat; the same data gives the same scene.
 */
export function sceneOf(inputs: AgentInputs, prev: Seating | null, plan: FloorPlan): Scene {
  const { f, pipeline } = inputs;
  const agents = sceneAgents(inputs);
  const requests = agents.map((a) => ({ key: a.key, station: stationOf(a) }));
  const seating = assignSeats(prev, requests, plan(stationDemand(requests)));
  const { esteira } = inputs, stopped = esteira.parada;
  return {
    stopped,
    draining: f.drain && !stopped ? f.drain.inFlight : null,
    agents,
    seating,
    tickets: ticketsOf(pipeline.stages.intake),
    esteira,
    merged: pipeline.stages.merged.filter((c) => c.item.stage === "merged").map((c) => c.item.id),
    shipped: esteira.naMainHoje,
    board: { working: f.activeSessions, waiting: esteira.esperandoVoce },
    gauge: budgetGauge(f),
    scout:
      f.mode === "dark_factory" && f.scout
        ? {
            round: f.scout.rounds,
            active: f.scout.phase !== "idle",
            filing: f.scout.phase === "filing",
          }
        : null,
  };
}

/** A cena em palavras, com os mesmos números das placas. */
export function sceneSummary(scene: Scene): string {
  const e = scene.esteira, partes: string[] = [];
  const add = (n: number, um: string, varios = um) => { if (n > 0) partes.push(`${n} ${n === 1 ? um : varios}`); };
  add(e.ideias, "em ideia");
  add(quantas(e, "pronto"), "pronto", "prontos");
  add(scene.board.working, "com agente");
  add(quantas(e, "fila"), "na fila do CI");
  add(quantas(e, "rodando"), "com CI rodando");
  add(quantas(e, "conserto"), "no conserto");
  add(quantas(e, "revisao"), "em revisão");
  add(quantas(e, "aprovado"), "aprovado", "aprovados");
  add(e.naMainHoje, "na main hoje");
  add(e.esperandoVoce, "esperando você");
  return `${partes.length ? partes.join(", ") : "Nada na linha agora"}.${e.main === "vermelha" ? " A main está vermelha e nada entra." : ""}${e.parada ? " O despachante parou e nenhum agente é chamado." : ""}`;
}
