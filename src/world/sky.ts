import * as T from 'three';
import { COMMON, SKY_LUT } from './glsl';

const Re = 6371e3, Ra = 6471e3, bR = [5.8e-6, 13.5e-6, 33.1e-6], bO = [0.65e-6, 1.881e-6, 0.085e-6], bM = 1.54e-5;
/** Colour of direct sunlight once it has crossed the air at this height above the horizon. */
export function sunlight(dir: T.Vector3) {
  const n = 60, od = [0, 0, 0], y0 = Re + 200, b = y0 * dir.y, L = -b + Math.sqrt(b * b - y0 * y0 + Ra * Ra);
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * L, h = Math.sqrt(y0 * y0 + t * t + 2 * t * b) - Re, k = L / n; od[0] += Math.exp(-h / 8000) * k; od[1] += Math.exp(-h / 1200) * k; od[2] += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * k; }
  return new T.Vector3(...([0, 1, 2].map((c) => Math.exp(-bR[c] * od[0] - bM * od[1] - bO[c] * od[2])) as [number, number, number]));
}

export const fullscreen = (mat: T.Material) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)); const m = new T.Mesh(g, mat); m.frustumCulled = false; return m; };
export const FSV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }';

/** Everything that follows from where the sun stands. */
export type SunLight = { sky: T.Texture; env: T.Texture; sun: T.Vector3; col: T.Vector3; amb: T.Vector3; hor: T.Vector3; gnd: T.Vector3 };
export class Sky {
  dome: T.Mesh; private pass = fullscreen(new T.ShaderMaterial({ vertexShader: FSV, fragmentShader: SKY_LUT, uniforms: { uSunDir: { value: new T.Vector3() } }, depthTest: false }));
  private pmrem: T.PMREMGenerator; private cam = new T.Camera(); private envScene = new T.Scene();
  constructor(private gl: T.WebGLRenderer, private u: Record<string, T.IUniform>) {
    this.pmrem = new T.PMREMGenerator(gl);
    const frag = (env: boolean) => `${COMMON} varying vec3 vD; uniform float uClouds, uFlat; void main(){ vec3 d=normalize(vD), c=skyLut(d); float m=dot(d,uSun);
      ${env ? 'c+=uSunCol*8.*smoothstep(.985,.999,m);' : `
      if(d.y>.004){ vec2 p=(cameraPosition.xz+d.xz*(5200./(d.y+.05)))/52000.; float a=fbmT(p*vec2(1.,2.3)+uTime*.0006), b=fbmT(p*3.1+a*.5);
        float ci=smoothstep(.5,.82,a*.7+b*.34)*smoothstep(.0,.16,d.y)*uClouds;
        vec2 q=(cameraPosition.xz+d.xz*(1500./(d.y+.03)))/21000.; float e=fbmT(q+uTime*.0009), e2=fbmT(q+normalize(uSun.xz)*.012); float cu=smoothstep(.53,.72,e)*smoothstep(.015,.09,d.y)*uClouds;
        float f=pow(max(m,0.),6.)*.8+pow(max(m,0.),60.)*1.6; vec3 lit=uSunCol*(.35+f)+uAmb*.7+uHor*.25; float s=clamp((e2-e)*7.+.5,0.,1.);
        c=mix(c,lit*.95,ci*.55); c=mix(c,mix(lit*.42,lit*1.15,s),cu*.8*exp(-max(0.,.05-d.y)*30.)*uFlat); }
      c+=uSunCol*(60.*smoothstep(.99994,.99997,m)+1.2*pow(max(m,0.),1800.)+.18*pow(max(m,0.),120.));`}
      gl_FragColor=vec4(${env ? 'clamp(c,0.,60.)' : 'c'},0.); }`;
    const vert = 'varying vec3 vD; void main(){ vec4 w=modelMatrix*vec4(position,0.); vD=w.xyz; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*w.xyz,1.)).xyww; }';
    const mk = (env: boolean) => new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag(env), uniforms: { ...u, uClouds: u.uClouds }, side: T.BackSide, depthWrite: false, blending: T.NoBlending });
    this.dome = new T.Mesh(new T.SphereGeometry(100, 48, 24), mk(false)); this.dome.frustumCulled = false; this.dome.renderOrder = 5;
    const e = new T.Mesh(new T.SphereGeometry(100, 48, 24), mk(true)); e.frustumCulled = false; this.envScene.add(e);
  }
  /** Work out the sky for one sun position. The shared values are left pointing at it; the caller puts back what it needs. */
  bake(elev: number, azim: number): SunLight {
    const g = this.gl, x = g.getContext() as WebGL2RenderingContext, c = Math.cos(elev), s = new T.Vector3(Math.sin(azim) * c, Math.sin(elev), -Math.cos(azim) * c), lut = new T.WebGLRenderTarget(512, 256, { type: T.HalfFloatType, wrapS: T.RepeatWrapping, depthBuffer: false });
    (this.pass.material as T.ShaderMaterial).uniforms.uSunDir.value.copy(s); g.setRenderTarget(lut); g.render(this.pass, this.cam);
    // Whole floats are the one format every graphics chip must be able to hand back.
    const px = new Float32Array(512 * 256 * 4); g.setRenderTarget(lut); x.readPixels(0, 0, 512, 256, x.RGBA, x.FLOAT, px); g.setRenderTarget(null);
    const at = (d: T.Vector3) => { const l = Math.asin(d.y), i = (Math.min(255, Math.floor((0.5 + 0.5 * Math.sign(l) * Math.sqrt(Math.abs(l) / (Math.PI / 2))) * 256)) * 512 + (Math.floor((Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5) * 512) & 511)) * 4; return new T.Vector3(px[i], px[i + 1], px[i + 2]); };
    const amb = new T.Vector3(), hor = new T.Vector3(); let w = 0;
    for (let i = 0; i < 8; i++) for (let j = 1; j < 5; j++) { const a = (i / 8) * 6.283, e = (j / 5) * 1.57, k = Math.sin(e) * Math.cos(e) + 0.05; amb.addScaledVector(at(new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))), k); w += k; }
    amb.divideScalar(w); for (let j = 0; j < 6; j++) hor.add(at(new T.Vector3(s.x, Math.max(0.03, s.y) + 0.06 * j, s.z).normalize())); hor.divideScalar(6);
    if (!(amb.x > 0 && amb.y > 0 && hor.x > 0)) throw new Error('The sky could not be read back');
    const col = sunlight(new T.Vector3(s.x, Math.max(s.y, 0.012), s.z).normalize()).multiplyScalar(5.2 * T.MathUtils.smoothstep(s.y, -0.03, 0.05)), gnd = amb.clone().multiplyScalar(0.22); amb.multiplyScalar(1.15); hor.multiplyScalar(0.55);
    const u = this.u; Object.entries({ uSky: lut.texture, uSun: s, uSunCol: col, uAmb: amb, uHor: hor, uGnd: gnd, uFlip: 0 }).forEach(([k, v]) => { u[k].value = v; });
    return { sky: lut.texture, env: this.pmrem.fromScene(this.envScene, 0.02, 1, 1000).texture, sun: s, col, amb, hor, gnd };
  }
}
