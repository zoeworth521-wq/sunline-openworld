// Procedural 3D meshes & GPU-instanced ecosystems for SUNLINE v3:
// Multi-biome terrain, depth-mapped shoreline-foam water, 5 monuments + Observatory Armillary + Cape Haven Harbor,
// log A-frame cabins, Solar Scout Airships, Polar Ice-Schooners, 600+ trees, crawler, explorer, glider & wildlife.

import { GEOTHERMAL_VENTS, LANDMARK_SPECS, OUTPOST_SPECS, RIVER_LEVEL, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, SIGNAL_CAIRNS, WORLD_RADIUS } from './config.js';
import { clamp, lerp, mulberry32 } from './random.js';
import { classifyBiome, gorgeRiverDistance, OBSERVATORY_RAMP, rawGroundHeight, roadProximity, surfaceHeight, VIADUCT_SPAN } from './terrain.js';

export class MeshBuilder {
  constructor() { this.d = []; }
  v(px, py, pz, nx, ny, nz, r, g, b, e = 0, sp = 0.25, sk = 0, ao = 1) { this.d.push(px, py, pz, nx, ny, nz, r, g, b, e, sp, sk, ao); }
  tri(a, b, c, col, m = [0, 0.25, 0, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const iv = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= iv; ny *= iv; nz *= iv;
    this.v(a[0], a[1], a[2], nx, ny, nz, col[0], col[1], col[2], m[0], m[1], m[2], m[3]);
    this.v(b[0], b[1], b[2], nx, ny, nz, col[0], col[1], col[2], m[0], m[1], m[2], m[3]);
    this.v(c[0], c[1], c[2], nx, ny, nz, col[0], col[1], col[2], m[0], m[1], m[2], m[3]);
  }
  quad(a, b, c, d, col, m = [0, 0.25, 0, 1]) { this.tri(a, b, c, col, m); this.tri(a, c, d, col, m); }
  box(cx, cy, cz, sx, sy, sz, col, m = [0, 0.35, 0, 1], yaw = 0, pitch = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5, cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const xf = (x, y, z) => [cx + (x * cp - y * sp) * cyw - z * syw, cy + x * sp + y * cp, cz + (x * cp - y * sp) * syw + z * cyw];
    const p000 = xf(-hx, -hy, -hz), p100 = xf(hx, -hy, -hz), p110 = xf(hx, hy, -hz), p010 = xf(-hx, hy, -hz);
    const p001 = xf(-hx, -hy, hz), p101 = xf(hx, -hy, hz), p111 = xf(hx, hy, hz), p011 = xf(-hx, hy, hz);
    this.quad(p001, p101, p111, p011, col, m); this.quad(p100, p000, p010, p110, col, m);
    this.quad(p101, p100, p110, p111, col, m); this.quad(p000, p001, p011, p010, col, m);
    this.quad(p011, p111, p110, p010, col, m); this.quad(p000, p100, p101, p001, col, m);
  }
  cyl(cx, y0, cz, r0, r1, y1, n, col, m = [0, 0.35, 0, 1], cap = true) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 6.2831853, a1 = ((i + 1) / n) * 6.2831853;
      const b0 = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], b1 = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const t1 = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], t0 = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      this.quad(b0, b1, t1, t0, col, m);
      if (cap && r1 > 0.02) this.tri([cx, y1, cz], t0, t1, col, m);
    }
  }
  dome(cx, cy, cz, rad, rings, segs, col, m = [0, 0.45, 0, 1], slit = -1) {
    for (let r = 0; r < rings; r++) {
      const p0 = (r / rings) * 1.570796, p1 = ((r + 1) / rings) * 1.570796;
      const y0 = cy + Math.sin(p0) * rad, y1 = cy + Math.sin(p1) * rad, r0 = Math.cos(p0) * rad, r1 = Math.cos(p1) * rad;
      for (let s = 0; s < segs; s++) {
        if (s === slit && r >= 1) continue;
        const a0 = (s / segs) * 6.2831853, a1 = ((s + 1) / segs) * 6.2831853;
        this.quad([cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0], [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1], col, m);
      }
    }
  }
  ring(cx, cy, cz, rad, tube, n, col, m, tx = 0, ty = 0) {
    const cxT = Math.cos(tx), sxT = Math.sin(tx), cyT = Math.cos(ty), syT = Math.sin(ty);
    const rot = (x, y, z) => { const y1 = y * cxT - z * sxT, z1 = y * sxT + z * cxT; return [cx + x * cyT + z1 * syT, cy + y1, cz - x * syT + z1 * cyT]; };
    const rI = rad - tube, rO = rad + tube;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 6.2831853, a1 = ((i + 1) / n) * 6.2831853, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const fi0 = rot(c0 * rI, s0 * rI, tube * 0.6), fo0 = rot(c0 * rO, s0 * rO, tube * 0.6), fo1 = rot(c1 * rO, s1 * rO, tube * 0.6), fi1 = rot(c1 * rI, s1 * rI, tube * 0.6);
      const bi0 = rot(c0 * rI, s0 * rI, -tube * 0.6), bo0 = rot(c0 * rO, s0 * rO, -tube * 0.6), bo1 = rot(c1 * rO, s1 * rO, -tube * 0.6), bi1 = rot(c1 * rI, s1 * rI, -tube * 0.6);
      this.quad(fi0, fo0, fo1, fi1, col, m); this.quad(bo0, bi0, bi1, bo1, col, m); this.quad(fo0, bo0, bo1, fo1, col, m); this.quad(bi0, fi0, fi1, bi1, col, m);
    }
  }
  f32() { return new Float32Array(this.d); }
}

const C_SNOW = [0.89, 0.92, 0.97], C_ICE = [0.74, 0.87, 0.98], C_MEAD = [0.54, 0.56, 0.27], C_OASIS = [0.25, 0.58, 0.36];
const C_CLIFF = [0.26, 0.29, 0.37], C_ROAD = [0.54, 0.46, 0.38], C_BED = [0.10, 0.23, 0.36];
const C_BRASS = [0.86, 0.63, 0.26], C_BHI = [0.98, 0.78, 0.38], C_IRON = [0.19, 0.23, 0.30], C_STONE = [0.47, 0.50, 0.57];
const C_IVORY = [0.88, 0.85, 0.78], C_CRIM = [0.86, 0.24, 0.14], C_TIMB = [0.42, 0.26, 0.15], C_GOLD = [1.0, 0.82, 0.36], C_CYAN = [0.34, 0.92, 1.0];

