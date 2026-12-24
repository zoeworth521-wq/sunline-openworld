// Multi-biome procedural heightfield, canyon emerald river, Fractured Viaduct span,
// climbable observatory staircase, road corridors, and shortest-path expedition routing.

import { LANDMARK_SPECS, OUTPOST_SPECS, RIVER_LEVEL, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL } from './config.js';
import { clamp, fbm2D, lerp, smoothstep } from './random.js';

const NODE_BY_ID = new Map(ROUTE_NODES.map((n) => [n.id, n]));
const ROAD_SEGMENTS = ROUTE_EDGES.map(([aId, bId]) => {
  const a = NODE_BY_ID.get(aId), b = NODE_BY_ID.get(bId);
  const dx = b.x - a.x, dz = b.z - a.z;
  return { a, b, dx, dz, lenSq: dx * dx + dz * dz };
});

export const VIADUCT_SPAN = Object.freeze({
  ax: -158, az: 92, bx: -22, bz: 18, deckY: 22.8, halfWidth: 7.8,
});

export const OBSERVATORY_RAMP = Object.freeze({
  ax: 54, az: -118, ay: 31.5, bx: 82, bz: -135, by: 42.6, halfWidth: 5.5,
});

export function pointToSegmentDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 1e-6 ? clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1) : 0;
  const ex = px - (ax + dx * t), ez = pz - (az + dz * t);
  return { distSq: ex * ex + ez * ez, t };
}

