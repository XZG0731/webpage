export type GalleryShaderTheme = 'nature' | 'technology' | 'journey' | 'history' | 'courage'

export interface GalleryWebGLRenderer {
  resize: (width: number, height: number) => void
  render: (
    time: number,
    energy: number,
    pointerX: number,
    pointerY: number,
    warp: number,
    zoom?: number,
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
uniform float uZoom;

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
// 1. NATURE — High-Detail Relativistic Black Hole (Multi-Scale Spiral Filaments, Volumetric Corona, Dual Photon Ring & Lensed Deep Space)
// ----------------------------------------------------------------------------
const SHADER_NATURE = `
precision highp float;

varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uEnergy;
uniform float uWarp;
uniform float uZoom;

const float DISK_PLUNGE = 1.62;
const float DISK_IN = 2.15;
const float DISK_OUT = 10.8;
const int STEPS = 144;

const vec3 C_CYAN = vec3(0.32, 0.87, 0.96);     // icy glacier cyan
const vec3 C_ICE = vec3(0.68, 0.95, 1.00);      // crisp electric ice
const vec3 C_ROSE = vec3(0.88, 0.46, 0.74);     // silky lavender-rose
const vec3 C_VIOLET = vec3(0.34, 0.19, 0.56);   // deep cosmic violet
const vec3 C_INDIGO = vec3(0.11, 0.14, 0.34);   // abyssal space indigo
const vec3 C_WHITE = vec3(0.99, 0.98, 1.00);    // incandescent white core

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.04 + vec2(11.7, 5.3);
    a *= 0.5;
  }
  return v;
}

float fbm5(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.1, 7.9);
    a *= 0.5;
  }
  return v;
}

vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// High-detail sheared spiral accretion disk with MHD filaments, Cassini-like dark lanes,
// orbiting plasma hotspots, and inner plunging stream
vec4 shadeFineDisk(vec3 hit, vec3 vel, float t) {
  float hr = length(hit.xz);
  float ang = atan(hit.z, hit.x);
  float rNorm = clamp((hr - DISK_IN) / (DISK_OUT - DISK_IN), 0.0, 1.0);
  float logR = log(max(hr, 1.0));

  // Keplerian differential rotation
  float omega = 2.05 * pow(hr, -1.38);
  float sa = ang + t * omega;
  vec2 ringVec = vec2(cos(sa), sin(sa));

  // Domain-warped sheared spiral turbulence (organic plasma ribbons instead of periodic rings)
  vec2 swirlUv = ringVec * (1.35 + logR * 0.42) + vec2(logR * 2.6, -logR * 1.8);
  float warpA = fbm4(swirlUv + vec2(t * 0.04, -t * 0.03));
  float warpB = fbm4(swirlUv * 2.15 + vec2(warpA * 1.8, -warpA * 1.4));

  // Multi-scale spiral arms + razor-fine silky concentric micro-filaments
  float spiralPhase = logR * 14.5 - sa * 1.0 + warpA * 2.6;
  float spiralArm = 0.5 + 0.5 * sin(spiralPhase);
  float rCoord = hr + (warpA - 0.5) * 0.34 + (warpB - 0.5) * 0.12;

  float fine1 = 0.5 + 0.5 * sin(rCoord * 16.5 + sa * 1.0 + warpA * 1.7);
  float fine2 = 0.5 + 0.5 * sin(rCoord * 39.0 - sa * 2.0 + warpB * 3.2);
  float fine3 = 0.5 + 0.5 * sin(rCoord * 86.0 + sa * 1.0 - warpA * 4.1);
  float microGrit = vnoise(vec2(hr * 34.0 + warpB * 4.0, ang * 8.0 + t * omega * 2.5));

  // Subtle dark magnetic dust lanes (Cassini-style fine divisions for crisp contrast)
  float laneMask = 1.0
    - 0.38 * exp(-pow((hr - 3.35 - (warpA - 0.5) * 0.18) * 6.5, 2.0))
    - 0.32 * exp(-pow((hr - 5.15 - (warpB - 0.5) * 0.24) * 4.8, 2.0))
    - 0.24 * exp(-pow((hr - 7.10 + (warpA - 0.5) * 0.30) * 3.4, 2.0));

  float strands = 0.16
    + 0.28 * pow(spiralArm, 1.5)
    + 0.26 * pow(fine1, 1.8)
    + 0.24 * pow(fine2, 2.3)
    + 0.18 * pow(fine3, 3.0)
    + 0.14 * microGrit;

  // Azimuthal plasma clumping & tidally sheared orbiting hotspots
  float azCloud = fbm5(vec2(cos(sa) * 2.4 + logR * 2.2, sin(sa) * 2.4 - logR * 1.7));
  float streaks = 0.54 + 0.60 * smoothstep(0.20, 0.84, azCloud);
  float hotSpot = smoothstep(0.68, 0.92, azCloud * (0.68 + 0.32 * fine1)) * (1.0 - rNorm * 0.68);
  strands = strands * streaks * laneMask + hotSpot * 0.92;

  // Main disk radial profile + faint inner plunging plasma stream between event horizon and ISCO
  float mainInner = smoothstep(DISK_IN - 0.08, DISK_IN + 0.44, hr);
  float outerEdge = 1.0 - smoothstep(3.4, DISK_OUT, hr);
  float mainDensity = mainInner * outerEdge * pow(DISK_IN / max(hr, DISK_IN), 1.30);

  float plungeZone = smoothstep(DISK_PLUNGE, DISK_IN - 0.04, hr) * (1.0 - smoothstep(DISK_IN - 0.05, DISK_IN + 0.38, hr));
  float plungeSpiral = pow(0.5 + 0.5 * sin(logR * 26.0 - sa * 3.0 + warpA * 3.5), 2.2);
  float plungeDensity = plungeZone * (0.18 + 0.38 * plungeSpiral) * smoothstep(DISK_PLUNGE, DISK_PLUNGE + 0.24, hr);

  float density = mainDensity + plungeDensity;

  // Relativistic Doppler beaming + frequency shift (keep receding side legible with silky rose-violet threads)
  vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
  float dop = dot(tangent, normalize(vel));
  float beam = pow(clamp(1.0 + 0.62 * dop, 0.32, 2.22), 2.35);

  // Temperature & spectral grading:
  // - Incandescent silver-white / electric ice inner rim & hotspots
  // - Glacier-cyan equatorial sweep on approaching front
  // - Silky lavender-rose mid-outer ribbons fading into deep cosmic violet
  float frontBias = smoothstep(-0.35, 0.65, -hit.z / max(hr, 0.001));
  vec3 innerHot = mix(C_WHITE, C_ICE, clamp(0.28 + max(dop, 0.0) * 0.45, 0.0, 0.72));
  vec3 midTint = mix(C_ROSE, C_CYAN, clamp(frontBias * 0.68 + max(dop, 0.0) * 0.28, 0.0, 1.0));
  vec3 outerTint = mix(C_VIOLET, C_ROSE, 0.54 + 0.40 * fine1);

  vec3 col = mix(innerHot, midTint, smoothstep(0.02, 0.30, rNorm));
  col = mix(col, outerTint, smoothstep(0.26, 0.86, rNorm));
  col = mix(col, C_CYAN, clamp(frontBias * 0.32 * smoothstep(0.12, 0.52, rNorm), 0.0, 0.36));
  // Subtle redshift on receding limb, blueshift on approaching limb
  col = mix(col, mix(C_ROSE, C_VIOLET, 0.36), clamp(-dop * 0.38, 0.0, 0.38));
  col = mix(col, C_WHITE, clamp(hotSpot * 0.72 + max(dop, 0.0) * (1.0 - rNorm) * 0.28, 0.0, 0.78));
  // Gravitational redshift tint inside plunging region
  if (hr < DISK_IN) {
    col = mix(C_VIOLET, C_CYAN, smoothstep(DISK_PLUNGE, DISK_IN, hr) * 0.78);
  }

  float lum = density * strands * beam * (1.34 + uEnergy * 0.18);
  float alpha = clamp(density * (0.44 + strands * 0.86) * (0.64 + beam * 0.36), 0.0, 0.96);
  return vec4(col * lum, alpha);
}

// Multi-tier gravitationally lensed deep-space starfield with color temperature diversity
vec3 starLayer(vec2 sc, float scale, float thresh, float sharp, float t, float seedShift) {
  vec2 cell = floor(sc * scale);
  vec2 cuv = fract(sc * scale);
  float h = hash21(cell + seedShift);
  if (h < thresh) return vec3(0.0);
  vec2 pos = 0.12 + 0.76 * vec2(hash21(cell + 7.1 + seedShift), hash21(cell + 3.7 + seedShift));
  float d = length(cuv - pos);
  float core = exp(-d * d * sharp);
  float halo = exp(-d * d * (sharp * 0.11)) * 0.24;
  float tw = 0.72 + 0.28 * sin(t * (0.45 + h * 1.9) + h * 53.0);
  float mag = 0.48 + 0.52 * hash21(cell + 41.2 + seedShift);
  float temp = hash21(cell + 31.4 + seedShift);
  vec3 tint = mix(vec3(0.76, 0.89, 1.0), vec3(1.0, 0.92, 0.88), temp);
  tint = mix(tint, mix(C_CYAN, C_ROSE, temp), 0.30);
  return tint * (core + halo) * tw * mag;
}

vec3 deepSpace(vec3 dir, float t) {
  vec3 d = normalize(dir);
  vec2 sc = vec2(atan(d.z, d.x) * 3.2, asin(clamp(d.y, -1.0, 1.0)) * 6.4);

  // Subtle cosmic dust veil & distant galactic band (deep obsidian-indigo base)
  vec3 bg = vec3(0.007, 0.006, 0.015);
  float band = exp(-pow(d.y * 2.4 + d.x * 0.85, 2.0));
  float neb1 = fbm4(sc * 0.55 + vec2(2.3, -1.4));
  float neb2 = fbm4(sc * 1.35 - vec2(neb1 * 1.2, 4.1));
  vec3 dustCol = mix(C_INDIGO, mix(C_VIOLET, C_CYAN, 0.38 + 0.45 * neb2), neb1);
  bg += dustCol * band * neb1 * neb2 * 0.15;

  // 3 tiers of crisp stars: bright heroes, mid-field, and faint star dust
  bg += starLayer(sc, 13.0, 0.940, 420.0, t, 19.3) * 1.18;
  bg += starLayer(sc + 13.7, 29.0, 0.888, 590.0, t, 57.1) * 0.56;
  bg += starLayer(sc - 21.4, 54.0, 0.840, 760.0, t, 91.7) * 0.24;
  return bg;
}

void main() {
  // Responsive fit so the entire black hole & silky lensed halos fit cleanly on any panel aspect ratio
  float fitRes = max(min(uRes.y, uRes.x * 1.15), uRes.y * 0.56);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / max(fitRes, 1.0);
  float t = uTime + 10.0;
  float warpCurve = uWarp * uWarp;

  // Low oblique camera angle so front disk slices cleanly across lower shadow & lensed arches wrap high/low
  float yaw = 0.22 + uMouse.x * 0.26;
  float pitch = clamp(0.098 - uMouse.y * 0.12, -0.65, 0.65);
  float zoom = clamp(uZoom > 0.01 ? uZoom : 1.0, 0.45, 2.2) * (1.0 - warpCurve * 0.28);
  float dist = 21.5 * zoom;

  vec3 ro = vec3(
    dist * cos(pitch) * sin(yaw),
    dist * sin(pitch),
    dist * cos(pitch) * cos(yaw)
  );
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd * (1.46 + warpCurve * 0.24) + right * uv.x + up * uv.y);

  // Advance analytically to r = 14.5 bounding sphere when camera is outside it
  vec3 pos = ro;
  if (dist > 14.5) {
    float b = dot(ro, rd);
    float disc = b * b - (dot(ro, ro) - 210.25);
    if (disc > 0.0) {
      float tEnter = -b - sqrt(disc);
      if (tEnter > 0.0) pos = ro + rd * tEnter;
    }
  }

  vec3 hv = cross(pos, rd);
  float h2 = dot(hv, hv);

  vec3 vel = rd;
  vec3 col = vec3(0.0);
  vec3 coronaAccum = vec3(0.0);
  float trans = 1.0;
  bool captured = false;
  float minR = 100.0;
  vec3 minRPos = pos;
  vec3 minRVel = vel;

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);
    if (r < minR) {
      minR = r;
      minRPos = pos;
      minRVel = vel;
    }

    if (r < 1.015) {
      captured = true;
      break;
    }
    if (r > 15.5 && dot(pos, vel) > 0.0) break;

    // Adaptive geodesic step: finer near photon sphere (r ~ 1.5) and equatorial disk plane
    float nearPhoton = smoothstep(2.8, 1.35, r);
    float nearPlane = smoothstep(1.3, 0.0, abs(pos.y)) * smoothstep(11.5, 2.0, r);
    float baseDt = 0.165 * (r - 0.98);
    float dt = clamp(baseDt * (1.0 - 0.32 * nearPhoton - 0.22 * nearPlane), 0.018, 0.44);

    vec3 acc = -1.5 * h2 * pos / (r2 * r2 * r);
    vel = normalize(vel + acc * dt);
    vec3 nextPos = pos + vel * dt;

    // Subtle volumetric plasma corona haze enveloping the accretion disk
    float ay = abs(pos.y);
    if (ay < 1.05 && r > 1.72 && r < 9.2 && trans > 0.04) {
      float hr = length(pos.xz);
      float hScale = 0.16 + 0.042 * hr;
      float vertFall = exp(-(ay * ay) / (hScale * hScale));
      float radFall = smoothstep(1.72, 2.45, hr) * (1.0 - smoothstep(3.8, 9.2, hr));
      float coronaDens = vertFall * radFall * dt * 0.072;
      float angC = atan(pos.z, pos.x) + t * 1.45 * pow(max(hr, 1.5), -1.3);
      float wisp = 0.65 + 0.35 * sin(hr * 3.8 + angC * 2.0);
      vec3 tanC = normalize(vec3(-pos.z, 0.0, pos.x));
      float dopC = dot(tanC, vel);
      vec3 cTint = mix(C_VIOLET, mix(C_ROSE, C_CYAN, 0.52 + 0.38 * dopC), smoothstep(8.5, 2.2, hr));
      coronaAccum += cTint * coronaDens * wisp * (0.75 + 0.45 * max(dopC, -0.4)) * trans;
    }

    // Exact razor-sharp equatorial disk plane crossing (primary + multi-order lensed arches)
    if (pos.y * nextPos.y <= 0.0 && pos.y != nextPos.y) {
      float frac = pos.y / (pos.y - nextPos.y);
      vec3 hit = mix(pos, nextPos, frac);
      float hr = length(hit.xz);
      if (hr > DISK_PLUNGE && hr < DISK_OUT) {
        vec4 dCol = shadeFineDisk(hit, vel, t);
        col += dCol.rgb * trans;
        trans *= (1.0 - dCol.a);
        if (trans < 0.012) break;
      }
    }
    pos = nextPos;
  }

  col += coronaAccum * (0.95 + uEnergy * 0.22);

  // Dual-order relativistic photon ring hugging the pitch-black event horizon shadow
  // Modulated subtly by Doppler asymmetry so the approaching right rim glows crisper & brighter
  vec3 minTan = normalize(vec3(-minRPos.z, 0.0, minRPos.x) + vec3(0.0001, 0.0, 0.0));
  float ringDop = clamp(0.78 + 0.44 * dot(minTan, minRVel), 0.46, 1.38);

  float prMain = (minR - 1.505) * 44.0;
  float photonHairline = exp(-prMain * prMain);
  float prSub = (minR - 1.545) * 24.0;
  float photonSecondary = exp(-prSub * prSub) * 0.46;
  float prSoft = (minR - 1.522) * 12.5;
  float photonGlow = exp(-prSoft * prSoft) * 0.24;

  vec3 primaryRingCol = mix(C_CYAN, C_WHITE, 0.66);
  vec3 secondaryRingCol = mix(C_ROSE, C_ICE, 0.48 + 0.34 * ringDop);
  vec3 ringCol = (primaryRingCol * photonHairline * 1.95
    + secondaryRingCol * photonSecondary
    + mix(C_CYAN, C_ROSE, 0.28) * photonGlow) * ringDop * (0.90 + uEnergy * 0.24);
  col += ringCol * (0.38 + trans * 0.62);

  if (!captured) {
    col += deepSpace(vel, t) * trans;
  }

  // Delicate outer atmospheric veil + subtle anamorphic ice-cyan glint on the approaching side
  float radialDist = length(uv) * zoom;
  float softHalo = exp(-radialDist * 4.5) * 0.068 * smoothstep(0.105, 0.195, radialDist);
  col += mix(C_ROSE, C_CYAN, 0.38) * softHalo * (1.0 + uEnergy * 0.22);

  vec2 glintP = (uv - vec2(0.125 / zoom, -0.012 / zoom)) * zoom;
  float anamorphic = exp(-abs(glintP.y) * 58.0) * exp(-abs(glintP.x) * 4.6) * smoothstep(0.11, 0.16, radialDist);
  col += mix(C_CYAN, C_WHITE, 0.42) * anamorphic * (0.14 + uEnergy * 0.08);

  // Subtle vignette + ACES filmic tonemap + fine photographic grain
  vec2 centered = vUv - 0.5;
  float vig = clamp(1.0 - 0.26 * dot(centered, centered) * 2.0, 0.58, 1.0);
  col = acesTone(max(col * vig * 1.14, vec3(0.0)));
  col *= 0.965 + 0.07 * hash21(gl_FragCoord.xy * 0.71);
  col += (hash21(gl_FragCoord.xy) - 0.5) * 0.0028;

  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 2. TECHNOLOGY — Generative Prism Silk Nebula + Deep Space Bokeh Backdrop
// ----------------------------------------------------------------------------
const SHADER_TECHNOLOGY = `${COMMON_GLSL}
void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  float warpCurve = uWarp * uWarp;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) * (1.0 - warpCurve * 0.14);
  vec2 mPos = vec2((uMouse.x * 0.5) * aspect, uMouse.y * 0.5);

