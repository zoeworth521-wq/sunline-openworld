// WebGL2 GLSL ES 3.00 Shaders for SUNLINE v5 (PBR + Freeze-Thaw Cracked Sea-Ice/Reflection Water + HDR/SSAO/Bloom/GodRays + Tracks).

export const SKY_VERT = `#version 300 es
precision highp float;out vec2 vNdc;
void main(){vec2 p[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));vNdc=p[gl_VertexID];gl_Position=vec4(vNdc,.9999,1.);}`;

export const SKY_FRAG = `#version 300 es
precision highp float;in vec2 vNdc;out vec4 outColor;
uniform vec3 uCamR,uCamU,uCamF,uSunDir,uSkyZenith,uSkyHorizon,uSunColor;
uniform vec2 uSunlineDir;uniform float uTime,uAuroraSurge,uNightAmt,uOvercast,uBlizzard;
float h21(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),u.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x),u.y);}
void main(){
  vec3 dir=normalize(uCamR*vNdc.x+uCamU*vNdc.y+uCamF);
  float up=clamp(dir.y,-.25,1.),hP=pow(1.-clamp(up,0.,1.),3.2);
  float sAz=dot(normalize(dir.xz+1e-5),normalize(-uSunlineDir)),dSp=smoothstep(.45,-.35,sAz)*(1.-abs(uNightAmt-.25)*1.2);
  vec3 zen=mix(uSkyZenith,vec3(.006,.02,.085),clamp(dSp*.85,0.,.85)),hor=mix(uSkyHorizon,vec3(.032,.11,.3),clamp(dSp*.82,0.,.82));
  vec3 sky=mix(zen,hor,hP);
  float sD=max(dot(dir,normalize(uSunDir)),0.),vS=(1.-uNightAmt*.92)*(1.-uBlizzard*.72);
  sky+=uSunColor*(pow(sD,10.)*.55+pow(sD,88.)*1.55+smoothstep(.9972,.9994,sD)*3.8)*vS;
  if(up>.015){
    vec2 cu=dir.xz/(up+.17)*1.05+vec2(uTime*(.004+uBlizzard*.022),-uTime*.003);
    float fb=n2(cu*2.2)*.55+n2(cu*4.9+3.7)*.3+n2(cu*10.2+1.2)*.15;
    float cl=smoothstep(.54-uOvercast*.26,.82-uOvercast*.16,fb)*smoothstep(.015,.18,up)*(1.-smoothstep(.55,.94,up));
    vec3 cC=mix(hor*1.05+uSunColor*pow(sD,5.)*.48*vS,mix(vec3(.24,.3,.4),vec3(.07,.14,.28),uNightAmt),uOvercast*.65);
    sky=mix(sky,cC,cl*(.4+uOvercast*.46));
    float nm=clamp(uNightAmt+dSp*.78+uAuroraSurge*.55,0.,1.)*(1.-uBlizzard*.8)*smoothstep(.04,.24,up);
    if(nm>.05){
      vec2 su=vec2(atan(dir.z,dir.x),asin(clamp(dir.y,-1.,1.)))*106.;float rn=h21(floor(su));
      if(rn>.956)sky+=mix(vec3(.82,.92,1.),vec3(1.,.92,.76),fract(rn*17.))*smoothstep(.17,.02,length(fract(su)-.5))*(.6+.4*sin(uTime*(2.+rn*6.)+rn*40.))*nm*2.1;
      float az=atan(dir.z,dir.x),w1=sin(az*5.+uTime*.38+sin(az*2.2-uTime*.18)*1.5),w2=sin(az*8.4-uTime*.46+n2(vec2(az*3.1,uTime*.14))*2.2);
      float rA=exp(-pow((up-(.22+.075*w1))*9.,2.)),rB=exp(-pow((up-(.36+.065*w2))*10.,2.));
      sky+=(rA*vec3(.04,1.15,.72)+rB*vec3(.56,.2,1.25)*.85)*(.42+.58*pow(.5+.5*sin(az*46.+uTime*.85+w1*3.2),1.6))*(.34+uAuroraSurge*1.05)*nm*smoothstep(.04,.16,up);
    }
  }
  if(dir.y<0.)sky=mix(sky,hor*.52,smoothstep(0.,-.18,dir.y));
  outColor=vec4(sky,1.);
}`;

