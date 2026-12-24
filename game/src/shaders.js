// WebGL2 GLSL ES 3.00 shaders for SUNLINE v2:
// 1) Sunset-to-Aurora Sky Dome  2) 2048x2048 PCF Shadow Map (static + instanced)
// 3) Shadow-Mapped Multi-Biome Terminator World Shader (static + instanced)
// 4) Animated Fresnel Reflective Water (Polar Sea, Canyon River, Geothermal Springs)
// 5) Soft Radial Additive FX (Beams, Route Ribbon, Campfire Sparks, Glider Trails)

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

  vec3 nightSky = mix(vec3(0.008, 0.022, 0.095), vec3(0.036, 0.118, 0.31), pow(1.0 - clamp(up, 0.0, 1.0), 3.0));
  vec3 daySky = mix(vec3(0.09, 0.14, 0.36), vec3(0.92, 0.36, 0.15), smoothstep(0.58, 0.07, up));
  daySky = mix(daySky, vec3(1.48, 0.74, 0.20), pow(1.0 - clamp(up, 0.0, 1.0), 4.0));

  float warmMix = clamp(daySide * 0.88 + uCamDayFactor * 0.12 - uAuroraSurge * 0.45, 0.0, 1.0);
  vec3 sky = mix(nightSky, daySky, warmMix);

  vec3 sunDir3 = normalize(vec3(sunHoriz.x, 0.13, sunHoriz.y));
  float sDot = max(dot(dir, sunDir3), 0.0);
  sky += vec3(1.5, 0.84, 0.28) * (pow(sDot, 14.0) * 0.7 + pow(sDot, 100.0) * 1.2) * (0.35 + 0.65 * daySide);
  sky += vec3(2.0, 1.6, 1.0) * smoothstep(0.9965, 0.9992, sDot);

  if (up > 0.03) {
    vec2 cuv = dir.xz / (up + 0.18) * 1.15 + vec2(uTime * 0.006, -uTime * 0.003);
    float cloud = smoothstep(0.50, 0.84, noise2(cuv * 2.2) * 0.65 + noise2(cuv * 5.0 + 4.1) * 0.35);
    cloud *= smoothstep(0.03, 0.22, up) * (1.0 - smoothstep(0.48, 0.90, up));
    sky = mix(sky, mix(vec3(0.08, 0.18, 0.36), vec3(1.25, 0.58, 0.22), warmMix), cloud * 0.34);

    float nightMask = (1.0 - warmMix * 0.90) * smoothstep(0.04, 0.25, up);
    vec2 suv = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 96.0;
    float rnd = hash21(floor(suv));
    if (rnd > 0.962) {
      float st = smoothstep(0.18, 0.02, length(fract(suv) - 0.5)) * (0.65 + 0.35 * sin(uTime * (2.0 + rnd * 6.0) + rnd * 40.0));
      sky += vec3(0.84, 0.93, 1.0) * st * nightMask * 1.45;
    }

    float auroraSide = smoothstep(-0.42, 0.50, -sunAz + 0.38 + uAuroraSurge * 0.95);
    float az = atan(dir.z, dir.x);
    float w1 = sin(az * 5.2 + uTime * 0.4 + sin(az * 2.1 - uTime * 0.2) * 1.4);
    float w2 = sin(az * 8.4 - uTime * 0.5 + noise2(vec2(az * 3.0, uTime * 0.14)) * 2.2);
    float ribA = exp(-pow((up - (0.24 + 0.075 * w1)) * 9.5, 2.0));
    float ribB = exp(-pow((up - (0.38 + 0.065 * w2)) * 10.5, 2.0));
    float rays = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(az * 42.0 + uTime * 0.9 + w1 * 3.0), 1.6);
    float strength = (0.30 + uAuroraSurge * 0.92) * auroraSide * smoothstep(0.05, 0.16, up);
    sky += (ribA * vec3(0.04, 0.92, 0.62) + ribB * vec3(0.48, 0.18, 1.04) * 0.85) * rays * strength;
  }

  if (dir.y < 0.0) {
    sky = mix(sky, mix(vec3(0.02, 0.07, 0.19), vec3(0.42, 0.22, 0.10), warmMix), smoothstep(0.0, -0.18, dir.y));
  }
  sky = pow(max(sky / (sky + vec3(0.88)), 0.0), vec3(1.0 / 2.2));
  outColor = vec4(sky, 1.0);
}`;

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
void main() {
  gl_Position = uLightViewProj * (uModel * vec4(aPos, 1.0));
}`;

