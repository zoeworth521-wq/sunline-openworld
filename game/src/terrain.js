// Continuous procedural terrain heightfield, road corridors, viaduct deck, climbable ramps, and biome classification.

import { LANDMARK_SPECS, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, WORLD_RADIUS } from './config.js';
import { clamp, fbm2D, lerp, smoothstep } from './random.js';

const NODE_BY_ID = new Map(ROUTE_NODES.map((n) => [n.id, n]));

const ROAD_SEGMENTS = ROUTE_EDGES.map(([aId, bId]) => {
  const a = NODE_BY_ID.get(aId);
  const b = NODE_BY_ID.get(bId);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  return { a, b, dx, dz, lenSq, len: Math.sqrt(lenSq) };
});

// Viaduct bridge span runs from (-158, 92) through (-90, 55) to (-22, 18).
export const VIADUCT_SPAN = Object.freeze({
  ax: -158,
  az: 92,
  bx: -22,
  bz: 18,
  deckY: 22.8,
  halfWidth: 7.8,
});

// Observatory switchback climb ramp connects staging terrace (54, -118) to summit terrace (82, -135).
export const OBSERVATORY_RAMP = Object.freeze({
  ax: 54,
  az: -118,
  ay: 31.5,
  bx: 82,
  bz: -135,
  by: 42.6,
  halfWidth: 5.5,
});

export function pointToSegmentDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  }
  const cx = ax + dx * t;
  const cz = az + dz * t;
  const ex = px - cx;
  const ez = pz - cz;
  return { distSq: ex * ex + ez * ez, t, cx, cz };
}

export function roadProximity(x, z) {
  let minSq = Infinity;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const seg = ROAD_SEGMENTS[i];
    const t = clamp(((x - seg.a.x) * seg.dx + (z - seg.a.z) * seg.dz) / seg.lenSq, 0, 1);
    const cx = seg.a.x + seg.dx * t;
    const cz = seg.a.z + seg.dz * t;
    const ex = x - cx;
    const ez = z - cz;
    const dSq = ex * ex + ez * ez;
    if (dSq < minSq) minSq = dSq;
  }
  const dist = Math.sqrt(minSq);
  return 1 - smoothstep(4.2, 11.5, dist);
}

