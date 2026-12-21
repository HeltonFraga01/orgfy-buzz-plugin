// Adaptado de CodeDen (MIT) commit b0b2a5a — Torre da Holding Cortexx / OrgFy (Maquete LEGO / Voxel 3D Multi-Andares)
// - Estética LEGO Architecture / Voxel: pódio com pinos LEGO (InstancedMesh), plantas em blocos voxel, personagens LEGO/Voxel,
//   fachadas de vidro temperado, iluminação PBR (RoomEnvironment + ACESFilmic + FogExp2), semáforo CI e portal de entrega por andar
// - Unificado com a Fábrica 3D: agentes reais por manifesto, micro-animação de entrega na esteira, confete InstancedMesh,
//   balão minimalista (• • •), clique em qualquer agente/pacote/andar e modo "▶ Simular" (ciclo completo Conselho <-> Subsidiária)
// - HUD minimalista estilo Apple Floating Glass Dock + Picture-in-Picture (PiP) + Vista Explodida / Isolar Andar / Planta / Nível Piso

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Context } from "@buzz/author";
import { readPalette, type FloorPalette } from "./codeden-floor/floor/palette";
import { Lights } from "./codeden-floor/floor/lights";
import { Kit, colour, canvasOf } from "./codeden-floor/floor/kit";
import type { Rgb } from "./codeden-floor/oklch";
import type { HoldingControlPlaneSnapshot } from "../services/holding-service";
import type { FactoryStatusPayload, FactoryWorkItem } from "./factory-adapter";
import type { BuzzLiveTelemetrySnapshot, LiveAgentTurn } from "./buzz-live-telemetry";
import type { LiveCrewAgent } from "./FactoryBoardAndFloor";
import { buildCustomAvatar3D, type Avatar3DHandle } from "./Avatar3DBuilder";
import { createRenderGate } from "./render-gate";

export interface TowerLivePacket {
  id: string;
  label: string;
  stage: "building" | "verifying" | "failed" | "intake" | "merged" | "turn";
  detail: string;
  floorSlug: string;
  workItem?: FactoryWorkItem;
  turn?: LiveAgentTurn;
}

export interface HoldingTowerFloorInfo {
  slug: string;
  nome: string;
  estagio: string;
  tipoUnidade?: "board" | "platform_engineering" | "shared_service" | "subsidiary";
  pipelineType?: string;
  isBoard?: boolean;
  agentesCount: number;
  workingCount: number;
  errorCount: number;
  openPrsCount: number;
  openIssuesCount: number;
  specsfyHealth?: {
    specsfyComplete: number;
    specsfyTotal: number;
  };
  packets: TowerLivePacket[];
  agents: Array<{
    key?: string;
    pubkey?: string;
    name: string;
    role?: string;
    picture?: string;
    status: "active" | "working" | "planned" | "error";
    stepLabel?: string;
    turn?: LiveAgentTurn;
  }>;
}

export interface HoldingTower3DProps {
  boardroomSeats?: Array<{ id?: string; displayName?: string; name?: string; role?: string; agentKey?: string; pubkey?: string; picture?: string }>;
  holding?: HoldingControlPlaneSnapshot | null;
  status?: FactoryStatusPayload;
  liveCrew: LiveCrewAgent[];
  telemetry?: BuzzLiveTelemetrySnapshot;
  activeTenant: string;
  onEnterFloor: (slug: string) => void;
  onSelectItem?: (item: FactoryWorkItem) => void;
  onOpenAgentDm?: (agent: { key?: string; pubkey?: string; name?: string }) => void;
  onOpenTurnInSideChat?: (turn: LiveAgentTurn) => void;
  onOpenChannel?: (slug: string) => void;
  onOpenBoard?: (slug: string) => void;
}

type TowerSelection =
  | { kind: "floor"; floor: HoldingTowerFloorInfo }
  | { kind: "packet"; packet: TowerLivePacket; floor: HoldingTowerFloorInfo }
  | { kind: "agent"; agent: HoldingTowerFloorInfo["agents"][number]; floor: HoldingTowerFloorInfo };

const TOWER_FLOOR_H = 4.35;
const TOWER_EXPLODE_GAP = 1.95;
const TOWER_DEMO_STEP_MS = [4400, 5000, 4800, 5000, 4600];

type WallScreenSlideMode = 0 | 1 | 2 | 3;

function towerDemoLabel(phase: number, floorName: string, topFloorNum = 5): string {
  if (phase === 1) return `1/5 · Diretriz descendo do ${topFloorNum}F Conselho pelo elevador para ${floorName}`;
  if (phase === 2) return `2/5 · Equipe de ${floorName} recebendo a tarefa e levando para a esteira`;
  if (phase === 3) return `3/5 · CI rodando (semáforo âmbar) e revisão L-01 em andamento`;
  if (phase === 4) return `4/5 · Aprovado! Pacote entregue no portal SHIP com comemoração`;
  if (phase === 5) return `5/5 · Telemetria de entrega subindo ao ${topFloorNum}F Conselho da Holding`;
  return "";
}

function rgbToCss([r, g, b]: Rgb, alpha = 1): string {
  const rr = Math.round(Math.max(0, Math.min(1, r)) * 255);
  const gg = Math.round(Math.max(0, Math.min(1, g)) * 255);
  const bb = Math.round(Math.max(0, Math.min(1, b)) * 255);
  return alpha >= 1 ? `rgb(${rr}, ${gg}, ${bb})` : `rgba(${rr}, ${gg}, ${bb}, ${alpha})`;
}

function stageColorRgb(stage: TowerLivePacket["stage"], p: FloorPalette): Rgb {
  switch (stage) {
    case "failed":
      return [0.95, 0.3, 0.34];
    case "verifying":
      return [0.22, 0.84, 0.56];
    case "building":
    case "turn":
      return p.accent.reviewer;
    case "merged":
      return [0.32, 0.78, 0.52];
    default:
      return [0.96, 0.72, 0.24];
  }
}

function sharpenCanvasTexture(tex: THREE.CanvasTexture, maxAnisotropy: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(16, maxAnisotropy));
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeFloorWallScreenTexture(
  kit: Kit,
  floorNum: number,
  floor: HoldingTowerFloorInfo,
  accent: Rgb,
  status?: FactoryStatusPayload,
  holding?: HoldingControlPlaneSnapshot | null,
  slideMode: WallScreenSlideMode = 0,
  maxAnisotropy = 8
): THREE.CanvasTexture {
  const logicalW = 768;
  const logicalH = 224;
  const c = canvasOf(logicalW * 2, logicalH * 2);
  const g = c.getContext("2d")!;
  g.scale(2, 2);

  const modeAccent: Rgb =
    slideMode === 1
      ? [0.98, 0.8, 0.2]
      : slideMode === 2
      ? [0.38, 0.72, 0.98]
      : slideMode === 3
      ? [0.22, 0.84, 0.56]
      : accent;
  const accCss = rgbToCss(modeAccent);

  g.fillStyle = slideMode === 1 ? "#10131d" : slideMode === 2 ? "#0c1320" : slideMode === 3 ? "#0b1615" : "#0e121a";
  g.fillRect(0, 0, logicalW, logicalH);

  g.strokeStyle = "rgba(255,255,255,0.045)";
  g.lineWidth = 1;
  for (let x = 24; x < logicalW; x += 48) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, logicalH);
    g.stroke();
  }

  g.fillStyle = accCss;
  g.fillRect(0, 0, 10, logicalH);
  g.fillStyle = "rgba(255,255,255,0.045)";
  g.fillRect(10, 0, logicalW - 10, 56);
  g.fillStyle = accCss;
  g.fillRect(10, 54, logicalW - 10, 3);

  const modeTag =
    slideMode === 0
      ? "1/4 EXECUTIVO ▸"
      : slideMode === 1
      ? "2/4 MÔNACO · P0 ▸"
      : slideMode === 2
      ? "3/4 NIPs & A2A ▸"
      : "4/4 MRR & ECONOMIA ▸";

  g.fillStyle = "#f8fafc";
  g.font = "700 24px -apple-system, BlinkMacSystemFont, sans-serif";
  g.fillText(`${floorNum}F · ${floor.nome.toUpperCase().slice(0, 21)}`, 24, 36);

  // Pílula de slide clicável (1/4, 2/4, 3/4, 4/4)
  g.fillStyle = rgbToCss(modeAccent, 0.16);
  g.fillRect(logicalW - 328, 12, 174, 30);
  g.strokeStyle = accCss;
  g.lineWidth = 1.4;
  g.strokeRect(logicalW - 328, 12, 174, 30);
  g.fillStyle = accCss;
  g.font = "700 12px ui-monospace, Menlo, monospace";
  g.textAlign = "center";
  g.fillText(modeTag, logicalW - 241, 32);

  const pillText =
    floor.errorCount > 0
      ? `${floor.errorCount} ALERTA`
      : floor.workingCount > 0
      ? `${floor.workingCount} AO VIVO`
      : floor.estagio.toUpperCase();
  const baseAccCss = rgbToCss(accent);
  g.fillStyle = rgbToCss(accent, 0.18);
  g.fillRect(logicalW - 144, 12, 126, 30);
  g.strokeStyle = baseAccCss;
  g.lineWidth = 1.4;
  g.strokeRect(logicalW - 144, 12, 126, 30);
  g.fillStyle = baseAccCss;
  g.font = "700 13px ui-monospace, Menlo, monospace";
  g.fillText(pillText.slice(0, 12), logicalW - 81, 32);
  g.textAlign = "left";

  const spendUsd = status?.spendToday?.usd ?? 0;
  const merged7d = status?.stats?.merged7d ?? 0;
  const proto = holding?.protocolSummary;
  const nip99Total = proto?.nip99Total ?? 14;
  const nip89Total = proto?.nip89Total ?? 5;
  const unitKey = floor.isBoard ? "board" : floor.slug.toLowerCase();
  const unitNip99 = proto?.servicesByUnit?.[unitKey] ?? (floor.isBoard ? 3 : 2);
  const icActive = proto?.intercompanyActive ?? 0;
  const icTotal = proto?.intercompanyTotal ?? 0;

  let cards: Array<{ k: string; v: string; sub: string }>;

  if (slideMode === 1) {
    // SLIDE 2: MISSÃO MÔNACO · FOCO P0 LUMEN 100%
    if (floor.isBoard) {
      cards = [
        { k: "FOCO P0 AGORA", v: "LUMEN", sub: "100% live · PAUTA-0002" },
        { k: "ROTA MÔNACO", v: "ATO 1/3", sub: "Lumen -> Agências" },
        { k: "FINOPS HOJE", v: `$${spendUsd.toFixed(2)}`, sub: "Pix/BRL · margem alta" },
      ];
    } else if (unitKey === "orgfy") {
      cards = [
        { k: "PAPEL P0 AGORA", v: "SUPORTE", sub: "esteira 100% autônoma" },
        { k: "ENTREGAS (7D)", v: String(merged7d), sub: "auditoria L-01 / L-22" },
        { k: "META MÔNACO", v: "AGÊNCIAS", sub: "Service as Software" },
      ];
    } else if (unitKey === "growth-studio") {
      cards = [
        { k: "PAPEL NO ATO 1", v: "AQUISIÇÃO", sub: "Redes · Ads HITL · CRM" },
        { k: "CATÁLOGO 3F", v: `${unitNip99} SERV.`, sub: "criativos & funil" },
        { k: "META MÔNACO", v: "D+1 / D+7", sub: "métricas reais de venda" },
      ];
    } else if (unitKey.includes("lumen")) {
      cards = [
        { k: "PRIORIDADE #1", v: "100% LIVE", sub: "PAUTA-0002 · Foco Total" },
        {
          k: "SPECSFY 2.0",
          v: floor.specsfyHealth
            ? `${floor.specsfyHealth.specsfyComplete}/${floor.specsfyHealth.specsfyTotal}`
            : `${floor.packets.length}/${floor.openPrsCount}`,
          sub: floor.specsfyHealth ? "specs completas · L-01" : "cards · PRs na esteira",
        },
        { k: "SERVIDOR SWARM", v: "VERIFICAR", sub: "código + infra autônoma" },
      ];
    } else {
      cards = [
        { k: "PAPEL NO ATO 1", v: "CONGELADO", sub: "aguardando Lumen 100%" },
        { k: "TIME PRONTO", v: String(floor.agentesCount), sub: "manifesto mapeado" },
        { k: "META MÔNACO", v: "ATO 2/3", sub: "descongela pós-Ato 1" },
      ];
    }
  } else if (slideMode === 2) {
    // SLIDE 3: PROTOCOLO NIPs & INTERCOMPANY
    cards = floor.isBoard
      ? [
          { k: "NIP-99 (30402)", v: String(nip99Total), sub: "serviços catalogados" },
          { k: "NIP-89 (31990)", v: String(nip89Total), sub: "unidades / handlers" },
          { k: "INTERCOMPANY", v: `${icActive}/${icTotal}`, sub: "Pix/BRL + NWC/Cashu" },
        ]
      : [
          { k: "NIP-99 (30402)", v: String(unitNip99), sub: "serviços deste andar" },
          { k: "CAMADA A2A", v: "DUAL", sub: "Pix/BRL + NWC/Cashu" },
          { k: "INTERCOMPANY", v: `${icActive}/${icTotal}`, sub: "porta PO/COO · Semáforo" },
        ];
  } else if (slideMode === 3) {
    // SLIDE 4: MRR, CAIXA & ECONOMIA (ESPECÍFICO POR TIPO DE EMPRESA)
    if (floor.isBoard) {
      cards = [
        { k: "MRR META ATO 1", v: "PIX BRL", sub: "Lumen + Agências" },
        { k: "CUSTO IA HOJE", v: `$${spendUsd.toFixed(2)}`, sub: "EVM · Escudo VIP" },
        { k: "MARGEM ALVO", v: ">75%", sub: "Holding autossustentável" },
      ];
    } else if (unitKey === "orgfy") {
      cards = [
        { k: "QUALIDADE FPY", v: "96%+", sub: "gates L-01 / L-22" },
        { k: "SLA PLATAFORMA", v: "8H-24H", sub: "Semáforo Verde Core" },
        { k: "OFERTA AGÊNCIA", v: "R$ 990", sub: "Gateway + Fábrica/mês" },
      ];
    } else if (unitKey === "growth-studio") {
      cards = [
        { k: "FUNIL ATIVO", v: "WA + ADS", sub: "aquisição p/ Lumen" },
        { k: "CONVERSÃO ALVO", v: "TRIAL->$", sub: "copy + criativos L-01" },
        { k: "RELATÓRIO", v: "D+1 / D+7", sub: "CAC & ROI determinístico" },
      ];
    } else if (unitKey.includes("lumen")) {
      cards = [
        { k: "MOTOR DE CAIXA", v: "MRR PIX", sub: "recorrência BRL" },
        { k: "FUNIL WHATSAPP", v: "TRIAL->$", sub: "opt-out + anti-fraude" },
        { k: "SLA PRODUÇÃO", v: "99.9%", sub: "Swarm + webhook HMAC" },
      ];
    } else {
      cards = [
        { k: "TESE RECEITA", v: "SAAS B2B", sub: "assinatura fiscal mensal" },
        { k: "STATUS CAIXA", v: "PAUSADO", sub: "zero queima de tokens" },
        { k: "RETOMADA", v: "BOARD", sub: "após Lumen 100% live" },
      ];
    }
  } else {
    // SLIDE 1: EXECUTIVO AO VIVO
    cards = floor.isBoard
      ? [
          { k: "CONSELHEIROS", v: String(floor.agentesCount), sub: `${floor.workingCount} em turno` },
          { k: "MERGES (7D)", v: String(merged7d), sub: "holding cortexx" },
          { k: "GASTO HOJE", v: `$${spendUsd.toFixed(2)}`, sub: "finops ao vivo" },
        ]
      : [
          { k: "AGENTES", v: String(floor.agentesCount), sub: `${floor.workingCount} ativos agora` },
          { k: "ESTEIRA", v: String(floor.packets.length), sub: floor.packets.length > 0 ? "itens circulando" : "fila livre" },
          { k: "PRS / ISSUES", v: `${floor.openPrsCount}/${floor.openIssuesCount}`, sub: floor.estagio },
        ];
  }

  cards.forEach((card, idx) => {
    const bx = 26 + idx * 242;
    const by = 72;
    const bw = 226;
    const bh = 122;
    g.fillStyle = "rgba(255,255,255,0.04)";
    g.fillRect(bx, by, bw, bh);
    g.strokeStyle =
      slideMode === 1
        ? "rgba(250,204,21,0.22)"
        : slideMode === 2
        ? "rgba(56,189,248,0.22)"
        : slideMode === 3
        ? "rgba(52,211,153,0.24)"
        : "rgba(255,255,255,0.11)";
    g.lineWidth = 1.5;
    g.strokeRect(bx, by, bw, bh);

    g.fillStyle = "#94a3b8";
    g.font = "700 12.5px ui-monospace, Menlo, monospace";
    g.fillText(card.k, bx + 15, by + 26);

    const valFontSize = card.v.length > 7 ? 27 : card.v.length > 5 ? 32 : 40;
    g.fillStyle = "#f8fafc";
    g.font = `700 ${valFontSize}px ui-monospace, Menlo, monospace`;
    g.fillText(card.v, bx + 15, by + 76);

    g.fillStyle = accCss;
    g.font = "500 13.5px -apple-system, sans-serif";
    g.fillText(card.sub.slice(0, 23), bx + 15, by + 105);
  });

  // Rodapé discreto indicando interatividade do telão (4 modos por tipo de empresa)
  g.fillStyle = "rgba(148,163,184,0.65)";
  g.font = "600 10.5px ui-monospace, Menlo, monospace";
  g.fillText("CLIQUE NO TELÃO: 1 EXECUTIVO · 2 MÔNACO/P0 · 3 PROTOCOLO NIPs · 4 MRR/ECONOMIA", 26, 212);

  return sharpenCanvasTexture(kit.canvasTexture(c), maxAnisotropy);
}

