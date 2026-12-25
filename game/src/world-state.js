// Core simulation state for SUNLINE v4: smooth Day/Weather, footprints & tracks, collisions, 4-wheel suspension, winch & upgrades.
import { EXPLORER_CONFIG as EC, GLIDER_CONFIG as GC, MAIN_EXPEDITION_ORDER, ROUTE_NODES, SEA_LEVEL, SUNLINE_DIR, TERMINATOR_CONFIG as TC, VEHICLE_CONFIG as VC, WORLD_RADIUS } from './config.js';
import { buildWorldInstances } from './geometry-builder.js';
import { createGeothermalVents, createLandmarks, createOutposts, createSignalCairns, findNearestInteractable } from './landmarks.js';
import { clamp, lerp, mulberry32 } from './random.js';
import { isInsideWorldBounds, isOnViaductDeck, planRoutePoints, surfaceHeight, surfaceNormal, VIADUCT_SPAN } from './terrain.js';

const { cos, sin, hypot, abs, max, min, atan2, floor, round, sign, sqrt } = Math, TAU = 6.2831853;
let COLS = null;
const getCols = () => (COLS || (COLS = buildWorldInstances().colliders));
export const terminatorDistance = (x, z, p) => x * SUNLINE_DIR.x + z * SUNLINE_DIR.z - p;
export function daylightFactorAt(x, z, p) { const hw = TC.twilightHalfWidth, t = clamp((terminatorDistance(x, z, p) + hw) / (2 * hw), 0, 1); return 1 - t * t * (3 - 2 * t); }
export const getTimeLabel = (v) => (v < 0.28 ? 'NOON' : v < 0.72 ? 'DUSK' : 'NIGHT');
export const getWeatherLabel = (v) => (v < 0.28 ? 'CLEAR' : v < 0.72 ? 'SNOW' : 'BLIZZARD');

function mkLife(seed) {
  const rand = mulberry32(seed + 7711);
  return {
    birds: Array.from({ length: 24 }, (_, i) => ({ cx: -210 + (i % 6) * 110 + (rand() - 0.5) * 40, cz: -140 + floor(i / 6) * 95 + (rand() - 0.5) * 40, alt: 46 + rand() * 34, radius: 26 + rand() * 34, speed: 0.24 + rand() * 0.22, phase: rand() * TAU })),
    caribou: Array.from({ length: 14 }, (_, i) => { const c = i >= 8, x = c ? 92 + (rand() - 0.5) * 60 : -224 + (rand() - 0.5) * 65, z = c ? 136 + (rand() - 0.5) * 55 : 148 + (rand() - 0.5) * 48; return { x, z, yaw: rand() * TAU, homeX: x, homeZ: z, phase: rand() * TAU }; }),
    airships: [{ name: 'Helios I', cx: -62, cz: 8, alt: 58, rx: 38, rz: 24, speed: 0.14, phase: 0.4, x: -42, y: 58, z: 14, yaw: -0.6 }, { name: 'Borealis II', cx: 128, cz: -170, alt: 76, rx: 30, rz: 22, speed: 0.16, phase: 2.1, x: 118, y: 76, z: -172, yaw: 0.5 }, { name: 'Aurora III', cx: 344, cz: -72, alt: 74, rx: 28, rz: 24, speed: 0.15, phase: 4.2, x: 326, y: 80, z: -96, yaw: -0.4 }],
    convoy: { x: -48, y: surfaceHeight(-48, 32), z: 32, yaw: -0.5, t: 0.35 },
  };
}
function stepLife(w) {
  const t = w.elapsed;
  for (const sh of w.wildlife.airships) { const a = t * sh.speed + sh.phase; sh.x = sh.cx + cos(a) * sh.rx; sh.z = sh.cz + sin(a) * sh.rz; sh.y = sh.alt + sin(t * 0.65 + sh.phase) * 2.4; sh.yaw = atan2(cos(a) * sh.rz, -sin(a) * sh.rx); }
  const cv = w.wildlife.convoy, s = 0.5 + 0.5 * sin(t * 0.085); cv.x = lerp(-154, -24, s); cv.z = lerp(90, 19, s); cv.y = surfaceHeight(cv.x, cv.z); cv.yaw = cos(t * 0.085) >= 0 ? -0.5 : 2.64;
}

