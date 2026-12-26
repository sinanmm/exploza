import * as T from 'three';
import { E_RING, LETTER_PATHS, PLANE } from '../art/logo';
import { clamp, lerp } from '../art/util';

/*
 * The aircraft. A twin-engine airliner in metres: nose towards +z, port wing towards +x.
 * Every part is a loft, so the drawing lines come from the same sections as the skin.
 */
const L = 37.6, R = 2, GREEN = '#012f2c', LIME = '#bbf725', WHITE = '#f6f8f4';
type V3 = [number, number, number];
type Loft = { geo: T.BufferGeometry; lines: number[] };

function loft(sec: V3[][], closed: boolean, uv: (i: number, j: number) => [number, number], every: [number, number]): Loft {
  const m = sec.length, n = sec[0].length, p: number[] = [], t: number[] = [], ix: number[] = [];
  sec.forEach((s, i) => s.forEach((q, j) => { p.push(...q); t.push(...uv(i, j)); }));
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals();
  // Turn the skin the right way out by checking it against the middle of each section.
  const N = g.attributes.normal as T.BufferAttribute; let out = 0;
  for (let i = 0; i < m; i++) { const c = sec[i].reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n, s[2] + q[2] / n] as V3, [0, 0, 0] as V3); for (let j = 0; j < n; j++) { const k = i * n + j; out += (p[k * 3] - c[0]) * N.getX(k) + (p[k * 3 + 1] - c[1]) * N.getY(k) + (p[k * 3 + 2] - c[2]) * N.getZ(k); } }
  if (out < 0) { for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; g.setIndex(ix); g.computeVertexNormals(); }
  if (closed) for (let i = 0; i < m; i++) { const a = i * n, b = a + n - 1, v = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  const lines: number[] = [];
  for (let i = 0; i < m; i += i < m - 1 ? Math.min(every[0], m - 1 - i) : 1) for (let j = 0; j < n - 1; j++) lines.push(...sec[i][j], ...sec[i][j + 1]);
  for (let j = 0; j < n; j += every[1]) for (let i = 0; i < m - 1; i++) lines.push(...sec[i][j], ...sec[i + 1][j]);
  return { geo: g, lines };
}

