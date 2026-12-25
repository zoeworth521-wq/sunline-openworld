// Core open-world simulation state for SUNLINE v3: Terminator, tri-mode traversal, route modes, airships, convoy & beacons.
import { EXPLORER_CONFIG, GLIDER_CONFIG, MAIN_EXPEDITION_ORDER, SEA_LEVEL, SUNLINE_DIR, TERMINATOR_CONFIG, VEHICLE_CONFIG, WORLD_RADIUS } from './config.js';
import { createGeothermalVents, createLandmarks, createOutposts, createSignalCairns, findNearestInteractable } from './landmarks.js';
import { clamp, lerp, mulberry32 } from './random.js';
import { isInsideWorldBounds, planRoutePoints, surfaceHeight, surfaceNormal } from './terrain.js';

export function terminatorDistance(x, z, sunlinePos) { return x * SUNLINE_DIR.x + z * SUNLINE_DIR.z - sunlinePos; }
export function daylightFactorAt(x, z, sunlinePos) { const hw = TERMINATOR_CONFIG.twilightHalfWidth, t = clamp((terminatorDistance(x, z, sunlinePos) + hw) / (2 * hw), 0, 1); return 1 - t * t * (3 - 2 * t); }

function createWildlife(seed) {
  const rand = mulberry32(seed + 7711);
  const birds = Array.from({ length: 24 }, (_, i) => ({ cx: -210 + (i % 6) * 110 + (rand() - 0.5) * 40, cz: -140 + Math.floor(i / 6) * 95 + (rand() - 0.5) * 40, alt: 46 + rand() * 34, radius: 26 + rand() * 34, speed: 0.24 + rand() * 0.22, phase: rand() * 6.28 }));
  const caribou = Array.from({ length: 14 }, (_, i) => { const cal = i >= 8, x = cal ? 92 + (rand() - 0.5) * 60 : -224 + (rand() - 0.5) * 65, z = cal ? 136 + (rand() - 0.5) * 55 : 148 + (rand() - 0.5) * 48; return { x, z, yaw: rand() * 6.28, homeX: x, homeZ: z, phase: rand() * 6.28 }; });
  const airships = [
    { name: 'Helios I', cx: -62, cz: 8, alt: 58, rx: 38, rz: 24, speed: 0.14, phase: 0.4, x: -42, y: 58, z: 14, yaw: -0.6 },
    { name: 'Borealis II', cx: 128, cz: -170, alt: 76, rx: 30, rz: 22, speed: 0.16, phase: 2.1, x: 118, y: 76, z: -172, yaw: 0.5 },
    { name: 'Aurora III', cx: 344, cz: -72, alt: 74, rx: 28, rz: 24, speed: 0.15, phase: 4.2, x: 326, y: 80, z: -96, yaw: -0.4 },
  ];
  return { birds, caribou, airships, convoy: { x: -48, y: surfaceHeight(-48, 32), z: 32, yaw: -0.50, t: 0.35 } };
}
function updateLivingActors(w) {
  const t = w.elapsed;
  for (const sh of w.wildlife.airships) { const a = t * sh.speed + sh.phase; sh.x = sh.cx + Math.cos(a) * sh.rx; sh.z = sh.cz + Math.sin(a) * sh.rz; sh.y = sh.alt + Math.sin(t * 0.65 + sh.phase) * 2.4; sh.yaw = Math.atan2(Math.cos(a) * sh.rz, -Math.sin(a) * sh.rx); }
  const cv = w.wildlife.convoy, s = 0.5 + 0.5 * Math.sin(t * 0.085), nx = lerp(-154, -24, s), nz = lerp(90, 19, s);
  cv.x = nx; cv.z = nz; cv.y = surfaceHeight(nx, nz); cv.yaw = Math.cos(t * 0.085) >= 0 ? -0.50 : 2.64;
}

