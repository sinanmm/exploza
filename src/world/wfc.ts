import { rng, type Job } from '../art/util';

/**
 * Wave function collapse. Every cell starts as every tile at once; the least certain cell is
 * collapsed to one tile and its neighbours lose whatever no longer fits, until the plan is solved.
 */
export const ROAD = 1, TALL = 2, MID = 3, LOW = 4, PARK = 5, VOID = 6;
type Tile = { kind: number; e: string; w: number; mask: number };
// Edges go north, east, south, west. r = road runs out, k = kerb, t/m/l/p = kind of plot, v = open ground.
const roads: [string, number][] = [['rkrk', 9], ['krkr', 9], ['rrrr', 1.6], ['rrrk', 1], ['krrr', 1], ['rkrr', 1], ['rrkr', 1], ['rrkk', 0.12], ['krrk', 0.12], ['kkrr', 0.12], ['rkkr', 0.12]];
export const TILES: Tile[] = [
  ...roads.map(([e, w]) => ({ kind: ROAD, e, w, mask: [...e].reduce((m, c, i) => m | (c === 'r' ? 1 << i : 0), 0) })),
  { kind: TALL, e: 'tttt', w: 6, mask: 0 }, { kind: MID, e: 'mmmm', w: 9, mask: 0 }, { kind: LOW, e: 'llll', w: 8, mask: 0 }, { kind: PARK, e: 'pppp', w: 2, mask: 0 }, { kind: VOID, e: 'vvvv', w: 0, mask: 0 },
];
const fit = new Set(['rr', 'rv', 'tt', 'tm', 'mm', 'ml', 'll', 'lp', 'mp', 'tp', 'pp', 'kt', 'km', 'kl', 'kp', 'kv', 'vv', 'vl', 'vm', 'vp', 'vt']);
const ok = (a: string, b: string) => fit.has(a + b) || fit.has(b + a);
const N = TILES.length, DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const allow = DIR.map((_, d) => TILES.map((a) => TILES.reduce((m, b, j) => m | (ok(a.e[d], b.e[(d + 2) % 4]) ? 1 << j : 0), 0)));

export function* collapse(W: number, H: number, seed: number, open: (x: number, y: number) => boolean, bias: (kind: number, x: number, y: number) => number): Job<{ plan: Tile[]; attempt: number }> {
  const r = rng(seed), ALL = (1 << (N - 1)) - 1, V = 1 << (N - 1);
  const bits = (v: number) => { let n = 0; while (v) { v &= v - 1; n++; } return n; };
  for (let attempt = 0; attempt < 40; attempt++) {
    const s = new Int32Array(W * H).map((_, i) => (open(i % W, (i / W) | 0) ? ALL : V)), stack: number[] = [];
    let bad = false;
    const spread = () => {
      while (stack.length) {
        const i = stack.pop()!, x = i % W, y = (i / W) | 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DIR[d][0], ny = y + DIR[d][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          let m = 0; for (let t = 0; t < N; t++) if (s[i] & (1 << t)) m |= allow[d][t];
          const j = ny * W + nx, v = s[j] & m; if (v !== s[j]) { if (!v) { bad = true; return; } s[j] = v; stack.push(j); }
        }
      }
    };
    for (let i = 0; i < s.length; i++) if (s[i] === V) stack.push(i); spread();
    while (!bad) {
      yield;
      let best = -1, low = 1e9; for (let i = 0; i < s.length; i++) { const n = bits(s[i]); if (n > 1) { const q = n + r() * 0.9; if (q < low) { low = q; best = i; } } }
      if (best < 0) return { plan: Array.from(s, (v) => TILES[31 - Math.clz32(v)]), attempt };
      const x = best % W, y = (best / W) | 0; let sum = 0; const w = TILES.map((t, k) => (s[best] & (1 << k) ? t.w * bias(t.kind, x, y) : 0)); for (const v of w) sum += v;
      let k = 0; if (sum > 0) { let q = r() * sum; while (k < N - 1 && (q -= w[k]) > 0) k++; } else k = 31 - Math.clz32(s[best]);
      s[best] = 1 << k; stack.push(best); spread();
    }
  }
  throw new Error('City plan did not solve');
}
