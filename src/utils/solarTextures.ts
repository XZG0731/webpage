/**
 * Procedural equirectangular surface textures for the solar-system orrery.
 * Generated once per body/resolution and cached; 3D periodic noise keeps the
 * longitude seam invisible when the sphere rotates.
 */

function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(iz, 1274126177) +
    Math.imul(seed, 1442695041)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = smooth(x - ix)
  const fy = smooth(y - iy)
  const fz = smooth(z - iz)

  const c000 = hash3(ix, iy, iz, seed)
  const c100 = hash3(ix + 1, iy, iz, seed)
  const c010 = hash3(ix, iy + 1, iz, seed)
  const c110 = hash3(ix + 1, iy + 1, iz, seed)
  const c001 = hash3(ix, iy, iz + 1, seed)
  const c101 = hash3(ix + 1, iy, iz + 1, seed)
  const c011 = hash3(ix, iy + 1, iz + 1, seed)
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed)

  const x00 = c000 + (c100 - c000) * fx
  const x10 = c010 + (c110 - c010) * fx
  const x01 = c001 + (c101 - c001) * fx
  const x11 = c011 + (c111 - c011) * fx
  const y0 = x00 + (x10 - x00) * fy
  const y1 = x01 + (x11 - x01) * fy
  return y0 + (y1 - y0) * fz
}

function fbm3(
  x: number,
  y: number,
  z: number,
  seed: number,
  octaves = 4,
): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + i * 17)
    norm += amp
    amp *= 0.5
    freq *= 2.04
  }
  return sum / norm
}

function clamp(v: number, lo = 0, hi = 255): number {
  return v < lo ? lo : v > hi ? hi : v
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

type RGB = [number, number, number]

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

function ramp(stops: [number, RGB][], v: number): RGB {
  if (v <= stops[0]![0]) return stops[0]![1]
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i]![0]) {
      const [p0, c0] = stops[i - 1]!
      const [p1, c1] = stops[i]!
      return mixRGB(c0, c1, (v - p0) / (p1 - p0))
    }
  }
  return stops[stops.length - 1]![1]
}

// Deterministic crater fields generated once per body
const CRATER_FIELDS = new Map<string, { u: number; v: number; r: number; depth: number }[]>()
function cratersFor(id: string, count: number) {
  const existing = CRATER_FIELDS.get(id)
  if (existing) return existing
  let seed = id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) >>> 0
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const list = Array.from({ length: count }, () => ({
    u: rand(),
    v: 0.12 + rand() * 0.76,
    r: 0.012 + Math.pow(rand(), 2.2) * 0.06,
    depth: 0.35 + rand() * 0.65,
  }))
  CRATER_FIELDS.set(id, list)
  return list
}

function craterDelta(u: number, v: number, id: string, count: number): number {
  let delta = 0
  for (const cr of cratersFor(id, count)) {
    let du = Math.abs(u - cr.u)
    if (du > 0.5) du = 1 - du
    const dv = (v - cr.v) * 1.6
    const d = Math.hypot(du, dv) / cr.r
    if (d > 1.55) continue
    if (d < 0.76) delta -= cr.depth * (1 - d / 0.76) * 0.22
    else if (d < 1.18) delta += cr.depth * (1 - Math.abs(d - 0.96) / 0.24) * 0.16
    else delta -= cr.depth * (1 - (d - 1.18) / 0.37) * 0.08
  }
  return delta
}

const textureCache = new Map<string, HTMLCanvasElement>()

