// FM8-VISAO-GERAL-VIVA: dados do Forgejo lidos na hora pelo comando `orgfy-forgejo` e ligados aos blocos da Visão geral.
// O que a esteira antiga deixou parado não entra: sem dado vivo, o bloco diz que não tem dado.
import type { FactoryStatusPayload, FactoryWorkItem } from "../factory/factory-adapter";
import type { BuzzLiveTelemetrySnapshot } from "../factory/buzz-live-telemetry";
import type { PlacarSnapshotV1 } from "../factory/FactoryLiquidPlacar";
import type { ForgejoCard, ForgejoSnapshot, RevisaoEmCurso } from "../services/kanban-forgejo";

export interface CheckVivo { nome: string; estado: string; texto: string; duracao_s: number | null; url: string; em: number | null }
/** `fase` só existe com o CI pendente: na fila do runner ou rodando. Sem ela, o Forgejo não informou. */
export interface CiVivo { estado: string; checks: CheckVivo[]; fase?: "fila" | "rodando" | null; desde?: number | null }
export interface PrVivo {
  repo: string; numero: number; titulo: string; ramo: string; sha: string; autor: string; url: string;
  criado: number | null; mesclado: number | null; mais?: number | null; menos?: number | null; arquivos?: number | null; rotulos: string[];
  ci?: CiVivo; conflito?: boolean; tentativas?: number;
  revisao?: { estado: string; vale: boolean; por: string; texto: string; em: number | null } | null;
}
export interface RodadaMain { sha: string; titulo: string; em: number | null; url: string; ci: CiVivo }
export interface RepoVivo { repo: string; main: { sha: string; ci: CiVivo; titulo?: string; url?: string; historico: RodadaMain[] }; abertos: PrVivo[]; mesclados: PrVivo[] }
export interface ServicoVivo { nome: string; faz: string; estado: "rodando" | "em_espera" | "falhou" | "ausente"; saida: string | null }
export interface RetroViva { arquivo: string; dia: string; achados: number | null }
export interface AcaoFalhou { acao: string; repo: string; numero: number; em: number; erro: string }
export interface ForgejoVivo { lido_em: number; erro_leitura?: string | null; coletando?: boolean; acao_falhou?: AcaoFalhou | null; despachante: boolean; servicos?: ServicoVivo[]; retros?: RetroViva[]; repos: RepoVivo[]; filaLease?: Record<string, string>; revisoesEmCurso?: RevisaoEmCurso[] }
export type AcaoForgejo = { acao: "liberar" | "guardar" | "refazer_ci"; repo: string; numero: number } | { acao: "corrigir"; repo: string; numero: number; agente: string };

export async function pedirAoForgejo(ctx: any, pedido: AcaoForgejo | { acao: "ler" } | { acao: "ficha"; repo: string; numero: number }): Promise<any> {
  if (typeof ctx?.host?.runCommand !== "function") throw new Error("Este app não permite falar com o Forgejo");
  const r = JSON.parse(await ctx.host.runCommand("orgfy-forgejo", JSON.stringify(pedido)));
  if (!r?.ok) throw new Error(r?.erro || "O Forgejo não respondeu");
  return r;
}

export function reposDaEmpresa(tenant: string): string[] {
  if (tenant === "orgfy") return ["orgfy/orgfy", "orgfy/orgfy-buzz-plugin"];
  if (tenant === "lumen-iptv") return ["orgfy/lumen-iptv"];
  if (tenant === "board") return ["orgfy/orgfy", "orgfy/orgfy-buzz-plugin", "orgfy/lumen-iptv"];
  return [];
}

/** Identificadores (pubkeys e nomes de autor) de agentes que têm um card aberto desta empresa:
 *  itens em andamento/backlog com repo dela, ou PR aberto dela. Chave em minúsculas. */
