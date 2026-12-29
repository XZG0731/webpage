export type GalleryShaderTheme = 'nature' | 'technology' | 'journey' | 'history' | 'courage'

export interface GalleryWebGLRenderer {
  resize: (width: number, height: number) => void
  render: (
    time: number,
    energy: number,
    pointerX: number,
    pointerY: number,
    warp: number,
  ) => void
  setTheme: (theme: GalleryShaderTheme) => void
  dispose: () => void
}

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const COMMON_GLSL = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uEnergy;
uniform float uWarp;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02 + vec2(13.1, 7.7);
    amp *= 0.5;
  }
  return v;
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float starLayer(vec2 uv, float scale, float density, float t) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  float n = hash21(id);
  if (n < density) return 0.0;
  vec2 offs = vec2(hash21(id + 11.3), hash21(id + 27.9)) - 0.5;
  float d = length(gv - offs * 0.65);
  float tw = 0.55 + 0.45 * sin(t * (1.8 + fract(n * 31.7) * 3.5) + n * 62.8);
  float core = smoothstep(0.08, 0.0, d) * tw;
  float halo = 0.0022 / (d * d + 0.0018) * tw * 0.35;
  return core + halo;
}
`

// ----------------------------------------------------------------------------
// 1. NATURE — Volumetric Arctic Aurora Borealis + Milky Way + Glacial Mirror Lake
// ----------------------------------------------------------------------------
const SHADER_NATURE = `${COMMON_GLSL}
vec3 renderSky(vec2 uv, vec2 p, float t, vec2 m) {
  // Deep arctic night gradient
  vec3 sky = mix(vec3(0.015, 0.075, 0.105), vec3(0.005, 0.016, 0.042), clamp(uv.y * 1.15, 0.0, 1.0));

  // Subtle Milky Way diagonal nebula band
  vec2 mwUv = mat2(0.84, -0.54, 0.54, 0.84) * (p - vec2(0.1, 0.25));
  float mwBand = exp(-mwUv.y * mwUv.y * 5.5);
  float mwCloud = fbm(mwUv * 3.2 + vec2(0.0, t * 0.01));
  sky += vec3(0.06, 0.14, 0.22) * mwBand * mwCloud * (0.65 + uEnergy * 0.35);

  // Crisp multi-scale twinkling stars
  float s1 = starLayer(p + m * 0.02, 22.0, 0.91, t);
  float s2 = starLayer(p + m * 0.035 + 4.3, 44.0, 0.94, t);
  sky += vec3(0.76, 0.96, 1.0) * s1 * 0.72 + vec3(0.85, 0.92, 1.0) * s2 * 0.45;

  // Volumetric multi-ribbon Northern Lights (ray-stepped curtain projection)
  vec3 aurora = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float depth = 1.0 + fi * 0.36;
    float yOff = 0.14 + fi * 0.045;
    vec2 aUv = vec2(p.x * (1.15 + fi * 0.18) + m.x * 0.12, p.y - yOff);
    float wave = sin(aUv.x * 2.1 + t * (0.28 + fi * 0.04) + fi * 1.4) * 0.12
               + cos(aUv.x * 3.7 - t * 0.21 + fi) * 0.06;
    float ribbonY = aUv.y - wave;
    // Sharp bottom edge, softly fading upward vertical curtains
    float curtain = smoothstep(-0.04, 0.03, ribbonY) * exp(-max(ribbonY, 0.0) * (3.6 - uEnergy * 0.9));
    float rays = fbm(vec2(aUv.x * 4.5 + t * 0.15, aUv.y * 1.4 - t * 0.08 + fi * 3.1));
    rays = pow(clamp(rays, 0.0, 1.0), 1.45);
    float shimmer = 0.72 + 0.28 * sin(aUv.x * 9.0 + t * 1.4 + fi * 2.0);

    // Realistic aurora altitude spectrum: emerald green base -> cyan mid -> violet/magenta top
    vec3 col = mix(vec3(0.08, 0.95, 0.58), vec3(0.12, 0.78, 0.96), smoothstep(0.02, 0.16, ribbonY));
    col = mix(col, vec3(0.64, 0.26, 0.98), smoothstep(0.14, 0.36, ribbonY));
    aurora += col * curtain * rays * shimmer * (0.52 / depth);
  }
  sky += aurora * (0.95 + uEnergy * 0.55);

  // Luminous full moon with atmospheric halo
  vec2 moonPos = vec2(0.22, 0.42) + m * 0.03;
  float md = length(p - moonPos);
  sky += vec3(0.55, 0.92, 0.88) * exp(-md * 5.2) * 0.26;
  sky += vec3(0.95, 1.0, 0.98) * smoothstep(0.056, 0.046, md) * 1.25;

  return sky;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  float horizon = 0.28;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - horizon);

  vec3 col;
  if (uv.y >= horizon) {
    col = renderSky(uv, p, uTime, m);

    // Layered misty alpine mountain ranges
    float m1 = 0.16 + 0.08 * fbm(vec2(p.x * 2.1 + 1.4, 0.5)) + 0.04 * sin(p.x * 2.8 + 0.7);
    float m2 = 0.095 + 0.065 * fbm(vec2(p.x * 3.4 + 5.2, 1.2)) + 0.025 * cos(p.x * 4.5);
    float m3 = 0.042 + 0.032 * fbm(vec2(p.x * 7.5 + 9.1, 2.0));

    float hY = uv.y - horizon;
    if (hY < m1) {
      vec3 ridge1 = mix(vec3(0.02, 0.09, 0.12), vec3(0.06, 0.22, 0.24), smoothstep(m1 - 0.05, m1, hY));
      col = mix(col, ridge1, smoothstep(m1 + 0.004, m1 - 0.004, hY));
    }
    if (hY < m2) {
      vec3 ridge2 = mix(vec3(0.012, 0.055, 0.075), vec3(0.04, 0.15, 0.17), smoothstep(m2 - 0.035, m2, hY));
      col = mix(col, ridge2, smoothstep(m2 + 0.003, m2 - 0.003, hY));
    }
    if (hY < m3) {
      col = mix(col, vec3(0.006, 0.024, 0.032), smoothstep(m3 + 0.003, m3 - 0.003, hY));
    }

    // Soft glowing shoreline mist
    float mist = exp(-hY * 14.0) * (0.4 + 0.6 * fbm(vec2(p.x * 2.4 + uTime * 0.08, hY * 6.0)));
    col += vec3(0.08, 0.36, 0.34) * mist * (0.35 + uEnergy * 0.25);
  } else {
    // Mirror glacial lake with realistic per-pixel wave distortion + mouse ripple
    float depth = (horizon - uv.y) / horizon;
    vec2 wCoord = vec2(p.x * 8.0, depth * 22.0 - uTime * 1.15);
    float w1 = fbm(wCoord);
    float w2 = fbm(wCoord * 1.9 + vec2(uTime * 0.4, -uTime * 0.8));
    float rippleX = (w1 - 0.5) * (0.04 + depth * 0.09);
    float rippleY = (w2 - 0.5) * (0.025 + depth * 0.055);

    // Interactive cursor ring ripple on the lake
    vec2 mPos = vec2((uMouse.x * 0.5) * aspect, (uMouse.y * 0.5 + 0.5) - horizon);
    float md = length(p - mPos);
    float mWave = sin(md * 42.0 - uTime * 7.5) * exp(-md * 7.0) * uEnergy * 0.028;

    vec2 reflP = vec2(p.x + rippleX + mWave, abs(p.y) * 1.18 + rippleY + abs(mWave));
    vec2 reflUv = vec2(uv.x, horizon + abs(p.y));
    vec3 refl = renderSky(reflUv, reflP, uTime, m);

    // Water Fresnel tint + shimmering specular crests
    col = refl * mix(0.68, 0.36, depth) + vec3(0.01, 0.05, 0.07) * depth;
    float glint = pow(clamp(w1 * w2 * 2.4, 0.0, 1.0), 4.0) * (1.0 - depth * 0.5);
    col += vec3(0.45, 0.98, 0.85) * glint * (0.55 + uEnergy * 0.45);
    col += vec3(0.32, 0.95, 0.82) * abs(mWave) * 14.0;
  }

  // Subtle interactive pointer light & cinematic vignette
  float vig = 1.0 - dot((uv - 0.5) * vec2(0.85, 0.95), (uv - 0.5) * vec2(0.85, 0.95)) * 0.65;
  col = acesToneMap(col * vig * 1.12);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 2. TECHNOLOGY — Volumetric Cyber Metropolis + Plasma Singularity + Neon Grid Bay
