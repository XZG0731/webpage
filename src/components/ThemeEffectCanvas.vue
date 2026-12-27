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
  }>(),
  {
    active: false,
    pointerX: 0,
    pointerY: 0,
  },
)

const canvasRef = ref<HTMLCanvasElement | null>(null)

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
  hue: number
  alpha: number
}

interface WarpParticle {
  angle: number
  radius: number
  z: number
  speed: number
  hue: number
  size: number
}

interface CircuitTrack {
  x0: number
  y0: number
  x1: number
  y1: number
  x2: number
  y2: number
  speed: number
  phase: number
  hue: number
}

interface Ember {
  x: number
  y: number
  vy: number
  sway: number
  size: number
  phase: number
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
let resizeObserver: ResizeObserver | null = null
let rafId: number | null = null
let width = 0
let height = 0
let dpr = 1
let startTime = 0
let lastFrameTime = 0
let energy = props.active ? 1 : 0.35
let smoothPx = 0
let smoothPy = 0

let stars: Star[] = []
let warpParticles: WarpParticle[] = []
let circuits: CircuitTrack[] = []
let embers: Ember[] = []
let rainCols: RainCol[] = []
let spherePoints: { x: number; y: number; z: number }[] = []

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
  warpParticles = []
  circuits = []
  embers = []
  rainCols = []
  spherePoints = []

  const starCount = mobile ? 45 : 95
  for (let i = 0; i < starCount; i++) {
    stars.push({
      x: rng(),
      y: rng(),
      size: 0.6 + Math.pow(rng(), 2) * 2.2,
      phase: rng() * Math.PI * 2,
      speed: 1.0 + rng() * 2.6,
      hue: rng(),
      alpha: 0.25 + rng() * 0.75,
    })
  }

  const warpCount = mobile ? 42 : 90
  for (let i = 0; i < warpCount; i++) {
    warpParticles.push({
      angle: rng() * Math.PI * 2,
      radius: 0.08 + rng() * 0.92,
      z: rng(),
      speed: 0.28 + rng() * 0.62,
      hue: rng(),
      size: 0.9 + rng() * 2.2,
    })
  }

  const circuitCount = mobile ? 10 : 18
  for (let i = 0; i < circuitCount; i++) {
    const x0 = rng()
    const y0 = rng()
    const horiz = rng() > 0.5
    const dx = (rng() - 0.5) * 0.45
    const dy = (rng() - 0.5) * 0.45
    const x1 = horiz ? x0 + dx : x0
    const y1 = horiz ? y0 : y0 + dy
    const x2 = x1 + (horiz ? dx * 0.4 : (rng() - 0.5) * 0.35)
    const y2 = y1 + (horiz ? (rng() - 0.5) * 0.35 : dy * 0.4)
    circuits.push({
      x0,
      y0,
      x1,
      y1,
      x2,
      y2,
      speed: 0.18 + rng() * 0.34,
      phase: rng(),
      hue: rng(),
    })
  }

  const emberCount = mobile ? 32 : 68
  for (let i = 0; i < emberCount; i++) {
    embers.push({
      x: rng(),
      y: rng(),
      vy: 0.025 + rng() * 0.075,
      sway: 0.015 + rng() * 0.05,
      size: 1.0 + rng() * 2.8,
      phase: rng() * Math.PI * 2,
      alpha: 0.3 + rng() * 0.7,
    })
  }

  const rainCount = mobile ? 24 : 48
  for (let i = 0; i < rainCount; i++) {
    rainCols.push({
      x: rng(),
      y: rng(),
      speed: 0.14 + rng() * 0.34,
      len: 0.08 + rng() * 0.2,
      alpha: 0.22 + rng() * 0.6,
    })
  }

  // Fibonacci sphere points for 3D holographic core
  const pts = mobile ? 48 : 88
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < pts; i++) {
    const y = 1 - (i / (pts - 1)) * 2
    const radius = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = goldenAngle * i
    spherePoints.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
    })
  }
}

function fillBg(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  stops: readonly [number, string][],
) {
  const grad = c.createLinearGradient(0, 0, 0, h)
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color)
  }
  c.fillStyle = grad
  c.fillRect(0, 0, w, h)
}

function drawGlow(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  inner: string,
  mid?: string,
) {
  if (radius <= 0.5) return
  const g = c.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, inner)
  if (mid) g.addColorStop(0.45, mid)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.fill()
}

