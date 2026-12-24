// Custom WebGL2 GLSL ES 3.00 shaders for SUNLINE:
// Sunset-to-polar-aurora sky dome, razor-sharp golden/cobalt terminator terrain shader, and soft additive FX.

export const SKY_VERT = `#version 300 es
precision highp float;
out vec2 vNdc;
void main() {
  vec2 pos[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vNdc = pos[gl_VertexID];
  gl_Position = vec4(vNdc, 0.9999, 1.0);
}`;

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vNdc;
out vec4 outColor;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec2 uSunlineDir;
uniform float uTime;
uniform float uAuroraSurge;
uniform float uCamDayFactor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec4 farP = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(farP.xyz / farP.w - uCamPos);
  float up = clamp(dir.y, -0.25, 1.0);
  vec2 horiz = normalize(dir.xz + vec2(1e-5));
  vec2 sunHoriz = normalize(-uSunlineDir);
  float sunAz = dot(horiz, sunHoriz);
  float daySide = smoothstep(-0.22, 0.65, sunAz);

  vec3 nightSky = mix(vec3(0.008, 0.022, 0.095), vec3(0.036, 0.115, 0.30), pow(1.0 - clamp(up, 0.0, 1.0), 3.0));
  vec3 daySky = mix(vec3(0.10, 0.14, 0.35), vec3(0.92, 0.36, 0.15), smoothstep(0.58, 0.07, up));
  daySky = mix(daySky, vec3(1.45, 0.72, 0.20), pow(1.0 - clamp(up, 0.0, 1.0), 4.0));

  float warmMix = clamp(daySide * 0.88 + uCamDayFactor * 0.12 - uAuroraSurge * 0.45, 0.0, 1.0);
  vec3 sky = mix(nightSky, daySky, warmMix);

  vec3 sunDir3 = normalize(vec3(sunHoriz.x, 0.12, sunHoriz.y));
  float sDot = max(dot(dir, sunDir3), 0.0);
  sky += vec3(1.5, 0.82, 0.28) * (pow(sDot, 14.0) * 0.7 + pow(sDot, 100.0) * 1.2) * (0.35 + 0.65 * daySide);
  sky += vec3(2.0, 1.6, 1.0) * smoothstep(0.9965, 0.9992, sDot);

  if (up > 0.04) {
    float nightMask = (1.0 - warmMix * 0.90) * smoothstep(0.04, 0.25, up);
    vec2 suv = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 96.0;
    float rnd = hash21(floor(suv));
    if (rnd > 0.962) {
      float st = smoothstep(0.18, 0.02, length(fract(suv) - 0.5)) * (0.65 + 0.35 * sin(uTime * (2.0 + rnd * 6.0) + rnd * 40.0));
      sky += vec3(0.84, 0.93, 1.0) * st * nightMask * 1.4;
    }

    // Crisp saturated emerald-teal & royal-violet Polar Aurora curtains (never blown-out white)
    float auroraSide = smoothstep(-0.42, 0.50, -sunAz + 0.38 + uAuroraSurge * 0.95);
    float az = atan(dir.z, dir.x);
    float w1 = sin(az * 5.2 + uTime * 0.4 + sin(az * 2.1 - uTime * 0.2) * 1.4);
    float w2 = sin(az * 8.4 - uTime * 0.5 + noise2(vec2(az * 3.0, uTime * 0.14)) * 2.2);
    float ribA = exp(-pow((up - (0.24 + 0.075 * w1)) * 9.5, 2.0));
    float ribB = exp(-pow((up - (0.38 + 0.065 * w2)) * 10.5, 2.0));
    float rays = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(az * 42.0 + uTime * 0.9 + w1 * 3.0), 1.6);
    float strength = (0.30 + uAuroraSurge * 0.88) * auroraSide * smoothstep(0.05, 0.16, up);
    vec3 colEmerald = vec3(0.04, 0.92, 0.62);
    vec3 colViolet = vec3(0.46, 0.18, 1.02);
    sky += (ribA * colEmerald + ribB * colViolet * 0.85) * rays * strength;
  }

  if (dir.y < 0.0) {
    sky = mix(sky, mix(vec3(0.02, 0.07, 0.19), vec3(0.42, 0.22, 0.10), warmMix), smoothstep(0.0, -0.18, dir.y));
  }
  sky = pow(max(sky / (sky + vec3(0.88)), 0.0), vec3(1.0 / 2.2));
  outColor = vec4(sky, 1.0);
}`;

export const WORLD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in vec4 aMat;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat3 uNormalMat;
out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out vec4 vMat;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(uNormalMat * aNorm);
  vCol = aCol;
  vMat = aMat;
  gl_Position = uViewProj * wp;
}`;

