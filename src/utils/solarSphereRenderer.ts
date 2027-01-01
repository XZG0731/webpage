/**
 * Per-pixel WebGL procedural sphere renderer for the solar-system orrery.
 *
 * 3D noise is evaluated directly on the sphere normal: no longitude seam, no
 * polar pinching, bump-mapped relief from screen-space height derivatives,
 * separate drifting cloud decks, specular oceans, terminator softening, and
 * wavelength-tinted atmospheric limb scattering.
 */

import { getEarthCloudMap, getEarthSurfaceMap } from './solarMaps'

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const FRAG_SRC = `
#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

#define PI 3.141592653589793

uniform vec2 u_res;
uniform float u_r;
uniform float u_body;
uniform float u_spin;
uniform vec2 u_light;
uniform float u_time;
uniform float u_detail;
uniform float u_tilt;
uniform float u_seed;
uniform float u_bandFreq;
uniform float u_bandAmp;
uniform float u_bandWarp;
uniform float u_bumpStrength;
uniform float u_specMask;
uniform float u_shininess;
uniform vec3 u_atmo;
uniform float u_atmoStrength;
uniform vec3 u_palette[5];
uniform sampler2D u_craterMap;
uniform float u_hasCraters;
uniform sampler2D u_surfaceMap;
uniform sampler2D u_cloudMap;
uniform float u_hasEarthMap;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}

float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s / 0.875;
}

float fbm4(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s / 0.9375;
}

float ridged3(vec3 p) {
  float s = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(2.0 * vnoise(p) - 1.0);
    s += a * n * n;
    p = p * 2.11 + vec3(5.3, 2.1, 7.7);
    a *= 0.5;
  }
  return s / 0.9625;
}

// Compact two-channel domain warp (keeps shader compilation fast)
vec2 warp2(vec3 p, float scale, float seed) {
  return vec2(
    fbm3(p * scale + vec3(seed, 1.3, 4.7)),
    fbm3(p * scale + vec3(9.2, seed, 2.8))
  ) - 0.5;
}

vec3 ramp5(float t) {
  t = clamp(t, 0.0, 1.0);
  if (t < 0.25) return mix(u_palette[0], u_palette[1], t * 4.0);
  if (t < 0.5) return mix(u_palette[1], u_palette[2], (t - 0.25) * 4.0);
  if (t < 0.75) return mix(u_palette[2], u_palette[3], (t - 0.5) * 4.0);
  return mix(u_palette[3], u_palette[4], (t - 0.75) * 4.0);
}

vec2 sphereUV(vec3 s) {
  return vec2(atan(s.z, s.x) / (2.0 * PI) + 0.5, asin(clamp(s.y, -1.0, 1.0)) / PI + 0.5);
}

float craterRelief(vec3 s) {
  return (texture2D(u_craterMap, sphereUV(s)).r - 0.5) * u_hasCraters * 0.62;
}

// Returns rgb = albedo, a = height for bump lighting
vec4 surface(vec3 s, float lat, float lon, vec3 L) {
  float abl = abs(lat);
  vec2 w = warp2(s, 2.2, u_seed);
  float flow = u_time * 0.015;

  // Shared turbulent field for all banded atmospheres
  vec3 bp = vec3(s.x * 2.5 + w.x * 0.75, (s.y + w.y * 0.14) * u_bandFreq * 0.44, s.z * 2.5 + flow);
  float turb = fbm4(bp);
  float fine = fbm3(vec3(s.x * 8.5, s.y * u_bandFreq * 1.35, s.z * 8.5) + vec3(w, 0.0) * 1.2);
  float micro = vnoise(vec3(s.x * 24.0, s.y * u_bandFreq * 2.6, s.z * 24.0) + vec3(w, flow));
  float latW = s.y + (turb - 0.5) * u_bandWarp + 0.014 * sin(lon * 7.0 + s.y * 16.0 + turb * 3.0);
  float band = 0.5
    + u_bandAmp * sin(latW * u_bandFreq + w.x * 1.65)
    + 0.12 * sin(latW * u_bandFreq * 2.25 + turb * 2.5)
    + 0.055 * sin(latW * u_bandFreq * 4.8 - fine * 2.4)
    + 0.08 * (fine - 0.5);

  // ---- SUN: photosphere granulation, supergranule web, umbra/penumbra sunspots & faculae ----
  if (u_body < 0.5) {
    float boil = u_time * 0.042;
    float granule = fbm4(s * 30.0 + vec3(boil, -boil * 0.55, boil * 0.35));
    float cells = ridged3(s * 42.0 + vec3(-boil * 0.9, boil * 0.7, 0.0));
    float fineCells = vnoise(s * 88.0 + vec3(boil * 1.5, 0.0, -boil));
    float macro = fbm4(s * 4.8 + vec3(w, boil * 0.28));
    float superNet = ridged3(s * 11.5 + vec3(boil * 0.25, -boil * 0.2, 0.0));
    float lum = granule * 0.38 + cells * 0.20 + fineCells * 0.14 + macro * 0.28;
    lum += (superNet - 0.5) * 0.12;

    float spotField = fbm3(s * 5.6 + vec3(w, 0.0) * 0.75);
    float latBelt = 1.0 - smoothstep(0.42, 0.82, abl);
    float spot = smoothstep(0.34, 0.24, spotField) * latBelt;
    float penumbra = smoothstep(0.45, 0.30, spotField) * latBelt;
    float faculae = smoothstep(0.44, 0.54, spotField) * (1.0 - smoothstep(0.54, 0.66, spotField)) * latBelt;
    float penFibers = 0.65 + 0.35 * sin(atan(s.y, s.x) * 28.0 + fineCells * 10.0);

    lum = mix(lum, lum * (0.56 * penFibers), (penumbra - spot) * 0.82);
    lum = mix(lum, 0.07, spot * 0.96);
    vec3 col = ramp5(lum);
    col += vec3(0.34, 0.22, 0.05) * smoothstep(0.58, 0.78, macro) * (1.0 - spot);
    col += vec3(0.42, 0.32, 0.14) * faculae * (0.55 + 0.45 * cells);
    return vec4(col, lum);
  }

  // ---- ROCKY WORLDS: MERCURY / MARS ---------------------------------------
  if (u_body < 1.5 || (u_body > 3.5 && u_body < 4.5)) {
    vec3 rockP = s * (u_body < 1.5 ? 3.8 : 3.3) + vec3(w, 0.0) * 0.42;
    float rock = fbm4(rockP);
    float ridge = ridged3(s * (u_body < 1.5 ? 10.5 : 8.5) + vec3(w, 0.0) * 0.35);
    float dust = fbm4(s * 14.0 + vec3(w, 0.0));
    float microGrain = vnoise(s * 68.0);
    float craters = craterRelief(s);
    // Procedural micro-craters for crisp close-up detail
    float microPit = smoothstep(0.75, 0.90, vnoise(s * 48.0 + vec3(u_seed))) * 0.045;
    float v = clamp(rock * 0.56 + dust * 0.22 + ridge * 0.14 + craters * 0.62 - microPit * 0.4, 0.0, 1.0);
    vec3 col = ramp5(v);
    float h = rock * 0.36 + ridge * 0.14 + dust * 0.08 + craters - microPit + (microGrain - 0.5) * 0.018;

    if (u_body > 3.5) {
      // Mars: dark basaltic maria (Syrtis Major / Acidalia), ochre dust dunes, Valles Marineris, Olympus Mons & spiral CO2 ice caps
      float dark = smoothstep(0.56, 0.32, turb * 0.72 + rock * 0.28);
      col = mix(col, vec3(0.24, 0.12, 0.095), dark * 0.68);
      // Wind-blown aeolian dust streaks
      float aeolian = fbm3(vec3(s.x * 16.0 + w.x * 2.0, s.y * 6.5, s.z * 16.0));
      col = mix(col, vec3(0.90, 0.56, 0.33), smoothstep(0.58, 0.82, aeolian) * 0.22 * (1.0 - dark * 0.5));
      // Valles Marineris rift canyon with crisp terraced rim
      float canyonWave = lat + 0.13 + 0.065 * sin(lon * 3.0) + 0.024 * sin(lon * 7.0) + (dust - 0.5) * 0.02;
      float canyon = exp(-pow(canyonWave / 0.028, 2.0)) * smoothstep(0.05, 0.55, sin(lon * 1.25 + 0.7));
      float canyonRim = exp(-pow((abs(canyonWave) - 0.036) / 0.014, 2.0)) * smoothstep(0.05, 0.55, sin(lon * 1.25 + 0.7));
      col = mix(col, vec3(0.20, 0.085, 0.06), canyon * 0.58);
      col = mix(col, vec3(0.86, 0.54, 0.34), canyonRim * 0.24);
      h -= canyon * 0.16;
      h += canyonRim * 0.035;
      // Olympus Mons shield volcano + caldera
      float olyAng = acos(clamp(dot(s, normalize(vec3(0.62, 0.28, 0.73))), -1.0, 1.0));
      float shield = exp(-pow(olyAng / 0.19, 2.0));
      float caldera = exp(-pow(olyAng / 0.032, 2.0));
      col = mix(col, vec3(0.84, 0.48, 0.30), shield * 0.38);
      col = mix(col, vec3(0.34, 0.15, 0.10), caldera * 0.45);
      h += shield * 0.24 - caldera * 0.09;
      // Spiral-troughed polar ice caps
      float iceEdge = 1.28 + (dust - 0.5) * 0.16 + 0.03 * sin(lon * 5.0);
      float iceMask = smoothstep(iceEdge, iceEdge + 0.075, abl);
      float spiralTrough = 0.5 + 0.5 * sin(lon * 3.0 + abl * 44.0 + dust * 4.0);
      vec3 iceCol = mix(vec3(0.76, 0.64, 0.56), vec3(0.97, 0.95, 0.93), smoothstep(0.18, 0.65, spiralTrough));
      col = mix(col, iceCol, iceMask * 0.93);
      h += iceMask * (0.04 + 0.025 * spiralTrough);
    } else {
      // Mercury: bright crater ray systems, smooth volcanic plains & lobate tectonic scarps
      float rays = smoothstep(0.54, 0.80, fine) * smoothstep(0.02, 0.16, craters);
      col += vec3(0.20, 0.19, 0.18) * rays;
      float scarp = smoothstep(0.78, 0.92, ridge) * 0.06;
      col = mix(col, u_palette[1], scarp * 1.8);
      h += scarp * 0.55;
    }
    return vec4(col, h);
  }

  // ---- VENUS: Y-shaped super-rotating sulfuric acid chevrons & polar dipole ----
  if (u_body < 2.5) {
    float chevron = sin(lon * 1.0 + abl * 4.6 + flow * 1.6) * 0.11 + sin(lon * 2.0 - abl * 6.0 + flow * 1.1) * 0.045;
    float deck = fbm4(vec3(s.x * 2.3 + flow * 1.3, (s.y + chevron) * 9.8, s.z * 2.3 - flow * 1.3) + vec3(w, 0.0) * 0.85);
    float streak = fbm4(vec3(s.x * 4.8 + flow, s.y * 26.0 + chevron * 9.0, s.z * 4.8 - flow) + vec3(w, 0.0));
    float silk = vnoise(vec3(s.x * 16.0, s.y * 42.0 + chevron * 12.0, s.z * 16.0));
    float v = clamp(deck * 0.54 + streak * 0.30 + silk * 0.08 + 0.08 * sin(s.y * 24.0 + w.x * 5.2), 0.0, 1.0);
    vec3 col = ramp5(v);
    // Bright polar collar & soft dipole haze
    float polarCollar = smoothstep(0.76, 1.14, abl);
    float dipole = 0.5 + 0.5 * cos(lon * 2.0 + flow * 3.0);
    col = mix(col, vec3(0.99, 0.94, 0.79), polarCollar * (0.34 + 0.14 * dipole));
    return vec4(col, v * 0.16 + streak * 0.05);
  }

  // ---- EARTH: real coastlines, mountain bump, sun-offset cloud shadows & cloud relief ----
  if (u_body < 3.5) {
    vec2 uv = sphereUV(s);
    vec4 geo = texture2D(u_surfaceMap, uv);
    float ridge = ridged3(s * 12.0 + vec3(w, 0.0) * 0.35);
    float fineRelief = fbm3(s * 34.0);
    float land = mix(smoothstep(0.50, 0.54, fbm4(s * 1.95 + vec3(w, 0.0) * 0.62)), texture2D(u_cloudMap, uv).g, u_hasEarthMap);
    vec3 ground = mix(vec3(0.018, 0.10, 0.28), geo.rgb, u_hasEarthMap);
    // Subtle micro-relief contrast on continents & turquoise shoal hint on coastlines
    ground *= mix(1.0, 0.88 + 0.24 * (ridge * 0.65 + fineRelief * 0.35), land * 0.65);

    float cloudShift = u_time * 0.0014 + u_spin * 0.045;
    float cloudU = fract(uv.x + cloudShift);
    float cl = texture2D(u_cloudMap, vec2(cloudU, uv.y)).r;
    float wisps = fbm4(vec3(s.x * 7.5 + flow * 0.8, s.y * 9.5, s.z * 7.5) + vec3(w, 0.0) * 0.55);
    float cloud = clamp(cl * 0.84 + smoothstep(0.56, 0.78, wisps) * 0.30, 0.0, 1.0);
    cloud *= 0.72 + 0.28 * smoothstep(0.10, 0.82, abs(s.y + 0.08));

    // Cast subtle cloud shadows onto oceans and continents along incoming sunlight vector
    float cloudShadow = 0.0;
    if (u_detail > 0.5) {
      vec3 shadowS = normalize(s + L * 0.014);
      vec2 suv = sphereUV(shadowS);
      float scl = texture2D(u_cloudMap, vec2(fract(suv.x + cloudShift), suv.y)).r;
      cloudShadow = clamp(scl * 0.82, 0.0, 1.0) * (1.0 - cloud * 0.65);
    }
    ground *= 1.0 - cloudShadow * 0.36;

    // Slight cool blue-grey tint in cloud undersides, crisp bright cloud tops
    vec3 cloudCol = mix(vec3(0.84, 0.90, 0.98), vec3(0.99, 0.995, 1.0), smoothstep(0.25, 0.75, cloud));
    vec3 col = mix(ground, cloudCol, cloud * 0.84);
    float h = land * (0.09 + ridge * 0.28 + fineRelief * 0.05) + cloud * 0.085;
    return vec4(col, h);
  }

  // ---- GAS & ICE GIANTS ----------------------------------------------------
  vec3 col = ramp5(band);
  float h = (band - 0.5) * 0.07 + (fine - 0.5) * 0.025;

  if (u_body > 4.5 && u_body < 5.5) {
    // Jupiter: Kelvin-Helmholtz festoons, sheared jet filaments, Great Red Spot & white ovals
    float festoon = sin(lon * 11.0 + latW * 26.0 + turb * 6.5) * exp(-pow((lat - 0.14) / 0.14, 2.0));
    col = mix(col, vec3(0.46, 0.54, 0.64), smoothstep(0.35, 0.95, festoon) * 0.22);

    float filament = sin(latW * u_bandFreq * 5.6 + turb * 8.5 + w.x * 2.2);
    col = mix(col, u_palette[3], smoothstep(0.30, 0.95, filament) * 0.14);
    col = mix(col, u_palette[0], smoothstep(0.30, 0.95, -filament) * 0.11);
    col *= 0.96 + 0.08 * micro;

    // Great Red Spot with layered spiral eyewall and turbulent wake collar
    vec3 spotDir = normalize(vec3(0.28, -0.30, 0.91));
    vec3 sd = s - spotDir * dot(s, spotDir);
    float sx = dot(sd, normalize(vec3(spotDir.z, 0.0, -spotDir.x)));
    float sy = sd.y;
    float spotD = length(vec2(sx / 0.225, sy / 0.118));
    if (spotD < 1.65) {
      float theta = atan(sy, sx);
      float spiral = 0.5 + 0.5 * sin(spotD * 20.0 - theta * 2.0 + turb * 3.0);
      float innerSwirl = fbm4(vec3(sx * 24.0 + cos(theta) * 2.0, sy * 24.0 + sin(theta) * 2.0, turb * 4.0));
      vec3 coreCol = mix(vec3(0.54, 0.16, 0.09), vec3(0.95, 0.46, 0.25), spiral * 0.48 + innerSwirl * 0.52);
      coreCol = mix(coreCol, vec3(0.76, 0.24, 0.14), exp(-pow(spotD / 0.34, 2.0)) * 0.55);
      float spotMask = 1.0 - smoothstep(0.55, 1.02, spotD);
      col = mix(col, coreCol, spotMask);
      // Cream collar & turbulent wake trailing the GRS
      col = mix(col, vec3(0.99, 0.95, 0.86), exp(-pow((spotD - 1.08) / 0.14, 2.0)) * 0.74);
      h += spotMask * 0.065;
    }
    // White Oval BA + secondary anticyclonic storm
    vec3 ovalDir = normalize(vec3(-0.42, -0.46, 0.78));
    vec3 od = s - ovalDir * dot(s, ovalDir);
    float ovalD = length(vec2(dot(od, normalize(vec3(ovalDir.z, 0.0, -ovalDir.x))) / 0.105, od.y / 0.065));
    col = mix(col, vec3(0.98, 0.95, 0.89), (1.0 - smoothstep(0.52, 1.05, ovalD)) * 0.78);
    col = mix(col, vec3(0.98, 0.94, 0.86), smoothstep(0.90, 0.98, fine) * 0.38);
  } else if (u_body > 5.5 && u_body < 6.5) {
    // Saturn: delicate butterscotch micro-bands, polar hexagon jet stream & dark vortex eye
    float fineBand = 0.5 + 0.5 * sin(latW * 64.0 + turb * 3.2);
    float silkBand = 0.5 + 0.5 * sin(latW * 128.0 - fine * 2.5);
    col = mix(col, u_palette[4], fineBand * 0.13);
    col = mix(col, u_palette[0], silkBand * 0.06);
    // North/South polar hexagonal jet stream
    float hexRad = abl + 0.032 * cos(lon * 6.0 + 0.5);
    float hexRing = exp(-pow((hexRad - 1.24) / 0.045, 2.0));
    float polarEye = smoothstep(1.22, 1.38, hexRad);
    col = mix(col, vec3(0.42, 0.56, 0.60), hexRing * 0.58);
    col = mix(col, vec3(0.28, 0.39, 0.44), polarEye * 0.62);
    col = mix(col, vec3(0.48, 0.52, 0.50), smoothstep(0.92, 1.18, abl) * 0.28);
  } else if (u_body > 6.5 && u_body < 7.5) {
    // Uranus: serene cyan-jade haze, bright polar hood & faint high-latitude methane wisps
    float hood = smoothstep(0.68, 1.18, lat);
    col = mix(col, vec3(0.84, 0.97, 0.98), hood * 0.36);
    float wisp = smoothstep(0.72, 0.88, fine) * smoothstep(0.35, 0.95, abl);
    col = mix(col, vec3(0.92, 0.99, 1.0), wisp * 0.24);
  } else if (u_body > 7.5) {
    // Neptune: cobalt zonal jets, Great Dark Spot & bright white companion methane cirrus
    float jet = 0.5 + 0.5 * sin(latW * 42.0 + turb * 4.0);
    col = mix(col, vec3(0.14, 0.34, 0.80), jet * 0.16);
    vec3 spotDir = normalize(vec3(-0.38, -0.34, 0.86));
    vec3 sd = s - spotDir * dot(s, spotDir);
    float sx = dot(sd, normalize(vec3(spotDir.z, 0.0, -spotDir.x)));
    float sy = sd.y;
    float spotD = length(vec2(sx / 0.195, sy / 0.105));
    col = mix(col, vec3(0.03, 0.08, 0.32), (1.0 - smoothstep(0.52, 1.05, spotD)) * 0.86);
    // Bright methane companion cirrus hovering on the edge of the Great Dark Spot
    float compD = length(vec2((sx - 0.05) / 0.14, (sy + 0.095) / 0.038));
    col = mix(col, vec3(0.94, 0.97, 1.0), (1.0 - smoothstep(0.35, 1.05, compD)) * 0.72);
    // High-altitude streaked methane cirrus ribbons
    float cirrus = smoothstep(0.64, 0.80, fine) * smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(latW * 26.0));
    col = mix(col, vec3(0.92, 0.96, 1.0), cirrus * 0.44);
  }
  return vec4(col, h);
}

void main() {
  vec2 q = (gl_FragCoord.xy - 0.5 * u_res) / u_r;
  float rr = length(q);
  if (rr > 1.03) discard;
  float z = sqrt(max(0.0, 1.0 - min(rr, 1.0) * min(rr, 1.0)));
  vec3 n = vec3(q.x, q.y, z);

  float ct = cos(u_tilt), st = sin(u_tilt);
  vec3 t1 = vec3(n.x, n.y * ct - n.z * st, n.y * st + n.z * ct);
  float cp = cos(u_spin), sp = sin(u_spin);
  vec3 s = vec3(t1.x * cp + t1.z * sp, t1.y, -t1.x * sp + t1.z * cp);

  vec3 L = normalize(vec3(u_light.x, u_light.y, 0.46));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Transform sunlight into body-local coordinates for Earth cloud shadows
  vec3 l1 = vec3(L.x, L.y * ct - L.z * st, L.y * st + L.z * ct);
  vec3 localL = vec3(l1.x * cp + l1.z * sp, l1.y, -l1.x * sp + l1.z * cp);

  float lat = asin(clamp(s.y, -1.0, 1.0));
  float lon = atan(s.z, s.x);
  vec4 surf = surface(s, lat, lon, localL);
  vec3 albedo = surf.rgb;
  vec3 nb = n;

  // Bump normal from screen-space derivatives of the height field (surface() called once)
  if (u_detail > 0.5 && u_bumpStrength > 0.0) {
    vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(0.0001, 0.0, 0.0));
    vec3 ty = cross(n, tx);
    nb = normalize(n - (tx * dFdx(surf.a) + ty * dFdy(surf.a)) * u_bumpStrength * 16.5);
  }

  float ndl = dot(n, L);
  float nbdl = dot(nb, L);
  bool isRocky = (u_body > 0.5 && u_body < 1.5) || (u_body > 3.5 && u_body < 4.5);
  float diff = isRocky
    ? smoothstep(-0.08, 0.86, nbdl)
    : smoothstep(-0.18, 0.88, nbdl);
  float terminator = smoothstep(-0.18, 0.16, ndl);
  float limbDark = pow(max(z, 0.0), u_body < 0.5 ? 0.44 : (isRocky ? 0.18 : 0.28));

  vec3 col;
  if (u_body < 0.5) {
    // Chromospheric limb reddening & incandescent solar core
    float limb = 1.0 - z;
    col = albedo * (0.72 + 0.38 * limbDark)
      + vec3(0.28, 0.09, 0.015) * pow(limb, 2.2)
      + vec3(0.14, 0.07, 0.015) * pow(max(z, 0.0), 5.0);
  } else {
    float ambient = isRocky ? 0.048 : 0.072;
    col = albedo * (ambient + 1.01 * diff) * (0.68 + 0.32 * limbDark);

    // Specular highlight (oceans on Earth, subtle cloud sheen on gas/acid planets)
    vec3 H = normalize(L + V);
    float oceanMask = mix(1.0, 1.0 - texture2D(u_cloudMap, sphereUV(s)).g, u_hasEarthMap);
    float spec = pow(max(dot(nb, H), 0.0), u_shininess) * u_specMask * oceanMask * terminator;
    float fresnelSpec = pow(1.0 - max(dot(nb, V), 0.0), 4.0) * 0.22 * u_specMask * oceanMask * terminator;
    col += vec3(1.0, 0.96, 0.88) * (spec * 0.72 + fresnelSpec * 0.45);

    // Multi-layer Rayleigh/Mie atmospheric limb scattering
    float rim = pow(1.0 - z, 2.8) * smoothstep(-0.34, 0.55, ndl);
    float rimTight = pow(1.0 - z, 5.5) * smoothstep(-0.18, 0.65, ndl);
    col += u_atmo * (rim * 0.85 + rimTight * 0.55) * u_atmoStrength;
    col += u_atmo * pow(1.0 - z, 4.5) * (1.0 - terminator) * 0.07;

    // Warm atmospheric twilight scattering along the terminator
    float twilight = exp(-pow(ndl / 0.125, 2.0)) * (0.45 + 0.55 * pow(1.0 - z, 1.35));
    col += vec3(1.0, 0.40, 0.15) * twilight * u_atmoStrength * 0.18;

    // Mars morning high-altitude ice-crystal blue limb haze
    if (u_body > 3.5 && u_body < 4.5 && u_detail > 0.5) {
      float iceHaze = pow(1.0 - z, 3.6) * smoothstep(-0.1, 0.45, ndl) * smoothstep(0.3, 0.9, abs(s.y));
      col += vec3(0.55, 0.74, 0.96) * iceHaze * 0.16;
    }

    // Earth night-side city lights & high-latitude aurorae
    if (u_body > 2.5 && u_body < 3.5 && u_detail > 0.5) {
      float land = mix(0.0, texture2D(u_cloudMap, sphereUV(s)).g, u_hasEarthMap);
      float habitable = (1.0 - smoothstep(0.52, 0.72, abs(lat))) * land;
      float macroPop = smoothstep(0.45, 0.66, fbm3(s * 8.5));
      float cityClusters = smoothstep(0.56, 0.78, fbm3(s * 24.0)) * macroPop;
      float citySparks = smoothstep(0.76, 0.92, vnoise(s * 76.0)) * macroPop;
      float cities = (cityClusters * 0.85 + citySparks * 0.65) * habitable;
      col += vec3(1.0, 0.72, 0.34) * cities * (1.0 - terminator) * 1.18;

      // Faint polar aurora curtain on the night hemisphere
      float auroraBelt = exp(-pow((abs(lat) - 1.18) / 0.085, 2.0));
      float auroraWave = 0.5 + 0.5 * sin(lon * 9.0 + u_time * 0.45 + fbm3(s * 6.0) * 6.0);
      float aurora = auroraBelt * pow(auroraWave, 2.4) * (1.0 - terminator);
      col += mix(vec3(0.16, 0.92, 0.64), vec3(0.42, 0.48, 0.98), auroraWave * 0.35) * aurora * 0.34;
    }
  }

  float alpha = 1.0 - smoothstep(0.984, 1.004, rr);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`