export function createWorldState(seed = 1) {
  const sx = -268, sz = 150, sy = surfaceHeight(sx, sz);
  const w = {
    seed, phase: 'title', elapsed: 0, sunlinePos: TC.initialPos, mode: 'vehicle', routeMode: 'fast',
    mapOpen: false, headlightsOn: true, activeTargetLandmark: 0, customWaypoint: null, plannedRoute: [], routeDistance: 0,
    thermal: 94, solar: 96, beaconsLit: 0, outpostsFound: 1, cairnsSynced: 0, ventsFound: 0, distanceTraveled: 0,
    auroraSurge: 0, beaconFlash: 0, toastText: '', toastTimer: 0, interactHint: null, audioEvents: [],
    env: { timeVal: 0.48, targetTime: 0.48, weatherVal: 0.14, targetWeather: 0.14, autoCycle: true, nextWeatherAt: 36 },
    upgrades: { torque: 0, lights: 0, lift: 0 }, trails: [], lastTrackX: sx, lastTrackZ: sz, lastFootX: sx, lastFootZ: sz, footSide: 1, colliders: getCols(),
    crawler: { x: sx, y: sy, z: sz, yaw: -0.48, pitch: 0, roll: 0, speed: 0, vx: 0, vz: 0, steer: 0, treadPhase: 0, boosting: false, dishAngle: 0 },
    explorer: { x: sx - 3.2, y: sy, z: sz + 1.8, yaw: -0.48, vy: 0, speed: 0, bank: 0, pitch: 0, stridePhase: 0, grounded: true, cranking: false },
    camera: { yaw: -0.48, pitch: 0.24, distance: 15.5, x: sx - 14, y: sy + 7, z: sz + 8, lookX: sx + 8, lookY: sy + 2.5, lookZ: sz - 4, override: null },
    landmarks: createLandmarks(), outposts: createOutposts(), vents: createGeothermalVents(), cairns: createSignalCairns(), wildlife: mkLife(seed),
  };
  stepLife(w); rebuildActiveRoute(w); return w;
}

export const pushToast = (w, t, d = 3) => { w.toastText = t; w.toastTimer = d; };
export const getActivePosition = (w) => (w.mode === 'vehicle' ? w.crawler : w.explorer);
export function cycleTimeOfDay(w) { w.env.autoCycle = false; w.env.targetTime = w.env.targetTime < 0.25 ? 0.5 : w.env.targetTime < 0.75 ? 1 : 0; pushToast(w, `TIME SHIFT: ${getTimeLabel(w.env.targetTime)}`); return w.env.targetTime; }
export function cycleWeather(w) { w.env.autoCycle = false; w.env.targetWeather = w.env.targetWeather < 0.25 ? 0.5 : w.env.targetWeather < 0.75 ? 1 : 0; pushToast(w, `WEATHER SHIFT: ${getWeatherLabel(w.env.targetWeather)}`); return w.env.targetWeather; }
export function stampTrailMark(w, x, z, yaw, kind) { w.trails.push({ x, y: surfaceHeight(x, z), z, yaw, kind, born: w.elapsed }); if (w.trails.length > 440) w.trails.shift(); }

function stepAtm(w, dt) {
  if (w.env.autoCycle) {
    w.env.targetTime = 0.5 + 0.5 * sin(w.elapsed * 0.022 - 0.1);
    if (w.elapsed >= w.env.nextWeatherAt) { w.env.nextWeatherAt = w.elapsed + 38; w.env.targetWeather = w.env.targetWeather < 0.25 ? 0.5 : w.env.targetWeather < 0.75 ? 1 : 0; }
  }
  const sT = 0.18 * dt, dT = w.env.targetTime - w.env.timeVal, sW = 0.15 * dt, dW = w.env.targetWeather - w.env.weatherVal;
  w.env.timeVal += abs(dT) <= sT ? dT : sign(dT) * sT; w.env.weatherVal += abs(dW) <= sW ? dW : sign(dW) * sW;
}