const radius = (s: number) => { const nose = clamp(s / 5.6), tail = clamp((L - s) / 12.5); return R * Math.sqrt(1 - Math.pow(1 - nose, 2.15)) * (tail < 1 ? 1 - 0.87 * Math.pow(1 - tail, 1.75) : 1); };
const lift = (s: number) => -0.5 * Math.pow(1 - clamp(s / 5.6), 2) + 1.45 * Math.pow(1 - clamp((L - s) / 12.5), 1.8);
function body(): Loft {
  const st: number[] = []; for (let i = 0; i <= 18; i++) st.push(5.6 * Math.pow(i / 18, 1.9) + 0.004); for (let i = 1; i <= 12; i++) st.push(lerp(5.6, L - 12.5, i / 12)); for (let i = 1; i <= 16; i++) st.push(lerp(L - 12.5, L, i / 16));
  const n = 56; return loft(st.map((s) => Array.from({ length: n + 1 }, (_, j) => { const a = -Math.PI + (j / n) * 2 * Math.PI, r = radius(s); return [r * Math.sin(a), r * 1.03 * Math.cos(a) + lift(s), L / 2 - s] as V3; })), true, (i, j) => [st[i] / L, j / n], [2, 7]);
}
// Upper edge, round the front, then the lower edge. `t` is thickness against chord.
const foil = (t: number, n = 14) => { const y = (x: number) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), c = (x: number) => 0.055 * x * (1 - x) * (1.6 - x); const q: [number, number][] = []; for (let i = n; i >= 0; i--) { const x = (i / n) ** 2; q.push([x, y(x) + c(x)]); } for (let i = 1; i <= n; i++) { const x = (i / n) ** 2; q.push([x, -y(x) * 0.82 + c(x)]); } return q; };
type Sec = { x: number; y: number; z: number; c: number; t: number; tilt?: number };
function wing(keys: Sec[], side: number, per: number, every: [number, number]): Loft {
  const s: V3[][] = [], span: number[] = [];
  for (let k = 0; k < keys.length - 1; k++) for (let i = k ? 1 : 0; i <= per; i++) { const q = i / per, a = keys[k], b = keys[k + 1], x = lerp(a.x, b.x, q), y = lerp(a.y, b.y, q), z = lerp(a.z, b.z, q), c = lerp(a.c, b.c, q), t = lerp(a.t, b.t, q), w = lerp(a.tilt ?? 0, b.tilt ?? 0, q); s.push(foil(t).map(([u, v]) => [side * (x - v * c * Math.sin(w)), y + v * c * Math.cos(w), z - u * c] as V3)); span.push((k + q) / (keys.length - 1)); }
  return loft(s, false, (i, j) => [span[i], j / (s[0].length - 1)], every);
}
const MAIN: Sec[] = [{ x: 0.6, y: -1.05, z: 5.6, c: 8, t: 0.13 }, { x: 1.9, y: -1, z: 4.9, c: 7.1, t: 0.13 }, { x: 6.4, y: -0.62, z: 2.55, c: 4.35, t: 0.115 }, { x: 11.6, y: -0.05, z: -0.15, c: 2.85, t: 0.105 }, { x: 16.4, y: 0.62, z: -2.65, c: 1.62, t: 0.1 }, { x: 17.05, y: 0.92, z: -3.1, c: 1.42, t: 0.095, tilt: 0.75 }, { x: 17.42, y: 1.62, z: -3.6, c: 1.16, t: 0.09, tilt: 1.32 }, { x: 17.75, y: 3.15, z: -4.55, c: 0.5, t: 0.09, tilt: 1.42 }];
const STAB: Sec[] = [{ x: 0.35, y: 1.05, z: -13.1, c: 3.9, t: 0.1 }, { x: 6.15, y: 1.6, z: -16.55, c: 1.35, t: 0.09 }];
function fin(side: number): Loft {
  const s: V3[][] = [], keys = [[1.35, -8.7, 7.4], [2.5, -10.8, 5.9], [7.9, -15.9, 2.25]];
  for (let k = 0; k < 2; k++) for (let i = k ? 1 : 0; i <= 8; i++) { const q = i / 8, [y, z, c] = keys[k].map((v, j) => lerp(v, keys[k + 1][j], q)); s.push(foil(0.1).slice(0, 15).map(([u, v]) => [side * (v * c * 0.9 - 0.02), y, z - u * c] as V3)); }
  return loft(s, false, (i, j) => { const [, y, z] = s[i][j]; return [(side > 0 ? 0 : 0.5) + 0.5 * (side > 0 ? (-8.2 - z) / 10.4 : 1 - (-8.2 - z) / 10.4), (y - 1) / 7.2]; }, [4, 4]);
}
const lathe = (pts: [number, number][], n: number, every: [number, number]) => loft(pts.map(([r, z]) => Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * 6.28319; return [Math.sin(a) * r, Math.cos(a) * r * (z > 1 ? 0.985 : 1), z] as V3; })), true, (i, j) => [i / (pts.length - 1), j / n], every);

function skin(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }

function bodyPaint(px: number) {
  const C = Math.PI * 2 * R;
  return skin(px, px / 4, (c) => {
    c.setTransform(px / L, 0, 0, px / 4 / C, 0, 0); c.fillStyle = WHITE; c.fillRect(0, 0, L, C);
    const both = (f: () => void) => { f(); c.save(); c.translate(0, C); c.scale(1, -1); f(); c.restore(); };
    both(() => { for (const [o, col] of [[-0.75, LIME], [0, GREEN]] as const) { c.fillStyle = col; c.beginPath(); c.moveTo(L, C / 2); c.lineTo(31.2 + o, C / 2); c.bezierCurveTo(28.4 + o, C / 2 + 1.6, 26 + o, C * 0.8, 17.5 + o * 2.4, C); c.lineTo(L, C); c.fill(); } });
    // Panel joints, doors, cabin and cockpit windows.
    c.strokeStyle = 'rgba(20,50,46,.16)'; c.lineWidth = 0.022; for (let x = 4; x < L; x += 2.65) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, C); c.stroke(); } for (const y of [0.2, 0.36, 0.64, 0.8]) { c.beginPath(); c.moveTo(3, y * C); c.lineTo(L, y * C); c.stroke(); }
    both(() => {
      const mid = C * 0.75 - 0.42; for (let x = 6.5; x < 30.5; x += 0.535) { if (Math.abs(x - 17.2) < 0.2) continue; c.fillStyle = 'rgba(120,140,134,.55)'; c.beginPath(); c.roundRect(x - 0.15, mid - 0.21, 0.3, 0.42, 0.13); c.fill(); c.fillStyle = '#0b1c1e'; c.beginPath(); c.roundRect(x - 0.11, mid - 0.17, 0.22, 0.34, 0.1); c.fill(); }
      c.strokeStyle = 'rgba(20,50,46,.6)'; c.lineWidth = 0.04; for (const x of [4.95, 31]) c.strokeRect(x, mid - 0.75, 0.82, 1.85); c.strokeRect(16.9, mid - 0.45, 0.55, 1);
      c.fillStyle = '#0a1517'; for (const q of [[[1.75, 6.36], [2.55, 6.36], [2.72, 7.25], [1.86, 7.3]], [[1.9, 7.42], [2.76, 7.36], [2.98, 8.2], [2.2, 8.32]], [[2.3, 8.42], [3.04, 8.3], [3.42, 8.72], [2.92, 8.95]]]) { c.beginPath(); q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); }
    });
    const word = () => { c.fillStyle = GREEN; const s = 5.6 / 886; c.scale(s, s); for (const d of LETTER_PATHS) c.fill(new Path2D(d)); };
    c.save(); c.translate(6.9, C * 0.75 - 2.02); c.translate(0, -632 * (5.6 / 886)); word(); c.restore();
    c.save(); c.translate(6.9 + 5.6, C * 0.25 + 2.02); c.rotate(Math.PI); c.translate(0, -632 * (5.6 / 886)); word(); c.restore();
  });
}
const finPaint = () => skin(1024, 512, (c) => { c.fillStyle = GREEN; c.fillRect(0, 0, 1024, 512); for (const s of [0, 1]) { c.save(); c.translate(s * 512, 0); const k = 0.335, W = 512 / 10.4, H = 512 / 7.2; c.translate((s ? 10.4 - 6.35 : 6.35) * W, 3.15 * H); c.scale(W / 49 * k, -H / 49 * k); c.translate(-425, -308); c.fillStyle = LIME; c.fill(new Path2D(E_RING)); c.fillStyle = '#f9f9f9'; c.fill(new Path2D(PLANE)); c.restore(); } });
const wingPaint = () => skin(1024, 512, (c) => { c.fillStyle = '#dfe4e1'; c.fillRect(0, 0, 1024, 512); c.fillStyle = LIME; c.fillRect(1024 * 0.665, 0, 1024, 512); c.fillStyle = '#c3cac7'; c.fillRect(0, 180, 680, 152); c.fillStyle = '#eef1ef'; c.fillRect(0, 236, 680, 40); c.strokeStyle = 'rgba(30,50,48,.5)'; c.lineWidth = 2; for (const y of [54, 458]) { c.beginPath(); c.moveTo(60, y); c.lineTo(670, y); c.stroke(); } for (const x of [150, 290, 410, 530]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 54); c.moveTo(x, 512); c.lineTo(x, 458); c.stroke(); } c.strokeStyle = 'rgba(30,50,48,.18)'; for (let x = 40; x < 680; x += 42) { c.beginPath(); c.moveTo(x, 54); c.lineTo(x, 458); c.stroke(); } });
const fanPaint = () => skin(256, 256, (c) => { c.fillStyle = '#0a0d0d'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); for (let i = 0; i < 24; i++) { c.rotate(6.2832 / 24); const g = c.createLinearGradient(0, -8, 0, 12); g.addColorStop(0, '#8d9694'); g.addColorStop(1, '#1a2020'); c.fillStyle = g; c.beginPath(); c.moveTo(28, -5); c.quadraticCurveTo(80, -16, 124, -6); c.lineTo(124, 7); c.quadraticCurveTo(80, 0, 28, 8); c.fill(); } c.fillStyle = '#272d2c'; c.beginPath(); c.arc(0, 0, 34, 0, 7); c.fill(); c.strokeStyle = '#f4f4f0'; c.lineWidth = 6; c.beginPath(); for (let a = 0; a < 5; a += 0.2) c.lineTo(Math.cos(a) * a * 5.4, Math.sin(a) * a * 5.4); c.stroke(); });