  float rCenter = length(p);

  // Deep museum-grade obsidian-indigo radial backdrop (Prism / Aurora palette)
  vec3 bgCenter = vec3(0.055, 0.048, 0.145);
  vec3 bgEdge = vec3(0.016, 0.020, 0.045);
  vec3 col = mix(bgCenter, bgEdge, smoothstep(0.0, 0.92, rCenter));

  // Silky Curl-inspired domain-warped prism plasma currents
  vec2 qUv = p * 2.1 + vec2(uTime * 0.04, -uTime * 0.025) + m * 0.12;
  vec2 q = vec2(
    fbm(qUv),
    fbm(qUv + vec2(4.7, 2.3) - vec2(uTime * 0.03, 0.0))
  );
  float silk = fbm(qUv * 1.15 + q * 2.15 + vec2(-uTime * 0.035, uTime * 0.02));
  float ribbon = smoothstep(0.32, 0.88, silk);

  // Prism 4-color harmonious spectrum: electric blue -> cyan -> ultraviolet -> neon magenta
  vec3 cBlue = vec3(0.23, 0.51, 0.96);
  vec3 cCyan = vec3(0.13, 0.83, 0.93);
  vec3 cPurple = vec3(0.66, 0.33, 0.97);
  vec3 cPink = vec3(0.93, 0.28, 0.60);

