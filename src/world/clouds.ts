import * as T from 'three';
import { COMMON } from './glsl';
import { FSV, fullscreen } from './sky';

/** How the cloud layer sits in a view: floor and top in metres, cover 0 to 1, thickness, and how far you can see through the air. */
export type Layer = { lo: number; hi: number; cover: number; dense: number; far: number; sea?: number };

const NOISE = `precision highp float; varying vec2 vUv; uniform float z;
  vec3 h3(vec3 p,float P){ p=mod(p,P); vec3 q=fract(p*vec3(.1031,.103,.0973)+.013); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yxx)*q.zyx); }
  float wo(vec3 p,float P){ p*=P; vec3 i=floor(p),f=fract(p); float d=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int w=-1;w<2;w++){ vec3 g=vec3(x,y,w),o=g+h3(i+g,P)-f; d=min(d,dot(o,o)); } return 1.-min(1.,sqrt(d)); }
  float vn(vec3 p,float P){ p*=P; vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float s=0.; for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,k>>2),w=mix(1.-f,f,o); s+=h3(i+o,P).x*w.x*w.y*w.z; } return s; }
  void main(){ vec3 p=vec3(vUv,z); float v=vn(p,4.)*.6+vn(p,8.)*.4, w=wo(p,4.)*.7+wo(p,8.)*.3, d=wo(p,5.)*.6+wo(p,11.)*.4;
    gl_FragColor=vec4(clamp((v-.22)*1.25,0.,1.)*.45+w*.6,d,0.,1.); }`;

const MARCH = (lite: boolean) => `${COMMON}
  precision highp sampler3D; varying vec2 vUv; uniform sampler3D uVol; uniform mat4 uInv; uniform vec3 uEye, uAir; uniform vec4 uLay; uniform float uSea, uSteps;
  float shape(vec3 p,float t,bool fine){
    float h=(p.y-uLay.x)/(uLay.y-uLay.x); if(h<0.||h>1.) return 0.; vec3 q=p+vec3(uTime*9.,0.,uTime*3.);
    float w=textureLod(uNoise,q.xz/41000.,2.).r*.6+textureLod(uNoise,q.xz/15000.+.4,2.5).g*.4, cov=uLay.z+(w-.5)*1.15;
    // Flat bases, rounded tops; taller where the weather map is stronger.
    float prof=smoothstep(0.,.09,h)*smoothstep(1.02,.28+.4*clamp(cov,0.,1.),h), b=textureLod(uVol,q/6200.,0.).r*.8+textureLod(uVol,q/2600.+.3,0.).r*.26;
    float d=b*prof-(1.-cov)*.72; if(d<=0.) return 0.;
    if(fine){ float e=textureLod(uVol,q/1500.+vec3(0.,uTime*.003,0.),0.).g*.62+mix(.2,textureLod(uVol,q/520.+.2,0.).g*.38,smoothstep(14000.,3500.,t)); d-=(1.-e)*.24*(1.-smoothstep(.0,.42,d)*.7); }
    return clamp(d*5.5,0.,1.);
  }
  float hg(float m,float g){ return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*m,1.5)); }
  void main(){
    vec4 f=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(f.xyz/f.w-uEye); float a=(uLay.x-uEye.y)/d.y, b=(uLay.y-uEye.y)/d.y, t0=max(0.,min(a,b)), t1=max(a,b); if(uEye.y>uLay.x&&uEye.y<uLay.y){ t0=0.; } 
    vec3 L=vec3(0.); float Tr=1., wt=0., ws=0., m=dot(d,uSun);
    if(t1>0.&&t0<uAir.y){ t1=min(t1,uAir.y);
      float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), dt=max((t1-t0)/uSteps,uSea>0.?26.:55.), t=t0+dt*jit*.6; float ph=mix(hg(m,.8),hg(m,-.15),.45), ph2=mix(hg(m,.45),hg(m,-.1),.5), ph3=.08;
      vec3 up=skyLut(normalize(vec3(-uSun.x,1.6,-uSun.z)))*1.15+uAmb*.5, lowc=mix(uHor*.5+uGnd*.7,skyLut(normalize(vec3(-uSun.x,.14,-uSun.z)))*.62,uRich);
      // Stride through clear air; on touching cloud, back up and go in with short steps so the surface is found evenly.
      float big=dt, in_=0., miss=0.; dt=big*.42; for(float i=0.;i<uSteps*2.1;i++){ if(t>t1||Tr<.015) break; vec3 p=uEye+d*t; if(in_<.5){ if(shape(p,t,false)>0.){ in_=1.; miss=0.; t-=big*.95; } t+=in_>.5?dt*jit:big; continue; } float s=shape(p,t,true); miss=s>0.?0.:miss+1.; if(miss>4.) in_=0.;
        if(s>0.){ float od=0., st=${lite ? '130.' : '95.'}; vec3 q=p; for(int k=0;k<${lite ? '3' : '5'};k++){ q+=uSun*st; od+=shape(q,t,false)*st; st*=${lite ? '2.7' : '1.75'}; } od*=uLay.w; float h=clamp((p.y-uLay.x)/(uLay.y-uLay.x),0.,1.);
          // Light that has scattered once, a few times and many times (Wrenninge's octaves).
          float sun=exp(-od)*ph*3.+exp(-od*.38)*ph2*1.5+exp(-od*.13)*ph3*1.2; sun*=mix(1.,1.-exp(-s*6.-.25),.55);
          vec3 S=uSunCol*vec3(1.,.93,.98)*sun*5.6+(up*(.2+.8*h*h)+lowc*(1.-h)*.5)*(.42+.5*exp(-s*2.2))*.82; float e=exp(-s*uLay.w*dt); vec3 I=S*(1.-e); L+=Tr*I; wt+=t*Tr*(1.-e); ws+=Tr*(1.-e); Tr*=e; }
        t+=dt; }
    }
    vec3 hc=skyLut(normalize(vec3(d.x,max(abs(d.y)*.5,.004),d.z))); float al=1.-Tr;
    if(ws>0.){ float k=exp(-wt/ws/uAir.x); L=L*k+hc*al*(1.-k); float gone=smoothstep(uAir.y,uAir.y*.55,wt/ws); L*=gone; al*=gone; }
    // Seen from above, the gaps show dark sea far below.
    if(uSea>0.){ float s=max(0.,uEye.y)/max(1e-4,-d.y); if(d.y<0.){ float k=exp(-s/(uAir.x*1.25)); vec3 r=reflect(d,normalize(vec3((texture(uNoise,(uEye+d*s).xz/900.).r-.5)*.12,1.,(texture(uNoise,(uEye+d*s).xz/700.).g-.5)*.12))); vec3 c=vec3(.004,.022,.028)+skyLut(r)*.09+uSunCol*pow(max(dot(r,uSun),0.),90.)*1.4; c=c*k+hc*(1.-k); L+=c*(1.-al); al=1.; } }
    gl_FragColor=vec4(L,al);
  }`;