function resolveCols(nx, nz, px, pz, rad, cols) {
  let x = clamp(nx, -478, 478), z = clamp(nz, -478, 478);
  if (isOnViaductDeck(px, pz)) {
    const dx = VIADUCT_SPAN.bx - VIADUCT_SPAN.ax, dz = VIADUCT_SPAN.bz - VIADUCT_SPAN.az, l2 = dx * dx + dz * dz, ln = sqrt(l2), t = clamp(((x - VIADUCT_SPAN.ax) * dx + (z - VIADUCT_SPAN.az) * dz) / l2, 0, 1);
    if (t > 0.03 && t < 0.97) { const rx = -dz / ln, rz = dx / ln, mx = VIADUCT_SPAN.ax + dx * t, mz = VIADUCT_SPAN.az + dz * t, lat = (x - mx) * rx + (z - mz) * rz, mL = VIADUCT_SPAN.halfWidth - rad - 0.65; if (abs(lat) > mL) { const cl = clamp(lat, -mL, mL); x = mx + rx * cl; z = mz + rz * cl; } }
  }
  for (let p = 0; p < 2; p++) for (let i = 0; i < cols.length; i++) {
    const c = cols[i], dx = x - c.x, dz = z - c.z, mD = c.r + rad; if (abs(dx) >= mD || abs(dz) >= mD) continue;
    const d2 = dx * dx + dz * dz; if (d2 < mD * mD) { const d = sqrt(d2), ps = mD - d; x += (d > 1e-4 ? dx / d : 1) * ps; z += (d > 1e-4 ? dz / d : 0) * ps; }
  }
  return { x, z };
}

export function recoverCrawlerToRoad(w) {
  let best = ROUTE_NODES[0], bD = Infinity;
  for (const n of ROUTE_NODES) { const d = hypot(n.x - w.crawler.x, n.z - w.crawler.z); if (d < bD) { bD = d; best = n; } }
  Object.assign(w.crawler, { x: best.x, z: best.z, y: surfaceHeight(best.x, best.z), speed: 0, pitch: 0, roll: 0 });
  if (w.mode === 'vehicle') Object.assign(w.explorer, { x: best.x, y: w.crawler.y + 1.2, z: best.z });
  rebuildActiveRoute(w); pushToast(w, 'WINCH RECOVERY: RETURNED TO ROAD'); return true;
}
export function toggleRouteMode(w) { w.routeMode = w.routeMode === 'fast' ? 'thermal' : 'fast'; rebuildActiveRoute(w); pushToast(w, w.routeMode === 'thermal' ? 'ROUTE: THERMAL DETOUR' : 'ROUTE: DIRECT SPRINT'); return w.routeMode; }
export function selectNextUnlitLandmark(w) { for (const idx of MAIN_EXPEDITION_ORDER) if (!w.landmarks[idx].lit) { w.activeTargetLandmark = idx; w.customWaypoint = null; rebuildActiveRoute(w); return idx; } return w.activeTargetLandmark; }
export function setTargetLandmark(w, i) { if (i < 0 || i >= w.landmarks.length) return; w.activeTargetLandmark = i; w.customWaypoint = null; rebuildActiveRoute(w); pushToast(w, `ROUTE LOCKED: ${w.landmarks[i].name}`); }
export function setCustomWaypoint(w, x, z) { w.customWaypoint = { x: clamp(x, -WORLD_RADIUS + 25, WORLD_RADIUS - 25), z: clamp(z, -WORLD_RADIUS + 25, WORLD_RADIUS - 25) }; rebuildActiveRoute(w); pushToast(w, 'CUSTOM PIN SET'); }

