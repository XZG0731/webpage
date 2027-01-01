/**
 * CPU-baked high-resolution equirectangular surface and cloud maps for Earth.
 *
 * Coastlines come from an embedded Natural Earth 110m land bitmask (public
 * domain), perturbed only slightly with fractal noise so the continents stay
 * geographically recognizable while keeping organic coastal detail. Shading
 * adds bathymetry, mountain relief, arid belts, polar ice, city-light land
 * masks and a separately drifting cloud deck.
 */

import { EARTH_MASK_HEIGHT, EARTH_MASK_WIDTH, getEarthLandMask } from '@/data/earthLandMask'

function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy, seed)
  const b = hash2(ix + 1, iy, seed)
  const c = hash2(ix, iy + 1, seed)
  const d = hash2(ix + 1, iy + 1, seed)
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy
}

function fbm2(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, seed + i * 17)
    norm += amp
    x = x * 2.07 + 13.1
    y = y * 2.07 - 7.4
    amp *= 0.5
  }
  return sum / norm
}

function sampleLandMask(lon: number, lat: number): boolean {
  const mask = getEarthLandMask()
  const wrapped = (((lon + 180) % 360) + 360) % 360
  const px = Math.min(EARTH_MASK_WIDTH - 1, Math.floor((wrapped / 360) * EARTH_MASK_WIDTH))
  const py = Math.min(
    EARTH_MASK_HEIGHT - 1,
    Math.max(0, Math.floor(((90 - lat) / 180) * EARTH_MASK_HEIGHT)),
  )
  return mask[py * EARTH_MASK_WIDTH + px] === 1
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

let surfaceMap: HTMLCanvasElement | null = null
let cloudMap: HTMLCanvasElement | null = null

/** RGB = surface albedo, A = 255 (opaque so canvas upload never premultiplies ocean color). */
export function getEarthSurfaceMap(): HTMLCanvasElement {
  if (surfaceMap) return surfaceMap
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const img = ctx.createImageData(w, h)
  const data = img.data

  for (let py = 0; py < h; py++) {
    // v=0 is north pole, matching texture2D uv convention of the sphere renderer
    const lat = 90 - ((py + 0.5) / h) * 180
    const abl = Math.abs(lat) / 90
    for (let px = 0; px < w; px++) {
      const baseLon = ((px + 0.5) / w) * 360 - 180
      // Small fractal perturbation keeps coastlines organic without distorting geography
      const warpLon = (fbm2(baseLon * 0.16, lat * 0.16, 11, 3) - 0.5) * 1.8
      const warpLat = (fbm2(baseLon * 0.16 + 31, lat * 0.16 - 19, 23, 3) - 0.5) * 1.2
      const lon = baseLon + warpLon
      const land = sampleLandMask(lon, lat + warpLat)
      const detail = fbm2(baseLon * 0.28, lat * 0.28, 37, 4)
      const moisture = fbm2(baseLon * 0.055 + 70, lat * 0.055, 53, 3)
      const relief = fbm2(baseLon * 0.42, lat * 0.42, 71, 4)

      let r: number, g: number, b: number
      if (!land) {
        // Bathymetry: dark abyss -> deep ocean -> continental shelf
        const shelf = smoothstep(0.48, 0.76, detail * 0.6 + relief * 0.4) * 0.42
        r = mix(0.018, 0.075, shelf)
        g = mix(0.095, 0.34, shelf)
        b = mix(0.28, 0.60, shelf)
        // Subtle equatorial turquoise shallows
        const tropic = 1 - smoothstep(0.05, 0.38, abl)
        g += tropic * shelf * 0.05
        b += tropic * shelf * 0.03
        data[(py * w + px) * 4 + 3] = 255
      } else {
        const elev = smoothstep(0.35, 0.78, relief * 0.72 + detail * 0.28)
        // Vegetation vs arid belts (Sahara, Arabia, Australia, Atacama, Gobi)
        const desertLat =
          smoothstep(0.14, 0.28, abl) * (1 - smoothstep(0.42, 0.56, abl))
        const arid = clamp01(desertLat * (1.15 - moisture * 1.55) + (1 - moisture) * 0.18)
        const vr = mix(0.065, 0.16, moisture)
        const vg = mix(0.155, 0.30, moisture)
        const vb = mix(0.072, 0.115, moisture)
        r = mix(vr, 0.62, arid * 0.85)
        g = mix(vg, 0.51, arid * 0.85)
        b = mix(vb, 0.32, arid * 0.85)
        // Highland rock and snow-capped mountain ridges
        const rock = smoothstep(0.55, 0.78, elev)
        r = mix(r, 0.36, rock * 0.72)
        g = mix(g, 0.33, rock * 0.72)
        b = mix(b, 0.29, rock * 0.72)
        const snow = smoothstep(0.76, 0.9, elev) * (0.45 + 0.55 * abl)
        r = mix(r, 0.90, snow)
        g = mix(g, 0.92, snow)
        b = mix(b, 0.94, snow)
        // Polar ice sheets
        const iceLine = 0.79 + (fbm2(baseLon * 0.16, lat * 0.16, 97, 3) - 0.5) * 0.12
        const ice = smoothstep(iceLine, iceLine + 0.06, abl)
        r = mix(r, 0.92, ice)
        g = mix(g, 0.95, ice)
        b = mix(b, 0.98, ice)
        data[(py * w + px) * 4 + 3] = 255
      }
      const idx = (py * w + px) * 4
      data[idx] = Math.round(clamp01(r) * 255)
      data[idx + 1] = Math.round(clamp01(g) * 255)
      data[idx + 2] = Math.round(clamp01(b) * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  surfaceMap = canvas
  return canvas
}

/** R = cloud density, G = land mask (0 ocean, 1 land), B = 0, A = 255. */
export function getEarthCloudMap(): HTMLCanvasElement {
  if (cloudMap) return cloudMap
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const img = ctx.createImageData(w, h)
  const data = img.data

  for (let py = 0; py < h; py++) {
    const lat = 90 - ((py + 0.5) / h) * 180
    const latRad = (lat * Math.PI) / 180
    const abl = Math.abs(lat) / 90
    for (let px = 0; px < w; px++) {
      const lon = ((px + 0.5) / w) * 360 - 180
      const swirl = (fbm2(lon * 0.06 + 5, lat * 0.06, 131, 3) - 0.5) * 14
      const n1 = fbm2(lon * 0.09 + swirl * 0.2, (lat + swirl) * 0.14, 149, 4)
      const n2 = fbm2(lon * 0.32 + 40, lat * 0.32, 167, 4)
      // Hadley ITCZ near equator, storm tracks around +-45 degrees
      const itcz = Math.exp(-Math.pow(lat / 9, 2)) * 0.14
      const storm = Math.exp(-Math.pow((abl - 0.52) / 0.14, 2)) * 0.15
      const band = 0.5 + 0.5 * Math.sin(latRad * 6 + (n1 - 0.5) * 3.0)
      let cloud = n1 * 0.62 + n2 * 0.28 + itcz + storm + band * 0.06
      cloud = smoothstep(0.56, 0.82, cloud)
      const val = Math.round(clamp01(cloud) * 255)
      const land = sampleLandMask(lon, lat) ? 255 : 0
      const idx = (py * w + px) * 4
      data[idx] = val
      data[idx + 1] = land
      data[idx + 2] = 0
      data[idx + 3] = 255
    }
  }
  // Soften the land mask transition so coastal bump / ocean specular stay smooth
  const mask = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) mask[i] = data[i * 4 + 1]! / 255
  for (let py = 1; py < h - 1; py++) {
    for (let px = 1; px < w - 1; px++) {
      const idx = py * w + px
      const a =
        (mask[idx - 1]! + mask[idx + 1]! + mask[idx - w]! + mask[idx + w]! + mask[idx]! * 2) / 6
      data[idx * 4 + 1] = Math.round(a * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  cloudMap = canvas
  return canvas
}