export function createWorldState(seed = 1) {
  const sx = -268, sz = 150, sy = surfaceHeight(sx, sz);
  const world = {
    seed, phase: 'title', elapsed: 0, sunlinePos: TERMINATOR_CONFIG.initialPos, mode: 'vehicle', routeMode: 'fast',
    mapOpen: false, headlightsOn: true, activeTargetLandmark: 0, customWaypoint: null, plannedRoute: [], routeDistance: 0,
    thermal: 94, solar: 96, beaconsLit: 0, outpostsFound: 1, cairnsSynced: 0, ventsFound: 0, distanceTraveled: 0,
    auroraSurge: 0, beaconFlash: 0, toastText: '', toastTimer: 0, interactHint: null, audioEvents: [],
    crawler: { x: sx, y: sy, z: sz, yaw: -0.48, pitch: 0, roll: 0, speed: 0, vx: 0, vz: 0, steer: 0, treadPhase: 0, boosting: false, dishAngle: 0 },
    explorer: { x: sx - 3.2, y: sy, z: sz + 1.8, yaw: -0.48, vy: 0, speed: 0, bank: 0, pitch: 0, stridePhase: 0, grounded: true, cranking: false },
    camera: { yaw: -0.48, pitch: 0.24, distance: 15.5, x: sx - 14, y: sy + 7, z: sz + 8, lookX: sx + 8, lookY: sy + 2.5, lookZ: sz - 4, override: null },
    landmarks: createLandmarks(), outposts: createOutposts(), vents: createGeothermalVents(), cairns: createSignalCairns(), wildlife: createWildlife(seed),
  };
  updateLivingActors(world); rebuildActiveRoute(world); return world;
}

export function pushToast(w, text, dur = 3.0) { w.toastText = text; w.toastTimer = dur; }
export function getActivePosition(w) { return w.mode === 'vehicle' ? w.crawler : w.explorer; }
export function toggleRouteMode(w) { w.routeMode = w.routeMode === 'fast' ? 'thermal' : 'fast'; rebuildActiveRoute(w); pushToast(w, w.routeMode === 'thermal' ? 'ROUTE: THERMAL OASIS DETOUR' : 'ROUTE: DIRECT RIDGE SPRINT'); return w.routeMode; }
export function selectNextUnlitLandmark(w) { for (const idx of MAIN_EXPEDITION_ORDER) if (!w.landmarks[idx].lit) { w.activeTargetLandmark = idx; w.customWaypoint = null; rebuildActiveRoute(w); return idx; } return w.activeTargetLandmark; }
export function setTargetLandmark(w, idx) { if (idx < 0 || idx >= w.landmarks.length) return; w.activeTargetLandmark = idx; w.customWaypoint = null; rebuildActiveRoute(w); pushToast(w, `ROUTE LOCKED: ${w.landmarks[idx].name}`); }
export function setCustomWaypoint(w, x, z) { w.customWaypoint = { x: clamp(x, -WORLD_RADIUS + 25, WORLD_RADIUS - 25), z: clamp(z, -WORLD_RADIUS + 25, WORLD_RADIUS - 25) }; rebuildActiveRoute(w); pushToast(w, 'CUSTOM EXPEDITION PIN SET'); }

export function rebuildActiveRoute(w) {
  const a = getActivePosition(w), t = w.customWaypoint ?? w.landmarks[w.activeTargetLandmark], tx = t.beaconX ?? t.x, tz = t.beaconZ ?? t.z;
  let pts;
  if (w.routeMode === 'thermal' && Math.hypot(tx - a.x, tz - a.z) > 110) {
    let bestStop = null, bestScore = Infinity;
    for (const st of [...w.outposts, ...w.vents]) {
      const d1 = Math.hypot(st.x - a.x, st.z - a.z), d2 = Math.hypot(tx - st.x, tz - st.z), dir = Math.hypot(tx - a.x, tz - a.z);
      if (d1 > 30 && d2 > 30 && d1 + d2 < dir * 1.48 && d1 + d2 < bestScore) { bestScore = d1 + d2; bestStop = st; }
    }
    pts = bestStop ? [...planRoutePoints(a.x, a.z, bestStop.x, bestStop.z), ...planRoutePoints(bestStop.x, bestStop.z, tx, tz).slice(1)] : planRoutePoints(a.x, a.z, tx, tz);
  } else pts = planRoutePoints(a.x, a.z, tx, tz);
  w.plannedRoute = pts; let tot = 0; for (let i = 0; i < pts.length - 1; i++) tot += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); w.routeDistance = tot;
}

