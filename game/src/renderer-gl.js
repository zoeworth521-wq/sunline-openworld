// WebGL2 HDR Renderer for SUNLINE v5: 2048px PCF Shadows, PBR, Freeze-Thaw Ice/Water, Keepers, Relics, Snow Tracks, God Rays, Bloom & SSAO.
import { SEA_LEVEL, SUNLINE_DIR } from './config.js';
import {
  buildAirshipMesh, buildArmillaryMesh, buildBeaconRotorMesh, buildBirchTreeMesh, buildBirdMesh,
  buildCabinMesh, buildCaribouMesh, buildCrawlerDishMesh, buildCrawlerMesh, buildExplorerMesh,
  buildGliderMesh, buildKeeperMesh, buildLandmarksAndPropsMesh, buildLanternPostMesh, buildPineTreeMesh,
  buildRelicMesh, buildRockMesh, buildSchoonerMesh, buildTerrainMesh, buildTurbineBladesMesh, buildTurbineMesh,
  buildWaterMesh, buildWorldInstances,
} from './geometry-builder.js';
import { clamp, lerp, mulberry32 } from './random.js';
import {
  BLUR_FRAG, BRIGHT_GODRAY_FRAG, COMPOSITE_FRAG, FX_FRAG, FX_VERT, INST_VERT, POST_VERT,
  SHADOW_FRAG, SHADOW_INST_VERT, SHADOW_VERT, SKY_FRAG, SKY_VERT, TRACK_FRAG, TRACK_VERT,
  WATER_FRAG, WATER_VERT, WORLD_FRAG, WORLD_VERT,
} from './shaders.js';
import { sampleRouteRibbon, surfaceHeight, surfaceNormal } from './terrain.js';
import { createProceduralPbrTextures } from './textures.js';
import { daylightFactorAt, getActivePosition } from './world-state.js';

const { cos, sin, hypot, abs, max, atan2, round, sqrt } = Math, TAU = 6.2831853, TAN_H = Math.tan(0.48869);
const F32 = (a) => new Float32Array(a), mId = () => F32([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mMul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) { const i = c * 4, b0 = b[i], b1 = b[i+1], b2 = b[i+2], b3 = b[i+3]; for (let r = 0; r < 4; r++) o[i+r] = a[r]*b0 + a[4+r]*b1 + a[8+r]*b2 + a[12+r]*b3; }
  return o;
}
const mPersp = (a) => { const t = 1 / TAN_H, nf = -1 / 1649.4; return F32([t/a,0,0,0,0,t,0,0,0,0,1650.6*nf,-1,0,0,1980*nf,0]); };
const mOrtho = (l, r, b, t, n, f) => F32([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]);
function mLook(ex, ey, ez, tx, ty, tz) {
  let zx = ex-tx, zy = ey-ty, zz = ez-tz, iv = 1/(hypot(zx,zy,zz)||1); zx*=iv; zy*=iv; zz*=iv;
  let xx = zz, xz = -zx; iv = 1/(hypot(xx,xz)||1); xx*=iv; xz*=iv;
  const yx = zy*xz, yy = zz*xx - zx*xz, yz = -zy*xx;
  return F32([xx,yx,zx,0,0,yy,zy,0,xz,yz,zz,0,-(xx*ex+xz*ez),-(yx*ex+yy*ey+yz*ez),-(zx*ex+zy*ey+zz*ez),1]);
}
export function buildRigidMatrix(x, y, z, yaw, pitch = 0, roll = 0, s = 1) {
  const cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll), ux = -cy*sp, uy = cp, uz = -sy*sp, rx = -sy, rz = cy;
  return F32([cy*cp*s,sp*s,sy*cp*s,0,(ux*cr+rx*sr)*s,uy*cr*s,(uz*cr+rz*sr)*s,0,(rx*cr-ux*sr)*s,-uy*sr*s,(rz*cr-uz*sr)*s,0,x,y,z,1]);
}
const nMat = (m) => F32([m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10]]);
function mkTex(gl, iF, w, h, fm, tp, fl) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, iF, w, h, 0, fm, tp, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fl); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fl);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
}
function prog(gl, vs, fs) {
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
}
const locs = (gl, p, s) => Object.fromEntries(s.split(' ').map((n) => [n, gl.getUniformLocation(p, n)]));
const bAt = (gl, a, st) => a.forEach(([i,n,o,d]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o); if (d) gl.vertexAttribDivisor(i, d); });
const mkV = (gl, d, a, st) => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (d) gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); bAt(gl, a, st); gl.bindVertexArray(null); return { vao: v, vbo: b, count: d ? d.length / (st / 4) : 0 }; };
const upM = (gl, d) => mkV(gl, d, [[0,3,0],[1,3,12],[2,3,24],[3,4,36]], 52);
function upI(gl, m, ins) { const r = upM(gl, m); gl.bindVertexArray(r.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, ins, gl.STATIC_DRAW); bAt(gl, [[4,4,0,1],[5,4,16,1]], 32); gl.bindVertexArray(null); return { vao: r.vao, vCount: r.count, iCount: ins.length / 8 }; }
const m3 = (a, b, t) => [lerp(a[0],b[0],t), lerp(a[1],b[1],t), lerp(a[2],b[2],t)];
function evalAtm(w) {
  const td = clamp(w.env.timeVal,0,1), wx = clamp(w.env.weatherVal,0,1), k1 = clamp(td*2,0,1), k2 = clamp((td-0.5)*2,0,1);
  const el = td < 0.5 ? lerp(0.76,0.22,k1) : lerp(0.22,0.14,k2), sH = sqrt(max(0.02,1-el*el)), ov = clamp(wx*0.92,0,0.92), blz = clamp((wx-0.45)/0.55,0,1), nA = clamp(k2*0.95+(td<0.5?0:0.05),0,1), ovC = m3([0.46,0.54,0.64],[0.05,0.11,0.24],nA);
  return {
    sunDir: [-SUNLINE_DIR.x*sH, el, -SUNLINE_DIR.z*sH],
    sunCol: td < 0.5 ? m3([1.45,1.38,1.24],[1.95,0.88,0.26],k1) : m3([1.95,0.88,0.26],[0.22,0.28,0.52],k2),
    skyZenith: m3(td < 0.5 ? m3([0.14,0.36,0.78],[0.06,0.12,0.34],k1) : m3([0.06,0.12,0.34],[0.006,0.018,0.075],k2), ovC, ov*0.52),
    skyHorizon: m3(td < 0.5 ? m3([0.66,0.8,0.96],[1.18,0.54,0.22],k1) : m3([1.18,0.54,0.22],[0.032,0.105,0.27],k2), ovC, ov*0.48),
    nightAmt: nA, overcast: ov, blizzard: blz,
  };
}