export const SHADOW_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;uniform mat4 uLightViewProj,uModel;
void main(){gl_Position=uLightViewProj*(uModel*vec4(aPos,1.));}`;

export const SHADOW_INST_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=4)in vec4 aIP;layout(location=5)in vec4 aIY;uniform mat4 uLightViewProj;
void main(){float c=cos(aIY.x),s=sin(aIY.x);vec3 p=aPos*aIP.w;gl_Position=uLightViewProj*vec4(vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c)+aIP.xyz,1.);}`;

export const SHADOW_FRAG = `#version 300 es
precision highp float;void main(){}`;

export const WORLD_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNorm;layout(location=2)in vec3 aCol;layout(location=3)in vec4 aMat;
uniform mat4 uViewProj,uLightViewProj,uModel;uniform mat3 uNormalMat;out vec3 vWP,vN,vC;out vec4 vM,vSP;
void main(){vec4 wp=uModel*vec4(aPos,1.);vWP=wp.xyz;vN=normalize(uNormalMat*aNorm);vC=aCol;vM=aMat;vSP=uLightViewProj*wp;gl_Position=uViewProj*wp;}`;

export const INST_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec3 aNorm;layout(location=2)in vec3 aCol;layout(location=3)in vec4 aMat;
layout(location=4)in vec4 aIP;layout(location=5)in vec4 aIY;uniform mat4 uViewProj,uLightViewProj;out vec3 vWP,vN,vC;out vec4 vM,vSP;
void main(){float c=cos(aIY.x),s=sin(aIY.x);vec3 p=aPos*aIP.w,wp=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c)+aIP.xyz;vWP=wp;vN=normalize(vec3(aNorm.x*c-aNorm.z*s,aNorm.y,aNorm.x*s+aNorm.z*c));vC=aCol*aIY.yzw;vM=aMat;vSP=uLightViewProj*vec4(wp,1.);gl_Position=uViewProj*vec4(wp,1.);}`;

