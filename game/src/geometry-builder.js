// Procedural realistic 3D meshes, GPU-instanced ecosystems & deterministic spatial colliders for SUNLINE v4.
import { GEOTHERMAL_VENTS, LANDMARK_SPECS as LS, OUTPOST_SPECS as OS, RIVER_LEVEL, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, SIGNAL_CAIRNS, WORLD_RADIUS } from './config.js';
import { clamp, lerp, mulberry32 } from './random.js';
import { classifyBiome, gorgeRiverDistance, OBSERVATORY_RAMP as OR, rawGroundHeight, roadProximity, surfaceHeight, VIADUCT_SPAN as VS } from './terrain.js';

const { cos, sin, hypot, atan2, abs, floor, max } = Math, TAU = 6.2831853;
export class MeshBuilder {
  constructor() { this.d = []; }
  v(x, y, z, nx, ny, nz, r, g, b, e = 0, sp = 0.25, sk = 0, ao = 1) { this.d.push(x, y, z, nx, ny, nz, r, g, b, e, sp, sk, ao); }
  tri(a, b, c, cl, m = [0, 0.25, 0, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const iv = 1 / (hypot(nx, ny, nz) || 1); nx *= iv; ny *= iv; nz *= iv;
    for (const p of [a, b, c]) this.v(p[0], p[1], p[2], nx, ny, nz, cl[0], cl[1], cl[2], m[0], m[1], m[2], m[3]);
  }
  quad(a, b, c, d, cl, m) { this.tri(a, b, c, cl, m); this.tri(a, c, d, cl, m); }
  box(cx, cy, cz, sx, sy, sz, cl, m, yw = 0, pt = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5, cw = cos(yw), sw = sin(yw), cp = cos(pt), sp = sin(pt);
    const xf = (x, y, z) => [cx + (x * cp - y * sp) * cw - z * sw, cy + x * sp + y * cp, cz + (x * cp - y * sp) * sw + z * cw];
    const p = [xf(-hx, -hy, -hz), xf(hx, -hy, -hz), xf(hx, hy, -hz), xf(-hx, hy, -hz), xf(-hx, -hy, hz), xf(hx, -hy, hz), xf(hx, hy, hz), xf(-hx, hy, hz)];
    [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]].forEach(([a, b, c, d]) => this.quad(p[a], p[b], p[c], p[d], cl, m));
  }
  cyl(cx, y0, cz, r0, r1, y1, n, cl, m, cap = true, tw = 0) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + tw, a1 = ((i + 1) / n) * TAU + tw, t1 = [cx + cos(a1) * r1, y1, cz + sin(a1) * r1], t0 = [cx + cos(a0) * r1, y1, cz + sin(a0) * r1];
      this.quad([cx + cos(a0) * r0, y0, cz + sin(a0) * r0], [cx + cos(a1) * r0, y0, cz + sin(a1) * r0], t1, t0, cl, m);
      if (cap && r1 > 0.02) this.tri([cx, y1, cz], t0, t1, cl, m);
    }
  }
  dome(cx, cy, cz, rd, rg, sg, cl, m, sl = -1) {
    for (let r = 0; r < rg; r++) {
      const p0 = (r / rg) * 1.5708, p1 = ((r + 1) / rg) * 1.5708, y0 = cy + sin(p0) * rd, y1 = cy + sin(p1) * rd, r0 = cos(p0) * rd, r1 = cos(p1) * rd;
      for (let s = 0; s < sg; s++) if (s !== sl || r < 1) { const a0 = (s / sg) * TAU, a1 = ((s + 1) / sg) * TAU; this.quad([cx + cos(a0) * r0, y0, cz + sin(a0) * r0], [cx + cos(a1) * r0, y0, cz + sin(a1) * r0], [cx + cos(a1) * r1, y1, cz + sin(a1) * r1], [cx + cos(a0) * r1, y1, cz + sin(a0) * r1], cl, m); }
    }
  }
  ring(cx, cy, cz, rd, tb, n, cl, m, tx = 0, ty = 0) {
    const cxT = cos(tx), sxT = sin(tx), cyT = cos(ty), syT = sin(ty), rI = rd - tb, rO = rd + tb;
    const rt = (x, y, z) => { const y1 = y * cxT - z * sxT, z1 = y * sxT + z * cxT; return [cx + x * cyT + z1 * syT, cy + y1, cz - x * syT + z1 * cyT]; };
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, c0 = cos(a0), s0 = sin(a0), c1 = cos(a1), s1 = sin(a1);
      const fi0 = rt(c0 * rI, s0 * rI, tb * 0.6), fo0 = rt(c0 * rO, s0 * rO, tb * 0.6), fo1 = rt(c1 * rO, s1 * rO, tb * 0.6), fi1 = rt(c1 * rI, s1 * rI, tb * 0.6);
      const bi0 = rt(c0 * rI, s0 * rI, -tb * 0.6), bo0 = rt(c0 * rO, s0 * rO, -tb * 0.6), bo1 = rt(c1 * rO, s1 * rO, -tb * 0.6), bi1 = rt(c1 * rI, s1 * rI, -tb * 0.6);
      this.quad(fi0, fo0, fo1, fi1, cl, m); this.quad(bo0, bi0, bi1, bo1, cl, m); this.quad(fo0, bo0, bo1, fo1, cl, m); this.quad(bi0, fi0, fi1, bi1, cl, m);
    }
  }
  f32() { return new Float32Array(this.d); }
}

