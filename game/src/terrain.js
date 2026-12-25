// Multi-biome heightfield, emerald canyon river, viaduct deck, observatory ramp, and Dijkstra route planner.
import { LANDMARK_SPECS, OUTPOST_SPECS, RIVER_LEVEL, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL } from './config.js';
import { clamp, fbm2D, lerp, smoothstep } from './random.js';

const NODE_BY_ID = new Map(ROUTE_NODES.map((n) => [n.id, n]));
const ROAD_SEGMENTS = ROUTE_EDGES.map(([aId, bId]) => { const a = NODE_BY_ID.get(aId), b = NODE_BY_ID.get(bId), dx = b.x - a.x, dz = b.z - a.z; return { a, b, dx, dz, lenSq: dx * dx + dz * dz }; });
export const VIADUCT_SPAN = Object.freeze({ ax: -158, az: 92, bx: -22, bz: 18, deckY: 22.8, halfWidth: 7.8 });
export const OBSERVATORY_RAMP = Object.freeze({ ax: 54, az: -118, ay: 31.5, bx: 82, bz: -135, by: 42.6, halfWidth: 5.5 });

export function pointToSegmentDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 1e-6 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  const ex = px - (ax + dx * t), ez = pz - (az + dz * t);
  return { distSq: ex * ex + ez * ez, t };
}
export function roadProximity(x, z) {
  let minSq = Infinity;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i], t = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.lenSq, 0, 1);
    const ex = x - (s.a.x + s.dx * t), ez = z - (s.a.z + s.dz * t), d = ex * ex + ez * ez;
    if (d < minSq) minSq = d;
  }
  return 1 - smoothstep(4.2, 11.5, Math.sqrt(minSq));
}
export function gorgeRiverDistance(x, z) {
  const gx = x + 90, gz = z - 55, across = gx * 0.879 - gz * 0.478, along = gx * 0.478 + gz * 0.879;
  return { dist: Math.abs(across - (Math.sin(along * 0.017) * 16 + Math.cos(along * 0.009) * 8)), along };
}

export function rawGroundHeight(x, z) {
  const nB = fbm2D((x + 900) * 0.0042, (z - 400) * 0.0042, 4);
  const nR = 1 - Math.abs(fbm2D((x - 320) * 0.0075, (z + 650) * 0.0075, 3) * 2 - 1);
  const nD = fbm2D((x + 120) * 0.022, (z + 240) * 0.022, 3);
  let h = 11.8 + nB * 22 + Math.pow(nR, 2.2) * 24 + (nD - 0.5) * 4.2;
  h += smoothstep(-280, -470, x) * 46 + smoothstep(-180, -440, z) * 42 * (1 - smoothstep(220, 390, x)) + smoothstep(210, 440, z) * 34 * (1 - smoothstep(230, 380, x));
  const coast = 354 + Math.sin(z * 0.011) * 24 + Math.cos(z * 0.024) * 10;
  h = lerp(h, 0.2, smoothstep(coast - 34, coast + 18, x));
  const gr = gorgeRiverDistance(x, z);
  h = lerp(h, 2.4 + nD * 1.1, (1 - smoothstep(13, 52, gr.dist)) * (1 - smoothstep(145, 250, Math.abs(gr.along))) * 0.96);
  h = lerp(h, 26.5, 1 - smoothstep(22, 62, Math.hypot(x - LANDMARK_SPECS[0].x, z - LANDMARK_SPECS[0].z)));
  h = lerp(h, 42.6, 1 - smoothstep(26, 68, Math.hypot(x - 88, z + 146)));
  h = lerp(h, 31.5, 1 - smoothstep(15, 36, Math.hypot(x - 54, z + 118)));
  const r = pointToSegmentDistSq(x, z, OBSERVATORY_RAMP.ax, OBSERVATORY_RAMP.az, OBSERVATORY_RAMP.bx, OBSERVATORY_RAMP.bz);
  h = lerp(h, lerp(OBSERVATORY_RAMP.ay, OBSERVATORY_RAMP.by, smoothstep(0.05, 0.95, r.t)), (1 - smoothstep(OBSERVATORY_RAMP.halfWidth, OBSERVATORY_RAMP.halfWidth + 10, Math.sqrt(r.distSq))) * 0.94);
  const dCal = Math.hypot(x - 115, z - 140), rO = roadProximity(x, z);
  h += Math.exp(-Math.pow((dCal - 54) / 14, 2)) * 14 * (1 - rO * 0.85);
  h = lerp(h, 9.8, 1 - smoothstep(26, 46, dCal));
  h = lerp(h, 35.5, 1 - smoothstep(26, 62, Math.hypot(x - 320, z + 18)));
  h = lerp(h, 33.8, (1 - smoothstep(18, 44, Math.hypot(x - 286, z + 10))) * 0.85);
  for (const op of OUTPOST_SPECS) {
    const dop = Math.hypot(x - op.x, z - op.z);
    if (dop < 30) h = lerp(h, op.id === 'outpost-summit' ? 32.0 : op.id === 'outpost-cape' ? 34.0 : 21.5, (1 - smoothstep(14, 30, dop)) * 0.65);
  }
  const vc = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz), vd = Math.sqrt(vc.distSq);
  if (vd < 28 && vc.t > 0.04 && vc.t < 0.96) h = lerp(h, 2.5 + nD * 0.9, (1 - smoothstep(10, 28, vd)) * smoothstep(0.04, 0.14, vc.t) * (1 - smoothstep(0.86, 0.96, vc.t)));
  if (vd < 26 && (vc.t <= 0.12 || vc.t >= 0.88)) h = lerp(h, VIADUCT_SPAN.deckY - 0.15, 1 - smoothstep(9.5, 26, vd));
  else if (vd >= 26 && rO > 0.02) h = lerp(h, clamp(lerp(h, 17.5 + nB * 14.5, 0.25), 11, 37), rO * 0.45);
  return h < 0.22 ? 0.2 : h;
}