export function toggleVehicleMode(w) {
  if (w.phase !== 'playing') return false;
  if (w.mode === 'glider') { w.mode = 'foot'; w.explorer.bank = 0; pushToast(w, 'GLIDER FOLDED'); return true; }
  if (w.mode === 'vehicle') {
    const c = w.crawler, side = c.yaw - 1.5708, ex = c.x + Math.cos(side) * 3.8, ez = c.z + Math.sin(side) * 3.8;
    Object.assign(w.explorer, { x: ex, z: ez, y: surfaceHeight(ex, ez), yaw: c.yaw, vy: 0, bank: 0, grounded: true, cranking: false });
    c.speed *= 0.25; c.boosting = false; w.mode = 'foot'; w.audioEvents.push('dismount'); pushToast(w, 'ON FOOT — [F] BEACONS · [G] GLIDER'); rebuildActiveRoute(w); return true;
  }
  const dist = Math.hypot(w.explorer.x - w.crawler.x, w.explorer.z - w.crawler.z);
  if (dist <= VEHICLE_CONFIG.boardRadius) { w.mode = 'vehicle'; w.explorer.cranking = false; w.audioEvents.push('mount'); pushToast(w, 'BRASS CRAWLER ENGAGED'); rebuildActiveRoute(w); return true; }
  pushToast(w, `MOVE WITHIN ${VEHICLE_CONFIG.boardRadius}m OF CRAWLER (${Math.round(dist)}m)`); return false;
}

export function toggleGliderMode(w) {
  if (w.phase !== 'playing') return false;
  if (w.mode === 'glider') { w.mode = 'foot'; w.explorer.bank = 0; w.audioEvents.push('dismount'); pushToast(w, 'SOLAR GLIDER FOLDED'); return true; }
  if (w.mode === 'vehicle') toggleVehicleMode(w);
  const e = w.explorer; e.y = Math.max(e.y + 3.2, surfaceHeight(e.x, e.z) + 3.2); e.vy = GLIDER_CONFIG.launchBoostY; e.speed = GLIDER_CONFIG.cruiseSpeed; e.grounded = false; e.cranking = false;
  w.mode = 'glider'; w.audioEvents.push('glider'); pushToast(w, 'SOLAR GLIDER DEPLOYED'); return true;
}

export function triggerInteraction(w) {
  if (w.phase !== 'playing' || w.mode === 'glider') return false;
  const a = getActivePosition(w), near = findNearestInteractable(w, a.x, a.y, a.z, EXPLORER_CONFIG.interactRadius);
  if (!near) return false;
  if (near.type === 'beacon') {
    const lm = near.item;
    if (lm.climbRequired && w.mode === 'vehicle') { pushToast(w, `PARK & PRESS [E] TO CLIMB ${lm.name}`); return false; }
    if (!lm.igniting && !lm.lit) { lm.igniting = true; if (w.mode === 'foot') w.explorer.cranking = true; w.audioEvents.push('beacon-start'); pushToast(w, `IGNITING ${lm.name}...`); return true; }
  } else if (near.type === 'cairn') { syncSignalCairn(w, near.item); return true; }
  return false;
}

