// FM8: números do Forgejo para todas as abas, no lugar dos que a esteira antiga deixou parados.
import type { FactoryStatusPayload, FactoryWorkItem } from "../factory/factory-adapter";
import type { ForgejoCard } from "../services/kanban-forgejo";
import type { Caixa, CorCaixa, Esteira } from "../factory/codeden-floor/scene/esteira";
import { FAIXAS_CI, faixaDoCi, noCiAgora } from "../factory/codeden-floor/scene/esteira";
import { tipoDoCard } from "../factory/codeden-floor/scene/tipos";
import { ciPendente, duracao, estadoPr, etapaDoPr, filtrarVivo, nomeCurto, tituloLimpo, type ForgejoVivo, type PrVivo } from "./forgejo-vivo";

export type RaiaQuadro = "intake" | "classify" | "building" | "reviewing" | "merge" | "merged";
export interface CheckReal { name: string; state: "passed" | "failed" | "running" | "pending"; detail?: string }

const ID_FORGEJO = /^(?:[\w.-]+\/)?[\w.-]+#(\d+)$/;
export const ehDoForgejo = (id: unknown): boolean => ID_FORGEJO.test(String(id || ""));
/** `orgfy/orgfy#481` vira `#481`; id hexadecimal antigo fica com 8 letras. */
export const idCurto = (id: unknown): string => { const m = ID_FORGEJO.exec(String(id || "")); return `#${m ? m[1] : String(id || "").slice(0, 8)}`; };

const RAIA_DO_CARD: Record<string, RaiaQuadro> = { triagem: "intake", entrada: "intake", despacho: "classify", executando: "building", devolvido: "building", bloqueado: "building" };

/** Card e PR do mesmo trabalho: ramo `ponte/<dono>-<repo>-N`. */
export const prDoCard = (v: ForgejoVivo | null, id: string): PrVivo | null => {
  const [repo, n] = String(id).split("#");
  const prs = (v?.repos || []).filter((r) => r.repo === repo || nomeCurto(r.repo) === repo).flatMap((r) => [...r.abertos, ...r.mesclados]);
  const ramo = new RegExp(`(?:^|[/-])${nomeCurto(repo)}-${n}(?:-|$)`, "i");
  return prs.find((p) => ramo.test(p.ramo)) || null;
};

export function quadroVivo(v: ForgejoVivo, cards: ForgejoCard[], itens: FactoryWorkItem[]): Record<RaiaQuadro, FactoryWorkItem[]> {
  const q: Record<RaiaQuadro, FactoryWorkItem[]> = { intake: [], classify: [], building: [], reviewing: [], merge: [], merged: [] };
  const porId = new Map(itens.map((i) => [String(i.id), i]));
  const repos = new Set(v.repos.map((r) => r.repo));
  for (const c of cards) {
    const raia = RAIA_DO_CARD[String(c.etapa || "")];
    const item = porId.get(String(c.id));
    if (!raia || !item || !repos.has(String(c.id).split("#")[0]) || v.repos.some((r) => r.abertos.some((p) => p === prDoCard(v, c.id)))) continue;
    const nota = c.etapa === "bloqueado" ? `Bloqueado: ${c.motivo_bloqueio || "sem motivo registrado"}` : raia === "intake" ? "Ideia, ainda não liberada" : raia === "classify" ? "Pronto, espera agente livre" : c.executor || "Com agente";
    q[raia].push({ ...item, note: nota, stage: raia === "building" ? (c.etapa === "bloqueado" ? "escalated" : "building") : item.stage });
  }
  const dePr = (p: PrVivo, stage: FactoryWorkItem["stage"], step: string, nota: string) => ({ id: `${p.repo}#${p.numero}`, title: tituloLimpo(p.titulo), workKey: `pr:${p.repo}#${p.numero}`, stage, step, type: null, attempts: Math.max(1, p.tentativas || 1), sessionId: null, activeSessionId: null, reason: null, note: nota, updatedAt: (p.mesclado || p.criado || 0) * 1000 }) as unknown as FactoryWorkItem;
  for (const p of v.repos.flatMap((r) => r.abertos)) {
    const e = estadoPr(p);
    q[e.tom === "done" ? "merge" : "reviewing"].push(dePr(p, e.tom === "failed" ? "failed" : "verifying", "review", `PR · ${e.rotulo}`));
  }
  q.merged = v.repos.flatMap((r) => r.mesclados).sort((a, b) => (b.mesclado || 0) - (a.mesclado || 0)).slice(0, 20).map((p) => dePr(p, "merged", "done", `PR em ${nomeCurto(p.repo)}`));
  return q;
}