  vec3 silkCol = mix(cBlue, cCyan, clamp(q.x * 1.35, 0.0, 1.0));
  silkCol = mix(silkCol, cPurple, clamp(q.y * 1.25, 0.0, 1.0));
  silkCol = mix(silkCol, cPink, smoothstep(0.56, 0.92, silk));

  float nebulaMask = exp(-rCenter * rCenter * 1.65);
  col += silkCol * ribbon * (0.28 + uEnergy * 0.22 + warpCurve * 0.36) * (0.45 + 0.55 * nebulaMask);

  // Soft central luminous prism core aura behind the 3D crystal constellation
  col += mix(cCyan, cPurple, 0.5 + 0.5 * sin(uTime * 0.4)) * exp(-rCenter * (2.8 - warpCurve * 0.9)) * (0.22 + uEnergy * 0.18 + warpCurve * 0.55);

  // Crisp multi-depth twinkling starfield with subtle parallax
  col += vec3(0.84, 0.93, 1.0) * starLayer(p + m * 0.02, 22.0, 0.91, uTime) * 0.62;
  col += vec3(0.88, 0.82, 1.0) * starLayer(p - m * 0.03 + 6.3, 40.0, 0.94, uTime) * 0.42;

  // Expanding concentric resonance wave + overdrive click shockwave from the core
  float waveR = fract(uTime * 0.16) * 0.85;
  float waveRing = exp(-abs(rCenter - waveR) * 58.0) * (1.0 - waveR / 0.85);
  col += cCyan * waveRing * (0.16 + uEnergy * 0.16);
  if (uWarp > 0.01) {
    float shockR = uWarp * 0.88;
    float shockRing = exp(-abs(rCenter - shockR) * 34.0) * (1.0 - uWarp * 0.55);
    col += mix(cCyan, cPink, 0.45) * shockRing * 0.95;
  }

