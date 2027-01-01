<script lang="ts">
// Module-level shared offscreen radial glow sprite cache across all ThemeEffectCanvas instances
const glowSpriteCache = new Map<string, HTMLCanvasElement>()

function getGlowSprite(colorKey: string, inner: string, mid: string): HTMLCanvasElement {
  const cached = glowSpriteCache.get(colorKey)
  if (cached) return cached

  const size = 64
  const off = document.createElement('canvas')
  off.width = size
  off.height = size
  const octx = off.getContext('2d')
  if (octx) {
    const half = size / 2
    const g = octx.createRadialGradient(half, half, 0, half, half, half)
    g.addColorStop(0, inner)
    g.addColorStop(0.42, mid)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    octx.fillStyle = g
    octx.fillRect(0, 0, size, size)
  }
  glowSpriteCache.set(colorKey, off)
  return off
}
function getBokehSprite(colorKey: string, rgb: [number, number, number]): HTMLCanvasElement {
  const key = `bokeh-${colorKey}`
  const cached = glowSpriteCache.get(key)
  if (cached) return cached

  const size = 96
  const off = document.createElement('canvas')
  off.width = size
  off.height = size
  const octx = off.getContext('2d')
  if (octx) {
    const half = size / 2
    const g = octx.createRadialGradient(half, half, 0, half, half, half)
    g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.44)`)
    g.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.22)`)
    g.addColorStop(0.78, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.32)`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    octx.fillStyle = g
    octx.fillRect(0, 0, size, size)
  }
  glowSpriteCache.set(key, off)
  return off
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createGalleryWebGLRenderer,
  type GalleryShaderTheme,
  type GalleryWebGLRenderer,
} from '@/utils/galleryShaders'

export type EffectTheme =
  | 'nature'
  | 'technology'
  | 'journey'
  | 'history'
  | 'courage'
  | 'common'
  | 'development'
  | 'design'
  | 'entertainment'
  | 'services'

const props = withDefaults(
  defineProps<{
    theme: EffectTheme
    active?: boolean
    pointerX?: number
    pointerY?: number
    warp?: boolean
    zoom?: number
    quality?: 'high' | 'medium' | 'low'
  }>(),
  {
    active: false,
    pointerX: 0,
    pointerY: 0,
    warp: false,
    zoom: 1,
    quality: 'high',
  },
)

const containerRef = ref<HTMLDivElement | null>(null)
const glCanvasRef = ref<HTMLCanvasElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
let glRenderer: GalleryWebGLRenderer | null = null

function stampGlow(
  c: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  radius: number,
  alpha: number,
) {
  if (alpha <= 0.01 || radius <= 0.5) return
  c.globalAlpha = alpha > 1 ? 1 : alpha
  c.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2)
}

function createRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

interface Star {
  x: number
  y: number
  size: number
  phase: number
  speed: number
  warm: boolean
  alpha: number
}

interface FloatingParticle {
  x: number
  y: number
  vx: number
  vy: number
  sway: number
  size: number
  phase: number
  alpha: number
}

interface BridgeCar {
  lane: 0 | 1
  speed: number
  phase: number
  len: number
}

interface CloudPuff {
  x: number
  y: number
  rx: number
  ry: number
  speed: number
  alpha: number
}

interface RainCol {
  x: number
  y: number
  speed: number
  len: number
  alpha: number
}

let ctx: CanvasRenderingContext2D | null = null
let sceneCanvas: HTMLCanvasElement | null = null
let sceneCtx: CanvasRenderingContext2D | null = null
let resizeObserver: ResizeObserver | null = null
let rafId: number | null = null
let width = 0
let height = 0
let sceneW = 0
let sceneH = 0
let dpr = 1
let startTime = 0
let lastFrameTime = 0
let lastRenderTime = 0
let energy = props.active ? 1 : 0.35
let smoothPx = 0
let smoothPy = 0
let smoothZoom = props.zoom
let gearPhase = 0
let dialPhase = 0
let journeyRush = 0
let warpProgress = 0
let lastPointerRippleX = -999
let lastPointerRippleY = -999

// Real-time 2D Wave-Equation Water Interference Physics (Nature / Technology / Journey)
const RIPPLE_W = 132
const RIPPLE_H = 50
let rippleBuf1: Float32Array | null = null
let rippleBuf2: Float32Array | null = null
let rippleCanvas: HTMLCanvasElement | null = null
let rippleCtx: CanvasRenderingContext2D | null = null
let rippleImgData: ImageData | null = null
let lastAutoDropTime = 0

interface FlowFieldNode {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  hueShift: number
}
let flowNodes: FlowFieldNode[] = []

function ensureWaterPhysics() {
  if (rippleBuf1 && rippleBuf2 && rippleCanvas && rippleCtx && rippleImgData) return
  rippleBuf1 = new Float32Array(RIPPLE_W * RIPPLE_H)
  rippleBuf2 = new Float32Array(RIPPLE_W * RIPPLE_H)
  rippleCanvas = document.createElement('canvas')
  rippleCanvas.width = RIPPLE_W
  rippleCanvas.height = RIPPLE_H
  rippleCtx = rippleCanvas.getContext('2d')
  if (rippleCtx) {
    rippleImgData = rippleCtx.createImageData(RIPPLE_W, RIPPLE_H)
  }
  // Seed initial interference ripples
  dropWaterRipple(RIPPLE_W * 0.34, RIPPLE_H * 0.45, 360)
  dropWaterRipple(RIPPLE_W * 0.66, RIPPLE_H * 0.55, 360)
}

function dropWaterRipple(cx: number, cy: number, strength = 320, radius = 2) {
  if (!rippleBuf1) return
  const ix = Math.round(cx)
  const iy = Math.round(cy)
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = ix + dx
      const y = iy + dy
      if (x > 1 && x < RIPPLE_W - 2 && y > 1 && y < RIPPLE_H - 2) {
        const dist = Math.hypot(dx, dy)
        if (dist <= radius + 0.25) {
          rippleBuf1[y * RIPPLE_W + x] = (rippleBuf1[y * RIPPLE_W + x] ?? 0) + strength * (1 - dist / (radius + 0.6))
        }
      }
    }
  }
}

function stepAndDrawWaterPhysics(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  t: number,
  palette: 'nature' | 'technology' | 'journey',
) {
  if (isMobileDevice()) return
  ensureWaterPhysics()
  if (!rippleBuf1 || !rippleBuf2 || !rippleCanvas || !rippleCtx || !rippleImgData) return

  const waterH = h - horizonY
  if (waterH < 12) return

  // Ambient raindrop / ripple interference seeds
  const dropInterval = palette === 'journey' ? 0.85 : 1.05
  if (t - lastAutoDropTime > dropInterval) {
    lastAutoDropTime = t
    const rx = 10 + ((Math.sin(t * 17.3) * 0.5 + 0.5) * (RIPPLE_W - 20))
    const ry = 6 + ((Math.cos(t * 13.7) * 0.5 + 0.5) * (RIPPLE_H - 12))
    dropWaterRipple(rx, ry, 280 + energy * 140, 2)
  }

  // Interactive mouse perturbation directly on the water surface
  if (props.active && (Math.abs(props.pointerX) > 0.002 || Math.abs(props.pointerY) > 0.002)) {
    const mx = (props.pointerX * 0.5 + 0.5) * w
    const my = (props.pointerY * 0.5 + 0.5) * h
    if (my >= horizonY - 12) {
      const gx = (mx / w) * RIPPLE_W
      const gy = Math.max(2, Math.min(RIPPLE_H - 3, ((my - horizonY) / waterH) * RIPPLE_H))
      const moved = Math.hypot(gx - lastPointerRippleX, gy - lastPointerRippleY)
      if (moved > 0.45) {
        dropWaterRipple(gx, gy, 340, 2)
        lastPointerRippleX = gx
        lastPointerRippleY = gy
      }
    }
  }

  // 2D Wave Equation iteration + caustic normal specular shading
  const data = rippleImgData.data
  const damping = 0.972
  const b1 = rippleBuf1
  const b2 = rippleBuf2

  for (let y = 1; y < RIPPLE_H - 1; y++) {
    const row = y * RIPPLE_W
    for (let x = 1; x < RIPPLE_W - 1; x++) {
      const i = row + x
      const val = (((b1[i - 1]! + b1[i + 1]! + b1[i - RIPPLE_W]! + b1[i + RIPPLE_W]!) * 0.5) - b2[i]!) * damping
      b2[i] = val

      const dx = b1[i + 1]! - b1[i - 1]!
      const dy = b1[i + RIPPLE_W]! - b1[i - RIPPLE_W]!
      const spec = Math.max(0, dx * 0.62 + dy * 0.62)
      const mag = Math.abs(val)
      const energyPix = spec * 1.45 + mag * 0.52
      const pIdx = i * 4

      if (energyPix < 2.2) {
        data[pIdx + 3] = 0
        continue
      }

      const alpha = Math.min(225, Math.round(energyPix * (1.25 + energy * 0.55)))
      if (palette === 'nature') {
        data[pIdx] = Math.min(255, Math.round(48 + spec * 1.1))
        data[pIdx + 1] = Math.min(255, Math.round(215 + spec * 0.9))
        data[pIdx + 2] = Math.min(255, Math.round(190 + spec * 1.1))
      } else if (palette === 'technology') {
        const pinkShift = val < -4 ? Math.min(180, -val * 3.2) : 0
        data[pIdx] = Math.min(255, Math.round(65 + pinkShift + spec * 0.95))
        data[pIdx + 1] = Math.min(255, Math.round(195 + spec * 0.9))
        data[pIdx + 2] = 255
      } else {
        data[pIdx] = 255
        data[pIdx + 1] = Math.min(255, Math.round(172 + spec * 1.15))
        data[pIdx + 2] = Math.min(255, Math.round(82 + spec * 1.35))
      }
      data[pIdx + 3] = alpha
    }
  }

  rippleBuf1 = b2
  rippleBuf2 = b1

  rippleCtx.putImageData(rippleImgData, 0, 0)
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = 0.72 + energy * 0.24
  c.imageSmoothingEnabled = true
  c.drawImage(rippleCanvas, 0, horizonY, w, waterH)
  c.restore()
}

function initFlowFieldNodes() {
  flowNodes = []
  const count = isMobileDevice() ? 55 : 150
  const rng = createRng(seedFromTheme(props.theme) ^ 0x517cc1b7)
  for (let i = 0; i < count; i++) {
    flowNodes.push({
      x: rng(),
      y: rng(),
      vx: 0,
      vy: 0,
      life: 40 + rng() * 140,
      hueShift: rng(),
    })
  }
}

function stepAndDrawFlowField(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  palette: 'history' | 'courage',
) {
  if (flowNodes.length === 0) initFlowFieldNodes()
  const pointerActive = props.active && (Math.abs(props.pointerX) > 0.002 || Math.abs(props.pointerY) > 0.002)
  const mx = (props.pointerX * 0.5 + 0.5) * w
  const my = (props.pointerY * 0.5 + 0.5) * h

  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = 'round'

  for (let i = 0; i < flowNodes.length; i++) {
    const n = flowNodes[i]!
    const px0 = n.x * w
    const py0 = n.y * h

    // Dynamic Curl-like vector field
    const ang =
      Math.sin(n.x * 5.2 + t * (palette === 'courage' ? 0.85 : 0.45)) * Math.PI +
      Math.cos(n.y * 5.8 - t * 0.4) * Math.PI
    let ax = Math.cos(ang) * (palette === 'courage' ? 0.00055 : 0.00032) + (palette === 'courage' ? 0.00038 : 0)
    let ay = Math.sin(ang) * (palette === 'courage' ? 0.00038 : 0.00032) - 0.00008

    // Interactive mouse vortex swirl
    if (pointerActive) {
      const dx = mx - px0
      const dy = my - py0
      const d2 = dx * dx + dy * dy
      if (d2 < 24000 && d2 > 20) {
        const d = Math.sqrt(d2)
        const pull = (1 - d / 155) * 0.0022
        ax += ((dx / d) * 0.55 - (dy / d) * 0.95) * pull
        ay += ((dy / d) * 0.55 + (dx / d) * 0.95) * pull
      }
    }

    n.vx = (n.vx + ax) * 0.91
    n.vy = (n.vy + ay) * 0.91
    n.x += n.vx
    n.y += n.vy
    n.life -= 1

    if (n.x < -0.02 || n.x > 1.02 || n.y < -0.02 || n.y > 1.02 || n.life <= 0) {
      n.x = ((i * 0.6180339 + t * 0.13) % 1 + 1) % 1
      n.y = ((i * 0.381966 + t * 0.07) % 1 + 1) % 1
      n.vx = 0
      n.vy = 0
      n.life = 70 + (i % 90)
      continue
    }

    const px1 = n.x * w
    const py1 = n.y * h
    const speed = Math.hypot(px1 - px0, py1 - py0)
    const trailScale = Math.min(4.2, 1.8 + speed * 0.65)
    const tx = px1 - (px1 - px0) * trailScale
    const ty = py1 - (py1 - py0) * trailScale

    const alpha = Math.min(0.75, (0.16 + speed * 0.12) * (0.65 + energy * 0.45))
    c.strokeStyle =
      palette === 'history'
        ? n.hueShift > 0.45
          ? '#ffd98a'
          : '#ffaa4c'
        : n.hueShift > 0.5
          ? '#fff2d6'
          : '#ff9b5e'
    c.lineWidth = Math.max(0.85, 0.9 + n.hueShift * 1.1)
    c.globalAlpha = alpha
    c.beginPath()
    c.moveTo(tx, ty)
    c.lineTo(px1, py1)
    c.stroke()
  }
  c.restore()
}

let cachedAurora1: CanvasGradient | null = null
let cachedAurora2: CanvasGradient | null = null
let cachedBgGrad: CanvasGradient | null = null

let stars: Star[] = []
let particles: FloatingParticle[] = []
let bridgeCars: BridgeCar[] = []
let drones: { y: number; speed: number; dir: 1 | -1; phase: number; cyan: boolean; size: number }[] = []
let clouds: CloudPuff[] = []
let rainCols: RainCol[] = []
// Stored in sceneW x sceneH coordinates so they stay pixel-locked during panel expand!
let beaconCoords: { x: number; y: number; phase: number; red: boolean }[] = []
let brazierCoords: { x: number; y: number }[] = []

let spMint: HTMLCanvasElement
let spCyan: HTMLCanvasElement
let spGold: HTMLCanvasElement
let spAmber: HTMLCanvasElement
let spWhite: HTMLCanvasElement
let spCrimson: HTMLCanvasElement
let spPink: HTMLCanvasElement
let spViolet: HTMLCanvasElement
let spBlue: HTMLCanvasElement
let spPrismGlows: HTMLCanvasElement[] = []
let spPrismBokeh: HTMLCanvasElement[] = []

const PRISM_RGB: readonly [number, number, number][] = [
  [59, 130, 246],
  [236, 72, 153],
  [34, 211, 238],
  [168, 85, 247],
]

interface ConstellationNode {
  x: number
  y: number
  z: number
  bx: number
  by: number
  bz: number
  brainPathId: number // ordered 3D anatomical curve ID
  brainOrder: number // sequential index along the anatomical curve
  brainKind: 0 | 1 | 2 | 3 | 4 // 0: outline/rim, 1: cortical gyrus, 2: cerebellum, 3: brainstem, 4: commissural bridge
  inIdleWeb: boolean // stable subset for idle constellation web (prevents Z-sort parity flicker)
  vx: number
  vy: number
  vz: number
  colorIdx: number
  isHub: boolean
  size: number
  phase: number
}
let constellationNodes: ConstellationNode[] = []

function ensureSprites() {
  spMint = getGlowSprite('mint', 'rgba(180,255,215,1)', 'rgba(45,212,191,0.38)')
  spCyan = getGlowSprite('cyan', 'rgba(165,245,255,1)', 'rgba(56,189,248,0.38)')
  spGold = getGlowSprite('gold', 'rgba(255,242,190,1)', 'rgba(251,191,96,0.38)')
  spAmber = getGlowSprite('amber', 'rgba(255,200,100,1)', 'rgba(245,130,20,0.36)')
  spWhite = getGlowSprite('white', 'rgba(255,255,255,1)', 'rgba(220,238,255,0.32)')
  spCrimson = getGlowSprite('crimson', 'rgba(255,140,80,1)', 'rgba(244,63,94,0.36)')
  spPink = getGlowSprite('pink', 'rgba(255,165,210,1)', 'rgba(236,72,153,0.36)')
  spViolet = getGlowSprite('violet', 'rgba(210,165,255,1)', 'rgba(139,92,246,0.36)')
  spBlue = getGlowSprite('blue', 'rgba(147,197,253,1)', 'rgba(59,130,246,0.34)')
  spPrismGlows = [spBlue, spPink, spCyan, spViolet]
  spPrismBokeh = PRISM_RGB.map((rgb, idx) => getBokehSprite(`prism-${idx}`, [...rgb]))
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function isMobileDevice() {
  return typeof document !== 'undefined' && document.documentElement.dataset.device === 'mobile'
}

function isGalleryTheme(theme: EffectTheme) {
  return (
    theme === 'nature' ||
    theme === 'technology' ||
    theme === 'journey' ||
    theme === 'history' ||
    theme === 'courage'
  )
}

function seedFromTheme(theme: EffectTheme): number {
  let h = 2166136261
  for (let i = 0; i < theme.length; i++) {
    h ^= theme.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function initSceneData() {
  const rng = createRng(seedFromTheme(props.theme))
  const mobile = isMobileDevice()

  stars = []
  particles = []
  drones = []
  clouds = []
  rainCols = []

  const starCount = mobile ? 36 : 78
  for (let i = 0; i < starCount; i++) {
    stars.push({
      x: rng(),
      y: rng(),
      size: 0.6 + rng() * rng() * 2.0,
      phase: rng() * Math.PI * 2,
      speed: 1.0 + rng() * 2.4,
      warm: rng() > 0.72,
      alpha: 0.28 + rng() * 0.72,
    })
  }

  const pCount = mobile ? 24 : 46
  for (let i = 0; i < pCount; i++) {
    particles.push({
      x: rng(),
      y: rng(),
      vx: (rng() - 0.5) * 0.03,
      vy: 0.018 + rng() * 0.055,
      sway: 0.014 + rng() * 0.04,
      size: 1.0 + rng() * 2.4,
      phase: rng() * Math.PI * 2,
      alpha: 0.35 + rng() * 0.65,
    })
  }

  const droneCount = mobile ? 5 : 8
  for (let i = 0; i < droneCount; i++) {
    drones.push({
      y: 0.18 + rng() * 0.36,
      speed: 0.032 + rng() * 0.06,
      dir: rng() > 0.5 ? 1 : -1,
      phase: rng(),
      cyan: rng() > 0.4,
      size: 1.2 + rng() * 1.1,
    })
  }

  bridgeCars = []
  const carCount = mobile ? 10 : 18
  for (let i = 0; i < carCount; i++) {
    bridgeCars.push({
      lane: i % 2 === 0 ? 0 : 1,
      speed: 0.045 + rng() * 0.055,
      phase: rng(),
      len: 7 + rng() * 5,
    })
  }

  const cloudCount = mobile ? 10 : 18
  for (let i = 0; i < cloudCount; i++) {
    clouds.push({
      x: rng(),
      y: 0.56 + rng() * 0.34,
      rx: 0.14 + rng() * 0.22,
      ry: 0.032 + rng() * 0.055,
      speed: 0.004 + rng() * 0.011,
      alpha: 0.22 + rng() * 0.42,
    })
  }

  const rainCount = mobile ? 20 : 38
  for (let i = 0; i < rainCount; i++) {
    rainCols.push({
      x: rng(),
      y: rng(),
      speed: 0.14 + rng() * 0.32,
      len: 0.08 + rng() * 0.18,
      alpha: 0.24 + rng() * 0.56,
    })
  }

  // 3D spherical constellation nodes for Technology (Neon Prism Polyhedron -> True 3D Holographic Human Brain on click)
  constellationNodes = []

  // Helper: smooth Catmull-Rom interpolation along a 3D control polyline
  function sampleCurve3D(pts: [number, number, number][], count: number): [number, number, number][] {
    const out: [number, number, number][] = []
    const segs = pts.length - 1
    if (segs <= 0) return out
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (i / (count - 1)) * segs
      const seg = Math.min(segs - 1, Math.floor(u))
      const f = u - seg
      const p0 = pts[Math.max(0, seg - 1)]!
      const p1 = pts[seg]!
      const p2 = pts[Math.min(segs, seg + 1)]!
      const p3 = pts[Math.min(segs, seg + 2)]!
      const f2 = f * f
      const f3 = f2 * f
      const interp = (idx: 0 | 1 | 2) =>
        0.5 *
        (2 * p1[idx] +
          (-p0[idx] + p2[idx]) * f +
          (2 * p0[idx] - 5 * p1[idx] + 4 * p2[idx] - p3[idx]) * f2 +
          (-p0[idx] + 3 * p1[idx] - 3 * p2[idx] + p3[idx]) * f3)
      out.push([interp(0), interp(1), interp(2)])
    }
    return out
  }

  // Lift a 2D lateral cerebrum coordinate (x, y) onto the curved 3D surface of Left (-1) or Right (+1) hemisphere
  function liftHemisphere(x: number, y: number, side: -1 | 1, depthScale = 1): [number, number, number] {
    const radial = Math.min(1, Math.hypot(x / 0.89, (y + 0.14) / 0.62))
    const dome = Math.sqrt(Math.max(0.03, 1 - radial * radial * 0.86))
    const z = side * (0.08 + dome * 0.48 * depthScale)
    return [x, y, z]
  }

  // Lift a 2D cerebellar coordinate onto Left/Right 3D cerebellar hemisphere
  function liftCerebellum(x: number, y: number, side: -1 | 1, depthScale = 1): [number, number, number] {
    const radial = Math.min(1, Math.hypot((x - 0.50) / 0.25, (y - 0.45) / 0.19))
    const dome = Math.sqrt(Math.max(0.05, 1 - radial * radial * 0.82))
    const z = side * (0.06 + dome * 0.30 * depthScale)
    return [x, y, z]
  }

  const curves3D: { kind: 0 | 1 | 2 | 3 | 4; samples: number; pts: [number, number, number][] }[] = []

  // Lateral 2D templates mirrored onto BOTH Left & Right 3D hemispheres
  const outerSilhouette2D: [number, number][] = [
    [-0.46, 0.24],
    [-0.72, 0.16],
    [-0.87, -0.02],
    [-0.86, -0.26],
    [-0.72, -0.49],
    [-0.46, -0.66],
    [-0.12, -0.73],
    [0.24, -0.70],
    [0.56, -0.57],
    [0.79, -0.35],
    [0.88, -0.08],
    [0.82, 0.15],
    [0.64, 0.25],
    [0.40, 0.27],
    [0.22, 0.34],
    [-0.02, 0.37],
    [-0.26, 0.34],
    [-0.46, 0.24],
  ]

  // Paramedian dorsal ridge framing the 3D longitudinal fissure between hemispheres
  const medialArch2D: [number, number][] = [
    [-0.76, -0.10],
    [-0.64, -0.42],
    [-0.36, -0.64],
    [0.02, -0.72],
    [0.42, -0.63],
    [0.72, -0.38],
    [0.80, -0.04],
  ]

  const gyriTemplates2D: [number, number][][] = [
    // Sylvian fissure (lateral sulcus)
    [[-0.44, 0.21], [-0.24, 0.12], [0.02, 0.05], [0.26, -0.02], [0.45, -0.12]],
    // Frontal upper winding gyrus
    [[-0.76, -0.10], [-0.61, -0.15], [-0.55, -0.30], [-0.66, -0.40], [-0.50, -0.50], [-0.32, -0.46], [-0.26, -0.59]],
    // Frontal lower winding gyrus
    [[-0.66, 0.07], [-0.48, 0.03], [-0.39, -0.11], [-0.23, -0.08], [-0.20, -0.25], [-0.38, -0.32]],
    // Central sulcus
    [[-0.08, -0.68], [-0.14, -0.49], [-0.01, -0.34], [-0.10, -0.17], [0.05, -0.05]],
    // Parietal gyrus
    [[0.16, -0.65], [0.08, -0.46], [0.23, -0.33], [0.15, -0.15], [0.33, -0.10]],
    // Occipital winding gyrus
    [[0.48, -0.54], [0.38, -0.38], [0.58, -0.28], [0.48, -0.11], [0.71, -0.08], [0.64, 0.10], [0.46, 0.11]],
    // Temporal lobe gyrus
    [[-0.32, 0.25], [-0.10, 0.22], [0.12, 0.16], [0.32, 0.12], [0.44, 0.05]],
  ]

  const cerebellumOuter2D: [number, number][] = [
    [0.32, 0.31], [0.54, 0.29], [0.72, 0.37], [0.70, 0.51], [0.54, 0.60], [0.35, 0.56], [0.26, 0.44], [0.32, 0.31],
  ]
  const cerebellumFolia2D: [number, number][][] = [
    [[0.33, 0.39], [0.51, 0.38], [0.66, 0.41]],
    [[0.33, 0.49], [0.51, 0.48], [0.65, 0.50]],
  ]

  for (const side of [-1, 1] as const) {
    // Outer silhouette curving laterally in 3D
    curves3D.push({
      kind: 0,
      samples: mobile ? 16 : 28,
      pts: outerSilhouette2D.map(([x, y]) => liftHemisphere(x, y, side, 0.72)),
    })
    // Inner longitudinal fissure arch (tight to midline z = ±0.09)
    curves3D.push({
      kind: 0,
      samples: mobile ? 9 : 16,
      pts: medialArch2D.map(([x, y]) => [x, y, side * 0.095]),
    })
    // Full 3D convex lateral cortical gyri folds
    for (const gyrus of gyriTemplates2D) {
      curves3D.push({
        kind: 1,
        samples: mobile ? 5 : 9,
        pts: gyrus.map(([x, y]) => liftHemisphere(x, y, side, 1.0)),
      })
    }
    // Bilateral 3D cerebellum + folia
    curves3D.push({
      kind: 2,
      samples: mobile ? 7 : 12,
      pts: cerebellumOuter2D.map(([x, y]) => liftCerebellum(x, y, side, 0.85)),
    })
    for (const folia of cerebellumFolia2D) {
      curves3D.push({
        kind: 2,
        samples: mobile ? 3 : 5,
        pts: folia.map(([x, y]) => liftCerebellum(x, y, side, 1.05)),
      })
    }
  }

  // 3D Cylindrical Brainstem (4 meridian tracts around tapered pons -> medulla)
  for (let m = 0; m < 4; m++) {
    const ang = (m / 4) * Math.PI * 2 + 0.35
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    curves3D.push({
      kind: 3,
      samples: mobile ? 4 : 6,
      pts: [
        [0.14 + ca * 0.13, 0.35, sa * 0.13],
        [0.12 + ca * 0.14, 0.48, sa * 0.14],
        [0.17 + ca * 0.10, 0.65, sa * 0.10],
        [0.21 + ca * 0.07, 0.85, sa * 0.07],
      ],
    })
  }

  // 3D Inter-hemispheric Corpus Callosum neural bridges arching across the longitudinal fissure
  const bridgeSpecs: [number, number][] = [
    [-0.36, -0.22],
    [-0.02, -0.34],
    [0.34, -0.24],
  ]
  for (const [bx0, by0] of bridgeSpecs) {
    curves3D.push({
      kind: 4,
      samples: mobile ? 4 : 6,
      pts: [
        [bx0, by0 + 0.05, -0.30],
        [bx0, by0 - 0.02, -0.12],
        [bx0, by0 - 0.04, 0.0],
        [bx0, by0 - 0.02, 0.12],
        [bx0, by0 + 0.05, 0.30],
      ],
    })
  }

  let globalIdx = 0
  for (let pathId = 0; pathId < curves3D.length; pathId++) {
    const curve = curves3D[pathId]!
    const sampled = sampleCurve3D(curve.pts, curve.samples)
    for (let order = 0; order < sampled.length; order++) {
      const [bx, by, bz] = sampled[order]!
      const u = rng()
      const v = rng()
      const theta = u * Math.PI * 2
      const phi = Math.acos(2 * v - 1)
      const r = 0.26 + Math.pow(rng(), 0.72) * 0.74
      const colorIdx =
        curve.kind === 0
          ? 2 // holographic cyan contour
          : curve.kind === 2
            ? 3 // violet cerebellum
            : curve.kind === 3
              ? 0 // electric blue brainstem
              : curve.kind === 4
                ? 1 // magenta-pink corpus callosum bridges
                : Math.floor(rng() * 4)

      constellationNodes.push({
        x: r * Math.sin(phi) * Math.cos(theta),
        y: r * Math.sin(phi) * Math.sin(theta),
        z: r * Math.cos(phi),
        bx,
        by,
        bz,
        brainPathId: pathId,
        brainOrder: order,
        brainKind: curve.kind,
        inIdleWeb: globalIdx % 2 === 0,
        vx: (rng() - 0.5) * 0.06,
        vy: (rng() - 0.5) * 0.06,
        vz: (rng() - 0.5) * 0.06,
        colorIdx,
        isHub: globalIdx < 8,
        size: curve.kind === 0 ? 1.4 : globalIdx < 8 ? 2.9 : 1.05 + rng() * 1.35,
        phase: rng() * Math.PI * 2,
      })
      globalIdx++
    }
  }
}

function paintCloudBank(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  topColor: string,
  botColor: string,
) {
  const g = c.createLinearGradient(cx, cy - ry, cx, cy + ry)
  g.addColorStop(0, topColor)
  g.addColorStop(1, botColor)
  c.fillStyle = g
  c.beginPath()
  c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  c.ellipse(cx - rx * 0.48, cy + ry * 0.12, rx * 0.62, ry * 0.78, 0, 0, Math.PI * 2)
  c.ellipse(cx + rx * 0.5, cy + ry * 0.15, rx * 0.58, ry * 0.72, 0, 0, Math.PI * 2)
  c.fill()
}

function paintSunsetCloudBank(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  litColor: string,
  shadowColor: string,
  rimColor: string,
) {
  c.save()
  const body = c.createRadialGradient(cx, cy - ry * 0.3, rx * 0.08, cx, cy, rx * 1.12)
  body.addColorStop(0, shadowColor)
  body.addColorStop(0.62, shadowColor)
  body.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = body
  c.beginPath()
  c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  c.fill()

  const lobes = [
    { dx: -0.42, dy: 0.08, s: 0.60 },
    { dx: 0.0, dy: -0.06, s: 0.76 },
    { dx: 0.44, dy: 0.10, s: 0.56 },
  ]
  for (const lobe of lobes) {
    const lx = cx + rx * lobe.dx
    const ly = cy + ry * lobe.dy
    const lr = rx * lobe.s
    const grad = c.createRadialGradient(lx, ly + ry * 0.32, lr * 0.06, lx, ly, lr)
    grad.addColorStop(0, litColor)
    grad.addColorStop(0.55, shadowColor)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = grad
    c.beginPath()
    c.ellipse(lx, ly, lr * 0.92, ry * 1.05, 0, 0, Math.PI * 2)
    c.fill()
  }

  c.globalCompositeOperation = 'lighter'
  const rim = c.createLinearGradient(cx, cy + ry * 0.1, cx, cy + ry * 1.05)
  rim.addColorStop(0, 'rgba(0,0,0,0)')
  rim.addColorStop(0.55, rimColor)
  rim.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = rim
  c.beginPath()
  c.ellipse(cx, cy + ry * 0.48, rx * 0.72, ry * 0.34, 0, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

// Detailed Architectural Building helper for Technology skyline
function paintDetailedTower(
  c: CanvasRenderingContext2D,
  rng: () => number,
  x: number,
  horizonY: number,
  bw: number,
  bh: number,
  style: 'glass' | 'stepped' | 'diagrid' | 'slanted',
  litLeft: string,
  litRight: string,
  winPrimary: string,
  rimColor: string,
  depthScale: number,
) {
  const by = horizonY - bh
  const split = bw * 0.62

  // 1. Main architectural silhouette with 3D directional glass gradient
  const drawBody = (rx: number, ry: number, rw: number, rh: number) => {
    const leftW = rw * 0.62
    const gL = c.createLinearGradient(rx, ry, rx + leftW, ry + rh)
    gL.addColorStop(0, litLeft)
    gL.addColorStop(1, '#040d1e')
    c.fillStyle = gL
    c.fillRect(rx, ry, leftW, rh)

    const gR = c.createLinearGradient(rx + leftW, ry, rx + rw, ry + rh)
    gR.addColorStop(0, litRight)
    gR.addColorStop(1, '#020712')
    c.fillStyle = gR
    c.fillRect(rx + leftW, ry, rw - leftW, rh)

    // Subtle vertical glass curtain-wall mullion reflections
    c.fillStyle = 'rgba(147, 224, 255, 0.08)'
    const mullionStep = Math.max(5, rw / 7)
    for (let mx = rx + mullionStep; mx < rx + leftW - 2; mx += mullionStep) {
      c.fillRect(mx, ry, 1, rh)
    }

    // Crisp rim highlight on lit corner & roofline
    c.fillStyle = rimColor
    c.fillRect(rx, ry, rw, 1.3)
    c.fillRect(rx, ry, 1.2, rh)
    c.fillStyle = 'rgba(186, 240, 255, 0.22)'
    c.fillRect(rx + leftW - 0.6, ry, 1.2, rh)
  }

  if (style === 'stepped') {
    drawBody(x, by + bh * 0.28, bw, bh * 0.72)
    drawBody(x + bw * 0.12, by + bh * 0.12, bw * 0.76, bh * 0.17)
    drawBody(x + bw * 0.26, by, bw * 0.48, bh * 0.13)
  } else if (style === 'slanted') {
    c.beginPath()
    c.moveTo(x, horizonY)
    c.lineTo(x, by + bw * 0.42)
    c.lineTo(x + bw, by)
    c.lineTo(x + bw, horizonY)
    c.closePath()
    const g = c.createLinearGradient(x, by, x + bw, by)
    g.addColorStop(0, litLeft)
    g.addColorStop(0.65, litRight)
    g.addColorStop(1, '#020814')
    c.fillStyle = g
    c.fill()
    c.strokeStyle = rimColor
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(x, by + bw * 0.42)
    c.lineTo(x + bw, by)
    c.stroke()
  } else {
    drawBody(x, by, bw, bh)
  }

  // 2. Architectural Diagrid structural bracing for hero towers
  if (style === 'diagrid') {
    c.save()
    c.beginPath()
    c.rect(x, by, bw, bh)
    c.clip()
    c.strokeStyle = 'rgba(125, 232, 255, 0.22)'
    c.lineWidth = 1
    const step = Math.max(14, bw * 0.48)
    for (let dy = by - bw; dy < horizonY + bw; dy += step) {
      c.beginPath()
      c.moveTo(x, dy)
      c.lineTo(x + bw, dy + bw * 0.85)
      c.moveTo(x + bw, dy)
      c.lineTo(x, dy + bw * 0.85)
      c.stroke()
    }
    c.restore()
  }

  // 3. Illuminated Sky-Lobby horizontal light bands (gives authentic modern skyscraper scale!)
  const bandCount = Math.max(1, Math.floor(bh / 85))
  for (let b = 1; b <= bandCount; b++) {
    const bandY = by + (b / (bandCount + 1)) * bh
    c.fillStyle = b % 2 === 0 ? 'rgba(125, 245, 255, 0.58)' : 'rgba(255, 218, 148, 0.46)'
    c.fillRect(x + 2, bandY, bw - 4, 2.2)
  }

  // 4. Fine-grained office window strips (horizontal floor ribbons + selective lit rooms)
  const floorStep = Math.max(5.5, 7.5 - depthScale * 1.2)
  const rows = Math.floor((bh - 14) / floorStep)
  const startY = style === 'slanted' ? by + bw * 0.45 : by + 8
  for (let r = 0; r < rows; r++) {
    const wy = startY + r * floorStep
    if (wy > horizonY - 6) break
    if (rng() < 0.22) continue
    // Subtle continuous glass floor reflection
    c.fillStyle = 'rgba(96, 185, 255, 0.08)'
    c.fillRect(x + 3, wy, split - 5, 1.8)
    // Individual lit office bays
    const cols = Math.max(2, Math.floor((split - 6) / 5.5))
    for (let col = 0; col < cols; col++) {
      if (rng() < 0.46) continue
      const wx = x + 3 + col * 5.2
      if (wx + 3 > x + split - 2) break
      const warm = rng() > 0.82
      c.fillStyle = warm ? 'rgba(255, 224, 152, 0.78)' : winPrimary
      c.fillRect(wx, wy, 3.2, 1.9)
    }
  }

  // 5. Rooftop neon accent strip & spire antenna
  if (style !== 'slanted' && rng() > 0.4) {
    c.fillStyle = rng() > 0.5 ? 'rgba(56, 232, 255, 0.72)' : 'rgba(165, 180, 252, 0.65)'
    c.fillRect(x + 2, by + 3, split - 4, 1.8)
  }

  if (depthScale > 0.45 && rng() > 0.52) {
    const sx = x + bw * 0.5
    const spireH = 22 + rng() * 44
    c.strokeStyle = 'rgba(165, 230, 255, 0.65)'
    c.lineWidth = 1.3
    c.beginPath()
    c.moveTo(sx, by)
    c.lineTo(sx, by - spireH)
    c.stroke()
    beaconCoords.push({ x: sx, y: by - spireH, phase: rng() * Math.PI * 2, red: rng() > 0.5 })
  }
}

function drawParthenonTemple(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  offsetX = 0,
) {
  const hillY = h * 0.74
  const templeW = Math.min(w * 0.64, h * 0.74)
  const tx = w * 0.5 - templeW * 0.5
  const cx = w * 0.5
  const podiumY = hillY - h * 0.02
  const colH = Math.min(h * 0.27, templeW * 0.43)
  const archY = podiumY - colH

  brazierCoords = []

  c.save()
  if (offsetX !== 0) c.translate(-offsetX, 0)

  // Soft warm sanctuary aura rising behind the ancient marble ruins
  c.save()
  c.globalCompositeOperation = 'lighter'
  const templeAura = c.createRadialGradient(cx, archY + colH * 0.35, templeW * 0.05, cx, archY + colH * 0.35, templeW * 0.72)
  templeAura.addColorStop(0, 'rgba(248, 194, 112, 0.22)')
  templeAura.addColorStop(0.55, 'rgba(196, 118, 54, 0.08)')
  templeAura.addColorStop(1, 'rgba(0, 0, 0, 0)')
  c.fillStyle = templeAura
  c.fillRect(tx - templeW * 0.3, archY - colH * 0.6, templeW * 1.6, colH * 1.9)
  c.restore()

  // -------------------------------------------------------------------------
  // 1. Ancient Acropolis limestone retaining wall beneath the temple terrace
  // -------------------------------------------------------------------------
  const wallY = podiumY + 19.5
  const wallGrad = c.createLinearGradient(cx, wallY, cx, wallY + 46)
  wallGrad.addColorStop(0, '#3a2417')
  wallGrad.addColorStop(0.5, '#21130c')
  wallGrad.addColorStop(1, '#0d0705')
  c.fillStyle = wallGrad
  c.fillRect(tx - 58, wallY, templeW + 116, 48)
  // Cyclopean ashlar stone courses on the Acropolis terrace wall
  c.strokeStyle = 'rgba(14, 7, 4, 0.42)'
  c.lineWidth = 0.85
  for (let row = 0; row < 4; row++) {
    const ry = wallY + row * 10.5
    c.beginPath()
    c.moveTo(tx - 56, ry)
    c.lineTo(tx + templeW + 56, ry)
    for (let k = 0; k < 14; k++) {
      const rx = tx - 48 + (k + (row % 2) * 0.5) * ((templeW + 96) / 14)
      c.moveTo(rx, ry)
      c.lineTo(rx, ry + 10.5)
    }
    c.stroke()
  }

  // -------------------------------------------------------------------------
  // 2. Deep recessed sanctuary cella with ruined inner wall & sacred warm glow
  // -------------------------------------------------------------------------
  const cellaGrad = c.createLinearGradient(cx, archY, cx, podiumY)
  cellaGrad.addColorStop(0, '#0c0604')
  cellaGrad.addColorStop(0.62, '#1b0f09')
  cellaGrad.addColorStop(1, '#2c170b')
  c.fillStyle = cellaGrad
  c.beginPath()
  c.moveTo(tx + templeW * 0.07, archY + 2)
  c.lineTo(tx + templeW * 0.72, archY + 2)
  // Weathered broken inner cella wall slope on the right
  c.lineTo(tx + templeW * 0.76, archY + colH * 0.22)
  c.lineTo(tx + templeW * 0.81, archY + colH * 0.34)
  c.lineTo(tx + templeW * 0.85, archY + colH * 0.56)
  c.lineTo(tx + templeW * 0.85, podiumY)
  c.lineTo(tx + templeW * 0.07, podiumY)
  c.closePath()
  c.fill()

  // Sacred golden inner shrine glow radiating from the central sanctuary doorway
  const shrineW = templeW * 0.16
  const shrineH = colH * 0.62
  const shrineGlow = c.createRadialGradient(cx, podiumY - shrineH * 0.45, 2, cx, podiumY - shrineH * 0.45, templeW * 0.35)
  shrineGlow.addColorStop(0, 'rgba(255, 206, 118, 0.32)')
  shrineGlow.addColorStop(0.45, 'rgba(214, 124, 48, 0.10)')
  shrineGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  c.fillStyle = shrineGlow
  c.fillRect(tx + templeW * 0.07, archY, templeW * 0.78, colH)

  // Distant recessed inner cella columns (partially weathered)
  c.fillStyle = 'rgba(66, 39, 22, 0.42)'
  for (let i = 0; i < 4; i++) {
    const u = (i + 0.5) / 4
    const ix = tx + templeW * 0.16 + u * templeW * 0.62
    const topDrop = i === 3 ? colH * 0.32 : 8
    c.fillRect(ix - 3, archY + topDrop, 6, colH - topDrop)
  }
  // Weathered central sanctuary portal frame
  c.strokeStyle = 'rgba(232, 182, 108, 0.28)'
  c.lineWidth = 1.15
  c.strokeRect(cx - shrineW * 0.5, podiumY - shrineH, shrineW, shrineH)

  // -------------------------------------------------------------------------
  // 3. Three-stepped weathered Pentelic marble crepidoma podium with chipped blocks
  // -------------------------------------------------------------------------
  for (let s = 0; s < 3; s++) {
    const pad = s * 10
    const sy = podiumY + s * 6.5
    const stepW = templeW + pad * 2
    const sg = c.createLinearGradient(tx - pad, sy, tx + templeW + pad, sy)
    sg.addColorStop(0, '#4f3421')
    sg.addColorStop(0.28, '#956a42')
    sg.addColorStop(0.5, '#c2945e')
    sg.addColorStop(0.75, '#784f2f')
    sg.addColorStop(1, '#2b1a10')
    c.fillStyle = sg
    c.fillRect(tx - pad, sy, stepW, 7)
    // Aged top bevel + under-step shadow
    c.fillStyle = 'rgba(248, 220, 166, 0.40)'
    c.fillRect(tx - pad, sy, stepW, 1.2)
    c.fillStyle = 'rgba(16, 8, 4, 0.48)'
    c.fillRect(tx - pad, sy + 5.7, stepW, 1.3)
    // Ashlar stone block joints + subtle worn chips
    c.strokeStyle = 'rgba(22, 11, 5, 0.32)'
    c.lineWidth = 0.75
    const blocks = 10 + s * 2
    c.beginPath()
    for (let b = 1; b < blocks; b++) {
      const bx = tx - pad + (b / blocks) * stepW
      c.moveTo(bx, sy + 0.8)
      c.lineTo(bx, sy + 6.4)
    }
    c.stroke()
    // Subtle dark weathered erosion chips on step edges
    c.fillStyle = 'rgba(18, 9, 5, 0.55)'
    c.fillRect(tx - pad + stepW * (0.21 + s * 0.08), sy, 5.5, 2.2)
    c.fillRect(tx - pad + stepW * (0.77 - s * 0.06), sy, 7.0, 2.5)
  }

  // -------------------------------------------------------------------------
  // 4. Eight aged & fluted Doric marble columns (7 standing + 1 historic fractured column)
  // -------------------------------------------------------------------------
  const colCount = 8
  const colW = Math.max(8.5, templeW * 0.056)
  for (let i = 0; i < colCount; i++) {
    const u = i / (colCount - 1)
    const cxCol = tx + templeW * 0.045 + u * (templeW * 0.91 - colW)
    const colCenter = cxCol + colW * 0.5
    const topW = colW * 0.84
    const botW = colW * 1.04
    const isBroken = i === 7 // iconic weathered broken outer column

    const brokenTopY = podiumY - colH * 0.56
    const topY = isBroken ? brokenTopY : archY + 9
    const frac = isBroken ? 0.56 : 1
    const curTopW = botW - (botW - topW) * frac

    // Tapered shaft path (jagged fractured crown if broken)
    const shaftPath = () => {
      c.beginPath()
      if (isBroken) {
        c.moveTo(colCenter - curTopW * 0.5, topY + 4)
        c.lineTo(colCenter - curTopW * 0.16, topY - 2.5)
        c.lineTo(colCenter + curTopW * 0.18, topY + 2.2)
        c.lineTo(colCenter + curTopW * 0.5, topY - 1.5)
      } else {
        c.moveTo(colCenter - topW * 0.5, topY)
        c.lineTo(colCenter + topW * 0.5, topY)
      }
      c.lineTo(colCenter + botW * 0.5, podiumY - 3)
      c.lineTo(colCenter - botW * 0.5, podiumY - 3)
      c.closePath()
    }

    // Aged Pentelic marble patina gradient (warm antique ochre-ivory to deep bronze shadow)
    const litFromRight = colCenter < cx
    const cg = c.createLinearGradient(
      litFromRight ? cxCol + colW : cxCol,
      archY,
      litFromRight ? cxCol : cxCol + colW,
      archY,
    )
    cg.addColorStop(0, '#f0d198')
    cg.addColorStop(0.24, '#c7975e')
    cg.addColorStop(0.62, '#6f4a2e')
    cg.addColorStop(1, '#24140b')
    shaftPath()
    c.fillStyle = cg
    c.fill()

    // Doric flutes, stacked stone drum seams, weathering patina stains & micro-cracks
    c.save()
    shaftPath()
    c.clip()
    for (const f of [-0.30, -0.10, 0.10, 0.30]) {
      const fxTop = colCenter + f * curTopW
      const fxBot = colCenter + f * botW
      c.strokeStyle = 'rgba(22, 10, 4, 0.32)'
      c.lineWidth = Math.max(0.8, colW * 0.075)
      c.beginPath()
      c.moveTo(fxTop, topY)
      c.lineTo(fxBot, podiumY - 4)
      c.stroke()
      c.strokeStyle = 'rgba(250, 224, 174, 0.14)'
      c.lineWidth = 0.55
      c.beginPath()
      c.moveTo(fxTop + 1, topY)
      c.lineTo(fxBot + 1, podiumY - 4)
      c.stroke()
    }

    // Stacked marble drum seams (stronger & slightly weathered)
    c.strokeStyle = 'rgba(20, 10, 5, 0.24)'
    c.lineWidth = 0.7
    for (let d = 1; d <= 5; d++) {
      const dy = archY + 9 + (d / 6) * (colH - 12)
      if (dy < topY) continue
      c.beginPath()
      c.moveTo(cxCol - 2, dy)
      c.lineTo(cxCol + colW + 2, dy)
      c.stroke()
    }

    // Organic age patina & rain-streaked discoloration bands
    const stainGrad = c.createLinearGradient(0, topY, 0, podiumY)
    stainGrad.addColorStop(0, 'rgba(24, 14, 10, 0.26)')
    stainGrad.addColorStop(0.28, 'rgba(32, 18, 12, 0.04)')
    stainGrad.addColorStop(0.76, 'rgba(28, 18, 12, 0.06)')
    stainGrad.addColorStop(1, 'rgba(18, 11, 7, 0.34)')
    c.fillStyle = stainGrad
    c.fillRect(cxCol - 3, topY - 4, colW + 6, podiumY - topY + 6)

    // Fine diagonal age fissures on select columns
    if (i === 1 || i === 4 || i === 6) {
      const crackY = archY + colH * (0.28 + (i % 3) * 0.18)
      c.strokeStyle = 'rgba(18, 9, 4, 0.45)'
      c.lineWidth = 0.75
      c.beginPath()
      c.moveTo(colCenter - colW * 0.32, crackY)
      c.lineTo(colCenter - colW * 0.05, crackY + 6)
      c.lineTo(colCenter + colW * 0.18, crackY + 14)
      c.stroke()
    }
    c.restore()

    if (isBroken) {
      // Sunlit fracture highlight on top of broken column
      c.strokeStyle = 'rgba(248, 214, 152, 0.55)'
      c.lineWidth = 0.9
      c.beginPath()
      c.moveTo(colCenter - curTopW * 0.5, topY + 4)
      c.lineTo(colCenter - curTopW * 0.16, topY - 2.5)
      c.lineTo(colCenter + curTopW * 0.18, topY + 2.2)
      c.lineTo(colCenter + curTopW * 0.5, topY - 1.5)
      c.stroke()
    } else {
      // Sculpted Doric capital: flaring echinus & square abacus slab
      c.fillStyle = '#ba8a52'
      c.beginPath()
      c.moveTo(colCenter - topW * 0.52, archY + 9.5)
      c.lineTo(colCenter - colW * 0.64, archY + 5.2)
      c.lineTo(colCenter + colW * 0.64, archY + 5.2)
      c.lineTo(colCenter + topW * 0.52, archY + 9.5)
      c.closePath()
      c.fill()
      c.fillStyle = '#d9ae72'
      c.fillRect(colCenter - colW * 0.68, archY + 1.5, colW * 1.36, 4.0)
      c.fillStyle = 'rgba(255, 232, 184, 0.45)'
      c.fillRect(colCenter - colW * 0.68, archY + 1.5, colW * 1.36, 0.95)
    }

    // Worn base ring
    c.fillStyle = '#7c5331'
    c.fillRect(colCenter - botW * 0.58, podiumY - 3.6, botW * 1.16, 3.6)

    // Twin aged bronze tripod braziers flanking the sanctuary entrance
    if (i === 2 || i === 5) {
      const bx = colCenter + (i === 2 ? templeW * 0.052 : -templeW * 0.052)
      const by = podiumY - 17
      c.strokeStyle = '#472b18'
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(bx - 5.2, podiumY)
      c.lineTo(bx - 2.2, by + 5)
      c.moveTo(bx + 5.2, podiumY)
      c.lineTo(bx + 2.2, by + 5)
      c.moveTo(bx, podiumY)
      c.lineTo(bx, by + 5)
      c.stroke()
      const bowlGrad = c.createLinearGradient(bx - 7, by, bx + 7, by + 6)
      bowlGrad.addColorStop(0, '#b57b42')
      bowlGrad.addColorStop(0.5, '#5b361d')
      bowlGrad.addColorStop(1, '#26140a')
      c.fillStyle = bowlGrad
      c.beginPath()
      c.arc(bx, by + 3.2, 6.8, 0, Math.PI)
      c.closePath()
      c.fill()
      c.strokeStyle = 'rgba(248, 214, 146, 0.62)'
      c.lineWidth = 0.9
      c.beginPath()
      c.moveTo(bx - 7.2, by + 3.2)
      c.lineTo(bx + 7.2, by + 3.2)
      c.stroke()
      brazierCoords.push({ x: bx, y: by })
    }
  }

  // -------------------------------------------------------------------------
  // 5. Weathered Doric Entablature (partially ruined on right end above broken column)
  // -------------------------------------------------------------------------
  const entH = 19
  const entTop = archY - entH + 2
  const entRight = tx + templeW * 0.905 // breaks organically past column 7

  const entPath = () => {
    c.beginPath()
    c.moveTo(tx - 6, entTop)
    c.lineTo(entRight - 6, entTop)
    c.lineTo(entRight - 1, entTop + 5.5)
    c.lineTo(entRight + 4, entTop + 10.5)
    c.lineTo(entRight - 2, archY + 2)
    c.lineTo(tx - 6, archY + 2)
    c.closePath()
  }
  const archGrad = c.createLinearGradient(tx, entTop, tx, archY + 2)
  archGrad.addColorStop(0, '#d9ad70')
  archGrad.addColorStop(0.45, '#96683c')
  archGrad.addColorStop(1, '#3a2212')
  entPath()
  c.fillStyle = archGrad
  c.fill()

  c.save()
  entPath()
  c.clip()
  // Horizontal taenia molding
  c.fillStyle = 'rgba(248, 222, 168, 0.42)'
  c.fillRect(tx - 7, entTop + 9.5, templeW + 14, 1.4)
  c.fillStyle = 'rgba(20, 10, 5, 0.46)'
  c.fillRect(tx - 6, entTop + 10.9, templeW + 12, 1.2)

  // Doric Triglyph & Metope frieze blocks (with natural weathering gaps)
  const friezeCount = 14
  const friezeSpan = templeW / friezeCount
  for (let f = 0; f < friezeCount - 1; f++) {
    const fx = tx + f * friezeSpan
    c.fillStyle = '#5e3b21'
    c.fillRect(fx - 2.6, entTop + 2.2, 5.2, 7.0)
    c.fillStyle = 'rgba(248, 214, 152, 0.30)'
    c.fillRect(fx - 1.6, entTop + 2.8, 0.8, 5.8)
    c.fillRect(fx, entTop + 2.8, 0.8, 5.8)
    c.fillRect(fx + 1.6, entTop + 2.8, 0.8, 5.8)
  }
  // Vertical weathered architrave stone joints
  c.strokeStyle = 'rgba(22, 11, 5, 0.32)'
  c.lineWidth = 0.75
  for (let j = 1; j < 7; j++) {
    const jx = tx + (j / 7) * (entRight - tx)
    c.beginPath()
    c.moveTo(jx, entTop + 10)
    c.lineTo(jx, archY + 2)
    c.stroke()
  }
  c.restore()

  // Projecting geison cornice (broken before the ruined right corner)
  c.fillStyle = '#e2ba7c'
  c.fillRect(tx - 12, entTop - 3.2, entRight - tx + 8, 3.6)
  c.fillStyle = 'rgba(26, 13, 6, 0.48)'
  c.fillRect(tx - 10, entTop + 0.4, entRight - tx + 6, 1.6)

  // -------------------------------------------------------------------------
  // 6. Historic Ruined Classical Pediment (broken right raking slope & weathered tympanum)
  // -------------------------------------------------------------------------
  const pedBaseY = entTop - 3.0
  const pedH = Math.min(54, templeW * 0.175)
  const pedPeak = pedBaseY - pedH
  const rightBreakX = cx + templeW * 0.25
  const rightBreakY = pedPeak + pedH * 0.47

  // Ruined outer pediment silhouette (classic Parthenon asymmetry: intact left slope, weathered broken right slope)
  const ruinedPedPath = () => {
    c.beginPath()
    c.moveTo(tx - 15, pedBaseY)
    c.lineTo(cx - templeW * 0.14, pedPeak + pedH * 0.27)
    c.lineTo(cx - templeW * 0.12, pedPeak + pedH * 0.29) // subtle ancient notch on left slope
    c.lineTo(cx - 4, pedPeak + 2.5)
    c.lineTo(cx + 3, pedPeak + 5.5) // weathered flattened apex
    c.lineTo(rightBreakX - 10, rightBreakY - 3)
    c.lineTo(rightBreakX, rightBreakY + 6)
    c.lineTo(rightBreakX + 12, rightBreakY + 13)
    c.lineTo(entRight - 6, pedBaseY)
    c.closePath()
  }
  const pedGrad = c.createLinearGradient(cx, pedPeak, cx, pedBaseY)
  pedGrad.addColorStop(0, '#d9ad6e')
  pedGrad.addColorStop(0.55, '#8c5e36')
  pedGrad.addColorStop(1, '#432715')
  ruinedPedPath()
  c.fillStyle = pedGrad
  c.fill()

  // Deep recessed weathered inner tympanum
  const insetX = templeW * 0.085
  const insetY = 4.5
  c.save()
  ruinedPedPath()
  c.clip()
  c.beginPath()
  c.moveTo(tx + insetX, pedBaseY - insetY)
  c.lineTo(cx, pedPeak + 10)
  c.lineTo(rightBreakX + 8, pedBaseY - insetY)
  c.closePath()
  const tympGrad = c.createLinearGradient(cx, pedPeak + 10, cx, pedBaseY - insetY)
  tympGrad.addColorStop(0, '#24130a')
  tympGrad.addColorStop(0.65, '#3e2313')
  tympGrad.addColorStop(1, '#5d361e')
  c.fillStyle = tympGrad
  c.fill()

  // Weathered remnants of classical pediment frieze sculptures
  const relY = pedBaseY - insetY - pedH * 0.22
  c.strokeStyle = 'rgba(232, 188, 118, 0.48)'
  c.fillStyle = 'rgba(202, 152, 88, 0.44)'
  c.lineWidth = 1.0
  c.beginPath()
  c.arc(cx - 2, relY, pedH * 0.15, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  for (const [side, count] of [
    [-1, 3],
    [1, 2],
  ] as const) {
    for (let k = 1; k <= count; k++) {
      const rx = cx + side * (pedH * 0.34 + k * templeW * 0.072)
      const rh = Math.max(4, pedH * (0.32 - k * 0.075))
      c.beginPath()
      c.ellipse(rx, pedBaseY - insetY - rh * 0.5, 3.0, rh * 0.5, side * 0.12, 0, Math.PI * 2)
      c.fill()
    }
  }
  c.restore()

  // Sunlit golden rim along the weathered raking cornice & fracture line
  c.strokeStyle = 'rgba(250, 218, 152, 0.78)'
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(tx - 15, pedBaseY)
  c.lineTo(cx - templeW * 0.14, pedPeak + pedH * 0.27)
  c.lineTo(cx - templeW * 0.12, pedPeak + pedH * 0.29)
  c.lineTo(cx - 4, pedPeak + 2.5)
  c.lineTo(cx + 3, pedPeak + 5.5)
  c.lineTo(rightBreakX - 10, rightBreakY - 3)
  c.lineTo(rightBreakX, rightBreakY + 6)
  c.lineTo(rightBreakX + 12, rightBreakY + 13)
  c.lineTo(entRight - 6, pedBaseY)
  c.stroke()

  // -------------------------------------------------------------------------
  // 7. Fallen fluted column drums, scattered marble rubble & subtle creeping ivy
  // -------------------------------------------------------------------------
  const drawFallenDrum = (dx: number, dy: number, rx: number, ry: number, tilt: number) => {
    c.save()
    c.translate(dx, dy)
    c.rotate(tilt)
    const dg = c.createLinearGradient(-rx, -ry, rx, ry)
    dg.addColorStop(0, '#c8975e')
    dg.addColorStop(0.55, '#6a4428')
    dg.addColorStop(1, '#26150c')
    c.fillStyle = dg
    c.beginPath()
    c.roundRect(-rx, -ry, rx * 2, ry * 2, 2.2)
    c.fill()
    c.strokeStyle = 'rgba(250, 220, 162, 0.45)'
    c.lineWidth = 0.7
    c.beginPath()
    c.moveTo(-rx + 1, -ry + 0.6)
    c.lineTo(rx - 1, -ry + 0.6)
    c.stroke()
    c.strokeStyle = 'rgba(22, 11, 5, 0.35)'
    for (const fy of [-ry * 0.35, 0, ry * 0.35]) {
      c.beginPath()
      c.moveTo(-rx + 1.5, fy)
      c.lineTo(rx - 1.5, fy)
      c.stroke()
    }
    c.restore()
  }
  // Two fallen marble column drums resting on the right terrace below the broken column
  drawFallenDrum(tx + templeW + 10, podiumY + 14.5, 9.5, 5.2, 0.16)
  drawFallenDrum(tx + templeW + 25, podiumY + 18.0, 6.8, 4.2, -0.22)
  // Small carved stone fragment on the left steps
  drawFallenDrum(tx - 16, podiumY + 16.5, 5.5, 3.4, -0.12)

  // Subtle dark creeping Mediterranean ivy hugging the left podium corner & broken right column base
  c.strokeStyle = 'rgba(22, 18, 12, 0.85)'
  c.fillStyle = 'rgba(24, 20, 13, 0.88)'
  c.lineWidth = 1.0
  for (const [vx, vy, dir] of [
    [tx - 8, podiumY + 18, 1],
    [tx + templeW - 14, podiumY - 2, -1],
  ] as const) {
    c.beginPath()
    c.moveTo(vx, vy)
    c.quadraticCurveTo(vx + dir * 6, vy - 10, vx + dir * 3, vy - 20)
    c.stroke()
    for (let lf = 0; lf < 5; lf++) {
      const ly = vy - 4 - lf * 3.8
      const lx = vx + dir * (2 + (lf % 2) * 3.5)
      c.beginPath()
      c.ellipse(lx, ly, 2.2, 1.3, dir * 0.4, 0, Math.PI * 2)
      c.fill()
    }
  }

  // -------------------------------------------------------------------------
  // 8. Layered Mediterranean cypress silhouettes with warm golden rim light
  // -------------------------------------------------------------------------
  const drawCypress = (cxTree: number, baseY: number, th: number, rimDir: -1 | 1) => {
    const treePath = () => {
      c.beginPath()
      c.moveTo(cxTree, baseY - th)
      c.bezierCurveTo(cxTree + th * 0.10, baseY - th * 0.65, cxTree + th * 0.15, baseY - th * 0.25, cxTree + th * 0.09, baseY)
      c.lineTo(cxTree - th * 0.09, baseY)
      c.bezierCurveTo(cxTree - th * 0.15, baseY - th * 0.25, cxTree - th * 0.10, baseY - th * 0.65, cxTree, baseY - th)
      c.closePath()
    }
    treePath()
    c.fillStyle = '#120a07'
    c.fill()
    c.strokeStyle = 'rgba(246, 186, 102, 0.34)'
    c.lineWidth = 1.0
    c.beginPath()
    c.moveTo(cxTree, baseY - th)
    c.bezierCurveTo(
      cxTree + rimDir * th * 0.10,
      baseY - th * 0.65,
      cxTree + rimDir * th * 0.15,
      baseY - th * 0.25,
      cxTree + rimDir * th * 0.09,
      baseY,
    )
    c.stroke()
  }
  drawCypress(tx - 32, podiumY + 22, colH * 0.94, 1)
  drawCypress(tx - 56, podiumY + 28, colH * 0.66, 1)
  drawCypress(tx + templeW + 38, podiumY + 24, colH * 0.88, -1)
  drawCypress(tx + templeW + 62, podiumY + 30, colH * 0.60, -1)

  c.restore()
}

// ============================================================================
// OFFSCREEN WIDE-PANORAMA STATIC SCENE BUILDER (runs ONLY on mount / height change!)
// ============================================================================
function buildStaticScene() {
  if (!sceneCanvas || !sceneCtx || sceneW <= 0 || sceneH <= 0) return
  const c = sceneCtx
  const w = sceneW
  const h = sceneH
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  beaconCoords = []
  brazierCoords = []

  const rng = createRng(seedFromTheme(props.theme) ^ 0x9e3779b9)

  if (ctx) {
    const a1 = ctx.createLinearGradient(0, h * 0.08, 0, h * 0.52)
    a1.addColorStop(0, 'rgba(139, 92, 246, 0)')
    a1.addColorStop(0.45, 'rgba(45, 212, 191, 0.28)')
    a1.addColorStop(0.82, 'rgba(52, 255, 178, 0.44)')
    a1.addColorStop(1, 'rgba(52, 255, 178, 0)')
    cachedAurora1 = a1

    const a2 = ctx.createLinearGradient(0, h * 0.16, 0, h * 0.58)
    a2.addColorStop(0, 'rgba(56, 189, 248, 0)')
    a2.addColorStop(0.5, 'rgba(16, 185, 129, 0.24)')
    a2.addColorStop(0.84, 'rgba(110, 255, 200, 0.36)')
    a2.addColorStop(1, 'rgba(16, 185, 129, 0)')
    cachedAurora2 = a2
  }

  // --------------------------------------------------------------------------
  // SCENE 1: NATURE
  // --------------------------------------------------------------------------
  if (props.theme === 'nature') {
    const horizonY = h * 0.74
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#020912')
    sky.addColorStop(0.3, '#041a24')
    sky.addColorStop(0.58, '#083236')
    sky.addColorStop(0.74, '#0c3f3d')
    sky.addColorStop(0.75, '#051a1d')
    sky.addColorStop(1, '#020b0d')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)

    const moonX = w * 0.62
    const moonY = h * 0.2
    const moonR = Math.min(w, h) * 0.054
    const halo = c.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 5.8)
    halo.addColorStop(0, 'rgba(220, 255, 245, 0.42)')
    halo.addColorStop(0.28, 'rgba(72, 224, 195, 0.14)')
    halo.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = halo
    c.beginPath()
    c.arc(moonX, moonY, moonR * 5.8, 0, Math.PI * 2)
    c.fill()

    const moonGrad = c.createRadialGradient(
      moonX - moonR * 0.3,
      moonY - moonR * 0.25,
      moonR * 0.1,
      moonX,
      moonY,
      moonR,
    )
    moonGrad.addColorStop(0, '#ffffff')
    moonGrad.addColorStop(0.7, '#d9f7ee')
    moonGrad.addColorStop(1, '#9cd8cb')
    c.fillStyle = moonGrad
    c.beginPath()
    c.arc(moonX, moonY, moonR, 0, Math.PI * 2)
    c.fill()

    c.save()
    c.beginPath()
    c.arc(moonX, moonY, moonR, 0, Math.PI * 2)
    c.clip()
    c.fillStyle = 'rgba(80, 130, 125, 0.18)'
    c.beginPath()
    c.arc(moonX + moonR * 0.25, moonY - moonR * 0.15, moonR * 0.32, 0, Math.PI * 2)
    c.arc(moonX - moonR * 0.2, moonY + moonR * 0.28, moonR * 0.24, 0, Math.PI * 2)
    c.arc(moonX + moonR * 0.1, moonY + moonR * 0.38, moonR * 0.16, 0, Math.PI * 2)
    c.fill()
    c.restore()

    const ranges = [
      { y: 0.56, amp: 0.088, f1: 2.6, f2: 6.1, shift: 0.5, top: '#13424a', bot: '#09242a', rim: 'rgba(140, 240, 220, 0.26)' },
      { y: 0.63, amp: 0.072, f1: 3.5, f2: 8.3, shift: 2.1, top: '#0c3036', bot: '#061b20', rim: 'rgba(110, 225, 200, 0.2)' },
      { y: 0.69, amp: 0.048, f1: 4.8, f2: 10.7, shift: 4.0, top: '#061d20', bot: '#031113', rim: 'rgba(90, 200, 175, 0.14)' },
    ]
    for (const rg of ranges) {
      const mGrad = c.createLinearGradient(0, h * (rg.y - rg.amp), 0, horizonY)
      mGrad.addColorStop(0, rg.top)
      mGrad.addColorStop(1, rg.bot)
      c.beginPath()
      const steps = 64
      for (let i = 0; i <= steps; i++) {
        const u = i / steps
        const x = u * w
        const ridge =
          Math.sin(u * Math.PI * rg.f1 + rg.shift) * h * rg.amp +
          Math.sin(u * Math.PI * rg.f2 + rg.shift * 1.7) * h * rg.amp * 0.34
        const y = Math.min(horizonY, h * rg.y + ridge)
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.strokeStyle = rg.rim
      c.lineWidth = 1.4
      c.stroke()
      c.lineTo(w, horizonY)
      c.lineTo(0, horizonY)
      c.closePath()
      c.fillStyle = mGrad
      c.fill()
    }

    c.fillStyle = '#020d0e'
    const treeStep = Math.max(8, w / 80)
    for (let x = 0; x < w + treeStep; x += treeStep) {
      const th = 7 + rng() * 16
      c.beginPath()
      c.moveTo(x, horizonY - th)
      c.lineTo(x - treeStep * 0.45, horizonY + 1)
      c.lineTo(x + treeStep * 0.45, horizonY + 1)
      c.closePath()
      c.fill()
    }

    const lake = c.createLinearGradient(0, horizonY, 0, h)
    lake.addColorStop(0, '#07272b')
    lake.addColorStop(0.5, '#04171c')
    lake.addColorStop(1, '#020a0d')
    c.fillStyle = lake
    c.fillRect(0, horizonY, w, h - horizonY)
    return
  }

  // --------------------------------------------------------------------------
  // SCENE 2: TECHNOLOGY — Deep Prism Radial Space (2D Fallback)
  // --------------------------------------------------------------------------
  if (props.theme === 'technology') {
    const bgGrad = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75)
    bgGrad.addColorStop(0, '#0e0b22')
    bgGrad.addColorStop(0.55, '#070a1c')
    bgGrad.addColorStop(1, '#04050b')
    c.fillStyle = bgGrad
    c.fillRect(0, 0, w, h)
    return
  }

  // --------------------------------------------------------------------------
  // SCENE 3: JOURNEY — Golden Sunset Over Ocean, Sunlit Clouds & Coastal Cliffs
  // --------------------------------------------------------------------------
  if (props.theme === 'journey') {
    const horizonY = h * 0.71
    const sky = c.createLinearGradient(0, 0, 0, horizonY)
    sky.addColorStop(0, '#0a1230')
    sky.addColorStop(0.28, '#1e2758')
    sky.addColorStop(0.56, '#6b3a63')
    sky.addColorStop(0.8, '#d46a52')
    sky.addColorStop(0.95, '#f6b15c')
    sky.addColorStop(1, '#ffe59c')
    c.fillStyle = sky
    c.fillRect(0, 0, w, horizonY)

    const sunX = w * 0.52
    const sunY = horizonY - h * 0.02
    const sunR = Math.min(w, h) * 0.09
    const sunHalo = c.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, Math.max(w, h) * 0.6)
    sunHalo.addColorStop(0, 'rgba(255, 250, 225, 0.92)')
    sunHalo.addColorStop(0.18, 'rgba(255, 214, 120, 0.55)')
    sunHalo.addColorStop(0.5, 'rgba(244, 114, 96, 0.2)')
    sunHalo.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = sunHalo
    c.fillRect(0, 0, w, horizonY)

    const corona = c.createRadialGradient(sunX, sunY, sunR * 0.5, sunX, sunY, sunR * 3.6)
    corona.addColorStop(0, 'rgba(255, 216, 128, 0.78)')
    corona.addColorStop(0.3, 'rgba(255, 148, 72, 0.36)')
    corona.addColorStop(1, 'rgba(255, 110, 60, 0)')
    c.fillStyle = corona
    c.beginPath()
    c.arc(sunX, sunY, sunR * 3.6, 0, Math.PI * 2)
    c.fill()

    const sunDisc = c.createRadialGradient(sunX, sunY - sunR * 0.2, sunR * 0.08, sunX, sunY, sunR)
    sunDisc.addColorStop(0, '#fff5d0')
    sunDisc.addColorStop(0.5, '#ffd27a')
    sunDisc.addColorStop(1, '#ff9c48')
    c.fillStyle = sunDisc
    c.beginPath()
    c.arc(sunX, sunY, sunR, 0, Math.PI * 2)
    c.fill()

    paintSunsetCloudBank(c, w * 0.24, h * 0.26, w * 0.2, h * 0.05, 'rgba(255, 196, 142, 0.62)', 'rgba(84, 44, 92, 0.42)', 'rgba(255, 224, 160, 0.5)')
    paintSunsetCloudBank(c, w * 0.76, h * 0.3, w * 0.22, h * 0.055, 'rgba(255, 210, 150, 0.66)', 'rgba(94, 48, 90, 0.42)', 'rgba(255, 230, 168, 0.52)')
    paintSunsetCloudBank(c, w * 0.48, h * 0.16, w * 0.16, h * 0.036, 'rgba(255, 178, 152, 0.44)', 'rgba(54, 40, 88, 0.32)', 'rgba(255, 206, 166, 0.34)')
    paintSunsetCloudBank(c, w * 0.16, h * 0.54, w * 0.24, h * 0.042, 'rgba(255, 220, 140, 0.7)', 'rgba(168, 82, 84, 0.44)', 'rgba(255, 232, 166, 0.58)')
    paintSunsetCloudBank(c, w * 0.84, h * 0.56, w * 0.22, h * 0.04, 'rgba(255, 224, 146, 0.68)', 'rgba(160, 78, 82, 0.42)', 'rgba(255, 234, 170, 0.56)')

    const drawDistantIsland = (
      cx: number,
      halfW: number,
      peakH: number,
      fillTop: string,
      fillBase: string,
      rim: string,
      seed: number,
    ) => {
      const x0 = (cx - halfW) * w
      const x1 = (cx + halfW) * w
      const profileAt = (u: number) => {
        const dx = (u - 0.5) * 2
        const main = Math.max(0, 1 - Math.pow((dx + 0.16 * Math.sin(seed * 2.1)) / 0.92, 2))
        const shoulder = 0.44 * Math.max(0, 1 - Math.pow((dx - 0.48) / 0.44, 2))
        const base = Math.max(main, shoulder)
        const crags =
          0.84 +
          0.12 * Math.sin(u * 18 + seed * 3.1) +
          0.06 * Math.sin(u * 41 - seed * 1.7) +
          0.04 * Math.sin(u * 73 + seed)
        return peakH * h * Math.pow(base, 1.25) * crags
      }
      const g = c.createLinearGradient(0, horizonY - peakH * h, 0, horizonY)
      g.addColorStop(0, fillTop)
      g.addColorStop(1, fillBase)
      c.beginPath()
      c.moveTo(x0, horizonY)
      const steps = 56
      for (let i = 0; i <= steps; i++) {
        const u = i / steps
        c.lineTo(x0 + u * (x1 - x0), horizonY - profileAt(u))
      }
      c.lineTo(x1, horizonY)
      c.closePath()
      c.fillStyle = g
      c.fill()
      c.strokeStyle = rim
      c.lineWidth = 1.1
      c.stroke()
    }
    drawDistantIsland(0.10, 0.105, 0.058, 'rgba(30, 14, 40, 0.94)', 'rgba(72, 38, 64, 0.78)', 'rgba(255, 196, 126, 0.45)', 1)
    drawDistantIsland(0.28, 0.062, 0.030, 'rgba(48, 26, 54, 0.78)', 'rgba(90, 48, 68, 0.58)', 'rgba(255, 196, 130, 0.34)', 2)
    drawDistantIsland(0.72, 0.078, 0.036, 'rgba(44, 24, 52, 0.84)', 'rgba(88, 46, 68, 0.62)', 'rgba(255, 196, 130, 0.36)', 3)
    drawDistantIsland(0.91, 0.120, 0.072, 'rgba(26, 12, 36, 0.96)', 'rgba(68, 34, 60, 0.80)', 'rgba(255, 192, 122, 0.46)', 4)

    const sea = c.createLinearGradient(0, horizonY, 0, h)
    sea.addColorStop(0, '#c26a45')
    sea.addColorStop(0.24, '#5a2c48')
    sea.addColorStop(0.62, '#221938')
    sea.addColorStop(1, '#0c0c20')
    c.fillStyle = sea
    c.fillRect(0, horizonY, w, h - horizonY)

    const drawIslandReflection = (cx: number, halfW: number, peakH: number) => {
      c.save()
      c.strokeStyle = 'rgba(28, 14, 36, 0.85)'
      c.lineWidth = 1.4
      for (let i = 0; i < 7; i++) {
        const frac = i / 7
        const y = horizonY + 2 + frac * peakH * h * 1.3
        const width = halfW * w * (1 - frac * 0.52) * (0.8 + 0.2 * Math.sin(i * 2.1 + cx * 10))
        const offset = Math.sin(i * 3.7 + cx * 13) * 5
        c.globalAlpha = 0.24 * (1 - frac)
        c.beginPath()
        c.moveTo(cx * w - width * 0.5 + offset, y)
        c.lineTo(cx * w + width * 0.5 + offset, y)
        c.stroke()
      }
      c.restore()
    }
    drawIslandReflection(0.10, 0.105, 0.058)
    drawIslandReflection(0.28, 0.062, 0.030)
    drawIslandReflection(0.72, 0.078, 0.036)
    drawIslandReflection(0.91, 0.120, 0.072)

    const sunRef = c.createRadialGradient(sunX, horizonY + h * 0.04, sunR * 0.25, sunX, horizonY + h * 0.2, sunR * 4.8)
    sunRef.addColorStop(0, 'rgba(255, 224, 136, 0.7)')
    sunRef.addColorStop(0.45, 'rgba(255, 154, 76, 0.3)')
    sunRef.addColorStop(1, 'rgba(255, 130, 70, 0)')
    c.fillStyle = sunRef
    c.fillRect(sunX - sunR * 4.8, horizonY, sunR * 9.6, h - horizonY)
    return
  }

  // --------------------------------------------------------------------------
  // SCENE 4: HISTORY — Sunset Acropolis Marble Temple
  // --------------------------------------------------------------------------
  if (props.theme === 'history') {
    const hillY = h * 0.74
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#0d0914')
    sky.addColorStop(0.32, '#24171c')
    sky.addColorStop(0.6, '#5c311b')
    sky.addColorStop(0.78, '#a65c26')
    sky.addColorStop(1, '#140b06')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)

    const aura = c.createRadialGradient(w * 0.5, hillY - h * 0.08, 12, w * 0.5, hillY - h * 0.08, Math.max(w, h) * 0.6)
    aura.addColorStop(0, 'rgba(255, 224, 145, 0.65)')
    aura.addColorStop(0.35, 'rgba(245, 152, 58, 0.28)')
    aura.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = aura
    c.fillRect(0, 0, w, h)

    paintCloudBank(c, w * 0.26, h * 0.28, w * 0.22, h * 0.042, 'rgba(255, 194, 120, 0.34)', 'rgba(60, 32, 24, 0.28)')
    paintCloudBank(c, w * 0.74, h * 0.34, w * 0.22, h * 0.046, 'rgba(255, 206, 130, 0.38)', 'rgba(65, 34, 24, 0.28)')

    const astroR = Math.min(w, h) * 0.25
    c.save()
    c.translate(w * 0.5, h * 0.32)
    c.strokeStyle = 'rgba(255, 218, 142, 0.16)'
    c.lineWidth = 1.2
    c.beginPath()
    c.arc(0, 0, astroR, 0, Math.PI * 2)
    c.arc(0, 0, astroR * 0.78, 0, Math.PI * 2)
    c.stroke()
    c.restore()

    const hillGrad = c.createLinearGradient(0, hillY - 12, 0, h)
    hillGrad.addColorStop(0, '#2a180d')
    hillGrad.addColorStop(0.45, '#190e07')
    hillGrad.addColorStop(1, '#0a0503')
    c.fillStyle = hillGrad
    c.beginPath()
    c.moveTo(0, h)
    c.lineTo(0, hillY + h * 0.05)
    c.quadraticCurveTo(w * 0.25, hillY - h * 0.02, w * 0.5, hillY - h * 0.01)
    c.quadraticCurveTo(w * 0.75, hillY - h * 0.02, w, hillY + h * 0.06)
    c.lineTo(w, h)
    c.closePath()
    c.fill()

    drawParthenonTemple(c, w, h, 0)
    return
  }

  // --------------------------------------------------------------------------
  // SCENE 5: COURAGE — Faceted Alpine Peaks Above Fiery Dawn Clouds
  // --------------------------------------------------------------------------
  if (props.theme === 'courage') {
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#100a1f')
    sky.addColorStop(0.28, '#36122c')
    sky.addColorStop(0.56, '#8f242c')
    sky.addColorStop(0.76, '#e86830')
    sky.addColorStop(0.92, '#ffb84d')
    sky.addColorStop(1, '#260b12')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)

    const sunX = w * 0.5
    const sunY = h * 0.56
    const sunGlow = c.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.max(w, h) * 0.62)
    sunGlow.addColorStop(0, 'rgba(255, 248, 215, 0.95)')
    sunGlow.addColorStop(0.18, 'rgba(255, 190, 82, 0.62)')
    sunGlow.addColorStop(0.48, 'rgba(235, 78, 52, 0.25)')
    sunGlow.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = sunGlow
    c.fillRect(0, 0, w, h)

    c.fillStyle = 'rgba(72, 22, 42, 0.62)'
    c.beginPath()
    c.moveTo(0, h)
    c.lineTo(0, h * 0.62)
    c.lineTo(w * 0.18, h * 0.48)
    c.lineTo(w * 0.34, h * 0.58)
    c.lineTo(w * 0.66, h * 0.56)
    c.lineTo(w * 0.84, h * 0.45)
    c.lineTo(w, h * 0.6)
    c.lineTo(w, h)
    c.closePath()
    c.fill()

    const drawFacetedPeak = (
      peakX: number,
      peakY: number,
      leftX: number,
      rightX: number,
      baseY: number,
      litTop: string,
      litBot: string,
      shadTop: string,
      shadBot: string,
    ) => {
      const ridgeMidX = peakX + (rightX - leftX) * 0.05
      const ridgeMidY = peakY + (baseY - peakY) * 0.46
      const ridgeLowX = peakX - (rightX - leftX) * 0.04

      const lg = c.createLinearGradient(peakX, peakY, leftX, baseY)
      lg.addColorStop(0, litTop)
      lg.addColorStop(0.38, litBot)
      lg.addColorStop(1, '#2e101c')
      c.fillStyle = lg
      c.beginPath()
      c.moveTo(peakX, peakY)
      c.lineTo(ridgeMidX, ridgeMidY)
      c.lineTo(ridgeLowX, baseY)
      c.lineTo(leftX, baseY)
      c.closePath()
      c.fill()

      const sg = c.createLinearGradient(peakX, peakY, rightX, baseY)
      sg.addColorStop(0, shadTop)
      sg.addColorStop(0.5, shadBot)
      sg.addColorStop(1, '#120814')
      c.fillStyle = sg
      c.beginPath()
      c.moveTo(peakX, peakY)
      c.lineTo(rightX, baseY)
      c.lineTo(ridgeLowX, baseY)
      c.lineTo(ridgeMidX, ridgeMidY)
      c.closePath()
      c.fill()

      c.strokeStyle = 'rgba(255, 232, 175, 0.72)'
      c.lineWidth = 1.6
      c.beginPath()
      c.moveTo(leftX + (peakX - leftX) * 0.45, baseY - (baseY - peakY) * 0.45)
      c.lineTo(peakX, peakY)
      c.lineTo(ridgeMidX, ridgeMidY)
      c.stroke()
    }

    drawFacetedPeak(w * 0.22, h * 0.44, -w * 0.1, w * 0.52, h * 0.92, '#ffd394', '#a84336', '#4d263f', '#1e0d1d')
    drawFacetedPeak(w * 0.8, h * 0.42, w * 0.5, w * 1.12, h * 0.92, '#ffcf8c', '#9e3d35', '#47213a', '#1b0b1a')
    drawFacetedPeak(w * 0.5, h * 0.34, w * 0.12, w * 0.9, h * 0.98, '#fff0c8', '#d95d39', '#5e2c44', '#1d0c1b')

    const seaCloud = c.createLinearGradient(0, h * 0.68, 0, h)
    seaCloud.addColorStop(0, 'rgba(255, 168, 102, 0)')
    seaCloud.addColorStop(0.45, 'rgba(230, 112, 86, 0.38)')
    seaCloud.addColorStop(1, 'rgba(28, 12, 24, 0.92)')
    c.fillStyle = seaCloud
    c.fillRect(0, h * 0.68, w, h * 0.32)
    return
  }

  if (ctx) {
    const navStops: Record<string, [number, string][]> = {
      common: [[0, '#140e1c'], [0.5, '#2b1b2f'], [1, '#171018']],
      development: [[0, '#020f12'], [0.5, '#062028'], [1, '#030e15']],
      design: [[0, '#0f0822'], [0.5, '#1d103a'], [1, '#0d071d']],
      entertainment: [[0, '#0b0519'], [0.52, '#1d0a38'], [1, '#100620']],
      services: [[0, '#040e1a'], [0.5, '#0a1e36'], [1, '#051120']],
    }
    const stops = navStops[props.theme] ?? [[0, '#080a09'], [1, '#080a09']]
    const g = ctx.createLinearGradient(0, 0, 0, h)
    for (const [o, col] of stops) g.addColorStop(o, col)
    cachedBgGrad = g
  }
}

// ============================================================================
// REAL-TIME 60FPS LIVING ATMOSPHERE OVERLAYS (0 gradient allocations!)
// ============================================================================
function renderNatureLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  const horizonY = h * 0.74
  const moonX = sceneW * 0.62 - offsetX
  const px = smoothPx * 14
  const py = smoothPy * 10

  c.save()
  c.globalCompositeOperation = 'lighter'

  // 1. Twinkling starfield + occasional luminous shooting stars
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]!
    if (s.y > 0.56) continue
    const tw = 0.35 + 0.65 * Math.sin(t * s.speed + s.phase)
    c.globalAlpha = s.alpha * tw * 0.85
    c.fillStyle = s.warm ? '#beffeb' : '#e1f5ff'
    c.beginPath()
    c.arc(s.x * sceneW - offsetX + px * 0.2, s.y * h + py * 0.15, s.size * 0.78, 0, Math.PI * 2)
    c.fill()
  }

  // Periodic shooting stars streaking across the upper arctic sky
  c.lineCap = 'round'
  for (let m = 0; m < 2; m++) {
    const cycle = (t * 0.22 + m * 0.53) % 1
    if (cycle < 0.16) {
      const p = cycle / 0.16
      const fade = Math.sin(p * Math.PI)
      const startX = sceneW * (m === 0 ? 0.24 : 0.76) - offsetX
      const startY = h * (m === 0 ? 0.11 : 0.17)
      const dir = m === 0 ? 1 : -1
      const mx = startX + dir * p * sceneW * 0.24
      const my = startY + p * h * 0.14
      const tailX = mx - dir * 56 * fade
      const tailY = my - 26 * fade
      c.strokeStyle = '#d8fff4'
      c.lineWidth = 1.6
      c.globalAlpha = fade * 0.82
      c.beginPath()
      c.moveTo(mx, my)
      c.lineTo(tailX, tailY)
      c.stroke()
      stampGlow(c, spWhite, mx, my, 7.5 * fade, fade * 0.95)
    }
  }

  // 2. Three-layer silky aurora curtains (emerald, teal, high violet shimmer)
  const cols = isMobileDevice() ? 20 : 32
  const colW = w / cols + 1.5
  for (let ci = 0; ci < 3; ci++) {
    const y0 = ci === 0 ? 0.28 : ci === 1 ? 0.36 : 0.23
    const amp = ci === 0 ? 0.068 : ci === 1 ? 0.052 : 0.044
    const freq = ci === 0 ? 2.2 : ci === 1 ? 2.9 : 3.4
    const speed = ci === 0 ? 0.38 : ci === 1 ? -0.3 : 0.22
    const hScale = ci === 0 ? 0.27 : ci === 1 ? 0.22 : 0.16
    c.fillStyle = ci === 2 ? 'rgba(139, 92, 246, 0.24)' : ((ci === 0 ? cachedAurora1 : cachedAurora2) ?? '#2dd4bf')
    for (let i = 0; i < cols; i++) {
      const u = i / cols
      const x = u * w
      const wave =
        Math.sin(u * Math.PI * freq + t * speed + ci * 2.1) * h * amp +
        Math.cos(u * Math.PI * freq * 1.8 - t * speed * 0.7) * h * amp * 0.36
      const baseY = h * y0 + wave + py * (0.28 + ci * 0.08)
      const shimmer = 0.55 + 0.45 * Math.sin(u * 18 + t * (1.6 + ci * 0.5))
      const colH = h * hScale * (0.72 + shimmer * 0.4) * (0.8 + energy * 0.3)
      c.globalAlpha = (ci === 2 ? 0.34 : 0.54) + shimmer * 0.36
      c.fillRect(x, baseY - colH, colW, colH * 1.12)
    }
  }

  // 3. Drifting luminous mist along the forest shoreline
  for (let i = 0; i < 4; i++) {
    const mx = (((0.15 + i * 0.26 + t * (0.008 + i * 0.002)) % 1.3) - 0.15) * sceneW - offsetX + px * 0.3
    const my = horizonY - 2 + Math.sin(t * 0.5 + i) * 5
    stampGlow(c, spMint, mx, my, Math.min(sceneW, h) * 0.22, 0.09 + energy * 0.06)
  }

  // 4. Real-time 2D wave-equation lake water interference physics (responds to drops & cursor!)
  stepAndDrawWaterPhysics(c, w, h, horizonY, t, 'nature')

  // 5. Moon & aurora lake reflection ripples
  const rippleLines = 16
  for (let i = 0; i < rippleLines; i++) {
    const frac = i / rippleLines
    const y = horizonY + 4 + frac * frac * (h - horizonY - 4)
    const drift = Math.sin(t * 1.5 + i * 1.4) * (9 + frac * 20)
    const barW = (0.14 + frac * 0.24) * sceneW
    const alpha = (1 - frac * 0.65) * (0.16 + energy * 0.14)

    c.globalAlpha = alpha * 1.4
    c.fillStyle = '#d8fff4'
    c.fillRect(moonX - barW * 0.22 + drift * 0.5, y, barW * 0.44, 1.4 + frac * 1.8)

    c.globalAlpha = alpha * 0.92
    c.fillStyle = i % 3 === 0 ? '#a78bfa' : '#2de6b9'
    c.fillRect(sceneW * 0.36 - offsetX - barW * 0.5 - drift, y + 1.5, barW, 1.2 + frac * 1.5)
  }

  // 5. Glowing fireflies with subtle curved light trails
  c.lineCap = 'round'
  for (let i = 0; i < Math.min(30, particles.length); i++) {
    const p = particles[i]!
    const x = (((p.x + Math.sin(t * 0.42 + p.phase) * p.sway) % 1) + 1) % 1 * sceneW - offsetX + px * 0.5
    const y = (0.46 + ((((p.y - t * p.vy * 0.24) % 1) + 1) % 1) * 0.5) * h + py * 0.35
    const prevX = (((p.x + Math.sin((t - 0.14) * 0.42 + p.phase) * p.sway) % 1) + 1) % 1 * sceneW - offsetX + px * 0.5
    const prevY = (0.46 + ((((p.y - (t - 0.14) * p.vy * 0.24) % 1) + 1) % 1) * 0.5) * h + py * 0.35
    const pulse = 0.35 + 0.65 * Math.sin(t * 2.4 + p.phase)
    if (Math.abs(x - prevX) < 30 && Math.abs(y - prevY) < 30) {
      c.strokeStyle = '#99f6e4'
      c.lineWidth = Math.max(0.8, p.size * 0.55)
      c.globalAlpha = p.alpha * pulse * 0.36
      c.beginPath()
      c.moveTo(prevX, prevY)
      c.lineTo(x, y)
      c.stroke()
    }
    stampGlow(c, spMint, x, y, p.size * (3.2 + energy * 1.4), p.alpha * pulse * 0.85)
  }
  c.restore()
}

function drawParticleManipulatorArm(
  c: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  targetX: number,
  targetY: number,
  coreX: number,
  coreY: number,
  l1: number,
  l2: number,
  bendSign: -1 | 1,
  scale: number,
  t: number,
  glow: number,
  isPink: boolean,
  isCamera = false,
) {
  // Exact 2-bone Inverse Kinematics so the robotic arm tracks the particle surface smoothly
  const dx = targetX - baseX
  const dy = targetY - baseY
  const rawDist = Math.hypot(dx, dy) || 1
  const minDist = Math.abs(l1 - l2) + 4
  const maxDist = l1 + l2 - 3
  const d = Math.max(minDist, Math.min(maxDist, rawDist))

  const baseAngle = Math.atan2(dy, dx)
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
  const elbowAngle = baseAngle + bendSign * Math.acos(cosA)

  const elbowX = baseX + Math.cos(elbowAngle) * l1
  const elbowY = baseY + Math.sin(elbowAngle) * l1
  const wristX = baseX + (dx / rawDist) * d
  const wristY = baseY + (dy / rawDist) * d

  const accentHex = isPink ? '#f472b6' : '#22d3ee'
  const accentSoft = isPink ? 'rgba(236, 72, 153, 0.65)' : 'rgba(34, 211, 238, 0.68)'
  const accentDim = isPink ? 'rgba(236, 72, 153, 0.28)' : 'rgba(34, 211, 238, 0.28)'
  const accentSprite = isPink ? spPink : spCyan

  const drawLink = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w0: number,
    w1: number,
    isUpper: boolean,
  ) => {
    const ang = Math.atan2(y1 - y0, x1 - x0)
    const len = Math.hypot(x1 - x0, y1 - y0)
    const strutSide = bendSign

    c.save()
    c.translate(x0, y0)
    c.rotate(ang)

    // 1. Flexible braided power cable arching subtly along inner side
    c.globalCompositeOperation = 'source-over'
    const cableSide = -strutSide
    const cableSag = (isUpper ? 14 : 10) * scale
    c.strokeStyle = 'rgba(14, 24, 48, 0.92)'
    c.lineWidth = 2.6 * scale
    c.beginPath()
    c.moveTo(len * 0.08, cableSide * w0 * 0.42)
    c.quadraticCurveTo(len * 0.5, cableSide * (w0 * 0.55 + cableSag), len * 0.92, cableSide * w1 * 0.42)
    c.stroke()
    c.strokeStyle = accentDim
    c.lineWidth = 0.9 * scale
    c.setLineDash([3 * scale, 3 * scale])
    c.stroke()
    c.setLineDash([])

    // 2. Dual-stage telescoping hydraulic actuator (dark cylinder + bright chrome piston rod)
    const hStart = len * 0.12
    const hMid = len * 0.52
    const hEnd = len * 0.84
    const hy0 = strutSide * (w0 * 0.72)
    const hy1 = strutSide * (w1 * 0.76)
    const hyMid = hy0 + (hy1 - hy0) * ((hMid - hStart) / (hEnd - hStart))
    // Mounting clevis brackets
    c.strokeStyle = 'rgba(148, 197, 255, 0.52)'
    c.lineWidth = 1.1 * scale
    c.beginPath()
    c.moveTo(hStart, strutSide * w0 * 0.45)
    c.lineTo(hStart, hy0)
    c.moveTo(hEnd, strutSide * w1 * 0.45)
    c.lineTo(hEnd, hy1)
    c.stroke()
    // Thick outer hydraulic cylinder sleeve
    c.strokeStyle = '#132242'
    c.lineWidth = 3.6 * scale
    c.lineCap = 'butt'
    c.beginPath()
    c.moveTo(hStart, hy0)
    c.lineTo(hMid, hyMid)
    c.stroke()
    c.strokeStyle = 'rgba(125, 211, 252, 0.48)'
    c.lineWidth = 0.9 * scale
    c.beginPath()
    c.moveTo(hStart, hy0 - strutSide * 1.4 * scale)
    c.lineTo(hMid, hyMid - strutSide * 1.4 * scale)
    c.stroke()
    // Chrome telescoping inner piston rod
    c.strokeStyle = 'rgba(224, 242, 254, 0.78)'
    c.lineWidth = 1.5 * scale
    c.beginPath()
    c.moveTo(hMid, hyMid)
    c.lineTo(hEnd, hy1)
    c.stroke()

    // 3. Hard-surface beveled titanium outer armor chassis
    const chamfer = Math.min(8 * scale, len * 0.1)
    const chassisGrad = c.createLinearGradient(0, -w0 * 0.55, 0, w0 * 0.55)
    chassisGrad.addColorStop(0, 'rgba(42, 64, 112, 0.94)')
    chassisGrad.addColorStop(0.28, 'rgba(18, 30, 60, 0.95)')
    chassisGrad.addColorStop(0.72, 'rgba(7, 13, 28, 0.96)')
    chassisGrad.addColorStop(1, 'rgba(24, 40, 76, 0.92)')

    c.fillStyle = chassisGrad
    c.strokeStyle = 'rgba(148, 216, 255, 0.55)'
    c.lineWidth = 1.05
    c.beginPath()
    c.moveTo(chamfer, -w0 * 0.5)
    c.lineTo(len - chamfer, -w1 * 0.5)
    c.lineTo(len, -w1 * 0.28)
    c.lineTo(len, w1 * 0.28)
    c.lineTo(len - chamfer, w1 * 0.5)
    c.lineTo(chamfer, w0 * 0.5)
    c.lineTo(0, w0 * 0.28)
    c.lineTo(0, -w0 * 0.28)
    c.closePath()
    c.fill()
    c.stroke()

    // Specular neon-cybernetic edge highlight ridges (top & bottom)
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = accentSoft
    c.lineWidth = 1.15
    c.globalAlpha = 0.65 * glow
    c.beginPath()
    c.moveTo(chamfer + 1, -w0 * 0.48)
    c.lineTo(len - chamfer - 1, -w1 * 0.48)
    c.moveTo(chamfer + 1, w0 * 0.48)
    c.lineTo(len - chamfer - 1, w1 * 0.48)
    c.stroke()

    // 4. Recessed illuminated core slots with animated sci-fi energy chevrons (>>>)
    const slotCount = isUpper ? 3 : 2
    for (let s = 0; s < slotCount; s++) {
      const u0 = 0.2 + s * (0.56 / slotCount)
      const u1 = u0 + (0.36 / slotCount)
      const sx0 = len * u0
      const sx1 = len * u1
      const sw = (w0 + (w1 - w0) * ((u0 + u1) * 0.5)) * 0.28
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = 'rgba(2, 8, 22, 0.9)'
      c.strokeStyle = accentSoft
      c.lineWidth = 0.8
      c.beginPath()
      c.rect(sx0, -sw * 0.5, sx1 - sx0, sw)
      c.fill()
      c.stroke()

      // Pulsing energy chevron inside each slot flowing toward the end-effector
      c.globalCompositeOperation = 'lighter'
      const chevPulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 4.5 - s * 1.4), 2)
      const cxSlot = (sx0 + sx1) * 0.5
      const chSize = Math.min(3.4 * scale, sw * 0.45)
      c.strokeStyle = accentHex
      c.lineWidth = 1.1
      c.globalAlpha = chevPulse * 0.85 * glow
      c.beginPath()
      c.moveTo(cxSlot - chSize, -chSize * 0.85)
      c.lineTo(cxSlot + chSize * 0.6, 0)
      c.lineTo(cxSlot - chSize, chSize * 0.85)
      c.stroke()
    }

    // Panel seam lines & glowing micro-status nodes near both ends
    c.globalCompositeOperation = 'source-over'
    c.strokeStyle = 'rgba(186, 230, 253, 0.38)'
    c.lineWidth = 0.8
    for (const seamU of [0.15, 0.85]) {
      const sx = len * seamU
      const sw = (w0 + (w1 - w0) * seamU) * 0.44
      c.beginPath()
      c.moveTo(sx, -sw)
      c.lineTo(sx, sw)
      c.stroke()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = accentHex
      c.globalAlpha = 0.72 * glow
      c.beginPath()
      c.arc(sx + (seamU < 0.5 ? -3 * scale : 3 * scale), -sw * 0.62, 1.0 * scale, 0, Math.PI * 2)
      c.arc(sx + (seamU < 0.5 ? -3 * scale : 3 * scale), sw * 0.62, 1.0 * scale, 0, Math.PI * 2)
      c.fill()
      c.globalCompositeOperation = 'source-over'
    }

    // 5. High-intensity plasma fiber-optic bus + triple high-speed data packets
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = accentHex
    c.lineWidth = 1.35
    c.globalAlpha = 0.68 * glow
    c.beginPath()
    c.moveTo(len * 0.12, 0)
    c.lineTo(len * 0.88, 0)
    c.stroke()

    for (let pkt = 0; pkt < 3; pkt++) {
      const pulseU = (t * (isUpper ? 0.95 : 1.25) + pkt * 0.333 + (isPink ? 0.2 : 0)) % 1
      const px = len * (0.12 + pulseU * 0.76)
      stampGlow(c, accentSprite, px, 0, 4.8 * scale, 0.85 * glow)
    }

    c.restore()
  }

  const drawJoint = (jx: number, jy: number, jr: number, isBase = false) => {
    c.save()
    c.translate(jx, jy)

    // Outer hexagonal/circular machined housing flange
    c.globalCompositeOperation = 'source-over'
    const flangeGrad = c.createRadialGradient(-jr * 0.25, -jr * 0.25, 1, 0, 0, jr * 1.18)
    flangeGrad.addColorStop(0, '#2a4170')
    flangeGrad.addColorStop(0.65, '#0b142b')
    flangeGrad.addColorStop(1, '#050914')
    c.fillStyle = flangeGrad
    c.strokeStyle = 'rgba(148, 216, 255, 0.62)'
    c.lineWidth = 1.2
    c.beginPath()
    c.arc(0, 0, jr * (isBase ? 1.24 : 1.08), 0, Math.PI * 2)
    c.fill()
    c.stroke()

    // Perimeter precision bolts
    const boltCount = isBase ? 6 : 4
    const boltR = jr * (isBase ? 0.98 : 0.84)
    c.fillStyle = 'rgba(203, 232, 255, 0.72)'
    for (let b = 0; b < boltCount; b++) {
      const ba = (b / boltCount) * Math.PI * 2 + (isBase ? 0 : Math.PI / 4)
      c.beginPath()
      c.arc(Math.cos(ba) * boltR, Math.sin(ba) * boltR, Math.max(0.85, 1.05 * scale), 0, Math.PI * 2)
      c.fill()
    }

    // Recessed dark stator cavity
    c.fillStyle = '#040814'
    c.strokeStyle = accentHex
    c.lineWidth = 1.25
    c.beginPath()
    c.arc(0, 0, jr * 0.68, 0, Math.PI * 2)
    c.fill()
    c.stroke()

    // Counter-rotating holographic HUD servo halo outside the joint
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = accentSoft
    c.lineWidth = 0.95
    c.globalAlpha = 0.58 * glow
    const outerRot = -t * 1.15 * bendSign
    const haloR = jr * (isBase ? 1.52 : 1.42)
    for (let seg = 0; seg < 3; seg++) {
      const a0 = outerRot + seg * ((Math.PI * 2) / 3)
      c.beginPath()
      c.arc(0, 0, haloR, a0, a0 + 1.15)
      c.stroke()
    }

    // Counter-rotating encoder LED arcs inside joint
    c.strokeStyle = accentHex
    c.lineWidth = 1.25
    c.globalAlpha = 0.88 * glow
    const rotA = t * 1.85 * bendSign
    c.beginPath()
    c.arc(0, 0, jr * 0.48, rotA, rotA + Math.PI * 0.85)
    c.stroke()
    c.beginPath()
    c.arc(0, 0, jr * 0.48, rotA + Math.PI, rotA + Math.PI * 1.85)
    c.stroke()

    // Glowing plasma energy core lens at center of joint
    c.fillStyle = '#e0faff'
    c.globalAlpha = 0.9 * glow
    c.beginPath()
    c.arc(0, 0, jr * 0.22, 0, Math.PI * 2)
    c.fill()

    stampGlow(c, accentSprite, 0, 0, jr * 2.15, 0.48 * glow)
    c.restore()
  }

  c.save()

  // Upper & lower hard-surface articulated limbs
  drawLink(baseX, baseY, elbowX, elbowY, 13.5 * scale, 9.6 * scale, true)
  drawLink(elbowX, elbowY, wristX, wristY, 9.2 * scale, 6.2 * scale, false)

  // Precision 3-stage wrist gimbal + either Optical Camera Head OR Double-Jointed Pincers
  const aimAngle = Math.atan2(coreY - wristY, coreX - wristX)
  const clawLen = 19 * scale
  const grip = 0.32 + 0.08 * Math.sin(t * 2.2 + bendSign)

  c.save()
  c.translate(wristX, wristY)
  c.rotate(aimAngle)

  const distCore = Math.hypot(coreX - wristX, coreY - wristY)

  if (isCamera) {
    // High-Tech Optical Camera Gimbal Housing (2x enlarged for crisp visibility) + Telephoto Lens + Scan Frustum
    const cs = scale * 2.0
    c.globalCompositeOperation = 'source-over'
    // Gimbal yoke bracket
    c.fillStyle = '#0c1833'
    c.strokeStyle = 'rgba(148, 216, 255, 0.72)'
    c.lineWidth = 1.25
    c.beginPath()
    c.moveTo(1 * cs, -6.5 * cs)
    c.lineTo(14 * cs, -7.8 * cs)
    c.lineTo(16.5 * cs, -5.2 * cs)
    c.lineTo(16.5 * cs, 5.2 * cs)
    c.lineTo(14 * cs, 7.8 * cs)
    c.lineTo(1 * cs, 6.5 * cs)
    c.closePath()
    c.fill()
    c.stroke()

    // Top optical rangefinder / LiDAR module on camera chassis
    c.fillStyle = '#152850'
    c.beginPath()
    c.rect(4 * cs, -10.2 * cs, 8.5 * cs, 2.8 * cs)
    c.fill()
    c.stroke()

    // Blinking crimson REC status LED
    const recBlink = 0.45 + 0.55 * Math.sin(t * 3.8)
    c.globalCompositeOperation = 'lighter'
    c.fillStyle = `rgba(251, 113, 133, ${recBlink})`
    c.beginPath()
    c.arc(6.5 * cs, -4.4 * cs, 1.35 * cs, 0, Math.PI * 2)
    c.fill()
    stampGlow(c, spCrimson, 6.5 * cs, -4.4 * cs, 4.2 * cs, recBlink * 0.75)

    // Stepped telescopic lens barrel
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#091329'
    c.strokeStyle = 'rgba(186, 230, 253, 0.76)'
    c.lineWidth = 1.2
    c.beginPath()
    c.rect(16.5 * cs, -5.2 * cs, 5.2 * cs, 10.4 * cs)
    c.fill()
    c.stroke()

    // Front focus ring with glowing cyan/violet optical rim
    c.fillStyle = '#040a18'
    c.strokeStyle = accentHex
    c.lineWidth = 1.45
    c.beginPath()
    c.rect(21.7 * cs, -6.0 * cs, 3.6 * cs, 12.0 * cs)
    c.fill()
    c.stroke()

    // Recessed anti-reflective curved objective glass lens
    c.globalCompositeOperation = 'lighter'
    const lensGrad = c.createLinearGradient(25.3 * cs, -5 * cs, 25.3 * cs, 5 * cs)
    lensGrad.addColorStop(0, 'rgba(165, 243, 252, 0.92)')
    lensGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.58)')
    lensGrad.addColorStop(1, 'rgba(236, 72, 153, 0.8)')
    c.fillStyle = lensGrad
    c.beginPath()
    c.ellipse(25.3 * cs, 0, 1.8 * cs, 5.0 * cs, 0, 0, Math.PI * 2)
    c.fill()
    stampGlow(c, accentSprite, 25.3 * cs, 0, 7.2 * cs, 0.68 * glow)

    // Wide volumetric optical scan frustum / field-of-view cone illuminating the particle sphere
    const lensFront = 26 * cs
    const scanDist = Math.max(lensFront + 28, distCore * 0.68)
    const halfSpread = 24 * scale
    const fovGrad = c.createLinearGradient(lensFront, 0, scanDist, 0)
    fovGrad.addColorStop(0, 'rgba(56, 232, 255, 0.34)')
    fovGrad.addColorStop(0.55, 'rgba(168, 85, 247, 0.14)')
    fovGrad.addColorStop(1, 'rgba(56, 189, 248, 0)')
    c.fillStyle = fovGrad
    c.globalAlpha = (0.58 + 0.18 * Math.sin(t * 2.4)) * glow
    c.beginPath()
    c.moveTo(lensFront, -4.6 * cs)
    c.lineTo(scanDist, -halfSpread)
    c.lineTo(scanDist, halfSpread)
    c.lineTo(lensFront, 4.6 * cs)
    c.closePath()
    c.fill()

    // Crisp outer FOV boundary rays
    c.strokeStyle = 'rgba(125, 249, 255, 0.45)'
    c.lineWidth = 0.95
    c.beginPath()
    c.moveTo(lensFront, -4.6 * cs)
    c.lineTo(scanDist, -halfSpread)
    c.moveTo(lensFront, 4.6 * cs)
    c.lineTo(scanDist, halfSpread)
    c.stroke()

    // Sweeping horizontal optical laser scan line oscillating inside the camera frustum
    const sweepY = Math.sin(t * 2.2) * (halfSpread * 0.72)
    c.strokeStyle = '#f472b6'
    c.lineWidth = 1.25
    c.globalAlpha = 0.72 * glow
    c.beginPath()
    c.moveTo(lensFront, 0)
    c.lineTo(scanDist * 0.92, sweepY)
    c.stroke()
    stampGlow(c, spPink, scanDist * 0.92, sweepY, 6.5 * scale, 0.75 * glow)

    // Subtle autofocus bracket arc + holographic HUD targeting ring on lens front
    c.strokeStyle = 'rgba(165, 243, 252, 0.65)'
    c.lineWidth = 1.05
    c.beginPath()
    c.arc(scanDist * 0.84, 0, 11 * scale, -0.5, 0.5)
    c.stroke()
    c.strokeStyle = accentSoft
    c.lineWidth = 0.9
    c.beginPath()
    c.ellipse(lensFront + 4 * scale, 0, 2.5 * scale, 7.8 * cs * 0.65, 0, 0, Math.PI * 2)
    c.stroke()
  } else {
    // Wrist rotating collar & laser emitter barrel
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#0e1b38'
    c.strokeStyle = 'rgba(148, 216, 255, 0.65)'
    c.lineWidth = 1.05
    c.beginPath()
    c.rect(2 * scale, -4.4 * scale, 6.5 * scale, 8.8 * scale)
    c.fill()
    c.stroke()

    // Central micro optical lens barrel
    c.fillStyle = '#061024'
    c.strokeStyle = accentHex
    c.lineWidth = 1.0
    c.beginPath()
    c.rect(8.5 * scale, -2.2 * scale, 5.5 * scale, 4.4 * scale)
    c.fill()
    c.stroke()

    // Double-jointed precision mechanical fingers (upper & lower)
    for (const s of [-1, 1]) {
      const k1x = 7.5 * scale
      const k1y = s * 3.8 * scale
      const k2x = clawLen * 0.62
      const k2y = s * (8.2 + grip * 5.8) * scale
      const tipX = clawLen * 1.08
      const tipY = s * (3.2 + grip * 2.2) * scale

      // Armored finger segments
      c.globalCompositeOperation = 'source-over'
      c.strokeStyle = '#1e335c'
      c.lineWidth = 3.0 * scale
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.beginPath()
      c.moveTo(k1x, k1y)
      c.lineTo(k2x, k2y)
      c.lineTo(tipX, tipY)
      c.stroke()

      // Crisp metallic edge highlight on fingers
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = '#bae6fd'
      c.lineWidth = 1.15 * scale
      c.globalAlpha = 0.82 * glow
      c.beginPath()
      c.moveTo(k1x, k1y)
      c.lineTo(k2x, k2y)
      c.lineTo(tipX, tipY)
      c.stroke()

      // Glowing knuckle joint & electrode claw tip
      stampGlow(c, accentSprite, k2x, k2y, 4.2 * scale, 0.72 * glow)
      stampGlow(c, spWhite, tipX, tipY, 3.6 * scale, 0.85 * glow)
    }

    // Crackling miniature electric plasma arc bridging the twin claw electrode tips
    const tipXArc = clawLen * 1.08
    const tipYArc = (3.2 + grip * 2.2) * scale
    const arcJitter = Math.sin(t * 28.0 + bendSign * 4.0) * 2.8 * scale
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = '#e0faff'
    c.lineWidth = 1.1
    c.globalAlpha = (0.55 + 0.4 * Math.sin(t * 19.0 + bendSign)) * glow
    c.beginPath()
    c.moveTo(tipXArc, -tipYArc)
    c.lineTo(tipXArc + 2.2 * scale + arcJitter * 0.4, 0)
    c.lineTo(tipXArc, tipYArc)
    c.stroke()

    // Focused containment / manipulation energy beam hitting the particle sphere
    c.globalCompositeOperation = 'lighter'
    const beamStart = 13.5 * scale
    const contactDist = Math.max(clawLen + 10, distCore * 0.54)

    // Volumetric outer tractor cone
    const coneGrad = c.createLinearGradient(beamStart, 0, contactDist, 0)
    coneGrad.addColorStop(0, isPink ? 'rgba(236, 72, 153, 0.28)' : 'rgba(34, 211, 238, 0.28)')
    coneGrad.addColorStop(0.7, isPink ? 'rgba(168, 85, 247, 0.12)' : 'rgba(59, 130, 246, 0.12)')
    coneGrad.addColorStop(1, 'rgba(34, 211, 238, 0)')
    c.fillStyle = coneGrad
    c.globalAlpha = (0.6 + 0.25 * Math.sin(t * 4.2 + bendSign)) * glow
    c.beginPath()
    c.moveTo(beamStart, -1.6 * scale)
    c.lineTo(contactDist, -8.5 * scale)
    c.lineTo(contactDist, 8.5 * scale)
    c.lineTo(beamStart, 1.6 * scale)
    c.closePath()
    c.fill()

    // Crisp inner laser core filament
    const beamGrad = c.createLinearGradient(beamStart, 0, contactDist, 0)
    beamGrad.addColorStop(0, '#ffffff')
    beamGrad.addColorStop(0.25, isPink ? 'rgba(244, 114, 182, 0.9)' : 'rgba(56, 232, 255, 0.92)')
    beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0.12)')
    c.strokeStyle = beamGrad
    c.lineWidth = 1.45
    c.globalAlpha = (0.65 + 0.25 * Math.sin(t * 5.6 + bendSign)) * glow
    c.beginPath()
    c.moveTo(beamStart, 0)
    c.lineTo(contactDist, 0)
    c.stroke()

    // Traveling focus-calibration rings sliding along the energy beam
    for (let r = 0; r < 2; r++) {
      const ru = (t * 0.95 + r * 0.5) % 1
      const rx = beamStart + ru * (contactDist - beamStart)
      const rH = (2.2 + ru * 4.5) * scale
      c.strokeStyle = accentHex
      c.lineWidth = 0.85
      c.globalAlpha = Math.sin(ru * Math.PI) * 0.65 * glow
      c.beginPath()
      c.ellipse(rx, 0, 1.4 * scale, rH, 0, 0, Math.PI * 2)
      c.stroke()
    }

    // Precision holographic target-lock reticle at beam contact point
    c.save()
    c.translate(contactDist, 0)
    c.rotate(t * 1.4 * bendSign)
    c.strokeStyle = accentHex
    c.lineWidth = 0.95
    c.globalAlpha = 0.72 * glow
    const retR = 6.2 * scale
    for (let q = 0; q < 4; q++) {
      const qa = q * Math.PI * 0.5
      c.beginPath()
      c.arc(0, 0, retR, qa + 0.24, qa + Math.PI * 0.5 - 0.24)
      c.stroke()
      c.beginPath()
      c.moveTo(Math.cos(qa) * (retR - 2.2 * scale), Math.sin(qa) * (retR - 2.2 * scale))
      c.lineTo(Math.cos(qa) * (retR + 2.4 * scale), Math.sin(qa) * (retR + 2.4 * scale))
      c.stroke()
    }
    stampGlow(c, accentSprite, 0, 0, 10.5 * scale, 0.78 * glow)
    stampGlow(c, spWhite, 0, 0, 4.2 * scale, 0.85 * glow)
    c.restore()
  }

  c.restore()

  // Precision multi-ring servo joints drawn cleanly on top
  drawJoint(baseX, baseY, 9.6 * scale, true)
  drawJoint(elbowX, elbowY, 7.6 * scale, false)
  drawJoint(wristX, wristY, 5.4 * scale, false)

  c.restore()
}

function renderTechnologyTechOverlay(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  offsetX: number,
) {
  const mobile = isMobileDevice()
  const cx = sceneW * 0.5 - offsetX + smoothPx * 18
  const cy = h * 0.48 + smoothPy * 14
  const minDim = Math.min(sceneW, h)
  const warpCurve = warpProgress * warpProgress
  // Smooth S-curve morph from 3D particle sphere -> Anatomical Human Brain on click warp
  const rawBrain = Math.max(0, Math.min(1, (warpProgress - 0.03) / 0.72))
  const brainMorph = rawBrain * rawBrain * (3 - 2 * rawBrain)
  const spread = minDim * (0.39 + warpCurve * 0.04)
  const brainScale = minDim * (0.41 + brainMorph * 0.04)
  const fov = minDim * 0.94
  const glow = 0.78 + energy * 0.52 + warpCurve * 0.85

  // Smooth 3D rotation in idle -> continuous 3D holographic turntable orbit on click so both hemispheres & depth read clearly!
  const idleRotY = t * 0.18 + smoothPx * 0.85
  const idleRotX = Math.sin(t * 0.26) * 0.24 + smoothPy * 0.62
  const targetBrainRotY = 0.36 + warpProgress * 0.92
  const wrappedIdleY =
    targetBrainRotY + ((((idleRotY - targetBrainRotY + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI)
  const rotY = wrappedIdleY + (targetBrainRotY - wrappedIdleY) * brainMorph
  const rotX = idleRotX * (1 - brainMorph) + (-0.22 + smoothPy * 0.14) * brainMorph
  const cosY = Math.cos(rotY)
  const sinY = Math.sin(rotY)
  const cosX = Math.cos(rotX)
  const sinX = Math.sin(rotX)

  c.save()
  c.globalCompositeOperation = 'lighter'

  // 1. Delicate Silk-Flowing Astrolabe Rings framing the 3D Crystal Constellation
  c.save()
  c.translate(cx, cy)
  for (let rIdx = 0; rIdx < 2; rIdx++) {
    c.save()
    c.rotate((rIdx === 0 ? 0.34 : -0.48) + t * (rIdx === 0 ? 0.06 : -0.045))
    c.scale(1, rIdx === 0 ? 0.38 : 0.46)
    c.strokeStyle = rIdx === 0 ? 'rgba(34, 211, 238, 0.26)' : 'rgba(168, 85, 247, 0.24)'
    c.lineWidth = 0.9
    if (rIdx === 1) c.setLineDash([4, 9])
    c.beginPath()
    c.arc(0, 0, spread * (1.06 + rIdx * 0.12), 0, Math.PI * 2)
    c.stroke()
    c.setLineDash([])
    c.restore()
  }
  c.restore()

  // 2. Project all 3D constellation nodes (smoothly morphing into anatomical brain curves on click)
  const proj: {
    n: ConstellationNode
    sx: number
    sy: number
    z: number
    depth: number
    neighbors: number[]
  }[] = []
  const brainPathPoints = new Map<
    number,
    { order: number; sx: number; sy: number; z: number; depth: number; kind: number }[]
  >()

  for (let i = 0; i < constellationNodes.length; i++) {
    const n = constellationNodes[i]!
    const driftAmp = 1 - brainMorph * 0.92
    const sphereX = n.x * spread + Math.sin(t * 0.55 + n.phase) * 14 * n.vx * 18 * driftAmp
    const sphereY = n.y * spread + Math.cos(t * 0.48 + n.phase * 1.3) * 14 * n.vy * 18 * driftAmp
    const sphereZ = n.z * spread + Math.sin(t * 0.42 + n.phase * 0.7) * 14 * n.vz * 18 * driftAmp

    // Staggered organic swirl as particles coalesce onto each 3D cortical fold
    const nodeDelay = (n.phase / (Math.PI * 2)) * 0.14
    const localM = Math.max(0, Math.min(1, (brainMorph - nodeDelay) / (1 - nodeDelay)))
    const smoothM = localM * localM * (3 - 2 * localM)
    const swirl = Math.sin(smoothM * Math.PI) * 0.18
    const brainX = n.bx * brainScale
    const brainY = n.by * brainScale
    const brainZ = n.bz * brainScale

    const mx = sphereX + (brainX - sphereX) * smoothM - Math.sin(n.phase + t * 2.4) * swirl * minDim * 0.14
    const my = sphereY + (brainY - sphereY) * smoothM + Math.cos(n.phase + t * 2.4) * swirl * minDim * 0.11
    const mz = sphereZ + (brainZ - sphereZ) * smoothM

    const x1 = mx * cosY - mz * sinY
    const z1 = mx * sinY + mz * cosY
    const y2 = my * cosX - z1 * sinX
    const z2 = my * sinX + z1 * cosX

    const depth = Math.max(0.16, fov / Math.max(fov * 0.28, fov + z2 + spread * 0.95))
    const sx = cx + x1 * depth
    const sy = cy + y2 * depth
    proj.push({ n, sx, sy, z: z2, depth, neighbors: [] })

    if (brainMorph > 0.08 && n.brainPathId >= 0) {
      let arr = brainPathPoints.get(n.brainPathId)
      if (!arr) {
        arr = []
        brainPathPoints.set(n.brainPathId, arr)
      }
      arr.push({ order: n.brainOrder, sx, sy, z: z2, depth, kind: n.brainKind })
    }
  }

  // Z-sort back to front for true depth layering
  proj.sort((a, b) => b.z - a.z)

  const linkDist = Math.min(114, Math.max(66, minDim * 0.165))
  const sphereWebAlpha = Math.max(0, 1 - brainMorph * 1.15)

  // 3A. Idle 3D Prism Constellation Web (uses fixed inIdleWeb subset so Z-sorting never flickers!)
  if (sphereWebAlpha > 0.02) {
    c.globalAlpha = 1
    for (let i = 0; i < proj.length; i++) {
      const a = proj[i]!
      if (!a.n.inIdleWeb) continue
      if (a.sx < -linkDist || a.sx > w + linkDist) continue
      for (let j = i + 1; j < proj.length; j++) {
        const b = proj[j]!
        if (!b.n.inIdleWeb) continue
        const dx = a.sx - b.sx
        const dy = a.sy - b.sy
        const d = Math.hypot(dx, dy)
        if (d < linkDist) {
          const alpha = (1 - d / linkDist) * 0.34 * Math.min(a.depth, b.depth) * glow * sphereWebAlpha
          const rgb = PRISM_RGB[a.n.colorIdx]!
          c.beginPath()
          c.moveTo(a.sx, a.sy)
          c.lineTo(b.sx, b.sy)
          c.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`
          c.lineWidth = 0.72
          c.stroke()

          if (a.neighbors.length < 4 && b.neighbors.length < 4) {
            a.neighbors.push(j)
          }
        }
      }
    }
  }

  // 3B. True 3D Holographic Dual-Hemisphere Brain: Emitter Base, Depth-Sorted Cortical Folds & Laser Scan Plane
  if (brainMorph > 0.08) {
    const foldAlpha = Math.min(1, (brainMorph - 0.08) / 0.68)
    const scanY = cy + Math.sin(t * 2.8) * brainScale * 0.78
    c.save()
    c.lineCap = 'round'
    c.lineJoin = 'round'

    // Holographic projector emitter rings & rising volumetric light cone beneath the brainstem
    const baseY = cy + brainScale * 0.96
    const coneGrad = c.createLinearGradient(cx, baseY, cx, cy - brainScale * 0.72)
    coneGrad.addColorStop(0, `rgba(34, 211, 238, ${0.26 * foldAlpha})`)
    coneGrad.addColorStop(0.45, `rgba(56, 189, 248, ${0.09 * foldAlpha})`)
    coneGrad.addColorStop(1, 'rgba(34, 211, 238, 0)')
    c.fillStyle = coneGrad
    c.beginPath()
    c.moveTo(cx - brainScale * 0.36, baseY)
    c.lineTo(cx + brainScale * 0.36, baseY)
    c.lineTo(cx + brainScale * 0.96, cy - brainScale * 0.68)
    c.lineTo(cx - brainScale * 0.96, cy - brainScale * 0.68)
    c.closePath()
    c.fill()

    // Concentric holographic base rings
    for (let ring = 0; ring < 3; ring++) {
      const rx = brainScale * (0.28 + ring * 0.16)
      const ry = rx * 0.28
      c.strokeStyle =
        ring === 0
          ? `rgba(125, 249, 255, ${0.72 * foldAlpha})`
          : `rgba(56, 189, 248, ${(0.42 - ring * 0.11) * foldAlpha})`
      c.lineWidth = ring === 0 ? 1.5 : 1.0
      if (ring === 1) c.setLineDash([6, 8])
      c.beginPath()
      c.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI * 2)
      c.stroke()
      c.setLineDash([])
    }

    // Sort all 3D brain curves back-to-front by average Z so rear hemisphere dims behind front hemisphere!
    const sortedCurves = Array.from(brainPathPoints.entries())
      .map(([pathId, pts]) => {
        let sumZ = 0
        for (let k = 0; k < pts.length; k++) sumZ += pts[k]!.z
        return { pathId, pts, avgZ: sumZ / Math.max(1, pts.length) }
      })
      .sort((a, b) => b.avgZ - a.avgZ)

    for (const { pathId, pts, avgZ } of sortedCurves) {
      if (pts.length < 2) continue
      const kind = pts[0]!.kind
      // Stereoscopic 3D depth shading: front hemisphere crisp bright cyan/white, back hemisphere deeper violet/blue
      const frontFactor = Math.max(0.28, Math.min(1, 0.68 - avgZ / (brainScale * 1.15)))
      const isBack = frontFactor < 0.58

      const baseStroke =
        kind === 0
          ? isBack
            ? `rgba(56, 189, 248, ${0.44 * foldAlpha * frontFactor})`
            : `rgba(145, 250, 255, ${0.95 * foldAlpha * frontFactor})`
          : kind === 2
            ? `rgba(192, 132, 252, ${0.84 * foldAlpha * frontFactor})`
            : kind === 3
              ? `rgba(96, 165, 250, ${0.86 * foldAlpha * frontFactor})`
              : kind === 4
                ? `rgba(244, 114, 182, ${0.78 * foldAlpha * frontFactor})`
                : isBack
                  ? `rgba(99, 102, 241, ${0.46 * foldAlpha * frontFactor})`
                  : `rgba(56, 224, 248, ${0.86 * foldAlpha * frontFactor})`

      // Outer holographic bloom pass
      c.globalAlpha = 1
      c.beginPath()
      c.moveTo(pts[0]!.sx, pts[0]!.sy)
      for (let k = 1; k < pts.length; k++) {
        c.lineTo(pts[k]!.sx, pts[k]!.sy)
      }
      c.strokeStyle =
        kind === 0
          ? `rgba(34, 211, 238, ${0.28 * foldAlpha * frontFactor})`
          : `rgba(139, 92, 246, ${0.22 * foldAlpha * frontFactor})`
      c.lineWidth = (kind === 0 ? 4.4 : 2.8) * (0.65 + frontFactor * 0.45)
      c.stroke()

      // Crisp inner 3D holographic filament
      c.strokeStyle = baseStroke
      c.lineWidth = (kind === 0 ? 1.65 : kind === 1 ? 1.25 : 1.15) * (0.65 + frontFactor * 0.45)
      c.stroke()

      // Holographic scanline intersection highlight: glow segments near the sweeping scan plane
      for (let k = 0; k < pts.length; k++) {
        const pt = pts[k]!
        const scanDist = Math.abs(pt.sy - scanY)
        if (scanDist < brainScale * 0.085) {
          const scanHit = (1 - scanDist / (brainScale * 0.085)) * foldAlpha * frontFactor
          stampGlow(c, spCyan, pt.sx, pt.sy, 7.5 * pt.depth, scanHit * 0.75)
        }
      }

      // Racing synaptic action-potential pulse along each 3D cortical fold
      const pulseFrac = ((t * (1.15 + (pathId % 3) * 0.32) + pathId * 0.23) % 1) * (pts.length - 1)
      const pIdx = Math.floor(pulseFrac)
      const pRem = pulseFrac - pIdx
      const pA = pts[pIdx]!
      const pB = pts[Math.min(pts.length - 1, pIdx + 1)]!
      const px0 = pA.sx + (pB.sx - pA.sx) * pRem
      const py0 = pA.sy + (pB.sy - pA.sy) * pRem
      stampGlow(c, spWhite, px0, py0, (kind === 0 ? 9.5 : 7.0) * frontFactor, 0.88 * foldAlpha * frontFactor)
    }

    // Subtle horizontal holographic laser scanline ring sweeping vertically across the 3D brain
    c.globalAlpha = 1
    const scanRelY = (scanY - cy) / (brainScale * 0.82)
    const scanHalfW = Math.sqrt(Math.max(0.08, 1 - scanRelY * scanRelY * 0.88)) * brainScale * 0.92
    const scanGrad = c.createLinearGradient(cx - scanHalfW, scanY, cx + scanHalfW, scanY)
    scanGrad.addColorStop(0, 'rgba(34, 211, 238, 0)')
    scanGrad.addColorStop(0.5, `rgba(186, 250, 255, ${0.58 * foldAlpha})`)
    scanGrad.addColorStop(1, 'rgba(34, 211, 238, 0)')
    c.strokeStyle = scanGrad
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(cx - scanHalfW, scanY)
    c.lineTo(cx + scanHalfW, scanY)
    c.stroke()

    c.restore()
  }

  // 4. Translucent Refracting Glass Polyhedron Facets (idle crystal mesh)
  if (!mobile && sphereWebAlpha > 0.05) {
    c.globalAlpha = 1
    for (let i = 0; i < proj.length; i++) {
      const a = proj[i]!
      if (!a.n.inIdleWeb || a.neighbors.length < 2) continue
      for (let k = 0; k < a.neighbors.length - 1; k++) {
        const b = proj[a.neighbors[k]!]!
        const dNode = proj[a.neighbors[k + 1]!]!
        if (Math.hypot(b.sx - dNode.sx, b.sy - dNode.sy) < linkDist * 1.12) {
          const rgb = PRISM_RGB[a.n.colorIdx]!
          c.beginPath()
          c.moveTo(a.sx, a.sy)
          c.lineTo(b.sx, b.sy)
          c.lineTo(dNode.sx, dNode.sy)
          c.closePath()
          c.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${0.038 * glow * sphereWebAlpha})`
          c.fill()
        }
      }
    }
  }

  // 5. Smooth Depth-of-Field Bokeh & Crisp Glow Core + Hero Hub Orbital Rings (no threshold pop)
  for (let i = 0; i < proj.length; i++) {
    const p = proj[i]!
    if (p.sx < -48 || p.sx > w + 48) continue
    const sizeScale = 1 - brainMorph * 0.46
    const sz = p.n.size * p.depth * (p.n.isHub ? 14.5 : 9.8) * sizeScale
    const idleNodeWeight = p.n.inIdleWeb ? 1 : 0.32 + brainMorph * 0.68
    const baseAlpha = Math.min(0.96, (0.34 + p.depth * 0.56) * glow) * idleNodeWeight

    // Smoothly blend bokeh -> crisp glow across depth [0.64, 0.78] so particles never pop
    const bokehBlend =
      brainMorph < 0.5
        ? Math.max(0, Math.min(1, (0.78 - p.depth) / 0.14)) * (1 - brainMorph * 2)
        : 0
    const glowSprite = spPrismGlows[p.n.colorIdx] ?? spCyan
    if (bokehBlend > 0.02) {
      const bokehSprite = spPrismBokeh[p.n.colorIdx] ?? spCyan
      c.globalAlpha = baseAlpha * bokehBlend
      c.drawImage(bokehSprite, p.sx - sz * 0.5, p.sy - sz * 0.5, sz, sz)
    }
    if (bokehBlend < 0.98) {
      c.globalAlpha = baseAlpha * (1 - bokehBlend)
      c.drawImage(glowSprite, p.sx - sz * 0.5, p.sy - sz * 0.5, sz, sz)
    }

    if (p.n.isHub && brainMorph < 0.85) {
      c.globalAlpha = 0.5 * p.depth * glow * (1 - brainMorph)
      c.strokeStyle = 'rgba(240, 249, 255, 0.58)'
      c.lineWidth = 0.78
      c.beginPath()
      c.ellipse(p.sx, p.sy, sz * 0.72, sz * 0.28, t * 0.55 + p.n.phase, 0, Math.PI * 2)
      c.stroke()
    }
  }

  // 6. Four High-Tech IK Robotic Manipulator Arms operating around the central 3D particle sphere
  // Standby/calm in idle -> engage & rapidly articulate inward on click warp!
  if (!mobile && w > 240) {
    const armScale = Math.max(0.65, Math.min(1.12, minDim / 560))
    const l1 = spread * 0.62
    const l2 = spread * 0.52
    const armSpecs: {
      baseAng: number
      baseRad: number
      targetRad: number
      orbitSpeed: number
      phase: number
      bend: -1 | 1
      pink: boolean
      camera?: boolean
    }[] = [
      // Top-left manipulator
      { baseAng: -2.48, baseRad: 1.48, targetRad: 0.72, orbitSpeed: 0.55, phase: 0.2, bend: -1, pink: false },
      // Bottom-left manipulator
      { baseAng: 2.48, baseRad: 1.48, targetRad: 0.74, orbitSpeed: 0.48, phase: 1.9, bend: 1, pink: true },
      // Top-right high-tech optical camera gimbal arm
      { baseAng: -0.66, baseRad: 1.48, targetRad: 0.76, orbitSpeed: 0.42, phase: 3.4, bend: 1, pink: true, camera: true },
      // Bottom-right manipulator
      { baseAng: 0.66, baseRad: 1.48, targetRad: 0.74, orbitSpeed: 0.6, phase: 4.8, bend: -1, pink: false },
    ]
    const armTime = t + warpCurve * 1.45
    for (const arm of armSpecs) {
      const bx = cx + Math.cos(arm.baseAng) * spread * arm.baseRad
      const by = cy + Math.sin(arm.baseAng) * spread * arm.baseRad * 0.88
      if (bx < -160 || bx > w + 160) continue
      // Graceful continuous idle calibration + slow, deliberate cinematic engage on click warp
      const idleSwing = Math.sin(t * arm.orbitSpeed + arm.phase) * 0.24
      const engageSwing = Math.sin(warpProgress * Math.PI * 1.1 + arm.phase) * 0.2 * warpProgress
      const targetAng = arm.baseAng + idleSwing + engageSwing
      const idleBreath = Math.cos(t * (arm.orbitSpeed * 1.3) + arm.phase) * 0.08
      const convergeR =
        arm.targetRad +
        idleBreath -
        warpProgress * 0.2 +
        Math.cos(warpProgress * Math.PI * 1.4 + arm.phase) * 0.04 * warpProgress
      const targetR = spread * Math.max(0.44, convergeR)
      const tx = cx + Math.cos(targetAng) * targetR
      const ty = cy + Math.sin(targetAng) * targetR
      drawParticleManipulatorArm(
        c,
        bx,
        by,
        tx,
        ty,
        cx,
        cy,
        l1,
        l2,
        arm.bend,
        armScale,
        armTime,
        glow,
        arm.pink,
        Boolean(arm.camera),
      )
    }
  }

  // 7. Expanding Energy Resonance Pulse Waves + Click Overdrive Shockwave
  for (let pIdx = 0; pIdx < 2; pIdx++) {
    const prog = (((t * 0.24 + pIdx * 0.5) % 1) + 1) % 1
    const rPulse = Math.max(0.5, 12 + prog * minDim * 0.52)
    const alpha = (1 - prog) * (1 - prog) * 0.42 * glow
    c.strokeStyle = pIdx === 0 ? `rgba(34, 211, 238, ${alpha})` : `rgba(236, 72, 153, ${alpha * 0.85})`
    c.lineWidth = 1.4
    c.globalAlpha = 1
    c.beginPath()
    c.arc(cx, cy, rPulse, 0, Math.PI * 2)
    c.stroke()
  }
  if (warpProgress > 0.02) {
    const rShock = minDim * (0.08 + warpProgress * 0.68)
    const sAlpha = (1 - warpProgress * 0.65) * 0.85
    c.strokeStyle = `rgba(125, 249, 255, ${sAlpha})`
    c.lineWidth = 2.4
    c.beginPath()
    c.arc(cx, cy, rShock, 0, Math.PI * 2)
    c.stroke()
    stampGlow(c, spCyan, cx, cy, minDim * (0.14 + warpCurve * 0.2), warpProgress * 0.22)
  }

  c.restore()
}

function renderTechnologyLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  renderTechnologyTechOverlay(c, w, h, t, offsetX)
}

/**
 * Ultra-detailed widebody twin-engine jetliner (787 / A350 silhouette) gliding across the sunset sky.
 * Local space: origin at fuselage center, +X = nose, -X = tail, +Y = down.
 */
function drawDetailedAirliner(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pitch: number,
  t: number,
) {
  c.save()
  c.translate(x, y)
  c.rotate(pitch)
  c.scale(scale, scale)

  // Strobe & anti-collision beacon rhythms (authentic double-flash strobe + rotating red beacon)
  const strobePhase = (t * 1.15) % 1
  const strobeFlash =
    (strobePhase < 0.045 ? 1 : 0) + (strobePhase > 0.11 && strobePhase < 0.155 ? 0.85 : 0)
  const beaconPhase = (t * 0.82 + 0.35) % 1
  const beaconGlow = Math.pow(Math.max(0, 1 - Math.abs(beaconPhase - 0.12) * 14), 2)

  // -------------------------------------------------------------------------
  // 1. Twin two-layer high-altitude sunset contrails (bright core + fluffy dispersing plume)
  // -------------------------------------------------------------------------
  c.save()
  c.lineCap = 'round'
  for (const trail of [
    { ox: -16, oy: -4.2, w0: 1.4, w1: 15.0, len: 520, alpha: 0.28 },
    { ox: -22, oy: 12.2, w0: 2.0, w1: 19.5, len: 620, alpha: 0.38 },
  ]) {
    const steps = 18
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps
      const f1 = (i + 1) / steps
      const x0 = trail.ox - f0 * trail.len
      const x1 = trail.ox - f1 * trail.len
      const drift0 = Math.sin(t * 1.15 + f0 * 9.5) * f0 * 4.5 + f0 * f0 * 9.0
      const drift1 = Math.sin(t * 1.15 + f1 * 9.5) * f1 * 4.5 + f1 * f1 * 9.0
      const fade = Math.pow(1 - f0, 1.45) * smoothstepSimple(0, 0.05, f1)
      // Outer soft twilight plume
      c.strokeStyle =
        f0 < 0.38
          ? `rgba(255, 206, 174, ${(trail.alpha * 0.52 * fade).toFixed(3)})`
          : `rgba(218, 152, 174, ${(trail.alpha * 0.44 * fade).toFixed(3)})`
      c.lineWidth = (trail.w0 + (trail.w1 - trail.w0) * Math.pow(f0, 0.8)) * 1.65
      c.beginPath()
      c.moveTo(x0, trail.oy + drift0)
      c.lineTo(x1, trail.oy + drift1)
      c.stroke()
      // Crisp sunlit inner condensation core
      if (f0 < 0.65) {
        const coreFade = Math.pow(1 - f0 / 0.65, 1.3) * smoothstepSimple(0, 0.04, f1)
        c.strokeStyle = `rgba(255, 238, 212, ${(trail.alpha * 0.92 * coreFade).toFixed(3)})`
        c.lineWidth = trail.w0 + (trail.w1 * 0.36 - trail.w0) * f0
        c.beginPath()
        c.moveTo(x0, trail.oy + drift0)
        c.lineTo(x1, trail.oy + drift1)
        c.stroke()
      }
    }
  }
  c.restore()

  // -------------------------------------------------------------------------
  // 2. Far-side horizontal stabilizer & far-side swept wing + far turbofan
  // -------------------------------------------------------------------------
  // Far horizontal stabilizer (behind tail)
  c.fillStyle = '#4e425e'
  c.beginPath()
  c.moveTo(-58, -1.8)
  c.lineTo(-76, -8.5)
  c.lineTo(-82, -7.2)
  c.lineTo(-68, -0.5)
  c.closePath()
  c.fill()

  // Far swept wing (angled upward/backward in 3/4 view)
  const farWingGrad = c.createLinearGradient(8, -4, -34, -27)
  farWingGrad.addColorStop(0, '#6c5c7c')
  farWingGrad.addColorStop(0.55, '#8c7694')
  farWingGrad.addColorStop(1, '#c89b96')
  c.fillStyle = farWingGrad
  c.beginPath()
  c.moveTo(15, -3.5)
  c.lineTo(-17, -25.5)
  c.lineTo(-26, -24.5)
  c.lineTo(-6, -2.5)
  c.closePath()
  c.fill()

  // Far wing leading-edge sunlit metallic glint
  c.strokeStyle = 'rgba(255, 224, 186, 0.55)'
  c.lineWidth = 0.75
  c.beginPath()
  c.moveTo(14.5, -3.6)
  c.lineTo(-17, -25.5)
  c.stroke()

  // Far blended winglet
  c.fillStyle = '#263a62'
  c.beginPath()
  c.moveTo(-17, -25.5)
  c.lineTo(-22.5, -32.0)
  c.lineTo(-26.5, -30.8)
  c.lineTo(-25.2, -24.5)
  c.closePath()
  c.fill()

  // Far turbofan nacelle tucked under far wing
  c.fillStyle = '#5a4b68'
  c.beginPath()
  c.ellipse(5.5, -9.2, 8.8, 3.3, -0.05, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = 'rgba(255, 214, 168, 0.65)'
  c.lineWidth = 0.75
  c.beginPath()
  c.ellipse(13.8, -9.5, 1.3, 3.0, 0, -Math.PI * 0.5, Math.PI * 0.5)
  c.stroke()

  // Far right-wingtip green navigation light
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = 'rgba(64, 248, 152, 0.92)'
  c.beginPath()
  c.arc(-22.5, -31.4, 1.35, 0, Math.PI * 2)
  c.fill()
  if (strobeFlash > 0.1) {
    stampGlow(c, spWhite, -23.5, -31.0, 10 * strobeFlash, 0.62 * strobeFlash)
  }
  c.restore()

  // -------------------------------------------------------------------------
  // 3. Vertical stabilizer (swept tail fin with gradient livery & rudder line)
  // -------------------------------------------------------------------------
  const tailGrad = c.createLinearGradient(-46, -4, -76, -34)
  tailGrad.addColorStop(0, '#182b52')
  tailGrad.addColorStop(0.52, '#27467a')
  tailGrad.addColorStop(0.84, '#b85c62')
  tailGrad.addColorStop(1, '#f4a261')
  c.fillStyle = tailGrad
  c.beginPath()
  c.moveTo(-43, -4.6)
  c.quadraticCurveTo(-55, -14.5, -67.5, -32.2)
  c.lineTo(-76.8, -31.4)
  c.quadraticCurveTo(-72.5, -17.0, -68.2, -3.2)
  c.closePath()
  c.fill()

  // Sweeping golden tail emblem stripe
  c.save()
  c.clip()
  c.strokeStyle = 'rgba(255, 224, 156, 0.78)'
  c.lineWidth = 2.1
  c.beginPath()
  c.moveTo(-48, -4)
  c.quadraticCurveTo(-61, -16, -75, -26)
  c.stroke()
  c.strokeStyle = 'rgba(255, 255, 255, 0.36)'
  c.lineWidth = 0.9
  c.beginPath()
  c.moveTo(-52, -3)
  c.quadraticCurveTo(-63, -13, -76, -21)
  c.stroke()
  c.restore()

  // Tail leading-edge metallic highlight + rudder hinge seam
  c.strokeStyle = 'rgba(255, 232, 200, 0.65)'
  c.lineWidth = 0.85
  c.beginPath()
  c.moveTo(-43.5, -4.8)
  c.quadraticCurveTo(-55, -14.5, -67.5, -32.2)
  c.stroke()
  c.strokeStyle = 'rgba(18, 16, 36, 0.38)'
  c.lineWidth = 0.65
  c.beginPath()
  c.moveTo(-71.8, -31.6)
  c.lineTo(-64.2, -3.8)
  c.stroke()

  // -------------------------------------------------------------------------
  // 4. Fuselage (aerodynamic 787/A350 profile with cylindrical sunset lighting)
  // -------------------------------------------------------------------------
  const fuselagePath = () => {
    c.beginPath()
    c.moveTo(76, 1.4) // radome nose tip
    c.bezierCurveTo(75.5, -2.5, 68.5, -6.2, 56, -7.1) // nose & cockpit crown
    c.lineTo(-34, -7.2) // upper cabin crown
    c.bezierCurveTo(-50, -7.1, -63, -5.0, -77, -1.8) // upper tail taper
    c.lineTo(-78.5, -0.4) // APU exhaust tail cone
    c.bezierCurveTo(-63, 3.8, -46, 6.4, -26, 6.8) // lower tail upsweep
    c.lineTo(54, 6.7) // lower belly
    c.bezierCurveTo(66.5, 6.5, 75.2, 4.4, 76, 1.4) // lower nose curve
    c.closePath()
  }

  // Top-to-bottom cylindrical shading: twilight lavender-silver crown -> pearl white -> warm sunset-gold underbelly
  const bodyGrad = c.createLinearGradient(0, -7.4, 0, 7.2)
  bodyGrad.addColorStop(0, '#c6c0dc')
  bodyGrad.addColorStop(0.22, '#f4eff8')
  bodyGrad.addColorStop(0.46, '#ffffff')
  bodyGrad.addColorStop(0.68, '#d4b8c8')
  bodyGrad.addColorStop(0.86, '#a46874')
  bodyGrad.addColorStop(1, '#f5a96e') // golden sunset underbelly bounce
  fuselagePath()
  c.fillStyle = bodyGrad
  c.fill()

  // Clip interior fuselage details: livery stripe, belly fairing, cabin doors, windows, cockpit
  c.save()
  fuselagePath()
  c.clip()

  // Belly dark-navy lower hull tone & sunset specular sheen
  const bellyGrad = c.createLinearGradient(0, 2.6, 0, 7.2)
  bellyGrad.addColorStop(0, 'rgba(34, 42, 74, 0)')
  bellyGrad.addColorStop(0.55, 'rgba(36, 40, 72, 0.42)')
  bellyGrad.addColorStop(1, 'rgba(255, 178, 108, 0.58)')
  c.fillStyle = bellyGrad
  c.fillRect(-80, 2.4, 160, 6)

  // Signature twin-tone cheatline stripe curving gracefully up into the tail
  c.fillStyle = '#1f3b6e'
  c.beginPath()
  c.moveTo(64, 1.8)
  c.lineTo(-34, 1.8)
  c.quadraticCurveTo(-50, 1.6, -66, -3.8)
  c.lineTo(-66, -1.6)
  c.quadraticCurveTo(-50, 3.3, -34, 3.4)
  c.lineTo(64, 3.1)
  c.closePath()
  c.fill()

  c.fillStyle = '#f2994a'
  c.beginPath()
  c.moveTo(62, 1.1)
  c.lineTo(-34, 1.1)
  c.quadraticCurveTo(-49, 0.9, -64, -4.4)
  c.lineTo(-64, -3.5)
  c.quadraticCurveTo(-49, 1.7, -34, 1.85)
  c.lineTo(62, 1.85)
  c.closePath()
  c.fill()

  // Radome nose seam & subtle metallic fuselage panel rings
  c.strokeStyle = 'rgba(40, 32, 56, 0.22)'
  c.lineWidth = 0.55
  c.beginPath()
  c.moveTo(69.5, -4.2)
  c.quadraticCurveTo(68.2, 0.5, 69.8, 5.2)
  c.stroke()

  c.strokeStyle = 'rgba(48, 38, 66, 0.11)'
  c.lineWidth = 0.45
  for (const sx of [48, 22, -6, -32, -52]) {
    c.beginPath()
    c.moveTo(sx, -7.2)
    c.lineTo(sx, 6.8)
    c.stroke()
  }

  // Cabin entry doors (fore, mid, aft)
  c.strokeStyle = 'rgba(44, 42, 68, 0.36)'
  c.lineWidth = 0.6
  for (const dx of [53.5, 19.5, -35.5]) {
    c.beginPath()
    c.roundRect(dx, -3.1, 3.0, 5.6, 0.9)
    c.stroke()
  }

  // 26 warm-lit passenger cabin windows in two cabin sections
  for (let i = 0; i < 26; i++) {
    const wx = 49.5 - i * 3.15
    if (Math.abs(wx - 21.0) < 2.2) continue // skip mid-door gap
    // Dark window frame
    c.fillStyle = 'rgba(24, 28, 48, 0.85)'
    c.beginPath()
    c.roundRect(wx - 0.85, -2.55, 1.65, 2.25, 0.65)
    c.fill()
    // Warm amber interior cabin light glow
    const lit = ((i * 7 + 3) % 5) !== 0
    if (lit) {
      c.fillStyle = 'rgba(255, 218, 148, 0.88)'
      c.beginPath()
      c.roundRect(wx - 0.55, -2.2, 1.05, 1.55, 0.45)
      c.fill()
    }
  }

  // Segmented panoramic cockpit windshield (with sunset specular reflection)
  c.fillStyle = '#151d36'
  c.beginPath()
  c.moveTo(68.2, -2.2)
  c.lineTo(63.4, -4.6)
  c.lineTo(58.4, -4.3)
  c.lineTo(58.8, -1.9)
  c.lineTo(67.4, -1.4)
  c.closePath()
  c.fill()
  // Glass sunset reflection highlight + mullions
  c.fillStyle = 'rgba(255, 206, 142, 0.42)'
  c.beginPath()
  c.moveTo(67.2, -2.1)
  c.lineTo(63.4, -4.0)
  c.lineTo(61.5, -3.8)
  c.lineTo(64.5, -1.8)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(230, 224, 240, 0.52)'
  c.lineWidth = 0.55
  c.beginPath()
  c.moveTo(64.2, -4.4)
  c.lineTo(63.8, -1.6)
  c.moveTo(61.2, -4.4)
  c.lineTo(61.0, -1.8)
  c.stroke()

  // APU dark titanium exhaust cone at tail tip
  c.fillStyle = '#2d2638'
  c.beginPath()
  c.moveTo(-74.5, -2.2)
  c.lineTo(-79.0, -0.5)
  c.lineTo(-75.2, 1.2)
  c.closePath()
  c.fill()
  c.restore()

  // Dorsal Satcom Wi-Fi antenna dome & VHF blade antennas
  c.fillStyle = '#dcd6ea'
  c.beginPath()
  c.ellipse(-18, -7.2, 6.2, 1.45, 0, Math.PI, Math.PI * 2)
  c.fill()
  c.fillStyle = '#9e96b4'
  c.beginPath()
  c.moveTo(28, -7.1)
  c.lineTo(26.4, -9.6)
  c.lineTo(24.8, -7.1)
  c.closePath()
  c.fill()

  // Wing-to-body belly fairing
  c.fillStyle = '#947488'
  c.beginPath()
  c.ellipse(6, 6.2, 19, 2.3, 0, 0, Math.PI * 2)
  c.fill()

  // -------------------------------------------------------------------------
  // 5. Near-side horizontal stabilizer (tailplane)
  // -------------------------------------------------------------------------
  const hStabGrad = c.createLinearGradient(-56, -0.5, -80, 7.5)
  hStabGrad.addColorStop(0, '#cfc4d8')
  hStabGrad.addColorStop(0.55, '#92788e')
  hStabGrad.addColorStop(1, '#e8a274')
  c.fillStyle = hStabGrad
  c.beginPath()
  c.moveTo(-54, 0.2)
  c.lineTo(-78, 7.2)
  c.lineTo(-83.5, 5.4)
  c.lineTo(-67, -1.2)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(255, 224, 182, 0.65)'
  c.lineWidth = 0.7
  c.beginPath()
  c.moveTo(-54, 0.2)
  c.lineTo(-78, 7.2)
  c.stroke()

  // -------------------------------------------------------------------------
  // 6. Near-side swept main wing, flap track fairings & blended winglet
  // -------------------------------------------------------------------------
  const nearWingGrad = c.createLinearGradient(18, 2, -32, 27)
  nearWingGrad.addColorStop(0, '#e8dfe8')
  nearWingGrad.addColorStop(0.38, '#bfa8b8')
  nearWingGrad.addColorStop(0.75, '#7e627a')
  nearWingGrad.addColorStop(1, '#e99d6e') // warm golden underside rim
  c.fillStyle = nearWingGrad
  c.beginPath()
  c.moveTo(21, 3.2) // wing root leading edge
  c.lineTo(-27, 25.5) // wingtip leading edge
  c.lineTo(-34.5, 24.4) // wingtip trailing edge
  c.lineTo(-10, 5.2) // wing root trailing edge
  c.closePath()
  c.fill()

  // Metallic leading-edge slat highlight
  c.strokeStyle = 'rgba(255, 232, 198, 0.82)'
  c.lineWidth = 1.05
  c.beginPath()
  c.moveTo(20.6, 3.3)
  c.lineTo(-27, 25.5)
  c.stroke()

  // Trailing-edge flap & aileron panel lines
  c.strokeStyle = 'rgba(34, 24, 48, 0.32)'
  c.lineWidth = 0.6
  c.beginPath()
  c.moveTo(-6, 5.6)
  c.lineTo(-31.5, 23.2)
  c.stroke()

  // 4 aerodynamic flap track fairings under the near wing
  c.fillStyle = '#58445c'
  for (const [fx, fy, fl] of [
    [1.5, 9.6, 5.2],
    [-6.5, 13.8, 4.6],
    [-14.5, 17.8, 4.0],
    [-22.0, 21.4, 3.3],
  ] as const) {
    c.beginPath()
    c.ellipse(fx, fy, fl, 1.05, -0.06, 0, Math.PI * 2)
    c.fill()
  }

  // Swept blended winglet on near wingtip
  const wlGrad = c.createLinearGradient(-27, 25.5, -35, 17)
  wlGrad.addColorStop(0, '#1e3a6e')
  wlGrad.addColorStop(0.65, '#b65b62')
  wlGrad.addColorStop(1, '#f4a261')
  c.fillStyle = wlGrad
  c.beginPath()
  c.moveTo(-27, 25.5)
  c.quadraticCurveTo(-30.5, 23.5, -33.8, 17.6)
  c.lineTo(-37.2, 18.4)
  c.quadraticCurveTo(-35.6, 22.8, -34.5, 24.4)
  c.closePath()
  c.fill()

  // -------------------------------------------------------------------------
  // 7. Near-side high-bypass turbofan engine (pylon, fan blades, chevron nozzle)
  // -------------------------------------------------------------------------
  // Engine pylon
  c.fillStyle = '#8e7c94'
  c.beginPath()
  c.moveTo(10, 8.2)
  c.lineTo(1, 12.2)
  c.lineTo(-8, 11.4)
  c.lineTo(-1, 7.6)
  c.closePath()
  c.fill()

  // Exhaust core cone (dark titanium) + subtle heat shimmer
  c.fillStyle = '#3a3044'
  c.beginPath()
  c.moveTo(-10.5, 9.8)
  c.lineTo(-18.5, 12.2)
  c.lineTo(-10.5, 14.8)
  c.closePath()
  c.fill()
  c.fillStyle = 'rgba(255, 176, 98, 0.22)'
  c.beginPath()
  c.ellipse(-20.5, 12.3, 6.2, 2.0, 0, 0, Math.PI * 2)
  c.fill()

  // Nacelle cowling with cylindrical sunset gradient
  const engGrad = c.createLinearGradient(0, 8.0, 0, 16.5)
  engGrad.addColorStop(0, '#dbd4e6')
  engGrad.addColorStop(0.35, '#f6f2fa')
  engGrad.addColorStop(0.72, '#8b6e82')
  engGrad.addColorStop(1, '#f0a268')
  c.fillStyle = engGrad
  c.beginPath()
  c.moveTo(9.2, 8.3)
  c.quadraticCurveTo(-1.5, 7.7, -11.5, 9.2)
  c.lineTo(-11.5, 15.2)
  c.quadraticCurveTo(-1.5, 16.7, 9.2, 16.0)
  c.closePath()
  c.fill()

  // 787-style sawtooth chevron exhaust rim
  c.fillStyle = '#4c3e58'
  c.beginPath()
  c.moveTo(-11.5, 9.2)
  c.lineTo(-13.4, 10.2)
  c.lineTo(-11.6, 11.2)
  c.lineTo(-13.6, 12.2)
  c.lineTo(-11.6, 13.2)
  c.lineTo(-13.4, 14.2)
  c.lineTo(-11.5, 15.2)
  c.closePath()
  c.fill()

  // Polished metallic intake lip & dark fan cavity + spinning fan spinner
  c.fillStyle = '#181828'
  c.beginPath()
  c.ellipse(9.2, 12.15, 2.2, 3.85, 0, 0, Math.PI * 2)
  c.fill()
  // Fan blade radial sheen
  c.strokeStyle = 'rgba(165, 178, 210, 0.35)'
  c.lineWidth = 0.55
  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2 + t * 9.0
    c.beginPath()
    c.moveTo(9.2, 12.15)
    c.lineTo(9.2 + Math.cos(ba) * 1.6, 12.15 + Math.sin(ba) * 3.1)
    c.stroke()
  }
  // Center spinner cone
  c.fillStyle = '#d6d8e8'
  c.beginPath()
  c.arc(9.5, 12.15, 0.9, 0, Math.PI * 2)
  c.fill()
  // Chrome intake lip ring catching warm sunset light
  c.strokeStyle = 'rgba(255, 232, 198, 0.92)'
  c.lineWidth = 1.15
  c.beginPath()
  c.ellipse(9.2, 12.15, 2.25, 3.9, 0, -Math.PI * 0.52, Math.PI * 0.52)
  c.stroke()

  // -------------------------------------------------------------------------
  // 8. Avionics lighting: landing light cone, red beacons, wingtip nav & strobe
  // -------------------------------------------------------------------------
  c.save()
  c.globalCompositeOperation = 'lighter'

  // Subtle volumetric landing light beam from wing root / nose gear bay
  const beamGrad = c.createLinearGradient(22, 5.5, 92, 22)
  beamGrad.addColorStop(0, 'rgba(255, 244, 212, 0.42)')
  beamGrad.addColorStop(0.35, 'rgba(255, 230, 176, 0.14)')
  beamGrad.addColorStop(1, 'rgba(255, 214, 150, 0)')
  c.fillStyle = beamGrad
  c.beginPath()
  c.moveTo(21.5, 4.8)
  c.lineTo(92, 14)
  c.lineTo(86, 29)
  c.lineTo(20.5, 6.2)
  c.closePath()
  c.fill()
  stampGlow(c, spWhite, 21.5, 5.5, 5.2, 0.72)

  // Near left-wingtip red navigation light + white double-flash strobe
  c.fillStyle = 'rgba(255, 62, 62, 0.96)'
  c.beginPath()
  c.arc(-33.8, 18.2, 1.5, 0, Math.PI * 2)
  c.fill()
  stampGlow(c, spCrimson, -33.8, 18.2, 7.5, 0.42)
  if (strobeFlash > 0.1) {
    stampGlow(c, spWhite, -35.8, 18.8, 16 * strobeFlash, 0.88 * strobeFlash)
    // Crisp 4-point star flare on strobe flash
    c.strokeStyle = `rgba(255, 252, 245, ${(0.82 * strobeFlash).toFixed(2)})`
    c.lineWidth = 0.9
    c.beginPath()
    c.moveTo(-35.8 - 10 * strobeFlash, 18.8)
    c.lineTo(-35.8 + 10 * strobeFlash, 18.8)
    c.moveTo(-35.8, 18.8 - 10 * strobeFlash)
    c.lineTo(-35.8, 18.8 + 10 * strobeFlash)
    c.stroke()
  }

  // Tail white navigation light
  stampGlow(c, spWhite, -76.5, -31.2, 4.5, 0.55)

  // Dorsal & ventral rotating red anti-collision beacons
  if (beaconGlow > 0.04) {
    stampGlow(c, spCrimson, 4.0, -7.6, 12 * beaconGlow, 0.82 * beaconGlow)
    stampGlow(c, spCrimson, -6.0, 7.4, 11 * beaconGlow, 0.72 * beaconGlow)
  }
  c.restore()

  // High-altitude atmospheric sunset rim bloom wrapping the distant fuselage
  c.save()
  c.globalCompositeOperation = 'lighter'
  const skyBloom = c.createRadialGradient(8, 2, 4, 0, 0, 64)
  skyBloom.addColorStop(0, 'rgba(255, 214, 168, 0.14)')
  skyBloom.addColorStop(0.55, 'rgba(240, 164, 146, 0.06)')
  skyBloom.addColorStop(1, 'rgba(240, 164, 146, 0)')
  c.fillStyle = skyBloom
  c.beginPath()
  c.ellipse(2, 0, 68, 24, 0, 0, Math.PI * 2)
  c.fill()
  c.restore()

  c.restore()
}

function smoothstepSimple(a: number, b: number, x: number): number {
  const v = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return v * v * (3 - 2 * v)
}

function drawJourneyAirlinerFlyby(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  sunX: number,
  vanishY: number,
  minDim: number,
  t: number,
  offsetX: number,
  px: number,
  py: number,
  warpCurve: number,
) {
  // High-altitude distant flyby — deepest atmospheric layer (farther than horizon ship & headland lighthouse)
  const u = (0.38 + t * (0.0082 + energy * 0.0022)) % 1.38 - 0.19
  const baseX = u * sceneW - offsetX + px * 0.07
  const baseY = h * (0.28 - u * 0.115) + Math.sin(t * 0.45) * 1.4 + py * 0.04
  const push = 1 + warpCurve * 0.2
  const ax = sunX + (baseX - sunX) * push
  const ay = vanishY + (baseY - vanishY) * push
  if (ax < -240 || ax > w + 240) return
  const scale = Math.max(0.28, minDim / 1280) * (0.94 + u * 0.10) * (1 + warpCurve * 0.2)
  const pitch = -0.135 + Math.sin(t * 0.38) * 0.008
  c.save()
  c.globalAlpha = 0.85
  drawDetailedAirliner(c, ax, ay, scale, pitch, t)
  c.restore()
}

/**
 * Detailed distant coastal headland lighthouse on a rocky outcrop with keeper's cottage,
 * rotating volumetric Fresnel beams, breaking surf foam, and shimmering water reflection.
 */
function drawDistantLighthouse(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
  sunSide: -1 | 1 = 1,
) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)

  const rot = t * 0.72
  const beamCos = Math.cos(rot)
  const beamSin = Math.sin(rot)
  const frontFlash = Math.pow(Math.max(0, beamSin), 6)
  const lanternY = -56.5

  // -------------------------------------------------------------------------
  // 1. Shimmering water reflection (rock, tower silhouette & warm beacon streak)
  // -------------------------------------------------------------------------
  c.save()
  c.globalAlpha = 0.28
  c.fillStyle = '#180c20'
  for (let i = 0; i < 6; i++) {
    const ry = 3.5 + i * 3.6
    const rw = (36 - i * 4.2) + Math.sin(t * 2.4 + i * 1.3) * 3.5
    c.fillRect(-rw * 0.5, ry, rw, 1.8)
  }
  c.globalCompositeOperation = 'lighter'
  const reflAlpha = 0.26 + frontFlash * 0.36
  for (let i = 0; i < 7; i++) {
    const ry = 4.5 + i * 4.8
    const rw = (4.5 + i * 1.3) + Math.sin(t * 3.8 + i * 1.9) * 2.4
    c.fillStyle = `rgba(255, 220, 146, ${(reflAlpha * (1 - i * 0.12)).toFixed(3)})`
    c.fillRect(-rw * 0.5, ry, rw, 1.6)
  }
  c.restore()

  // -------------------------------------------------------------------------
  // 2. Dual-layer rotating volumetric lighthouse beams (inner sharp beam + outer atmospheric haze)
  // -------------------------------------------------------------------------
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (const dir of [1, -1] as const) {
    const reach = beamCos * dir
    const absReach = Math.abs(reach)
    if (absReach < 0.08) continue
    const side = reach >= 0 ? 1 : -1
    const len = (108 + absReach * 165) * side
    const spread = 14 + absReach * 22
    const tiltY = -6 + Math.sin(rot * 0.5) * 4
    const intensity = (0.14 + absReach * 0.25) * (dir === 1 ? 1 : 0.72)

    // Wide atmospheric scattering cone
    const outerGrad = c.createLinearGradient(0, lanternY, len, lanternY + tiltY)
    outerGrad.addColorStop(0, `rgba(255, 228, 162, ${(intensity * 0.62).toFixed(3)})`)
    outerGrad.addColorStop(0.45, `rgba(255, 198, 128, ${(intensity * 0.24).toFixed(3)})`)
    outerGrad.addColorStop(1, 'rgba(255, 180, 110, 0)')
    c.fillStyle = outerGrad
    c.beginPath()
    c.moveTo(0, lanternY - 2.6)
    c.lineTo(len, lanternY + tiltY - spread * 1.45)
    c.lineTo(len, lanternY + tiltY + spread * 1.45)
    c.lineTo(0, lanternY + 2.6)
    c.closePath()
    c.fill()

    // Focused Fresnel core beam
    const coreGrad = c.createLinearGradient(0, lanternY, len * 0.88, lanternY + tiltY)
    coreGrad.addColorStop(0, `rgba(255, 250, 222, ${(intensity * 1.45).toFixed(3)})`)
    coreGrad.addColorStop(0.32, `rgba(255, 226, 158, ${(intensity * 0.72).toFixed(3)})`)
    coreGrad.addColorStop(1, 'rgba(255, 194, 120, 0)')
    c.fillStyle = coreGrad
    c.beginPath()
    c.moveTo(0, lanternY - 1.2)
    c.lineTo(len * 0.88, lanternY + tiltY - spread * 0.52)
    c.lineTo(len * 0.88, lanternY + tiltY + spread * 0.52)
    c.lineTo(0, lanternY + 1.2)
    c.closePath()
    c.fill()
  }
  c.restore()

  // -------------------------------------------------------------------------
  // 3. Multi-layered rocky headland (rear reef + main cliff + foreground sea rocks + jetty)
  // -------------------------------------------------------------------------
  // Rear secondary rock spur (softer atmospheric violet-brown)
  c.fillStyle = '#382238'
  c.beginPath()
  c.moveTo(-46, 2.2)
  c.lineTo(-34, -5.8)
  c.lineTo(-22, -7.8)
  c.lineTo(-10, -4.0)
  c.lineTo(-10, 2.2)
  c.closePath()
  c.fill()

  // Main rocky headland cliff
  const rockGrad = c.createLinearGradient(-32, -10, 34, 4)
  if (sunSide > 0) {
    rockGrad.addColorStop(0, '#180e22')
    rockGrad.addColorStop(0.55, '#341d32')
    rockGrad.addColorStop(0.86, '#6e3b42')
    rockGrad.addColorStop(1, '#a45d50')
  } else {
    rockGrad.addColorStop(0, '#a45d50')
    rockGrad.addColorStop(0.14, '#6e3b42')
    rockGrad.addColorStop(0.45, '#341d32')
    rockGrad.addColorStop(1, '#180e22')
  }
  c.fillStyle = rockGrad
  c.beginPath()
  c.moveTo(-40, 2.8)
  c.lineTo(-30, -5.4)
  c.lineTo(-19, -10.8)
  c.lineTo(-8, -13.0)
  c.lineTo(12, -12.4)
  c.lineTo(24, -8.2)
  c.lineTo(35, -3.0)
  c.lineTo(42, 2.8)
  c.closePath()
  c.fill()

  // Cliff facet shadows & sunlit rock strata ridges
  c.fillStyle = 'rgba(18, 9, 26, 0.44)'
  c.beginPath()
  c.moveTo(-30, -5.4)
  c.lineTo(-19, -10.8)
  c.lineTo(-14, -3.2)
  c.lineTo(-25, 2.6)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(255, 206, 142, 0.48)'
  c.lineWidth = 0.9
  c.beginPath()
  c.moveTo(sunSide > 0 ? 5 : -29, sunSide > 0 ? -12.5 : -5.4)
  c.lineTo(sunSide > 0 ? 24 : -18, sunSide > 0 ? -8.2 : -10.8)
  c.lineTo(sunSide > 0 ? 35 : -7, sunSide > 0 ? -3.0 : -12.8)
  c.stroke()

  // Foreground dark rock boulder & wooden jetty pilings on the right flank
  c.fillStyle = '#1b0f22'
  c.beginPath()
  c.moveTo(-26, 3.0)
  c.lineTo(-18, -3.4)
  c.lineTo(-8, -2.6)
  c.lineTo(-2, 3.0)
  c.closePath()
  c.fill()
  c.strokeStyle = '#2c1828'
  c.lineWidth = 1.0
  c.beginPath()
  c.moveTo(26, -3.6)
  c.lineTo(41, -1.6)
  for (const px of [29, 34, 39]) {
    c.moveTo(px, -3.2)
    c.lineTo(px, 2.5)
  }
  c.stroke()

  // Multi-tier breaking surf foam lapping at the headland waterline
  const surfPulse = 0.5 + 0.5 * Math.sin(t * 2.1)
  c.strokeStyle = `rgba(255, 232, 198, ${(0.36 + surfPulse * 0.22).toFixed(2)})`
  c.lineWidth = 1.25
  c.beginPath()
  c.moveTo(-42 - surfPulse * 2.2, 2.6)
  c.quadraticCurveTo(-18, 1.0 + surfPulse * 0.9, 6, 2.4)
  c.quadraticCurveTo(24, 3.2 - surfPulse * 0.6, 43 + surfPulse * 2.2, 2.3)
  c.stroke()
  c.strokeStyle = `rgba(255, 212, 168, ${(0.20 + (1 - surfPulse) * 0.14).toFixed(2)})`
  c.lineWidth = 0.85
  c.beginPath()
  c.moveTo(-34, 4.4)
  c.quadraticCurveTo(-6, 3.5 + surfPulse * 0.6, 26, 4.5)
  c.stroke()

  // -------------------------------------------------------------------------
  // 4. Keeper's cottage with chimney smoke, warm mullioned windows & stone plinth
  // -------------------------------------------------------------------------
  // Faint chimney smoke drifting in evening breeze
  for (let i = 0; i < 4; i++) {
    const f = i / 3
    c.fillStyle = `rgba(236, 196, 184, ${((1 - f) * 0.16).toFixed(3)})`
    c.beginPath()
    c.ellipse(19.5 + f * 10, -25.5 - f * 7 + Math.sin(t * 1.6 + i) * 1.1, 1.3 + f * 2.2, 0.9 + f * 1.3, 0, 0, Math.PI * 2)
    c.fill()
  }
  // Cottage chimney
  c.fillStyle = '#2d192d'
  c.fillRect(17.6, -24.5, 2.2, 5.2)
  // Cottage walls (shaded left + warm sunlit right)
  const cotGrad = c.createLinearGradient(6.5, -19, 21.5, -12)
  cotGrad.addColorStop(0, '#3a2238')
  cotGrad.addColorStop(0.65, '#5a3648')
  cotGrad.addColorStop(1, '#9c5e56')
  c.fillStyle = cotGrad
  c.fillRect(6.8, -19.8, 14.5, 8.6)
  // Pitched roof with eaves overhang
  c.fillStyle = '#221226'
  c.beginPath()
  c.moveTo(5.2, -19.4)
  c.lineTo(14.0, -24.8)
  c.lineTo(22.8, -19.4)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(255, 212, 152, 0.55)'
  c.lineWidth = 0.75
  c.beginPath()
  c.moveTo(14.0, -24.8)
  c.lineTo(22.8, -19.4)
  c.stroke()
  // Glowing cottage windows with dark crossbars
  c.fillStyle = 'rgba(255, 218, 138, 0.94)'
  c.fillRect(9.4, -16.8, 2.7, 3.0)
  c.fillRect(15.2, -16.8, 2.7, 3.0)
  c.strokeStyle = 'rgba(42, 22, 34, 0.65)'
  c.lineWidth = 0.45
  c.beginPath()
  c.moveTo(10.75, -16.8)
  c.lineTo(10.75, -13.8)
  c.moveTo(16.55, -16.8)
  c.lineTo(16.55, -13.8)
  c.stroke()

  // Heavy masonry stone plinth at tower base + arched entry doorway
  c.fillStyle = '#3c253a'
  c.fillRect(-9.2, -14.2, 18.4, 3.4)
  c.strokeStyle = 'rgba(255, 206, 148, 0.35)'
  c.lineWidth = 0.6
  c.beginPath()
  c.moveTo(-9.2, -14.2)
  c.lineTo(9.2, -14.2)
  c.stroke()

  // -------------------------------------------------------------------------
  // 5. Tapered red-and-white striped masonry lighthouse tower
  // -------------------------------------------------------------------------
  const towerPath = () => {
    c.beginPath()
    c.moveTo(-7.8, -12.4)
    c.lineTo(-4.5, -50.8)
    c.lineTo(4.5, -50.8)
    c.lineTo(7.8, -12.4)
    c.closePath()
  }

  // Base white masonry with cylindrical sunset lighting
  const whiteGrad = c.createLinearGradient(-7.8, 0, 7.8, 0)
  if (sunSide > 0) {
    whiteGrad.addColorStop(0, '#503b54')
    whiteGrad.addColorStop(0.42, '#b69aa8')
    whiteGrad.addColorStop(0.80, '#f5d9c6')
    whiteGrad.addColorStop(1, '#ffe7bc')
  } else {
    whiteGrad.addColorStop(0, '#ffe7bc')
    whiteGrad.addColorStop(0.20, '#f5d9c6')
    whiteGrad.addColorStop(0.58, '#b69aa8')
    whiteGrad.addColorStop(1, '#503b54')
  }
  towerPath()
  c.fillStyle = whiteGrad
  c.fill()

  // Iconic crimson horizontal bands + subtle masonry course seams
  c.save()
  towerPath()
  c.clip()
  const redGrad = c.createLinearGradient(-7.8, 0, 7.8, 0)
  if (sunSide > 0) {
    redGrad.addColorStop(0, '#401424')
    redGrad.addColorStop(0.48, '#8d2432')
    redGrad.addColorStop(0.85, '#dc493a')
    redGrad.addColorStop(1, '#ff9868')
  } else {
    redGrad.addColorStop(0, '#ff9868')
    redGrad.addColorStop(0.15, '#dc493a')
    redGrad.addColorStop(0.52, '#8d2432')
    redGrad.addColorStop(1, '#401424')
  }
  c.fillStyle = redGrad
  c.fillRect(-9, -46.2, 18, 9.6)
  c.fillRect(-9, -27.8, 18, 9.8)

  // Subtle horizontal stone course lines & sunlit rim highlight
  c.strokeStyle = 'rgba(28, 14, 34, 0.16)'
  c.lineWidth = 0.5
  for (const sy of [-46.2, -36.6, -27.8, -18.0]) {
    c.beginPath()
    c.moveTo(-9, sy)
    c.lineTo(9, sy)
    c.stroke()
  }
  c.restore()

  // Arched wooden entry door at base + glowing vertical tower slit windows
  c.fillStyle = '#241222'
  c.beginPath()
  c.arc(0, -14.8, 1.8, Math.PI, Math.PI * 2)
  c.lineTo(1.8, -12.4)
  c.lineTo(-1.8, -12.4)
  c.closePath()
  c.fill()
  c.fillStyle = 'rgba(255, 218, 142, 0.88)'
  c.fillRect(-0.85, -42.4, 1.7, 2.6)
  c.fillRect(-0.85, -32.4, 1.7, 2.6)
  c.fillRect(-0.85, -22.6, 1.7, 2.6)

  // -------------------------------------------------------------------------
  // 6. Corbelled gallery deck, iron railing, glass lantern room & copper cupola dome
  // -------------------------------------------------------------------------
  // Decorative angled corbel brackets under the gallery deck
  c.fillStyle = '#28162c'
  c.beginPath()
  c.moveTo(-6.8, -50.6)
  c.lineTo(-4.5, -48.2)
  c.lineTo(4.5, -48.2)
  c.lineTo(6.8, -50.6)
  c.closePath()
  c.fill()
  // Gallery platform
  c.fillStyle = '#221226'
  c.fillRect(-7.2, -52.4, 14.4, 2.0)
  c.strokeStyle = 'rgba(255, 212, 152, 0.62)'
  c.lineWidth = 0.65
  c.beginPath()
  c.moveTo(-7.2, -52.4)
  c.lineTo(7.2, -52.4)
  c.stroke()

  // Railing posts & top bar
  c.strokeStyle = 'rgba(42, 24, 46, 0.85)'
  c.lineWidth = 0.6
  c.beginPath()
  c.moveTo(-6.4, -54.5)
  c.lineTo(6.4, -54.5)
  for (const rx of [-6.2, -3.1, 0, 3.1, 6.2]) {
    c.moveTo(rx, -52.2)
    c.lineTo(rx, -54.5)
  }
  c.stroke()

  // Glass lantern room housing
  c.fillStyle = 'rgba(255, 238, 190, 0.72)'
  c.fillRect(-3.6, -60.2, 7.2, 8.0)
  // Dark iron glazing mullions
  c.strokeStyle = '#2a182e'
  c.lineWidth = 0.65
  c.strokeRect(-3.6, -60.2, 7.2, 8.0)
  c.beginPath()
  c.moveTo(-1.2, -60.2)
  c.lineTo(-1.2, -52.2)
  c.moveTo(1.2, -60.2)
  c.lineTo(1.2, -52.2)
  c.stroke()

  // Domed cupola roof + finial spire
  c.fillStyle = '#2a172c'
  c.beginPath()
  c.arc(0, -60.0, 4.4, Math.PI, Math.PI * 2)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(255, 214, 150, 0.65)'
  c.lineWidth = 0.75
  c.beginPath()
  c.arc(0, -60.0, 4.3, sunSide > 0 ? -Math.PI * 0.45 : Math.PI, sunSide > 0 ? 0 : -Math.PI * 0.55)
  c.stroke()
  c.strokeStyle = '#2a172c'
  c.lineWidth = 0.8
  c.beginPath()
  c.moveTo(0, -64.2)
  c.lineTo(0, -68.4)
  c.stroke()

  // -------------------------------------------------------------------------
  // 7. Incandescent Fresnel lens core & star flare when sweeping viewer
  // -------------------------------------------------------------------------
  c.save()
  c.globalCompositeOperation = 'lighter'
  const coreGlow = 0.62 + frontFlash * 0.38
  stampGlow(c, spAmber, 0, lanternY, 16 + frontFlash * 18, coreGlow)
  stampGlow(c, spWhite, 0, lanternY, 6 + frontFlash * 8, 0.78 + frontFlash * 0.22)
  c.fillStyle = '#fff9e6'
  c.beginPath()
  c.arc(0, lanternY, 2.0 + frontFlash * 0.8, 0, Math.PI * 2)
  c.fill()
  if (frontFlash > 0.15) {
    c.strokeStyle = `rgba(255, 248, 224, ${(0.85 * frontFlash).toFixed(2)})`
    c.lineWidth = 0.9
    const fl = 14 * frontFlash
    c.beginPath()
    c.moveTo(-fl, lanternY)
    c.lineTo(fl, lanternY)
    c.moveTo(0, lanternY - fl * 0.7)
    c.lineTo(0, lanternY + fl * 0.7)
    c.stroke()
  }
  c.restore()

  c.restore()
}

/**
 * Fine-detailed distant ocean liner cruising along the far sunset horizon (farther than the lighthouse).
 * Local space: origin at mid-waterline, bow faces -X (cruising left toward the golden sunset).
 */
function drawDistantOceanLiner(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
) {
  const s = Math.max(0.12, Math.abs(scale))
  const bob = Math.sin(t * 1.15 + 0.8) * 0.45 * s

  c.save()
  c.translate(x, y + bob)
  c.scale(s, s)

  // -------------------------------------------------------------------------
  // 1. Far-horizon shimmering wake & subtle hull/light water reflection
  // -------------------------------------------------------------------------
  c.save()
  // Soft dark hull silhouette reflection on sea
  c.globalAlpha = 0.24
  c.fillStyle = '#1b0f22'
  for (let i = 0; i < 4; i++) {
    const ry = 1.6 + i * 2.1
    const rw = (88 - i * 11) + Math.sin(t * 2.2 + i * 1.5) * 3.0
    c.fillRect(-rw * 0.5, ry, rw, 1.1)
  }

  // Long sunlit stern wake trailing behind the ship (+X)
  c.globalCompositeOperation = 'lighter'
  const wakeGrad = c.createLinearGradient(36, 0.8, 128, 1.8)
  wakeGrad.addColorStop(0, 'rgba(255, 226, 178, 0.42)')
  wakeGrad.addColorStop(0.45, 'rgba(255, 198, 138, 0.18)')
  wakeGrad.addColorStop(1, 'rgba(255, 180, 120, 0)')
  c.strokeStyle = wakeGrad
  c.lineWidth = 1.35
  c.beginPath()
  c.moveTo(41, 0.7)
  c.quadraticCurveTo(78, 1.4 + Math.sin(t * 1.8) * 0.5, 128, 2.0)
  c.stroke()
  c.lineWidth = 0.8
  c.beginPath()
  c.moveTo(43, 2.0)
  c.quadraticCurveTo(74, 3.0, 110, 3.6)
  c.stroke()

  // Warm amber cabin light reflections glimmering on ripples below
  for (let i = 0; i < 9; i++) {
    const rx = -30 + i * 7.8 + Math.sin(t * 3.1 + i * 1.7) * 1.2
    c.fillStyle = `rgba(255, 214, 144, ${(0.18 + 0.08 * Math.sin(t * 2.7 + i)).toFixed(3)})`
    c.fillRect(rx, 2.4 + (i % 2) * 1.4, 3.2, 0.85)
  }
  c.restore()

  // -------------------------------------------------------------------------
  // 2. Faint sunset-lit funnel smoke plume drifting aft (+X)
  // -------------------------------------------------------------------------
  c.save()
  for (let i = 0; i < 7; i++) {
    const f = i / 6
    const sx = 12 + f * 48
    const sy = -22.5 - f * 5.2 + Math.sin(t * 1.4 + f * 5.5) * (0.9 + f * 1.8)
    const sr = 1.6 + f * 4.8
    c.fillStyle = `rgba(232, 188, 178, ${((1 - f) * 0.14).toFixed(3)})`
    c.beginPath()
    c.ellipse(sx, sy, sr * 1.6, sr * 0.75, -0.06, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()

  // -------------------------------------------------------------------------
  // 3. Masts, radar crossbars, satcom domes & swept twin-tone funnel
  // -------------------------------------------------------------------------
  // Foremast & bow jackstaff
  c.strokeStyle = 'rgba(218, 200, 206, 0.72)'
  c.lineWidth = 0.65
  c.beginPath()
  c.moveTo(-43.5, -6.2)
  c.lineTo(-44.8, -11.8)
  // Main radar mast above bridge
  c.moveTo(-16.5, -15.8)
  c.lineTo(-14.2, -25.2)
  c.moveTo(-17.8, -22.2)
  c.lineTo(-12.2, -22.2)
  c.moveTo(-16.8, -24.0)
  c.lineTo(-13.2, -24.0)
  // Aft communications mast
  c.moveTo(24.5, -14.2)
  c.lineTo(25.8, -20.5)
  c.stroke()

  // Twin white maritime Satcom radomes + midship glass sky-dome atrium
  c.fillStyle = '#ead9d8'
  c.beginPath()
  c.arc(-6.5, -16.6, 1.55, 0, Math.PI * 2)
  c.arc(-1.8, -16.5, 1.35, 0, Math.PI * 2)
  c.fill()
  const domeGrad = c.createLinearGradient(-11, -17.8, -1, -15.2)
  domeGrad.addColorStop(0, 'rgba(255, 224, 170, 0.85)')
  domeGrad.addColorStop(0.55, 'rgba(130, 168, 210, 0.65)')
  domeGrad.addColorStop(1, 'rgba(42, 48, 82, 0.75)')
  c.fillStyle = domeGrad
  c.beginPath()
  c.ellipse(-10.5, -15.2, 5.0, 2.2, 0, Math.PI, Math.PI * 2)
  c.fill()

  // Secondary aft funnel (adds classic ocean-liner silhouette depth)
  c.fillStyle = '#22335c'
  c.beginPath()
  c.moveTo(16.2, -14.2)
  c.lineTo(18.6, -19.8)
  c.lineTo(22.8, -19.4)
  c.lineTo(23.2, -14.2)
  c.closePath()
  c.fill()
  c.fillStyle = '#e89658'
  c.fillRect(17.6, -17.4, 5.2, 1.1)

  // Swept main funnel (classic navy-blue & sunset-gold livery stripe + black soot cap)
  const funnelGrad = c.createLinearGradient(2, -16, 14, -22)
  funnelGrad.addColorStop(0, '#ffd49c')
  funnelGrad.addColorStop(0.28, '#28406e')
  funnelGrad.addColorStop(1, '#1a2342')
  c.fillStyle = funnelGrad
  c.beginPath()
  c.moveTo(3.5, -14.6)
  c.lineTo(7.4, -23.0)
  c.lineTo(13.8, -22.4)
  c.lineTo(14.5, -14.6)
  c.closePath()
  c.fill()
  // Golden funnel band & dark top exhaust cap
  c.fillStyle = '#f4a261'
  c.beginPath()
  c.moveTo(5.6, -19.2)
  c.lineTo(14.1, -18.8)
  c.lineTo(14.3, -17.3)
  c.lineTo(4.9, -17.7)
  c.closePath()
  c.fill()
  c.fillStyle = '#181426'
  c.beginPath()
  c.moveTo(7.0, -22.0)
  c.lineTo(7.4, -23.2)
  c.lineTo(13.8, -22.6)
  c.lineTo(13.9, -21.4)
  c.closePath()
  c.fill()

  // -------------------------------------------------------------------------
  // 4. Multi-tiered white superstructure decks, bridge wings & warm cabin decks
  // -------------------------------------------------------------------------
  const superGrad = c.createLinearGradient(-34, -15, 38, -6)
  superGrad.addColorStop(0, '#ffe3be') // sunlit warm bow face
  superGrad.addColorStop(0.22, '#f2dde0')
  superGrad.addColorStop(0.68, '#b69fb2')
  superGrad.addColorStop(1, '#6c5a74') // shaded aft twilight side

  // Tier 1 (Main promenade deck)
  c.fillStyle = superGrad
  c.beginPath()
  c.moveTo(-34.5, -6.2)
  c.lineTo(-30.5, -9.6)
  c.lineTo(35.5, -9.6)
  c.lineTo(38.0, -6.2)
  c.closePath()
  c.fill()

  // Tier 2 (Balcony cabin deck)
  c.beginPath()
  c.moveTo(-28.5, -9.6)
  c.lineTo(-24.8, -12.6)
  c.lineTo(32.5, -12.6)
  c.lineTo(34.5, -9.6)
  c.closePath()
  c.fill()

  // Tier 3 (Upper lido & bridge deck)
  c.beginPath()
  c.moveTo(-24.0, -12.6)
  c.lineTo(-20.8, -15.4)
  c.lineTo(27.5, -15.4)
  c.lineTo(29.8, -12.6)
  c.closePath()
  c.fill()

  // Navigation bridge forward wrap-around dark glass windows
  c.fillStyle = '#1b223c'
  c.beginPath()
  c.moveTo(-23.2, -13.1)
  c.lineTo(-21.4, -14.7)
  c.lineTo(-15.5, -14.7)
  c.lineTo(-15.5, -13.1)
  c.closePath()
  c.fill()
  c.fillStyle = 'rgba(255, 214, 150, 0.45)'
  c.fillRect(-22.4, -14.4, 2.2, 1.0)

  // Recessed deck shadow lines & rows of warm glowing balcony/cabin lights
  for (const [dy, x0, x1, step] of [
    [-7.8, -29, 34, 3.0],
    [-10.9, -23, 30, 3.2],
    [-13.8, -14, 25, 3.4],
  ] as const) {
    c.fillStyle = 'rgba(28, 22, 42, 0.55)'
    c.fillRect(x0, dy - 0.55, x1 - x0, 1.15)
    for (let wx = x0 + 1; wx < x1 - 1; wx += step) {
      if (Math.sin(wx * 1.9 + dy * 3.1) > -0.45) {
        c.fillStyle = 'rgba(255, 220, 146, 0.92)'
        c.fillRect(wx, dy - 0.4, 1.45, 0.85)
      }
    }
  }

  // Row of tiny orange-white lifeboats tucked along the promenade deck
  c.fillStyle = '#e88b5a'
  for (let i = 0; i < 6; i++) {
    c.beginPath()
    c.roundRect(-16 + i * 7.2, -7.2, 4.4, 1.35, 0.5)
    c.fill()
  }

  // -------------------------------------------------------------------------
  // 5. Sleek deep-navy steel hull, crimson boot-topping & bow wave
  // -------------------------------------------------------------------------
  const hullGrad = c.createLinearGradient(-48, -6, 46, 0)
  hullGrad.addColorStop(0, '#c87c68') // sunlit bow rim
  hullGrad.addColorStop(0.14, '#2a3558')
  hullGrad.addColorStop(0.65, '#1a203b')
  hullGrad.addColorStop(1, '#121226')
  c.fillStyle = hullGrad
  c.beginPath()
  c.moveTo(-48.5, -6.8) // flared clipper bow
  c.quadraticCurveTo(-45.5, -2.5, -43.2, 0.4) // bow waterline
  c.lineTo(41.5, 0.4) // stern waterline
  c.quadraticCurveTo(44.2, -2.4, 43.4, -6.2) // raked cruiser stern
  c.lineTo(35.0, -6.2)
  c.lineTo(-34.5, -6.2)
  c.quadraticCurveTo(-41.5, -6.2, -48.5, -6.8)
  c.closePath()
  c.fill()

  // Dark crimson antifouling boot-topping stripe at the waterline
  c.fillStyle = '#6c222e'
  c.fillRect(-43.0, -1.0, 84.4, 1.4)

  // Golden sunset glint along the upper sheerline & flared bow edge
  c.strokeStyle = 'rgba(255, 220, 158, 0.72)'
  c.lineWidth = 0.75
  c.beginPath()
  c.moveTo(-48.2, -6.6)
  c.quadraticCurveTo(-41.5, -6.1, -34.5, -6.1)
  c.lineTo(14, -6.1)
  c.stroke()
  c.beginPath()
  c.moveTo(-48.4, -6.6)
  c.quadraticCurveTo(-45.5, -2.5, -43.2, 0.2)
  c.stroke()

  // Crisp white bow wave spray where the bow slices the horizon swell
  c.save()
  c.globalCompositeOperation = 'lighter'
  const bowPulse = 0.75 + 0.25 * Math.sin(t * 2.9)
  c.strokeStyle = `rgba(255, 238, 206, ${(0.58 * bowPulse).toFixed(2)})`
  c.lineWidth = 1.05
  c.beginPath()
  c.moveTo(-44.8, 0.4)
  c.quadraticCurveTo(-42.5, -1.1 * bowPulse, -36.5, 0.6)
  c.stroke()

  // Subtle navigation lights: masthead white, bow green/red star glint, stern white
  stampGlow(c, spWhite, -14.2, -25.2, 3.6, 0.78)
  stampGlow(c, spAmber, -44.8, -11.8, 2.8, 0.62)
  c.fillStyle = 'rgba(255, 76, 76, 0.92)'
  c.beginPath()
  c.arc(-22.5, -13.6, 0.7, 0, Math.PI * 2)
  c.fill()
  c.restore()

  // Soft twilight atmospheric haze wrapping the distant horizon ship
  c.save()
  c.globalCompositeOperation = 'lighter'
  const shipHaze = c.createRadialGradient(-18, -6, 4, 0, -6, 56)
  shipHaze.addColorStop(0, 'rgba(255, 206, 146, 0.14)')
  shipHaze.addColorStop(0.6, 'rgba(235, 174, 148, 0.05)')
  shipHaze.addColorStop(1, 'rgba(235, 174, 148, 0)')
  c.fillStyle = shipHaze
  c.beginPath()
  c.ellipse(-4, -6, 58, 18, 0, 0, Math.PI * 2)
  c.fill()
  c.restore()

  c.restore()
}

function renderJourneyLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  const horizonY = h * 0.71
  const sunX = sceneW * 0.52 - offsetX
  const vanishY = horizonY * 0.9
  const minDim = Math.min(sceneW, h)
  const px = smoothPx * 16
  const py = smoothPy * 12
  const warpCurve = warpProgress * warpProgress

  c.save()
  c.globalCompositeOperation = 'lighter'

  // Soft warm god-rays radiating gently from the low sunset behind the clouds
  c.fillStyle = '#ffd08a'
  for (let r = -2; r <= 2; r++) {
    const rayAng = -Math.PI * 0.5 + r * 0.26 + Math.sin(t * 0.25 + r) * 0.04
    const rayLen = h * 0.86
    const rxEnd = sunX + Math.cos(rayAng) * rayLen
    const ryEnd = vanishY + Math.sin(rayAng) * rayLen
    c.globalAlpha = (0.022 + energy * 0.018) * (0.75 + 0.25 * Math.sin(t * 0.55 + r))
    c.beginPath()
    c.moveTo(sunX - 10, vanishY)
    c.lineTo(sunX + 10, vanishY)
    c.lineTo(rxEnd + 46, ryEnd)
    c.lineTo(rxEnd - 46, ryEnd)
    c.closePath()
    c.fill()
  }

  for (let i = 0; i < Math.min(28, stars.length); i++) {
    const s = stars[i]!
    if (s.y > 0.34) continue
    const tw = 0.3 + 0.7 * Math.sin(t * s.speed + s.phase)
    const sx = s.x * sceneW - offsetX
    const sy = s.y * h
    c.globalAlpha = s.alpha * tw * (0.65 + warpProgress * 0.35)
    if (warpProgress > 0.04) {
      // Stretch stars radially outward from vanishing point for forward motion feel
      const dx = sx - sunX
      const dy = sy - vanishY
      const len = Math.hypot(dx, dy) || 1
      const streak = (14 + s.size * 18) * warpCurve
      c.strokeStyle = '#fff0d4'
      c.lineWidth = Math.max(0.8, s.size * 0.75)
      c.beginPath()
      c.moveTo(sx, sy)
      c.lineTo(sx + (dx / len) * streak, sy + (dy / len) * streak)
      c.stroke()
    } else {
      c.fillStyle = '#fff0d4'
      c.beginPath()
      c.arc(sx, sy, s.size * 0.68, 0, Math.PI * 2)
      c.fill()
    }
  }

  // Ocean sun reflection waves — rush rapidly toward viewer during warp
  const waveRows = 18
  for (let i = 0; i < waveRows; i++) {
    const frac = (i / waveRows + journeyRush) % 1
    const y = horizonY + 3 + frac * frac * (h - horizonY - 4)
    const spread = (0.04 + frac * (0.16 + warpCurve * 0.14)) * sceneW
    const sway = Math.sin(t * (1.45 + warpCurve * 4) + i * 1.9) * (6 + frac * 16)
    const barW = (0.05 + frac * (0.14 + warpCurve * 0.08)) * sceneW * (0.7 + 0.3 * Math.sin(t * 2.1 + i))
    c.globalAlpha = (1 - frac * 0.55) * (0.32 + energy * 0.22 + warpProgress * 0.22)
    c.fillStyle = frac < 0.32 ? '#fff6d6' : '#ffb969'
    c.fillRect(sunX - barW * 0.5 + sway, y, barW, 1.3 + frac * (1.6 + warpProgress * 1.2))
    c.globalAlpha = (1 - frac * 0.65) * (0.16 + warpProgress * 0.14)
    c.fillRect(sunX - spread - barW * 0.4 - sway * 0.6, y + 1, barW * 0.5, 1.1)
    c.fillRect(sunX + spread - barW * 0.1 + sway * 0.5, y + 1, barW * 0.5, 1.1)
  }

  // Forward-rush aerodynamic speed lines radiating from the sunset horizon
  if (warpProgress > 0.02) {
    const streakCount = 22
    const maxR = Math.hypot(w, h) * 0.78
    for (let i = 0; i < streakCount; i++) {
      const a = (i / streakCount) * Math.PI * 2 + 0.17
      const phase = (journeyRush * 1.7 + i * 0.29) % 1
      const r0 = minDim * (0.08 + phase * 0.55)
      const r1 = Math.min(maxR, r0 + minDim * (0.14 + warpCurve * 0.34))
      c.strokeStyle = i % 3 === 0 ? '#fff3cf' : '#ffbe73'
      c.lineWidth = 1.1 + (1 - phase) * 1.3 * warpProgress
      c.globalAlpha = warpProgress * Math.sin(phase * Math.PI) * 0.48
      c.beginPath()
      c.moveTo(sunX + Math.cos(a) * r0, vanishY + Math.sin(a) * r0)
      c.lineTo(sunX + Math.cos(a) * r1, vanishY + Math.sin(a) * r1)
      c.stroke()
    }
  }
  c.restore()

  stepAndDrawWaterPhysics(c, w, h, horizonY, t, 'journey')

  // Farther-horizon ocean liner cruising slowly across the distant sea (beyond the lighthouse)
  const shipProgress = 0.72 - ((t * 0.0024) % 0.34)
  const baseShipX = shipProgress * sceneW - offsetX + px * 0.12
  const baseShipY = horizonY + (h - horizonY) * 0.01 + py * 0.07
  const shipPush = 1 + warpCurve * 0.34
  const shipX = sunX + (baseShipX - sunX) * shipPush
  const shipY = vanishY + (baseShipY - vanishY) * shipPush
  const shipScale = Math.max(0.44, minDim / 780) * (1 + warpCurve * 0.32)
  if (shipX > -180 && shipX < w + 180) {
    c.save()
    c.globalAlpha = 0.88
    drawDistantOceanLiner(c, shipX, shipY, shipScale, t)
    c.restore()
  }

  // Mid-foreground coastal headland lighthouse standing closer than the horizon ship
  const baseLhX = sceneW * 0.29 - offsetX + px * 0.32
  const baseLhY = horizonY + (h - horizonY) * 0.14 + py * 0.20
  const lhPush = 1 + warpCurve * 0.56
  const lhX = sunX + (baseLhX - sunX) * lhPush
  const lhY = vanishY + (baseLhY - vanishY) * lhPush
  const lhScale = Math.max(0.64, minDim / 520) * (1 + warpCurve * 0.48)
  if (lhX > -160 && lhX < w + 160) {
    drawDistantLighthouse(c, lhX, lhY, lhScale, t, lhX < sunX ? 1 : -1)
  }

  drawJourneyAirlinerFlyby(c, w, h, sunX, vanishY, minDim, t, offsetX, px, py, warpCurve)

  // Floating golden dusk motes catching the warm sea breeze
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < Math.min(16, particles.length); i++) {
    const p = particles[i]!
    const mx = (((p.x + t * 0.018 + Math.sin(t * 0.5 + p.phase) * 0.02) % 1) + 1) % 1 * sceneW - offsetX + px * 0.35
    const my = (((p.y - t * 0.012) % 1) + 1) % 1 * horizonY + py * 0.2
    const fl = 0.35 + 0.65 * Math.sin(t * 2.0 + p.phase)
    stampGlow(c, spGold, mx, my, p.size * 2.1, p.alpha * fl * 0.45)
  }
  c.restore()

  c.save()
  c.strokeStyle = 'rgba(42, 20, 36, 0.72)'
  c.lineWidth = 1.4
  for (let i = 0; i < 6; i++) {
    const far = i >= 4
    const u = (t * (far ? 0.014 : 0.024 + i * 0.004) + journeyRush * 0.35 + i * 0.19) % 1.2 - 0.1
    const bx = u * sceneW - offsetX
    const by = h * ((far ? 0.44 : 0.34) + (i % 4) * 0.038) + Math.sin(t * 1.8 + i) * (far ? 3 : 5)
    const span = far ? 4 : 6
    const flap = Math.sin(t * (5.2 + warpCurve * 8) + i * 1.7) * (far ? 2.2 : 3.5)
    c.beginPath()
    c.moveTo(bx - span, by + flap)
    c.quadraticCurveTo(bx - span * 0.5, by - 3, bx, by)
    c.quadraticCurveTo(bx + span * 0.5, by - 3, bx + span, by + flap)
    c.stroke()
  }
  c.restore()
}

function drawTimeGear(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  teeth: number,
  angle: number,
  spokes: number,
  alpha: number,
  lineWidth: number,
) {
  if (r < 4 || alpha <= 0.01) return
  const toothH = Math.max(2.6, r * 0.125)
  const outerR = r + toothH * 0.55
  const rootR = r - toothH * 0.45
  const rimInnerR = rootR * 0.78
  const midRingR = rootR * 0.88
  const hubR = rootR * 0.25
  const step = (Math.PI * 2) / teeth

  c.save()
  c.translate(cx, cy)
  c.rotate(angle)
  c.globalAlpha = alpha

  // Brushed antique brass metallic gradient
  const brassGrad = c.createLinearGradient(-outerR, -outerR, outerR, outerR)
  brassGrad.addColorStop(0, '#fff2c6')
  brassGrad.addColorStop(0.35, '#f0be6a')
  brassGrad.addColorStop(0.7, '#c68a3e')
  brassGrad.addColorStop(1, '#ffe4a2')
  c.strokeStyle = brassGrad
  c.fillStyle = 'rgba(246, 194, 102, 0.12)'
  c.lineWidth = lineWidth
  c.lineJoin = 'round'

  // Precision involute-style gear toothed outer contour
  c.beginPath()
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step
    const a1 = a0 + step * 0.16
    const a2 = a0 + step * 0.44
    const a3 = a0 + step * 0.60
    const x0 = Math.cos(a0) * rootR
    const y0 = Math.sin(a0) * rootR
    if (i === 0) c.moveTo(x0, y0)
    else c.lineTo(x0, y0)
    c.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR)
    c.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR)
    c.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR)
  }
  c.closePath()
  c.fill()
  c.stroke()

  // Double engraved concentric bevel rings + tiny brass rivets
  c.lineWidth = Math.max(0.75, lineWidth * 0.72)
  c.beginPath()
  c.arc(0, 0, midRingR, 0, Math.PI * 2)
  c.stroke()
  c.lineWidth = lineWidth
  c.beginPath()
  c.arc(0, 0, rimInnerR, 0, Math.PI * 2)
  c.stroke()

  // Tapered double-ribbed watchmaker spokes
  for (let s = 0; s < spokes; s++) {
    const sa = (s / spokes) * Math.PI * 2
    const spread = 0.08
    c.beginPath()
    c.moveTo(Math.cos(sa - spread) * hubR, Math.sin(sa - spread) * hubR)
    c.lineTo(Math.cos(sa - spread * 0.45) * rimInnerR, Math.sin(sa - spread * 0.45) * rimInnerR)
    c.moveTo(Math.cos(sa + spread) * hubR, Math.sin(sa + spread) * hubR)
    c.lineTo(Math.cos(sa + spread * 0.45) * rimInnerR, Math.sin(sa + spread * 0.45) * rimInnerR)
    c.stroke()
    // Rivet pin where spoke meets rim
    c.fillStyle = '#fff0c4'
    c.beginPath()
    c.arc(Math.cos(sa) * ((midRingR + rimInnerR) * 0.5), Math.sin(sa) * ((midRingR + rimInnerR) * 0.5), Math.max(0.9, r * 0.022), 0, Math.PI * 2)
    c.fill()
  }

  // Jewel-bearing brass hub (subtle ruby horological jewel + gold pivot pin)
  c.beginPath()
  c.arc(0, 0, hubR, 0, Math.PI * 2)
  c.fillStyle = 'rgba(255, 224, 152, 0.24)'
  c.fill()
  c.stroke()
  c.beginPath()
  c.arc(0, 0, Math.max(2, hubR * 0.55), 0, Math.PI * 2)
  c.fillStyle = 'rgba(210, 74, 88, 0.72)'
  c.fill()
  c.beginPath()
  c.arc(0, 0, Math.max(1.2, hubR * 0.26), 0, Math.PI * 2)
  c.fillStyle = '#fff6dc'
  c.fill()

  c.restore()
}

function renderHistoryLive(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  offsetX: number,
  drawTempleOverGears = false,
) {
  const px = smoothPx * 12
  const py = smoothPy * 8

  c.save()
  c.globalCompositeOperation = 'lighter'

  // Celestial Antikythera Astrolabe & interlocking horological time gears above the Acropolis
  const gearCenterX = sceneW * 0.5 - offsetX + px * 0.30
  const gearCenterY = h * 0.31 + py * 0.20
  const baseUnit = Math.min(sceneW, h)
  const mainR = baseUnit * 0.145 * (1 + warpProgress * 0.12)
  const gearAlpha = Math.min(0.95, 0.28 + energy * 0.26 + warpProgress * 0.42)
  const mainAngle = gearPhase

  if (gearCenterX > -baseUnit * 0.45 && gearCenterX < w + baseUnit * 0.45) {
    // Soft champagne-gold core halo behind the astrolabe
    stampGlow(
      c,
      spGold,
      gearCenterX,
      gearCenterY,
      mainR * (2.2 + warpProgress * 1.5),
      Math.min(0.95, 0.16 + energy * 0.14 + warpProgress * 0.38),
    )

    // Expanding golden time-vortex ripples during click warp
    if (warpProgress > 0.02) {
      c.save()
      c.translate(gearCenterX, gearCenterY)
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const wave = (warpProgress * 1.4 + rIdx * 0.33) % 1
        const ringR = mainR * (0.9 + wave * 3.2)
        c.strokeStyle = '#ffe59e'
        c.globalAlpha = (1 - wave) * warpProgress * 0.52
        c.lineWidth = 1.5 + (1 - wave) * 1.3
        c.beginPath()
        c.arc(0, 0, ringR, 0, Math.PI * 2)
        c.stroke()
      }
      c.restore()
    }

    // Outer celestial astrolabe rings: engraved degree scale + Roman numerals + tilted ecliptic orbit
    const dialR = baseUnit * 0.255 * (1 + warpProgress * 0.08)
    c.save()
    c.translate(gearCenterX, gearCenterY)

    // Tilted 3D ecliptic armillary ellipse with orbiting golden celestial node
    c.save()
    c.rotate(-0.34 + Math.sin(t * 0.18) * 0.04)
    c.strokeStyle = '#f5cf84'
    c.globalAlpha = gearAlpha * 0.42
    c.lineWidth = 1.0
    c.beginPath()
    c.ellipse(0, 0, dialR * 1.24, dialR * 0.44, 0, 0, Math.PI * 2)
    c.stroke()
    const nodeA = t * 0.35
    const nx = Math.cos(nodeA) * dialR * 1.24
    const ny = Math.sin(nodeA) * dialR * 0.44
    stampGlow(c, spGold, nx, ny, 7, gearAlpha * 0.9)
    c.fillStyle = '#fff4d4'
    c.globalAlpha = Math.min(1, gearAlpha * 1.1)
    c.beginPath()
    c.arc(nx, ny, 2.2, 0, Math.PI * 2)
    c.fill()
    c.restore()

    // Dual-bezel engraved astrolabe degree ring (60 fine ticks + 12 major Roman hours)
    c.rotate(-dialPhase)
    c.strokeStyle = '#ffe2a0'
    c.globalAlpha = gearAlpha * 0.68
    c.lineWidth = 1.15
    c.beginPath()
    c.arc(0, 0, dialR, 0, Math.PI * 2)
    c.stroke()
    c.globalAlpha = gearAlpha * 0.38
    c.lineWidth = 0.75
    c.beginPath()
    c.arc(0, 0, dialR * 0.88, 0, Math.PI * 2)
    c.stroke()

    c.globalAlpha = gearAlpha * 0.72
    c.lineWidth = 1.0
    c.beginPath()
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2
      const major = i % 5 === 0
      const rIn = dialR * (major ? 0.885 : 0.945)
      c.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn)
      c.lineTo(Math.cos(a) * dialR, Math.sin(a) * dialR)
    }
    c.stroke()

    // Subtle Roman numerals around the astrolabe chapter ring
    if (dialR > 54) {
      const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
      c.font = `600 ${Math.max(7, Math.round(dialR * 0.085))}px Georgia, "Times New Roman", serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = '#ffebc0'
      c.globalAlpha = gearAlpha * 0.76
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5
        c.save()
        c.translate(Math.cos(a) * dialR * 0.81, Math.sin(a) * dialR * 0.81)
        c.rotate(a + Math.PI * 0.5)
        c.fillText(romans[i]!, 0, 0)
        c.restore()
      }
    }

    // Outer broken star-trail astrolabe arcs
    c.strokeStyle = '#ffd584'
    c.globalAlpha = gearAlpha * 0.42
    c.lineWidth = 0.95
    for (let arcIdx = 0; arcIdx < 3; arcIdx++) {
      const ar = dialR * (1.08 + arcIdx * 0.09)
      const aStart = arcIdx * 2.1 + dialPhase * (arcIdx % 2 === 0 ? 1.3 : -0.8)
      c.beginPath()
      c.arc(0, 0, ar, aStart, aStart + 1.05)
      c.stroke()
    }
    c.restore()

    // 1. Main central chronometer gear (20 teeth, clockwise)
    drawTimeGear(c, gearCenterX, gearCenterY, mainR, 20, mainAngle, 6, gearAlpha, 1.3 + warpProgress * 0.35)

    // Refined Breguet / cathedral horological hands inside the central gear
    const drawBreguetHand = (ang: number, len: number, width: number) => {
      c.save()
      c.rotate(ang)
      c.strokeStyle = '#fff1ca'
      c.fillStyle = '#ffebc0'
      c.lineWidth = width
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(-len * 0.16, 0)
      c.lineTo(len * 0.68, 0)
      c.stroke()
      // Open Breguet pomme ring near tip
      c.beginPath()
      c.arc(len * 0.76, 0, width * 2.1, 0, Math.PI * 2)
      c.stroke()
      // Fine lance tip
      c.beginPath()
      c.moveTo(len * 0.76 + width * 2.1, 0)
      c.lineTo(len, 0)
      c.stroke()
      c.restore()
    }
    c.save()
    c.translate(gearCenterX, gearCenterY)
    c.globalAlpha = Math.min(1, gearAlpha * 1.2)
    drawBreguetHand(mainAngle * 0.5 - Math.PI / 2, mainR * 0.48, 1.65)
    drawBreguetHand(mainAngle * 2.4 - Math.PI / 2, mainR * 0.74, 1.15)
    c.restore()

    // 2. Upper-right meshing gear (12 teeth, counter-clockwise)
    const subR1 = mainR * 0.56
    const dist1 = mainR + subR1
    const ang1 = -0.62
    const gx1 = gearCenterX + Math.cos(ang1) * dist1
    const gy1 = gearCenterY + Math.sin(ang1) * dist1
    drawTimeGear(c, gx1, gy1, subR1, 12, -mainAngle * (20 / 12) + 0.26, 5, gearAlpha * 0.9, 1.15)
    stampGlow(c, spAmber, gx1, gy1, subR1 * 1.35, 0.1 + energy * 0.1 + warpProgress * 0.22)

    // 3. Lower-left meshing gear (14 teeth, counter-clockwise)
    const subR2 = mainR * 0.64
    const dist2 = mainR + subR2
    const ang2 = 2.48
    const gx2 = gearCenterX + Math.cos(ang2) * dist2
    const gy2 = gearCenterY + Math.sin(ang2) * dist2
    drawTimeGear(c, gx2, gy2, subR2, 14, -mainAngle * (20 / 14) + 0.14, 5, gearAlpha * 0.88, 1.15)

    // 4. Escapement mini-gear meshing with lower-left gear (9 teeth, clockwise)
    const subR3 = mainR * 0.34
    const dist3 = subR2 + subR3
    const ang3 = 3.55
    const gx3 = gx2 + Math.cos(ang3) * dist3
    const gy3 = gy2 + Math.sin(ang3) * dist3
    drawTimeGear(c, gx3, gy3, subR3, 9, mainAngle * (20 / 9), 4, gearAlpha * 0.78, 1.0)
  }

  // Draw the classical Parthenon temple in front of the celestial astrolabe for true architectural depth
  if (drawTempleOverGears) {
    c.save()
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    drawParthenonTemple(c, sceneW, h, offsetX)
    c.restore()
  }

  c.fillStyle = '#ffe09c'
  for (let i = -2; i <= 2; i++) {
    const spread = i * 0.19 + Math.sin(t * 0.22 + i) * 0.032
    const originX = sceneW * 0.5 - offsetX + px * 0.32
    const xEnd = originX + Math.sin(spread) * h * 1.35
    const beamW = Math.min(sceneW, h) * 0.115
    c.globalAlpha = (0.024 + energy * 0.022) * (0.75 + 0.25 * Math.sin(t * 0.55 + i))
    c.beginPath()
    c.moveTo(originX - beamW * 0.16, -h * 0.1)
    c.lineTo(originX + beamW * 0.16, -h * 0.1)
    c.lineTo(xEnd + beamW, h * 1.08)
    c.lineTo(xEnd - beamW, h * 1.08)
    c.closePath()
    c.fill()
  }

  for (let i = 0; i < brazierCoords.length; i++) {
    const br = brazierCoords[i]!
    const bx = br.x - offsetX
    if (bx < -40 || bx > w + 40) continue
    const flick = 0.74 + 0.26 * Math.sin(t * 8.2 + i * 2.3) * Math.cos(t * 4.9 + i)
    stampGlow(c, spAmber, bx, br.y - 3, 28 * flick, 0.65 * flick)
    stampGlow(c, spGold, bx, br.y - 5, 11 * flick, 0.90 * flick)
  }

  c.restore()
}

function renderCourageLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  const st = t * 0.48
  const px = smoothPx * 16
  const py = smoothPy * 12

  c.save()
  c.globalCompositeOperation = 'lighter'

  const sunX = sceneW * 0.5 - offsetX + px * 0.25
  const sunY = h * 0.54 + py * 0.2
  c.fillStyle = '#ffd580'
  for (let i = -3; i <= 3; i++) {
    const ang = -Math.PI * 0.5 + i * 0.22 + Math.sin(st * 0.35 + i) * 0.05
    const rayLen = Math.max(sceneW, h) * 0.9
    const ex = sunX + Math.cos(ang) * rayLen
    const ey = sunY + Math.sin(ang) * rayLen
    c.globalAlpha = (0.032 + energy * 0.028) * (0.75 + 0.25 * Math.sin(st * 0.7 + i))
    c.beginPath()
    c.moveTo(sunX, sunY)
    c.lineTo(ex - 42, ey)
    c.lineTo(ex + 42, ey)
    c.closePath()
    c.fill()
  }

  stampGlow(c, spGold, sunX, sunY - h * 0.08, Math.min(sceneW, h) * 0.42, 0.24 + energy * 0.16)
  c.restore()

  for (let i = 0; i < clouds.length; i++) {
    const cl = clouds[i]!
    const cx = (((cl.x + st * cl.speed) % 1.36) - 0.18) * sceneW - offsetX + px * 0.4
    const cy = cl.y * h + Math.sin(st * 0.4 + i) * 5 + py * 0.25
    const rx = cl.rx * sceneW
    const ry = cl.ry * h
    c.save()
    c.globalAlpha = cl.alpha * (0.72 + energy * 0.28)
    c.fillStyle = i % 2 === 0 ? '#f4a272' : '#d9786a'
    c.beginPath()
    c.ellipse(cx, cy - ry * 0.16, rx * 0.92, ry * 0.72, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#3b1c30'
    c.beginPath()
    c.ellipse(cx, cy + ry * 0.22, rx, ry * 0.68, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }

  // Twin soaring alpine eagles (foreground + distant silhouette)
  c.save()
  for (let e = 0; e < 2; e++) {
    const far = e === 1
    const ex = (((st * (far ? 0.032 : 0.045) + (far ? 0.62 : 0.18)) % 1.24) - 0.12) * sceneW - offsetX
    const ey = h * (far ? 0.33 : 0.25) + Math.sin(st * (far ? 0.75 : 0.9) + e * 2) * (far ? 7 : 10)
    const span = far ? 7 : 11.5
    const wing = Math.sin(st * (far ? 3.8 : 3.2) + e * 1.6) * (far ? 2.6 : 4.2)
    c.strokeStyle = far ? 'rgba(42, 16, 28, 0.62)' : 'rgba(28, 10, 20, 0.88)'
    c.lineWidth = far ? 1.4 : 2.1
    c.beginPath()
    c.moveTo(ex - span, ey + wing)
    c.quadraticCurveTo(ex - span * 0.45, ey - 4, ex, ey)
    c.quadraticCurveTo(ex + span * 0.45, ey - 4, ex + span, ey + wing)
    c.stroke()
  }
  c.restore()

  // Sunlit alpine spindrift snow streams + rising golden embers
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = 'round'
  for (let i = 0; i < Math.min(34, particles.length); i++) {
    const p = particles[i]!
    const x = (((p.x + st * (0.085 + energy * 0.055)) % 1) + 1) % 1 * sceneW - offsetX
    const y = (((p.y - st * (0.028 + p.vy * 0.35)) % 1) + 1) % 1 * h
    if (i < 16) {
      // Wind-swept sunlit snow streak off the mountain ridge
      c.strokeStyle = i % 2 === 0 ? '#fff5df' : '#ffd28a'
      c.lineWidth = Math.max(0.8, p.size * 0.55)
      c.globalAlpha = p.alpha * (0.34 + energy * 0.24)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - (14 + p.size * 8), y + 4 + p.size * 2)
      c.stroke()
    }
    stampGlow(c, i % 3 === 0 ? spWhite : spGold, x, y, p.size * 2.4, p.alpha * 0.78)
  }
  c.restore()

  // Interactive Curl vector-field alpine wind & sunlit spindrift vortex
  stepAndDrawFlowField(c, w, h, t, 'courage')
}

