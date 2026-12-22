// GLSL for the custom materials. Everything is in linear light and drawn into a half-float target:
// only light meant to glow goes above 1.0, where the bloom picks it up (see Pipeline.ts).
// Every fragment shader ends with three's colorspace_fragment, which is a no-op into the target.

const OUT = /* glsl */ `
#include <colorspace_fragment>
`;

/**
 * The one idea the engine rests on: points are drawn at (position − target) / D, with the camera
 * always 1 unit from the target. Anything further than 900 units is pulled in along the line of
 * sight, so the real night sky stays inside the far plane.
 */
const PLACE = /* glsl */ `
  vec3 w=(position-uT)*uI,e=w-cameraPosition;float dn=length(e);
  if(dn>900.)w=cameraPosition+e/dn*900.;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
`;

/** Smooth 3D value noise in 0..1. */
const NOISE = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;

// ---- light shells: a thin film of light, the hero of the product
export const SHELL_VERT = /* glsl */ `
varying vec3 vP;varying vec3 vW;varying vec3 vN;
void main(){
  vP=position;
  vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const SHELL_FRAG = /* glsl */ `
${NOISE}
uniform vec3 c,uPlane;uniform float k,uRim,uCut,uTime,uFloor,uFilm;
varying vec3 vP;varying vec3 vW;varying vec3 vN;
void main(){
  vec3 V=normalize(cameraPosition-vW);
  float mu=abs(dot(normalize(vN),V));
  // Seen through a thin film the path length grows as 1/mu, so the centre stays almost clear. A shell
  // much bigger than the view would lay its film across the whole screen as a tint, so it fades there.
  float film=1./max(mu,uFloor);
  // The rim: a line one or two pixels wide wherever the film turns edge-on, whatever the shell's size.
  float r=sqrt(max(0.,1.-mu*mu)),px=(1.-r)/max(fwidth(r),1e-5);
  float rim=exp(-px*.7);
  // A faint, slow shimmer across the film.
  float n=vnoise(vP*5.+vec3(0.,uTime*.06,uTime*.04))*.6+vnoise(vP*13.-vec3(uTime*.05))*.4;
  // Where the shell cuts the plane of the distance rings: a crisp line in a soft glow.
  float pd=abs(dot(vP,uPlane)),pw=max(fwidth(pd),1e-5);
  float cut=exp(-pd*pd/.0004)*.35+exp(-pd/pw*1.4)*.65;
  vec3 o=c*k*(film*.0065*(.75+.5*n)*uFilm+rim*uRim+cut*uCut);
  gl_FragColor=vec4(o,1.);
  ${OUT}
}
`;

// ---- real stars
export const STAR_VERT = /* glsl */ `
attribute vec3 col;attribute float mag;
uniform vec3 uT,uC[5];uniform float uI,uP,uK,uA,uB,uR[5];
varying vec3 c;varying float a;
void main(){
  ${PLACE}
  float m=mag+5.*log(dn/uI/32.6156)/2.302585,flat_=2.6-uB+(mag-4.8)*.33+3.2*log(max(dn,.05))/2.302585;
  m=mix(m*.82-.5,flat_,uK);
  // Reached by a shell: the star shows its own colour. Just reached: it flares in the shell's colour,
  // for a stretch that grows with the shell, so a flare lasts about as long at every scale.
  float dis=length(position),lit=0.,fl=0.;vec3 fc=vec3(0.);
  for(int i=0;i<5;i++){
    float g=uR[i]-dis;
    if(g>0.){lit=1.;float wd=max(.2,.07*uR[i]);float e2=exp(-g/wd)*smoothstep(0.,.03*wd,g);if(e2>fl){fl=e2;fc=uC[i];}}
  }
  lit=mix(1.,lit,uK);fl*=uK;
  vec3 base=mix(vec3(.36,.47,.52),col,lit);
  float b=clamp(1.28-.13*m,mix(.3,.16,uK),1.)*mix(.35,1.,lit)*uA;
  b*=1.+1.6*smoothstep(1.2,-1.5,m); // the brightest few glow a little
  c=mix(base,fc,fl*.85)*(1.+3.*fl);
  a=b;
  gl_PointSize=clamp(7.*pow(10.,-.105*m)*(1.+1.3*fl),1.3,40.)*uP;
}
`;
export const STAR_FRAG = /* glsl */ `
varying vec3 c;varying float a;
void main(){
  vec2 q=gl_PointCoord*2.-1.;float r2=dot(q,q);if(r2>1.)discard;
  // A soft point: a gaussian core and a faint halo that reaches zero at the edge. No spikes.
  float k=exp(-r2*10.)+exp(-r2*3.)*.16*(1.-r2);
  gl_FragColor=vec4(c*a*k,1.);
  ${OUT}
}
`;

// ---- the distance rings: lines one pixel wide that smooth their own edges

export const LINE_VERT = /* glsl */ `
attribute float side;
uniform float uPx;varying float vS;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  // Widen across both the line and the line of sight, by a little more than the pixel either side it needs.
  vec3 n=cross(mat3(modelMatrix)*vec3(-position.z,0.,position.x),w.xyz-cameraPosition);
  float depth=-(viewMatrix*w).z;
  w.xyz+=n/max(length(n),1e-9)*side*1.7*uPx*max(depth,1e-3);
  vS=side;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const LINE_FRAG = /* glsl */ `
uniform vec3 c;uniform float o;varying float vS;
void main(){
  // How much of this pixel the line covers, from its distance to the middle of the line. Like the lines
  // the graphics card draws, it is one pixel wide measured across or down, so thinner on a diagonal.
  vec2 g=abs(vec2(dFdx(vS),dFdy(vS)));float l=max(length(g),1e-6);
  float level=clamp((max(g.x,g.y)/l-.7071)/.2929,0.,1.);
  gl_FragColor=vec4(c,o*mix(.75,1.,level)*max(0.,1.-abs(vS)/l/mix(.943,1.,level)));
  ${OUT}
}
`;