export const WORLD_FRAG = `#version 300 es
precision highp float;in vec3 vWP,vN,vC;in vec4 vM,vSP;out vec4 outColor;
uniform sampler2D uShadowMap,uSnowA,uSnowN,uRockA,uRockN,uMasA,uMasN,uTimA,uTimN;
uniform vec3 uCamPos,uSunDir,uSunColor,uSkyZenith,uSkyHorizon,uHeadPos,uHeadDir;
uniform vec2 uSunlineDir;uniform float uSunlinePos,uTime,uAuroraSurge,uHeadOn,uNightAmt,uOvercast,uBlizzard;
uniform vec4 uPlayerLight,uBeacons[5],uOutposts[4],uVents[6];
float h21(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float sampSh(vec4 sp,float ndl){
  vec3 p=sp.xyz/sp.w*.5+.5;if(p.x<.01||p.x>.99||p.y<.01||p.y>.99||p.z>.995)return 1.;
  float b=max(.0011,.0034*(1.-ndl)),tx=1./2048.,l=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)l+=(p.z-b<=texture(uShadowMap,p.xy+vec2(x,y)*tx).r)?1.:0.;
  return l/9.;
}
vec4 triA(sampler2D t,vec3 p,vec3 w,float sc){return texture(t,p.zy*sc)*w.x+texture(t,p.xz*sc)*w.y+texture(t,p.xy*sc)*w.z;}
vec3 triN(sampler2D t,vec3 p,vec3 N,vec3 w,float sc,float str){
  vec3 nx=texture(t,p.zy*sc).xyz*2.-1.,ny=texture(t,p.xz*sc).xyz*2.-1.,nz=texture(t,p.xy*sc).xyz*2.-1.;
  return normalize(N+(vec3(0.,nx.y,nx.x)*w.x+vec3(ny.x,0.,ny.y)*w.y+vec3(nz.x,nz.y,0.)*w.z)*str);
}
vec3 pbr(vec3 N,vec3 V,vec3 L,vec3 alb,float ro,float mt,vec3 rad){
  float nl=max(dot(N,L),0.),nv=max(dot(N,V),.001);if(nl<=0.)return vec3(0.);
  vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
  float a=max(.08,ro*ro),a2=a*a,dn=nh*nh*(a2-1.)+1.,D=a2/(3.14159*dn*dn+.0001),k=(ro+1.)*(ro+1.)/8.,G=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
  vec3 F0=mix(vec3(.04),alb,mt),F=F0+(1.-F0)*pow(1.-vh,5.);
  return ((1.-F)*(1.-mt)*alb/3.14159+(D*G*F)/(4.*nv*nl+.001))*rad*nl;
}
void main(){
  vec3 N0=normalize(vN),V=normalize(uCamPos-vWP);
  float cD=length(vWP-uCamPos),tF=1./(1.+cD*.0045),st=1.-smoothstep(.45,.82,abs(N0.y));
  vec3 tw=pow(abs(N0),vec3(4.));tw/=max(tw.x+tw.y+tw.z,.001);
  vec2 wU=abs(N0.x)>abs(N0.z)?vWP.zy:vWP.xy;
  float iS=smoothstep(.45,.78,vM.z),iW=st*(1.-iS)*step(vM.x,.45),iWd=iW*smoothstep(.1,.24,vC.r-vC.b)*step(vM.y,.35),iMs=iW*(1.-iWd)*step(.325,vM.y)*step(vM.y,.62),iBr=step(.64,vM.y)*step(vM.x,.55),iRk=clamp(st*(1.-iWd)*(1.-iMs)*(1.-iBr),0.,1.);
  vec3 alb=vC,N=N0;float ro=clamp(1.-vM.y*.85,.18,.92),mt=iBr*.82,ao=1.;
  if(iS>.05){vec4 s=triA(uSnowA,vWP,tw,.042);alb*=mix(vec3(1.),s.rgb,iS*.75);N=mix(N,triN(uSnowN,vWP,N0,tw,.042,.48*tF),iS);ro=mix(ro,s.a,iS);}
  if(iWd>.05){vec4 s=triA(uTimA,vWP,tw,.18);alb*=mix(vec3(1.),s.rgb*1.12,iWd*(.5+.5*tF));N=mix(N,triN(uTimN,vWP,N0,tw,.18,.68*tF),iWd);ro=mix(ro,s.a,iWd);ao*=mix(1.,triA(uTimN,vWP,tw,.18).a,iWd);}
  if(iMs>.05){vec4 s=triA(uMasA,vWP,tw,.12);alb*=mix(vec3(1.),s.rgb*1.08,iMs*(.5+.5*tF));N=mix(N,triN(uMasN,vWP,N0,tw,.12,.76*tF),iMs);ro=mix(ro,s.a,iMs);ao*=mix(1.,triA(uMasN,vWP,tw,.12).a,iMs);}
  if(iRk>.05){vec4 s=triA(uRockA,vWP,tw,.048);alb*=mix(vec3(1.),s.rgb*1.1,iRk);N=mix(N,triN(uRockN,vWP,N0,tw,.048,.82*tF),iRk);ro=mix(ro,s.a,iRk);alb=mix(alb,vec3(.88,.92,.98),smoothstep(.42,.74,N.y)*smoothstep(10.,24.,vWP.y)*(.55+uBlizzard*.25));}
  if(iBr>.05){alb*=mix(1.,.92+.1*sin(vWP.y*5.+vWP.x*2.4),iBr*tF);ro=.24;}
  if(vM.x>.75&&abs(N0.y)<.35)alb*=mix(.34,1.12,smoothstep(.05,.09,abs(fract(wU.x*1.25)-.5))*smoothstep(.05,.09,abs(fract(wU.y*1.25)-.5)));
  N=normalize(N);
  float tD=dot(vWP.xz,uSunlineDir)-uSunlinePos,gD=1.-uNightAmt,sV=clamp(mix(1.-smoothstep(-14.,14.,tD),gD,.26)*(1.-uOvercast*.52),0.,1.),twS=exp(-pow(tD/13.,2.));
  vec3 sD=normalize(uSunDir);float sh=sampSh(vSP,max(dot(N,sD),0.)),dS=mix(.18+uOvercast*.28,1.,sh),spH=h21(floor(vWP.xz*3.3)),fr=pow(1.-max(dot(N,V),0.),3.4),nV=clamp(1.-sV*.85,0.,1.);
  vec3 lit=pbr(N,V,sD,alb,ro,mt,uSunColor*(3.4*sV))*dS+uSunColor*step(.972,spH)*vM.z*(.45+.55*sin(uTime*4.2+spH*28.))*sV*sh*.45+vec3(1.1,.48,.2)*iS*fr*sV*(.3+.7*sh)*.26;
  lit+=pbr(N,V,normalize(vec3(uSunlineDir.x*.52,.68,uSunlineDir.y*.52)),alb,ro,mt,vec3(.38,.66,1.38)*nV)*mix(.42,1.,sh);
  vec3 hm=mix(mix(vec3(.025,.055,.15),vec3(.16,.18,.28),gD),mix(vec3(.07,.2,.46),uSkyHorizon*.58,gD),N.y*.5+.5);
  lit+=alb*(hm*.85+mix(vec3(.03,.28,.48),vec3(.05,.65,.52),uAuroraSurge)*(.2+.62*uAuroraSurge)*nV*max(N.y,0.)*.48)*(1.-mt*.55)+vec3(.34,.78,1.15)*fr*nV*.18+alb*vec3(1.95,.54,.08)*twS*(1.-uNightAmt*.55)*(.45+.55*max(dot(N,sD),0.))*dS*1.12;
  if(uHeadOn>.5){vec3 tF=vWP-uHeadPos;float d=length(tF);if(d<135.&&d>.3){vec3 dF=tF/d;lit+=pbr(N,V,-dF,alb,ro,mt,vec3(4.8,2.95,1.05)*smoothstep(.64,.94,dot(dF,normalize(uHeadDir)))/(1.+d*.018+d*d*.00045));}}
  if(uPlayerLight.w>.01){vec3 dP=uPlayerLight.xyz-vWP;float d=length(dP);if(d<28.)lit+=alb*vec3(1.9,1.12,.38)*(uPlayerLight.w/(1.+d*.1+d*d*.016))*max(dot(N,dP/max(d,.01)),.28);}
  for(int i=0;i<5;i++){float bi=uBeacons[i].w;if(bi>.01){vec3 dB=uBeacons[i].xyz-vWP;float d=length(dB);if(d<150.)lit+=alb*vec3(2.05,1.18,.34)*(bi/(1.+d*.024+d*d*.0007))*max(dot(N,dB/max(d,.01)),.25);}}
  for(int i=0;i<4;i++){vec3 dO=uOutposts[i].xyz-vWP;float d=length(dO);if(d<48.)lit+=alb*vec3(2.25,1.05,.28)*(uOutposts[i].w*(.88+.12*sin(uTime*7.2+float(i)*3.1))/(1.+d*.052+d*d*.0045));}
  for(int i=0;i<6;i++){vec3 dV=uVents[i].xyz-vWP;float d=length(dV);if(d<42.)lit+=alb*vec3(.2,1.45,1.25)*(uVents[i].w/(1.+d*.058+d*d*.0042))*.62;}
  lit=lit*vM.w*ao+alb*vM.x*2.45;
  float fA=1.-exp(-pow(cD/mix(760.,210.,uBlizzard),1.72));
  outColor=vec4(mix(lit,mix(uSkyHorizon*.82,mix(vec3(.62,.7,.82),vec3(.07,.16,.34),uNightAmt),uBlizzard*.72),clamp(fA*(.84+uBlizzard*.14),0.,.94)),1.);
}`;

