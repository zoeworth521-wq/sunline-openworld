// WebGL2 3D rendering engine for SUNLINE: sky/aurora dome, terminator-lit terrain & landmarks,
// animated crawler/explorer, volumetric searchlights, beacon light pillars, route ribbon, and soft particles.

import { SUNLINE_DIR } from './config.js';
import {
  buildBeaconRotorMesh,
  buildCrawlerDishMesh,
  buildCrawlerMesh,
  buildExplorerMesh,
  buildLandmarksAndPropsMesh,
  buildTerrainMesh,
} from './geometry-builder.js';
import { clamp, mulberry32 } from './random.js';
import { FX_FRAG, FX_VERT, SKY_FRAG, SKY_VERT, WORLD_FRAG, WORLD_VERT } from './shaders.js';
import { sampleRouteRibbon, surfaceHeight } from './terrain.js';
import { daylightFactorAt, getActivePosition } from './world-state.js';

function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

function mat4LookAt(ex, ey, ez, tx, ty, tz) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = zz, xz = -zx;
  len = Math.hypot(xx, xz) || 1;
  xx /= len; xz /= len;
  const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    0, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * ex + xz * ez),
    -(yx * ex + yy * ey + yz * ez),
    -(zx * ex + zy * ey + zz * ez),
    1,
  ]);
}

function mat4Invert(m) {
  const out = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-8) return mat4Identity();
  det = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

function mat4Entity(x, y, z, yaw, pitch = 0, roll = 0, scale = 1) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const fx = cy * cp, fy = sp, fz = sy * cp;
  const ux = -cy * sp * cr - sy * sr, uy = cp * cr, uz = -sy * sp * cr + cy * sr;
  const rx = -cy * sp * sr + sy * cr, ry = -cp * sr, rz = -sy * sp * sr - cy * cr;
  return new Float32Array([
    fx * scale, fy * scale, fz * scale, 0,
    ux * scale, uy * scale, uz * scale, 0,
    -rx * scale, -ry * scale, -rz * scale, 0,
    x, y, z, 1,
  ]);
}

function normalMatFromModel(m) {
  return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
}

function compileProgram(gl, vertSrc, fragSrc) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vertSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(vs));
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fragSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(fs));
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  return prog;
}

function uploadWorldVao(gl, floatData) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW);
  const stride = 13 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 36);
  gl.bindVertexArray(null);
  return { vao, count: floatData.length / 13 };
}

