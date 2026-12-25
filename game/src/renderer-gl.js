// WebGL2 4-Pass Renderer for SUNLINE v3: 2048x2048 PCF Shadow Map, Sunset-to-Aurora Sky Dome,
// Procedural PBR World + Airships + Ice-Schooners + Armillary + Supply Convoy + Shoreline-Foam Water + Volumetric FX.

import { SEA_LEVEL, SUNLINE_DIR } from './config.js';
import {
  buildAirshipMesh, buildArmillaryMesh, buildBeaconRotorMesh, buildBirchTreeMesh, buildBirdMesh,
  buildCabinMesh, buildCaribouMesh, buildCrawlerDishMesh, buildCrawlerMesh, buildExplorerMesh,
  buildGliderMesh, buildLandmarksAndPropsMesh, buildLanternPostMesh, buildPineTreeMesh,
  buildRockMesh, buildSchoonerMesh, buildTerrainMesh, buildTurbineBladesMesh, buildTurbineMesh,
  buildWaterMesh, buildWorldInstances,
} from './geometry-builder.js';
import { clamp, mulberry32 } from './random.js';
import {
  FX_FRAG, FX_VERT, INST_VERT, SHADOW_FRAG, SHADOW_INST_VERT, SHADOW_VERT,
  SKY_FRAG, SKY_VERT, WATER_FRAG, WATER_VERT, WORLD_FRAG, WORLD_VERT,
} from './shaders.js';
import { sampleRouteRibbon, surfaceHeight } from './terrain.js';
import { daylightFactorAt, getActivePosition } from './world-state.js';

const mId = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function mMul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3; o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3; o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}
function mPersp(fov, asp, n, f) { const t = 1 / Math.tan(fov * 0.5), nf = 1 / (n - f); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]); }
function mOrtho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); }
function mLook(ex, ey, ez, tx, ty, tz) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz, iv = 1 / (Math.hypot(zx, zy, zz) || 1);
  zx *= iv; zy *= iv; zz *= iv;
  let xx = zz, xz = -zx; iv = 1 / (Math.hypot(xx, xz) || 1); xx *= iv; xz *= iv;
  const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
  return new Float32Array([xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0, -(xx * ex + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1]);
}
function mInv(m) {
  const o = new Float32Array(16), [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-8) return mId();
  det = 1 / det;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
function mEnt(x, y, z, yaw, pitch = 0, roll = 0, s = 1) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  return new Float32Array([
    cy * cp * s, sp * s, sy * cp * s, 0,
    (-cy * sp * cr - sy * sr) * s, cp * cr * s, (-sy * sp * cr + cy * sr) * s, 0,
    (cy * sp * sr - sy * cr) * s, cp * sr * s, (sy * sp * sr + cy * cr) * s, 0,
    x, y, z, 1,
  ]);
}
const nMat = (m) => new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);

function compileProg(gl, vsSrc, fsSrc) {
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vsSrc)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fsSrc)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
function locMap(gl, prog, names) { const out = {}; for (const n of names) out[n] = gl.getUniformLocation(prog, n); return out; }
function bindAttribs(gl) {
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 52, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 52, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 52, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 52, 36);
}
function uploadMesh(gl, data) {
  const vao = gl.createVertexArray(), vbo = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  bindAttribs(gl); gl.bindVertexArray(null);
  return { vao, count: data.length / 13 };
}
function uploadInst(gl, mesh, inst) {
  const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW); bindAttribs(gl);
  gl.bindBuffer(gl.ARRAY_BUFFER, ibo); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(4, 1);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);
  return { vao, vCount: mesh.length / 13, iCount: inst.length / 8 };
}

const WORLD_UNIFS = ['uViewProj', 'uLightViewProj', 'uModel', 'uNormalMat', 'uShadowMap', 'uCamPos', 'uSunlineDir', 'uSunlinePos', 'uTime', 'uAuroraSurge', 'uHeadPos', 'uHeadDir', 'uHeadOn', 'uPlayerLight', 'uBeacons[0]', 'uOutposts[0]', 'uVents[0]'];
const SCHOONERS = [{ x: 374, z: -56, yaw: 0.42 }, { x: 382, z: 34, yaw: -0.58 }];

