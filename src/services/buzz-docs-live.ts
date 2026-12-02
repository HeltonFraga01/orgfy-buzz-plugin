// ─────────────────────────────────────────────────────────────────────────────
// BUZZ DOCS & BUNDLED PLUGINS LIVE BRIDGE (SPEC-0027 FR-003)
// Integração nativa com `buzz.docs` (Kind 45010 buzz.doc + Kind 39000 metadata)
// e navegação para plugins embutidos do Buzz Desktop (buzz.docs, buzz.workflows,
// buzz.reminders, buzz.repos, buzz.bestie) via APIs públicas (L-112).
// ─────────────────────────────────────────────────────────────────────────────

import type { Context } from "@buzz/author";

export const BUZZ_DOC_KIND = 45010;
export const BUZZ_DOC_TYPE = "buzz.doc";
export const BUZZ_DOC_LABEL = "buzz.docs";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BuzzDocSummary {
  id: string;
  channel: string;
  revision: string;
  title: string;
  excerpt: string;
  updatedAt: number;
  authorPubkey: string;
  deleted: boolean;
}

export interface BuzzDocsCatalogSnapshot {
  available: boolean;
  docs: BuzzDocSummary[];
  error?: string;
}

function getTag(tags: readonly (readonly string[])[] | undefined, name: string): string | undefined {
  if (!Array.isArray(tags)) return undefined;
  const matched = tags.filter((t) => Array.isArray(t) && t[0] === name && t.length >= 2);
  return matched.length === 1 ? String(matched[0][1]) : undefined;
}

export function parseBuzzDocEvent(event: any): BuzzDocSummary | null {
  if (!event || event.kind !== BUZZ_DOC_KIND) return null;
  const tags = event.tags;
  if (getTag(tags, "ar") !== "1" || getTag(tags, "type") !== BUZZ_DOC_TYPE) return null;
  const id = getTag(tags, "d");
  const channel = getTag(tags, "h");
  const op = getTag(tags, "op");
  if (!id || !UUID_RE.test(id) || !channel || !UUID_RE.test(channel)) return null;
  if (!op || !["create", "update", "move", "delete", "restore"].includes(op)) return null;
  const deleted = op === "delete";
  const title = deleted ? "Documento removido" : String(getTag(tags, "title") || "").trim();
  if (!deleted && !title) return null;
  const rawMd = String(event.content || "").trim();
  const excerpt = rawMd
    .replace(/^#+\s*/gm, "")
    .replace(/[*_`>#-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
  return {
    id,
    channel,
    revision: String(event.id || ""),
    title,
    excerpt,
    updatedAt: Number(event.created_at || 0) * 1000,
    authorPubkey: String(event.pubkey || ""),
    deleted,
  };
}

export function extractDocAddressesFromMetadata(
  metadataEvents: readonly any[]
): Array<{ id: string; channel: string }> {
  const out: Array<{ id: string; channel: string }> = [];
  const seen = new Set<string>();
  for (const ev of metadataEvents || []) {
    if (!ev || ev.kind !== 39000 || !Array.isArray(ev.tags)) continue;
    const channel = getTag(ev.tags, "d");
    if (!channel || !UUID_RE.test(channel)) continue;
    const labels = ev.tags.filter((t: any) => Array.isArray(t) && t[0] === "t").map((t: any) => String(t[1] || ""));
    if (!labels.includes(BUZZ_DOC_LABEL)) continue;
    const idLabel = labels.find((l: string) => l.startsWith(`${BUZZ_DOC_LABEL}.`));
    const id = idLabel ? idLabel.slice(BUZZ_DOC_LABEL.length + 1) : "";
    if (!id || !UUID_RE.test(id)) continue;
    const key = `${channel}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id, channel });
  }
  return out;
}

/**
 * Lista os Buzz Docs ativos no relay da comunidade conectada usando o mesmo protocolo
 * oficial de `buzz-app/src/bundled/docs/workspace.ts` (Kind 39000 + Kind 45010).
 */