export function rebuildActiveRoute(w) {
  const a = getActivePosition(w), t = w.customWaypoint ?? w.landmarks[w.activeTargetLandmark], tx = t.beaconX ?? t.x, tz = t.beaconZ ?? t.z;
  let pts;
  if (w.routeMode === 'thermal' && hypot(tx - a.x, tz - a.z) > 110) {
    let bS = null, bV = Infinity;
    for (const st of [...w.outposts, ...w.vents]) { const d1 = hypot(st.x - a.x, st.z - a.z), d2 = hypot(tx - st.x, tz - st.z), dr = hypot(tx - a.x, tz - a.z); if (d1 > 30 && d2 > 30 && d1 + d2 < dr * 1.48 && d1 + d2 < bV) { bV = d1 + d2; bS = st; } }
    pts = bS ? [...planRoutePoints(a.x, a.z, bS.x, bS.z), ...planRoutePoints(bS.x, bS.z, tx, tz).slice(1)] : planRoutePoints(a.x, a.z, tx, tz);
  } else pts = planRoutePoints(a.x, a.z, tx, tz);
  w.plannedRoute = pts; let tot = 0; for (let i = 0; i < pts.length - 1; i++) tot += hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); w.routeDistance = tot;
}

export function toggleVehicleMode(w) {
  if (w.phase !== 'playing') return false;
  if (w.mode === 'glider') { w.mode = 'foot'; w.explorer.bank = 0; pushToast(w, 'GLIDER FOLDED'); return true; }
  if (w.mode === 'vehicle') {
    const c = w.crawler, sd = c.yaw - 1.5708, r = resolveCols(c.x + cos(sd) * 3.8, c.z + sin(sd) * 3.8, c.x, c.z, 0.85, w.colliders);
    Object.assign(w.explorer, { x: r.x, z: r.z, y: surfaceHeight(r.x, r.z), yaw: c.yaw, vy: 0, bank: 0, grounded: true, cranking: false });
    w.lastFootX = r.x; w.lastFootZ = r.z; c.speed *= 0.25; c.boosting = false; w.mode = 'foot'; w.audioEvents.push('dismount'); pushToast(w, 'ON FOOT — [F] BEACONS · [G] GLIDER'); rebuildActiveRoute(w); return true;
  }
  const d = hypot(w.explorer.x - w.crawler.x, w.explorer.z - w.crawler.z);
  if (d <= VC.boardRadius) { w.mode = 'vehicle'; w.explorer.cranking = false; w.audioEvents.push('mount'); pushToast(w, 'BRASS CRAWLER ENGAGED'); rebuildActiveRoute(w); return true; }
  pushToast(w, `MOVE WITHIN ${VC.boardRadius}m OF CRAWLER (${round(d)}m)`); return false;
}
export function toggleGliderMode(w) {
  if (w.phase !== 'playing') return false;
  if (w.mode === 'glider') { w.mode = 'foot'; w.explorer.bank = 0; w.audioEvents.push('dismount'); pushToast(w, 'GLIDER FOLDED'); return true; }
  if (w.mode === 'vehicle') toggleVehicleMode(w);
  const e = w.explorer; e.y = max(e.y + 3.2, surfaceHeight(e.x, e.z) + 3.2); e.vy = GC.launchBoostY; e.speed = GC.cruiseSpeed; e.grounded = false; e.cranking = false;
  w.mode = 'glider'; w.audioEvents.push('glider'); pushToast(w, 'SOLAR GLIDER DEPLOYED'); return true;
}
export function triggerInteraction(w) {
  if (w.phase !== 'playing' || w.mode === 'glider') return false;
  const a = getActivePosition(w), near = findNearestInteractable(w, a.x, a.y, a.z, EC.interactRadius); if (!near) return false;
  if (near.type === 'beacon') { const lm = near.item; if (lm.climbRequired && w.mode === 'vehicle') { pushToast(w, `PARK & PRESS [E] TO CLIMB ${lm.name}`); return false; } if (!lm.igniting && !lm.lit) { lm.igniting = true; if (w.mode === 'foot') w.explorer.cranking = true; w.audioEvents.push('beacon-start'); pushToast(w, `IGNITING ${lm.name}...`); return true; } }
  else if (near.type === 'cairn') { syncSignalCairn(w, near.item); return true; }
  return false;
}
export function syncSignalCairn(w, c) { if (c.synced) return; c.synced = true; w.cairnsSynced += 1; w.upgrades.torque += 1; w.upgrades.lift += 1; w.thermal = clamp(w.thermal + 22, 0, 100); w.solar = clamp(w.solar + 25, 0, 100); w.sunlinePos = clamp(w.sunlinePos + TC.cairnPushback, TC.minPos, TC.maxPos); w.audioEvents.push('cairn'); pushToast(w, 'CAIRN SYNCED (+TORQUE & LIFT)'); }
export function completeBeaconIgnition(w, lm) {
  if (lm.lit) return; lm.lit = true; lm.igniting = false; lm.igniteProgress = 1; lm.discovered = true; w.beaconsLit += 1; w.explorer.cranking = false;
  w.thermal = clamp(w.thermal + 45, 0, 100); w.solar = clamp(w.solar + 50, 0, 100); w.beaconFlash = 1; w.sunlinePos = clamp(w.sunlinePos + TC.beaconPushback, TC.minPos, TC.maxPos);
  if (w.beaconsLit >= w.landmarks.length) { w.phase = 'victory'; w.auroraSurge = 1; w.audioEvents.push('victory'); pushToast(w, 'ALL 5 SOLAR BEACONS LIT — SUNLINE RESTORED!', 6); }
  else { w.audioEvents.push('beacon-lit'); pushToast(w, `${lm.name} LIT (${w.beaconsLit}/5)`, 4); selectNextUnlitLandmark(w); }
}