export class SunlineRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 context unavailable');
    this.gl = gl;

    this.skyProg = compileProgram(gl, SKY_VERT, SKY_FRAG);
    this.worldProg = compileProgram(gl, WORLD_VERT, WORLD_FRAG);
    this.fxProg = compileProgram(gl, FX_VERT, FX_FRAG);

    this.skyVao = gl.createVertexArray();
    this.terrainMesh = uploadWorldVao(gl, buildTerrainMesh());
    this.landmarksMesh = uploadWorldVao(gl, buildLandmarksAndPropsMesh());
    this.crawlerMesh = uploadWorldVao(gl, buildCrawlerMesh());
    this.dishMesh = uploadWorldVao(gl, buildCrawlerDishMesh());
    this.explorerMesh = uploadWorldVao(gl, buildExplorerMesh());
    this.rotorMesh = uploadWorldVao(gl, buildBeaconRotorMesh());

    // Dynamic FX VAO: pos3 + col4 + uv2 = 9 floats
    this.fxVao = gl.createVertexArray();
    this.fxVbo = gl.createBuffer();
    gl.bindVertexArray(this.fxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxVbo);
    const fxStride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, fxStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, fxStride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, fxStride, 28);
    gl.bindVertexArray(null);

    this.uSky = {
      invViewProj: gl.getUniformLocation(this.skyProg, 'uInvViewProj'),
      camPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
      sunlineDir: gl.getUniformLocation(this.skyProg, 'uSunlineDir'),
      time: gl.getUniformLocation(this.skyProg, 'uTime'),
      auroraSurge: gl.getUniformLocation(this.skyProg, 'uAuroraSurge'),
      camDayFactor: gl.getUniformLocation(this.skyProg, 'uCamDayFactor'),
    };
    this.uWorld = {
      viewProj: gl.getUniformLocation(this.worldProg, 'uViewProj'),
      model: gl.getUniformLocation(this.worldProg, 'uModel'),
      normalMat: gl.getUniformLocation(this.worldProg, 'uNormalMat'),
      camPos: gl.getUniformLocation(this.worldProg, 'uCamPos'),
      sunlineDir: gl.getUniformLocation(this.worldProg, 'uSunlineDir'),
      sunlinePos: gl.getUniformLocation(this.worldProg, 'uSunlinePos'),
      time: gl.getUniformLocation(this.worldProg, 'uTime'),
      auroraSurge: gl.getUniformLocation(this.worldProg, 'uAuroraSurge'),
      headPos: gl.getUniformLocation(this.worldProg, 'uHeadPos'),
      headDir: gl.getUniformLocation(this.worldProg, 'uHeadDir'),
      headOn: gl.getUniformLocation(this.worldProg, 'uHeadOn'),
      playerLight: gl.getUniformLocation(this.worldProg, 'uPlayerLight'),
      beacons: gl.getUniformLocation(this.worldProg, 'uBeacons[0]'),
      vents: gl.getUniformLocation(this.worldProg, 'uVents[0]'),
    };
    this.uFx = { viewProj: gl.getUniformLocation(this.fxProg, 'uViewProj') };

    const rand = mulberry32(99173);
    this.snowSeeds = Array.from({ length: 130 }, () => ({
      ox: (rand() - 0.5) * 115,
      oy: rand() * 34,
      oz: (rand() - 0.5) * 115,
      spd: 2.0 + rand() * 3.8,
      size: 0.14 + rand() * 0.18,
    }));

    this.fxFloats = [];
    this.identity = mat4Identity();
    this.identityNorm = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }

  pushFxQuad(a, b, c, d, r, g, bCol, alphaA, alphaB = alphaA, uvA = [0, 0], uvB = [0, 0], uvC = [0, 0], uvD = [0, 0]) {
    const arr = this.fxFloats;
    arr.push(
      a[0], a[1], a[2], r, g, bCol, alphaA, uvA[0], uvA[1],
      b[0], b[1], b[2], r, g, bCol, alphaA, uvB[0], uvB[1],
      c[0], c[1], c[2], r, g, bCol, alphaB, uvC[0], uvC[1],
      a[0], a[1], a[2], r, g, bCol, alphaA, uvA[0], uvA[1],
      c[0], c[1], c[2], r, g, bCol, alphaB, uvC[0], uvC[1],
      d[0], d[1], d[2], r, g, bCol, alphaB, uvD[0], uvD[1],
    );
  }

  pushBillboard(x, y, z, size, right, up, r, g, b, alpha) {
    const rx = right[0] * size, ry = right[1] * size, rz = right[2] * size;
    const ux = up[0] * size, uy = up[1] * size, uz = up[2] * size;
    this.pushFxQuad(
      [x - rx - ux, y - ry - uy, z - rz - uz],
      [x + rx - ux, y + ry - uy, z + rz - uz],
      [x + rx + ux, y + ry + uy, z + rz + uz],
      [x - rx + ux, y - ry + uy, z - rz + uz],
      r, g, b, alpha, alpha,
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    );
  }

  addBeaconPillar(x, y, z, height, radius, col, alpha) {
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      this.pushFxQuad(
        [x + Math.cos(a0) * radius, y, z + Math.sin(a0) * radius],
        [x + Math.cos(a1) * radius, y, z + Math.sin(a1) * radius],
        [x + Math.cos(a1) * radius * 2.2, y + height, z + Math.sin(a1) * radius * 2.2],
        [x + Math.cos(a0) * radius * 2.2, y + height, z + Math.sin(a0) * radius * 2.2],
        col[0], col[1], col[2], alpha, 0.0,
      );
    }
  }

  addSearchlightCone(ox, oy, oz, fx, fy, fz, rx, rz, length, spread, alpha) {
    const tip = [ox, oy, oz];
    const ex = ox + fx * length, ey = oy + fy * length, ez = oz + fz * length;
    const segs = 10;
    const arr = this.fxFloats;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = [ex + rx * Math.cos(a0) * spread, ey + Math.sin(a0) * spread * 0.72, ez + rz * Math.cos(a0) * spread];
      const p1 = [ex + rx * Math.cos(a1) * spread, ey + Math.sin(a1) * spread * 0.72, ez + rz * Math.cos(a1) * spread];
      arr.push(
        tip[0], tip[1], tip[2], 1.0, 0.86, 0.44, alpha, 0, 0,
        p0[0], p0[1], p0[2], 1.0, 0.72, 0.28, 0.0, 0, 0,
        p1[0], p1[1], p1[2], 1.0, 0.72, 0.28, 0.0, 0, 0,
      );
    }
  }

  buildDynamicFx(world, camRight, camUp) {
    this.fxFloats.length = 0;
    const t = world.elapsed;

    // 1) Crisp dashed golden chevron route ribbon curving cleanly along the terrain
    if (world.plannedRoute.length >= 2) {
      const samples = sampleRouteRibbon(world.plannedRoute, 4.5);
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len, nz = dx / len;
        const pulse = 0.5 + 0.5 * Math.sin(i * 0.55 - t * 4.8);
        const yA = a.y + 0.35, yB = b.y + 0.35;
        this.pushFxQuad(
          [a.x - nx * 1.4, yA, a.z - nz * 1.4], [a.x + nx * 1.4, yA, a.z + nz * 1.4],
          [b.x + nx * 1.4, yB, b.z + nz * 1.4], [b.x - nx * 1.4, yB, b.z - nz * 1.4],
          1.0, 0.58, 0.10, 0.10 + pulse * 0.12, 0.10 + pulse * 0.12,
          [-0.95, 0], [0.95, 0], [0.95, 0], [-0.95, 0],
        );
        if (i % 2 === 0) {
          this.pushFxQuad(
            [a.x - nx * 0.45, yA + 0.08, a.z - nz * 0.45], [a.x + nx * 0.45, yA + 0.08, a.z + nz * 0.45],
            [b.x + nx * 0.45, yB + 0.08, b.z + nz * 0.45], [b.x - nx * 0.45, yB + 0.08, b.z - nz * 0.45],
            1.0, 0.80, 0.24, 0.28 + pulse * 0.22, 0.28 + pulse * 0.22,
          );
        }
      }
    }

    // 2) Silky translucent warm gold searchlight cones projecting from the Brass Crawler
    if (world.headlightsOn) {
      const c = world.crawler;
      const fx = Math.cos(c.yaw) * Math.cos(c.pitch);
      const fy = Math.sin(c.pitch) - 0.06;
      const fz = Math.sin(c.yaw) * Math.cos(c.pitch);
      const rx = -Math.sin(c.yaw), rz = Math.cos(c.yaw);
      const dayAtCar = daylightFactorAt(c.x, c.z, world.sunlinePos);
      const beamAlpha = 0.065 + (1 - dayAtCar) * 0.095;

      for (const side of [-1, 1]) {
        const ox = c.x + fx * 2.9 + rx * side * 0.94;
        const oy = c.y + 1.72 + Math.sin(c.pitch) * 2.6;
        const oz = c.z + fz * 2.9 + rz * side * 0.94;
        this.addSearchlightCone(ox, oy, oz, fx, fy, fz, rx, rz, 48, 7.2, beamAlpha);
      }
    }

    // 3) Molten-gold Solar Beacon Pillars & Coastal Lighthouse Fresnel Sweeping Rays
    for (const lm of world.landmarks) {
      const isLH = lm.kind === 'lighthouse';
      const px = isLH ? lm.x + 8 : lm.beaconX;
      const py = isLH ? lm.y + 59 : lm.beaconY + 1.4;
      const pz = isLH ? lm.z - 2 : lm.beaconZ;

      if (lm.lit) {
        const h = isLH ? 460 : 250;
        this.addBeaconPillar(px, py, pz, h, isLH ? 3.2 : 1.3, [1.0, 0.82, 0.34], isLH ? 0.36 : 0.26);
        this.addBeaconPillar(px, py, pz, h * 0.96, isLH ? 11.5 : 4.2, [1.0, 0.56, 0.08], isLH ? 0.14 : 0.10);

        if (isLH) {
          this.pushBillboard(px, py + 2, pz, 16, camRight, camUp, 1.0, 0.84, 0.38, 0.58);
          this.pushBillboard(px, py + 2, pz, 34, camRight, camUp, 1.0, 0.56, 0.12, 0.22);
          for (let ray = 0; ray < 4; ray++) {
            const ang = t * 0.35 + ray * Math.PI * 0.5 + 0.38;
            const bfx = Math.cos(ang), bfz = Math.sin(ang);
            this.addSearchlightCone(px, py + 1.5, pz, bfx, 0.16, bfz, -bfz, bfx, 240, 26, 0.12);
          }
          for (let s = 0; s < 42; s++) {
            const a = s * 1.7 + t * 0.85;
            const rad = 5 + (s % 10) * 3.4;
            const sy = lm.y + 6 + ((t * 14 + s * 7.3) % 95);
            this.pushBillboard(px + Math.cos(a) * rad, sy, pz + Math.sin(a) * rad, 0.6 + (s % 3) * 0.25, camRight, camUp, 1.0, 0.82, 0.34, 0.85);
          }
        }
      } else if (lm.igniting) {
        const p = lm.igniteProgress;
        this.addBeaconPillar(lm.beaconX, lm.beaconY + 1.2, lm.beaconZ, 32 + p * 145, 0.8 + p * 1.4, [1.0, 0.68, 0.16], 0.14 + p * 0.18);
        this.pushBillboard(lm.beaconX, lm.beaconY + 2.6, lm.beaconZ, 4.8 + p * 2.5, camRight, camUp, 1.0, 0.74, 0.22, 0.52);
        for (let s = 0; s < 28; s++) {
          const a = s * 1.9 + t * 4.2;
          const rad = 1.4 + (1 - p) * 2.8 + Math.sin(t * 3 + s) * 0.7;
          const sy = lm.beaconY + 0.5 + ((t * 4.8 + s * 0.9) % 9.0);
          this.pushBillboard(lm.beaconX + Math.cos(a) * rad, sy, lm.beaconZ + Math.sin(a) * rad, 0.38, camRight, camUp, 1.0, 0.80, 0.26, 0.90);
        }
      } else {
        const bob = 0.5 + 0.5 * Math.sin(t * 2.2 + lm.index);
        this.addBeaconPillar(lm.beaconX, lm.beaconY + 1.5, lm.beaconZ, 52, 0.75, [0.28, 0.84, 1.0], 0.08 + bob * 0.06);
      }
    }

    // 4) Geothermal Vent steam plumes
    for (const v of world.vents) {
      for (let i = 0; i < 4; i++) {
        const cycle = (t * 0.45 + i * 0.25 + v.index * 0.17) % 1;
        this.pushBillboard(
          v.x + Math.sin(t + i * 2) * 1.3, v.y + 2.5 + cycle * 15, v.z + Math.cos(t * 0.8 + i) * 1.3,
          1.5 + cycle * 2.6, camRight, camUp, 0.32, 0.94, 0.88, (1 - cycle) * 0.28,
        );
      }
    }

    // 5) Soft circular polar snow flurries & sunlit gold dust motes
    const actor = getActivePosition(world);
    for (let i = 0; i < this.snowSeeds.length; i++) {
      const p = this.snowSeeds[i];
      const wx = actor.x + (((p.ox - t * 6.5) % 115 + 172.5) % 115 - 57.5);
      const wz = actor.z + (((p.oz + t * 3.2) % 115 + 172.5) % 115 - 57.5);
      const wy = actor.y + (((p.oy - t * p.spd) % 34 + 34) % 34) - 2;
      const day = daylightFactorAt(wx, wz, world.sunlinePos);
      this.pushBillboard(wx, wy, wz, p.size, camRight, camUp, 0.68 + day * 0.32, 0.82 + day * 0.08, 1.0 - day * 0.45, 0.55);
    }

    // 6) Snow wake spray behind moving Brass Crawler
    if (Math.abs(world.crawler.speed) > 4) {
      const c = world.crawler;
      const fx = Math.cos(c.yaw), fz = Math.sin(c.yaw);
      const rx = -fz, rz = fx;
      const dayC = daylightFactorAt(c.x, c.z, world.sunlinePos);
      for (let i = 0; i < 16; i++) {
        const age = (t * 2.6 + i / 16) % 1;
        const side = i % 2 === 0 ? 1 : -1;
        const px = c.x - fx * (2.6 + age * 11) + rx * side * (1.45 + age * 1.2);
        const pz = c.z - fz * (2.6 + age * 11) + rz * side * (1.45 + age * 1.2);
        const py = surfaceHeight(px, pz) + 0.55 + age * 2.2;
        this.pushBillboard(px, py, pz, 0.85 + age * 1.4, camRight, camUp, 0.84 + dayC * 0.16, 0.86 + dayC * 0.04, 0.96 - dayC * 0.28, (1 - age) * 0.45);
      }
    }
  }

  render(world) {
    const gl = this.gl;
    const w = this.canvas.width, h = this.canvas.height;
    gl.viewport(0, 0, w, h);

    const cam = world.camera;
    const proj = mat4Perspective((56 * Math.PI) / 180, w / h, 0.6, 1650);
    const view = mat4LookAt(cam.x, cam.y, cam.z, cam.lookX, cam.lookY, cam.lookZ);
    const viewProj = mat4Multiply(proj, view);
    const invViewProj = mat4Invert(viewProj);
    const camRight = [view[0], view[4], view[8]];
    const camUp = [view[1], view[5], view[9]];

    // Pass 1: Sky & Aurora Dome
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.uSky.invViewProj, false, invViewProj);
    gl.uniform3f(this.uSky.camPos, cam.x, cam.y, cam.z);
    gl.uniform2f(this.uSky.sunlineDir, SUNLINE_DIR.x, SUNLINE_DIR.z);
    gl.uniform1f(this.uSky.time, world.elapsed);
    gl.uniform1f(this.uSky.auroraSurge, world.auroraSurge);
    gl.uniform1f(this.uSky.camDayFactor, daylightFactorAt(cam.x, cam.z, world.sunlinePos));
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 2: Terminator-Lit World, Landmarks, Crawler & Explorer
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.worldProg);
    gl.uniformMatrix4fv(this.uWorld.viewProj, false, viewProj);
    gl.uniform3f(this.uWorld.camPos, cam.x, cam.y, cam.z);
    gl.uniform2f(this.uWorld.sunlineDir, SUNLINE_DIR.x, SUNLINE_DIR.z);
    gl.uniform1f(this.uWorld.sunlinePos, world.sunlinePos);
    gl.uniform1f(this.uWorld.time, world.elapsed);
    gl.uniform1f(this.uWorld.auroraSurge, world.auroraSurge);

    const cr = world.crawler;
    const hfx = Math.cos(cr.yaw) * Math.cos(cr.pitch);
    const hfy = Math.sin(cr.pitch) - 0.08;
    const hfz = Math.sin(cr.yaw) * Math.cos(cr.pitch);
    gl.uniform3f(this.uWorld.headPos, cr.x + hfx * 2.8, cr.y + 2.0, cr.z + hfz * 2.8);
    gl.uniform3f(this.uWorld.headDir, hfx, hfy, hfz);
    gl.uniform1f(this.uWorld.headOn, world.headlightsOn ? 1.0 : 0.0);

    const ex = world.explorer;
    gl.uniform4f(this.uWorld.playerLight, ex.x, ex.y + 2.1, ex.z, world.mode === 'foot' ? 2.1 : 0.4);

    const beaconArr = new Float32Array(20);
    for (let i = 0; i < 5; i++) {
      const lm = world.landmarks[i];
      beaconArr[i * 4] = lm.beaconX;
      beaconArr[i * 4 + 1] = lm.beaconY + 3.2;
      beaconArr[i * 4 + 2] = lm.beaconZ;
      beaconArr[i * 4 + 3] = lm.lit ? 4.2 : lm.igniting ? 1.8 + lm.igniteProgress * 3.4 : 0.35;
    }
    gl.uniform4fv(this.uWorld.beacons, beaconArr);

    const ventArr = new Float32Array(24);
    for (let i = 0; i < 6; i++) {
      const v = world.vents[i];
      ventArr[i * 4] = v.x;
      ventArr[i * 4 + 1] = v.y + 3.0;
      ventArr[i * 4 + 2] = v.z;
      ventArr[i * 4 + 3] = 1.65;
    }
    gl.uniform4fv(this.uWorld.vents, ventArr);

    gl.uniformMatrix4fv(this.uWorld.model, false, this.identity);
    gl.uniformMatrix3fv(this.uWorld.normalMat, false, this.identityNorm);
    gl.bindVertexArray(this.terrainMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.terrainMesh.count);
    gl.bindVertexArray(this.landmarksMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.landmarksMesh.count);

    gl.bindVertexArray(this.rotorMesh.vao);
    for (const lm of world.landmarks) {
      const spin = world.elapsed * (lm.lit ? 2.4 : lm.igniting ? 5.5 : 0.45) + lm.index;
      const mRotor = mat4Entity(lm.beaconX, lm.beaconY + 0.8, lm.beaconZ, spin, 0, 0, lm.lit ? 1.25 : 1.05);
      gl.uniformMatrix4fv(this.uWorld.model, false, mRotor);
      gl.uniformMatrix3fv(this.uWorld.normalMat, false, normalMatFromModel(mRotor));
      gl.drawArrays(gl.TRIANGLES, 0, this.rotorMesh.count);
    }

    const mCar = mat4Entity(cr.x, cr.y, cr.z, cr.yaw, cr.pitch, cr.roll, 1.0);
    gl.uniformMatrix4fv(this.uWorld.model, false, mCar);
    gl.uniformMatrix3fv(this.uWorld.normalMat, false, normalMatFromModel(mCar));
    gl.bindVertexArray(this.crawlerMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.crawlerMesh.count);

    const mDish = mat4Entity(cr.x - Math.cos(cr.yaw) * 0.4, cr.y + 3.08, cr.z - Math.sin(cr.yaw) * 0.4, cr.dishAngle, 0.25, 0, 1.0);
    gl.uniformMatrix4fv(this.uWorld.model, false, mDish);
    gl.uniformMatrix3fv(this.uWorld.normalMat, false, normalMatFromModel(mDish));
    gl.bindVertexArray(this.dishMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.dishMesh.count);

    if (world.mode === 'foot' || world.phase === 'victory') {
      const bob = ex.speed > 0.5 ? Math.abs(Math.sin(ex.stridePhase)) * 0.14 : Math.sin(world.elapsed * 2.2) * 0.04;
      const tilt = ex.cranking ? 0.22 : clamp(ex.speed * 0.012, 0, 0.18);
      const mExp = mat4Entity(ex.x, ex.y + bob, ex.z, ex.yaw, tilt, 0, 1.42);
      gl.uniformMatrix4fv(this.uWorld.model, false, mExp);
      gl.uniformMatrix3fv(this.uWorld.normalMat, false, normalMatFromModel(mExp));
      gl.bindVertexArray(this.explorerMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.explorerMesh.count);
    }

    // Pass 3: Soft Additive Beams, Glowing Route Ribbon & Radial Particles
    this.buildDynamicFx(world, camRight, camUp);
    if (this.fxFloats.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.useProgram(this.fxProg);
      gl.uniformMatrix4fv(this.uFx.viewProj, false, viewProj);
      gl.bindVertexArray(this.fxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.fxFloats), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, this.fxFloats.length / 9);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }
}
