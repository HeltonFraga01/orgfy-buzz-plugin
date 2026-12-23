// O palco do mapa da holding. A cidade quase não muda: sombra do sol e sombra de contato são calculadas uma vez por vista, e só os carros e o balão pedem quadro.
import { ACESFilmicToneMapping, CanvasTexture, Mesh, MeshBasicMaterial, PCFShadowMap, PMREMGenerator, Raycaster, SRGBColorSpace, Scene, Vector2, Vector3, type WebGLRenderTarget, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Acabamento } from "./acabamento";
import { CameraRig } from "./camera";
import { CIDADE, Cidade } from "./cidade";
import { bindInput } from "./input";
import { Kit, canvasOf } from "./kit";
import { Lights } from "./lights";
import { caixaRedonda } from "./lote";
import type { FloorPalette } from "./palette";
import { type Predio, type Vizinho, predios } from "./predios";
import { LOTE } from "./arquitetura";
import { tintas } from "./transporte";

const FPS = 20;
/** Sem ninguém mexer por este tempo, a cidade para e não gasta nada. */
const DORME_MS = 60_000;
export interface Etiqueta { slug: string; x: number; y: number; visivel: boolean }

export class MapaDaCidade {
  private readonly renderer: WebGLRenderer;
  private readonly cena = new Scene();
  private readonly rig = new CameraRig();
  private readonly luzes = new Lights(4096);
  private readonly acabamento: Acabamento;
  private readonly ambiente: WebGLRenderTarget;
  private readonly canvas = document.createElement("canvas");
  private readonly solta: () => void;
  private readonly tamanho: ResizeObserver;
  private readonly visto: IntersectionObserver | null;
  private kit = new Kit();
  private cidade: Cidade | null = null;
  private alvos: Mesh[] = [];
  private raf = 0;
  private ultimo = 0;
  private toque = performance.now();
  private sujo = true;
  private naTela = true;
  private relogio = 0;
  private enquadrado = false;
  private parado = false;