// ============================================================================
// 1. NATURE / GEOGRAPHY / RELAX
//    Moonlit Nordic Fjord + Vertical Curtain Aurora + Layered Mountains + Lake Reflection + Fireflies
// ============================================================================
function renderNature(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const horizonY = h * 0.74
  const px = smoothPx * 22
  const py = smoothPy * 14

  // Sky gradient
  fillBg(c, w, h, [
    [0, '#020912'],
    [0.28, '#041a24'],
    [0.56, '#083236'],
    [0.74, '#0c3f3d'],
    [0.75, '#051a1d'],
    [1, '#020b0d'],
  ])

  // Crisp stars in upper sky
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]!
    if (s.y > 0.62) continue
    const tw = 0.35 + 0.65 * Math.sin(t * s.speed + s.phase)
    const sx = s.x * w + px * 0.15
    const sy = s.y * h + py * 0.15
    c.fillStyle =
      s.hue > 0.7
        ? `rgba(190, 255, 235, ${(s.alpha * tw * 0.75).toFixed(3)})`
        : `rgba(225, 245, 255, ${(s.alpha * tw * 0.7).toFixed(3)})`
    c.beginPath()
    c.arc(sx, sy, s.size * 0.75, 0, Math.PI * 2)
    c.fill()
  }

  // Luminous moon with atmospheric halo
  const moonX = w * 0.68 + px * 0.25
  const moonY = h * 0.2 + py * 0.25
  const moonR = Math.min(w, h) * 0.055
  drawGlow(
    c,
    moonX,
    moonY,
    moonR * 6.5,
    'rgba(180, 255, 235, 0.22)',
    'rgba(45, 212, 191, 0.07)',
  )
  drawGlow(c, moonX, moonY, moonR * 2.2, 'rgba(235, 255, 248, 0.55)')
  c.fillStyle = 'rgba(244, 255, 252, 0.94)'
  c.beginPath()
  c.arc(moonX, moonY, moonR, 0, Math.PI * 2)
  c.fill()

  // Shimmering vertical-curtain Aurora Borealis
  const curtains = [
    { y0: 0.32, amp: 0.075, freq: 2.2, speed: 0.42, hScale: 0.28, top: 'rgba(139, 92, 246, 0)', mid: 'rgba(45, 212, 191, 0.24)', bot: 'rgba(52, 255, 178, 0.42)' },
    { y0: 0.4, amp: 0.06, freq: 2.9, speed: -0.34, hScale: 0.24, top: 'rgba(56, 189, 248, 0)', mid: 'rgba(16, 185, 129, 0.22)', bot: 'rgba(110, 255, 200, 0.34)' },
  ]
  const cols = isMobileDevice() ? 26 : 48
  for (let ci = 0; ci < curtains.length; ci++) {
    const cu = curtains[ci]!
    const colW = w / cols + 1.5
    for (let i = 0; i < cols; i++) {
      const u = i / cols
      const x = u * w
      const wave =
        Math.sin(u * Math.PI * cu.freq + t * cu.speed + ci * 2.1) * h * cu.amp +
        Math.cos(u * Math.PI * cu.freq * 1.8 - t * cu.speed * 0.7) * h * cu.amp * 0.38
      const baseY = h * cu.y0 + wave + py * 0.35
      const shimmer = 0.55 + 0.45 * Math.sin(u * 18 + t * (1.8 + ci * 0.6))
      const colH = h * cu.hScale * (0.72 + shimmer * 0.42) * (0.8 + energy * 0.3)
      const grad = c.createLinearGradient(x, baseY - colH, x, baseY + colH * 0.22)
      grad.addColorStop(0, cu.top)
      grad.addColorStop(0.55, cu.mid)
      grad.addColorStop(0.86, cu.bot)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = grad
      c.fillRect(x, baseY - colH, colW, colH * 1.22)
    }
  }
  c.restore()

  // 4 layered misty mountain ranges with atmospheric depth
  const ranges = [
    { y: 0.57, amp: 0.085, f1: 2.2, f2: 5.1, shift: 0.5, fill: '#0b2c32', mist: 'rgba(56, 210, 190, 0.14)' },
    { y: 0.64, amp: 0.07, f1: 3.1, f2: 7.3, shift: 2.1, fill: '#072125', mist: 'rgba(45, 212, 191, 0.10)' },
    { y: 0.7, amp: 0.05, f1: 4.3, f2: 9.7, shift: 4.0, fill: '#041618', mist: 'rgba(110, 231, 183, 0.07)' },
  ]
  for (let r = 0; r < ranges.length; r++) {
    const rg = ranges[r]!
    c.beginPath()
    const steps = 44
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const x = u * w
      const ridge =
        Math.sin(u * Math.PI * rg.f1 + rg.shift + px * 0.005 * (r + 1)) * h * rg.amp +
        Math.sin(u * Math.PI * rg.f2 + rg.shift * 1.7) * h * rg.amp * 0.34 +
        Math.cos(u * Math.PI * rg.f2 * 1.9 + r) * h * rg.amp * 0.14
      const y = Math.min(horizonY, h * rg.y + ridge + py * 0.18 * (r + 1))
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.lineTo(w, horizonY)
    c.lineTo(0, horizonY)
    c.closePath()
    c.fillStyle = rg.fill
    c.fill()

    // Soft valley mist along mountain base
    const mistGrad = c.createLinearGradient(0, horizonY - h * 0.1, 0, horizonY)
    mistGrad.addColorStop(0, 'rgba(0,0,0,0)')
    mistGrad.addColorStop(1, rg.mist)
    c.fillStyle = mistGrad
    c.fillRect(0, horizonY - h * 0.1, w, h * 0.1)
  }

  // Mirror lake reflection below horizonY
  c.save()
  c.beginPath()
  c.rect(0, horizonY, w, h - horizonY)
  c.clip()

  const lakeGrad = c.createLinearGradient(0, horizonY, 0, h)
  lakeGrad.addColorStop(0, '#072629')
  lakeGrad.addColorStop(0.5, '#04181c')
  lakeGrad.addColorStop(1, '#020b0e')
  c.fillStyle = lakeGrad
  c.fillRect(0, horizonY, w, h - horizonY)

  // Reflected aurora & moonlight ripples on water
  c.globalCompositeOperation = 'lighter'
  const rippleLines = 18
  for (let i = 0; i < rippleLines; i++) {
    const frac = i / rippleLines
    const y = horizonY + 4 + frac * frac * (h - horizonY - 4)
    const drift = Math.sin(t * 1.6 + i * 1.4) * (10 + frac * 24)
    const barW = (0.14 + frac * 0.28) * w
    const alpha = (1 - frac * 0.65) * (0.14 + energy * 0.12)

    // Moon shimmer column
    c.fillStyle = `rgba(210, 255, 244, ${(alpha * 1.35).toFixed(3)})`
    c.fillRect(moonX - barW * 0.22 + drift * 0.5, y, barW * 0.44, 1.4 + frac * 1.8)

    // Aurora teal reflection
    c.fillStyle = `rgba(45, 230, 185, ${(alpha * 0.9).toFixed(3)})`
    c.fillRect(w * 0.35 - barW * 0.5 - drift, y + 1.5, barW, 1.2 + frac * 1.5)
  }
  c.restore()

  // Subtle horizon shoreline highlight
  c.fillStyle = 'rgba(130, 255, 220, 0.22)'
  c.fillRect(0, horizonY, w, 1)

  // Floating golden-mint forest fireflies
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < Math.min(34, embers.length); i++) {
    const e = embers[i]!
    const x = (((e.x + Math.sin(t * 0.45 + e.phase) * e.sway) % 1) + 1) % 1 * w + px * 0.55
    const y = (0.45 + ((((e.y - t * e.vy * 0.25) % 1) + 1) % 1) * 0.52) * h + py * 0.4
    const pulse = 0.35 + 0.65 * Math.sin(t * 2.6 + e.phase)
    drawGlow(
      c,
      x,
      y,
      e.size * (3.2 + energy * 1.5),
      `rgba(180, 255, 175, ${(e.alpha * pulse * 0.72).toFixed(3)})`,
      `rgba(52, 211, 153, ${(e.alpha * pulse * 0.22).toFixed(3)})`,
    )
  }
  c.restore()
}

