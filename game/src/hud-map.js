// 2D Canvas HUD, 3D Diegetic World Labels & Freeze-Thaw Biome Atlas for SUNLINE v5.
import { ICE_CROSSINGS, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, SUNLINE_DIR, TERMINATOR_CONFIG, WORLD_RADIUS } from './config.js';
import { clamp } from './random.js';
import { classifyBiome, isWaterFrozenAt, rawGroundHeight } from './terrain.js';
import { getActivePosition, getFreezeThawSummary, getTimeLabel, getWeatherLabel, setCustomWaypoint, setTargetLandmark, terminatorDistance, toggleRouteMode } from './world-state.js';

const { hypot, min, max, round, floor, sin, atan2, abs } = Math, TAU = 6.283;
const FU = "'Segoe UI',system-ui,sans-serif", FM = "'Consolas',monospace", BG = 'rgba(7,16,36,.84)', BD = 'rgba(255,194,102,.48)', G2 = 'rgba(255,198,102,.25)', W8 = 'rgba(225,238,255,.88)';
const NODES = new Map(ROUTE_NODES.map((n) => [n.id, n]));
const REGIONS = [['AMBER TIMBERLANDS',-310,-240],['EMERALD GORGE',-150,-35],['GLACIER SUMMIT',95,-295],['THERMAL CALDERA',120,295],['CAPE HAVEN',330,150]];
const rR=(c,x,y,w,h,r)=>{c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();};
const box=(c,x,y,w,h,r,fl,st,lw=1.5)=>{rR(c,x,y,w,h,r);if(fl){c.fillStyle=fl;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const dot=(c,x,y,r,fl,st,lw=1.5)=>{c.beginPath();c.arc(x,y,r,0,TAU);if(fl){c.fillStyle=fl;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const seg=(c,x1,y1,x2,y2,st,lw=2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=st;c.lineWidth=lw;c.stroke();};
const txt=(c,s,x,y,f,fl,al='left')=>{c.font=f;c.fillStyle=fl;c.textAlign=al;c.fillText(s,x,y);};
const fU=(w,s)=>`${w} ${s}px ${FU}`, fM=(w,s)=>`${w} ${s}px ${FM}`;
function proj(vp,x,y,z,W,H){
  if(!vp)return null;const cw=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];if(cw<=0.5)return null;
  const sx=((vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/cw*0.5+0.5)*W,sy=(1-((vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/cw*0.5+0.5))*H;
  return sx>44&&sx<W-44&&sy>76&&sy<H-142?{x:sx,y:sy}:null;
}

export class SunlineHud {
  constructor(canvas) { this.canvas=canvas; this.ctx=canvas.getContext('2d'); this.terrainMap=this.bakeRelief(320); this.fullMapRect=null; this.routeBtnRect=null; }

  bakeRelief(sz) {
    const off=document.createElement('canvas'); off.width=off.height=sz;
    const c=off.getContext('2d'),img=c.createImageData(sz,sz),d=img.data,hs=new Float32Array(sz*sz),cm=(WORLD_RADIUS*2)/sz;
    for(let y=0;y<sz;y++){const wz=((y/(sz-1))*2-1)*WORLD_RADIUS;for(let x=0;x<sz;x++)hs[y*sz+x]=rawGroundHeight(((x/(sz-1))*2-1)*WORLD_RADIUS,wz);}
    for(let y=0;y<sz;y++){
      const wz=((y/(sz-1))*2-1)*WORLD_RADIUS;
      for(let x=0;x<sz;x++){
        const wx=((x/(sz-1))*2-1)*WORLD_RADIUS,h=hs[y*sz+x],hR=hs[y*sz+min(sz-1,x+1)],hD=hs[min(sz-1,y+1)*sz+x];
        const sh=clamp(0.84+(h-hR)*0.062-(h-hD)*0.048,0.5,1.32),b=classifyBiome(wx,wz,h,hypot(hR-h,hD-h)/cm);
        let r,g,bl;
        if(b==='sea'){const bt=clamp((wx-340)/140,0,1);r=8+(1-bt)*14;g=30+(1-bt)*34;bl=68+(1-bt)*42;if(floor(bt*5)!==floor(clamp((wx+cm-340)/140,0,1)*5)){r+=16;g+=26;bl+=34;}}
        else if(b==='river')[r,g,bl]=[24,140,162];
        else if(b==='thermal-pool')[r,g,bl]=[34,204,192];
        else if(b==='alpine-meadow')[r,g,bl]=[104*sh,116*sh,58*sh];
        else if(b==='oasis-meadow')[r,g,bl]=[46*sh,124*sh,76*sh];
        else{const t=clamp(h/54,0,1);r=(34+t*102)*sh;g=(52+t*102)*sh;bl=(80+t*100)*sh;if(b==='road'){r=r*0.62+88;g=g*0.62+66;bl=bl*0.62+34;}}
        const bd=floor(h/6.5);
        if(h>SEA_LEVEL+0.5&&b!=='river'&&(bd!==floor(hR/6.5)||bd!==floor(hD/6.5))){r=r*0.66+62;g=g*0.66+90;bl=bl*0.66+116;}
        const i=(y*sz+x)*4;d[i]=clamp(round(r),0,255);d[i+1]=clamp(round(g),0,255);d[i+2]=clamp(round(bl),0,255);d[i+3]=255;
      }
    }
    c.putImageData(img,0,0);
    for(const [aId,bId] of ROUTE_EDGES){const a=NODES.get(aId),b=NODES.get(bId);seg(c,((a.x/WORLD_RADIUS)*0.5+0.5)*sz,((a.z/WORLD_RADIUS)*0.5+0.5)*sz,((b.x/WORLD_RADIUS)*0.5+0.5)*sz,((b.z/WORLD_RADIUS)*0.5+0.5)*sz,'rgba(232,196,126,.44)',1.8);}
    return off;
  }

  w2r(wx,wz,r){return{x:r.x+((wx/WORLD_RADIUS)*0.5+0.5)*r.w,y:r.y+((wz/WORLD_RADIUS)*0.5+0.5)*r.h};}

  drawLabels(c,w,W,H){
    if(!w.viewProj)return;const act=getActivePosition(w),pl=[];
    const pin=(wx,wy,wz,t1,t2,col)=>{
      const p=proj(w.viewProj,wx,wy,wz,W,H);if(!p)return;
      c.font=fM(800,10.5);const w1=c.measureText(t1).width;c.font=fU(600,9.5);const lw=max(w1,t2?c.measureText(t2).width:0)+18,lh=t2?30:19,bx=p.x-lw*0.5,by=p.y-lh-12;
      if((bx<316&&by<216)||(bx+lw>W-216&&by<228)||by<76||by+lh>H-140)return;
      for(const o of pl)if(bx<o.x+o.w+6&&bx+lw+6>o.x&&by<o.y+o.h+4&&by+lh+4>o.y)return;
      pl.push({x:bx,y:by,w:lw,h:lh});
      c.save();seg(c,p.x,p.y,p.x,by+lh,col,1.3);dot(c,p.x,p.y,2.8,col);box(c,bx,by,lw,lh,6,BG,col,1.2);txt(c,t1,p.x,by+13,fM(800,10.5),col,'center');
      if(t2)txt(c,t2,p.x,by+24.5,fU(600,9.5),'rgba(232,244,255,.9)','center');c.restore();
    };
    for(const op of w.outposts){const d=hypot(op.kx-act.x,op.kz-act.z);if(d<135)pin(op.kx,op.ky+3.4,op.kz,`KEEPER ${op.keeper} · ${op.role}`,op.spoken?'CONTRACT ACTIVE':`[F] TALK · ${round(d)}m`,'#ffd272');}
    for(const ic of ICE_CROSSINGS){const d=hypot(ic.x-act.x,ic.z-act.z);if(d<240){const fr=isWaterFrozenAt(ic.x,ic.z,w.sunlinePos);pin(ic.x,ic.y+2.8,ic.z,ic.name,fr?'SOLID ICE — DRIVEABLE':'THAWED — GLIDE UPDRAFT',fr?'#6ef0ff':'#ffae52');}}
    for(const r of w.relics)if(!r.collected){const d=hypot(r.x-act.x,r.z-act.z);if(d<185)pin(r.x,r.y+4.4,r.z,`◆ ${r.name.toUpperCase()}`,r.needsIce?(isWaterFrozenAt(r.x,r.z,w.sunlinePos)?'ICE OPEN · DRIVE OUT':'SHIFT [Q] TO FREEZE'):`${round(d)}m`,'#7ef5ff');}
  }

  drawTerm(c,w,r,arr){
    c.save();rR(c,r.x,r.y,r.w,r.h,r.r??8);c.clip();
    const cx=SUNLINE_DIR.x*w.sunlinePos,cz=SUNLINE_DIR.z*w.sunlinePos,tx=-SUNLINE_DIR.z,tz=SUNLINE_DIR.x,sp=WORLD_RADIUS*2.8;
    const p1=this.w2r(cx-tx*sp,cz-tz*sp,r),p2=this.w2r(cx+tx*sp,cz+tz*sp,r);
    const nvx=(SUNLINE_DIR.x/WORLD_RADIUS)*r.w,nvy=(SUNLINE_DIR.z/WORLD_RADIUS)*r.h,nl=hypot(nvx,nvy)||1,nx=nvx/nl,ny=nvy/nl,far=max(r.w,r.h)*1.8;
    const hf=(s,fl)=>{c.beginPath();c.moveTo(p1.x,p1.y);c.lineTo(p2.x,p2.y);c.lineTo(p2.x+nx*s*far,p2.y+ny*s*far);c.lineTo(p1.x+nx*s*far,p1.y+ny*s*far);c.closePath();c.fillStyle=fl;c.fill();};
    hf(-1,'rgba(255,162,54,.22)');hf(1,'rgba(6,19,54,.44)');
    seg(c,p1.x,p1.y,p2.x,p2.y,'rgba(255,114,36,.55)',arr?11:6);seg(c,p1.x,p1.y,p2.x,p2.y,'#ffd573',arr?2.8:2);
    if(arr){const mx=(p1.x+p2.x)*0.5,my=(p1.y+p2.y)*0.5,dl=hypot(p2.x-p1.x,p2.y-p1.y)||1,dx=(p2.x-p1.x)/dl,dy=(p2.y-p1.y)/dl;c.strokeStyle='#ffe596';c.lineWidth=2.2;for(const k of [-2,-1,1,2]){const ax=mx+dx*k*104,ay=my+dy*k*104;c.beginPath();c.moveTo(ax-nx*4-dx*7,ay-ny*4-dy*7);c.lineTo(ax-nx*16,ay-ny*16);c.lineTo(ax-nx*4+dx*7,ay-ny*4+dy*7);c.stroke();}}
    c.restore();
  }

  drawMarkers(c,w,r,full){
    const P=(wx,wz)=>this.w2r(wx,wz,r),sc=full?1.5:1;
    if(w.plannedRoute.length>=2){
      c.beginPath();w.plannedRoute.forEach((pt,i)=>{const p=P(pt.x,pt.z);i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);});
      if(full){c.strokeStyle=w.routeMode==='thermal'?'rgba(56,240,212,.48)':'rgba(255,194,68,.48)';c.lineWidth=8;c.stroke();}
      c.strokeStyle=w.routeMode==='thermal'?(full?'#9cffef':'rgba(66,245,212,.95)'):(full?'#fff0b2':'rgba(255,206,92,.92)');
      c.lineWidth=full?3:2.4;c.setLineDash(full?[10,6]:[5,3]);c.stroke();c.setLineDash([]);
    }
    if(full){for(const rl of w.relics)if(!rl.collected){const p=P(rl.x,rl.z);dot(c,p.x,p.y,4.5,'#7ef5ff','#071329',1.4);}for(const v of w.vents){const p=P(v.x,v.z);c.fillStyle='#38f0d4';c.beginPath();c.moveTo(p.x,p.y-5);c.lineTo(p.x+5,p.y);c.lineTo(p.x,p.y+5);c.lineTo(p.x-5,p.y);c.closePath();c.fill();}}
    for(const o of w.outposts){const p=P(o.x,o.z);c.fillStyle='#ff9842';if(full){c.strokeStyle='#071329';c.lineWidth=1.6;c.beginPath();c.moveTo(p.x,p.y-6);c.lineTo(p.x+6,p.y);c.lineTo(p.x+4,p.y+5);c.lineTo(p.x-4,p.y+5);c.lineTo(p.x-6,p.y);c.closePath();c.fill();c.stroke();}else c.fillRect(p.x-2.5,p.y-2.5,5,5);}
    for(const sh of w.wildlife.airships){const p=P(sh.x,sh.z);dot(c,p.x,p.y,full?5:3.2,'#ff5244',full?'#ffe599':null,1.4);}
    for(const lm of w.landmarks){
      const p=P(lm.x,lm.z),tgt=!w.customWaypoint&&w.activeTargetLandmark===lm.index;
      if(tgt)dot(c,p.x,p.y,full?16:8+sin(w.elapsed*5)*1.4,null,'#ffcf5c',full?2.4:1.5);
      dot(c,p.x,p.y,full?9.5:lm.lit?5:4.2,lm.lit?'#ffd366':tgt&&full?'#ff8b3d':'#2ec8ff','#071329',full?2.2:1.5);
      if(full){
        txt(c,lm.code,p.x,p.y+3.5,fM(800,10),'#071329','center');
        const lb=`${lm.name}${lm.lit?' [LIT]':''}`;c.font=fU(700,11);
        const lw=c.measureText(lb).width+14,lx=clamp(p.x-lw*0.5,r.x+8,r.x+r.w-lw-8),ly=p.y>r.y+r.h-46?p.y-30:p.y+13;
        box(c,lx,ly,lw,19,5,'rgba(7,16,36,.88)',lm.lit?'rgba(255,211,102,.65)':'rgba(104,216,255,.55)',1.1);txt(c,lb,lx+lw*0.5,ly+13.5,fU(700,11),lm.lit?'#ffe399':'#e6f6ff','center');
      }
    }
    const cp=P(w.crawler.x,w.crawler.z),cs=full?6:4,act=getActivePosition(w),ap=P(act.x,act.z);
    c.fillStyle='#ffb84d';c.strokeStyle='#071329';c.lineWidth=full?2:1.5;c.fillRect(cp.x-cs,cp.y-cs,cs*2,cs*2);c.strokeRect(cp.x-cs,cp.y-cs,cs*2,cs*2);
    c.save();c.translate(ap.x,ap.y);c.rotate(w.mode==='vehicle'?w.crawler.yaw:w.explorer.yaw);c.beginPath();c.moveTo(7.5*sc,0);c.lineTo(-4.5*sc,-4.5*sc);c.lineTo(-2.5*sc,0);c.lineTo(-4.5*sc,4.5*sc);c.closePath();c.fillStyle='#fff';c.strokeStyle='#071329';c.lineWidth=1.4*sc;c.fill();c.stroke();c.restore();
  }

  drawMinimap(c,w,W){
    const sz=176,x=W-sz-20,y=18,r={x,y,w:sz,h:sz,r:10};
    c.save();box(c,x-3,y-3,sz+6,sz+28,14,BG,'rgba(255,194,102,.52)');
    c.save();rR(c,x,y,sz,sz,10);c.clip();c.drawImage(this.terrainMap,x,y,sz,sz);c.restore();
    this.drawTerm(c,w,r,false);this.drawMarkers(c,w,r,false);
    txt(c,'SUNLINE ATLAS',x+6,y+sz+16,fM(700,11),'#ffe2a6');txt(c,'[M] MAP',x+sz-6,y+sz+16,fM(700,11),'#7de6ff','right');c.restore();
  }

  drawMission(c,w){
    const x=20,y=18,W=286,H=190,act=getActivePosition(w);
    c.save();box(c,x,y,W,H,12,'rgba(7,16,36,.82)',BD);
    txt(c,'SUNLINE EXPEDITION',x+14,y+23,fU(800,13),'#ffbe55');txt(c,`${w.beaconsLit} / 5 LIT`,x+W-14,y+23,fM(800,13),'#fff3d6','right');
    c.fillStyle=G2;c.fillRect(x+14,y+32,W-28,1);
    w.landmarks.forEach((lm,i)=>{
      const ry=y+52+i*21,tgt=!w.customWaypoint&&w.activeTargetLandmark===i&&!lm.lit;
      dot(c,x+21,ry-4,4.2,lm.lit?'#ffd366':tgt?'#ff8b3d':'rgba(116,178,224,.35)',tgt?'#ffe7a6':null,1.3);
      txt(c,`${lm.code}  ${lm.name}`,x+32,ry,fU(tgt?700:600,tgt?12:11.5),lm.lit?'rgba(255,226,162,.72)':tgt?'#fff':'rgba(202,222,246,.72)');
      txt(c,lm.lit?'LIT':`${round(hypot(lm.beaconX-act.x,lm.beaconZ-act.z))}m`,x+W-14,ry,fM(700,11),lm.lit?'#ffd366':tgt?'#7ce8ff':'rgba(156,186,220,.65)','right');
    });
    txt(c,`KEEPERS ${w.questsDone}/4 · RELICS ${w.relicsFound}/4 · CAIRNS ${w.cairnsSynced}/5`,x+14,y+H-32,fM(700,9.8),'rgba(156,206,242,.82)');
    const tl=w.landmarks[w.activeTargetLandmark],dir=w.phase==='victory'?'ALL 5 SOLAR BEACONS RESTORED':tl.climbRequired&&!tl.lit?`PARK & CLIMB ${tl.name} ON FOOT`:`[Q/Z] SHIFT SUNLINE · FREEZE TO DRIVE`;
    box(c,x+10,y+H-24,W-20,18,5,'rgba(255,190,88,.14)');txt(c,dir,x+W*0.5,y+H-11.5,fM(700,10.2),'#ffe099','center');c.restore();
  }

  drawCompass(c,w,W){
    const bw=460,bh=46,x=(W-bw)*0.5,y=18,act=getActivePosition(w),cy=w.camera.yaw,tgt=w.customWaypoint??w.landmarks[w.activeTargetLandmark],ft=getFreezeThawSummary(w);
    const tx=tgt.beaconX??tgt.x,tz=tgt.beaconZ??tgt.z,tAng=atan2(tz-act.z,tx-act.x),tDist=round(hypot(tx-act.x,tz-act.z));
    c.save();box(c,x,y,bw,bh,10,'rgba(7,16,36,.8)','rgba(255,194,102,.44)',1.4);
    c.save();c.beginPath();c.rect(x+12,y+2,bw-24,24);c.clip();
    for(const [lb,a] of [['E',0],['SE',0.785],['S',1.571],['SW',2.356],['W',3.142],['NW',-2.356],['N',-1.571],['NE',-0.785]]){
      let d=a-cy;while(d>3.1416)d-=TAU;while(d<-3.1416)d+=TAU;
      const sx=x+bw*0.5+d*125;if(sx>=x+10&&sx<=x+bw-10)txt(c,lb,sx,y+18,fM(700,lb.length===1?12:10),lb.length===1?'#ffe4aa':'rgba(184,210,242,.65)','center');
    }
    let td=tAng-cy;while(td>3.1416)td-=TAU;while(td<-3.1416)td+=TAU;
    const ts=clamp(x+bw*0.5+td*125,x+20,x+bw-20);
    c.fillStyle='#ffbe44';c.beginPath();c.moveTo(ts,y+6);c.lineTo(ts+5.5,y+12);c.lineTo(ts,y+18);c.lineTo(ts-5.5,y+12);c.closePath();c.fill();c.restore();
    txt(c,`${getTimeLabel(w.env.timeVal)} · ${getWeatherLabel(w.env.weatherVal)}`,x+14,y+37,fM(700,10.5),terminatorDistance(act.x,act.z,w.sunlinePos)<=0?'#ffc456':'#69e2ff');
    txt(c,`ICE ROADS ${ft.frozenCrossings}/${ft.totalCrossings} · UPDRAFTS ${ft.activeUpdrafts}/${ft.totalUpdrafts}`,x+bw*0.52,y+37,fM(700,10.2),'#8ef6ff','center');
    txt(c,`${tDist}m`,x+bw-14,y+37,fM(700,10.5),'#fff2d2','right');c.restore();
  }

  drawVitals(c,w,W,H){
    const bw=686,bh=68,x=(W-bw)*0.5,y=H-bh-16,isV=w.mode==='vehicle',isG=w.mode==='glider',gx=x+266,gw=248,tx=x+532,act=getActivePosition(w);
    c.save();box(c,x,y,bw,bh,12,BG,BD);
    box(c,x+12,y+11,238,46,8,isV?'rgba(255,174,66,.2)':isG?'rgba(255,208,76,.24)':'rgba(92,225,230,.2)',isV?'#ffb84d':isG?'#ffd866':'#65e4ff',1.6);
    txt(c,isV?'[E] VEHICLE: CRAWLER':isG?'[G] SOLAR GLIDER: FLIGHT':'[E] ON FOOT: EXPLORER',x+22,y+30,fM(800,12),isG?'#ffe68a':isV?'#ffd478':'#8ef0ff');
    txt(c,isV?'Q/Z Shift Sunline · E Foot · G Glide':isG?'A/D Bank · Z Thaw Updraft · G Land':'F Talk/Ignite · Q/Z Sunline · G Glide',x+22,y+48,fU(600,10.2),W8);
    txt(c,'THERMAL CORE',gx,y+23,fM(700,11),'#ffcb74');txt(c,`${round(w.thermal)}%`,gx+gw,y+23,fM(700,11),w.thermal<28?'#ff6952':'#fff0cf','right');
    box(c,gx,y+27,gw,9,4,'rgba(255,255,255,.12)');
    const tg=c.createLinearGradient(gx,0,gx+gw,0);tg.addColorStop(0,'#ff5f3d');tg.addColorStop(1,'#ffd066');
    box(c,gx,y+27,max(4,gw*clamp(w.thermal/100,0,1)),9,4,tg);
    txt(c,'SOLAR CHARGE',gx,y+50,fM(700,11),'#7ce7ff');txt(c,`${round(w.solar)}%`,gx+gw,y+50,fM(700,11),'#dff9ff','right');
    box(c,gx,y+54,gw,7,3.5,'rgba(255,255,255,.12)');box(c,gx,y+54,max(4,gw*clamp(w.solar/100,0,1)),7,3.5,'#5ee6ff');
    const dm='rgba(182,208,240,.72)';
    txt(c,'SPEED',tx,y+22,fM(700,10),dm);txt(c,'ALT',tx+74,y+22,fM(700,10),dm);
    txt(c,`${round(abs(isV?w.crawler.speed:w.explorer.speed)*3.2)}`,tx,y+44,fM(800,18),'#fff5db');txt(c,`${round(act.y)}m`,tx+74,y+44,fM(800,18),'#fff5db');
    txt(c,'KM/H',tx,y+58,fM(600,10),dm);txt(c,`RELICS ${w.relicsFound}/4`,tx+54,y+58,fM(600,10),'#8ef6ff');c.restore();
  }

  drawPrompts(c,w,W,H){
    if(w.dialogue&&!w.mapOpen){
      const dw=480,dh=46,dx=(W-dw)*0.5,dy=H-140;c.save();box(c,dx,dy,dw,dh,10,'rgba(8,20,44,.9)','#ffd068',1.6);
      txt(c,`${w.dialogue.speaker} · ${w.dialogue.role}`,dx+14,dy+17,fM(800,10.5),'#ffd272');txt(c,`"${w.dialogue.text}"`,dx+14,dy+35,fU(600,12),'#eef6ff');c.restore();
    } else if(w.interactHint&&w.phase==='playing'&&!w.mapOpen){
      const pw=360,ph=38,px=(W-pw)*0.5,py=H-130,ign=w.landmarks.find((lm)=>lm.igniting&&!lm.lit);
      c.save();box(c,px,py,pw,ph,9,'rgba(10,22,46,.88)','#ffca64',1.8);
      if(ign)box(c,px+3,py+3,(pw-6)*ign.igniteProgress,ph-6,6,'rgba(255,184,64,.34)');
      txt(c,w.interactHint,W*0.5,py+23.5,fM(800,13),'#ffebb8','center');c.restore();
    }
    if(w.toastTimer>0&&w.toastText&&!w.mapOpen){
      c.save();c.globalAlpha=clamp(w.toastTimer*2,0,1);c.font=fM(700,12);
      const tw=min(560,c.measureText(w.toastText).width+32);box(c,(W-tw)*0.5,72,tw,28,7,'rgba(10,22,46,.86)','rgba(255,200,102,.55)',1.2);
      txt(c,w.toastText,W*0.5,90,fM(700,12),'#ffe5a3','center');c.restore();
    }
  }

  drawFullMap(c,w,W,H){
    const pW=min(1040,W-72),pH=min(600,H-64),px=(W-pW)*0.5,py=(H-pH)*0.5,mSz=pH-72,mR={x:px+22,y:py+50,w:mSz,h:mSz,r:10},P=(wx,wz)=>this.w2r(wx,wz,mR),ft=getFreezeThawSummary(w);
    this.fullMapRect=mR; c.save(); c.fillStyle='rgba(5,12,28,.52)'; c.fillRect(0,0,W,H);
    box(c,px,py,pW,pH,16,'rgba(8,18,40,.94)','rgba(255,198,102,.65)',2);
    txt(c,'SUNLINE  ·  FREEZE-THAW BIOME ATLAS & ROUTE PLANNER',px+24,py+32,fU(800,16),'#ffca64');
    txt(c,'[M] CLOSE  ·  [Q/Z] SHIFT SUNLINE  ·  [TAB] ROUTE MODE',px+pW-24,py+31,fM(700,11.2),'#7ce7ff','right');
    c.save();rR(c,mR.x,mR.y,mR.w,mR.h,10);c.clip();c.drawImage(this.terrainMap,mR.x,mR.y,mR.w,mR.h);
    for(let i=1;i<6;i++){const gx=mR.x+(mR.w/6)*i,gy=mR.y+(mR.h/6)*i;seg(c,gx,mR.y,gx,mR.y+mR.h,'rgba(170,212,255,.14)',1);seg(c,mR.x,gy,mR.x+mR.w,gy,'rgba(170,212,255,.14)',1);}
    c.restore();this.drawTerm(c,w,mR,true);
    c.save();rR(c,mR.x,mR.y,mR.w,mR.h,10);c.clip();
    for(const [nm,rx,rz] of REGIONS){const rp=P(rx,rz);txt(c,nm,rp.x,rp.y,fM(800,9.5),'rgba(255,244,218,.46)','center');}
    const tag=(t,tx,ty,rt,fg,bd)=>{c.font=fM(800,10);const tw=c.measureText(t).width+14,bx=rt?tx-tw:tx;box(c,bx,ty-14,tw,19,5,BG,bd,1);txt(c,t,bx+7,ty-1,fM(800,10),fg);};
    tag('DAYLIGHT · THAWED UPDRAFTS',mR.x+12,mR.y+24,false,'#ffd984','rgba(255,196,92,.55)');
    tag('POLAR NIGHT · FROZEN SEA-ICE ROADS',mR.x+mR.w-12,mR.y+24,true,'#7ce8ff','rgba(92,224,255,.45)');
    tag('POLAR SEA & HARBOR',mR.x+mR.w-12,mR.y+mR.h-10,true,'#8ad8ff','rgba(92,194,255,.35)');
    const sbX=mR.x+14,sbY=mR.y+mR.h-18,sbW=mR.w*0.25;
    c.strokeStyle='#ffe5a3';c.lineWidth=2;c.beginPath();c.moveTo(sbX,sbY-4);c.lineTo(sbX,sbY);c.lineTo(sbX+sbW,sbY);c.lineTo(sbX+sbW,sbY-4);c.stroke();
    txt(c,'250 m',sbX+sbW*0.5,sbY-6,fM(700,9.5),'#ffe5a3','center');
    for(const [aId,bId] of ROUTE_EDGES){const a=P(NODES.get(aId).x,NODES.get(aId).z),b=P(NODES.get(bId).x,NODES.get(bId).z);seg(c,a.x,a.y,b.x,b.y,'rgba(255,214,142,.36)',2.2);}
    for(let i=0;i<w.landmarks.length-1;i++)if(w.landmarks[i].lit&&w.landmarks[i+1].lit){const a=P(w.landmarks[i].x,w.landmarks[i].z),b=P(w.landmarks[i+1].x,w.landmarks[i+1].z);seg(c,a.x,a.y,b.x,b.y,'rgba(255,208,86,.8)',3.8);}
    this.drawMarkers(c,w,mR,true);c.restore();box(c,mR.x,mR.y,mR.w,mR.h,10,null,'rgba(255,200,104,.55)',1.6);

    const sx=mR.x+mR.w+22,sw=px+pW-sx-22,sy=mR.y,isTh=w.routeMode==='thermal';
    txt(c,'FREEZE-THAW TIDE & EXPEDITION JOURNAL',sx,sy+18,fM(800,12.5),'#ffd173');
    const tp=clamp((w.sunlinePos-TERMINATOR_CONFIG.minPos)/(TERMINATOR_CONFIG.maxPos-TERMINATOR_CONFIG.minPos),0.05,0.95);
    const bg=c.createLinearGradient(sx,0,sx+sw,0);bg.addColorStop(0,'#ffae42');bg.addColorStop(tp,'#ff7834');bg.addColorStop(1,'#102b60');
    box(c,sx,sy+27,sw,13,6,bg,'rgba(255,224,152,.55)',1.2);
    this.routeBtnRect={x:sx,y:sy+48,w:sw,h:25};
    box(c,sx,sy+48,sw,25,6,isTh?'rgba(56,240,212,.18)':'rgba(255,184,72,.16)',isTh?'#46f0d4':'#ffbe55',1.2);
    txt(c,isTh?'[TAB] STRATEGY: THERMAL OASIS DETOUR':'[TAB] STRATEGY: DIRECT RIDGE SPRINT',sx+sw*0.5,sy+64.5,fM(800,10.6),isTh?'#9affef':'#ffe296','center');
    txt(c,`ICE ROADS: ${ft.frozenCrossings}/${ft.totalCrossings} FROZEN  ·  THERMAL UPDRAFTS: ${ft.activeUpdrafts}/${ft.totalUpdrafts}`,sx,sy+92,fM(700,10.6),'#8ef6ff');
    txt(c,`CLIMATE: ${getTimeLabel(w.env.timeVal)} · ${getWeatherLabel(w.env.weatherVal)}  ·  KEEPERS ${w.questsDone}/4 · RELICS ${w.relicsFound}/4`,sx,sy+111,fM(600,10.6),W8);
    c.fillStyle=G2;c.fillRect(sx,sy+124,sw,1);txt(c,'SOLAR BEACON LANDMARKS',sx,sy+148,fM(800,13),'#ffd173');
    w.landmarks.forEach((lm,i)=>{
      const cy=sy+160+i*50,tgt=!w.customWaypoint&&w.activeTargetLandmark===i;
      box(c,sx,cy,sw,43,8,lm.lit?'rgba(255,204,88,.16)':tgt?'rgba(255,138,60,.22)':'rgba(255,255,255,.05)',lm.lit?'rgba(255,212,102,.65)':tgt?'#ffb44d':'rgba(130,186,238,.24)',1.2);
      txt(c,`${lm.code}  ${lm.name}`,sx+12,cy+18,fU(700,12),lm.lit?'#ffe296':'#fff');
      txt(c,`${lm.subtitle}${lm.climbRequired?' · Climb / Glider':''}`,sx+12,cy+34,fU(600,10.5),'rgba(196,218,245,.78)');
      txt(c,lm.lit?'IGNITED':tgt?'ROUTED':'UNLIT',sx+sw-12,cy+25,fM(800,11),lm.lit?'#ffd366':tgt?'#7ce8ff':'rgba(160,192,228,.75)','right');
    });
    const ly=sy+mSz-58;c.fillStyle=G2;c.fillRect(sx,ly-10,sw,1);
    [['#ffd366','Lit Solar Beacon'],['#2ec8ff','Unlit Beacon'],['#ff9842','Keeper Outpost'],['#7ef5ff','Ice-Sea Relic'],['#38f0d4','Thermal Updraft'],['#ff5244','Solar Airship']].forEach(([col,lb],i)=>{
      const lx=sx+(i%2)*(sw*0.52),iy=ly+10+floor(i/2)*19;dot(c,lx+5,iy-4,4,col);txt(c,lb,lx+15,iy,fU(600,11),W8);
    });
    c.restore();
  }

  handleMapClick(w,cx,cy){
    if(!w.mapOpen||!this.fullMapRect)return false;
    const b=this.canvas.getBoundingClientRect(),x=((cx-b.left)/b.width)*this.canvas.width,y=((cy-b.top)/b.height)*this.canvas.height,rb=this.routeBtnRect;
    if(rb&&x>=rb.x&&x<=rb.x+rb.w&&y>=rb.y&&y<=rb.y+rb.h){toggleRouteMode(w);return true;}
    const r=this.fullMapRect;if(x<r.x||x>r.x+r.w||y<r.y||y>r.y+r.h)return false;
    const wx=(((x-r.x)/r.w)*2-1)*WORLD_RADIUS,wz=(((y-r.y)/r.h)*2-1)*WORLD_RADIUS;
    for(const lm of w.landmarks)if(hypot(lm.x-wx,lm.z-wz)<42){setTargetLandmark(w,lm.index);return true;}
    setCustomWaypoint(w,wx,wz);return true;
  }

  render(w){
    const c=this.ctx,W=this.canvas.width,H=this.canvas.height;c.clearRect(0,0,W,H);
    if(w.phase==='title')return;
    if(w.thermal<35&&w.phase==='playing'){const g=c.createRadialGradient(W*0.5,H*0.5,H*0.35,W*0.5,H*0.5,W*0.68);g.addColorStop(0,'rgba(60,190,255,0)');g.addColorStop(1,`rgba(74,196,255,${(clamp((35-w.thermal)/35,0,1)*0.45).toFixed(3)})`);c.fillStyle=g;c.fillRect(0,0,W,H);}
    if(w.beaconFlash>0.01){c.fillStyle=`rgba(255,210,110,${(w.beaconFlash*0.24).toFixed(3)})`;c.fillRect(0,0,W,H);}
    if(w.mapOpen){this.drawFullMap(c,w,W,H);return;}
    this.drawLabels(c,w,W,H);this.drawMission(c,w);if(w.phase!=='victory')this.drawCompass(c,w,W);
    this.drawMinimap(c,w,W);this.drawVitals(c,w,W,H);this.drawPrompts(c,w,W,H);
  }
}