const CSN = [0.89, 0.92, 0.97], CIC = [0.74, 0.87, 0.98], CMD = [0.5, 0.53, 0.28], COA = [0.24, 0.54, 0.35], CCL = [0.26, 0.29, 0.36], CRD = [0.5, 0.44, 0.37], CBD = [0.1, 0.23, 0.36];
const CBR = [0.84, 0.61, 0.26], CBH = [0.96, 0.77, 0.38], CIR = [0.17, 0.21, 0.27], CST = [0.47, 0.5, 0.56], CIV = [0.88, 0.85, 0.78], CCR = [0.84, 0.22, 0.13], CTM = [0.4, 0.25, 0.15], CGD = [1, 0.82, 0.36], CCY = [0.34, 0.92, 1];
const MST = [0, 0.4, 0.06, 0.94], MIR = [0, 0.45, 0, 0.95], MBR = [0.12, 0.78, 0, 1], MBH = [0.18, 0.86, 0, 1], MGD = [1.05, 0.9, 0, 1], MTM = [0, 0.26, 0, 0.95];

export function buildTerrainMesh() {
  const N = 208, st = (WORLD_RADIUS * 2) / N, hG = new Float32Array((N + 1) * (N + 1)), mb = new MeshBuilder();
  for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) hG[iz * (N + 1) + ix] = rawGroundHeight(-WORLD_RADIUS + ix * st, -WORLD_RADIUS + iz * st);
  const gH = (ix, iz) => hG[clamp(iz, 0, N) * (N + 1) + clamp(ix, 0, N)];
  const vt = (ix, iz) => {
    const x = -WORLD_RADIUS + ix * st, z = -WORLD_RADIUS + iz * st, y = gH(ix, iz);
    let nx = gH(ix - 1, iz) - gH(ix + 1, iz), ny = 2 * st, nz = gH(ix, iz - 1) - gH(ix, iz + 1); const iv = 1 / hypot(nx, ny, nz); nx *= iv; ny *= iv; nz *= iv;
    const b = classifyBiome(x, z, y, 1 - ny); let cl = CSN, em = 0, sp = 0.22, sk = 0.85, ao = clamp(0.74 + (y / 62) * 0.28, 0.7, 1);
    if (b === 'sea' || b === 'river') { cl = CBD; sp = 0.18; sk = 0; ao = 0.78; }
    else if (b === 'thermal-pool') { cl = [0.16, 0.72, 0.68]; em = 0.25; sp = 0.3; sk = 0; }
    else if (b === 'alpine-meadow') { const t = clamp((y - 12) / 19, 0, 1); cl = [lerp(CMD[0], 0.74, t * 0.52), lerp(CMD[1], 0.62, t * 0.44), lerp(CMD[2], 0.36, t * 0.38)]; sp = 0.14; sk = 0.15; }
    else if (b === 'oasis-meadow') { cl = COA; sp = 0.16; sk = 0.1; }
    else if (b === 'road') { const rm = roadProximity(x, z) * 0.82; cl = [lerp(CSN[0], CRD[0], rm), lerp(CSN[1], CRD[1], rm), lerp(CSN[2], CRD[2], rm)]; sp = 0.2; sk = 0.2; }
    else if (b === 'cliff') { cl = CCL; sp = 0.16; sk = 0.08; ao = 0.8; }
    else if (b === 'glacier') { cl = CIC; sp = 0.3; sk = 1; }
    return [x, y, z, nx, ny, nz, cl[0], cl[1], cl[2], em, sp, sk, ao];
  };
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) { const a = vt(ix, iz), b = vt(ix + 1, iz), c = vt(ix + 1, iz + 1), d = vt(ix, iz + 1); mb.v(...a); mb.v(...d); mb.v(...c); mb.v(...a); mb.v(...c); mb.v(...b); }
  return mb.f32();
}

export function buildWaterMesh() {
  const out = [], pV = (x, y, z, k) => out.push(x, y, z, k, max(0, y - rawGroundHeight(x, z)));
  const gr = (x0, x1, z0, z1, nx, nz, y, k, fn) => { const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz; for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) { const ax = x0 + ix * dx, az = z0 + iz * dz; if (!fn(ax + dx * 0.5, az + dz * 0.5)) continue; pV(ax, y, az, k); pV(ax, y, az + dz, k); pV(ax + dx, y, az + dz, k); pV(ax, y, az, k); pV(ax + dx, y, az + dz, k); pV(ax + dx, y, az, k); } };
  gr(310, 500, -500, 500, 26, 76, SEA_LEVEL, 0, (x, z) => rawGroundHeight(x, z) < SEA_LEVEL + 2.6);
  gr(-210, 90, -140, 260, 44, 50, RIVER_LEVEL, 1, (x, z) => gorgeRiverDistance(x, z).dist < 30 && rawGroundHeight(x, z) < RIVER_LEVEL + 1.6);
  gr(84, 146, 109, 171, 14, 14, 10.6, 2, (x, z) => hypot(x - 115, z - 140) < 30);
  return new Float32Array(out);
}