// Evaluates raw natural alpine-polar ground height (excludes elevated viaduct bridge deck).
export function rawGroundHeight(x, z) {
  const nBroad = fbm2D((x + 900) * 0.0042, (z - 400) * 0.0042, 4);
  const nRidge = 1 - Math.abs(fbm2D((x - 320) * 0.0075, (z + 650) * 0.0075, 3) * 2 - 1);
  const nDetail = fbm2D((x + 120) * 0.022, (z + 240) * 0.022, 3);

  let h = 11.5 + nBroad * 22 + Math.pow(nRidge, 2.2) * 24 + (nDetail - 0.5) * 4.2;

  // Dramatic peripheral mountain walls on far West/North/South framing the horizon.
  const westRim = smoothstep(-280, -470, x) * 44;
  const northRim = smoothstep(-180, -440, z) * 42 * (1 - smoothstep(220, 390, x));
  const southRim = smoothstep(210, 440, z) * 34 * (1 - smoothstep(230, 380, x));
  h += westRim + northRim + southRim;

  // Eastern polar sea coastline: dramatic drop to frozen sea ice beyond x ~ 358.
  const coastCurve = 356 + Math.sin(z * 0.011) * 24 + Math.cos(z * 0.024) * 10;
  const coastDrop = smoothstep(coastCurve - 34, coastCurve + 18, x);
  h = lerp(h, SEA_LEVEL, coastDrop);

  // Carve the central Glacial Gorge running NNW-SSE beneath the Fractured Viaduct (-90, 55).
  const gx = x + 90;
  const gz = z - 55;
  // Gorge axis perpendicular to viaduct direction (-0.879, 0.478) -> along (0.478, 0.879)
  const gorgeAcross = gx * 0.879 - gz * 0.478;
  const gorgeAlong = gx * 0.478 + gz * 0.879;
  const gorgeWobble = Math.sin(gorgeAlong * 0.018) * 14;
  const gorgeDist = Math.abs(gorgeAcross - gorgeWobble);
  const gorgeMask = (1 - smoothstep(14, 52, gorgeDist)) * (1 - smoothstep(125, 220, Math.abs(gorgeAlong)));
  h = lerp(h, 3.2 + nDetail * 1.4, gorgeMask * 0.92);

  // Sculpt the 5 landmark architectural plateaus so every monument sits cleanly grounded.
  // 01 Solar Spire plateau (-295, 165) -> y = 26.5
  {
    const d = Math.hypot(x - LANDMARK_SPECS[0].x, z - LANDMARK_SPECS[0].z);
    const m = 1 - smoothstep(22, 62, d);
    h = lerp(h, 26.5, m);
  }
  // 03 Frozen Observatory peak (85, -145) -> summit y = 42.6, lower staging terrace (54, -118) -> y = 31.5
  {
    const dSummit = Math.hypot(x - 88, z + 146);
    const mSummit = 1 - smoothstep(26, 68, dSummit);
    h = lerp(h, 42.6, mSummit);

    const dPad = Math.hypot(x - 54, z + 118);
    const mPad = 1 - smoothstep(14, 34, dPad);
    h = lerp(h, 31.5, mPad);

    // Smooth climbable switchback ramp blending staging terrace up to observatory deck.
    const r = pointToSegmentDistSq(x, z, OBSERVATORY_RAMP.ax, OBSERVATORY_RAMP.az, OBSERVATORY_RAMP.bx, OBSERVATORY_RAMP.bz);
    const rDist = Math.sqrt(r.distSq);
    const rMask = 1 - smoothstep(OBSERVATORY_RAMP.halfWidth, OBSERVATORY_RAMP.halfWidth + 10, rDist);
    const rampY = lerp(OBSERVATORY_RAMP.ay, OBSERVATORY_RAMP.by, smoothstep(0.05, 0.95, r.t));
    h = lerp(h, rampY, rMask * 0.94);
  }
  // 04 Geothermal Cistern caldera (115, 140) -> sunken basin y = 10.6 with volcanic ring rim y = 28.5
  {
    const dCaldera = Math.hypot(x - 115, z - 140);
    const basinMask = 1 - smoothstep(26, 46, dCaldera);
    const rimRing = Math.exp(-Math.pow((dCaldera - 54) / 14, 2));
    // Keep entry and exit road corridors breached through the caldera rim.
    const roadOpen = roadProximity(x, z);
    h += rimRing * 14 * (1 - roadOpen * 0.85);
    h = lerp(h, 10.4, basinMask);
  }
  // 05 Coastal Radio Lighthouse cliff headland (325, -20) -> bold cliff plateau y = 35.5
  {
    const dCape = Math.hypot(x - 320, z + 18);
    const mCape = 1 - smoothstep(26, 62, dCape);
    h = lerp(h, 35.5, mCape);
    const dApproach = Math.hypot(x - 286, z + 10);
    const mApproach = 1 - smoothstep(18, 44, dApproach);
    h = lerp(h, 33.8, mApproach * 0.85);
  }

  // Keep the entire Fractured Viaduct span & approaches cleanly below deckY so snow never clips the roadway.
  const vCheck = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz);
  const vDist = Math.sqrt(vCheck.distSq);
  if (vDist < 28 && vCheck.t > 0.04 && vCheck.t < 0.96) {
    const clearMask = (1 - smoothstep(10, 28, vDist)) * smoothstep(0.04, 0.14, vCheck.t) * (1 - smoothstep(0.86, 0.96, vCheck.t));
    h = lerp(h, 4.2 + nDetail * 1.2, clearMask);
  }
  if (vDist < 26 && (vCheck.t <= 0.12 || vCheck.t >= 0.88)) {
    const abMask = 1 - smoothstep(9.5, 26, vDist);
    h = lerp(h, VIADUCT_SPAN.deckY - 0.15, abMask);
  } else if (vDist >= 26) {
    const road = roadProximity(x, z);
    if (road > 0.02) {
      const smoothRef = 17.0 + nBroad * 15.0;
      h = lerp(h, clamp(lerp(h, smoothRef, 0.25), 11, 37), road * 0.45);
    }
  }

  return h < 0.05 ? SEA_LEVEL : h;
}

// Returns true if (x, z) lies directly on the Fractured Viaduct bridge roadway.
export function isOnViaductDeck(x, z) {
  const res = pointToSegmentDistSq(x, z, VIADUCT_SPAN.ax, VIADUCT_SPAN.az, VIADUCT_SPAN.bx, VIADUCT_SPAN.bz);
  return res.t > 0.01 && res.t < 0.99 && res.distSq <= VIADUCT_SPAN.halfWidth * VIADUCT_SPAN.halfWidth;
}

