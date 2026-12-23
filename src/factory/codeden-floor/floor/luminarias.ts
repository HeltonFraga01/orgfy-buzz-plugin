// A luz de dentro, à noite: uma fileira de luminárias por salão. A conta é feita no material, uma vez por pixel, e por isso cem luminárias custam o mesmo que uma.
import { Color, type Group, type Material, MeshStandardMaterial, SRGBColorSpace, SphereGeometry, Vector3, Vector4, type WebGLRenderer } from "three";
import type { Rgb } from "../oklch";
import type { Box3D } from "./camera";
import type { Kit } from "./kit";
import { Lote, tubo } from "./lote";
import type { FloorPalette } from "./palette";

const MAX = 6;
/** De uma luminária à outra, em metros. */
export const PASSO = 2.9;
export const quantasLuminarias = (b: Pick<Box3D, "x0" | "x1">): number => Math.max(1, Math.round((b.x1 - b.x0) / PASSO));
/** Onde cada uma fica na largura do salão. A cena pendura o aparelho no mesmo ponto em que a luz nasce. */
export const pontosDeLuz = (b: Pick<Box3D, "x0" | "x1">): number[] => { const n = quantasLuminarias(b); return Array.from({ length: n }, (_, i) => b.x0 + ((i + 0.5) / n) * (b.x1 - b.x0)); };

export class Luminarias {
  readonly uniforms = { uLumN: { value: 0 }, uLumCor: { value: new Vector3() }, uLumA: { value: Array.from({ length: MAX }, () => new Vector4()) }, uLumB: { value: Array.from({ length: MAX }, () => new Vector4()) } };
  /** Sem salão, ou com força zero, apaga. */
  acender(saloes: readonly Box3D[], cor: Rgb, forca: number): void {
    const u = this.uniforms, c = new Color().setRGB(...cor, SRGBColorSpace);
    u.uLumN.value = forca > 0 ? Math.min(MAX, saloes.length) : 0;
    u.uLumCor.value.set(c.r, c.g, c.b).multiplyScalar(forca);
    saloes.slice(0, MAX).forEach((b, i) => { u.uLumA.value[i]!.set(b.x0, b.x1, b.z0, b.z1); u.uLumB.value[i]!.set(b.y0, b.y1, (b.x1 - b.x0) / quantasLuminarias(b), 0); });
  }
}

/** Cada cena tem o seu desenhista, e é por ele que o material acha as luminárias dela. */
const porCena = new WeakMap<object, Luminarias>();
export function luminariasDe(renderer: WebGLRenderer): Luminarias {
  let l = porCena.get(renderer);
  if (!l) porCena.set(renderer, (l = new Luminarias()));
  return l;
}

const CONTA = `
uniform int uLumN; uniform vec3 uLumCor; uniform vec4 uLumA[${MAX}]; uniform vec4 uLumB[${MAX}]; varying vec3 vLum;
float luminarias(vec3 p, vec3 n) {
  float soma = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uLumN) break;
    vec4 a = uLumA[i], b = uLumB[i];
    float dentro = smoothstep(a.x - 0.9, a.x, p.x) * (1.0 - smoothstep(a.y, a.y + 0.9, p.x)) * smoothstep(a.z - 0.3, a.z, p.z) * (1.0 - smoothstep(a.w, a.w + 1.7, p.z)) * step(b.x - 0.2, p.y) * step(p.y, b.y + 0.35);
    if (dentro <= 0.0) continue;
    float cx = a.x + b.z * (floor((clamp(p.x, a.x + 0.01, a.y - 0.01) - a.x) / b.z) + 0.5);
    vec3 alto = vec3((cx - p.x) * 0.55, b.y + 0.9 - p.y, mix(a.z, a.w, 0.42) - p.z), perto = vec3(cx - p.x, b.y - 0.05 - p.y, a.z + 0.34 - p.z);
    soma += dentro * ((0.3 + 0.7 * max(dot(n, normalize(alto)), 0.0)) / (1.0 + 0.075 * dot(alto, alto)) + 1.1 * max(dot(n, normalize(perto)) + 0.15, 0.0) / (1.0 + 2.6 * dot(perto, perto)));
  }
  return soma;
}
`;
const ensinar: Material["onBeforeCompile"] = (s, renderer) => {
  Object.assign(s.uniforms, luminariasDe(renderer).uniforms);
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLum;").replace("#include <project_vertex>", "#include <project_vertex>\nvec4 pLum = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\npLum = instanceMatrix * pLum;\n#endif\nvLum = (modelMatrix * pLum).xyz;");
  s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${CONTA}`).replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nif (uLumN > 0) reflectedLight.directDiffuse += diffuseColor.rgb * (1.0 - 0.5 * metalnessFactor) * RECIPROCAL_PI * uLumCor * luminarias(vLum, inverseTransformDirection(normal, viewMatrix));");
};
/** Todo material com volume passa por aqui ao entrar no `Kit`. */
export function iluminavel<T>(coisa: T): T {
  if (coisa instanceof MeshStandardMaterial) coisa.onBeforeCompile = ensinar;
  return coisa;
}

/** O aparelho: braço curto na parede do fundo, cúpula escura e o difusor aceso embaixo. */
export function pendurar(grupo: Group, kit: Kit, p: FloorPalette, b: Pick<Box3D, "x0" | "x1" | "z0">, alto: number): void {
  const l = new Lote(), ferro = kit.matte(p.sign, { roughness: 0.5, metalness: 0.4 }), z = b.z0 + 0.34, y = alto + 0.16;
  const difusor = kit.own(new MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffd9a0, emissiveIntensity: p.noite ? 1.5 : p.poste, roughness: 0.4 }));
  for (const x of pontosDeLuz(b)) l.poe(ferro, tubo([[0, 0, -0.33], [0, 0.13, -0.2], [0, 0.12, -0.02], [0, 0.05, 0]], 0.014, 10), x, y, z).cil(ferro, 0.13, 0.09, x, y - 0.045, z, "y", 0.045, 20).poe(difusor, new SphereGeometry(0.1, 14, 6).scale(1, 0.42, 1), x, y - 0.05, z);
  l.fechar(grupo, kit);
}
