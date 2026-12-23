// A cidade é a holding: cada empresa ganha um terreno, uma arquitetura e uma cor, sempre as mesmas para o mesmo cadastro.
import { Group } from "three";
import { oklchToSrgb, type Rgb } from "../oklch";
import { ARQUITETURAS, type Arquitetura, LOTE, type Obra, levantar } from "./arquitetura";
import type { Kit } from "./kit";
import { Lote } from "./lote";
import type { FloorPalette } from "./palette";
import type { Tintas } from "./transporte";

const acaso = (i: number): number => { const x = Math.sin(i * 57.31 + 2.1) * 43758.5453; return x - Math.floor(x); };

export interface Vizinho { slug: string; nome: string; agentes: number; trabalhando: number; estagio?: string; /** Do cadastro da empresa; sem ele, a cidade escolhe. */ mundo?: { predio?: string; cor?: number }; torre?: boolean }
export interface Predio extends Vizinho { x: number; z: number; h: number; arquitetura: Arquitetura; obra: Obra; matiz: number }

/** A malha da cidade: quatro ruas por três, com avenida em volta de cada quadra. */
export const QUADRA = { x: 7.7, z: 6.6 } as const;
/** Terrenos em ordem de ocupação, do centro para fora: coluna e linha da malha. */
export const TERRENOS: readonly (readonly [number, number])[] = ([[0, 0], [1, 0], [0, 1], [1, 1], [0, -1], [2, 0], [-1, 0], [2, -1], [2, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([c, l]) => [(c - 0.5) * QUADRA.x, l * QUADRA.z] as const);
/** A sede fica no fundo, no centro: é a mais alta e não tapa ninguém. */
const SEDE = 11;
/** Matizes dos letreiros: longe entre si, para duas empresas não se confundirem. */
export const MATIZES: readonly number[] = [28, 250, 150, 320, 75, 200, 350, 105, 285, 50, 175];

/** Número estável a partir do nome: a mesma empresa cai sempre no mesmo lugar do catálogo. */
export const semente = (s: string): number => { let h = 2166136261; for (const c of s.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export const obraDe = (estagio: string | undefined): Obra => {
  const e = String(estagio || "").toLowerCase();
  return ["planejado", "onboarding", "implantacao"].includes(e) ? "construindo" : ["congelado", "pausado", "suspenso"].includes(e) ? "parada" : "pronta";
};

/** Quantas janelas acendem: a parte da equipe que trabalha, e pelo menos uma se há alguém. */
export const janelasAcesas = (v: Pick<Vizinho, "agentes" | "trabalhando">, janelas: number): number => (v.trabalhando > 0 && v.agentes > 0 ? Math.max(1, Math.round((janelas * Math.min(v.trabalhando, v.agentes)) / v.agentes)) : 0);

const COMUNS: readonly Arquitetura[] = ARQUITETURAS.filter((a) => a !== "torre");
/** Empresa nova sempre recebe prédio: o do cadastro, ou o próximo livre do catálogo a partir da semente dela. */
export function predios(vizinhos: readonly Vizinho[]): Predio[] {
  const usadas = new Set<string>(), cores = new Set<number>(), livres = TERRENOS.map((_, i) => i).filter((i) => i !== SEDE);
  // Quem declarou no cadastro escolhe primeiro.
  for (const v of vizinhos) if (COMUNS.includes(v.mundo?.predio as Arquitetura)) usadas.add(v.mundo!.predio!);
  const escolher = <T,>(lista: readonly T[], de: number, tomadas: Set<any>): T => { for (let i = 0; i < lista.length; i++) { const a = lista[(de + i) % lista.length]!; if (!tomadas.has(a)) { tomadas.add(a); return a; } } return lista[de % lista.length]!; };
  return vizinhos.flatMap((v): Predio[] => {
    const lugar = v.torre ? SEDE : livres.shift();
    if (lugar === undefined) return [];
    const s = semente(v.slug), pedida = v.mundo?.predio as Arquitetura, [x, z] = TERRENOS[lugar]!;
    const arquitetura = v.torre ? "torre" : COMUNS.includes(pedida) ? pedida : escolher(COMUNS, s % COMUNS.length, usadas);
    const matiz = Number.isFinite(v.mundo?.cor) ? Number(v.mundo!.cor) : escolher(MATIZES, s % MATIZES.length, cores);
    return [{ ...v, x, z, h: 0, arquitetura, obra: v.torre ? "pronta" : obraDe(v.estagio), matiz }];
  });
}

/** As empresas da holding, com a sede no fim. Quem atende duas empresas conta uma vez na sede. */
export function vizinhosDaHolding(empresas: readonly any[], turnos: Record<string, { state?: string; channelId?: string } | undefined>): Vizinho[] {
  const trabalha = (pubkey: unknown, canal: string): boolean => {
    const t = turnos[String(pubkey || "").toLowerCase()];
    return Boolean(t && t.state !== "error" && (!canal || !t.channelId || t.channelId.toLowerCase() === canal));
  };
  const todos = new Map<string, boolean>();
  const lista = empresas.map((e): Vizinho => {
    const canal = String(e.canal || "").trim().toLowerCase(), agentes: any[] = Array.isArray(e.agentes) ? e.agentes : [];
    for (const a of agentes) { const k = String(a.pubkey || a.name || "").toLowerCase(); if (k) todos.set(k, todos.get(k) || trabalha(a.pubkey, canal)); }
    return { slug: String(e.slug), nome: String(e.nome || e.slug), agentes: agentes.length || Number(e.agentesTotal) || 0, trabalhando: agentes.filter((a) => trabalha(a.pubkey, canal)).length, estagio: e.estagio, ...(e.mundo ? { mundo: e.mundo } : {}) };
  });
  if (!lista.length) return [];
  const outras = lista.filter((v) => v.slug !== "board").slice(0, TERRENOS.length - 1);
  return [...outras, { slug: "tower", nome: "Holding", agentes: todos.size, trabalhando: [...todos.values()].filter(Boolean).length, torre: true }];
}

const TONS: readonly Rgb[] = [oklchToSrgb(0.93, 0.012, 85), oklchToSrgb(0.9, 0.018, 70), oklchToSrgb(0.95, 0.006, 230), oklchToSrgb(0.88, 0.02, 45)];
export function construirPredios(lista: Predio[], p: FloorPalette, kit: Kit, t: Tintas): Group {
  const g = new Group(), chao = new Lote(), m = p.mundo;
  for (const v of lista) v.h = levantar({ arquitetura: v.arquitetura, obra: v.obra, andares: 1 + Math.round(v.agentes / 4), nome: v.nome, cor: v.torre ? p.lane : oklchToSrgb(0.68, 0.17, v.matiz), acesas: (n) => janelasAcesas(v, n), x: v.x, z: v.z }, p, kit, t, g, v.torre ? TONS[2]! : TONS[semente(v.slug) % TONS.length]!);
  // Todo terreno tem calçada; o que ainda não tem empresa é praça, esperando a próxima.
  const praca = kit.matte(m.calcada, { roughness: 0.9 }), grama = kit.matte(m.grama, { roughness: 1 }), tronco = kit.matte(m.tronco, { roughness: 1 }), folhas = m.folhas.map((f) => kit.matte(f, { roughness: 0.95 })), agua = kit.matte([0.31, 0.65, 0.81], { roughness: 0.08, metalness: 0.25 });
  TERRENOS.forEach(([x, z], n) => {
    chao.em(x, z).caixa(praca, LOTE.w + 0.5, 0.045, LOTE.d + 0.4, 0, -0.045, 0, 0.02);
    if (lista.some((v) => Math.abs(v.x - x) < 0.01 && Math.abs(v.z - z) < 0.01)) return;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      chao.caixa(grama, LOTE.w / 2 - 0.45, 0.05, LOTE.d / 2 - 0.4, a * (LOTE.w / 4 + 0.16), -0.02, b * (LOTE.d / 4 + 0.13), 0.02);
      for (let i = 0; i < 4; i++) { const k = 0.8 + acaso(n * 9 + i + a * 3 + b) * 0.55, px = a * (0.95 + (i % 2) * 1.05), pz = b * (0.75 + Math.floor(i / 2) * 0.85), f = folhas[(n + i + (a > 0 ? 1 : 0)) % folhas.length]!; chao.cil(tronco, 0.045 * k, 0.4 * k, px, 0.02, pz, "y", 0.03 * k, 8).bola(f, 0.3 * k, px, 0.62 * k, pz).bola(f, 0.21 * k, px + 0.17 * k, 0.48 * k, pz + 0.1 * k); }
    }
    chao.cil(t.branco, 0.52, 0.12, 0, 0, 0, "y", 0.5, 40).cil(agua, 0.44, 0.02, 0, 0.115, 0, "y", 0.44, 40).cil(t.branco, 0.07, 0.3, 0, 0.1, 0, "y", 0.05, 16).cil(t.branco, 0.18, 0.04, 0, 0.38, 0, "y", 0.2, 24);
  });
  chao.fechar(g, kit);
  return g;
}