function makeFloorBadgeTexture(kit: Kit, label: string, accent: Rgb, maxAnisotropy = 8): THREE.CanvasTexture {
  const logicalW = 128;
  const logicalH = 72;
  const c = canvasOf(logicalW * 2, logicalH * 2);
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  g.fillStyle = "#0f131b";
  g.fillRect(0, 0, logicalW, logicalH);
  g.strokeStyle = rgbToCss(accent);
  g.lineWidth = 6;
  g.strokeRect(4, 4, logicalW - 8, logicalH - 8);
  g.fillStyle = "#f8fafc";
  g.font = "700 38px ui-monospace, Menlo, monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, logicalW / 2, logicalH / 2 + 2);
  return sharpenCanvasTexture(kit.canvasTexture(c), maxAnisotropy);
}

function makeDeskScreenTexture(kit: Kit, accent: Rgb, seed: number, maxAnisotropy = 8): THREE.CanvasTexture {
  const logicalW = 128;
  const logicalH = 80;
  const c = canvasOf(logicalW * 2, logicalH * 2);
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  g.fillStyle = "#0b1120";
  g.fillRect(0, 0, logicalW, logicalH);
  g.fillStyle = rgbToCss(accent);
  g.fillRect(8, 10, 42, 6);
  g.fillStyle = "rgba(148,163,184,0.55)";
  for (let row = 0; row < 5; row += 1) {
    const w = 34 + ((seed * 23 + row * 19) % 72);
    g.fillRect(8, 22 + row * 10, Math.min(110, w), 5);
  }
  return sharpenCanvasTexture(kit.canvasTexture(c), maxAnisotropy);
}

/** Balãozinho minimalista de "pensando / conversando" (• • • azul ou ! vermelho), sem texto poluindo a torre. */
function makeThinkingBubbleTexture(
  kit: Kit,
  kind: "working" | "error",
  maxAnisotropy = 8
): THREE.CanvasTexture {
  const logicalW = 96;
  const logicalH = 66;
  const c = canvasOf(logicalW * 2, logicalH * 2);
  const g = c.getContext("2d")!;
  g.scale(2, 2);

  const isErr = kind === "error";
  const fill = isErr ? "rgba(239, 68, 68, 0.92)" : "rgba(59, 130, 246, 0.92)";
  const stroke = isErr ? "#fca5a5" : "#93c5fd";

  const x = 10;
  const y = 8;
  const w = 76;
  const h = 42;
  const r = 16;

  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + w * 0.56, y + h);
  g.lineTo(x + w * 0.46, y + h + 11);
  g.lineTo(x + w * 0.39, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();

  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = stroke;
  g.lineWidth = 2.5;
  g.stroke();

  g.fillStyle = "#ffffff";
  if (isErr) {
    g.font = "800 26px -apple-system, BlinkMacSystemFont, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("!", x + w / 2, y + h / 2 + 1);
  } else {
    for (const dx of [-15, 0, 15]) {
      g.beginPath();
      g.arc(x + w / 2 + dx, y + h / 2, 4.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  return sharpenCanvasTexture(kit.canvasTexture(c), maxAnisotropy);
}

/** Planta estilo LEGO / Voxel em blocos empilhados. */
function buildVoxelPlantProp(kit: Kit, p: FloorPalette, matSteel: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.42, 0.36, 0.42)), matSteel);
  pot.position.y = 0.18;
  pot.castShadow = true;
  g.add(pot);

  const trunk = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.12, 0.24, 0.12)), kit.matte([0.36, 0.24, 0.15], { roughness: 0.8 }));
  trunk.position.y = 0.44;
  g.add(trunk);

  const leafA = kit.matte(p.lamp.green, { roughness: 0.7 });
  const leafB = kit.matte([p.lamp.green[0] * 0.76, p.lamp.green[1] * 0.76, p.lamp.green[2] * 0.76], { roughness: 0.74 });
  const tiers: Array<[number, number, number, number]> = [
    [0.48, 0.2, 0.48, 0.62],
    [0.34, 0.18, 0.34, 0.8],
    [0.18, 0.14, 0.18, 0.94],
  ];
  tiers.forEach(([w, h, d, y], i) => {
    const blk = new THREE.Mesh(kit.own(new THREE.BoxGeometry(w, h, d)), i % 2 === 0 ? leafA : leafB);
    blk.position.y = y;
    blk.castShadow = true;
    g.add(blk);
  });
  return g;
}

/** Estação de trabalho em blocos LEGO/Voxel (mesa, cadeira, monitor aceso, teclado e caneca). */
function buildWorkstationUnit(
  kit: Kit,
  matWood: THREE.Material,
  matSteel: THREE.Material,
  matChrome: THREE.Material,
  matLeather: THREE.Material,
  matPaper: THREE.Material,
  screenMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  const top = new THREE.Mesh(kit.own(new THREE.BoxGeometry(1.06, 0.08, 0.62)), matWood);
  top.position.set(0, 0.62, 0.38);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  for (const lx of [-0.46, 0.46]) {
    const leg = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.08, 0.58, 0.54)), matSteel);
    leg.position.set(lx, 0.29, 0.38);
    leg.castShadow = true;
    g.add(leg);
  }

  const stand = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.1, 0.14, 0.08)), matChrome);
  stand.position.set(0, 0.72, 0.52);
  g.add(stand);

  const bezel = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.54, 0.32, 0.06)), matSteel);
  bezel.position.set(0, 0.88, 0.52);
  bezel.castShadow = true;
  g.add(bezel);

  const display = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(0.46, 0.24)), screenMat);
  display.position.set(0, 0.88, 0.488);
  display.rotation.y = Math.PI;
  g.add(display);

  const kb = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.34, 0.025, 0.12)), matSteel);
  kb.position.set(-0.04, 0.67, 0.28);
  g.add(kb);

  const mug = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.075, 0.08, 0.075)), matPaper);
  mug.position.set(0.36, 0.7, 0.28);
  g.add(mug);

  const base = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.38, 0.05, 0.38)), matChrome);
  base.position.set(0, 0.025, -0.14);
  g.add(base);
  const stem = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.08, 0.28, 0.08)), matSteel);
  stem.position.set(0, 0.18, -0.14);
  g.add(stem);
  const seat = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.44, 0.08, 0.42)), matLeather);
  seat.position.set(0, 0.34, -0.14);
  seat.castShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.44, 0.46, 0.08)), matLeather);
  back.position.set(0, 0.58, -0.32);
  back.castShadow = true;
  g.add(back);

  return g;
}

function buildBoardChair(
  kit: Kit,
  matLeather: THREE.Material,
  matSteel: THREE.Material,
  matChrome: THREE.Material
): THREE.Group {
  const chair = new THREE.Group();
  const base = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.4, 0.05, 0.4)), matChrome);
  base.position.y = 0.025;
  chair.add(base);
  const stem = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.08, 0.3, 0.08)), matSteel);
  stem.position.y = 0.18;
  chair.add(stem);
  const seat = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.48, 0.09, 0.46)), matLeather);
  seat.position.y = 0.36;
  seat.castShadow = true;
  chair.add(seat);
  const back = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.46, 0.54, 0.09)), matLeather);
  back.position.set(0, 0.64, -0.2);
  back.castShadow = true;
  chair.add(back);
  return chair;
}

/**
 * Mesa baixa expositora "Missão Mônaco" para a Sala da Diretoria (5F Conselho):
 * - Capacete inspirado no Ayrton Senna ("Príncipe de Mônaco": amarelo, faixas verde/azul e viseira escura)
 * - Mini F1 clássico de Mônaco (vermelho/branco, asas dianteira/traseira e 4 rodas)
 * - Mini Iate de Mônaco sobre base acrílica azul Mediterrâneo (casco branco, deck teca e cabine envidraçada)
 */
function buildMonacoDisplayTable(
  kit: Kit,
  matWood: THREE.Material,
  matSteel: THREE.Material,
  matChrome: THREE.Material,
  matAccent: THREE.Material,
  darkFactoryMode: boolean
): { group: THREE.Group; hitMesh: THREE.Mesh; sennaHelmet: THREE.Group } {
  const g = new THREE.Group();

  // Mesa baixa / credenza minimalista alongada no eixo Z (lateral esquerda da sala 5F)
  const tableW = 0.86;
  const tableL = 2.38;
  const topY = 0.56;

  const top = new THREE.Mesh(kit.own(new THREE.BoxGeometry(tableW, 0.065, tableL)), matWood);
  top.position.set(0, topY, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Friso dourado Mônaco na borda frontal (+X, voltada para a mesa do Conselho)
  const goldBar = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.025, 0.032, tableL + 0.01)), matAccent);
  goldBar.position.set(tableW / 2 + 0.005, topY, 0);
  g.add(goldBar);

  // Prateleira inferior + 4 pernas esguias de aço escuro
  const shelf = new THREE.Mesh(kit.own(new THREE.BoxGeometry(tableW - 0.14, 0.035, tableL - 0.2)), matSteel);
  shelf.position.set(0, 0.2, 0);
  shelf.receiveShadow = true;
  g.add(shelf);

  for (const lx of [-tableW / 2 + 0.07, tableW / 2 - 0.07]) {
    for (const lz of [-tableL / 2 + 0.1, tableL / 2 - 0.1]) {
      const leg = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.06, topY - 0.03, 0.06)), matSteel);
      leg.position.set(lx, (topY - 0.03) / 2, lz);
      leg.castShadow = true;
      g.add(leg);
    }
  }

  const matBlack = kit.matte([0.08, 0.09, 0.12], { roughness: 0.35 });
  const matWhite = kit.matte([0.96, 0.97, 0.99], { roughness: 0.32 });
  const matGold = kit.matte([0.96, 0.78, 0.2], { roughness: 0.25, metalness: 0.55 });

  // ── 1. CAPACETE INSPIRADO NO AYRTON SENNA (PRÍNCIPE DE MÔNACO) ──
  const sennaPed = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.36, 0.055, 0.36)), matBlack);
  sennaPed.position.set(0.02, topY + 0.06, -0.74);
  sennaPed.castShadow = true;
  g.add(sennaPed);

  const sennaHelmet = new THREE.Group();
  sennaHelmet.position.set(0.02, topY + 0.21, -0.74);
  const matSennaYellow = kit.matte([0.98, 0.8, 0.08], { roughness: 0.24, metalness: 0.12 });
  const matSennaGreen = kit.matte([0.09, 0.64, 0.29], { roughness: 0.3 });
  const matSennaBlue = kit.matte([0.11, 0.31, 0.85], { roughness: 0.3 });
  const matVisor = kit.own(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      roughness: 0.08,
      metalness: 0.65,
      reflectivity: 0.95,
    })
  );

  const hShell = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.25, 0.23, 0.25)), matSennaYellow);
  hShell.castShadow = true;
  sennaHelmet.add(hShell);
  const hCrown = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.21, 0.045, 0.21)), matSennaYellow);
  hCrown.position.y = 0.135;
  sennaHelmet.add(hCrown);
  const hStripeGreen = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.262, 0.032, 0.262)), matSennaGreen);
  hStripeGreen.position.y = 0.025;
  sennaHelmet.add(hStripeGreen);
  const hStripeBlue = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.262, 0.03, 0.262)), matSennaBlue);
  hStripeBlue.position.y = -0.015;
  sennaHelmet.add(hStripeBlue);
  const hVisor = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.045, 0.088, 0.195)), matVisor);
  hVisor.position.set(0.118, 0.018, 0);
  sennaHelmet.add(hVisor);
  const hChin = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.05, 0.055, 0.22)), matSennaYellow);
  hChin.position.set(0.112, -0.072, 0);
  sennaHelmet.add(hChin);
  g.add(sennaHelmet);

  // ── 2. MINI CARRO DE F1 CLÁSSICO DE MÔNACO ──
  const f1 = new THREE.Group();
  f1.position.set(0.02, topY + 0.035, 0.0);
  f1.rotation.y = 0.26;
  const matF1Red = kit.matte([0.86, 0.15, 0.15], { roughness: 0.26, metalness: 0.18 });

  const f1Body = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.17, 0.075, 0.44)), matF1Red);
  f1Body.position.set(0, 0.068, 0);
  f1Body.castShadow = true;
  f1.add(f1Body);
  const f1WhiteCover = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.13, 0.06, 0.22)), matWhite);
  f1WhiteCover.position.set(0, 0.11, -0.05);
  f1.add(f1WhiteCover);
  const f1Nose = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.095, 0.05, 0.2)), matF1Red);
  f1Nose.position.set(0, 0.058, 0.28);
  f1.add(f1Nose);
  const f1FrontWing = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.32, 0.022, 0.085)), matWhite);
  f1FrontWing.position.set(0, 0.038, 0.34);
  f1.add(f1FrontWing);
  const f1RearWing = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.3, 0.026, 0.08)), matF1Red);
  f1RearWing.position.set(0, 0.175, -0.22);
  f1.add(f1RearWing);
  for (const sx of [-0.145, 0.145]) {
    const endplate = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.02, 0.12, 0.1)), matWhite);
    endplate.position.set(sx, 0.13, -0.22);
    f1.add(endplate);
  }
  const f1Cockpit = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.09, 0.04, 0.11)), matBlack);
  f1Cockpit.position.set(0, 0.115, 0.05);
  f1.add(f1Cockpit);
  for (const [wx, wz] of [
    [-0.14, 0.2],
    [0.14, 0.2],
    [-0.15, -0.17],
    [0.15, -0.17],
  ]) {
    const wheel = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.07, 0.095, 0.11)), matBlack);
    wheel.position.set(wx, 0.048, wz);
    wheel.castShadow = true;
    f1.add(wheel);
  }
  g.add(f1);

  // ── 3. MINI IATE DE MÔNACO SOBRE BASE AZUL MEDITERRÂNEO ──
  const yacht = new THREE.Group();
  yacht.position.set(0.0, topY + 0.035, 0.77);
  yacht.rotation.y = -0.14;

  const matSea = kit.own(
    new THREE.MeshPhysicalMaterial({
      color: darkFactoryMode ? 0x0284c7 : 0x0ea5e9,
      transparent: true,
      opacity: 0.65,
      roughness: 0.12,
      metalness: 0.05,
    })
  );
  const seaBase = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.42, 0.04, 0.74)), matSea);
  seaBase.position.y = 0.02;
  yacht.add(seaBase);

  const hullMain = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.24, 0.095, 0.54)), matWhite);
  hullMain.position.set(0, 0.088, -0.04);
  hullMain.castShadow = true;
  yacht.add(hullMain);
  const hullBow = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.15, 0.085, 0.18)), matWhite);
  hullBow.position.set(0, 0.092, 0.27);
  yacht.add(hullBow);
  const teakDeck = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.21, 0.02, 0.48)), matWood);
  teakDeck.position.set(0, 0.14, -0.02);
  yacht.add(teakDeck);
  const cabinGlass = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.18, 0.075, 0.28)), matVisor);
  cabinGlass.position.set(0, 0.185, -0.03);
  yacht.add(cabinGlass);
  const flybridge = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.2, 0.03, 0.26)), matWhite);
  flybridge.position.set(0, 0.235, -0.04);
  yacht.add(flybridge);
  const mast = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.025, 0.1, 0.025)), matGold);
  mast.position.set(0, 0.295, -0.06);
  yacht.add(mast);
  const radar = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.11, 0.018, 0.025)), matChrome);
  radar.position.set(0, 0.34, -0.06);
  yacht.add(radar);
  g.add(yacht);

  // Hitbox invisível para clicar na Mesa Mônaco e abrir o painel "Missão Mônaco" no telão 5F
  const hitMesh = new THREE.Mesh(
    kit.own(new THREE.BoxGeometry(1.05, 1.05, 2.55)),
    kit.own(new THREE.MeshBasicMaterial({ visible: false }))
  );
  hitMesh.position.set(0, 0.54, 0);
  g.add(hitMesh);

  return { group: g, hitMesh, sennaHelmet };
}