export function roadProximity(x, z) {
  let minSq = Infinity;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const t = clamp(((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.lenSq, 0, 1);
    const ex = x - (s.a.x + s.dx * t), ez = z - (s.a.z + s.dz * t);
    const dSq = ex * ex + ez * ez;
    if (dSq < minSq) minSq = dSq;
  }
  return 1 - smoothstep(4.2, 11.5, Math.sqrt(minSq));
}

// Signed gorge/river centerline distance running beneath Fractured Viaduct (-90, 55) toward coast.
export function gorgeRiverDistance(x, z) {
  const gx = x + 90, gz = z - 55;
  const across = gx * 0.879 - gz * 0.478;
  const along = gx * 0.478 + gz * 0.879;
  const meander = Math.sin(along * 0.017) * 16 + Math.cos(along * 0.009) * 8;
  return { dist: Math.abs(across - meander), along };
}

export function rawGroundHeight(x, z) {
  const nBroad = fbm2D((x + 900) * 0.0042, (z - 400) * 0.0042, 4);
  const nRidge = 1 - Math.abs(fbm2D((x - 320) * 0.0075, (z + 650) * 0.0075, 3) * 2 - 1);
  const nDetail = fbm2D((x + 120) * 0.022, (z + 240) * 0.022, 3);

  let h = 11.8 + nBroad * 22 + Math.pow(nRidge, 2.2) * 24 + (nDetail - 0.5) * 4.2;

  // Dramatic peripheral alpine peaks framing the distant horizon
  h += smoothstep(-280, -470, x) * 46;
  h += smoothstep(-180, -440, z) * 42 * (1 - smoothstep(220, 390, x));
  h += smoothstep(210, 440, z) * 34 * (1 - smoothstep(230, 380, x));

  // Eastern polar sea coastline dropping cleanly below SEA_LEVEL into ocean basin
  const coastCurve = 354 + Math.sin(z * 0.011) * 24 + Math.cos(z * 0.024) * 10;
  const coastDrop = smoothstep(coastCurve - 34, coastCurve + 18, x);
  h = lerp(h, 0.2, coastDrop);

  // Carve the deep Emerald Glacial Gorge & River flowing directly under Fractured Viaduct (-90, 55)
  const gr = gorgeRiverDistance(x, z);
  const gorgeMask = (1 - smoothstep(13, 52, gr.dist)) * (1 - smoothstep(145, 250, Math.abs(gr.along)));
  h = lerp(h, 2.4 + nDetail * 1.1, gorgeMask * 0.96);

  // Landmark plateaus
  h = lerp(h, 26.5, 1 - smoothstep(22, 62, Math.hypot(x - LANDMARK_SPECS[0].x, z - LANDMARK_SPECS[0].z)));
  h = lerp(h, 42.6, 1 - smoothstep(26, 68, Math.hypot(x - 88, z + 146)));
  h = lerp(h, 31.5, 1 - smoothstep(15, 36, Math.hypot(x - 54, z + 118)));

  const r = pointToSegmentDistSq(x, z, OBSERVATORY_RAMP.ax, OBSERVATORY_RAMP.az, OBSERVATORY_RAMP.bx, OBSERVATORY_RAMP.bz);
  const rMask = 1 - smoothstep(OBSERVATORY_RAMP.halfWidth, OBSERVATORY_RAMP.halfWidth + 10, Math.sqrt(r.distSq));
  h = lerp(h, lerp(OBSERVATORY_RAMP.ay, OBSERVATORY_RAMP.by, smoothstep(0.05, 0.95, r.t)), rMask * 0.94);

  // Geothermal Cistern volcanic caldera with warm spring basin (y = 10.2)
  const dCal = Math.hypot(x - 115, z - 140);
  const roadOpen = roadProximity(x, z);
  h += Math.exp(-Math.pow((dCal - 54) / 14, 2)) * 14 * (1 - roadOpen * 0.85);
  h = lerp(h, 9.8, 1 - smoothstep(26, 46, dCal));

  // Coastal Radio Lighthouse headland cliffs
  h = lerp(h, 35.5, 1 - smoothstep(26, 62, Math.hypot(x - 320, z + 18)));
  h = lerp(h, 33.8, (1 - smoothstep(18, 44, Math.hypot(x - 286, z + 10))) * 0.85);

  // Flatten small scenic terraces under the 4 frontier outposts so cabins sit flush
  for (const op of OUTPOST_SPECS) {
    const dop = Math.hypot(x - op.x, z - op.z);
    if (dop < 30) {
      const refY = op.id === 'outpost-summit' ? 32.0 : op.id === 'outpost-cape' ? 34.0 : 21.5;
      h = lerp(h, refY, (1 - smoothstep(14, 30, dop)) * 0.65);
    }
  }

  // Keep Fractured Viaduct gorge span cleanly below deckY and blend both abutments flush
  const vCheck = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz);
  const vDist = Math.sqrt(vCheck.distSq);
  if (vDist < 28 && vCheck.t > 0.04 && vCheck.t < 0.96) {
    const cMask = (1 - smoothstep(10, 28, vDist)) * smoothstep(0.04, 0.14, vCheck.t) * (1 - smoothstep(0.86, 0.96, vCheck.t));
    h = lerp(h, 2.5 + nDetail * 0.9, cMask);
  }
  if (vDist < 26 && (vCheck.t <= 0.12 || vCheck.t >= 0.88)) {
    h = lerp(h, VIADUCT_SPAN.deckY - 0.15, 1 - smoothstep(9.5, 26, vDist));
  } else if (vDist >= 26 && roadOpen > 0.02) {
    const smoothRef = 17.5 + nBroad * 14.5;
    h = lerp(h, clamp(lerp(h, smoothRef, 0.25), 11, 37), roadOpen * 0.45);
  }

  return h < 0.22 ? 0.2 : h;
}

export function isOnViaductDeck(x, z) {
  const res = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz);
  return res.t > 0.01 && res.t < 0.99 && res.distSq <= VIADUCT_SPAN.halfWidth * VIADUCT_SPAN.halfWidth;
}

export function surfaceHeight(x, z) {
  const ground = rawGroundHeight(x, z);
  const base = Math.max(ground, SEA_LEVEL);
  if (isOnViaductDeck(x, z)) return Math.max(base, VIADUCT_SPAN.deckY);
  return base;
}

export function surfaceNormal(x, z) {
  const e = 1.6;
  const nx = surfaceHeight(x - e, z) - surfaceHeight(x + e, z);
  const nz = surfaceHeight(x, z - e) - surfaceHeight(x, z + e);
  const ny = 2 * e;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return { x: nx * inv, y: ny * inv, z: nz * inv };
}