export function buildLandmarksAndPropsMesh() {
  const mb = new MeshBuilder(), B = mb.box.bind(mb), C = mb.cyl.bind(mb), R = mb.ring.bind(mb);
  {
    const { x, z } = LS[0], y = rawGroundHeight(x, z);
    C(x, y - 3, z, 22, 19, y + 1.4, 8, CST, MST); C(x, y + 1.4, z, 15, 13.5, y + 3, 8, CIR, MIR); C(x, y + 2.75, z, 14.2, 14.2, y + 3.15, 8, CBR, MBR);
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.7854, px = x + cos(a) * 10.5, pz = z + sin(a) * 10.5; C(px, y + 2.5, pz, 2.7, 0.65, y + 48, 6, CIR, MIR); B(px - cos(a) * 1.1, y + 24, pz - sin(a) * 1.1, 0.7, 41, 0.7, CBH, MBH, a); }
    R(x, y + 35, z, 11.5, 0.85, 22, CBH, MBH, 0.35, 0.4); R(x, y + 35, z, 8.2, 0.65, 18, CGD, [0.55, 0.9, 0, 1], -0.5, 1.1); C(x, y + 3, z, 2.4, 1.7, y + 5.8, 8, CBR, MBR);
  }
  {
    const lm = LS[1], dx = VS.bx - VS.ax, dz = VS.bz - VS.az, ln = hypot(dx, dz), yw = atan2(dz, dx), dy = VS.deckY, rx = -dz / ln, rz = dx / ln, mx = (VS.ax + VS.bx) * 0.5, mz = (VS.az + VS.bz) * 0.5;
    B(mx, dy - 1.1, mz, ln + 12, 2.2, 16, CST, MST, yw); B(mx, dy - 0.04, mz, ln + 10, 0.18, 12.2, [0.3, 0.33, 0.39], [0, 0.24, 0.1, 0.98], yw);
    for (const s of [-1, 1]) { B(mx + rx * s * 7.5, dy + 0.65, mz + rz * s * 7.5, ln + 6, 1.35, 0.95, CIR, MIR, yw); B(mx + rx * s * 7.5, dy + 1.4, mz + rz * s * 7.5, ln + 6, 0.25, 0.55, CBR, MBR, yw); }
    for (let i = 0; i < 6; i++) {
      const px = lerp(VS.ax, VS.bx, (i + 0.5) / 6), pz = lerp(VS.az, VS.bz, (i + 0.5) / 6);
      B(px, dy * 0.5 - 1.5, pz, 5.4, dy + 0.6, 17.6, CST, MST, yw); B(px, dy * 0.5 - 1, pz, 6.2, 2.2, 18.6, CIR, MIR, yw);
      if (i === 1 || i === 2 || i === 4) {
        const th = i === 2 ? 22 : 14;
        for (const s of [-1, 1]) { const tx = px + rx * s * 8.1, tz = pz + rz * s * 8.1; B(tx, dy + th * 0.5, tz, 2, th, 2, CST, MST, yw); B(tx, dy + th + 0.8, tz, 2.5, 1.6, 2.5, CBH, MBH, yw); B(tx, dy + th + 2.2, tz, 1.3, 1.4, 1.3, CGD, MGD, yw); }
        if (i === 2) { B(px, dy + 19.5, pz, 2.4, 1.8, 18.5, CBR, MBR, yw); B(px, dy + 21.8, pz, 1.4, 1.4, 18.5, CIR, MIR, yw); }
        const rY = dy + (i === 2 ? 17.6 : 12.2);
        for (let f = -3; f <= 3; f++) { const u = f / 3.5, fx = px + rx * u * 7.2, fz = pz + rz * u * 7.2, fy = rY - (1 - u * u) * 1.9; mb.tri([fx - rx * 0.75, fy, fz - rz * 0.75], [fx + rx * 0.75, fy, fz + rz * 0.75], [fx + (dx / ln) * 0.55, fy - 1.85, fz + (dz / ln) * 0.55], abs(f) % 2 === 0 ? CCR : CGD, [0.18, 0.35, 0, 1]); }
      }
      if (i < 5) { const nx = lerp(VS.ax, VS.bx, (i + 1.5) / 6), nz = lerp(VS.az, VS.bz, (i + 1.5) / 6); B(lerp(px, (px + nx) * 0.5, 0.5), dy - 6.8, lerp(pz, (pz + nz) * 0.5, 0.5), 11, 2.6, 14.2, CST, MST, yw, 0.52); B(lerp((px + nx) * 0.5, nx, 0.5), dy - 6.8, lerp((pz + nz) * 0.5, nz, 0.5), 11, 2.6, 14.2, CST, MST, yw, -0.52); }
    }
    B(lm.x + rx * 14, dy - 2.6, lm.z + rz * 14, 26, 2.4, 7.5, CIR, MIR, yw + 0.14, -0.18);
    const bx = lm.x + lm.beaconOffset.x, bz = lm.z + lm.beaconOffset.z; C(bx, dy - 0.2, bz, 4.4, 4, dy + 2, 8, CBR, MBR); C(bx, dy + 2, bz, 1.6, 1.2, dy + 4.3, 8, CIR, MIR);
  }
  {
    const lm = LS[2], dX = lm.x + 7, dZ = lm.z - 8, y = 42.6;
    C(dX, y - 12, dZ, 28, 25, y + 0.6, 12, CST, MST); C(dX, y + 0.6, dZ, 21.5, 20.5, y + 10.8, 16, [0.36, 0.43, 0.54], MST); C(dX, y + 9.4, dZ, 22, 22, y + 11.4, 18, CBR, MBR);
    mb.dome(dX, y + 11.2, dZ, 19.8, 8, 18, [0.46, 0.58, 0.74], [0.04, 0.48, 0.18, 0.98], 4); R(dX, y + 11.2, dZ, 20.1, 0.65, 24, CBH, MBH, 0, 0.6); R(dX, y + 11.2, dZ, 20.1, 0.65, 24, CBH, MBH, 0, -0.95);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, ba = a + 0.3927; B(dX + cos(a) * 21, y + 5.2, dZ + sin(a) * 21, 0.8, 4.2, 2.6, CGD, MGD, -a); B(dX + cos(ba) * 22.6, y + 4.8, dZ + sin(ba) * 22.6, 3.2, 9.6, 2.2, CST, MST, -ba); }
    const tY = -0.68, tP = 0.52, tCx = dX + 7.5, tCy = y + 23, tCz = dZ + 8.5, tpX = 11.2 * cos(tP);
    B(tCx, tCy, tCz, 22, 3.2, 3.2, CBH, MBH, tY, tP); B(tCx + tpX * cos(tY), tCy + 11.2 * sin(tP), tCz + tpX * sin(tY), 1.8, 3.8, 3.8, CCY, [0.85, 0.9, 0, 1], tY, tP);
    const rDx = OR.bx - OR.ax, rDz = OR.bz - OR.az, rY = atan2(rDz, rDx), rL = hypot(rDx, rDz), rrX = -rDz / rL, rrZ = rDx / rL;
    for (let i = 0; i <= 16; i++) { const t = i / 16, sx = lerp(OR.ax, OR.bx, t), sz = lerp(OR.az, OR.bz, t), sy = surfaceHeight(sx, sz); B(sx, sy - 0.25, sz, 3.1, 0.7, 6.2, CIR, MIR, rY); if (i % 3 === 0) for (const s of [-1, 1]) { B(sx + rrX * s * 3.1, sy + 1.2, sz + rrZ * s * 3.1, 0.35, 2.4, 0.35, CBR, MBR, rY); B(sx + rrX * s * 3.1, sy + 2.55, sz + rrZ * s * 3.1, 0.68, 0.68, 0.68, CGD, MGD, rY); } }
    const bx = lm.x + lm.beaconOffset.x, bz = lm.z + lm.beaconOffset.z, by = surfaceHeight(bx, bz);
    C(bx, by - 2, bz, 8.6, 8.2, by + 0.5, 10, CST, MST); C(bx, by + 0.5, bz, 8.4, 8.4, by + 0.85, 10, CBR, MBR); C(bx, by + 0.85, bz, 2.6, 2, by + 3.8, 8, CIR, MIR); C(bx, by + 3.8, bz, 2.9, 2.3, by + 4.4, 12, CBH, MBH);
    for (const s of [-1, 1]) B(bx + s * 2.5, by + 6.4, bz, 0.75, 5.4, 0.75, CBH, MBH, 0, s * -0.18);
  }
  {
    const { x, z } = LS[3], y = 10.4;
    C(x, y - 2, z, 12, 10.5, y + 3.4, 12, CIR, MIR); C(x, y + 3.1, z, 11.2, 11.2, y + 3.55, 12, CBR, MBR);
    B(x - 16, y + 2.4, z - 12, 34, 0.9, 5.2, CIR, MIR, 0.62); B(x + 17, y + 2.4, z - 10, 34, 0.9, 5.2, CIR, MIR, -0.54);
    for (const [cx, cz, h] of [[x - 18, z + 16, 36], [x + 20, z + 14, 32]]) { C(cx, y - 1, cz, 5.6, 3.4, y + h, 12, CIR, MIR); C(cx, y + h * 0.55, cz, 4.9, 4.7, y + h * 0.62, 12, CBR, MBR); C(cx, y + h - 2.2, cz, 3.8, 3.8, y + h + 0.6, 12, CCY, [0.85, 0.9, 0, 1]); B((cx + x) * 0.5, y + 12, (cz + z) * 0.5, 24, 2.2, 2.2, CBR, MBR, atan2(cz - z, cx - x)); }
    C(x, y + 3.5, z, 3, 2, y + 7.2, 8, CBH, MBH);
  }
  {
    const lm = LS[4], tX = lm.x + 8, tZ = lm.z - 2, y = 35.5;
    C(tX, y - 16, tZ, 23, 19.5, y + 2.2, 12, CST, MST); C(tX, y + 2.2, tZ, 20, 20, y + 3, 12, CBR, MBR);
    for (const [y0, y1, r0, r1, cl] of [[3, 15, 10.5, 9.1, CIV], [15, 27, 9.1, 7.9, CCR], [27, 39, 7.9, 6.8, CIV], [39, 50, 6.8, 5.9, CCR], [50, 55, 5.9, 6.4, CIR]]) C(tX, y + y0, tZ, r0, r1, y + y1, 14, cl, [0.04, 0.44, 0.04, 0.98]);
    for (const wy of [12, 24, 36, 46]) B(tX - 8.2, y + wy, tZ + 3.5, 1.2, 2.4, 1.4, CGD, MGD, -0.4);
    C(tX, y + 54.5, tZ, 8.8, 9, y + 56, 16, CBH, MBH); C(tX, y + 56, tZ, 5.4, 5.4, y + 63.8, 16, CGD, MGD);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; B(tX + cos(a) * 5.65, y + 59.9, tZ + sin(a) * 5.65, 0.48, 8.2, 0.48, CIR, MIR, -a); }
    mb.dome(tX, y + 63.8, tZ, 5.8, 6, 16, CBH, MBH); C(tX, y + 69.2, tZ, 0.7, 0.14, y + 79, 8, CBH, [0.35, 0.9, 0, 1]);
    for (const [mx, mz, h] of [[lm.x - 10, lm.z - 32, 52], [lm.x - 6, lm.z + 30, 46]]) { const my = rawGroundHeight(mx, mz); C(mx, my - 2, mz, 2.8, 0.5, my + h, 4, CIR, MIR); B(mx, my + h * 0.62, mz, 1.2, 1, 11.5, CBR, MBR); B(mx, my + h * 0.82, mz, 1, 0.8, 7.5, CBR, MBR); C(mx, my + h, mz, 1, 0.4, my + h + 2.2, 6, CCR, MGD); }
    const bx = lm.x + lm.beaconOffset.x, bz = lm.z + lm.beaconOffset.z; C(bx, y + 1.8, bz, 3.6, 3, y + 3.4, 8, CBR, MBR); C(bx, y + 3.4, bz, 1.6, 1.2, y + 5.6, 8, CIR, MIR);
    B(352, SEA_LEVEL + 1.8, -58, 34, 0.75, 6.2, CTM, MTM);
    for (let p = 0; p < 5; p++) for (const s of [-2.6, 2.6]) { const px = 338 + p * 7; C(px, SEA_LEVEL - 2.5, -58 + s, 0.42, 0.36, SEA_LEVEL + 3.2, 6, CTM, MTM); if (p === 4) C(px, SEA_LEVEL + 3.2, -58 + s, 0.45, 0.5, SEA_LEVEL + 4.3, 6, CGD, MGD); }
  }
  for (const v of GEOTHERMAL_VENTS) { const vy = rawGroundHeight(v.x, v.z); C(v.x, vy - 1.5, v.z, 5.8, 2.8, vy + 2.4, 7, [0.24, 0.27, 0.33], [0, 0.22, 0.05, 0.9]); C(v.x, vy + 1.9, v.z, 2.2, 1.9, vy + 2.55, 7, [0.18, 0.9, 0.84], [0.92, 0.85, 0, 1]); }
  for (const c of SIGNAL_CAIRNS) { const cy = surfaceHeight(c.x, c.z); C(c.x, cy - 0.6, c.z, 2.4, 1.4, cy + 2.1, 6, CST, MST); C(c.x, cy + 2.1, c.z, 0.24, 0.16, cy + 6.4, 6, CBH, MBH); B(c.x, cy + 5.4, c.z, 2.4, 0.85, 0.18, CGD, MGD, 0.4); }
  for (const op of OS) { const oy = surfaceHeight(op.x, op.z); C(op.x, oy - 0.3, op.z, 1.6, 1.3, oy + 0.55, 7, CST, MST); C(op.x, oy + 0.4, op.z, 0.9, 0.25, oy + 1.4, 6, [1, 0.64, 0.16], [1.3, 0.8, 0, 1]); }
  return mb.f32();
}

