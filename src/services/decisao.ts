import { getOrgfyCrdtStore } from "./orgfy-crdt-store";

export interface OpcaoDecisao { id: string; label: string; prominent?: boolean }
export interface DecisaoFundador {
  id: string;
  titulo: string;
  descricao?: string;
  destino: "Fundador" | `PO:${string}`;
  categoria?: "dinheiro" | "senha" | "plano" | "prazo_vencido" | "outra";
  opcoes?: readonly OpcaoDecisao[];
}
export interface ItemBadgeDecisao {
  id: string;
  destino: "Fundador" | `PO:${string}`;
  status: "pendente" | "respondida" | "dispensada" | "expirada";
}
export interface ResultadoDecisaoNoApp {
  modo: "notice" | "lista" | "ignorado";
  gravado: boolean;
  acaoId?: string;
  duplicada?: boolean;
  exigeConfirmacao?: boolean;
}
export type GravadorResposta = (id: string, resp: { acaoId: string }) => Promise<{ ok: boolean; id?: string }>;

const MAX_ACOES = 3;
const CONFIRMACAO_CAT = new Set(["dinheiro", "senha"]);
const CONFIRMACAO_RE = /\bdinheiro\b|\bfatura\b|\bsaldo\b|\bsenha\b|\bpagamento\b|\bcredencial\b/i;
const gravadas = new Set<string>();

const precisaConfirmar = (d: DecisaoFundador): boolean =>
  (!!d.categoria && CONFIRMACAO_CAT.has(d.categoria)) ||
  CONFIRMACAO_RE.test(`${d.titulo} ${d.descricao ?? ""}`);

const obterNotices = (ctx: any): { show: (c: any, o?: any) => Promise<string | undefined> } | undefined => {
  try {
    const s = ctx?.reflect?.get?.("notices");
    return typeof s?.show === "function" ? s : undefined;
  } catch {
    return undefined;
  }
};

const montarAcoes = (d: DecisaoFundador, confirmar: boolean): OpcaoDecisao[] =>
  confirmar
    ? [{ id: "abrir_card", label: "Confirmar no card", prominent: true }]
    : (d.opcoes ?? []).slice(0, MAX_ACOES).map(({ id, label, prominent }) => (
        prominent ? { id, label, prominent: true } : { id, label }
      ));

export async function registrarDecisaoNoApp(
  ctx: any,
  d: DecisaoFundador,
  gravar: GravadorResposta,
  opts?: { signal?: AbortSignal }
): Promise<ResultadoDecisaoNoApp> {
  if (d.destino !== "Fundador") return { modo: "ignorado", gravado: false };
  const notices = obterNotices(ctx);
  if (!notices) return { modo: "lista", gravado: false };

  const exigeConfirmacao = precisaConfirmar(d);
  let acaoId: string | undefined;
  try {
    acaoId = await notices.show(
      {
        title: d.titulo,
        ...(d.descricao ? { description: d.descricao } : {}),
        actions: montarAcoes(d, exigeConfirmacao),
      },
      opts?.signal ? { signal: opts.signal } : undefined
    );
  } catch {
    return { modo: "lista", gravado: false };
  }

  if (exigeConfirmacao) return { modo: "notice", gravado: false, acaoId, exigeConfirmacao: true };
  if (!acaoId) return { modo: "notice", gravado: false };
  if (gravadas.has(d.id)) return { modo: "notice", gravado: false, acaoId, duplicada: true };

  const gravado = Boolean((await gravar(d.id, { acaoId }))?.ok);
  if (gravado) gravadas.add(d.id);
  return { modo: "notice", gravado, acaoId };
}

export const contarDecisoesFundador = (itens: readonly ItemBadgeDecisao[]): number =>
  itens.filter((i) => i.destino === "Fundador" && i.status === "pendente").length;

export function registrarBadgeDecisoes(
  ctx: any,
  fonte: { listar: () => readonly ItemBadgeDecisao[]; subscribe: (fn: () => void) => () => void; order?: number }
): () => void {
  const fn = ctx?.notifications?.dockBadge;
  if (typeof fn !== "function") return () => {};
  try {
    return fn.call(ctx.notifications, {
      id: "orgfy.decisoes.fundador",
      order: fonte.order ?? 100,
      count: () => contarDecisoesFundador(fonte.listar()),
      subscribe: fonte.subscribe,
    });
  } catch {
    return () => {};
  }
}

export function iniciarBadgeDecisoes(ctx: any): () => void {
  let itens: ItemBadgeDecisao[] = [];
  const ouvintes = new Set<() => void>();
  let pararBadge = () => {};
  let pararStore = () => {};
  try {
    const store = getOrgfyCrdtStore(ctx);
    const atualizar = () => {
      store.listQuestionCards().then((cards) => {
        itens = cards.map((c) => ({
          id: c.id,
          destino: "Fundador" as const,
          status: c.status === "pending" ? "pendente" : "respondida",
        }));
        for (const fn of ouvintes) fn();
      }).catch(() => {});
    };
    pararBadge = registrarBadgeDecisoes(ctx, {
      listar: () => itens,
      subscribe: (fn) => (ouvintes.add(fn), () => { ouvintes.delete(fn); }),
    });
    pararStore = store.subscribe(atualizar);
    atualizar();
  } catch {}
  return () => {
    try { pararBadge(); } catch {}
    try { pararStore(); } catch {}
  };
}
