import type { Context } from "@buzz/author";
import type { FactoryWorkItem } from "../factory/factory-adapter";
import type { LiveAgentTurn } from "../factory/buzz-live-telemetry";
import type { LiveCrewAgent } from "../factory/FactoryBoardAndFloor";
import type { LiveRepoEntityDetail } from "./buzz-repos-live";

export interface CardStopTarget {
  pubkey: string;
  agentKey?: string;
  agentName: string;
  channelId: string;
  threadRootId: string | null;
  place?: string;
  source: "active_turn" | "card_thread_match" | "card_agent_fallback";
}

export interface CardStopAttemptOutcome {
  target: CardStopTarget;
  status: "stopped" | "no_active_turn" | "skipped" | "failed";
  detail?: string;
}

export interface CardRemoteStopResult {
  ok: boolean;
  targetsCount: number;
  stopped: CardStopAttemptOutcome[];
  noActiveTurn: CardStopAttemptOutcome[];
  skipped: CardStopAttemptOutcome[];
  failed: CardStopAttemptOutcome[];
  summary: string;
}

export interface ResolveCardStopTargetsInput {
  ctx?: Context | any;
  item: FactoryWorkItem;
  threadChannelId?: string | null;
  relaySession?: any;
  activeTurns?: LiveAgentTurn[];
  liveCrew?: LiveCrewAgent[];
  repoDetail?: LiveRepoEntityDetail | null;
}

const HEX_64_RE = /^[0-9a-f]{64}$/i;

function normalizePubkey(raw: unknown): string {
  const s = String(raw || "").trim().toLowerCase();
  return HEX_64_RE.test(s) ? s : "";
}

function extractAgentNamesFromText(text: string): string[] {
  const names = new Set<string>();
  const rx = /(?:Executor|Revisor)(?:\*\*)?\s*:\s*(?:\*\*)?\s*([^·\n|]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text)) !== null) {
    const clean = m[1].replace(/\*\*/g, "").replace(/`/g, "").trim();
    if (clean && !/^(a definir|pendente|tbd|nenhum|n\/a|-|—)$/i.test(clean)) {
      names.add(clean);
    }
  }
  return Array.from(names);
}

/**
 * Resolve root message IDs in the channel that reference this card (issue ID, PR ID, or workKey).
 */
export function resolveCardThreadRootIds(
  item: FactoryWorkItem,
  relaySession: any,
  threadChannelId?: string | null
): string[] {
  const roots = new Set<string>();
  const needles: string[] = [];
  const fullId = String(item.id || "").trim().toLowerCase();
  if (fullId) {
    needles.push(fullId);
    if (fullId.length >= 8) needles.push(fullId.slice(0, 8));
  }
  const prId = String(item.prId || "").trim().toLowerCase();
  if (prId) {
    needles.push(prId);
    if (prId.length >= 8) needles.push(prId.slice(0, 8));
  }
  const workKey = String(item.workKey || "").trim().toLowerCase();
  if (workKey && workKey.length >= 4 && !workKey.startsWith("pr:") && !workKey.startsWith("issue:")) {
    needles.push(workKey);
  }

  if (relaySession && threadChannelId) {
    try {
      const rows: any[] =
        (typeof relaySession.channels?.window === "function"
          ? relaySession.channels.window(threadChannelId)?.rows
          : null) ||
        (typeof relaySession.messages?.snapshot === "function"
          ? relaySession.messages.snapshot(threadChannelId)?.messages
          : null) ||
        (typeof relaySession.messages?.list === "function"
          ? relaySession.messages.list(threadChannelId)?.messages
          : null) ||
        (typeof relaySession.messages?.channel === "function"
          ? relaySession.messages.channel(threadChannelId)
          : null) ||
        [];
      const workKeyRe =
        workKey && workKey.length >= 3 && !workKey.startsWith("pr:") && !workKey.startsWith("issue:")
          ? new RegExp(`\\b${workKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")
          : null;
      for (const msg of rows) {
        if (!msg) continue;
        const mid = String(msg.id || "").trim().toLowerCase();
        const txt = String(msg.content || "").toLowerCase();
        const matched =
          needles.some((n) => (mid && mid === n) || (n.length >= 6 && txt.includes(n))) ||
          Boolean(workKeyRe && workKeyRe.test(txt));
        if (matched && HEX_64_RE.test(mid)) {
          const rootId = normalizePubkey(msg.threadRootId || msg.rootId) || mid;
          roots.add(rootId);
        }
      }
    } catch {}
  }

  return Array.from(roots);
}

