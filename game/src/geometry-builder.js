// Procedural 3D mesh builders for SUNLINE: terrain grid, 5 architectural landmarks,
// brass tracked snow crawler, explorer character, route pylons, geothermal vents, and cairns.

import { GEOTHERMAL_VENTS, LANDMARK_SPECS, ROUTE_EDGES, ROUTE_NODES, SEA_LEVEL, SIGNAL_CAIRNS, WORLD_RADIUS } from './config.js';
import { clamp, lerp, mulberry32 } from './random.js';
import { classifyBiome, OBSERVATORY_RAMP, rawGroundHeight, roadProximity, surfaceHeight, VIADUCT_SPAN } from './terrain.js';

export class MeshBuilder {
  constructor() {
    this.data = [];
  }

  // Push one vertex: pos(3), norm(3), col(3), mat(4: emissive, spec, sparkle, ao)
  vertex(px, py, pz, nx, ny, nz, r, g, b, emissive = 0, spec = 0.25, sparkle = 0, ao = 1) {
    this.data.push(px, py, pz, nx, ny, nz, r, g, b, emissive, spec, sparkle, ao);
  }

  tri(a, b, c, col, mat = [0, 0.25, 0, 1], flip = false) {
    const p1 = flip ? c : b;
    const p2 = flip ? b : c;
    const ux = p1[0] - a[0];
    const uy = p1[1] - a[1];
    const uz = p1[2] - a[2];
    const vx = p2[0] - a[0];
    const vy = p2[1] - a[1];
    const vz = p2[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    this.vertex(a[0], a[1], a[2], nx, ny, nz, col[0], col[1], col[2], mat[0], mat[1], mat[2], mat[3]);
    this.vertex(p1[0], p1[1], p1[2], nx, ny, nz, col[0], col[1], col[2], mat[0], mat[1], mat[2], mat[3]);
    this.vertex(p2[0], p2[1], p2[2], nx, ny, nz, col[0], col[1], col[2], mat[0], mat[1], mat[2], mat[3]);
  }

  quad(a, b, c, d, col, mat = [0, 0.25, 0, 1]) {
    this.tri(a, b, c, col, mat);
    this.tri(a, c, d, col, mat);
  }

  // Rotated axis-aligned box centered at (cx, cy, cz) with yaw rotation around Y.
  box(cx, cy, cz, sx, sy, sz, col, mat = [0, 0.35, 0, 1], yaw = 0, pitch = 0) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const cyaw = Math.cos(yaw);
    const syaw = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    const xf = (x, y, z) => {
      // Apply pitch around Z (forward=+X), then yaw around Y.
      const px = x * cp - y * sp;
      const py = x * sp + y * cp;
      const pz = z;
      return [
        cx + px * cyaw - pz * syaw,
        cy + py,
        cz + px * syaw + pz * cyaw,
      ];
    };

    const p000 = xf(-hx, -hy, -hz);
    const p100 = xf(hx, -hy, -hz);
    const p110 = xf(hx, hy, -hz);
    const p010 = xf(-hx, hy, -hz);
    const p001 = xf(-hx, -hy, hz);
    const p101 = xf(hx, -hy, hz);
    const p111 = xf(hx, hy, hz);
    const p011 = xf(-hx, hy, hz);

    this.quad(p001, p101, p111, p011, col, mat); // +Z
    this.quad(p100, p000, p010, p110, col, mat); // -Z
    this.quad(p101, p100, p110, p111, col, mat); // +X
    this.quad(p000, p001, p011, p010, col, mat); // -X
    this.quad(p011, p111, p110, p010, col, mat); // +Y
    this.quad(p000, p100, p101, p001, col, mat); // -Y
  }

  // Tapered vertical prism / cylinder from base y0 (radius r0) to top y1 (radius r1).
  cylinder(cx, y0, cz, r0, r1, y1, segs, col, mat = [0, 0.35, 0, 1], capTop = true) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const b0 = [cx + c0 * r0, y0, cz + s0 * r0];
      const b1 = [cx + c1 * r0, y0, cz + s1 * r0];
      const t1 = [cx + c1 * r1, y1, cz + s1 * r1];
      const t0 = [cx + c0 * r1, y1, cz + s0 * r1];
      this.quad(b0, b1, t1, t0, col, mat);

