// Os prédios atrás do galpão são as outras empresas da holding: a altura vem do tamanho da equipe, e cada agente trabalhando acende as janelas dele.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from "three";
import { type Rgb, srgbToHex } from "../oklch";
import type { WorkshopLayout } from "../scene/layout";
import { type Kit, canvasOf } from "./kit";
import { Lote } from "./lote";
import { MARGEM } from "./mundo";
import type { FloorPalette } from "./palette";
import type { Tintas } from "./transporte";

export interface Vizinho { slug: string; nome: string; agentes: number; trabalhando: number; torre?: boolean }
export interface Predio extends Vizinho { x: number; z: number; w: number; h: number; d: number }
export const TERRENOS = 4;

/** Quantas janelas acendem: a parte da equipe que trabalha, e pelo menos uma se há alguém. */
export const janelasAcesas = (v: Vizinho, janelas: number): number => (v.trabalhando > 0 && v.agentes > 0 ? Math.max(1, Math.round((janelas * Math.min(v.trabalhando, v.agentes)) / v.agentes)) : 0);

export function predios(l: WorkshopLayout, vizinhos: readonly Vizinho[]): Predio[] {
  const { x0, x1, z0 } = l.bounds, vao = x1 - x0, lista = vizinhos.slice(0, TERRENOS);
  // O Mirante cobre a ponta esquerda: os terrenos começam depois dele.
  return lista.map((v, i) => ({ ...v, x: x0 + vao * (0.49 + (i * 0.39) / Math.max(1, lista.length - 1)), z: z0 - MARGEM.fundo + 2.5 + (i % 2) * 0.5, w: v.torre ? 3 : 2.8, d: v.torre ? 2.6 : 2.4, h: v.torre ? 7.2 : Math.min(6, 2.7 + v.agentes * 0.2) }));
}

/** As outras empresas da holding, com a Torre no fim. Quem atende duas empresas conta uma vez na Torre. */
export function vizinhosDaHolding(empresas: readonly any[], aberta: string, turnos: Record<string, { state?: string; channelId?: string } | undefined>): Vizinho[] {
  const trabalha = (pubkey: unknown, canal: string): boolean => {
    const t = turnos[String(pubkey || "").toLowerCase()];
    return Boolean(t && t.state !== "error" && (!canal || !t.channelId || t.channelId.toLowerCase() === canal));
  };
  const todos = new Map<string, boolean>();
  const lista = empresas.map((e): Vizinho => {
    const canal = String(e.canal || "").trim().toLowerCase(), agentes: any[] = Array.isArray(e.agentes) ? e.agentes : [];
    for (const a of agentes) { const k = String(a.pubkey || a.name || "").toLowerCase(); if (k) todos.set(k, todos.get(k) || trabalha(a.pubkey, canal)); }
    return { slug: String(e.slug), nome: String(e.nome || e.slug), agentes: agentes.length || Number(e.agentesTotal) || 0, trabalhando: agentes.filter((a) => trabalha(a.pubkey, canal)).length };
  });
  if (!lista.length) return [];
  const outras = lista.filter((v) => v.slug.toLowerCase() !== aberta.toLowerCase() && v.slug !== "board").slice(0, TERRENOS - 1);
  return [...outras, { slug: "tower", nome: "Holding", agentes: todos.size, trabalhando: [...todos.values()].filter(Boolean).length, torre: true }];
}

const M = 0.46;
function fachada(cols: number, linhas: number, parede: string, ordem: (i: number) => boolean, brilho: boolean): HTMLCanvasElement {
  const c = canvasOf(cols * 40, linhas * 44), x = c.getContext("2d");
  if (!x) return c;
  x.fillStyle = brilho ? "#000" : parede;
  x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < cols * linhas; i++) {
    const acesa = ordem(i), cx = (i % cols) * 40, cy = Math.floor(i / cols) * 44;
    x.fillStyle = acesa ? "#ffd694" : brilho ? "#000" : "#2f4358";
    x.beginPath(); x.roundRect(cx + 6, cy + 9, 28, 27, 4); x.fill();
    if (!brilho && !acesa) { x.fillStyle = "rgba(190,215,235,0.16)"; x.fillRect(cx + 9, cy + 12, 8, 21); }
  }
  return c;
}

function placa(nome: string, tinta: string): HTMLCanvasElement {
  const c = canvasOf(768, 128), x = c.getContext("2d");
  if (!x) return c;
  x.fillStyle = tinta;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = "800 88px -apple-system, system-ui, sans-serif";
  const largo = x.measureText(nome).width;
  if (largo > 740) x.font = `800 ${Math.floor((88 * 740) / largo)}px -apple-system, system-ui, sans-serif`;
  x.fillText(nome, 384, 68);
  return c;
}

