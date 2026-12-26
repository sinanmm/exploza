import * as T from 'three';
import { breathe, clamp, ease, lerp, rng, run, type Job } from '../art/util';
import { Clouds, type Layer } from './clouds';
import { BLANK, TOWER, buildCity, planCity, sunShadow } from './city';
import { COMMON } from './glsl';
import { Air, buildPlane, type Plane } from './plane';
import { FSV, Sky, fullscreen, type SunLight } from './sky';
import { Clipmap, Land, splats } from './terrain';
import { water } from './water';

export type View = 'seat' | 'hero' | 'flight' | 'rooms' | 'board' | 'city' | 'depart' | 'harbour';
type Sun = [elevation: number, azimuth: number, haze: number, night: number, exposure: number, clouds: number];
const SUNS: Record<View, Sun> = {
  hero: [0.095, 0.105, 1.7, 0.12, 0.58, 1], flight: [0.4, 0.9, 1.05, 0, 0.66, 0.5], rooms: [0.012, -0.95, 2.6, 1, 1.25, 1], board: [0.5, 2.4, 1, 0, 0.72, 0],
  seat: [0.095, 0.105, 1.7, 0.12, 0.5, 1], city: [0.42, 1.9, 2.1, 0, 0.5, 1], depart: [0.085, -0.75, 2.4, 0.15, 0.66, 1], harbour: [0.02, 0.5, 3, 0.95, 1.05, 1],
};
/** How far each view's sky is pushed from measured colour towards a painter's. */
const RICH: Partial<Record<View, number>> = { seat: 1, hero: 1, depart: 0.8, harbour: 0.6, city: 0.8 };
/** Volumetric cloud in each view. The flight has its own flat decks, because it looks straight down. */
const CLOUDS: Partial<Record<View, Layer>> = {
  seat: { lo: 900, hi: 2600, cover: 0.6, dense: 0.016, far: 36000, sea: 1 }, hero: { lo: 1500, hi: 3200, cover: 0.395, dense: 0.014, far: 46000 },
  city: { lo: 1500, hi: 2900, cover: 0.42, dense: 0.010, far: 40000 }, depart: { lo: 1500, hi: 2900, cover: 0.46, dense: 0.010, far: 34000 }, harbour: { lo: 1500, hi: 2700, cover: 0.42, dense: 0.009, far: 34000 },
};
function* noiseTexture(): Job<T.DataTexture> {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let c = 0; c < 4; c++) {
    const v = new Float32Array(n * n); let amp = 1;
    for (let p = 4; p <= 128; p *= 2) { const r = rng(p * 7 + c * 131), g = Float32Array.from({ length: p * p }, () => r()); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (x === 0 && y % 32 === 0) yield; const u = (x / n) * p, w = (y / n) * p, i = u | 0, j = w | 0, a = u - i, b = w - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (X: number, Y: number) => g[(Y % p) * p + (X % p)]; v[y * n + x] += amp * lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t); } amp *= 0.52; }
    let lo = 1e9, hi = -1e9; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let i = 0; i < n * n; i++) d[i * 4 + c] = ((v[i] - lo) / (hi - lo)) * 255;
  }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
type Light = { sky: SunLight; hills?: T.Texture; map?: T.Texture; mat?: T.Matrix4 };

/** Most picture pixels per screen pixel, on phones and on larger screens. */
const TOP = { lite: 1.6, full: 1.75 };
const NO_TOWER: View[] = ['depart', 'harbour', 'rooms'];