      if (capTop && r1 > 0.02) {
        this.tri([cx, y1, cz], t0, t1, col, mat);
      }
    }
  }

  // Dome / hemisphere centered at (cx, cy, cz) with optional open slit angle for observatory.
  dome(cx, cy, cz, radius, rings, segs, col, mat = [0, 0.45, 0, 1], slitSeg = -1) {
    for (let r = 0; r < rings; r++) {
      const phi0 = (r / rings) * Math.PI * 0.5;
      const phi1 = ((r + 1) / rings) * Math.PI * 0.5;
      const y0 = cy + Math.sin(phi0) * radius;
      const y1 = cy + Math.sin(phi1) * radius;
      const rad0 = Math.cos(phi0) * radius;
      const rad1 = Math.cos(phi1) * radius;

      for (let s = 0; s < segs; s++) {
        if (s === slitSeg && r >= 1) continue;
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        const p00 = [cx + Math.cos(a0) * rad0, y0, cz + Math.sin(a0) * rad0];
        const p10 = [cx + Math.cos(a1) * rad0, y0, cz + Math.sin(a1) * rad0];
        const p11 = [cx + Math.cos(a1) * rad1, y1, cz + Math.sin(a1) * rad1];
        const p01 = [cx + Math.cos(a0) * rad1, y1, cz + Math.sin(a0) * rad1];
        this.quad(p00, p10, p11, p01, col, mat);
      }
    }
  }

  // Vertical ring / astrolabe band.
  ring(cx, cy, cz, radius, tube, segs, col, mat, tiltX = 0, tiltY = 0) {
    const ctX = Math.cos(tiltX);
    const stX = Math.sin(tiltX);
    const ctY = Math.cos(tiltY);
    const stY = Math.sin(tiltY);

    const rot = (x, y, z) => {
      const y1 = y * ctX - z * stX;
      const z1 = y * stX + z * ctX;
      const x2 = x * ctY + z1 * stY;
      const z2 = -x * stY + z1 * ctY;
      return [cx + x2, cy + y1, cz + z2];
    };

    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const rIn = radius - tube;
      const rOut = radius + tube;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      // Front and back face plus outer/inner rim thickness
      const fIn0 = rot(c0 * rIn, s0 * rIn, tube * 0.65);
      const fOut0 = rot(c0 * rOut, s0 * rOut, tube * 0.65);
      const fOut1 = rot(c1 * rOut, s1 * rOut, tube * 0.65);
      const fIn1 = rot(c1 * rIn, s1 * rIn, tube * 0.65);

      const bIn0 = rot(c0 * rIn, s0 * rIn, -tube * 0.65);
      const bOut0 = rot(c0 * rOut, s0 * rOut, -tube * 0.65);
      const bOut1 = rot(c1 * rOut, s1 * rOut, -tube * 0.65);
      const bIn1 = rot(c1 * rIn, s1 * rIn, -tube * 0.65);

      this.quad(fIn0, fOut0, fOut1, fIn1, col, mat);
      this.quad(bOut0, bIn0, bIn1, bOut1, col, mat);
      this.quad(fOut0, bOut0, bOut1, fOut1, col, mat);
      this.quad(bIn0, fIn0, fIn1, bIn1, col, mat);
    }
  }

  toFloat32Array() {
    return new Float32Array(this.data);
  }
}

// Palette constants
const COL_SNOW = [0.89, 0.92, 0.96];
const COL_GLACIER = [0.76, 0.88, 0.98];
const COL_CLIFF = [0.33, 0.36, 0.44];
const COL_ROAD = [0.56, 0.54, 0.52];
const COL_SEA_ICE = [0.22, 0.42, 0.62];
const COL_THERMAL = [0.18, 0.88, 0.82];

const COL_BRASS = [0.85, 0.63, 0.28];
const COL_BRASS_BRIGHT = [0.98, 0.78, 0.38];
const COL_IRON = [0.20, 0.24, 0.31];
const COL_STONE = [0.46, 0.49, 0.55];
const COL_IVORY = [0.84, 0.83, 0.78];
const COL_CRIMSON = [0.84, 0.26, 0.16];
const COL_GLOW_GOLD = [1.0, 0.82, 0.38];
const COL_GLOW_CYAN = [0.35, 0.92, 1.0];

export function buildTerrainMesh() {
  const gridN = 152;
  const span = WORLD_RADIUS * 2;
  const step = span / gridN;
  const hGrid = new Float32Array((gridN + 1) * (gridN + 1));

  for (let iz = 0; iz <= gridN; iz++) {
    const z = -WORLD_RADIUS + iz * step;
    for (let ix = 0; ix <= gridN; ix++) {
      const x = -WORLD_RADIUS + ix * step;
      hGrid[iz * (gridN + 1) + ix] = rawGroundHeight(x, z);
    }
  }

  const getH = (ix, iz) => {
    const cx = clamp(ix, 0, gridN);
    const cz = clamp(iz, 0, gridN);
    return hGrid[cz * (gridN + 1) + cx];
  };

  const mb = new MeshBuilder();
  const sampleVertex = (ix, iz) => {
    const x = -WORLD_RADIUS + ix * step;
    const z = -WORLD_RADIUS + iz * step;
    const y = getH(ix, iz);
    const hL = getH(ix - 1, iz);
    const hR = getH(ix + 1, iz);
    const hD = getH(ix, iz - 1);
    const hU = getH(ix, iz + 1);
    let nx = hL - hR;
    let ny = 2 * step;
    let nz = hD - hU;
    const inv = 1 / Math.hypot(nx, ny, nz);
    nx *= inv;
    ny *= inv;
    nz *= inv;

    const slope = 1 - ny;
    const biome = classifyBiome(x, z, y, slope);
    let col = COL_SNOW;
    let emissive = 0;
    let spec = 0.26;
    let sparkle = 0.85;
    let ao = clamp(0.76 + (y / 65) * 0.28, 0.72, 1.0);

    if (biome === 'sea-ice') {
      col = COL_SEA_ICE;
      spec = 0.72;
      sparkle = 0.55;
      ao = 0.92;
    } else if (biome === 'thermal-pool') {
      col = COL_THERMAL;
      emissive = 0.52;
      spec = 0.85;
      sparkle = 0.1;
      ao = 1.0;
    } else if (biome === 'road') {
      const rMix = roadProximity(x, z);
      col = [
        lerp(COL_SNOW[0], COL_ROAD[0], rMix * 0.78),
        lerp(COL_SNOW[1], COL_ROAD[1], rMix * 0.78),
        lerp(COL_SNOW[2], COL_ROAD[2], rMix * 0.78),
      ];
      spec = 0.34;
      sparkle = 0.35;
    } else if (biome === 'cliff') {
      col = COL_CLIFF;
      spec = 0.18;
      sparkle = 0.12;
      ao = 0.82;
    } else if (biome === 'glacier') {
      col = COL_GLACIER;
      spec = 0.45;
      sparkle = 1.0;
    }

    return [x, y, z, nx, ny, nz, col[0], col[1], col[2], emissive, spec, sparkle, ao];
  };

  for (let iz = 0; iz < gridN; iz++) {
    for (let ix = 0; ix < gridN; ix++) {
      const v00 = sampleVertex(ix, iz);
      const v10 = sampleVertex(ix + 1, iz);
      const v11 = sampleVertex(ix + 1, iz + 1);
      const v01 = sampleVertex(ix, iz + 1);
      // Two counter-clockwise triangles facing +Y
      mb.vertex(...v00);
      mb.vertex(...v01);
      mb.vertex(...v11);
      mb.vertex(...v00);
      mb.vertex(...v11);
      mb.vertex(...v10);
    }
  }

  // Scatter glacial sea stacks/icebergs on the eastern polar sea and boulders/monoliths on ridges.
  const rand = mulberry32(20261224);
  for (let i = 0; i < 42; i++) {
    const x = 382 + rand() * 102;
    const z = -420 + rand() * 840;
    const w = 10 + rand() * 24;
    const h = 8 + rand() * 26;
    mb.cylinder(x, SEA_LEVEL - 1, z, w * 0.55, w * 0.18, h, 6, [0.52, 0.76, 0.94], [0.02, 0.65, 0.7, 0.95]);
  }
  for (let i = 0; i < 85; i++) {
    const x = -430 + rand() * 740;
    const z = -410 + rand() * 820;
    if (roadProximity(x, z) > 0.18) continue;
    let nearLm = false;
    for (const lm of LANDMARK_SPECS) {
      if (Math.hypot(x - lm.x, z - lm.z) < 48) nearLm = true;
    }
    if (nearLm) continue;
    const y = rawGroundHeight(x, z);
    if (y < 6) continue;
    const r = 2.4 + rand() * 4.2;
    const h = 3.2 + rand() * 7.5;
    const isSpire = rand() > 0.55;
    mb.cylinder(
      x,
      y - 1.2,
      z,
      r,
      isSpire ? r * 0.16 : r * 0.62,
      y + h,
      isSpire ? 5 : 6,
      isSpire ? [0.27, 0.31, 0.40] : [0.42, 0.46, 0.54],
      [0, 0.22, 0.15, 0.9],
    );
  }

  return mb.toFloat32Array();
}

