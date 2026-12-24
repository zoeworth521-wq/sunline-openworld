// 2D Canvas HUD & Topographic Cartography Engine for SUNLINE.
// Pre-bakes elevation contours from rawGroundHeight, draws live minimap + expandable [M] world map,
// sweeping Golden/Blue Terminator line, mission tracker, compass ribbon, and vehicle/foot vitals bar.

import { ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, SUNLINE_DIR, TERMINATOR_CONFIG, WORLD_RADIUS } from './config.js';
import { clamp } from './random.js';
import { classifyBiome, rawGroundHeight } from './terrain.js';
import { getActivePosition, setCustomWaypoint, setTargetLandmark, terminatorDistance } from './world-state.js';

const FONT_UI = "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
const FONT_MONO = "'Consolas', 'Cascadia Mono', monospace";
const NODE_BY_ID = new Map(ROUTE_NODES.map((n) => [n.id, n]));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, r, fill, stroke, lw = 1.5) {
  roundRect(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export class SunlineHud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.terrainMap = this.bakeTopographicRelief(260);
    this.fullMapRect = null;
  }

  bakeTopographicRelief(size) {
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const ctx = off.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const heights = new Float32Array(size * size);

    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) * 2 - 1) * WORLD_RADIUS;
      for (let px = 0; px < size; px++) {
        const wx = ((px / (size - 1)) * 2 - 1) * WORLD_RADIUS;
        heights[py * size + px] = rawGroundHeight(wx, wz);
      }
    }

    const cellM = (WORLD_RADIUS * 2) / size;
    for (let py = 0; py < size; py++) {
      const wz = ((py / (size - 1)) * 2 - 1) * WORLD_RADIUS;
      for (let px = 0; px < size; px++) {
        const wx = ((px / (size - 1)) * 2 - 1) * WORLD_RADIUS;
        const h = heights[py * size + px];
        const hR = heights[py * size + Math.min(size - 1, px + 1)];
        const hD = heights[Math.min(size - 1, py + 1) * size + px];
        const slope = Math.hypot(hR - h, hD - h) / cellM;
        const shade = clamp(0.86 + (h - hR) * 0.045 - (h - hD) * 0.035, 0.58, 1.24);
        const biome = classifyBiome(wx, wz, h, slope);

        let r, g, b;
        if (biome === 'sea-ice') { r = 12; g = 38; b = 76; }
        else if (biome === 'thermal-pool') { r = 34; g = 182; b = 176; }
        else {
          const t = clamp(h / 54, 0, 1);
          r = (34 + t * 90) * shade;
          g = (50 + t * 94) * shade;
          b = (76 + t * 96) * shade;
          if (biome === 'road') { r = r * 0.65 + 78; g = g * 0.65 + 62; b = b * 0.65 + 34; }
        }

        const band = Math.floor(h / 7.5);
        if (h > SEA_LEVEL + 0.5 && (band !== Math.floor(hR / 7.5) || band !== Math.floor(hD / 7.5))) {
          r = r * 0.65 + 62; g = g * 0.65 + 94; b = b * 0.65 + 128;
        }
        const i = (py * size + px) * 4;
        data[i] = clamp(Math.round(r), 0, 255);
        data[i + 1] = clamp(Math.round(g), 0, 255);
        data[i + 2] = clamp(Math.round(b), 0, 255);
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    ctx.strokeStyle = 'rgba(218, 184, 124, 0.38)';
    ctx.lineWidth = 1.6;
    for (const [aId, bId] of ROUTE_EDGES) {
      const a = NODE_BY_ID.get(aId), b = NODE_BY_ID.get(bId);
      ctx.beginPath();
      ctx.moveTo(((a.x / WORLD_RADIUS) * 0.5 + 0.5) * size, ((a.z / WORLD_RADIUS) * 0.5 + 0.5) * size);
      ctx.lineTo(((b.x / WORLD_RADIUS) * 0.5 + 0.5) * size, ((b.z / WORLD_RADIUS) * 0.5 + 0.5) * size);
      ctx.stroke();
    }
    return off;
  }

  worldToRect(wx, wz, rect) {
    return {
      x: rect.x + ((wx / WORLD_RADIUS) * 0.5 + 0.5) * rect.w,
      y: rect.y + ((wz / WORLD_RADIUS) * 0.5 + 0.5) * rect.h,
    };
  }

  drawTerminatorOverlay(ctx, world, rect, showArrows = false) {
    ctx.save();
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.r ?? 8);
    ctx.clip();

    const cxW = SUNLINE_DIR.x * world.sunlinePos, czW = SUNLINE_DIR.z * world.sunlinePos;
    const txW = -SUNLINE_DIR.z, tzW = SUNLINE_DIR.x;
    const span = WORLD_RADIUS * 2.8;
    const p1 = this.worldToRect(cxW - txW * span, czW - tzW * span, rect);
    const p2 = this.worldToRect(cxW + txW * span, czW + tzW * span, rect);

    const nVecX = (SUNLINE_DIR.x / WORLD_RADIUS) * rect.w;
    const nVecY = (SUNLINE_DIR.z / WORLD_RADIUS) * rect.h;
    const nLen = Math.hypot(nVecX, nVecY) || 1;
    const nx = nVecX / nLen, ny = nVecY / nLen;
    const far = Math.max(rect.w, rect.h) * 1.8;

    // Golden Daylight tint
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p2.x - nx * far, p2.y - ny * far); ctx.lineTo(p1.x - nx * far, p1.y - ny * far);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 162, 54, 0.28)';
    ctx.fill();

    // Deep Cobalt Polar Night tint
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p2.x + nx * far, p2.y + ny * far); ctx.lineTo(p1.x + nx * far, p1.y + ny * far);
    ctx.closePath();
    ctx.fillStyle = 'rgba(6, 19, 54, 0.50)';
    ctx.fill();

    // Fiery Terminator Rim
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = 'rgba(255, 114, 36, 0.52)'; ctx.lineWidth = showArrows ? 11 : 6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = '#ffd573'; ctx.lineWidth = showArrows ? 2.8 : 2.0; ctx.stroke();

    if (showArrows) {
      const midX = (p1.x + p2.x) * 0.5, midY = (p1.y + p2.y) * 0.5;
      const dLen = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
      const tdx = (p2.x - p1.x) / dLen, tdy = (p2.y - p1.y) / dLen;
      ctx.strokeStyle = '#ffe596'; ctx.lineWidth = 2.2;
      for (const k of [-2, -1, 1, 2]) {
        const ax = midX + tdx * k * 104, ay = midY + tdy * k * 104;
        ctx.beginPath();
        ctx.moveTo(ax - nx * 4 - tdx * 7, ay - ny * 4 - tdy * 7);
        ctx.lineTo(ax - nx * 16, ay - ny * 16);
        ctx.lineTo(ax - nx * 4 + tdx * 7, ay - ny * 4 + tdy * 7);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawMinimap(ctx, world, w) {
    const size = 174, x = w - size - 20, y = 18;
    const rect = { x, y, w: size, h: size, r: 10 };

    ctx.save();
    panelBox(ctx, x - 3, y - 3, size + 6, size + 28, 14, 'rgba(7, 16, 36, 0.84)', 'rgba(255, 194, 102, 0.52)', 1.5);
    ctx.save();
    roundRect(ctx, x, y, size, size, 10);
    ctx.clip();
    ctx.drawImage(this.terrainMap, x, y, size, size);
    ctx.restore();

    this.drawTerminatorOverlay(ctx, world, rect, false);

    if (world.plannedRoute.length >= 2) {
      ctx.beginPath();
      world.plannedRoute.forEach((pt, i) => {
        const p = this.worldToRect(pt.x, pt.z, rect);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = 'rgba(255, 206, 92, 0.92)'; ctx.lineWidth = 2.4; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
    }

    for (const v of world.vents) {
      const p = this.worldToRect(v.x, v.z, rect);
      ctx.fillStyle = '#3ef0d4'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    for (const lm of world.landmarks) {
      const p = this.worldToRect(lm.x, lm.z, rect);
      if (!world.customWaypoint && world.activeTargetLandmark === lm.index) {
        ctx.beginPath(); ctx.arc(p.x, p.y, 8 + Math.sin(world.elapsed * 5) * 1.4, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 212, 102, 0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.fillStyle = lm.lit ? '#ffd366' : '#6ae4ff'; ctx.strokeStyle = '#071329'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, lm.lit ? 5 : 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    const cp = this.worldToRect(world.crawler.x, world.crawler.z, rect);
    ctx.fillStyle = '#ffb347'; ctx.strokeStyle = '#09152c'; ctx.lineWidth = 1.5;
    ctx.fillRect(cp.x - 4, cp.y - 4, 8, 8); ctx.strokeRect(cp.x - 4, cp.y - 4, 8, 8);

    const actor = getActivePosition(world);
    const ap = this.worldToRect(actor.x, actor.z, rect);
    ctx.save();
    ctx.translate(ap.x, ap.y);
    ctx.rotate(world.mode === 'vehicle' ? world.crawler.yaw : world.explorer.yaw);
    ctx.beginPath(); ctx.moveTo(7.5, 0); ctx.lineTo(-4.5, -4.5); ctx.lineTo(-2.5, 0); ctx.lineTo(-4.5, 4.5); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#061124'; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = '#ffe2a6'; ctx.textAlign = 'left'; ctx.fillText('SUNLINE RADAR', x + 6, y + size + 16);
    ctx.fillStyle = '#7de6ff'; ctx.textAlign = 'right'; ctx.fillText('[M] MAP', x + size - 6, y + size + 16);
    ctx.restore();
  }

  drawMissionTracker(ctx, world) {
    const x = 20, y = 18, w = 276, h = 166;
    ctx.save();
    panelBox(ctx, x, y, w, h, 12, 'rgba(7, 16, 36, 0.82)', 'rgba(255, 194, 102, 0.48)');

    ctx.fillStyle = '#ffbe55'; ctx.font = `800 13px ${FONT_UI}`; ctx.textAlign = 'left';
    ctx.fillText('SUNLINE EXPEDITION', x + 14, y + 23);
    ctx.fillStyle = '#fff3d6'; ctx.font = `800 13px ${FONT_MONO}`; ctx.textAlign = 'right';
    ctx.fillText(`${world.beaconsLit} / 5 LIT`, x + w - 14, y + 23);

    ctx.fillStyle = 'rgba(255, 194, 102, 0.25)'; ctx.fillRect(x + 14, y + 32, w - 28, 1);

    const actor = getActivePosition(world);
    for (let i = 0; i < world.landmarks.length; i++) {
      const lm = world.landmarks[i];
      const ry = y + 52 + i * 21;
      const isTarget = !world.customWaypoint && world.activeTargetLandmark === i && !lm.lit;

      ctx.beginPath(); ctx.arc(x + 21, ry - 4, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = lm.lit ? '#ffd366' : isTarget ? '#ff8b3d' : 'rgba(116, 178, 224, 0.35)';
      ctx.fill();
      if (isTarget) { ctx.strokeStyle = '#ffe7a6'; ctx.lineWidth = 1.3; ctx.stroke(); }

      ctx.textAlign = 'left';
      ctx.font = isTarget ? `700 12px ${FONT_UI}` : `600 11.5px ${FONT_UI}`;
      ctx.fillStyle = lm.lit ? 'rgba(255, 226, 162, 0.72)' : isTarget ? '#ffffff' : 'rgba(202, 222, 246, 0.72)';
      ctx.fillText(`${lm.code}  ${lm.name}`, x + 32, ry);

      ctx.textAlign = 'right'; ctx.font = `700 11px ${FONT_MONO}`;
      if (lm.lit) { ctx.fillStyle = '#ffd366'; ctx.fillText('LIT', x + w - 14, ry); }
      else {
        const dist = Math.round(Math.hypot(lm.beaconX - actor.x, lm.beaconZ - actor.z));
        ctx.fillStyle = isTarget ? '#7ce8ff' : 'rgba(156, 186, 220, 0.65)';
        ctx.fillText(`${dist}m`, x + w - 14, ry);
      }
    }

    const targetLm = world.landmarks[world.activeTargetLandmark];
    const directive = world.phase === 'victory' ? 'ALL SOLAR BEACONS RESTORED'
      : targetLm.climbRequired && !targetLm.lit ? `PARK & CLIMB ${targetLm.name} ON FOOT` : `ROUTE TO ${targetLm.name}`;
    panelBox(ctx, x + 10, y + h - 24, w - 20, 18, 5, 'rgba(255, 190, 88, 0.14)', null);
    ctx.fillStyle = '#ffe099'; ctx.font = `700 10.5px ${FONT_MONO}`; ctx.textAlign = 'center';
    ctx.fillText(directive, x + w * 0.5, y + h - 11.5);
    ctx.restore();
  }

  drawCompassRibbon(ctx, world, w) {
    const bw = 340, bh = 44, x = (w - bw) * 0.5, y = 18;
    ctx.save();
    panelBox(ctx, x, y, bw, bh, 10, 'rgba(7, 16, 36, 0.78)', 'rgba(255, 194, 102, 0.42)', 1.4);

    const actor = getActivePosition(world);
    const camYaw = world.camera.yaw;
    const target = world.customWaypoint ?? world.landmarks[world.activeTargetLandmark];
    const tx = target.beaconX ?? target.x, tz = target.beaconZ ?? target.z;
    const targetAngle = Math.atan2(tz - actor.z, tx - actor.x);
    const targetDist = Math.round(Math.hypot(tx - actor.x, tz - actor.z));

    ctx.save();
    ctx.beginPath(); ctx.rect(x + 12, y + 2, bw - 24, 24); ctx.clip();
    const cardinals = [
      ['E', 0], ['SE', Math.PI * 0.25], ['S', Math.PI * 0.5], ['SW', Math.PI * 0.75],
      ['W', Math.PI], ['NW', -Math.PI * 0.75], ['N', -Math.PI * 0.5], ['NE', -Math.PI * 0.25],
    ];
    for (const [label, ang] of cardinals) {
      let diff = ang - camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const sx = x + bw * 0.5 + diff * 125;
      if (sx < x + 10 || sx > x + bw - 10) continue;
      ctx.fillStyle = label.length === 1 ? '#ffe4aa' : 'rgba(184, 210, 242, 0.65)';
      ctx.font = `700 ${label.length === 1 ? 12 : 10}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(label, sx, y + 18);
    }

    let tDiff = targetAngle - camYaw;
    while (tDiff > Math.PI) tDiff -= Math.PI * 2;
    while (tDiff < -Math.PI) tDiff += Math.PI * 2;
    const txS = clamp(x + bw * 0.5 + tDiff * 125, x + 20, x + bw - 20);
    ctx.fillStyle = '#ffbe44';
    ctx.beginPath(); ctx.moveTo(txS, y + 6); ctx.lineTo(txS + 5.5, y + 12); ctx.lineTo(txS, y + 18); ctx.lineTo(txS - 5.5, y + 12); ctx.closePath(); ctx.fill();
    ctx.restore();

    const termDist = terminatorDistance(actor.x, actor.z, world.sunlinePos);
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'left'; ctx.fillStyle = termDist <= 0 ? '#ffc456' : '#69e2ff';
    ctx.fillText(termDist <= 0 ? `SUNLINE +${Math.round(-termDist)}m DAY` : `POLAR NIGHT ${Math.round(termDist)}m`, x + 14, y + 36);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff2d2';
    ctx.fillText(`TARGET ${targetDist}m · ROUTE ${Math.round(world.routeDistance)}m`, x + bw - 14, y + 36);
    ctx.restore();
  }

  drawBottomVitalsBar(ctx, world, w, h) {
    const bw = 640, bh = 68, x = (w - bw) * 0.5, y = h - bh - 16;
    ctx.save();
    panelBox(ctx, x, y, bw, bh, 12, 'rgba(7, 16, 36, 0.84)', 'rgba(255, 194, 102, 0.48)');

    const isVeh = world.mode === 'vehicle';
    panelBox(ctx, x + 12, y + 11, 206, 46, 8, isVeh ? 'rgba(255, 174, 66, 0.20)' : 'rgba(92, 225, 230, 0.20)', isVeh ? '#ffb84d' : '#65e4ff', 1.6);

    ctx.textAlign = 'left';
    ctx.fillStyle = isVeh ? '#ffd478' : '#8ef0ff'; ctx.font = `800 12px ${FONT_MONO}`;
    ctx.fillText(isVeh ? '[E] VEHICLE: CRAWLER' : '[E] ON FOOT: EXPLORER', x + 22, y + 30);
    ctx.fillStyle = 'rgba(226, 238, 255, 0.82)'; ctx.font = `600 10.5px ${FONT_UI}`;
    ctx.fillText(isVeh ? 'SHIFT Boost · H Lights · E Dismount' : 'SHIFT Climb · SPACE Jump · F Ignite', x + 22, y + 48);

    const gx = x + 234, gw = 248;
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = '#ffcb74'; ctx.textAlign = 'left'; ctx.fillText('THERMAL CORE', gx, y + 23);
    ctx.fillStyle = world.thermal < 28 ? '#ff6952' : '#fff0cf'; ctx.textAlign = 'right'; ctx.fillText(`${Math.round(world.thermal)}%`, gx + gw, y + 23);
    panelBox(ctx, gx, y + 27, gw, 9, 4, 'rgba(255, 255, 255, 0.12)', null);
    const tGrad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    tGrad.addColorStop(0, '#ff5f3d'); tGrad.addColorStop(1, '#ffd066');
    panelBox(ctx, gx, y + 27, Math.max(4, gw * clamp(world.thermal / 100, 0, 1)), 9, 4, tGrad, null);

    ctx.fillStyle = '#7ce7ff'; ctx.textAlign = 'left'; ctx.fillText('SOLAR CHARGE', gx, y + 50);
    ctx.fillStyle = '#dff9ff'; ctx.textAlign = 'right'; ctx.fillText(`${Math.round(world.solar)}%`, gx + gw, y + 50);
    panelBox(ctx, gx, y + 54, gw, 7, 3.5, 'rgba(255, 255, 255, 0.12)', null);
    panelBox(ctx, gx, y + 54, Math.max(4, gw * clamp(world.solar / 100, 0, 1)), 7, 3.5, '#5ee6ff', null);

    const tx = x + 500, actor = getActivePosition(world);
    const spd = Math.round(Math.abs(isVeh ? world.crawler.speed : world.explorer.speed) * 3.2);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(182, 208, 240, 0.72)'; ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillText('SPEED', tx, y + 22); ctx.fillText('ELEV', tx + 72, y + 22);
    ctx.fillStyle = '#fff5db'; ctx.font = `800 18px ${FONT_MONO}`;
    ctx.fillText(`${spd}`, tx, y + 44); ctx.fillText(`${Math.round(actor.y)}m`, tx + 72, y + 44);
    ctx.fillStyle = 'rgba(182, 208, 240, 0.72)'; ctx.font = `600 10px ${FONT_MONO}`;
    ctx.fillText('KM/H', tx, y + 58); ctx.fillText(`CAIRNS ${world.cairnsSynced}/5`, tx + 52, y + 58);
    ctx.restore();
  }

  drawInteractAndToast(ctx, world, w, h) {
    if (world.interactHint && world.phase === 'playing' && !world.mapOpen) {
      const pw = 340, ph = 38, px = (w - pw) * 0.5, py = h - 130;
      ctx.save();
      panelBox(ctx, px, py, pw, ph, 9, 'rgba(10, 22, 46, 0.88)', '#ffca64', 1.8);
      const ign = world.landmarks.find((lm) => lm.igniting && !lm.lit);
      if (ign) panelBox(ctx, px + 3, py + 3, (pw - 6) * ign.igniteProgress, ph - 6, 6, 'rgba(255, 184, 64, 0.34)', null);
      ctx.fillStyle = '#ffebb8'; ctx.font = `800 13px ${FONT_MONO}`; ctx.textAlign = 'center';
      ctx.fillText(world.interactHint, w * 0.5, py + 23.5);
      ctx.restore();
    }

    if (world.toastTimer > 0 && world.toastText && !world.mapOpen) {
      ctx.save();
      ctx.globalAlpha = clamp(world.toastTimer / 0.5, 0, 1);
      ctx.font = `700 12px ${FONT_MONO}`;
      const tw = Math.min(520, ctx.measureText(world.toastText).width + 32);
      panelBox(ctx, (w - tw) * 0.5, 72, tw, 28, 7, 'rgba(10, 22, 46, 0.86)', 'rgba(255, 200, 102, 0.55)', 1.2);
      ctx.fillStyle = '#ffe5a3'; ctx.textAlign = 'center'; ctx.fillText(world.toastText, w * 0.5, 90);
      ctx.restore();
    }
  }

  drawFullWorldMap(ctx, world, w, h) {
    const panelW = Math.min(1040, w - 72), panelH = Math.min(600, h - 64);
    const px = (w - panelW) * 0.5, py = (h - panelH) * 0.5;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 12, 28, 0.52)';
    ctx.fillRect(0, 0, w, h);
    panelBox(ctx, px, py, panelW, panelH, 16, 'rgba(8, 18, 40, 0.94)', 'rgba(255, 198, 102, 0.65)', 2);

    ctx.fillStyle = '#ffca64'; ctx.font = `800 16px ${FONT_UI}`; ctx.textAlign = 'left';
    ctx.fillText('SUNLINE  ·  OPEN-WORLD CARTOGRAPHY & ROUTE PLANNER', px + 24, py + 32);
    ctx.fillStyle = '#7ce7ff'; ctx.font = `700 12px ${FONT_MONO}`; ctx.textAlign = 'right';
    ctx.fillText('[M] CLOSE MAP  ·  CLICK ANY LANDMARK OR TERRAIN TO REROUTE', px + panelW - 24, py + 31);

    const mapSize = panelH - 72;
    const mapRect = { x: px + 22, y: py + 50, w: mapSize, h: mapSize, r: 10 };
    this.fullMapRect = mapRect;

    ctx.save();
    roundRect(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 10);
    ctx.clip();
    ctx.drawImage(this.terrainMap, mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    ctx.strokeStyle = 'rgba(170, 212, 255, 0.14)'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const gx = mapRect.x + (mapRect.w / 6) * i, gy = mapRect.y + (mapRect.h / 6) * i;
      ctx.beginPath(); ctx.moveTo(gx, mapRect.y); ctx.lineTo(gx, mapRect.y + mapRect.h);
      ctx.moveTo(mapRect.x, gy); ctx.lineTo(mapRect.x + mapRect.w, gy); ctx.stroke();
    }
    ctx.restore();

    this.drawTerminatorOverlay(ctx, world, mapRect, true);

    ctx.save();
    roundRect(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 10);
    ctx.clip();

    const drawTag = (text, tx, ty, right, fg, bd) => {
      ctx.font = `800 10.5px ${FONT_MONO}`;
      const tw = ctx.measureText(text).width + 14;
      const bx = right ? tx - tw : tx;
      panelBox(ctx, bx, ty - 14, tw, 19, 5, 'rgba(7, 16, 36, 0.80)', bd, 1);
      ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.fillText(text, bx + 7, ty - 1);
    };
    drawTag('DAYLIGHT · SOLAR RECHARGE', mapRect.x + 12, mapRect.y + 24, false, '#ffd984', 'rgba(255, 196, 92, 0.55)');
    drawTag('POLAR NIGHT · FREEZE DRAIN', mapRect.x + mapRect.w - 12, mapRect.y + 24, true, '#7ce8ff', 'rgba(92, 224, 255, 0.45)');
    drawTag('FROZEN POLAR SEA', mapRect.x + mapRect.w - 12, mapRect.y + mapRect.h - 10, true, '#8ad8ff', 'rgba(92, 194, 255, 0.35)');

    // Road network & completed legs
    ctx.strokeStyle = 'rgba(255, 214, 142, 0.34)'; ctx.lineWidth = 2.2;
    for (const [aId, bId] of ROUTE_EDGES) {
      const a = this.worldToRect(NODE_BY_ID.get(aId).x, NODE_BY_ID.get(aId).z, mapRect);
      const b = this.worldToRect(NODE_BY_ID.get(bId).x, NODE_BY_ID.get(bId).z, mapRect);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let i = 0; i < world.landmarks.length - 1; i++) {
      if (world.landmarks[i].lit && world.landmarks[i + 1].lit) {
        const a = this.worldToRect(world.landmarks[i].x, world.landmarks[i].z, mapRect);
        const b = this.worldToRect(world.landmarks[i + 1].x, world.landmarks[i + 1].z, mapRect);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(255, 208, 86, 0.78)'; ctx.lineWidth = 3.8; ctx.stroke();
      }
    }

    // Active planned route
    if (world.plannedRoute.length >= 2) {
      ctx.beginPath();
      world.plannedRoute.forEach((pt, i) => {
        const p = this.worldToRect(pt.x, pt.z, mapRect);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = 'rgba(255, 194, 68, 0.45)'; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = '#fff0b2'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.stroke(); ctx.setLineDash([]);
    }

    for (const v of world.vents) {
      const p = this.worldToRect(v.x, v.z, mapRect);
      ctx.fillStyle = '#38f0d4'; ctx.beginPath();
      ctx.moveTo(p.x, p.y - 5.5); ctx.lineTo(p.x + 5.5, p.y); ctx.lineTo(p.x, p.y + 5.5); ctx.lineTo(p.x - 5.5, p.y);
      ctx.closePath(); ctx.fill();
    }
    for (const c of world.cairns) {
      const p = this.worldToRect(c.x, c.z, mapRect);
      ctx.fillStyle = c.synced ? '#ffd873' : '#ff9852'; ctx.beginPath();
      ctx.moveTo(p.x, p.y - 5.5); ctx.lineTo(p.x + 5, p.y + 4.5); ctx.lineTo(p.x - 5, p.y + 4.5);
      ctx.closePath(); ctx.fill();
    }

    for (const lm of world.landmarks) {
      const p = this.worldToRect(lm.x, lm.z, mapRect);
      const isTarget = !world.customWaypoint && world.activeTargetLandmark === lm.index;
      if (isTarget) {
        ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.strokeStyle = '#ffcf5c'; ctx.lineWidth = 2.4; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = lm.lit ? '#ffd366' : isTarget ? '#ff8b3d' : '#2ec8ff'; ctx.fill();
      ctx.strokeStyle = '#071329'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#071329'; ctx.font = `800 10px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.fillText(lm.code, p.x, p.y + 3.5);

      const lbl = `${lm.name}${lm.lit ? ' [LIT]' : ''}`;
      ctx.font = `700 11px ${FONT_UI}`;
      const lw = ctx.measureText(lbl).width + 14;
      const lx = clamp(p.x - lw * 0.5, mapRect.x + 8, mapRect.x + mapRect.w - lw - 8);
      const ly = p.y > mapRect.y + mapRect.h - 46 ? p.y - 30 : p.y + 13;
      panelBox(ctx, lx, ly, lw, 19, 5, 'rgba(7, 16, 36, 0.88)', lm.lit ? 'rgba(255, 211, 102, 0.65)' : 'rgba(104, 216, 255, 0.55)', 1.1);
      ctx.fillStyle = lm.lit ? '#ffe399' : '#e6f6ff'; ctx.textAlign = 'center'; ctx.fillText(lbl, lx + lw * 0.5, ly + 13.5);
    }

    if (world.customWaypoint) {
      const wp = this.worldToRect(world.customWaypoint.x, world.customWaypoint.z, mapRect);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(wp.x, wp.y, 8, 0, Math.PI * 2); ctx.stroke();
    }

    const cp = this.worldToRect(world.crawler.x, world.crawler.z, mapRect);
    ctx.fillStyle = '#ffb84d'; ctx.strokeStyle = '#071329'; ctx.lineWidth = 2;
    ctx.fillRect(cp.x - 6, cp.y - 6, 12, 12); ctx.strokeRect(cp.x - 6, cp.y - 6, 12, 12);

    const actor = getActivePosition(world);
    const ap = this.worldToRect(actor.x, actor.z, mapRect);
    ctx.save(); ctx.translate(ap.x, ap.y); ctx.rotate(world.mode === 'vehicle' ? world.crawler.yaw : world.explorer.yaw);
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-4, 0); ctx.lineTo(-7, 7); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#071329'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();

    panelBox(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 10, null, 'rgba(255, 200, 104, 0.55)', 1.6);

    // Right Telemetry Sidebar
    const sx = mapRect.x + mapRect.w + 22, sw = px + panelW - sx - 22, sy = mapRect.y;
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffd173'; ctx.font = `800 13px ${FONT_MONO}`;
    ctx.fillText('TERMINATOR TELEMETRY', sx, sy + 18);

    const termPct = clamp((world.sunlinePos - TERMINATOR_CONFIG.minPos) / (TERMINATOR_CONFIG.maxPos - TERMINATOR_CONFIG.minPos), 0, 1);
    const barGrad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
    barGrad.addColorStop(0, '#ffae42'); barGrad.addColorStop(clamp(termPct, 0.05, 0.95), '#ff7834'); barGrad.addColorStop(1, '#102b60');
    panelBox(ctx, sx, sy + 28, sw, 14, 6, barGrad, 'rgba(255, 224, 152, 0.55)', 1.2);

    ctx.fillStyle = 'rgba(220, 236, 255, 0.85)'; ctx.font = `600 11.5px ${FONT_MONO}`;
    ctx.fillText(`SUNLINE SWEEP: ${TERMINATOR_CONFIG.sweepSpeed.toFixed(1)} m/s WEST`, sx, sy + 60);
    ctx.fillText(`ACTIVE ROUTE:  ${Math.round(world.routeDistance)} m`, sx, sy + 80);
    ctx.fillText(`MODE:          ${world.mode === 'vehicle' ? 'BRASS CRAWLER' : 'ON FOOT'}`, sx, sy + 100);
    ctx.fillText(`THERMAL/SOLAR: ${Math.round(world.thermal)}% / ${Math.round(world.solar)}%`, sx, sy + 120);

    ctx.fillStyle = 'rgba(255, 198, 102, 0.25)'; ctx.fillRect(sx, sy + 136, sw, 1);
    ctx.fillStyle = '#ffd173'; ctx.font = `800 13px ${FONT_MONO}`; ctx.fillText('SOLAR BEACON LANDMARKS', sx, sy + 160);

    for (let i = 0; i < world.landmarks.length; i++) {
      const lm = world.landmarks[i], cy = sy + 172 + i * 50;
      const isTarget = !world.customWaypoint && world.activeTargetLandmark === i;
      panelBox(
        ctx, sx, cy, sw, 43, 8,
        lm.lit ? 'rgba(255, 204, 88, 0.16)' : isTarget ? 'rgba(255, 138, 60, 0.22)' : 'rgba(255, 255, 255, 0.05)',
        lm.lit ? 'rgba(255, 212, 102, 0.65)' : isTarget ? '#ffb44d' : 'rgba(130, 186, 238, 0.24)', 1.2,
      );
      ctx.fillStyle = lm.lit ? '#ffe296' : '#ffffff'; ctx.font = `700 12px ${FONT_UI}`; ctx.textAlign = 'left';
      ctx.fillText(`${lm.code}  ${lm.name}`, sx + 12, cy + 18);
      ctx.fillStyle = 'rgba(196, 218, 245, 0.78)'; ctx.font = `600 10.5px ${FONT_UI}`;
      ctx.fillText(`${lm.subtitle}${lm.climbRequired ? ' · Climb On Foot' : ''}`, sx + 12, cy + 34);
      ctx.textAlign = 'right'; ctx.font = `800 11px ${FONT_MONO}`;
      ctx.fillStyle = lm.lit ? '#ffd366' : isTarget ? '#7ce8ff' : 'rgba(160, 192, 228, 0.75)';
      ctx.fillText(lm.lit ? 'IGNITED' : isTarget ? 'ROUTED' : 'UNLIT', sx + sw - 12, cy + 25);
    }

    const ly = sy + mapSize - 58;
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255, 198, 102, 0.25)'; ctx.fillRect(sx, ly - 10, sw, 1);
    const legend = [
      ['#ffd366', 'Lit Solar Beacon'], ['#2ec8ff', 'Unlit Beacon'],
      ['#38f0d4', 'Geothermal Vent (+Heat)'], ['#ff9852', 'Signal Cairn (+Daylight)'],
      ['#ffb84d', 'Brass Crawler'], ['#ffffff', 'Explorer Position'],
    ];
    ctx.font = `600 11px ${FONT_UI}`;
    legend.forEach(([col, text], idx) => {
      const lx = sx + (idx % 2) * (sw * 0.52), itemY = ly + 10 + Math.floor(idx / 2) * 19;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(lx + 5, itemY - 4, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(225, 238, 255, 0.88)'; ctx.fillText(text, lx + 15, itemY);
    });
    ctx.restore();
  }

  handleMapClick(world, clientX, clientY) {
    if (!world.mapOpen || !this.fullMapRect) return false;
    const bounds = this.canvas.getBoundingClientRect();
    const x = ((clientX - bounds.left) / bounds.width) * this.canvas.width;
    const y = ((clientY - bounds.top) / bounds.height) * this.canvas.height;
    const r = this.fullMapRect;
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return false;

    const wx = (((x - r.x) / r.w) * 2 - 1) * WORLD_RADIUS;
    const wz = (((y - r.y) / r.h) * 2 - 1) * WORLD_RADIUS;
    for (const lm of world.landmarks) {
      if (Math.hypot(lm.x - wx, lm.z - wz) < 42) { setTargetLandmark(world, lm.index); return true; }
    }
    setCustomWaypoint(world, wx, wz);
    return true;
  }

  render(world) {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (world.phase === 'title') return;

    if (world.thermal < 35 && world.phase === 'playing') {
      const frost = clamp((35 - world.thermal) / 35, 0, 1) * 0.45;
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.35, w * 0.5, h * 0.5, w * 0.68);
      g.addColorStop(0, 'rgba(60, 190, 255, 0)');
      g.addColorStop(1, `rgba(74, 196, 255, ${frost.toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (world.beaconFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 210, 110, ${(world.beaconFlash * 0.24).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (world.mapOpen) { this.drawFullWorldMap(ctx, world, w, h); return; }

    this.drawMissionTracker(ctx, world);
    if (world.phase !== 'victory') this.drawCompassRibbon(ctx, world, w);
    this.drawMinimap(ctx, world, w);
    this.drawBottomVitalsBar(ctx, world, w, h);
    this.drawInteractAndToast(ctx, world, w, h);
  }
}
