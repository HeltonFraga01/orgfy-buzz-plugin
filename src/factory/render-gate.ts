// Adaptado de CodeDen (MIT) commit b0b2a5a (stage.ts) — portão de desenho: só desenha com a cena na tela e a aba visível,
// e a IDLE_FPS quadros por segundo quando ninguém mexe nela (como o stage.ts da Fábrica).

export const IDLE_FPS = 30;
/** Depois de mexer na cena, desenha todo quadro por este tempo (a câmera ainda está chegando). */
const BUSY_MS = 1500;
const INPUT_EVENTS = ["pointerdown", "pointermove", "wheel", "keydown"] as const;

export interface RenderGate {
  readonly drawable: boolean;
  shouldDraw(now: number): boolean;
  markBusy(): void;
  dispose(): void;
}

interface GateEnv {
  doc?: EventTarget & { hidden?: boolean };
  win?: EventTarget;
  Observer?: new (cb: (entries: Array<{ isIntersecting: boolean }>) => void) => {
    observe(target: Element): void;
    disconnect(): void;
  };
}

export function createRenderGate(target: EventTarget, wake: () => void, env: GateEnv = {}): RenderGate {
  const doc = env.doc ?? (typeof document === "undefined" ? undefined : document);
  const win = env.win ?? (typeof window === "undefined" ? undefined : window);
  const Observer = env.Observer ?? (typeof IntersectionObserver === "undefined" ? undefined : IntersectionObserver);
  let onScreen = true;
  let lastDrawn = -Infinity;
  let lastInput = -Infinity;
  const drawable = () => onScreen && !doc?.hidden;

  const update = (next: boolean) => {
    const before = drawable();
    onScreen = next;
    if (!before && drawable()) wake();
  };
  const visibility = () => {
    if (drawable()) wake();
  };
  const busy = () => {
    lastInput = performance.now();
  };

  const observer = Observer ? new Observer((entries) => update(entries.some((e) => e.isIntersecting))) : null;
  observer?.observe(target as Element);
  doc?.addEventListener("visibilitychange", visibility);
  for (const name of INPUT_EVENTS) (name === "keydown" ? win : target)?.addEventListener(name, busy);

  return {
    get drawable() {
      return drawable();
    },
    shouldDraw(now: number) {
      if (now - lastInput < BUSY_MS || now - lastDrawn >= 1000 / IDLE_FPS - 4) {
        lastDrawn = now;
        return true;
      }
      return false;
    },
    markBusy: busy,
    dispose() {
      observer?.disconnect();
      doc?.removeEventListener("visibilitychange", visibility);
      for (const name of INPUT_EVENTS) (name === "keydown" ? win : target)?.removeEventListener(name, busy);
    },
  };
}