function buildSolarSpire(mb, lm) {
  const x = lm.x;
  const z = lm.z;
  const y = rawGroundHeight(x, z);

  // Octagonal stepped basalt plinth
  mb.cylinder(x, y - 3, z, 22, 19, y + 1.4, 8, COL_STONE, [0, 0.25, 0.1, 0.94]);
  mb.cylinder(x, y + 1.4, z, 15, 13.5, y + 3.0, 8, COL_IRON, [0, 0.42, 0.05, 0.96]);
  // Gold inlay border trim
  mb.cylinder(x, y + 2.75, z, 14.2, 14.2, y + 3.15, 8, COL_BRASS, [0.06, 0.72, 0, 1]);

  // Four soaring angled twin-needle basalt & brass obelisk prongs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const px = x + Math.cos(a) * 10.5;
    const pz = z + Math.sin(a) * 10.5;
    mb.cylinder(px, y + 2.5, pz, 2.7, 0.65, y + 48, 6, COL_IRON, [0, 0.48, 0.1, 0.96]);
    // Golden ribs running up the spire
    mb.box(px - Math.cos(a) * 1.1, y + 24, pz - Math.sin(a) * 1.1, 0.7, 41, 0.7, COL_BRASS_BRIGHT, [0.18, 0.8, 0, 1], a);
  }

  // Suspended colossal golden astrolabe rings crowning the Solar Spire
  mb.ring(x, y + 35, z, 11.5, 0.85, 24, COL_BRASS_BRIGHT, [0.22, 0.85, 0, 1], 0.35, 0.4);
  mb.ring(x, y + 35, z, 8.2, 0.65, 20, COL_GLOW_GOLD, [0.55, 0.9, 0, 1], -0.5, 1.1);

  // Central beacon console pedestal at base
  mb.cylinder(x, y + 3.0, z, 2.4, 1.7, y + 5.8, 8, COL_BRASS, [0.08, 0.75, 0, 1]);
}