export async function listBuzzDocs(ctx: Context | any, limit = 50): Promise<BuzzDocsCatalogSnapshot> {
  try {
    const relaySnap = typeof ctx?.relay?.snapshot === "function" ? ctx.relay.snapshot() : null;
    const session = relaySnap?.session;
    if (!session || typeof session.snapshotRead !== "function") {
      return { available: false, docs: [], error: "Sessão do relay indisponível." };
    }
    const relayAuthor = String(session.relayAuthor || "").trim();
    if (!relayAuthor) {
      return { available: false, docs: [], error: "relayAuthor indisponível." };
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 12_000);
    try {
      const metadata = await session.snapshotRead(
        [
          {
            kinds: [39000],
            authors: [relayAuthor],
            "#t": ["system"],
            limit: Math.min(100, Math.max(10, limit)),
          },
        ],
        { signal: ac.signal }
      );
      const addresses = extractDocAddressesFromMetadata(metadata || []);
      if (addresses.length === 0) {
        return { available: true, docs: [] };
      }
      const events = await session.snapshotRead(
        [
          {
            kinds: [BUZZ_DOC_KIND],
            "#h": addresses.map((a) => a.channel),
            "#d": addresses.map((a) => a.id),
            limit: Math.min(100, addresses.length),
            consistency: "strong",
          },
        ],
        { signal: ac.signal }
      );
      const byKey = new Map<string, BuzzDocSummary>();
      for (const ev of events || []) {
        const parsed = parseBuzzDocEvent(ev);
        if (!parsed || parsed.deleted) continue;
        const key = `${parsed.channel}:${parsed.id}`;
        const prev = byKey.get(key);
        if (!prev || parsed.updatedAt >= prev.updatedAt) {
          byKey.set(key, parsed);
        }
      }
      const docs = Array.from(byKey.values()).sort((a, b) => b.updatedAt - a.updatedAt);
      return { available: true, docs };
    } finally {
      clearTimeout(timer);
    }
  } catch (err: any) {
    return {
      available: false,
      docs: [],
      error: err?.message ? String(err.message) : "Erro ao consultar Buzz Docs",
    };
  }
}

function resolveRelayScope(ctx: Context | any): string | undefined {
  try {
    const snap = typeof ctx?.relay?.snapshot === "function" ? ctx.relay.snapshot() : null;
    return typeof snap?.scope === "string" && snap.scope ? snap.scope : undefined;
  } catch {
    return undefined;
  }
}

export async function openBuzzDoc(
  ctx: Context | any,
  doc: { id: string; channel: string }
): Promise<boolean> {
  if (!ctx?.navigation?.open) return false;
  const scope = resolveRelayScope(ctx);
  try {
    const res = await ctx.navigation.open({
      version: 1,
      kind: "page",
      pluginId: "buzz.docs",
      pageId: "docs",
      ...(scope ? { scope } : {}),
      route: {
        version: 1,
        params: {
          view: "doc",
          id: doc.id,
          channel: doc.channel,
        },
      },
    });
    return !res || res.status === "opened";
  } catch {
    return false;
  }
}

export async function openBuzzDocsBrowser(ctx: Context | any): Promise<boolean> {
  if (!ctx?.navigation?.open) return false;
  const scope = resolveRelayScope(ctx);
  try {
    const res = await ctx.navigation.open({
      version: 1,
      kind: "page",
      pluginId: "buzz.docs",
      pageId: "docs",
      ...(scope ? { scope } : {}),
      route: { version: 1, params: { view: "browse" } },
    });
    return !res || res.status === "opened";
  } catch {
    return false;
  }
}

export async function openNewBuzzDoc(ctx: Context | any): Promise<boolean> {
  if (!ctx?.navigation?.open) return false;
  const scope = resolveRelayScope(ctx);
  const draftId =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
        });
  try {
    const res = await ctx.navigation.open({
      version: 1,
      kind: "page",
      pluginId: "buzz.docs",
      pageId: "docs",
      ...(scope ? { scope } : {}),
      route: { version: 1, params: { view: "new", draft: draftId } },
    });
    return !res || res.status === "opened";
  } catch {
    return false;
  }
}

export async function openBuzzBundledPage(
  ctx: Context | any,
  pluginId: "buzz.docs" | "buzz.workflows" | "buzz.reminders" | "buzz.repos" | "buzz.bestie" | "buzz.inbox",
  pageId: "docs" | "workflows" | "reminders" | "repos" | "bestie" | "inbox"
): Promise<boolean> {
  if (!ctx?.navigation?.open) return false;
  const scope = resolveRelayScope(ctx);
  try {
    const res = await ctx.navigation.open({
      version: 1,
      kind: "page",
      pluginId,
      pageId,
      ...(scope ? { scope } : {}),
    });
    return !res || res.status === "opened";
  } catch {
    return false;
  }
}
