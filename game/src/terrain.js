// Multi-biome heightfield, Freeze-Thaw sea-ice/river crossings, viaduct deck, observatory ramp & Dijkstra router.
import { LANDMARK_SPECS as LS, OUTPOST_SPECS as OS, RIVER_LEVEL, ROUTE_EDGES, ROUTE_NODES as RN, SEA_LEVEL, SUNLINE_DIR } from './config.js';
import { clamp, fbm2D, lerp, smoothstep } from './random.js';

const { hypot, sin, cos, abs, max, pow, exp, sqrt, ceil } = Math;
const NBM = new Map(RN.map((n) => [n.id, n]));
const RDS = ROUTE_EDGES.map(([aId, bId]) => { const a = NBM.get(aId), b = NBM.get(bId), dx = b.x - a.x, dz = b.z - a.z; return { a, b, dx, dz, l2: dx * dx + dz * dz }; });
export const VIADUCT_SPAN = Object.freeze({ ax: -158, az: 92, bx: -22, bz: 18, deckY: 22.8, halfWidth: 7.8 });
export const OBSERVATORY_RAMP = Object.freeze({ ax: 54, az: -118, ay: 31.5, bx: 82, bz: -135, by: 42.6, halfWidth: 5.5 });

export const isWaterFrozenAt = (x, z, sunlinePos) => (x * SUNLINE_DIR.x + z * SUNLINE_DIR.z - sunlinePos) > -4;
export function pointToSegmentDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 > 1e-6 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  const ex = px - (ax + dx * t), ez = pz - (az + dz * t); return { distSq: ex * ex + ez * ez, t };
}
export function roadProximity(x, z) {
  let m = Infinity;
  for (let i = 0; i < RDS.length; i++) { const s = RDS[i], t = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.l2, 0, 1), ex = x - (s.a.x + s.dx * t), ez = z - (s.a.z + s.dz * t), d = ex * ex + ez * ez; if (d < m) m = d; }
  return 1 - smoothstep(4.2, 11.5, sqrt(m));
}
export function gorgeRiverDistance(x, z) {
  const gx = x + 90, gz = z - 55, ac = gx * 0.879 - gz * 0.478, al = gx * 0.478 + gz * 0.879;
  return { dist: abs(ac - (sin(al * 0.017) * 16 + cos(al * 0.009) * 8)), along: al };
}

export function rawGroundHeight(x, z) {
  const nB = fbm2D((x + 900) * 0.0042, (z - 400) * 0.0042, 4), nR = 1 - abs(fbm2D((x - 320) * 0.0075, (z + 650) * 0.0075, 3) * 2 - 1), nD = fbm2D((x + 120) * 0.022, (z + 240) * 0.022, 3);
  let h = 11.8 + nB * 22 + pow(nR, 2.2) * 24 + (nD - 0.5) * 4.2 + smoothstep(-280, -470, x) * 46 + smoothstep(-180, -440, z) * 42 * (1 - smoothstep(220, 390, x)) + smoothstep(210, 440, z) * 34 * (1 - smoothstep(230, 380, x));
  const co = 354 + sin(z * 0.011) * 24 + cos(z * 0.024) * 10, gr = gorgeRiverDistance(x, z);
  h = lerp(h, 0.2, smoothstep(co - 34, co + 18, x));
  h = lerp(h, 2.4 + nD * 1.1, (1 - smoothstep(13, 52, gr.dist)) * (1 - smoothstep(145, 250, abs(gr.along))) * 0.96);
  h = lerp(h, 26.5, 1 - smoothstep(22, 62, hypot(x - LS[0].x, z - LS[0].z)));
  h = lerp(h, 42.6, 1 - smoothstep(26, 68, hypot(x - 88, z + 146)));
  h = lerp(h, 31.5, 1 - smoothstep(15, 36, hypot(x - 54, z + 118)));
  const r = pointToSegmentDistSq(x, z, OBSERVATORY_RAMP.ax, OBSERVATORY_RAMP.az, OBSERVATORY_RAMP.bx, OBSERVATORY_RAMP.bz);
  h = lerp(h, lerp(OBSERVATORY_RAMP.ay, OBSERVATORY_RAMP.by, smoothstep(0.05, 0.95, r.t)), (1 - smoothstep(OBSERVATORY_RAMP.halfWidth, OBSERVATORY_RAMP.halfWidth + 10, sqrt(r.distSq))) * 0.94);
  const dC = hypot(x - 115, z - 140), rO = roadProximity(x, z);
  h += exp(-pow((dC - 54) / 14, 2)) * 14 * (1 - rO * 0.85);
  h = lerp(h, 9.8, 1 - smoothstep(26, 46, dC));
  h = lerp(h, 35.5, 1 - smoothstep(26, 62, hypot(x - 320, z + 18)));
  h = lerp(h, 33.8, (1 - smoothstep(18, 44, hypot(x - 286, z + 10))) * 0.85);
  for (const op of OS) { const d = hypot(x - op.x, z - op.z); if (d < 30) h = lerp(h, op.id === 'outpost-summit' ? 32 : op.id === 'outpost-cape' ? 34 : 21.5, (1 - smoothstep(14, 30, d)) * 0.65); }
  const vc = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz), vd = sqrt(vc.distSq);
  if (vd < 28 && vc.t > 0.04 && vc.t < 0.96) h = lerp(h, 2.5 + nD * 0.9, (1 - smoothstep(10, 28, vd)) * smoothstep(0.04, 0.14, vc.t) * (1 - smoothstep(0.86, 0.96, vc.t)));
  if (vd < 26 && (vc.t <= 0.12 || vc.t >= 0.88)) h = lerp(h, VIADUCT_SPAN.deckY - 0.15, 1 - smoothstep(9.5, 26, vd));
  else if (vd >= 26 && rO > 0.02) h = lerp(h, clamp(lerp(h, 17.5 + nB * 14.5, 0.25), 11, 37), rO * 0.45);
  return h < 0.22 ? 0.2 : h;
}