function upCrawler(w, inp, dt) {
  const c = w.crawler, thr = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0), st = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  c.boosting = Boolean(inp.boost && thr > 0 && w.solar > 3);
  const top = (c.boosting ? VC.boostSpeed : VC.maxSpeed) + w.upgrades.torque * 1.8, acc = (c.boosting ? VC.boostAccel : VC.accel) + w.upgrades.torque * 3;
  if (thr > 0) c.speed += acc * dt; else if (thr < 0) c.speed -= (c.speed > 0 ? VC.brakeDecel : acc * 0.65) * dt; else { c.speed -= c.speed * VC.drag * dt; if (abs(c.speed) < 0.15) c.speed = 0; }
  c.speed = clamp(c.speed, -VC.reverseSpeed, top); if (c.boosting) w.solar = clamp(w.solar - VC.boostSolarDrain * dt, 0, 100);
  c.steer = lerp(c.steer, st, clamp(dt * 8, 0, 1)); c.yaw += c.steer * VC.turnRate * (0.55 + 0.45 * clamp(abs(c.speed) / 10, 0, 1)) * (c.speed < -0.5 ? -1 : 1) * dt;
  const fx = cos(c.yaw), fz = sin(c.yaw), rX = c.x + fx * c.speed * dt, rZ = c.z + fz * c.speed * dt, maxS = VC.maxSlope + w.upgrades.torque * 0.04;
  let tx = rX, tz = rZ;
  if (isInsideWorldBounds(rX, rZ)) {
    const ny = surfaceHeight(rX, rZ), sd = max(0.01, hypot(rX - c.x, rZ - c.z));
    if (ny > c.y + 0.06 && (ny - c.y) / sd > maxS) { const n = surfaceNormal(c.x, c.z), sl = fx * n.z - fz * n.x; tx = c.x + n.z * sl * c.speed * dt * 0.65; tz = c.z - n.x * sl * c.speed * dt * 0.65; c.speed *= 0.88; }
    if (ny <= SEA_LEVEL + 0.18 && tx > 346) { tx = min(tx, 345.5); c.speed *= 0.72; }
  } else { tx = clamp(rX, -476, 476); tz = clamp(rZ, -476, 476); c.speed *= 0.5; }
  const res = resolveCols(tx, tz, c.x, c.z, 2.35, w.colliders); w.distanceTraveled += hypot(res.x - c.x, res.z - c.z); c.x = res.x; c.z = res.z;
  const rx = -fz, rz = fx, hFL = surfaceHeight(c.x + fx * 2.1 - rx * 1.55, c.z + fz * 2.1 - rz * 1.55), hFR = surfaceHeight(c.x + fx * 2.1 + rx * 1.55, c.z + fz * 2.1 + rz * 1.55), hRL = surfaceHeight(c.x - fx * 2.1 - rx * 1.55, c.z - fz * 2.1 - rz * 1.55), hRR = surfaceHeight(c.x - fx * 2.1 + rx * 1.55, c.z - fz * 2.1 + rz * 1.55);
  c.y = max(surfaceHeight(c.x, c.z), (hFL + hFR + hRL + hRR) * 0.25) + 0.04;
  c.pitch = lerp(c.pitch, clamp(atan2((hFL + hFR - hRL - hRR) * 0.5, 4.2), -0.4, 0.4), clamp(dt * 8, 0, 1));
  c.roll = lerp(c.roll, clamp(atan2((hFR + hRR - hFL - hRL) * 0.5, 3.1), -0.34, 0.34), clamp(dt * 8, 0, 1));
  c.treadPhase += c.speed * dt * 0.85; c.dishAngle += dt * (1.2 + abs(c.speed) * 0.04); c.vx = fx * c.speed; c.vz = fz * c.speed;
  Object.assign(w.explorer, { x: c.x, y: c.y + 1.2, z: c.z, yaw: c.yaw });
  if (hypot(c.x - w.lastTrackX, c.z - w.lastTrackZ) >= 1.45) { w.lastTrackX = c.x; w.lastTrackZ = c.z; stampTrailMark(w, c.x - rx * 1.62, c.z - rz * 1.62, c.yaw, 0); stampTrailMark(w, c.x + rx * 1.62, c.z + rz * 1.62, c.yaw, 0); }
}

