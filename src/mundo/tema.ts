// Claro, entardecer ou noite. Sem escolha, vale o tema do aplicativo; a escolha feita no botão vale para todas as telas do OrgFy e fica guardada neste computador.
export type Tema = "claro" | "entardecer" | "noite";
/** A ordem do botão. */
export const TEMAS: readonly Tema[] = ["claro", "entardecer", "noite"];
const CHAVE = "orgfy.tema", AVISO = "orgfy:tema";
/** Guarda também em memória: sem armazenamento, a escolha vale enquanto a janela estiver aberta. */
let naMemoria: Tema | null = null;

const valido = (v: unknown): Tema | null => TEMAS.find((t) => t === v) ?? null;
export function temaDoApp(root: HTMLElement | null = globalThis.document?.documentElement ?? null): Tema {
  const claro = root?.dataset?.colorMode === "light" || root?.classList?.contains("light") || (root && typeof getComputedStyle === "function" ? getComputedStyle(root).colorScheme === "light" : false);
  return claro ? "claro" : "entardecer";
}
export function escolhaDeTema(): Tema | null {
  try { return valido(globalThis.localStorage?.getItem(CHAVE)) ?? naMemoria; } catch { return naMemoria; }
}
export const temaAtual = (): Tema => escolhaDeTema() ?? temaDoApp();

/** Passa para o próximo e avisa as telas abertas. Voltar ao tema do aplicativo apaga a escolha, e o OrgFy volta a acompanhar o aplicativo. */
export function trocarTema(): Tema {
  const novo = TEMAS[(TEMAS.indexOf(temaAtual()) + 1) % TEMAS.length]!, guarda = novo === temaDoApp() ? null : novo;
  naMemoria = guarda;
  try { if (guarda) globalThis.localStorage?.setItem(CHAVE, guarda); else globalThis.localStorage?.removeItem(CHAVE); } catch { /* fica só em memória */ }
  globalThis.dispatchEvent?.(new Event(AVISO));
  return novo;
}

const ATRIBUTOS = ["class", "style", "data-accent", "data-color-mode", "data-color-level"];
/** Chama `mudou` quando o botão troca o tema ou quando o aplicativo muda tema ou cor de destaque. Devolve quem desliga. */
export function aoMudarTema(mudou: () => void): () => void {
  globalThis.addEventListener?.(AVISO, mudou);
  const root = globalThis.document?.documentElement, olho = root && typeof MutationObserver !== "undefined" ? new MutationObserver(mudou) : null;
  olho?.observe(root, { attributes: true, attributeFilter: ATRIBUTOS });
  return () => { globalThis.removeEventListener?.(AVISO, mudou); olho?.disconnect(); };
}