// ---- Milky Way points, the Magellanic Clouds and the distant sky (rebuilt with the galaxy)
export const GALAXY_VERT = /* glsl */ `
attribute vec3 col;attribute float far;
uniform vec3 uT;uniform float uI,uP,uA,uF;
varying vec3 c;varying float a;
void main(){
  ${PLACE}
  c=col;a=far>0.?uF*min(1.,far):uA;
  gl_PointSize=(far>0.?1.2+far:clamp(.9/dn,1.15,2.2))*uP;
}
`;
export const GALAXY_FRAG = /* glsl */ `
varying vec3 c;varying float a;
void main(){
  vec2 q=gl_PointCoord*2.-1.;float r2=dot(q,q);if(r2>1.)discard;
  gl_FragColor=vec4(c*a*(exp(-r2*4.)*(1.-r2)),1.);
  ${OUT}
}
`;

// ---- beyond the Milky Way: galaxies as soft points, each as large as it really is once it's near enough
export const COSMOS_VERT = /* glsl */ `
attribute vec3 col;attribute float sz;
uniform vec3 uT;uniform float uI,uP,uA,uS;
varying vec3 c;varying float a;
void main(){
  ${PLACE}
  c=col;a=uA;
  gl_PointSize=clamp(sz*uI/dn*uS,1.15,7.)*uP;
}
`;