/** Ray-marched clouds at reduced size, laid over the sky behind everything solid. */
export class Clouds {
  mesh: T.Mesh; pass: T.Mesh; rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, depthBuffer: false }); private cam = new T.Camera();
  constructor(gl: T.WebGLRenderer, u: Record<string, T.IUniform>, private lite: boolean) {
    const n = 64, vol = new T.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, type: T.UnsignedByteType }), v = vol.texture; v.wrapS = v.wrapT = v.wrapR = T.RepeatWrapping; v.minFilter = v.magFilter = T.LinearFilter;
    const m = new T.ShaderMaterial({ vertexShader: FSV, fragmentShader: NOISE, uniforms: { z: { value: 0 } }, depthTest: false }), q = fullscreen(m); for (let i = 0; i < n; i++) { m.uniforms.z.value = (i + 0.5) / n; gl.setRenderTarget(vol, i); gl.render(q, this.cam); } gl.setRenderTarget(null); m.dispose();
    this.pass = fullscreen(new T.ShaderMaterial({ vertexShader: FSV, fragmentShader: MARCH(lite), depthTest: false, blending: T.NoBlending, uniforms: { ...u, uVol: { value: v }, uInv: { value: new T.Matrix4() }, uEye: { value: new T.Vector3() }, uLay: { value: new T.Vector4() }, uAir: { value: new T.Vector3() }, uSea: { value: 0 }, uSteps: { value: lite ? 28 : 60 } } }));
    this.mesh = fullscreen(new T.ShaderMaterial({ vertexShader: FSV, uniforms: { t: { value: this.rt.texture }, p: { value: new T.Vector2() } }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      fragmentShader: 'uniform sampler2D t; uniform vec2 p; varying vec2 vUv; void main(){ vec4 s=texture2D(t,vUv)*.28; for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*2.-1.; s+=texture2D(t,vUv+o*p*.75)*.12+texture2D(t,vUv+vec2(o.x+o.y,o.x-o.y)*.5*p*1.5)*.06; } gl_FragColor=s; }' }));
    this.mesh.renderOrder = 6; this.mesh.visible = false;
  }
  size(w: number, h: number, scale: number) { const k = Math.min(1, Math.sqrt(((this.lite ? 85e3 : 400e3) * scale * scale) / (w * h))); this.rt.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); (this.mesh.material as T.ShaderMaterial).uniforms.p.value.set(1 / this.rt.width, 1 / this.rt.height); }
  draw(gl: T.WebGLRenderer, cam: T.PerspectiveCamera, l: Layer | null) {
    this.mesh.visible = !!l; if (!l) return; const u = (this.pass.material as T.ShaderMaterial).uniforms; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uEye.value.copy(cam.position); u.uLay.value.set(l.lo, l.hi, l.cover, l.dense); u.uAir.value.set(l.far, l.far * 1.9, 0); u.uSea.value = l.sea ?? 0;
    gl.setRenderTarget(this.rt); gl.render(this.pass, this.cam); gl.setRenderTarget(null);
  }
}