export function buildArmillaryMesh() { const mb = new MeshBuilder(); mb.ring(0, 0, 0, 9.2, 0.45, 24, CBH, [0.35, 0.9, 0, 1], 0.55, 0.2); mb.ring(0, 0, 0, 6.8, 0.38, 22, CGD, [0.85, 0.95, 0, 1], -0.72, 1.1); mb.cyl(0, -1.6, 0, 1.4, 1.4, 1.6, 8, CCY, [1.1, 0.95, 0, 1]); return mb.f32(); }
export function buildAirshipMesh() {
  const mb = new MeshBuilder();
  for (const [y0, y1, r0, r1, cl] of [[2.8, 5.2, 2.8, 5.8, CCR], [5.2, 8.6, 5.8, 6.9, CIV], [8.6, 12, 6.9, 5.6, CCR], [12, 14.5, 5.6, 2.2, CIV], [14.5, 15.6, 2.2, 0.2, CBH]]) mb.cyl(0, y0, 0, r0, r1, y1, 14, cl, [0.1, 0.3, 0, 0.98]);
  mb.ring(0, 8.6, 0, 7.05, 0.35, 20, CBH, [0.45, 0.88, 0, 1], 1.5708, 0); mb.cyl(0, 1.4, 0, 1.3, 1.8, 3, 8, CGD, [1.35, 0.9, 0, 1]);
  mb.box(0, -1.5, 0, 4.6, 1.7, 2.2, CTM, MTM); for (const s of [-1, 1]) mb.box(0, -1.35, s * 1.15, 2.8, 0.85, 0.12, CGD, MGD);
  for (const [cx, cz] of [[-1.6, -0.8], [1.6, -0.8], [-1.6, 0.8], [1.6, 0.8]]) mb.cyl(cx, -0.6, cz, 0.09, 0.09, 3.4, 4, CBR, MBR);
  mb.box(-3.6, 7.5, 0, 3.8, 3.2, 0.22, CCR, [0.1, 0.35, 0, 1]); return mb.f32();
}
export function buildSchoonerMesh() {
  const mb = new MeshBuilder();
  mb.box(0, 0.8, 0, 11.5, 1.9, 3.6, CTM, MTM); mb.box(6.4, 1.2, 0, 3.2, 1.5, 2.2, CTM, MTM); mb.box(-2.4, 2.3, 0, 4.2, 1.4, 2.7, CIV, [0, 0.32, 0, 0.98]);
  for (const s of [-1, 1]) mb.box(-2.4, 2.4, s * 1.38, 2.6, 0.72, 0.12, CGD, MGD); mb.cyl(1.4, 1.6, 0, 0.24, 0.14, 15.2, 6, CTM, MTM);
  mb.quad([1.2, 3.4, 0.2], [-4.4, 3.6, 1.4], [-3.2, 12.2, 0.9], [1.2, 14, 0.15], CIV, [0.14, 0.25, 0, 1]);
  mb.tri([1.6, 13.8, 0], [8.2, 2.8, 0.2], [1.6, 3.4, 0.8], [0.98, 0.76, 0.36], [0.18, 0.28, 0, 1]); mb.tri([1.4, 15.2, 0], [1.4, 14.2, 0], [-1.6, 14.7, 0.3], CCR, [0.25, 0.4, 0, 1]); return mb.f32();
}
export function buildPineTreeMesh() {
  const mb = new MeshBuilder(); mb.cyl(0, -0.5, 0, 0.5, 0.24, 4.2, 6, CTM, [0, 0.24, 0, 0.86]);
  [[2.2, 5.2, 3.3, 0.9, [0.11, 0.28, 0.2], 0.1], [4.2, 7.4, 2.75, 0.75, [0.13, 0.34, 0.24], 0.18], [6.2, 9.4, 2.15, 0.55, [0.16, 0.38, 0.28], 0.28], [8, 11.2, 1.55, 0.3, [0.68, 0.79, 0.86], 0.72], [9.8, 12.6, 0.95, 0.06, [0.82, 0.88, 0.94], 0.85]].forEach(([y0, y1, r0, r1, cl, sk], idx) => {
    mb.cyl(0, y0, 0, r0, r1, y1, 7, cl, [0, 0.18, sk, 0.92 + idx * 0.02], true, idx * 0.45);
    if (idx < 3) for (let b = 0; b < 5; b++) { const a = (b / 5) * TAU + idx * 0.65; mb.box(cos(a) * r0 * 0.56, y0 + 0.65, sin(a) * r0 * 0.56, r0 * 0.72, 0.42, 0.95, idx === 2 ? [0.64, 0.76, 0.84] : cl, [0, 0.18, idx === 2 ? 0.65 : sk, 0.94], a, -0.28); }
  }); return mb.f32();
}
export function buildBirchTreeMesh() {
  const mb = new MeshBuilder(); mb.cyl(0, -0.4, 0, 0.36, 0.2, 4.8, 6, [0.78, 0.76, 0.72], [0, 0.22, 0, 0.9]);
  mb.cyl(0, 3.4, 0, 2.5, 1.5, 6.2, 7, [0.86, 0.52, 0.14], [0.04, 0.18, 0.08, 0.95]);
  mb.cyl(0.6, 5.2, 0.4, 1.9, 0.6, 8.2, 7, [0.96, 0.7, 0.2], [0.05, 0.2, 0.12, 1], true, 0.4); mb.cyl(-0.5, 4.8, -0.4, 1.7, 0.5, 7.6, 7, [0.9, 0.58, 0.16], [0.04, 0.2, 0.1, 0.98], true, 1.1); return mb.f32();
}
export function buildCabinMesh() {
  const mb = new MeshBuilder(), B = mb.box.bind(mb), rY = 4.1, pY = 7.2, sC = [0.89, 0.93, 0.98];
  B(0, 0.55, 0, 7.6, 1.1, 6.2, CST, MST); B(0, 2.6, -0.3, 6.6, 3, 4.8, CTM, MTM);
  mb.tri([-3.3, rY, 2.1], [3.3, rY, 2.1], [0, pY, 2.1], CTM, MTM); mb.tri([3.3, rY, -2.7], [-3.3, rY, -2.7], [0, pY, -2.7], CTM, MTM);
  mb.quad([-4, rY - 0.35, -3.3], [-4, rY - 0.35, 3.5], [0, pY + 0.18, 3.5], [0, pY + 0.18, -3.3], sC, [0, 0.24, 0.78, 1]);
  mb.quad([4, rY - 0.35, 3.5], [4, rY - 0.35, -3.3], [0, pY + 0.18, -3.3], [0, pY + 0.18, 3.5], sC, [0, 0.24, 0.78, 1]);
  B(0, pY + 0.22, 0.1, 0.48, 0.34, 6.9, [0.22, 0.3, 0.38], MIR); for (const s of [-2.9, 2.9]) B(s, 2.45, 3, 0.34, 3.1, 0.34, CTM, MTM);
  B(0, 0.35, 3.4, 2.2, 0.35, 0.9, CTM, MTM); B(1.9, 6.2, -1.5, 1.1, 3.6, 1.1, CST, MST); B(1.9, 8.15, -1.5, 1.35, 0.18, 1.35, CIR, MIR);
  for (const s of [-1.6, 1.6]) B(s, 2.6, 2.14, 1.4, 1.3, 0.14, CGD, MGD); B(0, 5.15, 2.14, 1, 0.95, 0.14, CGD, MGD);
  B(0, 2.05, 2.15, 1.15, 2.1, 0.14, CBR, MBR); for (const s of [-3.34, 3.34]) B(s, 2.6, -0.3, 0.14, 1.3, 1.85, CGD, MGD); return mb.f32();
}
export function buildRockMesh() { const mb = new MeshBuilder(); mb.cyl(0, -1.2, 0, 3.4, 1.3, 4.9, 7, [0.88, 0.91, 0.96], [0, 0.22, 0.22, 0.92]); return mb.f32(); }
export function buildLanternPostMesh() { const mb = new MeshBuilder(); mb.cyl(0, -0.4, 0, 0.26, 0.18, 4.8, 6, CIR, MIR); mb.box(0.65, 4.75, 0, 1.4, 0.22, 0.22, CBR, MBR); mb.cyl(1.2, 3.9, 0, 0.38, 0.44, 4.65, 6, CGD, MGD); return mb.f32(); }
export function buildTurbineMesh() { const mb = new MeshBuilder(); mb.cyl(0, -0.5, 0, 1.1, 0.42, 16.5, 8, CIV, MIR); mb.box(0, 16.5, 0, 2.4, 1.4, 1.4, CBH, MBH); return mb.f32(); }
export function buildTurbineBladesMesh() { const mb = new MeshBuilder(); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; mb.box(cos(a) * 3.6, sin(a) * 3.6, 0.9, 6.8, 0.55, 0.15, CCR, [0.06, 0.5, 0, 1], 0, a); } return mb.f32(); }