export function kpisVivos(v: ForgejoVivo, cards: ForgejoCard[], agoraMs: number): Record<string, number> {
  const abertos = v.repos.flatMap((r) => r.abertos), inicio = new Date(agoraMs).setHours(0, 0, 0, 0) / 1000;
  const repos = new Set(v.repos.map((r) => r.repo));
  const ruim = (e?: string) => e === "failure" || e === "error";
  return {
    merges_hoje: v.repos.flatMap((r) => r.mesclados).filter((p) => (p.mesclado || 0) >= inicio).length,
    // Somente cards bloqueados sem dono (sem a ponte) seguem esperando o Fundador.
    // Card bloqueado com executor (trabalho na ponte) ou com `SÓ COMEÇAR com` sai da conta;
    // o bloqueado sem dono nem motivo fica em alerta ("sem dono").
    precisam_de_voce: cards.filter((c) => c.etapa === "bloqueado" && !c.executor && repos.has(String(c.id).split("#")[0])).length,
    prs_parados_2h: abertos.filter((p) => agoraMs / 1000 - (p.revisao?.em || p.criado || agoraMs / 1000) > 7200).length,
    falhas: abertos.filter((p) => ruim(p.ci?.estado) || p.conflito).length + v.repos.filter((r) => ruim(r.main.ci.estado)).length,
  };
}

const COR_DA_ETAPA: Record<ReturnType<typeof etapaDoPr>, CorCaixa> = { fila: "espera", rodando: "rodando", conserto: "vermelho", revisao: "verde", aprovado: "verde" };
/** A linha que o Andar 3D desenha: card pronto e PR aberto viram caixa, pela mesma regra da linha de produção. */
export function andarVivo(v: ForgejoVivo, quadro: Record<RaiaQuadro, FactoryWorkItem[]>, cards: ForgejoCard[], agoraMs: number): Esteira {
  const k = kpisVivos(v, cards, agoraMs), estados = v.repos.map((r) => r.main.ci.estado);
  const porId = new Map(cards.map((c) => [String(c.id), c]));
  const doCard = (c: ForgejoCard | undefined): Pick<Caixa, "tipo" | "urgente"> => ({ tipo: tipoDoCard(c?.tipo), urgente: c?.prioridade === "p0" });
  const deCard = (lugar: "ideia" | "pronto" | "agente", motivo: string) => (i: FactoryWorkItem): Caixa => ({ id: String(i.id), numero: Number(String(i.id).split("#")[1]), titulo: i.title, lugar, cor: "papel", motivo, ...doCard(porId.get(String(i.id))) });
  const ordem = (i: FactoryWorkItem) => porId.get(String(i.id))?.prioridade || "p9";
  const porUrgencia = (a: FactoryWorkItem, b: FactoryWorkItem) => ordem(a).localeCompare(ordem(b)) || Number(String(a.id).split("#")[1]) - Number(String(b.id).split("#")[1]);
  const prontos = [...quadro.intake.slice().sort(porUrgencia).map(deCard("ideia", "ainda não liberada")), ...quadro.classify.slice().sort(porUrgencia).map(deCard("pronto", "Espera um agente livre"))];
  const cardDoPr = new Map(cards.map((c) => [prDoCard(v, String(c.id)), c]));
  const prs = v.repos.flatMap((r) => r.abertos).map((p): Caixa => {
    const lugar = etapaDoPr(p), motivo = estadoPr(p).rotulo;
    return { id: `${p.repo}#${p.numero}`, numero: p.numero, titulo: tituloLimpo(p.titulo), lugar, cor: motivo === "mudança pedida" ? "espera" : COR_DA_ETAPA[lugar], motivo, ...doCard(cardDoPr.get(p)) };
  });
  const inicio = new Date(agoraMs).setHours(0, 0, 0, 0) / 1000;
  const naMain = v.repos.flatMap((r) => r.mesclados).filter((p) => (p.mesclado || 0) >= inicio).sort((a, b) => a.mesclado! - b.mesclado!)
    .map((p): Caixa => ({ id: `${p.repo}#${p.numero}`, numero: p.numero, titulo: tituloLimpo(p.titulo), lugar: "main", cor: "verde", motivo: `às ${new Date(p.mesclado! * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` }));
  // A rodada da main também ocupa uma máquina: sem ela na tela, a fila parece parada à toa.
  const daMain = v.repos.filter((r) => r.main.ci.estado === "pending").map((r): Caixa => ({ id: `main:${r.repo}`, numero: 0, rotulo: "main", titulo: `Main de ${nomeCurto(r.repo)}`, lugar: r.main.ci.fase === "rodando" ? "rodando" : "fila", cor: r.main.ci.fase === "rodando" ? "rodando" : "espera", motivo: "suíte completa depois do merge" }));
  const noCi = [...daMain, ...prs];
  for (const c of noCi) c.faixa = faixaDoCi(c);
  const cheia = { main: "na fila: a máquina da main está ocupada", prs: `na fila: as ${FAIXAS_CI.prs} máquinas dos PRs estão ocupadas` };
  for (const c of noCi) if (c.lugar === "fila") c.motivo = noCiAgora({ caixas: noCi }, c.faixa!) >= FAIXAS_CI[c.faixa!] ? cheia[c.faixa!] : "na fila do CI";
  return {
    caixas: [...prontos, ...noCi, ...naMain], comAgente: quadro.building.map(deCard("agente", "com um agente")), ideias: quadro.intake.length, naMainHoje: k.merges_hoje, esperandoVoce: k.precisam_de_voce, parada: !v.despachante,
    main: estados.some((e) => e === "failure" || e === "error") ? "vermelha" : estados.includes("pending") ? "rodando" : estados.includes("success") ? "verde" : null,
  };
}

