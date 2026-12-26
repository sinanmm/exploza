import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp, rng, type Job } from '../art/util';
import { COMMON } from './glsl';
import { LOW, MID, PARK, ROAD, TALL, VOID, collapse } from './wfc';
import type { Land } from './terrain';

const W = 50, H = 60, C = 64, X0 = (-W * C) / 2, Z0 = -1980;
export const TOWER = new T.Vector3(470, 8, 95);

/** Plan the streets with wave function collapse, then stand buildings on the plots. */
export type Plan = { map: T.DataTexture; rect: T.Vector4; box: number[][]; oct: number[][]; trees: number[][] };
export function* planCity(land: Land): Job<Plan> {
  const cx = (x: number) => X0 + (x + 0.5) * C, cz = (y: number) => Z0 + (y + 0.5) * C;
  const open = (x: number, y: number) => { const X = cx(x), Z = cz(y); for (const [a, b] of [[-32, -32], [32, -32], [-32, 32], [32, 32]]) { const h = land.height(X + a * 1.15, Z + b * 1.15); if (h < 6 || h > 34) return false; } return Math.hypot(X - TOWER.x, Z - TOWER.z) > 105; };
  const core = (x: number, y: number) => Math.exp(-((cx(x) - 120) ** 2) / 520000 - ((cz(y) + 520) ** 2) / 420000) + 0.55 * Math.exp(-((cx(x) + 900) ** 2) / 160000 - ((cz(y) + 250) ** 2) / 90000);
  const { plan } = yield* collapse(W, H, 11, open, (k, x, y) => { const c = core(x, y); return k === TALL ? 0.05 + 2.6 * c : k === LOW ? Math.max(0.05, 1.1 - 1.6 * c) : k === MID ? 0.9 : k === PARK ? 0.8 : k === VOID ? 0 : 1; });
  const px = new Uint8Array(W * H * 4); plan.forEach((t, i) => { px[i * 4] = t.kind; px[i * 4 + 1] = t.mask; px[i * 4 + 3] = 255; });
  const map = new T.DataTexture(px, W, H); map.magFilter = map.minFilter = T.NearestFilter; map.needsUpdate = true;

  const r = rng(5), box: number[][] = [], oct: number[][] = [], trees: number[][] = [];
  const add = (x: number, z: number, y: number, w: number, h: number, d: number, kind: number, seed: number, round = false) => (round ? oct : box).push([x, y, z, w, h, d, kind, seed]);
  plan.forEach((t, i) => {
    const x = i % W, y = (i / W) | 0, X = cx(x), Z = cz(y), g = land.height(X, Z) - 1, c = core(x, y), s = r();
    if (t.kind === TALL) {
      const tall = lerp(95, 175, r()) * (0.75 + 0.95 * c) + (r() > 0.86 ? 90 : 0), w = lerp(27, 38, r()), d = lerp(27, 38, r()), round = r() > 0.72, k = r() > 0.25 ? 0 : 1, a = X + (r() - 0.5) * 12, b = Z + (r() - 0.5) * 12;
      add(X, Z, g, 54, lerp(12, 24, r()), 54, 3, s); add(a, b, g, w, tall, d, k, s, round);
      const q = r(); if (q > 0.6) { add(a, b, g + tall, w * 0.74, tall * 0.13, d * 0.74, k, s, round); if (q > 0.8) { add(a, b, g + tall * 1.13, w * 0.42, tall * 0.08, d * 0.42, k, s, round); add(a, b, g + tall * 1.2, 1.6, 42, 1.6, 4, s); } } else { add(a, b, g + tall, w * 0.62, 6, d * 0.5, 4, s); if (q > 0.3) add(a + w * 0.2, b, g + tall, w * 0.2, 11, d * 0.25, 4, s); }
    } else if (t.kind === MID) {
      const n = r() > 0.5 ? 2 : 1, turn = r() > 0.5;
      for (let j = 0; j < n; j++) { const h = lerp(38, 92, r()) * (0.8 + 0.5 * c), o = n === 2 ? (j - 0.5) * 32 : 0, w = turn ? 48 : n === 2 ? 17 : 26, d = turn ? (n === 2 ? 17 : 26) : 48; add(X + (turn ? 0 : o), Z + (turn ? o : 0), g, w, h, d, r() > 0.45 ? 2 : 1, r()); add(X + (turn ? 0 : o) + (r() - 0.5) * 12, Z + (turn ? o : 0), g + h, 8, 5, 8, 4, s); }
    } else if (t.kind === LOW) {
      for (const [a, b] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) { if (r() < 0.16) { trees.push([X + a, g, Z + b, lerp(6, 10, r())]); continue; } add(X + a, Z + b, g, lerp(17, 25, r()), lerp(9, 30, r()), lerp(17, 25, r()), r() > 0.5 ? 2 : 1, r()); }
    } else if (t.kind === PARK) for (let j = 0; j < 14; j++) trees.push([X + (r() - 0.5) * 58, g, Z + (r() - 0.5) * 58, lerp(5, 11, r())]);
    else if (t.kind === ROAD && t.mask !== 15) for (let j = 0; j < 4; j++) if (r() > 0.35) { const o = (j / 4 - 0.375) * C, e = r() > 0.5 ? 18 : -18; trees.push(t.mask & 5 ? [X + e, g, Z + o, lerp(3.5, 6, r())] : [X + o, g, Z + e, lerp(3.5, 6, r())]); }
  });
  // Trees along both river banks.
  yield; for (let x = -3200; x < 3200; x += 13) { if (x % 8 === 0) yield; let z = -400; while (z < 1400 && land.height(x, z) > 2) z += 6; let q = z; while (q < 2200 && land.height(x, q) < 2) q += 6; for (const e of [z - 26, q + 26]) if (r() > 0.25 && Math.hypot(x - TOWER.x, e - TOWER.z) > 60) trees.push([x + r() * 8, land.height(x, e) - 1, e + (r() - 0.5) * 16, lerp(5, 10, r())]); }
  return { map, rect: new T.Vector4(X0, Z0, W * C, H * C), box, oct, trees };
}