export class World {
  canvas = document.createElement('canvas'); gl!: T.WebGLRenderer; plane!: Plane; air!: Air; view: View = 'hero'; time = 0;
  /** Values the page animates. */
  hero = { scroll: 0, px: 0, py: 0, open: 1, /** How far the picture is raised, as a share of its height. */ lift: 0 };
  /** At the window: pointer, how far the eye has moved out through it, and how far it has turned from the wing. */
  seat = { px: 0, py: 0, push: 0, turn: 0, /** How far the window sits above the middle of the picture, as a share of its height. */ lift: 0 };
  /** The part of the picture that shows through the cabin window, as shares from the bottom left. Nothing outside it is drawn. */
  gap: { x: number; y: number; w: number; h: number } | null = null;
  /** Views that are built, lit and compiled, so they can appear without a stutter. */
  open = new Set<View>();
  /** 0 to 1: how far the eye is inside a cloud. Used to pass from the seat to the skyline. */
  mist = 0;
  fly = { x: 0, y: -1.5, size: 1, roll: 0, pitch: 0, yaw: 0, boost: 0, trail: 0, ground: 0, reveal: 0, white: 1, deck: 1, plane: 1, shadow: 0.35 };
  rooms = { px: 0, py: 0, t: 0 };
  board = { yaw: 0.62, pitch: 0.13, beam: 1.2, plane: 1 };
  private u: Record<string, T.IUniform> = { uSky: { value: null }, uNoise: { value: null }, uSunMap: { value: BLANK }, uHillShade: { value: BLANK }, uSunMat: { value: new T.Matrix4() }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Vector3(1, 1, 1) }, uAmb: { value: new T.Vector3() }, uHor: { value: new T.Vector3() }, uGnd: { value: new T.Vector3() }, uHaze: { value: 1 }, uNight: { value: 0 }, uTime: { value: 0 }, uFlip: { value: 0 }, uClouds: { value: 1 }, uDeck: { value: 0 }, uFlat: { value: 1 }, uRich: { value: 0 } };
  private cam = new T.PerspectiveCamera(38, 1, 3, 40000); private mirrorCam = new T.PerspectiveCamera(); private scene = new T.Scene(); private land = new T.Group(); private sky!: Sky; private clip?: Clipmap; private heights?: Land; private city?: T.Group; private river?: T.Mesh; private file!: Promise<Uint8Array>; private lights = new Map<string, Light>(); private deck!: T.Group; private puffs!: Clouds;
  private key = new T.DirectionalLight(); private fill = new T.HemisphereLight('#fff6e6', '#ffe2c4', 0); private rt!: T.WebGLRenderTarget; private mirror!: T.WebGLRenderTarget; private a!: T.WebGLRenderTarget; private b!: T.WebGLRenderTarget; private rays!: T.WebGLRenderTarget; private quad = new T.Camera(); private pass!: Record<'bright' | 'blur' | 'rays' | 'out', T.Mesh>;
  private lit = ''; private w = 2; private h = 2; private box = ''; scale = 1; lite: boolean; private slow: number[] = []; private poor = 0; private rest = 0; private was = 0; private fixed = false;
  private constructor(lite: boolean) { this.lite = lite; }

  /** Build what the window seat needs. Everything on the ground follows in `grow`, so the first picture comes as early as it can. */
  static async create(base: string, lite: boolean, width = innerWidth, height = innerHeight) {
    const w = new World(lite); w.canvas.className = 'world'; w.file = Land.file(base + 'world/height.bin'); w.file.catch(() => {});
    w.gl = new T.WebGLRenderer({ canvas: w.canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    const g = w.gl, u = w.u; g.autoClear = true; g.setClearColor(0, 0); g.toneMapping = T.NoToneMapping; g.outputColorSpace = T.LinearSRGBColorSpace; g.shadowMap.enabled = true; g.shadowMap.type = T.PCFShadowMap;
    g.debug.checkShaderErrors = import.meta.env.DEV; // Asking for errors makes the page wait for the graphics driver.
    u.uNoise.value = await ease(noiseTexture()); w.sky = new Sky(g, u); await breathe(); w.puffs = new Clouds(g, u, lite); await breathe();
    w.plane = buildPlane(lite ? 2048 : 4096); await breathe(); w.air = new Air(w.plane, u); w.plane.group.add(w.air.group); w.deck = w.clouds();
    const k = w.key, m = lite ? 1024 : 2048; k.castShadow = true; k.shadow.mapSize.set(m, m); k.shadow.camera = new T.OrthographicCamera(-23, 23, 23, -23, 1, 120); k.shadow.normalBias = 0.05; k.shadow.bias = -0.0004; k.shadow.radius = 2.5;
    w.mirror = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType }); w.land.add(w.sky.dome, w.deck, w.puffs.mesh); w.scene.add(w.land, w.plane.group, k, k.target, w.fill); w.passes(); w.view = 'seat'; w.size(width, height);
    await ease(w.bake('seat')); await breathe(); w.light('seat'); await w.compile(); w.sound(); w.draw(0, true); await breathe(); w.gauge(width, height); w.open.add('seat'); return w;
  }
  /** Build the land and the city, then get every other view ready, a little at a time. */
  async grow() {
    const u = this.u, lite = this.lite, land = await ease(Land.load(await this.file)); if (this.over) return; const plan = await ease(planCity(land)), city = await ease(buildCity(land, plan, u, lite)); await breathe(); if (this.over) return;
    const clip = new Clipmap(land, u, splats(this.gl, lite ? 256 : 512), plan, lite ? 56 : 80, 8, lite), river = water(u, this.mirror.texture); clip.group.visible = city.visible = river.visible = false; await breathe();
    this.land.add(clip.group, city, river); Object.assign(this, { heights: land, clip, city, river }); await this.compile(); if (this.over) return; this.sound();
    for (const v of ['hero', 'flight', 'rooms', 'city', 'depart', 'harbour', 'board'] as View[]) { if (!import.meta.env.DEV && ['city', 'depart', 'harbour'].includes(v)) continue; if (this.over) return; await ease(this.bake(v)); await breathe(); if (this.over) return; if (v === 'hero') { this.lit = ''; this.light(this.view); } if (v === 'board') { await this.compile(true); if (this.over) return; this.sound(); } this.probe(v); this.open.add(v); await breathe(); }
  }
  /** Stop for good and give the memory back. */
  end() { this.over = true; this.open.clear(); this.gl.setAnimationLoop(null); this.gl.dispose(); this.gl.forceContextLoss(); }
  private over = false;
  /** Compile every shader in the background. `cut` is for the drawing-to-aircraft view, whose materials are sliced by a plane. */
  private async compile(cut = false) {
    const g = this.gl; if (cut) { const p = this.plane.draw.visible; this.plane.draw.visible = true; g.clippingPlanes = [new T.Plane(new T.Vector3(1, 0, 0), 0)]; const job = g.compileAsync(this.plane.group, this.cam, this.scene); g.clippingPlanes = []; this.plane.draw.visible = p; await job; return; }
    await Promise.all([g.compileAsync(this.scene, this.cam), ...[...Object.values(this.pass), this.puffs.pass].map((m) => g.compileAsync(m, this.quad))]);
  }
  /** Every shader must have been accepted by this device's graphics driver. A refused one draws nothing and says nothing. */
  private sound() { const x = this.gl.getContext(); for (const p of this.gl.info.programs ?? []) { const q = (p as unknown as { program: WebGLProgram }).program; if (q && !x.isContextLost() && !x.getProgramParameter(q, x.LINK_STATUS)) throw new Error('shader refused: ' + (x.getProgramInfoLog(q) || p.name).slice(0, 120)); } }
  /** Draw a few pixels of a view that is not on screen, so its textures and shapes are already on the graphics chip when it appears. */
  private probe(v: View) { const old = this.view; this.view = v; this.draw(0, true); this.view = old; }
  /** Milliseconds one picture took when it was timed, and what was wrong with it, if anything. */
  ms = 0; fault = '';
  /** Time a few full pictures and choose a sharpness this device can keep up with. Sets `scale` to 0 if none will do. A phone has films to fall back on, so it must be sure of a smooth picture. */
  private gauge(w: number, h: number) {
    const top = Math.min(devicePixelRatio, this.lite ? TOP.lite : TOP.full), x = this.gl.getContext(), px = new Uint8Array(4); this.scale = 1 / top; this.size(w, h); let best = 1e9; const t0 = performance.now();
    for (let i = 0; i < 14 && (i < 3 || performance.now() - t0 < 260); i++) { const t = performance.now(); this.draw(0); x.readPixels(0, 0, 1, 1, x.RGBA, x.UNSIGNED_BYTE, px); if (i) best = Math.min(best, performance.now() - t); }
    // The picture must also look like one: solid, and neither black nor blank.
    let sum = 0, solid = true; for (const [a, b] of [[0.5, 0.5], [0.3, 0.35], [0.7, 0.35], [0.4, 0.7], [0.6, 0.8]]) { x.readPixels(Math.floor(this.w * a), Math.floor(this.h * b), 1, 1, x.RGBA, x.UNSIGNED_BYTE, px); sum += px[0] + px[1] + px[2]; solid &&= px[3] > 250; } const mean = sum / 15; if (!solid || mean < 8 || mean > 250) this.fault = `the 3D came out wrong (${solid ? mean.toFixed(0) : 'see-through'})`;
    this.ms = best; this.scale = this.fault || best > (this.lite ? 24 : 70) ? 0 : this.lite ? clamp(Math.sqrt(9 / best) / top, 0.8 / top, 1) : 1; if (this.scale) this.size(w, h);
  }
  private clouds() {
    const g = new T.Group(); [[620, 5200, 0.1], [860, 7600, 0.34], [1080, 4300, 0.71]].forEach(([y, s, o], i) => {
      const m = new T.Mesh(new T.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: { ...this.u, uS: { value: new T.Vector2(s, o) } }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `${COMMON} uniform vec2 uS; uniform float uDeck; varying vec3 vW; float den(vec2 p){ return fbmT(p/uS.x+uS.y+uTime*.0015)*.72+fbmT(p/uS.x*5.+uS.y*3.)*.28; } void main(){ float n=den(vW.xz), m=den(vW.xz+uSun.xz*90.), t=mix(.74,.2,uDeck); float a=smoothstep(t,t+.2,n); vec3 c=(uSunCol*(.62+1.7*clamp((n-m)*3.+.12,0.,.6))+uAmb*1.1)*.62; a*=.96; gl_FragColor=vec4(c*a,a); }` }));
      m.position.y = y; m.renderOrder = 10 + i; m.frustumCulled = false; g.add(m); }); return g;
  }
  private passes() {
    const mk = (f: string, un: Record<string, unknown>) => fullscreen(new T.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, blending: T.NoBlending, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])) }));
    this.pass = {
      bright: mk('uniform sampler2D t; void main(){ vec4 a=texture2D(t,vUv); vec3 c=min(a.rgb,vec3(14.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.3,3.2,l),clamp(a.a,0.,1.)); }', { t: null }),
      blur: mk('uniform sampler2D t; uniform vec2 d; void main(){ vec4 c=vec4(0.); float s=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/14.); c+=texture2D(t,vUv+d*float(i))*w; s+=w; } gl_FragColor=c/s; }', { t: null, d: new T.Vector2() }),
      // Crepuscular rays: light is only collected where the way back to the sun is open sky.
      rays: mk(`uniform sampler2D t,z; uniform vec2 s; uniform float asp,on; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } void main(){ vec3 c=vec3(0.); if(on>0.){ const int N=${this.lite ? 28 : 56}; vec2 d=(s-vUv)/float(N)*.92; vec2 p=vUv+d*h(gl_FragCoord.xy); float w=1.; for(int i=0;i<N;i++){ float open=step(.99995,texture2D(z,p).r); vec2 q=(p-s)*vec2(asp,1.); c+=min(texture2D(t,p).rgb,vec3(5.))*open*exp(-dot(q,q)*9.)*w; w*=.975; p+=d; } c/=float(N); } gl_FragColor=vec4(c*on,1.); }`, { t: null, z: null, s: new T.Vector2(), asp: 1, on: 0 }),
      out: mk(`uniform sampler2D t,r,b,n; uniform float ex,reveal,white,time,rayAmt,sh,grade,tone,over; uniform vec3 page; uniform vec2 px,so; uniform float asp;
        vec3 aces(vec3 x){ const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
        void main(){ vec4 s=texture2D(t,vUv); float pa=clamp(s.a,0.,1.); vec3 c=s.rgb+(texture2D(r,vUv).rgb*rayAmt+texture2D(b,vUv).rgb*.1)*reveal*(1.-.55*pa); vec3 bl=texture2D(b,vUv).rgb*.1*(1.-reveal); c=aces((c+bl)*ex*1.65); c=pow(c,vec3(1./2.2));
          c=mix(c,c*c*(3.-2.*c),.22*grade); vec2 q=(vUv-.5)*vec2(1.,.8); c*=1.-.42*dot(q,q)*grade*reveal; c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014*reveal;
          if(tone>0.){ float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.-.05*tone); c=mix(c,c*c*(3.-2.*c),.30*tone); c+=tone*(vec3(-.016,.012,.022)*(1.-l)*(1.-l)+vec3(.012,.0,.006)*l*l); }
          float a=max(pa,reveal); if(white>0.){ float m=texture2D(n,vUv*vec2(asp,1.)*.42+vec2(0.,-time*.02)).r*.65+texture2D(n,vUv*vec2(asp,1.)*1.3).g*.35; float k=smoothstep(m-.16,m+.16,white*1.36-.18)*(1.-pa*(1.-over))*reveal; vec3 w=page; if(over>.5){ vec2 q=vUv*vec2(asp,1.); float f=texture2D(n,q*.3+vec2(time*.012,-time*.03)).r*.6+texture2D(n,q*.8+vec2(-time*.01,-time*.05)).g*.4; w=mix(page*vec3(.66,.76,.84),page*1.07,smoothstep(.28,.66,f)); } c=mix(c,w,k); }
          if(sh>0.){ float o=0.; for(int i=0;i<9;i++){ float f=float(i)*2.4,g=sqrt((float(i)+.5)/9.); o+=texture2D(b,vUv-so+vec2(cos(f)/asp,sin(f))*g*length(so)*.3).a; } o*=sh/9.*(1.-pa); c=c*(1.-o*reveal); if(reveal<1.) { gl_FragColor=mix(vec4(c*(pa>0.?1.:0.)*pa,pa)+vec4(vec3(0.,.02,.02)*o,o),vec4(c,1.),reveal); return; } }
          gl_FragColor=vec4(c*(reveal<1.?max(pa,reveal):1.),a); }`, { t: null, r: null, b: null, n: this.u.uNoise.value, ex: 1, reveal: 1, white: 0, time: 0, rayAmt: 1, sh: 0, grade: 1, tone: 0, over: 0, page: new T.Vector3(0.9569, 0.9725, 0.9451), px: new T.Vector2(), so: new T.Vector2(), asp: 1 }),
    };
  }
  size(w: number, h: number) {
    const d = Math.min(devicePixelRatio, this.lite ? TOP.lite : TOP.full) * (this.scale || 0.5), W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d)); if (this.box === W + 'x' + H) return; this.box = W + 'x' + H; this.w = W; this.h = H; this.gl.setPixelRatio(1); this.gl.setSize(W, H, false);
    const o = { type: T.HalfFloatType }; this.rt?.depthTexture?.dispose(); for (const r of [this.rt, this.a, this.b, this.rays]) r?.dispose();
    this.rt = new T.WebGLRenderTarget(W, H, { ...o, samples: this.lite ? 2 : 4, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) });
    const q = (k: number) => new T.WebGLRenderTarget(Math.ceil(W / k), Math.ceil(H / k), { ...o, depthBuffer: false }), m = this.lite ? 3 : 2; this.a = q(4); this.b = q(4); this.rays = q(this.lite ? 4 : 3); this.mirror.setSize(Math.ceil(W / m), Math.ceil(H / m)); this.puffs.size(W, H, this.lite ? Math.min(1, d / 1.25) : this.scale);
  }
  /** Work out the light for a view: sky, reflections, and the shadows of hills and towers. Views under the same sun share it. */
  private *bake(v: View): Job<Light> {
    const [el, az, haze, night] = SUNS[v], key = this.key4(v), u = this.u, names = ['uSky', 'uSun', 'uSunCol', 'uAmb', 'uHor', 'uGnd', 'uFlip', 'uHaze', 'uNight', 'uRich'], keep = names.map((k) => u[k].value); let l = this.lights.get(key);
    if (!l) { u.uHaze.value = haze; u.uNight.value = night; u.uRich.value = RICH[v] ?? 0; l = { sky: this.sky.bake(el, az) }; names.forEach((k, i) => { u[k].value = keep[i]; }); this.lights.set(key, l); yield; }
    if (this.heights && this.city && !l.hills && v !== 'board') { const hills = yield* this.heights.shadows(l.sky.sun, this.lite ? 2 : 1); yield; const t = this.city.getObjectByName('tower')!, on = t.visible, seen = this.city.visible; t.visible = !NO_TOWER.includes(v); this.city.visible = true; Object.assign(l, sunShadow(this.gl, this.city, l.sky.sun, u, this.lite ? 1024 : 2048), { hills }); t.visible = on; this.city.visible = seen; }
    return l;
  }
  private key4 = (v: View) => SUNS[v].slice(0, 4).join() + (RICH[v] ?? 0);
  /** Light the scene for a view. Quick, because the work was done in `bake`. */
  private light(v: View) {
    if (this.lit === v) return; this.lit = v; const u = this.u, [, , haze, night, , cl] = SUNS[v], l = this.lights.get(this.key4(v)) ?? run(this.bake(v)), q = l.sky;
    Object.entries({ uSky: q.sky, uSun: q.sun, uSunCol: q.col, uAmb: q.amb, uHor: q.hor, uGnd: q.gnd, uHaze: haze, uNight: night, uClouds: cl, uRich: RICH[v] ?? 0, uHillShade: l.hills ?? BLANK, uSunMap: l.map ?? BLANK }).forEach(([k, x]) => { u[k].value = x; }); if (l.mat) u.uSunMat.value = l.mat;
    const t = this.city?.getObjectByName('tower'); if (t) t.visible = !NO_TOWER.includes(v); this.scene.environment = q.env; this.key.color.setRGB(q.col.x, q.col.y, q.col.z); this.key.intensity = Math.PI;
  }
  private pose(dt: number) {
    const c = this.cam, p = this.plane, g = p.group, port = this.w / this.h < 0.8, t = this.time; let boost = 0, trail = 0, reveal = 1, white = 0, sh = 0, deck = 0, lift = 0, beam: number | null = null; c.up.set(0, 1, 0); g.visible = true; g.scale.setScalar(1);
    const aim = (x: number, y: number, z: number) => c.lookAt(x, y, z), put = (x: number, y: number, z: number, hx: number, hy: number, hz: number, roll: number) => { g.position.set(x, y, z); g.up.set(0, 1, 0); g.lookAt(x + hx, y + hy, z + hz); g.rotateZ(roll); };
    if (this.view === 'hero') {
      const h = this.hero, s = h.scroll; c.fov = port ? 56 : 38; c.near = 4; c.position.set(-40 + h.px * 16 + (1 - h.open) * 60, 118 + s * 210 - h.py * 8 + (1 - h.open) * 40, 1170 + s * 60 + (1 - h.open) * 190); aim((port ? 250 : 40) + h.px * 40, port ? 330 : 196 - s * 60, -500);
      put(port ? -26 : -2 + s * 90, (port ? 137 : 155) + Math.sin(t * 0.5) * 1.1 + s * 230, port ? 985 : 1022 - s * 60, 0.86, 0.13, -0.62, -0.2 + Math.sin(t * 0.37) * 0.03); trail = 0.3;
      white = this.mist; lift = h.lift;
    } else if (this.view === 'seat') {
      // At the window behind the wing, looking out to the left of the aircraft with the sun just off to the right.
      const s = this.seat, look = 0.13 - 0.78, sway = Math.sin(t * 0.31) * 0.012 + Math.sin(t * 0.83) * 0.004; c.fov = port ? 46 : 40; c.near = 0.25; c.position.set(t * 60, 3700 + Math.sin(t * 0.6) * 1.5, t * -20); g.rotation.set(0, -look, 0, 'YXZ'); g.rotateX(-0.035); g.rotateZ(sway + 0.03);
      g.position.set(0, 0, 0); g.updateMatrixWorld(); g.position.copy(c.position).sub(new T.Vector3(2.16, 2 - s.push * 1.3, -6.4 + s.py * 0.05).applyQuaternion(g.quaternion)); const v = new T.Vector3(1, -0.07 - s.py * 0.012, 0.075 - s.turn * 0.115 + s.px * 0.02).applyQuaternion(g.quaternion); v.y = -0.075 - s.py * 0.01; aim(c.position.x + v.x, c.position.y + v.y, c.position.z + v.z); white = this.mist; lift = s.lift;
    } else if (this.view === 'flight') {
      const f = this.fly; c.fov = 26; c.near = 20; const z = lerp(8300, 330, f.ground), x = lerp(-1500, 300, f.ground); c.position.set(x, 1980, z); c.up.set(0, 0, -1); aim(x, 0, z);
      const vh = 2 * 100 * Math.tan(0.2269), fit = Math.min(1, (vh * (this.w / this.h) * 1.12) / 36), s = f.size * fit * 0.98; g.position.set(x + f.x * vh * 0.5 * (this.w / this.h), 1880, z - f.y * vh * 0.5); g.rotation.set(f.pitch, Math.PI + f.yaw, f.roll, 'YXZ'); g.scale.setScalar(s); g.visible = f.plane > 0;
      boost = f.boost; trail = f.trail; reveal = f.reveal; white = f.white; deck = f.deck; sh = f.shadow;
    } else if (this.view === 'rooms') {
      const r = this.rooms; c.fov = port ? 50 : 34; c.near = 3; const a = t * 0.012; c.position.set(300 + r.px * 5 + a * 10, 92 + r.py * -3 + a * 4, -318); aim(120, 104, -395 + r.px * 6); g.visible = false;
    } else if (this.view === 'board') {
      const b = this.board; c.fov = port ? 40 : 24; c.near = 5; c.position.set(0, 5, 70); aim(0, 0.6, 0); g.position.set(0, 0, 0); g.rotation.set(b.pitch, b.yaw, -0.05, 'YXZ'); g.scale.setScalar(port ? 0.8 : 1); reveal = 0; beam = b.beam; g.visible = b.plane > 0;
    } else if (this.view === 'city') { c.fov = 40; c.position.set(150, 205, 1080); aim(TOWER.x - 70, 218, 60); g.visible = false; }
    else if (this.view === 'depart') { c.fov = 40; c.position.set(-300, 640, 2500); aim(-640, 560, -2600); put(-318, 658, 2388, -0.42, 0.26, -0.8, 0.12); trail = 0.4; }
    else { c.fov = 30; c.position.set(-1250, 70, 640); aim(200, 170, -560); g.visible = false; }
    c.aspect = this.w / this.h; c.far = 40000; c.updateProjectionMatrix(); if (lift) { c.projectionMatrix.elements[9] -= 2 * lift; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); } c.updateMatrixWorld(); g.updateMatrixWorld(); for (const f of p.fans) f.rotation.z -= dt * 9;
    const s = this.u.uSun.value as T.Vector3; this.key.target.position.copy(g.position); this.key.position.copy(g.position).addScaledVector(this.view === 'board' ? new T.Vector3(-0.35, 0.75, 0.56).normalize() : s, 60 * g.scale.x); const sc = this.key.shadow.camera, k = 23 * g.scale.x; sc.left = sc.bottom = -k; sc.right = sc.top = k; sc.far = 120 * g.scale.x; sc.updateProjectionMatrix(); this.key.target.updateMatrixWorld();
    this.air.vortex.uniforms.uAmt.value = trail; this.air.cone.uniforms.uAmt.value = boost; this.air.jet.uniforms.uAmt.value = clamp(boost * 1.3); this.air.group.visible = trail > 0 || boost > 0; (this.air.vortex.uniforms.uCurl.value as T.Vector2).set(this.view === 'hero' ? 0.05 : this.fly.roll * 0.1, this.view === 'hero' ? -0.03 : 0); this.u.uDeck.value = deck; this.deck.visible = this.view === 'flight'; this.deck.position.set(c.position.x, 0, c.position.z);
    // The board view is cut in two by a plane through the eye: finished aircraft on one side, drawing on the other.
    const cut = beam !== null; p.draw.visible = cut; this.gl.localClippingEnabled = cut;
    if (cut) { const v = new T.Vector3(beam! * 2 - 1, 0, 0.5).unproject(c).sub(c.position), n = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0).applyQuaternion(c.quaternion), v).normalize(); if (n.x < 0) n.negate(); const right = new T.Plane().setFromNormalAndCoplanarPoint(n, c.position), left = right.clone().negate(); for (const m of p.mats) m.clippingPlanes = [right]; p.line.clippingPlanes = [left]; }
    else if (p.mats[0].clippingPlanes?.length) for (const m of p.mats) m.clippingPlanes = [];
    return { reveal, white, sh };
  }
  render(dt: number) { this.time += dt; this.light(this.view); this.draw(dt); }
  /** Limit drawing to a part of every buffer. */
  private trim(f: { x: number; y: number; w: number; h: number } | null, tiny: boolean) {
    const box = (W: number, H: number) => { if (tiny) return [0, 0, Math.min(W, 6), Math.min(H, 6)]; const x = Math.floor(f!.x * W), y = Math.floor(f!.y * H); return [x, y, Math.ceil((f!.x + f!.w) * W) - x, Math.ceil((f!.y + f!.h) * H) - y]; }, on = tiny || !!f;
    for (const t of [this.rt, this.a, this.b, this.rays, this.mirror, this.puffs.rt]) { t.scissorTest = on; if (on) t.scissor.set(...(box(t.width, t.height) as [number, number, number, number])); }
    this.gl.setScissorTest(on); if (on) this.gl.setScissor(...(box(this.w, this.h) as [number, number, number, number]));
  }
  private draw(dt: number, tiny = false) {
    this.u.uTime.value = this.time; const p = this.pose(dt), { white, sh } = p, reveal = tiny && this.view !== 'board' ? 1 : p.reveal, g = this.gl, c = this.cam, U = (m: T.Mesh) => (m.material as T.ShaderMaterial).uniforms, s = this.u.uSun.value as T.Vector3; if (tiny) this.air.group.visible = true;
    this.trim(this.view === 'seat' ? this.gap : null, tiny);
    const world = reveal > 0, air = this.view === 'seat'; this.land.visible = world; for (const o of [this.clip?.group, this.city, this.river]) if (o) o.visible = !air; if (world && !air) this.clip?.update(c.position); this.puffs.draw(g, c, CLOUDS[this.view] ?? null); this.u.uFlat.value = CLOUDS[this.view] ? 0 : 1;
    const reflect = world && !air && this.view !== 'flight' && this.view !== 'rooms' && !!this.river; if (this.river) { (this.river.material as T.ShaderMaterial).uniforms.uMirrorOn.value = reflect ? 1 : 0; (this.river.material as T.ShaderMaterial).uniforms.uRes.value.set(this.w, this.h); }
    if (reflect) {
      const m = this.mirrorCam, f = new T.Matrix4().makeScale(1, -1, 1), sides: [T.Material, T.Side][] = []; m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrixInverse.copy(c.projectionMatrixInverse); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorldInverse.multiplyMatrices(c.matrixWorldInverse, f); m.matrixWorld.multiplyMatrices(f, c.matrixWorld);
      this.land.traverse((o) => { const k = (o as T.Mesh).material as T.Material; if (k && k.side !== T.DoubleSide && !sides.some((q) => q[0] === k)) { sides.push([k, k.side]); k.side = k.side === T.FrontSide ? T.BackSide : T.FrontSide; } });
      this.u.uFlip.value = this.u.uFlat.value = 1; this.river!.visible = false; const v = this.plane.group.visible, pv = this.puffs.mesh.visible; this.puffs.mesh.visible = false; this.plane.group.visible = false; g.setRenderTarget(this.mirror); g.render(this.scene, m); this.plane.group.visible = v; this.puffs.mesh.visible = pv; this.river!.visible = true; this.u.uFlip.value = 0; this.u.uFlat.value = CLOUDS[this.view] ? 0 : 1; for (const [k, q] of sides) k.side = q;
    }
    g.setRenderTarget(this.rt); g.render(this.scene, c);
    const pass = (m: T.Mesh, to: T.WebGLRenderTarget | null) => { g.setRenderTarget(to); g.render(m, this.quad); }, { bright, blur, rays, out } = this.pass;
    U(bright).t.value = this.rt.texture; pass(bright, this.a); for (const k of [1, 2.4]) { U(blur).t.value = this.a.texture; U(blur).d.value.set(k / this.a.width, 0); pass(blur, this.b); U(blur).t.value = this.b.texture; U(blur).d.value.set(0, k / this.a.height); pass(blur, this.a); }
    const q = s.clone().multiplyScalar(30000).add(c.position).project(c), on = world && q.z < 1 && s.dot(c.getWorldDirection(new T.Vector3())) > 0.2 && this.view !== 'flight', r = U(rays); r.t.value = this.rt.texture; r.z.value = this.rt.depthTexture; r.s.value.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5); r.asp.value = this.w / this.h; r.on.value = on ? 1 : 0; pass(rays, this.rays); if (on && this.lite) { U(blur).t.value = this.rays.texture; U(blur).d.value.set(1 / this.a.width, 0); pass(blur, this.b); U(blur).t.value = this.b.texture; U(blur).d.value.set(0, 1 / this.a.height); pass(blur, this.rays); }
    const o = U(out); o.t.value = this.rt.texture; o.r.value = this.rays.texture; o.b.value = this.a.texture; o.ex.value = SUNS[this.view][4]; o.reveal.value = reveal; o.white.value = white; o.time.value = this.time; o.rayAmt.value = this.view === 'hero' ? 0.6 : 0.85; o.tone.value = RICH[this.view] ?? 0; const fog = air || this.view === 'hero'; o.over.value = fog ? 1 : 0; o.page.value.set(...(fog ? [0.87, 0.835, 0.775] : [0.9569, 0.9725, 0.9451])); if (fog) o.white.value = this.mist; this.scene.environmentIntensity = air ? 0.75 : 1; this.fill.intensity = air ? 1.15 : this.view === 'hero' ? 0.3 : 0; o.asp.value = this.w / this.h; o.sh.value = sh; o.so.value.set(0.05 * this.fly.size, -0.09 * this.fly.size).multiplyScalar(this.view === 'flight' ? 1 + reveal * 0.6 : 0); if (!tiny) pass(out, null);
  }
  /** Forget past timings, for example after the view changed. */
  calm() { this.slow = []; this.rest = 12; }
  /**
   * Watch the time between frames and lower the sharpness until it runs smoothly. Call it before drawing, because changing
   * the size empties the canvas. Returns true when even the lowest setting is too slow to be worth showing.
   */
  tune(ms: number, w: number, h: number) {
    // While the city is still being built some of each gap is the builder's, so more is allowed then.
    if (this.rest > 0) { this.rest -= Math.max(1, ms / 40); return false; } this.slow.push(ms); const n = this.slow.length; if (n < 5 || (n < 45 && this.slow.reduce((a, b) => a + b, 0) < 1400)) return false; const m = this.slow.sort((a, b) => a - b)[n >> 1]; this.slow = [];
    const low = this.lite ? 0.8 / Math.min(devicePixelRatio, TOP.lite) : 0.5, bad = this.lite ? 38 : 75; this.poor = m > (this.scale > low ? 180 : this.open.has('board') ? bad : bad * 2) ? this.poor + 1 : 0; if (this.poor > 1) return true;
    // A phone saving power shows 30 pictures a second however little there is to draw. Then sharpness is not the problem, so give it back.
    if (this.was && !this.fixed && m > 26 && m < 36 && this.was < 36 && m > this.was * 0.93 && this.scale <= low + 0.01) { this.fixed = true; this.scale = Math.min(1, this.scale * 1.5); this.size(w, h); this.calm(); return false; }
    if (m > (this.lite ? 22 : 26) && this.scale > low && !this.fixed) { this.was ||= m; this.scale = Math.max(low, this.scale * (m > 60 ? 0.5 : 0.8)); this.size(w, h); this.calm(); } return false;
  }
}