function buildFracturedViaduct(mb, lm) {
  const dx = VIADUCT_SPAN.bx - VIADUCT_SPAN.ax;
  const dz = VIADUCT_SPAN.bz - VIADUCT_SPAN.az;
  const len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dz, dx);
  const deckY = VIADUCT_SPAN.deckY;
  const ux = dx / len;
  const uz = dz / len;
  const rx = -uz;
  const rz = ux;

  // Main continuous drivable stone-and-iron viaduct bridge deck
  const midX = (VIADUCT_SPAN.ax + VIADUCT_SPAN.bx) * 0.5;
  const midZ = (VIADUCT_SPAN.az + VIADUCT_SPAN.bz) * 0.5;
  mb.box(midX, deckY - 1.1, midZ, len + 12, 2.2, 16.0, COL_STONE, [0, 0.28, 0.1, 0.95], yaw);
  // Roadway dark paved centerline & golden edge curbs
  mb.box(midX, deckY - 0.04, midZ, len + 10, 0.18, 12.2, [0.34, 0.36, 0.42], [0, 0.32, 0.15, 0.98], yaw);
  for (const side of [-1, 1]) {
    const px = midX + rx * side * 7.5;
    const pz = midZ + rz * side * 7.5;
    mb.box(px, deckY + 0.65, pz, len + 6, 1.35, 0.95, COL_IRON, [0, 0.42, 0, 0.96], yaw);
    mb.box(px, deckY + 1.4, pz, len + 6, 0.25, 0.55, COL_BRASS, [0.14, 0.75, 0, 1], yaw);
  }

  // 6 Monumental tapered masonry piers anchored down into the glacial gorge + arches between them
  const pierCount = 6;
  for (let i = 0; i < pierCount; i++) {
    const t = (i + 0.5) / pierCount;
    const px = lerp(VIADUCT_SPAN.ax, VIADUCT_SPAN.bx, t);
    const pz = lerp(VIADUCT_SPAN.az, VIADUCT_SPAN.bz, t);
    mb.box(px, deckY * 0.5 - 1.5, pz, 5.4, deckY + 3, 17.6, COL_STONE, [0, 0.24, 0.08, 0.88], yaw);
    mb.box(px, deckY * 0.5 - 1.0, pz, 6.2, 2.2, 18.6, COL_IRON, [0, 0.4, 0, 0.92], yaw);

    // Tall iron truss pylons with glowing golden lantern crowns along the bridge deck!
    if (i === 1 || i === 2 || i === 4) {
      for (const side of [-1, 1]) {
        const tx = px + rx * side * 8.1;
        const tz = pz + rz * side * 8.1;
        const towerH = i === 2 ? 22 : 14;
        mb.box(tx, deckY + towerH * 0.5, tz, 2.0, towerH, 2.0, COL_IRON, [0, 0.46, 0, 0.96], yaw);
        mb.box(tx, deckY + towerH + 0.8, tz, 2.5, 1.6, 2.5, COL_BRASS_BRIGHT, [0.22, 0.82, 0, 1], yaw);
        mb.box(tx, deckY + towerH + 2.2, tz, 1.3, 1.4, 1.3, COL_GLOW_GOLD, [0.9, 0.9, 0, 1], yaw);
      }
      // Overhead steel truss portal arch spanning the roadway
      if (i === 2) {
        mb.box(px, deckY + 19.5, pz, 2.4, 1.8, 18.5, COL_BRASS, [0.15, 0.72, 0, 1], yaw);
        mb.box(px, deckY + 21.8, pz, 1.4, 1.4, 18.5, COL_IRON, [0, 0.5, 0, 0.95], yaw);
      }
    }

    // Diagonal masonry arch ribs connecting adjacent piers
    if (i < pierCount - 1) {
      const tNext = (i + 1.5) / pierCount;
      const nx = lerp(VIADUCT_SPAN.ax, VIADUCT_SPAN.bx, tNext);
      const nz = lerp(VIADUCT_SPAN.az, VIADUCT_SPAN.bz, tNext);
      const axMid = (px + nx) * 0.5;
      const azMid = (pz + nz) * 0.5;
      mb.box(lerp(px, axMid, 0.5), deckY - 6.8, lerp(pz, azMid, 0.5), 11, 2.6, 14.2, COL_STONE, [0, 0.25, 0.05, 0.84], yaw, 0.52);
      mb.box(lerp(axMid, nx, 0.5), deckY - 6.8, lerp(azMid, nz, 0.5), 11, 2.6, 14.2, COL_STONE, [0, 0.25, 0.05, 0.84], yaw, -0.52);
    }
  }

  // Dramatic fractured secondary cantilevered span jutting beside the viaduct (gives "Fractured Viaduct" silhouette)
  const fx = lm.x + rx * 14;
  const fz = lm.z + rz * 14;
  mb.box(fx, deckY - 2.6, fz, 26, 2.4, 7.5, COL_IRON, [0, 0.4, 0, 0.9], yaw + 0.14, -0.18);

  // Central brass beacon watch-bastion on south parapet
  const bx = lm.x + lm.beaconOffset.x;
  const bz = lm.z + lm.beaconOffset.z;
  mb.cylinder(bx, deckY - 0.2, bz, 4.6, 4.2, deckY + 2.0, 8, COL_BRASS, [0.08, 0.72, 0, 1]);
  mb.cylinder(bx, deckY + 2.0, bz, 1.6, 1.2, deckY + 4.3, 8, COL_IRON, [0, 0.55, 0, 1]);
}