// Effective walkable/drivable surface height including the elevated Fractured Viaduct roadway.
export function surfaceHeight(x, z) {
  const ground = rawGroundHeight(x, z);
  if (isOnViaductDeck(x, z)) {
    return Math.max(ground, VIADUCT_SPAN.deckY);
  }
  return ground;
}

export function surfaceNormal(x, z) {
  const e = 1.6;
  const hL = surfaceHeight(x - e, z);
  const hR = surfaceHeight(x + e, z);
  const hD = surfaceHeight(x, z - e);
  const hU = surfaceHeight(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return { x: nx * inv, y: ny * inv, z: nz * inv };
}

export function classifyBiome(x, z, y, slope) {
  if (y <= SEA_LEVEL + 0.18) return 'sea-ice';
  const dCaldera = Math.hypot(x - 115, z - 140);
  if (dCaldera < 28 && y < 11.4) return 'thermal-pool';
  if (roadProximity(x, z) > 0.45) return 'road';
  if (slope > 0.46) return 'cliff';
  if (y > 37) return 'glacier';
  return 'snow';
}

export function isInsideWorldBounds(x, z) {
  return Math.abs(x) < WORLD_RADIUS - 18 && Math.abs(z) < WORLD_RADIUS - 18;
}

// Shortest-path route finder across the road graph from start (sx, sz) to target (tx, tz).
export function planRoutePoints(sx, sz, tx, tz) {
  // Find nearest graph node to start and target.
  let startIdx = 0;
  let endIdx = 0;
  let bestS = Infinity;
  let bestE = Infinity;
  for (let i = 0; i < ROUTE_NODES.length; i++) {
    const n = ROUTE_NODES[i];
    const ds = Math.hypot(n.x - sx, n.z - sz);
    const de = Math.hypot(n.x - tx, n.z - tz);
    if (ds < bestS) {
      bestS = ds;
      startIdx = i;
    }
    if (de < bestE) {
      bestE = de;
      endIdx = i;
    }
  }

  // If direct line is very short, go straight.
  if (Math.hypot(tx - sx, tz - sz) < 75) {
    return [{ x: sx, z: sz }, { x: tx, z: tz }];
  }

  // Build adjacency list and run Dijkstra.
  const idToIndex = new Map(ROUTE_NODES.map((n, idx) => [n.id, idx]));
  const adj = ROUTE_NODES.map(() => []);
  for (const [aId, bId] of ROUTE_EDGES) {
    const ai = idToIndex.get(aId);
    const bi = idToIndex.get(bId);
    const w = Math.hypot(ROUTE_NODES[ai].x - ROUTE_NODES[bi].x, ROUTE_NODES[ai].z - ROUTE_NODES[bi].z);
    adj[ai].push({ to: bi, w });
    adj[bi].push({ to: ai, w });
  }

  const dist = new Array(ROUTE_NODES.length).fill(Infinity);
  const prev = new Array(ROUTE_NODES.length).fill(-1);
  const visited = new Array(ROUTE_NODES.length).fill(false);
  dist[startIdx] = 0;

  for (let iter = 0; iter < ROUTE_NODES.length; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < ROUTE_NODES.length; i++) {
      if (!visited[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === endIdx) break;
    visited[u] = true;
    for (const edge of adj[u]) {
      const cand = dist[u] + edge.w;
      if (cand < dist[edge.to]) {
        dist[edge.to] = cand;
        prev[edge.to] = u;
      }
    }
  }

  const path = [];
  let cur = endIdx;
  while (cur !== -1) {
    path.push({ x: ROUTE_NODES[cur].x, z: ROUTE_NODES[cur].z });
    cur = prev[cur];
  }
  path.reverse();

  const out = [{ x: sx, z: sz }];
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (i === 0 && Math.hypot(p.x - sx, p.z - sz) < 28 && path.length > 1) continue;
    out.push(p);
  }
  const last = out[out.length - 1];
  if (Math.hypot(last.x - tx, last.z - tz) > 8) {
    out.push({ x: tx, z: tz });
  }
  return out;
}

// Densifies polyline points for smooth 3D glowing route ribbons following terrainHeight.
export function sampleRouteRibbon(waypoints, stepMeters = 9) {
  const samples = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(segLen / stepMeters));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = lerp(a.x, b.x, t);
      const z = lerp(a.z, b.z, t);
      samples.push({ x, y: surfaceHeight(x, z) + 0.42, z });
    }
  }
  const end = waypoints[waypoints.length - 1];
  if (end) {
    samples.push({ x: end.x, y: surfaceHeight(end.x, end.z) + 0.42, z: end.z });
  }
  return samples;
}
