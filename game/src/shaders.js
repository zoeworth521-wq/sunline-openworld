// WebGL2 GLSL ES 3.00 shaders for SUNLINE v3: Sky/Aurora, 2048px PCF Shadow Map, Procedural PBR World, Shoreline-Foam Water, Volumetric FX.

export const SKY_VERT = `#version 300 es
precision highp float;
out vec2 vNdc;
void main(){vec2 p[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));vNdc=p[gl_VertexID];gl_Position=vec4(vNdc,.9999,1.);}`;

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vNdc; out vec4 outColor;
uniform mat4 uInvViewProj; uniform vec3 uCamPos; uniform vec2 uSunlineDir; uniform float uTime,uAuroraSurge,uCamDayFactor;
float h21(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),u.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x),u.y);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec4 fP=uInvViewProj*vec4(vNdc,1.,1.); vec3 dir=normalize(fP.xyz/fP.w-uCamPos);
  float up=clamp(dir.y,-.25,1.); vec2 hz=normalize(dir.xz+1e-5),sH=normalize(-uSunlineDir);
  float sAz=dot(hz,sH),dayS=smoothstep(-.24,.62,sAz);
  vec3 nSky=mix(vec3(.005,.016,.078),vec3(.024,.096,.27),pow(1.-clamp(up,0.,1.),2.8));
  vec3 dSky=mix(vec3(.07,.13,.36),vec3(.96,.37,.14),smoothstep(.56,.06,up));
  dSky=mix(dSky,vec3(1.78,.88,.24),pow(1.-clamp(up,0.,1.),3.6));
  float wm=clamp(dayS*.88+uCamDayFactor*.12-uAuroraSurge*.45,0.,1.); vec3 sky=mix(nSky,dSky,wm);
  float sDot=max(dot(dir,normalize(vec3(sH.x,.125,sH.y))),0.);
  sky+=vec3(1.6,.84,.25)*(pow(sDot,12.)*.68+pow(sDot,90.)*1.25)*(.35+.65*dayS)+vec3(2.2,1.8,1.1)*smoothstep(.9968,.9993,sDot);
  if(up>.02){
    vec2 cuv=dir.xz/(up+.16)*1.1+vec2(uTime*.005,-uTime*.0025);
    float cl=smoothstep(.48,.82,n2(cuv*2.1)*.6+n2(cuv*4.8+3.7)*.3+n2(cuv*9.5+1.2)*.1)*smoothstep(.02,.2,up)*(1.-smoothstep(.46,.88,up));
    sky=mix(sky,mix(vec3(.07,.18,.36),vec3(1.42,.62,.21),wm)+vec3(.85,.44,.14)*pow(sDot,6.)*.55,cl*.4);
    float nm=(1.-wm*.92)*smoothstep(.04,.24,up);
    vec2 suv=vec2(atan(dir.z,dir.x),asin(clamp(dir.y,-1.,1.)))*102.; float rnd=h21(floor(suv));
    if(rnd>.958){float st=smoothstep(.18,.02,length(fract(suv)-.5))*(.6+.4*sin(uTime*(2.+rnd*6.)+rnd*40.));sky+=mix(vec3(.82,.92,1.),vec3(1.,.92,.76),fract(rnd*17.))*st*nm*1.75;}
    float aS=smoothstep(-.42,.5,-sAz+.4+uAuroraSurge*.95),az=atan(dir.z,dir.x);
    float w1=sin(az*5.+uTime*.38+sin(az*2.2-uTime*.18)*1.5),w2=sin(az*8.6-uTime*.48+n2(vec2(az*3.2,uTime*.14))*2.3);
    float rA=exp(-pow((up-(.23+.075*w1))*9.,2.)),rB=exp(-pow((up-(.37+.068*w2))*10.,2.));
    float ry=.4+.6*pow(.5+.5*sin(az*46.+uTime*.85+w1*3.2),1.6),str=(.34+uAuroraSurge*1.)*aS*smoothstep(.04,.15,up);
    sky+=(rA*vec3(.03,1.02,.64)+rB*vec3(.52,.17,1.14)*.88)*ry*str;
  }
  if(dir.y<0.) sky=mix(sky,mix(vec3(.014,.055,.165),vec3(.44,.21,.09),wm),smoothstep(0.,-.18,dir.y));
  outColor=vec4(pow(aces(sky*.88),vec3(1./2.2)),1.);
}`;

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location=0)in vec3 aPos; uniform mat4 uLightViewProj,uModel;
void main(){gl_Position=uLightViewProj*(uModel*vec4(aPos,1.));}`;