function buildFrozenObservatory(mb, lm) {
  const domeX = lm.x + 7;
  const domeZ = lm.z - 8;
  const summitY = 42.6;

  // Tiered hexagonal icy-stone citadel foundation
  mb.cylinder(domeX, summitY - 12, domeZ, 28, 25, summitY + 0.6, 8, COL_STONE, [0, 0.3, 0.25, 0.92]);
  mb.cylinder(domeX, summitY + 0.6, domeZ, 21.5, 20.5, summitY + 10.5, 12, [0.36, 0.42, 0.52], [0, 0.38, 0.2, 0.96]);
  // Burnished brass equatorial ring band around observatory drum
  mb.cylinder(domeX, summitY + 9.2, domeZ, 21.8, 21.8, summitY + 11.2, 16, COL_BRASS, [0.12, 0.82, 0, 1]);

  // Colossal ribbed Frozen Observatory Dome with open telescope shutter slit!
  mb.dome(domeX, summitY + 11.0, domeZ, 19.8, 7, 16, [0.46, 0.58, 0.72], [0.04, 0.65, 0.4, 0.98], 4);
  // Decorative brass meridian ribs arching over the dome
  mb.ring(domeX, summitY + 11.0, domeZ, 20.1, 0.65, 24, COL_BRASS_BRIGHT, [0.14, 0.82, 0, 1], 0, 0.6);
  mb.ring(domeX, summitY + 11.0, domeZ, 20.1, 0.65, 24, COL_BRASS_BRIGHT, [0.14, 0.82, 0, 1], 0, -0.95);

  // Giant brass refractor telescope tube protruding cleanly out of the observatory slit
  const tYaw = -0.68;
  const tPitch = 0.52;
  const tCx = domeX + 7.5;
  const tCy = summitY + 23.0;
  const tCz = domeZ + 8.5;
  mb.box(tCx, tCy, tCz, 22, 3.2, 3.2, COL_BRASS_BRIGHT, [0.1, 0.88, 0, 1], tYaw, tPitch);
  const tipPx = 11.2 * Math.cos(tPitch);
  const tipPy = 11.2 * Math.sin(tPitch);
  mb.box(
    tCx + tipPx * Math.cos(tYaw),
    tCy + tipPy,
    tCz + tipPx * Math.sin(tYaw),
    1.8, 3.8, 3.8,
    COL_GLOW_CYAN, [0.75, 0.9, 0, 1], tYaw, tPitch,
  );

  // Warm illuminated observatory arched windows around the lower drum
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    mb.box(domeX + Math.cos(a) * 20.9, summitY + 5.2, domeZ + Math.sin(a) * 20.9, 0.8, 3.6, 2.4, COL_GLOW_GOLD, [0.75, 0.5, 0, 1], -a);
  }

  // Climbable Exterior Staircase & Catwalk ascending from crawler staging terrace (54,-118) -> upper beacon deck (82,-135)!
  const steps = 16;
  const rDx = OBSERVATORY_RAMP.bx - OBSERVATORY_RAMP.ax;
  const rDz = OBSERVATORY_RAMP.bz - OBSERVATORY_RAMP.az;
  const rYaw = Math.atan2(rDz, rDx);
  const rLen = Math.hypot(rDx, rDz);
  const rRightX = -rDz / rLen;
  const rRightZ = rDx / rLen;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sx = lerp(OBSERVATORY_RAMP.ax, OBSERVATORY_RAMP.bx, t);
    const sz = lerp(OBSERVATORY_RAMP.az, OBSERVATORY_RAMP.bz, t);
    const sy = surfaceHeight(sx, sz);
    mb.box(sx, sy - 0.25, sz, 3.1, 0.7, 6.2, COL_IRON, [0, 0.42, 0.15, 0.94], rYaw);
    if (i % 3 === 0) {
      for (const side of [-1, 1]) {
        const lx = sx + rRightX * side * 3.1;
        const lz = sz + rRightZ * side * 3.1;
        mb.box(lx, sy + 1.2, lz, 0.35, 2.4, 0.35, COL_BRASS, [0.1, 0.72, 0, 1], rYaw);
        mb.box(lx, sy + 2.55, lz, 0.65, 0.65, 0.65, COL_GLOW_GOLD, [0.95, 0.8, 0, 1], rYaw);
      }
    }
  }

  // Scenic Upper Observatory Beacon Terrace & Ornate Brass Gear-Crank Solar Beacon Console
  const bx = lm.x + lm.beaconOffset.x;
  const bz = lm.z + lm.beaconOffset.z;
  const by = surfaceHeight(bx, bz);
  mb.cylinder(bx, by - 2.0, bz, 8.6, 8.2, by + 0.5, 8, COL_STONE, [0, 0.35, 0.2, 0.96]);
  mb.cylinder(bx, by + 0.5, bz, 8.4, 8.4, by + 0.85, 8, COL_BRASS, [0.15, 0.8, 0, 1]);
  // Mechanical beacon pedestal, gear rings, and crank housing
  mb.cylinder(bx, by + 0.85, bz, 2.6, 2.0, by + 3.8, 8, COL_IRON, [0, 0.52, 0, 1]);
  mb.cylinder(bx, by + 3.8, bz, 2.9, 2.3, by + 4.4, 12, COL_BRASS_BRIGHT, [0.22, 0.88, 0, 1]);
  // Twin curved brass emitter horns flanking the mechanical beacon
  for (const side of [-1, 1]) {
    mb.box(bx + side * 2.5, by + 6.4, bz, 0.75, 5.4, 0.75, COL_BRASS_BRIGHT, [0.18, 0.85, 0, 1], 0, side * -0.18);
  }
}

function buildGeothermalCistern(mb, lm) {
  const x = lm.x;
  const z = lm.z;
  const y = 10.4;

  // Central elevated industrial brass intake platform over the steaming turquoise caldera pool
  mb.cylinder(x, y - 2, z, 12, 10.5, y + 3.4, 10, COL_IRON, [0, 0.45, 0, 0.94]);
  mb.cylinder(x, y + 3.1, z, 11.2, 11.2, y + 3.55, 10, COL_BRASS, [0.16, 0.8, 0, 1]);

  // Glowing thermal water ring glow accents
  mb.cylinder(x, y + 0.1, z, 26.5, 25.5, y + 0.35, 18, COL_THERMAL, [0.65, 0.9, 0, 1]);

  // Elevated catwalk bridge from NW shore into central platform
  mb.box(x - 16, y + 2.4, z - 12, 34, 0.9, 5.2, COL_IRON, [0, 0.42, 0, 0.95], 0.62);
  mb.box(x + 17, y + 2.4, z - 10, 34, 0.9, 5.2, COL_IRON, [0, 0.42, 0, 0.95], -0.54);

  // Twin colossal brass-and-iron geothermal steam exchange chimneys framing the caldera
  const chimneys = [
    { cx: x - 18, cz: z + 16, h: 36 },
    { cx: x + 20, cz: z + 14, h: 32 },
  ];
  for (const ch of chimneys) {
    mb.cylinder(ch.cx, y - 1, ch.cz, 5.6, 3.4, y + ch.h, 10, COL_IRON, [0, 0.42, 0, 0.92]);
    mb.cylinder(ch.cx, y + ch.h * 0.55, ch.cz, 4.9, 4.7, y + ch.h * 0.62, 10, COL_BRASS, [0.14, 0.78, 0, 1]);
    mb.cylinder(ch.cx, y + ch.h - 2.2, ch.cz, 3.8, 3.8, y + ch.h + 0.6, 10, COL_GLOW_CYAN, [0.8, 0.9, 0, 1]);
    // Connecting overhead brass steam conduit pipes
    mb.box((ch.cx + x) * 0.5, y + 12, (ch.cz + z) * 0.5, 24, 2.2, 2.2, COL_BRASS, [0.08, 0.75, 0, 1], Math.atan2(ch.cz - z, ch.cx - x));
  }

  // Central beacon turbine pedestal
  mb.cylinder(x, y + 3.5, z, 3.0, 2.0, y + 7.2, 8, COL_BRASS_BRIGHT, [0.18, 0.85, 0, 1]);
}