/**
 * Resolves all deduplicated (pubkey, channelId, threadRootId) targets associated with a card.
 */
export function resolveCardStopTargets(input: ResolveCardStopTargetsInput): CardStopTarget[] {
  const { ctx, item, threadChannelId, relaySession, activeTurns = [], liveCrew = [], repoDetail } = input;
  const session = relaySession ?? (ctx as any)?.relay?.snapshot?.()?.session ?? null;

  const snapAgents: any[] = (() => {
    try {
      return (ctx as any)?.agents?.snapshot?.()?.agents || [];
    } catch {
      return [];
    }
  })();

  const agentMetaByPubkey = new Map<string, { key?: string; name: string; place?: string }>();
  const agentPubkeyByName = new Map<string, string>();
  for (const a of snapAgents) {
    const pk = normalizePubkey(a?.pubkey);
    const name = String(a?.name || a?.key || "").trim();
    if (pk) {
      agentMetaByPubkey.set(pk, { key: a?.key ? String(a.key) : undefined, name: name || `#${pk.slice(0, 8)}`, place: a?.place ? String(a.place) : undefined });
      if (name) agentPubkeyByName.set(name.toLowerCase(), pk);
    }
  }
  for (const c of liveCrew) {
    const pk = normalizePubkey(c?.pubkey);
    const name = String(c?.name || c?.key || "").trim();
    if (pk && !agentMetaByPubkey.has(pk)) {
      agentMetaByPubkey.set(pk, { key: c?.key, name: name || `#${pk.slice(0, 8)}` });
    }
    if (pk && name && !agentPubkeyByName.has(name.toLowerCase())) {
      agentPubkeyByName.set(name.toLowerCase(), pk);
    }
  }

  const cardAgentNames = new Set<string>([
    ...extractAgentNamesFromText(String(item.note || "")),
    ...extractAgentNamesFromText(String(repoDetail?.content || "")),
  ]);

  const cardAgentPubkeys = new Set<string>();
  for (const nm of cardAgentNames) {
    const low = nm.toLowerCase();
    const direct = agentPubkeyByName.get(low);
    if (direct) {
      cardAgentPubkeys.add(direct);
      continue;
    }
    for (const [kName, pk] of agentPubkeyByName.entries()) {
      if (kName.includes(low) || low.includes(kName)) {
        cardAgentPubkeys.add(pk);
      }
    }
  }

  const resolvedThreadRoots = resolveCardThreadRootIds(item, session, threadChannelId);
  const threadRootSet = new Set<string>(resolvedThreadRoots);
  const itemHex = normalizePubkey(item.id);
  const prHex = normalizePubkey(item.prId);
  if (itemHex) threadRootSet.add(itemHex);
  if (prHex) threadRootSet.add(prHex);

  const targets: CardStopTarget[] = [];
  const seen = new Set<string>();

  const pushTarget = (t: CardStopTarget) => {
    const pk = normalizePubkey(t.pubkey);
    if (!pk || !t.channelId) return;
    const rootNorm = t.threadRootId ? String(t.threadRootId).trim().toLowerCase() : null;
    const dedupKey = `${pk}:${t.channelId}:${rootNorm ?? ""}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    const meta = agentMetaByPubkey.get(pk);
    targets.push({
      pubkey: pk,
      agentKey: t.agentKey || meta?.key,
      agentName: t.agentName || meta?.name || `Agente #${pk.slice(0, 8)}`,
      channelId: t.channelId,
      threadRootId: rootNorm,
      place: t.place || meta?.place,
      source: t.source,
    });
  };

  // 1. Collect live turns from telemetry.activeTurns + raw relaySession.agentActivity.snapshot()
  const turnPool: Array<{ pubkey: string; agentName?: string; channelId: string; threadRootId: string | null; state: string }> = [];
  for (const t of activeTurns) {
    if (!t || t.state === "error") continue;
    turnPool.push({
      pubkey: String(t.agentPubkey || ""),
      agentName: t.agentName,
      channelId: String(t.channelId || ""),
      threadRootId: t.threadRootId ? String(t.threadRootId) : null,
      state: t.state,
    });
  }
  try {
    const actSnap = session?.agentActivity?.snapshot?.();
    if (actSnap) {
      for (const row of Array.isArray(actSnap.local) ? actSnap.local : []) {
        if (!row || row.dismissed || row.state === "error") continue;
        if (row.state !== "working" && row.state !== "waiting") continue;
        turnPool.push({
          pubkey: String(row.agent || ""),
          channelId: String(row.channelId || ""),
          threadRootId: row.threadRootId ? String(row.threadRootId) : null,
          state: String(row.state),
        });
      }
      for (const row of Array.isArray(actSnap.typing) ? actSnap.typing : []) {
        if (!row || !row.working) continue;
        turnPool.push({
          pubkey: String(row.agent || ""),
          channelId: String(row.channelId || ""),
          threadRootId: row.threadRootId ? String(row.threadRootId) : null,
          state: "typing",
        });
      }
      for (const row of Array.isArray(actSnap.turns) ? actSnap.turns : []) {
        if (!row || row.state !== "working") continue;
        const req0 = Array.isArray(row.requests) ? row.requests[0] : null;
        turnPool.push({
          pubkey: String(row.agent || ""),
          channelId: String(row.channelId || ""),
          threadRootId: req0?.threadRootId ? String(req0.threadRootId) : null,
          state: "working",
        });
      }
    }
  } catch {}

  for (const turn of turnPool) {
    const pk = normalizePubkey(turn.pubkey);
    if (!pk || !turn.channelId) continue;
    const rootLow = turn.threadRootId ? turn.threadRootId.trim().toLowerCase() : null;
    const matchesThread = Boolean(rootLow && threadRootSet.has(rootLow));
    const matchesChannelAgent = Boolean(
      threadChannelId &&
        turn.channelId === threadChannelId &&
        cardAgentPubkeys.has(pk)
    );
    if (matchesThread || matchesChannelAgent) {
      pushTarget({
        pubkey: pk,
        agentName: turn.agentName || agentMetaByPubkey.get(pk)?.name || `Agente #${pk.slice(0, 8)}`,
        channelId: turn.channelId,
        threadRootId: rootLow,
        source: "active_turn",
      });
    }
  }

  // 2. Fallback for known card agents (executor/reviewer) when remote agentActivity hasn't surfaced a turn yet
  if (threadChannelId && cardAgentPubkeys.size > 0) {
    const rootsForFallback: Array<string | null> =
      resolvedThreadRoots.length > 0 ? resolvedThreadRoots : [null];
    for (const pk of cardAgentPubkeys) {
      const alreadyHasAgent = targets.some((t) => t.pubkey === pk);
      if (alreadyHasAgent) continue;
      for (const rootId of rootsForFallback) {
        pushTarget({
          pubkey: pk,
          agentName: agentMetaByPubkey.get(pk)?.name || `Agente #${pk.slice(0, 8)}`,
          channelId: threadChannelId,
          threadRootId: rootId,
          source: rootId ? "card_thread_match" : "card_agent_fallback",
        });
      }
    }
  }

  return targets;
}

