/** Shared shader code. Lengths are metres; colour is linear light. */
export const COMMON = /* glsl */ `
#define PI 3.14159265
uniform sampler2D uSky, uNoise, uSunMap, uHillShade; uniform mat4 uSunMat;
uniform vec3 uSun, uSunCol, uAmb, uHor, uGnd; uniform float uHaze, uNight, uTime, uFlip, uRich;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// The scattered sky, graded to petrol blue overhead, turquoise lower down, sand at the horizon and peach towards the sun.
vec3 skyLut(vec3 d){ float l=asin(clamp(d.y,-1.,1.)); vec3 c=textureLod(uSky,vec2(atan(d.z,d.x)/(2.*PI)+.5,.5+.5*sign(l)*sqrt(abs(l)/(PI*.5))),0.).rgb; if(uRich<=0.) return c;
  // s is raised to a power below. Rounding can take it under zero straight away from the sun, which is not a number on a
  // real graphics chip, and one such point in the reflection map turns the whole aircraft black. Hence the clamp.
  // From the ground more of the frame is high sky, so the ramp is stretched to keep its brighter teal in view.
  float y=max(d.y,0.)*mix(.52,1.,smoothstep(300.,3000.,cameraPosition.y)), s=clamp(.5+.5*dot(normalize(d.xz+1e-5),normalize(uSun.xz)),1e-4,1.);
  vec3 g=mix(vec3(.60,.62,.42),vec3(.115,.43,.47),smoothstep(0.,.055,y)); g=mix(g,vec3(.006,.215,.36),smoothstep(.035,.125,y)); g=mix(g,vec3(.001,.13,.235),smoothstep(.12,.27,y)); g=mix(g,vec3(.001,.048,.10),smoothstep(.24,.58,y));
  float w=pow(s,9.)*(1.-smoothstep(.01,.13,y)); vec3 k=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.9)*vec3(1.05,.90,.86); g=mix(g,k,w*.92); g=mix(g,vec3(.78,.52,.36),.40*pow(s,2.5)*(1.-smoothstep(.0,.15,y))*(1.-w)); return mix(c,g,uRich); }
float fbmT(vec2 p){ return texture(uNoise,p).r*.55+texture(uNoise,p*2.13+.37).g*.28+texture(uNoise,p*4.7+.71).b*.17; }
vec3 ambient(vec3 n){ vec2 s=normalize(uSun.xz); float k=.5+.5*dot(n.xz,s); return uAmb*(.5+.5*n.y)+uHor*k*k*.55+uGnd*(.5-.5*n.y); }
// Air between the eye and the point: Rayleigh takes out blue first, Mie adds haze, both thin with height.
vec3 aerial(vec3 c, vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); vec3 r=v/d; const float H=1100.;
  float k=r.y*d/H, od=d*exp(-max(cameraPosition.y,0.)/H)*(abs(k)>1e-3?(1.-exp(-k))/k:1.);
  vec3 ext=exp(-od*uHaze*(vec3(5.8,13.5,33.1)*1.1e-6+1.7e-5));
  return c*ext+skyLut(normalize(vec3(r.x,max(r.y,0.)*.6+.02,r.z)))*(1.-ext);
}
float hillShade(vec3 wp){ return texture(uHillShade,wp.xz/20480.+.5).r; }
float sunShadow(vec3 wp, vec3 n){
  float s=hillShade(wp); vec4 q=uSunMat*vec4(wp+n*3.,1.); vec3 p=q.xyz*.5+.5;
  if(p.x<.002||p.y<.002||p.x>.998||p.y>.998||p.z>1.) return s;
  float a=0.; for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*1.4/2048.; a+=step(p.z-.0012,texture(uSunMap,p.xy+o).r); }
  return min(s,a*.25);
}
`;

/** Rayleigh, Mie and ozone single scattering, marched through the atmosphere (Nishita). */
export const SKY_LUT = /* glsl */ `
precision highp float; varying vec2 vUv; uniform vec3 uSunDir;
const float PI=3.14159265, Re=6371e3, Ra=6471e3; const vec3 bR=vec3(5.8,13.5,33.1)*1e-6, bO=vec3(.65,1.881,.085)*1e-6; const float bM=1.4e-5;
vec2 hit(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 dens(float h){ h=max(h,0.); return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.)); }
vec3 tau(vec3 o){ return bR*o.x+bM*1.1*o.y+bO*o.z; }
void main(){
  float a=(vUv.x-.5)*2.*PI, q=vUv.y*2.-1., l=sign(q)*q*q*PI*.5; vec3 d=vec3(cos(a)*cos(l),sin(l),sin(a)*cos(l)), o=vec3(0.,Re+180.,0.);
  vec2 g=hit(o,d,Re); float tmax=hit(o,d,Ra).y; bool gr=g.x>0.&&g.x<1e8; if(gr) tmax=g.x;
  float mu=dot(d,uSunDir), pR=3./(16.*PI)*(1.+mu*mu), G=.78, pM=3./(8.*PI)*((1.-G*G)*(1.+mu*mu))/((2.+G*G)*pow(1.+G*G-2.*G*mu,1.5));
  vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.),MS=vec3(0.); float prev=0.;
  for(int i=0;i<40;i++){ float s=(float(i)+.5)/40.; s*=s; float t=s*tmax, n=float(i+1)/40.; n*=n; float dt=n*tmax-prev; prev=n*tmax;
    vec3 p=o+d*t, r=dens(length(p)-Re)*dt; od+=r; vec3 T=exp(-tau(od)); MS+=T*(bR*r.x+bM*r.y);
    vec2 e=hit(p,uSunDir,Re); if(e.x>0.&&e.x<1e8) continue;
    float L=hit(p,uSunDir,Ra).y/10.; vec3 ol=vec3(0.); for(int j=0;j<10;j++) ol+=dens(length(p+uSunDir*L*(float(j)+.5))-Re)*L;
    vec3 A=exp(-tau(od+ol)); R+=A*r.x; M+=A*r.y; }
  float day=smoothstep(-.12,.25,uSunDir.y); vec3 c=22.*(R*bR*pR+M*bM*pM)+MS*mix(vec3(.05,.08,.16),vec3(.5,.75,1.),day)*.55;
  if(gr) c+=exp(-tau(od))*vec3(.035,.06,.045)*(.25+3.*max(uSunDir.y,0.));
  gl_FragColor=vec4(c,1.);
}`;