function buildCoastalLighthouse(mb, lm) {
  const towerX = lm.x + 8;
  const towerZ = lm.z - 2;
  const y = 35.5;

  // Fortified cliffside octagonal masonry bastion overlooking the frozen polar sea
  mb.cylinder(towerX, y - 14, towerZ, 22, 19, y + 2.2, 8, COL_STONE, [0, 0.28, 0.12, 0.92]);
  mb.cylinder(towerX, y + 2.2, towerZ, 19.6, 19.6, y + 3.0, 8, COL_BRASS, [0.14, 0.78, 0, 1]);

  // Soaring tapered striped Lighthouse Tower (58m tall above bastion!)
  const bands = [
    { y0: 3, y1: 15, r0: 10.5, r1: 9.1, col: COL_IVORY },
    { y0: 15, y1: 27, r0: 9.1, r1: 7.9, col: COL_CRIMSON },
    { y0: 27, y1: 39, r0: 7.9, r1: 6.8, col: COL_IVORY },
    { y0: 39, y1: 50, r0: 6.8, r1: 5.9, col: COL_CRIMSON },
    { y0: 50, y1: 55, r0: 5.9, r1: 6.4, col: COL_IRON },
  ];
  for (const b of bands) {
    mb.cylinder(towerX, y + b.y0, towerZ, b.r0, b.r1, y + b.y1, 10, b.col, [0.04, 0.42, 0.08, 0.98]);
  }

  // Cantilevered wrap-around observation gallery & brass railing
  mb.cylinder(towerX, y + 54.5, towerZ, 8.6, 8.8, y + 56.0, 12, COL_BRASS_BRIGHT, [0.16, 0.82, 0, 1]);
  // Glazed glowing Fresnel Crystal Lantern Room
  mb.cylinder(towerX, y + 56.0, towerZ, 5.4, 5.4, y + 63.8, 12, COL_GLOW_GOLD, [0.95, 0.95, 0, 1]);
  // Vertical brass lantern ribs framing the glass
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    mb.box(towerX + Math.cos(a) * 5.65, y + 59.9, towerZ + Math.sin(a) * 5.65, 0.55, 8.2, 0.55, COL_IRON, [0, 0.6, 0, 1], -a);
  }
  // Ornate brass dome cupola & lightning spire
  mb.dome(towerX, y + 63.8, towerZ, 5.8, 5, 12, COL_BRASS_BRIGHT, [0.18, 0.86, 0, 1]);
  mb.cylinder(towerX, y + 69.2, towerZ, 0.7, 0.14, y + 79.0, 6, COL_BRASS_BRIGHT, [0.35, 0.9, 0, 1]);

  // Twin tall steel-lattice polar radio masts flanking the lighthouse
  const masts = [
    { mx: lm.x - 10, mz: lm.z - 32, h: 52 },
    { mx: lm.x - 6, mz: lm.z + 30, h: 46 },
  ];
  for (const m of masts) {
    const my = rawGroundHeight(m.mx, m.mz);
    mb.cylinder(m.mx, my - 2, m.mz, 2.8, 0.5, my + m.h, 4, COL_IRON, [0, 0.48, 0, 0.94]);
    mb.box(m.mx, my + m.h * 0.62, m.mz, 1.2, 1.0, 11.5, COL_BRASS, [0.1, 0.75, 0, 1]);
    mb.box(m.mx, my + m.h * 0.82, m.mz, 1.0, 0.8, 7.5, COL_BRASS, [0.1, 0.75, 0, 1]);
    mb.cylinder(m.mx, my + m.h, m.mz, 1.0, 0.4, my + m.h + 2.2, 6, COL_CRIMSON, [0.95, 0.8, 0, 1]);
  }

  // Sea-cliff approach beacon console terrace (west face of lighthouse bastion)
  const bx = lm.x + lm.beaconOffset.x;
  const bz = lm.z + lm.beaconOffset.z;
  mb.cylinder(bx, y + 1.8, bz, 3.6, 3.0, y + 3.4, 8, COL_BRASS, [0.12, 0.8, 0, 1]);
  mb.cylinder(bx, y + 3.4, bz, 1.6, 1.2, y + 5.6, 8, COL_IRON, [0, 0.55, 0, 1]);
}