function upExplorer(w, inp, dt) {
  const e = w.explorer, mf = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0), mr = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), fx = cos(w.camera.yaw), fz = sin(w.camera.yaw);
  let dx = fx * mf - fz * mr, dz = fz * mf + fx * mr; const mg = hypot(dx, dz);
  if (mg > 0.01) { dx /= mg; dz /= mg; let df = atan2(dz, dx) - e.yaw; while (df > 3.1416) df -= TAU; while (df < -3.1416) df += TAU; e.yaw += df * clamp(dt * 12, 0, 1); e.speed = lerp(e.speed, inp.boost ? EC.sprintSpeed : EC.walkSpeed, clamp(dt * 10, 0, 1)); e.cranking = false; } else e.speed = lerp(e.speed, 0, clamp(dt * 12, 0, 1));
  const rX = e.x + cos(e.yaw) * e.speed * dt, rZ = e.z + sin(e.yaw) * e.speed * dt;
  if (isInsideWorldBounds(rX, rZ)) { const ng = surfaceHeight(rX, rZ), sd = max(0.01, hypot(rX - e.x, rZ - e.z)); if (ng <= e.y + 0.08 || (ng - e.y) / sd <= EC.maxSlope) { const r = resolveCols(rX, rZ, e.x, e.z, 0.72, w.colliders); w.distanceTraveled += hypot(r.x - e.x, r.z - e.z); e.x = r.x; e.z = r.z; } }
  if (inp.jump && e.grounded) { e.vy = EC.jumpSpeed; e.grounded = false; }
  e.vy -= EC.gravity * dt; e.y += e.vy * dt; const gY = surfaceHeight(e.x, e.z); if (e.y <= gY) { e.y = gY; e.vy = 0; e.grounded = true; }
  e.bank = lerp(e.bank, 0, clamp(dt * 8, 0, 1));
  if (e.grounded && e.speed > 1.2) {
    const pv = floor(e.stridePhase / 3.1416); e.stridePhase += e.speed * dt * 0.92; if (floor(e.stridePhase / 3.1416) !== pv) w.audioEvents.push('footstep');
    if (hypot(e.x - w.lastFootX, e.z - w.lastFootZ) >= 0.95) { w.lastFootX = e.x; w.lastFootZ = e.z; w.footSide *= -1; stampTrailMark(w, e.x - sin(e.yaw) * w.footSide * 0.24, e.z + cos(e.yaw) * w.footSide * 0.24, e.yaw, 1); }
  }
}