function renderNavTheme(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  if (cachedBgGrad) {
    c.fillStyle = cachedBgGrad
    c.fillRect(0, 0, w, h)
  }
  c.save()
  c.globalCompositeOperation = 'lighter'
  const m = Math.max(w, h)
  const minDim = Math.min(w, h)

  if (props.theme === 'common') {
    // Warm dusk terrace bokeh + soft golden silk horizon
    stampGlow(c, spAmber, w * 0.72, h * 0.28, m * 0.65, 0.42)
    stampGlow(c, spPink, w * 0.24, h * 0.76, m * 0.56, 0.32)
    c.strokeStyle = '#fdba74'
    c.lineWidth = 1.4
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = 0.14 + i * 0.04
      c.beginPath()
      for (let s = 0; s <= 24; s++) {
        const u = s / 24
        const x = u * w
        const y = h * (0.34 + i * 0.13) + Math.sin(u * Math.PI * 2.2 + t * 0.55 + i) * h * 0.06
        if (s === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.stroke()
    }
    for (let i = 0; i < Math.min(22, particles.length); i++) {
      const p = particles[i]!
      const x = p.x * w + Math.sin(t * 0.4 + p.phase) * 18
      const y = (((p.y - t * p.vy * 0.22) % 1) + 1) % 1 * h
      stampGlow(c, i % 3 === 0 ? spPink : spGold, x, y, p.size * 8.5, p.alpha * 0.36)
    }
  } else if (props.theme === 'development') {
    // Sleek emerald-cyan glass terminal grid + falling code streams + luminous cursor nodes
    stampGlow(c, spMint, w * 0.5, h * 0.45, minDim * 0.68, 0.26)
    c.strokeStyle = '#2dd4bf'
    c.lineWidth = 0.8
    c.globalAlpha = 0.08
    const step = Math.max(24, minDim * 0.12)
    c.beginPath()
    for (let x = step; x < w; x += step) {
      c.moveTo(x, 0)
      c.lineTo(x, h)
    }
    for (let y = step; y < h; y += step) {
      c.moveTo(0, y)
      c.lineTo(w, y)
    }
    c.stroke()

    c.lineWidth = 1.8
    for (let i = 0; i < rainCols.length; i++) {
      const r = rainCols[i]!
      const x = r.x * w
      const y = ((r.y + t * r.speed * (0.65 + energy * 0.45)) % 1.25 - 0.12) * h
      const len = r.len * h
      c.globalAlpha = r.alpha * 0.55
      c.beginPath()
      c.moveTo(x, y - len)
      c.lineTo(x, y)
      c.stroke()
      stampGlow(c, spMint, x, y, 6, 0.78)
    }
  } else if (props.theme === 'design') {
    // Layered iridescent glassmorphic color orbs + flowing Bezier studio ribbons
    stampGlow(c, spPink, (0.28 + Math.sin(t * 0.48) * 0.16) * w, (0.34 + Math.cos(t * 0.38) * 0.14) * h, m * 0.5, 0.45)
    stampGlow(c, spViolet, (0.72 + Math.cos(t * 0.42) * 0.15) * w, (0.54 + Math.sin(t * 0.52) * 0.16) * h, m * 0.54, 0.46)
    stampGlow(c, spCyan, (0.48 + Math.sin(t * 0.62) * 0.18) * w, (0.74 + Math.cos(t * 0.34) * 0.12) * h, m * 0.44, 0.38)
    c.strokeStyle = '#f8c3ff'
    c.lineWidth = 1.6
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = 0.2 + i * 0.055
      c.beginPath()
      c.moveTo(0, h * (0.22 + i * 0.18))
      c.bezierCurveTo(
        w * 0.34,
        h * (0.1 + Math.sin(t * 0.65 + i) * 0.26),
        w * 0.66,
        h * (0.85 + Math.cos(t * 0.55 + i) * 0.22),
        w,
        h * (0.3 + i * 0.16),
      )
      c.stroke()
    }
  } else if (props.theme === 'entertainment') {
    // Retro-futuristic synthwave sunset sun + perspective grid + neon equalizer waves
    const horizonY = h * 0.68
    stampGlow(c, spPink, w * 0.5, horizonY - h * 0.14, minDim * 0.6, 0.44)
    stampGlow(c, spGold, w * 0.5, horizonY - h * 0.12, minDim * 0.28, 0.36)
    // Perspective synth grid below horizon
    c.strokeStyle = '#e879f9'
    c.lineWidth = 0.9
    const scroll = (t * 0.4) % 1
    for (let i = 0; i < 7; i++) {
      const p = (i + scroll) / 7
      const y = horizonY + p * p * (h - horizonY)
      c.globalAlpha = p * 0.28
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(w, y)
      c.stroke()
    }
    const waves = [
      { color: '#e879f9', alpha: 0.65, amp: 0.085, freq: 3.4, speed: 1.5 },
      { color: '#38bdf8', alpha: 0.58, amp: 0.065, freq: 4.6, speed: -1.2 },
      { color: '#fb7185', alpha: 0.52, amp: 0.05, freq: 2.6, speed: 1.0 },
    ]
    c.lineWidth = 2.1
    for (let wi = 0; wi < waves.length; wi++) {
      const wv = waves[wi]!
      c.globalAlpha = wv.alpha
      c.strokeStyle = wv.color
      c.beginPath()
      for (let s = 0; s <= 32; s++) {
        const u = s / 32
        const x = u * w
        const env = Math.sin(u * Math.PI)
        const y =
          h * 0.54 +
          Math.sin(u * Math.PI * wv.freq + t * wv.speed + wi) * h * wv.amp * env * (0.75 + energy * 0.55)
        if (s === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.stroke()
    }
  } else {
    // Sleek server telemetry rings + live heartbeat waveform + glowing status LEDs
    const cx = w * 0.5
    const cy = h * 0.45
    stampGlow(c, spBlue, cx, cy, minDim * 0.58, 0.34)
    c.strokeStyle = '#60a5fa'
    c.lineWidth = 1.6
    for (let i = 0; i < 3; i++) {
      const r = minDim * (0.16 + i * 0.12)
      const startA = t * (0.42 - i * 0.13)
      c.globalAlpha = 0.34 - i * 0.07
      c.beginPath()
      c.arc(cx, cy, r, startA, startA + Math.PI * 1.45)
      c.stroke()
      stampGlow(c, spBlue, cx + Math.cos(startA) * r, cy + Math.sin(startA) * r, 7, 0.9)
    }
    c.globalAlpha = 0.68
    c.strokeStyle = '#34d399'
    c.lineWidth = 1.9
    c.beginPath()
    for (let s = 0; s <= 40; s++) {
      const u = s / 40
      const x = u * w
      const pulsePos = (t * 0.34) % 1
      const dist = Math.abs(u - pulsePos)
      const spike =
        dist < 0.08
          ? Math.sin(((u - pulsePos) / 0.08) * Math.PI * 2) * h * 0.1 * (1 - dist / 0.08)
          : 0
      const y = h * 0.62 + spike
      if (s === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }
  c.restore()
}

function renderGalleryWebGLOverlay(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  offsetX: number,
) {
  const px = smoothPx * 14
  const py = smoothPy * 10
  const warpCurve = warpProgress * warpProgress

  if (props.theme === 'nature') {
    // Pure relativistic black hole shader without 2D aurora/firefly clutter
    return
  }

  if (props.theme === 'technology') {
    renderTechnologyTechOverlay(c, w, h, t, offsetX)
    return
  }

  if (props.theme === 'journey') {
    const horizonY = h * 0.71
    const sunX = sceneW * 0.52 - offsetX
    const vanishY = horizonY * 0.9
    const minDim = Math.min(sceneW, h)

    // Forward-rush speed streaks during click warp
    if (warpProgress > 0.02) {
      c.save()
      c.globalCompositeOperation = 'lighter'
      const streakCount = 24
      const maxR = Math.hypot(w, h) * 0.78
      for (let i = 0; i < streakCount; i++) {
        const a = (i / streakCount) * Math.PI * 2 + 0.17
        const phase = (journeyRush * 1.7 + i * 0.29) % 1
        const r0 = minDim * (0.08 + phase * 0.55)
        const r1 = Math.min(maxR, r0 + minDim * (0.14 + warpCurve * 0.34))
        c.strokeStyle = i % 3 === 0 ? '#fff3cf' : '#ffbe73'
        c.lineWidth = 1.1 + (1 - phase) * 1.3 * warpProgress
        c.globalAlpha = warpProgress * Math.sin(phase * Math.PI) * 0.52
        c.beginPath()
        c.moveTo(sunX + Math.cos(a) * r0, vanishY + Math.sin(a) * r0)
        c.lineTo(sunX + Math.cos(a) * r1, vanishY + Math.sin(a) * r1)
        c.stroke()
      }
      c.restore()
    }

    // Farther-horizon ocean liner cruising slowly across the distant sea (beyond the lighthouse)
    const shipProgress = 0.72 - ((t * 0.0024) % 0.34)
    const baseShipX = shipProgress * sceneW - offsetX + px * 0.12
    const baseShipY = horizonY + (h - horizonY) * 0.01 + py * 0.07
    const shipPush = 1 + warpCurve * 0.34
    const shipX = sunX + (baseShipX - sunX) * shipPush
    const shipY = vanishY + (baseShipY - vanishY) * shipPush
    const shipScale = Math.max(0.44, minDim / 780) * (1 + warpCurve * 0.32)
    if (shipX > -180 && shipX < w + 180) {
      c.save()
      c.globalAlpha = 0.88
      drawDistantOceanLiner(c, shipX, shipY, shipScale, t)
      c.restore()
    }

    // Mid-foreground coastal headland lighthouse standing closer than the horizon ship
    const baseLhX = sceneW * 0.29 - offsetX + px * 0.32
    const baseLhY = horizonY + (h - horizonY) * 0.14 + py * 0.20
    const lhPush = 1 + warpCurve * 0.56
    const lhX = sunX + (baseLhX - sunX) * lhPush
    const lhY = vanishY + (baseLhY - vanishY) * lhPush
    const lhScale = Math.max(0.64, minDim / 520) * (1 + warpCurve * 0.48)
    if (lhX > -160 && lhX < w + 160) {
      drawDistantLighthouse(c, lhX, lhY, lhScale, t, lhX < sunX ? 1 : -1)
    }

    // Widebody airliner gliding gracefully across the golden twilight sky
    drawJourneyAirlinerFlyby(c, w, h, sunX, vanishY, minDim, t, offsetX, px, py, warpCurve)

    // Silhouette gulls gliding across the twilight sky
    c.save()
    c.strokeStyle = 'rgba(42, 20, 36, 0.72)'
    c.lineWidth = 1.4
    for (let i = 0; i < 6; i++) {
      const far = i >= 4
      const u = (t * (far ? 0.014 : 0.024 + i * 0.004) + journeyRush * 0.35 + i * 0.19) % 1.2 - 0.1
      const bx = u * sceneW - offsetX
      const by = h * ((far ? 0.44 : 0.34) + (i % 4) * 0.038) + Math.sin(t * 1.8 + i) * (far ? 3 : 5)
      const span = far ? 4 : 6
      const flap = Math.sin(t * (5.2 + warpCurve * 8) + i * 1.7) * (far ? 2.2 : 3.5)
      c.beginPath()
      c.moveTo(bx - span, by + flap)
      c.quadraticCurveTo(bx - span * 0.5, by - 3, bx, by)
      c.quadraticCurveTo(bx + span * 0.5, by - 3, bx + span, by + flap)
      c.stroke()
    }
    c.restore()
    return
  }

  if (props.theme === 'history') {
    // Interlocking celestial astrolabe gears rising behind the Parthenon marble temple,
    // with soft cathedral rays and flickering bronze brazier glow layered in front
    renderHistoryLive(c, w, h, t, offsetX, true)
    return
  }

  if (props.theme === 'courage') {
    const st = t * 0.48
    // Twin soaring alpine eagles
    c.save()
    for (let e = 0; e < 2; e++) {
      const far = e === 1
      const ex = (((st * (far ? 0.032 : 0.045) + (far ? 0.62 : 0.18)) % 1.24) - 0.12) * sceneW - offsetX
      const ey = h * (far ? 0.33 : 0.25) + Math.sin(st * (far ? 0.75 : 0.9) + e * 2) * (far ? 7 : 10)
      const span = far ? 7 : 11.5
      const wing = Math.sin(st * (far ? 3.8 : 3.2) + e * 1.6) * (far ? 2.6 : 4.2)
      c.strokeStyle = far ? 'rgba(42, 16, 28, 0.62)' : 'rgba(28, 10, 20, 0.88)'
      c.lineWidth = far ? 1.4 : 2.1
      c.beginPath()
      c.moveTo(ex - span, ey + wing)
      c.quadraticCurveTo(ex - span * 0.45, ey - 4, ex, ey)
      c.quadraticCurveTo(ex + span * 0.45, ey - 4, ex + span, ey + wing)
      c.stroke()
    }
    c.restore()
    // Interactive alpine wind & sunlit spindrift flow field
    stepAndDrawFlowField(c, w, h, t, 'courage')
  }
}

function drawFrame(now: number) {
  if (!ctx || width <= 0 || height <= 0) return

  const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000))
  lastFrameTime = now
  const targetEnergy = props.active ? 1 : 0.34
  energy += (targetEnergy - energy) * Math.min(1, dt * 5)
  smoothPx += (props.pointerX - smoothPx) * Math.min(1, dt * 6)
  smoothPy += (props.pointerY - smoothPy) * Math.min(1, dt * 6)
  smoothZoom += (props.zoom - smoothZoom) * Math.min(1, dt * 8)

  if (props.warp) {
    warpProgress = Math.min(1, warpProgress + dt * (props.theme === 'technology' ? 1.05 : 1.8))
  } else if (warpProgress > 0) {
    warpProgress = Math.max(0, warpProgress - dt * 3)
  }
  const warpCurve = warpProgress * warpProgress
  gearPhase += dt * (0.16 + warpCurve * 4.2)
  dialPhase += dt * (0.045 + warpCurve * 1.45)
  journeyRush = (journeyRush + dt * (0.04 + warpCurve * 1.85)) % 1

  const t = (now - startTime) / 1000

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalAlpha = 1

  const gallery = isGalleryTheme(props.theme)
  const offsetX = gallery ? Math.max(0, (sceneW - width) * 0.5) : 0

  if (gallery && glRenderer) {
    glRenderer.render(t, energy, smoothPx, smoothPy, warpProgress, smoothZoom)
    ctx.clearRect(0, 0, width, height)
    renderGalleryWebGLOverlay(ctx, width, height, t, offsetX)
    return
  }

  if (gallery && mobileInitTimer !== null) {
    // Waiting for staggered mobile WebGL mount: avoid burning CPU on temporary 2D fallback
    return
  }

  if (gallery && sceneCanvas && sceneW > 0 && sceneH > 0) {
    // Center-crop blit from pre-rendered panorama (0 rebuilds during hover expand!)
    const srcW = Math.min(sceneW, width)
    ctx.drawImage(
      sceneCanvas,
      offsetX * dpr,
      0,
      srcW * dpr,
      sceneH * dpr,
      0,
      0,
      width,
      height,
    )
  }

  switch (props.theme) {
    case 'nature':
      renderNatureLive(ctx, width, height, t, offsetX)
      break
    case 'technology':
      renderTechnologyLive(ctx, width, height, t, offsetX)
      break
    case 'journey':
      renderJourneyLive(ctx, width, height, t, offsetX)
      break
    case 'history':
      renderHistoryLive(ctx, width, height, t, offsetX)
      break
    case 'courage':
      renderCourageLive(ctx, width, height, t, offsetX)
      break
    default:
      renderNavTheme(ctx, width, height, t)
      break
  }
}

let hasRenderedInactiveFrame = false

function loop(now: number) {
  rafId = null
  if (document.hidden) return
  const mobile = isMobileDevice()
  const isMedium = props.quality === 'medium'

  // In Medium quality tier, collapsed panels sleep after rendering a crisp resting frame (~75% GPU savings)
  if (!mobile && isMedium && !props.active && warpProgress <= 0.01) {
    if (!hasRenderedInactiveFrame) {
      hasRenderedInactiveFrame = true
      lastRenderTime = now
      drawFrame(now)
    }
    rafId = window.requestAnimationFrame(loop)
    return
  }

  const minInterval = mobile
    ? props.active
      ? 28
      : 125
    : isMedium
      ? 20
      : props.active
        ? 0
        : 32
  if (now - lastRenderTime >= minInterval) {
    lastRenderTime = now
    drawFrame(now)
  }
  rafId = window.requestAnimationFrame(loop)
}

function startLoop() {
  if (rafId !== null) return
  lastFrameTime = performance.now()
  lastRenderTime = 0
  if (prefersReducedMotion()) {
    drawFrame(lastFrameTime)
    return
  }
  rafId = window.requestAnimationFrame(loop)
}

function stopLoop() {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
}

let lastGlW = 0
let lastGlH = 0
let mobileInitTimer: number | null = null

function syncCanvasSize() {
  const container = containerRef.value
  const canvas = canvasRef.value
  if (!container || !canvas) return
  const rect = container.getBoundingClientRect()
  const nextW = Math.max(1, Math.round(rect.width))
  const nextH = Math.max(1, Math.round(rect.height))
  const mobile = isMobileDevice()
  const isMedium = props.quality === 'medium'
  const nextDpr = mobile
    ? 1
    : isMedium
      ? Math.min(window.devicePixelRatio || 1, 1.15)
      : Math.min(window.devicePixelRatio || 1, 1.5)
  const glScale = mobile
    ? props.active
      ? 0.58
      : 0.4
    : isMedium
      ? props.active
        ? 0.76
        : 0.48
      : 1
  const nextGlW = Math.max(1, Math.round(nextW * nextDpr * glScale))
  const nextGlH = Math.max(1, Math.round(nextH * nextDpr * glScale))
  if (
    nextW === width &&
    nextH === height &&
    nextDpr === dpr &&
    nextGlW === lastGlW &&
    nextGlH === lastGlH
  ) {
    return
  }
  width = nextW
  height = nextH
  dpr = nextDpr
  lastGlW = nextGlW
  lastGlH = nextGlH
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  glRenderer?.resize(nextGlW, nextGlH)

  // Only rebuild the static offscreen panorama if WebGL isn't active OR for sceneW reference
  const desiredSceneW = isGalleryTheme(props.theme)
    ? Math.max(width, Math.round((window.innerWidth || 1280) * 0.65))
    : width

  if ((glRenderer || mobileInitTimer !== null) && isGalleryTheme(props.theme)) {
    sceneW = desiredSceneW
    sceneH = height
  } else {
    const needsSceneRebuild =
      !sceneCanvas || sceneH !== height || desiredSceneW > sceneW || Math.abs(desiredSceneW - sceneW) > 320

    if (needsSceneRebuild) {
      sceneW = desiredSceneW
      sceneH = height
      if (!sceneCanvas) {
        sceneCanvas = document.createElement('canvas')
        sceneCtx = sceneCanvas.getContext('2d')
      }
      sceneCanvas.width = Math.round(sceneW * dpr)
      sceneCanvas.height = Math.round(sceneH * dpr)
      buildStaticScene()
    }
  }

  const now = performance.now()
  lastRenderTime = now
  drawFrame(now)
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopLoop()
  } else {
    startLoop()
  }
}

watch(
  () => props.theme,
  () => {
    initSceneData()
    if (glRenderer && isGalleryTheme(props.theme)) {
      glRenderer.setTheme(props.theme as GalleryShaderTheme)
    } else {
      buildStaticScene()
    }
    drawFrame(performance.now())
  },
)

watch(
  [() => props.active, () => props.quality],
  () => {
    hasRenderedInactiveFrame = false
    if (isMobileDevice() || props.quality === 'medium' || props.quality === 'high') {
      syncCanvasSize()
    }
  },
)

onMounted(() => {
  const container = containerRef.value
  const canvas = canvasRef.value
  if (!container || !canvas) return
  ensureSprites()

  const gallery = isGalleryTheme(props.theme)
  const mobile = isMobileDevice()

  const mountWebGL = () => {
    if (glRenderer || !gallery || !glCanvasRef.value) return
    glRenderer = createGalleryWebGLRenderer(glCanvasRef.value, props.theme as GalleryShaderTheme)
    if (glRenderer) {
      lastGlW = 0
      lastGlH = 0
      syncCanvasSize()
    }
  }

  // On mobile, stagger inactive panel WebGL shader compilation so first paint is instant (<200ms)
  if (gallery && glCanvasRef.value) {
    if (!mobile || props.active) {
      mountWebGL()
    } else {
      const staggerOrder: Record<string, number> = {
        nature: 0,
        technology: 140,
        journey: 280,
        history: 420,
        courage: 560,
      }
      const delay = staggerOrder[props.theme] ?? 200
      mobileInitTimer = window.setTimeout(() => {
        mobileInitTimer = null
        mountWebGL()
      }, delay)
    }
  }

  // Use alpha:true when compositing 2D hero foreground over WebGL shader
  ctx = canvas.getContext('2d', { alpha: gallery })
  startTime = performance.now()
  lastFrameTime = startTime
  initSceneData()
  syncCanvasSize()

  resizeObserver = new ResizeObserver(() => syncCanvasSize())
  resizeObserver.observe(container)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  startLoop()
})

onBeforeUnmount(() => {
  if (mobileInitTimer !== null) {
    window.clearTimeout(mobileInitTimer)
    mobileInitTimer = null
  }
  stopLoop()
  resizeObserver?.disconnect()
  resizeObserver = null
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  glRenderer?.dispose()
  glRenderer = null
  ctx = null
  sceneCtx = null
  sceneCanvas = null
  rippleCtx = null
  rippleCanvas = null
  rippleImgData = null
  rippleBuf1 = null
  rippleBuf2 = null
  flowNodes = []
})
function getBokehSprite(colorKey: string, rgb: [number, number, number]): HTMLCanvasElement {
  const key = `bokeh-${colorKey}`
  const cached = glowSpriteCache.get(key)
  if (cached) return cached

  const size = 96
  const off = document.createElement('canvas')
  off.width = size
  off.height = size
  const octx = off.getContext('2d')
  if (octx) {
    const half = size / 2
    const g = octx.createRadialGradient(half, half, 0, half, half, half)
    g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.44)`)
    g.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.22)`)
    g.addColorStop(0.78, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.32)`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    octx.fillStyle = g
    octx.fillRect(0, 0, size, size)
  }
  glowSpriteCache.set(key, off)
  return off
}
</script>

<template>
  <div ref="containerRef" class="theme-effect-canvas" aria-hidden="true">
    <canvas
      v-if="isGalleryTheme(props.theme)"
      ref="glCanvasRef"
      class="theme-effect-canvas__layer"
    />
    <canvas ref="canvasRef" class="theme-effect-canvas__layer" />
  </div>
</template>

<style scoped>
.theme-effect-canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.theme-effect-canvas__layer {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