/**
 * Triggers Buzz 1.0.14 native/remote Stop (`ctx.agents.interrupt`) for all agents active on a card's threads.
 * Passes `relaySession.agentActivity` as the 3rd argument so Buzz handles remote `elsewhere` agents
 * via NIP-AO `cancel_thread_turn` signed strictly by Buzz with the owner's own key.
 */
export async function stopCardAgentsViaBuzz(
  ctx: Context | any,
  params: Omit<ResolveCardStopTargetsInput, "ctx">
): Promise<CardRemoteStopResult> {
  const agentsApi = (ctx as any)?.agents;
  const session = params.relaySession ?? (ctx as any)?.relay?.snapshot?.()?.session ?? null;
  const conversation = session?.agentActivity;

  if (typeof agentsApi?.interrupt !== "function") {
    return {
      ok: false,
      targetsCount: 0,
      stopped: [],
      noActiveTurn: [],
      skipped: [],
      failed: [],
      summary: "API ctx.agents.interrupt indisponível nesta versão do Buzz (requer Buzz >= 1.0.14).",
    };
  }

  const targets = resolveCardStopTargets({ ...params, ctx, relaySession: session });
  if (targets.length === 0) {
    return {
      ok: false,
      targetsCount: 0,
      stopped: [],
      noActiveTurn: [],
      skipped: [],
      failed: [],
      summary: `Nenhum agente ou thread ativa encontrada para #${String(params.item.id || "").slice(0, 8)}.`,
    };
  }

  const stopped: CardStopAttemptOutcome[] = [];
  const noActiveTurn: CardStopAttemptOutcome[] = [];
  const skipped: CardStopAttemptOutcome[] = [];
  const failed: CardStopAttemptOutcome[] = [];

  for (const target of targets) {
    if (typeof agentsApi.interruptible === "function") {
      try {
        const canInterrupt = agentsApi.interruptible(target.pubkey, conversation);
        if (canInterrupt === false) {
          skipped.push({
            target,
            status: "skipped",
            detail: "Agente sem suporte ou controle remoto indisponível no momento.",
          });
          continue;
        }
      } catch {
        // Proceed to interrupt() if interruptible() threw unexpectedly
      }
    }

    try {
      await agentsApi.interrupt(
        target.pubkey,
        {
          channelId: target.channelId,
          threadRootId: target.threadRootId,
        },
        conversation
      );
      stopped.push({
        target,
        status: "stopped",
        detail: target.threadRootId ? `thread ${target.threadRootId.slice(0, 8)}` : "canal",
      });
    } catch (err: any) {
      const msg = String(err?.message || err || "Erro desconhecido");
      if (/no[_\s-]*active[_\s-]*turn|nenhum turno ativo/i.test(msg)) {
        noActiveTurn.push({ target, status: "no_active_turn", detail: msg });
      } else {
        failed.push({ target, status: "failed", detail: msg });
      }
    }
  }

  const ok = stopped.length > 0 || (noActiveTurn.length > 0 && failed.length === 0);
  let summary = "";
  if (stopped.length > 0) {
    const names = Array.from(new Set(stopped.map((s) => s.target.agentName))).join(", ");
    summary = `Parada enviada via Buzz para ${stopped.length} turno(s) (${names}).`;
    if (noActiveTurn.length > 0) summary += ` ${noActiveTurn.length} já estava(m) sem turno ativo.`;
    if (failed.length > 0) summary += ` ${failed.length} falhou(aram): ${failed[0].detail}.`;
  } else if (noActiveTurn.length > 0 && failed.length === 0) {
    summary = "Nenhum turno ativo em execução para os agentes deste card no momento.";
  } else if (failed.length > 0) {
    summary = `Falha ao parar agente(s) deste card: ${failed[0].detail}`;
  } else {
    summary = "Nenhum agente elegível para Stop remoto no momento (verifique se está online no Buzz).";
  }

  return {
    ok,
    targetsCount: targets.length,
    stopped,
    noActiveTurn,
    skipped,
    failed,
    summary,
  };
}