export function classifyBiome(x, z, y, slope) {
  if (y <= SEA_LEVEL + 0.35 && x > 315) return 'sea';
  if (y <= RIVER_LEVEL + 0.25 && gorgeRiverDistance(x, z).dist < 32) return 'river';
  const dCal = Math.hypot(x - 115, z - 140);
  if (dCal < 28 && y < 11.4) return 'thermal-pool';
  if (roadProximity(x, z) > 0.46) return 'road';
  if (slope > 0.40) return 'cliff';
  // Lush moss & golden geothermal oasis ringing the caldera
  if (dCal < 78 && y < 29) return 'oasis-meadow';
  // Warm sunlit alpine pine & golden grass highlands across western & southern valleys
  if (x < -10 && y < 31 && z > -110) return 'alpine-meadow';
  if (y > 35.5) return 'glacier';
  return 'snow';
}

export function isInsideWorldBounds(x, z) {
  return Math.abs(x) < 482 && Math.abs(z) < 482;
}

export function planRoutePoints(sx, sz, tx, tz) {
  if (Math.hypot(tx - sx, tz - sz) < 75) return [{ x: sx, z: sz }, { x: tx, z: tz }];
  let startIdx = 0, endIdx = 0, bestS = Infinity, bestE = Infinity;
  for (let i = 0; i < ROUTE_NODES.length; i++) {
    const n = ROUTE_NODES[i];
    const ds = Math.hypot(n.x - sx, n.z - sz), de = Math.hypot(n.x - tx, n.z - tz);
    if (ds < bestS) { bestS = ds; startIdx = i; }
    if (de < bestE) { bestE = de; endIdx = i; }
  }
  const idToIdx = new Map(ROUTE_NODES.map((n, i) => [n.id, i]));
  const adj = ROUTE_NODES.map(() => []);
  for (const [aId, bId] of ROUTE_EDGES) {
    const ai = idToIdx.get(aId), bi = idToIdx.get(bId);
    const w = Math.hypot(ROUTE_NODES[ai].x - ROUTE_NODES[bi].x, ROUTE_NODES[ai].z - ROUTE_NODES[bi].z);
    adj[ai].push({ to: bi, w });
    adj[bi].push({ to: ai, w });
  }
  const dist = new Array(ROUTE_NODES.length).fill(Infinity);
  const prev = new Array(ROUTE_NODES.length).fill(-1);
  const vis = new Array(ROUTE_NODES.length).fill(false);
  dist[startIdx] = 0;
  for (let it = 0; it < ROUTE_NODES.length; it++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < ROUTE_NODES.length; i++) {
      if (!vis[i] && dist[i] < best) { best = dist[i]; u = i; }
    }
    if (u === -1 || u === endIdx) break;
    vis[u] = true;
    for (const e of adj[u]) {
      if (dist[u] + e.w < dist[e.to]) { dist[e.to] = dist[u] + e.w; prev[e.to] = u; }
    }
  }
  const path = [];
  for (let cur = endIdx; cur !== -1; cur = prev[cur]) path.push({ x: ROUTE_NODES[cur].x, z: ROUTE_NODES[cur].z });
  path.reverse();
  const out = [{ x: sx, z: sz }];
  for (let i = 0; i < path.length; i++) {
    if (i === 0 && Math.hypot(path[i].x - sx, path[i].z - sz) < 28 && path.length > 1) continue;
    out.push(path[i]);
  }
  const last = out[out.length - 1];
  if (Math.hypot(last.x - tx, last.z - tz) > 8) out.push({ x: tx, z: tz });
  return out;
}

export function sampleRouteRibbon(waypoints, stepMeters = 5) {
  const samples = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i], b = waypoints[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / stepMeters));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
      samples.push({ x, y: surfaceHeight(x, z) + 0.42, z });
    }
  }
  const end = waypoints[waypoints.length - 1];
  if (end) samples.push({ x: end.x, y: surfaceHeight(end.x, end.z) + 0.42, z: end.z });
  return samples;
}
