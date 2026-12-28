// The sea at night, with a fox in a boat that keeps sailing towards the moon.
import { calm, load, mix, clamp, program, texture, FULL, run } from './draw.js';

/** With `rises`, the moon comes up by itself once the ending is on screen. Otherwise it follows the scrolling. */
export async function setSail({ rises = false } = {}) {
const $ = (s) => document.querySelector(s), canvas = $('.sea-view'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) return; // the words sit on a plain night sky
const ending = $('.close');
const PARTS = 18, FIELD = 1.25, SHOT = rises ? 1024 : 768;
const VIEW = FULL.replace('void', 'out vec2 uv;void').replace('gl_P', 'uv=p*.5+.5;gl_P');
// What the whole picture and its sharp top layer have in common.
const SHARED = `
in vec2 uv; out vec4 o; uniform sampler2D clouds,sun,moon,craft,back; uniform int part;
uniform vec2 R,sunAt,moonAt; uniform vec3 top,hor,band,puff,deep,lamp,boat; uniform vec4 frame,quiet;
uniform float H,alt,clock,night,sunUp,moonUp,stars,cloudy,speed,sink,moonSize,near; uniform vec2 way,ahead; uniform float wake;
float hash(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec2 plane(vec3 d){ return d.xy/max(d.z,.08); }
// The air: a clear fall of colour, a warm band along the horizon, and light spreading from the sun or moon.
vec3 air(vec3 d){
  vec2 q=plane(d); float y=max(q.y,0.); vec2 s=q-sunAt,m=q-moonAt; float sr=length(s),mr=length(m);
  vec3 c=mix(hor,top,1.-exp(-y*2.5)); c+=band*exp(-y*8.)*(.4+.6*exp(-s.x*s.x*.6));
  c+=sunUp*(vec3(1.,.5,.2)*.36*exp(-sr*sr*7.)+vec3(1.,.36,.16)*.17*exp(-sr*2.4));
  return c+moonUp*(vec3(.42,.62,.72)*.3*exp(-mr*mr*16.)+vec3(.2,.38,.46)*.3*exp(-mr*2.6)); }
// The sun and moon are the game's own squares, without the stepped glow painted round them.
vec3 discs(vec3 c,vec2 q){
  vec2 e=(q-sunAt)/.15,m=(q-moonAt)/moonSize; float px=${FIELD}/R.y; vec2 a=smoothstep(vec2(.5+px*3.),vec2(.5-px*3.),abs(e)),b=smoothstep(vec2(.5+px*2.),vec2(.5-px*2.),abs(m));
  e=clamp(e,-.499,.499); m=clamp(m,-.499,.499);
  c=mix(c,max(c,mix(textureLod(sun,.5+e*vec2(1.,-1.)*.25,0.).rgb,vec3(1.1,1.02,.9),.8)),a.x*a.y*(1.-night)); return mix(c,textureLod(moon,.5+m*vec2(1.,-1.)*.25,0.).rgb*vec3(1.12,1.2,1.2)+vec3(.03,.06,.08),b.x*b.y*moonUp); }
vec4 sprite(sampler2D pic,vec4 f,float sink,vec2 px,float down,float soft){ vec2 q=(px-f.xy-vec2(0.,sink*down))/f.zw*.5+.5; return q==clamp(q,.004,.996)?textureLod(pic,vec2((q.x+down)*.5,q.y),soft+log2(max(${SHOT}.*${FIELD}/(2.*f.w*R.y),1.))):vec4(0); }
vec4 ship(vec2 px,float down,float soft){ return sprite(craft,frame,sink,px,down,soft); }
float halo(vec3 at,vec3 e,vec3 d,float r){ vec3 g=at-e; vec3 k=g-d*max(dot(g,d),0.); return r/(dot(k,k)+r); }
vec3 starry(vec3 c,vec2 px){
  vec2 g=px*110.,i=floor(g),j=(vec2(hash(i+3.),hash(i+5.))-.5)*.6; float h=hash(i+7.); if(h>.955){ float z=h>.996?.13:h>.985?.09:.06,r=max(abs(fract(g).x-.5-j.x),abs(fract(g).y-.5-j.y)); c+=vec3(.78,.9,1.)*stars*smoothstep(z+.05,z,r)*(.2+.8*pow(hash(i),2.))*mix(.06,1.,smoothstep(0.,.05,length(max(abs(uv-quiet.xy)-quiet.zw,0.))))*smoothstep(.03,.4,px.y)*(.8+.2*sin(clock*1.3+h*900.)); }
  return c; }
vec3 tone(vec3 c){ return mix(c,.78+.22*tanh((c-.78)/.22),step(.78,c)); }
// The boat, its lamplight and the last touches, over whatever is behind.
vec4 finish(vec3 c,vec2 px,vec3 e,vec3 d){
  vec4 m=ship(px,0.,0.); c=c*(1.-m.a*near)+m.rgb*near; c+=vec3(1.,.5,.17)*night*near*(halo(lamp,e,d,.018)*.5*(1.-m.a*.75)+halo(lamp,e,d,.35)*.16*(1.-m.a*.6));
  c=tone(c); vec2 v=uv-.5; c*=1.-dot(v,v)*.22;
  return vec4(c+(hash(gl_FragCoord.xy+fract(clock)*61.)-.5)/170.,1.); }
vec2 place(){ return vec2((uv.x-.5)*R.x/R.y,uv.y-H)*${FIELD}; }
`;
const { p: prog, at } = program(gl, VIEW, SHARED + `
// Waves that lean and gather, each one nudged along by the one before.
float swell(vec2 p,int n){
  float a=0.,f=1.,s=1.25,w=1.,sum=0.,all=0.; p*=.62;
  for(int i=0;i<n;i++){ vec2 k=vec2(sin(a),cos(a)); float x=dot(k,p)*f+clock*s*.62+a*1.7,v=exp(sin(x)-1.); p-=k*v*cos(x)*w*.34; sum+=v*w; all+=w; w*=.855; f*=1.19; s*=1.075; a+=2.399+.31*float(i&3); }
  return sum/all; }
const float DEEP=.42; float open_=1.; // how clear the water is here: it darkens under words
float shine(vec3 l,vec3 n,vec3 d,float rough){ vec3 h=normalize(l-d); if(h.y<=0.)return 0.; vec2 k=h.xz/h.y-n.xz/n.y; return exp(-dot(k,k)/(2.*rough))/(rough*42.)*1.; }
vec3 water(vec3 e,vec3 d,vec2 px){
  float t=(e.y-DEEP*.35)/-d.y; vec3 p=e+d*t; float far=smoothstep(26.,70.,t);
  if(far<1.)for(int i=0;i<26;i++){ float y=(swell(p.xz+way,7)-.62)*DEEP*(1.-far); float gap=p.y-y; if(gap<.006)break; p+=d*min(gap*1.35,-gap/d.y); }
  t=length(p-e); float foot=t*${FIELD}/R.y/max(-d.y,.02); int n_=int(mix(20.,9.,clamp(log2(1.+foot*14.)/3.,0.,1.))); float h=max(.02,foot*.5);
  vec2 at=p.xz+way; float y0=swell(at,n_),yx=swell(at+vec2(h,0.),n_),yz=swell(at+vec2(0.,h),n_); vec2 s=vec2(yx-y0,yz-y0)*DEEP/h; s*=1./(1.+foot*3.2)*mix(1.,.16,smoothstep(2.5,20.,e.y))*(.72+.56*swell(at*.045+9.,4)/.5*.6);
  // Small ripples close by, so the moon and sun break into glints instead of one ribbon.
  float low=smoothstep(9.,2.5,e.y); if(low>0.){ float gust=.7+.7*swell(at*.21+3.,3); for(int i=0;i<9;i++){ float a=float(i)*2.4+.6,f=5.5*pow(1.33,float(i)); vec2 k=vec2(sin(a),cos(a)); s+=k*cos(dot(k,at+s*.35)*f+clock*sqrt(f)*1.7+a*3.)*.066*low*gust*exp(-foot*f*.5); } }
  vec2 rel=p.xz-boat.xz; float by=length(rel); s+=rel/(by+.02)*.05*sin(by*7.-clock*3.2)*exp(-by*.75)*smoothstep(.4,1.1,by)*(.35+speed)*(1.-wake);
  // Under way: two arms of a wake and the ripples between them.
  float froth=0.; if(wake>0.&&by<16.){ vec2 side=vec2(-ahead.y,ahead.x); float b=dot(rel,side),k=.75-dot(rel,ahead),arm=abs(b)-.2-max(k,0.)*.3,wide_=1.+max(k,0.)*.35;
    float edge=exp(-arm*arm*7./wide_)*exp(-max(k,0.)*.17)*smoothstep(-.1,.7,k); s+=normalize(side*sign(b)+ahead*.3)*sin(arm*8./sqrt(wide_)+.6)*edge*.42*wake;
    float in_=smoothstep(.1,-.5,arm)*smoothstep(.6,2.,k)*exp(-k*.22); s+=ahead*cos(k*4.6+b*b*.5)*in_*.11*wake; froth=(edge*.6*smoothstep(.0,1.,cos(arm*8./sqrt(wide_)))+in_*.25)*wake; }
  vec3 n=normalize(vec3(-s.x,1.,-s.y)),r=reflect(d,n); r.y=abs(r.y); float rough=.0022+.02*(1.-exp(-t*.035));
  float F=.02+.98*pow(1.-clamp(dot(n,-d),0.,1.),5.); F*=.94; vec3 c=air(normalize(r+vec3(0.,.02+.05*far,0.)));
  float high=smoothstep(3.,16.,e.y),wide=smoothstep(.3,.75,swell(at*vec2(.035,.06)+4.,6)),lift=mix(smoothstep(.35,.95,y0),.12+.4*wide+.12*smoothstep(.35,.95,y0),high); vec3 body=deep*(.55+.75*lift)+(hor+band*.5)*.10*lift; 
  body+=(hor*.5+vec3(.05,.08,.09)*moonUp)*froth*.95; c=mix(body,c,F);
  vec3 ls=normalize(vec3(sunAt.x,max(sunAt.y,.03),1.)),lm=normalize(vec3(moonAt.x,max(moonAt.y,.02),1.));
  c+=vec3(1.,.66,.34)*sunUp*shine(ls,n,d,rough)*(.35+F)+vec3(.66,.86,.94)*moonUp*min(shine(lm,n,d,rough),2.4)*(.12+F)*.62;
  vec2 bend=vec2(s.x*.5,s.y*1.1)/boat.z; vec4 m=(ship(px+bend,1.,.8)+ship(px+bend*1.5+vec2(0.,.03)/boat.z,1.,1.4)+ship(px+bend*.6-vec2(0.,.03)/boat.z,1.,1.4))/3.; c=c*(1.-m.a*.8*near)+m.rgb*.55*near;
  float under=exp(-pow(max(by-.35,0.)*1.6,2.)); c*=1.-.35*under*near;
  vec3 l=lamp-p; c+=vec3(1.,.5,.17)*night*near*(halo(lamp,p,r,.006)*1.5+halo(lamp,p,r,.05)*.35+.05/(.35+dot(l,l)));
  vec3 mist=air(normalize(vec3(d.x,.004,d.z))); return mix(c,mist,1.-exp(-pow(t/mix(170.,420.,clamp((e.y-2.)/20.,0.,1.)),1.4))); }
float full(ivec2 c){ return texelFetch(clouds,c&255,0).a>.5?1.:0.; }
// The game's square clouds, thick enough for light to come through their edges.
vec4 cover(vec3 w,vec3 d){
  const float C=13.,LO=96.,HI=106.; float ta=(LO-w.y)/d.y,t1=min((HI-w.y)/d.y,2100.); if(d.y<.02||ta>t1)return vec4(0);
  vec2 p=w.xz+d.xz*(ta+.001),cell=floor(p/C),st=sign(d.xz),inv=1./max(abs(d.xz),vec2(1e-5)),next=((cell+max(st,0.))*C-p)*st*inv; float t=ta,A=0.,first=0.; vec3 c=vec3(0);
  vec2 q=plane(d)-sunAt,m=plane(d)-moonAt; vec3 dark=mix(mix(hor,top,.55),puff,.22),lit=puff+vec3(1.,.55,.28)*sunUp*.55*exp(-dot(q,q)*3.)+vec3(.5,.68,.72)*moonUp*.4*exp(-dot(m,m)*7.);
  for(int i=0;i<64&&t<t1&&A<.96;i++){ float go=min(min(next.x,next.y),t1-ta)+ta,len=go-t;
    if(full(ivec2(cell))>.5){ if(first==0.)first=t; float a=1.-exp(-len*.34),open=1.-.5*full(ivec2(cell)+ivec2(0,1))-.25*full(ivec2(cell)+ivec2(1,0))-.25*full(ivec2(cell)-ivec2(1,0)),up=clamp((w.y+d.y*(t+go)*.5-LO)/(HI-LO),0.,1.);
      vec3 k=mix(dark,lit,clamp(.18+.5*up+.5*open*exp(-len*.03),0.,1.)); c+=(1.-A)*a*k; A+=(1.-A)*a; }
    t=go; if(next.x<next.y){next.x+=C*inv.x;cell.x+=st.x;}else{next.y+=C*inv.y;cell.y+=st.y;} }
  float fade=exp(-max(first-300.,0.)/650.)*cloudy; return vec4(c,A)*fade; }
void main(){
  vec3 e=vec3(0.,alt,0.); vec2 px=place(); vec3 d=normalize(vec3(px,1.)),c; float hid=1.;
  if(px.y<0.)c=water(e,d,px);
  else { c=air(d); if(part==0)c=discs(starry(c,px),px); vec4 k=cover(vec3(6.+way.x*2.5,alt,clock*2.2+40.+way.y*2.5),d); c=c*(1.-k.a)+k.rgb; hid=k.a; }
  o=part==0?finish(c,px,e,d):vec4(tone(c)+(hash(gl_FragCoord.xy)-.5)/255.,hid); }`);
// On a sharp screen the water and clouds are drawn with fewer pixels, and the stars, moon and boat go over them with all of them.
const front = program(gl, VIEW, SHARED + `
void main(){
  vec3 e=vec3(0.,alt,0.); vec2 px=place(); vec3 d=normalize(vec3(px,1.)); vec4 b=texture(back,uv); vec3 c=b.rgb,over=clamp((c-.78)/.22,0.,.995);
  c=mix(c,.78+.22*atanh(over),step(.78,c)); if(px.y>=0.){ vec3 sky=air(d); c+=(discs(starry(sky,px),px)-sky)*(1.-b.a); }
  o=finish(c,px,e,d); }`);
const back = gl.createTexture(), backing = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, back);
for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
gl.bindFramebuffer(gl.FRAMEBUFFER, backing); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, back, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
let layers = [{ p: prog, at }]; const both = [...layers, front];
/** Hands the same numbers to every layer being drawn. */
const tell = (kind, values) => { for (const { p, at: spot } of layers) { gl.useProgram(p); for (const n in values) if (spot[n]) gl[kind](spot[n], values[n]); } };
// The boat and rower are boxes, unfolded onto the game's own textures.
const hull = program(gl, `uniform vec4 A[${PARTS}],U[${PARTS}],T[${PARTS}],D[${PARTS}]; uniform vec3 C[${PARTS}]; uniform vec2 O[${PARTS}]; uniform vec4 frame; uniform float alt,flip,far;
out vec3 l,w; flat out vec3 n,size; flat out vec2 off; flat out int kind;
void main(){ int i=gl_InstanceID,f=gl_VertexID/6,k=gl_VertexID%6; vec2 c=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.); float s=f%2==0?1.:-1.;
  vec3 b=f<2?vec3(s,c):f<4?vec3(c.x,s,c.y):vec3(c,s),m=f<2?vec3(s,0,0):f<4?vec3(0,s,0):vec3(0,0,s); size=D[i].xyz; kind=int(D[i].w+.5); off=O[i]; l=b*size*.5;
  w=C[i]+(A[i].xyz*l.x+U[i].xyz*l.y+T[i].xyz*l.z)/16.; n=A[i].xyz*m.x+U[i].xyz*m.y+T[i].xyz*m.z; l=b; vec2 q=(vec2(w.x,w.y*flip-alt)/w.z-frame.xy)/frame.zw; gl_Position=vec4(q*w.z,(w.z-far)/3.*w.z,w.z); }`,
`precision highp int; in vec3 l,w; flat in vec3 n,size; flat in vec2 off; flat in int kind; out vec4 o; uniform sampler2D skins; uniform vec3 amb,key,keyDir,lamp; uniform float night;
void main(){ if(w.y<0.)discard; vec3 q=(l*.5+.5)*size; float v=size.y-q.y; vec2 k; bvec3 on=greaterThan(abs(l),vec3(.9999)); vec3 a=abs(l); int f=a.x>=a.y&&a.x>=a.z?0:a.y>=a.z?1:2;
  if(kind==3)k=f==2?vec2(size.z+q.x+(l.z<0.?size.z+size.x:0.),size.z+v):f==1?vec2(size.z+q.x+(l.y<0.?size.x:0.),q.z):vec2(q.z,size.z+v);
  else if(kind==2)k=size.y<3.?(f==1?vec2(1.+q.x,10.+q.z):vec2(1.+(f==0?q.z:q.x),v)):(f==1?vec2(q.x,9.+q.z):vec2(f==0?q.z:q.x,2.+v));
  else k=f==2?vec2(size.z+q.x+(l.z<0.?size.z+size.x:0.),size.z+v):f==1?vec2(size.z+q.x,q.z):vec2(q.z,size.z+v);
  vec2 lim=f==1?vec2(size.x,size.z):vec2(f==0?size.z:size.x,size.y); vec3 c=texelFetch(skins,ivec2(floor(off+k-vec2(1e-3)*step(vec2(.5),fract(k)))),0).rgb;
  if(kind==2){o=vec4(c*mix(vec3(.9),vec3(1.75,1.35,.95),night),1.);return;}
  vec3 g=lamp-w; float r2=dot(g,g); o=vec4(c*(amb*(.72+.28*n.y)+key*max(dot(n,keyDir),0.)+vec3(1.3,.68,.26)*night*(.2+.8*max(dot(n,normalize(g)),0.))/(.3+r2*1.7)),1.); }`);
