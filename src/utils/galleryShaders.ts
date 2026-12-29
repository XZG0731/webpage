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
// 1. NATURE — Relativistic Schwarzschild Black Hole (XCodeBest style)
// ----------------------------------------------------------------------------
const SHADER_NATURE = `
precision highp float;

varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uEnergy;
uniform float uWarp;

const float DISK_IN = 2.6;
const float DISK_OUT = 10.0;
const float CAM_DIST = 26.0;
const float FOCAL = 1.4;
const int STEPS = 110;
const float BH_SEED = 42.0;

const vec3 TINT_A = vec3(0.349, 0.859, 0.933); // cyan  #59dbee
const vec3 TINT_B = vec3(0.988, 0.451, 0.749); // pink  #fc73bf
const vec3 TINT_C = vec3(0.420, 0.298, 1.000); // purple #6b4cff

// Simplex 3D noise (Ashima Arts / Ian McEwan)
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float bhHash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Accretion disk emission + opacity where a bent ray crosses the disk plane
vec4 diskShade(vec3 hit, vec3 rd, float tNow) {
  float hr = length(hit.xz);
  float ang = atan(hit.z, hit.x);

  // Keplerian differential rotation shears the noise into orbital streaks
  float omega = 2.8 * pow(hr, -1.5);
  float sa = ang + tNow * omega;

  // Log-polar sampling, three octaves: broad ribbons -> streaks -> fine grit
  vec3 np = vec3(cos(sa) * 1.15, sin(sa) * 1.15, log(hr) * 4.6 + BH_SEED);
  float n = 0.52 * snoise(np)
          + 0.31 * snoise(np * vec3(2.3, 2.3, 2.7))
          + 0.17 * snoise(np * vec3(5.1, 5.1, 5.6));
  n = clamp(0.5 + 0.5 * n, 0.0, 1.0);
  float streak = 0.25 + 0.75 * pow(n, 2.2);

  // Orbiting hot spots
  float clump = smoothstep(0.74, 0.95, n);

  // Density: soft inner/outer edges, thinning outward
  float fade = smoothstep(DISK_IN, DISK_IN + 1.0, hr)
             * (1.0 - smoothstep(6.0, DISK_OUT, hr));
  float density = fade * pow(DISK_IN / hr, 1.7);

  // Temperature ramp: cool-white rim -> cyan/pink body -> deep-purple trails
  float t = clamp((hr - DISK_IN) / (DISK_OUT - DISK_IN), 0.0, 1.0);
  vec3 brand = mix(TINT_A, TINT_B, 0.54 + 0.46 * sin(ang - tNow * 0.05));
  vec3 inner = vec3(1.0, 0.97, 1.0);
  vec3 outer = mix(brand, TINT_C, 0.70);
  vec3 base = mix(inner, brand, smoothstep(0.02, 0.35, t));
  base = mix(base, outer, smoothstep(0.40, 0.95, t));

  // Relativistic Doppler beaming
  vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
  float dop = dot(tangent, normalize(rd));
  float beam = pow(clamp(1.0 - 0.62 * dop, 0.4, 2.2), 3.0);
  base = mix(base, TINT_A, clamp(-dop * 0.36, 0.0, 0.36));
  base = mix(base, mix(TINT_B, TINT_C, 0.35), clamp(dop * 0.38, 0.0, 0.38));

  // Slow stochastic flicker
  float flick = 0.93 + 0.07 * sin(tNow * 0.9 + sin(tNow * 0.37) * 2.2);

  float e = density * streak * beam * flick * (1.0 + 0.9 * clump) * (1.0 + uEnergy * 0.12);
  return vec4(base * e * 1.4, clamp(e * 1.5, 0.0, 1.0));
}

// Lensed background twinkling starfield
vec3 bhStarLayer(vec2 sc, float scale, float threshold, float sharp, float tNow) {
  vec2 cell = floor(sc * scale);
  vec2 cuv = fract(sc * scale);
  float sh = bhHash21(cell + floor(BH_SEED));
  vec2 spos = vec2(bhHash21(cell + 7.13), bhHash21(cell + 3.71));
  float sd = length(cuv - spos);
  float star = step(threshold, sh) * exp(-sd * sd * sharp);
  float tw = 0.6 + 0.4 * sin(tNow * (0.3 + sh * 2.0) + sh * 41.0);
  vec3 tintC = mix(TINT_A, TINT_B, 0.15 + bhHash21(cell + 11.7) * 0.55);
  tintC = mix(vec3(0.86, 0.90, 1.0), tintC, 0.45);
  return tintC * star * tw;
}

vec3 bhBackground(vec3 dir, float tNow) {
  vec3 d = normalize(dir);
  vec2 sc = vec2(atan(d.z, d.x) * 3.2, asin(clamp(d.y, -1.0, 1.0)) * 6.4);

  vec3 col = bhStarLayer(sc, 14.0, 0.92, 380.0, tNow) * 0.6;
  col += bhStarLayer(sc + 17.3, 31.0, 0.80, 520.0, tNow) * 0.22;

  // Structured nebula split across cyan/pink + touch of purple
  float nn = snoise(d * 2.3 + BH_SEED) * 0.5 + 0.5;
  float nn2 = snoise(d * 5.9 - BH_SEED) * 0.5 + 0.5;
  vec3 nebula = mix(TINT_A, TINT_B, clamp(0.54 + 0.76 * d.x, 0.0, 1.0));
  nebula = mix(nebula, TINT_C, 0.18);
  col += nebula * 0.050 * nn * nn * (0.5 + 0.5 * nn2);

  return col;
}

void main() {
  float tNow = uTime + 8.0;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 center = vec2(0.0, 0.02);
  vec2 sp = (vUv - 0.5) * vec2(aspect, 1.0) - center;

  // Camera orbits the black hole smoothly toward the pointer
  float az = uMouse.x * 0.20;
  float el = 0.115 - uMouse.y * 0.05;
  vec3 ro = CAM_DIST * vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * FOCAL + right * sp.x + up * sp.y);

  // Advance analytically to r=15 sphere
  vec3 pos = ro;
  float b = dot(ro, rd);
  float disc = b * b - (dot(ro, ro) - 225.0);
  if (disc > 0.0) {
    float tEnter = -b - sqrt(disc);
    if (tEnter > 0.0) pos = ro + rd * tEnter;
  }

  // Conserved angular momentum of the incoming ray
  vec3 hv = cross(pos, rd);
  float h2 = dot(hv, hv);

  vec3 vel = rd;
  vec3 col = vec3(0.0);
  float through = 1.0;
  bool captured = false;

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);

    if (r < 1.0) { captured = true; break; }
    if (r > 15.5 && dot(pos, vel) > 0.0) break;

    float dt = clamp(0.30 * (r - 1.0), 0.04, 0.8);

    // Schwarzschild null-geodesic bending
    vel += (-1.5 * h2 * pos / (r2 * r2 * r)) * dt;
    vec3 next = pos + vel * dt;

    // Disk plane crossing
    if (pos.y * next.y < 0.0) {
      vec3 hit = mix(pos, next, pos.y / (pos.y - next.y));
      float hr = length(hit.xz);
      if (hr > DISK_IN && hr < DISK_OUT) {
        vec4 e = diskShade(hit, vel, tNow);
        col += e.rgb * through;
        through *= 1.0 - e.a;
        if (through < 0.03) break;
      }
    }
    pos = next;
  }

  if (!captured) col += bhBackground(vel, tNow) * through;

  // Analytic bloom halo (faded out inside the event horizon shadow)
  vec2 hp = sp * vec2(1.0, 1.9);
  float halo = exp(-length(hp) * 3.2) * 0.10 + exp(-length(hp) * 7.5) * 0.09;
  vec3 brandHalo = mix(mix(TINT_A, TINT_B, 0.55), TINT_C, 0.18);
  col += brandHalo * halo * smoothstep(0.10, 0.17, length(sp)) * (1.0 + uEnergy * 0.15);

  // Filmic tonemap
  col = 1.0 - exp(-col * 1.7);

  // Subtle photographic grain + dither
  col *= 0.94 + 0.12 * bhHash21(gl_FragCoord.xy * 0.71);
  col += (bhHash21(gl_FragCoord.xy) - 0.5) * 0.004;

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
    fresnel = clamp(mix(0.18, 0.96, fresnel), 0.0, 1.0);

    // Reflected twilight sky & golden clouds along wave-tilted ray
    vec2 reflP = vec2(warpP.x + N.x * (0.35 + depth * 0.55), max(0.002, abs(warpP.y) * 1.15 + N.z * 0.28));
    vec2 reflUv = vec2(uv.x, clamp(horizon + reflP.y, horizon, 1.0));
    vec3 skyRefl = renderSunsetSky(reflUv, reflP, uTime, m);

    // Deep twilight ocean water body + backlit golden-amber subsurface scattering (SSS) in wave crests
    vec2 sunPos = vec2(0.02, 0.08) + m * 0.04;
    vec3 sunDir = normalize(vec3(sunPos.x, sunPos.y + 0.06, 1.22));
    vec3 deepSea = mix(vec3(0.045, 0.055, 0.155), vec3(0.015, 0.022, 0.072), depth);
    float backLit = pow(max(dot(V, -sunDir), 0.0), 2.5);
    float crestFactor = smoothstep(0.045, 0.125, hC);
    vec3 sssCol = mix(vec3(0.14, 0.36, 0.44), vec3(0.95, 0.48, 0.22), clamp(backLit * 1.4, 0.0, 1.0));
    vec3 waterBody = deepSea + sssCol * crestFactor * (0.48 + backLit * 0.65) * (0.55 + detailAtten * 0.45);

    col = mix(waterBody, skyRefl * 0.92, fresnel);

    // Dual-lobe Makoto Shinkai diamond sun-glitter across tilted wave facets
    float RdotS = max(dot(R, sunDir), 0.0);
    float specDiamond = pow(RdotS, 340.0);
    float specGold = pow(RdotS, 34.0);
    float specWarm = pow(RdotS, 8.0);
    col += vec3(1.0, 0.96, 0.82) * specDiamond * 3.4 * (0.55 + detailAtten * 0.75);
    col += vec3(1.0, 0.76, 0.38) * specGold * 0.88;
    col += vec3(1.0, 0.52, 0.26) * specWarm * 0.24;

    // Delicate backlit golden seafoam micro-edge on the highest foreground wave crests
    float foamMask = smoothstep(0.112, 0.142, hC) * detailAtten * (0.55 + 0.45 * noise(worldXZ * 9.0));
    col += vec3(1.0, 0.86, 0.68) * foamMask * 0.32;

    // Warm horizon haze reflection blend
    float hHaze = exp(-depth * 15.0);
    col = mix(col, vec3(1.0, 0.74, 0.42), hHaze * 0.36);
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