type RGB = readonly [number, number, number]

interface BodyConfig {
  tilt: number
  seed: number
  bandFreq: number
  bandAmp: number
  bandWarp: number
  bump: number
  spec: number
  shininess: number
  atmo: RGB
  atmoStrength: number
  palette: readonly [RGB, RGB, RGB, RGB, RGB]
}

const BODY_CONFIG: Record<string, BodyConfig> = {
  sun: {
    tilt: 0, seed: 3, bandFreq: 20, bandAmp: 0.2, bandWarp: 0.1, bump: 0.2, spec: 0, shininess: 20,
    atmo: [1, 0.6, 0.2], atmoStrength: 0,
    palette: [[0.42, 0.10, 0.03], [0.85, 0.28, 0.06], [1.0, 0.58, 0.16], [1.0, 0.84, 0.42], [1.0, 0.98, 0.80]],
  },
  mercury: {
    tilt: 0.03, seed: 5, bandFreq: 12, bandAmp: 0.05, bandWarp: 0.05, bump: 0.9, spec: 0, shininess: 20,
    atmo: [0.65, 0.62, 0.58], atmoStrength: 0.08,
    palette: [[0.18, 0.16, 0.16], [0.34, 0.31, 0.30], [0.51, 0.48, 0.45], [0.68, 0.64, 0.59], [0.82, 0.79, 0.73]],
  },
  venus: {
    tilt: 0.052, seed: 11, bandFreq: 18, bandAmp: 0.06, bandWarp: 0.08, bump: 0.12, spec: 0.16, shininess: 14,
    atmo: [1.0, 0.82, 0.48], atmoStrength: 0.66,
    palette: [[0.54, 0.36, 0.21], [0.74, 0.55, 0.34], [0.88, 0.72, 0.48], [0.96, 0.86, 0.66], [1.0, 0.96, 0.84]],
  },
  earth: {
    tilt: 0.409, seed: 19, bandFreq: 12, bandAmp: 0.05, bandWarp: 0.05, bump: 0.28, spec: 0.78, shininess: 52,
    atmo: [0.35, 0.66, 1.0], atmoStrength: 0.48,
    palette: [[0.02, 0.12, 0.30], [0.06, 0.28, 0.46], [0.10, 0.38, 0.20], [0.45, 0.46, 0.30], [0.85, 0.88, 0.90]],
  },
  mars: {
    tilt: 0.444, seed: 41, bandFreq: 12, bandAmp: 0.05, bandWarp: 0.08, bump: 0.76, spec: 0, shininess: 20,
    atmo: [0.98, 0.56, 0.34], atmoStrength: 0.26,
    palette: [[0.30, 0.11, 0.07], [0.56, 0.22, 0.13], [0.76, 0.37, 0.21], [0.88, 0.55, 0.35], [0.95, 0.72, 0.52]],
  },
  jupiter: {
    tilt: 0.054, seed: 53, bandFreq: 27, bandAmp: 0.28, bandWarp: 0.085, bump: 0.14, spec: 0.08, shininess: 18,
    atmo: [1.0, 0.86, 0.66], atmoStrength: 0.36,
    palette: [[0.42, 0.21, 0.14], [0.68, 0.41, 0.26], [0.86, 0.70, 0.52], [0.96, 0.89, 0.76], [0.78, 0.49, 0.31]],
  },
  saturn: {
    tilt: 0.466, seed: 67, bandFreq: 32, bandAmp: 0.13, bandWarp: 0.035, bump: 0.06, spec: 0.08, shininess: 18,
    atmo: [1.0, 0.86, 0.66], atmoStrength: 0.36,
    palette: [[0.56, 0.42, 0.26], [0.72, 0.58, 0.37], [0.85, 0.74, 0.52], [0.94, 0.87, 0.69], [0.98, 0.94, 0.82]],
  },
  uranus: {
    tilt: 1.706, seed: 71, bandFreq: 13, bandAmp: 0.09, bandWarp: 0.04, bump: 0.04, spec: 0.08, shininess: 18,
    atmo: [0.56, 0.94, 0.96], atmoStrength: 0.48,
    palette: [[0.30, 0.62, 0.68], [0.46, 0.76, 0.80], [0.64, 0.88, 0.90], [0.78, 0.95, 0.95], [0.88, 0.98, 0.97]],
  },
  neptune: {
    tilt: 0.494, seed: 83, bandFreq: 17, bandAmp: 0.22, bandWarp: 0.06, bump: 0.08, spec: 0.08, shininess: 18,
    atmo: [0.42, 0.66, 1.0], atmoStrength: 0.56,
    palette: [[0.06, 0.14, 0.48], [0.12, 0.28, 0.68], [0.24, 0.45, 0.86], [0.44, 0.64, 0.96], [0.68, 0.82, 1.0]],
  },
}

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Bake crater basins, rims, central peaks and ejecta into a grayscale height map. */
function makeCraterHeightCanvas(id: string): HTMLCanvasElement {
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const img = ctx.createImageData(w, h)
  const data = img.data
  const rand = seeded(id === 'mercury' ? 90311 : 51707)
  const count = id === 'mercury' ? 148 : 96
  const craters: { x: number; y: number; z: number; r: number; u: number; v: number }[] = []
  for (let i = 0; i < count; i++) {
    const y = rand() * 2 - 1
    const a = rand() * Math.PI * 2
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const x = rr * Math.cos(a)
    const z = rr * Math.sin(a)
    craters.push({
      x,
      y,
      z,
      r: 0.022 + Math.pow(rand(), 2.4) * 0.19,
      u: Math.atan2(z, x) / (Math.PI * 2) + 0.5,
      v: Math.asin(y) / Math.PI + 0.5,
    })
  }

  const heights = new Float32Array(w * h)
  for (const cr of craters) {
    const latScale = Math.max(0.22, Math.cos(Math.asin(cr.y)))
    const du = (cr.r * 2.3) / (Math.PI * 2 * latScale)
    const dv = (cr.r * 2.3) / Math.PI
    const x0 = Math.max(0, Math.floor((cr.u - du) * w))
    const x1 = Math.min(w - 1, Math.ceil((cr.u + du) * w))
    const y0 = Math.max(0, Math.floor((cr.v - dv) * h))
    const y1 = Math.min(h - 1, Math.ceil((cr.v + dv) * h))
    for (let py = y0; py <= y1; py++) {
      const v = (py + 0.5) / h
      const latPx = (v - 0.5) * Math.PI
      const cosLat = Math.cos(latPx)
      const sy = Math.sin(latPx)
      for (let px = x0; px <= x1; px++) {
        const u = (px + 0.5) / w
        const lonPx = (u - 0.5) * Math.PI * 2
        const sx = cosLat * Math.cos(lonPx)
        const sz = cosLat * Math.sin(lonPx)
        const chord = Math.hypot(sx - cr.x, sy - cr.y, sz - cr.z)
        const rimNoise = 0.11 * Math.sin(lonPx * 9 + latPx * 6) * Math.cos(latPx * 11 - lonPx * 4)
        const ang = chord / cr.r + rimNoise
        if (ang > 2.25) continue
        const bowl = (1 - Math.min(1, Math.max(0, (ang - 0.08) / 0.92))) * -0.42
        const rd = (ang - 1) / 0.16
        const rim = Math.exp(-rd * rd) * 0.32
        const pd = ang / 0.2
        const peak = Math.exp(-pd * pd) * (cr.r > 0.11 ? 0.18 : 0)
        const ed = (ang - 1.38) / 0.5
        const ejecta = Math.exp(-ed * ed) * 0.08
        const idx = py * w + px
        heights[idx] = (heights[idx] ?? 0) + (bowl + rim + peak + ejecta) * cr.r * 2.6
      }
    }
  }

  for (let i = 0; i < heights.length; i++) {
    const val = Math.round(Math.max(0, Math.min(1, 0.5 + (heights[i] ?? 0) * 1.4)) * 255)
    data[i * 4] = val
    data[i * 4 + 1] = val
    data[i * 4 + 2] = val
    data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('[solar-sphere] shader compile error:', gl.getShaderInfoLog(sh))
    gl.deleteShader(sh)
    return null
  }
  return sh
}

