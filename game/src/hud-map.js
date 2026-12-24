// 2D Canvas HUD & Multi-Biome Topographic Atlas for SUNLINE v2.
// Pre-bakes 5-biome elevation relief & emerald river from rawGroundHeight, draws live minimap,
// expandable [M] Living Biome Atlas with outposts/scale bar, and tri-mode (Crawler/Foot/Glider) HUD.

import { ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, SUNLINE_DIR, TERMINATOR_CONFIG, WORLD_RADIUS } from './config.js';
import { clamp } from './random.js';
import { classifyBiome, rawGroundHeight } from './terrain.js';
import { getActivePosition, setCustomWaypoint, setTargetLandmark, terminatorDistance } from './world-state.js';

const F_UI = "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
const F_MN = "'Consolas', 'Cascadia Mono', monospace";
const NODES = new Map(ROUTE_NODES.map((n) => [n.id, n]));

function rRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function box(c, x, y, w, h, r, fill, stroke, lw = 1.5) {
  rRect(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function txt(c, s, x, y, font, fill, align = 'left') {
  c.font = font; c.fillStyle = fill; c.textAlign = align; c.fillText(s, x, y);
}

export class SunlineHud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.terrainMap = this.bakeTopographicRelief(260);
    this.fullMapRect = null;
  }

  bakeTopographicRelief(size) {
    const off = document.createElement('canvas'); off.width = size; off.height = size;
    const c = off.getContext('2d'), img = c.createImageData(size, size), d = img.data, hs = new Float32Array(size * size);
    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) * 2 - 1) * WORLD_RADIUS;
      for (let px = 0; px < size; px++) hs[py * size + px] = rawGroundHeight(((px / (size - 1)) * 2 - 1) * WORLD_RADIUS, wz);
    }
    const cellM = (WORLD_RADIUS * 2) / size;
    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) * 2 - 1) * WORLD_RADIUS;
      for (let px = 0; px < size; px++) {
        const wx = ((px / (size - 1)) * 2 - 1) * WORLD_RADIUS, h = hs[py * size + px];
        const hR = hs[py * size + Math.min(size - 1, px + 1)], hD = hs[Math.min(size - 1, py + 1) * size + px];
        const sh = clamp(0.86 + (h - hR) * 0.045 - (h - hD) * 0.035, 0.56, 1.24);
        const b = classifyBiome(wx, wz, h, Math.hypot(hR - h, hD - h) / cellM);
        let r, g, bl;
        if (b === 'sea') { r = 10; g = 34; bl = 74; }
        else if (b === 'river') { r = 24; g = 128; bl = 152; }
        else if (b === 'thermal-pool') { r = 34; g = 192; bl = 182; }
        else if (b === 'alpine-meadow') { r = 98 * sh; g = 112 * sh; bl = 62 * sh; }
        else if (b === 'oasis-meadow') { r = 52 * sh; g = 116 * sh; bl = 78 * sh; }
        else {
          const t = clamp(h / 54, 0, 1); r = (36 + t * 94) * sh; g = (52 + t * 96) * sh; bl = (78 + t * 98) * sh;
          if (b === 'road') { r = r * 0.65 + 84; g = g * 0.65 + 64; bl = bl * 0.65 + 34; }
        }
        const band = Math.floor(h / 7.5);
        if (h > SEA_LEVEL + 0.5 && b !== 'river' && (band !== Math.floor(hR / 7.5) || band !== Math.floor(hD / 7.5))) {
          r = r * 0.68 + 58; g = g * 0.68 + 86; bl = bl * 0.68 + 114;
        }
        const i = (py * size + px) * 4;
        d[i] = clamp(Math.round(r), 0, 255); d[i + 1] = clamp(Math.round(g), 0, 255); d[i + 2] = clamp(Math.round(bl), 0, 255); d[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    c.strokeStyle = 'rgba(232,196,126,0.42)'; c.lineWidth = 1.6;
    for (const [aId, bId] of ROUTE_EDGES) {
      const a = NODES.get(aId), b = NODES.get(bId);
      c.beginPath(); c.moveTo(((a.x / WORLD_RADIUS) * 0.5 + 0.5) * size, ((a.z / WORLD_RADIUS) * 0.5 + 0.5) * size);
      c.lineTo(((b.x / WORLD_RADIUS) * 0.5 + 0.5) * size, ((b.z / WORLD_RADIUS) * 0.5 + 0.5) * size); c.stroke();
    }
    return off;
  }

  w2r(wx, wz, r) { return { x: r.x + ((wx / WORLD_RADIUS) * 0.5 + 0.5) * r.w, y: r.y + ((wz / WORLD_RADIUS) * 0.5 + 0.5) * r.h }; }

  drawTerminatorOverlay(c, world, rect, arrows = false) {
    c.save(); rRect(c, rect.x, rect.y, rect.w, rect.h, rect.r ?? 8); c.clip();
    const cx = SUNLINE_DIR.x * world.sunlinePos, cz = SUNLINE_DIR.z * world.sunlinePos, tx = -SUNLINE_DIR.z, tz = SUNLINE_DIR.x, sp = WORLD_RADIUS * 2.8;
    const p1 = this.w2r(cx - tx * sp, cz - tz * sp, rect), p2 = this.w2r(cx + tx * sp, cz + tz * sp, rect);
    const nvx = (SUNLINE_DIR.x / WORLD_RADIUS) * rect.w, nvy = (SUNLINE_DIR.z / WORLD_RADIUS) * rect.h, nl = Math.hypot(nvx, nvy) || 1;
    const nx = nvx / nl, ny = nvy / nl, far = Math.max(rect.w, rect.h) * 1.8;

    c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p2.x - nx * far, p2.y - ny * far); c.lineTo(p1.x - nx * far, p1.y - ny * far); c.closePath();
    c.fillStyle = 'rgba(255,162,54,0.24)'; c.fill();
    c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p2.x + nx * far, p2.y + ny * far); c.lineTo(p1.x + nx * far, p1.y + ny * far); c.closePath();
    c.fillStyle = 'rgba(6,19,54,0.46)'; c.fill();
    c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.strokeStyle = 'rgba(255,114,36,0.52)'; c.lineWidth = arrows ? 11 : 6; c.stroke();
    c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.strokeStyle = '#ffd573'; c.lineWidth = arrows ? 2.8 : 2; c.stroke();

    if (arrows) {
      const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5, dl = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, dx = (p2.x - p1.x) / dl, dy = (p2.y - p1.y) / dl;
      c.strokeStyle = '#ffe596'; c.lineWidth = 2.2;
      for (const k of [-2, -1, 1, 2]) {
        const ax = mx + dx * k * 104, ay = my + dy * k * 104;
        c.beginPath(); c.moveTo(ax - nx * 4 - dx * 7, ay - ny * 4 - dy * 7); c.lineTo(ax - nx * 16, ay - ny * 16); c.lineTo(ax - nx * 4 + dx * 7, ay - ny * 4 + dy * 7); c.stroke();
      }
    }
    c.restore();
  }

  drawMinimap(c, world, w) {
    const sz = 176, x = w - sz - 20, y = 18, rect = { x, y, w: sz, h: sz, r: 10 };
    c.save();
    box(c, x - 3, y - 3, sz + 6, sz + 28, 14, 'rgba(7,16,36,0.84)', 'rgba(255,194,102,0.52)');
    c.save(); rRect(c, x, y, sz, sz, 10); c.clip(); c.drawImage(this.terrainMap, x, y, sz, sz); c.restore();
    this.drawTerminatorOverlay(c, world, rect, false);

    if (world.plannedRoute.length >= 2) {
      c.beginPath(); world.plannedRoute.forEach((pt, i) => { const p = this.w2r(pt.x, pt.z, rect); if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
      c.strokeStyle = 'rgba(255,206,92,0.92)'; c.lineWidth = 2.4; c.setLineDash([5, 3]); c.stroke(); c.setLineDash([]);
    }
    for (const op of world.outposts) { const p = this.w2r(op.x, op.z, rect); c.fillStyle = '#ff9d42'; c.fillRect(p.x - 2.5, p.y - 2.5, 5, 5); }
    for (const lm of world.landmarks) {
      const p = this.w2r(lm.x, lm.z, rect);
      if (!world.customWaypoint && world.activeTargetLandmark === lm.index) { c.beginPath(); c.arc(p.x, p.y, 8 + Math.sin(world.elapsed * 5) * 1.4, 0, 6.283); c.strokeStyle = 'rgba(255,212,102,0.85)'; c.lineWidth = 1.5; c.stroke(); }
      c.fillStyle = lm.lit ? '#ffd366' : '#6ae4ff'; c.strokeStyle = '#071329'; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, lm.lit ? 5 : 4.2, 0, 6.283); c.fill(); c.stroke();
    }
    const cp = this.w2r(world.crawler.x, world.crawler.z, rect);
    c.fillStyle = '#ffb347'; c.strokeStyle = '#09152c'; c.lineWidth = 1.5; c.fillRect(cp.x - 4, cp.y - 4, 8, 8); c.strokeRect(cp.x - 4, cp.y - 4, 8, 8);
    const act = getActivePosition(world), ap = this.w2r(act.x, act.z, rect);
    c.save(); c.translate(ap.x, ap.y); c.rotate(world.mode === 'vehicle' ? world.crawler.yaw : world.explorer.yaw);
    c.beginPath(); c.moveTo(7.5, 0); c.lineTo(-4.5, -4.5); c.lineTo(-2.5, 0); c.lineTo(-4.5, 4.5); c.closePath();
    c.fillStyle = '#fff'; c.strokeStyle = '#061124'; c.lineWidth = 1.4; c.fill(); c.stroke(); c.restore();

    txt(c, 'SUNLINE ATLAS', x + 6, y + sz + 16, `700 11px ${F_MN}`, '#ffe2a6');
    txt(c, '[M] MAP', x + sz - 6, y + sz + 16, `700 11px ${F_MN}`, '#7de6ff', 'right');
    c.restore();
  }

  drawMissionTracker(c, world) {
    const x = 20, y = 18, w = 278, h = 184;
    c.save();
    box(c, x, y, w, h, 12, 'rgba(7,16,36,0.82)', 'rgba(255,194,102,0.48)');
    txt(c, 'SUNLINE EXPEDITION', x + 14, y + 23, `800 13px ${F_UI}`, '#ffbe55');
    txt(c, `${world.beaconsLit} / 5 LIT`, x + w - 14, y + 23, `800 13px ${F_MN}`, '#fff3d6', 'right');
    c.fillStyle = 'rgba(255,194,102,0.25)'; c.fillRect(x + 14, y + 32, w - 28, 1);

    const act = getActivePosition(world);
    world.landmarks.forEach((lm, i) => {
      const ry = y + 52 + i * 21, tgt = !world.customWaypoint && world.activeTargetLandmark === i && !lm.lit;
      c.beginPath(); c.arc(x + 21, ry - 4, 4.2, 0, 6.283);
      c.fillStyle = lm.lit ? '#ffd366' : tgt ? '#ff8b3d' : 'rgba(116,178,224,0.35)'; c.fill();
      if (tgt) { c.strokeStyle = '#ffe7a6'; c.lineWidth = 1.3; c.stroke(); }
      txt(c, `${lm.code}  ${lm.name}`, x + 32, ry, tgt ? `700 12px ${F_UI}` : `600 11.5px ${F_UI}`, lm.lit ? 'rgba(255,226,162,0.72)' : tgt ? '#fff' : 'rgba(202,222,246,0.72)');
      txt(c, lm.lit ? 'LIT' : `${Math.round(Math.hypot(lm.beaconX - act.x, lm.beaconZ - act.z))}m`, x + w - 14, ry, `700 11px ${F_MN}`, lm.lit ? '#ffd366' : tgt ? '#7ce8ff' : 'rgba(156,186,220,0.65)', 'right');
    });

    txt(c, `OUTPOSTS ${world.outpostsFound}/4 · CAIRNS ${world.cairnsSynced}/5 · VENTS ${world.ventsFound}/6`, x + 14, y + h - 32, `700 10px ${F_MN}`, 'rgba(156,206,242,0.78)');
    const tl = world.landmarks[world.activeTargetLandmark];
    const dir = world.phase === 'victory' ? 'ALL 5 SOLAR BEACONS RESTORED' : tl.climbRequired && !tl.lit ? `PARK & CLIMB ${tl.name} ON FOOT` : `ROUTE TO ${tl.name}`;
    box(c, x + 10, y + h - 24, w - 20, 18, 5, 'rgba(255,190,88,0.14)', null);
    txt(c, dir, x + w * 0.5, y + h - 11.5, `700 10.5px ${F_MN}`, '#ffe099', 'center');
    c.restore();
  }

  drawCompassRibbon(c, world, w) {
    const bw = 344, bh = 44, x = (w - bw) * 0.5, y = 18;
    c.save();
    box(c, x, y, bw, bh, 10, 'rgba(7,16,36,0.78)', 'rgba(255,194,102,0.42)', 1.4);
    const act = getActivePosition(world), cy = world.camera.yaw, tgt = world.customWaypoint ?? world.landmarks[world.activeTargetLandmark];
    const tx = tgt.beaconX ?? tgt.x, tz = tgt.beaconZ ?? tgt.z, tAng = Math.atan2(tz - act.z, tx - act.x), tDist = Math.round(Math.hypot(tx - act.x, tz - act.z));

    c.save(); c.beginPath(); c.rect(x + 12, y + 2, bw - 24, 24); c.clip();
    for (const [lb, a] of [['E', 0], ['SE', 0.785], ['S', 1.571], ['SW', 2.356], ['W', 3.142], ['NW', -2.356], ['N', -1.571], ['NE', -0.785]]) {
      let d = a - cy; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283;
      const sx = x + bw * 0.5 + d * 125;
      if (sx >= x + 10 && sx <= x + bw - 10) txt(c, lb, sx, y + 18, `700 ${lb.length === 1 ? 12 : 10}px ${F_MN}`, lb.length === 1 ? '#ffe4aa' : 'rgba(184,210,242,0.65)', 'center');
    }
    let td = tAng - cy; while (td > Math.PI) td -= 6.283; while (td < -Math.PI) td += 6.283;
    const ts = clamp(x + bw * 0.5 + td * 125, x + 20, x + bw - 20);
    c.fillStyle = '#ffbe44'; c.beginPath(); c.moveTo(ts, y + 6); c.lineTo(ts + 5.5, y + 12); c.lineTo(ts, y + 18); c.lineTo(ts - 5.5, y + 12); c.closePath(); c.fill();
    c.restore();

    const termD = terminatorDistance(act.x, act.z, world.sunlinePos);
    txt(c, termD <= 0 ? `SUNLINE +${Math.round(-termD)}m DAY` : `POLAR NIGHT ${Math.round(termD)}m`, x + 14, y + 36, `700 11px ${F_MN}`, termD <= 0 ? '#ffc456' : '#69e2ff');
    txt(c, `TARGET ${tDist}m · ROUTE ${Math.round(world.routeDistance)}m`, x + bw - 14, y + 36, `700 11px ${F_MN}`, '#fff2d2', 'right');
    c.restore();
  }

  drawBottomVitalsBar(c, world, w, h) {
    const bw = 668, bh = 68, x = (w - bw) * 0.5, y = h - bh - 16, mode = world.mode, isV = mode === 'vehicle', isG = mode === 'glider';
    c.save();
    box(c, x, y, bw, bh, 12, 'rgba(7,16,36,0.84)', 'rgba(255,194,102,0.48)');
    box(c, x + 12, y + 11, 228, 46, 8, isV ? 'rgba(255,174,66,0.20)' : isG ? 'rgba(255,208,76,0.24)' : 'rgba(92,225,230,0.20)', isV ? '#ffb84d' : isG ? '#ffd866' : '#65e4ff', 1.6);
    txt(c, isV ? '[E] VEHICLE: CRAWLER' : isG ? '[G] SOLAR GLIDER: FLIGHT' : '[E] ON FOOT: EXPLORER', x + 22, y + 30, `800 12px ${F_MN}`, isG ? '#ffe68a' : isV ? '#ffd478' : '#8ef0ff');
    txt(c, isV ? 'SHIFT Boost · E Dismount · G Glider' : isG ? 'A/D Bank · SHIFT Surge · G Land' : 'SHIFT Climb · F Ignite · G Glider', x + 22, y + 48, `600 10.5px ${F_UI}`, 'rgba(226,238,255,0.84)');

    const gx = x + 256, gw = 248;
    txt(c, 'THERMAL CORE', gx, y + 23, `700 11px ${F_MN}`, '#ffcb74');
    txt(c, `${Math.round(world.thermal)}%`, gx + gw, y + 23, `700 11px ${F_MN}`, world.thermal < 28 ? '#ff6952' : '#fff0cf', 'right');
    box(c, gx, y + 27, gw, 9, 4, 'rgba(255,255,255,0.12)', null);
    const tg = c.createLinearGradient(gx, 0, gx + gw, 0); tg.addColorStop(0, '#ff5f3d'); tg.addColorStop(1, '#ffd066');
    box(c, gx, y + 27, Math.max(4, gw * clamp(world.thermal / 100, 0, 1)), 9, 4, tg, null);

    txt(c, 'SOLAR CHARGE', gx, y + 50, `700 11px ${F_MN}`, '#7ce7ff');
    txt(c, `${Math.round(world.solar)}%`, gx + gw, y + 50, `700 11px ${F_MN}`, '#dff9ff', 'right');
    box(c, gx, y + 54, gw, 7, 3.5, 'rgba(255,255,255,0.12)', null);
    box(c, gx, y + 54, Math.max(4, gw * clamp(world.solar / 100, 0, 1)), 7, 3.5, '#5ee6ff', null);

    const tx = x + 522, act = getActivePosition(world), spd = Math.round(Math.abs(isV ? world.crawler.speed : world.explorer.speed) * 3.2);
    txt(c, 'SPEED', tx, y + 22, `700 10px ${F_MN}`, 'rgba(182,208,240,0.72)'); txt(c, 'ALT', tx + 74, y + 22, `700 10px ${F_MN}`, 'rgba(182,208,240,0.72)');
    txt(c, `${spd}`, tx, y + 44, `800 18px ${F_MN}`, '#fff5db'); txt(c, `${Math.round(act.y)}m`, tx + 74, y + 44, `800 18px ${F_MN}`, '#fff5db');
    txt(c, 'KM/H', tx, y + 58, `600 10px ${F_MN}`, 'rgba(182,208,240,0.72)'); txt(c, `OUTPOSTS ${world.outpostsFound}/4`, tx + 44, y + 58, `600 10px ${F_MN}`, 'rgba(182,208,240,0.72)');
    c.restore();
  }

  drawInteractAndToast(c, world, w, h) {
    if (world.interactHint && world.phase === 'playing' && !world.mapOpen) {
      const pw = 350, ph = 38, px = (w - pw) * 0.5, py = h - 130;
      c.save(); box(c, px, py, pw, ph, 9, 'rgba(10,22,46,0.88)', '#ffca64', 1.8);
      const ign = world.landmarks.find((lm) => lm.igniting && !lm.lit);
      if (ign) box(c, px + 3, py + 3, (pw - 6) * ign.igniteProgress, ph - 6, 6, 'rgba(255,184,64,0.34)', null);
      txt(c, world.interactHint, w * 0.5, py + 23.5, `800 13px ${F_MN}`, '#ffebb8', 'center'); c.restore();
    }
    if (world.toastTimer > 0 && world.toastText && !world.mapOpen) {
      c.save(); c.globalAlpha = clamp(world.toastTimer / 0.5, 0, 1); c.font = `700 12px ${F_MN}`;
      const tw = Math.min(540, c.measureText(world.toastText).width + 32);
      box(c, (w - tw) * 0.5, 72, tw, 28, 7, 'rgba(10,22,46,0.86)', 'rgba(255,200,102,0.55)', 1.2);
      txt(c, world.toastText, w * 0.5, 90, `700 12px ${F_MN}`, '#ffe5a3', 'center'); c.restore();
    }
  }

  drawFullWorldMap(c, world, w, h) {
    const pW = Math.min(1040, w - 72), pH = Math.min(600, h - 64), px = (w - pW) * 0.5, py = (h - pH) * 0.5;
    c.save();
    c.fillStyle = 'rgba(5,12,28,0.52)'; c.fillRect(0, 0, w, h);
    box(c, px, py, pW, pH, 16, 'rgba(8,18,40,0.94)', 'rgba(255,198,102,0.65)', 2);
    txt(c, 'SUNLINE  ·  LIVING BIOME ATLAS & ROUTE PLANNER', px + 24, py + 32, `800 16px ${F_UI}`, '#ffca64');
    txt(c, '[M] CLOSE  ·  CLICK ANY LANDMARK OR TERRAIN TO REROUTE', px + pW - 24, py + 31, `700 12px ${F_MN}`, '#7ce7ff', 'right');

    const mSz = pH - 72, mR = { x: px + 22, y: py + 50, w: mSz, h: mSz, r: 10 };
    this.fullMapRect = mR;
    c.save(); rRect(c, mR.x, mR.y, mR.w, mR.h, 10); c.clip(); c.drawImage(this.terrainMap, mR.x, mR.y, mR.w, mR.h);
    c.strokeStyle = 'rgba(170,212,255,0.14)'; c.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const gx = mR.x + (mR.w / 6) * i, gy = mR.y + (mR.h / 6) * i;
      c.beginPath(); c.moveTo(gx, mR.y); c.lineTo(gx, mR.y + mR.h); c.moveTo(mR.x, gy); c.lineTo(mR.x + mR.w, gy); c.stroke();
    }
    c.restore();
    this.drawTerminatorOverlay(c, world, mR, true);

    c.save(); rRect(c, mR.x, mR.y, mR.w, mR.h, 10); c.clip();
    const tag = (t, tx, ty, rt, fg, bd) => {
      c.font = `800 10.5px ${F_MN}`; const tw = c.measureText(t).width + 14, bx = rt ? tx - tw : tx;
      box(c, bx, ty - 14, tw, 19, 5, 'rgba(7,16,36,0.80)', bd, 1); txt(c, t, bx + 7, ty - 1, `800 10.5px ${F_MN}`, fg);
    };
    tag('DAYLIGHT · SOLAR RECHARGE', mR.x + 12, mR.y + 24, false, '#ffd984', 'rgba(255,196,92,0.55)');
    tag('POLAR NIGHT · FREEZE DRAIN', mR.x + mR.w - 12, mR.y + 24, true, '#7ce8ff', 'rgba(92,224,255,0.45)');
    tag('FROZEN POLAR SEA', mR.x + mR.w - 12, mR.y + mR.h - 10, true, '#8ad8ff', 'rgba(92,194,255,0.35)');
    const sbX = mR.x + 14, sbY = mR.y + mR.h - 18, sbW = mR.w * 0.25;
    c.strokeStyle = '#ffe5a3'; c.lineWidth = 2; c.beginPath(); c.moveTo(sbX, sbY - 4); c.lineTo(sbX, sbY); c.lineTo(sbX + sbW, sbY); c.lineTo(sbX + sbW, sbY - 4); c.stroke();
    txt(c, '250 m', sbX + sbW * 0.5, sbY - 6, `700 9.5px ${F_MN}`, '#ffe5a3', 'center');

    c.strokeStyle = 'rgba(255,214,142,0.36)'; c.lineWidth = 2.2;
    for (const [aId, bId] of ROUTE_EDGES) { const a = this.w2r(NODES.get(aId).x, NODES.get(aId).z, mR), b = this.w2r(NODES.get(bId).x, NODES.get(bId).z, mR); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    for (let i = 0; i < world.landmarks.length - 1; i++) if (world.landmarks[i].lit && world.landmarks[i + 1].lit) {
      const a = this.w2r(world.landmarks[i].x, world.landmarks[i].z, mR), b = this.w2r(world.landmarks[i + 1].x, world.landmarks[i + 1].z, mR);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = 'rgba(255,208,86,0.80)'; c.lineWidth = 3.8; c.stroke();
    }
    if (world.plannedRoute.length >= 2) {
      c.beginPath(); world.plannedRoute.forEach((pt, i) => { const p = this.w2r(pt.x, pt.z, mR); if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
      c.strokeStyle = 'rgba(255,194,68,0.45)'; c.lineWidth = 8; c.stroke();
      c.strokeStyle = '#fff0b2'; c.lineWidth = 3; c.setLineDash([10, 6]); c.stroke(); c.setLineDash([]);
    }
    for (const op of world.outposts) { const p = this.w2r(op.x, op.z, mR); c.fillStyle = '#ff9842'; c.strokeStyle = '#071329'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(p.x, p.y - 6); c.lineTo(p.x + 6, p.y); c.lineTo(p.x + 4, p.y + 5); c.lineTo(p.x - 4, p.y + 5); c.lineTo(p.x - 6, p.y); c.closePath(); c.fill(); c.stroke(); }
    for (const v of world.vents) { const p = this.w2r(v.x, v.z, mR); c.fillStyle = '#38f0d4'; c.beginPath(); c.moveTo(p.x, p.y - 5); c.lineTo(p.x + 5, p.y); c.lineTo(p.x, p.y + 5); c.lineTo(p.x - 5, p.y); c.closePath(); c.fill(); }
    for (const cr of world.cairns) { const p = this.w2r(cr.x, cr.z, mR); c.fillStyle = cr.synced ? '#ffd873' : '#ff9852'; c.beginPath(); c.moveTo(p.x, p.y - 5); c.lineTo(p.x + 4.5, p.y + 4); c.lineTo(p.x - 4.5, p.y + 4); c.closePath(); c.fill(); }
    for (const lm of world.landmarks) {
      const p = this.w2r(lm.x, lm.z, mR), tgt = !world.customWaypoint && world.activeTargetLandmark === lm.index;
      if (tgt) { c.beginPath(); c.arc(p.x, p.y, 16, 0, 6.283); c.strokeStyle = '#ffcf5c'; c.lineWidth = 2.4; c.stroke(); }
      c.beginPath(); c.arc(p.x, p.y, 9.5, 0, 6.283); c.fillStyle = lm.lit ? '#ffd366' : tgt ? '#ff8b3d' : '#2ec8ff'; c.fill(); c.strokeStyle = '#071329'; c.lineWidth = 2.2; c.stroke();
      txt(c, lm.code, p.x, p.y + 3.5, `800 10px ${F_MN}`, '#071329', 'center');
      const lb = `${lm.name}${lm.lit ? ' [LIT]' : ''}`; c.font = `700 11px ${F_UI}`;
      const lw = c.measureText(lb).width + 14, lx = clamp(p.x - lw * 0.5, mR.x + 8, mR.x + mR.w - lw - 8), ly = p.y > mR.y + mR.h - 46 ? p.y - 30 : p.y + 13;
      box(c, lx, ly, lw, 19, 5, 'rgba(7,16,36,0.88)', lm.lit ? 'rgba(255,211,102,0.65)' : 'rgba(104,216,255,0.55)', 1.1);
      txt(c, lb, lx + lw * 0.5, ly + 13.5, `700 11px ${F_UI}`, lm.lit ? '#ffe399' : '#e6f6ff', 'center');
    }
    const cp = this.w2r(world.crawler.x, world.crawler.z, mR); c.fillStyle = '#ffb84d'; c.strokeStyle = '#071329'; c.lineWidth = 2; c.fillRect(cp.x - 6, cp.y - 6, 12, 12); c.strokeRect(cp.x - 6, cp.y - 6, 12, 12);
    const act = getActivePosition(world), ap = this.w2r(act.x, act.z, mR);
    c.save(); c.translate(ap.x, ap.y); c.rotate(world.mode === 'vehicle' ? world.crawler.yaw : world.explorer.yaw);
    c.beginPath(); c.moveTo(11, 0); c.lineTo(-7, -7); c.lineTo(-4, 0); c.lineTo(-7, 7); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#071329'; c.lineWidth = 2; c.fill(); c.stroke(); c.restore();
    c.restore();
    box(c, mR.x, mR.y, mR.w, mR.h, 10, null, 'rgba(255,200,104,0.55)', 1.6);

    const sx = mR.x + mR.w + 22, sw = px + pW - sx - 22, sy = mR.y;
    txt(c, 'TERMINATOR & FIELD JOURNAL', sx, sy + 18, `800 13px ${F_MN}`, '#ffd173');
    const tp = clamp((world.sunlinePos - TERMINATOR_CONFIG.minPos) / (TERMINATOR_CONFIG.maxPos - TERMINATOR_CONFIG.minPos), 0.05, 0.95);
    const bg = c.createLinearGradient(sx, 0, sx + sw, 0); bg.addColorStop(0, '#ffae42'); bg.addColorStop(tp, '#ff7834'); bg.addColorStop(1, '#102b60');
    box(c, sx, sy + 28, sw, 14, 6, bg, 'rgba(255,224,152,0.55)', 1.2);
    txt(c, `SUNLINE SWEEP: ${TERMINATOR_CONFIG.sweepSpeed.toFixed(1)} m/s WEST`, sx, sy + 60, `600 11.5px ${F_MN}`, 'rgba(220,236,255,0.88)');
    txt(c, `ACTIVE ROUTE:  ${Math.round(world.routeDistance)} m`, sx, sy + 79, `600 11.5px ${F_MN}`, 'rgba(220,236,255,0.88)');
    txt(c, 'TRAVERSAL:     CRAWLER / FOOT / GLIDER', sx, sy + 98, `600 11.5px ${F_MN}`, 'rgba(220,236,255,0.88)');
    txt(c, `DISCOVERIES:   ${world.outpostsFound}/4 OUTPOSTS · ${world.cairnsSynced}/5 CAIRNS`, sx, sy + 117, `600 11.5px ${F_MN}`, 'rgba(220,236,255,0.88)');
    c.fillStyle = 'rgba(255,198,102,0.25)'; c.fillRect(sx, sy + 132, sw, 1);
    txt(c, 'SOLAR BEACON LANDMARKS', sx, sy + 156, `800 13px ${F_MN}`, '#ffd173');

    world.landmarks.forEach((lm, i) => {
      const cy = sy + 168 + i * 50, tgt = !world.customWaypoint && world.activeTargetLandmark === i;
      box(c, sx, cy, sw, 43, 8, lm.lit ? 'rgba(255,204,88,0.16)' : tgt ? 'rgba(255,138,60,0.22)' : 'rgba(255,255,255,0.05)', lm.lit ? 'rgba(255,212,102,0.65)' : tgt ? '#ffb44d' : 'rgba(130,186,238,0.24)', 1.2);
      txt(c, `${lm.code}  ${lm.name}`, sx + 12, cy + 18, `700 12px ${F_UI}`, lm.lit ? '#ffe296' : '#fff');
      txt(c, `${lm.subtitle}${lm.climbRequired ? ' · Climb / Glider' : ''}`, sx + 12, cy + 34, `600 10.5px ${F_UI}`, 'rgba(196,218,245,0.78)');
      txt(c, lm.lit ? 'IGNITED' : tgt ? 'ROUTED' : 'UNLIT', sx + sw - 12, cy + 25, `800 11px ${F_MN}`, lm.lit ? '#ffd366' : tgt ? '#7ce8ff' : 'rgba(160,192,228,0.75)', 'right');
    });

    const ly = sy + mSz - 58; c.fillStyle = 'rgba(255,198,102,0.25)'; c.fillRect(sx, ly - 10, sw, 1);
    [['#ffd366', 'Lit Solar Beacon'], ['#2ec8ff', 'Unlit Beacon'], ['#ff9842', 'Outpost Campfire'], ['#38f0d4', 'Geothermal Updraft'], ['#ffb84d', 'Brass Crawler'], ['#fff', 'Explorer / Glider']].forEach(([col, lb], i) => {
      const lx = sx + (i % 2) * (sw * 0.52), iy = ly + 10 + Math.floor(i / 2) * 19;
      c.fillStyle = col; c.beginPath(); c.arc(lx + 5, iy - 4, 4, 0, 6.283); c.fill();
      txt(c, lb, lx + 15, iy, `600 11px ${F_UI}`, 'rgba(225,238,255,0.88)');
    });
    c.restore();
  }

  handleMapClick(world, cx, cy) {
    if (!world.mapOpen || !this.fullMapRect) return false;
    const b = this.canvas.getBoundingClientRect(), x = ((cx - b.left) / b.width) * this.canvas.width, y = ((cy - b.top) / b.height) * this.canvas.height, r = this.fullMapRect;
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return false;
    const wx = (((x - r.x) / r.w) * 2 - 1) * WORLD_RADIUS, wz = (((y - r.y) / r.h) * 2 - 1) * WORLD_RADIUS;
    for (const lm of world.landmarks) if (Math.hypot(lm.x - wx, lm.z - wz) < 42) { setTargetLandmark(world, lm.index); return true; }
    setCustomWaypoint(world, wx, wz);
    return true;
  }

  render(world) {
    const c = this.ctx, w = this.canvas.width, h = this.canvas.height;
    c.clearRect(0, 0, w, h);
    if (world.phase === 'title') return;
    if (world.thermal < 35 && world.phase === 'playing') {
      const g = c.createRadialGradient(w * 0.5, h * 0.5, h * 0.35, w * 0.5, h * 0.5, w * 0.68);
      g.addColorStop(0, 'rgba(60,190,255,0)'); g.addColorStop(1, `rgba(74,196,255,${(clamp((35 - world.thermal) / 35, 0, 1) * 0.45).toFixed(3)})`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    if (world.beaconFlash > 0.01) { c.fillStyle = `rgba(255,210,110,${(world.beaconFlash * 0.24).toFixed(3)})`; c.fillRect(0, 0, w, h); }
    if (world.mapOpen) { this.drawFullWorldMap(c, world, w, h); return; }
    this.drawMissionTracker(c, world);
    if (world.phase !== 'victory') this.drawCompassRibbon(c, world, w);
    this.drawMinimap(c, world, w);
    this.drawBottomVitalsBar(c, world, w, h);
    this.drawInteractAndToast(c, world, w, h);
  }
}