export function buildLandmarksAndPropsMesh() {
  const mb = new MeshBuilder();

  // 5 Hero Landmarks
  buildSolarSpire(mb, LANDMARK_SPECS[0]);
  buildFracturedViaduct(mb, LANDMARK_SPECS[1]);
  buildFrozenObservatory(mb, LANDMARK_SPECS[2]);
  buildGeothermalCistern(mb, LANDMARK_SPECS[3]);
  buildCoastalLighthouse(mb, LANDMARK_SPECS[4]);

  // Glowing roadside Solar Route Pylons marking the main expedition arteries
  const nodeMap = new Map(ROUTE_NODES.map((n) => [n.id, n]));
  for (const [aId, bId] of ROUTE_EDGES) {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.floor(segLen / 40));
    const rx = -(b.z - a.z) / segLen;
    const rz = (b.x - a.x) / segLen;
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const side = i % 2 === 0 ? 1 : -1;
      const px = lerp(a.x, b.x, t) + rx * side * 7.6;
      const pz = lerp(a.z, b.z, t) + rz * side * 7.6;
      const py = surfaceHeight(px, pz);
      if (py <= SEA_LEVEL + 0.5) continue;
      mb.cylinder(px, py - 0.5, pz, 0.36, 0.24, py + 4.4, 6, COL_IRON, [0, 0.45, 0, 0.95]);
      mb.cylinder(px, py + 4.4, pz, 0.52, 0.42, py + 5.2, 6, COL_GLOW_GOLD, [0.95, 0.85, 0, 1]);
    }
  }

  // 6 Steaming Geothermal Vents (basalt fumarole cones + glowing teal core)
  for (const v of GEOTHERMAL_VENTS) {
    const vy = rawGroundHeight(v.x, v.z);
    mb.cylinder(v.x, vy - 1.5, v.z, 5.8, 2.8, vy + 2.4, 7, [0.24, 0.27, 0.33], [0, 0.25, 0.05, 0.9]);
    mb.cylinder(v.x, vy + 1.9, v.z, 2.2, 1.9, vy + 2.55, 7, COL_THERMAL, [0.92, 0.85, 0, 1]);
  }

  // 5 Ancient Signal Cairns (stacked stone + brass wind vane spire)
  for (const c of SIGNAL_CAIRNS) {
    const cy = surfaceHeight(c.x, c.z);
    mb.cylinder(c.x, cy - 0.6, c.z, 2.4, 1.4, cy + 2.1, 6, COL_STONE, [0, 0.3, 0.1, 0.94]);
    mb.cylinder(c.x, cy + 2.1, c.z, 0.24, 0.16, cy + 6.4, 6, COL_BRASS_BRIGHT, [0.2, 0.82, 0, 1]);
    mb.box(c.x, cy + 5.4, c.z, 2.4, 0.85, 0.18, COL_GLOW_GOLD, [0.85, 0.8, 0, 1], 0.4);
  }

  return mb.toFloat32Array();
}

// Articulated Brass Tracked Snow Crawler centered at origin, facing +X.
export function buildCrawlerMesh() {
  const mb = new MeshBuilder();

  // Left & Right Heavy Armored Caterpillar Track Pods
  for (const side of [-1, 1]) {
    const z = side * 1.62;
    mb.box(0, 0.62, z, 5.4, 1.15, 0.92, COL_IRON, [0, 0.42, 0.05, 0.92]);
    // Tapered front & rear snow-climber track bogies
    mb.box(2.55, 0.82, z, 1.1, 0.85, 0.88, COL_IRON, [0, 0.44, 0, 0.92], 0, 0.38);
    mb.box(-2.55, 0.80, z, 1.0, 0.82, 0.88, COL_IRON, [0, 0.44, 0, 0.92], 0, -0.34);
    // Brass bogie drive wheels along outer side
    for (let w = -2; w <= 2; w++) {
      mb.box(w * 1.05, 0.56, z + side * 0.48, 0.58, 0.58, 0.14, COL_BRASS, [0.06, 0.78, 0, 1]);
    }
    // High-grip steel snow cleats
    for (let c = -4; c <= 4; c++) {
      mb.box(c * 0.58, 1.24, z, 0.18, 0.12, 0.98, [0.14, 0.17, 0.22], [0, 0.5, 0, 1]);
    }
  }

  // Main Burnished Brass & Cream-Enamel Armored Chassis Hull
  mb.box(-0.1, 1.48, 0, 5.2, 1.12, 2.72, COL_BRASS, [0.06, 0.78, 0.05, 0.98]);
  // High-contrast crimson-vermilion expedition stripe along flanks
  mb.box(-0.15, 1.56, 0, 5.28, 0.32, 2.82, COL_CRIMSON, [0.08, 0.55, 0, 1]);
  // Upper sloped cab cabin
  mb.box(0.55, 2.38, 0, 2.95, 1.05, 2.38, COL_IVORY, [0.04, 0.52, 0.1, 1]);
  mb.box(0.42, 2.96, 0, 2.65, 0.24, 2.16, COL_BRASS_BRIGHT, [0.08, 0.82, 0, 1]);

  // Warm illuminated panoramic cockpit windshield & side windows
  mb.box(1.98, 2.38, 0, 0.24, 0.74, 2.02, COL_GLOW_GOLD, [0.85, 0.9, 0, 1], 0, -0.22);
  mb.box(0.75, 2.40, 1.21, 1.95, 0.62, 0.08, COL_GLOW_GOLD, [0.75, 0.85, 0, 1]);
  mb.box(0.75, 2.40, -1.21, 1.95, 0.62, 0.08, COL_GLOW_GOLD, [0.75, 0.85, 0, 1]);

  // Rear cargo thermal battery tanks & dual vertical exhaust stacks
  mb.box(-1.72, 2.22, 0, 1.55, 0.95, 2.15, COL_IRON, [0, 0.52, 0, 0.96]);
  for (const side of [-1, 1]) {
    mb.cylinder(-1.15, 2.1, side * 1.12, 0.16, 0.14, 3.45, 6, COL_BRASS, [0.06, 0.78, 0, 1]);
    // Rear glowing crimson tail lights
    mb.box(-2.74, 1.62, side * 0.92, 0.18, 0.28, 0.42, [1.0, 0.28, 0.14], [0.95, 0.8, 0, 1]);
    // Dual large brass front searchlight housings + blazing bright warm lens
    mb.cylinder(2.68, 1.52, side * 0.92, 0.34, 0.34, 1.95, 8, COL_BRASS_BRIGHT, [0.1, 0.85, 0, 1]);
    mb.box(2.86, 1.72, side * 0.92, 0.24, 0.44, 0.54, [1.0, 0.92, 0.65], [1.35, 1.0, 0, 1]);
  }
  // Roof auxiliary warm light bar
  mb.box(1.68, 3.16, 0, 0.35, 0.28, 1.58, [1.0, 0.88, 0.56], [1.2, 0.9, 0, 1]);

  // Heavy front snow-plow bumper bullbar
  mb.box(2.88, 1.02, 0, 0.42, 0.56, 2.86, COL_IRON, [0, 0.5, 0, 0.94]);

  return mb.toFloat32Array();
}

