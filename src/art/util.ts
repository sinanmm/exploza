export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const f = (n: number) => +n.toFixed(1);

/** Long jobs are written as generators that pause often. `run` does one in a go; `ease` spreads it over many frames so the page never freezes. */
export type Job<R> = Generator<void, R, void>;
export const run = <R>(g: Job<R>): R => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
export const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
export const ease = async <R>(g: Job<R>, ms = 6): Promise<R> => { let t = performance.now(); for (;;) { const s = g.next(); if (s.done) return s.value; if (performance.now() - t > ms) { await breathe(); t = performance.now(); } } };