export function buildTerrainMesh() {
  const N = 160, step = (WORLD_RADIUS * 2) / N, hG = new Float32Array((N + 1) * (N + 1));
  for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) hG[iz * (N + 1) + ix] = rawGroundHeight(-WORLD_RADIUS + ix * step, -WORLD_RADIUS + iz * step);
  const gH = (ix, iz) => hG[clamp(iz, 0, N) * (N + 1) + clamp(ix, 0, N)];
  const mb = new MeshBuilder();
  const vt = (ix, iz) => {
    const x = -WORLD_RADIUS + ix * step, z = -WORLD_RADIUS + iz * step, y = gH(ix, iz);
    let nx = gH(ix - 1, iz) - gH(ix + 1, iz), ny = 2 * step, nz = gH(ix, iz - 1) - gH(ix, iz + 1);
    const iv = 1 / Math.hypot(nx, ny, nz); nx *= iv; ny *= iv; nz *= iv;
    const b = classifyBiome(x, z, y, 1 - ny);
    let col = C_SNOW, em = 0, sp = 0.22, sk = 0.85, ao = clamp(0.74 + (y / 62) * 0.28, 0.7, 1);
    if (b === 'sea' || b === 'river') { col = C_BED; sp = 0.18; sk = 0; ao = 0.78; }
    else if (b === 'thermal-pool') { col = [0.16, 0.72, 0.68]; em = 0.25; sp = 0.30; sk = 0; }
    else if (b === 'alpine-meadow') { const t = clamp((y - 12) / 19, 0, 1); col = [lerp(C_MEAD[0], 0.78, t * 0.55), lerp(C_MEAD[1], 0.64, t * 0.45), lerp(C_MEAD[2], 0.36, t * 0.4)]; sp = 0.14; sk = 0.15; }
    else if (b === 'oasis-meadow') { col = C_OASIS; sp = 0.16; sk = 0.1; }
    else if (b === 'road') { const rm = roadProximity(x, z) * 0.82; col = [lerp(C_SNOW[0], C_ROAD[0], rm), lerp(C_SNOW[1], C_ROAD[1], rm), lerp(C_SNOW[2], C_ROAD[2], rm)]; sp = 0.20; sk = 0.2; }
    else if (b === 'cliff') { col = C_CLIFF; sp = 0.16; sk = 0.08; ao = 0.8; }
    else if (b === 'glacier') { col = C_ICE; sp = 0.30; sk = 1.0; }
    return [x, y, z, nx, ny, nz, col[0], col[1], col[2], em, sp, sk, ao];
  };
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const a = vt(ix, iz), b = vt(ix + 1, iz), c = vt(ix + 1, iz + 1), d = vt(ix, iz + 1);
    mb.v(...a); mb.v(...d); mb.v(...c); mb.v(...a); mb.v(...c); mb.v(...b);
  }
  return mb.f32();
}

// Emits 5 floats per vertex (x, y, z, kind, waterDepth) for crisp animated shoreline foam!
export function buildWaterMesh() {
  const out = [];
  const pushV = (x, y, z, k) => out.push(x, y, z, k, Math.max(0, y - rawGroundHeight(x, z)));
  const grid = (x0, x1, z0, z1, nx, nz, y, k, fn) => {
    const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const ax = x0 + ix * dx, az = z0 + iz * dz;
      if (fn && !fn(ax + dx * 0.5, az + dz * 0.5)) continue;
      pushV(ax, y, az, k); pushV(ax, y, az + dz, k); pushV(ax + dx, y, az + dz, k);
      pushV(ax, y, az, k); pushV(ax + dx, y, az + dz, k); pushV(ax + dx, y, az, k);
    }
  };
  grid(310, 500, -500, 500, 26, 76, SEA_LEVEL, 0, (x, z) => rawGroundHeight(x, z) < SEA_LEVEL + 2.6);
  grid(-210, 90, -140, 260, 44, 50, RIVER_LEVEL, 1, (x, z) => gorgeRiverDistance(x, z).dist < 30 && rawGroundHeight(x, z) < RIVER_LEVEL + 1.6);
  grid(84, 146, 109, 171, 14, 14, 10.6, 2, (x, z) => Math.hypot(x - 115, z - 140) < 30);
  return new Float32Array(out);
}