  // Soft interactive pointer aura
  float mDist = length(p - mPos);
  col += mix(cCyan, cPink, 0.45) * exp(-mDist * 5.2) * uEnergy * 0.22;

  // Subtle photographic film grain + cinematic vignette
  float grain = (hash21(uv * uRes + fract(uTime * 13.7)) - 0.5) * 0.024;
  float vig = 1.0 - dot((uv - 0.5) * vec2(0.86, 0.92), (uv - 0.5) * vec2(0.86, 0.92)) * 0.72;
  col = acesToneMap((col + grain) * vig * 1.14);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 3. JOURNEY — Makoto Shinkai Volumetric Sunset Sky + Silver-Lined Clouds + Sparkling Sea
// ----------------------------------------------------------------------------
const SHADER_JOURNEY = `${COMMON_GLSL}
vec3 renderSunsetSky(vec2 uv, vec2 p, float t, vec2 m) {
  vec2 sunPos = vec2(0.02, 0.072) + m * 0.035;
  float sunDist = length(p - sunPos);

  // Rich Rayleigh/Mie twilight gradient (deep starry indigo -> plum -> coral -> molten gold)
  float y = clamp((uv.y - 0.29) / 0.71, 0.0, 1.0);
  vec3 zenith = vec3(0.035, 0.052, 0.20);
  vec3 midSky = vec3(0.28, 0.13, 0.36);
  vec3 lowSky = vec3(0.78, 0.26, 0.24);
  vec3 horizonGlow = vec3(0.90, 0.34, 0.10);

  vec3 sky = mix(horizonGlow, lowSky, smoothstep(0.0, 0.20, y));
  sky = mix(sky, midSky, smoothstep(0.16, 0.56, y));
  sky = mix(sky, zenith, smoothstep(0.50, 1.0, y));

  // Broad atmospheric bloom + soft golden corona around the low sun
  sky += vec3(1.0, 0.34, 0.08) * exp(-sunDist * 3.4) * 0.32;
  sky += vec3(1.0, 0.54, 0.14) * exp(-sunDist * 9.5) * 0.42;
  // Crepuscular shafts fanning through the clouds
  float sunAng = atan(p.y - sunPos.y, p.x - sunPos.x);
  float rays = pow(0.5 + 0.5 * sin(sunAng * 13.0 + sin(sunAng * 5.0 + t * 0.06) * 0.9 + t * 0.04), 7.0);
  sky += vec3(1.0, 0.62, 0.20) * rays * exp(-sunDist * 2.3) * smoothstep(0.03, 0.18, sunDist) * 0.18;
  // Crisp molten-gold sun disc with a bright amber limb and soft outer corona
  sky += vec3(1.0, 0.34, 0.06) * exp(-abs(sunDist - 0.052) * 20.0) * 0.72;
  sky += vec3(1.0, 0.36, 0.06) * smoothstep(0.052, 0.045, sunDist) * 0.92;
  sky += vec3(1.0, 0.65, 0.18) * smoothstep(0.044, 0.036, sunDist) * 0.34;

  // Delicate twilight stars near the upper indigo sky
  float starMask = smoothstep(0.48, 0.88, y);
  sky += vec3(1.0, 0.94, 0.85) * starLayer(p + m * 0.02, 24.0, 0.92, t) * starMask * 0.78;

  // Sculpted billowing sunset cloud banks with backlit silver-gold rims
  float drift = t * 0.012 + uWarp * 0.16;
  vec2 cq = vec2(p.x - drift, p.y);
  float nBig = fbm(cq * 3.2 + vec2(1.7, 0.4));
  float nFine = fbm(cq * 7.8 + vec2(4.3, -t * 0.02));
  float turbulence = (nBig - 0.5) * 1.20 + (nFine - 0.5) * 0.36;

  // Asymmetric cumulus clusters drifting at different heights, keeping a clear pocket around the sun
  float b1 = smoothstep(1.05, 0.48, length((cq - vec2(-0.64, 0.40)) / vec2(0.42, 0.13)) + turbulence);
  float b2 = smoothstep(1.05, 0.48, length((cq - vec2(0.60, 0.44)) / vec2(0.36, 0.12)) + turbulence);
  float b3 = smoothstep(1.0, 0.42, length((cq - vec2(-0.26, 0.17)) / vec2(0.26, 0.062)) + turbulence * 0.9);
  float b4 = smoothstep(1.0, 0.42, length((cq - vec2(0.46, 0.15)) / vec2(0.20, 0.05)) + turbulence * 0.9);
  float cloud = clamp(max(max(b1, b2), max(b3 * 0.90, b4 * 0.84)), 0.0, 1.0);

  // Wispy high cirrus & warm horizon stratocumulus streaks
  float cirrus = smoothstep(0.54, 0.78, fbm(vec2(cq.x * 2.4, cq.y * 8.0 + nBig * 0.4)));
  cirrus *= smoothstep(0.34, 0.68, y) * smoothstep(0.98, 0.62, y);
  float streak = smoothstep(0.52, 0.76, fbm(vec2(cq.x * 3.6, cq.y * 22.0)));
  streak *= exp(-abs(p.y - 0.055) * 16.0) * smoothstep(0.03, 0.14, y) * smoothstep(0.09, 0.26, sunDist);

  // Shadowed cloud tops vs glowing peach undersides vs bright silver-gold rims near the sun
  float sunFacing = exp(-sunDist * 1.65);
  float bottomLight = smoothstep(0.55, 0.08, y);
  vec3 cloudShadow = vec3(0.24, 0.11, 0.30);
  vec3 cloudLit = vec3(1.0, 0.52, 0.30);
  vec3 cloudRim = vec3(1.0, 0.88, 0.62);
  vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.26 + bottomLight * 0.62 + sunFacing * 0.32, 0.0, 1.0));
  // Internal billow texture & shadowed cloud crowns
  cloudCol *= 0.78 + 0.42 * nBig + 0.16 * nFine;
  cloudCol = mix(cloudCol, cloudShadow, smoothstep(0.52, 0.90, y) * cloud * 0.42);
  // Silver lining on lower, sun-facing edges only (avoid a uniform outline)
  float edge = smoothstep(0.06, 0.38, cloud) * (1.0 - smoothstep(0.60, 0.96, cloud));
  float rim = edge * bottomLight * (0.14 + sunFacing * 0.58);
  cloudCol = mix(cloudCol, cloudRim, clamp(rim, 0.0, 0.62));

  sky = mix(sky, vec3(1.0, 0.80, 0.60), cirrus * 0.24 + streak * 0.30);
  sky = mix(sky, cloudCol, cloud * 0.94);
  return sky;
}

// Multi-octave Seascape sharp-crested ocean swell + capillary micro-wave heightfield
float oceanHeight(vec2 xz, float t, float detailAtten) {
  float h = 0.0;
  float amp = 0.075;
  vec2 q = xz * 0.95;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float phase = t * (1.25 + fi * 0.32) + fi * 1.9;
    float wA = 1.0 - abs(sin(q.x * 0.9 + q.y * 1.55 - phase));
    float wB = 1.0 - abs(cos(q.x * 1.45 - q.y * 0.85 - phase * 0.82));
    // Sharp wave crest shaping
    float crest = pow(clamp(wA * 0.62 + wB * 0.38, 0.0, 1.0), 2.15);
    h += crest * amp * mix(1.0, detailAtten, fi * 0.18);
    q = rot * q * 1.82 + vec2(2.7, -4.1);
    amp *= 0.48;
  }
  // Fine shimmering capillary ripples for diamond sun-glints
  float cap = noise(xz * 12.5 + vec2(t * 0.7, -t * 1.4)) - 0.5;
  h += cap * 0.011 * detailAtten;
  return h;
}

float islandProfile(vec2 uv, float horizon, float cx, float halfW, float peakH, float seed) {
  float dx = (uv.x - cx) / halfW;
  // Asymmetric main summit with a lower rocky shoulder
  float main = max(0.0, 1.0 - pow((dx + 0.16 * sin(seed * 2.1)) / 0.92, 2.0));
  float shoulder = 0.44 * max(0.0, 1.0 - pow((dx - 0.48) / 0.44, 2.0));
  float base = max(main, shoulder);
  // Multi-octave craggy ridge silhouette
  float crags = 0.84
    + 0.12 * sin(uv.x * (42.0 + seed * 11.0) + seed * 3.1)
    + 0.06 * sin(uv.x * (97.0 + seed * 17.0) - seed * 1.7)
    + 0.05 * noise(vec2(uv.x * 120.0, seed * 5.0));
  float height = peakH * pow(base, 1.25) * crags;
  return 1.0 - smoothstep(height - 0.0009, height + 0.0009, uv.y - horizon);
}

float islandChain(vec2 uv, float horizon) {
  return max(
    max(
      islandProfile(uv, horizon, 0.10, 0.105, 0.058, 1.0),
      islandProfile(uv, horizon, 0.28, 0.062, 0.030, 2.0)
    ),
    max(
      islandProfile(uv, horizon, 0.72, 0.078, 0.036, 3.0),
      islandProfile(uv, horizon, 0.91, 0.120, 0.072, 4.0)
    )
  );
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

    // Distant island chain resting on the glowing horizon
    float isl = islandChain(uv, horizon);
    float islHeight = max(0.0, uv.y - horizon);
    float islDepth = smoothstep(0.0, 0.055, islHeight);
    vec3 islCol = mix(vec3(0.32, 0.16, 0.26), vec3(0.12, 0.06, 0.17), islDepth);
    col = mix(col, islCol, isl * 0.92);
    // Misty golden haze softening the island bases
    col = mix(col, vec3(1.0, 0.64, 0.30), isl * (1.0 - islDepth) * 0.22);
    // Warm sunlit rim tracing the craggy crests
    float sunProx = exp(-abs(uv.x - 0.52) * 2.6);
    col += vec3(1.0, 0.66, 0.30) * isl * (1.0 - isl) * 4.0 * (0.16 + sunProx * 0.24);

    // Luminous horizon haze band
    col += vec3(1.0, 0.68, 0.36) * exp(-(uv.y - horizon) * 26.0) * 0.28;
  } else {
    // Physically-based 3D perspective ocean plane intersection
    float depth = clamp((horizon - uv.y) / horizon, 0.001, 1.0);
    vec3 rd = normalize(vec3(p.x, p.y - 0.008, 1.22));
    float tPlane = 0.46 / max(-rd.y, 0.006);
    vec2 worldXZ = rd.xz * tPlane;
    // Ocean rushes rapidly toward camera during forward warp
    worldXZ.y -= uTime * (0.55 + warpCurve * 7.5);

    float detailAtten = 1.0 / (1.0 + tPlane * tPlane * 0.012);

    // Finite-difference 3D wave normal
    float eps = 0.018 + tPlane * 0.003;
    float hC = oceanHeight(worldXZ, uTime, detailAtten);
    float hX = oceanHeight(worldXZ + vec2(eps, 0.0), uTime, detailAtten);
    float hZ = oceanHeight(worldXZ + vec2(0.0, eps), uTime, detailAtten);
    vec3 N = normalize(vec3((hC - hX) / eps * 0.68, 1.0, (hC - hZ) / eps * 0.68));

    // Interactive cursor wave perturbation on ocean surface
    vec2 mPos = vec2((uMouse.x * 0.5) * aspect, (uMouse.y * 0.5 + 0.5) - horizon);
    vec2 mdVec = p - mPos;
    float md = length(mdVec) + 0.0001;
    float mEnv = exp(-md * 7.0) * uEnergy;
    float mSlope = cos(md * 38.0 - uTime * 7.0) * mEnv * 0.18;
    N = normalize(N + vec3((mdVec.x / md) * mSlope, 0.0, (mdVec.y / md) * mSlope));

    vec3 V = -rd;
    vec3 R = reflect(rd, N);

    // True Schlick Fresnel (F0 = 0.02)
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
    fresnel = clamp(mix(0.22, 0.96, fresnel), 0.0, 1.0);

    // Reflected twilight sky & golden clouds along wave-tilted ray
    vec2 reflP = vec2(warpP.x + N.x * (0.35 + depth * 0.55), max(0.002, abs(warpP.y) * 1.15 + N.z * 0.28));
    vec2 reflUv = vec2(uv.x, clamp(horizon + reflP.y, horizon, 1.0));
    vec3 skyRefl = renderSunsetSky(reflUv, reflP, uTime, m);

    // Deep twilight indigo water body + backlit golden subsurface scattering in wave crests
    vec2 sunPos = vec2(0.02, 0.072) + m * 0.035;
    vec3 sunDir = normalize(vec3(sunPos.x, sunPos.y + 0.06, 1.22));
    vec3 deepSea = mix(vec3(0.048, 0.052, 0.165), vec3(0.012, 0.020, 0.078), depth);
    float backLit = pow(max(dot(V, -sunDir), 0.0), 2.5);
    float crestFactor = smoothstep(0.045, 0.125, hC);
    vec3 sssCol = mix(vec3(0.14, 0.34, 0.48), vec3(1.0, 0.52, 0.22), clamp(backLit * 1.5, 0.0, 1.0));
    vec3 waterBody = deepSea + sssCol * crestFactor * (0.52 + backLit * 0.72) * (0.55 + detailAtten * 0.45);

    col = mix(waterBody, skyRefl * 0.84, fresnel * 0.88);

    // Dual-lobe Makoto Shinkai diamond sun-glitter across tilted wave facets
    float RdotS = max(dot(R, sunDir), 0.0);
    float specDiamond = pow(RdotS, 340.0);
    float specGold = pow(RdotS, 34.0);
    float specWarm = pow(RdotS, 8.0);
    float glitterPath = exp(-abs(warpP.x - sunPos.x) * (2.2 + depth * 2.2)) * (0.35 + 0.65 * crestFactor);
    float sparkle = 0.6 + 0.4 * noise(worldXZ * 14.0 + vec2(0.0, uTime * 2.4));
    col += vec3(1.0, 0.96, 0.82) * specDiamond * 4.2 * (0.55 + detailAtten * 0.75);
    col += vec3(1.0, 0.76, 0.34) * specGold * (1.05 + glitterPath * 1.1) * sparkle;
    col += vec3(1.0, 0.50, 0.20) * specWarm * (0.22 + glitterPath * 0.75);

    // Shimmering golden sun-road gliding toward the viewer across the swell
    float road = exp(-abs(warpP.x - sunPos.x) * (3.6 + depth * 3.2));
    float roadBreak = smoothstep(0.28, 0.72, noise(vec2(worldXZ.x * 4.2, worldXZ.y * 8.5 + uTime * 1.6)));
    col += vec3(1.0, 0.64, 0.20) * road * (0.36 + roadBreak * 0.85) * (0.40 + depth * 0.60);

    // Delicate backlit golden seafoam micro-edge on the highest foreground wave crests
    float foamMask = smoothstep(0.112, 0.142, hC) * detailAtten * (0.55 + 0.45 * noise(worldXZ * 9.0));
    col += vec3(1.0, 0.86, 0.68) * foamMask * 0.34;

    // Ripple-broken mirrored island silhouettes just below the horizon
    float rippleShift = sin(uv.y * 210.0 + uTime * 2.6) * 0.0026 * smoothstep(0.0, 0.07, depth);
    float islMirror = islandChain(vec2(uv.x + rippleShift, 2.0 * horizon - uv.y), horizon);
    col = mix(col, vec3(0.14, 0.07, 0.18), islMirror * exp(-depth * 16.0) * 0.52);

    // Warm horizon haze reflection blend
    float hHaze = exp(-depth * 18.0);
    col = mix(col, vec3(1.0, 0.66, 0.30), hHaze * 0.26);
  }

  float vig = 1.0 - dot((uv - 0.5) * vec2(0.82, 0.92), (uv - 0.5) * vec2(0.82, 0.92)) * 0.58;
  col = acesToneMap(col * vig * 1.18);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 4. HISTORY — Obsidian-Gold Cosmic Astrolabe Sky + Layered Acropolis Ridge
// ----------------------------------------------------------------------------
const SHADER_HISTORY = `${COMMON_GLSL}
void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 m = uMouse * 0.5;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 center = vec2(0.0, 0.17) + m * 0.035;
  vec2 dp = p - center;
  float dist = length(dp);
  float ang = atan(dp.y, dp.x);