const WU = 'uViewProj uLightViewProj uModel uNormalMat uShadowMap uSnowA uSnowN uRockA uRockN uMasA uMasN uTimA uTimN uCamPos uSunDir uSunColor uSkyZenith uSkyHorizon uSunlineDir uSunlinePos uTime uAuroraSurge uHeadPos uHeadDir uHeadOn uNightAmt uOvercast uBlizzard uPlayerLight uBeacons[0] uOutposts[0] uVents[0]';
const TXK = ['uShadowMap','uSnowA','uSnowN','uRockA','uRockN','uMasA','uMasN','uTimA','uTimN'];
const SCH = [[374,-56,0.42],[382,34,-0.58]];

export class SunlineRenderer {
  constructor(canvas) {
    this.canvas = canvas; const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable'); this.gl = gl; this.hasFloat = Boolean(gl.getExtension('EXT_color_buffer_float'));
    this.sTex = mkTex(gl, gl.DEPTH_COMPONENT24, 2048, 2048, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    this.sFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.pbrTex = createProceduralPbrTextures(gl); const P = (v,f) => prog(gl,v,f), M = (d) => upM(gl,d);
    this.skyP = P(SKY_VERT,SKY_FRAG); this.shadP = P(SHADOW_VERT,SHADOW_FRAG); this.shadInstP = P(SHADOW_INST_VERT,SHADOW_FRAG);
    this.worldP = P(WORLD_VERT,WORLD_FRAG); this.instP = P(INST_VERT,WORLD_FRAG); this.waterP = P(WATER_VERT,WATER_FRAG);
    this.trackP = P(TRACK_VERT,TRACK_FRAG); this.fxP = P(FX_VERT,FX_FRAG);
    this.brightP = P(POST_VERT,BRIGHT_GODRAY_FRAG); this.blurP = P(POST_VERT,BLUR_FRAG); this.compP = P(POST_VERT,COMPOSITE_FRAG);
    this.emptyVao = gl.createVertexArray();
    this.ms = {
      ter: M(buildTerrainMesh()), lm: M(buildLandmarksAndPropsMesh()), car: M(buildCrawlerMesh()), dish: M(buildCrawlerDishMesh()),
      exp: M(buildExplorerMesh()), gld: M(buildGliderMesh()), rot: M(buildBeaconRotorMesh()), arm: M(buildArmillaryMesh()),
      air: M(buildAirshipMesh()), sch: M(buildSchoonerMesh()), bld: M(buildTurbineBladesMesh()), brd: M(buildBirdMesh()),
      crb: M(buildCaribouMesh()), kpr: M(buildKeeperMesh()), rel: M(buildRelicMesh()),
    };
    const ins = buildWorldInstances();
    this.instGroups = [upI(gl,buildPineTreeMesh(),ins.pines),upI(gl,buildBirchTreeMesh(),ins.birches),upI(gl,buildCabinMesh(),ins.cabins),upI(gl,buildRockMesh(),ins.rocks),upI(gl,buildLanternPostMesh(),ins.lanterns),upI(gl,buildTurbineMesh(),ins.turbines)];
    this.turbineData = ins.turbines; this.chimneys = ins.chimneys;
    this.water = mkV(gl, buildWaterMesh(), [[0,3,0],[1,2,12]], 20);
    this.trV = mkV(gl, null, [[0,3,0],[1,3,12]], 24); this.fxV = mkV(gl, null, [[0,3,0],[1,4,12],[2,2,28]], 36);

    this.uSky = locs(gl,this.skyP,'uCamR uCamU uCamF uSunDir uSkyZenith uSkyHorizon uSunColor uSunlineDir uTime uAuroraSurge uNightAmt uOvercast uBlizzard');
    this.uShad = locs(gl,this.shadP,'uLightViewProj uModel'); this.uShadI = locs(gl,this.shadInstP,'uLightViewProj');
    this.uWorld = locs(gl,this.worldP,WU); this.uInst = locs(gl,this.instP,WU);
    this.uWater = locs(gl,this.waterP,'uViewProj uCamPos uSunDir uSunColor uSkyHorizon uSunlineDir uSunlinePos uTime uAuroraSurge uNightAmt uBlizzard uBeacons[0] uOutposts[0]');
    this.uTrack = locs(gl,this.trackP,'uViewProj'); this.uFx = locs(gl,this.fxP,'uViewProj');
    this.uBright = locs(gl,this.brightP,'uScene uDepth uSunScreen uSunRayStr'); this.uBlur = locs(gl,this.blurP,'uTex uDir');
    this.uComp = locs(gl,this.compP,'uScene uBloom uDepth uTexel uBlizzard');

    const rand = mulberry32(99173);
    this.snowSeeds = Array.from({length:320}, () => [(rand()-0.5)*115,rand()*34,(rand()-0.5)*115,2.2+rand()*4.2,0.12+rand()*0.18]);
    this.fx = []; this.tracks = []; this.id = mId(); this.idN = F32([1,0,0,0,1,0,0,0,1]); this.fboW = this.fboH = 0; this.sceneFbo = null;
  }

  ensurePost(w, h) {
    if (this.fboW === w && this.fboH === h && this.sceneFbo) return;
    const gl = this.gl, iF = this.hasFloat ? gl.RGBA16F : gl.RGBA8, tp = this.hasFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    this.fboW = w; this.fboH = h; this.bw = max(2,w>>1); this.bh = max(2,h>>1);
    const fb = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; };
    this.sceneCol = mkTex(gl,iF,w,h,gl.RGBA,tp,gl.LINEAR); this.sceneDep = mkTex(gl,gl.DEPTH_COMPONENT24,w,h,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.NEAREST);
    this.sceneFbo = fb(this.sceneCol,this.sceneDep);
    this.bloomA = mkTex(gl,iF,this.bw,this.bh,gl.RGBA,tp,gl.LINEAR); this.bloomB = mkTex(gl,iF,this.bw,this.bh,gl.RGBA,tp,gl.LINEAR);
    this.fboA = fb(this.bloomA); this.fboB = fb(this.bloomB); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  buildTrails(w) {
    this.tracks.length = 0; const tr = w.trails; if (!tr || !tr.length) return;
    for (let i = 0; i < tr.length; i++) {
      const m = tr[i], n = surfaceNormal(m.x,m.z,w.sunlinePos), fx = cos(m.yaw), fz = sin(m.yaw), rx = -fz, rz = fx;
      const hw = m.kind?0.34:0.5, hl = m.kind?0.52:1.08, cd = m.kind*2 + clamp(1-(w.elapsed-m.born)/90,0.25,0.96)*0.95;
      const pt = (lx,lz) => { const px = m.x+fx*lx+rx*lz, pz = m.z+fz*lx+rz*lz; return [px+n.x*0.24, surfaceHeight(px,pz,w.sunlinePos)+0.24, pz+n.z*0.24]; };
      const p0 = pt(-hl,-hw), p1 = pt(-hl,hw), p2 = pt(hl,hw), p3 = pt(hl,-hw);
      this.tracks.push(...p0,-1,-1,cd,...p1,1,-1,cd,...p2,1,1,cd,...p0,-1,-1,cd,...p2,1,1,cd,...p3,-1,1,cd);
    }
  }

  fxQ(a,b,c,d,r,g,bc,aA,aB=aA,uA=[0,0],uB=[0,0],uC=[0,0],uD=[0,0]) { this.fx.push(...a,r,g,bc,aA,...uA,...b,r,g,bc,aA,...uB,...c,r,g,bc,aB,...uC,...a,r,g,bc,aA,...uA,...c,r,g,bc,aB,...uC,...d,r,g,bc,aB,...uD); }
  fxPil(x,y,z,h,rd,cl,a) { for (let i=0;i<12;i++) { const a0=(i/12)*TAU,a1=((i+1)/12)*TAU; this.fxQ([x+cos(a0)*rd,y,z+sin(a0)*rd],[x+cos(a1)*rd,y,z+sin(a1)*rd],[x+cos(a1)*rd*2.2,y+h,z+sin(a1)*rd*2.2],[x+cos(a0)*rd*2.2,y+h,z+sin(a0)*rd*2.2],cl[0],cl[1],cl[2],a,0); } }
  fxC(ox,oy,oz,fx,fy,fz,rx,rz,ln,sp,a) { const ex=ox+fx*ln,ey=oy+fy*ln,ez=oz+fz*ln; for (let i=0;i<10;i++) { const a0=(i/10)*TAU,a1=((i+1)/10)*TAU; this.fx.push(ox,oy,oz,1,0.84,0.42,a,0,0,ex+rx*cos(a0)*sp,ey+sin(a0)*sp*0.72,ez+rz*cos(a0)*sp,1,0.68,0.24,0,0,0,ex+rx*cos(a1)*sp,ey+sin(a1)*sp*0.72,ez+rz*cos(a1)*sp,1,0.68,0.24,0,0,0); } }

  buildFx(w, cR, cU, atm) {
    this.fx.length = 0; const t = w.elapsed, act = getActivePosition(w), tx = -SUNLINE_DIR.z, tz = SUNLINE_DIR.x, pT = act.x*tx + act.z*tz, sp = w.sunlinePos;
    const Q = this.fxQ.bind(this), Pil = this.fxPil.bind(this), df = (x,z) => daylightFactorAt(x,z,sp);
    const B = (x,y,z,s,r,g,b,a) => { const rx=cR[0]*s,ry=cR[1]*s,rz=cR[2]*s,ux=cU[0]*s,uy=cU[1]*s,uz=cU[2]*s; Q([x-rx-ux,y-ry-uy,z-rz-uz],[x+rx-ux,y+ry-uy,z+rz-uz],[x+rx+ux,y+ry+uy,z+rz+uz],[x-rx+ux,y-ry+uy,z-rz+uz],r,g,b,a,a,[-1,-1],[1,-1],[1,1],[-1,1]); };
    const shA = 0.05*(1-atm.nightAmt*0.8)*(1-atm.blizzard*0.7);
    if (shA > 0.005) for (let k=-2;k<=2;k++) { const bx=SUNLINE_DIR.x*(sp-14)+tx*(pT+k*56),bz=SUNLINE_DIR.z*(sp-14)+tz*(pT+k*56),by=surfaceHeight(bx,bz,sp)+2; Q([bx-tx*13,by,bz-tz*13],[bx+tx*13,by,bz+tz*13],[bx-SUNLINE_DIR.x*58+tx*18,by+110,bz-SUNLINE_DIR.z*58+tz*18],[bx-SUNLINE_DIR.x*58-tx*18,by+110,bz-SUNLINE_DIR.z*58-tz*18],1,0.66,0.2,shA,0,[-0.9,0],[0.9,0],[0.9,0],[-0.9,0]); }
    if (w.plannedRoute.length >= 2) {
      const pts = sampleRouteRibbon(w.plannedRoute,4.5,sp);
      for (let i=0;i<pts.length-1;i++) {
        const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,l=hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,p=0.5+0.5*sin(i*0.55-t*4.8),yA=a.y+0.35,yB=b.y+0.35;
        Q([a.x-nx*1.4,yA,a.z-nz*1.4],[a.x+nx*1.4,yA,a.z+nz*1.4],[b.x+nx*1.4,yB,b.z+nz*1.4],[b.x-nx*1.4,yB,b.z-nz*1.4],1,0.58,0.1,0.1+p*0.11,0.1+p*0.11,[-0.95,0],[0.95,0],[0.95,0],[-0.95,0]);
        if (i%2===0) Q([a.x-nx*0.45,yA+0.08,a.z-nz*0.45],[a.x+nx*0.45,yA+0.08,a.z+nz*0.45],[b.x+nx*0.45,yB+0.08,b.z+nz*0.45],[b.x-nx*0.45,yB+0.08,b.z-nz*0.45],1,0.8,0.24,0.28+p*0.22);
      }
    }
    if (w.headlightsOn) { const c=w.crawler,fx=cos(c.yaw)*cos(c.pitch),fy=sin(c.pitch)-0.06,fz=sin(c.yaw)*cos(c.pitch),rx=-sin(c.yaw),rz=cos(c.yaw),a=0.06+(1-df(c.x,c.z))*0.09+atm.blizzard*0.05; for (const s of [-1,1]) this.fxC(c.x+fx*2.95+rx*s*0.94,c.y+1.74+sin(c.pitch)*2.6,c.z+fz*2.95+rz*s*0.94,fx,fy,fz,rx,rz,50+w.upgrades.lights*14,7.2,a); }
    if (w.mode === 'glider') { const e=w.explorer,fx=cos(e.yaw),fz=sin(e.yaw),rx=-fz,rz=fx; for (const s of [-1,1]) for (let k=0;k<12;k++) { const bk=0.8+k*1.4; B(e.x-fx*bk+rx*s*(4.2-k*0.05),e.y+3.4-k*0.07,e.z-fz*bk+rz*s*(4.2-k*0.05),0.46+k*0.06,1-k*0.05,0.86,0.36+k*0.04,(1-k/12)*0.56); } }
    for (const sh of w.wildlife.airships) B(sh.x,sh.y+2.6,sh.z,3.8,1,0.68,0.22,0.48);
    for (const r of w.relics) if (!r.collected) { Pil(r.x,r.y+0.5,r.z,26,0.65,r.needsIce?[0.28,0.9,1]:[1,0.78,0.3],0.18); B(r.x,r.y+2.2,r.z,2.6,0.4,0.95,1,0.55); }
    for (const lm of w.landmarks) {
      const lh=lm.kind==='lighthouse',px=lh?lm.x+8:lm.beaconX,py=lh?lm.y+59:lm.beaconY+1.4,pz=lh?lm.z-2:lm.beaconZ;
      if (lm.lit) {
        const h=lh?460:250; Pil(px,py,pz,h,lh?3.2:1.3,[1,0.82,0.34],lh?0.36:0.26); Pil(px,py,pz,h*0.96,lh?11.5:4.2,[1,0.56,0.08],lh?0.14:0.1);
        if (lh) { B(px,py+2,pz,16,1,0.84,0.38,0.54); B(px,py+2,pz,34,1,0.56,0.12,0.18); for (let r=0;r<4;r++) { const ag=t*0.35+r*1.5708+0.38; this.fxC(px,py+1.5,pz,cos(ag),0.16,sin(ag),-sin(ag),cos(ag),240,26,0.11); } for (let s=0;s<36;s++) { const a=s*1.7+t*0.85,rd=5+(s%10)*3.4; B(px+cos(a)*rd,lm.y+6+((t*14+s*7.3)%95),pz+sin(a)*rd,0.56+(s%3)*0.24,1,0.82,0.34,0.82); } }
      } else if (lm.igniting) {
        const p=lm.igniteProgress; Pil(lm.beaconX,lm.beaconY+1.2,lm.beaconZ,32+p*145,0.8+p*1.4,[1,0.68,0.16],0.14+p*0.18); B(lm.beaconX,lm.beaconY+2.6,lm.beaconZ,4.6+p*2.4,1,0.74,0.22,0.5);
        for (let s=0;s<22;s++) { const a=s*1.9+t*4.2,rd=1.4+(1-p)*2.8; B(lm.beaconX+cos(a)*rd,lm.beaconY+0.5+((t*4.8+s*0.9)%9),lm.beaconZ+sin(a)*rd,0.36,1,0.8,0.26,0.88); }
      } else Pil(lm.beaconX,lm.beaconY+1.5,lm.beaconZ,52,0.75,[0.28,0.84,1],0.08+(0.5+0.5*sin(t*2.2+lm.index))*0.05);
    }
    for (const op of w.outposts) { B(op.x,op.y+1.7,op.z,2.3,1,0.56,0.12,0.65); B(op.kx,op.ky+2.8,op.kz,1.35,1,0.8,0.34,0.55); for (let i=0;i<5;i++) { const cy=(t*0.75+i/5+op.index*0.2)%1; B(op.x+sin(t*2+i*2)*0.8,op.y+1.2+cy*9.5,op.z+cos(t*1.8+i)*0.8,0.24+(1-cy)*0.25,1,0.65,0.18,(1-cy)*0.85); } }
    for (let ci=0;ci<this.chimneys.length;ci++) { const ch=this.chimneys[ci]; if (hypot(ch.x-act.x,ch.z-act.z)>260) continue; for (let k=0;k<4;k++) { const cy=(t*0.28+k*0.25+ci*0.19)%1; B(ch.x-cy*(3.8+atm.blizzard*6)+sin(t+k+ci)*0.5,ch.y+cy*8.5,ch.z+cy*1.6,0.75+cy*1.45,0.76,0.8,0.88,(1-cy)*0.22); } }
    for (const v of w.vents) { const sun=df(v.x,v.z)>0.35; if (sun) Pil(v.x,v.y+2,v.z,54,1.6,[1,0.78,0.32],0.12); for (let i=0;i<4;i++) { const cy=(t*0.45+i*0.25+v.index*0.17)%1; B(v.x+sin(t+i*2)*1.3,v.y+2.5+cy*(sun?26:14),v.z+cos(t*0.8+i)*1.3,1.5+cy*2.5,sun?1:0.32,sun?0.82:0.94,sun?0.38:0.88,(1-cy)*0.28); } }
    const sC=round(lerp(55,320,clamp(w.env.weatherVal,0,1))),wS=5.5+atm.overcast*10+atm.blizzard*22;
    for (let i=0;i<sC;i++) { const p=this.snowSeeds[i],wx=act.x+(((p[0]-t*wS)%115+172.5)%115-57.5),wz=act.z+(((p[2]+t*(2.5+atm.blizzard*9))%115+172.5)%115-57.5),wy=act.y+(((p[1]-t*(p[3]+atm.blizzard*3.5))%34+34)%34)-2,d=df(wx,wz); B(wx,wy,wz,p[4]*(1+atm.blizzard*0.65),0.72+d*0.28,0.84+d*0.08,1-d*0.4,0.36+atm.overcast*0.24+atm.blizzard*0.18); }
    if (abs(w.crawler.speed)>4) { const c=w.crawler,fx=cos(c.yaw),fz=sin(c.yaw),rx=-fz,rz=fx,dC=df(c.x,c.z); for (let i=0;i<12;i++) { const ag=(t*2.6+i/12)%1,s=i%2===0?1:-1,px=c.x-fx*(2.6+ag*11)+rx*s*(1.45+ag*1.2),pz=c.z-fz*(2.6+ag*11)+rz*s*(1.45+ag*1.2); B(px,surfaceHeight(px,pz,sp)+0.55+ag*2.2,pz,0.8+ag*1.3,0.84+dC*0.16,0.86+dC*0.04,0.96-dC*0.28,(1-ag)*0.4); } }
  }

  setUnifs(u,w,vp,lvp,atm,bA,oA,vA) {
    const gl=this.gl,c=w.camera,cr=w.crawler,ex=w.explorer,u1=(k,v)=>gl.uniform1f(u[k],v),u3=(k,v)=>gl.uniform3fv(u[k],v);
    gl.uniformMatrix4fv(u.uViewProj,false,vp); gl.uniformMatrix4fv(u.uLightViewProj,false,lvp); TXK.forEach((k,i)=>gl.uniform1i(u[k],i));
    gl.uniform3f(u.uCamPos,c.x,c.y,c.z); u3('uSunDir',atm.sunDir); u3('uSunColor',atm.sunCol); u3('uSkyZenith',atm.skyZenith); u3('uSkyHorizon',atm.skyHorizon);
    gl.uniform2f(u.uSunlineDir,SUNLINE_DIR.x,SUNLINE_DIR.z); u1('uSunlinePos',w.sunlinePos); u1('uTime',w.elapsed);
    u1('uAuroraSurge',w.auroraSurge); u1('uNightAmt',atm.nightAmt); u1('uOvercast',atm.overcast); u1('uBlizzard',atm.blizzard);
    const hx=cos(cr.yaw)*cos(cr.pitch),hy=sin(cr.pitch)-0.08,hz=sin(cr.yaw)*cos(cr.pitch);
    gl.uniform3f(u.uHeadPos,cr.x+hx*2.9,cr.y+2,cr.z+hz*2.9); gl.uniform3f(u.uHeadDir,hx,hy,hz); u1('uHeadOn',w.headlightsOn?1:0);
    gl.uniform4f(u.uPlayerLight,ex.x,ex.y+2.1,ex.z,w.mode!=='vehicle'?2:0.4);
    gl.uniform4fv(u['uBeacons[0]'],bA); gl.uniform4fv(u['uOutposts[0]'],oA); gl.uniform4fv(u['uVents[0]'],vA);
  }

  render(world) {
    const gl=this.gl,w=this.canvas.width,h=this.canvas.height,asp=w/h,cam=world.camera,t=world.elapsed,ms=this.ms;
    this.ensurePost(w,h); const atm=evalAtm(world),view=mLook(cam.x,cam.y,cam.z,cam.lookX,cam.lookY,cam.lookZ),vp=mMul(mPersp(asp),view);
    world.viewProj=vp;
    const cR=[view[0],view[4],view[8]],cU=[view[1],view[5],view[9]],cF=[-view[2],-view[6],-view[10]];
    const fx=(cam.x+cam.lookX)*0.5,fy=(cam.y+cam.lookY)*0.5,fz=(cam.z+cam.lookZ)*0.5;
    const lvp=mMul(mOrtho(-175,175,-155,155,20,560),mLook(fx+atm.sunDir[0]*240,fy+max(0.28,atm.sunDir[1])*240,fz+atm.sunDir[2]*240,fx,fy,fz));
    const fb=(f,vw,vh)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,vw,vh);},bT=(i,te)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,te);},dr=(n)=>gl.drawArrays(gl.TRIANGLES,0,n);
    const u1=(l,v)=>gl.uniform1f(l,v),u3=(l,v)=>gl.uniform3fv(l,v),uM=(l,v)=>gl.uniformMatrix4fv(l,false,v),R=buildRigidMatrix;

    const cr=world.crawler,ex=world.explorer,mCar=R(cr.x,cr.y,cr.z,cr.yaw,cr.pitch,cr.roll);
    const bob=world.mode==='glider'?0:(ex.speed>0.5?abs(sin(ex.stridePhase))*0.14:sin(t*2.2)*0.04);
    const mExp=R(ex.x,ex.y+bob,ex.z,ex.yaw,world.mode==='glider'?ex.pitch:(ex.cranking?0.22:clamp(ex.speed*0.012,0,0.18)),ex.bank||0,1.4);
    const mArm=R(92,74.2,-153,t*0.45,sin(t*0.3)*0.15),mCv=R(world.wildlife.convoy.x,world.wildlife.convoy.y,world.wildlife.convoy.z,world.wildlife.convoy.yaw,0,0,0.78);
    const airM=world.wildlife.airships.map((sh)=>R(sh.x,sh.y,sh.z,sh.yaw,sin(t*0.9+sh.phase)*0.04,0,1.15));

    fb(this.sFbo,2048,2048); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shadP); uM(this.uShad.uLightViewProj,lvp);
    const dS=(m,mt)=>{uM(this.uShad.uModel,mt);gl.bindVertexArray(m.vao);dr(m.count);};
    dS(ms.ter,this.id); dS(ms.lm,this.id); dS(ms.car,mCar); dS(ms.car,mCv);
    for (const m of airM) dS(ms.air,m); if (world.mode!=='vehicle'||world.phase==='victory') dS(ms.exp,mExp);
    gl.useProgram(this.shadInstP); uM(this.uShadI.uLightViewProj,lvp);
    for (const g of this.instGroups) { gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,g.vCount,g.iCount); }

    fb(this.sceneFbo,w,h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(this.skyP);
    const rS=asp*TAN_H,uS=this.uSky;
    gl.uniform3f(uS.uCamR,cR[0]*rS,cR[1]*rS,cR[2]*rS); gl.uniform3f(uS.uCamU,cU[0]*TAN_H,cU[1]*TAN_H,cU[2]*TAN_H); u3(uS.uCamF,cF);
    u3(uS.uSunDir,atm.sunDir); u3(uS.uSkyZenith,atm.skyZenith); u3(uS.uSkyHorizon,atm.skyHorizon); u3(uS.uSunColor,atm.sunCol);
    gl.uniform2f(uS.uSunlineDir,SUNLINE_DIR.x,SUNLINE_DIR.z); u1(uS.uTime,t); u1(uS.uAuroraSurge,world.auroraSurge); u1(uS.uNightAmt,atm.nightAmt); u1(uS.uOvercast,atm.overcast); u1(uS.uBlizzard,atm.blizzard);
    gl.bindVertexArray(this.emptyVao); dr(3);

    const bA=new Float32Array(20),oA=new Float32Array(16),vA=new Float32Array(24),tx=this.pbrTex;
    world.landmarks.forEach((lm,i)=>bA.set([lm.beaconX,lm.beaconY+3.2,lm.beaconZ,lm.lit?4.2:lm.igniting?1.8+lm.igniteProgress*3.4:0.35],i*4));
    world.outposts.forEach((op,i)=>oA.set([op.x,op.y+3.2,op.z,2.6],i*4)); world.vents.forEach((v,i)=>vA.set([v.x,v.y+3,v.z,1.65],i*4));

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    [this.sTex,tx.snow.albedo,tx.snow.normal,tx.rock.albedo,tx.rock.normal,tx.masonry.albedo,tx.masonry.normal,tx.timber.albedo,tx.timber.normal].forEach((te,i)=>bT(i,te));
    gl.useProgram(this.worldP); this.setUnifs(this.uWorld,world,vp,lvp,atm,bA,oA,vA);
    const dW=(m,mt,nm=nMat(mt))=>{uM(this.uWorld.uModel,mt);gl.uniformMatrix3fv(this.uWorld.uNormalMat,false,nm);gl.bindVertexArray(m.vao);dr(m.count);};
    dW(ms.ter,this.id,this.idN); dW(ms.lm,this.id,this.idN); dW(ms.arm,mArm);
    for (const lm of world.landmarks) dW(ms.rot,R(lm.beaconX,lm.beaconY+0.8,lm.beaconZ,t*(lm.lit?2.4:lm.igniting?5.5:0.45)+lm.index,0,0,lm.lit?1.25:1.05));
    for (const op of world.outposts) dW(ms.kpr,R(op.kx,op.ky,op.kz,atan2(op.z-op.kz,op.x-op.kx)+sin(t*1.4+op.index)*0.2,0,0,1.32));
    for (const r of world.relics) if (!r.collected) dW(ms.rel,R(r.x,r.y+sin(t*2+r.index)*0.25,r.z,t*1.1+r.index,0,0,1.15));
    dW(ms.car,mCar); dW(ms.car,mCv); dW(ms.dish,R(cr.x-cos(cr.yaw)*0.4,cr.y+3.22,cr.z-sin(cr.yaw)*0.4,cr.dishAngle,0.25));
    if (world.mode!=='vehicle'||world.phase==='victory') { dW(ms.exp,mExp); if (world.mode==='glider') dW(ms.gld,mExp); }
    for (const m of airM) dW(ms.air,m);
    SCH.forEach(([sx,sz,syw],i)=>dW(ms.sch,R(sx,SEA_LEVEL+sin(t*1.4+i*2)*0.18,sz,syw,sin(t*1.1+i)*0.04,cos(t*1.3+i)*0.05)));
    for (let i=0;i<this.turbineData.length;i+=8) dW(ms.bld,R(this.turbineData[i],this.turbineData[i+1]+16.5,this.turbineData[i+2],this.turbineData[i+4],t*2.2+i));
    for (const b of world.wildlife.birds) { const a=t*b.speed+b.phase; dW(ms.brd,R(b.cx+cos(a)*b.radius,b.alt+sin(a*2)*3.5,b.cz+sin(a)*b.radius,a+1.57,sin(t*6+b.phase)*0.14,0.22,1.35)); }
    for (const cb of world.wildlife.caribou) { const cx=cb.homeX+sin(t*0.18+cb.phase)*9,cz=cb.homeZ+cos(t*0.15+cb.phase)*9; dW(ms.crb,R(cx,surfaceHeight(cx,cz),cz,atan2(-sin(t*0.15+cb.phase),cos(t*0.18+cb.phase)),0,0,1.05)); }

    gl.useProgram(this.instP); this.setUnifs(this.uInst,world,vp,lvp,atm,bA,oA,vA);
    for (const g of this.instGroups) { gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,g.vCount,g.iCount); }

    const uW=this.uWater; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(this.waterP);
    uM(uW.uViewProj,vp); gl.uniform3f(uW.uCamPos,cam.x,cam.y,cam.z); u3(uW.uSunDir,atm.sunDir); u3(uW.uSunColor,atm.sunCol); u3(uW.uSkyHorizon,atm.skyHorizon);
    gl.uniform2f(uW.uSunlineDir,SUNLINE_DIR.x,SUNLINE_DIR.z); u1(uW.uSunlinePos,world.sunlinePos); u1(uW.uTime,t); u1(uW.uAuroraSurge,world.auroraSurge); u1(uW.uNightAmt,atm.nightAmt); u1(uW.uBlizzard,atm.blizzard);
    gl.uniform4fv(uW['uBeacons[0]'],bA); gl.uniform4fv(uW['uOutposts[0]'],oA); gl.bindVertexArray(this.water.vao); dr(this.water.count);

    const dDyn=(arr,pr,ul,vo,st,add)=>{if(!arr.length)return;gl.blendFunc(gl.SRC_ALPHA,add?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.useProgram(pr);uM(ul,vp);gl.bindVertexArray(vo.vao);gl.bindBuffer(gl.ARRAY_BUFFER,vo.vbo);gl.bufferData(gl.ARRAY_BUFFER,F32(arr),gl.DYNAMIC_DRAW);dr(arr.length/st);gl.depthMask(true);};
    this.buildTrails(world); dDyn(this.tracks,this.trackP,this.uTrack.uViewProj,this.trV,6,false);
    this.buildFx(world,cR,cU,atm); dDyn(this.fx,this.fxP,this.uFx.uViewProj,this.fxV,9,true);

    const sP=[cam.x+atm.sunDir[0]*800,cam.y+atm.sunDir[1]*800,cam.z+atm.sunDir[2]*800],cw=vp[3]*sP[0]+vp[7]*sP[1]+vp[11]*sP[2]+vp[15];
    const sU=cw>0.1?[(vp[0]*sP[0]+vp[4]*sP[1]+vp[8]*sP[2]+vp[12])/cw*0.5+0.5,(vp[1]*sP[0]+vp[5]*sP[1]+vp[9]*sP[2]+vp[13])/cw*0.5+0.5]:[0.5,0.72];
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.emptyVao);
    fb(this.fboA,this.bw,this.bh); gl.useProgram(this.brightP); bT(0,this.sceneCol); bT(1,this.sceneDep);
    gl.uniform1i(this.uBright.uScene,0); gl.uniform1i(this.uBright.uDepth,1); gl.uniform2f(this.uBright.uSunScreen,sU[0],sU[1]); u1(this.uBright.uSunRayStr,cw>0.1?(1-atm.nightAmt*0.7)*(1-atm.blizzard*0.8)*0.42:0); dr(3);
    gl.useProgram(this.blurP); gl.uniform1i(this.uBlur.uTex,0);
    fb(this.fboB,this.bw,this.bh); bT(0,this.bloomA); gl.uniform2f(this.uBlur.uDir,1.5/this.bw,0); dr(3);
    fb(this.fboA,this.bw,this.bh); bT(0,this.bloomB); gl.uniform2f(this.uBlur.uDir,0,1.5/this.bh); dr(3);
    fb(null,w,h); gl.useProgram(this.compP); bT(0,this.sceneCol); bT(1,this.bloomA); bT(2,this.sceneDep);
    gl.uniform1i(this.uComp.uScene,0); gl.uniform1i(this.uComp.uBloom,1); gl.uniform1i(this.uComp.uDepth,2); gl.uniform2f(this.uComp.uTexel,1/w,1/h); u1(this.uComp.uBlizzard,atm.blizzard);
    dr(3); gl.bindVertexArray(null);
  }
}