export function buildWorldInstances() {
  const rand = mulberry32(20261225), pines = [], birches = [], cabins = [], rocks = [], lanterns = [], turbines = [], chimneys = [];
  const colliders = [{ x: -295, z: 165, r: 12.5 }, { x: 92, z: -153, r: 22.8 }, { x: 97, z: 156, r: 6.2 }, { x: 135, z: 154, r: 6.2 }, { x: 333, z: -22, r: 12.2 }, { x: 315, z: -52, r: 3.4 }, { x: 319, z: 10, r: 3.4 }];
  const ps = (a, x, y, z, s, yw, r = 1, g = 1, b = 1) => a.push(x, y, z, s, yw, r, g, b);
  const clr = (x, z, pd = 20) => { if (roadProximity(x, z) > 0.18) return false; for (const l of LS) if (hypot(x - l.x, z - l.z) < (l.kind === 'viaduct' ? 30 : 34)) return false; for (const o of OS) if (hypot(x - o.x, z - o.z) < pd) return false; return true; };
  for (let i = 0; i < 1200 && pines.length / 8 < 420; i++) {
    const x = -420 + rand() * 755, z = -390 + rand() * 780; if (!clr(x, z, 15)) continue;
    const y = rawGroundHeight(x, z); if (y < RIVER_LEVEL + 1.8 || y > 44) continue;
    const sl = hypot(rawGroundHeight(x + 2, z) - y, rawGroundHeight(x, z + 2) - y) * 0.5; if (sl > 0.44) continue;
    const bio = classifyBiome(x, z, y, sl), sc = 0.72 + rand() * 0.82;
    if ((bio === 'alpine-meadow' || bio === 'oasis-meadow') && rand() < 0.38 && birches.length / 8 < 160) ps(birches, x, y - 0.2, z, sc * 0.95, rand() * TAU, 0.95 + rand() * 0.1, 0.88 + rand() * 0.15, 0.85);
    else { const f = y > 30 ? 1.12 : 0.95; ps(pines, x, y - 0.2, z, sc, rand() * TAU, 0.92 * f, 1, 0.98 * f); }
    colliders.push({ x, z, r: 0.95 * sc });
  }
  const hT = [-198, 74, 1.2, -186, 62, 1.35, -174, 52, 1.1, -146, 128, 1.25, -132, 118, 1.15, -120, 124, 1.05, -42, 48, 1.2, -34, 62, 1.3, -52, 22, 1.15, 40, -138, 1.15, 48, -148, 1.25, 108, -134, 1.2, 116, -144, 1.1, 66, -154, 1.3, 274, -22, 1.1, 278, -34, 1.2, 296, 20, 1.15, 308, 18, 1.05];
  for (let i = 0; i < hT.length; i += 3) { const tx = hT[i], tz = hT[i + 1], sc = hT[i + 2], ty = rawGroundHeight(tx, tz); if (tx < -130 && tz > 80) ps(birches, tx, ty - 0.2, tz, sc, tx * 0.5, 1.05, 0.98, 0.88); else ps(pines, tx, ty - 0.2, tz, sc, tx * 0.7, 1, 1.02, 1.06); colliders.push({ x: tx, z: tz, r: 0.95 * sc }); }
  for (const op of OS) {
    for (let c = 0; c < op.cabins; c++) { const a = (c / op.cabins) * TAU + 0.55, d = 11.5 + (c % 2) * 3.5, cx = op.x + cos(a) * d, cz = op.z + sin(a) * d, cy = rawGroundHeight(cx, cz) - 0.3, sc = 0.92 + (c % 2) * 0.16, yw = a + 1.57; ps(cabins, cx, cy, cz, sc, yw); colliders.push({ x: cx, z: cz, r: 4.6 * sc }); chimneys.push({ x: cx + 1.9 * sc * cos(yw) + 1.5 * sc * sin(yw), y: cy + 8.3 * sc, z: cz + 1.9 * sc * sin(yw) - 1.5 * sc * cos(yw) }); }
    if (op.hasTurbine) { const tx = op.x - 16, tz = op.z + 12; ps(turbines, tx, rawGroundHeight(tx, tz) - 0.2, tz, 1, 0.5); colliders.push({ x: tx, z: tz, r: 2 }); }
  }
  for (let i = 0; i < 46; i++) ps(rocks, 374 + rand() * 112, SEA_LEVEL - 1.2, -420 + rand() * 840, 2.2 + rand() * 4.4, rand() * TAU, 0.55, 0.8, 0.98);
  for (let i = 0; i < 94; i++) { const x = -430 + rand() * 750, z = -400 + rand() * 800; if (!clr(x, z, 22)) continue; const y = rawGroundHeight(x, z), sc = 0.85 + rand() * 1.65; if (y >= 6) { ps(rocks, x, y - 0.8, z, sc, rand() * TAU, 0.36, 0.4, 0.48); colliders.push({ x, z, r: 2.4 * sc }); } }
  const nM = new Map(ROUTE_NODES.map((n) => [n.id, n]));
  for (const [aId, bId] of ROUTE_EDGES) { const a = nM.get(aId), b = nM.get(bId), ln = hypot(b.x - a.x, b.z - a.z), ct = max(1, floor(ln / 36)), yw = atan2(b.z - a.z, b.x - a.x), rx = -(b.z - a.z) / ln, rz = (b.x - a.x) / ln; for (let i = 1; i < ct; i++) { const t = i / ct, s = i % 2 === 0 ? 1 : -1, px = lerp(a.x, b.x, t) + rx * s * 8.2, pz = lerp(a.z, b.z, t) + rz * s * 8.2, py = surfaceHeight(px, pz); if (py > RIVER_LEVEL + 1) ps(lanterns, px, py - 0.1, pz, 1, yw + (s > 0 ? 1.57 : -1.57)); } }
  return { pines: new Float32Array(pines), birches: new Float32Array(birches), cabins: new Float32Array(cabins), rocks: new Float32Array(rocks), lanterns: new Float32Array(lanterns), turbines: new Float32Array(turbines), chimneys, colliders };
}

