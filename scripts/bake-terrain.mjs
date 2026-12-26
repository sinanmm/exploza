// Makes the land: ridged noise, then hydraulic erosion by simulated water drops.
// Writes public/world/height.png (R,G = 16-bit height, B = water flow, A = 255). Run: npm run bake
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const N = 768, SIZE = 20480, MAX = 1100, DROPS = +(process.argv[2] ?? 420000);
let seed = 2027; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const perm = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
const P = new Uint8Array(512).map((_, i) => perm[i & 255]), fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
const grad = (h, x, y) => { const a = (h & 15) / 16 * Math.PI * 2; return Math.cos(a) * x + Math.sin(a) * y; };
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = P[(X & 255) + P[Y & 255]], b = P[((X + 1) & 255) + P[Y & 255]], c = P[(X & 255) + P[(Y + 1) & 255]], d = P[((X + 1) & 255) + P[(Y + 1) & 255]], U = fade(u), V = fade(v); return 1.5 * mix(mix(grad(a, u, v), grad(b, u - 1, v), U), mix(grad(c, u, v - 1), grad(d, u - 1, v - 1), U), V); };
const fbm = (x, y, o) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return s / n; };
const ridge = (x, y, o) => { let s = 0, a = 0.5, w = 1, n = 0; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(noise(x, y)); v = v * v * w; w = Math.min(1, v * 1.7); s += v * a; n += a; x = x * 2.05 + 5.3; y = y * 2.05 + 3.1; a *= 0.48; } return s / n; };
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export const river = (x) => 620 + 300 * Math.sin(x / 2700 + 0.4) + 90 * Math.sin(x / 900);
const h = new Float32Array(N * N), hard = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE;
  const wx = x + 700 * fbm(x / 3000, z / 3000, 3), wz = z + 700 * fbm(x / 3000 + 40, z / 3000, 3);
  const north = ss(-2500, -6400, wz), south = ss(3100, 6400, wz), side = 0.75 * ss(4300, 8200, Math.abs(wx)) * ss(500, 2600, Math.abs(z - 600));
  const m = Math.max(north, south * 0.85, side), edge = ss(10240, 8600, Math.max(Math.abs(x), Math.abs(z)));
  const r = ridge(wx / 3400, wz / 3400, 7), low = 0.5 + 0.5 * fbm(x / 1900, z / 1900, 4), dome = 0.5 + 0.5 * fbm(x / 5200 + 9, z / 5200, 2);
  h[j * N + i] = m * (r * (430 + 520 * dome) + low * 170 + 20) * (0.35 + 0.65 * edge) + 9 + 26 * m * low;
  hard[j * N + i] = m;
}
// Water drops: each runs downhill, cuts where it is fast and drops silt where it slows.
const flow = new Float32Array(N * N), R = 3, brush = []; let bw = 0;
for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const w = Math.max(0, R - Math.hypot(x, y)); if (w) { brush.push([x, y, w]); bw += w; } }
for (const b of brush) b[2] /= bw;
const S = SIZE / N, t0 = Date.now();
for (let d = 0; d < DROPS; d++) {
  let x = R + 1 + rnd() * (N - 2 * R - 3), y = R + 1 + rnd() * (N - 2 * R - 3), dx = 0, dy = 0, v = 1, water = 1, silt = 0;
  if (hard[(y | 0) * N + (x | 0)] < 0.02) continue;
  for (let s = 0; s < 90; s++) {
    const xi = x | 0, yi = y | 0, u = x - xi, w = y - yi, k = yi * N + xi, a = h[k], b = h[k + 1], c = h[k + N], e = h[k + N + 1];
    const gx = ((b - a) * (1 - w) + (e - c) * w) / S, gy = ((c - a) * (1 - u) + (e - b) * u) / S, H = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + e * u * w;
    dx = dx * 0.06 - gx * 0.94; dy = dy * 0.06 - gy * 0.94; const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l; x += dx; y += dy;
    if (x < R + 1 || y < R + 1 || x > N - R - 3 || y > N - R - 3) break;
    const X = x | 0, Y = y | 0, U = x - X, W = y - Y, K = Y * N + X, H2 = h[K] * (1 - U) * (1 - W) + h[K + 1] * U * (1 - W) + h[K + N] * (1 - U) * W + h[K + N + 1] * U * W, dh = (H2 - H) / S;
    const cap = Math.max(-dh, 0.012) * v * water * 2.6;
    flow[k] += water;
    if (silt > cap || dh > 0) { const put = dh > 0 ? Math.min(dh, silt) : (silt - cap) * 0.12; silt -= put; const q = put * S; h[k] += q * (1 - u) * (1 - w); h[k + 1] += q * u * (1 - w); h[k + N] += q * (1 - u) * w; h[k + N + 1] += q * u * w; }
    else { const cut = Math.min((cap - silt) * 0.34, -dh) * (0.25 + 0.75 * hard[k]); for (const [bx, by, m] of brush) h[k + by * N + bx] -= cut * m * S; silt += cut; }
    v = Math.sqrt(Math.max(0, v * v - dh * 5)); water *= 0.985;
  }
}
// The plain and the Pearl River are cut in after the hills have worn down.
let hi = 0; const out = Buffer.alloc((N * 4 + 1) * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i / (N - 1) - 0.5) * SIZE, z = (j / (N - 1) - 0.5) * SIZE, k = j * N + i, dz = Math.abs(z - river(x)), wide = 235 + 50 * Math.sin(x / 1300);
  let v = Math.max(h[k], 4); v = mix(v, 9 + 2 * fbm(x / 600, z / 600, 3), (1 - ss(0.02, 0.2, hard[k])));
  v = mix(-14, v, ss(wide - 26, wide + 26, dz)); hi = Math.max(hi, v);
  const q = Math.round(Math.min(1, Math.max(0, (v + 40) / (MAX + 40))) * 8191) * 8, o = j * (N * 4 + 1) + 1 + i * 4;
  out[o] = q >> 8; out[o + 1] = q & 255; out[o + 2] = Math.min(240, Math.round(Math.log2(1 + flow[k]) * 2.4) * 16); out[o + 3] = 255;
}
// Up filter plus deflate keeps the file small without a dependency.
for (let j = N - 1; j > 0; j--) { const a = j * (N * 4 + 1), p = a - (N * 4 + 1); out[a] = 2; for (let i = 1; i <= N * 4; i++) out[a + i] = (out[a + i] - out[p + i]) & 255; }
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); const l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE(~c >>> 0); return Buffer.concat([l, b, e]); };
const ih = Buffer.alloc(13); ih.writeUInt32BE(N, 0); ih.writeUInt32BE(N, 4); ih.set([8, 6, 0, 0, 0], 8);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
writeFileSync(new URL('../public/world/height.png', import.meta.url), png);
console.log(`highest ${hi.toFixed(0)} m, ${DROPS} drops in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${(png.length / 1024).toFixed(0)} KB`);