export const SHADOW_INST_VERT = `#version 300 es
precision highp float;
layout(location=0)in vec3 aPos; layout(location=4)in vec4 aIP; layout(location=5)in vec4 aIY; uniform mat4 uLightViewProj;
void main(){float c=cos(aIY.x),s=sin(aIY.x);vec3 p=aPos*aIP.w;gl_Position=uLightViewProj*vec4(vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c)+aIP.xyz,1.);}`;

export const SHADOW_FRAG = `#version 300 es
precision highp float;
void main(){}`;

export const WORLD_VERT = `#version 300 es
precision highp float;
layout(location=0)in vec3 aPos; layout(location=1)in vec3 aNorm; layout(location=2)in vec3 aCol; layout(location=3)in vec4 aMat;
uniform mat4 uViewProj,uLightViewProj,uModel; uniform mat3 uNormalMat;
out vec3 vWP,vN,vC; out vec4 vM,vSP;
void main(){vec4 wp=uModel*vec4(aPos,1.);vWP=wp.xyz;vN=normalize(uNormalMat*aNorm);vC=aCol;vM=aMat;vSP=uLightViewProj*wp;gl_Position=uViewProj*wp;}`;

export const INST_VERT = `#version 300 es
precision highp float;
layout(location=0)in vec3 aPos; layout(location=1)in vec3 aNorm; layout(location=2)in vec3 aCol; layout(location=3)in vec4 aMat;
layout(location=4)in vec4 aIP; layout(location=5)in vec4 aIY;
uniform mat4 uViewProj,uLightViewProj;
out vec3 vWP,vN,vC; out vec4 vM,vSP;
void main(){
  float c=cos(aIY.x),s=sin(aIY.x); vec3 p=aPos*aIP.w,wp=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c)+aIP.xyz;
  vWP=wp; vN=normalize(vec3(aNorm.x*c-aNorm.z*s,aNorm.y,aNorm.x*s+aNorm.z*c)); vC=aCol*aIY.yzw; vM=aMat; vSP=uLightViewProj*vec4(wp,1.); gl_Position=uViewProj*vec4(wp,1.);
}`;