// ----------------------------------------------------------------------------
const SHADER_TECHNOLOGY = `${COMMON_GLSL}
void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  float horizon = 0.29;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - horizon);

  vec3 col = mix(vec3(0.02, 0.08, 0.22), vec3(0.008, 0.014, 0.05), clamp(uv.y * 1.25, 0.0, 1.0));

  // Volumetric cyber-nebula plasma clouds behind skyline
  vec2 cUv = p * 2.4 + vec2(uTime * 0.04, 0.0) + m * 0.15;
  float q = fbm(cUv);
  float r = fbm(cUv + vec2(q * 1.8, -uTime * 0.06));
  vec3 plasma = mix(vec3(0.03, 0.42, 0.88), vec3(0.68, 0.16, 0.92), clamp(r * 1.35, 0.0, 1.0));
  col += plasma * r * exp(-abs(p.y - 0.12) * 3.0) * (0.48 + uEnergy * 0.35);

  // Horizon atmospheric glow dome
  float hGlow = exp(-abs(p.y) * 5.2) * exp(-p.x * p.x * 1.1);
  col += vec3(0.12, 0.72, 1.0) * hGlow * (0.75 + uEnergy * 0.45);

  // Crisp upper sky stars
  if (uv.y > horizon) {
    col += vec3(0.75, 0.92, 1.0) * starLayer(p + m * 0.02, 26.0, 0.93, uTime) * 0.55;

    // Sweeping volumetric cyber searchlights
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float bx = (fi - 1.0) * 0.34;
      vec2 bp = p - vec2(bx, 0.0);
      float ang = sin(uTime * (0.35 + fi * 0.08) + fi * 2.1) * 0.42;
      float beamDist = abs(bp.x * cos(ang) - bp.y * sin(ang));
      float beam = exp(-beamDist * (14.0 - bp.y * 8.0)) * smoothstep(0.0, 0.08, bp.y);
      vec3 bCol = i == 1 ? vec3(0.85, 0.28, 1.0) : vec3(0.18, 0.88, 1.0);
      col += bCol * beam * (0.14 + uEnergy * 0.12);
    }

    // Procedural architectural skyline with twinkling illuminated glass windows
    float skyY = uv.y - horizon;
    for (int layer = 0; layer < 2; layer++) {
      float fl = float(layer);
      float scale = layer == 0 ? 11.0 : 7.5;
      float xShift = p.x * scale + m.x * (0.15 + fl * 0.25) + fl * 3.7;
      float bId = floor(xShift);
      float bLocalX = fract(xShift);
      float bRand = hash21(vec2(bId, fl + 1.0));
      float centerBoost = exp(-pow(p.x * 1.8, 2.0)) * 0.24;
      float bHeight = (0.07 + bRand * 0.21 + centerBoost * (0.5 + bRand * 0.7)) * (layer == 0 ? 1.12 : 0.78);

      if (skyY < bHeight && bLocalX > 0.08 && bLocalX < 0.92) {
        vec3 towerBase = layer == 0 ? vec3(0.018, 0.048, 0.115) : vec3(0.008, 0.022, 0.056);
        // Glass rim highlight
        float rim = smoothstep(0.16, 0.08, bLocalX) + smoothstep(bHeight - 0.006, bHeight, skyY);
        vec3 towerCol = towerBase + vec3(0.18, 0.78, 1.0) * rim * (layer == 0 ? 0.28 : 0.42);

        // Glowing window grid
        vec2 winUv = vec2(bLocalX * 8.0, skyY * 110.0);
        vec2 winId = floor(winUv);
        vec2 winF = fract(winUv);
        float winMask = step(0.25, winF.x) * step(winF.x, 0.8) * step(0.32, winF.y) * step(winF.y, 0.76);
        float winLit = step(0.56, hash21(winId + vec2(bId * 13.0, fl * 7.0)));
        float winFlicker = 0.75 + 0.25 * sin(uTime * 2.2 + hash21(winId) * 40.0);
        vec3 winCol = hash21(winId + 9.0) > 0.82
          ? vec3(1.0, 0.78, 0.45)
          : (hash21(winId + 3.0) > 0.72 ? vec3(0.92, 0.35, 1.0) : vec3(0.32, 0.92, 1.0));
        towerCol += winCol * winMask * winLit * winFlicker * (layer == 0 ? 0.42 : 0.65);

        col = towerCol;
      }
    }
  } else {
    // Futuristic perspective glowing neon cyber-grid bay + water reflections
    float depth = max(0.008, (horizon - uv.y) / horizon);
    float perspZ = 0.35 / depth;
    float perspX = p.x * perspZ;
    float gridZ = perspZ + uTime * (1.2 + uEnergy * 0.9);

    float lineX = abs(fract(perspX * 0.9) - 0.5);
    float lineZ = abs(fract(gridZ * 0.55) - 0.5);
    float grid = smoothstep(0.045, 0.0, min(lineX, lineZ)) * smoothstep(0.0, 0.14, depth);

    // Shimmering neon water caustics
    float wNoise = fbm(vec2(p.x * 10.0, depth * 18.0 - uTime * 1.4));
    vec3 waterBase = mix(vec3(0.03, 0.12, 0.28), vec3(0.008, 0.018, 0.055), depth);
    vec3 neonGridCol = mix(vec3(0.12, 0.88, 1.0), vec3(0.88, 0.25, 1.0), 0.5 + 0.5 * sin(p.x * 3.0 + uTime));

    col = waterBase + neonGridCol * grid * (0.48 + uEnergy * 0.42) * (1.0 - depth * 0.45);
    col += vec3(0.18, 0.78, 1.0) * pow(wNoise, 3.0) * exp(-p.x * p.x * 2.5) * 0.72;
  }

  // Interactive cursor energy pulse
  vec2 mPos = vec2((uMouse.x * 0.5) * aspect, (uMouse.y * 0.5 + 0.5) - horizon);
  float mDist = length(p - mPos);
  col += vec3(0.24, 0.88, 1.0) * exp(-mDist * 6.5) * uEnergy * 0.22;

  float vig = 1.0 - dot((uv - 0.5) * vec2(0.8, 0.9), (uv - 0.5) * vec2(0.8, 0.9)) * 0.65;
  col = acesToneMap(col * vig * 1.15);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 3. JOURNEY — Makoto Shinkai Volumetric Sunset Sky + Silver-Lined Clouds + Sparkling Sea
// ----------------------------------------------------------------------------
const SHADER_JOURNEY = `${COMMON_GLSL}
vec3 renderSunsetSky(vec2 uv, vec2 p, float t, vec2 m) {
  vec2 sunPos = vec2(0.02, 0.08) + m * 0.04;
  float sunDist = length(p - sunPos);

  // Rich Rayleigh/Mie twilight gradient (deep violet-indigo zenith -> rose -> apricot -> golden horizon)
  float y = clamp((uv.y - 0.29) / 0.71, 0.0, 1.0);
  vec3 zenith = vec3(0.035, 0.045, 0.16);
  vec3 midSky = vec3(0.34, 0.14, 0.34);
  vec3 lowSky = vec3(0.92, 0.42, 0.26);
  vec3 horizonGlow = vec3(1.0, 0.78, 0.42);

  vec3 sky = mix(horizonGlow, lowSky, smoothstep(0.0, 0.24, y));
  sky = mix(sky, midSky, smoothstep(0.18, 0.58, y));
  sky = mix(sky, zenith, smoothstep(0.52, 1.0, y));

  // Soft warm solar scatter + crisp golden sun disc (no blinding white flash during warp)
  sky += vec3(1.0, 0.62, 0.28) * exp(-sunDist * 2.6) * 0.58;
  sky += vec3(1.0, 0.88, 0.58) * smoothstep(0.072, 0.052, sunDist) * 1.35;

  // Delicate twilight stars near the upper indigo sky
  float starMask = smoothstep(0.42, 0.85, y);
  sky += vec3(1.0, 0.94, 0.85) * starLayer(p + m * 0.02, 24.0, 0.92, t) * starMask * 0.72;

  // Multi-layered volumetric FBM sunset clouds with golden silver-lining
  vec2 clUv = vec2(p.x * 1.65 - t * (0.035 + uWarp * 0.28), p.y * 3.1 - uWarp * 0.12);
  float c1 = fbm(clUv);
  float c2 = fbm(clUv * 1.85 + vec2(3.2, -t * 0.025));
  float cloud = smoothstep(0.42, 0.78, c1 * 0.68 + c2 * 0.42);
  float cloudMask = smoothstep(0.02, 0.2, y) * smoothstep(0.95, 0.35, y);
  // Sunlit underside vs twilight shadowed top
  float rimLight = exp(-sunDist * 2.4) * smoothstep(0.35, 0.75, c2);
  vec3 cloudShadow = vec3(0.18, 0.09, 0.22);
  vec3 cloudLit = vec3(1.0, 0.64, 0.38);
  vec3 cloudRim = vec3(1.0, 0.9, 0.62);
  vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.35 + (1.0 - y) * 0.65, 0.0, 1.0));
  cloudCol = mix(cloudCol, cloudRim, rimLight * 0.85);
  sky = mix(sky, cloudCol, cloud * cloudMask * 0.78);

  return sky;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  float horizon = 0.29;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - horizon);

  // Subtle radial zoom distortion during forward warp transition
  float warpCurve = uWarp * uWarp;
  vec2 warpP = p * (1.0 - warpCurve * 0.16);

  vec3 col;
  if (uv.y >= horizon) {
    col = renderSunsetSky(uv, warpP, uTime, m);
  } else {
    // Glittering perspective ocean waves rushing toward viewer
    float depth = max(0.006, (horizon - uv.y) / horizon);
    float z = 0.28 / depth;
    vec2 seaUv = vec2(p.x * z * 1.6, z * 1.4 - uTime * (1.1 + warpCurve * 9.0));
    float w1 = fbm(seaUv);
    float w2 = fbm(seaUv * 2.3 + vec2(uTime * 0.45, -uTime * 0.9));
    float waveN = (w1 - 0.5) * 0.14 + (w2 - 0.5) * 0.08;

    vec2 reflP = vec2(warpP.x + waveN * (0.4 + depth), abs(warpP.y) * 1.15 + abs(waveN) * 0.4);
    vec2 reflUv = vec2(uv.x, horizon + abs(p.y));
    vec3 skyRefl = renderSunsetSky(reflUv, reflP, uTime, m);

    vec3 deepSea = vec3(0.04, 0.05, 0.13);
    col = mix(skyRefl * 0.82, deepSea, smoothstep(0.0, 0.95, depth) * 0.58);

    // Sparkling golden sun-path glints on wave crests
    float sunColumn = exp(-pow((p.x - 0.02 + waveN * 0.9) * (3.2 - depth * 1.4), 2.0));
    float sparkle = pow(clamp(w1 * w2 * 2.65, 0.0, 1.0), 4.5);
    col += vec3(1.0, 0.84, 0.46) * sunColumn * (0.35 + sparkle * 2.4) * (1.0 - depth * 0.32);
    col += vec3(1.0, 0.68, 0.42) * sparkle * 0.35;
  }

  float vig = 1.0 - dot((uv - 0.5) * vec2(0.82, 0.92), (uv - 0.5) * vec2(0.82, 0.92)) * 0.6;
  col = acesToneMap(col * vig * 1.08);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 4. HISTORY — Golden Cosmic Nebula + Temple Horizon + Time-Vortex Distortion
