// Acabamento da imagem: sombra de contato (GTAO), tom e um tratamento final de cor. A ordem e os pesos partem do Factory Skill, da Air Supply Technologies (MIT).
import { type Camera, HalfFloatType, Matrix4, NoBlending, type Scene, type WebGLRenderer, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

const COR = {
  uniforms: { tDiffuse: { value: null }, prop: { value: 1 }, sat: { value: 1.16 }, contraste: { value: 1.07 }, vinheta: { value: 0.22 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float prop, sat, contraste, vinheta; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, sat); c = (c - 0.5) * contraste + 0.5;
      vec2 q = (vUv - 0.5) * vec2(prop, 1.0); c *= 1.0 - vinheta * smoothstep(0.45, 1.15, length(q));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};

/** GTAO que reaproveita o último cálculo: refaz quando a câmera anda ou quando pedem, e no resto só mistura. */
class SombraDeContato extends GTAOPass {
  refazer = true;
  private readonly vista = new Matrix4();
  override render(...a: Parameters<GTAOPass["render"]>): void {
    const camera = this.camera, vista = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.refazer || !vista.equals(this.vista)) { this.vista.copy(vista); this.refazer = false; super.render(...a); return; }
    const [renderer, escrita, leitura] = a, eu = this as any, alvo = this.renderToScreen ? null : escrita;
    this.copyMaterial.uniforms.tDiffuse!.value = leitura.texture;
    this.copyMaterial.blending = NoBlending;
    eu._renderPass(renderer, this.copyMaterial, alvo);
    this.blendMaterial.uniforms.tDiffuse!.value = this.pdRenderTarget.texture;
    eu._renderPass(renderer, this.blendMaterial, alvo);
  }
}

export class Acabamento {
  private readonly composer: EffectComposer;
  private readonly alvo: WebGLRenderTarget;
  private readonly ao: SombraDeContato;
  private readonly cor = new ShaderPass(COR);
  constructor(renderer: WebGLRenderer, cena: Scene, camera: Camera, raio = 0.34) {
    this.alvo = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 2 });
    this.composer = new EffectComposer(renderer, this.alvo);
    this.composer.addPass(new RenderPass(cena, camera));
    this.ao = new SombraDeContato(cena, camera, 1, 1);
    this.ao.updateGtaoMaterial({ radius: raio, distanceExponent: 1.5, thickness: 0.6, scale: 1.25, samples: 8, distanceFallOff: 1 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
    this.composer.addPass(this.ao);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.cor);
  }
  tamanho(w: number, h: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    // A sombra de contato é borrada por natureza: metade da resolução custa um quarto e não se nota.
    this.ao.refazer = true;
    this.ao.setSize(Math.round((w * dpr) / 2), Math.round((h * dpr) / 2));
    this.cor.uniforms.prop!.value = w / h;
  }
  /** `refazer`: algo na cena mudou de lugar o bastante para a sombra de contato valer outro cálculo. */
  desenhar(refazer: boolean): void {
    if (refazer) this.ao.refazer = true;
    this.composer.render();
  }
  dispose(): void { this.ao.dispose(); this.composer.dispose(); this.alvo.dispose(); }
}