  // Subtle swirling time-vortex warp when clicked
  float warpCurve = uWarp * uWarp;
  float swirl = warpCurve * 2.2 * exp(-dist * 1.8);
  mat2 sRot = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl));
  vec2 nebP = sRot * dp;

  // Multi-octave silky obsidian-indigo to champagne-gold cosmic veil
  vec2 q = vec2(
    fbm(nebP * 2.1 + vec2(0.0, uTime * 0.028)),
    fbm(nebP * 2.1 + vec2(5.2, 1.3) - vec2(uTime * 0.022, 0.0))
  );
  float n = fbm(nebP * 2.5 + q * 1.9 + vec2(uTime * 0.018, -uTime * 0.014));
  float fineVeil = fbm(nebP * 5.4 - q * 1.3);

  // Museum-grade dark obsidian-navy crown transitioning into warm antique bronze horizon
  vec3 topSky = vec3(0.024, 0.022, 0.052);
  vec3 midSky = vec3(0.095, 0.056, 0.042);
  vec3 lowGlow = vec3(0.24, 0.125, 0.052);
  vec3 col = mix(lowGlow, midSky, smoothstep(0.18, 0.56, uv.y));
  col = mix(col, topSky, smoothstep(0.48, 0.96, uv.y));

  // Silky antique gold & burnished amber cosmic nebula ribbons
  vec3 goldNeb = mix(vec3(0.42, 0.20, 0.08), vec3(0.98, 0.76, 0.40), clamp(n * 1.25 + fineVeil * 0.25, 0.0, 1.0));
  col += goldNeb * pow(n, 1.55) * (0.42 + uEnergy * 0.24 + warpCurve * 0.35) * smoothstep(0.98, 0.18, uv.y);

  // Refined champagne cathedral rays radiating softly from the astrolabe center
  float raysA = 0.5 + 0.5 * sin(ang * 8.0 + uTime * (0.16 + warpCurve * 2.8));
  float raysB = 0.5 + 0.5 * cos(ang * 14.0 - uTime * (0.12 + warpCurve * 2.1));
  float rayMask = pow(raysA * 0.55 + raysB * 0.45, 2.8) * exp(-dist * 2.15);
  col += vec3(1.0, 0.84, 0.52) * rayMask * (0.24 + uEnergy * 0.18 + warpCurve * 0.36);

  // Subtle concentric astrolabe celestial halo rings in the sky
  float haloRing1 = exp(-pow((dist - 0.26) * 42.0, 2.0)) * 0.14;
  float haloRing2 = exp(-pow((dist - 0.41) * 55.0, 2.0)) * 0.09;
  col += vec3(1.0, 0.86, 0.58) * (haloRing1 + haloRing2) * (0.75 + uEnergy * 0.45);

  // Warm incandescent champagne core behind the chronometer
  col += vec3(1.0, 0.88, 0.60) * exp(-dist * 4.4) * (0.46 + uEnergy * 0.24 + warpCurve * 0.48);

  // Multi-tier crisp classical night starfield (higher sky)
  float starFade = smoothstep(0.26, 0.72, uv.y);
  col += vec3(1.0, 0.94, 0.82) * starLayer(p + m * 0.02, 22.0, 0.915, uTime) * 0.82 * starFade;
  col += vec3(0.95, 0.82, 0.60) * starLayer(p * 1.25 - m * 0.025 + 7.1, 38.0, 0.935, uTime) * 0.48 * starFade;

  // Distant hazy Aegean mountain range behind the Acropolis
  float farRidge = 0.295 + 0.032 * sin(p.x * 2.4 - 0.6) + 0.018 * cos(p.x * 5.2 + 0.8) + 0.01 * fbm(vec2(p.x * 4.5, 2.0));
  if (uv.y < farRidge) {
    float fEdge = smoothstep(farRidge, farRidge - 0.012, uv.y);
    vec3 farCol = mix(vec3(0.16, 0.095, 0.068), vec3(0.065, 0.038, 0.032), clamp((farRidge - uv.y) * 5.5, 0.0, 1.0));
    col = mix(col, farCol, fEdge * 0.86);
  }

  // Grounded limestone Acropolis hill silhouette with warm golden crest rim
  float hillH = 0.245 + 0.022 * sin(p.x * 3.1 + 1.15) + 0.011 * fbm(vec2(p.x * 6.5, 1.0));
  if (uv.y < hillH) {
    float edge = smoothstep(hillH, hillH - 0.012, uv.y);
    vec3 hillCol = mix(vec3(0.12, 0.065, 0.036), vec3(0.016, 0.010, 0.009), clamp((hillH - uv.y) * 5.2, 0.0, 1.0));
    col = mix(col, hillCol, edge);
    float crest = exp(-pow((hillH - uv.y) * 120.0, 2.0));
    col += vec3(0.95, 0.68, 0.32) * crest * 0.26;
  }

  float vig = 1.0 - dot((uv - 0.5) * vec2(0.84, 0.90), (uv - 0.5) * vec2(0.84, 0.90)) * 0.72;
  col = acesToneMap(col * vig * 1.14);
  gl_FragColor = vec4(col, 1.0);
}
`

// ----------------------------------------------------------------------------
// 5. COURAGE — Volcanic Crimson Dawn + Flowing Quicksand Dunes + Fire Cloud Sea
// ----------------------------------------------------------------------------
const SHADER_COURAGE = `${COMMON_GLSL}
// Organic wind-eddy vector that shifts direction randomly across space and time
vec2 sandEddyFlow(vec2 p, float t, vec2 m) {
  float a1 = fbm(p * 2.2 + vec2(t * 0.12, -t * 0.09)) * 6.28318;
  float a2 = fbm(p * 4.5 + vec2(-t * 0.16, t * 0.14) + 3.7) * 6.28318;
  vec2 v1 = vec2(cos(a1), sin(a1));
  vec2 v2 = vec2(cos(a2), sin(a2));
  return v1 * 0.22 + v2 * 0.12 + m * 0.14;
}

