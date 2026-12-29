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
  }>(),
  {
    active: false,
    pointerX: 0,
    pointerY: 0,
    warp: false,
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
    { x: 0.26, y: 0.32, scale: 1.05, speedX: 0.007 },
    { x: 0.68, y: 0.25, scale: 0.85, speedX: 0.0055 },
    { x: 0.48, y: 0.42, scale: 0.62, speedX: 0.0045 },
    { x: 0.78, y: 0.46, scale: 0.48, speedX: 0.0038 },
    { x: 0.16, y: 0.48, scale: 0.54, speedX: 0.0042 },
    { x: 0.38, y: 0.22, scale: 0.42, speedX: 0.0032 },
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
  // SCENE 2: TECHNOLOGY — Ultra-Detailed Cyber Metropolis Skyline & Cable-Stayed Bay Bridge
  // --------------------------------------------------------------------------
  if (props.theme === 'technology') {
    const horizonY = h * 0.72
    const sky = c.createLinearGradient(0, 0, 0, horizonY)
    sky.addColorStop(0, '#020612')
    sky.addColorStop(0.38, '#061530')
    sky.addColorStop(0.75, '#0d2a5c')
    sky.addColorStop(1, '#15427d')
    c.fillStyle = sky
    c.fillRect(0, 0, w, horizonY)

    // Atmospheric twilight city-haze dome
    const dome = c.createRadialGradient(w * 0.5, horizonY, 12, w * 0.5, horizonY, Math.max(w, h) * 0.65)
    dome.addColorStop(0, 'rgba(56, 224, 255, 0.42)')
    dome.addColorStop(0.4, 'rgba(59, 130, 246, 0.18)')
    dome.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = dome
    c.fillRect(0, 0, w, horizonY)

    // Soft distant night clouds catching cyan-violet city glow
    paintCloudBank(c, w * 0.25, h * 0.22, w * 0.22, h * 0.036, 'rgba(96, 185, 255, 0.16)', 'rgba(12, 28, 62, 0.18)')
    paintCloudBank(c, w * 0.74, h * 0.26, w * 0.24, h * 0.04, 'rgba(129, 140, 248, 0.18)', 'rgba(12, 24, 58, 0.18)')

    // Layer 1: Sparse distant hazy skyline silhouettes (breathing room in the night sky)
    const distantSpecs: [number, number, number, 'glass' | 'stepped'][] = [
      [0.1, 0.042, 0.22, 'glass'],
      [0.24, 0.038, 0.25, 'stepped'],
      [0.41, 0.04, 0.27, 'glass'],
      [0.57, 0.042, 0.26, 'stepped'],
      [0.77, 0.044, 0.23, 'glass'],
      [0.89, 0.04, 0.19, 'stepped'],
    ]
    for (const [dx, dw, dh, dstyle] of distantSpecs) {
      paintDetailedTower(
        c,
        rng,
        dx * w,
        horizonY,
        dw * w,
        dh * h,
        dstyle,
        '#0c264d',
        '#071836',
        'rgba(110, 195, 255, 0.26)',
        'rgba(125, 211, 252, 0.22)',
        0.3,
      )
    }

    // Layer 2: Iconic Hero Landmark Towers in the center
    // 2a. Central Supertall Diagrid Megatower
    const heroW = Math.max(46, w * 0.07)
    const heroH = h * 0.5
    const heroX = w * 0.5 - heroW * 0.5
    paintDetailedTower(
      c,
      rng,
      heroX,
      horizonY,
      heroW,
      heroH,
      'diagrid',
      '#123466',
      '#071936',
      'rgba(135, 238, 255, 0.62)',
      'rgba(125, 249, 255, 0.65)',
      1.0,
    )
    const spireTop = horizonY - heroH - h * 0.11
    c.strokeStyle = 'rgba(186, 245, 255, 0.8)'
    c.lineWidth = 1.8
    c.beginPath()
    c.moveTo(w * 0.5 - 4, horizonY - heroH)
    c.lineTo(w * 0.5 - 4, spireTop)
    c.moveTo(w * 0.5 + 4, horizonY - heroH)
    c.lineTo(w * 0.5 + 4, spireTop + 14)
    c.stroke()
    beaconCoords.push({ x: w * 0.5 - 4, y: spireTop, phase: 0.4, red: false })
    beaconCoords.push({ x: w * 0.5 + 4, y: spireTop + 14, phase: 2.1, red: true })

    // 2b. Twin Skybridge Towers (left-center)
    const twinW = Math.max(30, w * 0.044)
    const twinH = h * 0.38
    const twinX1 = w * 0.31 - twinW
    const twinX2 = w * 0.31 + twinW * 0.55
    paintDetailedTower(c, rng, twinX1, horizonY, twinW, twinH, 'glass', '#0e2c57', '#061530', 'rgba(125, 232, 255, 0.55)', 'rgba(96, 224, 255, 0.52)', 0.9)
    paintDetailedTower(c, rng, twinX2, horizonY, twinW, twinH * 0.94, 'glass', '#0e2c57', '#061530', 'rgba(125, 232, 255, 0.55)', 'rgba(96, 224, 255, 0.52)', 0.9)
    const skywayY = horizonY - twinH * 0.68
    c.fillStyle = '#081b3b'
    c.fillRect(twinX1 + twinW - 2, skywayY, twinX2 - (twinX1 + twinW) + 4, 11)
    c.fillStyle = 'rgba(125, 249, 255, 0.82)'
    c.fillRect(twinX1 + twinW, skywayY + 4, twinX2 - (twinX1 + twinW), 2.8)

    // 2c. Slanted Futuristic Blade Tower (right-center)
    const bladeW = Math.max(36, w * 0.056)
    const bladeH = h * 0.42
    paintDetailedTower(c, rng, w * 0.65, horizonY, bladeW, bladeH, 'slanted', '#103161', '#061734', 'rgba(147, 235, 255, 0.58)', 'rgba(125, 249, 255, 0.6)', 0.95)

    // Layer 3: Just 3 well-spaced foreground flank towers
    const flankSpecs: [number, number, number, 'glass' | 'stepped' | 'slanted'][] = [
      [0.14, 0.048, 0.29, 'stepped'],
      [0.75, 0.048, 0.3, 'stepped'],
      [0.85, 0.046, 0.22, 'glass'],
    ]
    for (const [fx, fw, fh, fstyle] of flankSpecs) {
      paintDetailedTower(
        c,
        rng,
        fx * w,
        horizonY,
        fw * w,
        fh * h,
        fstyle,
        '#091e3e',
        '#030c1e',
        'rgba(145, 238, 255, 0.56)',
        'rgba(96, 220, 255, 0.44)',
        0.8,
      )
    }

    // Illuminated Cable-Stayed Bay Bridge Highway in foreground
    const bridgeDeckY = horizonY - h * 0.032
    const pylon1X = w * 0.28
    const pylon2X = w * 0.72
    const pylonTopY = horizonY - h * 0.165
    c.strokeStyle = 'rgba(165, 235, 255, 0.6)'
    c.lineWidth = 2.6
    c.beginPath()
    c.moveTo(pylon1X, horizonY)
    c.lineTo(pylon1X, pylonTopY)
    c.moveTo(pylon2X, horizonY)
    c.lineTo(pylon2X, pylonTopY)
    c.stroke()
    c.strokeStyle = 'rgba(125, 224, 255, 0.26)'
    c.lineWidth = 0.9
    for (let k = 1; k <= 6; k++) {
      const span = k * w * 0.026
      c.beginPath()
      c.moveTo(pylon1X, pylonTopY + k * 5)
      c.lineTo(pylon1X - span, bridgeDeckY)
      c.moveTo(pylon1X, pylonTopY + k * 5)
      c.lineTo(pylon1X + span, bridgeDeckY)
      c.moveTo(pylon2X, pylonTopY + k * 5)
      c.lineTo(pylon2X - span, bridgeDeckY)
      c.moveTo(pylon2X, pylonTopY + k * 5)
      c.lineTo(pylon2X + span, bridgeDeckY)
      c.stroke()
    }
    // Solid dark highway deck + illuminated twin guardrails & dashed center lane
    c.strokeStyle = '#071326'
    c.lineWidth = 10
    c.beginPath()
    c.moveTo(0, bridgeDeckY + 5)
    c.quadraticCurveTo(w * 0.5, bridgeDeckY - 6, w, bridgeDeckY + 5)
    c.stroke()

    c.strokeStyle = 'rgba(125, 235, 255, 0.52)'
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(0, bridgeDeckY + 0.5)
    c.quadraticCurveTo(w * 0.5, bridgeDeckY - 10.5, w, bridgeDeckY + 0.5)
    c.stroke()

    c.strokeStyle = 'rgba(96, 185, 255, 0.35)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(0, bridgeDeckY + 9.5)
    c.quadraticCurveTo(w * 0.5, bridgeDeckY - 1.5, w, bridgeDeckY + 9.5)
    c.stroke()

    c.save()
    c.setLineDash([8, 10])
    c.strokeStyle = 'rgba(255, 230, 165, 0.28)'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(0, bridgeDeckY + 5)
    c.quadraticCurveTo(w * 0.5, bridgeDeckY - 6, w, bridgeDeckY + 5)
    c.stroke()
    c.restore()

    // Reflective dark bay water below horizonY
    const bay = c.createLinearGradient(0, horizonY, 0, h)
    bay.addColorStop(0, '#0a264d')
    bay.addColorStop(0.38, '#04142c')
    bay.addColorStop(1, '#010612')
    c.fillStyle = bay
    c.fillRect(0, horizonY, w, h - horizonY)

    // Vertical smeared neon reflections of the skyline in the bay water
    for (let i = 0; i < 48; i++) {
      const rx = rng() * w
      const rw = 4 + rng() * 18
      const rh = (0.06 + rng() * 0.22) * h
      const refGrad = c.createLinearGradient(rx, horizonY, rx, horizonY + rh)
      const col = rng() > 0.72 ? 'rgba(255, 210, 130,' : rng() > 0.32 ? 'rgba(56, 224, 255,' : 'rgba(129, 140, 248,'
      refGrad.addColorStop(0, `${col} 0.34)`)
      refGrad.addColorStop(1, `${col} 0)`)
      c.fillStyle = refGrad
      c.fillRect(rx, horizonY + 1, rw, rh)
    }

    c.fillStyle = 'rgba(186, 245, 255, 0.56)'
    c.fillRect(0, horizonY, w, 1.5)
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

    c.fillStyle = '#fff9e6'
    c.beginPath()
    c.arc(sunX, sunY, sunR, 0, Math.PI * 2)
    c.fill()

    paintCloudBank(c, w * 0.24, h * 0.26, w * 0.2, h * 0.045, 'rgba(255, 198, 150, 0.45)', 'rgba(88, 48, 92, 0.35)')
    paintCloudBank(c, w * 0.76, h * 0.3, w * 0.22, h * 0.05, 'rgba(255, 212, 155, 0.5)', 'rgba(98, 52, 90, 0.35)')
    paintCloudBank(c, w * 0.48, h * 0.16, w * 0.16, h * 0.032, 'rgba(255, 185, 160, 0.32)', 'rgba(54, 42, 88, 0.25)')
    paintCloudBank(c, w * 0.16, h * 0.54, w * 0.24, h * 0.038, 'rgba(255, 220, 145, 0.58)', 'rgba(180, 92, 85, 0.38)')
    paintCloudBank(c, w * 0.84, h * 0.56, w * 0.22, h * 0.036, 'rgba(255, 225, 150, 0.55)', 'rgba(170, 86, 82, 0.36)')

    const drawHeadland = (pts: [number, number][], fill: string) => {
      c.beginPath()
      pts.forEach(([px, py], idx) => {
        if (idx === 0) c.moveTo(px * w, py * h)
        else c.lineTo(px * w, py * h)
      })
      c.closePath()
      c.fillStyle = fill
      c.fill()
    }
    drawHeadland([[0, 0.71], [0, 0.62], [0.18, 0.64], [0.34, 0.69], [0.42, 0.71]], 'rgba(62, 34, 62, 0.78)')
    drawHeadland([[1, 0.71], [1, 0.6], [0.82, 0.63], [0.68, 0.68], [0.58, 0.71]], 'rgba(56, 30, 58, 0.82)')

    const sea = c.createLinearGradient(0, horizonY, 0, h)
    sea.addColorStop(0, '#c8644a')
    sea.addColorStop(0.24, '#6e324a')
    sea.addColorStop(0.62, '#281a38')
    sea.addColorStop(1, '#0e0c1e')
    c.fillStyle = sea
    c.fillRect(0, horizonY, w, h - horizonY)

    const sunRef = c.createLinearGradient(sunX, horizonY, sunX, h)
    sunRef.addColorStop(0, 'rgba(255, 236, 168, 0.78)')
    sunRef.addColorStop(0.45, 'rgba(255, 168, 92, 0.34)')
    sunRef.addColorStop(1, 'rgba(255, 130, 80, 0)')
    c.fillStyle = sunRef
    c.beginPath()
    c.moveTo(sunX - sunR * 0.9, horizonY)
    c.lineTo(sunX + sunR * 0.9, horizonY)
    c.lineTo(sunX + sunR * 2.8, h)
    c.lineTo(sunX - sunR * 2.8, h)
    c.closePath()
    c.fill()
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

    const templeW = Math.min(w * 0.62, h * 0.72)
    const tx = w * 0.5 - templeW * 0.5
    const podiumY = hillY - h * 0.02
    const colH = Math.min(h * 0.26, templeW * 0.42)
    const archY = podiumY - colH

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

    c.fillStyle = '#180d07'
    c.fillRect(tx + templeW * 0.08, archY, templeW * 0.84, colH)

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

    const entGrad = c.createLinearGradient(tx, archY - 14, tx, archY + 2)
    entGrad.addColorStop(0, '#e3b270')
    entGrad.addColorStop(0.55, '#8f5e34')
    entGrad.addColorStop(1, '#3d2413')
    c.fillStyle = entGrad
    c.fillRect(tx - 6, archY - 12, templeW + 12, 14)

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

function renderTechnologyLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  const horizonY = h * 0.72
  const px = smoothPx * 14
  const py = smoothPy * 10
  c.save()
  c.globalCompositeOperation = 'lighter'

  // 1. 3D Projected Holographic Orbital Core hovering above the central megatower
  const holoX = sceneW * 0.5 - offsetX + px * 0.28
  const holoY = h * 0.19 + py * 0.2
  const holoR = Math.min(sceneW, h) * 0.088
  if (holoX > -holoR * 2.5 && holoX < w + holoR * 2.5) {
    stampGlow(c, spCyan, holoX, holoY, holoR * 2.1, 0.16 + energy * 0.16)
    stampGlow(c, spViolet, holoX, holoY, holoR * 1.3, 0.14 + energy * 0.12)

    // Dual tilted 3D orbital rings
    c.save()
    c.translate(holoX, holoY)
    for (let ring = 0; ring < 2; ring++) {
      c.save()
      c.rotate((ring === 0 ? 0.38 : -0.52) + Math.sin(t * 0.5 + ring) * 0.12)
      c.scale(1, ring === 0 ? 0.34 : 0.42)
      c.strokeStyle = ring === 0 ? '#7df9ff' : '#c084fc'
      c.lineWidth = 1.4
      c.globalAlpha = 0.32 + energy * 0.26
      c.beginPath()
      c.arc(0, 0, holoR * (1.35 + ring * 0.22), 0, Math.PI * 2)
      c.stroke()
      // Orbiting data satellite dot
      const satA = t * (ring === 0 ? 1.5 : -1.1) + ring * 2.2
      const sx = Math.cos(satA) * holoR * (1.35 + ring * 0.22)
      const sy = Math.sin(satA) * holoR * (1.35 + ring * 0.22)
      stampGlow(c, ring === 0 ? spCyan : spPink, sx, sy, 6.5, 0.9)
      c.restore()
    }

    // 3D Fibonacci-projected wireframe sphere with dynamic neighbor links & depth sorting
    const rotY = t * 0.68 + smoothPx * 1.1
    const rotX = 0.3 + smoothPy * 0.85
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY)
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX)
    const nodeCount = isMobileDevice() ? 24 : 56
    const projNodes: { sx: number; sy: number; z: number; depth: number; pink: boolean }[] = []
    for (let i = 0; i < nodeCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i
      const pulseR = holoR * (0.76 + 0.05 * Math.sin(t * 2.4 + phi * 3))
      const x0 = Math.sin(phi) * Math.cos(theta) * pulseR
      const y0 = Math.cos(phi) * pulseR
      const z0 = Math.sin(phi) * Math.sin(theta) * pulseR
      const x1 = x0 * cosY - z0 * sinY
      const z1 = x0 * sinY + z0 * cosY
      const y2 = y0 * cosX - z1 * sinX
      const z2 = y0 * sinX + z1 * cosX
      const depth = Math.max(0.1, Math.min(1, 0.5 + 0.5 * (z2 / holoR)))
      projNodes.push({ sx: x1, sy: y2, z: z2, depth, pink: i % 3 === 0 })
    }

    // Dynamic glowing wireframe links between nearby front-hemisphere nodes
    c.lineWidth = 0.7
    const maxLinkD2 = holoR * holoR * 0.24
    for (let i = 0; i < projNodes.length; i++) {
      const a = projNodes[i]!
      if (a.z < -holoR * 0.25) continue
      for (let j = i + 1; j < projNodes.length; j++) {
        const b = projNodes[j]!
        const dx = a.sx - b.sx
        const dy = a.sy - b.sy
        const d2 = dx * dx + dy * dy
        if (d2 < maxLinkD2) {
          c.strokeStyle = a.pink ? '#e879f9' : '#7df9ff'
          c.globalAlpha = (1 - d2 / maxLinkD2) * a.depth * (0.34 + energy * 0.34)
          c.beginPath()
          c.moveTo(a.sx, a.sy)
          c.lineTo(b.sx, b.sy)
          c.stroke()
        }
      }
    }

    for (let i = 0; i < projNodes.length; i++) {
      const p = projNodes[i]!
      c.fillStyle = p.pink ? '#f0abfc' : '#7df9ff'
      c.globalAlpha = (0.25 + p.depth * 0.72) * (0.68 + energy * 0.32)
      c.beginPath()
      c.arc(p.sx, p.sy, 1.0 + p.depth * 1.65, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }

  // 2. Subtle periodic holographic skyline scanline sweeping upward
  const scanPhase = (t * 0.16) % 1
  if (scanPhase < 0.65) {
    const scanY = horizonY - (scanPhase / 0.65) * horizonY * 0.92
    const fade = Math.sin((scanPhase / 0.65) * Math.PI)
    c.strokeStyle = '#38bdf8'
    c.lineWidth = 1.2
    c.globalAlpha = fade * (0.16 + energy * 0.14)
    c.beginPath()
    c.moveTo(0, scanY)
    c.lineTo(w, scanY)
    c.stroke()
  }

  // 3. Fine diagonal cyber rain streaks catching neon skyline glow
  c.strokeStyle = '#7dd3fc'
  c.lineWidth = 0.85
  for (let i = 0; i < Math.min(20, rainCols.length); i++) {
    const rc = rainCols[i]!
    const ry = ((rc.y + t * (0.45 + rc.speed * 0.8)) % 1.1 - 0.05) * horizonY
    const rx = rc.x * sceneW - offsetX - ry * 0.08
    if (rx < -20 || rx > w + 20) continue
    c.globalAlpha = rc.alpha * (0.14 + energy * 0.1)
    c.beginPath()
    c.moveTo(rx, ry)
    c.lineTo(rx - 2.5, ry + 14 + rc.len * 35)
    c.stroke()
  }

  // 4. Slow-sweeping atmospheric searchlights behind skyline
  c.fillStyle = '#5eead4'
  for (let i = 0; i < 3; i++) {
    const originX = sceneW * (0.28 + i * 0.22) - offsetX
    const angle = -Math.PI * 0.5 + Math.sin(t * (0.24 + i * 0.07) + i * 2) * 0.38
    const beamLen = h * 0.82
    const endX = originX + Math.cos(angle) * beamLen
    const endY = horizonY + Math.sin(angle) * beamLen
    c.globalAlpha = 0.03 + energy * 0.025
    c.beginPath()
    c.moveTo(originX - 4, horizonY)
    c.lineTo(originX + 4, horizonY)
    c.lineTo(endX + 44, endY)
    c.lineTo(endX - 44, endY)
    c.closePath()
    c.fill()
  }

  // Pixel-locked blinking aviation beacons on supertall tower spires
  for (let i = 0; i < beaconCoords.length; i++) {
    const b = beaconCoords[i]!
    const bx = b.x - offsetX
    if (bx < -16 || bx > w + 16) continue
    const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + b.phase), 2)
    stampGlow(c, b.red ? spCrimson : spCyan, bx, b.y, 7.5, blink * 0.92)
  }

  // Smooth gliding aerial traffic lanes between towers
  c.lineCap = 'round'
  for (let i = 0; i < drones.length; i++) {
    const d = drones[i]!
    const prog = (t * d.speed * (0.72 + energy * 0.38) + d.phase) % 1.2 - 0.1
    const sx = d.dir === 1 ? prog * sceneW : (1 - prog) * sceneW
    const x = sx - offsetX
    if (x < -40 || x > w + 40) continue
    const y = d.y * h + Math.sin(t * 0.7 + d.phase * 6) * 5
    const tailLen = (18 + d.size * 14) * d.dir
    c.globalAlpha = 0.42 + energy * 0.28
    c.strokeStyle = d.cyan ? '#7df9ff' : '#ff7b9c'
    c.lineWidth = d.size * 0.85
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - tailLen, y)
    c.stroke()
    stampGlow(c, d.cyan ? spCyan : spCrimson, x, y, d.size * 3.0, 0.9)
  }

  // Realistic bidirectional vehicles cruising along the cable-stayed bridge road!
  const bridgeDeckY = horizonY - h * 0.032
  for (let i = 0; i < bridgeCars.length; i++) {
    const car = bridgeCars[i]!
    const uRaw = (t * car.speed * (0.85 + energy * 0.3) + car.phase) % 1.12 - 0.06
    const u = car.lane === 0 ? uRaw : 1 - uRaw
    const sx = u * sceneW
    const x = sx - offsetX
    if (x < -24 || x > w + 24) continue
    // Exact quadratic curve Y matching the bridge deck
    const inv = 1 - u
    const roadY =
      inv * inv * (bridgeDeckY + 5) +
      2 * inv * u * (bridgeDeckY - 6) +
      u * u * (bridgeDeckY + 5)
    const cyCar = roadY + (car.lane === 0 ? 2.2 : -2.2)
    const dir = car.lane === 0 ? 1 : -1

    // Sleek car silhouette + glowing windshield
    c.save()
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 0.92
    c.fillStyle = '#0c1c36'
    c.fillRect(x - car.len * 0.5, cyCar - 2.4, car.len, 2.8)
    c.fillStyle = 'rgba(165, 235, 255, 0.65)'
    c.fillRect(x - car.len * 0.25, cyCar - 3.6, car.len * 0.5, 1.4)
    c.restore()

    // Warm-white headlights in front + red taillights behind
    const frontX = x + dir * car.len * 0.55
    const rearX = x - dir * car.len * 0.55
    stampGlow(c, spGold, frontX + dir * 2, cyCar - 1, 7.5, 0.85)
    stampGlow(c, spCrimson, rearX - dir * 1.5, cyCar - 1, 6.2, 0.82)

    // Subtle light streak on road surface & bay water reflection
    c.globalAlpha = 0.22
    c.fillStyle = car.lane === 0 ? '#ffe8b0' : '#ff6b7a'
    c.fillRect(x - car.len * 0.7, horizonY + 8 + (i % 5) * 7, car.len * 1.4, 1.4)
  }

  // Real-time 2D wave-equation bay water interference physics
  stepAndDrawWaterPhysics(c, w, h, horizonY, t, 'technology')

  // Shimmering bay water reflection ripples
  const rows = 14
  for (let i = 0; i < rows; i++) {
    const frac = i / rows
    const y = horizonY + 5 + frac * frac * (h - horizonY - 6)
    const drift = Math.sin(t * 1.45 + i * 1.7) * (10 + frac * 20)
    const barW = (0.09 + frac * 0.18) * sceneW
    const alpha = (1 - frac * 0.65) * (0.12 + energy * 0.12)
    c.globalAlpha = alpha
    c.fillStyle = i % 3 === 0 ? '#ffd89b' : '#56d8ff'
    c.fillRect(sceneW * (0.24 + (i % 4) * 0.17) - offsetX + drift, y, barW, 1.3 + frac * 1.4)
  }

  c.restore()
}