// Rotating brass solar collector dish on the crawler roof.
export function buildCrawlerDishMesh() {
  const mb = new MeshBuilder();
  mb.cylinder(0, 0, 0, 0.18, 0.14, 0.75, 6, COL_IRON, [0, 0.55, 0, 1]);
  mb.cylinder(0, 0.68, 0, 0.22, 0.95, 1.15, 10, COL_BRASS_BRIGHT, [0.18, 0.88, 0, 1]);
  mb.cylinder(0, 1.0, 0, 0.2, 0.08, 1.55, 6, COL_GLOW_GOLD, [0.9, 0.9, 0, 1]);
  return mb.toFloat32Array();
}

// Stylized Explorer Character centered at feet (y=0), facing +X, ~2.1m tall so super readable!
export function buildExplorerMesh() {
  const mb = new MeshBuilder();
  const PARKA = [0.94, 0.34, 0.14]; // High-contrast vermilion-orange polar expedition parka
  const FUR = [0.95, 0.93, 0.88];

  // Insulated boots & legs
  for (const side of [-1, 1]) {
    mb.box(0, 0.46, side * 0.22, 0.34, 0.92, 0.28, COL_IRON, [0, 0.35, 0, 0.94]);
    mb.box(0.08, 0.14, side * 0.22, 0.44, 0.26, 0.30, [0.14, 0.16, 0.22], [0, 0.4, 0, 1]);
  }
  // Insulated parka torso + brass harness belt
  mb.box(0, 1.32, 0, 0.58, 0.92, 0.76, PARKA, [0.06, 0.35, 0.05, 1]);
  mb.box(0, 0.98, 0, 0.62, 0.16, 0.80, COL_BRASS, [0.12, 0.78, 0, 1]);
  // Articulated arms
  for (const side of [-1, 1]) {
    mb.box(0.14, 1.28, side * 0.50, 0.30, 0.76, 0.24, PARKA, [0.05, 0.35, 0, 1], 0, -0.35);
    mb.box(0.28, 0.92, side * 0.50, 0.24, 0.24, 0.24, COL_IRON, [0, 0.4, 0, 1]);
  }
  // Fur-trimmed expedition hood, glowing visor & bright warm headlamp
  mb.box(0.02, 1.96, 0, 0.52, 0.50, 0.52, FUR, [0.05, 0.3, 0.1, 1]);
  mb.box(0.24, 1.98, 0, 0.16, 0.24, 0.36, COL_GLOW_CYAN, [0.85, 0.95, 0, 1]);
  mb.box(0.28, 2.18, 0, 0.20, 0.14, 0.18, [1.0, 0.92, 0.66], [1.4, 1.0, 0, 1]);

  // Brass Thermal Core Backpack with glowing vertical amber fuel tube
  mb.box(-0.42, 1.36, 0, 0.38, 0.74, 0.54, COL_BRASS, [0.1, 0.82, 0, 1]);
  mb.cylinder(-0.56, 1.08, 0, 0.14, 0.14, 1.72, 8, COL_GLOW_GOLD, [1.1, 0.9, 0, 1]);

  // Billowing golden expedition scarf streaming behind in the polar wind
  mb.box(-0.48, 1.72, 0.18, 0.95, 0.16, 0.28, COL_BRASS_BRIGHT, [0.22, 0.5, 0, 1], 0.25, -0.22);
  mb.box(-0.98, 1.56, 0.32, 0.72, 0.14, 0.24, COL_GLOW_GOLD, [0.35, 0.5, 0, 1], 0.4, -0.15);

  return mb.toFloat32Array();
}

// Spinning golden beacon mechanical rings & crystal core rendered at each landmark beacon.
export function buildBeaconRotorMesh() {
  const mb = new MeshBuilder();
  mb.ring(0, 2.2, 0, 2.4, 0.24, 20, COL_BRASS_BRIGHT, [0.35, 0.9, 0, 1], 0.25, 0);
  mb.ring(0, 2.2, 0, 1.65, 0.18, 18, COL_GLOW_GOLD, [0.95, 0.95, 0, 1], -0.45, 0.9);
  mb.cylinder(0, 1.2, 0, 0.85, 0.35, 3.3, 6, [1.0, 0.94, 0.72], [1.35, 1.0, 0, 1]);
  return mb.toFloat32Array();
}