export function buildLandmarksAndPropsMesh() {
  const mb = new MeshBuilder();
  // 01 Solar Spire
  {
    const lm = LANDMARK_SPECS[0], x = lm.x, z = lm.z, y = rawGroundHeight(x, z);
    mb.cyl(x, y - 3, z, 22, 19, y + 1.4, 8, C_STONE, [0, 0.38, 0.08, 0.94]);
    mb.cyl(x, y + 1.4, z, 15, 13.5, y + 3, 8, C_IRON, [0, 0.42, 0.05, 0.96]);
    mb.cyl(x, y + 2.75, z, 14.2, 14.2, y + 3.15, 8, C_BRASS, [0.08, 0.75, 0, 1]);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5708 + 0.7854, px = x + Math.cos(a) * 10.5, pz = z + Math.sin(a) * 10.5;
      mb.cyl(px, y + 2.5, pz, 2.7, 0.65, y + 48, 6, C_IRON, [0, 0.48, 0.1, 0.96]);
      mb.box(px - Math.cos(a) * 1.1, y + 24, pz - Math.sin(a) * 1.1, 0.7, 41, 0.7, C_BHI, [0.18, 0.8, 0, 1], a);
    }
    mb.ring(x, y + 35, z, 11.5, 0.85, 22, C_BHI, [0.22, 0.85, 0, 1], 0.35, 0.4);
    mb.ring(x, y + 35, z, 8.2, 0.65, 18, C_GOLD, [0.55, 0.9, 0, 1], -0.5, 1.1);
    mb.cyl(x, y + 3, z, 2.4, 1.7, y + 5.8, 8, C_BRASS, [0.08, 0.75, 0, 1]);
  }
  // 02 Fractured Viaduct with overhead expedition signal pennants
  {
    const lm = LANDMARK_SPECS[1], dx = VIADUCT_SPAN.bx - VIADUCT_SPAN.ax, dz = VIADUCT_SPAN.bz - VIADUCT_SPAN.az;
    const len = Math.hypot(dx, dz), yaw = Math.atan2(dz, dx), dy = VIADUCT_SPAN.deckY, rx = -dz / len, rz = dx / len;
    const mx = (VIADUCT_SPAN.ax + VIADUCT_SPAN.bx) * 0.5, mz = (VIADUCT_SPAN.az + VIADUCT_SPAN.bz) * 0.5;
    mb.box(mx, dy - 1.1, mz, len + 12, 2.2, 16, C_STONE, [0, 0.38, 0.08, 0.95], yaw);
    mb.box(mx, dy - 0.04, mz, len + 10, 0.18, 12.2, [0.31, 0.34, 0.40], [0, 0.32, 0.12, 0.98], yaw);
    for (const s of [-1, 1]) {
      mb.box(mx + rx * s * 7.5, dy + 0.65, mz + rz * s * 7.5, len + 6, 1.35, 0.95, C_IRON, [0, 0.42, 0, 0.96], yaw);
      mb.box(mx + rx * s * 7.5, dy + 1.4, mz + rz * s * 7.5, len + 6, 0.25, 0.55, C_BRASS, [0.14, 0.75, 0, 1], yaw);
    }
    for (let i = 0; i < 6; i++) {
      const px = lerp(VIADUCT_SPAN.ax, VIADUCT_SPAN.bx, (i + 0.5) / 6), pz = lerp(VIADUCT_SPAN.az, VIADUCT_SPAN.bz, (i + 0.5) / 6);
      mb.box(px, dy * 0.5 - 1.5, pz, 5.4, dy + 4, 17.6, C_STONE, [0, 0.38, 0.06, 0.88], yaw);
      mb.box(px, dy * 0.5 - 1, pz, 6.2, 2.2, 18.6, C_IRON, [0, 0.4, 0, 0.92], yaw);
      if (i === 1 || i === 2 || i === 4) {
        const th = i === 2 ? 22 : 14;
        for (const s of [-1, 1]) {
          const tx = px + rx * s * 8.1, tz = pz + rz * s * 8.1;
          mb.box(tx, dy + th * 0.5, tz, 2, th, 2, C_IRON, [0, 0.46, 0, 0.96], yaw);
          mb.box(tx, dy + th + 0.8, tz, 2.5, 1.6, 2.5, C_BHI, [0.22, 0.82, 0, 1], yaw);
          mb.box(tx, dy + th + 2.2, tz, 1.3, 1.4, 1.3, C_GOLD, [0.95, 0.9, 0, 1], yaw);
        }
        if (i === 2) {
          mb.box(px, dy + 19.5, pz, 2.4, 1.8, 18.5, C_BRASS, [0.15, 0.72, 0, 1], yaw);
          mb.box(px, dy + 21.8, pz, 1.4, 1.4, 18.5, C_IRON, [0, 0.5, 0, 0.95], yaw);
        }
        // Festive fluttering expedition pennants hung across viaduct arches!
        const ropeY = dy + (i === 2 ? 17.6 : 12.2);
        for (let f = -3; f <= 3; f++) {
          const u = f / 3.5, sag = (1 - u * u) * 1.9, fx = px + rx * u * 7.2, fz = pz + rz * u * 7.2, fy = ropeY - sag;
          const col = Math.abs(f) % 2 === 0 ? C_CRIM : C_GOLD;
          mb.tri([fx - rx * 0.75, fy, fz - rz * 0.75], [fx + rx * 0.75, fy, fz + rz * 0.75], [fx + (dx / len) * 0.55, fy - 1.85, fz + (dz / len) * 0.55], col, [0.18, 0.35, 0, 1]);
        }
      }
      if (i < 5) {
        const nx = lerp(VIADUCT_SPAN.ax, VIADUCT_SPAN.bx, (i + 1.5) / 6), nz = lerp(VIADUCT_SPAN.az, VIADUCT_SPAN.bz, (i + 1.5) / 6);
        mb.box(lerp(px, (px + nx) * 0.5, 0.5), dy - 6.8, lerp(pz, (pz + nz) * 0.5, 0.5), 11, 2.6, 14.2, C_STONE, [0, 0.38, 0.05, 0.84], yaw, 0.52);
        mb.box(lerp((px + nx) * 0.5, nx, 0.5), dy - 6.8, lerp((pz + nz) * 0.5, nz, 0.5), 11, 2.6, 14.2, C_STONE, [0, 0.38, 0.05, 0.84], yaw, -0.52);
      }
    }
    mb.box(lm.x + rx * 14, dy - 2.6, lm.z + rz * 14, 26, 2.4, 7.5, C_IRON, [0, 0.4, 0, 0.9], yaw + 0.14, -0.18);
    const bx = lm.x + lm.beaconOffset.x, bz = lm.z + lm.beaconOffset.z;
    mb.cyl(bx, dy - 0.2, bz, 4.4, 4, dy + 2, 8, C_BRASS, [0.08, 0.72, 0, 1]);
    mb.cyl(bx, dy + 2, bz, 1.6, 1.2, dy + 4.3, 8, C_IRON, [0, 0.55, 0, 1]);
  }
  // 03 Frozen Observatory
  {
    const lm = LANDMARK_SPECS[2], dX = lm.x + 7, dZ = lm.z - 8, y = 42.6;
    mb.cyl(dX, y - 12, dZ, 28, 25, y + 0.6, 8, C_STONE, [0, 0.34, 0.12, 0.92]);
    mb.cyl(dX, y + 0.6, dZ, 21.5, 20.5, y + 10.8, 12, [0.36, 0.43, 0.54], [0, 0.38, 0.12, 0.96]);
    mb.cyl(dX, y + 9.4, dZ, 22, 22, y + 11.4, 16, C_BRASS, [0.14, 0.84, 0, 1]);
    mb.dome(dX, y + 11.2, dZ, 19.8, 7, 16, [0.46, 0.58, 0.74], [0.04, 0.58, 0.22, 0.98], 4);
    mb.ring(dX, y + 11.2, dZ, 20.1, 0.65, 24, C_BHI, [0.14, 0.84, 0, 1], 0, 0.6);
    mb.ring(dX, y + 11.2, dZ, 20.1, 0.65, 24, C_BHI, [0.14, 0.84, 0, 1], 0, -0.95);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2831853, ba = a + 0.3927;
      mb.box(dX + Math.cos(a) * 21, y + 5.2, dZ + Math.sin(a) * 21, 0.8, 4.2, 2.6, C_GOLD, [0.95, 0.5, 0, 1], -a);
      mb.box(dX + Math.cos(ba) * 22.6, y + 4.8, dZ + Math.sin(ba) * 22.6, 3.2, 9.6, 2.2, C_STONE, [0, 0.36, 0.08, 0.92], -ba);
    }
    const tY = -0.68, tP = 0.52, tCx = dX + 7.5, tCy = y + 23, tCz = dZ + 8.5, tpX = 11.2 * Math.cos(tP), tpY = 11.2 * Math.sin(tP);
    mb.box(tCx, tCy, tCz, 22, 3.2, 3.2, C_BHI, [0.1, 0.88, 0, 1], tY, tP);
    mb.box(tCx + tpX * Math.cos(tY), tCy + tpY, tCz + tpX * Math.sin(tY), 1.8, 3.8, 3.8, C_CYAN, [0.85, 0.9, 0, 1], tY, tP);
    const rDx = OBSERVATORY_RAMP.bx - OBSERVATORY_RAMP.ax, rDz = OBSERVATORY_RAMP.bz - OBSERVATORY_RAMP.az, rYaw = Math.atan2(rDz, rDx), rLen = Math.hypot(rDx, rDz), rrX = -rDz / rLen, rrZ = rDx / rLen;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, sx = lerp(OBSERVATORY_RAMP.ax, OBSERVATORY_RAMP.bx, t), sz = lerp(OBSERVATORY_RAMP.az, OBSERVATORY_RAMP.bz, t), sy = surfaceHeight(sx, sz);
      mb.box(sx, sy - 0.25, sz, 3.1, 0.7, 6.2, C_IRON, [0, 0.42, 0.15, 0.94], rYaw);
      if (i % 3 === 0) for (const s of [-1, 1]) {
        mb.box(sx + rrX * s * 3.1, sy + 1.2, sz + rrZ * s * 3.1, 0.35, 2.4, 0.35, C_BRASS, [0.1, 0.72, 0, 1], rYaw);
        mb.box(sx + rrX * s * 3.1, sy + 2.55, sz + rrZ * s * 3.1, 0.68, 0.68, 0.68, C_GOLD, [1, 0.8, 0, 1], rYaw);
      }
    }
    const bx = lm.x + lm.beaconOffset.x, bz = lm.z + lm.beaconOffset.z, by = surfaceHeight(bx, bz);
    mb.cyl(bx, by - 2, bz, 8.6, 8.2, by + 0.5, 8, C_STONE, [0, 0.35, 0.12, 0.96]);
    mb.cyl(bx, by + 0.5, bz, 8.4, 8.4, by + 0.85, 8, C_BRASS, [0.15, 0.8, 0, 1]);
    mb.cyl(bx, by + 0.85, bz, 2.6, 2, by + 3.8, 8, C_IRON, [0, 0.52, 0, 1]);
    mb.cyl(bx, by + 3.8, bz, 2.9, 2.3, by + 4.4, 12, C_BHI, [0.22, 0.88, 0, 1]);
    for (const s of [-1, 1]) mb.box(bx + s * 2.5, by + 6.4, bz, 0.75, 5.4, 0.75, C_BHI, [0.18, 0.85, 0, 1], 0, s * -0.18);
  }
  // 04 Geothermal Cistern
  {
    const lm = LANDMARK_SPECS[3], x = lm.x, z = lm.z, y = 10.4;
    mb.cyl(x, y - 2, z, 12, 10.5, y + 3.4, 10, C_IRON, [0, 0.45, 0, 0.94]);
    mb.cyl(x, y + 3.1, z, 11.2, 11.2, y + 3.55, 10, C_BRASS, [0.16, 0.8, 0, 1]);
    mb.box(x - 16, y + 2.4, z - 12, 34, 0.9, 5.2, C_IRON, [0, 0.42, 0, 0.95], 0.62);
    mb.box(x + 17, y + 2.4, z - 10, 34, 0.9, 5.2, C_IRON, [0, 0.42, 0, 0.95], -0.54);
    for (const [cx, cz, h] of [[x - 18, z + 16, 36], [x + 20, z + 14, 32]]) {
      mb.cyl(cx, y - 1, cz, 5.6, 3.4, y + h, 10, C_IRON, [0, 0.42, 0, 0.92]);
      mb.cyl(cx, y + h * 0.55, cz, 4.9, 4.7, y + h * 0.62, 10, C_BRASS, [0.14, 0.78, 0, 1]);
      mb.cyl(cx, y + h - 2.2, cz, 3.8, 3.8, y + h + 0.6, 10, C_CYAN, [0.85, 0.9, 0, 1]);
      mb.box((cx + x) * 0.5, y + 12, (cz + z) * 0.5, 24, 2.2, 2.2, C_BRASS, [0.08, 0.75, 0, 1], Math.atan2(cz - z, cx - x));
    }
    mb.cyl(x, y + 3.5, z, 3, 2, y + 7.2, 8, C_BHI, [0.18, 0.85, 0, 1]);
  }
  // 05 Coastal Radio Lighthouse + Cape Haven Wooden Harbor Pier
  {
    const lm = LANDMARK_SPECS[4], tX = lm.x + 8, tZ = lm.z - 2, y = 35.5;
    mb.cyl(tX, y - 16, tZ, 23, 19.5, y + 2.2, 8, C_STONE, [0, 0.34, 0.08, 0.92]);
    mb.cyl(tX, y + 2.2, tZ, 20, 20, y + 3, 8, C_BRASS, [0.14, 0.78, 0, 1]);
    for (const [y0, y1, r0, r1, col] of [[3, 15, 10.5, 9.1, C_IVORY], [15, 27, 9.1, 7.9, C_CRIM], [27, 39, 7.9, 6.8, C_IVORY], [39, 50, 6.8, 5.9, C_CRIM], [50, 55, 5.9, 6.4, C_IRON]]) {
      mb.cyl(tX, y + y0, tZ, r0, r1, y + y1, 10, col, [0.04, 0.44, 0.06, 0.98]);
    }
    for (const wy of [12, 24, 36, 46]) mb.box(tX - 8.2, y + wy, tZ + 3.5, 1.2, 2.4, 1.4, C_GOLD, [0.95, 0.8, 0, 1], -0.4);
    mb.cyl(tX, y + 54.5, tZ, 8.8, 9, y + 56, 12, C_BHI, [0.16, 0.84, 0, 1]);
    mb.cyl(tX, y + 56, tZ, 5.4, 5.4, y + 63.8, 12, C_GOLD, [1, 0.95, 0, 1]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2831853; mb.box(tX + Math.cos(a) * 5.65, y + 59.9, tZ + Math.sin(a) * 5.65, 0.55, 8.2, 0.55, C_IRON, [0, 0.6, 0, 1], -a); }
    mb.dome(tX, y + 63.8, tZ, 5.8, 5, 12, C_BHI, [0.18, 0.86, 0, 1]);
    mb.cyl(tX, y + 69.2, tZ, 0.7, 0.14, y + 79, 6, C_BHI, [0.35, 0.9, 0, 1]);
    for (const [mx, mz, h] of [[lm.x - 10, lm.z - 32, 52], [lm.x - 6, lm.z + 30, 46]]) {
      const my = rawGroundHeight(mx, mz);
      mb.cyl(mx, my - 2, mz, 2.8, 0.5, my + h, 4, C_IRON, [0, 0.48, 0, 0.94]);
      mb.box(mx, my + h * 0.62, mz, 1.2, 1, 11.5, C_BRASS, [0.1, 0.75, 0, 1]);
      mb.box(mx, my + h * 0.82, mz, 1, 0.8, 7.5, C_BRASS, [0.1, 0.75, 0, 1]);
      mb.cyl(mx, my + h, mz, 1, 0.4, my + h + 2.2, 6, C_CRIM, [0.95, 0.8, 0, 1]);
    }
    const bx = lm.x + lm.beaconOffset.x, bz = lm.z + lm.beaconOffset.z;
    mb.cyl(bx, y + 1.8, bz, 3.6, 3, y + 3.4, 8, C_BRASS, [0.12, 0.8, 0, 1]);
    mb.cyl(bx, y + 3.4, bz, 1.6, 1.2, y + 5.6, 8, C_IRON, [0, 0.55, 0, 1]);
    // Cape Haven Timber Harbor Pier extending into the reflective Polar Sea!
    mb.box(352, SEA_LEVEL + 1.8, -58, 34, 0.75, 6.2, C_TIMB, [0, 0.28, 0, 0.95]);
    for (let p = 0; p < 5; p++) {
      const px = 338 + p * 7;
      for (const s of [-2.6, 2.6]) {
        mb.cyl(px, SEA_LEVEL - 2.5, -58 + s, 0.42, 0.36, SEA_LEVEL + 3.2, 6, C_TIMB, [0, 0.24, 0, 0.92]);
        if (p === 4) mb.cyl(px, SEA_LEVEL + 3.2, -58 + s, 0.45, 0.5, SEA_LEVEL + 4.3, 6, C_GOLD, [1.2, 0.9, 0, 1]);
      }
    }
  }
  for (const v of GEOTHERMAL_VENTS) {
    const vy = rawGroundHeight(v.x, v.z);
    mb.cyl(v.x, vy - 1.5, v.z, 5.8, 2.8, vy + 2.4, 7, [0.24, 0.27, 0.33], [0, 0.25, 0.05, 0.9]);
    mb.cyl(v.x, vy + 1.9, v.z, 2.2, 1.9, vy + 2.55, 7, [0.18, 0.9, 0.84], [0.92, 0.85, 0, 1]);
  }
  for (const c of SIGNAL_CAIRNS) {
    const cy = surfaceHeight(c.x, c.z);
    mb.cyl(c.x, cy - 0.6, c.z, 2.4, 1.4, cy + 2.1, 6, C_STONE, [0, 0.3, 0.1, 0.94]);
    mb.cyl(c.x, cy + 2.1, c.z, 0.24, 0.16, cy + 6.4, 6, C_BHI, [0.2, 0.82, 0, 1]);
    mb.box(c.x, cy + 5.4, c.z, 2.4, 0.85, 0.18, C_GOLD, [0.85, 0.8, 0, 1], 0.4);
  }
  for (const op of OUTPOST_SPECS) {
    const oy = surfaceHeight(op.x, op.z);
    mb.cyl(op.x, oy - 0.3, op.z, 1.6, 1.3, oy + 0.55, 7, C_STONE, [0, 0.25, 0, 0.92]);
    mb.cyl(op.x, oy + 0.4, op.z, 0.9, 0.25, oy + 1.4, 6, [1, 0.64, 0.16], [1.25, 0.8, 0, 1]);
  }
  return mb.f32();
}