function drawRealisticBalloon(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  palette: [string, string, string],
  burnerGlow: number,
) {
  c.save()
  c.translate(x, y)

  const basketY = r * 1.48
  const basketW = r * 0.34
  const basketH = r * 0.26
  c.strokeStyle = 'rgba(40, 22, 24, 0.72)'
  c.lineWidth = Math.max(0.7, r * 0.03)
  c.beginPath()
  c.moveTo(-r * 0.26, r * 1.04)
  c.lineTo(-basketW * 0.45, basketY)
  c.moveTo(r * 0.26, r * 1.04)
  c.lineTo(basketW * 0.45, basketY)
  c.stroke()

  c.fillStyle = '#3b241a'
  c.fillRect(-basketW * 0.5, basketY, basketW, basketH)
  c.fillStyle = 'rgba(255, 200, 125, 0.45)'
  c.fillRect(-basketW * 0.5, basketY, basketW * 0.35, basketH)

  c.beginPath()
  c.moveTo(0, -r)
  c.bezierCurveTo(r * 1.12, -r, r * 1.08, r * 0.25, r * 0.3, r * 1.08)
  c.lineTo(-r * 0.3, r * 1.08)
  c.bezierCurveTo(-r * 1.08, r * 0.25, -r * 1.12, -r, 0, -r)
  c.closePath()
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

  c.fillStyle = 'rgba(30, 18, 32, 0.28)'
  c.fillRect(-r, -r * 0.14, r * 2, r * 0.18)

  c.fillStyle = 'rgba(22, 10, 28, 0.34)'
  c.beginPath()
  c.ellipse(r * 0.55, 0, r * 0.72, r * 1.25, 0, 0, Math.PI * 2)
  c.fill()

  c.fillStyle = 'rgba(255, 232, 170, 0.28)'
  c.beginPath()
  c.ellipse(-r * 0.48, -r * 0.15, r * 0.48, r * 0.9, 0, 0, Math.PI * 2)
  c.fill()

  if (burnerGlow > 0.05) {
    c.globalCompositeOperation = 'lighter'
    stampGlow(c, spAmber, 0, r * 0.92, r * 0.75, burnerGlow * 0.78)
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
    drawRealisticBalloon(c, bx, by, r, b.palette, burner)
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
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.lineCap = 'round'
    // Periodic shooting stars streaking across the aurora sky
    for (let m = 0; m < 2; m++) {
      const cycle = (t * 0.22 + m * 0.53) % 1
      if (cycle < 0.16) {
        const p = cycle / 0.16
        const fade = Math.sin(p * Math.PI)
        const startX = sceneW * (m === 0 ? 0.24 : 0.76) - offsetX
        const startY = h * (m === 0 ? 0.12 : 0.18)
        const dir = m === 0 ? 1 : -1
        const mx = startX + dir * p * sceneW * 0.24
        const my = startY + p * h * 0.14
        c.strokeStyle = '#e0fff6'
        c.lineWidth = 1.6
        c.globalAlpha = fade * 0.88
        c.beginPath()
        c.moveTo(mx, my)
        c.lineTo(mx - dir * 60 * fade, my - 28 * fade)
        c.stroke()
        stampGlow(c, spWhite, mx, my, 8 * fade, fade * 0.95)
      }
    }
    // Glowing fireflies with delicate light trails
    for (let i = 0; i < Math.min(26, particles.length); i++) {
      const p = particles[i]!
      const x = (((p.x + Math.sin(t * 0.42 + p.phase) * p.sway) % 1) + 1) % 1 * sceneW - offsetX + px * 0.5
      const y = (0.48 + ((((p.y - t * p.vy * 0.24) % 1) + 1) % 1) * 0.48) * h + py * 0.35
      const pulse = 0.35 + 0.65 * Math.sin(t * 2.4 + p.phase)
      stampGlow(c, spMint, x, y, p.size * (3.2 + energy * 1.4), p.alpha * pulse * 0.85)
    }
    c.restore()
    return
  }

  if (props.theme === 'technology') {
    c.save()
    c.globalCompositeOperation = 'lighter'
    // 3D Projected Fibonacci Hologram Core hovering above the cyber skyline
    const holoX = sceneW * 0.5 - offsetX + px * 0.3
    const holoY = h * 0.22 + py * 0.22
    const holoR = Math.min(sceneW, h) * 0.095
    if (holoX > -holoR * 2.5 && holoX < w + holoR * 2.5) {
      stampGlow(c, spCyan, holoX, holoY, holoR * 2.0, 0.16 + energy * 0.18)
      c.save()
      c.translate(holoX, holoY)
      for (let ring = 0; ring < 2; ring++) {
        c.save()
        c.rotate((ring === 0 ? 0.38 : -0.52) + Math.sin(t * 0.5 + ring) * 0.12)
        c.scale(1, ring === 0 ? 0.34 : 0.42)
        c.strokeStyle = ring === 0 ? '#7df9ff' : '#e879f9'
        c.lineWidth = 1.4
        c.globalAlpha = 0.38 + energy * 0.3
        c.beginPath()
        c.arc(0, 0, holoR * (1.35 + ring * 0.22), 0, Math.PI * 2)
        c.stroke()
        const satA = t * (ring === 0 ? 1.5 : -1.1) + ring * 2.2
        stampGlow(c, ring === 0 ? spCyan : spPink, Math.cos(satA) * holoR * (1.35 + ring * 0.22), Math.sin(satA) * holoR * (1.35 + ring * 0.22), 6.5, 0.92)
        c.restore()
      }

      const rotY = t * 0.68 + smoothPx * 1.15
      const rotX = 0.3 + smoothPy * 0.85
      const cosY = Math.cos(rotY), sinY = Math.sin(rotY)
      const cosX = Math.cos(rotX), sinX = Math.sin(rotX)
      const nodeCount = isMobileDevice() ? 24 : 56
      const projNodes: { sx: number; sy: number; z: number; depth: number; pink: boolean }[] = []
      for (let i = 0; i < nodeCount; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount)
        const theta = Math.PI * (1 + Math.sqrt(5)) * i
        const pulseR = holoR * (0.78 + 0.05 * Math.sin(t * 2.4 + phi * 3))
        const x0 = Math.sin(phi) * Math.cos(theta) * pulseR
        const y0 = Math.cos(phi) * pulseR
        const z0 = Math.sin(phi) * Math.sin(theta) * pulseR
        const x1 = x0 * cosY - z0 * sinY
        const z1 = x0 * sinY + z0 * cosY
        const y2 = y0 * cosX - z1 * sinX
        const z2 = y0 * sinX + z1 * cosX
        const depth = Math.max(0.1, Math.min(1, 0.5 + 0.5 * (z2 / holoR)))
        projNodes.push({ sx: x1, sy: y2, z: z2, depth, pink: i % 3 === 0 })
      }
      c.lineWidth = 0.72
      const maxLinkD2 = holoR * holoR * 0.25
      for (let i = 0; i < projNodes.length; i++) {
        const a = projNodes[i]!
        if (a.z < -holoR * 0.25) continue
        for (let j = i + 1; j < projNodes.length; j++) {
          const b = projNodes[j]!
          const dx = a.sx - b.sx
          const dy = a.sy - b.sy
          const d2 = dx * dx + dy * dy
          if (d2 < maxLinkD2) {
            c.strokeStyle = a.pink ? '#e879f9' : '#7df9ff'
            c.globalAlpha = (1 - d2 / maxLinkD2) * a.depth * (0.36 + energy * 0.36)
            c.beginPath()
            c.moveTo(a.sx, a.sy)
            c.lineTo(b.sx, b.sy)
            c.stroke()
          }
        }
      }
      for (let i = 0; i < projNodes.length; i++) {
        const p = projNodes[i]!
        c.fillStyle = p.pink ? '#f0abfc' : '#7df9ff'
        c.globalAlpha = (0.28 + p.depth * 0.72) * (0.7 + energy * 0.3)
        c.beginPath()
        c.arc(p.sx, p.sy, 1.0 + p.depth * 1.65, 0, Math.PI * 2)
        c.fill()
      }
      c.restore()
    }

    // Aerial cyber-drones cruising across the neon skyline
    c.lineCap = 'round'
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i]!
      const prog = (t * d.speed * (0.72 + energy * 0.38) + d.phase) % 1.2 - 0.1
      const sx = d.dir === 1 ? prog * sceneW : (1 - prog) * sceneW
      const x = sx - offsetX
      if (x < -40 || x > w + 40) continue
      const y = d.y * h + Math.sin(t * 0.7 + d.phase * 6) * 5
      const tailLen = (20 + d.size * 15) * d.dir
      c.globalAlpha = 0.48 + energy * 0.32
      c.strokeStyle = d.cyan ? '#7df9ff' : '#ff7b9c'
      c.lineWidth = d.size * 0.9
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - tailLen, y)
      c.stroke()
      stampGlow(c, d.cyan ? spCyan : spCrimson, x, y, d.size * 3.0, 0.92)
    }
    c.restore()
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
      drawRealisticBalloon(c, bx, by, r, b.palette, burner)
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
    // Interlocking golden clockwork time gears + time-sand vortex over the cosmic nebula shader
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

  if (props.warp) {
    warpProgress = Math.min(1, warpProgress + dt * 1.8)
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
    glRenderer.render(t, energy, smoothPx, smoothPy, warpProgress)
    ctx.clearRect(0, 0, width, height)
    renderGalleryWebGLOverlay(ctx, width, height, t, offsetX)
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

function loop(now: number) {
  rafId = null
  if (document.hidden) return
  const minInterval = props.active ? 0 : 32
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

function syncCanvasSize() {
  const container = containerRef.value
  const canvas = canvasRef.value
  if (!container || !canvas) return
  const rect = container.getBoundingClientRect()
  const nextW = Math.max(1, Math.round(rect.width))
  const nextH = Math.max(1, Math.round(rect.height))
  const nextDpr = isMobileDevice() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
  if (nextW === width && nextH === height && nextDpr === dpr) return
  width = nextW
  height = nextH
  dpr = nextDpr
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  glRenderer?.resize(width * dpr, height * dpr)

  // Only rebuild the static offscreen panorama if WebGL isn't active OR for sceneW reference
  const desiredSceneW = isGalleryTheme(props.theme)
    ? Math.max(width, Math.round((window.innerWidth || 1280) * 0.65))
    : width

  if (glRenderer && isGalleryTheme(props.theme)) {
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

onMounted(() => {
  const container = containerRef.value
  const canvas = canvasRef.value
  if (!container || !canvas) return
  ensureSprites()

  const gallery = isGalleryTheme(props.theme)
  if (gallery && glCanvasRef.value) {
    glRenderer = createGalleryWebGLRenderer(glCanvasRef.value, props.theme as GalleryShaderTheme)
  }

  // Use alpha:true when compositing 2D hero foreground over WebGL shader
  ctx = canvas.getContext('2d', { alpha: Boolean(glRenderer) })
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
