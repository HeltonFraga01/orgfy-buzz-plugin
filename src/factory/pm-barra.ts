// Adaptado de CodeDen (MIT) commit b0b2a5a: helpers da barra lateral de PM por produto.
export type PmAgenteNoApp = "done" | "idle";

export interface LiveCrewAgent {
  key: string;
  pubkey?: string;
  name: string;
  model: string;
  running: boolean;
}

export interface PmInfo {
  nome: string;
  pubkey: string;
  agenteNoApp: PmAgenteNoApp;
  cliqueavel: boolean;
}

/** Busca o agente por nome EXATO. Nunca usa includes: "OrgFy Sol" ≠ "OrgFy Sol PO". */
export function pubkeyDoAgente(nome: string, liveCrew: LiveCrewAgent[]): string {
  if (!nome) return "";
  const alvo = nome.toLowerCase();
  const exato = liveCrew.find((a) => a.name.toLowerCase() === alvo);
  return exato?.pubkey || "";
}

/** Monta as informações de PM de uma empresa a partir do `po` (manifesto) e do liveCrew. */
export function montarPmInfo(poNome: string, liveCrew: LiveCrewAgent[]): PmInfo {
  const nome = String(poNome || "");
  const pubkey = nome ? pubkeyDoAgente(nome, liveCrew) : "";
  const agenteNoApp: PmAgenteNoApp = Boolean(nome) && Boolean(pubkey) ? "done" : "idle";
  const cliqueavel = Boolean(nome) && Boolean(pubkey) && agenteNoApp === "done";
  return { nome, pubkey, agenteNoApp, cliqueavel };
}

/** Rótulo mostrado na barra para o PM da empresa. */
export function rotuloPm(poNome: string, poDisponivel: boolean): string {
  if (!poDisponivel) return "sem dado";
  const nome = String(poNome || "");
  return nome || "sem PM";
}

/** Título (tooltip) da linha de PM. */
export function tituloPm(
  poNome: string,
  poDisponivel: boolean,
  workspaceNome: string,
  agenteNoApp: PmAgenteNoApp,
): string {
  const nome = String(poNome || "");
  if (!poDisponivel) return "sem dado";
  if (!nome) return "sem PM";
  if (!agenteNoApp || agenteNoApp === "idle")
    return `${nome} (PM de ${workspaceNome}) — agente não está no app`;
  return `Abrir DM lateral com ${nome} (PM de ${workspaceNome}) no Buzz`;
}