export function syncSignalCairn(w, c) {
  if (c.synced) return;
  c.synced = true; w.cairnsSynced += 1; w.thermal = clamp(w.thermal + 22, 0, 100); w.solar = clamp(w.solar + 25, 0, 100);
  w.sunlinePos = clamp(w.sunlinePos + TERMINATOR_CONFIG.cairnPushback, TERMINATOR_CONFIG.minPos, TERMINATOR_CONFIG.maxPos);
  w.audioEvents.push('cairn'); pushToast(w, `CAIRN SYNCED: ${c.name}`);
}

export function completeBeaconIgnition(w, lm) {
  if (lm.lit) return;
  lm.lit = true; lm.igniting = false; lm.igniteProgress = 1; lm.discovered = true; w.beaconsLit += 1; w.explorer.cranking = false;
  w.thermal = clamp(w.thermal + 45, 0, 100); w.solar = clamp(w.solar + 50, 0, 100); w.beaconFlash = 1;
  w.sunlinePos = clamp(w.sunlinePos + TERMINATOR_CONFIG.beaconPushback, TERMINATOR_CONFIG.minPos, TERMINATOR_CONFIG.maxPos);
  if (w.beaconsLit >= w.landmarks.length) { w.phase = 'victory'; w.auroraSurge = 1; w.audioEvents.push('victory'); pushToast(w, 'ALL 5 SOLAR BEACONS LIT — SUNLINE RESTORED!', 6); }
  else { w.audioEvents.push('beacon-lit'); pushToast(w, `${lm.name} LIT (${w.beaconsLit}/5)`, 4); selectNextUnlitLandmark(w); }
}

function updateCrawler(w, inp, dt) {
  const c = w.crawler, thr = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0), st = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  c.boosting = Boolean(inp.boost && thr > 0 && w.solar > 3);
  const top = c.boosting ? VEHICLE_CONFIG.boostSpeed : VEHICLE_CONFIG.maxSpeed, acc = c.boosting ? VEHICLE_CONFIG.boostAccel : VEHICLE_CONFIG.accel;
  if (thr > 0) c.speed += acc * dt; else if (thr < 0) c.speed -= (c.speed > 0 ? VEHICLE_CONFIG.brakeDecel : acc * 0.65) * dt; else { c.speed -= c.speed * VEHICLE_CONFIG.drag * dt; if (Math.abs(c.speed) < 0.15) c.speed = 0; }
  c.speed = clamp(c.speed, -VEHICLE_CONFIG.reverseSpeed, top);
  if (c.boosting) w.solar = clamp(w.solar - VEHICLE_CONFIG.boostSolarDrain * dt, 0, 100);
  c.steer = lerp(c.steer, st, clamp(dt * 8, 0, 1)); c.yaw += c.steer * VEHICLE_CONFIG.turnRate * (0.45 + 0.55 * clamp(Math.abs(c.speed) / 10, 0, 1)) * (c.speed < -0.5 ? -1 : 1) * dt;
  const fx = Math.cos(c.yaw), fz = Math.sin(c.yaw), nx = c.x + fx * c.speed * dt, nz = c.z + fz * c.speed * dt;
  if (isInsideWorldBounds(nx, nz)) { const ny = surfaceHeight(nx, nz), sd = Math.max(0.01, Math.hypot(nx - c.x, nz - c.z)); if ((ny - c.y) / sd <= VEHICLE_CONFIG.maxSlope && !(ny <= SEA_LEVEL + 0.15 && nx > 345)) { w.distanceTraveled += sd; c.x = nx; c.z = nz; c.y = ny; } else c.speed *= 0.4; } else c.speed *= 0.25;
  const n = surfaceNormal(c.x, c.z); c.pitch = lerp(c.pitch, clamp(-(n.x * fx + n.z * fz) * 0.9, -0.42, 0.42), clamp(dt * 7, 0, 1)); c.roll = lerp(c.roll, clamp((n.x * -fz + n.z * fx) * 0.9, -0.36, 0.36), clamp(dt * 7, 0, 1));
  c.treadPhase += c.speed * dt * 0.85; c.dishAngle += dt * (1.2 + Math.abs(c.speed) * 0.04); c.vx = fx * c.speed; c.vz = fz * c.speed;
  Object.assign(w.explorer, { x: c.x, y: c.y + 1.2, z: c.z, yaw: c.yaw });
}