export const WATER_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec2 aMeta;
uniform mat4 uViewProj;uniform vec2 uSunlineDir;uniform float uSunlinePos,uTime;out vec3 vWP;out float vK,vDep,vIce;
void main(){
  vec3 p=aPos; float ice=aMeta.x<1.5?smoothstep(-10.,10.,dot(p.xz,uSunlineDir)-uSunlinePos):0.;
  float wv=sin(p.x*.14+uTime*1.45)*cos(p.z*.12-uTime*1.15)*(aMeta.x<.5?.15:.05)*smoothstep(0.,1.5,aMeta.y)*(1.-ice);
  p.y+=wv+ice*.14; vWP=p; vK=aMeta.x; vDep=aMeta.y; vIce=ice; gl_Position=uViewProj*vec4(p,1.);
}`;

export const WATER_FRAG = `#version 300 es
precision highp float;in vec3 vWP;in float vK,vDep,vIce;out vec4 outColor;
uniform vec3 uCamPos,uSunDir,uSunColor,uSkyHorizon;uniform vec2 uSunlineDir;uniform float uSunlinePos,uTime,uAuroraSurge,uNightAmt,uBlizzard;uniform vec4 uBeacons[5],uOutposts[4];
void main(){
  vec3 V=normalize(uCamPos-vWP);float cD=length(vWP-uCamPos),wF=1./(1.+cD*.012);
  float w1=cos(vWP.x*.22+vWP.z*.14+uTime*1.5),w2=sin(vWP.x*.16-vWP.z*.26-uTime*1.1),w3=sin(vWP.x*.52+vWP.z*.44+uTime*2.1)*wF;
  vec3 N=normalize(vec3((w1*.055+w3*.024)*wF*(1.-vIce*.82),1.,(w2*.055-w3*.024)*wF*(1.-vIce*.82)));
  float dF=clamp(mix(1.-vIce,1.-uNightAmt,.32),0.,1.),fr=pow(1.-max(dot(N,V),0.),3.6),sh=1.-smoothstep(0.,2.2,vDep);
  vec3 dp=vK>1.5?vec3(.07,.82,.76):vK>.5?mix(vec3(.025,.24,.35),vec3(.08,.44,.48),dF):mix(vec3(.008,.045,.16),vec3(.07,.24,.38),dF);
  vec3 R=reflect(-V,N),aR=mix(vec3(.04,.74,.62),vec3(.38,.22,.88),.5+.5*sin(vWP.x*.018+sin(vWP.z*.016)*1.8+uTime*.45))*(.24+.64*uAuroraSurge)*(1.-dF*.72);
  vec3 liq=mix(mix(dp,mix(vec3(.08,.44,.56),vec3(.24,.68,.64),dF),sh*.75),uSkyHorizon*.9+aR,clamp(.22+fr*.74,0.,.92));
  float fm=smoothstep(.65,.02,vDep)*.92+smoothstep(.62,.94,sin(vDep*5.2-uTime*2.8+sin(vWP.x*.18+vWP.z*.15)*2.))*smoothstep(2.1,.25,vDep)*.55;
  liq=mix(liq,mix(vec3(.55,.84,.96),vec3(1.15,.95,.76),dF),clamp(fm*(.45+.55*wF),0.,.92))+uSunColor*pow(max(dot(R,normalize(uSunDir)),0.),72.)*dF*(1.-uBlizzard*.8)*2.3;
  // Cracked translucent Arctic Sea-Ice sheet on the frozen Polar Night side (solid & driveable!)
  float c1=abs(sin(vWP.x*.16+sin(vWP.z*.11)*2.4)*cos(vWP.z*.18-cos(vWP.x*.13)*2.1));
  float c2=abs(sin((vWP.x+vWP.z)*.28+sin((vWP.x-vWP.z)*.19)*1.6));
  float crack=smoothstep(.16,.02,c1)*.85+smoothstep(.12,.015,c2)*.55;
  vec3 iceCol=mix(vec3(.16,.44,.72),vec3(.42,.74,.96),clamp(.35+fr*.6+sh*.35,0.,1.));
  iceCol=mix(iceCol,vec3(.88,.97,1.15),clamp(crack+sh*.45,0.,1.))+aR*.45;
  float meltEdge=exp(-pow((vIce-.5)*7.5,2.));
  vec3 col=mix(liq,iceCol,vIce)+vec3(1.35,.68,.18)*meltEdge*.75;
  // Mirror-like reflections of glowing Beacons & Outpost warm lights across water & polished ice
  for(int i=0;i<5;i++)if(uBeacons[i].w>1.)col+=vec3(2.2,1.3,.42)*pow(max(dot(R,normalize(uBeacons[i].xyz+vec3(0,36,0)-vWP)),0.),24.)/(1.+length(uBeacons[i].xz-vWP.xz)*.007)*uBeacons[i].w*.58;
  for(int i=0;i<4;i++){float d=length(uOutposts[i].xz-vWP.xz);if(d<110.)col+=vec3(1.9,1.05,.35)*pow(max(dot(R,normalize(uOutposts[i].xyz+vec3(0,12,0)-vWP)),0.),16.)/(1.+d*.04)*.75;}
  if(vK>1.5)col+=vec3(.16,.94,.86)*.55;
  outColor=vec4(mix(col,uSkyHorizon*.82,clamp((1.-exp(-pow(cD/mix(760.,210.,uBlizzard),1.72)))*.84,0.,.9)),clamp(.85+vIce*.14+sh*.1,.85,.99));
}`;

export const TRACK_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec3 aUvKind;uniform mat4 uViewProj;out vec2 vUv;out float vA;
void main(){vUv=aUvKind.xy;vA=aUvKind.z;gl_Position=uViewProj*vec4(aPos,1.);}`;