function upGlider(w, inp, dt) {
  const e = w.explorer, st = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), bst = Boolean(inp.boost && w.solar > 2);
  e.yaw += st * GC.turnRate * dt; e.bank = lerp(e.bank, st * 0.45, clamp(dt * 6, 0, 1)); e.speed = lerp(e.speed, bst ? GC.boostSpeed : GC.cruiseSpeed, clamp(dt * 3.5, 0, 1));
  if (bst) w.solar = clamp(w.solar - GC.solarDrain * dt, 0, 100);
  let up = daylightFactorAt(e.x, e.z, w.sunlinePos) * GC.dayLiftBonus + w.upgrades.lift * 0.35;
  for (const v of w.vents) if (hypot(v.x - e.x, v.z - e.z) < 36) up = max(up, GC.updraftLift);
  for (const lm of w.landmarks) if (lm.lit && hypot(lm.x - e.x, lm.z - e.z) < 48) up = max(up, GC.updraftLift * 0.85);
  e.vy = lerp(e.vy, up - GC.baseSink + (inp.forward ? -1.8 : inp.backward ? 1.5 : 0), clamp(dt * 2.8, 0, 1)); e.pitch = clamp(e.vy * 0.03, -0.25, 0.25);
  const bw = clamp((w.env.weatherVal - 0.45) / 0.55, 0, 1) * 4.5, nx = e.x + (cos(e.yaw) * e.speed - bw) * dt, nz = e.z + (sin(e.yaw) * e.speed + bw * 0.35) * dt;
  if (isInsideWorldBounds(nx, nz)) { w.distanceTraveled += hypot(nx - e.x, nz - e.z); e.x = nx; e.z = nz; }
  e.y += e.vy * dt; const gY = surfaceHeight(e.x, e.z);
  if (e.y <= gY + 0.35) { e.y = gY; e.vy = 0; e.grounded = true; e.bank = e.pitch = 0; w.mode = 'foot'; w.lastFootX = e.x; w.lastFootZ = e.z; w.audioEvents.push('footstep'); pushToast(w, 'TOUCHDOWN — ON FOOT'); }
}

function upThermal(w, dt) {
  const a = getActivePosition(w), day = daylightFactorAt(a.x, a.z, w.sunlinePos), blz = clamp((w.env.weatherVal - 0.45) / 0.55, 0, 1); let oas = false;
  for (const lm of w.landmarks) { const d = hypot(lm.x - a.x, lm.z - a.z); if (d < 85 && !lm.discovered) { lm.discovered = true; pushToast(w, `DISCOVERED: ${lm.name}`); } if (lm.lit && d < 50) oas = true; }
  for (const op of w.outposts) if (hypot(op.x - a.x, op.z - a.z) < 34) { oas = true; if (!op.discovered) { op.discovered = true; w.outpostsFound += 1; w.upgrades.lights += 1; w.audioEvents.push('vent'); pushToast(w, `OUTPOST: ${op.name.toUpperCase()} (+LIGHTS)`); } }
  for (const v of w.vents) if (hypot(v.x - a.x, v.z - a.z) < v.radius) { oas = true; if (!v.discovered) { v.discovered = true; w.ventsFound += 1; w.audioEvents.push('vent'); pushToast(w, `UPDRAFT: ${v.name}`); } }
  for (const c of w.cairns) if (!c.synced && hypot(c.x - a.x, c.z - a.z) < 12) syncSignalCairn(w, c);
  if (oas) { w.thermal = clamp(w.thermal + EC.oasisThermalGain * dt, 0, 100); w.solar = clamp(w.solar + 8 * dt, 0, 100); }
  else if (day > 0.42 && w.env.timeVal < 0.78) { w.thermal = clamp(w.thermal + EC.dayThermalGain * day * (1 - blz * 0.45) * dt, 0, 100); w.solar = clamp(w.solar + EC.daySolarGain * day * dt, 0, 100); }
  else w.thermal = clamp(w.thermal - (w.mode === 'vehicle' ? VC.nightThermalDrain : EC.nightThermalDrain) * (1 + blz * 0.55) * (1 - day * 0.5) * dt, 0, 100);
  for (const lm of w.landmarks) if (lm.igniting && !lm.lit) { lm.igniteProgress = clamp(lm.igniteProgress + dt / EC.igniteDuration, 0, 1); if (lm.igniteProgress >= 1) completeBeaconIgnition(w, lm); }
  const near = findNearestInteractable(w, a.x, a.y, a.z, EC.interactRadius);
  w.interactHint = w.mode === 'glider' ? '[G] FOLD GLIDER · RIDE UPDRAFTS' : near && near.type === 'beacon' ? (near.item.igniting ? `IGNITING ${near.item.name} — ${round(near.item.igniteProgress * 100)}%` : near.item.climbRequired && w.mode === 'vehicle' ? `[E] DISMOUNT TO CLIMB ${near.item.name}` : `[F] IGNITE ${near.item.name}`) : near && near.type === 'cairn' ? `[F] SYNC ${near.item.name.toUpperCase()}` : w.mode === 'foot' && hypot(w.explorer.x - w.crawler.x, w.explorer.z - w.crawler.z) <= VC.boardRadius ? '[E] BOARD CRAWLER · [G] GLIDER' : null;
  if (w.thermal <= 0 && w.phase === 'playing') { w.phase = 'frozen'; w.audioEvents.push('freeze'); pushToast(w, 'THERMAL CORE DEPLETED — [R] RELAUNCH', 6); }
}