export type Plane = { group: T.Group; solid: T.Group; draw: T.Group; fans: T.Object3D[]; mats: T.MeshPhysicalMaterial[]; line: T.LineBasicMaterial; tips: T.Vector3[]; jets: T.Vector3[] };
export function buildPlane(px: number): Plane {
  const group = new T.Group(), solid = new T.Group(), draw = new T.Group(), fans: T.Object3D[] = [], mats: T.MeshPhysicalMaterial[] = [], lines: number[] = [];
  const mat = (o: T.MeshPhysicalMaterialParameters) => { const m = new T.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12, side: T.DoubleSide, ...o }); mats.push(m); return m; };
  const hide = new T.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: T.DoubleSide });
  const add = (l: Loft, m: T.Material, at?: V3) => { if (at) { l.geo.translate(...at); l.lines = l.lines.map((v, i) => v + at[i % 3]); } const a = new T.Mesh(l.geo, m); a.castShadow = a.receiveShadow = true; solid.add(a); draw.add(new T.Mesh(l.geo, hide)); lines.push(...l.lines); };
  add(body(), mat({ map: bodyPaint(px) }));
  const wm = mat({ map: wingPaint(), roughness: 0.42, metalness: 0.12, clearcoat: 0.4 }), fm = mat({ map: finPaint() }), green = mat({ color: GREEN }), lime = mat({ color: LIME, roughness: 0.3 }), metal = mat({ color: '#d5dad8', metalness: 1, roughness: 0.2, clearcoat: 0 }), dark = mat({ color: '#15191a', metalness: 0.7, roughness: 0.5, clearcoat: 0 });
  for (const s of [1, -1]) {
    add(wing(MAIN, s, 7, [7, 7]), wm); add(wing(STAB, s, 6, [3, 7]), green); add(fin(s), fm);
    const at: V3 = [5.75 * s, -2.35, 5.6];
    add(lathe([[1.0, 2.02], [1.1, 1.95], [1.17, 1.78], [1.22, 1.5]], 40, [3, 5]), metal, at);
    add(lathe([[1.22, 1.5], [1.29, 0.9], [1.31, 0.1], [1.26, -0.9], [1.1, -1.75], [0.98, -2.1]], 40, [1, 5]), lime, at);
    add(lathe([[1.0, 2.02], [0.94, 1.9], [0.93, 1.5], [0.98, 0.9]], 40, [3, 10]), metal, at);
    add(lathe([[0.96, -2.1], [0.9, -1.5], [0.72, -1.7], [0.62, -2.6], [0.5, -2.95]], 32, [2, 8]), dark, at); add(lathe([[0.45, -2.7], [0.34, -3.2], [0.02, -3.9]], 24, [2, 6]), dark, at);
    const fan = new T.Mesh(new T.CircleGeometry(0.98, 40), mat({ map: fanPaint(), metalness: 0.6, roughness: 0.35, clearcoat: 0 })); fan.position.set(at[0], at[1], at[2] + 0.95); solid.add(fan); fans.push(fan);
    const py: V3[][] = [[-1.05, 6.6, 6.2], [-0.42, 4.1, 4.2]].map(([y, z, c]) => foil(0.09, 6).map(([u, v]) => [at[0] + v * c, y - (y < -1 ? 0.05 : 0), z - u * c] as V3)); add(loft(py, false, () => [0, 0], [1, 6]), wm);
  }
  // Wing-to-body fairing.
  add(loft(Array.from({ length: 13 }, (_, i) => { const q = i / 12, z = lerp(7.6, -4.6, q), k = Math.sin(q * Math.PI) ** 0.55; return Array.from({ length: 21 }, (_, j) => { const a = lerp(-1.95, 1.95, j / 20); return [Math.sin(a) * (1.75 + 0.62 * k), -Math.cos(a) * (1.75 + 0.55 * k) - 0.08, z] as V3; }); }), false, () => [0, 0], [4, 5]), mat({ color: WHITE }));
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lines, 3)); const line = new T.LineBasicMaterial({ color: new T.Color(LIME), transparent: true, opacity: 0.8 }), ls = new T.LineSegments(lg, line); ls.renderOrder = 2; draw.add(ls); draw.visible = false;
  group.add(solid, draw);
  // The mark on the cabin side of each winglet, where a passenger sees it.
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d')!; cx.scale(0.385, 0.385); cx.translate(-95, 25); cx.fillStyle = GREEN; cx.fill(new Path2D(E_RING)); cx.fillStyle = '#fff'; cx.fill(new Path2D(PLANE));
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  for (const s of [1, -1]) { const m = new T.Mesh(new T.PlaneGeometry(0.62, 0.62), mat({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), n = new T.Vector3(-s * 0.977, 0.212, 0); m.position.set(s * 17.52, 2.18, -4.42).addScaledVector(n, 0.075); m.up.set(0, 1, 0); m.lookAt(m.position.clone().add(n)); solid.add(m); }
  return { group, solid, draw, fans, mats, line, tips: [new T.Vector3(17.7, 2.6, -5), new T.Vector3(-17.7, 2.6, -5)], jets: [new T.Vector3(5.75, -2.35, 2.2), new T.Vector3(-5.75, -2.35, 2.2)] };
}

/** Everything the air does around the aircraft. Lives in the aircraft's own space. */
export class Air {
  group = new T.Group(); vortex: T.ShaderMaterial; cone: T.ShaderMaterial; jet: T.ShaderMaterial;
  constructor(p: Plane, u: Record<string, T.IUniform>) {
    const base = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor } as const;
    const un = (o: Record<string, unknown>) => ({ ...u, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])) });
    const twin = (m: T.ShaderMaterial, tip: T.Vector3) => new T.ShaderMaterial({ ...base, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: { ...m.uniforms, uTip: { value: tip } } });
    // Wingtip vortices: a tube that always faces the eye, with two strands wound round each other.
    const N = 90, g = new T.BufferGeometry(), a: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) for (const s of [-1, 1]) a.push(i / N, s, 0); for (let i = 0; i < N; i++) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); g.setIndex(ix);
    this.vortex = new T.ShaderMaterial({ ...base, uniforms: un({ uAmt: 1, uTip: new T.Vector3(), uCurl: new T.Vector2(), uLen: 260 }), vertexShader: `uniform vec3 uTip; uniform vec2 uCurl; uniform float uLen; varying vec2 vP; varying vec3 vW; void main(){ float k=position.x, l=k*uLen, r=.22+1.9*sqrt(k); vec3 c=uTip+vec3(-sign(uTip.x)*3.*k+uCurl.x*k*k*uLen,-5.*k+uCurl.y*k*k*uLen,-l); vec3 w=(modelMatrix*vec4(c,1.)).xyz, d=normalize(mat3(modelMatrix)*vec3(uCurl.x*k*2.,uCurl.y*k*2.,-1.)), s=normalize(cross(d,cameraPosition-w)); w+=s*position.y*r; vP=vec2(l,position.y); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb,uSun; uniform float uTime,uAmt,uLen; varying vec2 vP; varying vec3 vW; float sq(float x){ return x*x; } void main(){ float k=vP.x/uLen, y=vP.y; float ph=vP.x*.42*(1.-.55*k)-uTime*26.; float a=exp(-sq((y-.52*sin(ph))*3.4))*(.6+.4*cos(ph)), b=exp(-sq((y+.52*sin(ph))*3.4))*(.6-.4*cos(ph)); float core=exp(-y*y*9.), n=texture(uNoise,vec2(vP.x*.02+uTime*.9,y*.12)).r; float d=(core*.62+(a+b)*.55)*smoothstep(.0,.012,k)*pow(max(1.-k,0.),1.6)*(.45+1.1*n)*(1.-y*y); d=clamp(d*uAmt,0.,.92); float f=pow(max(dot(normalize(vW-cameraPosition),uSun),0.),5.); gl_FragColor=vec4((uSunCol*(.24+f*.9)+uAmb*.8)*d,d); }` });
    for (const t of p.tips) { const o = new T.Mesh(g, twin(this.vortex, t)); o.frustumCulled = false; o.renderOrder = 20; this.group.add(o); }
    // Vapour cone: the ring of cloud that forms where air round the wing drops in pressure near the speed of sound.
    const cg = new T.CylinderGeometry(1, 0.13, 1, 72, 24, true); cg.rotateX(-Math.PI / 2);
    this.cone = new T.ShaderMaterial({ ...base, uniforms: un({ uAmt: 0 }), vertexShader: `uniform float uAmt; varying vec2 vP; varying vec3 vW,vN; void main(){ float k=uv.y; vec3 p=position; float r=mix(2.6,15.5,pow(k,.82)); float a=atan(position.x,position.y); p=vec3(sin(a)*r,cos(a)*r*.86,2.4-k*8.2*(.6+.4*uAmt)); vP=vec2(uv.x,k); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*vec3(sin(a),cos(a),.75)); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunCol,uAmb,uSun; uniform float uTime,uAmt; varying vec2 vP; varying vec3 vW,vN; void main(){ float n=texture(uNoise,vec2(vP.x*3.,vP.y*.5+uTime*2.6)).r, m=texture(uNoise,vec2(vP.x*9.,vP.y*.9+uTime*4.)).g; vec3 v=normalize(vW-cameraPosition); float rim=1.-abs(dot(v,normalize(vN))); float d=smoothstep(.0,.2,vP.y)*(1.-smoothstep(.62+.3*n,1.,vP.y))*(.25+1.1*n*m*2.)*(.4+.6*rim)*uAmt; d=clamp(d,0.,.9); gl_FragColor=vec4((uSunCol*.34+uAmb*1.25)*d,d); }` });
    const cone = new T.Mesh(cg, this.cone); cone.frustumCulled = false; cone.renderOrder = 22; this.group.add(cone);
    // Shock diamonds: standing waves in a jet that leaves faster and denser than the air around it.
    const jg = new T.PlaneGeometry(1, 2, 1, 1);
    this.jet = new T.ShaderMaterial({ ...base, uniforms: un({ uAmt: 0, uTip: new T.Vector3() }), vertexShader: `uniform vec3 uTip; varying vec2 vP; void main(){ float l=(position.x+.5)*17.; vec3 c=uTip+vec3(0.,0.,-l); vec3 w=(modelMatrix*vec4(c,1.)).xyz, d=normalize(mat3(modelMatrix)*vec3(0.,0.,-1.)); w+=normalize(cross(d,cameraPosition-w))*position.y*1.7; vP=vec2(l,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime,uAmt; varying vec2 vP; float sq(float x){ return x*x; } void main(){ float x=vP.x,y=abs(vP.y),n=texture(uNoise,vec2(x*.06-uTime*3.,vP.y*.2)).r, s=1.9, c=fract(x/s), w=.62*(1.-abs(2.*c-1.))+.03; float dia=smoothstep(w,w*.35,y)*exp(-x*.17), node=exp(-sq((c-.5)*5.))*exp(-y*y*26.)*exp(-x*.15); float sheath=exp(-sq(y/(.42+.02*x))*2.4)*exp(-x*.2)*(.55+.7*n); vec3 col=vec3(.3,.5,1.)*sheath*2.2+vec3(1.,.52,.18)*dia*3.4+vec3(1.,.93,.75)*node*9.; float a=uAmt*(1.-smoothstep(12.,17.,x))*smoothstep(0.,.25,x)*(.9+.2*sin(uTime*80.)); gl_FragColor=vec4(col*a*1.6,clamp((sheath*.6+dia*.6+node)*a,0.,.9)); }` });
    for (const t of p.jets) { const o = new T.Mesh(jg, twin(this.jet, t)); o.frustumCulled = false; o.renderOrder = 21; this.group.add(o); }
  }
}