const berth = (() => { // where its picture is drawn, before it goes on the water
  const shot = gl.createTexture(), stage = gl.createFramebuffer(), depth = gl.createRenderbuffer(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shot);
  gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, SHOT * 2, SHOT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHOT * 2, SHOT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, stage); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shot, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { shot, stage };
})();
gl.useProgram(hull.p); gl.uniform1i(hull.at.skins, 3);
(await Promise.all(['clouds.png', 'sun.png', 'full_moon.png', 'crew.png'].map((n) => load('/sea/' + n)))).forEach((im, i) => texture(gl, i, im));
for (const { p, at: spot } of both) { gl.useProgram(p); for (const [n, i] of [['clouds', 0], ['sun', 1], ['moon', 2], ['craft', 4], ['back', 5]]) if (spot[n]) gl.uniform1i(spot[n], i); }

// ── The boat, in pixels: x is forward, y up, z to the side ────────────────
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], turn = (v, axis, a) => { const [i, j] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1], o = [...v], c = Math.cos(a), s = Math.sin(a); o[i] = v[i] * c - v[j] * s; o[j] = v[i] * s + v[j] * c; return o; };
/** A box `size` across, up and through, centred at `c`, with its unfolded texture at `uv`. */
const box = (size, c, uv, a = X, u = Y, t = Z, kind = 0) => ({ size, c, uv, a, u, t, kind });
const wallZ = [Z, Y, X];
/** One box of the fox, in the game's own numbers: y points down, and forward is minus z. `hinges` are [pivot, lean], innermost first. */
const limb = (scale, sheet) => (size, min, uv, hinges, look = 0, neck) => {
  let c = min.map((v, i) => v + size[i] / 2), r = 0;
  for (const [p, a] of hinges) { const co = Math.cos(a), si = Math.sin(a); c = [c[0] + p[0], c[1] * co - c[2] * si + p[1], c[1] * si + c[2] * co + p[2]]; r += a; }
  const out = (v) => [-v[2] * scale - 1, (24 - v[1]) * scale, v[0] * scale], spin = (v) => turn(v, 1, look), at = out(c), hub = neck && out(neck);
  return box(size, hub ? spin(at.map((v, i) => v - hub[i])).map((v, i) => v + hub[i]) : at, [sheet[0] + uv[0], sheet[1] + uv[1]], ...[[0, 0, 1], [Math.sin(r), Math.cos(r), 0], [Math.cos(r), -Math.sin(r), 0]].map((v) => spin(v).map((n) => n * scale)), 3);
};
function fox(look, sway) { const b = limb(1.1, [80, 64]), h = [[[-1, 10, -.25], 0]], n = [0, 10, -1], head = (s, m, uv) => b(s, m, uv, h, look, n), body = [[0, 9, -3], Math.PI / 6];
    return [b([6, 11, 6], [-3, 4, -3.5], [24, 15], [body]), head([8, 6, 6], [-3, -2, -5], [1, 5]), head([2, 2, 1], [-3, -4, -4], [8, 1]), head([2, 2, 1], [3, -4, -4], [15, 1]), head([4, 2, 3], [-1, 2, -8], [6, 18]),
      ...[-5, -1].flatMap((x, i) => [b([2, 6, 2], [2, .5, -1], [i ? 4 : 13, 24], [[[x, 17.5, -.25], -.26]]), b([2, 6, 2], [2, .5, -1], [i ? 4 : 13, 24], [[[x, 21.5, 6.75], -1.31]])]), b([4, 9, 5], [2, 0, -1], [30, 0], [[[-4, 15, -2], Math.PI / 4 + sway], body])]; }
