import * as T from 'three';
import { COMMON } from './glsl';

/** The river: mirrors the city and sky, with ripples that stretch reflections towards the eye. */
export function water(u: Record<string, T.IUniform>, mirror: T.Texture) {
  const m = new T.Mesh(new T.PlaneGeometry(26000, 26000).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: { ...u, uMirror: { value: mirror }, uMirrorOn: { value: 1 }, uRes: { value: new T.Vector2(1, 1) } }, blending: T.NoBlending,
    vertexShader: 'varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `${COMMON} uniform sampler2D uMirror; uniform float uMirrorOn; uniform vec2 uRes; varying vec3 vW;
      vec2 rip(vec2 p,float s,vec2 v){ vec2 q=p/s+v*uTime; return texture(uNoise,q).rg+texture(uNoise,q*2.7+.3).ba*.5-.75; }
      void main(){ vec3 V=vW-cameraPosition; float d=length(V); V/=d; vec2 r=rip(vW.xz,46.,vec2(.012,.02))*.55+rip(vW.zx,170.,vec2(-.006,.004))+rip(vW.xz,13.,vec2(.05,-.03))*.45*exp(-d/500.);
        vec3 n=normalize(vec3(r.x*.085,1.,r.y*.085)); float c=clamp(dot(-V,n),0.,1.), F=.02+.98*pow(1.-c,5.); vec3 R=reflect(V,n); R.y=abs(R.y);
        vec3 sky=skyLut(normalize(R+vec3(0.,.02,0.))), m=sky; if(uMirrorOn>.5){ vec2 s=gl_FragCoord.xy/uRes; vec2 o=vec2(n.x*.35,n.z*1.25)*clamp(60./d+.18,.12,.8); o.y=mix(o.y,-abs(o.y)-.007,smoothstep(220.,480.,d)); /* never read past the far bank */ m=texture(uMirror,clamp(s+o,.002,.998)).rgb; m=min(m,vec3(9.)); }
        vec3 deep=vec3(.012,.05,.045)*(uAmb*1.6+uSunCol*max(uSun.y,0.)*.8); float sp=pow(max(dot(R,uSun),0.),420.)*30.+pow(max(dot(R,uSun),0.),40.)*.35;
        vec3 o=mix(deep,m,clamp(F*1.15+.06,0.,1.))+uSunCol*sp*F*hillShade(vW); gl_FragColor=vec4(aerial(o,vW),0.); }` }));
  m.frustumCulled = false; return m;
}