// Rotating golden Celestial Armillary crowning the Frozen Observatory dome
export function buildArmillaryMesh() {
  const mb = new MeshBuilder();
  mb.ring(0, 0, 0, 9.2, 0.45, 24, C_BHI, [0.35, 0.9, 0, 1], 0.55, 0.2);
  mb.ring(0, 0, 0, 6.8, 0.38, 22, C_GOLD, [0.85, 0.95, 0, 1], -0.72, 1.1);
  mb.cyl(0, -1.6, 0, 1.4, 1.4, 1.6, 8, C_CYAN, [1.1, 0.95, 0, 1]);
  return mb.f32();
}

// Striped Crimson & Cream Solar Expedition Airship / Dirigible
export function buildAirshipMesh() {
  const mb = new MeshBuilder();
  // Faceted Zeppelin-Balloon envelope with alternating warm crimson & ivory ribs
  for (const [y0, y1, r0, r1, col] of [[2.8, 5.2, 2.8, 5.8, C_CRIM], [5.2, 8.6, 5.8, 6.9, C_IVORY], [8.6, 12.0, 6.9, 5.6, C_CRIM], [12.0, 14.5, 5.6, 2.2, C_IVORY], [14.5, 15.6, 2.2, 0.2, C_BHI]]) {
    mb.cyl(0, y0, 0, r0, r1, y1, 12, col, [0.10, 0.32, 0, 0.98]);
  }
  // Glowing golden equatorial solar belt & burner hearth
  mb.ring(0, 8.6, 0, 7.05, 0.35, 20, C_BHI, [0.45, 0.88, 0, 1], 1.5708, 0);
  mb.cyl(0, 1.4, 0, 1.3, 1.8, 3.0, 8, C_GOLD, [1.35, 0.9, 0, 1]);
  // Suspended timber & brass expedition gondola
  mb.box(0, -1.5, 0, 4.6, 1.7, 2.2, C_TIMB, [0, 0.28, 0, 0.96]);
  mb.box(0, -1.35, 1.15, 2.8, 0.85, 0.12, C_GOLD, [1.15, 0.8, 0, 1]);
  mb.box(0, -1.35, -1.15, 2.8, 0.85, 0.12, C_GOLD, [1.15, 0.8, 0, 1]);
  for (const [cx, cz] of [[-1.6, -0.8], [1.6, -0.8], [-1.6, 0.8], [1.6, 0.8]]) mb.cyl(cx, -0.6, cz, 0.09, 0.09, 3.4, 4, C_BRASS, [0.1, 0.75, 0, 1]);
  mb.box(-3.6, 7.5, 0, 3.8, 3.2, 0.22, C_CRIM, [0.1, 0.35, 0, 1]);
  return mb.f32();
}