// ----------------------------------------------------------------------------
const SHADER_HISTORY = `${COMMON_GLSL}
void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 center = vec2(0.0, 0.16) + m * 0.04;
  vec2 dp = p - center;
  float dist = length(dp);
  float ang = atan(dp.y, dp.x);

  // Subtle swirling time-vortex warp when clicked
  float warpCurve = uWarp * uWarp;
  float swirl = warpCurve * 2.4 * exp(-dist * 1.8);
  mat2 sRot = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl));
  vec2 nebP = sRot * dp;

  // Multi-octave domain-warped antique gold & obsidian cosmic nebula
  vec2 q = vec2(
    fbm(nebP * 2.4 + vec2(0.0, uTime * 0.04)),
    fbm(nebP * 2.4 + vec2(5.2, 1.3) - vec2(uTime * 0.03, 0.0))
  );
  float n = fbm(nebP * 2.6 + q * 2.1 + vec2(uTime * 0.025, -uTime * 0.02));

  vec3 col = mix(vec3(0.03, 0.018, 0.035), vec3(0.14, 0.065, 0.03), clamp(1.0 - uv.y * 1.1, 0.0, 1.0));
  vec3 goldNeb = mix(vec3(0.45, 0.16, 0.06), vec3(0.98, 0.66, 0.24), clamp(n * 1.35, 0.0, 1.0));
  col += goldNeb * pow(n, 1.35) * (0.62 + uEnergy * 0.35 + warpCurve * 0.45);

  // Warm radial cathedral / chronometer sunbeams from the astrolabe center
  float rays = 0.5 + 0.5 * sin(ang * 10.0 + uTime * (0.25 + warpCurve * 3.5));
  float rays2 = 0.5 + 0.5 * cos(ang * 16.0 - uTime * (0.18 + warpCurve * 2.6));
  col += vec3(1.0, 0.78, 0.38) * pow(rays * rays2, 2.2) * exp(-dist * 1.9) * (0.28 + uEnergy * 0.22 + warpCurve * 0.42);

  // Luminous golden core behind the clockwork gears
  col += vec3(1.0, 0.84, 0.48) * exp(-dist * 3.8) * (0.48 + uEnergy * 0.28 + warpCurve * 0.55);

  // Deep starfield
  col += vec3(1.0, 0.9, 0.72) * starLayer(p + m * 0.025, 24.0, 0.91, uTime) * 0.75;
  col += vec3(1.0, 0.76, 0.45) * starLayer(p * 1.2 - m * 0.03 + 7.1, 40.0, 0.94, uTime) * 0.45;

  // Warm grounded silhouette horizon of the ancient Acropolis hill
  float hillH = 0.24 + 0.025 * sin(p.x * 3.2 + 1.1) + 0.012 * fbm(vec2(p.x * 6.0, 1.0));
  if (uv.y < hillH) {
    float edge = smoothstep(hillH, hillH - 0.015, uv.y);
    vec3 hillCol = mix(vec3(0.14, 0.07, 0.03), vec3(0.02, 0.01, 0.008), clamp((hillH - uv.y) * 5.0, 0.0, 1.0));
    col = mix(col, hillCol, edge);
  }

  float vig = 1.0 - dot((uv - 0.5) * vec2(0.85, 0.92), (uv - 0.5) * vec2(0.85, 0.92)) * 0.72;
  col = acesToneMap(col * vig * 1.12);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 5. COURAGE — Volcanic Crimson Dawn + Towering Volumetric Cloud Sea + Alpine Peaks
// ----------------------------------------------------------------------------
const SHADER_COURAGE = `${COMMON_GLSL}
void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.46);
  vec2 sunPos = vec2(0.0, 0.02) + m * 0.05;
  float sunDist = length(p - sunPos);

  // Fiery alpine dawn sky
  vec3 sky = mix(vec3(0.95, 0.36, 0.14), vec3(0.24, 0.06, 0.18), smoothstep(0.05, 0.62, uv.y));
  sky = mix(sky, vec3(0.04, 0.02, 0.09), smoothstep(0.55, 1.0, uv.y));

  // Dramatic volumetric sunburst god-rays
  float ang = atan(p.y - sunPos.y, p.x - sunPos.x);
  float rayPattern = pow(0.5 + 0.5 * sin(ang * 12.0 + uTime * 0.25), 3.0)
                   + pow(0.5 + 0.5 * cos(ang * 7.0 - uTime * 0.18), 4.0) * 0.7;
  sky += vec3(1.0, 0.74, 0.34) * rayPattern * exp(-sunDist * 2.1) * (0.28 + uEnergy * 0.22);
  sky += vec3(1.0, 0.85, 0.48) * exp(-sunDist * 4.2) * (0.75 + uEnergy * 0.32);

  // Crisp dawn stars high above
  sky += vec3(1.0, 0.88, 0.76) * starLayer(p + m * 0.02, 26.0, 0.93, uTime) * smoothstep(0.55, 0.92, uv.y) * 0.6;

  vec3 col = sky;

  // Sharp backlit faceted alpine peaks rising out of the cloud sea
  float peak1 = 0.50 - abs(p.x - 0.02) * 0.62 + 0.045 * fbm(vec2(p.x * 7.0, 1.2));
  float peak2 = 0.42 - abs(p.x + 0.28) * 0.55 + 0.035 * fbm(vec2(p.x * 8.5 + 3.0, 2.0));
  float peak3 = 0.40 - abs(p.x - 0.32) * 0.52 + 0.035 * fbm(vec2(p.x * 8.0 + 7.0, 3.0));
  float ridge = max(peak1, max(peak2, peak3));

  if (uv.y < ridge) {
    float slopeLit = smoothstep(0.0, 0.16, p.x + 0.06);
    vec3 shadowFace = vec3(0.06, 0.025, 0.075);
    vec3 litFace = vec3(0.38, 0.13, 0.16);
    vec3 peakCol = mix(shadowFace, litFace, slopeLit);
    // Molten golden rim light along the mountain crest
    float rim = smoothstep(ridge - 0.018, ridge, uv.y);
    peakCol += vec3(1.0, 0.74, 0.36) * rim * (0.85 + uEnergy * 0.4);
    col = mix(col, peakCol, smoothstep(ridge + 0.004, ridge - 0.004, uv.y));
  }

  // Towering volumetric sea of fire-lit clouds rolling across the lower half
  float cloudZone = smoothstep(0.54, 0.16, uv.y);
  if (cloudZone > 0.001) {
    vec2 clUv = vec2(p.x * 2.1 - uTime * 0.06 + m.x * 0.2, uv.y * 4.5);
    float q = fbm(clUv);
    float c = fbm(clUv * 1.45 + vec2(q * 1.3, -uTime * 0.03));
    float density = smoothstep(0.28, 0.78, c) * cloudZone;

    vec3 darkBase = vec3(0.09, 0.025, 0.075);
    vec3 crimsonMid = vec3(0.68, 0.16, 0.18);
    vec3 goldCrest = vec3(1.0, 0.76, 0.36);

    float lightFactor = clamp(exp(-sunDist * 2.1) * 0.8 + c * 0.5, 0.0, 1.0);
    vec3 cloudCol = mix(darkBase, crimsonMid, smoothstep(0.2, 0.65, lightFactor));
    cloudCol = mix(cloudCol, goldCrest, smoothstep(0.62, 1.0, lightFactor) * (0.85 + uEnergy * 0.3));
    col = mix(col, cloudCol, density * 0.92);
  }

  float vig = 1.0 - dot((uv - 0.5) * vec2(0.84, 0.92), (uv - 0.5) * vec2(0.84, 0.92)) * 0.68;
  col = acesToneMap(col * vig * 1.12);
  gl_FragColor = vec4(col, 1.0);
}
`

const SHADERS: Record<GalleryShaderTheme, string> = {
  nature: SHADER_NATURE,
  technology: SHADER_TECHNOLOGY,
  journey: SHADER_JOURNEY,
  history: SHADER_HISTORY,
  courage: SHADER_COURAGE,
}

export function createGalleryWebGLRenderer(
  canvas: HTMLCanvasElement,
  initialTheme: GalleryShaderTheme,
): GalleryWebGLRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  if (!gl) return null

  const programs = new Map<
    GalleryShaderTheme,
    {
      program: WebGLProgram
      uTime: WebGLUniformLocation | null
      uRes: WebGLUniformLocation | null
      uMouse: WebGLUniformLocation | null
      uEnergy: WebGLUniformLocation | null
      uWarp: WebGLUniformLocation | null
    }
  >()

  const quadBuf = gl.createBuffer()
  if (!quadBuf) return null
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

  function compileShader(type: number, source: string) {
    if (!gl) return null
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('[GalleryWebGL] shader compile error:', gl.getShaderInfoLog(shader))
      gl.deleteShader(shader)
      return null
    }
    return shader
  }

  function getOrBuildProgram(theme: GalleryShaderTheme) {
    const cached = programs.get(theme)
    if (cached) return cached
    if (!gl) return null

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER)
    const fs = compileShader(gl.FRAGMENT_SHADER, SHADERS[theme])
    if (!vs || !fs) return null

    const program = gl.createProgram()
    if (!program) return null
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('[GalleryWebGL] link error:', gl.getProgramInfoLog(program))
      gl.deleteProgram(program)
      return null
    }

    const entry = {
      program,
      uTime: gl.getUniformLocation(program, 'uTime'),
      uRes: gl.getUniformLocation(program, 'uRes'),
      uMouse: gl.getUniformLocation(program, 'uMouse'),
      uEnergy: gl.getUniformLocation(program, 'uEnergy'),
      uWarp: gl.getUniformLocation(program, 'uWarp'),
    }
    programs.set(theme, entry)
    return entry
  }

  let currentTheme: GalleryShaderTheme = initialTheme
  let active = getOrBuildProgram(currentTheme)
  if (!active) return null

  return {
    resize(w: number, h: number) {
      canvas.width = Math.max(1, Math.round(w))
      canvas.height = Math.max(1, Math.round(h))
      gl.viewport(0, 0, canvas.width, canvas.height)
    },
    setTheme(theme: GalleryShaderTheme) {
      currentTheme = theme
      active = getOrBuildProgram(theme)
    },
    render(time: number, energy: number, pointerX: number, pointerY: number, warp: number) {
      if (!active || canvas.width <= 0 || canvas.height <= 0) return
      gl.useProgram(active.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
      const loc = gl.getAttribLocation(active.program, 'aPos')
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc)
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
      }
      gl.uniform1f(active.uTime, time)
      gl.uniform2f(active.uRes, canvas.width, canvas.height)
      gl.uniform2f(active.uMouse, pointerX, pointerY)
      gl.uniform1f(active.uEnergy, energy)
      gl.uniform1f(active.uWarp, warp)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      for (const entry of programs.values()) {
        gl.deleteProgram(entry.program)
      }
      programs.clear()
      gl.deleteBuffer(quadBuf)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
