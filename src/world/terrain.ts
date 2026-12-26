import * as T from 'three';
import type { Job } from '../art/util';
import { COMMON } from './glsl';
import { FSV, fullscreen } from './sky';

export const SIZE = 20480;
export class Land {
  n = 0; h = new Float32Array(0); tex!: T.DataTexture; norm!: T.DataTexture;
  /** Fetch the packed heights. They are plain bytes, not a picture, because some private-browsing modes alter pixels read back from pictures. */
  static async file(url: string) { const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`Terrain: ${r.status}`); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
  /** Three planes, each value stored as its difference from what its neighbours predict: height high byte, height low byte, water flow. See scripts/bake-terrain.mjs. */
  static *load(p: Uint8Array): Job<Land> {
    const n = Math.round(Math.sqrt(p.length / 3)), N = n * n, l = new Land(), raw = new Float32Array(N), v = new Uint16Array(N), fl = new Uint8Array(N), nm = new Uint8Array(N * 4), half = new Uint16Array(N); l.n = n;
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const k = j * n + i, a = i ? v[k - 1] : 0, b = j ? v[k - n] : 0, c = i && j ? v[k - n - 1] : 0; v[k] = a + b - c + p[k] * 256 + p[N + k]; fl[k] = (i ? fl[k - 1] : 0) + p[2 * N + k]; raw[k] = (v[k] / 8191) * 1140 - 40; } if (j % 32 === 0) yield; }
    // A light blur removes the 13-bit steps left by the compact file.
    l.h = raw.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; l.h[k] = raw[k] * 0.4 + (raw[k - 1] + raw[k + 1] + raw[k - n] + raw[k + n]) * 0.15; if (i === 1 && j % 64 === 0) yield; }
    const s = SIZE / (n - 1), at = (i: number, j: number) => l.h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (i === 0 && j % 24 === 0) yield; const k = j * n + i, gx = (at(i + 1, j) - at(i - 1, j)) / (2 * s), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * s), q = 1 / Math.hypot(gx, 1, gz);
      const dip = (at(i - 4, j) + at(i + 4, j) + at(i, j - 4) + at(i, j + 4)) / 4 - l.h[k];
      nm[k * 4] = (-gx * q * 0.5 + 0.5) * 255; nm[k * 4 + 1] = (-gz * q * 0.5 + 0.5) * 255; nm[k * 4 + 2] = fl[k]; nm[k * 4 + 3] = Math.min(255, Math.max(60, 215 - dip * 4.2)); half[k] = T.DataUtils.toHalfFloat(l.h[k]);
    }
    const mk = (d: Uint8Array | Uint16Array, f: T.PixelFormat, t: T.TextureDataType, mip: boolean) => { const o = new T.DataTexture(d as Uint8Array<ArrayBuffer>, n, n, f, t); o.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; o.magFilter = T.LinearFilter; o.generateMipmaps = mip; o.anisotropy = mip ? 8 : 1; o.needsUpdate = true; return o; };
    l.tex = mk(half, T.RedFormat, T.HalfFloatType, false); l.norm = mk(nm, T.RGBAFormat, T.UnsignedByteType, true);
    return l;
  }
  height(x: number, z: number) { const n = this.n, u = Math.min(n - 1.001, Math.max(0, (x / SIZE + 0.5) * (n - 1))), v = Math.min(n - 1.001, Math.max(0, (z / SIZE + 0.5) * (n - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i, h = this.h; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b; }
  /** Walk every point towards the sun so that ridges throw real shadows into the valleys. */
  *shadows(sun: T.Vector3, step: number): Job<T.DataTexture> {
    const n = this.n, w = n / step, d = new Uint8Array(w * w), s = SIZE / (n - 1), l = Math.hypot(sun.x, sun.z), dx = sun.x / l, dz = sun.z / l, rise = sun.y / l;
    for (let j = 0; j < n; j += step) for (let i = 0; i < n; i += step) { if (i === 0 && j % (4 * step) === 0) yield; const h = this.h[j * n + i]; let o = 1, t = 1.5; for (let k = 0; k < 26; k++) { const x = (i + dx * t) | 0, y = (j + dz * t) | 0; if (x < 0 || y < 0 || x >= n || y >= n) break; const g = h + rise * t * s - this.h[y * n + x]; if (g > 900) break; o = Math.min(o, 1 + g / (t * s * 0.035)); if (o <= 0) break; t *= 1.22; } d[(j / step) * w + i / step] = Math.max(0, o) * 255; }
    const t = new T.DataTexture(d, w, w, T.RedFormat, T.UnsignedByteType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
  }
}

/** Four seamless ground materials, painted on the GPU. Alpha holds height, used for relief and for blending. */
export function splats(gl: T.WebGLRenderer, size: number) {
  const mat = new T.ShaderMaterial({ vertexShader: FSV, depthTest: false, uniforms: { k: { value: 0 } }, fragmentShader: `precision highp float; varying vec2 vUv; uniform int k;
    vec2 h2(vec2 p,float P){ p=mod(p,P); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973)+float(k)*.17); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
    float vn(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i,P).x,h2(i+vec2(1,0),P).x,f.x),mix(h2(i+vec2(0,1),P).x,h2(i+1.,P).x,f.x),f.y); }
    float fb(vec2 p,float P){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p,P); p*=2.; P*=2.; a*=.5; } return s; }
    vec3 wo(vec2 p,float P){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h2(i+g,P); float d=length(g+o*.9-f)*(.8+.5*o.x); if(d<a){b=a;a=d;id=o.y;} else if(d<b)b=d; } return vec3(a,b,id); }
    void main(){ vec3 c; float h; vec2 p=vUv;
      if(k==0){ vec3 w=wo(p*20.,20.),v=wo(p*42.+7.,42.); float t=sqrt(max(0.,1.-w.x*w.x*1.2)),l=sqrt(max(0.,1.-v.x*v.x*1.3)); h=t*.7+l*.3; c=mix(vec3(.012,.03,.013),mix(vec3(.034,.085,.026),vec3(.085,.125,.03),w.z*w.z),h*h)*(.75+.6*fb(p*64.,64.)); }
      else if(k==1){ float f=fb(p*8.,8.),g=fb(p*90.,90.); h=.35+.4*g; c=mix(vec3(.075,.12,.03),vec3(.17,.17,.06),f)*(.6+.8*g); }
      else if(k==2){ float f=fb(p*vec2(6.,12.),6.),r=1.-abs(2.*fb(p*9.,9.)-1.),g=fb(p*50.,50.); vec3 w=wo(p*9.,9.); float cr=smoothstep(.02,.16,w.y-w.x); h=(.35*r+.35*g+.3*f)*(.45+.55*cr); c=mix(vec3(.13,.115,.1),vec3(.34,.31,.27),h*1.25)*(.8+.3*w.z); }
      else { float f=fb(p*10.,10.),g=fb(p*120.,120.); h=.3+.25*g+.12*sin((p.y+.04*f)*180.); c=mix(vec3(.21,.165,.105),vec3(.33,.27,.18),f)*(.75+.5*g); }
      gl_FragColor=vec4(c,clamp(h,0.,1.)); }` });
  const q = fullscreen(mat), cam = new T.Camera(), out: T.Texture[] = [];
  for (let i = 0; i < 4; i++) { const t = new T.WebGLRenderTarget(size, size, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, depthBuffer: false }); mat.uniforms.k.value = i; gl.setRenderTarget(t); gl.render(q, cam); out.push(t.texture); }
  gl.setRenderTarget(null); return out;
}

const CELL = 8;
/** Geometry clipmap: rings of the same small grid, each twice as coarse as the last, always centred on the eye. */
export class Clipmap {
  group = new T.Group(); private levels: { m: T.Mesh; u: Record<string, T.IUniform>; cell: number }[] = [];
  constructor(land: Land, u: Record<string, T.IUniform>, tiles: T.Texture[], city: { map: T.Texture; rect: T.Vector4 }, private n = 80, count = 8, lite = false) {
    const geo = (hole: number) => { const g = new T.BufferGeometry(), p: number[] = [], ix: number[] = [], w = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i - n / 2, 0, j - n / 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.abs(i + 0.5 - n / 2), b = Math.abs(j + 0.5 - n / 2); if (Math.max(a, b) < hole) continue; const k = j * w + i; ix.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
    const full = geo(0), ring = geo(n / 4 - 2);
    const vertexShader = `uniform sampler2D uHeight; uniform vec2 uCentre; uniform float uCell, uHalf; uniform vec3 uEye; varying vec3 vW;
      void main(){ vec2 g=position.xz, w=uCentre+g*uCell; vec2 e=abs(w-uEye.xz)/(uCell*uHalf); float k=smoothstep(.66,.92,max(e.x,e.y)); if(max(abs(g.x),abs(g.y))>uHalf-.5) k=1.;
        // Slide odd points onto the coarser ring's grid before the edge, so rings meet without cracks.
        g-=fract(g*.5)*2.*k; w=uCentre+g*uCell; float h=textureLod(uHeight,(w/${SIZE}.)*${((land.n - 1) / land.n).toFixed(6)}+.5,0.).r;
        vW=vec3(w.x,h,w.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
    const fragmentShader = `${COMMON} uniform sampler2D uNorm,uForest,uGrass,uRock,uSilt,uCity; uniform vec4 uCityRect,uHole; varying vec3 vW;
      vec4 tile(sampler2D t,vec2 p){ vec4 a=texture(t,p/110.),b=texture(t,p.yx/37.+.31); return vec4(a.rgb*.55+b.rgb*.45,a.a*.6+b.a*.4); } ${lite ? 'vec4 one(sampler2D t,vec2 p){ return texture(t,p/64.); }' : '\n#define one tile\n'}
      void main(){
        if(vW.x>uHole.x&&vW.x<uHole.z&&vW.z>uHole.y&&vW.z<uHole.w) discard; if(uFlip>.5&&vW.y<-.5) discard;
        vec4 nm=texture(uNorm,vW.xz/${SIZE}.+.5); vec3 n; n.xz=nm.xy*2.-1.; n.y=sqrt(max(.05,1.-dot(n.xz,n.xz))); float slope=1.-n.y, flow=nm.z, d=distance(vW,cameraPosition);
        // Texture splatting: slope, height and the erosion run-off decide the mix; relief decides the edges.
        float v=fbmT(vW.xz/2600.), v2=fbmT(vW.xz/420.+.5); vec4 A=tile(uForest,vW.xz),B=one(uGrass,vW.xz),C=one(uRock,vW.xz+vW.y*.7),D=one(uSilt,vW.xz);
        vec4 w=vec4(1.,smoothstep(.44,.6,v+(.5-v2)*.6)*(1.-smoothstep(120.,420.,vW.y))*.95+smoothstep(30.,9.,vW.y)*.5,smoothstep(.13,.3,slope+(v2-.5)*.2),smoothstep(.74,.95,flow)*(1.-smoothstep(.1,.28,slope))*.7+smoothstep(7.,1.5,vW.y)*2.);
        w.x*=1.-w.z*.92; vec4 H=w*(.35+vec4(A.a,B.a,C.a,D.a)); float top=max(max(H.x,H.y),max(H.z,H.w))-.16; H=max(H-top,0.); H/=dot(H,vec4(1.));
        A.rgb=mix(A.rgb,vec3(dot(A.rgb,vec3(.4)))*vec3(1.05,1.,.62),.3+.35*v2)*mix(.8,1.25,v); vec3 alb=A.rgb*H.x+B.rgb*H.y+C.rgb*H.z+D.rgb*H.w; float rel=dot(H,vec4(A.a*1.6,B.a*.3,C.a*1.3,D.a*.2)), fade=exp(-d/2600.), e=max(.7,d*.0011);
        // Relief is measured in metres on the ground, not between screen pixels, so it stays smooth up close.
        ${lite ? 'vec2 ex=vec2(e,0.); float r0=A.a, rx=tile(uForest,vW.xz+ex).a, rz=tile(uForest,vW.xz+ex.yx).a;' : `vec2 q0=vW.xz+vW.y*.7, ex=vec2(e,0.); float r0=mix(A.a,C.a,H.z), rx=mix(tile(uForest,vW.xz+ex).a,tile(uRock,q0+ex).a,H.z), rz=mix(tile(uForest,vW.xz+ex.yx).a,tile(uRock,q0+ex.yx).a,H.z);`} n=normalize(n-vec3(rx-r0,0.,rz-r0)/e*(H.x*6.+H.z*5.+.8)*fade);
        float gloss=0.; vec2 cu=(vW.xz-uCityRect.xy)/uCityRect.zw; vec3 emit=vec3(0.);
        if(cu.x>0.&&cu.y>0.&&cu.x<1.&&cu.y<1.){ vec4 c=texture(uCity,cu); int kind=int(c.r*255.+.5),mask=int(c.g*255.+.5); vec2 f=fract(cu*vec2(textureSize(uCity,0)))-.5; float aa=clamp(d/9000.,.004,.12);
          if(kind>0&&kind<6){ vec3 pave=mix(vec3(.19,.185,.17),vec3(.12,.12,.115),v2)*(.8+.4*B.a); vec3 col=kind==5?mix(A.rgb,B.rgb,.35):kind==4?mix(pave,B.rgb,.45):pave; if(kind!=5) n=vec3(0.,1.,0.);
            if(kind==1){ float r=9.; vec2 q=abs(f); float hw=.19; r=min(r,max(q.x,q.y)-hw); if((mask&1)>0) r=min(r,max(q.x-hw,f.y)); if((mask&4)>0) r=min(r,max(q.x-hw,-f.y)); if((mask&2)>0) r=min(r,max(q.y-hw,-f.x)); if((mask&8)>0) r=min(r,max(q.y-hw,f.x));
              float road=1.-smoothstep(-aa,aa,r); vec3 tar=vec3(.045,.047,.05)*(.8+.5*D.a); bool ns=(mask&5)>0&&(mask&10)==0, ew=(mask&10)>0&&(mask&5)==0; float a=ns?f.x:f.y,b=(ns?vW.z:vW.x); float near=smoothstep(1400.,500.,d);
              if(ns||ew){ float ln=smoothstep(.007,.003,abs(abs(a)-.012))+smoothstep(.006,.003,abs(abs(a)-.095))*step(.5,fract(b/9.)); tar=mix(tar,vec3(.5,.48,.4),ln*near); }
              else if(mask==15){ float z=step(.135,max(q.x,q.y))*step(max(q.x,q.y),.175)*step(min(q.x,q.y),.125); tar=mix(tar,vec3(.5),z*step(.5,fract((q.x>q.y?f.y:f.x)*26.))*near); }
              col=mix(col,tar,road); emit+=vec3(1.,.62,.26)*road*uNight*(.06+.5*smoothstep(.5,.0,length(vec2(fract((ns?vW.z:vW.x)/32.)-.5,abs(a)-.15)*vec2(1.,2.6))))*.55; }
            alb=col; } }
        float sh=sunShadow(vW,n), ao=nm.w; vec3 c=alb*(uSunCol*max(dot(n,uSun),0.)*sh+ambient(n)*ao*mix(.7,1.1,rel))+emit;
        // Sunlight coming through leaves when you look towards the sun.
        c+=A.rgb*H.x*uSunCol*sh*pow(max(dot(normalize(vW-cameraPosition),uSun),0.),4.)*.8;
        gl_FragColor=vec4(aerial(c,vW),0.); }`;
    for (let l = 0; l < count; l++) {
      const un: Record<string, T.IUniform> = { ...u, uHeight: { value: land.tex }, uNorm: { value: land.norm }, uForest: { value: tiles[0] }, uGrass: { value: tiles[1] }, uRock: { value: tiles[2] }, uSilt: { value: tiles[3] }, uCity: { value: city.map }, uCityRect: { value: city.rect }, uCentre: { value: new T.Vector2() }, uCell: { value: CELL * 2 ** l }, uHalf: { value: n / 2 }, uEye: { value: new T.Vector3() }, uHole: { value: new T.Vector4(1, 1, 0, 0) } };
      const m = new T.Mesh(l ? ring : full, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: un, blending: T.NoBlending, side: T.DoubleSide })); m.frustumCulled = false; this.group.add(m); this.levels.push({ m, u: un, cell: CELL * 2 ** l });
    }
  }
  /** Re-centre on the eye. High up, the finest rings are skipped because they would be smaller than a pixel. */
  update(eye: T.Vector3) {
    const skip = Math.max(0, Math.floor(Math.log2(Math.max(1, eye.y / (CELL * this.n * 0.9))))); let first = true;
    this.levels.forEach((l, i) => {
      l.m.visible = i >= skip; if (!l.m.visible) return; const s = l.cell * 2, c = l.u.uCentre.value as T.Vector2, hole = l.u.uHole.value as T.Vector4; c.set(Math.round(eye.x / s) * s, Math.round(eye.z / s) * s); (l.u.uEye.value as T.Vector3).copy(eye);
      if (first) { hole.set(1, 1, 0, 0); l.m.geometry = this.levels[0].m.geometry; first = false; } else { const p = this.levels[i - 1], q = p.u.uCentre.value as T.Vector2, h = (p.cell * this.n) / 2; hole.set(q.x - h, q.y - h, q.x + h, q.y + h); l.m.geometry = this.levels[this.levels.length - 1].m.geometry; }
    });
  }
}