// Polar Expedition Ice-Schooner Sailboat moored off Cape Haven Harbor
export function buildSchoonerMesh() {
  const mb = new MeshBuilder();
  mb.box(0, 0.8, 0, 11.5, 1.9, 3.6, C_TIMB, [0, 0.28, 0, 0.95]);
  mb.box(6.4, 1.2, 0, 3.2, 1.5, 2.2, C_TIMB, [0, 0.28, 0, 0.95]);
  mb.box(-2.4, 2.3, 0, 4.2, 1.4, 2.7, C_IVORY, [0, 0.35, 0, 0.98]);
  mb.box(-2.4, 2.4, 1.38, 2.6, 0.72, 0.12, C_GOLD, [1.15, 0.8, 0, 1]);
  mb.box(-2.4, 2.4, -1.38, 2.6, 0.72, 0.12, C_GOLD, [1.15, 0.8, 0, 1]);
  mb.cyl(1.4, 1.6, 0, 0.24, 0.14, 15.2, 6, C_TIMB, [0, 0.26, 0, 0.96]);
  // Unfurled cream mainsail & amber jib sail
  mb.quad([1.2, 3.4, 0.2], [-4.4, 3.6, 1.4], [-3.2, 12.2, 0.9], [1.2, 14.0, 0.15], C_IVORY, [0.14, 0.25, 0, 1]);
  mb.tri([1.6, 13.8, 0], [8.2, 2.8, 0.2], [1.6, 3.4, 0.8], [0.98, 0.76, 0.36], [0.18, 0.28, 0, 1]);
  mb.tri([1.4, 15.2, 0], [1.4, 14.2, 0], [-1.6, 14.7, 0.3], C_CRIM, [0.25, 0.4, 0, 1]);
  return mb.f32();
}