export const WORLD_FRAG = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec3 vCol;
in vec4 vMat;
out vec4 outColor;
uniform vec3 uCamPos;
uniform vec2 uSunlineDir;
uniform float uSunlinePos;
uniform float uTime;
uniform float uAuroraSurge;
uniform vec3 uHeadPos;
uniform vec3 uHeadDir;
uniform float uHeadOn;
uniform vec4 uPlayerLight;
uniform vec4 uBeacons[5];
uniform vec4 uVents[6];

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);

  float termDist = dot(vWorldPos.xz, uSunlineDir) - uSunlinePos;
  float dayFactor = 1.0 - smoothstep(-16.0, 16.0, termDist);
  float twilightSeam = exp(-pow(termDist / 11.5, 2.0));

  float ripple = sin(vWorldPos.x * 0.34 + sin(vWorldPos.z * 0.16) * 2.2) * 0.5 + 0.5;
  float strata = sin(vWorldPos.y * 1.25 + vWorldPos.x * 0.04) * 0.5 + 0.5;
  float steep = 1.0 - smoothstep(0.55, 0.88, N.y);
  vec3 baseCol = vCol * mix(0.92 + ripple * 0.10, 0.80 + strata * 0.25, steep);

  float spHash = fract(sin(dot(floor(vWorldPos.xz * 2.8), vec2(127.1, 311.7))) * 43758.5453);
  float sparkle = step(0.974, spHash) * vMat.z * (0.45 + 0.55 * sin(uTime * 4.0 + spHash * 28.0));

  // Sunlit alpine golden-amber lighting with deep purple-indigo shadow troughs
  vec3 sunDir = normalize(vec3(-uSunlineDir.x, 0.27, -uSunlineDir.y));
  float ndlSun = max(dot(N, sunDir), 0.0);
  float specSun = pow(max(dot(N, normalize(sunDir + V)), 0.0), 30.0) * vMat.y;
  vec3 dayAmb = mix(vec3(0.22, 0.15, 0.34), vec3(0.62, 0.38, 0.22), N.y * 0.5 + 0.5);
  vec3 dayLit = baseCol * (dayAmb * 0.58 + vec3(1.95, 0.98, 0.28) * (ndlSun * 1.08 + 0.12))
    + vec3(1.45, 0.92, 0.36) * (specSun * 0.72 + sparkle * 0.35);

  // Polar night deep cobalt lighting + emerald aurora zenith rim
  vec3 moonDir = normalize(vec3(uSunlineDir.x * 0.55, 0.66, uSunlineDir.y * 0.55));
  float ndlMoon = max(dot(N, moonDir), 0.0);
  float specMoon = pow(max(dot(N, normalize(moonDir + V)), 0.0), 26.0) * vMat.y;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 nightAmb = mix(vec3(0.020, 0.055, 0.18), vec3(0.075, 0.19, 0.46), N.y * 0.5 + 0.5);
  vec3 auroraFill = mix(vec3(0.04, 0.26, 0.45), vec3(0.06, 0.62, 0.48), uAuroraSurge) * (0.24 + 0.58 * uAuroraSurge);
  vec3 nightLit = baseCol * (nightAmb + vec3(0.24, 0.50, 1.05) * ndlMoon + auroraFill * max(N.y, 0.0) * 0.42)
    + vec3(0.32, 0.76, 1.08) * (specMoon * 0.46 + fresnel * 0.28 + sparkle * 0.18);

  vec3 lit = mix(nightLit, dayLit, dayFactor);

  // Blazing fiery vermilion-gold Sunset Seam right along the sweeping Terminator edge
  float seamSlope = 0.52 + 0.48 * max(dot(N, sunDir), 0.0);
  lit += baseCol * vec3(1.90, 0.52, 0.08) * twilightSeam * seamSlope * 0.92 + vec3(1.45, 0.55, 0.12) * twilightSeam * fresnel * 0.38;

  // Dynamic Crawler Dual Warm Searchlight Spotlight
  if (uHeadOn > 0.5) {
    vec3 toF = vWorldPos - uHeadPos;
    float d = length(toF);
    if (d < 115.0 && d > 0.3) {
      vec3 dirF = toF / d;
      float spot = smoothstep(0.66, 0.95, dot(dirF, normalize(uHeadDir)));
      float att = 1.0 / (1.0 + d * 0.02 + d * d * 0.00055);
      lit += baseCol * vec3(2.1, 1.32, 0.46) * spot * att * max(dot(N, -dirF), 0.18) * 1.4;
    }
  }

  // Dynamic Explorer Warm Suit Lantern
  if (uPlayerLight.w > 0.01) {
    vec3 dP = uPlayerLight.xyz - vWorldPos;
    float distP = length(dP);
    if (distP < 28.0) {
      float attP = uPlayerLight.w / (1.0 + distP * 0.09 + distP * distP * 0.014);
      lit += baseCol * vec3(1.9, 1.15, 0.38) * attP * max(dot(N, dP / max(distP, 0.01)), 0.25);
    }
  }

  // Dynamic 5 Solar Beacons Warm Golden Lights
  for (int i = 0; i < 5; i++) {
    float bi = uBeacons[i].w;
    if (bi > 0.01) {
      vec3 dB = uBeacons[i].xyz - vWorldPos;
      float distB = length(dB);
      if (distB < 150.0) {
        float attB = bi / (1.0 + distB * 0.022 + distB * distB * 0.0006);
        lit += baseCol * vec3(2.05, 1.24, 0.38) * attB * max(dot(N, dB / max(distB, 0.01)), 0.25);
      }
    }
  }

  // Dynamic 6 Geothermal Vents Teal Glow
  for (int i = 0; i < 6; i++) {
    float vi = uVents[i].w;
    if (vi > 0.01) {
      vec3 dV = uVents[i].xyz - vWorldPos;
      float distV = length(dV);
      if (distV < 42.0) {
        float attV = vi / (1.0 + distV * 0.06 + distV * distV * 0.0045);
        lit += baseCol * vec3(0.24, 1.42, 1.22) * attV * 0.68;
      }
    }
  }

  lit *= vMat.w;
  lit += vCol * vMat.x * 1.85;

  float camDist = length(vWorldPos - uCamPos);
  float fogAmt = 1.0 - exp(-pow(camDist / 740.0, 1.8));
  vec2 lookH = normalize((vWorldPos.xz - uCamPos.xz) + vec2(1e-5));
  float lookSun = smoothstep(-0.30, 0.65, dot(lookH, normalize(-uSunlineDir)));
  vec3 fogNight = mix(vec3(0.032, 0.105, 0.28), vec3(0.045, 0.22, 0.34), uAuroraSurge * 0.55);
  vec3 fogCol = mix(fogNight, vec3(1.05, 0.52, 0.20), clamp(lookSun * 0.78 + dayFactor * 0.16 - uAuroraSurge * 0.34, 0.0, 1.0));
  lit = mix(lit, fogCol, clamp(fogAmt * 0.84, 0.0, 0.86));

  lit = pow(max(lit / (lit + vec3(0.88)), 0.0), vec3(1.0 / 2.2));
  outColor = vec4(lit, 1.0);
}`;

export const FX_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj;
out vec4 vCol;
out vec2 vUv;
void main() {
  vCol = aCol;
  vUv = aUv;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

export const FX_FRAG = `#version 300 es
precision highp float;
in vec4 vCol;
in vec2 vUv;
out vec4 outColor;
void main() {
  float radial = smoothstep(1.0, 0.10, length(vUv));
  float a = vCol.a * radial;
  if (a < 0.004) discard;
  outColor = vec4(vCol.rgb, a);
}`;