/** Semáforo de CI minimalista (vermelho / âmbar / verde) igual ao da Fábrica 3D. */
function buildCiSignalTower(
  kit: Kit,
  p: FloorPalette,
  matSteel: THREE.Material,
  state: "green" | "amber" | "red"
): { group: THREE.Group; amberMat: THREE.MeshStandardMaterial; greenMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(kit.own(new THREE.CylinderGeometry(0.032, 0.04, 1.02, 10)), matSteel);
  pole.position.y = 0.51;
  g.add(pole);

  const lampGeo = kit.own(new THREE.CylinderGeometry(0.07, 0.07, 0.11, 16));
  const makeLampMat = (rgb: Rgb, lit: boolean) =>
    kit.own(
      new THREE.MeshStandardMaterial({
        color: colour(lit ? rgb : ([rgb[0] * 0.35, rgb[1] * 0.35, rgb[2] * 0.35] as Rgb)),
        emissive: colour(rgb),
        emissiveIntensity: lit ? 1.55 : 0.05,
        roughness: 0.28,
      })
    );

  const greenMat = makeLampMat(p.lamp.green, state === "green");
  const amberMat = makeLampMat(p.lamp.amber, state === "amber");
  const redMat = makeLampMat(p.lamp.red, state === "red");

  const specs: Array<[THREE.MeshStandardMaterial, number]> = [
    [greenMat, 0.96],
    [amberMat, 1.09],
    [redMat, 1.22],
  ];
  for (const [mat, y] of specs) {
    const m = new THREE.Mesh(lampGeo, mat);
    m.position.y = y;
    g.add(m);
  }
  const cap = new THREE.Mesh(kit.own(new THREE.CylinderGeometry(0.078, 0.078, 0.035, 16)), matSteel);
  cap.position.y = 1.29;
  g.add(cap);
  return { group: g, amberMat, greenMat };
}