export function buildCrawlerMesh() {
  const mb = new MeshBuilder(), B = mb.box.bind(mb), ST = [0.22, 0.26, 0.32];
  for (const s of [-1, 1]) {
    const z = s * 1.66;
    B(0, 0.64, z, 5.5, 1.08, 0.88, CIR, MIR); B(2.58, 0.84, z, 1.15, 0.82, 0.84, CIR, MIR, 0, 0.4); B(-2.58, 0.82, z, 1.05, 0.8, 0.84, CIR, MIR, 0, -0.36);
    for (let w = -2; w <= 2; w++) B(w * 1.02, 0.56, z + s * 0.46, 0.56, 0.56, 0.16, CBR, MBR);
    for (let c = -5; c <= 5; c++) B(c * 0.48, 1.22, z, 0.16, 0.1, 0.96, [0.13, 0.16, 0.21], MIR);
    B(0, 1.36, z + s * 0.08, 5.8, 0.16, 1.08, ST, [0, 0.66, 0, 0.96]);
  }
  B(-0.08, 1.56, 0, 5.4, 1.04, 2.64, CBR, MBR); B(-0.12, 1.62, 0, 5.48, 0.28, 2.74, CCR, [0.06, 0.5, 0, 1]);
  B(0.62, 2.44, 0, 2.95, 1.06, 2.34, CIV, [0.03, 0.48, 0.06, 1]); B(0.5, 3.04, 0, 2.75, 0.2, 2.16, ST, [0, 0.7, 0, 1]);
  B(0.45, 3.18, 0, 2.1, 0.08, 1.75, [0.12, 0.24, 0.42], [0.06, 0.85, 0, 1]); B(-1.72, 2.24, 0, 1.65, 0.92, 2.18, ST, MIR);
  for (const cz of [-0.62, 0, 0.62]) B(-1.82, 2.86, cz, 0.85, 0.44, 0.46, cz === 0 ? CCR : CBR, [0.04, 0.55, 0, 1]);
  B(2.04, 2.44, 0, 0.22, 0.74, 1.98, CGD, MGD, 0, -0.24);
  for (const s of [-1, 1]) { B(0.78, 2.46, s * 1.19, 1.92, 0.6, 0.08, CGD, MGD); mb.cyl(-1.05, 2.1, s * 1.15, 0.14, 0.12, 3.65, 6, CIR, MIR); B(-2.8, 1.66, s * 0.94, 0.18, 0.28, 0.44, [1, 0.26, 0.12], MGD); mb.cyl(2.74, 1.54, s * 0.92, 0.34, 0.34, 1.98, 8, CBH, MBH); B(2.92, 1.74, s * 0.92, 0.22, 0.44, 0.52, [1, 0.92, 0.68], [1.65, 1, 0, 1]); }
  B(1.78, 3.22, 0, 0.32, 0.26, 1.62, [1, 0.88, 0.58], [1.4, 0.9, 0, 1]); B(2.96, 1.02, 0, 0.44, 0.54, 2.94, ST, MIR); return mb.f32();
}
export function buildCrawlerDishMesh() { const mb = new MeshBuilder(); mb.cyl(0, 0, 0, 0.18, 0.14, 0.75, 6, CIR, MIR); mb.cyl(0, 0.68, 0, 0.22, 0.95, 1.15, 10, CBH, MBH); mb.cyl(0, 1, 0, 0.2, 0.08, 1.55, 6, CGD, MGD); return mb.f32(); }
export function buildExplorerMesh() {
  const mb = new MeshBuilder(), B = mb.box.bind(mb), PK = [0.92, 0.3, 0.12];
  for (const s of [-1, 1]) { B(0, 0.46, s * 0.22, 0.34, 0.92, 0.28, CIR, MIR); B(0.08, 0.14, s * 0.22, 0.44, 0.26, 0.3, [0.14, 0.16, 0.22], MIR); B(0.14, 1.28, s * 0.5, 0.3, 0.76, 0.24, PK, [0.05, 0.35, 0, 1], 0, -0.35); }
  B(0, 1.32, 0, 0.58, 0.92, 0.76, PK, [0.06, 0.35, 0.05, 1]); B(0, 0.98, 0, 0.62, 0.16, 0.8, CBR, MBR); B(0.02, 1.96, 0, 0.52, 0.5, 0.52, [0.95, 0.93, 0.88], [0.05, 0.3, 0.1, 1]);
  B(0.24, 1.98, 0, 0.16, 0.24, 0.36, CCY, [0.85, 0.95, 0, 1]); B(0.28, 2.18, 0, 0.2, 0.14, 0.18, [1, 0.92, 0.66], [1.4, 1, 0, 1]);
  B(-0.42, 1.36, 0, 0.38, 0.74, 0.54, CBR, MBR); mb.cyl(-0.56, 1.08, 0, 0.14, 0.14, 1.72, 8, CGD, MGD); B(-0.52, 1.72, 0.18, 1.05, 0.16, 0.28, CBH, [0.22, 0.5, 0, 1], 0.25, -0.22); return mb.f32();
}
export function buildGliderMesh() {
  const mb = new MeshBuilder(), B = mb.box.bind(mb); B(0.1, 2.65, 0, 2.2, 0.16, 0.22, CBH, MBH);
  for (const s of [-1, 1]) { B(-0.25, 2.75, s * 1.95, 1.95, 0.1, 3.75, [1, 0.72, 0.2], [0.62, 0.78, 0, 1], s * -0.26, 0.05); B(0.45, 2.8, s * 2, 0.24, 0.18, 3.85, CBH, MBH, s * -0.26, 0.05); B(-0.85, 2.88, s * 3.85, 0.82, 0.12, 0.92, CCR, [0.38, 0.7, 0, 1], s * -0.35, 0.1); B(0, 2.15, s * 0.42, 0.12, 1.2, 0.12, CIR, MIR); }
  return mb.f32();
}
export function buildBeaconRotorMesh() { const mb = new MeshBuilder(); mb.ring(0, 2.2, 0, 2.4, 0.24, 20, CBH, [0.35, 0.9, 0, 1], 0.25, 0); mb.ring(0, 2.2, 0, 1.65, 0.18, 18, CGD, MGD, -0.45, 0.9); mb.cyl(0, 1.2, 0, 0.85, 0.35, 3.3, 6, [1, 0.94, 0.72], [1.45, 1, 0, 1]); return mb.f32(); }
export function buildBirdMesh() { const mb = new MeshBuilder(); mb.box(0, 0, 0, 1.6, 0.24, 0.32, [0.96, 0.97, 1], [0.12, 0.4, 0, 1]); for (const s of [-1, 1]) mb.box(-0.1, 0.14, s * 1.25, 0.65, 0.1, 2.3, [0.94, 0.96, 1], [0.1, 0.4, 0, 1], s * -0.22, 0); return mb.f32(); }
export function buildCaribouMesh() { const mb = new MeshBuilder(); mb.box(0, 1.4, 0, 1.9, 0.72, 0.62, [0.58, 0.47, 0.38], [0, 0.2, 0, 0.95]); mb.box(1.05, 1.98, 0, 0.56, 0.66, 0.38, [0.76, 0.72, 0.66], [0, 0.2, 0, 1], 0, 0.22); for (const [lx, lz] of [[0.65, 0.2], [0.65, -0.2], [-0.68, 0.2], [-0.68, -0.2]]) mb.box(lx, 0.54, lz, 0.16, 1.08, 0.16, [0.35, 0.3, 0.26], [0, 0.2, 0, 0.9]); for (const s of [-1, 1]) mb.box(1.12, 2.55, s * 0.28, 0.12, 0.72, 0.42, [0.85, 0.76, 0.58], [0, 0.35, 0, 1], s * 0.32, 0.22); return mb.f32(); }