export function getBodyTexture(id: string, detail: boolean): HTMLCanvasElement {
  const key = `${id}:${detail ? 'hi' : 'lo'}`
  const cached = textureCache.get(key)
  if (cached) return cached

  const w = detail ? 640 : 144
  const h = detail ? 320 : 72
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const img = ctx.createImageData(w, h)
  const data = img.data

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h
    const lat = (v - 0.5) * Math.PI
    const absLat = Math.abs(lat)

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w
      const ang = u * Math.PI * 2
      const sx = Math.cos(ang)
      const sy = Math.sin(ang)
      const sz = (v - 0.5) * 2
      let col: RGB = [128, 128, 128]

      switch (id) {
        case 'sun': {
          const granule = fbm3(sx * 9, sy * 9, sz * 9, 11, 4)
          const macro = fbm3(sx * 2.6, sy * 2.6, sz * 2.6, 19, 4)
          let lum = granule * 0.62 + macro * 0.38
          const spot = smoothstep(0.36, 0.28, macro) * smoothstep(0.72, 0.35, absLat)
          lum -= spot * 0.42
          col = ramp(
            [
              [0.16, [92, 28, 12]],
              [0.34, [212, 78, 22]],
              [0.52, [252, 158, 52]],
              [0.7, [255, 218, 116]],
              [0.88, [255, 250, 212]],
            ],
            lum,
          )
          break
        }
        case 'mercury': {
          const rock = fbm3(sx * 3.4, sy * 3.4, sz * 3.4, 23, 5)
          const fine = fbm3(sx * 14, sy * 14, sz * 14, 29, 3)
          const cr = craterDelta(u, v, 'mercury', 46)
          const lum = rock * 0.58 + fine * 0.24 + 0.18 + cr
          col = ramp(
            [
              [0.15, [56, 48, 47]],
              [0.42, [122, 110, 104]],
              [0.65, [176, 163, 150]],
              [0.85, [216, 205, 190]],
            ],
            lum,
          )
          break
        }
        case 'venus': {
          const warp = fbm3(sx * 2.2, sy * 2.2, sz * 2.2, 37, 3) * 1.6
          const swirl = fbm3(sx * 3.2 + warp * 0.35, sy * 3.2 - warp * 0.35, sz * 7.5, 41, 5)
          const band = Math.sin(lat * 11 + warp * 2.2) * 0.08
          col = ramp(
            [
              [0.25, [152, 98, 52]],
              [0.44, [212, 160, 96]],
              [0.62, [244, 212, 152]],
              [0.82, [255, 240, 202]],
            ],
            swirl + band,
          )
          break
        }
        case 'earth': {
          const cont =
            fbm3(sx * 1.85, sy * 1.85, sz * 1.85, 53, 5) +
            0.12 * fbm3(sx * 6.5, sy * 6.5, sz * 6.5, 59, 3)
          const land = smoothstep(0.505, 0.555, cont)
          const relief = fbm3(sx * 8, sy * 8, sz * 8, 61, 3)
          const desert = smoothstep(0.28, 0.52, absLat) * (1 - smoothstep(0.56, 0.76, absLat))
          const ocean = ramp(
            [
              [0.32, [8, 32, 82]],
              [0.46, [16, 72, 138]],
              [0.52, [32, 128, 178]],
              [0.58, [74, 168, 194]],
            ],
            cont,
          )
          const veg: RGB = mixRGB([46, 112, 62], [152, 148, 86], desert * 0.75 + relief * 0.3)
          const highland: RGB = mixRGB(veg, [126, 116, 98], smoothstep(0.62, 0.74, cont))
          const ground = mixRGB(highland, [232, 238, 242], smoothstep(0.76, 0.84, cont))
          col = mixRGB(ocean, ground, land)

          // Polar ice caps with irregular edges
          const iceLine = 1.22 + (fbm3(sx * 4, sy * 4, sz * 4, 67, 3) - 0.5) * 0.22
          const ice = smoothstep(iceLine, iceLine + 0.12, absLat)
          col = mixRGB(col, [240, 246, 252], ice * 0.92)

          // Transient cloud layer
          const cloud = fbm3(sx * 3.8, sy * 3.8, sz * 3.8, 71, 5)
          const cloudAlpha = smoothstep(0.56, 0.72, cloud) * 0.82
          col = mixRGB(col, [252, 253, 255], cloudAlpha)
          break
        }
        case 'mars': {
          const terrain = fbm3(sx * 2.8, sy * 2.8, sz * 2.8, 83, 5)
          const dust = fbm3(sx * 9, sy * 9, sz * 9, 89, 3)
          const dark = smoothstep(0.44, 0.56, 1 - terrain)
          col = ramp(
            [
              [0.25, [96, 42, 30]],
              [0.44, [162, 72, 44]],
              [0.62, [212, 112, 68]],
              [0.82, [238, 164, 116]],
            ],
            terrain * 0.72 + dust * 0.28,
          )
          col = mixRGB(col, [88, 48, 40], dark * 0.45)
          const iceLine = 1.32 + (dust - 0.5) * 0.16
          col = mixRGB(col, [246, 242, 236], smoothstep(iceLine, iceLine + 0.09, absLat) * 0.86)
          break
        }
        case 'jupiter': {
          const turb = fbm3(sx * 2.6, sy * 2.6, sz * 3.4, 97, 5)
          const fine = fbm3(sx * 9, sy * 9, sz * 12, 101, 4)
          const bandVal =
            0.5 +
            0.32 * Math.sin(lat * 16 + turb * 3.4) +
            0.13 * Math.sin(lat * 37 - fine * 2.2) +
            0.07 * (fine - 0.5)
          col = ramp(
            [
              [0.1, [118, 66, 48]],
              [0.3, [186, 124, 86]],
              [0.5, [232, 198, 154]],
              [0.7, [246, 226, 194]],
              [0.9, [176, 98, 64]],
            ],
            bandVal,
          )
          // Great Red Spot with swirling interior
          let du = Math.abs(u - 0.68)
          if (du > 0.5) du = 1 - du
          const dv = (v - 0.62) * 2.0
          const spotD = Math.hypot(du / 0.082, dv / 0.052)
          if (spotD < 1.35) {
            const swirl = fbm3(du * 26, dv * 26, sz * 8, 107, 3)
            const spotCol: RGB = mixRGB([188, 72, 48], [238, 148, 104], swirl)
            const edge = 1 - smoothstep(0.62, 1.0, spotD)
            col = mixRGB(col, spotCol, edge * 0.9)
            if (spotD > 0.88 && spotD < 1.18) {
              col = mixRGB(col, [250, 228, 198], (1 - Math.abs(spotD - 1.03) / 0.15) * 0.45)
            }
          }
          break
        }
        case 'saturn': {
          const turb = fbm3(sx * 2.2, sy * 2.2, sz * 3.0, 113, 4)
          const bandVal =
            0.52 +
            0.22 * Math.sin(lat * 18 + turb * 2.2) +
            0.08 * Math.sin(lat * 43 + turb)
          col = ramp(
            [
              [0.18, [152, 116, 74]],
              [0.42, [206, 174, 122]],
              [0.62, [238, 218, 174]],
              [0.84, [250, 238, 208]],
            ],
            bandVal,
          )
          break
        }
        case 'uranus': {
          const turb = fbm3(sx * 2.4, sy * 2.4, sz * 2.4, 127, 4)
          const bandVal = 0.5 + 0.1 * Math.sin(lat * 10 + turb * 1.6) + 0.08 * (turb - 0.5)
          col = ramp(
            [
              [0.28, [92, 172, 186]],
              [0.5, [148, 216, 224]],
              [0.72, [202, 242, 244]],
            ],
            bandVal,
          )
          break
        }
        case 'neptune': {
          const turb = fbm3(sx * 3.0, sy * 3.0, sz * 3.6, 139, 5)
          const bandVal =
            0.5 +
            0.2 * Math.sin(lat * 14 + turb * 2.5) +
            0.12 * (turb - 0.5)
          col = ramp(
            [
              [0.2, [28, 56, 148]],
              [0.46, [58, 106, 214]],
              [0.68, [112, 162, 246]],
              [0.88, [186, 214, 255]],
            ],
            bandVal,
          )
          let du = Math.abs(u - 0.34)
          if (du > 0.5) du = 1 - du
          const spotD = Math.hypot(du / 0.07, ((v - 0.62) * 1.8) / 0.045)
          if (spotD < 1.15) {
            col = mixRGB(col, [18, 34, 108], (1 - smoothstep(0.55, 1.05, spotD)) * 0.72)
          }
          break
        }
        default: {
          const n = fbm3(sx * 3, sy * 3, sz * 3, 151, 4)
          col = mixRGB([80, 78, 96], [190, 190, 210], n)
        }
      }

      const idx = (py * w + px) * 4
      data[idx] = clamp(col[0])
      data[idx + 1] = clamp(col[1])
      data[idx + 2] = clamp(col[2])
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  textureCache.set(key, canvas)
  return canvas
}