export function createHoldingTower3DComponent(ctx: Context) {
  const React = ctx.react;
  const h = React.createElement;

  return function HoldingTower3DCanvas(props: HoldingTower3DProps) {
    const hostRef = React.useRef<HTMLDivElement | null>(null);
    const mountRef = React.useRef<HTMLDivElement | null>(null);
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const pipVideoRef = React.useRef<HTMLVideoElement | null>(null);

    const [selection, setSelection] = React.useState<TowerSelection | null>(null);
    const [hoveredSlug, setHoveredSlug] = React.useState<string | null>(null);
    const [fitTick] = React.useState(0);
    const [darkFactoryMode, setDarkFactoryMode] = React.useState(true);
    const [explodedView, setExplodedView] = React.useState(false);
    const [isolateSelected, setIsolateSelected] = React.useState(false);
    const [isFullscreen, setIsFullscreen] = React.useState(false);
    const [isPipActive, setIsPipActive] = React.useState(false);
    const [demoPhase, setDemoPhase] = React.useState<number | null>(null);
    const [screenSlideTick, setScreenSlideTick] = React.useState(0);

    // Controle dos 3 modos de tela do telão por andar (0=Executivo, 1=Missão Mônaco, 2=Protocolo NIPs)
    const screenModesRef = React.useRef<Record<string, WallScreenSlideMode>>({});
    const screenSwitchersRef = React.useRef<Record<string, (nextMode?: WallScreenSlideMode) => WallScreenSlideMode>>({});

    // Refs de controle de câmera suave, camadas e simulação (preserva câmera entre updates ao vivo)
    const cameraStateRef = React.useRef<{ initialized: boolean; theta: number; phi: number; frustum: number; target: THREE.Vector3 }>({
      initialized: false,
      theta: 0.66,
      phi: 1.02,
      frustum: 15.8,
      target: new THREE.Vector3(0, 6.2, 0),
    });
    const desiredTargetRef = React.useRef<THREE.Vector3>(new THREE.Vector3(0, 6.2, 0));
    const desiredFrustumRef = React.useRef<number>(15.8);
    const desiredPhiRef = React.useRef<number | null>(null);
    const explodedRef = React.useRef<boolean>(false);
    const isolateRef = React.useRef<boolean>(false);
    const selectedSlugRef = React.useRef<string | null>(null);
    const hoveredSlugRef = React.useRef<string | null>(null);
    const demoPhaseRef = React.useRef<number | null>(null);
    const demoStartedAtRef = React.useRef<number>(0);
    explodedRef.current = explodedView;
    isolateRef.current = isolateSelected;
    selectedSlugRef.current = selection?.floor.slug || null;
    hoveredSlugRef.current = hoveredSlug;
    demoPhaseRef.current = demoPhase;

    // Avança automaticamente os 5 atos do modo "▶ Simular" na Torre
    React.useEffect(() => {
      if (demoPhase === null) return;
      demoStartedAtRef.current = performance.now();
      const delay = TOWER_DEMO_STEP_MS[demoPhase - 1] ?? 4500;
      const timer = window.setTimeout(() => {
        setDemoPhase((cur) => {
          if (cur === null) return null;
          return cur < 5 ? cur + 1 : null;
        });
      }, delay);
      return () => window.clearTimeout(timer);
    }, [demoPhase]);

    const floors = React.useMemo<HoldingTowerFloorInfo[]>(() => {
      const byPk = props.telemetry?.byPubkey || {};
      const crew = props.liveCrew || [];
      // Apenas tarefas ativas (em progresso ou backlog), sem misturar cards antigos já concluídos de recent
      const activeItems = props.status
        ? [...(props.status.inProgress || []), ...(props.status.backlog || [])]
        : [];

      const empresas =
        props.holding?.empresas && props.holding.empresas.length > 0
          ? props.holding.empresas
          : [
              { slug: "orgfy", nome: "OrgFy Core", estagio: "operacional", agentesTotal: 16, agentesProntos: 16 },
              { slug: "lumen-iptv", nome: "Lumen IPTV", estagio: "operacional", agentesTotal: 6, agentesProntos: 6 },
              { slug: "saas-tributario", nome: "SaaS Tributário", estagio: "planejado", agentesTotal: 0, agentesProntos: 0 },
            ];

      const subsidiaryFloors: HoldingTowerFloorInfo[] = empresas.map((emp: any) => {
        const slugLower = String(emp.slug || "").toLowerCase();
        const empCanal = String(emp.canal || "").trim().toLowerCase();
        const manifestAgents: any[] = Array.isArray(emp.agentes) ? emp.agentes : [];

        let workingCount = 0;
        let errorCount = 0;
        const resolvedAgents =
          manifestAgents.length > 0
            ? manifestAgents.map((ma: any) => {
                const maName = String(ma.name || "Agente");
                const maPk = String(ma.pubkey || "").trim().toLowerCase();
                const liveMatch = crew.find(
                  (c) =>
                    (maPk && c.pubkey && c.pubkey.toLowerCase() === maPk) ||
                    c.name.toLowerCase() === maName.toLowerCase()
                );
                const pk = (liveMatch?.pubkey || maPk || "").toLowerCase();
                const rawTurn = pk ? byPk[pk] : undefined;
                const turn =
                  rawTurn && (!empCanal || !rawTurn.channelId || rawTurn.channelId.toLowerCase() === empCanal)
                    ? rawTurn
                    : undefined;
                const isErr = turn?.state === "error";
                const isWork = Boolean(turn && !isErr);
                if (isErr) errorCount += 1;
                if (isWork) workingCount += 1;
                return {
                  key: liveMatch?.key,
                  pubkey: pk || undefined,
                  name: maName,
                  role: String(ma.papel || liveMatch?.model || ma.model || "agente"),
                  picture: liveMatch?.picture,
                  stepLabel: turn?.stepLabel,
                  turn,
                  status: (isErr ? "error" : isWork ? "working" : liveMatch ? "active" : "planned") as
                    | "active"
                    | "working"
                    | "planned"
                    | "error",
                };
              })
            : crew
                .filter((a) => {
                  const n = a.name.toLowerCase();
                  if (slugLower === "orgfy") return n.startsWith("orgfy") && !n.includes("iris");
                  if (slugLower.includes("lumen")) return n.includes("lumen");
                  return n.includes(slugLower);
                })
                .map((a) => {
                  const rawTurn = a.pubkey ? byPk[a.pubkey.toLowerCase()] : undefined;
                  const turn =
                    rawTurn && (!empCanal || !rawTurn.channelId || rawTurn.channelId.toLowerCase() === empCanal)
                      ? rawTurn
                      : undefined;
                  const isErr = turn?.state === "error";
                  const isWork = Boolean(turn && !isErr);
                  if (isErr) errorCount += 1;
                  if (isWork) workingCount += 1;
                  return {
                    key: a.key,
                    pubkey: a.pubkey,
                    name: a.name,
                    role: a.model,
                    picture: a.picture,
                    stepLabel: turn?.stepLabel,
                    turn,
                    status: (isErr ? "error" : isWork ? "working" : "active") as "active" | "working" | "planned" | "error",
                  };
                });

        const agents = resolvedAgents;

        const packets: TowerLivePacket[] = [];
        if (slugLower === String(props.activeTenant || "").toLowerCase()) {
          for (const it of activeItems.slice(0, 6)) {
            const st: TowerLivePacket["stage"] =
              it.stage === "failed" || it.stage === "reverted"
                ? "failed"
                : it.stage === "verifying" || it.stage === "watching"
                ? "verifying"
                : it.stage === "building"
                ? "building"
                : it.stage === "merged"
                ? "merged"
                : "intake";
            packets.push({
              id: it.id,
              label: it.title,
              stage: st,
              detail: it.note || it.reason || it.step || it.stage,
              floorSlug: emp.slug,
              workItem: it,
            });
          }
        } else {
          // Também reflete PRs/cards abertos nos demais andares da Holding sem precisar trocar de empresa
          const otherPrs = Math.min(3, Number(emp.prsAbertos ?? emp.emRevisao ?? 0));
          for (let i = 0; i < otherPrs; i += 1) {
            packets.push({
              id: `${emp.slug}-pr-${i + 1}`,
              label: `PR #${i + 1} em revisão (${emp.nome || emp.slug})`,
              stage: "verifying",
              detail: "Revisão L-01 / CI na esteira",
              floorSlug: emp.slug,
            });
          }
        }
        for (const ag of agents) {
          if (ag.turn && packets.length < 6) {
            packets.push({
              id: `turn-${ag.pubkey || ag.name}`,
              label: `${ag.name}: ${ag.turn.stepLabel || "executando"}`,
              stage: ag.turn.state === "error" ? "failed" : "turn",
              detail: ag.turn.toolName ? `Tool: ${ag.turn.toolName}` : "Turno ao vivo no Buzz",
              floorSlug: emp.slug,
              turn: ag.turn,
            });
          }
        }

        const openPrsCount =
          slugLower === String(props.activeTenant || "").toLowerCase()
            ? props.status?.wip?.openPrs ?? 0
            : Number(emp.prsAbertos ?? emp.emRevisao ?? 0);
        const openIssuesCount =
          slugLower === String(props.activeTenant || "").toLowerCase()
            ? props.status?.backlog?.length ?? 0
            : Number(emp.abertas ?? 0);

        return {
          slug: emp.slug,
          nome: emp.nome || emp.slug,
          estagio: emp.estagio || "operacional",
          tipoUnidade: emp.tipoUnidade || (emp.nivel === "shared_service" ? "shared_service" : emp.nivel === "core" ? "platform_engineering" : "subsidiary"),
          pipelineType: emp.pipelineType,
          agentesCount: agents.length || emp.agentesTotal || 0,
          workingCount,
          errorCount,
          openPrsCount,
          openIssuesCount,
          specsfyHealth: {
            specsfyComplete: Number(emp.specsCompletas ?? emp.specs_complete ?? (slugLower === "orgfy" ? 11 : 0)),
            specsfyTotal: Number(emp.specsTotal ?? emp.specs_total ?? (slugLower === "orgfy" ? 22 : 0)),
          },
          packets,
          agents:
            agents.length > 0
              ? agents
              : emp.estagio === "planejado"
              ? [{ name: `${emp.nome} PO`, status: "planned" as const }]
              : [{ name: `${emp.nome} Dev`, status: "active" as const }],
        };
      });

      const propSeats = Array.isArray(props.boardroomSeats) ? props.boardroomSeats : [];
      const seenBoardPk = new Set<string>();
      const boardCrew: typeof crew = [];
      if (propSeats.length > 0) {
        for (const s of propSeats) {
          const pk = String(s.pubkey || "").trim().toLowerCase();
          const nm = String(s.displayName || s.name || "").trim();
          const dedup = pk || nm.toLowerCase();
          if (!dedup || seenBoardPk.has(dedup)) continue;
          seenBoardPk.add(dedup);
          const matched = crew.find((a) => (pk && a.pubkey?.toLowerCase() === pk) || (nm && a.name.toLowerCase() === nm.toLowerCase()));
          boardCrew.push(
            matched || {
              key: s.agentKey || s.id || nm.toLowerCase().replace(/\s+/g, "-"),
              name: nm || "Conselheiro",
              pubkey: s.pubkey,
              picture: s.picture,
              model: s.role || "Conselho",
            } as any
          );
        }
      } else {
        for (const a of crew.filter((x) => /iris|conselho|or[aá]culo/i.test(x.name))) {
          const dedup = (a.pubkey || a.name).toLowerCase();
          if (seenBoardPk.has(dedup)) continue;
          seenBoardPk.add(dedup);
          boardCrew.push(a);
        }
      }
      // Garante OrgFy Iris na cabeceira (índice 0)
      boardCrew.sort((a, b) => (/iris/i.test(a.name) ? -1 : /iris/i.test(b.name) ? 1 : 0));
      let boardWork = 0;
      let boardErr = 0;
      const boardAgents =
        boardCrew.length > 0
          ? boardCrew.slice(0, 12).map((a) => {
              const turn = a.pubkey ? byPk[a.pubkey.toLowerCase()] : undefined;
              const isErr = turn?.state === "error";
              const isWork = Boolean(turn && !isErr);
              if (isErr) boardErr += 1;
              if (isWork) boardWork += 1;
              return {
                key: a.key,
                pubkey: a.pubkey,
                name: a.name,
                role: a.model,
                picture: a.picture,
                stepLabel: turn?.stepLabel,
                turn,
                status: (isErr ? "error" : isWork ? "working" : "active") as "active" | "working" | "planned" | "error",
              };
            })
          : [
              { name: "OrgFy Iris", role: "CEO Master", status: "active" as const },
              { name: "Conselho CTO", role: "CTO", status: "active" as const },
              { name: "Conselho CRO", role: "CRO", status: "active" as const },
              { name: "Conselho CPO", role: "CPO", status: "active" as const },
              { name: "Conselho COO", role: "COO", status: "active" as const },
              { name: "Conselho CGO", role: "CGO", status: "active" as const },
            ];

      const penthouse: HoldingTowerFloorInfo = {
        slug: "board",
        nome: "Conselho da Holding & Iris",
        estagio: "cobertura",
        isBoard: true,
        agentesCount: boardAgents.length,
        workingCount: boardWork,
        errorCount: boardErr,
        openPrsCount: 0,
        openIssuesCount: 0,
        packets: [],
        agents: boardAgents,
      };

      // Ordem de importância (de cima para baixo): Conselho (topo) -> OrgFy Core -> Serviços Compartilhados (Growth Studio) -> subsidiárias operacionais -> congeladas/planejadas
      const floorPriority = (f: HoldingTowerFloorInfo): number => {
        const s = f.slug.toLowerCase();
        if (s === "orgfy" || f.tipoUnidade === "platform_engineering") return 100;
        if (f.tipoUnidade === "shared_service" || s === "growth-studio") return 60;
        if (f.estagio === "operacional") return 20;
        return 0;
      };
      const orderedSubsidiaries = [...subsidiaryFloors].sort((a, b) => floorPriority(a) - floorPriority(b));

      return [...orderedSubsidiaries, penthouse];
    }, [props.holding, props.status, props.liveCrew, props.telemetry, props.activeTenant]);

    const demoTargetFloorIdx = React.useMemo(() => {
      const byActive = floors.findIndex((f) => !f.isBoard && f.slug.toLowerCase() === String(props.activeTenant || "").toLowerCase());
      if (byActive >= 0) return byActive;
      const byLumen = floors.findIndex((f) => !f.isBoard && f.slug.toLowerCase().includes("lumen"));
      return byLumen >= 0 ? byLumen : 0;
    }, [floors, props.activeTenant]);
    const demoTargetFloorName = floors[demoTargetFloorIdx]?.nome || "Lumen IPTV";

    const protoSig = props.holding?.protocolSummary
      ? `${props.holding.protocolSummary.nip99Total}:${props.holding.protocolSummary.nip89Total}:${props.holding.protocolSummary.intercompanyActive}/${props.holding.protocolSummary.intercompanyTotal}`
      : "0";
    const floorsSignature = `${floors
      .map((f) => `${f.slug}:${f.workingCount}:${f.errorCount}:${f.agentesCount}:${f.packets.map((p) => `${p.id}:${p.stage}`).join(",")}`)
      .join("|")}||${protoSig}`;

    // ── PICTURE-IN-PICTURE (TELINHA FLUTUANTE ESTILO YOUTUBE FORA DO BUZZ) ──
    const handleTogglePiP = async () => {
      try {
        if ((document as any).pictureInPictureElement) {
          await (document as any).exitPictureInPicture();
          setIsPipActive(false);
          return;
        }
        const canvas = canvasRef.current;
        if (!canvas || typeof (canvas as any).captureStream !== "function") return;

        let video = pipVideoRef.current;
        if (!video) {
          video = document.createElement("video");
          video.muted = true;
          video.playsInline = true;
          video.style.position = "fixed";
          video.style.width = "1px";
          video.style.height = "1px";
          video.style.opacity = "0";
          video.style.pointerEvents = "none";
          document.body.appendChild(video);
          pipVideoRef.current = video;
          video.addEventListener("leavepictureinpicture", () => setIsPipActive(false));
        }

        const stream = (canvas as any).captureStream(30);
        video.srcObject = stream;
        await video.play();
        if (typeof (video as any).requestPictureInPicture === "function") {
          await (video as any).requestPictureInPicture();
          setIsPipActive(true);
        }
      } catch {
        setIsPipActive(false);
      }
    };

    React.useEffect(() => {
      return () => {
        if (pipVideoRef.current) {
          try {
            pipVideoRef.current.remove();
          } catch {}
          pipVideoRef.current = null;
        }
      };
    }, []);

    React.useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const palette = readPalette();
      const kit = new Kit();
      const width = Math.max(320, container.clientWidth || 780);
      const height = Math.max(320, container.clientHeight || 540);

      const bgHex = darkFactoryMode ? 0x0a0b0f : 0xeef2f7;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(bgHex);
      // Profundidade atmosférica sutil de maquete física de estúdio
      scene.fog = new THREE.FogExp2(bgHex, 0.0065);

      const FLOOR_H = TOWER_FLOOR_H;
      const totalH = floors.length * FLOOR_H;
      const defaultCenterY = Math.max(2.6, totalH * 0.46);
      const defaultFrustum = Math.max(14.0, totalH * 1.12);

      const savedCam = cameraStateRef.current;
      let theta = savedCam.initialized ? savedCam.theta : 0.66;
      let phi = savedCam.initialized ? savedCam.phi : 1.02;
      let frustum = savedCam.initialized ? savedCam.frustum : defaultFrustum;
      const target = savedCam.initialized ? savedCam.target.clone() : new THREE.Vector3(0, defaultCenterY, 0);
      if (!savedCam.initialized) {
        desiredTargetRef.current.set(0, defaultCenterY, 0);
        desiredFrustumRef.current = defaultFrustum;
        desiredPhiRef.current = null;
        savedCam.initialized = true;
        savedCam.theta = theta;
        savedCam.phi = phi;
        savedCam.frustum = frustum;
        savedCam.target.copy(target);
      }

      const aspect = width / height;
      const camera = new THREE.OrthographicCamera(
        (-frustum * aspect) / 2,
        (frustum * aspect) / 2,
        frustum / 2,
        -frustum / 2,
        0.1,
        180
      );

      const updateCamera = () => {
        const w = Math.max(320, container.clientWidth || width);
        const hh = Math.max(320, container.clientHeight || height);
        const asp = w / hh;
        camera.left = (-frustum * asp) / 2;
        camera.right = (frustum * asp) / 2;
        camera.top = frustum / 2;
        camera.bottom = -frustum / 2;
        const dist = 42;
        camera.position.set(
          target.x + dist * Math.sin(phi) * Math.sin(theta),
          target.y + dist * Math.cos(phi),
          target.z + dist * Math.sin(phi) * Math.cos(theta)
        );
        camera.lookAt(target);
        camera.updateProjectionMatrix();
        cameraStateRef.current.theta = theta;
        cameraStateRef.current.phi = phi;
        cameraStateRef.current.frustum = frustum;
        cameraStateRef.current.target.copy(target);
      };
      updateCamera();

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        });
      } catch {
        kit.dispose();
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = darkFactoryMode ? 1.24 : 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.innerHTML = "";
      container.appendChild(renderer.domElement);
      canvasRef.current = renderer.domElement;

      const maxAniso = renderer.capabilities.getMaxAnisotropy?.() || 8;
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(envScene, 0.04);
      scene.environment = envRT.texture;
      (scene as any).environmentIntensity = darkFactoryMode ? 0.32 : 0.8;
      envScene.dispose();

      const lights = new Lights();
      scene.add(lights.hemi, lights.sun, lights.sun.target);
      lights.set([{ x0: -7.5, x1: 7.5, y0: 0, y1: totalH + 2, z0: -5, z1: 5 }], palette, false);
      lights.hemi.intensity = darkFactoryMode ? 0.88 : 1.1;
      lights.sun.shadow.bias = -0.0005;
      lights.sun.shadow.normalBias = 0.02;

      if (!darkFactoryMode) {
        const dayFill = new THREE.DirectionalLight(0xffffff, 0.85);
        dayFill.position.set(-10, 20, 12);
        scene.add(dayFill);
      } else {
        const frontFill = new THREE.DirectionalLight(0xf1f5f9, 0.28);
        frontFill.position.set(12, totalH * 0.55, 16);
        scene.add(frontFill);
      }

      // Mesma paleta grafite/carvão da Fábrica 3D (palette.wall / palette.floor) para identidade visual unificada
      const factoryWallRgb: Rgb = darkFactoryMode ? palette.wall : [0.89, 0.91, 0.94];
      const factoryFloorRgb: Rgb = darkFactoryMode ? palette.floor : [0.46, 0.49, 0.54];
      const matPodium = kit.matte(darkFactoryMode ? [0.08, 0.085, 0.095] : [0.72, 0.75, 0.8], { roughness: 0.88 });
      const matSlab = kit.matte(darkFactoryMode ? factoryFloorRgb : [0.83, 0.85, 0.89], { roughness: 0.84 });
      const matFloorWood = kit.matte(darkFactoryMode ? [0.24, 0.2, 0.16] : [0.68, 0.57, 0.44], { roughness: 0.74 });
      const matFloorSlate = kit.matte(factoryFloorRgb, { roughness: 0.88 });
      const matWall = kit.matte(factoryWallRgb, { roughness: 0.88 });
      const matSteel = kit.matte(palette.steel, { roughness: 0.36, metalness: 0.55 });
      const matChrome = kit.matte(palette.chrome, { roughness: 0.18, metalness: 0.82 });
      const matWood = kit.matte(palette.wood, { roughness: 0.55 });
      const matLeather = kit.matte(darkFactoryMode ? [0.16, 0.18, 0.24] : [0.28, 0.31, 0.38], { roughness: 0.68 });
      const matPaper = kit.matte(palette.paper, { roughness: 0.42 });
      const matGlass = kit.own(
        new THREE.MeshPhysicalMaterial({
          color: darkFactoryMode ? 0x7dd3fc : 0x3b82f6,
          transparent: true,
          opacity: darkFactoryMode ? 0.16 : 0.22,
          roughness: 0.06,
          metalness: 0.08,
          reflectivity: 0.9,
        })
      );

      const floorW = 11.8;
      const floorD = 7.0;

      // ── PÓDIO BASEPLATE LEGO ARCHITECTURE (InstancedMesh = 1 draw call) ──
      const podium = new THREE.Mesh(kit.own(new THREE.BoxGeometry(floorW + 1.2, 0.55, floorD + 1.2)), matPodium);
      podium.position.set(0, -0.54, 0);
      podium.receiveShadow = true;
      scene.add(podium);

      const studPositions: number[] = [];
      for (let sx = -floorW / 2 - 0.3; sx <= floorW / 2 + 0.31; sx += 0.62) {
        studPositions.push(sx);
      }
      const studGeo = kit.own(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12));
      const studInstanced = new THREE.InstancedMesh(studGeo, matPodium, studPositions.length);
      const dummyStud = new THREE.Object3D();
      studPositions.forEach((sx, i) => {
        dummyStud.position.set(sx, -0.23, floorD / 2 + 0.32);
        dummyStud.updateMatrix();
        studInstanced.setMatrixAt(i, dummyStud.matrix);
      });
      studInstanced.instanceMatrix.needsUpdate = true;
      scene.add(studInstanced);

      // ── ELEVADOR PANORÂMICO DE DADOS ──
      const shaftX = -4.9;
      const shaftZ = -2.45;
      const shaft = new THREE.Mesh(kit.own(new THREE.BoxGeometry(1.1, totalH + 0.5, 1.1)), matGlass);
      shaft.position.set(shaftX, totalH / 2, shaftZ);
      scene.add(shaft);

      for (const sx of [-0.54, 0.54]) {
        for (const sz of [-0.54, 0.54]) {
          const rail = new THREE.Mesh(kit.own(new THREE.CylinderGeometry(0.032, 0.032, totalH + 0.65, 8)), matSteel);
          rail.position.set(shaftX + sx, totalH / 2, shaftZ + sz);
          scene.add(rail);
        }
      }

      // Cápsula dedicada do modo Simulação no elevador panorâmico (4F Conselho <-> Andar alvo)
      const demoElevGroup = new THREE.Group();
      const demoElevFrame = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.72, 0.38, 0.72)), matSteel);
      const demoElevCoreMat = kit.matte(palette.accent.reviewer, {
        roughness: 0.2,
        emissive: colour(palette.accent.reviewer),
        emissiveIntensity: 1.1,
      });
      const demoElevCore = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.56, 0.26, 0.56)), demoElevCoreMat);
      demoElevGroup.add(demoElevFrame, demoElevCore);
      demoElevGroup.visible = false;
      demoElevGroup.position.set(shaftX, 0, shaftZ);
      scene.add(demoElevGroup);

      const realElevatorEvents: Array<{
        packet: TowerLivePacket;
        floor: HoldingTowerFloorInfo;
        fromY: number;
        toY: number;
      }> = [];
      const topFloorY = (floors.length - 1) * FLOOR_H + 0.65;
      floors.forEach((f, fIdx) => {
        if (f.isBoard) return;
        for (const ag of f.agents) {
          if (ag.turn) {
            realElevatorEvents.push({
              packet: {
                id: `elev-${ag.pubkey || ag.name}`,
                label: `${ag.name} → Conselho`,
                stage: ag.turn.state === "error" ? "failed" : "turn",
                detail: ag.turn.stepLabel || "Telemetria ao vivo no Buzz",
                floorSlug: f.slug,
                turn: ag.turn,
              },
              floor: f,
              fromY: fIdx * FLOOR_H + 0.65,
              toY: topFloorY,
            });
          }
        }
      });

      const dataCapsules: Array<{
        mesh: THREE.Group;
        fromY: number;
        toY: number;
        speed: number;
        offset: number;
      }> = [];

      const hitTargets: THREE.Object3D[] = [];
      const selectionByHit = new WeakMap<THREE.Object3D, { sel: TowerSelection; focusPos: THREE.Vector3 }>();
      const screenActionByHit = new WeakMap<
        THREE.Object3D,
        { kind: "cycle_screen" | "monaco_table"; floor: HoldingTowerFloorInfo; focusPos: THREE.Vector3 }
      >();
      screenSwitchersRef.current = {};

      if (realElevatorEvents.length > 0) {
        realElevatorEvents.slice(0, 6).forEach((ev, i) => {
          const capRgb = stageColorRgb(ev.packet.stage, palette);
          const capGroup = new THREE.Group();
          const frame = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.68, 0.34, 0.68)), matSteel);
          capGroup.add(frame);
          const core = new THREE.Mesh(
            kit.own(new THREE.BoxGeometry(0.54, 0.24, 0.54)),
            kit.matte(capRgb, { roughness: 0.2, emissive: colour(capRgb), emissiveIntensity: 0.9 })
          );
          capGroup.add(core);
          capGroup.position.set(shaftX, ev.fromY, shaftZ);
          scene.add(capGroup);

          hitTargets.push(frame);
          selectionByHit.set(frame, {
            sel: { kind: "packet", packet: ev.packet, floor: ev.floor },
            focusPos: new THREE.Vector3(shaftX * 0.5, (ev.fromY + ev.toY) / 2, shaftZ * 0.5),
          });
          dataCapsules.push({
            mesh: capGroup,
            fromY: ev.fromY,
            toY: ev.toY,
            speed: 0.2 + (i % 3) * 0.05,
            offset: i / Math.max(1, realElevatorEvents.length),
          });
        });
      } else {
        const activeIdx = Math.max(0, floors.findIndex((f) => f.slug === props.activeTenant));
        const cabin = new THREE.Mesh(
          kit.own(new THREE.BoxGeometry(0.76, 0.9, 0.76)),
          kit.matte(palette.steel, { roughness: 0.35, metalness: 0.5 })
        );
        cabin.position.set(shaftX, activeIdx * FLOOR_H + 0.52, shaftZ);
        scene.add(cabin);
        const cabinLight = new THREE.Mesh(
          kit.own(new THREE.BoxGeometry(0.64, 0.08, 0.64)),
          kit.matte(palette.lane, { roughness: 0.2, emissive: colour(palette.lane), emissiveIntensity: 0.75 })
        );
        cabinLight.position.set(shaftX, activeIdx * FLOOR_H + 0.94, shaftZ);
        scene.add(cabinLight);
      }

      // ── CONSTRUÇÃO DE CADA ANDAR ──
      const floorEntries: Array<{
        slug: string;
        index: number;
        group: THREE.Group;
        edgeMat: THREE.LineBasicMaterial;
        ciAmberMat?: THREE.MeshStandardMaterial;
        ciGreenMat?: THREE.MeshStandardMaterial;
        portalMat?: THREE.MeshStandardMaterial;
      }> = [];
      const avatars: Array<{ handle: Avatar3DHandle; phase: number; working: boolean; error: boolean; floorIndex: number }> = [];
      const thinkingSprites: Array<{ sprite: THREE.Sprite; baseY: number; phase: number }> = [];
      const thinkingMatWorking = kit.own(
        new THREE.SpriteMaterial({
          map: makeThinkingBubbleTexture(kit, "working", maxAniso),
          transparent: true,
          depthWrite: false,
        })
      );
      const thinkingMatError = kit.own(
        new THREE.SpriteMaterial({
          map: makeThinkingBubbleTexture(kit, "error", maxAniso),
          transparent: true,
          depthWrite: false,
        })
      );
      const attachThinkingBubble = (
        parent: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        kind: "working" | "error",
        phase: number
      ) => {
        const sprite = new THREE.Sprite(kind === "error" ? thinkingMatError : thinkingMatWorking);
        sprite.position.set(x, y, z);
        sprite.scale.set(0.68, 0.46, 1);
        sprite.renderOrder = 10;
        parent.add(sprite);
        thinkingSprites.push({ sprite, baseY: y, phase });
      };
      const conveyorPackets: Array<{ mesh: THREE.Group; y: number; z: number; speed: number; offset: number }> = [];
      const warningBeacons: Array<{ mesh: THREE.Mesh; phase: number }> = [];
      const rackLeds: THREE.Mesh[] = [];
      const holoCores: THREE.Object3D[] = [];

      // Pacote + boneco mensageiro + confete (InstancedMesh = 1 draw call) para o modo Simulação no andar alvo
      let demoBeltPacket: THREE.Group | null = null;
      let demoCourier: { root: THREE.Group; handle: Avatar3DHandle; crate: THREE.Mesh } | null = null;
      let demoConfetti: { mesh: THREE.InstancedMesh; baseX: number; baseY: number; baseZ: number } | null = null;
      const CONFETTI_COUNT = 16;

      const sharedSlabGeo = kit.own(new THREE.BoxGeometry(floorW, 0.28, floorD));
      const sharedSlabEdgesGeo = kit.own(new THREE.EdgesGeometry(sharedSlabGeo));

      floors.forEach((floor, fIdx) => {
        const y0 = fIdx * FLOOR_H;
        const floorGroup = new THREE.Group();
        floorGroup.position.set(0, y0, 0);
        scene.add(floorGroup);

        const floorAccent: Rgb =
          floor.errorCount > 0
            ? [0.95, 0.3, 0.34]
            : floor.isBoard
            ? [0.96, 0.78, 0.24]
            : floor.tipoUnidade === "shared_service"
            ? [0.76, 0.42, 0.98]
            : floor.workingCount > 0
            ? palette.accent.reviewer
            : floor.estagio === "planejado" || floor.estagio === "congelado"
            ? [0.45, 0.5, 0.6]
            : palette.lane;

        const matAccent = kit.matte(floorAccent, {
          roughness: 0.28,
          emissive: colour(floorAccent),
          emissiveIntensity: darkFactoryMode ? 0.68 : 0.36,
        });

        if (darkFactoryMode) {
          const interiorLight = new THREE.PointLight(floor.isBoard ? 0xfff1d6 : 0xe0f2fe, 0.85, 11.5);
          interiorLight.position.set(0.5, FLOOR_H - 0.85, 0.5);
          floorGroup.add(interiorLight);
        }

        const slab = new THREE.Mesh(sharedSlabGeo, matSlab);
        slab.position.set(0, -0.14, 0);
        slab.receiveShadow = true;
        slab.castShadow = true;
        floorGroup.add(slab);

        const edgeMat = kit.own(
          new THREE.LineBasicMaterial({
            color: colour(floorAccent),
            transparent: true,
            opacity: darkFactoryMode ? 0.22 : 0.18,
          })
        );
        const slabEdges = new THREE.LineSegments(sharedSlabEdgesGeo, edgeMat);
        slabEdges.position.set(0, -0.14, 0);
        floorGroup.add(slabEdges);

        const floorEntry: (typeof floorEntries)[number] = {
          slug: floor.slug,
          index: fIdx,
          group: floorGroup,
          edgeMat,
        };
        floorEntries.push(floorEntry);

        const trimFront = new THREE.Mesh(kit.own(new THREE.BoxGeometry(floorW + 0.05, 0.075, 0.08)), matAccent);
        trimFront.position.set(0, -0.02, floorD / 2);
        floorGroup.add(trimFront);

        const trimRight = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.08, 0.075, floorD + 0.05)), matAccent);
        trimRight.position.set(floorW / 2, -0.02, 0);
        floorGroup.add(trimRight);

        const wallH = FLOOR_H - 0.3;
        const backWall = new THREE.Mesh(kit.own(new THREE.BoxGeometry(floorW, wallH, 0.2)), matWall);
        backWall.position.set(0, wallH / 2, -floorD / 2 + 0.1);
        backWall.receiveShadow = true;
        floorGroup.add(backWall);

        const leftWall = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.2, wallH, floorD)), matWall);
        leftWall.position.set(-floorW / 2 + 0.1, wallH / 2, 0);
        leftWall.receiveShadow = true;
        floorGroup.add(leftWall);

        const backCap = new THREE.Mesh(kit.own(new THREE.BoxGeometry(floorW + 0.04, 0.06, 0.24)), matSteel);
        backCap.position.set(0, wallH + 0.01, -floorD / 2 + 0.1);
        floorGroup.add(backCap);

        const rightGlass = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.05, wallH - 0.15, 3.4)), matGlass);
        rightGlass.position.set(floorW / 2 - 0.12, wallH / 2, -1.65);
        floorGroup.add(rightGlass);

        for (const [px, pz] of [
          [floorW / 2 - 0.14, -floorD / 2 + 0.14],
          [floorW / 2 - 0.14, 0.05],
          [floorW / 2 - 0.14, floorD / 2 - 0.14],
          [-floorW / 2 + 0.14, floorD / 2 - 0.14],
        ]) {
          const col = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.16, wallH, 0.16)), matSteel);
          col.position.set(px, wallH / 2, pz);
          col.castShadow = true;
          floorGroup.add(col);
        }

        const badgeTex = makeFloorBadgeTexture(kit, `${fIdx + 1}F`, floorAccent, maxAniso);
        const badgeMesh = new THREE.Mesh(
          kit.own(new THREE.PlaneGeometry(0.58, 0.34)),
          kit.own(new THREE.MeshBasicMaterial({ map: badgeTex }))
        );
        badgeMesh.position.set(floorW / 2 - 0.14, wallH - 0.38, floorD / 2 - 0.05);
        floorGroup.add(badgeMesh);

        // Posiciona o telão com folga generosa abaixo da laje do andar superior (sem corte na vista isométrica)
        const screenY = Math.min(2.12, wallH - 1.85);
        const screenBezel = new THREE.Mesh(kit.own(new THREE.BoxGeometry(4.35, 1.2, 0.1)), kit.matte(palette.sign, { roughness: 0.45 }));
        screenBezel.position.set(0.95, screenY, -floorD / 2 + 0.22);
        screenBezel.castShadow = true;
        floorGroup.add(screenBezel);

        const initialMode: WallScreenSlideMode = screenModesRef.current[floor.slug] ?? 0;
        const screenMat = kit.own(
          new THREE.MeshBasicMaterial({
            map: makeFloorWallScreenTexture(
              kit,
              fIdx + 1,
              floor,
              floorAccent,
              props.status,
              props.holding,
              initialMode,
              maxAniso
            ),
          })
        );
        const screenPlane = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(4.18, 1.08)), screenMat);
        screenPlane.position.set(0.95, screenY, -floorD / 2 + 0.275);
        floorGroup.add(screenPlane);

        // Troca dinâmica do telão em 1 clique (sem recriar WebGL)
        const switchFloorScreen = (forcedMode?: WallScreenSlideMode): WallScreenSlideMode => {
          const cur: WallScreenSlideMode = screenModesRef.current[floor.slug] ?? 0;
          const next: WallScreenSlideMode = forcedMode !== undefined ? forcedMode : (((cur + 1) % 4) as WallScreenSlideMode);
          screenModesRef.current[floor.slug] = next;
          const prevTex = screenMat.map;
          screenMat.map = makeFloorWallScreenTexture(
            kit,
            fIdx + 1,
            floor,
            floorAccent,
            props.status,
            props.holding,
            next,
            maxAniso
          );
          screenMat.needsUpdate = true;
          if (prevTex) prevTex.dispose();
          setScreenSlideTick((v) => v + 1);
          return next;
        };
        screenSwitchersRef.current[floor.slug] = switchFloorScreen;
        hitTargets.push(screenPlane);
        screenActionByHit.set(screenPlane, {
          kind: "cycle_screen",
          floor,
          focusPos: new THREE.Vector3(0.95, y0 + 1.45, -1.2),
        });

        if (floor.errorCount > 0) {
          const beacon = new THREE.Mesh(
            kit.own(new THREE.BoxGeometry(0.24, 0.26, 0.24)),
            kit.matte([0.98, 0.24, 0.28], { roughness: 0.2, emissive: 0xef4444, emissiveIntensity: 1.2 })
          );
          beacon.position.set(floorW / 2 - 0.7, 0.14, floorD / 2 - 0.65);
          floorGroup.add(beacon);
          warningBeacons.push({ mesh: beacon, phase: fIdx * 1.1 });
        }

        const cornerPlant = buildVoxelPlantProp(kit, palette, matSteel);
        cornerPlant.position.set(floorW / 2 - 0.85, 0, -floorD / 2 + 0.85);
        floorGroup.add(cornerPlant);

        if (floor.isBoard) {
          // Mesa baixa expositora "Missão Mônaco" na lateral esquerda (zona equivalente ao rack dos demais andares)
          const monacoDisplay = buildMonacoDisplayTable(kit, matWood, matSteel, matChrome, matAccent, darkFactoryMode);
          monacoDisplay.group.position.set(-4.72, 0, 0.82);
          floorGroup.add(monacoDisplay.group);
          hitTargets.push(monacoDisplay.hitMesh);
          screenActionByHit.set(monacoDisplay.hitMesh, {
            kind: "monaco_table",
            floor,
            focusPos: new THREE.Vector3(-2.6, y0 + 1.0, 0.55),
          });

          const rug = new THREE.Mesh(
            kit.own(new THREE.BoxGeometry(8.2, 0.025, 4.7)),
            kit.matte(darkFactoryMode ? [0.19, 0.21, 0.28] : [0.84, 0.83, 0.8], { roughness: 0.95 })
          );
          rug.position.set(0.6, 0.012, 0.25);
          rug.receiveShadow = true;
          floorGroup.add(rug);

          for (const rz of [-2.1, 2.6]) {
            const rugLine = new THREE.Mesh(kit.own(new THREE.BoxGeometry(8.24, 0.016, 0.045)), matAccent);
            rugLine.position.set(0.6, 0.024, rz);
            floorGroup.add(rugLine);
          }

          const tableFrame = new THREE.Mesh(kit.own(new THREE.BoxGeometry(4.9, 0.08, 2.08)), matSteel);
          tableFrame.position.set(0.6, 0.72, 0.25);
          tableFrame.castShadow = true;
          floorGroup.add(tableFrame);

          const tableTop = new THREE.Mesh(kit.own(new THREE.BoxGeometry(4.76, 0.07, 1.94)), matWood);
          tableTop.position.set(0.6, 0.79, 0.25);
          tableTop.castShadow = true;
          tableTop.receiveShadow = true;
          floorGroup.add(tableTop);

          const inlay = new THREE.Mesh(kit.own(new THREE.BoxGeometry(3.1, 0.015, 0.07)), matAccent);
          inlay.position.set(0.6, 0.835, 0.25);
          floorGroup.add(inlay);

          for (const lx of [-0.95, 2.15]) {
            const ped = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.22, 0.68, 0.95)), matSteel);
            ped.position.set(lx, 0.34, 0.25);
            ped.castShadow = true;
            floorGroup.add(ped);
          }

          const holoGroup = new THREE.Group();
          holoGroup.position.set(0.6, 1.56, 0.25);
          const holo = new THREE.Mesh(
            kit.own(new THREE.OctahedronGeometry(0.32, 0)),
            kit.own(new THREE.MeshBasicMaterial({ color: colour(floorAccent), wireframe: true, transparent: true, opacity: 0.82 }))
          );
          holoGroup.add(holo);
          const holoRing = new THREE.Mesh(
            kit.own(new THREE.TorusGeometry(0.46, 0.014, 8, 28)),
            kit.own(new THREE.MeshBasicMaterial({ color: colour(palette.accent.reviewer), transparent: true, opacity: 0.55 }))
          );
          holoRing.rotation.x = Math.PI / 2;
          holoGroup.add(holoRing);
          floorGroup.add(holoGroup);
          holoCores.push(holoGroup);

          const totalSeats = Math.max(6, Math.min(12, floor.agents.length));
          const sideCount = Math.ceil(Math.max(0, totalSeats - 2) / 2);
          const xStart = -1.25;
          const xEnd = 2.45;
          const slots: Array<{ pos: [number, number, number]; rotY: number; lap: [number, number, number] }> = [
            // Cabeceira esquerda (OrgFy Iris)
            { pos: [-2.45, 0, 0.25], rotY: Math.PI / 2, lap: [-1.45, 0.83, 0.25] },
          ];
          // Lado superior (fundo) e inferior (frente) espelhando a Sala 3D
          for (let i = 0; i < sideCount; i++) {
            const frac = sideCount === 1 ? 0.5 : i / (sideCount - 1);
            const sx = xStart + (xEnd - xStart) * frac;
            slots.push({ pos: [sx, 0, -1.32], rotY: 0, lap: [sx, 0.83, -0.5] });
          }
          for (let i = 0; i < sideCount; i++) {
            const frac = sideCount === 1 ? 0.5 : i / (sideCount - 1);
            const sx = xStart + (xEnd - xStart) * frac;
            slots.push({ pos: [sx, 0, 1.82], rotY: Math.PI, lap: [sx, 0.83, 1.0] });
          }
          // Cabeceira direita (para 10-12 assentos)
          slots.push({ pos: [3.25, 0, 0.25], rotY: -Math.PI / 2, lap: [2.5, 0.83, 0.25] });
          floor.agents.slice(0, slots.length).forEach((ag, idx) => {
            const slot = slots[idx];
            const seatWrap = new THREE.Group();
            seatWrap.position.set(...slot.pos);
            seatWrap.rotation.y = slot.rotY;
            seatWrap.add(buildBoardChair(kit, matLeather, matSteel, matChrome));

            const av = buildCustomAvatar3D(kit, palette, ag, { seatHeight: 0.4, scale: 0.96, showPortraitMedallion: false });
            seatWrap.add(av.root);
            floorGroup.add(seatWrap);

            const lap = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.36, 0.025, 0.24)), matSteel);
            lap.position.set(...slot.lap);
            lap.rotation.y = slot.rotY;
            floorGroup.add(lap);

            if (ag.status === "working") {
              const curve = new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(slot.pos[0], 1.15, slot.pos[2]),
                new THREE.Vector3((slot.pos[0] + 0.6) * 0.5, 1.9, (slot.pos[2] + 0.25) * 0.5),
                new THREE.Vector3(0.6, 1.56, 0.25)
              );
              const beam = new THREE.Mesh(
                kit.own(new THREE.TubeGeometry(curve, 18, 0.016, 6, false)),
                kit.own(new THREE.MeshBasicMaterial({ color: colour(palette.accent.reviewer), transparent: true, opacity: 0.68 }))
              );
              floorGroup.add(beam);
            }

            if (ag.status === "working" || ag.status === "error") {
              attachThinkingBubble(floorGroup, slot.pos[0], 1.78, slot.pos[2], ag.status, idx * 1.15);
            }

            const aHit = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.85, 1.35, 0.85)), kit.own(new THREE.MeshBasicMaterial({ visible: false })));
            aHit.position.set(0, 0.68, 0);
            seatWrap.add(aHit);
            hitTargets.push(aHit);
            selectionByHit.set(aHit, {
              sel: { kind: "agent", agent: ag, floor },
              focusPos: new THREE.Vector3(slot.pos[0], y0 + 0.9, slot.pos[2]),
            });

            avatars.push({ handle: av, phase: idx * 0.95, working: ag.status === "working", error: ag.status === "error", floorIndex: fIdx });
          });
        } else if (floor.estagio === "planejado" && floor.agents.length <= 2) {
          const blueprintFloor = new THREE.Mesh(
            kit.own(new THREE.BoxGeometry(8.8, 0.025, 4.8)),
            kit.matte(darkFactoryMode ? [0.12, 0.17, 0.28] : [0.76, 0.83, 0.94], { roughness: 0.9 })
          );
          blueprintFloor.position.set(0.6, 0.012, 0.25);
          floorGroup.add(blueprintFloor);

          const draftTable = new THREE.Mesh(kit.own(new THREE.BoxGeometry(2.6, 0.08, 1.3)), matWood);
          draftTable.position.set(0.4, 0.72, 0.1);
          draftTable.castShadow = true;
          floorGroup.add(draftTable);
          for (const lx of [-1.05, 1.05]) {
            const leg = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.1, 0.7, 1.1)), matSteel);
            leg.position.set(0.4 + lx, 0.35, 0.1);
            floorGroup.add(leg);
          }
          const roll = new THREE.Mesh(kit.own(new THREE.CylinderGeometry(0.055, 0.055, 0.75, 12)), kit.matte(palette.blueprint, { roughness: 0.5 }));
          roll.rotation.z = Math.PI / 2;
          roll.position.set(0.4, 0.81, 0.1);
          floorGroup.add(roll);

          floor.agents.slice(0, 2).forEach((ag, idx) => {
            const av = buildCustomAvatar3D(kit, palette, ag, { seatHeight: 0.02, scale: 0.92, showPortraitMedallion: false });
            av.root.position.set(-1.4 + idx * 1.4, 0, 0.1);
            av.root.rotation.y = Math.PI / 2;
            floorGroup.add(av.root);
            avatars.push({ handle: av, phase: fIdx * 1.4 + idx, working: false, error: false, floorIndex: fIdx });
          });
        } else {
          const workZone = new THREE.Mesh(kit.own(new THREE.BoxGeometry(9.2, 0.022, 3.0)), matFloorWood);
          workZone.position.set(0.85, 0.011, -1.1);
          workZone.receiveShadow = true;
          floorGroup.add(workZone);

          const beltZone = new THREE.Mesh(kit.own(new THREE.BoxGeometry(9.2, 0.022, 2.3)), matFloorSlate);
          beltZone.position.set(0.85, 0.011, 1.85);
          beltZone.receiveShadow = true;
          floorGroup.add(beltZone);

          const dividerLine = new THREE.Mesh(kit.own(new THREE.BoxGeometry(9.2, 0.016, 0.05)), matAccent);
          dividerLine.position.set(0.85, 0.024, 0.52);
          floorGroup.add(dividerLine);

          const rack = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.75, 1.7, 0.7)), matSteel);
          rack.position.set(-4.85, 0.85, 0.65);
          rack.castShadow = true;
          floorGroup.add(rack);
          for (let r = 0; r < 5; r += 1) {
            const led = new THREE.Mesh(
              kit.own(new THREE.BoxGeometry(0.45, 0.036, 0.02)),
              kit.own(new THREE.MeshBasicMaterial({ color: r % 2 === 0 ? 0x38bdf8 : 0x34d399 }))
            );
            led.position.set(-4.85, 0.35 + r * 0.27, 1.01);
            floorGroup.add(led);
            rackLeds.push(led);
          }

          const belt = new THREE.Mesh(kit.own(new THREE.BoxGeometry(8.2, 0.14, 0.92)), matSteel);
          belt.position.set(0.85, 0.18, 1.9);
          belt.receiveShadow = true;
          belt.castShadow = true;
          floorGroup.add(belt);

          for (const rz of [1.42, 2.38]) {
            const rail = new THREE.Mesh(kit.own(new THREE.BoxGeometry(8.26, 0.04, 0.045)), matAccent);
            rail.position.set(0.85, 0.27, rz);
            floorGroup.add(rail);
          }

          // Semáforo de CI + Portal de Entrega (SHIP) na ponta direita da esteira (unificado com a Fábrica 3D)
          const ciState: "green" | "amber" | "red" =
            floor.errorCount > 0 ? "red" : floor.packets.length > 0 || floor.workingCount > 0 ? "amber" : "green";
          const ciTower = buildCiSignalTower(kit, palette, matSteel, ciState);
          ciTower.group.position.set(-3.45, 0, 1.9);
          floorGroup.add(ciTower.group);
          floorEntry.ciAmberMat = ciTower.amberMat;
          floorEntry.ciGreenMat = ciTower.greenMat;

          const portalFrame = new THREE.Group();
          portalFrame.position.set(5.05, 0, 1.9);
          const pLeft = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.12, 0.98, 0.12)), matSteel);
          pLeft.position.set(0, 0.49, -0.52);
          const pRight = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.12, 0.98, 0.12)), matSteel);
          pRight.position.set(0, 0.49, 0.52);
          const pTop = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.14, 0.12, 1.18)), matSteel);
          pTop.position.set(0, 0.98, 0);
          const portalMat = kit.own(
            new THREE.MeshStandardMaterial({
              color: colour(palette.lamp.green),
              emissive: colour(palette.lamp.green),
              emissiveIntensity: floor.packets.length > 0 ? 0.9 : 0.25,
              roughness: 0.25,
            })
          );
          const pStrip = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.16, 0.05, 1.02)), portalMat);
          pStrip.position.set(0, 0.9, 0);
          portalFrame.add(pLeft, pRight, pTop, pStrip);
          floorGroup.add(portalFrame);
          floorEntry.portalMat = portalMat;

          const pktTotal = floor.packets.length;
          floor.packets.forEach((pktData, pIdx) => {
            const pktRgb = stageColorRgb(pktData.stage, palette);
            const pktGroup = new THREE.Group();
            const crate = new THREE.Mesh(
              kit.own(new THREE.BoxGeometry(0.56, 0.28, 0.48)),
              kit.matte(darkFactoryMode ? [0.18, 0.2, 0.26] : [0.3, 0.34, 0.4], { roughness: 0.45 })
            );
            crate.castShadow = true;
            pktGroup.add(crate);

            const capStripe = new THREE.Mesh(
              kit.own(new THREE.BoxGeometry(0.58, 0.06, 0.5)),
              kit.matte(pktRgb, { roughness: 0.25, emissive: colour(pktRgb), emissiveIntensity: 0.78 })
            );
            capStripe.position.y = 0.14;
            pktGroup.add(capStripe);

            pktGroup.position.set(-2.8, 0.41, 1.9);
            floorGroup.add(pktGroup);

            hitTargets.push(crate);
            selectionByHit.set(crate, {
              sel: { kind: "packet", packet: pktData, floor },
              focusPos: new THREE.Vector3(0.8, y0 + 0.7, 1.9),
            });

            conveyorPackets.push({
              mesh: pktGroup,
              y: 0.41,
              z: 1.9,
              speed: pktData.stage === "building" || pktData.stage === "turn" ? 1.35 : 0.72,
              offset: pIdx / Math.max(1, pktTotal),
            });
          });

          // Elementos do modo "▶ Simular" montados no andar alvo (invisíveis fora da simulação)
          if (fIdx === demoTargetFloorIdx) {
            const dPkt = new THREE.Group();
            const dCrate = new THREE.Mesh(
              kit.own(new THREE.BoxGeometry(0.6, 0.3, 0.5)),
              kit.matte([0.2, 0.24, 0.32], { roughness: 0.4 })
            );
            const dStripe = new THREE.Mesh(
              kit.own(new THREE.BoxGeometry(0.62, 0.07, 0.52)),
              kit.matte(palette.lamp.green, { roughness: 0.2, emissive: colour(palette.lamp.green), emissiveIntensity: 1.0 })
            );
            dStripe.position.y = 0.15;
            dPkt.add(dCrate, dStripe);
            dPkt.position.set(-2.9, 0.41, 1.9);
            dPkt.visible = false;
            floorGroup.add(dPkt);
            demoBeltPacket = dPkt;

            // Boneco mensageiro andando da bancada até a esteira carregando a caixa
            const courierRoot = new THREE.Group();
            const courierAg = floor.agents.find((a) => /dev|exec/i.test(`${a.name} ${a.role || ""}`)) || floor.agents[0];
            const courierHandle = buildCustomAvatar3D(kit, palette, courierAg || { name: "Dev", status: "working" }, {
              seatHeight: 0.02,
              scale: 0.9,
              showPortraitMedallion: false,
            });
            const carriedCrate = new THREE.Mesh(
              kit.own(new THREE.BoxGeometry(0.32, 0.22, 0.28)),
              kit.matte(palette.accent.reviewer, { roughness: 0.3, emissive: colour(palette.accent.reviewer), emissiveIntensity: 0.55 })
            );
            carriedCrate.position.set(0, 0.48, 0.26);
            courierRoot.add(courierHandle.root, carriedCrate);
            courierRoot.visible = false;
            floorGroup.add(courierRoot);
            demoCourier = { root: courierRoot, handle: courierHandle, crate: carriedCrate };

            // Confete minimalista em InstancedMesh (1 único draw call) na saída SHIP
            const confGeo = kit.own(new THREE.BoxGeometry(0.08, 0.08, 0.02));
            const confMat = kit.own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
            const confMesh = new THREE.InstancedMesh(confGeo, confMat, CONFETTI_COUNT);
            const confColors = [0x34d399, 0x60a5fa, 0xfbbf24, 0xf472b6];
            for (let ci = 0; ci < CONFETTI_COUNT; ci += 1) {
              confMesh.setColorAt(ci, new THREE.Color(confColors[ci % confColors.length]));
            }
            if (confMesh.instanceColor) confMesh.instanceColor.needsUpdate = true;
            confMesh.visible = false;
            floorGroup.add(confMesh);
            demoConfetti = { mesh: confMesh, baseX: 4.75, baseY: 0.9, baseZ: 1.9 };
          }

          const screenMatA = kit.own(new THREE.MeshBasicMaterial({ map: makeDeskScreenTexture(kit, floorAccent, fIdx * 7 + 1, maxAniso) }));
          const screenMatB = kit.own(new THREE.MeshBasicMaterial({ map: makeDeskScreenTexture(kit, palette.accent.reviewer, fIdx * 7 + 2, maxAniso) }));

          // Renderiza TODOS os agentes correspondentes da empresa (1 fileira até 6; 2 fileiras organizadas de 7 a 16)
          const floorAgents = floor.agents.slice(0, 16);
          const totalAg = floorAgents.length;
          const useTwoRows = totalAg > 6;
          const backRowCount = useTwoRows ? Math.ceil(totalAg / 2) : totalAg;
          const frontRowCount = useTwoRows ? totalAg - backRowCount : 0;
          const unitScale = useTwoRows ? 0.76 : 0.94;
          const avatarScale = useTwoRows ? 0.76 : 0.92;

          floorAgents.forEach((ag, idx) => {
            const isFrontRow = useTwoRows && idx >= backRowCount;
            const rowCount = isFrontRow ? frontRowCount : backRowCount;
            const colIdx = isFrontRow ? idx - backRowCount : idx;
            const xMin = -3.35;
            const xMax = 4.65;
            const span = xMax - xMin;
            const dx = rowCount === 1 ? 0.65 : xMin + (colIdx / Math.max(1, rowCount - 1)) * span;
            const dz = useTwoRows ? (isFrontRow ? -0.22 : -1.78) : -1.05;

            const station = buildWorkstationUnit(
              kit,
              matWood,
              matSteel,
              matChrome,
              matLeather,
              matPaper,
              idx % 2 === 0 ? screenMatA : screenMatB
            );
            station.scale.setScalar(unitScale);
            station.position.set(dx, 0, dz);
            floorGroup.add(station);

            const av = buildCustomAvatar3D(kit, palette, ag, { seatHeight: 0.38 * unitScale, scale: avatarScale, showPortraitMedallion: false });
            av.root.position.set(dx, 0, dz - 0.14 * unitScale);
            floorGroup.add(av.root);

            if (ag.status === "working" || ag.status === "error") {
              attachThinkingBubble(floorGroup, dx, 1.72 * (useTwoRows ? 0.88 : 1), dz - 0.14 * unitScale, ag.status, fIdx * 1.9 + idx * 0.7);
            }

            const aHit = new THREE.Mesh(kit.own(new THREE.BoxGeometry(0.8, 1.35, 0.8)), kit.own(new THREE.MeshBasicMaterial({ visible: false })));
            aHit.position.set(dx, 0.68, dz - 0.14 * unitScale);
            floorGroup.add(aHit);
            hitTargets.push(aHit);
            selectionByHit.set(aHit, {
              sel: { kind: "agent", agent: ag, floor },
              focusPos: new THREE.Vector3(dx, y0 + 0.85, dz),
            });

            avatars.push({ handle: av, phase: fIdx * 1.7 + idx * 0.85, working: ag.status === "working", error: ag.status === "error", floorIndex: fIdx });
          });
        }

        const floorHit = new THREE.Mesh(
          kit.own(new THREE.BoxGeometry(floorW, 0.32, floorD)),
          kit.own(new THREE.MeshBasicMaterial({ visible: false }))
        );
        floorHit.position.set(0, -0.14, 0);
        floorGroup.add(floorHit);
        hitTargets.push(floorHit);
        selectionByHit.set(floorHit, {
          sel: { kind: "floor", floor },
          focusPos: new THREE.Vector3(0, y0 + 1.2, 0),
        });
      });

      // ── NAVEGAÇÃO 3D LIVRE: ORBIT + PAN (BOTÃO DIREITO/SHIFT) + ZOOM PROFUNDO NO CURSOR + WASD/QE ──
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let dragMode: "none" | "orbit" | "pan" = "none";
      let moved = false;
      let lastX = 0;
      let lastY = 0;
      let isHoveringCanvas = false;

      const pickTarget = (e: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitTargets, false);
        for (const hit of hits) {
          const scr = screenActionByHit.get(hit.object);
          if (scr) return { kind: "screen" as const, action: scr };
          const entry = selectionByHit.get(hit.object);
          if (entry) return { kind: "selection" as const, entry };
        }
        return null;
      };

      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      const onDown = (e: MouseEvent) => {
        dragMode = e.button === 2 || e.button === 1 || e.shiftKey ? "pan" : "orbit";
        moved = false;
        lastX = e.clientX;
        lastY = e.clientY;
        desiredPhiRef.current = null;
        renderer.domElement.style.cursor = dragMode === "pan" ? "move" : "grabbing";
      };

      const getEffectiveTotalH = () =>
        floors.length * FLOOR_H + (explodedRef.current ? Math.max(0, floors.length - 1) * 1.95 : 0);

      const onMove = (e: MouseEvent) => {
        if (dragMode !== "none") {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
          lastX = e.clientX;
          lastY = e.clientY;

          if (dragMode === "orbit") {
            theta -= dx * 0.0085;
            phi = Math.max(0.18, Math.min(1.5, phi - dy * 0.007));
          } else {
            const rect = renderer.domElement.getBoundingClientRect();
            const unitsPerPx = frustum / Math.max(200, rect.height);
            const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
            const up = new THREE.Vector3(0, 1, 0);
            target.addScaledVector(right, -dx * unitsPerPx);
            target.addScaledVector(up, dy * unitsPerPx);
            target.x = Math.max(-12, Math.min(12, target.x));
            target.z = Math.max(-9, Math.min(9, target.z));
            target.y = Math.max(-1.0, Math.min(getEffectiveTotalH() + 4, target.y));
            desiredTargetRef.current.copy(target);
          }
          updateCamera();
          return;
        }
        const hit = pickTarget(e);
        setHoveredSlug(hit ? (hit.kind === "screen" ? hit.action.floor.slug : hit.entry.sel.floor.slug) : null);
        renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      };

      const onUp = (e: MouseEvent) => {
        if (dragMode === "orbit" && !moved) {
          const hit = pickTarget(e);
          if (hit?.kind === "screen") {
            const switcher = screenSwitchersRef.current[hit.action.floor.slug];
            if (hit.action.kind === "monaco_table") {
              switcher?.(1);
              setSelection({ kind: "floor", floor: hit.action.floor });
              const stepH = FLOOR_H + (explodedRef.current ? 1.95 : 0);
              const fIdx = Math.max(0, floors.findIndex((fl) => fl.slug === hit.action.floor.slug));
              desiredTargetRef.current.set(hit.action.focusPos.x, fIdx * stepH + 1.05, hit.action.focusPos.z);
              desiredFrustumRef.current = 6.2;
            } else {
              switcher?.();
              setSelection({ kind: "floor", floor: hit.action.floor });
            }
          } else if (hit?.kind === "selection") {
            setSelection(hit.entry.sel);
            const stepH = FLOOR_H + (explodedRef.current ? 1.95 : 0);
            const fIdx = Math.max(0, floors.findIndex((fl) => fl.slug === hit.entry.sel.floor.slug));
            desiredTargetRef.current.set(hit.entry.focusPos.x, fIdx * stepH + 1.0, hit.entry.focusPos.z);
            desiredFrustumRef.current = hit.entry.sel.kind === "floor" ? 8.2 : 4.6;
          } else {
            setSelection(null);
            const effH = getEffectiveTotalH();
            desiredTargetRef.current.set(0, Math.max(2.6, effH * 0.48), 0);
            desiredFrustumRef.current = Math.max(14.5, effH * 1.18);
          }
        }
        dragMode = "none";
        renderer.domElement.style.cursor = "grab";
      };

      const onDblClick = (e: MouseEvent) => {
        const hit = pickTarget(e);
        if (!hit) return;
        props.onEnterFloor(hit.kind === "screen" ? hit.action.floor.slug : hit.entry.sel.floor.slug);
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = renderer.domElement.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const prevFrustum = frustum;
        const factor = e.deltaY > 0 ? 1.1 : 0.91;
        const nextF = Math.max(2.0, Math.min(48, frustum * factor));
        const deltaF = prevFrustum - nextF;

        if (deltaF > 0) {
          const asp = rect.width / Math.max(1, rect.height);
          const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
          target.addScaledVector(right, nx * deltaF * asp * 0.25);
          target.y = Math.max(-1.0, Math.min(getEffectiveTotalH() + 4, target.y + ny * deltaF * 0.25));
          desiredTargetRef.current.copy(target);
        }
        frustum = nextF;
        desiredFrustumRef.current = nextF;
        updateCamera();
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (!isHoveringCanvas) return;
        const step = Math.max(0.25, frustum * 0.06);
        const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
        const forward = new THREE.Vector3(-Math.sin(theta), 0, -Math.cos(theta));
        let handled = true;
        if (e.key === "w" || e.key === "W" || e.key === "ArrowUp") desiredTargetRef.current.addScaledVector(forward, step);
        else if (e.key === "s" || e.key === "S" || e.key === "ArrowDown") desiredTargetRef.current.addScaledVector(forward, -step);
        else if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") desiredTargetRef.current.addScaledVector(right, -step);
        else if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") desiredTargetRef.current.addScaledVector(right, step);
        else if (e.key === "e" || e.key === "E") desiredTargetRef.current.y = Math.min(getEffectiveTotalH() + 4, desiredTargetRef.current.y + step);
        else if (e.key === "q" || e.key === "Q") desiredTargetRef.current.y = Math.max(-1, desiredTargetRef.current.y - step);
        else handled = false;
        if (handled) e.preventDefault();
      };

      const dom = renderer.domElement;
      dom.style.cursor = "grab";
      dom.addEventListener("contextmenu", onContextMenu);
      dom.addEventListener("mousedown", onDown);
      dom.addEventListener("mousemove", onMove);
      dom.addEventListener("dblclick", onDblClick);
      dom.addEventListener("mouseenter", () => { isHoveringCanvas = true; });
      dom.addEventListener("mouseleave", () => { isHoveringCanvas = false; });
      window.addEventListener("mouseup", onUp);
      window.addEventListener("keydown", onKeyDown);
      dom.addEventListener("wheel", onWheel, { passive: false });

      let rafId = 0;
      const gate = createRenderGate(renderer.domElement, () => {
        if (!rafId) rafId = requestAnimationFrame(animate);
      });
      const clock = new THREE.Clock();
      const confDummy = new THREE.Object3D();

      const animate = () => {
        rafId = 0;
        if (!gate.drawable) return;
        rafId = requestAnimationFrame(animate);
        if (!gate.shouldDraw(performance.now())) return;
        const t = clock.getElapsedTime();

        const explodeGap = explodedRef.current ? 1.95 : 0;
        const stepH = FLOOR_H + explodeGap;
        const selSlug = selectedSlugRef.current;
        const hovSlug = hoveredSlugRef.current;
        const selIdx = selSlug ? floorEntries.findIndex((fe) => fe.slug === selSlug) : -1;
        const dPhase = demoPhaseRef.current;
        const dStepMs = dPhase ? TOWER_DEMO_STEP_MS[dPhase - 1] ?? 4500 : 1;
        const dFrac = dPhase ? Math.min(1, Math.max(0, (performance.now() - demoStartedAtRef.current) / dStepMs)) : 0;

        for (const fe of floorEntries) {
          const targetY = fe.index * stepH;
          if (Math.abs(fe.group.position.y - targetY) > 0.005) {
            fe.group.position.y += (targetY - fe.group.position.y) * 0.14;
          }
          fe.group.visible = !(isolateRef.current && selIdx >= 0 && fe.index > selIdx);
          const isSel = fe.slug === selSlug || (dPhase !== null && fe.index === demoTargetFloorIdx);
          const isHov = fe.slug === hovSlug;
          fe.edgeMat.opacity = isSel ? 0.85 : isHov ? 0.55 : darkFactoryMode ? 0.22 : 0.18;

          // Atualiza semáforo CI e portal de entrega durante a simulação no andar alvo
          if (fe.index === demoTargetFloorIdx && fe.ciAmberMat && fe.ciGreenMat && fe.portalMat) {
            if (dPhase === 3) {
              fe.ciAmberMat.emissiveIntensity = 1.6 + Math.sin(t * 9) * 0.5;
              fe.ciGreenMat.emissiveIntensity = 0.06;
              fe.portalMat.emissiveIntensity = 0.3;
            } else if (dPhase === 4 || dPhase === 5) {
              fe.ciAmberMat.emissiveIntensity = 0.06;
              fe.ciGreenMat.emissiveIntensity = 1.8;
              fe.portalMat.emissiveIntensity = 1.6 + Math.sin(t * 10) * 0.4;
            }
          }
        }

        // Coreografia do Modo Simulação na Torre (5 atos: Elevador -> Mensageiro -> Esteira+CI -> SHIP+Confete -> Telemetria ao Conselho)
        const targetFloorBaseY = demoTargetFloorIdx * stepH + 0.65;
        const boardFloorTopY = (floors.length - 1) * stepH + 0.65;
        if (dPhase === 1) {
          demoElevGroup.visible = true;
          demoElevGroup.position.y = boardFloorTopY - (boardFloorTopY - targetFloorBaseY) * dFrac;
          demoElevGroup.rotation.y = t * 1.8;
        } else if (dPhase === 5) {
          demoElevGroup.visible = true;
          demoElevGroup.position.y = targetFloorBaseY + (boardFloorTopY - targetFloorBaseY) * dFrac;
          demoElevGroup.rotation.y = t * 2.2;
        } else {
          demoElevGroup.visible = false;
        }

        if (demoCourier) {
          if (dPhase === 2) {
            demoCourier.root.visible = true;
            // Vai da bancada (-2.6, -0.3) até a entrada da esteira (-2.9, 1.25) carregando a caixa e volta
            const leg = dFrac < 0.65 ? dFrac / 0.65 : 1 - (dFrac - 0.65) / 0.35;
            demoCourier.root.position.set(-2.6 - 0.25 * leg, 0, -0.25 + 1.45 * leg);
            demoCourier.root.rotation.y = dFrac < 0.65 ? 0 : Math.PI;
            demoCourier.crate.visible = dFrac < 0.65;
            demoCourier.handle.animate(t, 0.5, { working: true });
          } else {
            demoCourier.root.visible = false;
          }
        }

        if (demoBeltPacket) {
          if (dPhase === 3 || dPhase === 4) {
            demoBeltPacket.visible = true;
            const xStart = dPhase === 3 ? -2.9 : 1.0;
            const xEnd = dPhase === 3 ? 1.0 : 5.05;
            demoBeltPacket.position.set(xStart + (xEnd - xStart) * dFrac, 0.41 + Math.sin(t * 5) * 0.014, 1.9);
            const scaleOut = dPhase === 4 && dFrac > 0.85 ? Math.max(0.05, (1 - dFrac) / 0.15) : 1;
            demoBeltPacket.scale.setScalar(scaleOut);
          } else {
            demoBeltPacket.visible = false;
          }
        }

        if (demoConfetti) {
          if (dPhase === 4) {
            demoConfetti.mesh.visible = true;
            const age = dFrac * 1.4;
            for (let ci = 0; ci < CONFETTI_COUNT; ci += 1) {
              const ang = (ci / CONFETTI_COUNT) * Math.PI * 2 + ci * 0.37;
              const spd = 0.45 + (ci % 4) * 0.18;
              const up = 1.2 + (ci % 3) * 0.35;
              const s = Math.max(0, 1 - dFrac * 1.05);
              confDummy.position.set(
                demoConfetti.baseX + Math.cos(ang) * spd * age,
                demoConfetti.baseY + up * age - 1.3 * age * age,
                demoConfetti.baseZ + Math.sin(ang) * spd * age
              );
              confDummy.rotation.set(t * 5 + ci, t * 4 + ci, t * 3);
              confDummy.scale.setScalar(s);
              confDummy.updateMatrix();
              demoConfetti.mesh.setMatrixAt(ci, confDummy.matrix);
            }
            demoConfetti.mesh.instanceMatrix.needsUpdate = true;
          } else {
            demoConfetti.mesh.visible = false;
          }
        }

        let camDirty = false;
        if (target.distanceTo(desiredTargetRef.current) > 0.01) {
          target.lerp(desiredTargetRef.current, 0.12);
          camDirty = true;
        }
        if (Math.abs(frustum - desiredFrustumRef.current) > 0.015) {
          frustum += (desiredFrustumRef.current - frustum) * 0.12;
          camDirty = true;
        }
        if (desiredPhiRef.current !== null && Math.abs(phi - desiredPhiRef.current) > 0.005) {
          phi += (desiredPhiRef.current - phi) * 0.12;
          camDirty = true;
        }
        if (camDirty) {
          updateCamera();
          gate.markBusy();
        }

        for (const a of avatars) {
          const isDemoWork = dPhase !== null && dPhase >= 2 && dPhase <= 3 && a.floorIndex === demoTargetFloorIdx;
          const isDemoCheer = dPhase === 4 && a.floorIndex === demoTargetFloorIdx;
          a.handle.animate(t, a.phase, {
            working: a.working || isDemoWork,
            error: a.error,
            celebrating: isDemoCheer,
          });
        }

        for (const cap of dataCapsules) {
          const frac = (t * cap.speed + cap.offset) % 1;
          const pingPong = frac < 0.5 ? frac * 2 : (1 - frac) * 2;
          cap.mesh.position.y = cap.fromY + pingPong * Math.max(0.5, cap.toY - cap.fromY);
          cap.mesh.rotation.y = t * 1.1;
        }

        for (const pkt of conveyorPackets) {
          const frac = (t * pkt.speed * 0.14 + pkt.offset) % 1;
          pkt.mesh.position.x = -2.9 + frac * 7.4;
          pkt.mesh.position.y = pkt.y + Math.sin(t * 3.8 + pkt.offset * 6) * 0.015;
        }

        for (let i = 0; i < rackLeds.length; i += 1) {
          rackLeds[i].visible = Math.sin(t * 3.4 + i * 1.5) > -0.65;
        }

        for (const holo of holoCores) {
          holo.rotation.y = t * (dPhase === 5 ? 2.4 : 0.8);
          holo.position.y = 1.56 + Math.sin(t * 1.7) * 0.045;
          holo.scale.setScalar(dPhase === 5 ? 1.2 + Math.sin(t * 8) * 0.08 : 1);
        }

        for (const b of warningBeacons) {
          b.mesh.scale.setScalar(1 + Math.sin(t * 7 + b.phase) * 0.14);
        }

        for (const sp of thinkingSprites) {
          sp.sprite.position.y = sp.baseY + Math.sin(t * 3.4 + sp.phase) * 0.065;
          const pulse = 1 + Math.sin(t * 4.6 + sp.phase) * 0.07;
          sp.sprite.scale.set(0.68 * pulse, 0.46 * pulse, 1);
        }

        renderer.render(scene, camera);
      };
      animate();

      const ro =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(() => {
              const w = Math.max(320, container.clientWidth || width);
              const hh = Math.max(320, container.clientHeight || height);
              renderer.setSize(w, hh);
              updateCamera();
            })
          : null;
      ro?.observe(container);

      return () => {
        cancelAnimationFrame(rafId);
        gate.dispose();
        ro?.disconnect();
        dom.removeEventListener("contextmenu", onContextMenu);
        dom.removeEventListener("mousedown", onDown);
        dom.removeEventListener("mousemove", onMove);
        dom.removeEventListener("dblclick", onDblClick);
        window.removeEventListener("mouseup", onUp);
        window.removeEventListener("keydown", onKeyDown);
        dom.removeEventListener("wheel", onWheel);
        envRT.dispose();
        pmremGenerator.dispose();
        lights.dispose();
        kit.dispose();
        renderer.dispose();
      };
    }, [floorsSignature, fitTick, darkFactoryMode, props.activeTenant, demoTargetFloorIdx]);

    const selectedSlug = selection?.floor.slug || null;
    const activeFloorCard = selection?.floor || floors.find((f) => f.slug === hoveredSlug) || null;

    const focusFloorBySlug = (slug: string | null) => {
      const stepH = TOWER_FLOOR_H + (explodedRef.current ? TOWER_EXPLODE_GAP : 0);
      if (!slug) {
        setSelection(null);
        const effH = floors.length * TOWER_FLOOR_H + (explodedRef.current ? (floors.length - 1) * TOWER_EXPLODE_GAP : 0);
        desiredTargetRef.current.set(0, Math.max(2.6, effH * 0.48), 0);
        desiredFrustumRef.current = Math.max(15.5, effH * 1.14);
        return;
      }
      const idx = floors.findIndex((f) => f.slug === slug);
      if (idx >= 0) {
        setSelection({ kind: "floor", floor: floors[idx] });
        desiredTargetRef.current.set(0, idx * stepH + 1.15, 0);
        desiredFrustumRef.current = 7.4;
      }
    };

    const handleEyeLevelView = () => {
      const idx = selectedSlug ? Math.max(0, floors.findIndex((f) => f.slug === selectedSlug)) : 0;
      const stepH = TOWER_FLOOR_H + (explodedRef.current ? TOWER_EXPLODE_GAP : 0);
      desiredTargetRef.current.set(0, idx * stepH + 0.95, 0);
      desiredFrustumRef.current = 4.6;
      desiredPhiRef.current = 1.42;
    };

    const handleToggleExploded = () => {
      setExplodedView((prev) => {
        const next = !prev;
        const effH = floors.length * TOWER_FLOOR_H + (next ? (floors.length - 1) * TOWER_EXPLODE_GAP : 0);
        desiredTargetRef.current.set(0, Math.max(2.6, effH * 0.48), 0);
        desiredFrustumRef.current = Math.max(15.5, effH * 1.14);
        return next;
      });
    };

    const totalLivePackets = floors.reduce((sum, f) => sum + f.packets.length, 0);
    const dockDivider = h("span", {
      style: { width: "1px", height: "16px", background: "var(--border)", opacity: 0.7, margin: "0 2px" },
    });

    return h(
      "div",
      {
        "data-holding-tower-3d": "true",
        "data-holding-tower-sculpted": "true",
        "data-holding-tower-lego": "true",
        style: { display: "flex", flexDirection: "column", gap: "6px", flex: 1, minHeight: 0, height: "100%", overflow: "hidden" },
      },
      h(
        "div",
        {
          ref: hostRef,
          style: {
            position: "relative",
            flex: 1,
            minHeight: "320px",
            borderRadius: "12px",
            border: "1px solid var(--border)",
            background: darkFactoryMode ? "#090c12" : "#eef2f7",
            overflow: "hidden",
          },
        },
        h("div", { ref: mountRef, style: { width: "100%", height: "100%" } }),

        // Pílula minimalista no topo durante o modo Simular fluxo
        demoPhase !== null &&
          h(
            "div",
            {
              "data-tower-demo-banner": "true",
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
                background: "rgba(14, 17, 24, 0.92)",
                backdropFilter: "blur(10px)",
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
                background: demoPhase >= 4 ? "#34d399" : "#60a5fa",
                boxShadow: `0 0 8px ${demoPhase >= 4 ? "#34d399" : "#60a5fa"}`,
              },
            }),
            h("span", null, towerDemoLabel(demoPhase, demoTargetFloorName, floors.length))
          ),

        // Seletor rápido de andares compacto (Elevador na esquerda, nunca invade o centro da Torre)
        h(
          "div",
          {
            style: {
              position: "absolute",
              top: "10px",
              left: "10px",
              zIndex: 20,
              display: "flex",
              flexDirection: "column",
              gap: "3px",
              padding: "7px",
              borderRadius: "10px",
              border: "1px solid var(--border)",
              background: "rgba(14, 17, 24, 0.88)",
              backdropFilter: "blur(10px)",
              maxWidth: "192px",
            },
          },
          h("div", { style: { fontSize: "9px", fontWeight: 700, letterSpacing: "0.06em", color: "var(--muted-foreground)", padding: "0 4px 2px" } }, "TORRE CORTEXX"),
          [...floors].reverse().map((f, revIdx) => {
            const floorNum = floors.length - revIdx;
            const active = selectedSlug === f.slug;
            const shortName = f.isBoard ? "Conselho" : f.nome.replace(/\s*\([^)]*\)/g, "");
            return h(
              "button",
              {
                key: f.slug,
                type: "button",
                className: "of-btn",
                "data-variant": active ? "primary" : undefined,
                title: `${floorNum}F · ${f.nome}`,
                style: { justifyContent: "space-between", gap: "6px", fontSize: "10.5px", padding: "3px 7px", width: "100%", minWidth: "156px" },
                onClick: () => focusFloorBySlug(active ? null : f.slug),
              },
              h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, `${floorNum}F · ${shortName}`),
              h(
                "span",
                { className: "of-mono", style: { fontSize: "10px", opacity: 0.85, flexShrink: 0 } },
                f.errorCount > 0 ? `!${f.errorCount}` : f.workingCount > 0 ? `⚡${f.workingCount}` : f.packets.length > 0 ? `📦${f.packets.length}` : `${f.agentesCount}`
              )
            );
          })
        ),

        // Card flutuante contextual (Pacote / Agente / Andar) com largura protegida contra corte
        (selection || activeFloorCard) &&
          h(
            "div",
            {
              "data-tower-inspector-card": "true",
              style: {
                position: "absolute",
                top: "10px",
                right: "10px",
                zIndex: 22,
                width: "min(264px, calc(100% - 216px))",
                boxSizing: "border-box",
                borderRadius: "10px",
                border: "1px solid var(--border-strong)",
                background: "rgba(15, 18, 24, 0.94)",
                backdropFilter: "blur(10px)",
                padding: "10px 12px",
                display: "flex",
                flexDirection: "column",
                gap: "7px",
                boxShadow: "0 10px 26px rgba(0, 0, 0, 0.45)",
              },
            },
            selection?.kind === "packet"
              ? [
                  h(
                    "div",
                    { key: "h", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" } },
                    h("strong", { style: { fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, selection.packet.label),
                    h("span", { className: "of-pill", "data-tone": selection.packet.stage === "failed" ? "failed" : "running", style: { fontSize: "10px" } }, selection.packet.stage)
                  ),
                  h("div", { key: "d", className: "of-muted", style: { fontSize: "11px" } }, `${selection.floor.nome} · ${selection.packet.detail}`),
                  h(
                    "div",
                    { key: "a", style: { display: "flex", gap: "6px" } },
                    selection.packet.workItem && props.onSelectItem &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          "data-variant": "primary",
                          style: { flex: 1, justifyContent: "center", fontSize: "11px" },
                          onClick: () => props.onSelectItem!(selection.packet.workItem!),
                        },
                        "Inspecionar Card/PR ↗"
                      ),
                    selection.packet.turn && props.onOpenTurnInSideChat &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          "data-variant": "primary",
                          style: { flex: 1, justifyContent: "center", fontSize: "11px" },
                          onClick: () => props.onOpenTurnInSideChat!(selection.packet.turn!),
                        },
                        "Abrir turno no chat ↗"
                      )
                  ),
                ]
              : selection?.kind === "agent"
              ? [
                  h(
                    "div",
                    { key: "h", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" } },
                    h("strong", { style: { fontSize: "12.5px" } }, selection.agent.name),
                    h(
                      "span",
                      { className: "of-pill", "data-tone": selection.agent.status === "error" ? "failed" : selection.agent.status === "working" ? "running" : "done", style: { fontSize: "10px" } },
                      selection.agent.status === "working" ? "Em turno" : selection.agent.status === "error" ? "Erro" : "Online"
                    )
                  ),
                  h("div", { key: "d", className: "of-muted", style: { fontSize: "11px" } }, selection.agent.stepLabel || `${selection.floor.nome} · ${selection.agent.role || "Agente"}`),
                  h(
                    "div",
                    { key: "a", style: { display: "flex", gap: "6px" } },
                    props.onOpenAgentDm && selection.agent.pubkey &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          "data-variant": "primary",
                          style: { flex: 1, justifyContent: "center", fontSize: "11px" },
                          onClick: () => props.onOpenAgentDm!({ key: selection.agent.key, pubkey: selection.agent.pubkey, name: selection.agent.name }),
                        },
                        "Abrir chat ↗"
                      ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "of-btn",
                        style: { fontSize: "11px" },
                        onClick: () => props.onEnterFloor(selection.floor.slug),
                      },
                      "Entrar no Andar"
                    )
                  ),
                ]
              : activeFloorCard && [
                  h(
                    "div",
                    { key: "h", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
                    h("strong", { style: { fontSize: "12.5px" } }, activeFloorCard.nome),
                    h(
                      "span",
                      {
                        className: "of-pill",
                        "data-tone": activeFloorCard.errorCount > 0 ? "failed" : activeFloorCard.workingCount > 0 ? "running" : "done",
                        style: { fontSize: "10px" },
                      },
                      activeFloorCard.estagio
                    )
                  ),
                  h(
                    "div",
                    { key: "d", className: "of-muted", style: { fontSize: "11px" } },
                    `${activeFloorCard.agentesCount} agentes · ${activeFloorCard.workingCount} em turno · ${activeFloorCard.packets.length} item(ns) na esteira`
                  ),
                  h(
                    "div",
                    { key: "a", "data-screen-slide-tick": String(screenSlideTick), style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
                    h(
                      "button",
                      {
                        type: "button",
                        className: "of-btn",
                        "data-variant": "primary",
                        style: { flex: 1, justifyContent: "center", fontSize: "11px" },
                        onClick: () => props.onEnterFloor(activeFloorCard.slug),
                      },
                      activeFloorCard.isBoard ? "Entrar na Sala 3D ↗" : "Entrar no Andar 3D ↗"
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "of-btn",
                        "data-tower-screen-cycle-btn": "true",
                        style: { fontSize: "11px" },
                        title: "Alternar painel do telão (Executivo · Missão Mônaco · Protocolo NIPs · MRR/Economia)",
                        onClick: () => screenSwitchersRef.current[activeFloorCard.slug]?.(),
                      },
                      `Telão ${((screenModesRef.current[activeFloorCard.slug] ?? 0) + 1)}/4 ↻`
                    ),
                    props.onOpenChannel &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: "of-btn",
                          style: { fontSize: "11px" },
                          onClick: () => props.onOpenChannel!(activeFloorCard.slug),
                        },
                        "Canal"
                      )
                  ),
                ]
          ),

        // HUD Minimalista Unificado (Floating Glass Dock estilo Apple no rodapé)
        h(
          "div",
          {
            "data-tower-glass-dock": "true",
            style: {
              position: "absolute",
              left: "50%",
              bottom: "10px",
              transform: "translateX(-50%)",
              zIndex: 20,
              display: "inline-flex",
              alignItems: "center",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "3px",
              padding: "4px 6px",
              borderRadius: "12px",
              border: "1px solid var(--border)",
              background: "rgba(14, 17, 24, 0.88)",
              backdropFilter: "blur(12px)",
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.42)",
              maxWidth: "calc(100% - 20px)",
            },
          },
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-tower-demo-btn": "true",
              "data-variant": demoPhase !== null ? "primary" : "ghost",
              style: { padding: "4px 9px", fontSize: "11px" },
              onClick: () => {
                setDemoPhase((cur) => {
                  if (cur !== null) return null;
                  const effH = floors.length * TOWER_FLOOR_H + (explodedRef.current ? (floors.length - 1) * TOWER_EXPLODE_GAP : 0);
                  desiredTargetRef.current.set(0, Math.max(2.6, effH * 0.48), 0);
                  desiredFrustumRef.current = Math.max(15.5, effH * 1.14);
                  desiredPhiRef.current = 1.02;
                  return 1;
                });
              },
              title: demoPhase !== null ? "Parar simulação" : "Simular ciclo completo (Conselho → Andar → Esteira → SHIP)",
            },
            demoPhase !== null ? "■ Parar" : "▶ Simular"
          ),
          dockDivider,
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-tower-exploded-btn": "true",
              "data-variant": explodedView ? "primary" : "ghost",
              style: { padding: "4px 8px", fontSize: "11px" },
              onClick: handleToggleExploded,
              title: "Separar os andares verticalmente (Vista Explodida)",
            },
            explodedView ? "⊟ Compactar" : "⊞ Explodir"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-tower-isolate-btn": "true",
              "data-variant": isolateSelected ? "primary" : "ghost",
              style: { padding: "4px 8px", fontSize: "11px" },
              onClick: () => {
                setIsolateSelected((v) => {
                  const next = !v;
                  if (next && !selection) {
                    const activeIdx = Math.max(0, floors.findIndex((f) => f.slug === props.activeTenant));
                    if (floors[activeIdx]) {
                      setSelection({ kind: "floor", floor: floors[activeIdx] });
                      desiredTargetRef.current.set(0, activeIdx * (TOWER_FLOOR_H + (explodedRef.current ? TOWER_EXPLODE_GAP : 0)) + 1.15, 0);
                      desiredFrustumRef.current = 7.4;
                    }
                  }
                  return next;
                });
              },
              title: "Ocultar andares acima do selecionado (Cutaway)",
            },
            isolateSelected ? "◫ Todos" : "◫ Isolar"
          ),
          dockDivider,
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-tower-plan-btn": "true",
              "data-variant": "ghost",
              style: { padding: "4px 8px", fontSize: "11px" },
              onClick: () => {
                const idx = selectedSlug ? Math.max(0, floors.findIndex((f) => f.slug === selectedSlug)) : 0;
                const stepH = TOWER_FLOOR_H + (explodedRef.current ? TOWER_EXPLODE_GAP : 0);
                desiredTargetRef.current.set(0, idx * stepH + 0.6, 0);
                desiredFrustumRef.current = 7.8;
                desiredPhiRef.current = 0.34;
              },
              title: "Vista superior de planta baixa",
            },
            "⌖ Planta"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "ghost",
              style: { padding: "4px 8px", fontSize: "11px" },
              onClick: handleEyeLevelView,
              title: "Aproximar câmera no nível do piso",
            },
            "👁 Piso"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "ghost",
              style: { padding: "4px 8px", fontSize: "11px" },
              onClick: () => {
                setSelection(null);
                const effH = floors.length * TOWER_FLOOR_H + (explodedRef.current ? (floors.length - 1) * TOWER_EXPLODE_GAP : 0);
                desiredTargetRef.current.set(0, Math.max(2.6, effH * 0.48), 0);
                desiredFrustumRef.current = Math.max(15.5, effH * 1.14);
                desiredPhiRef.current = 1.02;
              },
              title: "Enquadrar toda a torre",
            },
            "⤢ Fit"
          ),
          dockDivider,
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "ghost",
              style: { padding: "4px 7px", fontSize: "12px" },
              onClick: () => setDarkFactoryMode((v) => !v),
              title: darkFactoryMode ? "Alternar para Modo Dia" : "Alternar para Dark Factory",
            },
            darkFactoryMode ? "☀" : "☾"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-tower-pip-btn": "true",
              "data-variant": isPipActive ? "primary" : "ghost",
              style: { padding: "4px 7px", fontSize: "12px" },
              onClick: () => void handleTogglePiP(),
              title: isPipActive ? "Fechar janela flutuante (PiP)" : "Abrir Torre 3D em janela flutuante (Picture-in-Picture)",
            },
            "⧉"
          ),
          h(
            "button",
            {
              type: "button",
              className: "of-btn",
              "data-variant": "ghost",
              style: { padding: "4px 7px", fontSize: "12px" },
              onClick: () => {
                const el = hostRef.current;
                if (!el) return;
                try {
                  if (document.fullscreenElement) {
                    void document.exitFullscreen?.();
                    setIsFullscreen(false);
                  } else {
                    void el.requestFullscreen?.();
                    setIsFullscreen(true);
                  }
                } catch {}
              },
              title: isFullscreen ? "Sair da tela cheia" : "Tela cheia",
            },
            isFullscreen ? "↙" : "⛶"
          )
        )
      ),
      h(
        "div",
        {
          className: "of-muted",
          style: {
            textAlign: "center",
            fontSize: "10.5px",
            lineHeight: 1.35,
            padding: "0 8px 2px",
            flexShrink: 0,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          },
          title: `Torre Cortexx · ${floors.length} andares · ${totalLivePackets} pacote(s) ativos · Arraste: girar · Botão direito/Shift: mover · Scroll: zoom · W/A/S/D/Q/E`,
        },
        `Torre Cortexx · ${floors.length} andares · ${totalLivePackets} pacote(s) ativos · Arraste: girar · Shift: mover · Scroll: zoom`
      )
    );
  };
}