const NONE = { size: [0, 0, 0], c: [0, 0, 0], uv: [0, 0], a: X, u: Y, t: Z, kind: 0 };
const BOAT = [box([28, 16, 3], [0, -1.5, 0], [0, 0], X, Z, Y), box([28, 6, 2], [0, 0, 9], [0, 43]), box([28, 6, 2], [0, 0, -9], [0, 35]), box([16, 6, 2], [15, 0, 0], [0, 27], ...wallZ), box([18, 6, 2], [-15, 0, 0], [0, 19], ...wallZ),
  box([6, 7, 6], [11, 4.1, 0], [64, 64], X, Y, Z, 2), box([4, 2, 4], [11, 8.6, 0], [64, 64], X, Y, Z, 2)]; // the last two are the lantern
function pieces(sway, look) {
  const all = [...BOAT, ...fox(look, .08 * Math.sin(sway))]; while (all.length < PARTS) all.push(NONE); return all;
}
const buf = { A: new Float32Array(PARTS * 4), U: new Float32Array(PARTS * 4), T: new Float32Array(PARTS * 4), D: new Float32Array(PARTS * 4), C: new Float32Array(PARTS * 3), O: new Float32Array(PARTS * 2) };
function launch(pos, yaw, pitch, roll, sway, alt, light, look) { // yaw 0 points right, a quarter turn points away from us
  const place = (v) => { const r = turn(turn(v, 0, roll), 2, pitch), c = Math.cos(yaw), s = Math.sin(yaw); return [r[0] * c - r[2] * s, r[1], r[0] * s + r[2] * c]; };
  const { shot, stage } = berth;
  pieces(sway, look).forEach((b, i) => { const c = place(b.c).map((v, k) => v / 16 + pos[k]); for (const [n, axis] of [['A', b.a], ['U', b.u], ['T', b.t]]) { const w = place(axis); buf[n].set(w, i * 4); } buf.C.set(c, i * 3); buf.D.set([...b.size, b.kind], i * 4); buf.O.set(b.uv, i * 2); });
  const lamp = place([11, 4.6, 0]).map((v, k) => v / 16 + pos[k]), h = hull.at, half = 1.45 / pos[2], frame = [pos[0] / pos[2], (.42 - alt) / pos[2], half, half];
  gl.useProgram(hull.p); for (const n of 'AUTD') gl.uniform4fv(h[n], buf[n]); gl.uniform3fv(h.C, buf.C); gl.uniform2fv(h.O, buf.O); gl.uniform3fv(h.lamp, lamp); gl.uniform1f(h.alt, alt); gl.uniform1f(h.far, pos[2]); gl.uniform1f(h.night, light.night); for (const n of ['amb', 'key', 'keyDir']) gl.uniform3fv(h[n], light[n]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, stage); gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, SHOT * 2, SHOT); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const under = [frame[0], (-.42 - alt) / pos[2], half, half];
  for (const flip of [1, -1]) { gl.viewport(flip > 0 ? 0 : SHOT, 0, SHOT, SHOT); gl.uniform1f(h.flip, flip); gl.uniform4fv(h.frame, flip > 0 ? frame : under); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, PARTS); }
  gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shot); gl.generateMipmap(gl.TEXTURE_2D);
  tell('uniform3fv', { boat: pos, lamp }); tell('uniform4fv', { frame }); tell('uniform1f', { sink: under[1] - frame[1] });
}