export function isOnViaductDeck(x, z) { const r = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz); return r.t > 0.01 && r.t < 0.99 && r.distSq <= VIADUCT_SPAN.halfWidth * VIADUCT_SPAN.halfWidth; }
export function isDeepOpenWater(x, z, sunlinePos = -45) {
  if (isOnViaductDeck(x, z) || isWaterFrozenAt(x, z, sunlinePos)) return false;
  const h = rawGroundHeight(x, z);
  return (h < SEA_LEVEL - 0.15 && x > 325) || (h < RIVER_LEVEL - 0.35 && gorgeRiverDistance(x, z).dist < 26);
}
export function surfaceHeight(x, z, sunlinePos = -45) {
  const raw = rawGroundHeight(x, z);
  let b = max(raw, SEA_LEVEL);
  if (isWaterFrozenAt(x, z, sunlinePos)) {
    if (raw < SEA_LEVEL && x > 315) b = max(b, SEA_LEVEL + 0.18);
    if (raw < RIVER_LEVEL && gorgeRiverDistance(x, z).dist < 30) b = max(b, RIVER_LEVEL + 0.18);
  }
  return isOnViaductDeck(x, z) ? max(b, VIADUCT_SPAN.deckY) : b;
}
export function surfaceNormal(x, z, sunlinePos = -45) {
  const e = 1.6, nx = surfaceHeight(x - e, z, sunlinePos) - surfaceHeight(x + e, z, sunlinePos), nz = surfaceHeight(x, z - e, sunlinePos) - surfaceHeight(x, z + e, sunlinePos), iv = 1 / hypot(nx, 3.2, nz);
  return { x: nx * iv, y: 3.2 * iv, z: nz * iv };
}
export function classifyBiome(x, z, y, sl) {
  if (y <= SEA_LEVEL + 0.35 && x > 315) return 'sea';
  if (y <= RIVER_LEVEL + 0.25 && gorgeRiverDistance(x, z).dist < 32) return 'river';
  const dC = hypot(x - 115, z - 140);
  if (dC < 28 && y < 11.4) return 'thermal-pool';
  if (roadProximity(x, z) > 0.46) return 'road';
  if (sl > 0.4) return 'cliff';
  if (dC < 78 && y < 29) return 'oasis-meadow';
  if (x < -10 && y < 31 && z > -110) return 'alpine-meadow';
  return y > 35.5 ? 'glacier' : 'snow';
}
export const isInsideWorldBounds = (x, z) => abs(x) < 482 && abs(z) < 482;

export function planRoutePoints(sx, sz, tx, tz) {
  if (hypot(tx - sx, tz - sz) < 75) return [{ x: sx, z: sz }, { x: tx, z: tz }];
  let sI = 0, eI = 0, bS = Infinity, bE = Infinity;
  for (let i = 0; i < RN.length; i++) { const n = RN[i], ds = hypot(n.x - sx, n.z - sz), de = hypot(n.x - tx, n.z - tz); if (ds < bS) { bS = ds; sI = i; } if (de < bE) { bE = de; eI = i; } }
  const idx = new Map(RN.map((n, i) => [n.id, i])), adj = RN.map(() => []);
  for (const [a, b] of ROUTE_EDGES) { const ai = idx.get(a), bi = idx.get(b), w = hypot(RN[ai].x - RN[bi].x, RN[ai].z - RN[bi].z); adj[ai].push({ to: bi, w }); adj[bi].push({ to: ai, w }); }
  const dist = Array(RN.length).fill(Infinity), prev = Array(RN.length).fill(-1), vis = Array(RN.length).fill(false); dist[sI] = 0;
  for (let it = 0; it < RN.length; it++) {
    let u = -1, best = Infinity; for (let i = 0; i < RN.length; i++) if (!vis[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u === -1 || u === eI) break; vis[u] = true;
    for (const e of adj[u]) if (dist[u] + e.w < dist[e.to]) { dist[e.to] = dist[u] + e.w; prev[e.to] = u; }
  }
  const path = []; for (let c = eI; c !== -1; c = prev[c]) path.push({ x: RN[c].x, z: RN[c].z }); path.reverse();
  const out = [{ x: sx, z: sz }];
  for (let i = 0; i < path.length; i++) if (!(i === 0 && hypot(path[i].x - sx, path[i].z - sz) < 28 && path.length > 1)) out.push(path[i]);
  const last = out[out.length - 1]; if (hypot(last.x - tx, last.z - tz) > 8) out.push({ x: tx, z: tz }); return out;
}
export function sampleRouteRibbon(wps, step = 5, sunlinePos = -45) {
  const out = [];
  for (let i = 0; i < wps.length - 1; i++) { const a = wps[i], b = wps[i + 1], n = max(1, ceil(hypot(b.x - a.x, b.z - a.z) / step)); for (let s = 0; s < n; s++) { const t = s / n, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t); out.push({ x, y: surfaceHeight(x, z, sunlinePos) + 0.42, z }); } }
  const e = wps[wps.length - 1]; if (e) out.push({ x: e.x, y: surfaceHeight(e.x, e.z, sunlinePos) + 0.42, z: e.z }); return out;
}