export function chavesComCardDaEmpresa(status: FactoryStatusPayload, tenant: string): Set<string> {
  const repos = new Set(reposDaEmpresa(tenant));
  const chaves = new Set<string>();
  const idDoCard = /^([\w.-]+)\/([\w.-]+)#\d+$/;
  for (const w of [...(status.inProgress || []), ...(status.backlog || [])]) {
    const m = idDoCard.exec(String(w.id || ""));
    if (m && repos.has(`${m[1]}/${m[2]}`)) for (const pk of (w.executorPubkeys || [])) chaves.add(String(pk).toLowerCase());
  }
  for (const pr of (status.pullRequests || []) as Array<{ repo?: string; autor?: string }>) {
    if (pr.repo && repos.has(pr.repo) && pr.autor) chaves.add(String(pr.autor).toLowerCase());
  }
  return chaves;
}

export const filtrarVivo = (v: ForgejoVivo | null, tenant: string): ForgejoVivo | null => (v ? { ...v, repos: v.repos.filter((r) => reposDaEmpresa(tenant).includes(r.repo)) } : null);

const falhou = (e?: string) => e === "failure" || e === "error";
export const nomeCurto = (repo: string) => repo.split("/").pop() || repo;
export function tituloLimpo(bruto: string): string {
  const t = String(bruto || "").trim();
  const r = t.replace(/^F[A-Z]?\d+[A-Z0-9-]*(?:\s+—\s+|:\s+)/, "").trim() || t;
  return r.charAt(0).toUpperCase() + r.slice(1);
}
export function duracao(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s) || s < 0) return "—";
  const t = Math.floor(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : m > 0 ? `${m}m ${String(t % 60).padStart(2, "0")}s` : `${t}s`;
}

export type EtapaPr = "fila" | "rodando" | "conserto" | "revisao" | "aprovado";
export const ciPendente = (ci: CiVivo | undefined): string => (ci?.fase === "fila" ? "na fila do CI" : ci?.fase === "rodando" ? "CI rodando" : "CI sem terminar");
/** Onde o PR aberto está agora. A linha de produção, a tabela e o Andar usam esta mesma regra. */
export function etapaDoPr(pr: PrVivo): EtapaPr {
  if (estadoPr(pr).corrigir) return "conserto";
  if (pr.ci?.estado === "pending") return pr.ci.fase === "rodando" ? "rodando" : "fila";
  return pr.revisao?.estado === "APPROVED" && pr.revisao.vale ? "aprovado" : "revisao";
}

export function estadoPr(pr: PrVivo): { rotulo: string; tom: "failed" | "waiting" | "running" | "done"; corrigir: boolean } {
  if (pr.conflito) return { rotulo: "conflito com a main", tom: "failed", corrigir: true };
  if (falhou(pr.ci?.estado)) return { rotulo: "CI vermelho", tom: "failed", corrigir: true };
  if (pr.revisao?.estado === "REQUEST_CHANGES" && pr.revisao.vale) return { rotulo: "mudança pedida", tom: "waiting", corrigir: true };
  if (pr.ci?.estado === "pending") return { rotulo: ciPendente(pr.ci), tom: pr.ci.fase === "rodando" ? "running" : "waiting", corrigir: false };
  if (pr.revisao?.estado === "APPROVED" && pr.revisao.vale) return { rotulo: "aprovado, vai entrar", tom: "done", corrigir: false };
  return { rotulo: pr.ci?.estado === "success" ? "espera revisor" : "sem CI", tom: "running", corrigir: false };
}

export interface Alerta { id: string; tom: "failed" | "waiting"; area: string; texto: string; desde: number | null; url?: string; pr?: PrVivo }