/** The edge of the observable universe: a glow only where it's seen edge on, so from inside it there's nothing over the view. */
export const EDGE_VERT = /* glsl */ `
varying vec3 n,v;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  n=normalize(mat3(modelMatrix)*normal);v=normalize(cameraPosition-w.xyz);
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const EDGE_FRAG = /* glsl */ `
uniform vec3 c;uniform float o;
varying vec3 n,v;
void main(){
  float f=1.-abs(dot(normalize(n),normalize(v)));
  gl_FragColor=vec4(c*o*pow(f,4.),1.);
  ${OUT}
}
`;

/**
 * The Milky Way as a volume, ray-marched at reduced resolution in galactic kpc (the Sun at (0, 8.2, 0)).
 * The face-on map gives the disc's light (RGB, linear ×EMAX) and its dust (A); the bulge and bar are
 * analytic. Each step integrates the vertical profiles exactly over its segment, so a thin dust layer
 * seen face-on needs no more steps than one seen edge-on. Light and dust are mixed within a segment.
 */
export const VOLUME_VERT = /* glsl */ `
uniform mat4 uProjInv;uniform mat3 uRot;
varying vec3 vDir;
void main(){
  vec4 v=uProjInv*vec4(position.xy,1.,1.);
  vDir=uRot*(v.xyz/v.w);
  gl_Position=vec4(position.xy,0.,1.);
}
`;
export const VOLUME_FRAG = /* glsl */ `
${NOISE}
uniform sampler2D uMap;uniform vec3 uCam;
uniform float uN,uNear,uPix,uGain,uDust,uEmax,uRes,uJit,uW;
varying vec3 vDir;
const float RMAX=18.5,ZMAX=3.,TEXEL=37./4096.,TB=.48869;
// Exact for large negative values too, where the built-in one may not be.
float arsinh(float x){return sign(x)*log(abs(x)+sqrt(x*x+1.));}
float F(float z,float h){return sign(z)*h*(1.-exp(-abs(z)/h));}
// Mean of exp(−|z|/h) along a straight segment from height za to zb.
float vmean(float za,float zb,float h){
  float dz=zb-za;
  return abs(dz)<1e-4*h?exp(-abs(.5*(za+zb))/h):(F(zb,h)-F(za,h))/dz;
}
// The bulge and bar, warm and old: a thick oblate glow, a compact core and a long thin bar.
float bulge(vec3 p){
  vec2 b=vec2(p.x*sin(TB)+p.y*cos(TB),p.x*cos(TB)-p.y*sin(TB));
  float q=length(vec3(b.x/1.7,b.y/1.25,p.z/.95));
  float bar=exp(-pow(abs(b.x)/3.6,4.)-pow(b.y/.7,2.)-pow(p.z/.45,2.));
  return exp(-q*q*1.3)*1.1+exp(-q*3.2)*2.2+bar*.32;
}
void main(){
  vec3 d=normalize(vDir),o=uCam;
  float t0=0.,t1=1e9;
  if(abs(d.z)>1e-7){float a=(-ZMAX-o.z)/d.z,b=(ZMAX-o.z)/d.z;t0=max(t0,min(a,b));t1=min(t1,max(a,b));}
  else if(abs(o.z)>ZMAX)t1=-1.;
  float A=dot(d.xy,d.xy),B=dot(o.xy,d.xy),C=dot(o.xy,o.xy)-RMAX*RMAX,Q=B*B-A*C;
  if(Q<0.)t1=-1.;
  else if(A>1e-9){float s=sqrt(Q);t0=max(t0,(-B-s)/A);t1=min(t1,(-B+s)/A);}
  else if(C>0.)t1=-1.;
  if(t1<=t0){gl_FragColor=vec4(0.,0.,0.,uW);return;}
  // Steps grow with distance from the camera, so near structure is sampled finely and far structure
  // no finer than a pixel. Where the ray crosses the middle plane they are 1/uN of the way, and they
  // lengthen above and below it, where there is little to see: a ray that cuts through the disc then needs
  // a third of the steps of one that skims along it. (Packing them closer at the plane, or fewer there,
  // changes how crisp the dust looks.) A per-pixel offset hides the steps' edges; it stays put while the view moves,
  // and shifts from pass to pass once the view is still, so the average loses its grain.
  float c=max(t0,uNear),k=log(1.+(t1-t0)/c);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit);
  float tz=abs(d.z)>1e-6?clamp(-o.z/d.z,t0,t1):t0,mid=log(1.+(tz-t0)/c);
  float w=min(20.,1./max(abs(d.z),1e-4)/(tz-t0+c)),wa=arsinh(-mid/w),wb=arsinh((k-mid)/w);
  float N=ceil(uN*min(1.,w*(wb-wa)/k));
  vec3 col=vec3(0.);float T=1.,ta=t0;
  for(int i=0;i<=128;i++){
    if(float(i)>N||T<.004)break;
    float tb=min(t1,t0+c*(exp(mid+w*sinh(mix(wa,wb,min(1.,(float(i)+j)/N))))-1.)),len=tb-ta;
    if(len<=0.)continue;
    vec3 pa=o+d*ta,pb=o+d*tb,pm=.5*(pa+pb);
    // Read the map where this segment comes closest to the mid-plane, where its disc light and dust
    // are densest: neighbouring pixels then read neighbouring places, so detail stays sharp.
    vec3 ps=abs(d.z)>1e-4?o+d*clamp(-o.z/d.z,ta,tb):pm;
    float R=length(ps.xy);
    float hy=.1+.008*R,ho=.3+.012*R,hd=.07+.005*R;
    // The map is read at the size of a pixel there, or of the stretch of disc a near-edge-on step crosses.
    float foot=max(min(len,.25*hy/max(abs(d.z),1e-3))*sqrt(A)*.5,length(ps-o)*uPix);
    vec4 m=textureLod(uMap,ps.xy/(2.*RMAX)+.5,log2(max(foot/TEXEL,1.)));
    // Fine structure the map is too coarse for, faded out once a pixel covers more than it, and above
    // the thin disc, where there is nothing left for it to break up.
    float fine=(1.-smoothstep(.01,.05,foot))*(1.-smoothstep(2.5,4.,abs(ps.z)/hy));
    float n=fine>0.?vnoise(ps*28.)*.6+vnoise(ps*64.)*.4:0.;
    vec3 disc=m.rgb*uEmax*mix(1.,.35+1.3*n,fine*.8);
    float old=dot(disc,vec3(.3,.5,.2));
    // Young blue light in a thin layer, old warm light thicker, and a faint thick disc.
    vec3 e=disc*vmean(pa.z,pb.z,hy)+vec3(1.,.76,.52)*old*(vmean(pa.z,pb.z,ho)*.3+vmean(pa.z,pb.z,1.1)*.05);
    if(dot(pm.xy,pm.xy)<49.)e+=vec3(1.,.7,.42)*bulge(pm); // it has faded to nothing 7 kpc out
    // Light from near the camera is resolved into the stars drawn as points, so it isn't glow.
    if(uRes>0.)e*=smoothstep(.1*uRes,uRes,length(ps-o));
    float tau=uDust*m.a*vmean(pa.z,pb.z,hd)*mix(1.,.15+1.7*n,fine)*len;
    float ab=exp(-tau);
    col+=T*e*uGain*len*(tau>1e-3?(1.-ab)/tau:1.);
    T*=ab;
    ta=tb;
  }
  gl_FragColor=vec4(col,uW);
}
`;
export const VOLUME_SHOW_VERT = /* glsl */ `
varying vec2 vU;
void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
export const VOLUME_SHOW_FRAG = /* glsl */ `
uniform sampler2D uV;uniform float uA;
varying vec2 vU;
void main(){
  gl_FragColor=vec4(texture2D(uV,vU).rgb*uA,1.);
  ${OUT}
}
`;

