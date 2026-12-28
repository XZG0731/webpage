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

const canvasRef = ref<HTMLCanvasElement | null>(null)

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

  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]!
    if (s.y > 0.56) continue
    const tw = 0.35 + 0.65 * Math.sin(t * s.speed + s.phase)
    c.globalAlpha = s.alpha * tw * 0.8
    c.fillStyle = s.warm ? '#beffeb' : '#e1f5ff'
    c.beginPath()
    c.arc(s.x * sceneW - offsetX + px * 0.2, s.y * h + py * 0.15, s.size * 0.75, 0, Math.PI * 2)
    c.fill()
  }

  const cols = isMobileDevice() ? 18 : 28
  const colW = w / cols + 1.5
  for (let ci = 0; ci < 2; ci++) {
    const y0 = ci === 0 ? 0.3 : 0.38
    const amp = ci === 0 ? 0.065 : 0.05
    const freq = ci === 0 ? 2.2 : 2.9
    const speed = ci === 0 ? 0.38 : -0.3
    const hScale = ci === 0 ? 0.26 : 0.22
    c.fillStyle = (ci === 0 ? cachedAurora1 : cachedAurora2) ?? '#2dd4bf'
    for (let i = 0; i < cols; i++) {
      const u = i / cols
      const x = u * w
      const wave =
        Math.sin(u * Math.PI * freq + t * speed + ci * 2.1) * h * amp +
        Math.cos(u * Math.PI * freq * 1.8 - t * speed * 0.7) * h * amp * 0.36
      const baseY = h * y0 + wave + py * 0.3
      const shimmer = 0.55 + 0.45 * Math.sin(u * 18 + t * (1.6 + ci * 0.5))
      const colH = h * hScale * (0.72 + shimmer * 0.4) * (0.8 + energy * 0.28)
      c.globalAlpha = 0.52 + shimmer * 0.38
      c.fillRect(x, baseY - colH, colW, colH * 1.1)
    }
  }

  const rippleLines = 15
  for (let i = 0; i < rippleLines; i++) {
    const frac = i / rippleLines
    const y = horizonY + 4 + frac * frac * (h - horizonY - 4)
    const drift = Math.sin(t * 1.5 + i * 1.4) * (9 + frac * 20)
    const barW = (0.14 + frac * 0.24) * sceneW
    const alpha = (1 - frac * 0.65) * (0.15 + energy * 0.12)

    c.globalAlpha = alpha * 1.35
    c.fillStyle = '#d8fff4'
    c.fillRect(moonX - barW * 0.22 + drift * 0.5, y, barW * 0.44, 1.4 + frac * 1.8)

    c.globalAlpha = alpha * 0.88
    c.fillStyle = '#2de6b9'
    c.fillRect(sceneW * 0.36 - offsetX - barW * 0.5 - drift, y + 1.5, barW, 1.2 + frac * 1.5)
  }

  for (let i = 0; i < Math.min(28, particles.length); i++) {
    const p = particles[i]!
    const x = (((p.x + Math.sin(t * 0.42 + p.phase) * p.sway) % 1) + 1) % 1 * sceneW - offsetX + px * 0.5
    const y = (0.46 + ((((p.y - t * p.vy * 0.24) % 1) + 1) % 1) * 0.5) * h + py * 0.35
    const pulse = 0.35 + 0.65 * Math.sin(t * 2.4 + p.phase)
    stampGlow(c, spMint, x, y, p.size * (3.1 + energy * 1.3), p.alpha * pulse * 0.82)
  }
  c.restore()
}

function renderTechnologyLive(c: CanvasRenderingContext2D, w: number, h: number, t: number, offsetX: number) {
  const horizonY = h * 0.72
  c.save()
  c.globalCompositeOperation = 'lighter'

  // Slow-sweeping atmospheric searchlights behind skyline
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

  c.save()
  c.strokeStyle = 'rgba(42, 20, 36, 0.72)'
  c.lineWidth = 1.4
  for (let i = 0; i < 4; i++) {
    const u = (t * (0.024 + i * 0.004) + journeyRush * 0.35 + i * 0.24) % 1.2 - 0.1
    const bx = u * sceneW - offsetX
    const by = h * (0.36 + i * 0.045) + Math.sin(t * 1.8 + i) * 5
    const flap = Math.sin(t * (5.2 + warpCurve * 8) + i * 1.7) * 3.5
    c.beginPath()
    c.moveTo(bx - 6, by + flap)
    c.quadraticCurveTo(bx - 3, by - 3, bx, by)
    c.quadraticCurveTo(bx + 3, by - 3, bx + 6, by + flap)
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

    // Outer slow-rotating celestial dial ring with ticks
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
}

function renderCourageLive(c: CanvasRenderingContext2D, _w: number, h: number, t: number, offsetX: number) {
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

  c.save()
  const ex = (((st * 0.045 + 0.18) % 1.24) - 0.12) * sceneW - offsetX
  const ey = h * 0.26 + Math.sin(st * 0.9) * 10
  const wing = Math.sin(st * 3.2) * 4
  c.strokeStyle = 'rgba(28, 10, 20, 0.85)'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(ex - 11, ey + wing)
  c.quadraticCurveTo(ex - 5, ey - 4, ex, ey)
  c.quadraticCurveTo(ex + 5, ey - 4, ex + 11, ey + wing)
  c.stroke()
  c.restore()

  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < Math.min(34, particles.length); i++) {
    const p = particles[i]!
    const x = (((p.x + st * (0.065 + energy * 0.045)) % 1) + 1) % 1 * sceneW - offsetX
    const y = (((p.y - st * (0.03 + p.vy * 0.35)) % 1) + 1) % 1 * h
    stampGlow(c, i % 3 === 0 ? spWhite : spGold, x, y, p.size * 2.2, p.alpha * 0.72)
  }
  c.restore()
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
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const nextW = Math.max(1, Math.round(rect.width))
  const nextH = Math.max(1, Math.round(rect.height))
  const nextDpr = isMobileDevice() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
  if (nextW === width && nextH === height && nextDpr === dpr) return
  width = nextW
  height = nextH
  dpr = nextDpr
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)

  // Only rebuild the static offscreen panorama if height/dpr changed OR the panel grew wider than cached sceneW!
  const desiredSceneW = isGalleryTheme(props.theme)
    ? Math.max(width, Math.round((window.innerWidth || 1280) * 0.65))
    : width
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
    buildStaticScene()
    drawFrame(performance.now())
  },
)

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  ensureSprites()
  ctx = canvas.getContext('2d', { alpha: false })
  startTime = performance.now()
  lastFrameTime = startTime
  initSceneData()
  syncCanvasSize()

  resizeObserver = new ResizeObserver(() => syncCanvasSize())
  resizeObserver.observe(canvas)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  startLoop()
})

onBeforeUnmount(() => {
  stopLoop()
  resizeObserver?.disconnect()
  resizeObserver = null
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  ctx = null
  sceneCtx = null
  sceneCanvas = null
})
</script>

<template>
  <canvas ref="canvasRef" class="theme-effect-canvas" aria-hidden="true" />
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
</style>