export const TRACK_FRAG = `#version 300 es
precision highp float;in vec2 vUv;in float vA;out vec4 outColor;
void main(){
  float k=vA>1.5?1.:0.,al=vA-k*2.,d=k>.5?length(vec2(vUv.x*1.12,vUv.y*.76)):max(abs(vUv.x),abs(vUv.y));
  if(d>1.)discard;
  float tr=k>.5?smoothstep(1.,.32,d):smoothstep(1.,.55,abs(vUv.x))*(.58+.42*sin(vUv.y*12.56)),ed=smoothstep(.65,.95,d)*smoothstep(1.,.86,d);
  outColor=vec4(mix(vec3(.04,.09,.22),vec3(.84,.9,.98),ed*.42),clamp(tr*al*.82,0.,.84));
}`;

export const FX_VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aPos;layout(location=1)in vec4 aCol;layout(location=2)in vec2 aUv;uniform mat4 uViewProj;out vec4 vC;out vec2 vU;
void main(){vC=aCol;vU=aUv;gl_Position=uViewProj*vec4(aPos,1.);}`;

export const FX_FRAG = `#version 300 es
precision highp float;in vec4 vC;in vec2 vU;out vec4 outColor;
void main(){float a=vC.a*smoothstep(1.,.08,length(vU));if(a<.004)discard;outColor=vec4(vC.rgb,a);}`;

export const POST_VERT = `#version 300 es
precision highp float;out vec2 vUv;
void main(){vec2 p[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));vUv=p[gl_VertexID]*.5+.5;gl_Position=vec4(p[gl_VertexID],0.,1.);}`;

export const BRIGHT_GODRAY_FRAG = `#version 300 es
precision highp float;in vec2 vUv;out vec4 outColor;uniform sampler2D uScene,uDepth;uniform vec2 uSunScreen;uniform float uSunRayStr;
void main(){
  vec3 c=texture(uScene,vUv).rgb,bl=c*smoothstep(1.18,2.6,dot(c,vec3(.2126,.7152,.0722))),ry=vec3(0.);
  if(uSunRayStr>.01){
    vec2 tc=vUv,st=(vUv-uSunScreen)*.0607;float dc=1.;
    for(int i=0;i<14;i++){tc-=st;if(tc.x>=0.&&tc.x<=1.&&tc.y>=0.&&tc.y<=1.)ry+=texture(uScene,tc).rgb*step(.9985,texture(uDepth,tc).r)*dc;dc*=.91;}
    ry*=uSunRayStr*.0714*smoothstep(1.35,.05,length(vUv-uSunScreen));
  }
  outColor=vec4(bl+ry,1.);
}`;

export const BLUR_FRAG = `#version 300 es
precision highp float;in vec2 vUv;out vec4 outColor;uniform sampler2D uTex;uniform vec2 uDir;
void main(){
  float w[5]=float[5](.227027,.194595,.121622,.054054,.016216);vec3 s=texture(uTex,vUv).rgb*w[0];
  for(int i=1;i<5;i++){vec2 o=uDir*float(i);s+=(texture(uTex,vUv+o).rgb+texture(uTex,vUv-o).rgb)*w[i];}
  outColor=vec4(s,1.);
}`;

export const COMPOSITE_FRAG = `#version 300 es
precision highp float;in vec2 vUv;out vec4 outColor;uniform sampler2D uScene,uBloom,uDepth;uniform vec2 uTexel;uniform float uBlizzard;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float linZ(float d){return 1980./(1650.6-(d*2.-1.)*1649.4);}
void main(){
  vec3 hd=texture(uScene,vUv).rgb,bl=texture(uBloom,vUv).rgb;float rD=texture(uDepth,vUv).r,ao=1.;
  if(rD<.998){
    float z0=linZ(rD),rd=clamp(22./max(z0,3.),1.5,9.5),oc=0.;
    vec2 of[8]=vec2[8](vec2(1,0),vec2(-1,0),vec2(0,1),vec2(0,-1),vec2(.7,.7),vec2(-.7,.7),vec2(.7,-.7),vec2(-.7,-.7));
    for(int i=0;i<8;i++){float dz=z0-linZ(texture(uDepth,vUv+of[i]*uTexel*rd).r);oc+=smoothstep(.08,1.8,dz)*smoothstep(9.,1.2,dz);}
    ao=1.-clamp(oc*.0775,0.,.52);
  }
  outColor=vec4(pow(aces((hd*ao+bl*.34)*.88*(1.-dot(vUv-.5,vUv-.5)*(.28+uBlizzard*.22))),vec3(.4545)),1.);
}`;