// Offline procedural PBR texture & tangent-space normal map generator (256x256 seamless snow, basalt rock, ashlar masonry, timber).
function h2(ix, iy, s) { let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041); n = Math.imul((n ^ (n >>> 13)) >>> 0, 1274126177) >>> 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
function tN(u, v, p, s) {
  const x = u * p, y = v * p, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const p0 = ((x0 % p) + p) % p, p1 = (p0 + 1) % p, q0 = ((y0 % p) + p) % p, q1 = (q0 + 1) % p;
  const a = h2(p0, q0, s), b = h2(p1, q0, s), c = h2(p0, q1, s), d = h2(p1, q1, s);
  return a + (b - a) * sx + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}
function fbm(u, v, bp, oct, s) { let sm = 0, a = 0.5, nm = 0, p = bp; for (let i = 0; i < oct; i++) { sm += tN(u, v, p, s + i * 31) * a; nm += a; a *= 0.5; p *= 2; } return sm / nm; }
function upTex(gl, sz, d) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sz, sz, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); return t;
}
function bake(gl, sz, fn, bump) {
  const hm = new Float32Array(sz * sz), al = new Uint8Array(sz * sz * 4), nr = new Uint8Array(sz * sz * 4), cl = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) { const r = fn(x / sz, y / sz), i = y * sz + x, o = i * 4; hm[i] = r.h; al[o] = cl(r.r); al[o + 1] = cl(r.g); al[o + 2] = cl(r.b); al[o + 3] = cl(r.ro); }
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const dx = (hm[y * sz + (x + 1) % sz] - hm[y * sz + (x - 1 + sz) % sz]) * bump, dy = (hm[((y + 1) % sz) * sz + x] - hm[((y - 1 + sz) % sz) * sz + x]) * bump, iv = 1 / Math.hypot(-dx, -dy, 1), o = (y * sz + x) * 4;
    nr[o] = cl(-dx * iv * 0.5 + 0.5); nr[o + 1] = cl(-dy * iv * 0.5 + 0.5); nr[o + 2] = cl(iv * 0.5 + 0.5); nr[o + 3] = cl(Math.max(0.45, Math.min(1, 0.72 + hm[y * sz + x] * 0.34)));
  }
  return { albedo: upTex(gl, sz, al), normal: upTex(gl, sz, nr) };
}
export function createProceduralPbrTextures(gl) {
  const S = 256;
  return {
    snow: bake(gl, S, (u, v) => { const w = Math.sin((u * 3 + Math.sin(v * 6.283) * 0.22) * 6.283) * 0.5 + 0.5, f = fbm(u, v, 8, 4, 11), fn = tN(u, v, 64, 73), h = w * 0.42 + f * 0.43 + fn * 0.15, t = 0.88 + h * 0.14; return { r: t * 0.96, g: t * 0.98, b: t * 1.02, ro: 0.32 + (1 - fn) * 0.28, h }; }, 4.2),
    rock: bake(gl, S, (u, v) => { const sr = Math.sin((v * 5 + fbm(u, v, 4, 3, 29) * 0.65) * 6.283) * 0.5 + 0.5, cr = 1 - Math.abs(fbm(u, v, 8, 4, 41) * 2 - 1), h = sr * 0.42 + cr * cr * 0.44 + tN(u, v, 48, 83) * 0.14, c = 0.58 + h * 0.52; return { r: c * 0.95, g: c * 0.97, b: c * 1.03, ro: 0.62 + (1 - h) * 0.32, h }; }, 8.5),
    masonry: bake(gl, S, (u, v) => { const ry = v * 6, rw = Math.floor(ry), fy = ry - rw, rx = u * 4 + (rw % 2) * 0.5, fx = rx - Math.floor(rx), mt = Math.min(1, Math.min(fx, 1 - fx) / 0.055) * Math.min(1, Math.min(fy, 1 - fy) / 0.075), rn = fbm(u, v, 12, 3, 131), h = mt * (0.68 + rn * 0.32), c = (0.55 + mt * 0.45) * (0.84 + h2(Math.floor(rx) % 4, rw, 107) * 0.26) * (0.86 + rn * 0.22); return { r: c * 1.01, g: c * 0.99, b: c * 0.95, ro: 0.54 + (1 - mt) * 0.38, h }; }, 9.5),
    timber: bake(gl, S, (u, v) => { const py = v * 8, rw = Math.floor(py), fy = py - rw, sm = Math.min(1, Math.min(fy, 1 - fy) / 0.07), fb = fbm(u, v * 4, 8, 3, 211 + rw * 7), h = sm * (0.62 + fb * 0.38), c = (0.52 + sm * 0.48) * (0.80 + h2(rw, 3, 241) * 0.32) * (0.82 + fb * 0.28); return { r: c * 1.08, g: c * 0.95, b: c * 0.80, ro: 0.58 + (1 - fb) * 0.30, h }; }, 7.5),
  };
}