export class SolarSphereRenderer {
  private canvas: HTMLCanvasElement | null = null
  private gl: WebGLRenderingContext | null = null
  private program: WebGLProgram | null = null
  private uniforms = {
    res: null as WebGLUniformLocation | null,
    r: null as WebGLUniformLocation | null,
    body: null as WebGLUniformLocation | null,
    spin: null as WebGLUniformLocation | null,
    light: null as WebGLUniformLocation | null,
    time: null as WebGLUniformLocation | null,
    detail: null as WebGLUniformLocation | null,
    tilt: null as WebGLUniformLocation | null,
    seed: null as WebGLUniformLocation | null,
    bandFreq: null as WebGLUniformLocation | null,
    bandAmp: null as WebGLUniformLocation | null,
    bandWarp: null as WebGLUniformLocation | null,
    bump: null as WebGLUniformLocation | null,
    spec: null as WebGLUniformLocation | null,
    shininess: null as WebGLUniformLocation | null,
    atmo: null as WebGLUniformLocation | null,
    atmoStrength: null as WebGLUniformLocation | null,
    palette: null as WebGLUniformLocation | null,
    craterMap: null as WebGLUniformLocation | null,
    hasCraters: null as WebGLUniformLocation | null,
    surfaceMap: null as WebGLUniformLocation | null,
    cloudMap: null as WebGLUniformLocation | null,
    hasEarthMap: null as WebGLUniformLocation | null,
  }
  private craterTextures = new Map<string, WebGLTexture>()
  private earthTextures = new Map<string, WebGLTexture>()
  private emptyTexture: WebGLTexture | null = null
  private broken = false
  private lastKey = ''
  private paletteBuffer = new Float32Array(15)