export function buildPineTreeMesh() {
  const mb = new MeshBuilder();
  mb.cyl(0, -0.4, 0, 0.48, 0.28, 3.2, 5, C_TIMB, [0, 0.15, 0, 0.88]);
  mb.cyl(0, 2.4, 0, 3.1, 0.4, 7.2, 6, [0.13, 0.32, 0.23], [0, 0.18, 0.12, 0.92]);
  mb.cyl(0, 5.2, 0, 2.4, 0.3, 9.8, 6, [0.16, 0.39, 0.28], [0, 0.20, 0.22, 0.96]);
  mb.cyl(0, 8.0, 0, 1.55, 0.08, 12.2, 6, [0.64, 0.77, 0.84], [0, 0.26, 0.60, 1.0]);
  return mb.f32();
}

export function buildBirchTreeMesh() {
  const mb = new MeshBuilder();
  mb.cyl(0, -0.4, 0, 0.36, 0.22, 4.4, 5, [0.76, 0.74, 0.69], [0, 0.22, 0, 0.9]);
  mb.cyl(0, 3.4, 0, 2.6, 1.6, 6.4, 6, [0.88, 0.54, 0.14], [0.04, 0.20, 0.08, 0.95]);
  mb.cyl(0, 5.8, 0, 2.1, 0.5, 8.6, 6, [0.98, 0.74, 0.22], [0.06, 0.22, 0.12, 1.0]);
  return mb.f32();
}

// Handcrafted log A-frame Nordic expedition lodge with snow eaves, porch beams, mullion windows & stone chimney
export function buildCabinMesh() {
  const mb = new MeshBuilder();
  mb.box(0, 0.55, 0, 7.4, 1.1, 5.8, C_STONE, [0, 0.34, 0, 0.92]);
  mb.box(0, 2.6, 0, 6.6, 3.0, 5.0, C_TIMB, [0, 0.26, 0, 0.96]);
  const rY = 4.1, peakY = 7.1, hx = 3.3, hz = 2.5, ovX = 3.9, ovZ = 3.2;
  mb.tri([-hx, rY, hz], [hx, rY, hz], [0, peakY, hz], C_TIMB, [0, 0.26, 0, 0.95]);
  mb.tri([hx, rY, -hz], [-hx, rY, -hz], [0, peakY, -hz], C_TIMB, [0, 0.26, 0, 0.95]);
  const rCol = [0.22, 0.34, 0.42], sCol = [0.88, 0.92, 0.97];
  mb.quad([-ovX, rY - 0.35, -ovZ], [-ovX, rY - 0.35, ovZ], [0, peakY + 0.18, ovZ], [0, peakY + 0.18, -ovZ], sCol, [0, 0.38, 0.70, 1]);
  mb.quad([ovX, rY - 0.35, ovZ], [ovX, rY - 0.35, -ovZ], [0, peakY + 0.18, -ovZ], [0, peakY + 0.18, ovZ], sCol, [0, 0.38, 0.70, 1]);
  mb.box(0, peakY + 0.22, 0, 0.48, 0.34, ovZ * 2.02, rCol, [0, 0.45, 0, 1]);
  mb.box(1.9, 6.2, -1.3, 1.05, 3.5, 1.05, C_STONE, [0, 0.34, 0, 0.92]);
  // Glowing mullion windows, attic gable window & timber porch eaves
  mb.box(-1.6, 2.6, 2.55, 1.4, 1.3, 0.14, C_GOLD, [1.2, 0.8, 0, 1]);
  mb.box(1.6, 2.6, 2.55, 1.4, 1.3, 0.14, C_GOLD, [1.2, 0.8, 0, 1]);
  mb.box(0, 5.1, 2.55, 1.0, 0.95, 0.14, C_GOLD, [1.15, 0.8, 0, 1]);
  mb.box(0, 2.1, 2.56, 1.15, 2.1, 0.14, C_BRASS, [0.18, 0.65, 0, 1]);
  mb.box(3.35, 2.6, 0, 0.14, 1.3, 1.85, C_GOLD, [1.1, 0.8, 0, 1]);
  mb.box(-3.35, 2.6, 0, 0.14, 1.3, 1.85, C_GOLD, [1.1, 0.8, 0, 1]);
  return mb.f32();
}

export function buildRockMesh() { const mb = new MeshBuilder(); mb.cyl(0, -1.2, 0, 3.4, 1.2, 5.2, 6, [0.92, 0.94, 0.98], [0, 0.22, 0.25, 0.92]); return mb.f32(); }
export function buildLanternPostMesh() {
  const mb = new MeshBuilder();
  mb.cyl(0, -0.4, 0, 0.28, 0.18, 4.8, 6, C_IRON, [0, 0.48, 0, 0.95]);
  mb.box(0.65, 4.75, 0, 1.4, 0.22, 0.22, C_BRASS, [0.1, 0.78, 0, 1]);
  mb.cyl(1.2, 3.9, 0, 0.38, 0.44, 4.65, 6, C_GOLD, [1.15, 0.9, 0, 1]);
  return mb.f32();
}
export function buildTurbineMesh() {
  const mb = new MeshBuilder();
  mb.cyl(0, -0.5, 0, 1.1, 0.42, 16.5, 6, C_IVORY, [0, 0.42, 0, 0.95]);
  mb.box(0, 16.5, 0, 2.4, 1.4, 1.4, C_BHI, [0.1, 0.82, 0, 1]);
  return mb.f32();
}
export function buildTurbineBladesMesh() {
  const mb = new MeshBuilder();
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.2831853; mb.box(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0.9, 6.8, 0.55, 0.15, C_CRIM, [0.06, 0.5, 0, 1], 0, a); }
  return mb.f32();
}