  constructor(private readonly casa: HTMLElement, private readonly eventos: { etiquetas: (e: Etiqueta[]) => void; aponta: (slug: string | null) => void; entra: (slug: string) => void }) {
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: false });
    casa.prepend(this.canvas);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    const forno = new PMREMGenerator(this.renderer), sala = new RoomEnvironment();
    this.ambiente = forno.fromScene(sala, 0.04);
    this.cena.environment = this.ambiente.texture;
    this.cena.environmentIntensity = 0.14;
    sala.dispose(); forno.dispose();
    this.cena.add(this.luzes.hemi, this.luzes.sun, this.luzes.sun.target, this.luzes.noturnas);
    this.acabamento = new Acabamento(this.renderer, this.cena, this.rig.camera, 0.42);
    this.solta = bindInput(this.canvas, this.rig, {
      moved: () => this.acordar(),
      fit: () => { this.rig.fit(true); this.acordar(); },
      hover: (p) => { this.toque = performance.now(); this.pedir(); const s = p ? this.sob(p.x, p.y) : null; this.canvas.style.cursor = s ? "pointer" : "grab"; eventos.aponta(s); },
      tap: (p) => { const s = this.sob(p.x, p.y); if (s) eventos.entra(s); },
    });
    this.tamanho = new ResizeObserver(() => this.medir());
    this.tamanho.observe(casa);
    this.visto = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((es) => { this.naTela = es.some((e) => e.isIntersecting); this.pedir(); });
    this.visto?.observe(this.canvas);
    document.addEventListener("visibilitychange", this.pedir);
    this.medir();
  }

  mostrar(vizinhos: readonly Vizinho[], p: FloorPalette, naMain: number | null): Predio[] {
    if (this.cidade) this.cena.remove(this.cidade.grupo);
    this.kit.dispose();
    this.kit = new Kit();
    const lista = predios(vizinhos), cidade = new Cidade(lista, p, this.kit, tintas(p, this.kit), naMain), { x, z } = CIDADE;
    this.cidade = cidade;
    this.cena.add(cidade.grupo);
    const invisivel = this.kit.own(new MeshBasicMaterial({ visible: false }));
    this.alvos = lista.map((v) => { const m = new Mesh(this.kit.own(caixaRedonda(LOTE.w, Math.max(1, v.h), LOTE.d, 0.05, 1)), invisivel); m.position.set(v.x, v.h / 2, v.z); m.name = v.slug; cidade.grupo.add(m); return m; });
    this.luzes.set([{ x0: -x, x1: x, y0: -0.5, y1: 7, z0: -z, z1: z }], p, false);
    const c = canvasOf(4, 256), g = c.getContext("2d");
    if (g) { const d = g.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, p.light.ceu[0]); d.addColorStop(1, p.light.ceu[1]); g.fillStyle = d; g.fillRect(0, 0, 4, 256); }
    const ceu = this.kit.own(new CanvasTexture(c)); ceu.colorSpace = SRGBColorSpace;
    this.cena.background = ceu;
    this.renderer.toneMappingExposure = p.light.exposicao;
    this.rig.setBoxes([{ x0: -x * 0.62, x1: x * 0.7, y0: 0, y1: 4, z0: -z * 0.66, z1: z * 0.66 }]);
    this.rig.fit(this.enquadrado);
    this.enquadrado = true;
    this.renderer.shadowMap.needsUpdate = true;
    this.sujo = true;
    this.acordar();
    return lista;
  }

  /** Liga ou para os carros e o balão. Parada, a cidade só desenha quando alguém mexe nela. */
  animar(sim: boolean): void { this.parado = !sim; this.acordar(); }

  enquadrar(): void { this.rig.fit(true); this.acordar(); }

  private sob(x: number, y: number): string | null {
    const r = this.canvas.getBoundingClientRect(), raio = new Raycaster();
    raio.setFromCamera(new Vector2((x / r.width) * 2 - 1, 1 - (y / r.height) * 2), this.rig.camera);
    // O alvo é invisível no desenho, mas precisa responder ao raio.
    const achou = this.alvos.flatMap((m) => { (m.material as MeshBasicMaterial).visible = true; const h = raio.intersectObject(m, false); (m.material as MeshBasicMaterial).visible = false; return h; }).sort((a, b) => a.distance - b.distance)[0];
    return achou?.object.name ?? null;
  }

  private readonly acordar = (): void => { this.toque = performance.now(); this.sujo = true; this.pedir(); };
  private readonly pedir = (): void => { if (!this.raf && this.naTela && !document.hidden) this.raf = requestAnimationFrame(this.quadro); };

  private readonly quadro = (agora: number): void => {
    this.raf = 0;
    const viva = !this.parado && agora - this.toque < DORME_MS, dt = Math.min(0.1, (agora - this.ultimo) / 1000);
    if (this.sujo || this.rig.moving || agora - this.ultimo >= 1000 / FPS - 4) {
      this.ultimo = agora;
      this.rig.step(dt);
      if (viva) this.relogio += dt;
      this.cidade?.andar(this.relogio);
      this.acabamento.desenhar(this.sujo);
      this.sujo = false;
      this.etiquetar();
    }
    if (viva || this.rig.moving) this.pedir();
  };

  private etiquetar(): void {
    const w = this.casa.clientWidth, h = this.casa.clientHeight, v = new Vector3();
    this.eventos.etiquetas((this.cidade?.predios ?? []).map((p) => { v.set(p.x, p.h + 0.25, p.z).project(this.rig.camera); const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h; return { slug: p.slug, x, y, visivel: x > -40 && x < w + 40 && y > 0 && y < h + 20 }; }));
  }

  private medir(): void {
    const w = Math.max(1, this.casa.clientWidth), h = Math.max(1, this.casa.clientHeight), dpr = Math.min(1.6, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.acabamento.tamanho(w, h, dpr);
    this.rig.setViewport(w, h);
    if (this.enquadrado) this.rig.fit(false);
    this.acordar();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.solta(); this.tamanho.disconnect(); this.visto?.disconnect();
    document.removeEventListener("visibilitychange", this.pedir);
    this.kit.dispose(); this.ambiente.dispose(); this.acabamento.dispose(); this.luzes.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.canvas.remove();
  }
}