function upCam(w, dt) {
  if (w.camera.override) { Object.assign(w.camera, w.camera.override); return; }
  const a = getActivePosition(w), cm = w.camera, fY = w.mode === 'vehicle' ? w.crawler.yaw : w.mode === 'glider' ? w.explorer.yaw : cm.yaw;
  if (w.mode !== 'foot') { let d = fY - cm.yaw; while (d > 3.1416) d -= TAU; while (d < -3.1416) d += TAU; if (w.mode === 'glider' || abs(w.crawler.speed) > 1.5) cm.yaw += d * clamp(dt * 2.2, 0, 1); }
  cm.distance = lerp(cm.distance, w.mode === 'glider' ? 12.5 : w.mode === 'vehicle' ? (w.crawler.boosting ? 17.5 : 15) : 8.8, clamp(dt * 4.5, 0, 1));
  const hz = cos(cm.pitch) * cm.distance, vt = sin(cm.pitch) * cm.distance + (w.mode === 'vehicle' ? 3.8 : 2.8), dx = a.x - cos(cm.yaw) * hz, dz = a.z - sin(cm.yaw) * hz, dy = max(a.y + vt, surfaceHeight(dx, dz) + 2.2), sm = clamp(dt * 7.5, 0, 1), ld = w.mode === 'vehicle' ? 18 : w.mode === 'glider' ? 14 : 9;
  cm.x = lerp(cm.x, dx, sm); cm.y = lerp(cm.y, dy, sm); cm.z = lerp(cm.z, dz, sm);
  cm.lookX = lerp(cm.lookX, a.x + cos(cm.yaw) * ld, sm); cm.lookY = lerp(cm.lookY, a.y + (w.mode === 'vehicle' ? 3.4 : 2), sm); cm.lookZ = lerp(cm.lookZ, a.z + sin(cm.yaw) * ld, sm);
}

export function stepWorld(w, inp, rawDt) {
  const dt = clamp(rawDt, 0, 0.05); w.audioEvents.length = 0;
  if (w.toastTimer > 0) w.toastTimer = max(0, w.toastTimer - dt);
  if (w.beaconFlash > 0) w.beaconFlash = max(0, w.beaconFlash - dt * 0.7);
  if (w.phase === 'title') { w.elapsed += dt; stepLife(w); stepAtm(w, dt); w.camera.yaw = -0.52 + sin(w.elapsed * 0.14) * 0.12; upCam(w, dt); return; }
  if (w.phase === 'playing') {
    w.elapsed += dt; stepLife(w); stepAtm(w, dt); w.sunlinePos = clamp(w.sunlinePos - TC.sweepSpeed * dt, TC.minPos, TC.maxPos);
    if (!w.mapOpen) { if (w.mode === 'vehicle') upCrawler(w, inp, dt); else if (w.mode === 'glider') upGlider(w, inp, dt); else upExplorer(w, inp, dt); upThermal(w, dt); }
    if (floor(w.elapsed * 4) !== floor((w.elapsed - dt) * 4)) rebuildActiveRoute(w);
  } else if (w.phase === 'victory') { w.elapsed += dt; stepLife(w); w.auroraSurge = lerp(w.auroraSurge, 1, clamp(dt * 1.5, 0, 1)); }
  upCam(w, dt);
}