export function montarAlertas(v: ForgejoVivo | null, erro: string | null, cards: ForgejoCard[], telemetry: BuzzLiveTelemetrySnapshot | undefined, snap: PlacarSnapshotV1 | null, agoraMs: number): Alerta[] {
  const a: Alerta[] = [];
  if (erro) a.push({ id: "leitura", tom: "failed", area: "Forgejo", texto: v ? `${erro}. Os números abaixo são da última leitura` : `${erro}. Ainda não há leitura para mostrar`, desde: v?.lido_em ?? null });
  if (v?.acao_falhou) a.push({ id: "acao", tom: "failed", area: `#${v.acao_falhou.numero}`, texto: `O último pedido feito aqui falhou: ${v.acao_falhou.erro}`, desde: v.acao_falhou.em });
  for (const r of v?.repos || []) {
    if (falhou(r.main.ci.estado)) a.push({ id: `main-${r.repo}`, tom: "failed", area: "main", texto: `${nomeCurto(r.repo)}: a main está vermelha e nenhum PR entra`, desde: r.main.historico[0]?.em ?? null, url: r.main.ci.checks.find((c) => falhou(c.estado))?.url });
    for (const pr of r.abertos) {
      const e = estadoPr(pr);
      if (!e.corrigir) continue;
      const chave = `${r.repo}#${pr.numero}`;
      const agente = v?.filaLease?.[chave];
      if (agente) {
        // Ja tem agente encarregado na fila de lease: aparece como "em correção com NOME"
        // em vez de sumir silenciosamente dos pontos de atencao.
        a.push({ id: `pr-${r.repo}-${pr.numero}-correcao`, tom: "waiting", area: `PR #${pr.numero}`, texto: `${tituloLimpo(pr.titulo)}: em correção com ${agente}`, desde: pr.revisao?.em ?? pr.criado, url: pr.url });
        continue;
      }
      a.push({ id: `pr-${r.repo}-${pr.numero}`, tom: e.tom === "failed" ? "failed" : "waiting", area: `PR #${pr.numero}`, texto: `${tituloLimpo(pr.titulo)}: ${e.rotulo}`, desde: pr.revisao?.em ?? pr.criado, url: pr.url, pr });
    }
  }
  if (v && !v.despachante) a.push({ id: "despachante", tom: "failed", area: "despachante", texto: "O serviço que chama os agentes não respondeu. Card liberado não acorda ninguém", desde: null });
  for (const x of v?.servicos || []) if (x.estado === "falhou" || x.estado === "ausente") a.push({ id: `s-${x.nome}`, tom: "failed", area: "serviço", texto: `${x.nome} ${x.estado === "falhou" ? `terminou com erro ${x.saida}` : "não está instalado"}. ${x.faz}`, desde: null });
  for (const c of cards) if (c.etapa === "bloqueado") a.push({ id: c.id, tom: "waiting", area: "card", texto: `${tituloLimpo(c.titulo)}: ${c.motivo_bloqueio || "bloqueado"}`, desde: null, url: c.url || undefined });
  for (const t of telemetry?.activeTurns || []) {
    if (t.state === "error") a.push({ id: `e-${t.agentPubkey}`, tom: "failed", area: "agente", texto: `${t.agentName} parou com erro${t.error ? `: ${t.error}` : ""}`, desde: t.startedAt / 1000 });
    else if (t.startedAt > 0 && agoraMs - t.startedAt > 45 * 60_000) a.push({ id: `l-${t.agentPubkey}`, tom: "waiting", area: "agente", texto: `${t.agentName} está há muito tempo no mesmo turno. Pode ser repetição`, desde: t.startedAt / 1000 });
  }
  const ideias = cards.filter((c) => c.etapa === "triagem").length;
  if (v && ideias && !(telemetry?.activeTurns || []).length && !cards.some((c) => c.etapa === "despacho")) a.push({ id: "fila", tom: "waiting", area: "fila", texto: `Nenhum card pronto e ${ideias} em ideia. Os agentes ficam parados até alguém liberar`, desde: null });
  const fora = snap?.router?.open_circuits || [];
  if (snap?.router && !snap.router.ok) a.push({ id: "roteador", tom: "failed", area: "modelos", texto: "O roteador de modelos não respondeu", desde: null });
  else if (fora.length) a.push({ id: "modelos", tom: "waiting", area: "modelos", texto: `${fora.join(", ")} fora do ar. Os outros seguem atendendo`, desde: null });
  return a.sort((x, y) => Number(y.tom === "failed") - Number(x.tom === "failed"));
}

const cardDoPr = (pr: PrVivo, stage: FactoryWorkItem["stage"], step: string, note: string): FactoryWorkItem =>
  ({ id: `${nomeCurto(pr.repo)}#${pr.numero}`, title: tituloLimpo(pr.titulo), workKey: `pr:${pr.repo}#${pr.numero}`, stage, step, type: "feature", attempts: Math.max(1, pr.tentativas || 1), sessionId: null, activeSessionId: null, reason: null, note, updatedAt: (pr.mesclado || pr.revisao?.em || pr.criado || 0) * 1000 }) as unknown as FactoryWorkItem;