function updateExplorer(w, inp, dt) {
  const e = w.explorer, mf = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0), mr = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), fx = Math.cos(w.camera.yaw), fz = Math.sin(w.camera.yaw);
  let dx = fx * mf - fz * mr, dz = fz * mf + fx * mr; const mag = Math.hypot(dx, dz);
  if (mag > 0.01) { dx /= mag; dz /= mag; let diff = Math.atan2(dz, dx) - e.yaw; while (diff > Math.PI) diff -= 6.283; while (diff < -Math.PI) diff += 6.283; e.yaw += diff * clamp(dt * 12, 0, 1); e.speed = lerp(e.speed, inp.boost ? EXPLORER_CONFIG.sprintSpeed : EXPLORER_CONFIG.walkSpeed, clamp(dt * 10, 0, 1)); e.cranking = false; } else e.speed = lerp(e.speed, 0, clamp(dt * 12, 0, 1));
  const nx = e.x + Math.cos(e.yaw) * e.speed * dt, nz = e.z + Math.sin(e.yaw) * e.speed * dt;
  if (isInsideWorldBounds(nx, nz)) { const ng = surfaceHeight(nx, nz), sd = Math.max(0.01, Math.hypot(nx - e.x, nz - e.z)); if ((ng - e.y) / sd <= EXPLORER_CONFIG.maxSlope) { w.distanceTraveled += sd; e.x = nx; e.z = nz; } }
  if (inp.jump && e.grounded) { e.vy = EXPLORER_CONFIG.jumpSpeed; e.grounded = false; }
  e.vy -= EXPLORER_CONFIG.gravity * dt; e.y += e.vy * dt; const gY = surfaceHeight(e.x, e.z); if (e.y <= gY) { e.y = gY; e.vy = 0; e.grounded = true; }
  e.bank = lerp(e.bank, 0, clamp(dt * 8, 0, 1));
  if (e.grounded && e.speed > 1.2) { const pv = Math.floor(e.stridePhase / Math.PI); e.stridePhase += e.speed * dt * 0.92; if (Math.floor(e.stridePhase / Math.PI) !== pv) w.audioEvents.push('footstep'); }
}

function updateGlider(w, inp, dt) {
  const e = w.explorer, st = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), bst = Boolean(inp.boost && w.solar > 2);
  e.yaw += st * GLIDER_CONFIG.turnRate * dt; e.bank = lerp(e.bank, st * 0.45, clamp(dt * 6, 0, 1)); e.speed = lerp(e.speed, bst ? GLIDER_CONFIG.boostSpeed : GLIDER_CONFIG.cruiseSpeed, clamp(dt * 3.5, 0, 1));
  if (bst) w.solar = clamp(w.solar - GLIDER_CONFIG.solarDrain * dt, 0, 100);
  let up = daylightFactorAt(e.x, e.z, w.sunlinePos) * GLIDER_CONFIG.dayLiftBonus;
  for (const v of w.vents) if (Math.hypot(v.x - e.x, v.z - e.z) < 36) up = Math.max(up, GLIDER_CONFIG.updraftLift);
  for (const lm of w.landmarks) if (lm.lit && Math.hypot(lm.x - e.x, lm.z - e.z) < 48) up = Math.max(up, GLIDER_CONFIG.updraftLift * 0.85);
  e.vy = lerp(e.vy, up - GLIDER_CONFIG.baseSink + (inp.forward ? -1.8 : inp.backward ? 1.5 : 0), clamp(dt * 2.8, 0, 1)); e.pitch = clamp(e.vy * 0.03, -0.25, 0.25);
  const nx = e.x + Math.cos(e.yaw) * e.speed * dt, nz = e.z + Math.sin(e.yaw) * e.speed * dt;
  if (isInsideWorldBounds(nx, nz)) { w.distanceTraveled += Math.hypot(nx - e.x, nz - e.z); e.x = nx; e.z = nz; }
  e.y += e.vy * dt; const gY = surfaceHeight(e.x, e.z);
  if (e.y <= gY + 0.35) { e.y = gY; e.vy = 0; e.grounded = true; e.bank = 0; e.pitch = 0; w.mode = 'foot'; w.audioEvents.push('footstep'); pushToast(w, 'TOUCHDOWN — ON FOOT'); }
}