export class SunlineRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 context unavailable');
    this.gl = gl;

    this.sSize = 2048;
    this.sTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.sSize, this.sSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.sFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.skyP = compileProg(gl, SKY_VERT, SKY_FRAG);
    this.shadP = compileProg(gl, SHADOW_VERT, SHADOW_FRAG);
    this.shadInstP = compileProg(gl, SHADOW_INST_VERT, SHADOW_FRAG);
    this.worldP = compileProg(gl, WORLD_VERT, WORLD_FRAG);
    this.instP = compileProg(gl, INST_VERT, WORLD_FRAG);
    this.waterP = compileProg(gl, WATER_VERT, WATER_FRAG);
    this.fxP = compileProg(gl, FX_VERT, FX_FRAG);

    this.skyVao = gl.createVertexArray();
    this.mTerrain = uploadMesh(gl, buildTerrainMesh());
    this.mLandmarks = uploadMesh(gl, buildLandmarksAndPropsMesh());
    this.mCrawler = uploadMesh(gl, buildCrawlerMesh());
    this.mDish = uploadMesh(gl, buildCrawlerDishMesh());
    this.mExplorer = uploadMesh(gl, buildExplorerMesh());
    this.mGlider = uploadMesh(gl, buildGliderMesh());
    this.mRotor = uploadMesh(gl, buildBeaconRotorMesh());
    this.mArmillary = uploadMesh(gl, buildArmillaryMesh());
    this.mAirship = uploadMesh(gl, buildAirshipMesh());
    this.mSchooner = uploadMesh(gl, buildSchoonerMesh());
    this.mBlades = uploadMesh(gl, buildTurbineBladesMesh());
    this.mBird = uploadMesh(gl, buildBirdMesh());
    this.mCaribou = uploadMesh(gl, buildCaribouMesh());

    const inst = buildWorldInstances();
    this.instGroups = [
      uploadInst(gl, buildPineTreeMesh(), inst.pines), uploadInst(gl, buildBirchTreeMesh(), inst.birches),
      uploadInst(gl, buildCabinMesh(), inst.cabins), uploadInst(gl, buildRockMesh(), inst.rocks),
      uploadInst(gl, buildLanternPostMesh(), inst.lanterns), uploadInst(gl, buildTurbineMesh(), inst.turbines),
    ];
    this.turbineData = inst.turbines;
    this.chimneys = inst.chimneys;

    const wf = buildWaterMesh();
    this.waterVao = gl.createVertexArray();
    gl.bindVertexArray(this.waterVao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, wf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null); this.waterCount = wf.length / 5;

    this.fxVao = gl.createVertexArray(); this.fxVbo = gl.createBuffer();
    gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxVbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 28);
    gl.bindVertexArray(null);

    this.uSky = locMap(gl, this.skyP, ['uInvViewProj', 'uCamPos', 'uSunlineDir', 'uTime', 'uAuroraSurge', 'uCamDayFactor']);
    this.uShad = locMap(gl, this.shadP, ['uLightViewProj', 'uModel']);
    this.uShadI = locMap(gl, this.shadInstP, ['uLightViewProj']);
    this.uWorld = locMap(gl, this.worldP, WORLD_UNIFS);
    this.uInst = locMap(gl, this.instP, WORLD_UNIFS);
    this.uWater = locMap(gl, this.waterP, ['uViewProj', 'uCamPos', 'uSunlineDir', 'uSunlinePos', 'uTime', 'uAuroraSurge', 'uBeacons[0]']);
    this.uFx = locMap(gl, this.fxP, ['uViewProj']);

    const rand = mulberry32(99173);
    this.snowSeeds = Array.from({ length: 115 }, () => ({ ox: (rand() - 0.5) * 115, oy: rand() * 34, oz: (rand() - 0.5) * 115, spd: 2 + rand() * 3.6, sz: 0.13 + rand() * 0.16 }));
    this.fx = []; this.id = mId(); this.idN = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }

  fxQuad(a, b, c, d, r, g, bc, aA, aB = aA, uA = [0, 0], uB = [0, 0], uC = [0, 0], uD = [0, 0]) {
    this.fx.push(
      a[0], a[1], a[2], r, g, bc, aA, uA[0], uA[1], b[0], b[1], b[2], r, g, bc, aA, uB[0], uB[1], c[0], c[1], c[2], r, g, bc, aB, uC[0], uC[1],
      a[0], a[1], a[2], r, g, bc, aA, uA[0], uA[1], c[0], c[1], c[2], r, g, bc, aB, uC[0], uC[1], d[0], d[1], d[2], r, g, bc, aB, uD[0], uD[1],
    );
  }
  fxBill(x, y, z, sz, rV, uV, r, g, b, a) {
    const rx = rV[0] * sz, ry = rV[1] * sz, rz = rV[2] * sz, ux = uV[0] * sz, uy = uV[1] * sz, uz = uV[2] * sz;
    this.fxQuad([x - rx - ux, y - ry - uy, z - rz - uz], [x + rx - ux, y + ry - uy, z + rz - uz], [x + rx + ux, y + ry + uy, z + rz + uz], [x - rx + ux, y - ry + uy, z - rz + uz], r, g, b, a, a, [-1, -1], [1, -1], [1, 1], [-1, 1]);
  }
  fxPillar(x, y, z, h, rad, col, a) {
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * 6.2831853, a1 = ((i + 1) / 12) * 6.2831853;
      this.fxQuad([x + Math.cos(a0) * rad, y, z + Math.sin(a0) * rad], [x + Math.cos(a1) * rad, y, z + Math.sin(a1) * rad], [x + Math.cos(a1) * rad * 2.2, y + h, z + Math.sin(a1) * rad * 2.2], [x + Math.cos(a0) * rad * 2.2, y + h, z + Math.sin(a0) * rad * 2.2], col[0], col[1], col[2], a, 0);
    }
  }
  fxCone(ox, oy, oz, fx, fy, fz, rx, rz, len, spr, a) {
    const ex = ox + fx * len, ey = oy + fy * len, ez = oz + fz * len;
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * 6.2831853, a1 = ((i + 1) / 10) * 6.2831853;
      this.fx.push(ox, oy, oz, 1, 0.84, 0.42, a, 0, 0, ex + rx * Math.cos(a0) * spr, ey + Math.sin(a0) * spr * 0.72, ez + rz * Math.cos(a0) * spr, 1, 0.68, 0.24, 0, 0, 0, ex + rx * Math.cos(a1) * spr, ey + Math.sin(a1) * spr * 0.72, ez + rz * Math.cos(a1) * spr, 1, 0.68, 0.24, 0, 0, 0);
    }
  }

  buildDynamicFx(world, camR, camU) {
    this.fx.length = 0;
    const t = world.elapsed, act = getActivePosition(world);
    // Diagonal Volumetric Golden Sunshafts slanting down along the live Terminator curtain!
    const tBase = world.sunlinePos, tx = -SUNLINE_DIR.z, tz = SUNLINE_DIR.x, projT = act.x * tx + act.z * tz;
    for (let k = -2; k <= 2; k++) {
      const along = projT + k * 56, bx = SUNLINE_DIR.x * (tBase - 14) + tx * along, bz = SUNLINE_DIR.z * (tBase - 14) + tz * along;
      const by = surfaceHeight(bx, bz) + 2, topX = bx - SUNLINE_DIR.x * 58, topZ = bz - SUNLINE_DIR.z * 58, topY = by + 110;
      const w = 13;
      this.fxQuad([bx - tx * w, by, bz - tz * w], [bx + tx * w, by, bz + tz * w], [topX + tx * w * 1.4, topY, topZ + tz * w * 1.4], [topX - tx * w * 1.4, topY, topZ - tz * w * 1.4], 1.0, 0.66, 0.20, 0.048, 0.0, [-0.9, 0], [0.9, 0], [0.9, 0], [-0.9, 0]);
    }
    if (world.plannedRoute.length >= 2) {
      const pts = sampleRouteRibbon(world.plannedRoute, 4.5);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l, p = 0.5 + 0.5 * Math.sin(i * 0.55 - t * 4.8), yA = a.y + 0.35, yB = b.y + 0.35;
        this.fxQuad([a.x - nx * 1.4, yA, a.z - nz * 1.4], [a.x + nx * 1.4, yA, a.z + nz * 1.4], [b.x + nx * 1.4, yB, b.z + nz * 1.4], [b.x - nx * 1.4, yB, b.z - nz * 1.4], 1, 0.58, 0.1, 0.1 + p * 0.11, 0.1 + p * 0.11, [-0.95, 0], [0.95, 0], [0.95, 0], [-0.95, 0]);
        if (i % 2 === 0) this.fxQuad([a.x - nx * 0.45, yA + 0.08, a.z - nz * 0.45], [a.x + nx * 0.45, yA + 0.08, a.z + nz * 0.45], [b.x + nx * 0.45, yB + 0.08, b.z + nz * 0.45], [b.x - nx * 0.45, yB + 0.08, b.z - nz * 0.45], 1, 0.8, 0.24, 0.28 + p * 0.22, 0.28 + p * 0.22);
      }
    }
    if (world.headlightsOn) {
      const c = world.crawler, fx = Math.cos(c.yaw) * Math.cos(c.pitch), fy = Math.sin(c.pitch) - 0.06, fz = Math.sin(c.yaw) * Math.cos(c.pitch), rx = -Math.sin(c.yaw), rz = Math.cos(c.yaw);
      const a = 0.07 + (1 - daylightFactorAt(c.x, c.z, world.sunlinePos)) * 0.10;
      for (const s of [-1, 1]) this.fxCone(c.x + fx * 2.9 + rx * s * 0.94, c.y + 1.72 + Math.sin(c.pitch) * 2.6, c.z + fz * 2.9 + rz * s * 0.94, fx, fy, fz, rx, rz, 50, 7.2, a);
    }
    if (world.mode === 'glider') {
      const e = world.explorer, fx = Math.cos(e.yaw), fz = Math.sin(e.yaw), rx = -fz, rz = fx;
      for (const s of [-1, 1]) for (let k = 0; k < 12; k++) {
        const bk = 0.8 + k * 1.4;
        this.fxBill(e.x - fx * bk + rx * s * (4.2 - k * 0.05), e.y + 3.4 - k * 0.07, e.z - fz * bk + rz * s * (4.2 - k * 0.05), 0.46 + k * 0.06, camR, camU, 1 - k * 0.05, 0.86, 0.36 + k * 0.04, (1 - k / 12) * 0.56);
      }
    }
    for (const sh of world.wildlife.airships) {
      this.fxBill(sh.x, sh.y + 2.6, sh.z, 3.8, camR, camU, 1.0, 0.68, 0.22, 0.48);
    }
    for (const lm of world.landmarks) {
      const lh = lm.kind === 'lighthouse', px = lh ? lm.x + 8 : lm.beaconX, py = lh ? lm.y + 59 : lm.beaconY + 1.4, pz = lh ? lm.z - 2 : lm.beaconZ;
      if (lm.lit) {
        const h = lh ? 460 : 250;
        this.fxPillar(px, py, pz, h, lh ? 3.2 : 1.3, [1, 0.82, 0.34], lh ? 0.36 : 0.26);
        this.fxPillar(px, py, pz, h * 0.96, lh ? 11.5 : 4.2, [1, 0.56, 0.08], lh ? 0.14 : 0.1);
        if (lh) {
          this.fxBill(px, py + 2, pz, 16, camR, camU, 1, 0.84, 0.38, 0.56);
          this.fxBill(px, py + 2, pz, 34, camR, camU, 1, 0.56, 0.12, 0.2);
          for (let r = 0; r < 4; r++) { const ang = t * 0.35 + r * 1.5708 + 0.38; this.fxCone(px, py + 1.5, pz, Math.cos(ang), 0.16, Math.sin(ang), -Math.sin(ang), Math.cos(ang), 240, 26, 0.11); }
          for (let s = 0; s < 36; s++) { const a = s * 1.7 + t * 0.85, rad = 5 + (s % 10) * 3.4; this.fxBill(px + Math.cos(a) * rad, lm.y + 6 + ((t * 14 + s * 7.3) % 95), pz + Math.sin(a) * rad, 0.56 + (s % 3) * 0.24, camR, camU, 1, 0.82, 0.34, 0.82); }
        }
      } else if (lm.igniting) {
        const p = lm.igniteProgress;
        this.fxPillar(lm.beaconX, lm.beaconY + 1.2, lm.beaconZ, 32 + p * 145, 0.8 + p * 1.4, [1, 0.68, 0.16], 0.14 + p * 0.18);
        this.fxBill(lm.beaconX, lm.beaconY + 2.6, lm.beaconZ, 4.6 + p * 2.4, camR, camU, 1, 0.74, 0.22, 0.5);
        for (let s = 0; s < 22; s++) { const a = s * 1.9 + t * 4.2, rad = 1.4 + (1 - p) * 2.8; this.fxBill(lm.beaconX + Math.cos(a) * rad, lm.beaconY + 0.5 + ((t * 4.8 + s * 0.9) % 9), lm.beaconZ + Math.sin(a) * rad, 0.36, camR, camU, 1, 0.8, 0.26, 0.88); }
      } else this.fxPillar(lm.beaconX, lm.beaconY + 1.5, lm.beaconZ, 52, 0.75, [0.28, 0.84, 1], 0.08 + (0.5 + 0.5 * Math.sin(t * 2.2 + lm.index)) * 0.05);
    }
    for (const op of world.outposts) {
      this.fxBill(op.x, op.y + 1.7, op.z, 2.3, camR, camU, 1, 0.56, 0.12, 0.65);
      for (let i = 0; i < 5; i++) { const cy = (t * 0.75 + i / 5 + op.index * 0.2) % 1; this.fxBill(op.x + Math.sin(t * 2 + i * 2) * 0.8, op.y + 1.2 + cy * 9.5, op.z + Math.cos(t * 1.8 + i) * 0.8, 0.24 + (1 - cy) * 0.25, camR, camU, 1, 0.65, 0.18, (1 - cy) * 0.85); }
    }
    // Gentle curling hearth smoke plumes rising from outpost cabin chimneys!
    for (let ci = 0; ci < this.chimneys.length; ci++) {
      const ch = this.chimneys[ci];
      if (Math.hypot(ch.x - act.x, ch.z - act.z) > 260) continue;
      for (let k = 0; k < 4; k++) {
        const cy = (t * 0.28 + k * 0.25 + ci * 0.19) % 1;
        this.fxBill(ch.x - cy * 3.8 + Math.sin(t + k + ci) * 0.5, ch.y + cy * 8.5, ch.z + cy * 1.6, 0.75 + cy * 1.45, camR, camU, 0.76, 0.80, 0.88, (1 - cy) * 0.22);
      }
    }
    for (const v of world.vents) for (let i = 0; i < 4; i++) {
      const cy = (t * 0.45 + i * 0.25 + v.index * 0.17) % 1;
      this.fxBill(v.x + Math.sin(t + i * 2) * 1.3, v.y + 2.5 + cy * 15, v.z + Math.cos(t * 0.8 + i) * 1.3, 1.5 + cy * 2.5, camR, camU, 0.32, 0.94, 0.88, (1 - cy) * 0.26);
    }
    for (const p of this.snowSeeds) {
      const wx = act.x + (((p.ox - t * 6.5) % 115 + 172.5) % 115 - 57.5), wz = act.z + (((p.oz + t * 3.2) % 115 + 172.5) % 115 - 57.5);
      const wy = act.y + (((p.oy - t * p.spd) % 34 + 34) % 34) - 2, d = daylightFactorAt(wx, wz, world.sunlinePos);
      this.fxBill(wx, wy, wz, p.sz, camR, camU, 0.68 + d * 0.32, 0.82 + d * 0.08, 1 - d * 0.45, 0.5);
    }
    if (Math.abs(world.crawler.speed) > 4) {
      const c = world.crawler, fx = Math.cos(c.yaw), fz = Math.sin(c.yaw), rx = -fz, rz = fx, dC = daylightFactorAt(c.x, c.z, world.sunlinePos);
      for (let i = 0; i < 12; i++) {
        const ag = (t * 2.6 + i / 12) % 1, s = i % 2 === 0 ? 1 : -1, px = c.x - fx * (2.6 + ag * 11) + rx * s * (1.45 + ag * 1.2), pz = c.z - fz * (2.6 + ag * 11) + rz * s * (1.45 + ag * 1.2);
        this.fxBill(px, surfaceHeight(px, pz) + 0.55 + ag * 2.2, pz, 0.8 + ag * 1.3, camR, camU, 0.84 + dC * 0.16, 0.86 + dC * 0.04, 0.96 - dC * 0.28, (1 - ag) * 0.4);
      }
    }
  }

  setSharedUniforms(u, world, vp, lvp, bA, oA, vA) {
    const gl = this.gl, c = world.camera, cr = world.crawler, ex = world.explorer;
    gl.uniformMatrix4fv(u.uViewProj, false, vp); gl.uniformMatrix4fv(u.uLightViewProj, false, lvp);
    gl.uniform1i(u.uShadowMap, 0); gl.uniform3f(u.uCamPos, c.x, c.y, c.z);
    gl.uniform2f(u.uSunlineDir, SUNLINE_DIR.x, SUNLINE_DIR.z); gl.uniform1f(u.uSunlinePos, world.sunlinePos);
    gl.uniform1f(u.uTime, world.elapsed); gl.uniform1f(u.uAuroraSurge, world.auroraSurge);
    const hx = Math.cos(cr.yaw) * Math.cos(cr.pitch), hy = Math.sin(cr.pitch) - 0.08, hz = Math.sin(cr.yaw) * Math.cos(cr.pitch);
    gl.uniform3f(u.uHeadPos, cr.x + hx * 2.8, cr.y + 2, cr.z + hz * 2.8); gl.uniform3f(u.uHeadDir, hx, hy, hz);
    gl.uniform1f(u.uHeadOn, world.headlightsOn ? 1 : 0);
    gl.uniform4f(u.uPlayerLight, ex.x, ex.y + 2.1, ex.z, world.mode !== 'vehicle' ? 2.1 : 0.4);
    gl.uniform4fv(u['uBeacons[0]'], bA); gl.uniform4fv(u['uOutposts[0]'], oA); gl.uniform4fv(u['uVents[0]'], vA);
  }

  render(world) {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height, cam = world.camera, t = world.elapsed;
    const view = mLook(cam.x, cam.y, cam.z, cam.lookX, cam.lookY, cam.lookZ);
    const vp = mMul(mPersp(0.97738, w / h, 0.6, 1650), view), ivp = mInv(vp);
    const camR = [view[0], view[4], view[8]], camU = [view[1], view[5], view[9]];

    const fx = (cam.x + cam.lookX) * 0.5, fy = (cam.y + cam.lookY) * 0.5, fz = (cam.z + cam.lookZ) * 0.5;
    const lvp = mMul(mOrtho(-175, 175, -155, 155, 20, 560), mLook(fx - SUNLINE_DIR.x * 220, fy + 105, fz - SUNLINE_DIR.z * 220, fx, fy, fz));

    const cr = world.crawler, ex = world.explorer;
    const mCar = mEnt(cr.x, cr.y, cr.z, cr.yaw, cr.pitch, cr.roll, 1);
    const bob = world.mode === 'glider' ? 0 : (ex.speed > 0.5 ? Math.abs(Math.sin(ex.stridePhase)) * 0.14 : Math.sin(t * 2.2) * 0.04);
    const mExp = mEnt(ex.x, ex.y + bob, ex.z, ex.yaw, world.mode === 'glider' ? ex.pitch : (ex.cranking ? 0.22 : clamp(ex.speed * 0.012, 0, 0.18)), ex.bank || 0, 1.4);
    const mArm = mEnt(92, 74.2, -153, t * 0.45, Math.sin(t * 0.3) * 0.15, 0, 1);
    const airMats = world.wildlife.airships.map((sh) => mEnt(sh.x, sh.y, sh.z, sh.yaw, Math.sin(t * 0.9 + sh.phase) * 0.04, 0, 1.15));
    const cv = world.wildlife.convoy;
    const mConvoy = mEnt(cv.x, cv.y, cv.z, cv.yaw, 0, 0, 0.78);

    // PASS 0: 2048x2048 Directional Shadow Map
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo); gl.viewport(0, 0, this.sSize, this.sSize);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shadP); gl.uniformMatrix4fv(this.uShad.uLightViewProj, false, lvp);
    const drawS = (m, mat) => { gl.uniformMatrix4fv(this.uShad.uModel, false, mat); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); };
    drawS(this.mTerrain, this.id); drawS(this.mLandmarks, this.id); drawS(this.mCrawler, mCar); drawS(this.mCrawler, mConvoy);
    for (const m of airMats) drawS(this.mAirship, m);
    if (world.mode !== 'vehicle' || world.phase === 'victory') drawS(this.mExplorer, mExp);
    gl.useProgram(this.shadInstP); gl.uniformMatrix4fv(this.uShadI.uLightViewProj, false, lvp);
    for (const g of this.instGroups) { gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, g.vCount, g.iCount); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // PASS 1: Sunset-to-Aurora Sky Dome
    gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(this.skyP);
    gl.uniformMatrix4fv(this.uSky.uInvViewProj, false, ivp); gl.uniform3f(this.uSky.uCamPos, cam.x, cam.y, cam.z);
    gl.uniform2f(this.uSky.uSunlineDir, SUNLINE_DIR.x, SUNLINE_DIR.z); gl.uniform1f(this.uSky.uTime, t);
    gl.uniform1f(this.uSky.uAuroraSurge, world.auroraSurge); gl.uniform1f(this.uSky.uCamDayFactor, daylightFactorAt(cam.x, cam.z, world.sunlinePos));
    gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

    const bA = new Float32Array(20), oA = new Float32Array(16), vA = new Float32Array(24);
    world.landmarks.forEach((lm, i) => { bA.set([lm.beaconX, lm.beaconY + 3.2, lm.beaconZ, lm.lit ? 4.2 : lm.igniting ? 1.8 + lm.igniteProgress * 3.4 : 0.35], i * 4); });
    world.outposts.forEach((op, i) => { oA.set([op.x, op.y + 3.2, op.z, 2.6], i * 4); });
    world.vents.forEach((v, i) => { vA.set([v.x, v.y + 3, v.z, 1.65], i * 4); });

    // PASS 2: Shadow-Mapped Procedural PBR World + Dynamic Living Actors
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sTex);
    gl.useProgram(this.worldP); this.setSharedUniforms(this.uWorld, world, vp, lvp, bA, oA, vA);

    const draw = (m, mat, nm) => { gl.uniformMatrix4fv(this.uWorld.uModel, false, mat); gl.uniformMatrix3fv(this.uWorld.uNormalMat, false, nm); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); };
    draw(this.mTerrain, this.id, this.idN); draw(this.mLandmarks, this.id, this.idN); draw(this.mArmillary, mArm, nMat(mArm));
    gl.bindVertexArray(this.mRotor.vao);
    for (const lm of world.landmarks) { const m = mEnt(lm.beaconX, lm.beaconY + 0.8, lm.beaconZ, t * (lm.lit ? 2.4 : lm.igniting ? 5.5 : 0.45) + lm.index, 0, 0, lm.lit ? 1.25 : 1.05); gl.uniformMatrix4fv(this.uWorld.uModel, false, m); gl.uniformMatrix3fv(this.uWorld.uNormalMat, false, nMat(m)); gl.drawArrays(gl.TRIANGLES, 0, this.mRotor.count); }
    draw(this.mCrawler, mCar, nMat(mCar)); draw(this.mCrawler, mConvoy, nMat(mConvoy));
    const mD = mEnt(cr.x - Math.cos(cr.yaw) * 0.4, cr.y + 3.08, cr.z - Math.sin(cr.yaw) * 0.4, cr.dishAngle, 0.25, 0, 1);
    draw(this.mDish, mD, nMat(mD));
    if (world.mode !== 'vehicle' || world.phase === 'victory') { draw(this.mExplorer, mExp, nMat(mExp)); if (world.mode === 'glider') draw(this.mGlider, mExp, nMat(mExp)); }
    for (const m of airMats) draw(this.mAirship, m, nMat(m));
    for (let i = 0; i < SCHOONERS.length; i++) { const s = SCHOONERS[i], m = mEnt(s.x, SEA_LEVEL + Math.sin(t * 1.4 + i * 2) * 0.18, s.z, s.yaw, Math.sin(t * 1.1 + i) * 0.04, Math.cos(t * 1.3 + i) * 0.05, 1); draw(this.mSchooner, m, nMat(m)); }
    gl.bindVertexArray(this.mBlades.vao);
    for (let i = 0; i < this.turbineData.length; i += 8) { const m = mEnt(this.turbineData[i], this.turbineData[i + 1] + 16.5, this.turbineData[i + 2], this.turbineData[i + 4], t * 2.2 + i, 0, 1); gl.uniformMatrix4fv(this.uWorld.uModel, false, m); gl.uniformMatrix3fv(this.uWorld.uNormalMat, false, nMat(m)); gl.drawArrays(gl.TRIANGLES, 0, this.mBlades.count); }
    gl.bindVertexArray(this.mBird.vao);
    for (const b of world.wildlife.birds) { const a = t * b.speed + b.phase, m = mEnt(b.cx + Math.cos(a) * b.radius, b.alt + Math.sin(a * 2) * 3.5, b.cz + Math.sin(a) * b.radius, a + 1.57, Math.sin(t * 6 + b.phase) * 0.14, 0.22, 1.35); gl.uniformMatrix4fv(this.uWorld.uModel, false, m); gl.uniformMatrix3fv(this.uWorld.uNormalMat, false, nMat(m)); gl.drawArrays(gl.TRIANGLES, 0, this.mBird.count); }
    gl.bindVertexArray(this.mCaribou.vao);
    for (const cb of world.wildlife.caribou) { const cx = cb.homeX + Math.sin(t * 0.18 + cb.phase) * 9, cz = cb.homeZ + Math.cos(t * 0.15 + cb.phase) * 9, m = mEnt(cx, surfaceHeight(cx, cz), cz, Math.atan2(-Math.sin(t * 0.15 + cb.phase), Math.cos(t * 0.18 + cb.phase)), 0, 0, 1.05); gl.uniformMatrix4fv(this.uWorld.uModel, false, m); gl.uniformMatrix3fv(this.uWorld.uNormalMat, false, nMat(m)); gl.drawArrays(gl.TRIANGLES, 0, this.mCaribou.count); }

    gl.useProgram(this.instP); this.setSharedUniforms(this.uInst, world, vp, lvp, bA, oA, vA);
    for (const g of this.instGroups) { gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, g.vCount, g.iCount); }

    // PASS 2.5: Shoreline-Foam Fresnel Reflective Water
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.waterP);
    gl.uniformMatrix4fv(this.uWater.uViewProj, false, vp); gl.uniform3f(this.uWater.uCamPos, cam.x, cam.y, cam.z);
    gl.uniform2f(this.uWater.uSunlineDir, SUNLINE_DIR.x, SUNLINE_DIR.z); gl.uniform1f(this.uWater.uSunlinePos, world.sunlinePos);
    gl.uniform1f(this.uWater.uTime, t); gl.uniform1f(this.uWater.uAuroraSurge, world.auroraSurge); gl.uniform4fv(this.uWater['uBeacons[0]'], bA);
    gl.bindVertexArray(this.waterVao); gl.drawArrays(gl.TRIANGLES, 0, this.waterCount);

    // PASS 3: Volumetric Sunshafts, Beams, Route Ribbon, Chimney Smoke, Campfires & Glider Contrails
    this.buildDynamicFx(world, camR, camU);
    if (this.fx.length > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.useProgram(this.fxP);
      gl.uniformMatrix4fv(this.uFx.uViewProj, false, vp);
      gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.fx), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, this.fx.length / 9);
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