// ---- Earth, planets and the Moon
export const WORLD_VERT = /* glsl */ `
varying vec3 vN;varying vec3 vO;varying vec3 vW;varying vec2 vU;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;
  vN=normalize(mat3(modelMatrix)*normal);vO=normal;vU=uv;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;

/** Sunlight's strength on a surface of albedo 1 facing the Sun: bright, but below the bloom. */
const SUN_E = '2.6';

export const EARTH_FRAG = /* glsl */ `
uniform sampler2D tA,tB;uniform vec3 sW,sO;uniform float drift,hC,uLights;
varying vec3 vN;varying vec3 vO;varying vec3 vW;varying vec2 vU;
vec2 uvOf(vec3 d){return vec2(fract(atan(d.z,-d.x)/6.2831853),1.-acos(clamp(d.y,-1.,1.))/3.1415927);}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vW),L=sW;
  float mu=dot(N,L),diff=max(mu,0.);
  vec4 A=texture(tA,vU);
  vec3 alb=A.rgb;
  // The cloud layer's shadow: where the ray towards the Sun crosses the clouds, blurred a little.
  vec3 O=normalize(vO);
  vec2 su=uvOf(normalize(O+sO*(hC/max(dot(O,sO),.15))));su.x+=drift;
  float sh=textureGrad(tB,su,dFdx(vU)*3.,dFdy(vU)*3.).r;
  vec3 o=alb*diff*${SUN_E}*(1.-.6*sh);
  // Warm light along the terminator, where sunlight crosses the most air.
  float tw=smoothstep(-.1,.02,mu)*(1.-smoothstep(.02,.32,mu));
  o+=alb*vec3(1.,.42,.18)*tw*.55;
  // Sun glint, only on open water.
  vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
  float cl=texture(tB,vec2(vU.x+drift,vU.y)).r;
  o+=vec3(1.,.93,.82)*(pow(nh,220.)*9.+pow(nh,28.)*.08)*A.a*(1.-cl)*smoothstep(0.,.1,mu)*(.5+fr);
  // City lights, only on the night side.
  float li=texture(tB,vU).a;
  o+=vec3(1.,.63,.32)*pow(li,2.2)*uLights*(1.-smoothstep(-.12,.04,mu));
  gl_FragColor=vec4(o+alb*.002,1.);
  ${OUT}
}
`;

export const CLOUD_FRAG = /* glsl */ `
uniform sampler2D tB;uniform vec3 sW;uniform float drift;
varying vec3 vN;varying vec3 vO;varying vec3 vW;varying vec2 vU;
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
  float a=texture(tB,vec2(vU.x+drift,vU.y)).r;
  // Thicker towards the limb, where we look through more of the layer.
  a=1.-pow(1.-a,1./max(dot(N,V),.35));
  float mu=dot(N,sW);
  float lit=smoothstep(-.12,.2,mu)*(.3+.7*max(mu,0.));
  float tw=smoothstep(-.12,0.,mu)*(1.-smoothstep(0.,.3,mu));
  vec3 o=vec3(.92)*lit*${SUN_E}+vec3(1.,.45,.2)*tw*.5;
  gl_FragColor=vec4(o,a*.96);
  ${OUT}
}
`;

/**
 * The atmosphere, worked out per pixel from the view ray: an exponential layer of scale height uH
 * (in Earth radii), bright where a ray grazes it, blue where sunlit and warm along the terminator.
 */
export const AIR_VERT = /* glsl */ `
varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}
`;
export const AIR_FRAG = /* glsl */ `
uniform vec3 uC,sW;uniform float uR,uH,uK;
varying vec3 vW;
void main(){
  vec3 rd=normalize(vW-cameraPosition),oc=(cameraPosition-uC)/uR;
  float b=dot(oc,rd),c=dot(oc,oc)-1.,disc=b*b-c;
  vec3 pc=oc-rd*b,P;float col;
  if(disc>0.&&-b>0.){
    P=oc+rd*(-b-sqrt(disc));
    float mu=max(dot(normalize(P),-rd),1e-3);
    col=min(uH/mu,sqrt(1.5708*uH));
  }else{
    P=pc;
    col=sqrt(6.2832*uH)*exp(-max(length(pc)-1.,0.)/uH);
  }
  float s=dot(normalize(P),sW);
  vec3 tint=mix(vec3(1.,.4,.14),vec3(.2,.46,1.),smoothstep(-.06,.3,s));
  float lit=smoothstep(-.24,.22,s)*(1.+.8*pow(max(dot(rd,sW),0.),8.));
  gl_FragColor=vec4(tint*col*lit*uK,1.);
  ${OUT}
}
`;

export const BODY_FRAG = /* glsl */ `
uniform sampler2D m,tRing;uniform vec3 s,uRingN;uniform float a,uRing;uniform vec2 uRingR;
varying vec3 vN;varying vec3 vO;varying vec3 vW;varying vec2 vU;
void main(){
  vec3 N=normalize(vN);
  float mu=dot(N,s);
  vec3 alb=texture(m,vU).rgb;
  float sh=1.;
  if(uRing>0.){
    // Saturn: the rings' shadow, found by following the Sun's ray from this point to the ring plane.
    float den=dot(s,uRingN);
    if(abs(den)>1e-4){
      float t=-dot(N,uRingN)/den;
      if(t>0.){float r=length(N+s*t);if(r>uRingR.x&&r<uRingR.y)sh=1.-.85*texture(tRing,vec2((r-uRingR.x)/(uRingR.y-uRingR.x),.5)).a;}
    }
  }
  vec3 o=alb*(max(mu,0.)*${SUN_E}*sh+.002);
  gl_FragColor=vec4(o,a);
  ${OUT}
}
`;

export const RING_VERT = /* glsl */ `
varying vec3 vW;varying vec3 vN;varying vec2 vU;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*vec3(0,0,1));vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}
`;
export const RING_FRAG = /* glsl */ `
uniform sampler2D tRing;uniform vec3 s,uC;uniform float uR,a;
varying vec3 vW;varying vec3 vN;varying vec2 vU;
void main(){
  vec4 t=texture(tRing,vec2(vU.x,.5));
  // Saturn's own shadow across the rings.
  vec3 p=(vW-uC)/uR;float b=dot(p,s);
  float shadow=b<0.?smoothstep(.97,1.03,sqrt(max(dot(p,p)-b*b,0.))):1.;
  float lit=abs(dot(vN,s));
  vec3 o=t.rgb*(.12+.88*lit)*${SUN_E}*.8*shadow;
  gl_FragColor=vec4(o,t.a*a);
  ${OUT}
}
`;

/** The Sun: a limb-darkened disc hot enough to bloom, inside a soft corona. Always faces the camera. */
export const SUN_VERT = /* glsl */ `
uniform float uS;varying vec2 q;
void main(){q=position.xy;vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*uS;gl_Position=projectionMatrix*c;}
`;
export const SUN_FRAG = /* glsl */ `
${NOISE}
uniform float uD,uI,uA,uTime;varying vec2 q;
void main(){
  float r=length(q)/uD,aa=fwidth(r)*1.2;
  float m=sqrt(max(0.,1.-r*r));
  float disc=(1.-smoothstep(1.-aa,1.+aa,r))*(.4+.6*m);
  // The corona: falls off steeply, with faint slow streamers.
  float ang=atan(q.y,q.x);
  float st=.75+.25*vnoise(vec3(cos(ang)*3.,sin(ang)*3.,uTime*.02))+.15*vnoise(vec3(cos(ang)*9.,sin(ang)*9.,uTime*.03));
  float edge=1.-smoothstep(.55,1.,length(q));
  float co=max(r,1.)>1.?pow(r,-2.6)*.55*st*edge:0.;
  vec3 o=vec3(1.,.95,.86)*disc*uI+vec3(1.,.82,.6)*co*(1.-disc)*min(uI,4.)*.5;
  gl_FragColor=vec4(o*uA,1.);
  ${OUT}
}
`;

/** Orbits, brightest just behind each planet and fading the rest of the way round. */
export const ORBIT_VERT = /* glsl */ `
attribute float k;varying float vk;
void main(){vk=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
export const ORBIT_FRAG = /* glsl */ `
uniform vec3 c;uniform float o,uNow;varying float vk;
void main(){
  float d=fract(uNow-vk+1.);
  gl_FragColor=vec4(c*o*(.16+.84*pow(1.-d,3.)),1.);
  ${OUT}
}
`;