export function isOnViaductDeck(x, z) {
  const r = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz);
  return r.t > 0.01 && r.t < 0.99 && r.distSq <= VIADUCT_SPAN.halfWidth * VIADUCT_SPAN.halfWidth;
}
export function surfaceHeight(x, z) { const b = Math.max(rawGroundHeight(x, z), SEA_LEVEL); return isOnViaductDeck(x, z) ? Math.max(b, VIADUCT_SPAN.deckY) : b; }
export function surfaceNormal(x, z) {
  const e = 1.6, nx = surfaceHeight(x - e, z) - surfaceHeight(x + e, z), nz = surfaceHeight(x, z - e) - surfaceHeight(x, z + e), ny = 2 * e, iv = 1 / Math.hypot(nx, ny, nz);
  return { x: nx * iv, y: ny * iv, z: nz * iv };
}
export function classifyBiome(x, z, y, slope) {
  if (y <= SEA_LEVEL + 0.35 && x > 315) return 'sea';
  if (y <= RIVER_LEVEL + 0.25 && gorgeRiverDistance(x, z).dist < 32) return 'river';
  const dCal = Math.hypot(x - 115, z - 140);
  if (dCal < 28 && y < 11.4) return 'thermal-pool';
  if (roadProximity(x, z) > 0.46) return 'road';
  if (slope > 0.40) return 'cliff';
  if (dCal < 78 && y < 29) return 'oasis-meadow';
  if (x < -10 && y < 31 && z > -110) return 'alpine-meadow';
  return y > 35.5 ? 'glacier' : 'snow';
}
export function isInsideWorldBounds(x, z) { return Math.abs(x) < 482 && Math.abs(z) < 482; }

export function planRoutePoints(sx, sz, tx, tz) {
  if (Math.hypot(tx - sx, tz - sz) < 75) return [{ x: sx, z: sz }, { x: tx, z: tz }];
  let sI = 0, eI = 0, bS = Infinity, bE = Infinity;
  for (let i = 0; i < ROUTE_NODES.length; i++) {
    const n = ROUTE_NODES[i], ds = Math.hypot(n.x - sx, n.z - sz), de = Math.hypot(n.x - tx, n.z - tz);
    if (ds < bS) { bS = ds; sI = i; } if (de < bE) { bE = de; eI = i; }
  }
  const idx = new Map(ROUTE_NODES.map((n, i) => [n.id, i])), adj = ROUTE_NODES.map(() => []);
  for (const [a, b] of ROUTE_EDGES) { const ai = idx.get(a), bi = idx.get(b), w = Math.hypot(ROUTE_NODES[ai].x - ROUTE_NODES[bi].x, ROUTE_NODES[ai].z - ROUTE_NODES[bi].z); adj[ai].push({ to: bi, w }); adj[bi].push({ to: ai, w }); }
  const dist = new Array(ROUTE_NODES.length).fill(Infinity), prev = new Array(ROUTE_NODES.length).fill(-1), vis = new Array(ROUTE_NODES.length).fill(false);
  dist[sI] = 0;
  for (let it = 0; it < ROUTE_NODES.length; it++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < ROUTE_NODES.length; i++) if (!vis[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u === -1 || u === eI) break;
    vis[u] = true;
    for (const e of adj[u]) if (dist[u] + e.w < dist[e.to]) { dist[e.to] = dist[u] + e.w; prev[e.to] = u; }
  }
  const path = []; for (let c = eI; c !== -1; c = prev[c]) path.push({ x: ROUTE_NODES[c].x, z: ROUTE_NODES[c].z }); path.reverse();
  const out = [{ x: sx, z: sz }];
  for (let i = 0; i < path.length; i++) { if (i === 0 && Math.hypot(path[i].x - sx, path[i].z - sz) < 28 && path.length > 1) continue; out.push(path[i]); }
  const last = out[out.length - 1]; if (Math.hypot(last.x - tx, last.z - tz) > 8) out.push({ x: tx, z: tz });
  return out;
}
export function sampleRouteRibbon(waypoints, stepMeters = 5) {
  const out = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i], b = waypoints[i + 1], steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / stepMeters));
    for (let s = 0; s < steps; s++) { const t = s / steps, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t); out.push({ x, y: surfaceHeight(x, z) + 0.42, z }); }
  }
  const end = waypoints[waypoints.length - 1]; if (end) out.push({ x: end.x, y: surfaceHeight(end.x, end.z) + 0.42, z: end.z });
  return out;
}