// Wind-sculpted randomly flowing sand heightfield across the dune slopes
float sandDuneField(vec2 p, float t, vec2 m) {
  vec2 eddy = sandEddyFlow(p, t, m);
  vec2 q = vec2(
    fbm(p * 3.8 + eddy * 1.4 + vec2(sin(t * 0.21) * 0.35, cos(t * 0.17) * 0.35)),
    fbm(p * 3.8 + vec2(4.1, 2.7) - eddy * 1.2 + vec2(cos(t * 0.19) * 0.35, sin(t * 0.23) * 0.35))
  );
  float streams = fbm(p * 4.6 + q * 1.85 + eddy * 1.3);
  // Curving wind-carved sand ripples modulated by randomized gusts
  float ripplePhase = p.x * 44.0 + p.y * 18.0 + q.x * 8.2 + q.y * 5.4 + sin(t * 0.65 + q.x * 3.0) * 1.8;
  float ripples = 0.5 + 0.5 * sin(ripplePhase);
  ripples = ripples * ripples;
  float microRipple = 0.5 + 0.5 * sin(p.x * 86.0 - p.y * 36.0 + q.y * 7.0 - q.x * 4.5 + t * 1.2);
  return streams * 0.62 + ripples * 0.28 + microRipple * 0.10;
}