export const WORLD_FRAG = `#version 300 es
precision highp float;
in vec3 vWP,vN,vC; in vec4 vM,vSP; out vec4 outColor;
uniform sampler2D uShadowMap; uniform vec3 uCamPos,uHeadPos,uHeadDir; uniform vec2 uSunlineDir;
uniform float uSunlinePos,uTime,uAuroraSurge,uHeadOn;
uniform vec4 uPlayerLight,uBeacons[5],uOutposts[4],uVents[6];

float h21(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),u.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x),u.y);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float sampSh(vec4 sp,float ndl){
  vec3 p=sp.xyz/sp.w*.5+.5; if(p.x<.01||p.x>.99||p.y<.01||p.y>.99||p.z>.995)return 1.;
  float b=max(.0012,.0038*(1.-ndl)),tx=1./2048.,l=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)l+=(p.z-b<=texture(uShadowMap,p.xy+vec2(x,y)*tx).r)?1.:0.;
  return l/9.;
}

void main(){
  vec3 N=normalize(vN),V=normalize(uCamPos-vWP);
  float cD=length(vWP-uCamPos),tF=1./(1.+cD*.0055),st=1.-smoothstep(.46,.84,abs(N.y));
  vec2 wUv=abs(N.x)>abs(N.z)?vWP.zy:vWP.xy; vec3 bc=vC; float spM=vM.y;

  float isSn=smoothstep(.45,.78,vM.z),isW=st*(1.-isSn)*step(vM.x,.45);
  float isWd=isW*smoothstep(.10,.24,vC.r-vC.b)*step(vM.y,.35);
  float isMs=isW*(1.-isWd)*step(.325,vM.y)*step(vM.y,.62);
  float isBr=step(.64,vM.y)*step(vM.x,.55);
  float isFo=(1.-isSn)*(1.-isW)*smoothstep(-.02,.14,vC.g-vC.b*.85);

  if(isSn>.05){
    float dr=sin(vWP.x*.34+sin(vWP.z*.19)*2.6)+.45*sin(vWP.x*.9-vWP.z*.65);
    float dN=cos(vWP.x*.34+sin(vWP.z*.19)*2.6)*.11*isSn*tF;
    N=normalize(N+vec3(dN,0.,dN*.6)); bc*=mix(1.,.91+.12*(dr*.5+.5),isSn);
  }
  if(isWd>.05){
    float pY=fract(wUv.y*1.45),sm=smoothstep(.04,.14,pY)*smoothstep(.04,.14,1.-pY);
    float gr=vn(vec2(wUv.x*.9,floor(wUv.y*1.45)*4.7+wUv.y*6.));
    bc*=mix(1.,.72+.24*sm+.12*gr,isWd*(.45+.55*tF)); N=normalize(N+vec3(0.,(pY-.5)*.16*isWd*tF,0.));
  }
  if(isMs>.05){
    float rw=floor(wUv.y*.62),bx=fract(wUv.x*.32+mod(rw,2.)*.5),by=fract(wUv.y*.62);
    float mt=smoothstep(.035,.09,bx)*smoothstep(.035,.09,1.-bx)*smoothstep(.05,.13,by)*smoothstep(.05,.13,1.-by);
    bc*=mix(1.,(.66+.36*mt)*(.88+.2*h21(vec2(floor(wUv.x*.32+mod(rw,2.)*.5),rw))),isMs*(.4+.6*tF));
    N=normalize(N+vec3(0.,(by-.5)*.12*isMs*tF,0.));
  }
  if(isBr>.05){bc*=mix(1.,.9+.14*sin(vWP.y*4.5+vWP.x*2.2),isBr*tF); spM=max(spM,.82);}
  if(isFo>.05){bc*=mix(1.,.78+.36*(vn(vWP.xz*.42)*.65+vn(vWP.xz*1.45)*.35),isFo);}
  if(st>.22&&isWd<.2&&isMs<.2&&isBr<.2){
    float sr=sin(vWP.y*1.55+vn(vWP.xz*.09)*5.)*.5+.5,ck=vn(vec2(wUv.x*.65,wUv.y*.25));
    bc*=mix(1.,.62+.42*sr+.16*ck,st);
    bc=mix(bc,vec3(.86,.91,.97),smoothstep(.45,.78,N.y)*smoothstep(14.,26.,vWP.y)*.52);
  }
  if(vM.x>.75&&abs(N.y)<.35){
    float px=abs(fract(wUv.x*1.25)-.5),py=abs(fract(wUv.y*1.25)-.5);
    bc*=mix(.38,1.08,smoothstep(.05,.09,px)*smoothstep(.05,.09,py));
  }

  float tD=dot(vWP.xz,uSunlineDir)-uSunlinePos,dayF=1.-smoothstep(-15.,15.,tD),twS=exp(-pow(tD/10.5,2.));
  float spH=h21(floor(vWP.xz*3.1)),spk=step(.972,spH)*vM.z*(.45+.55*sin(uTime*4.2+spH*28.));
  vec3 sDir=normalize(vec3(-uSunlineDir.x,.33,-uSunlineDir.y));
  float ndlS=max(dot(N,sDir),0.),sh=sampSh(vSP,ndlS),dSh=mix(.24,1.,sh),fr=pow(1.-max(dot(N,V),0.),3.2);

  float spS=pow(max(dot(N,normalize(sDir+V)),0.),mix(24.,56.,isBr))*spM*sh;
  vec3 dAmb=mix(vec3(.14,.15,.36),vec3(.58,.40,.24),N.y*.5+.5);
  vec3 dLit=bc*(dAmb*.55+vec3(1.98,1.02,.32)*(ndlS*1.22*dSh+.05))+vec3(1.55,.96,.36)*(spS*.82+spk*.38*sh)+vec3(1.05,.44,.16)*isSn*fr*(.35+.65*sh)*.34;

  vec3 mDir=normalize(vec3(uSunlineDir.x*.55,.66,uSunlineDir.y*.55));
  float ndlM=max(dot(N,mDir),0.),nSh=mix(.42,1.,sh),spMn=pow(max(dot(N,normalize(mDir+V)),0.),28.)*spM;
  vec3 nAmb=mix(vec3(.015,.046,.165),vec3(.062,.168,.43),N.y*.5+.5);
  vec3 auF=mix(vec3(.035,.26,.46),vec3(.05,.58,.48),uAuroraSurge)*(.22+.52*uAuroraSurge);
  vec3 nLit=bc*(nAmb+vec3(.24,.50,1.08)*ndlM*nSh+auF*max(N.y,0.)*.38)+vec3(.30,.76,1.12)*(spMn*.46+fr*.28+spk*.18);

  vec3 lit=mix(nLit,dLit,dayF);
  lit+=bc*vec3(2.05,.54,.08)*twS*(.5+.5*max(dot(N,sDir),0.))*dSh*.96+vec3(1.5,.58,.14)*twS*fr*.4;

  if(uHeadOn>.5){vec3 tF=vWP-uHeadPos;float d=length(tF);if(d<115.&&d>.3){vec3 dF=tF/d;lit+=bc*vec3(2.05,1.22,.38)*smoothstep(.65,.95,dot(dF,normalize(uHeadDir)))*(1./(1.+d*.022+d*d*.0006))*max(dot(N,-dF),.2)*1.25;}}
  if(uPlayerLight.w>.01){vec3 dP=uPlayerLight.xyz-vWP;float d=length(dP);if(d<26.)lit+=bc*vec3(1.85,1.08,.34)*(uPlayerLight.w/(1.+d*.11+d*d*.018))*max(dot(N,dP/max(d,.01)),.28);}
  for(int i=0;i<5;i++){float bi=uBeacons[i].w;if(bi>.01){vec3 dB=uBeacons[i].xyz-vWP;float d=length(dB);if(d<145.)lit+=bc*vec3(1.92,1.12,.32)*(bi/(1.+d*.026+d*d*.00075))*max(dot(N,dB/max(d,.01)),.25);}}
  for(int i=0;i<4;i++){vec3 dO=uOutposts[i].xyz-vWP;float d=length(dO);if(d<46.)lit+=bc*vec3(2.15,1.02,.28)*((uOutposts[i].w*(.88+.12*sin(uTime*7.2+float(i)*3.1)))/(1.+d*.055+d*d*.0048));}
  for(int i=0;i<6;i++){vec3 dV=uVents[i].xyz-vWP;float d=length(dV);if(d<40.)lit+=bc*vec3(.2,1.45,1.25)*(uVents[i].w/(1.+d*.06+d*d*.0045))*.65;}

  lit*=vM.w; lit+=bc*vM.x*1.92;
  float fogA=1.-exp(-pow(cD/760.,1.85)),lkS=smoothstep(-.3,.65,dot(normalize((vWP.xz-uCamPos.xz)+1e-5),normalize(-uSunlineDir)));
  vec3 fN=mix(vec3(.022,.085,.25),vec3(.036,.22,.35),uAuroraSurge*.55);
  lit=mix(lit,mix(fN,vec3(1.12,.52,.19),clamp(lkS*.8+dayF*.16-uAuroraSurge*.34,0.,1.)),clamp(fogA*.84,0.,.86));
  outColor=vec4(pow(aces(lit*.84),vec3(1./2.2)),1.);
}`;