export function buildWorldInstances() {
  const rand = mulberry32(20261225);
  const pines = [], birches = [], cabins = [], rocks = [], lanterns = [], turbines = [], chimneys = [];
  const push = (arr, x, y, z, s, yaw, r = 1, g = 1, b = 1) => arr.push(x, y, z, s, yaw, r, g, b);
  const clear = (x, z, pad = 20) => {
    if (roadProximity(x, z) > 0.2) return false;
    for (const lm of LANDMARK_SPECS) if (Math.hypot(x - lm.x, z - lm.z) < (lm.kind === 'viaduct' ? 30 : 34)) return false;
    for (const op of OUTPOST_SPECS) if (Math.hypot(x - op.x, z - op.z) < pad) return false;
    return true;
  };
  for (let i = 0; i < 1200 && pines.length / 8 < 420; i++) {
    const x = -420 + rand() * 755, z = -390 + rand() * 780;
    if (!clear(x, z, 15)) continue;
    const y = rawGroundHeight(x, z);
    if (y < RIVER_LEVEL + 1.8 || y > 44) continue;
    const sl = Math.hypot(rawGroundHeight(x + 2, z) - y, rawGroundHeight(x, z + 2) - y) * 0.5;
    if (sl > 0.44) continue;
    const bio = classifyBiome(x, z, y, sl), sc = 0.72 + rand() * 0.82;
    if ((bio === 'alpine-meadow' || bio === 'oasis-meadow') && rand() < 0.38 && birches.length / 8 < 160) {
      push(birches, x, y - 0.2, z, sc * 0.95, rand() * 6.28, 0.95 + rand() * 0.1, 0.88 + rand() * 0.15, 0.85);
    } else {
      const f = y > 30 ? 1.12 : 0.95;
      push(pines, x, y - 0.2, z, sc, rand() * 6.28, 0.92 * f, 1, 0.98 * f);
    }
  }
  for (const [tx, tz, sc] of [[-198, 74, 1.2], [-186, 62, 1.35], [-174, 52, 1.1], [-146, 128, 1.25], [-132, 118, 1.15], [-120, 124, 1.05], [-42, 48, 1.2], [-34, 62, 1.3], [-52, 22, 1.15], [40, -138, 1.15], [48, -148, 1.25], [108, -134, 1.2], [116, -144, 1.1], [66, -154, 1.3], [274, -22, 1.1], [278, -34, 1.2], [296, 20, 1.15], [308, 18, 1.05]]) {
    const ty = rawGroundHeight(tx, tz);
    if (tx < -130 && tz > 80) push(birches, tx, ty - 0.2, tz, sc, tx * 0.5, 1.05, 0.98, 0.88);
    else push(pines, tx, ty - 0.2, tz, sc, tx * 0.7, 1, 1.02, 1.06);
  }
  for (const op of OUTPOST_SPECS) {
    for (let c = 0; c < op.cabins; c++) {
      const a = (c / op.cabins) * 6.2831853 + 0.55, d = 11.5 + (c % 2) * 3.5;
      const cx = op.x + Math.cos(a) * d, cz = op.z + Math.sin(a) * d, cy = rawGroundHeight(cx, cz) - 0.3, sc = 0.92 + (c % 2) * 0.16, yaw = a + 1.57;
      push(cabins, cx, cy, cz, sc, yaw, 1, 1, 1);
      const chX = 1.9 * sc, chZ = -1.3 * sc;
      chimneys.push({ x: cx + chX * Math.cos(yaw) - chZ * Math.sin(yaw), y: cy + 8.0 * sc, z: cz + chX * Math.sin(yaw) + chZ * Math.cos(yaw) });
    }
    if (op.hasTurbine) { const tx = op.x - 16, tz = op.z + 12; push(turbines, tx, rawGroundHeight(tx, tz) - 0.2, tz, 1, 0.5, 1, 1, 1); }
  }
  for (let i = 0; i < 46; i++) push(rocks, 374 + rand() * 112, SEA_LEVEL - 1.2, -420 + rand() * 840, 2.2 + rand() * 4.4, rand() * 6.28, 0.55, 0.8, 0.98);
  for (let i = 0; i < 94; i++) {
    const x = -430 + rand() * 750, z = -400 + rand() * 800;
    if (!clear(x, z, 22)) continue;
    const y = rawGroundHeight(x, z);
    if (y >= 6) push(rocks, x, y - 0.8, z, 0.85 + rand() * 1.65, rand() * 6.28, 0.36, 0.4, 0.48);
  }
  const nMap = new Map(ROUTE_NODES.map((n) => [n.id, n]));
  for (const [aId, bId] of ROUTE_EDGES) {
    const a = nMap.get(aId), b = nMap.get(bId), len = Math.hypot(b.x - a.x, b.z - a.z), cnt = Math.max(1, Math.floor(len / 36));
    const yaw = Math.atan2(b.z - a.z, b.x - a.x), rx = -(b.z - a.z) / len, rz = (b.x - a.x) / len;
    for (let i = 1; i < cnt; i++) {
      const t = i / cnt, s = i % 2 === 0 ? 1 : -1, px = lerp(a.x, b.x, t) + rx * s * 8.2, pz = lerp(a.z, b.z, t) + rz * s * 8.2, py = surfaceHeight(px, pz);
      if (py > RIVER_LEVEL + 1) push(lanterns, px, py - 0.1, pz, 1, yaw + (s > 0 ? 1.57 : -1.57), 1, 1, 1);
    }
  }
  return { pines: new Float32Array(pines), birches: new Float32Array(birches), cabins: new Float32Array(cabins), rocks: new Float32Array(rocks), lanterns: new Float32Array(lanterns), turbines: new Float32Array(turbines), chimneys };
}

export function buildCrawlerMesh() {
  const mb = new MeshBuilder();
  for (const s of [-1, 1]) {
    const z = s * 1.62;
    mb.box(0, 0.62, z, 5.4, 1.15, 0.92, C_IRON, [0, 0.42, 0.05, 0.92]);
    mb.box(2.55, 0.82, z, 1.1, 0.85, 0.88, C_IRON, [0, 0.44, 0, 0.92], 0, 0.38);
    mb.box(-2.55, 0.80, z, 1, 0.82, 0.88, C_IRON, [0, 0.44, 0, 0.92], 0, -0.34);
    for (let w = -2; w <= 2; w++) mb.box(w * 1.05, 0.56, z + s * 0.48, 0.58, 0.58, 0.14, C_BRASS, [0.06, 0.78, 0, 1]);
    for (let c = -4; c <= 4; c++) mb.box(c * 0.58, 1.24, z, 0.18, 0.12, 0.98, [0.14, 0.17, 0.22], [0, 0.5, 0, 1]);
  }
  mb.box(-0.1, 1.48, 0, 5.2, 1.12, 2.72, C_BRASS, [0.06, 0.78, 0.05, 0.98]);
  mb.box(-0.15, 1.56, 0, 5.28, 0.32, 2.82, C_CRIM, [0.08, 0.55, 0, 1]);
  mb.box(0.55, 2.38, 0, 2.95, 1.05, 2.38, C_IVORY, [0.04, 0.52, 0.1, 1]);
  mb.box(0.42, 2.96, 0, 2.65, 0.24, 2.16, C_BHI, [0.08, 0.82, 0, 1]);
  mb.box(1.98, 2.38, 0, 0.24, 0.74, 2.02, C_GOLD, [0.85, 0.9, 0, 1], 0, -0.22);
  mb.box(0.75, 2.40, 1.21, 1.95, 0.62, 0.08, C_GOLD, [0.75, 0.85, 0, 1]);
  mb.box(0.75, 2.40, -1.21, 1.95, 0.62, 0.08, C_GOLD, [0.75, 0.85, 0, 1]);
  mb.box(-1.72, 2.22, 0, 1.55, 0.95, 2.15, C_IRON, [0, 0.52, 0, 0.96]);
  for (const s of [-1, 1]) {
    mb.cyl(-1.15, 2.1, s * 1.12, 0.16, 0.14, 3.45, 6, C_BRASS, [0.06, 0.78, 0, 1]);
    mb.box(-2.74, 1.62, s * 0.92, 0.18, 0.28, 0.42, [1, 0.28, 0.14], [0.95, 0.8, 0, 1]);
    mb.cyl(2.68, 1.52, s * 0.92, 0.34, 0.34, 1.95, 8, C_BHI, [0.1, 0.85, 0, 1]);
    mb.box(2.86, 1.72, s * 0.92, 0.24, 0.44, 0.54, [1, 0.92, 0.65], [1.35, 1, 0, 1]);
  }
  mb.box(1.68, 3.16, 0, 0.35, 0.28, 1.58, [1, 0.88, 0.56], [1.2, 0.9, 0, 1]);
  mb.box(2.88, 1.02, 0, 0.42, 0.56, 2.86, C_IRON, [0, 0.5, 0, 0.94]);
  return mb.f32();
}