export const SHADOW_INST_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec4 aInstPosScale; // xyz + scale
layout(location = 5) in vec4 aInstYawTint;  // yaw + rgb
uniform mat4 uLightViewProj;
void main() {
  float cy = cos(aInstYawTint.x), sy = sin(aInstYawTint.x);
  vec3 p = aPos * aInstPosScale.w;
  vec3 wp = vec3(p.x * cy - p.z * sy, p.y, p.x * sy + p.z * cy) + aInstPosScale.xyz;
  gl_Position = uLightViewProj * vec4(wp, 1.0);
}`;

export const SHADOW_FRAG = `#version 300 es
precision highp float;
void main() {}`;

export const WORLD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in vec4 aMat;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
uniform mat3 uNormalMat;
out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out vec4 vMat;
out vec4 vShadowPos;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(uNormalMat * aNorm);
  vCol = aCol;
  vMat = aMat;
  vShadowPos = uLightViewProj * wp;
  gl_Position = uViewProj * wp;
}`;

export const INST_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in vec4 aMat;
layout(location = 4) in vec4 aInstPosScale;
layout(location = 5) in vec4 aInstYawTint;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out vec4 vMat;
out vec4 vShadowPos;
void main() {
  float cy = cos(aInstYawTint.x), sy = sin(aInstYawTint.x);
  vec3 p = aPos * aInstPosScale.w;
  vec3 wp = vec3(p.x * cy - p.z * sy, p.y, p.x * sy + p.z * cy) + aInstPosScale.xyz;
  vWorldPos = wp;
  vNorm = normalize(vec3(aNorm.x * cy - aNorm.z * sy, aNorm.y, aNorm.x * sy + aNorm.z * cy));
  vCol = aCol * aInstYawTint.yzw;
  vMat = aMat;
  vShadowPos = uLightViewProj * vec4(wp, 1.0);
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

export const WORLD_FRAG = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec3 vCol;
in vec4 vMat;
in vec4 vShadowPos;
out vec4 outColor;

uniform sampler2D uShadowMap;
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
uniform vec4 uOutposts[4];
uniform vec4 uVents[6];

float sampleShadow(vec4 sp, float ndl) {
  vec3 proj = sp.xyz / sp.w * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.995) return 1.0;
  float bias = max(0.0014, 0.0042 * (1.0 - ndl));
  float texel = 1.0 / 2048.0;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = texture(uShadowMap, proj.xy + vec2(x, y) * texel).r;
      lit += (proj.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return lit / 9.0;
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);

  float termDist = dot(vWorldPos.xz, uSunlineDir) - uSunlinePos;
  float dayFactor = 1.0 - smoothstep(-16.0, 16.0, termDist);
  float twilightSeam = exp(-pow(termDist / 11.5, 2.0));

  // Procedural multi-scale micro-detail: wind ripples, grass dapple, and sharp cliff rock strata
  float ripple = sin(vWorldPos.x * 0.36 + sin(vWorldPos.z * 0.18) * 2.2) * 0.5 + 0.5;
  float grain = fract(sin(dot(floor(vWorldPos.xz * 1.4), vec2(12.9898, 78.233))) * 43758.5453);
  float strata = sin(vWorldPos.y * 1.45 + sin(vWorldPos.x * 0.07) * 2.0) * 0.5 + 0.5;
  float steep = 1.0 - smoothstep(0.56, 0.86, N.y);
  vec3 baseCol = vCol * mix(0.89 + ripple * 0.10 + grain * 0.06, 0.74 + strata * 0.30, steep);

  float spHash = fract(sin(dot(floor(vWorldPos.xz * 2.8), vec2(127.1, 311.7))) * 43758.5453);
  float sparkle = step(0.974, spHash) * vMat.z * (0.45 + 0.55 * sin(uTime * 4.0 + spHash * 28.0));

  vec3 sunDir = normalize(vec3(-uSunlineDir.x, 0.34, -uSunlineDir.y));
  float ndlSun = max(dot(N, sunDir), 0.0);
  float shadow = sampleShadow(vShadowPos, ndlSun);
  float dayShadow = mix(0.32, 1.0, shadow);

  float specSun = pow(max(dot(N, normalize(sunDir + V)), 0.0), 30.0) * vMat.y * shadow;
  vec3 dayAmb = mix(vec3(0.20, 0.15, 0.34), vec3(0.56, 0.38, 0.24), N.y * 0.5 + 0.5);
  vec3 dayLit = baseCol * (dayAmb * 0.62 + vec3(1.92, 1.02, 0.32) * (ndlSun * 1.15 * dayShadow + 0.08))
    + vec3(1.45, 0.92, 0.36) * (specSun * 0.72 + sparkle * 0.34 * shadow);

  vec3 moonDir = normalize(vec3(uSunlineDir.x * 0.55, 0.66, uSunlineDir.y * 0.55));
  float ndlMoon = max(dot(N, moonDir), 0.0);
  float nightShadow = mix(0.52, 1.0, shadow);
  float specMoon = pow(max(dot(N, normalize(moonDir + V)), 0.0), 26.0) * vMat.y;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 nightAmb = mix(vec3(0.022, 0.058, 0.185), vec3(0.08, 0.195, 0.46), N.y * 0.5 + 0.5);
  vec3 auroraFill = mix(vec3(0.04, 0.26, 0.45), vec3(0.06, 0.64, 0.50), uAuroraSurge) * (0.24 + 0.58 * uAuroraSurge);
  vec3 nightLit = baseCol * (nightAmb + vec3(0.26, 0.52, 1.06) * ndlMoon * nightShadow + auroraFill * max(N.y, 0.0) * 0.42)
    + vec3(0.32, 0.76, 1.08) * (specMoon * 0.46 + fresnel * 0.28 + sparkle * 0.18);

  vec3 lit = mix(nightLit, dayLit, dayFactor);

  float seamSlope = 0.50 + 0.50 * max(dot(N, sunDir), 0.0);
  lit += baseCol * vec3(1.90, 0.52, 0.08) * twilightSeam * seamSlope * dayShadow * 0.92 + vec3(1.45, 0.55, 0.12) * twilightSeam * fresnel * 0.36;

  // Dynamic Brass Crawler Dual Warm Searchlights
  if (uHeadOn > 0.5) {
    vec3 toF = vWorldPos - uHeadPos;
    float d = length(toF);
    if (d < 115.0 && d > 0.3) {
      vec3 dirF = toF / d;
      float spot = smoothstep(0.66, 0.95, dot(dirF, normalize(uHeadDir)));
      float att = 1.0 / (1.0 + d * 0.02 + d * d * 0.00055);
      lit += baseCol * vec3(2.15, 1.34, 0.46) * spot * att * max(dot(N, -dirF), 0.18) * 1.45;
    }
  }

  // Dynamic Explorer Warm Headlamp
  if (uPlayerLight.w > 0.01) {
    vec3 dP = uPlayerLight.xyz - vWorldPos;
    float distP = length(dP);
    if (distP < 28.0) {
      float attP = uPlayerLight.w / (1.0 + distP * 0.09 + distP * distP * 0.014);
      lit += baseCol * vec3(1.9, 1.15, 0.38) * attP * max(dot(N, dP / max(distP, 0.01)), 0.25);
    }
  }

  // Dynamic 5 Solar Beacons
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

  // Dynamic 4 Frontier Outpost Warm Campfire & Cabin Hearth Glow
  for (int i = 0; i < 4; i++) {
    vec3 dO = uOutposts[i].xyz - vWorldPos;
    float distO = length(dO);
    if (distO < 44.0) {
      float flick = 0.90 + 0.10 * sin(uTime * 7.0 + float(i) * 3.1);
      float attO = (uOutposts[i].w * flick) / (1.0 + distO * 0.055 + distO * distO * 0.0045);
      lit += baseCol * vec3(2.1, 1.05, 0.32) * attO;
    }
  }

  // Dynamic 6 Geothermal Vents Teal Glow
  for (int i = 0; i < 6; i++) {
    vec3 dV = uVents[i].xyz - vWorldPos;
    float distV = length(dV);
    if (distV < 40.0) {
      float attV = uVents[i].w / (1.0 + distV * 0.06 + distV * distV * 0.0045);
      lit += baseCol * vec3(0.24, 1.42, 1.22) * attV * 0.65;
    }
  }

  lit *= vMat.w;
  lit += vCol * vMat.x * 1.9;

  float camDist = length(vWorldPos - uCamPos);
  float fogAmt = 1.0 - exp(-pow(camDist / 740.0, 1.8));
  vec2 lookH = normalize((vWorldPos.xz - uCamPos.xz) + vec2(1e-5));
  float lookSun = smoothstep(-0.30, 0.65, dot(lookH, normalize(-uSunlineDir)));
  vec3 fogNight = mix(vec3(0.030, 0.102, 0.28), vec3(0.045, 0.22, 0.35), uAuroraSurge * 0.55);
  vec3 fogCol = mix(fogNight, vec3(1.05, 0.52, 0.20), clamp(lookSun * 0.78 + dayFactor * 0.16 - uAuroraSurge * 0.34, 0.0, 1.0));
  lit = mix(lit, fogCol, clamp(fogAmt * 0.84, 0.0, 0.86));

  lit = pow(max(lit / (lit + vec3(0.88)), 0.0), vec3(1.0 / 2.2));
  outColor = vec4(lit, 1.0);
}`;

export const WATER_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aKind; // 0=polar sea, 1=emerald canyon river, 2=geothermal pool
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorldPos;
out float vKind;
void main() {
  vec3 p = aPos;
  p.y += sin(p.x * 0.14 + uTime * 1.4) * cos(p.z * 0.12 - uTime * 1.1) * (aKind < 0.5 ? 0.14 : 0.05);
  vWorldPos = p;
  vKind = aKind;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

export const WATER_FRAG = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in float vKind;
out vec4 outColor;
uniform vec3 uCamPos;
uniform vec2 uSunlineDir;
uniform float uSunlinePos;
uniform float uTime;
uniform float uAuroraSurge;
uniform vec4 uBeacons[5];

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  float camDist = length(vWorldPos - uCamPos);
  float waveFade = 1.0 / (1.0 + camDist * 0.012);
  // Distance-damped animated water surface normal (prevents grazing moire on distant sea)
  float w1 = cos(vWorldPos.x * 0.22 + vWorldPos.z * 0.14 + uTime * 1.5);
  float w2 = sin(vWorldPos.x * 0.16 - vWorldPos.z * 0.26 - uTime * 1.1);
  float w3 = sin(vWorldPos.x * 0.52 + vWorldPos.z * 0.44 + uTime * 2.1) * waveFade;
  vec3 N = normalize(vec3((w1 * 0.055 + w3 * 0.024) * waveFade, 1.0, (w2 * 0.055 - w3 * 0.024) * waveFade));

  float termDist = dot(vWorldPos.xz, uSunlineDir) - uSunlinePos;
  float dayFactor = 1.0 - smoothstep(-20.0, 20.0, termDist);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);

  // Base deep water color by kind: polar sea, emerald river, or glowing geothermal caldera
  vec3 deepCol = vKind > 1.5
    ? vec3(0.08, 0.72, 0.68)
    : vKind > 0.5
      ? mix(vec3(0.04, 0.26, 0.36), vec3(0.10, 0.42, 0.46), dayFactor)
      : mix(vec3(0.015, 0.065, 0.19), vec3(0.09, 0.24, 0.38), dayFactor);

  // Smooth Fresnel sky + aurora reflection across polar water
  vec3 R = reflect(-V, N);
  float waveFlow = sin(vWorldPos.x * 0.018 + sin(vWorldPos.z * 0.016) * 1.8 + uTime * 0.45);
  float auroraBand = 0.5 + 0.5 * waveFlow;
  vec3 auroraRef = mix(vec3(0.03, 0.58, 0.50), vec3(0.28, 0.22, 0.72), auroraBand) * (0.22 + 0.52 * uAuroraSurge);
  vec3 skyRef = mix(vec3(0.035, 0.125, 0.32) + auroraRef, vec3(1.15, 0.62, 0.26), dayFactor * 0.82);

  vec3 col = mix(deepCol, skyRef, clamp(0.18 + fresnel * 0.74, 0.0, 0.90));

  // Sun specular glitter track on sunlit water
  vec3 sunDir = normalize(vec3(-uSunlineDir.x, 0.24, -uSunlineDir.y));
  float sunSpec = pow(max(dot(R, sunDir), 0.0), 64.0) * dayFactor;
  col += vec3(1.6, 0.98, 0.42) * sunSpec * 1.4;

  // Molten golden reflection shimmer from lit Solar Beacons (especially Coastal Lighthouse on the sea!)
  for (int i = 0; i < 5; i++) {
    if (uBeacons[i].w > 1.0) {
      vec3 toB = normalize(uBeacons[i].xyz + vec3(0.0, 38.0, 0.0) - vWorldPos);
      float bSpec = pow(max(dot(R, toB), 0.0), 28.0);
      float bDist = length(uBeacons[i].xz - vWorldPos.xz);
      float att = 1.0 / (1.0 + bDist * 0.008);
      col += vec3(1.65, 1.08, 0.36) * bSpec * att * uBeacons[i].w * 0.45;
    }
  }

  if (vKind > 1.5) col += vec3(0.16, 0.85, 0.78) * 0.45;

  float fogAmt = 1.0 - exp(-pow(camDist / 740.0, 1.8));
  vec3 fogNight = mix(vec3(0.030, 0.102, 0.28), vec3(0.045, 0.22, 0.35), uAuroraSurge * 0.55);
  col = mix(col, mix(fogNight, vec3(1.05, 0.52, 0.20), dayFactor * 0.75), clamp(fogAmt * 0.84, 0.0, 0.86));

  col = pow(max(col / (col + vec3(0.88)), 0.0), vec3(1.0 / 2.2));
  outColor = vec4(col, 0.90);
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