export const WATER_VERT = `#version 300 es
precision highp float;
layout(location=0)in vec3 aPos; layout(location=1)in vec2 aMeta;
uniform mat4 uViewProj; uniform float uTime; out vec3 vWP; out float vK,vDep;
void main(){
  vec3 p=aPos; p.y+=sin(p.x*.14+uTime*1.45)*cos(p.z*.12-uTime*1.15)*(aMeta.x<.5?.15:.05)*smoothstep(0.,1.5,aMeta.y);
  vWP=p; vK=aMeta.x; vDep=aMeta.y; gl_Position=uViewProj*vec4(p,1.);
}`;

export const WATER_FRAG = `#version 300 es
precision highp float;
in vec3 vWP; in float vK,vDep; out vec4 outColor;
uniform vec3 uCamPos; uniform vec2 uSunlineDir; uniform float uSunlinePos,uTime,uAuroraSurge; uniform vec4 uBeacons[5];
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec3 V=normalize(uCamPos-vWP); float cD=length(vWP-uCamPos),wF=1./(1.+cD*.012);
  float w1=cos(vWP.x*.22+vWP.z*.14+uTime*1.5),w2=sin(vWP.x*.16-vWP.z*.26-uTime*1.1),w3=sin(vWP.x*.52+vWP.z*.44+uTime*2.1)*wF;
  vec3 N=normalize(vec3((w1*.055+w3*.024)*wF,1.,(w2*.055-w3*.024)*wF));
  float dayF=1.-smoothstep(-20.,20.,dot(vWP.xz,uSunlineDir)-uSunlinePos),fr=pow(1.-max(dot(N,V),0.),3.6),sh=1.-smoothstep(0.,2.2,vDep);
  vec3 deep=vK>1.5?vec3(.08,.76,.70):vK>.5?mix(vec3(.03,.26,.36),vec3(.09,.44,.46),dayF):mix(vec3(.01,.055,.18),vec3(.08,.24,.38),dayF);
  vec3 body=mix(deep,mix(vec3(.09,.44,.56),vec3(.22,.66,.62),dayF),sh*.75);
  vec3 R=reflect(-V,N),aRef=mix(vec3(.03,.62,.52),vec3(.30,.20,.74),.5+.5*sin(vWP.x*.018+sin(vWP.z*.016)*1.8+uTime*.45))*(.22+.54*uAuroraSurge);
  vec3 col=mix(body,mix(vec3(.028,.11,.30)+aRef,vec3(1.2,.62,.24),dayF*.84),clamp(.16+fr*.76,0.,.9));
  float lap=sin(vDep*5.2-uTime*2.8+sin(vWP.x*.18+vWP.z*.15)*2.);
  float fm=smoothstep(.65,.02,vDep)*.9+smoothstep(.62,.94,lap)*smoothstep(2.1,.25,vDep)*.55;
  col=mix(col,mix(vec3(.55,.84,.96),vec3(1.12,.92,.72),dayF),clamp(fm*(.45+.55*wF),0.,.9));
  col+=vec3(1.75,1.02,.4)*pow(max(dot(R,normalize(vec3(-uSunlineDir.x,.24,-uSunlineDir.y))),0.),64.)*dayF*1.45;
  for(int i=0;i<5;i++)if(uBeacons[i].w>1.)col+=vec3(1.75,1.08,.36)*pow(max(dot(R,normalize(uBeacons[i].xyz+vec3(0,38,0)-vWP)),0.),28.)*(1./(1.+length(uBeacons[i].xz-vWP.xz)*.008))*uBeacons[i].w*.46;
  if(vK>1.5)col+=vec3(.15,.88,.80)*.44;
  float fogA=1.-exp(-pow(cD/760.,1.85));
  col=mix(col,mix(mix(vec3(.022,.085,.25),vec3(.036,.22,.35),uAuroraSurge*.55),vec3(1.12,.52,.19),dayF*.75),clamp(fogA*.84,0.,.86));
  outColor=vec4(pow(aces(col*.86),vec3(1./2.2)),clamp(.84+sh*.14,.84,.96));
}`;

export const FX_VERT = `#version 300 es
precision highp float;
layout(location=0)in vec3 aPos; layout(location=1)in vec4 aCol; layout(location=2)in vec2 aUv;
uniform mat4 uViewProj; out vec4 vC; out vec2 vU;
void main(){vC=aCol;vU=aUv;gl_Position=uViewProj*vec4(aPos,1.);}`;

export const FX_FRAG = `#version 300 es
precision highp float;
in vec4 vC; in vec2 vU; out vec4 outColor;
void main(){float a=vC.a*smoothstep(1.,.08,length(vU));if(a<.004)discard;outColor=vec4(vC.rgb,a);}`;