export function construirPredios(lista: readonly Predio[], p: FloorPalette, kit: Kit, t: Tintas): Group {
  const g = new Group(), lote = new Lote(), cubo = kit.own(new BoxGeometry(1, 1, 1)), m = p.mundo;
  const tons: Rgb[] = [m.predioA, m.predioB, m.predioC, m.predioA];
  lista.forEach((v, n) => {
    const { x, z, w, h, d } = v, tom = v.torre ? ([0.9, 0.91, 0.93] as Rgb) : tons[n % tons.length]!, casca = kit.matte(tom, { roughness: 0.6 }), corpo = h - 0.7;
    const cF = Math.round(w / M), cL = Math.round(d / M), linhas = Math.max(3, Math.round(corpo / 0.5)), janelas = (cF + cL) * linhas, acesas = janelasAcesas(v, janelas);
    // Espalha as acesas pelo prédio sem sorteio: o mesmo dado desenha sempre o mesmo prédio.
    const ligada = new Set(Array.from({ length: janelas }, (_, i) => i).sort((a, b) => ((a * 7919) % 1009) - ((b * 7919) % 1009) || a - b).slice(0, acesas));
    const face = (cols: number, de: number) => kit.own(new MeshStandardMaterial({ map: kit.canvasTexture(fachada(cols, linhas, srgbToHex(tom), (i) => ligada.has(de + i), false)), emissiveMap: kit.canvasTexture(fachada(cols, linhas, "#000", (i) => ligada.has(de + i), true)), emissive: 0xffffff, emissiveIntensity: p.dark ? 1.05 : 0.35, roughness: 0.55 }));
    const frente = face(cF, 0), lado = face(cL, cF * linhas), bloco = new Mesh(cubo, [lado, lado, casca, casca, frente, frente]);
    bloco.position.set(x, 0.62 + corpo / 2, z);
    bloco.scale.set(w, corpo, d);
    bloco.castShadow = bloco.receiveShadow = true;
    g.add(bloco);
    // Térreo envidraçado, marquise, cornija e a casa de máquinas.
    lote.em(x, z).caixa(t.grafite, w - 0.24, 0.62, d - 0.24, 0, -0.02, 0, 0.02).caixa(casca, w + 0.16, 0.09, d + 0.16, 0, 0.57, 0, 0.03).caixa(t.acento, w + 0.18, 0.025, 0.03, 0, 0.6, d / 2 + 0.08, 0.008);
    for (let k = 0; k <= 4; k++) lote.caixa(casca, 0.09, 0.6, 0.09, -w / 2 + 0.06 + ((w - 0.12) * k) / 4, -0.02, d / 2 - 0.06, 0.015);
    for (const a of [-1, 1]) for (const b of [-1, 1]) lote.caixa(casca, 0.1, corpo, 0.1, a * (w / 2 - 0.01), 0.62, b * (d / 2 - 0.01), 0.02);
    lote.caixa(casca, w + 0.14, 0.13, d + 0.14, 0, h - 0.09, 0, 0.035).caixa(t.grafite, w - 0.16, 0.02, d - 0.16, 0, h + 0.035, 0, 0.006);
    lote.caixa(t.branco, 0.7, 0.3, 0.6, -w * 0.22, h + 0.04, -d * 0.2, 0.03).caixa(t.grafite, 0.46, 0.18, 0.46, w * 0.26, h + 0.04, -d * 0.18, 0.03).cil(t.aco, 0.14, 0.03, w * 0.26, h + 0.22, -d * 0.18);
    for (const s of [-1, 1]) lote.caixa(t.grafite, 0.05, 0.34, 0.05, s * w * 0.32, h + 0.03, d / 2 - 0.12, 0.01);
    lote.caixa(t.grafite, w * 0.86, 0.035, 0.04, 0, h + 0.2, d / 2 - 0.12, 0.01);
    if (v.torre) lote.cil(t.aco, 0.022, 1.3, -w * 0.22, h + 0.3, -d * 0.2, "y", 0.01, 10).cil(t.acento, 0.05, 0.09, -w * 0.22, h + 1.58, -d * 0.2);
    const tela = new Mesh(kit.own(new PlaneGeometry(w * 1.02, (w * 1.02) / 6)), kit.own(new MeshBasicMaterial({ map: kit.canvasTexture(placa(v.nome, srgbToHex(p.lane))), transparent: true, depthWrite: false, side: 2 })));
    tela.position.set(x, h + 0.5, z + d / 2 - 0.1);
    tela.renderOrder = 3;
    g.add(tela);
  });
  lote.fechar(g, kit);
  return g;
}