vec3 shadeFlowingSandMountain(vec2 p, float uvY, float ridge, float t, vec2 m, float energy) {
  float eps = 0.0045;
  float hC = sandDuneField(p, t, m);
  float hL = sandDuneField(p - vec2(eps, 0.0), t, m);
  float hR = sandDuneField(p + vec2(eps, 0.0), t, m);
  float hT = sandDuneField(p + vec2(0.0, eps), t, m);
  float hB = sandDuneField(p - vec2(0.0, eps), t, m);

  // Soft matte dune micro-normal
  vec3 N = normalize(vec3((hL - hR) * 3.2, (hB - hT) * 3.2, 0.42));
  vec3 L = normalize(vec3(0.45, 0.72, 0.52));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Matte velvety sand diffuse + warm wrap lighting
  float NdotL = dot(N, L);
  float diffuse = clamp((NdotL + 0.35) / 1.35, 0.0, 1.0);
  float slopeLit = smoothstep(-0.14, 0.24, p.x + 0.05) * 0.45 + 0.55;

  // Desert quicksand palette: deep volcanic plum shadow -> terracotta -> sunlit amber -> pale gold sand
  vec3 shadowSand = vec3(0.11, 0.042, 0.058);
  vec3 midSand = vec3(0.56, 0.23, 0.14);
  vec3 litSand = vec3(0.95, 0.64, 0.32);
  vec3 paleGold = vec3(1.0, 0.88, 0.62);

  float shade = clamp(diffuse * slopeLit * (0.72 + hC * 0.48), 0.0, 1.0);
  vec3 col = mix(shadowSand, midSand, smoothstep(0.08, 0.48, shade));
  col = mix(col, litSand, smoothstep(0.42, 0.85, shade));

  // Multi-directional randomly swirling granular sand layers (no uniform conveyor belt)
  vec2 eddy = sandEddyFlow(p * 1.4, t, m);
  vec2 warpA = eddy * 42.0 + vec2(sin(t * 0.7 + p.y * 8.0), cos(t * 0.6 + p.x * 7.0)) * 6.0;
  vec2 warpB = vec2(-eddy.y, eddy.x) * 34.0 + vec2(cos(t * 0.85 - p.x * 9.0), sin(t * 0.75 + p.y * 6.0)) * 5.5;
  float g1 = hash21(floor(p * 240.0 + warpA + vec2(t * 7.5, -t * 5.2)));
  float g2 = hash21(floor(p * 290.0 + warpB + vec2(-t * 6.8, t * 8.4)));
  float g3 = hash21(floor(p * 210.0 - warpA * 0.7 + vec2(t * 4.2, t * 6.1)));
  float grainNoise = (g1 + g2 + g3) * 0.3333;
  col *= 0.88 + grainNoise * 0.24;

  // Randomly drifting glittering quartz grains catching sunlight from 3 independent swirling streams
  float s1 = smoothstep(0.972, 0.998, g1) * (0.5 + 0.5 * sin(t * 8.5 + g2 * 35.0));
  float s2 = smoothstep(0.972, 0.998, g2) * (0.5 + 0.5 * cos(t * 9.8 + g3 * 42.0));
  float s3 = smoothstep(0.974, 0.998, g3) * (0.5 + 0.5 * sin(t * 7.2 + g1 * 29.0));
  float glint = clamp(s1 + s2 + s3, 0.0, 1.4);
  col += paleGold * glint * smoothstep(0.32, 0.84, shade) * (0.85 + energy * 0.45);

  // Soft velvet grazing-angle dust sheen
  float rimDust = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  col += vec3(0.96, 0.58, 0.28) * rimDust * 0.24;

  // Sunlit razor-sharp sand ridge crest with swirling golden dust
  float ridgeDist = ridge - uvY;
  float crestRim = smoothstep(0.022, 0.0, ridgeDist);
  float blowingSand = fbm(vec2(p.x * 12.0 + eddy.x * 4.5, uvY * 26.0 + eddy.y * 4.5));
  col += paleGold * crestRim * (0.75 + blowingSand * 0.55 + energy * 0.35);

  return col;
}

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

  // Flowing quicksand dune peaks rising out of the cloud sea
  float peak1 = 0.52 - abs(p.x - 0.02) * 0.60 + 0.045 * fbm(vec2(p.x * 7.0, 1.2));
  float peak2 = 0.44 - abs(p.x + 0.28) * 0.54 + 0.035 * fbm(vec2(p.x * 8.5 + 3.0, 2.0));
  float peak3 = 0.42 - abs(p.x - 0.32) * 0.52 + 0.035 * fbm(vec2(p.x * 8.0 + 7.0, 3.0));
  float ridge = max(peak1, max(peak2, peak3));

  // Wind-blown golden sand wisps lifting just above the dune crests
  float aboveRidge = uv.y - ridge;
  if (aboveRidge > 0.0 && aboveRidge < 0.07) {
    float wisp = fbm(vec2(p.x * 9.0 - uTime * 1.15, aboveRidge * 28.0));
    float wispMask = exp(-aboveRidge * 38.0) * smoothstep(0.32, 0.78, wisp);
    col += vec3(1.0, 0.76, 0.42) * wispMask * (0.42 + uEnergy * 0.25);
  }

  if (uv.y < ridge + 0.005) {
    vec3 peakCol = shadeFlowingSandMountain(p, uv.y, ridge, uTime, m, uEnergy);
    col = mix(col, peakCol, smoothstep(ridge + 0.004, ridge - 0.004, uv.y));
  }

  // Towering volumetric sea of fire-lit clouds rolling across the lower half
  float cloudZone = smoothstep(0.50, 0.14, uv.y);
  if (cloudZone > 0.001) {
    vec2 clUv = vec2(p.x * 2.1 - uTime * 0.06 + m.x * 0.2, uv.y * 4.5);
    float q = fbm(clUv);
    float c = fbm(clUv * 1.45 + vec2(q * 1.3, -uTime * 0.03));
    float density = smoothstep(0.32, 0.80, c) * cloudZone;

    vec3 darkBase = vec3(0.09, 0.025, 0.075);
    vec3 crimsonMid = vec3(0.68, 0.16, 0.18);
    vec3 goldCrest = vec3(1.0, 0.76, 0.36);

    float lightFactor = clamp(exp(-sunDist * 2.1) * 0.8 + c * 0.5, 0.0, 1.0);
    vec3 cloudCol = mix(darkBase, crimsonMid, smoothstep(0.2, 0.65, lightFactor));
    cloudCol = mix(cloudCol, goldCrest, smoothstep(0.62, 1.0, lightFactor) * (0.85 + uEnergy * 0.3));
    col = mix(col, cloudCol, density * 0.82);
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
      uZoom: WebGLUniformLocation | null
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
      uZoom: gl.getUniformLocation(program, 'uZoom'),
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
    render(time: number, energy: number, pointerX: number, pointerY: number, warp: number, zoom = 1) {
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
      if (active.uZoom) gl.uniform1f(active.uZoom, zoom)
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
