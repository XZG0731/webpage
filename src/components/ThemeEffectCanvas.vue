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

interface Balloon {
  x: number
  y: number
  scale: number
  speedX: number
  bobPhase: number
  palette: [string, string, string]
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
let balloons: Balloon[] = []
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
  balloons = []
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

  const palettes: [string, string, string][] = [
    ['#d94e4e', '#f4a261', '#fff3d6'],
    ['#2a6f97', '#61a5c2', '#f7ede2'],
    ['#c8553d', '#f28f3b', '#ffd166'],
    ['#4a4e69', '#c9ada7', '#f2e9e4'],
    ['#e76f51', '#e9c46a', '#264653'],
    ['#b56576', '#e56b6f', '#eaac8b'],
  ]
  const balloonSpecs = [
    { x: 0.24, y: 0.30, scale: 1.05, speedX: 0.006 },
    { x: 0.70, y: 0.24, scale: 0.78, speedX: 0.0048 },
    { x: 0.50, y: 0.43, scale: 0.46, speedX: 0.0036 },
  ]
  for (let i = 0; i < balloonSpecs.length; i++) {
    const sp = balloonSpecs[i]!
    balloons.push({
      x: sp.x,
      y: sp.y,
      scale: sp.scale,
      speedX: sp.speedX,
      bobPhase: rng() * Math.PI * 2,
      palette: palettes[i % palettes.length]!,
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
  const templeW = Math.min(w * 0.62, h * 0.72)
  const tx = w * 0.5 - templeW * 0.5
  const podiumY = hillY - h * 0.02
  const colH = Math.min(h * 0.26, templeW * 0.42)
  const archY = podiumY - colH

  brazierCoords = []

  c.save()
  if (offsetX !== 0) c.translate(-offsetX, 0)

  // Three-stepped marble crepidoma podium
  for (let s = 0; s < 3; s++) {
    const pad = s * 8
    const sy = podiumY + s * 6
    const sg = c.createLinearGradient(tx - pad, sy, tx + templeW + pad, sy)
    sg.addColorStop(0, '#7c5534')
    sg.addColorStop(0.5, '#b8834d')
    sg.addColorStop(1, '#3b2414')
    c.fillStyle = sg
    c.fillRect(tx - pad, sy, templeW + pad * 2, 6.5)
    c.fillStyle = 'rgba(255, 222, 155, 0.35)'
    c.fillRect(tx - pad, sy, templeW + pad * 2, 1.2)
  }

  // Deep recessed sanctuary cella interior
  c.fillStyle = '#180d07'
  c.fillRect(tx + templeW * 0.08, archY, templeW * 0.84, colH)

  // Six fluted Doric marble columns + twin sacred braziers
  const colCount = 6
  const colW = Math.max(9, templeW * 0.072)
  for (let i = 0; i < colCount; i++) {
    const u = i / (colCount - 1)
    const cxCol = tx + templeW * 0.06 + u * (templeW * 0.88 - colW)
    const cg = c.createLinearGradient(cxCol, archY, cxCol + colW, archY)
    cg.addColorStop(0, '#f3ca86')
    cg.addColorStop(0.28, '#c58f54')
    cg.addColorStop(0.68, '#6a4427')
    cg.addColorStop(1, '#2c190d')
    c.fillStyle = cg
    c.fillRect(cxCol, archY + 6, colW, colH - 6)

    c.fillStyle = 'rgba(30, 14, 6, 0.25)'
    c.fillRect(cxCol + colW * 0.34, archY + 8, 1, colH - 10)
    c.fillRect(cxCol + colW * 0.64, archY + 8, 1, colH - 10)

    c.fillStyle = '#d6a468'
    c.fillRect(cxCol - 2.5, archY + 2, colW + 5, 5)
    c.fillStyle = '#8b5e36'
    c.fillRect(cxCol - 2, podiumY - 4, colW + 4, 4)

    if (i === 1 || i === 4) {
      const bx = cxCol + colW * 0.5 + (i === 1 ? templeW * 0.08 : -templeW * 0.08)
      const by = podiumY - 14
      c.fillStyle = '#3b2212'
      c.fillRect(bx - 2, by + 4, 4, 10)
      c.beginPath()
      c.arc(bx, by + 3, 6, 0, Math.PI)
      c.fill()
      brazierCoords.push({ x: bx, y: by })
    }
  }

  // Entablature architrave & frieze
  const entGrad = c.createLinearGradient(tx, archY - 14, tx, archY + 2)
  entGrad.addColorStop(0, '#e3b270')
  entGrad.addColorStop(0.55, '#8f5e34')
  entGrad.addColorStop(1, '#3d2413')
  c.fillStyle = entGrad
  c.fillRect(tx - 6, archY - 12, templeW + 12, 14)

  // Classical triangular marble pediment with golden sunset rim
  const pedPeak = archY - 12 - Math.min(48, templeW * 0.16)
  c.beginPath()
  c.moveTo(tx - 14, archY - 12)
  c.lineTo(w * 0.5, pedPeak)
  c.lineTo(tx + templeW + 14, archY - 12)
  c.closePath()
  const pedGrad = c.createLinearGradient(w * 0.5, pedPeak, w * 0.5, archY - 12)
  pedGrad.addColorStop(0, '#c89254')
  pedGrad.addColorStop(1, '#5a361d')
  c.fillStyle = pedGrad
  c.fill()
  c.strokeStyle = '#f8d290'
  c.lineWidth = 2
  c.stroke()

  // Flanking Mediterranean cypress silhouettes
  const drawCypress = (cxTree: number, baseY: number, th: number) => {
    c.fillStyle = '#120a05'
    c.beginPath()
    c.moveTo(cxTree, baseY - th)
    c.quadraticCurveTo(cxTree + th * 0.16, baseY - th * 0.35, cxTree + th * 0.11, baseY)
    c.lineTo(cxTree - th * 0.11, baseY)
    c.quadraticCurveTo(cxTree - th * 0.16, baseY - th * 0.35, cxTree, baseY - th)
    c.closePath()
    c.fill()
  }
  drawCypress(tx - 24, podiumY + 14, colH * 0.9)
  drawCypress(tx - 46, podiumY + 22, colH * 0.65)
  drawCypress(tx + templeW + 26, podiumY + 16, colH * 0.85)
  drawCypress(tx + templeW + 48, podiumY + 24, colH * 0.6)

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

function drawRealisticBalloon(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  palette: [string, string, string],
  burnerGlow: number,
  rimSide = 1,
) {
  c.save()
  c.translate(x, y)

  const basketY = r * 1.48
  const basketW = r * 0.34
  const basketH = r * 0.26
  c.strokeStyle = 'rgba(54, 30, 34, 0.78)'
  c.lineWidth = Math.max(0.7, r * 0.028)
  c.beginPath()
  c.moveTo(-r * 0.26, r * 1.04)
  c.lineTo(-basketW * 0.45, basketY)
  c.moveTo(r * 0.26, r * 1.04)
  c.lineTo(basketW * 0.45, basketY)
  c.stroke()

  // Warm sunlit wicker basket with a soft rim highlight
  const basketGrad = c.createLinearGradient(0, basketY, 0, basketY + basketH)
  basketGrad.addColorStop(0, '#6b4228')
  basketGrad.addColorStop(0.45, '#473022')
  basketGrad.addColorStop(1, '#291a16')
  c.fillStyle = basketGrad
  c.fillRect(-basketW * 0.5, basketY, basketW, basketH)
  c.fillStyle = 'rgba(255, 208, 138, 0.5)'
  c.fillRect(-basketW * 0.5, basketY, basketW * 0.22, basketH * 0.35)
  c.strokeStyle = 'rgba(255, 214, 150, 0.4)'
  c.lineWidth = Math.max(0.6, r * 0.018)
  c.beginPath()
  c.moveTo(-basketW * 0.5, basketY)
  c.lineTo(basketW * 0.5, basketY)
  c.stroke()

  // Envelope silhouette
  const envelopePath = () => {
    c.beginPath()
    c.moveTo(0, -r)
    c.bezierCurveTo(r * 1.12, -r, r * 1.08, r * 0.25, r * 0.3, r * 1.08)
    c.lineTo(-r * 0.3, r * 1.08)
    c.bezierCurveTo(-r * 1.08, r * 0.25, -r * 1.12, -r, 0, -r)
    c.closePath()
  }
  envelopePath()
  c.fillStyle = palette[0]
  c.fill()

  c.save()
  c.clip()

  c.fillStyle = palette[1]
  c.beginPath()
  c.ellipse(0, 0, r * 0.54, r * 1.15, 0, 0, Math.PI * 2)
  c.fill()

  c.fillStyle = palette[2]
  c.beginPath()
  c.ellipse(0, 0, r * 0.22, r * 1.15, 0, 0, Math.PI * 2)
  c.fill()

  // Subtle gore seams following the curved envelope
  c.strokeStyle = 'rgba(28, 12, 30, 0.16)'
  c.lineWidth = Math.max(0.6, r * 0.014)
  for (const k of [-0.86, -0.54, -0.22, 0.22, 0.54, 0.86]) {
    c.beginPath()
    c.moveTo(0, -r)
    c.bezierCurveTo(r * k * 1.35, -r * 0.55, r * k * 1.32, r * 0.42, r * k * 0.38, r * 1.08)
    c.stroke()
  }

  // Soft spherical shading: cool twilight crown, warm sunset-lit belly
  const sphereGrad = c.createRadialGradient(
    rimSide * r * 0.45,
    r * 0.55,
    r * 0.08,
    0,
    -r * 0.1,
    r * 1.45,
  )
  sphereGrad.addColorStop(0, 'rgba(255, 224, 168, 0.38)')
  sphereGrad.addColorStop(0.45, 'rgba(255, 170, 110, 0.08)')
  sphereGrad.addColorStop(1, 'rgba(24, 10, 38, 0.42)')
  c.fillStyle = sphereGrad
  c.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4)

  // Golden backlit rim along the sun-facing edge
  c.strokeStyle = 'rgba(255, 226, 162, 0.72)'
  c.lineWidth = Math.max(1, r * 0.045)
  c.beginPath()
  c.moveTo(rimSide * r * 0.12, -r * 0.98)
  c.bezierCurveTo(
    rimSide * r * 1.08,
    -r * 0.92,
    rimSide * r * 1.02,
    r * 0.24,
    rimSide * r * 0.28,
    r * 1.06,
  )
  c.stroke()

  // Warm glow from the burner inside the envelope mouth
  if (burnerGlow > 0.05) {
    c.globalCompositeOperation = 'lighter'
    stampGlow(c, spAmber, 0, r * 0.92, r * 0.78, burnerGlow * 0.84)
    c.fillStyle = `rgba(255, 220, 130, ${Math.min(0.85, burnerGlow * 0.9)})`
    c.beginPath()
    c.ellipse(0, r * 1.02, r * 0.16, r * 0.09, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
  c.restore()
}

function drawSunsetSailboat(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
) {
  const bob = Math.sin(t * 1.85) * 2.1 * scale
  const tilt = Math.sin(t * 1.4) * 0.036

  c.save()
  c.translate(x, y + bob)

  // Soft water reflection & wake ripples below the hull
  c.save()
  c.globalAlpha = 0.34
  c.fillStyle = '#180c1c'
  for (let i = 0; i < 4; i++) {
    const ry = 4 * scale + i * 3.4 * scale
    const rw = (22 - i * 3.5) * scale + Math.sin(t * 2.6 + i * 1.4) * 3 * scale
    c.fillRect(-rw * 0.5, ry, rw, 1.8 * scale)
  }
  c.globalCompositeOperation = 'lighter'
  c.strokeStyle = 'rgba(255, 206, 132, 0.42)'
  c.lineWidth = Math.max(1, 1.15 * scale)
  for (let i = 0; i < 3; i++) {
    const wakeX = -(18 + i * 13) * scale - ((t * 14) % 12) * scale
    const wakeW = (10 + i * 5) * scale
    c.globalAlpha = 0.38 - i * 0.1
    c.beginPath()
    c.moveTo(wakeX, (2.5 + i * 1.4) * scale)
    c.lineTo(wakeX - wakeW, (2.5 + i * 1.4) * scale)
    c.stroke()
  }
  c.restore()

  c.rotate(tilt)

  // Main mast & boom
  const mastH = 38 * scale
  c.strokeStyle = '#2a1626'
  c.lineWidth = Math.max(1.2, 1.7 * scale)
  c.beginPath()
  c.moveTo(0, -1 * scale)
  c.lineTo(0, -mastH)
  c.stroke()

  // Main sail (left/aft, billowing forward with warm sunset backlight)
  const billow = (3.5 + Math.sin(t * 2.2) * 0.9) * scale
  c.beginPath()
  c.moveTo(-1.2 * scale, -mastH + 2 * scale)
  c.quadraticCurveTo(-18 * scale - billow, -mastH * 0.52, -16 * scale, -7 * scale)
  c.lineTo(-1.2 * scale, -7 * scale)
  c.closePath()
  const mainSailGrad = c.createLinearGradient(-18 * scale, -mastH * 0.5, 0, -mastH * 0.5)
  mainSailGrad.addColorStop(0, '#361a2e')
  mainSailGrad.addColorStop(0.68, '#7a3b42')
  mainSailGrad.addColorStop(1, '#f4b16e')
  c.fillStyle = mainSailGrad
  c.fill()
  c.strokeStyle = 'rgba(255, 224, 166, 0.72)'
  c.lineWidth = Math.max(0.8, 0.95 * scale)
  c.stroke()

  // Foresail / jib (right/bow)
  c.beginPath()
  c.moveTo(1.2 * scale, -mastH + 5 * scale)
  c.quadraticCurveTo(13 * scale + billow * 0.7, -mastH * 0.45, 19 * scale, -6.5 * scale)
  c.lineTo(1.2 * scale, -7.5 * scale)
  c.closePath()
  const jibGrad = c.createLinearGradient(0, -mastH * 0.45, 19 * scale, -mastH * 0.45)
  jibGrad.addColorStop(0, '#f7c17c')
  jibGrad.addColorStop(0.45, '#9d4d46')
  jibGrad.addColorStop(1, '#3b1c30')
  c.fillStyle = jibGrad
  c.fill()
  c.strokeStyle = 'rgba(255, 232, 182, 0.68)'
  c.lineWidth = Math.max(0.8, 0.9 * scale)
  c.stroke()

  // Masthead fluttering pennant
  const flutter = Math.sin(t * 6.5) * 2.2 * scale
  c.fillStyle = '#ff9f68'
  c.beginPath()
  c.moveTo(0, -mastH)
  c.lineTo(-8 * scale, -mastH + 1.4 * scale + flutter)
  c.lineTo(0, -mastH + 3.2 * scale)
  c.closePath()
  c.fill()

  // Curved wooden hull
  c.beginPath()
  c.moveTo(-21 * scale, -4.5 * scale)
  c.quadraticCurveTo(0, -2.2 * scale, 24 * scale, -5.5 * scale)
  c.quadraticCurveTo(18 * scale, 3.8 * scale, 10 * scale, 4.2 * scale)
  c.lineTo(-14 * scale, 4.2 * scale)
  c.quadraticCurveTo(-19 * scale, 3.2 * scale, -21 * scale, -4.5 * scale)
  c.closePath()
  const hullGrad = c.createLinearGradient(0, -5 * scale, 0, 4.5 * scale)
  hullGrad.addColorStop(0, '#4a2333')
  hullGrad.addColorStop(0.55, '#1d0e1c')
  hullGrad.addColorStop(1, '#0e0712')
  c.fillStyle = hullGrad
  c.fill()

  // Sunset golden rim highlight along the gunwale
  c.strokeStyle = 'rgba(255, 212, 138, 0.78)'
  c.lineWidth = Math.max(0.9, 1.15 * scale)
  c.beginPath()
  c.moveTo(-20 * scale, -4.3 * scale)
  c.quadraticCurveTo(0, -2.2 * scale, 23.2 * scale, -5.3 * scale)
  c.stroke()

  // Warm glowing deck lantern
  c.save()
  c.globalCompositeOperation = 'lighter'
  stampGlow(c, spAmber, -5 * scale, -5.2 * scale, 7.5 * scale, 0.78)
  c.fillStyle = '#fff2c2'
  c.beginPath()
  c.arc(-5 * scale, -5.2 * scale, Math.max(1.2, 1.5 * scale), 0, Math.PI * 2)
  c.fill()
  c.restore()

  c.restore()
}

function drawSunsetBuoy(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
  sunSide: -1 | 1,
) {
  const s = Math.max(0.1, Math.abs(scale))
  const bob = Math.sin(t * 1.75 + 0.6) * 2.1 * s
  const tilt = Math.sin(t * 1.22 + 0.4) * 0.052 + Math.sin(t * 0.53) * 0.016
  const flash = Math.pow(Math.max(0, Math.sin(t * 2.35 + 0.4)), 16)
  const litX = sunSide * 14 * s
  const darkX = -sunSide * 14 * s

  c.save()
  c.translate(x, y + bob)

  // Submerged mooring chain and anchor shadow
  c.save()
  c.strokeStyle = 'rgba(22, 10, 30, 0.45)'
  c.lineWidth = Math.max(0.9, 1.25 * s)
  c.setLineDash([2.4 * s, 1.7 * s])
  c.beginPath()
  c.moveTo(0, 2.0 * s)
  c.quadraticCurveTo(Math.sin(t * 1.1) * 2.2 * s, 9.0 * s, Math.sin(t * 0.65) * 4.5 * s, 16.5 * s)
  c.stroke()
  c.setLineDash([])
  c.restore()

  // Ripple-broken dark & golden reflection under the buoy
  c.save()
  for (let i = 0; i < 8; i++) {
    const frac = i / 8
    const ry = (3.5 + i * 3.1) * s
    const wobble = Math.sin(t * 2.7 + i * 1.85) * (1.4 + i * 0.42) * s
    const rw = (22 - i * 1.9) * s * (0.84 + 0.16 * Math.sin(t * 3.2 + i * 0.9))
    c.globalAlpha = (1 - frac) * 0.62
    c.fillStyle = i % 3 === 1 ? 'rgba(255, 216, 162, 0.38)' : 'rgba(128, 36, 46, 0.56)'
    c.fillRect(wobble - rw * 0.5, ry, rw, Math.max(1, 1.7 * s))
  }
  c.globalCompositeOperation = 'lighter'
  // Expanding elliptical swell rings around the waterline
  for (let r = 0; r < 3; r++) {
    const phase = (((t * 0.42 + r / 3) % 1) + 1) % 1
    const rx = Math.max(0.5, (13.5 + phase * 32) * s)
    const ry = (3.1 + phase * 7.6) * s
    c.strokeStyle = `rgba(255, 194, 124, ${(1 - phase) * 0.42})`
    c.lineWidth = Math.max(0.7, (1 - phase) * 1.25 * s)
    c.beginPath()
    c.ellipse(0, 2.8 * s, rx, ry, 0, 0, Math.PI * 2)
    c.stroke()
  }
  // Dark contact shadow + warm foam collar where the hull meets the sea
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 0.34
  c.fillStyle = '#1c0d22'
  c.beginPath()
  c.ellipse(0, 2.2 * s, 12.6 * s, 2.1 * s, 0, 0, Math.PI * 2)
  c.fill()
  c.globalAlpha = 1
  c.globalCompositeOperation = 'lighter'
  c.strokeStyle = `rgba(255, 228, 180, ${0.55 + flash * 0.2})`
  c.lineWidth = Math.max(0.9, 1.25 * s)
  c.beginPath()
  c.ellipse(0, 2.6 * s, 13.8 * s, 2.8 * s, 0, Math.PI * 0.06, Math.PI * 0.94)
  c.stroke()
  c.restore()

  c.rotate(tilt)

  // Buoyant red hull drum with curved retroreflective white band
  const hullPath = () => {
    c.beginPath()
    c.moveTo(-13 * s, -3.2 * s)
    c.bezierCurveTo(-14.2 * s, -8.2 * s, -13 * s, -14.2 * s, -9.4 * s, -17.6 * s)
    c.lineTo(9.4 * s, -17.6 * s)
    c.bezierCurveTo(13 * s, -14.2 * s, 14.2 * s, -8.2 * s, 13 * s, -3.2 * s)
    c.quadraticCurveTo(0, 7.6 * s, -13 * s, -3.2 * s)
    c.closePath()
  }
  c.save()
  hullPath()
  c.clip()
  const hullGrad = c.createLinearGradient(litX, -14 * s, darkX, -2 * s)
  hullGrad.addColorStop(0, '#ffb671')
  hullGrad.addColorStop(0.24, '#e05a48')
  hullGrad.addColorStop(0.62, '#a42e3c')
  hullGrad.addColorStop(1, '#3b182e')
  c.fillStyle = hullGrad
  c.fillRect(-16 * s, -20 * s, 32 * s, 24 * s)

  // Curved white reflective band with warm sun-side sheen
  const bandGrad = c.createLinearGradient(litX, -10 * s, darkX, -8 * s)
  bandGrad.addColorStop(0, '#fff4dd')
  bandGrad.addColorStop(0.55, '#efd8c4')
  bandGrad.addColorStop(1, '#8a6470')
  c.fillStyle = bandGrad
  c.beginPath()
  c.moveTo(-15 * s, -12.4 * s)
  c.quadraticCurveTo(0, -10.0 * s, 15 * s, -12.4 * s)
  c.lineTo(15 * s, -8.2 * s)
  c.quadraticCurveTo(0, -5.8 * s, -15 * s, -8.2 * s)
  c.closePath()
  c.fill()
  // Thin dark trim lines framing the reflective band
  c.strokeStyle = 'rgba(44, 18, 40, 0.55)'
  c.lineWidth = Math.max(0.6, 0.7 * s)
  c.beginPath()
  c.moveTo(-15 * s, -12.4 * s)
  c.quadraticCurveTo(0, -10.0 * s, 15 * s, -12.4 * s)
  c.moveTo(-15 * s, -8.2 * s)
  c.quadraticCurveTo(0, -5.8 * s, 15 * s, -8.2 * s)
  c.stroke()

  // Waterline grime band + golden glint where the swell laps the hull
  const waterGrad = c.createLinearGradient(0, -4.6 * s, 0, 2 * s)
  waterGrad.addColorStop(0, 'rgba(34, 16, 38, 0)')
  waterGrad.addColorStop(1, 'rgba(20, 10, 28, 0.72)')
  c.fillStyle = waterGrad
  c.fillRect(-16 * s, -4.6 * s, 32 * s, 8.2 * s)
  c.strokeStyle = 'rgba(255, 204, 138, 0.62)'
  c.lineWidth = Math.max(0.8, 1.0 * s)
  c.beginPath()
  c.moveTo(-12.8 * s, -0.6 * s)
  c.quadraticCurveTo(0, 5.0 * s, 12.8 * s, -0.6 * s)
  c.stroke()
  c.restore()

  // Crisp backlit rim on the sun-facing side of the hull
  hullPath()
  c.strokeStyle = sunSide < 0 ? 'rgba(255, 226, 168, 0.82)' : 'rgba(214, 118, 94, 0.42)'
  c.lineWidth = Math.max(0.8, 1.05 * s)
  c.stroke()

  // Tapered shoulder collar joining hull to the lattice mast
  const collarGrad = c.createLinearGradient(litX, -20 * s, darkX, -18 * s)
  collarGrad.addColorStop(0, '#f8b178')
  collarGrad.addColorStop(0.45, '#c84742')
  collarGrad.addColorStop(1, '#4c1f34')
  c.fillStyle = collarGrad
  c.beginPath()
  c.moveTo(-9.6 * s, -17.4 * s)
  c.lineTo(-5.8 * s, -22.5 * s)
  c.lineTo(5.8 * s, -22.5 * s)
  c.lineTo(9.6 * s, -17.4 * s)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(255, 214, 156, 0.42)'
  c.lineWidth = Math.max(0.6, 0.75 * s)
  c.stroke()

  // Red-and-white banded tapered tower with metal clamps
  const towerSegments: [number, number, string, string][] = [
    [-22.5, -28.4, '#fff1dc', '#8a6270'],
    [-28.4, -34.3, '#f06a52', '#4b1d34'],
    [-34.3, -40.2, '#fff1dc', '#8a6270'],
    [-40.2, -45.0, '#d94b44', '#431b30'],
  ]
  for (const [y0, y1, litCol, darkCol] of towerSegments) {
    const w0 = 5.8 + ((y0 + 22.5) / 22.5) * 2.5
    const w1 = 5.8 + ((y1 + 22.5) / 22.5) * 2.5
    const segGrad = c.createLinearGradient(sunSide * w0 * s, 0, -sunSide * w0 * s, 0)
    segGrad.addColorStop(0, litCol)
    segGrad.addColorStop(0.52, litCol)
    segGrad.addColorStop(1, darkCol)
    c.fillStyle = segGrad
    c.beginPath()
    c.moveTo(-w0 * s, y0 * s)
    c.lineTo(w0 * s, y0 * s)
    c.lineTo(w1 * s, y1 * s)
    c.lineTo(-w1 * s, y1 * s)
    c.closePath()
    c.fill()
    c.strokeStyle = 'rgba(46, 20, 38, 0.52)'
    c.lineWidth = Math.max(0.5, 0.65 * s)
    c.beginPath()
    c.moveTo(-w0 * s, y0 * s)
    c.lineTo(w0 * s, y0 * s)
    c.stroke()
  }
  // Sun-facing metallic rim light running up the tower
  c.strokeStyle = `rgba(255, 224, 170, ${0.55 + flash * 0.25})`
  c.lineWidth = Math.max(0.7, 0.9 * s)
  c.beginPath()
  c.moveTo(sunSide * 5.7 * s, -22.5 * s)
  c.lineTo(sunSide * 3.3 * s, -45 * s)
  c.stroke()

  // Diagonal lattice bracing & small identification plate
  c.strokeStyle = 'rgba(52, 24, 44, 0.62)'
  c.lineWidth = Math.max(0.6, 0.8 * s)
  c.beginPath()
  c.moveTo(-8.5 * s, -18 * s)
  c.lineTo(-4.9 * s, -30 * s)
  c.moveTo(8.5 * s, -18 * s)
  c.lineTo(4.9 * s, -30 * s)
  c.stroke()
  c.fillStyle = 'rgba(246, 232, 210, 0.8)'
  c.fillRect(-3.2 * s, -32.8 * s, 6.4 * s, 3.6 * s)
  c.fillStyle = 'rgba(62, 30, 48, 0.7)'
  c.fillRect(-2.2 * s, -31.7 * s, 4.4 * s, 0.7 * s)
  c.fillRect(-1.7 * s, -30.4 * s, 3.4 * s, 0.6 * s)

  // Tilted solar panel + radar reflector on the shaded flank
  const panelSide = -sunSide
  c.save()
  c.translate(panelSide * 6.4 * s, -34.6 * s)
  c.rotate(panelSide * 0.42)
  const panelGrad = c.createLinearGradient(0, -6 * s, 0, 3 * s)
  panelGrad.addColorStop(0, '#5a5578')
  panelGrad.addColorStop(0.5, '#28304f')
  panelGrad.addColorStop(1, '#16203a')
  c.fillStyle = panelGrad
  c.fillRect(-3.6 * s, -6 * s, 7.2 * s, 9 * s)
  c.strokeStyle = 'rgba(214, 224, 248, 0.55)'
  c.lineWidth = Math.max(0.5, 0.6 * s)
  c.strokeRect(-3.6 * s, -6 * s, 7.2 * s, 9 * s)
  c.beginPath()
  c.moveTo(-3.6 * s, -3 * s)
  c.lineTo(3.6 * s, -3 * s)
  c.moveTo(-3.6 * s, 0)
  c.lineTo(3.6 * s, 0)
  c.moveTo(0, -6 * s)
  c.lineTo(0, 3 * s)
  c.stroke()
  c.restore()

  // Top service platform with guard posts
  c.fillStyle = '#4b2338'
  c.beginPath()
  c.ellipse(0, -44.8 * s, 6.4 * s, 1.7 * s, 0, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = 'rgba(255, 208, 152, 0.62)'
  c.lineWidth = Math.max(0.6, 0.75 * s)
  c.stroke()
  c.strokeStyle = 'rgba(236, 198, 166, 0.66)'
  c.beginPath()
  for (const gx of [-5.2, -2.6, 0, 2.6, 5.2]) {
    c.moveTo(gx * s, -44.8 * s)
    c.lineTo(gx * s * 0.9, -48.2 * s)
  }
  c.moveTo(-5.2 * s, -48.2 * s)
  c.lineTo(5.2 * s, -48.2 * s)
  c.stroke()

  // Flashing amber beacon lantern with glass housing and warm halo
  c.fillStyle = '#2e182c'
  c.fillRect(-2.9 * s, -48.6 * s, 5.8 * s, 1.5 * s)
  const lampGrad = c.createLinearGradient(-2.2 * s, -54 * s, 2.2 * s, -48.6 * s)
  lampGrad.addColorStop(0, `rgba(255, 244, 198, ${0.72 + flash * 0.28})`)
  lampGrad.addColorStop(0.55, `rgba(255, 184, 92, ${0.66 + flash * 0.34})`)
  lampGrad.addColorStop(1, 'rgba(216, 104, 58, 0.72)')
  c.fillStyle = lampGrad
  c.fillRect(-2.3 * s, -54 * s, 4.6 * s, 5.4 * s)
  c.strokeStyle = 'rgba(255, 232, 182, 0.78)'
  c.lineWidth = Math.max(0.5, 0.65 * s)
  c.strokeRect(-2.3 * s, -54 * s, 4.6 * s, 5.4 * s)

  // Conical weather cap, antenna mast and tip bead
  c.fillStyle = '#57243a'
  c.beginPath()
  c.moveTo(-3.4 * s, -54 * s)
  c.lineTo(0, -57 * s)
  c.lineTo(3.4 * s, -54 * s)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(255, 206, 150, 0.55)'
  c.stroke()
  c.strokeStyle = '#d8c4b4'
  c.lineWidth = Math.max(0.6, 0.8 * s)
  c.beginPath()
  c.moveTo(0, -57 * s)
  c.lineTo(0, -63.5 * s)
  c.stroke()
  c.fillStyle = '#ff9d72'
  c.beginPath()
  c.arc(0, -63.8 * s, Math.max(0.8, 1.15 * s), 0, Math.PI * 2)
  c.fill()

  // Additive beacon bloom + broken light streak on the water below
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = 1
  const haloR = (17 + flash * 30) * s
  const halo = c.createRadialGradient(0, -51.4 * s, 0.5 * s, 0, -51.4 * s, haloR)
  halo.addColorStop(0, `rgba(255, 246, 208, ${0.42 + flash * 0.55})`)
  halo.addColorStop(0.28, `rgba(255, 186, 96, ${0.18 + flash * 0.44})`)
  halo.addColorStop(1, 'rgba(255, 140, 70, 0)')
  c.fillStyle = halo
  c.beginPath()
  c.arc(0, -51.4 * s, haloR, 0, Math.PI * 2)
  c.fill()

  // Broken golden beacon shimmer on the water (always faint, brightens on flash)
  for (let i = 0; i < 5; i++) {
    const ry = (7 + i * 4.4) * s
    const rw = (4.5 + i * 2.2) * s * (0.8 + 0.2 * Math.sin(t * 4.0 + i))
    const wx = Math.sin(t * 2.8 + i * 1.7) * 2.2 * s
    c.globalAlpha = (0.10 + flash * 0.46) * (1 - i * 0.15)
    c.fillStyle = '#ffd492'
    c.fillRect(wx - rw * 0.5, ry, rw, Math.max(0.8, 1.15 * s))
  }
  if (flash > 0.02) {
    // Four-point lens sparkle at peak flash
    c.globalAlpha = flash * 0.78
    c.strokeStyle = '#fff4d0'
    c.lineWidth = Math.max(0.7, 0.9 * s)
    const sp = (5 + flash * 9) * s
    c.beginPath()
    c.moveTo(-sp, -51.4 * s)
    c.lineTo(sp, -51.4 * s)
    c.moveTo(0, -51.4 * s - sp * 1.15)
    c.lineTo(0, -51.4 * s + sp * 1.15)
    c.stroke()
  }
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

  // Sunset sailboat cruising across the golden ocean reflection
  const boatProgress = ((0.44 + t * 0.0055) % 0.44) + 0.28 // gently loops across 0.28..0.72 of panorama
  const baseBoatX = boatProgress * sceneW - offsetX + px * 0.35
  const baseBoatY = horizonY + (h - horizonY) * 0.23 + py * 0.2
  const boatPush = 1 + warpCurve * 0.65
  const boatX = sunX + (baseBoatX - sunX) * boatPush
  const boatY = vanishY + (baseBoatY - vanishY) * boatPush
  const boatScale = Math.max(0.75, minDim / 520) * (1 + warpCurve * 0.55)

  // Perturb real-time 2D wave-equation ocean at the sailboat's bow & stern wake!
  if (!isMobileDevice() && boatX > 10 && boatX < w - 10 && h > horizonY + 12) {
    ensureWaterPhysics()
    const gx = (boatX / w) * RIPPLE_W
    const gy = Math.max(2, Math.min(RIPPLE_H - 3, ((boatY - horizonY) / (h - horizonY)) * RIPPLE_H))
    dropWaterRipple(gx - 2.5, gy + 0.5, 115, 1)
    dropWaterRipple(gx + 2.2, gy, 90, 1)
  }
  stepAndDrawWaterPhysics(c, w, h, horizonY, t, 'journey')

  if (boatX > -120 && boatX < w + 120) {
    drawSunsetSailboat(c, boatX, boatY, boatScale, t)
  }

  // Foreground navigation buoy bobbing in the warm swell, with flashing beacon
  const buoyBaseX = w * 0.78 + px * 0.45
  const buoyBaseY = horizonY + (h - horizonY) * 0.54 + py * 0.25
  const buoyPush = 1 + warpCurve * 0.65
  const buoyX = sunX + (buoyBaseX - sunX) * buoyPush
  const buoyY = vanishY + (buoyBaseY - vanishY) * buoyPush
  const buoyScale = Math.max(0.72, minDim / 520) * (1 + warpCurve * 0.55)
  if (buoyX > -80 && buoyX < w + 80) {
    drawSunsetBuoy(c, buoyX, buoyY, buoyScale, t, buoyX < sunX ? 1 : -1)
  }

  for (let i = 0; i < balloons.length; i++) {
    const b = balloons[i]!
    const baseBx = (((b.x + t * b.speedX * (0.75 + energy * 0.35)) % 1.24) - 0.12) * sceneW - offsetX + px * b.scale * 0.5
    const baseBy = b.y * h + Math.sin(t * 0.65 + b.bobPhase) * 9 * b.scale + py * b.scale * 0.45
    // Push balloons radially outward & scale up as the camera rushes forward past them
    const push = 1 + warpCurve * 0.72 * b.scale
    const bx = sunX + (baseBx - sunX) * push
    const by = vanishY + (baseBy - vanishY) * push
    if (bx < -120 || bx > w + 120) continue
    const r = Math.max(11, minDim * 0.064 * b.scale * (1 + warpCurve * 0.48 * b.scale))
    const burner = Math.min(1, Math.max(0, Math.sin(t * 1.1 + b.bobPhase * 2) - 0.35) / 0.65 + warpProgress * 0.55)
    drawRealisticBalloon(c, bx, by, r, b.palette, burner, bx < sunX ? 1 : -1)
  }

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
  const toothH = Math.max(3, r * 0.14)
  const outerR = r + toothH * 0.55
  const rootR = r - toothH * 0.45
  const rimInnerR = rootR * 0.78
  const hubR = rootR * 0.24
  const step = (Math.PI * 2) / teeth

  c.save()
  c.translate(cx, cy)
  c.rotate(angle)
  c.globalAlpha = alpha
  c.strokeStyle = '#ffd98a'
  c.fillStyle = 'rgba(255, 208, 118, 0.14)'
  c.lineWidth = lineWidth
  c.lineJoin = 'round'

  // Gear toothed outer contour
  c.beginPath()
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step
    const a1 = a0 + step * 0.18
    const a2 = a0 + step * 0.44
    const a3 = a0 + step * 0.62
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

  // Inner cutout ring & hub
  c.beginPath()
  c.arc(0, 0, rimInnerR, 0, Math.PI * 2)
  c.stroke()

  c.beginPath()
  c.arc(0, 0, hubR, 0, Math.PI * 2)
  c.fillStyle = 'rgba(255, 224, 152, 0.24)'
  c.fill()
  c.stroke()

  // Center axle pin
  c.beginPath()
  c.arc(0, 0, Math.max(1.5, hubR * 0.38), 0, Math.PI * 2)
  c.fillStyle = '#fff0c4'
  c.fill()

  // Spokes connecting hub to inner rim
  c.beginPath()
  for (let s = 0; s < spokes; s++) {
    const sa = (s / spokes) * Math.PI * 2
    const cosA = Math.cos(sa)
    const sinA = Math.sin(sa)
    c.moveTo(cosA * hubR, sinA * hubR)
    c.lineTo(cosA * rimInnerR, sinA * rimInnerR)
  }
  c.stroke()

  c.restore()
}

function renderHistoryLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  const px = smoothPx * 12
  const py = smoothPy * 8

  c.save()
  c.globalCompositeOperation = 'lighter'

  // Celestial interlocking time gears above the Acropolis temple
  const gearCenterX = sceneW * 0.5 - offsetX + px * 0.32
  const gearCenterY = h * 0.32 + py * 0.22
  const baseUnit = Math.min(sceneW, h)
  const mainR = baseUnit * 0.145 * (1 + warpProgress * 0.12)
  const gearAlpha = Math.min(0.95, 0.24 + energy * 0.24 + warpProgress * 0.44)
  const mainAngle = gearPhase

  if (gearCenterX > -baseUnit * 0.45 && gearCenterX < w + baseUnit * 0.45) {
    // Soft golden core halo behind the clockwork (intensifies during click warp)
    stampGlow(
      c,
      spGold,
      gearCenterX,
      gearCenterY,
      mainR * (2.1 + warpProgress * 1.6),
      Math.min(0.95, 0.14 + energy * 0.14 + warpProgress * 0.42),
    )

    // Expanding golden time-vortex ripples & radial speed streaks during warp transition
    if (warpProgress > 0.02) {
      c.save()
      c.translate(gearCenterX, gearCenterY)
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const wave = (warpProgress * 1.4 + rIdx * 0.33) % 1
        const ringR = mainR * (0.9 + wave * 3.2)
        c.strokeStyle = '#ffe59e'
        c.globalAlpha = (1 - wave) * warpProgress * 0.52
        c.lineWidth = 1.6 + (1 - wave) * 1.4
        c.beginPath()
        c.arc(0, 0, ringR, 0, Math.PI * 2)
        c.stroke()
      }
      c.strokeStyle = '#ffd98a'
      c.lineWidth = 1.2
      for (let sIdx = 0; sIdx < 16; sIdx++) {
        const sa = (sIdx / 16) * Math.PI * 2 + dialPhase * 0.6
        const rStart = mainR * (1.5 + (sIdx % 3) * 0.25)
        const rEnd = rStart + baseUnit * (0.12 + warpProgress * 0.26)
        c.globalAlpha = warpProgress * (0.18 + (sIdx % 2) * 0.14)
        c.beginPath()
        c.moveTo(Math.cos(sa) * rStart, Math.sin(sa) * rStart)
        c.lineTo(Math.cos(sa) * rEnd, Math.sin(sa) * rEnd)
        c.stroke()
      }
      c.restore()
    }

    // Outer slow-rotating celestial dial ring with ticks & ancient orbital arcs
    const dialR = baseUnit * 0.25 * (1 + warpProgress * 0.08)
    c.save()
    c.translate(gearCenterX, gearCenterY)
    c.rotate(-dialPhase)
    c.strokeStyle = '#ffdf9a'
    c.globalAlpha = gearAlpha * 0.72
    c.lineWidth = 1.1 + warpProgress * 0.5
    c.beginPath()
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const major = i % 6 === 0
      const rIn = dialR * (major ? 0.89 : 0.94)
      c.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn)
      c.lineTo(Math.cos(a) * dialR, Math.sin(a) * dialR)
    }
    c.stroke()

    // Outer celestial star-trail arcs
    c.strokeStyle = '#ffd17a'
    c.globalAlpha = gearAlpha * 0.45
    c.lineWidth = 1.0
    for (let arcIdx = 0; arcIdx < 3; arcIdx++) {
      const ar = dialR * (1.1 + arcIdx * 0.11)
      const aStart = arcIdx * 2.1 + dialPhase * (arcIdx % 2 === 0 ? 1.4 : -0.9)
      c.beginPath()
      c.arc(0, 0, ar, aStart, aStart + 1.15)
      c.stroke()
    }
    c.restore()

    // 1. Main central chronometer gear (18 teeth, clockwise)
    drawTimeGear(c, gearCenterX, gearCenterY, mainR, 18, mainAngle, 6, gearAlpha, 1.35 + warpProgress * 0.4)

    // Clock hands inside main gear
    c.save()
    c.translate(gearCenterX, gearCenterY)
    c.strokeStyle = '#ffefc2'
    c.lineCap = 'round'
    c.globalAlpha = Math.min(1, gearAlpha * 1.15)
    // Hour hand
    c.lineWidth = 1.8
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(Math.cos(mainAngle * 0.5 - Math.PI / 2) * mainR * 0.42, Math.sin(mainAngle * 0.5 - Math.PI / 2) * mainR * 0.42)
    c.stroke()
    // Minute hand
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(Math.cos(mainAngle * 2.4 - Math.PI / 2) * mainR * 0.66, Math.sin(mainAngle * 2.4 - Math.PI / 2) * mainR * 0.66)
    c.stroke()
    c.restore()

    // 2. Upper-right meshing gear (10 teeth, counter-clockwise)
    const subR1 = mainR * 0.55
    const dist1 = mainR + subR1
    const ang1 = -0.62
    const gx1 = gearCenterX + Math.cos(ang1) * dist1
    const gy1 = gearCenterY + Math.sin(ang1) * dist1
    drawTimeGear(c, gx1, gy1, subR1, 10, -mainAngle * (18 / 10) + 0.31, 4, gearAlpha * 0.9, 1.2)
    stampGlow(c, spAmber, gx1, gy1, subR1 * 1.4, 0.1 + energy * 0.1 + warpProgress * 0.25)

    // 3. Lower-left meshing gear (12 teeth, counter-clockwise)
    const subR2 = mainR * 0.64
    const dist2 = mainR + subR2
    const ang2 = 2.48
    const gx2 = gearCenterX + Math.cos(ang2) * dist2
    const gy2 = gearCenterY + Math.sin(ang2) * dist2
    drawTimeGear(c, gx2, gy2, subR2, 12, -mainAngle * (18 / 12) + 0.15, 5, gearAlpha * 0.88, 1.2)

    // 4. Escapement mini-gear meshing with lower-left gear (8 teeth, clockwise)
    const subR3 = mainR * 0.34
    const dist3 = subR2 + subR3
    const ang3 = 3.55
    const gx3 = gx2 + Math.cos(ang3) * dist3
    const gy3 = gy2 + Math.sin(ang3) * dist3
    drawTimeGear(c, gx3, gy3, subR3, 8, mainAngle * (18 / 8), 4, gearAlpha * 0.78, 1.05)
  }

  c.fillStyle = '#ffd584'
  for (let i = -2; i <= 2; i++) {
    const spread = i * 0.19 + Math.sin(t * 0.22 + i) * 0.035
    const originX = sceneW * 0.5 - offsetX + px * 0.35
    const xEnd = originX + Math.sin(spread) * h * 1.35
    const beamW = Math.min(sceneW, h) * 0.12
    c.globalAlpha = (0.028 + energy * 0.024) * (0.75 + 0.25 * Math.sin(t * 0.6 + i))
    c.beginPath()
    c.moveTo(originX - beamW * 0.18, -h * 0.1)
    c.lineTo(originX + beamW * 0.18, -h * 0.1)
    c.lineTo(xEnd + beamW, h * 1.08)
    c.lineTo(xEnd - beamW, h * 1.08)
    c.closePath()
    c.fill()
  }

  for (let i = 0; i < brazierCoords.length; i++) {
    const br = brazierCoords[i]!
    const bx = br.x - offsetX
    if (bx < -40 || bx > w + 40) continue
    const flick = 0.72 + 0.28 * Math.sin(t * 8.5 + i * 2.3) * Math.cos(t * 5.1 + i)
    stampGlow(c, spAmber, bx, br.y - 3, 28 * flick, 0.68 * flick)
    stampGlow(c, spGold, bx, br.y - 5, 11 * flick, 0.92 * flick)
    // Rising fiery embers drifting upward from each bronze brazier
    for (let e = 0; e < 5; e++) {
      const ep = (t * (0.42 + e * 0.09) + i * 0.4 + e * 0.21) % 1
      const ex = bx + Math.sin(t * 3.2 + e * 2.1 + i) * (4 + ep * 14)
      const ey = br.y - 6 - ep * 64
      const eAlpha = (1 - ep) * 0.85
      stampGlow(c, e % 2 === 0 ? spAmber : spCrimson, ex, ey, (1 - ep * 0.6) * 4.2, eAlpha)
    }
  }

  for (let i = 0; i < 8; i++) {
    const p = particles[i]!
    const lx = (((p.x + Math.sin(t * 0.32 + p.phase) * 0.04) % 1) + 1) % 1 * sceneW - offsetX + px * 0.35
    const ly = (((p.y - t * (0.014 + p.vy * 0.22)) % 1) + 1) % 1 * h * 0.78 + py * 0.25
    const s = 2.6 + p.size * 1.5
    stampGlow(c, spAmber, lx, ly, s * 3.8, 0.42 + energy * 0.22)
    c.globalAlpha = 0.88
    c.fillStyle = '#ffe7a8'
    c.fillRect(lx - s * 0.55, ly - s * 0.75, s * 1.1, s * 1.4)
  }

  for (let i = 8; i < Math.min(36, particles.length); i++) {
    const p = particles[i]!
    const x = (((p.x + Math.sin(t * 0.55 + p.phase) * p.sway) % 1) + 1) % 1 * sceneW - offsetX + px * 0.4
    const y = (((p.y - t * p.vy * 0.38) % 1) + 1) % 1 * h
    const fl = 0.4 + 0.6 * Math.sin(t * 2.4 + p.phase)
    stampGlow(c, spGold, x, y, p.size * 2.4, p.alpha * fl * 0.72)
  }

  c.restore()

  // Interactive Curl vector-field golden time-sand vortex (reacts to mouse!)
  stepAndDrawFlowField(c, w, h, t, 'history')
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

    // Sunset sailboat gliding on the GPU shimmering ocean
    const boatProgress = ((0.44 + t * 0.0055) % 0.44) + 0.28
    const baseBoatX = boatProgress * sceneW - offsetX + px * 0.35
    const baseBoatY = horizonY + (h - horizonY) * 0.23 + py * 0.2
    const boatPush = 1 + warpCurve * 0.65
    const boatX = sunX + (baseBoatX - sunX) * boatPush
    const boatY = vanishY + (baseBoatY - vanishY) * boatPush
    const boatScale = Math.max(0.75, minDim / 520) * (1 + warpCurve * 0.55)
    if (boatX > -120 && boatX < w + 120) {
      drawSunsetSailboat(c, boatX, boatY, boatScale, t)
    }

    // Foreground navigation buoy bobbing on the GPU-shimmering ocean
    const buoyBaseX = w * 0.78 + px * 0.45
    const buoyBaseY = horizonY + (h - horizonY) * 0.54 + py * 0.25
    const buoyPush = 1 + warpCurve * 0.65
    const buoyX = sunX + (buoyBaseX - sunX) * buoyPush
    const buoyY = vanishY + (buoyBaseY - vanishY) * buoyPush
    const buoyScale = Math.max(0.72, minDim / 520) * (1 + warpCurve * 0.55)
    if (buoyX > -80 && buoyX < w + 80) {
      drawSunsetBuoy(c, buoyX, buoyY, buoyScale, t, buoyX < sunX ? 1 : -1)
    }

    // Hot-air balloons drifting & rushing past during click warp
    for (let i = 0; i < balloons.length; i++) {
      const b = balloons[i]!
      const baseBx = (((b.x + t * b.speedX * (0.75 + energy * 0.35)) % 1.24) - 0.12) * sceneW - offsetX + px * b.scale * 0.5
      const baseBy = b.y * h + Math.sin(t * 0.65 + b.bobPhase) * 9 * b.scale + py * b.scale * 0.45
      const push = 1 + warpCurve * 0.72 * b.scale
      const bx = sunX + (baseBx - sunX) * push
      const by = vanishY + (baseBy - vanishY) * push
      if (bx < -120 || bx > w + 120) continue
      const r = Math.max(11, minDim * 0.064 * b.scale * (1 + warpCurve * 0.48 * b.scale))
      const burner = Math.min(1, Math.max(0, Math.sin(t * 1.1 + b.bobPhase * 2) - 0.35) / 0.65 + warpProgress * 0.55)
      drawRealisticBalloon(c, bx, by, r, b.palette, burner, bx < sunX ? 1 : -1)
    }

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
    // Classical Parthenon marble temple + cypresses + braziers over the cosmic nebula & Acropolis hill
    drawParthenonTemple(c, sceneW, h, offsetX)
    // Interlocking golden clockwork time gears + flickering brazier flames + time-sand vortex
    renderHistoryLive(c, w, h, t, offsetX)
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