// ============================================================================
// 2. TECHNOLOGY / INNOVATION
//    3D Perspective Cyber Floor + Rotating 3D Holographic Geodesic Core + Gyro HUD + Circuit Pulses
// ============================================================================
function renderTechnology(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#020612'],
    [0.42, '#05122b'],
    [0.72, '#091f47'],
    [1, '#020816'],
  ])

  const cx = w * 0.5 + smoothPx * 26
  const cy = h * 0.44 + smoothPy * 20
  const minDim = Math.min(w, h)
  const horizonY = h * 0.68 + smoothPy * 10

  c.save()
  c.globalCompositeOperation = 'lighter'

  // 3D Perspective Tron floor grid
  const floorH = h - horizonY
  if (floorH > 10) {
    const vpX = cx
    const vpY = horizonY
    // Horizontal depth lines (quadratic spacing for true perspective)
    const hLines = 12
    const scroll = (t * (0.45 + energy * 0.35)) % 1
    for (let i = 0; i < hLines; i++) {
      const p = (i + scroll) / hLines
      const y = vpY + p * p * floorH
      const alpha = p * (0.22 + energy * 0.16)
      c.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`
      c.lineWidth = 0.8 + p * 1.1
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(w, y)
      c.stroke()
    }
    // Radiating vertical perspective lines
    const vLines = 14
    for (let i = -vLines; i <= vLines; i++) {
      const bottomX = vpX + i * (w * 0.14)
      const alpha = Math.max(0.04, (1 - Math.abs(i) / (vLines + 2)) * (0.2 + energy * 0.12))
      c.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(vpX, vpY)
      c.lineTo(bottomX, h)
      c.stroke()
    }
    // Horizon laser glow
    const hGlow = c.createLinearGradient(0, vpY - 24, 0, vpY + 32)
    hGlow.addColorStop(0, 'rgba(56, 189, 248, 0)')
    hGlow.addColorStop(0.45, `rgba(56, 224, 255, ${(0.22 + energy * 0.18).toFixed(3)})`)
    hGlow.addColorStop(1, 'rgba(56, 189, 248, 0)')
    c.fillStyle = hGlow
    c.fillRect(0, vpY - 24, w, 56)
  }

  // Orthogonal PCB Circuit traces with zipping data packets
  for (let i = 0; i < circuits.length; i++) {
    const tr = circuits[i]!
    const x0 = tr.x0 * w
    const y0 = tr.y0 * h * 0.72
    const x1 = tr.x1 * w
    const y1 = tr.y1 * h * 0.72
    const x2 = tr.x2 * w
    const y2 = tr.y2 * h * 0.72
    c.strokeStyle = `rgba(56, 189, 248, ${(0.08 + energy * 0.08).toFixed(3)})`
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x1, y1)
    c.lineTo(x2, y2)
    c.stroke()

    // Junction pad
    c.fillStyle = 'rgba(125, 211, 252, 0.28)'
    c.beginPath()
    c.arc(x1, y1, 2, 0, Math.PI * 2)
    c.fill()

    // Moving luminous packet
    const u = (t * tr.speed * (0.8 + energy * 0.6) + tr.phase) % 1
    let pxDot: number
    let pyDot: number
    if (u < 0.5) {
      const f = u * 2
      pxDot = x0 + (x1 - x0) * f
      pyDot = y0 + (y1 - y0) * f
    } else {
      const f = (u - 0.5) * 2
      pxDot = x1 + (x2 - x1) * f
      pyDot = y1 + (y2 - y1) * f
    }
    drawGlow(
      c,
      pxDot,
      pyDot,
      9,
      tr.hue > 0.35 ? 'rgba(125, 249, 255, 0.92)' : 'rgba(129, 140, 248, 0.92)',
    )
  }

  // Core holographic bloom
  const sphereR = minDim * (0.24 + energy * 0.03)
  drawGlow(
    c,
    cx,
    cy,
    sphereR * 2.5,
    `rgba(37, 150, 255, ${(0.26 + energy * 0.18).toFixed(3)})`,
    'rgba(99, 102, 241, 0.08)',
  )

  // True 3D rotating Fibonacci holographic sphere
  const rotY = t * (0.42 + energy * 0.25) + smoothPx * 0.65
  const rotX = 0.38 + Math.sin(t * 0.3) * 0.18 + smoothPy * 0.45
  const cosY = Math.cos(rotY)
  const sinY = Math.sin(rotY)
  const cosX = Math.cos(rotX)
  const sinX = Math.sin(rotX)

  const projected: { sx: number; sy: number; z: number }[] = []
  for (let i = 0; i < spherePoints.length; i++) {
    const p = spherePoints[i]!
    const x1 = p.x * cosY - p.z * sinY
    const z1 = p.x * sinY + p.z * cosY
    const y2 = p.y * cosX - z1 * sinX
    const z2 = p.y * sinX + z1 * cosX
    const persp = 2.6 / (2.6 - z2)
    projected.push({
      sx: cx + x1 * sphereR * persp,
      sy: cy + y2 * sphereR * persp,
      z: z2,
    })
  }

  // Connect nearby front-facing nodes into holographic mesh
  const maxEdge = sphereR * 0.56
  c.lineWidth = 0.9
  for (let i = 0; i < projected.length; i++) {
    const a = projected[i]!
    if (a.z < -0.35) continue
    for (let j = i + 1; j < projected.length; j++) {
      const b = projected[j]!
      if (b.z < -0.35) continue
      const d = Math.hypot(a.sx - b.sx, a.sy - b.sy)
      if (d < maxEdge) {
        const depth = ((a.z + b.z) * 0.5 + 1) * 0.5
        const alpha = (1 - d / maxEdge) * depth * (0.34 + energy * 0.28)
        c.strokeStyle = `rgba(56, 224, 255, ${alpha.toFixed(3)})`
        c.beginPath()
        c.moveTo(a.sx, a.sy)
        c.lineTo(b.sx, b.sy)
        c.stroke()
      }
    }
  }

  // Draw glowing sphere vertices
  for (let i = 0; i < projected.length; i++) {
    const p = projected[i]!
    const depth = (p.z + 1) * 0.5
    const r = 1.1 + depth * 2.1
    c.fillStyle = `rgba(186, 245, 255, ${(0.18 + depth * 0.78).toFixed(3)})`
    c.beginPath()
    c.arc(p.sx, p.sy, r, 0, Math.PI * 2)
    c.fill()
  }

  // Counter-rotating precision HUD gyro rings
  const rings = [
    { r: sphereR * 1.32, tilt: 0.36, speed: 0.32, color: 'rgba(56, 224, 255, 0.45)', dash: [24, 10, 6, 10] },
    { r: sphereR * 1.56, tilt: -0.44, speed: -0.22, color: 'rgba(129, 140, 248, 0.36)', dash: [8, 12] },
  ]
  for (const rg of rings) {
    c.save()
    c.translate(cx, cy)
    c.rotate(rg.tilt + Math.sin(t * 0.4) * 0.1)
    c.scale(1, 0.42)
    c.rotate(t * rg.speed)
    c.strokeStyle = rg.color
    c.lineWidth = 1.6
    c.setLineDash(rg.dash)
    c.beginPath()
    c.arc(0, 0, rg.r, 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }

  // Outer HUD telemetry brackets
  const hudR = sphereR * 1.72
  c.save()
  c.translate(cx, cy)
  c.rotate(t * 0.08)
  c.strokeStyle = `rgba(125, 211, 252, ${(0.22 + energy * 0.24).toFixed(3)})`
  c.lineWidth = 1.4
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2
    c.beginPath()
    c.arc(0, 0, hudR, a - 0.18, a + 0.18)
    c.stroke()
  }
  c.restore()

  c.restore()
}

// ============================================================================
// 3. JOURNEY / GUIDE / TRAVEL
//    Orbital Sunrise Horizon + Atmospheric Limb Scattering + Celestial Compass + Flight Trails
// ============================================================================
function renderJourney(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#040714'],
    [0.36, '#0c1638'],
    [0.68, '#1e204a'],
    [0.86, '#362344'],
    [1, '#090914'],
  ])

  const px = smoothPx * 22
  const py = smoothPy * 16
  const cx = w * 0.5 + px * 0.8
  const cy = h * 0.4 + py * 0.7
  const minDim = Math.min(w, h)

  c.save()
  c.globalCompositeOperation = 'lighter'

  // Deep multi-layer starfield
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]!
    const sx = (((s.x + t * 0.005 * s.size) % 1) + 1) % 1 * w + px * s.size * 0.4
    const sy = s.y * h * 0.82 + py * s.size * 0.3
    const tw = 0.3 + 0.7 * Math.sin(t * s.speed + s.phase)
    c.fillStyle =
      s.hue > 0.72
        ? `rgba(255, 226, 158, ${(s.alpha * tw).toFixed(3)})`
        : `rgba(214, 232, 255, ${(s.alpha * tw * 0.9).toFixed(3)})`
    c.beginPath()
    c.arc(sx, sy, s.size * 0.75, 0, Math.PI * 2)
    c.fill()
  }

  // Curved planetary horizon (Orbital Sunrise view)
  const planetR = Math.max(w, h) * 1.45
  const planetX = w * 0.5 + px * 0.4
  const planetY = h * 0.84 + planetR

  // Golden sunrise flare on the horizon limb
  const sunX = w * 0.5 + px * 0.65
  const sunY = h * 0.835
  drawGlow(
    c,
    sunX,
    sunY,
    Math.max(w, h) * 0.58,
    `rgba(255, 198, 112, ${(0.34 + energy * 0.16).toFixed(3)})`,
    'rgba(244, 114, 182, 0.12)',
  )
  drawGlow(
    c,
    sunX,
    sunY,
    Math.min(w, h) * 0.35,
    `rgba(255, 240, 195, ${(0.45 + energy * 0.2).toFixed(3)})`,
  )

  // Glowing atmospheric limb arc
  c.save()
  c.beginPath()
  c.arc(planetX, planetY, planetR + 3, Math.PI * 1.25, Math.PI * 1.75)
  c.strokeStyle = `rgba(125, 211, 252, ${(0.45 + energy * 0.28).toFixed(3)})`
  c.lineWidth = 6
  c.stroke()
  c.beginPath()
  c.arc(planetX, planetY, planetR + 1, Math.PI * 1.25, Math.PI * 1.75)
  c.strokeStyle = 'rgba(255, 236, 190, 0.85)'
  c.lineWidth = 2.2
  c.stroke()
  c.restore()

  // Dark planet silhouette body with tiny city light clusters
  c.save()
  c.globalCompositeOperation = 'source-over'
  c.fillStyle = '#060813'
  c.beginPath()
  c.arc(planetX, planetY, planetR, 0, Math.PI * 2)
  c.fill()
  c.restore()

  // Celestial armillary compass rose floating above the horizon
  const compR = minDim * 0.29
  c.save()
  c.translate(cx, cy)

  // Outer & inner calibrated rings
  c.strokeStyle = `rgba(253, 218, 145, ${(0.28 + energy * 0.24).toFixed(3)})`
  c.lineWidth = 1.4
  c.beginPath()
  c.arc(0, 0, compR, 0, Math.PI * 2)
  c.stroke()

  c.strokeStyle = `rgba(147, 197, 253, ${(0.24 + energy * 0.18).toFixed(3)})`
  c.lineWidth = 1
  c.beginPath()
  c.arc(0, 0, compR * 0.78, 0, Math.PI * 2)
  c.stroke()

  // 3D tilted meridian ellipses
  c.save()
  c.rotate(t * 0.08)
  c.strokeStyle = `rgba(253, 218, 145, ${(0.18 + energy * 0.16).toFixed(3)})`
  c.beginPath()
  c.ellipse(0, 0, compR * 0.96, compR * 0.34, 0.45, 0, Math.PI * 2)
  c.stroke()
  c.beginPath()
  c.ellipse(0, 0, compR * 0.96, compR * 0.34, -0.45, 0, Math.PI * 2)
  c.stroke()
  c.restore()

  // Rotating fine degree ticks
  c.save()
  c.rotate(-t * 0.1)
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    const major = i % 12 === 0
    const mid = i % 4 === 0
    const len = major ? 12 : mid ? 7 : 3.5
    c.strokeStyle = major
      ? 'rgba(255, 232, 165, 0.85)'
      : mid
        ? 'rgba(253, 211, 128, 0.42)'
        : 'rgba(186, 220, 255, 0.22)'
    c.lineWidth = major ? 2 : 1
    c.beginPath()
    c.moveTo(Math.cos(a) * (compR - len), Math.sin(a) * (compR - len))
    c.lineTo(Math.cos(a) * compR, Math.sin(a) * compR)
    c.stroke()
  }
  c.restore()

  // 8-point faceted compass star needle
  c.save()
  c.rotate(Math.sin(t * 0.38) * 0.22 + smoothPx * 0.25)
  const drawSpike = (len: number, halfW: number, rot: number, fill: string) => {
    c.save()
    c.rotate(rot)
    c.fillStyle = fill
    c.beginPath()
    c.moveTo(0, -len)
    c.lineTo(halfW, 0)
    c.lineTo(0, len)
    c.lineTo(-halfW, 0)
    c.closePath()
    c.fill()
    c.restore()
  }
  drawSpike(compR * 0.46, compR * 0.055, Math.PI / 4, 'rgba(147, 197, 253, 0.35)')
  drawSpike(compR * 0.46, compR * 0.055, -Math.PI / 4, 'rgba(147, 197, 253, 0.35)')
  drawSpike(compR * 0.78, compR * 0.075, 0, `rgba(255, 228, 152, ${(0.55 + energy * 0.3).toFixed(3)})`)
  drawSpike(compR * 0.78, compR * 0.075, Math.PI / 2, `rgba(255, 210, 130, ${(0.35 + energy * 0.22).toFixed(3)})`)
  drawGlow(c, 0, 0, 14, 'rgba(255, 248, 220, 0.95)')
  c.restore()
  c.restore()

  // Sweeping great-circle flight arcs with comet-tail beacons
  const routes = [
    { x0: -0.06, y0: 0.82, cpx: 0.36, cpy: 0.12, x1: 1.06, y1: 0.62, speed: 0.19, phase: 0.05 },
    { x0: 1.06, y0: 0.36, cpx: 0.56, cpy: 0.68, x1: -0.06, y1: 0.46, speed: 0.15, phase: 0.48 },
    { x0: 0.08, y0: 0.86, cpx: 0.54, cpy: 0.22, x1: 0.96, y1: 0.18, speed: 0.17, phase: 0.78 },
  ]
  for (const rt of routes) {
    const x0 = rt.x0 * w
    const y0 = rt.y0 * h
    const cpx = rt.cpx * w + px * 0.6
    const cpy = rt.cpy * h + py * 0.5
    const x1 = rt.x1 * w
    const y1 = rt.y1 * h

    c.strokeStyle = `rgba(253, 218, 145, ${(0.14 + energy * 0.14).toFixed(3)})`
    c.lineWidth = 1.1
    c.setLineDash([4, 7])
    c.beginPath()
    c.moveTo(x0, y0)
    c.quadraticCurveTo(cpx, cpy, x1, y1)
    c.stroke()
    c.setLineDash([])

    // Glowing comet tail along curve
    const uHead = (t * rt.speed + rt.phase) % 1
    for (let k = 0; k < 10; k++) {
      const u = uHead - k * 0.012
      if (u < 0) continue
      const inv = 1 - u
      const bx = inv * inv * x0 + 2 * inv * u * cpx + u * u * x1
      const by = inv * inv * y0 + 2 * inv * u * cpy + u * u * y1
      const fade = 1 - k / 10
      drawGlow(
        c,
        bx,
        by,
        k === 0 ? 14 : 6 * fade,
        `rgba(255, 240, 185, ${(fade * (k === 0 ? 0.95 : 0.45)).toFixed(3)})`,
      )
    }
  }

  c.restore()
}

// ============================================================================
// 4. HISTORY / HERITAGE
//    Grand Renaissance Astronomical Clock + Interlocking Brass Gears + God-Rays + Rising Golden Sands
// ============================================================================
function renderHistory(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#0c0603'],
    [0.38, '#1f1208'],
    [0.74, '#321c0c'],
    [1, '#100804'],
  ])

  const px = smoothPx * 20
  const py = smoothPy * 16
  const cx = w * 0.5 + px
  const cy = h * 0.45 + py
  const minDim = Math.min(w, h)

  c.save()
  c.globalCompositeOperation = 'lighter'

  // Cathedral-like volumetric god-rays streaming from top-center
  const rayOriginX = w * 0.5 + px * 0.4
  const rayOriginY = -h * 0.15
  for (let i = -3; i <= 3; i++) {
    const spread = i * 0.17 + Math.sin(t * 0.25 + i) * 0.04
    const xEnd = rayOriginX + Math.sin(spread) * h * 1.45
    const yEnd = h * 1.15
    const beamW = minDim * (0.12 + (i % 2 === 0 ? 0.05 : 0))
    const grad = c.createLinearGradient(rayOriginX, rayOriginY, xEnd, yEnd)
    grad.addColorStop(0, `rgba(255, 210, 125, ${(0.09 + energy * 0.06).toFixed(3)})`)
    grad.addColorStop(0.6, `rgba(245, 166, 56, ${(0.045 + energy * 0.03).toFixed(3)})`)
    grad.addColorStop(1, 'rgba(245, 166, 56, 0)')
    c.fillStyle = grad
    c.beginPath()
    c.moveTo(rayOriginX - beamW * 0.2, rayOriginY)
    c.lineTo(rayOriginX + beamW * 0.2, rayOriginY)
    c.lineTo(xEnd + beamW, yEnd)
    c.lineTo(xEnd - beamW, yEnd)
    c.closePath()
    c.fill()
  }

  // Warm solar core halo
  drawGlow(
    c,
    cx,
    cy,
    minDim * 0.62,
    `rgba(245, 166, 56, ${(0.24 + energy * 0.16).toFixed(3)})`,
    'rgba(180, 83, 9, 0.08)',
  )

  // Helper to draw a precision toothed brass gear ring
  const drawGear = (
    gx: number,
    gy: number,
    r: number,
    teeth: number,
    rot: number,
    alpha: number,
  ) => {
    c.save()
    c.translate(gx, gy)
    c.rotate(rot)
    c.strokeStyle = `rgba(245, 194, 102, ${alpha.toFixed(3)})`
    c.lineWidth = 1.4
    c.beginPath()
    const toothH = Math.max(4, r * 0.075)
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2
      const a1 = ((i + 0.35) / teeth) * Math.PI * 2
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2
      const a3 = ((i + 0.85) / teeth) * Math.PI * 2
      if (i === 0) c.moveTo(Math.cos(a0) * r, Math.sin(a0) * r)
      else c.lineTo(Math.cos(a0) * r, Math.sin(a0) * r)
      c.lineTo(Math.cos(a1) * (r + toothH), Math.sin(a1) * (r + toothH))
      c.lineTo(Math.cos(a2) * (r + toothH), Math.sin(a2) * (r + toothH))
      c.lineTo(Math.cos(a3) * r, Math.sin(a3) * r)
    }
    c.closePath()
    c.stroke()

    // Inner spoke ring
    c.beginPath()
    c.arc(0, 0, r * 0.78, 0, Math.PI * 2)
    c.stroke()
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2
      c.beginPath()
      c.moveTo(Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22)
      c.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78)
      c.stroke()
    }
    c.restore()
  }

  // Secondary meshing side gears
  const mainR = minDim * 0.34
  drawGear(
    cx - mainR * 0.86,
    cy + mainR * 0.62,
    mainR * 0.32,
    18,
    -t * 0.24,
    0.16 + energy * 0.14,
  )
  drawGear(
    cx + mainR * 0.82,
    cy - mainR * 0.58,
    mainR * 0.28,
    16,
    t * 0.28,
    0.16 + energy * 0.14,
  )

  // Grand central Astronomical Clock / Astrolabe
  drawGear(cx, cy, mainR * 0.52, 24, t * 0.14, 0.24 + energy * 0.22)

  const dialRings = [
    { r: mainR * 0.82, speed: -0.09, ticks: 36, width: 1.5 },
    { r: mainR * 1.06, speed: 0.05, ticks: 60, width: 1.3 },
    { r: mainR * 1.24, speed: -0.03, ticks: 72, width: 1.0 },
  ]
  for (let idx = 0; idx < dialRings.length; idx++) {
    const dr = dialRings[idx]!
    c.save()
    c.translate(cx, cy)
    c.rotate(t * dr.speed * (1 + energy * 0.3))
    c.strokeStyle = `rgba(251, 204, 114, ${(0.28 + energy * 0.24 - idx * 0.04).toFixed(3)})`
    c.lineWidth = dr.width
    c.beginPath()
    c.arc(0, 0, dr.r, 0, Math.PI * 2)
    c.stroke()
    for (let i = 0; i < dr.ticks; i++) {
      const a = (i / dr.ticks) * Math.PI * 2
      const major = i % 5 === 0
      const len = major ? 10 : 4
      c.beginPath()
      c.moveTo(Math.cos(a) * (dr.r - len), Math.sin(a) * (dr.r - len))
      c.lineTo(Math.cos(a) * dr.r, Math.sin(a) * dr.r)
      c.stroke()
    }
    c.restore()
  }

  // Eccentric golden ecliptic ring + orbiting Sun & Moon medallions
  c.save()
  c.translate(cx, cy)
  c.rotate(t * 0.16)
  const eccR = mainR * 0.72
  c.strokeStyle = `rgba(255, 224, 150, ${(0.34 + energy * 0.24).toFixed(3)})`
  c.lineWidth = 1.6
  c.beginPath()
  c.arc(mainR * 0.14, 0, eccR, 0, Math.PI * 2)
  c.stroke()

  // Orbiting Sun orb
  const sunA = t * 0.45
  const sx = mainR * 0.14 + Math.cos(sunA) * eccR
  const sy = Math.sin(sunA) * eccR
  drawGlow(c, sx, sy, 18, 'rgba(255, 232, 155, 0.95)', 'rgba(245, 158, 11, 0.35)')

  // Orbiting Moon orb opposite
  const mx = mainR * 0.14 + Math.cos(sunA + Math.PI) * eccR
  const my = Math.sin(sunA + Math.PI) * eccR
  drawGlow(c, mx, my, 12, 'rgba(226, 232, 240, 0.85)')
  c.restore()

  // Swirling rising golden sands of time
  for (let i = 0; i < embers.length; i++) {
    const e = embers[i]!
    const spiral = Math.sin(t * 0.7 + e.phase) * e.sway
    const x = (((e.x + spiral) % 1) + 1) % 1 * w + px * 0.45
    const y = (((e.y - t * e.vy * 0.55) % 1) + 1) % 1 * h + py * 0.3
    const flicker = 0.45 + 0.55 * Math.sin(t * 3.1 + e.phase)
    drawGlow(
      c,
      x,
      y,
      e.size * 2.6,
      `rgba(255, 214, 120, ${(e.alpha * flicker * 0.75).toFixed(3)})`,
    )
  }

  c.restore()
}

// ============================================================================
// 5. COURAGE / SPORTS / DARE
//    3D Radial Hyper-Velocity Warp Tunnel + Interwoven Molten Energy Ribbons + Shockwaves
// ============================================================================
function renderCourage(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#100206'],
    [0.42, '#280710'],
    [0.78, '#42100d'],
    [1, '#120306'],
  ])

  const cx = w * 0.5 + smoothPx * 34
  const cy = h * 0.48 + smoothPy * 26
  const minDim = Math.min(w, h)
  const diag = Math.hypot(w, h)

  c.save()
  c.globalCompositeOperation = 'lighter'

  // Intense supernova core
  drawGlow(
    c,
    cx,
    cy,
    minDim * 0.62,
    `rgba(255, 88, 48, ${(0.32 + energy * 0.22).toFixed(3)})`,
    'rgba(225, 29, 72, 0.12)',
  )

  // 3D Radial High-Speed Warp Tunnel
  const speedMult = 0.55 + energy * 0.95
  for (let i = 0; i < warpParticles.length; i++) {
    const wp = warpParticles[i]!
    const z = (wp.z + t * wp.speed * speedMult) % 1
    const prevZ = Math.max(0.01, z - (0.06 + energy * 0.09) * wp.speed)
    const r1 = prevZ * prevZ * diag * 0.68
    const r2 = z * z * diag * 0.68
    const cosA = Math.cos(wp.angle)
    const sinA = Math.sin(wp.angle)
    const x1 = cx + cosA * r1
    const y1 = cy + sinA * r1
    const x2 = cx + cosA * r2
    const y2 = cy + sinA * r2

    const alpha = Math.min(1, z * 1.4) * (0.35 + energy * 0.5)
    const grad = c.createLinearGradient(x1, y1, x2, y2)
    grad.addColorStop(0, 'rgba(255, 60, 40, 0)')
    grad.addColorStop(
      0.7,
      wp.hue > 0.45
        ? `rgba(255, 92, 54, ${alpha.toFixed(3)})`
        : `rgba(255, 196, 68, ${alpha.toFixed(3)})`,
    )
    grad.addColorStop(1, `rgba(255, 248, 225, ${(alpha * 1.15).toFixed(3)})`)
    c.strokeStyle = grad
    c.lineWidth = wp.size * (0.5 + z * 1.4)
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.stroke()
  }

  // Interwoven surging neon plasma ribbons
  const ribbonConfigs = [
    { offset: 0, amp: 0.14, freq: 2.4, speed: 2.2, color: 'rgba(255, 96, 60, 0.58)', width: 2.6 },
    { offset: 2.1, amp: 0.11, freq: 3.1, speed: -1.8, color: 'rgba(255, 196, 68, 0.52)', width: 2.0 },
    { offset: 4.2, amp: 0.08, freq: 1.9, speed: 1.5, color: 'rgba(244, 63, 94, 0.48)', width: 1.6 },
  ]
  c.save()
  c.translate(cx, cy)
  c.rotate(-0.42)
  for (const rb of ribbonConfigs) {
    c.strokeStyle = rb.color
    c.lineWidth = rb.width
    c.beginPath()
    const steps = 36
    for (let s = 0; s <= steps; s++) {
      const u = s / steps - 0.5
      const x = u * diag * 1.1
      const env = Math.cos(u * Math.PI)
      const y =
        Math.sin(u * Math.PI * rb.freq + t * rb.speed + rb.offset) *
        minDim *
        rb.amp *
        env *
        (0.7 + energy * 0.55)
      if (s === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }
  c.restore()

  // Expanding kinetic shockwave rings with dynamic HUD speed arcs
  for (let i = 0; i < 4; i++) {
    const phase = (t * (0.42 + energy * 0.3) + i * 0.25) % 1
    const r = minDim * (0.06 + phase * 0.62)
    const alpha = (1 - phase) * (0.42 + energy * 0.28)
    c.strokeStyle =
      i % 2 === 0
        ? `rgba(255, 110, 64, ${alpha.toFixed(3)})`
        : `rgba(255, 208, 86, ${(alpha * 0.88).toFixed(3)})`
    c.lineWidth = 2.8 * (1 - phase) + 0.8
    c.beginPath()
    c.arc(cx, cy, r, 0, Math.PI * 2)
    c.stroke()
  }

  c.restore()
}

// ============================================================================
// 6–10. NAVIGATION CATEGORY THEMES (upgraded with rich layered depth)
// ============================================================================
function renderCommon(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#140e1c'],
    [0.5, '#2b1b2f'],
    [1, '#171018'],
  ])
  c.save()
  c.globalCompositeOperation = 'lighter'
  drawGlow(c, w * 0.72, h * 0.26, Math.max(w, h) * 0.65, 'rgba(251, 146, 60, 0.32)', 'rgba(244, 114, 182, 0.12)')
  drawGlow(c, w * 0.24, h * 0.78, Math.max(w, h) * 0.55, 'rgba(244, 114, 182, 0.25)')
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = `rgba(253, 186, 116, ${(0.14 + i * 0.045).toFixed(3)})`
    c.lineWidth = 1.6
    c.beginPath()
    for (let s = 0; s <= 28; s++) {
      const u = s / 28
      const x = u * w
      const y = h * (0.26 + i * 0.13) + Math.sin(u * Math.PI * 2.6 + t * 0.65 + i * 0.9) * h * 0.075
      if (s === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }
  for (let i = 0; i < Math.min(24, embers.length); i++) {
    const e = embers[i]!
    const x = e.x * w + Math.sin(t * 0.45 + e.phase) * 20
    const y = (((e.y - t * e.vy * 0.25) % 1) + 1) % 1 * h
    drawGlow(c, x, y, e.size * 7.5, `rgba(254, 215, 170, ${(e.alpha * 0.34).toFixed(3)})`)
  }
  c.restore()
}

function renderDevelopment(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#020f12'],
    [0.5, '#062028'],
    [1, '#030e15'],
  ])
  c.save()
  c.globalCompositeOperation = 'lighter'
  drawGlow(c, w * 0.5, h * 0.48, Math.min(w, h) * 0.65, 'rgba(20, 184, 166, 0.22)')
  for (let i = 0; i < rainCols.length; i++) {
    const r = rainCols[i]!
    const x = r.x * w
    const y = ((r.y + t * r.speed * (0.7 + energy * 0.55)) % 1.25 - 0.12) * h
    const len = r.len * h
    const grad = c.createLinearGradient(x, y - len, x, y)
    grad.addColorStop(0, 'rgba(16, 185, 129, 0)')
    grad.addColorStop(0.78, `rgba(45, 212, 191, ${(r.alpha * 0.62).toFixed(3)})`)
    grad.addColorStop(1, 'rgba(209, 250, 229, 0.92)')
    c.strokeStyle = grad
    c.lineWidth = 1.8
    c.beginPath()
    c.moveTo(x, y - len)
    c.lineTo(x, y)
    c.stroke()
    drawGlow(c, x, y, 5, 'rgba(167, 243, 208, 0.75)')
  }
  c.restore()
}

function renderDesign(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#0f0822'],
    [0.5, '#1d103a'],
    [1, '#0d071d'],
  ])
  c.save()
  c.globalCompositeOperation = 'lighter'
  const m = Math.max(w, h)
  const blobs = [
    { x: 0.28 + Math.sin(t * 0.52) * 0.16, y: 0.34 + Math.cos(t * 0.42) * 0.14, r: 0.48, c: 'rgba(236, 72, 153, 0.36)' },
    { x: 0.72 + Math.cos(t * 0.46) * 0.15, y: 0.54 + Math.sin(t * 0.56) * 0.16, r: 0.52, c: 'rgba(139, 92, 246, 0.38)' },
    { x: 0.48 + Math.sin(t * 0.66) * 0.18, y: 0.74 + Math.cos(t * 0.36) * 0.12, r: 0.42, c: 'rgba(56, 189, 248, 0.32)' },
  ]
  for (const b of blobs) {
    drawGlow(c, b.x * w, b.y * h, m * b.r, b.c)
  }
  for (let i = 0; i < 4; i++) {
    c.strokeStyle = `rgba(248, 195, 255, ${(0.22 + i * 0.06).toFixed(3)})`
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(0, h * (0.2 + i * 0.2))
    c.bezierCurveTo(
      w * 0.33,
      h * (0.08 + Math.sin(t * 0.72 + i) * 0.28),
      w * 0.66,
      h * (0.86 + Math.cos(t * 0.62 + i) * 0.22),
      w,
      h * (0.3 + i * 0.18),
    )
    c.stroke()
  }
  c.restore()
}

function renderEntertainment(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#0b0519'],
    [0.52, '#1d0a38'],
    [1, '#100620'],
  ])
  c.save()
  c.globalCompositeOperation = 'lighter'
  const minDim = Math.min(w, h)
  drawGlow(c, w * 0.5, h * 0.42, minDim * 0.58, 'rgba(217, 70, 239, 0.32)', 'rgba(56, 189, 248, 0.1)')
  const waves = [
    { color: 'rgba(232, 121, 249, 0.65)', amp: 0.095, freq: 3.4, speed: 1.8 },
    { color: 'rgba(56, 189, 248, 0.58)', amp: 0.07, freq: 4.8, speed: -1.4 },
    { color: 'rgba(251, 113, 133, 0.52)', amp: 0.055, freq: 2.6, speed: 1.2 },
  ]
  for (let wi = 0; wi < waves.length; wi++) {
    const wv = waves[wi]!
    c.strokeStyle = wv.color
    c.lineWidth = 2.2
    c.beginPath()
    for (let s = 0; s <= 36; s++) {
      const u = s / 36
      const x = u * w
      const env = Math.sin(u * Math.PI)
      const y =
        h * 0.54 +
        Math.sin(u * Math.PI * wv.freq + t * wv.speed + wi) * h * wv.amp * env * (0.75 + energy * 0.6)
      if (s === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }
  c.restore()
}

function renderServices(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  fillBg(c, w, h, [
    [0, '#040e1a'],
    [0.5, '#0a1e36'],
    [1, '#051120'],
  ])
  c.save()
  c.globalCompositeOperation = 'lighter'
  const cx = w * 0.5
  const cy = h * 0.48
  const minDim = Math.min(w, h)
  drawGlow(c, cx, cy, minDim * 0.55, 'rgba(59, 130, 246, 0.28)')
  for (let i = 0; i < 3; i++) {
    const r = minDim * (0.17 + i * 0.13)
    const startA = t * (0.45 - i * 0.14)
    c.strokeStyle = `rgba(96, 165, 250, ${(0.34 - i * 0.07).toFixed(3)})`
    c.lineWidth = 1.6
    c.beginPath()
    c.arc(cx, cy, r, startA, startA + Math.PI * 1.45)
    c.stroke()
    drawGlow(c, cx + Math.cos(startA) * r, cy + Math.sin(startA) * r, 7, 'rgba(147, 197, 253, 0.9)')
  }
  c.strokeStyle = 'rgba(52, 211, 153, 0.65)'
  c.lineWidth = 1.9
  c.beginPath()
  for (let s = 0; s <= 44; s++) {
    const u = s / 44
    const x = u * w
    const pulsePos = (t * 0.36) % 1
    const dist = Math.abs(u - pulsePos)
    const spike =
      dist < 0.08
        ? Math.sin(((u - pulsePos) / 0.08) * Math.PI * 2) * h * 0.11 * (1 - dist / 0.08)
        : 0
    const y = h * 0.58 + spike
    if (s === 0) c.moveTo(x, y)
    else c.lineTo(x, y)
  }
  c.stroke()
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

  const t = (now - startTime) / 1000

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  switch (props.theme) {
    case 'nature':
      renderNature(ctx, width, height, t)
      break
    case 'technology':
      renderTechnology(ctx, width, height, t)
      break
    case 'journey':
      renderJourney(ctx, width, height, t)
      break
    case 'history':
      renderHistory(ctx, width, height, t)
      break
    case 'courage':
      renderCourage(ctx, width, height, t)
      break
    case 'common':
      renderCommon(ctx, width, height, t)
      break
    case 'development':
      renderDevelopment(ctx, width, height, t)
      break
    case 'design':
      renderDesign(ctx, width, height, t)
      break
    case 'entertainment':
      renderEntertainment(ctx, width, height, t)
      break
    case 'services':
      renderServices(ctx, width, height, t)
      break
  }
}

function loop(now: number) {
  rafId = null
  if (document.hidden) return
  drawFrame(now)
  rafId = window.requestAnimationFrame(loop)
}

function startLoop() {
  if (rafId !== null) return
  lastFrameTime = performance.now()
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
  drawFrame(performance.now())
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
    drawFrame(performance.now())
  },
)

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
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