export function buildCrawlerDishMesh() {
  const mb = new MeshBuilder();
  mb.cyl(0, 0, 0, 0.18, 0.14, 0.75, 6, C_IRON, [0, 0.55, 0, 1]);
  mb.cyl(0, 0.68, 0, 0.22, 0.95, 1.15, 10, C_BHI, [0.18, 0.88, 0, 1]);
  mb.cyl(0, 1.0, 0, 0.2, 0.08, 1.55, 6, C_GOLD, [0.9, 0.9, 0, 1]);
  return mb.f32();
}

export function buildExplorerMesh() {
  const mb = new MeshBuilder(), PK = [0.94, 0.32, 0.12], FR = [0.95, 0.93, 0.88];
  for (const s of [-1, 1]) {
    mb.box(0, 0.46, s * 0.22, 0.34, 0.92, 0.28, C_IRON, [0, 0.35, 0, 0.94]);
    mb.box(0.08, 0.14, s * 0.22, 0.44, 0.26, 0.30, [0.14, 0.16, 0.22], [0, 0.4, 0, 1]);
    mb.box(0.14, 1.28, s * 0.50, 0.30, 0.76, 0.24, PK, [0.05, 0.35, 0, 1], 0, -0.35);
  }
  mb.box(0, 1.32, 0, 0.58, 0.92, 0.76, PK, [0.06, 0.35, 0.05, 1]);
  mb.box(0, 0.98, 0, 0.62, 0.16, 0.80, C_BRASS, [0.12, 0.78, 0, 1]);
  mb.box(0.02, 1.96, 0, 0.52, 0.50, 0.52, FR, [0.05, 0.3, 0.1, 1]);
  mb.box(0.24, 1.98, 0, 0.16, 0.24, 0.36, C_CYAN, [0.85, 0.95, 0, 1]);
  mb.box(0.28, 2.18, 0, 0.20, 0.14, 0.18, [1, 0.92, 0.66], [1.4, 1, 0, 1]);
  mb.box(-0.42, 1.36, 0, 0.38, 0.74, 0.54, C_BRASS, [0.1, 0.82, 0, 1]);
  mb.cyl(-0.56, 1.08, 0, 0.14, 0.14, 1.72, 8, C_GOLD, [1.1, 0.9, 0, 1]);
  mb.box(-0.52, 1.72, 0.18, 1.05, 0.16, 0.28, C_BHI, [0.22, 0.5, 0, 1], 0.25, -0.22);
  return mb.f32();
}

export function buildGliderMesh() {
  const mb = new MeshBuilder();
  mb.box(0.1, 2.65, 0, 2.2, 0.16, 0.22, C_BHI, [0.2, 0.88, 0, 1]);
  for (const s of [-1, 1]) {
    mb.box(-0.25, 2.75, s * 1.95, 1.95, 0.10, 3.75, [1, 0.72, 0.20], [0.62, 0.78, 0, 1], s * -0.26, 0.05);
    mb.box(0.45, 2.80, s * 2.0, 0.24, 0.18, 3.85, C_BHI, [0.25, 0.9, 0, 1], s * -0.26, 0.05);
    mb.box(-0.85, 2.88, s * 3.85, 0.82, 0.12, 0.92, C_CRIM, [0.38, 0.7, 0, 1], s * -0.35, 0.1);
    mb.box(0, 2.15, s * 0.42, 0.12, 1.2, 0.12, C_IRON, [0, 0.5, 0, 1]);
  }
  return mb.f32();
}

export function buildBeaconRotorMesh() {
  const mb = new MeshBuilder();
  mb.ring(0, 2.2, 0, 2.4, 0.24, 20, C_BHI, [0.35, 0.9, 0, 1], 0.25, 0);
  mb.ring(0, 2.2, 0, 1.65, 0.18, 18, C_GOLD, [0.95, 0.95, 0, 1], -0.45, 0.9);
  mb.cyl(0, 1.2, 0, 0.85, 0.35, 3.3, 6, [1, 0.94, 0.72], [1.35, 1, 0, 1]);
  return mb.f32();
}

export function buildBirdMesh() {
  const mb = new MeshBuilder();
  mb.box(0, 0, 0, 1.6, 0.24, 0.32, [0.96, 0.97, 1], [0.12, 0.4, 0, 1]);
  mb.box(-0.1, 0.14, 1.25, 0.65, 0.1, 2.3, [0.94, 0.96, 1], [0.1, 0.4, 0, 1], -0.22, 0);
  mb.box(-0.1, 0.14, -1.25, 0.65, 0.1, 2.3, [0.94, 0.96, 1], [0.1, 0.4, 0, 1], 0.22, 0);
  return mb.f32();
}

export function buildCaribouMesh() {
  const mb = new MeshBuilder();
  mb.box(0, 1.4, 0, 1.9, 0.72, 0.62, [0.58, 0.47, 0.38], [0, 0.2, 0, 0.95]);
  mb.box(1.05, 1.98, 0, 0.56, 0.66, 0.38, [0.76, 0.72, 0.66], [0, 0.2, 0, 1], 0, 0.22);
  for (const [lx, lz] of [[0.65, 0.20], [0.65, -0.20], [-0.68, 0.20], [-0.68, -0.20]]) mb.box(lx, 0.54, lz, 0.16, 1.08, 0.16, [0.35, 0.3, 0.26], [0, 0.2, 0, 0.9]);
  for (const s of [-1, 1]) mb.box(1.12, 2.55, s * 0.28, 0.12, 0.72, 0.42, [0.85, 0.76, 0.58], [0, 0.35, 0, 1], s * 0.32, 0.22);
  return mb.f32();
}