  private init(): boolean {
    if (this.broken) return false
    if (this.gl && this.program) return true
    const canvas = document.createElement('canvas')
    const gl =
      (canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false }) as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl', { alpha: true, premultipliedAlpha: false }) as WebGLRenderingContext | null)
    if (!gl || !gl.getExtension('OES_standard_derivatives')) {
      this.broken = true
      return false
    }
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vs || !fs) {
      this.broken = true
      return false
    }
    const program = gl.createProgram()
    if (!program) {
      this.broken = true
      return false
    }
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[solar-sphere] program link error:', gl.getProgramInfoLog(program))
      this.broken = true
      return false
    }
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(program)
    this.canvas = canvas
    this.gl = gl
    this.program = program
    this.uniforms = {
      res: gl.getUniformLocation(program, 'u_res'),
      r: gl.getUniformLocation(program, 'u_r'),
      body: gl.getUniformLocation(program, 'u_body'),
      spin: gl.getUniformLocation(program, 'u_spin'),
      light: gl.getUniformLocation(program, 'u_light'),
      time: gl.getUniformLocation(program, 'u_time'),
      detail: gl.getUniformLocation(program, 'u_detail'),
      tilt: gl.getUniformLocation(program, 'u_tilt'),
      seed: gl.getUniformLocation(program, 'u_seed'),
      bandFreq: gl.getUniformLocation(program, 'u_bandFreq'),
      bandAmp: gl.getUniformLocation(program, 'u_bandAmp'),
      bandWarp: gl.getUniformLocation(program, 'u_bandWarp'),
      bump: gl.getUniformLocation(program, 'u_bumpStrength'),
      spec: gl.getUniformLocation(program, 'u_specMask'),
      shininess: gl.getUniformLocation(program, 'u_shininess'),
      atmo: gl.getUniformLocation(program, 'u_atmo'),
      atmoStrength: gl.getUniformLocation(program, 'u_atmoStrength'),
      palette: gl.getUniformLocation(program, 'u_palette[0]'),
      craterMap: gl.getUniformLocation(program, 'u_craterMap'),
      hasCraters: gl.getUniformLocation(program, 'u_hasCraters'),
      surfaceMap: gl.getUniformLocation(program, 'u_surfaceMap'),
      cloudMap: gl.getUniformLocation(program, 'u_cloudMap'),
      hasEarthMap: gl.getUniformLocation(program, 'u_hasEarthMap'),
    }
    const emptyTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, emptyTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.emptyTexture = emptyTex
    return true
  }

  private craterTexture(gl: WebGLRenderingContext, id: string, detail: boolean): WebGLTexture | null {
    if (!detail || (id !== 'mercury' && id !== 'mars')) return null
    let tex = this.craterTextures.get(id)
    if (!tex) {
      tex = gl.createTexture()
      if (!tex) return null
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeCraterHeightCanvas(id))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      this.craterTextures.set(id, tex)
    }
    return tex
  }

  private earthTexture(gl: WebGLRenderingContext, key: 'surface' | 'cloud', source: HTMLCanvasElement): WebGLTexture | null {
    const cached = this.earthTextures.get(key)
    if (cached) return cached
    const tex = gl.createTexture()
    if (!tex) return null
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.earthTextures.set(key, tex)
    return tex
  }

  /** Draw the shaded sphere onto a 2D context at (x, y) with radius r (CSS px). */
  render(
    c: CanvasRenderingContext2D,
    id: string,
    x: number,
    y: number,
    r: number,
    lightAngle: number,
    spin: number,
    t: number,
    detail: boolean,
  ): boolean {
    const config = BODY_CONFIG[id]
    if (!config || !this.init() || !this.gl || !this.canvas || !this.program) return false
    const gl = this.gl
    const dprScale = typeof window !== 'undefined' ? Math.max(1.85, Math.min(2.2, window.devicePixelRatio || 1)) : 1.85
    const size = Math.max(24, Math.min(detail ? 1152 : 512, Math.ceil(r * 2 * (detail ? dprScale : 1.15))))
    const key = [
      id,
      size,
      detail ? 1 : 0,
      Math.round(spin * 220),
      Math.round(lightAngle * 220),
      Math.round(t * 18),
    ].join(':')
    if (key !== this.lastKey) {
      if (this.canvas.width !== size || this.canvas.height !== size) {
        this.canvas.width = size
        this.canvas.height = size
      }
      gl.viewport(0, 0, size, size)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(this.program)
      const u = this.uniforms
      gl.uniform2f(u.res, size, size)
      gl.uniform1f(u.r, size * 0.47)
      gl.uniform1f(u.body, BODY_INDEX[id]!)
      gl.uniform1f(u.spin, spin)
      gl.uniform2f(u.light, Math.cos(lightAngle), -Math.sin(lightAngle))
      gl.uniform1f(u.time, t)
      gl.uniform1f(u.detail, detail ? 1 : 0)
      gl.uniform1f(u.tilt, config.tilt)
      gl.uniform1f(u.seed, config.seed)
      gl.uniform1f(u.bandFreq, config.bandFreq)
      gl.uniform1f(u.bandAmp, config.bandAmp)
      gl.uniform1f(u.bandWarp, config.bandWarp)
      gl.uniform1f(u.bump, detail ? config.bump : 0)
      gl.uniform1f(u.spec, config.spec)
      gl.uniform1f(u.shininess, config.shininess)
      gl.uniform3fv(u.atmo, new Float32Array(config.atmo))
      gl.uniform1f(u.atmoStrength, config.atmoStrength)
      for (let i = 0; i < 5; i++) {
        this.paletteBuffer.set(config.palette[i]!, i * 3)
      }
      gl.uniform3fv(u.palette, this.paletteBuffer)
      const craterTex = this.craterTexture(gl, id, detail)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, craterTex ?? this.emptyTexture)
      gl.uniform1i(u.craterMap, 0)
      gl.uniform1f(u.hasCraters, craterTex ? 1 : 0)
      if (id === 'earth') {
        const surfaceTex = this.earthTexture(gl, 'surface', getEarthSurfaceMap())
        const cloudTex = this.earthTexture(gl, 'cloud', getEarthCloudMap())
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, surfaceTex ?? this.emptyTexture)
        gl.uniform1i(u.surfaceMap, 1)
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, cloudTex ?? this.emptyTexture)
        gl.uniform1i(u.cloudMap, 2)
        gl.uniform1f(u.hasEarthMap, surfaceTex && cloudTex ? 1 : 0)
      } else {
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, this.emptyTexture)
        gl.uniform1i(u.surfaceMap, 1)
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, this.emptyTexture)
        gl.uniform1i(u.cloudMap, 2)
        gl.uniform1f(u.hasEarthMap, 0)
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      this.lastKey = key
    }

    // The GL disc occupies 0.47 of the square canvas on each side (0.94 of drawHalf).
    const drawHalf = r / 0.94
    c.drawImage(this.canvas, x - drawHalf, y - drawHalf, drawHalf * 2, drawHalf * 2)
    return true
  }

  dispose() {
    if (!this.gl) return
    for (const tex of this.craterTextures.values()) this.gl.deleteTexture(tex)
    this.craterTextures.clear()
    for (const tex of this.earthTextures.values()) this.gl.deleteTexture(tex)
    this.earthTextures.clear()
    if (this.program) this.gl.deleteProgram(this.program)
    this.gl = null
    this.program = null
    this.canvas = null
  }
}

const BODY_INDEX: Record<string, number> = {
  sun: 0,
  mercury: 1,
  venus: 2,
  earth: 3,
  mars: 4,
  jupiter: 5,
  saturn: 6,
  uranus: 7,
  neptune: 8,
}

let sharedRenderer: SolarSphereRenderer | null = null

export function getSolarSphereRenderer(): SolarSphereRenderer {
  if (!sharedRenderer) sharedRenderer = new SolarSphereRenderer()
  return sharedRenderer
}