/** Troca no status os blocos que vinham da esteira antiga pelos do Forgejo. O resto passa intacto. */
export function aplicarForgejo(status: FactoryStatusPayload, v: ForgejoVivo | null, agoraMs: number, dePrimeiraPct: number | null = null): FactoryStatusPayload {
  const painelVelho = status.painel && agoraMs - (Date.parse(String((status.painel as any).gerado_em || "")) || 0) > 3600_000;
  // Card do Forgejo tem id dono/repo#n; id em hexadecimal é sobra da esteira antiga.
  const inProgress = status.inProgress.filter((w) => /^[\w.-]+\/[\w.-]+#\d+$/.test(String(w.id)));
  // O FPY antigo vinha da esteira parada e contradizia o Forgejo; sem boletim, o cartão fica sem número.
  const kpis = status.kpis ? { ...status.kpis, qualidade: { ...(status.kpis as any).qualidade, fpy_real_pct: dePrimeiraPct } } : status.kpis;
  const base = painelVelho ? { ...status, kpis, inProgress, painel: null, painelAusenteMotivo: "a esteira antiga parou de medir em 16/12; o Forgejo ainda não tem esse dado" } : { ...status, kpis, inProgress };
  if (!v || v.repos.length === 0) return { ...base, pullRequests: [], mergeChecks: [] };
  const abertos = v.repos.flatMap((r) => r.abertos);
  const mesclados = v.repos.flatMap((r) => r.mesclados).sort((a, b) => (b.mesclado || 0) - (a.mesclado || 0));
  const inicio = new Date(agoraMs).setHours(0, 0, 0, 0) / 1000;
  const hoje = mesclados.filter((p) => (p.mesclado || 0) >= inicio).length;
  const voltaram = abertos.filter((p) => p.revisao?.estado === "REQUEST_CHANGES" && (p.revisao.em || 0) >= inicio).length;
  const seguidas = Math.max(0, ...v.repos.map((r) => { const i = r.main.historico.findIndex((h) => !falhou(h.ci.estado)); return i < 0 ? r.main.historico.length : i; }));
  return {
    ...base,
    revisoesEmCurso: v.revisoesEmCurso ?? base.revisoesEmCurso,
    pullRequests: abertos,
    wip: { ...base.wip, openPrs: abertos.length },
    mergeChecks: abertos.map((pr) => ({
      itemId: `${nomeCurto(pr.repo)}#${pr.numero}`, prNumber: pr.numero, title: tituloLimpo(pr.titulo),
      reviewerProvider: pr.revisao?.por || "ainda sem revisão", reviewerNote: estadoPr(pr).rotulo,
      checks: [
        ...(pr.ci?.checks || []).map((c) => ({ label: `${c.nome.replace(/ \(.*\)$/, "")}${c.duracao_s != null ? ` ${duracao(c.duracao_s)}` : ""}`, state: c.estado === "success" ? "pass" : falhou(c.estado) ? "fail" : "pending" })),
        { label: "Revisão", state: !pr.revisao?.vale ? "pending" : pr.revisao.estado === "APPROVED" ? "pass" : "fail" },
        { label: "Sem conflito", state: pr.conflito ? "fail" : "pass" },
        ...(pr.mais != null ? [{ label: `+${pr.mais} −${pr.menos ?? 0}`, state: (pr.mais || 0) + (pr.menos || 0) > 800 ? "fail" : "pass" }] : []),
      ],
    })),
    recent: mesclados.slice(0, 12).map((pr) => cardDoPr(pr, "merged", "done", `Entrou na main de ${nomeCurto(pr.repo)}`)),
    mergesToday: hoje,
    stats: { ...base.stats, mergedToday: hoje, merged7d: mesclados.length, failedToday: voltaram },
    lastDigest: { date: new Date(agoraMs).toLocaleDateString("pt-BR"), mergesToday: hoje, merges7d: mesclados.length, failuresToday: voltaram } as any,
    limits: { ...base.limits, autoMerge: v.servicos?.length ? ["rodando", "em_espera"].includes(v.servicos.find((s) => s.nome === "xyz.orgfy.sincronizar-main")?.estado || "") : base.limits.autoMerge },
    consecutiveFailures: seguidas,
    coordenador: v.despachante ? "ativo" : "parado",
    launchAgent: "xyz.orgfy.despachante",
    lastTickAt: v.lido_em * 1000,
  };
}

/** Corrige no placar os números do Forgejo que o gerador calcula errado por empresa. */
export function placarComForgejo(snap: PlacarSnapshotV1 | null, v: ForgejoVivo | null, agoraMs: number): PlacarSnapshotV1 | null {
  if (!snap || !v) return snap;
  const categorias: any = { ...snap.categorias };
  for (const [id, tenant] of [["holding", "board"], ["orgfy", "orgfy"], ["lumen", "lumen-iptv"]] as const) {
    const cat = categorias[id];
    const repos = filtrarVivo(v, tenant)?.repos || [];
    if (!cat || !repos.length) continue;
    const abertos = repos.flatMap((r) => r.abertos), feitos = repos.flatMap((r) => r.mesclados);
    const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(agoraMs); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6 + i); const fim = new Date(d); fim.setDate(fim.getDate() + 1); return { dia: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`, qtd: feitos.filter((p) => (p.mesclado || 0) * 1000 >= d.getTime() && (p.mesclado || 0) * 1000 < fim.getTime()).length }; });
    const conta = (f: (p: PrVivo) => boolean) => abertos.filter(f).length;
    const aprovado = conta((p) => estadoPr(p).rotulo.startsWith("aprovado")), vermelho = conta((p) => falhou(p.ci?.estado)), conflito = conta((p) => Boolean(p.conflito)), rodando = conta((p) => p.ci?.estado === "pending"), semCi = conta((p) => p.ci?.estado === "sem_ci");
    const verde = Math.max(0, conta((p) => p.ci?.estado === "success" && !p.conflito) - aprovado);
    const tempos = feitos.filter((p) => p.mesclado && p.criado).map((p) => p.mesclado! - p.criado!).sort((a, b) => a - b);
    categorias[id] = { ...cat, forgejo: { ...cat.forgejo,
      main: { sha: repos[0].main.sha, msg: repos[0].main.titulo || "", ci: repos[0].main.ci.estado, url: repos[0].main.url || "" },
      merges_7d: feitos.length, abertos_count: abertos.length, daily_merges: dias, lead_p50_s: tempos.length ? tempos[Math.floor(tempos.length / 2)] : null,
      ci_open_ok: conta((p) => p.ci?.estado === "success"), ci_open_total: abertos.length - rodando - semCi,
      open_counts: { aprovado, ci_verde: verde, conflito, ci_vermelho: vermelho, rodando, sem_ci: semCi },
      donut_counts: { mesclados: feitos.length, aprovados: aprovado, ci_verde: verde, ci_vermelho: vermelho, pendente: rodando + semCi },
    } };
  }
  return { ...snap, categorias };
}

/** Um em cada dez PRs, sempre os mesmos, mais os grandes: o que vale conferir à mão. Ninguém registra a conferência ainda. */
export function sorteados(v: ForgejoVivo | null): PrVivo[] {
  return (v?.repos || []).flatMap((r) => r.mesclados).filter((p) => p.numero % 10 === 0 || (p.mais || 0) + (p.menos || 0) > 800).sort((a, b) => (b.mesclado || 0) - (a.mesclado || 0));
}

export interface Etapa { id: string; nome: string; total: number; nota?: string; cards: Array<{ id: string; repo: string; numero: number; titulo: string; url?: string | null; prioridade?: string | null }> }
export function linhaDeProducao(v: ForgejoVivo | null, kanban: ForgejoSnapshot | null | undefined, tenant: string, trabalhando: number, agoraMs: number): Etapa[] {
  const repos = reposDaEmpresa(tenant);
  const ficha = (c: ForgejoCard) => { const [repo, n] = c.id.split("#"); return { id: c.id, repo, numero: Number(n), titulo: tituloLimpo(c.titulo), url: c.url, prioridade: c.prioridade }; };
  const na = (e: string) => (kanban?.cards || []).filter((c) => c.etapa === e && repos.includes(c.id.split("#")[0])).map(ficha).sort((a, b) => String(a.prioridade || "p9").localeCompare(String(b.prioridade || "p9")));
  const doPr = (p: PrVivo) => ({ id: `${p.repo}#${p.numero}`, repo: p.repo, numero: p.numero, titulo: tituloLimpo(p.titulo), url: p.url });
  const abertos = (v?.repos || []).flatMap((r) => r.abertos);
  const inicio = new Date(agoraMs).setHours(0, 0, 0, 0) / 1000;
  const hoje = (v?.repos || []).flatMap((r) => r.mesclados).filter((p) => (p.mesclado || 0) >= inicio).sort((a, b) => b.mesclado! - a.mesclado!);
  const em = (x: EtapaPr) => abertos.filter((p) => etapaDoPr(p) === x).map(doPr);
  const motivos = new Map<string, number>();
  for (const p of abertos) if (etapaDoPr(p) === "conserto") motivos.set(estadoPr(p).rotulo, (motivos.get(estadoPr(p).rotulo) || 0) + 1);
  const nota = [...motivos].map(([m, n]) => `${n} com ${m}`).join(", ");
  const e = (id: string, nome: string, cards: Etapa["cards"], total = cards.length): Etapa => ({ id, nome, cards, total });
  const semFase = abertos.filter((p) => etapaDoPr(p) === "fila" && p.ci?.fase !== "fila").length;
  return [e("ideia", "Ideia", na("triagem")), e("pronto", "Pronto", na("despacho")), e("agente", "Com agente", [], trabalhando), { ...e("fila", "Na fila do CI", em("fila")), nota: semFase ? `${semFase} pode já estar rodando` : "" }, e("ci", "CI rodando", em("rodando")), { ...e("conserto", "No conserto", em("conserto")), nota }, e("revisao", "Em revisão", em("revisao")), e("aprovado", "Aprovado", em("aprovado")), e("main", "Na main hoje", hoje.map(doPr))];
}

export interface Evento { id: string; em: number; tom: string; texto: string; quem: string; url: string }
export function atividade(v: ForgejoVivo | null): Evento[] {
  const e: Evento[] = [];
  for (const r of v?.repos || []) {
    for (const p of r.mesclados) if (p.mesclado) e.push({ id: `m${p.repo}${p.numero}`, em: p.mesclado, tom: "done", texto: `#${p.numero} entrou na main: ${tituloLimpo(p.titulo)}`, quem: nomeCurto(r.repo), url: p.url });
    for (const p of r.abertos) {
      if (p.criado) e.push({ id: `a${p.repo}${p.numero}`, em: p.criado, tom: "running", texto: `#${p.numero} aberto: ${tituloLimpo(p.titulo)}`, quem: nomeCurto(r.repo), url: p.url });
      if (p.revisao?.em) e.push({ id: `r${p.repo}${p.numero}`, em: p.revisao.em, tom: p.revisao.estado === "APPROVED" ? "done" : "waiting", texto: `#${p.numero} ${p.revisao.estado === "APPROVED" ? "aprovado" : "voltou com mudança pedida"}`, quem: p.revisao.por, url: p.url });
    }
    for (const h of r.main.historico) for (const c of h.ci.checks) if (c.em && falhou(c.estado)) e.push({ id: `c${h.sha}${c.nome}`, em: c.em, tom: "failed", texto: `CI da main falhou em ${h.sha}: ${c.nome}`, quem: nomeCurto(r.repo), url: c.url });
  }
  return e.sort((a, b) => b.em - a.em);
}

/** Merges por dia e hora local dos últimos 7 dias: [dia][hora]. */
export function mapaDeRitmo(v: ForgejoVivo | null, agoraMs: number): Array<{ dia: string; horas: number[]; total: number }> {
  const feitos = (v?.repos || []).flatMap((r) => r.mesclados).map((p) => new Date((p.mesclado || 0) * 1000));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(agoraMs); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 6 + i);
    const horas = Array<number>(24).fill(0);
    for (const f of feitos) if (f.toDateString() === d.toDateString()) horas[f.getHours()]++;
    return { dia: `${["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][d.getDay()]} ${String(d.getDate()).padStart(2, "0")}`, horas, total: horas.reduce((a, b) => a + b, 0) };
  });
}