function updateThermalAndDiscovery(w, dt) {
  const a = getActivePosition(w), day = daylightFactorAt(a.x, a.z, w.sunlinePos); let oasis = false;
  for (const lm of w.landmarks) { const d = Math.hypot(lm.x - a.x, lm.z - a.z); if (d < 85 && !lm.discovered) { lm.discovered = true; pushToast(w, `DISCOVERED: ${lm.name}`); } if (lm.lit && d < 50) oasis = true; }
  for (const op of w.outposts) if (Math.hypot(op.x - a.x, op.z - a.z) < 34) { oasis = true; if (!op.discovered) { op.discovered = true; w.outpostsFound += 1; w.audioEvents.push('vent'); pushToast(w, `OUTPOST: ${op.name.toUpperCase()}`); } }
  for (const v of w.vents) if (Math.hypot(v.x - a.x, v.z - a.z) < v.radius) { oasis = true; if (!v.discovered) { v.discovered = true; w.ventsFound += 1; w.audioEvents.push('vent'); pushToast(w, `UPDRAFT: ${v.name}`); } }
  for (const c of w.cairns) if (!c.synced && Math.hypot(c.x - a.x, c.z - a.z) < 12) syncSignalCairn(w, c);
  if (oasis) { w.thermal = clamp(w.thermal + EXPLORER_CONFIG.oasisThermalGain * dt, 0, 100); w.solar = clamp(w.solar + 8 * dt, 0, 100); }
  else if (day > 0.42) { w.thermal = clamp(w.thermal + EXPLORER_CONFIG.dayThermalGain * day * dt, 0, 100); w.solar = clamp(w.solar + EXPLORER_CONFIG.daySolarGain * day * dt, 0, 100); }
  else w.thermal = clamp(w.thermal - (w.mode === 'vehicle' ? VEHICLE_CONFIG.nightThermalDrain : EXPLORER_CONFIG.nightThermalDrain) * (1 - day) * dt, 0, 100);
  for (const lm of w.landmarks) if (lm.igniting && !lm.lit) { lm.igniteProgress = clamp(lm.igniteProgress + dt / EXPLORER_CONFIG.igniteDuration, 0, 1); if (lm.igniteProgress >= 1) completeBeaconIgnition(w, lm); }
  const near = findNearestInteractable(w, a.x, a.y, a.z, EXPLORER_CONFIG.interactRadius);
  if (w.mode === 'glider') w.interactHint = '[G] FOLD GLIDER · RIDE THERMAL UPDRAFTS';
  else if (near && near.type === 'beacon') w.interactHint = near.item.igniting ? `IGNITING ${near.item.name} — ${Math.round(near.item.igniteProgress * 100)}%` : near.item.climbRequired && w.mode === 'vehicle' ? `[E] DISMOUNT TO CLIMB ${near.item.name}` : `[F] IGNITE ${near.item.name} BEACON`;
  else if (near && near.type === 'cairn') w.interactHint = `[F] SYNC ${near.item.name.toUpperCase()}`;
  else if (w.mode === 'foot' && Math.hypot(w.explorer.x - w.crawler.x, w.explorer.z - w.crawler.z) <= VEHICLE_CONFIG.boardRadius) w.interactHint = '[E] BOARD CRAWLER · [G] DEPLOY GLIDER';
  else w.interactHint = null;
  if (w.thermal <= 0 && w.phase === 'playing') { w.phase = 'frozen'; w.audioEvents.push('freeze'); pushToast(w, 'THERMAL CORE DEPLETED — [R] RELAUNCH', 6); }
}