/** A linha de uma empresa qualquer, pela mesma regra da empresa aberta. `null`: ela não tem repositório lido no Forgejo. */
export function linhaDaEmpresa(v: ForgejoVivo | null, cards: ForgejoCard[], empresa: string, agoraMs: number): Esteira | null {
  const vivo = filtrarVivo(v, empresa), repos = new Set(vivo?.repos.map((r) => r.repo));
  if (!vivo?.repos.length) return null;
  const dela = cards.filter((c) => repos.has(String(c.id).split("#")[0]!));
  const itens = dela.map((c) => ({ id: c.id, title: c.titulo }) as unknown as FactoryWorkItem);
  return andarVivo(vivo, quadroVivo(vivo, dela, itens), dela, agoraMs);
}

/** Checks de verdade para a gaveta. `null` = item da esteira antiga, sem dado no Forgejo. */
export function checksReais(v: ForgejoVivo | null, id: string): CheckReal[] | null {
  if (!ehDoForgejo(id)) return null;
  const todos = (v?.repos || []).flatMap((r) => [...r.abertos, ...r.mesclados]);
  const pr = todos.find((p) => `${p.repo}#${p.numero}` === id || `${nomeCurto(p.repo)}#${p.numero}` === id) || prDoCard(v, id);
  if (!pr) return [];
  if (pr.mesclado) return [{ name: `PR #${pr.numero}`, state: "passed", detail: "Na main" }];
  return [
    ...(pr.ci?.checks || []).map((c): CheckReal => ({ name: c.nome, state: c.estado === "success" ? "passed" : c.estado === "failure" || c.estado === "error" ? "failed" : "running", detail: `${c.estado === "success" ? "Passou" : c.estado === "failure" || c.estado === "error" ? "Falhou" : c.estado === "pending" ? ciPendente(pr.ci) : "Sem resultado"}${c.duracao_s != null ? ` em ${duracao(c.duracao_s)}` : ""}` })),
    pr.revisao?.vale
      ? { name: "Revisão", state: pr.revisao.estado === "APPROVED" ? "passed" : "failed", detail: pr.revisao.estado === "APPROVED" ? `Aprovado por ${pr.revisao.por}` : `${pr.revisao.por} pediu mudança` }
      : { name: "Revisão", state: "pending", detail: "Ainda não veio" },
    { name: "Conflito com a main", state: pr.conflito ? "failed" : "passed", detail: pr.conflito ? "Tem conflito" : "Sem conflito" },
  ];
}

export function statusEmTodasAsAbas(s: FactoryStatusPayload, v: ForgejoVivo | null, agoraMs: number): FactoryStatusPayload {
  if (!v?.repos.length || !s.forgejoSnapshot) return s;
  const cards = s.forgejoSnapshot.cards || [];
  const quadro = quadroVivo(v, cards, [...s.backlog, ...s.inProgress]);
  return {
    ...s,
    inProgress: quadro.building,
    forgejoSnapshot: { ...s.forgejoSnapshot, kpis: { ...(s.forgejoSnapshot.kpis as any), ...kpisVivos(v, cards, agoraMs), fpy_real_pct: (s.kpis as any)?.qualidade?.fpy_real_pct ?? null } },
    quadro,
    andar: andarVivo(v, quadro, cards, agoraMs),
  };
}