const VERT = `attribute vec3 iPos,iSize; attribute vec2 iKind; varying vec3 vW,vN; flat varying vec3 vI; flat varying float vH;
  void main(){ vec3 p=position*iSize+iPos; vW=p; vN=normalize(normal/iSize); vI=vec3(iKind,iPos.y); vH=iSize.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
/** Facades. Behind every pane is a room found by ray-box intersection, with no extra geometry: interior mapping. */
const FRAG = `${COMMON} varying vec3 vW,vN; flat varying vec3 vI; flat varying float vH;
  vec3 room(vec2 g,vec3 rd,float s,out float lit){
    vec2 q=vec2(g.x*.5,g.y), id=floor(q); vec3 p=vec3(fract(q),0.), d=vec3(rd.x*.5,rd.y,rd.z); float a=h21(id+s*91.), b=h21(id*1.7+s*33.+4.);
    lit=step(1.-mix(.1,.2+.55*step(.76,h21(vec2(id.y,s*71.))),uNight),h21(id+s*57.+9.))*mix(.45,1.15,b);
    vec3 t=vec3(((d.x>0.?1.:0.)-p.x)/d.x,((d.y>0.?1.:0.)-p.y)/d.y,1./max(d.z,1e-3)); float m=min(t.x,min(t.y,t.z)); vec3 h=p+d*m;
    vec3 wall=mix(vec3(.62,.58,.5),mix(vec3(.3,.42,.4),vec3(.66,.5,.36),b),step(.6,a)), c;
    if(m==t.y) c=d.y>0.?vec3(.8)+3.2*smoothstep(.16,.13,abs(h.x-.5))*smoothstep(.3,.27,abs(h.z-.5)):mix(vec3(.3,.2,.12),vec3(.2,.22,.22),step(.5,b))*(.8+.2*step(.5,fract(h.x*8.)));
    else if(m==t.z){ c=wall; vec2 f=(h.xy-vec2(.3+.4*b,.56))/vec2(.17,.15); if(max(abs(f.x),abs(f.y))<1.) c=mix(vec3(.12,.28,.3),vec3(.75,.42,.2),h21(id+7.)); if(abs(h.x-.12-.7*a)<.09&&h.y<.7) c*=.45; }
    else c=wall*.82;
    // One layer of furniture part way into the room.
    float z=.38+.3*b, k=z/max(d.z,1e-3); if(k<m){ vec3 f=p+d*k; float desk=step(f.y,.3)*step(abs(f.x-.5),.34)*step(.24,f.y)+step(f.y,.3)*step(abs(abs(f.x-.5)-.31),.025); float chair=step(length((f.xy-vec2(.36+.3*a,.36))/vec2(.085,.15)),1.); float plant=step(length((f.xy-vec2(.88,.3))/vec2(.08,.24+.05*sin(f.x*90.))),1.); if(desk+chair>0.&&a>.25) c=vec3(.1,.075,.055); if(plant>0.&&b>.4) c=vec3(.05,.13,.05); }
    float fall=1.1-.55*h.z*.6; return c*fall*mix(vec3(1.,.74,.44),vec3(.86,.95,1.),step(.62,b))*(.7+.7*a);
  }
  void main(){
    if(uFlip>.5&&vW.y<.0) discard; vec3 n=normalize(vN),v=normalize(vW-cameraPosition); float kind=vI.x,s=vI.y,sh=sunShadow(vW,n),y=vW.y-vI.z; vec3 c;
    float ao=.45+.55*smoothstep(0.,34.,y);
    if(n.y>.5||kind>3.5){ vec3 a=kind>3.5?vec3(.24,.25,.25):vec3(.2,.2,.19)*(.7+.6*texture(uNoise,vW.xz/40.).r); c=a*(uSunCol*max(dot(n,uSun),0.)*sh+ambient(n)); if(kind>3.5&&vH>30.) c+=vec3(3.,.12,.06)*uNight*step(vH-2.5,y); }
    else {
      vec3 T=normalize(cross(vec3(0.,1.,0.),n)); float fh=kind<.5?4.:kind>2.5?5.:3.2, ww=kind<.5?1.6:kind<1.5?2.3:kind<2.5?3.1:4.;
      vec2 g=vec2(dot(vW,T)+s*70.,y)/vec2(ww,fh), id=floor(g), f=fract(g), w=fwidth(g); float lod=smoothstep(.35,1.1,max(w.x*.6,w.y));
      vec2 lo=kind<.5?vec2(.03,.1):kind<1.5?vec2(.2,.27):kind<2.5?vec2(.11,.3):vec2(.05,.14), hi=kind<.5?vec2(.97,.98):kind<1.5?vec2(.8,.84):kind<2.5?vec2(.89,.88):vec2(.95,.9);
      vec2 a=smoothstep(lo-w,lo+w,f)*(1.-smoothstep(hi-w,hi+w,f)); float full=(hi.x-lo.x)*(hi.y-lo.y), glass=mix(a.x*a.y,full,lod);
      vec3 wall=kind<.5?mix(vec3(.1,.13,.14),vec3(.3,.31,.3),step(.6,s)):mix(mix(vec3(.42,.38,.32),vec3(.36,.24,.18),step(.66,s)),vec3(.5,.5,.48),step(.3,s)*step(s,.55));
      wall*=.82+.3*texture(uNoise,vec2(g.x*.06,y*.004)).r; if(kind>1.5&&kind<2.5) wall*=1.-.35*step(f.y,.14)*(1.-lod);
      vec3 body=wall*(uSunCol*max(dot(n,uSun),0.)*sh+ambient(n)*ao);
      vec3 rd=vec3(dot(v,T)/ww,v.y/fh,dot(v,-n)/6.5); float lit,cell=h21(id+s*13.); vec3 rm=room(g,rd,s,lit);
      float avg=mix(.12,.2+.5*step(.76,h21(vec2(floor(g.y),s*71.))),uNight); vec3 far=vec3(.68,.44,.24)*avg*(.55+.9*h21(floor(g/vec2(3.,2.))+s*9.)); vec3 in_=mix(rm*(lit*mix(.35,.9,uNight)+.05*uAmb),far*mix(.3,.72,uNight),lod);
      in_=mix(in_,vec3(.5,.42,.32)*(.06+.8*lit)*mix(.5,.9,uNight),step(.88,cell)*(1.-lod)*smoothstep(.0,.1,f.x));
      vec3 nr=normalize(n+(T*(h21(id+3.)-.5)+vec3(0.,1.,0.)*(h21(id+5.)-.5))*.022*(1.-lod)), R=reflect(v,nr); float F=mix(.1,.24,step(.5,s))+.76*pow(1.-clamp(dot(-v,nr),0.,1.),5.);
      vec3 tint=mix(vec3(.72,.95,.9),vec3(1.,.93,.82),step(.7,s)), refl=mix(skyLut(normalize(vec3(R.x,max(R.y,0.)+.015,R.z)))*mix(1.,.42,smoothstep(.03,-.05,R.y)),uGnd+ambient(-n)*.12,smoothstep(0.,-.4,R.y))*tint; refl+=uSunCol*tint*sh*18.*pow(max(dot(R,uSun),0.),900.);
      c=mix(body,mix(in_,refl,F),glass);
    }
    gl_FragColor=vec4(aerial(c,vW),0.); }`;

const TREE_V = `attribute vec4 iTree; varying vec3 vW,vN; varying float vS; void main(){ float s=iTree.w; vec3 q=position; float a=fract(iTree.x*.37+iTree.z*.11); q*=1.+.22*sin(position.yzx*5.+a*40.); vec3 p=q*vec3(s*.62,s*.6,s*.62)+iTree.xyz+vec3(0.,s*.62,0.); vW=p; vN=normalize(normal+.35*sin(position.zxy*9.+a*30.)); vS=a; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const TREE_F = `${COMMON} varying vec3 vW,vN; varying float vS; void main(){ if(uFlip>.5&&vW.y<0.) discard; vec3 n=normalize(vN); float k=texture(uNoise,(vW.xz+vW.y)/9.).r; vec3 a=mix(vec3(.03,.075,.022),vec3(.085,.13,.03),vS*k*1.6); float sh=sunShadow(vW,n); vec3 v=normalize(vW-cameraPosition);
  vec3 c=a*(uSunCol*(max(dot(n,uSun),0.)*.8+.2)*sh+ambient(n)*(.45+.55*k)); c+=a*vec3(1.3,1.2,.3)*uSunCol*sh*pow(max(dot(v,uSun),0.),3.)*.9; gl_FragColor=vec4(aerial(c,vW),0.); }`;
const SOLID_V = `attribute vec4 color; varying vec3 vW,vN; varying vec4 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; vC=color; gl_Position=projectionMatrix*viewMatrix*w; }`;
const SOLID_F = `${COMMON} varying vec3 vW,vN; varying vec4 vC; void main(){ if(uFlip>.5&&vW.y<0.) discard; vec3 n=normalize(vN); vec3 R=reflect(normalize(vW-cameraPosition),n); vec3 c=vC.rgb*(uSunCol*max(dot(n,uSun),0.)*sunShadow(vW,n)+ambient(n))+.08*skyLut(vec3(R.x,abs(R.y),R.z)); c+=vC.a*mix(vec3(.55,1.,.1),vec3(.2,1.,.75),smoothstep(60.,470.,vW.y))*mix(.35,2.6,uNight); gl_FragColor=vec4(aerial(c,vW),0.); }`;

const paint = (g: T.BufferGeometry, c: number[]) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set(c, i * 4); g.setAttribute('color', new T.BufferAttribute(a, 4)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
const beam = (a: T.Vector3, b: T.Vector3, r: number, c: number[], sides = 6) => { const g = new T.CylinderGeometry(r, r, a.distanceTo(b), sides, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return paint(g, c); };

/** Canton Tower: straight columns between a wide ring and a small ring turned against it. */
function* cantonTower(): Job<T.BufferGeometry> {
  const RB = 37, RT = 25, TW = 1.98, HT = 454, N = 24, parts: T.BufferGeometry[] = [], steel = [0.36, 0.37, 0.36, 0.05], ring = [0.3, 0.31, 0.3, 0.32];
  const p = (a: number, k: number) => new T.Vector3(lerp(Math.cos(a) * RB, Math.cos(a + TW) * RT, k), k * HT, lerp(Math.sin(a) * RB, Math.sin(a + TW) * RT, k) * 0.86);
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832; parts.push(beam(p(a, 0), p(a, 1), 1.15, steel, 7)); }
  for (let j = 0; j <= 46; j++) { const k = j / 46, pts = Array.from({ length: 48 }, (_, i) => p((i / 48) * 6.2832, k)); const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 48, 0.42, 4, true); parts.push(paint(g, ring)); yield; }
  const rad = (k: number) => Math.hypot(lerp(RB, Math.cos(TW) * RT, k), Math.sin(TW) * RT * k) * 0.8;
  for (const [a, b] of [[0, 0.06], [0.19, 0.26], [0.35, 0.42], [0.62, 0.66], [0.78, 0.97]]) { const g = new T.LatheGeometry(Array.from({ length: 7 }, (_, i) => new T.Vector2(rad(lerp(a, b, i / 6)), lerp(a, b, i / 6) * HT)), 28); g.scale(1, 1, 0.86); parts.push(paint(g, [0.07, 0.12, 0.12, 0.1])); }
  parts.push(paint(new T.CylinderGeometry(7.5, 8.5, HT, 14).translate(0, HT / 2, 0), [0.2, 0.21, 0.2, 0]));
  for (const [y, h, r0, r1] of [[HT, 60, 6, 3.4], [HT + 60, 50, 3, 1.6], [HT + 110, 36, 1, 0.3]]) parts.push(paint(new T.CylinderGeometry(r1, r0, h, 8).translate(0, y + h / 2, 0), [0.4, 0.4, 0.38, 0.25]));
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}
function bridge(land: Land, x: number) {
  let z0 = -200; while (land.height(x, z0) > 0) z0 += 5; let z1 = z0 + 20; while (land.height(x, z1) < 0) z1 += 5; const parts: T.BufferGeometry[] = [], white = [0.6, 0.62, 0.6, 0.03], a = z0 - 90, b = z1 + 90, y = 26;
  const bx = (w: number, h: number, d: number, X: number, Y: number, Z: number, c = white) => parts.push(paint(new T.BoxGeometry(w, h, d).translate(X, Y, Z), c));
  bx(30, 3, b - a, x, y, (a + b) / 2); bx(1, 1.6, b - a, x - 15, y + 2, (a + b) / 2, [0.5, 0.5, 0.45, 0.22]); bx(1, 1.6, b - a, x + 15, y + 2, (a + b) / 2, [0.5, 0.5, 0.45, 0.22]);
  for (const q of [0.3, 0.7]) { const z = lerp(z0, z1, q); for (const s of [-1, 1]) { parts.push(beam(new T.Vector3(x + s * 19, -16, z), new T.Vector3(x + s * 5, 112, z), 2.6, white, 6)); for (let i = 1; i < 11; i++) for (const e of [-1, 1]) parts.push(beam(new T.Vector3(x + s * 6.5, 104 - i * 3, z), new T.Vector3(x + s * 14.5, y + 1, z + e * i * 11), 0.22, [0.7, 0.72, 0.7, 0.05], 3)); } bx(16, 5, 5, x, 108, z); }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}

export function* buildCity(land: Land, plan: Plan, u: Record<string, T.IUniform>, lite: boolean): Job<T.Group> {
  const g = new T.Group(), mk = (v: string, f: string) => new T.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: u, blending: T.NoBlending }), fac = mk(VERT, FRAG);
  const inst = (base: T.BufferGeometry, l: number[][]) => { const q = new T.InstancedBufferGeometry(); q.index = base.index; q.attributes = { ...base.attributes }; const c = (o: number, n: number) => new T.InstancedBufferAttribute(new Float32Array(l.flatMap((b) => b.slice(o, o + n))), n); q.setAttribute('iPos', c(0, 3)); q.setAttribute('iSize', c(3, 3)); q.setAttribute('iKind', c(6, 2)); q.instanceCount = l.length; const m = new T.Mesh(q, fac); m.frustumCulled = false; g.add(m); };
  inst(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), plan.box); yield;
  const oct = new T.CylinderGeometry(0.54, 0.54, 1, 16, 1, false).toNonIndexed(); oct.translate(0, 0.5, 0); oct.computeVertexNormals(); inst(oct, plan.oct); yield;
  const ico = new T.IcosahedronGeometry(1, lite ? 0 : 2), tg = new T.InstancedBufferGeometry(); tg.index = ico.index; tg.attributes = { ...ico.attributes }; tg.setAttribute('iTree', new T.InstancedBufferAttribute(new Float32Array(plan.trees.flat()), 4)); tg.instanceCount = plan.trees.length;
  const trees = new T.Mesh(tg, mk(TREE_V, TREE_F)); trees.frustumCulled = false; g.add(trees); if (lite) ico.setAttribute('normal', ico.attributes.position); tg.setAttribute('normal', ico.attributes.normal); yield;
  const tw = new T.Mesh(yield* cantonTower(), mk(SOLID_V, SOLID_F)); tw.position.copy(TOWER); tw.name = 'tower'; g.add(tw); yield; g.add(new T.Mesh(bridge(land, -620), mk(SOLID_V, SOLID_F)));
  return g;
}

/** Depth of the city as seen from the sun. Drawn once per sun position because nothing in it moves. */
export function sunShadow(gl: T.WebGLRenderer, city: T.Object3D, sun: T.Vector3, u: Record<string, T.IUniform>, px: number) {
  const rt = new T.WebGLRenderTarget(px, px, { depthTexture: new T.DepthTexture(px, px, T.UnsignedIntType), format: T.RedFormat }), cam = new T.OrthographicCamera(-1900, 1900, 1900, -1900, 10, 9000);
  cam.position.set(0, 0, -100).addScaledVector(sun, 4500); cam.lookAt(0, 0, -100); cam.updateMatrixWorld();
  const s = new T.Scene(), p = city.parent, old = u.uSunMap.value; u.uSunMap.value = BLANK; s.add(city); gl.setRenderTarget(rt); gl.clear(); gl.render(s, cam); gl.setRenderTarget(null); p?.add(city); u.uSunMap.value = old;
  return { map: rt.depthTexture as T.Texture, mat: new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse) };
}
/** Stands in for a shadow map where nothing throws a shadow. */
export const BLANK = (() => { const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