function updateCamera(w, dt) {
  if (w.camera.override) { Object.assign(w.camera, w.camera.override); return; }
  const a = getActivePosition(w), cam = w.camera, fYaw = w.mode === 'vehicle' ? w.crawler.yaw : w.mode === 'glider' ? w.explorer.yaw : cam.yaw;
  if (w.mode !== 'foot') { let d = fYaw - cam.yaw; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; if (w.mode === 'glider' || Math.abs(w.crawler.speed) > 1.5) cam.yaw += d * clamp(dt * 2.2, 0, 1); }
  cam.distance = lerp(cam.distance, w.mode === 'glider' ? 12.5 : w.mode === 'vehicle' ? (w.crawler.boosting ? 17.5 : 15) : 8.8, clamp(dt * 4.5, 0, 1));
  const hz = Math.cos(cam.pitch) * cam.distance, vt = Math.sin(cam.pitch) * cam.distance + (w.mode === 'vehicle' ? 3.8 : 2.8);
  const dx = a.x - Math.cos(cam.yaw) * hz, dz = a.z - Math.sin(cam.yaw) * hz, dy = Math.max(a.y + vt, surfaceHeight(dx, dz) + 2.2), sm = clamp(dt * 7.5, 0, 1), ld = w.mode === 'vehicle' ? 18 : w.mode === 'glider' ? 14 : 9;
  cam.x = lerp(cam.x, dx, sm); cam.y = lerp(cam.y, dy, sm); cam.z = lerp(cam.z, dz, sm);
  cam.lookX = lerp(cam.lookX, a.x + Math.cos(cam.yaw) * ld, sm); cam.lookY = lerp(cam.lookY, a.y + (w.mode === 'vehicle' ? 3.4 : 2), sm); cam.lookZ = lerp(cam.lookZ, a.z + Math.sin(cam.yaw) * ld, sm);
}

export function stepWorld(w, inp, rawDt) {
  const dt = clamp(rawDt, 0, 0.05); w.audioEvents.length = 0;
  if (w.toastTimer > 0) w.toastTimer = Math.max(0, w.toastTimer - dt);
  if (w.beaconFlash > 0) w.beaconFlash = Math.max(0, w.beaconFlash - dt * 0.7);
  if (w.phase === 'title') { w.elapsed += dt; updateLivingActors(w); w.camera.yaw = -0.52 + Math.sin(w.elapsed * 0.14) * 0.12; updateCamera(w, dt); return; }
  if (w.phase === 'playing') {
    w.elapsed += dt; updateLivingActors(w); w.sunlinePos = clamp(w.sunlinePos - TERMINATOR_CONFIG.sweepSpeed * dt, TERMINATOR_CONFIG.minPos, TERMINATOR_CONFIG.maxPos);
    if (!w.mapOpen) { if (w.mode === 'vehicle') updateCrawler(w, inp, dt); else if (w.mode === 'glider') updateGlider(w, inp, dt); else updateExplorer(w, inp, dt); updateThermalAndDiscovery(w, dt); }
    if (Math.floor(w.elapsed * 4) !== Math.floor((w.elapsed - dt) * 4)) rebuildActiveRoute(w);
  } else if (w.phase === 'victory') { w.elapsed += dt; updateLivingActors(w); w.auroraSurge = lerp(w.auroraSurge, 1, clamp(dt * 1.5, 0, 1)); }
  updateCamera(w, dt);
}