const trip = { time: 0, way: [0, 0] }, KNOTS = .95; // blocks a second

// ── The evening: overhead, horizon, glow along it, clouds, deep water, soft light, direct light ──
const hex = (h) => [16, 8, 0].map((s) => ((parseInt(h, 16) >> s) & 255) / 255);
const SKY = [
  ['4384dc', 'd3e6fb', '000000', 'ffffff', '0f4a72', 'c8d8f0', 'fff0d8'],
  ['3d74a4', 'e0a67c', '6b2c12', 'ffd9b4', '0d4256', '8f9aa0', 'ffb470'],
  ['0d2b41', '2f6673', 'a85426', '7f7c80', '082c38', '4c6570', 'c87c50'],
  ['081a2a', '1c4250', '3a2418', '3c5661', '06222d', '324b56', '5c6c70'],
  ['050f1b', '123240', '08080a', '20404c', '041a23', '243c47', '4c6b76'],
  ['040b15', '10303d', '000000', '274a56', '04171f', '223842', '9cc0cc']].map((k) => k.map(hex));
const START = .62; // how far down the window "Get in touch" is when the moon starts to rise
const SEEN = .6, RISING = 1.8; let risen = 0; // where the ending has to be for the moon to come up by itself, and the seconds it takes
const hello = $('.hello'), words = [...hello.querySelectorAll('h2,.hello > p')];
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), smooth = (t) => t * t * (3 - 2 * t), glide = {}; let before = 0, stir = 0, seen = scrollY, tide = 0;
// On a machine that cannot keep up, the water and clouds get fewer pixels, but only if that really helps:
// a phone saving its battery shows 30 frames a second however little there is to draw.
const LESS = .5, SOME = .72, pacing = { scale: 1, sum: 0, n: -30, was: 0, done: calm };
function keepPace(gap) {
  const k = pacing; if (k.done || gap > .2 || ++k.n <= 0) return; k.sum += gap; if (k.n < 40) return;
  const each = k.sum / k.n, helped = each < k.was * .8, next = (scale, done) => Object.assign(k, { scale, done }); k.sum = 0; k.n = -8;
  if (k.scale === 1) { if (each > .022) { k.was = each; next(LESS); } }
  else if (k.scale === LESS) helped ? next(SOME) : next(1, true);
  else next(helped ? SOME : LESS, true);
}
let held = '';
// Heights are measured on the canvas: the window itself grows and shrinks with a phone's address bar.
run((time) => {
  const W = innerWidth, V = canvas.clientHeight || innerHeight, narrow = W < 700 && V > W, asp = W / V, gap = time - before, dt = Math.min(.05, gap); before = time;
  // Water moves with the page, then settles to a slow swell so it is easy to read beside.
  stir = Math.max(stir * Math.exp(-dt * 2.2), clamp(Math.abs(scrollY - seen) / V / Math.max(dt, .004) * 2)); seen = scrollY; tide += dt * (.3 + .7 * stir); const clock = calm ? 4 : tide;
  const drop = canvas.getBoundingClientRect().top / V, left = hello.getBoundingClientRect().top / V;
  if (drop > 1.4 || drop < -1) return; // the sea is still far below
  keepPace(gap);
  const sharp = Math.min(devicePixelRatio, rises ? 3 : 2), dpr = Math.min(sharp, rises ? 2 : 1.5) * pacing.scale, size = (by) => [Math.round(canvas.clientWidth * by), Math.round(canvas.clientHeight * by)], [w, h] = size(sharp), [bw, bh] = size(dpr), split = bw < w;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } layers = split ? both : [both[0]];
  if (split && held !== bw + 'x' + bh) { held = bw + 'x' + bh; gl.activeTexture(gl.TEXTURE5); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
  if (left > .95) risen = 0; else if (left < SEEN || risen) risen = calm ? 1 : Math.min(1, risen + dt / RISING);
  const want = rises ? { end: risen, t: 4 + risen } : { end: clamp((.7 - left) / .7), t: mix(4, 5, clamp((START - left) / (START * .85))) };
  for (const k in want) glide[k] = calm || glide[k] == null ? want[k] : glide[k] + (want[k] - glide[k]) * (1 - Math.exp(-dt * 6));
  const { t, end } = glide, k = Math.min(SKY.length - 2, t | 0), f = smooth(clamp(t - k)), [top, hor, band, puff, deep, amb, key] = SKY[k].map((c, i) => c.map((v, j) => mix(v, SKY[k + 1][i][j], f)));
  if (narrow) for (let i = 0; i < 3; i++) { const dim = 1 - .3 * clamp(t - 1); band[i] *= dim; hor[i] *= 1 - (1 - dim) * .5; } // text sits nearer the glow on a phone
  // Words come up with the page.
  for (const e of words) { const r = e.getBoundingClientRect(); if (r.top < V && r.bottom > 0) e.style.opacity = V < 500 ? 1 : clamp((V * (narrow ? 1 : .86) - Math.min(r.bottom, r.top + 260)) / (V * .1)); }
  ending.style.setProperty('--over', `rgb(${mix3(hor, top, .86).map((c) => Math.round(c * 255))})`); canvas.style.setProperty('--veil', `${clamp(drop * 2) * 45}%`);
  // Where the horizon is, how high and how far away the camera stands, and the boat's place across the window and heading.
  const [H, alt, z, across, heading] = narrow ? [.27, 1.9, 12, .5, .8] : [.32, 1.9, 10.5, .69, .5], rise = smooth(clamp((end - .15) / .85)), night = 1;
  const links = hello.querySelector('.links').getBoundingClientRect().bottom / V, moon = [(narrow ? 0 : .262) * asp * FIELD, narrow ? Math.min(mix(-.2, V < 720 ? .15 : .19, rise), (.97 - (links - drop) - H) * FIELD - .09) : mix(-.2, .4, rise)], dir = [moon[0], Math.max(moon[1], .1) + .45, .35], l = Math.hypot(...dir);
  // The boat keeps its place in the picture and the sea goes by, so the moon is always ahead and never nearer.
  if (!calm) trip.time += dt;
  // Each long swell slows it on the way up and lets it run on the way down.
  const T = trip.time, ahead = [Math.cos(heading), Math.sin(heading)], climb = Math.cos(T * .8), pace = KNOTS * (1 - .22 * climb);
  if (!calm) trip.way = trip.way.map((v, i) => v + ahead[i] * pace * dt);
  tell('uniform2fv', { way: trip.way, ahead }); tell('uniform1f', { wake: clamp(pace) });
  launch([(across - .5) * asp * FIELD * z, .05 + .06 * Math.sin(T * .8) + .015 * Math.sin(T * 1.7 + 1), z], heading, .065 * climb, .035 * Math.sin(T * .55 + 1), clock * 1.3, alt, { amb, key, keyDir: dir.map((c) => c / l), night }, mix(.5, -.1, rise));
  const a = hello.firstElementChild.getBoundingClientRect(), b = hello.lastElementChild.getBoundingClientRect(), right = Math.max(a.right, b.right, W * .42);
  tell('uniform4fv', { quiet: [(a.left + right) / 2 / W, 1 - (a.top + b.bottom) / 2 / V, (right - a.left) / 2 / W, (b.bottom - a.top) / 2 / V] });
  tell('uniform3fv', { top, hor, band, puff, deep }); tell('uniform2fv', { R: [w, h], sunAt: [(narrow ? .14 : .2) * asp * FIELD, -.13], moonAt: moon });
  // On phones the boat sits directly below the links. Wait for the last line
  // to clear the rider, including when scrolling back or resizing the viewport.
  const clearance = narrow ? smooth(clamp((.74 - (links - drop) * V / canvas.clientHeight) / .09)) : 1;
  tell('uniform1f', { H, alt, clock, night, sunUp: 0, moonUp: clamp((end - .25) * 2.5) * clearance, stars: clamp(t - 2.2) * .95, cloudy: mix(1, .4, clamp(t - 1)), speed: stir * .5, near: clearance, moonSize: narrow ? (V < 720 ? .14 : .18) : .22 });
  gl.useProgram(prog); gl.uniform1i(at.part, split ? 1 : 0);
  if (split) { gl.uniform2f(at.R, bw, bh); gl.bindFramebuffer(gl.FRAMEBUFFER, backing); gl.viewport(0, 0, bw, bh); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(front.p); }
  gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
});
}
