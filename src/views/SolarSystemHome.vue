<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  Globe2,
  Home,
  Info,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import {
  BODY_BY_ID,
  SOLAR_BODIES,
  computeOrbitPosition,
  formatSolarDate,
  orbitVisualRadius,
  type SolarBody,
} from '@/data/solarSystem'
import { getBodyTexture } from '@/utils/solarTextures'
import { getSolarSphereRenderer } from '@/utils/solarSphereRenderer'

const props = defineProps<{
  initialPlanetId: string | null
}>()

const emit = defineEmits<{
  back: []
  'planet-change': [planetId: string | null]
}>()

type SpeedOption = { id: string; label: string; msPerSecond: number; hint: string }

const SPEED_OPTIONS: readonly SpeedOption[] = [
  { id: 'pause', label: '暂停', msPerSecond: 0, hint: '定格当前星历' },
  { id: 'realtime', label: '实时', msPerSecond: 1000, hint: '与当前真实时间同步' },
  { id: '1d', label: '1 天/秒', msPerSecond: 86400000, hint: '一日一秒' },
  { id: '10d', label: '10 天/秒', msPerSecond: 864000000, hint: '清晰观赏内行星公转' },
  { id: '1m', label: '1 月/秒', msPerSecond: 2629800000, hint: '快速推进月相与公转' },
  { id: '1y', label: '1 年/秒', msPerSecond: 31557600000, hint: '观赏外行星运行' },
]

const selectedId = ref<string | null>(
  props.initialPlanetId && BODY_BY_ID.has(props.initialPlanetId) ? props.initialPlanetId : null,
)
const speedId = ref('10d')
const focusInner = ref(false)
const paused = ref(false)
const zoom = ref(1)
const detailZoom = ref(1)
const viewAngle = ref(-0.32)
const viewTilt = ref(0.56)
const hoveredId = ref<string | null>(null)
const displayDate = ref(formatSolarDate(Date.now()))
const isNarrow = ref(false)
const reduceMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const selectedBody = computed<SolarBody | null>(() =>
  selectedId.value ? BODY_BY_ID.get(selectedId.value) ?? null : null,
)
const hoveredBody = computed<SolarBody | null>(() =>
  hoveredId.value ? BODY_BY_ID.get(hoveredId.value) ?? null : null,
)
const activeSpeed = computed(
  () => SPEED_OPTIONS.find((s) => s.id === speedId.value) ?? SPEED_OPTIONS[3]!,
)
const planetBodies = computed(() => SOLAR_BODIES.filter((b) => b.id !== 'sun'))

watch(
  () => props.initialPlanetId,
  (id) => {
    const next = id && BODY_BY_ID.has(id) ? id : null
    if (next !== selectedId.value) selectedId.value = next
  },
)

function selectBody(id: string | null, origin?: { sx: number; sy: number; r: number }) {
  if (selectedId.value === id) return
  if (id && !selectedId.value) {
    const from = origin ?? overviewTargetFor(id)
    const to = detailGeometry()
    if (from) beginMorph(id, 1, from, to)
  } else if (!id && selectedId.value) {
    const prev = selectedId.value
    const from = detailGeometry()
    const to = overviewTargetFor(prev)
    if (to) beginMorph(prev, -1, from, to)
  } else if (id && selectedId.value) {
    // Switching directly between two planets: gentle fade handled by the detail panel
    morph = null
    skipPlanetId = null
  }
  selectedId.value = id
  hoveredId.value = null
  detailZoom.value = 1
  emit('planet-change', id)
}

function stepBody(delta: number) {
  const idx = selectedId.value
    ? SOLAR_BODIES.findIndex((b) => b.id === selectedId.value)
    : -1
  const nextIdx = (idx + delta + SOLAR_BODIES.length) % SOLAR_BODIES.length
  selectBody(SOLAR_BODIES[nextIdx]!.id)
}

function setSpeed(id: string) {
  speedId.value = id
  paused.value = false
  if (id === 'realtime') simTimeMs = Date.now()
}

function resetToNow() {
  simTimeMs = Date.now()
  displayDate.value = formatSolarDate(simTimeMs)
  speedId.value = 'realtime'
  paused.value = false
}

function adjustZoom(delta: number) {
  zoom.value = Math.max(0.62, Math.min(2.1, zoom.value + delta))
}

function adjustDetailZoom(delta: number) {
  detailZoom.value = Math.max(0.72, Math.min(1.85, detailZoom.value + delta))
}

function resetDetailView() {
  detailZoom.value = 1
  detailLightAngle = -2.45
  paused.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (selectedId.value) selectBody(null)
    else emit('back')
  } else if (selectedId.value && event.key === 'ArrowLeft') {
    stepBody(-1)
  } else if (selectedId.value && event.key === 'ArrowRight') {
    stepBody(1)
  }
}

// ---------------------------------------------------------------------------
// Canvas engine
// ---------------------------------------------------------------------------
const wrapRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let rafId = 0
let lastFrame = 0
let lastDateSync = 0
let cssW = 0
let cssH = 0
let dpr = 1
let simTimeMs = Date.now()
let visualTime = 0
let hitTargets: { id: string; sx: number; sy: number; r: number; drawR: number }[] = []
let hoverPos = { x: 0, y: 0 }
let skipPlanetId: string | null = null
let transitionCanvas: HTMLCanvasElement | null = null
interface MorphState {
  id: string
  direction: 1 | -1
  fromX: number
  fromY: number
  fromR: number
  toX: number
  toY: number
  toR: number
  start: number
  duration: number
}
let morph: MorphState | null = null
let dragging = false
let dragMoved = false
let dragStart = { x: 0, y: 0, angle: 0, tilt: 0, spin: 0 }
let detailSpin = 0
let detailLightAngle = -2.45
let resizeObserver: ResizeObserver | null = null

// Deterministic pseudo-random starfield, asteroids and surface features
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
const rng = seeded(20260101)
const stars = Array.from({ length: 440 }, () => ({
  x: rng(),
  y: rng(),
  r: 0.3 + rng() * 1.35,
  alpha: 0.16 + rng() * 0.74,
  phase: rng() * Math.PI * 2,
  tint: rng(),
  flare: rng() > 0.965,
}))
const asteroids = Array.from({ length: 420 }, () => ({
  a: 2.1 + rng() * 1.25,
  ang: rng() * Math.PI * 2,
  speed: 0.0022 + rng() * 0.0018,
  size: 0.4 + rng() * 1.0,
  alpha: 0.14 + rng() * 0.38,
}))
const kuiper = Array.from({ length: 160 }, () => ({
  a: 31 + rng() * 9,
  ang: rng() * Math.PI * 2,
  speed: 0.0004 + rng() * 0.0003,
  size: 0.35 + rng() * 0.75,
  alpha: 0.08 + rng() * 0.18,
}))
const craters = Array.from({ length: 16 }, () => ({
  x: (rng() - 0.5) * 1.45,
  y: (rng() - 0.5) * 1.45,
  r: 0.06 + rng() * 0.13,
}))

function resize() {
  if (!wrapRef.value || !canvasRef.value) return
  cssW = Math.max(1, wrapRef.value.clientWidth)
  cssH = Math.max(1, wrapRef.value.clientHeight)
  dpr = Math.min(2, window.devicePixelRatio || 1)
  isNarrow.value = cssW < 900
  canvasRef.value.width = Math.round(cssW * dpr)
  canvasRef.value.height = Math.round(cssH * dpr)
  ctx = canvasRef.value.getContext('2d')
}

function drawBackground(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const bg = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78)
  bg.addColorStop(0, '#0a0d1f')
  bg.addColorStop(0.55, '#050714')
  bg.addColorStop(1, '#02030a')
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)

  // Subtle galactic nebula wash
  const nebulae: [number, number, number, string][] = [
    [0.18, 0.24, 0.42, 'rgba(76, 54, 156, 0.14)'],
    [0.82, 0.76, 0.46, 'rgba(30, 96, 152, 0.12)'],
    [0.68, 0.2, 0.3, 'rgba(156, 62, 118, 0.09)'],
  ]
  for (const [nx, ny, nr, color] of nebulae) {
    const g = c.createRadialGradient(w * nx, h * ny, 0, w * nx, h * ny, Math.max(w, h) * nr)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }

  // Diagonal galactic band with dark dust lanes
  c.save()
  c.translate(w * 0.5, h * 0.5)
  c.rotate(-0.42)
  const bandW = Math.max(w, h) * 1.35
  const bandH = Math.max(w, h) * 0.3
  const milky = c.createLinearGradient(0, -bandH, 0, bandH)
  milky.addColorStop(0, 'rgba(120, 140, 210, 0)')
  milky.addColorStop(0.32, 'rgba(140, 158, 220, 0.045)')
  milky.addColorStop(0.5, 'rgba(206, 202, 236, 0.078)')
  milky.addColorStop(0.68, 'rgba(136, 142, 208, 0.042)')
  milky.addColorStop(1, 'rgba(120, 140, 210, 0)')
  c.fillStyle = milky
  c.fillRect(-bandW, -bandH, bandW * 2, bandH * 2)
  for (const [offset, thick, alpha] of [
    [-0.035, 0.028, 0.26],
    [0.055, 0.022, 0.18],
  ] as const) {
    const lane = c.createLinearGradient(0, (offset - thick) * bandH, 0, (offset + thick) * bandH)
    lane.addColorStop(0, 'rgba(2, 3, 10, 0)')
    lane.addColorStop(0.5, `rgba(2, 3, 10, ${alpha})`)
    lane.addColorStop(1, 'rgba(2, 3, 10, 0)')
    c.fillStyle = lane
    c.fillRect(-bandW, (offset - thick) * bandH, bandW * 2, thick * 2 * bandH)
  }
  c.restore()

  c.save()
  c.globalCompositeOperation = 'lighter'
  for (const st of stars) {
    const twinkle = 0.72 + 0.28 * Math.sin(t * 1.35 + st.phase)
    const sx = st.x * w
    const sy = st.y * h
    c.globalAlpha = st.alpha * twinkle
    const color = st.tint > 0.86 ? '#ffd6b0' : st.tint < 0.14 ? '#a8d0ff' : '#f5f7ff'
    c.fillStyle = color
    c.beginPath()
    c.arc(sx, sy, st.r, 0, Math.PI * 2)
    c.fill()
    if (st.flare) {
      c.globalAlpha = st.alpha * twinkle * 0.45
      c.strokeStyle = color
      c.lineWidth = 0.6
      const len = st.r * 4.5
      c.beginPath()
      c.moveTo(sx - len, sy)
      c.lineTo(sx + len, sy)
      c.moveTo(sx, sy - len)
      c.lineTo(sx, sy + len)
      c.stroke()
    }
  }
  c.restore()
}

/** Map a cached equirectangular surface texture onto a sphere with horizontal slices. */
function paintTexturedSurface(
  c: CanvasRenderingContext2D,
  body: SolarBody,
  r: number,
  spin: number,
  t: number,
  detail: boolean,
) {
  const tex = getBodyTexture(body.id, detail)
  const bands = detail ? 108 : 30
  const uShift = (((spin / (Math.PI * 2)) % 1) + 1) % 1
  c.save()
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.clip()
  for (let i = 0; i < bands; i++) {
    const y0 = -r + (i / bands) * 2 * r
    const y1 = -r + ((i + 1) / bands) * 2 * r
    const ym = (y0 + y1) * 0.5
    const halfW = Math.sqrt(Math.max(0, r * r - ym * ym))
    if (halfW < 0.35) continue
    const sy = (i / bands) * tex.height
    const sh = Math.min(tex.height - sy, tex.height / bands + 0.65)
    const splitX = Math.round(uShift * tex.width)
    const leftW = tex.width - splitX
    const drawW = halfW * 2
    const frac = leftW / tex.width
    if (leftW > 0) {
      c.drawImage(tex, splitX, sy, leftW, sh, -halfW, y0, drawW * frac, y1 - y0 + 0.8)
    }
    if (splitX > 0) {
      c.drawImage(tex, 0, sy, splitX, sh, -halfW + drawW * frac, y0, drawW * (1 - frac), y1 - y0 + 0.8)
    }
  }
  if (body.id === 'sun') {
    c.globalCompositeOperation = 'lighter'
    const pulse = 0.08 + 0.04 * Math.sin(t * 1.8)
    const core = c.createRadialGradient(0, 0, r * 0.05, 0, 0, r)
    core.addColorStop(0, `rgba(255, 252, 224, ${0.42 + pulse})`)
    core.addColorStop(0.55, 'rgba(255, 208, 110, 0.18)')
    core.addColorStop(1, 'rgba(255, 120, 40, 0)')
    c.fillStyle = core
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

function paintSurface(
  c: CanvasRenderingContext2D,
  body: SolarBody,
  r: number,
  spin: number,
  t: number,
) {
  const offset = ((spin % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)

  if (body.id === 'sun') {
    const core = c.createRadialGradient(-r * 0.18, -r * 0.2, r * 0.06, 0, 0, r)
    core.addColorStop(0, '#fffbe0')
    core.addColorStop(0.42, '#ffd166')
    core.addColorStop(0.78, '#ff8c32')
    core.addColorStop(1, '#d94814')
    c.fillStyle = core
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + offset
      const rad = r * (0.18 + ((i * 37) % 100) / 150)
      const px = Math.cos(a) * rad
      const py = Math.sin(a) * rad
      c.globalAlpha = 0.1 + 0.08 * Math.sin(t * 2 + i)
      c.fillStyle = i % 3 === 0 ? '#fff6cf' : '#ffae4a'
      c.beginPath()
      c.arc(px, py, r * (0.045 + (i % 4) * 0.016), 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
    return
  }

  const base = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.05, 0, 0, r * 1.12)
  base.addColorStop(0, body.lightColor)
  base.addColorStop(0.48, body.baseColor)
  base.addColorStop(1, body.darkColor)
  c.fillStyle = base
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.fill()

  c.save()
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.clip()

  const band = (y: number, height: number, color: string, wave = 0) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(-r * 1.1, y * r)
    for (let x = -1.1; x <= 1.1; x += 0.15) {
      const wy = y * r + Math.sin(x * 3.2 + offset * 0.7 + wave) * r * 0.022
      c.lineTo(x * r, wy)
    }
    c.lineTo(r * 1.1, y * r + height * r)
    c.lineTo(-r * 1.1, y * r + height * r)
    c.closePath()
    c.fill()
  }

  switch (body.id) {
    case 'mercury': {
      for (const cr of craters) {
        const cx = ((((cr.x + offset / 6) % 2.4) + 2.4) % 2.4 - 1.2) * r
        const cy = cr.y * r
        c.fillStyle = 'rgba(56, 48, 46, 0.42)'
        c.beginPath()
        c.arc(cx, cy, cr.r * r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = 'rgba(255, 244, 228, 0.24)'
        c.lineWidth = Math.max(0.5, r * 0.012)
        c.beginPath()
        c.arc(cx, cy, cr.r * r, Math.PI * 0.85, Math.PI * 1.85)
        c.stroke()
      }
      break
    }
    case 'venus': {
      for (let i = -4; i <= 4; i++) {
        band(i * 0.21, 0.11, i % 2 === 0 ? 'rgba(255, 240, 196, 0.26)' : 'rgba(176, 120, 72, 0.24)', i)
      }
      break
    }
    case 'earth': {
      // Irregular continental landmasses drifting with rotation
      const continents: [number, number, number, number, number][] = [
        [-0.42, -0.28, 0.36, 0.28, 1.0],
        [0.28, -0.14, 0.42, 0.34, 2.4],
        [0.48, 0.4, 0.24, 0.2, 3.7],
        [-0.22, 0.48, 0.22, 0.18, 4.9],
      ]
      for (const [cx, cy, rx, ry, seed] of continents) {
        const drift = Math.sin(offset + seed) * r * 0.42
        c.fillStyle = 'rgba(76, 148, 96, 0.72)'
        c.beginPath()
        const pts = 11
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2
          const rough = 0.78 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.cos(a * 5 - seed)
          const px = cx * r + drift + Math.cos(a) * rx * r * rough
          const py = cy * r + Math.sin(a) * ry * r * rough
          if (i === 0) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(182, 186, 116, 0.28)'
        c.beginPath()
        c.ellipse(cx * r + drift + rx * r * 0.15, cy * r - ry * r * 0.1, rx * r * 0.38, ry * r * 0.32, 0.3, 0, Math.PI * 2)
        c.fill()
      }
      // Wispy high-altitude cloud veils rather than rigid stripes
      for (let i = -2; i <= 2; i++) {
        c.strokeStyle = 'rgba(255, 255, 255, 0.17)'
        c.lineWidth = r * (0.04 + (i % 2 === 0 ? 0.02 : 0))
        c.lineCap = 'round'
        c.beginPath()
        const cy = i * 0.32 * r
        c.moveTo(-r * 1.1, cy)
        c.bezierCurveTo(
          -r * 0.4, cy + Math.sin(offset + i) * r * 0.07,
          r * 0.35, cy - Math.cos(offset + i) * r * 0.07,
          r * 1.1, cy + Math.sin(offset * 0.8 + i) * r * 0.03,
        )
        c.stroke()
      }
      // Polar ice caps
      const northCap = c.createLinearGradient(0, -r, 0, -r * 0.68)
      northCap.addColorStop(0, 'rgba(250, 253, 255, 0.92)')
      northCap.addColorStop(1, 'rgba(250, 253, 255, 0)')
      c.fillStyle = northCap
      c.fillRect(-r, -r, r * 2, r * 0.34)
      break
    }
    case 'mars': {
      band(-0.08, 0.16, 'rgba(120, 48, 34, 0.38)', 1)
      band(0.22, 0.12, 'rgba(255, 176, 126, 0.25)', 2)
      c.fillStyle = 'rgba(92, 36, 26, 0.45)'
      c.beginPath()
      c.ellipse(Math.sin(offset) * r * 0.42, r * 0.08, r * 0.32, r * 0.16, -0.2, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = 'rgba(255, 246, 240, 0.85)'
      c.beginPath()
      c.ellipse(0, -r * 0.9, r * 0.4, r * 0.13, 0, 0, Math.PI * 2)
      c.fill()
      break
    }
    case 'jupiter': {
      const bands: [number, number, string][] = [
        [-0.72, 0.12, 'rgba(148, 92, 62, 0.52)'],
        [-0.5, 0.15, 'rgba(248, 224, 186, 0.42)'],
        [-0.28, 0.13, 'rgba(170, 100, 66, 0.5)'],
        [-0.06, 0.16, 'rgba(252, 232, 198, 0.38)'],
        [0.18, 0.14, 'rgba(154, 88, 58, 0.55)'],
        [0.42, 0.16, 'rgba(244, 214, 174, 0.4)'],
        [0.66, 0.12, 'rgba(138, 84, 58, 0.5)'],
      ]
      for (const [y, hgt, col] of bands) band(y, hgt, col, y * 3)
      // Great Red Spot drifting with rotation
      const spotX = Math.sin(offset * 0.6) * r * 0.55
      c.fillStyle = 'rgba(206, 86, 58, 0.86)'
      c.beginPath()
      c.ellipse(spotX, r * 0.24, r * 0.22, r * 0.11, -0.08, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = 'rgba(255, 214, 178, 0.55)'
      c.lineWidth = Math.max(0.6, r * 0.014)
      c.stroke()
      break
    }
    case 'saturn': {
      for (let i = -4; i <= 4; i++) {
        band(i * 0.21, 0.13, i % 2 === 0 ? 'rgba(255, 240, 200, 0.34)' : 'rgba(174, 136, 88, 0.3)', i)
      }
      break
    }
    case 'uranus': {
      for (let i = -3; i <= 3; i++) {
        band(i * 0.26, 0.14, 'rgba(220, 252, 252, 0.16)', i)
      }
      break
    }
    case 'neptune': {
      for (let i = -3; i <= 3; i++) {
        band(i * 0.25, 0.12, i % 2 ? 'rgba(140, 186, 255, 0.28)' : 'rgba(22, 46, 130, 0.3)', i)
      }
      c.fillStyle = 'rgba(24, 42, 110, 0.62)'
      c.beginPath()
      c.ellipse(Math.sin(offset * 0.7) * r * 0.45, r * 0.22, r * 0.24, r * 0.12, 0.1, 0, Math.PI * 2)
      c.fill()
      break
    }
  }
  c.restore()
}

function drawPlanetBody(
  c: CanvasRenderingContext2D,
  body: SolarBody,
  x: number,
  y: number,
  r: number,
  lightAngle: number,
  spin: number,
  t: number,
  detailed = false,
) {
  const isSun = body.id === 'sun'

  // Atmospheric / coronal outer glow
  c.save()
  c.globalCompositeOperation = 'lighter'
  const glowR = r * (isSun ? 3.4 : detailed ? 1.7 : 1.55)
  const glow = c.createRadialGradient(x, y, r * 0.45, x, y, glowR)
  glow.addColorStop(0, body.glowColor)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = glow
  c.beginPath()
  c.arc(x, y, glowR, 0, Math.PI * 2)
  c.fill()
  if (isSun) {
    // Layered inner corona + gently curved streamers (no hard radial wedges)
    const inner = c.createRadialGradient(x, y, r * 0.88, x, y, r * 1.9)
    inner.addColorStop(0, 'rgba(255, 184, 88, 0.30)')
    inner.addColorStop(0.38, 'rgba(255, 140, 48, 0.13)')
    inner.addColorStop(1, 'rgba(255, 96, 24, 0)')
    c.fillStyle = inner
    c.beginPath()
    c.arc(x, y, r * 1.9, 0, Math.PI * 2)
    c.fill()
    const outer = c.createRadialGradient(x, y, r * 1.2, x, y, r * 2.7)
    outer.addColorStop(0, 'rgba(255, 158, 64, 0.12)')
    outer.addColorStop(0.55, 'rgba(255, 116, 36, 0.04)')
    outer.addColorStop(1, 'rgba(255, 90, 20, 0)')
    c.fillStyle = outer
    c.beginPath()
    c.arc(x, y, r * 2.7, 0, Math.PI * 2)
    c.fill()
    const plumeCount = detailed ? 44 : 24
    for (let i = 0; i < plumeCount; i++) {
      const a = (i / plumeCount) * Math.PI * 2 + t * (i % 2 ? 0.03 : -0.02)
      const wave = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 2.3)
      const len = r * (1.1 + 0.28 * wave * wave)
      const spread = ((Math.PI * 2) / plumeCount) * (0.55 + 0.18 * Math.sin(i * 3.7))
      const g = c.createRadialGradient(x, y, r * 0.9, x, y, len)
      g.addColorStop(0, 'rgba(255, 208, 120, 0.10)')
      g.addColorStop(0.5, 'rgba(255, 146, 52, 0.04)')
      g.addColorStop(1, 'rgba(255, 110, 30, 0)')
      c.fillStyle = g
      c.beginPath()
      c.moveTo(x + Math.cos(a - spread) * r * 0.96, y + Math.sin(a - spread) * r * 0.96)
      c.quadraticCurveTo(
        x + Math.cos(a - spread * 0.4 + 0.07) * (r + len) * 0.55,
        y + Math.sin(a - spread * 0.4 + 0.07) * (r + len) * 0.55,
        x + Math.cos(a) * len,
        y + Math.sin(a) * len,
      )
      c.quadraticCurveTo(
        x + Math.cos(a + spread * 0.4 - 0.07) * (r + len) * 0.55,
        y + Math.sin(a + spread * 0.4 - 0.07) * (r + len) * 0.55,
        x + Math.cos(a + spread) * r * 0.96,
        y + Math.sin(a + spread) * r * 0.96,
      )
      c.closePath()
      c.fill()
    }
    if (detailed) {
      for (let i = 0; i < 6; i++) {
        const a = i * 1.07 + t * 0.045
        c.strokeStyle = i % 2 ? 'rgba(255, 152, 68, 0.36)' : 'rgba(255, 218, 140, 0.32)'
        c.lineWidth = Math.max(0.7, r * 0.009)
        c.beginPath()
        c.arc(
          x + Math.cos(a) * r * 0.99,
          y + Math.sin(a) * r * 0.99,
          r * (0.06 + 0.028 * Math.sin(t * 1.3 + i)),
          a - 0.9,
          a + 0.9,
        )
        c.stroke()
      }
    }
  }
  c.restore()

  // Rear half of planetary rings
  if (body.rings) drawRings(c, body, x, y, r, 'rear', lightAngle, detailed)

  c.save()
  c.translate(x, y)
  const renderedByWebGL = getSolarSphereRenderer().render(c, body.id, 0, 0, r, lightAngle, spin, t, detailed)
  if (!renderedByWebGL) {
    // Canvas 2D fallback: low-frequency sliced texture + analytic terminator
    paintTexturedSurface(c, body, r, spin, t, detailed)
    if (!isSun) {
      const lx = Math.cos(lightAngle)
      const ly = Math.sin(lightAngle)
      const shade = c.createLinearGradient(lx * r, ly * r, -lx * r * 1.05, -ly * r * 1.05)
      shade.addColorStop(0, 'rgba(255, 246, 222, 0.14)')
      shade.addColorStop(0.36, 'rgba(8, 8, 22, 0.0)')
      shade.addColorStop(0.64, 'rgba(6, 7, 20, 0.36)')
      shade.addColorStop(0.84, 'rgba(3, 4, 14, 0.76)')
      shade.addColorStop(1, 'rgba(2, 3, 12, 0.9)')
      c.fillStyle = shade
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.fill()
    }
  }
  if (!isSun && body.rings && detailed) {
    // Ring shadow cast onto the globe, shifting with the Sun direction
    c.save()
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.clip()
    c.rotate(body.rings.tilt)
    const shift = Math.cos(lightAngle - body.rings.tilt) * r * 0.12
    const shadow = c.createLinearGradient(0, -r * 0.44 + shift, 0, r * 0.08 + shift)
    shadow.addColorStop(0, 'rgba(4, 6, 18, 0)')
    shadow.addColorStop(0.45, 'rgba(4, 6, 18, 0.50)')
    shadow.addColorStop(0.62, 'rgba(4, 6, 18, 0.30)')
    shadow.addColorStop(1, 'rgba(4, 6, 18, 0)')
    c.fillStyle = shadow
    c.fillRect(-r * 1.2, -r * 0.44 + shift, r * 2.4, r * 0.52)
    c.restore()
  }
  c.restore()

  // Front half of planetary rings
  if (body.rings) drawRings(c, body, x, y, r, 'front', lightAngle, detailed)
}

function drawRings(
  c: CanvasRenderingContext2D,
  body: SolarBody,
  x: number,
  y: number,
  r: number,
  half: 'rear' | 'front',
  lightAngle = -2.45,
  detailed = false,
) {
  const rings = body.rings
  if (!rings) return
  const isSaturn = body.id === 'saturn'
  c.save()
  c.translate(x, y)
  c.rotate(rings.tilt)
  c.scale(1, 0.28)
  const start = half === 'rear' ? Math.PI : 0
  const end = half === 'rear' ? Math.PI * 2 : Math.PI
  const inner = rings.inner * r
  const outer = rings.outer * r
  const span = outer - inner

  // Continuous radial ring sheet with C-ring veil, B-ring density, Cassini & Encke divisions
  const sheet = c.createRadialGradient(0, 0, inner, 0, 0, outer)
  if (isSaturn) {
    sheet.addColorStop(0, 'rgba(130, 114, 92, 0.03)')
    sheet.addColorStop(0.12, 'rgba(176, 156, 124, 0.16)')
    sheet.addColorStop(0.20, 'rgba(226, 204, 162, 0.36)')
    sheet.addColorStop(0.46, 'rgba(252, 238, 202, 0.64)')
    sheet.addColorStop(0.59, 'rgba(222, 200, 162, 0.32)')
    sheet.addColorStop(0.605, 'rgba(0, 0, 0, 0)')
    sheet.addColorStop(0.665, 'rgba(0, 0, 0, 0)')
    sheet.addColorStop(0.68, 'rgba(220, 202, 168, 0.42)')
    sheet.addColorStop(0.91, 'rgba(202, 186, 156, 0.34)')
    sheet.addColorStop(0.928, 'rgba(0, 0, 0, 0)')
    sheet.addColorStop(0.945, 'rgba(192, 176, 150, 0.26)')
    sheet.addColorStop(0.985, 'rgba(210, 194, 168, 0.14)')
    sheet.addColorStop(1, 'rgba(120, 110, 95, 0)')
  } else {
    sheet.addColorStop(0, 'rgba(140, 200, 215, 0.04)')
    sheet.addColorStop(0.32, 'rgba(182, 232, 238, 0.28)')
    sheet.addColorStop(0.54, 'rgba(130, 190, 210, 0.06)')
    sheet.addColorStop(0.72, 'rgba(168, 220, 234, 0.24)')
    sheet.addColorStop(1, 'rgba(120, 180, 200, 0)')
  }
  c.globalAlpha = half === 'rear' ? 0.62 : 0.96
  c.fillStyle = sheet
  c.beginPath()
  c.arc(0, 0, outer, start, end)
  c.arc(0, 0, inner, end, start, true)
  c.closePath()
  c.fill()

  // Fine concentric ringlets over the continuous sheet
  const steps = isSaturn ? (detailed ? 64 : 36) : detailed ? 22 : 14
  for (let i = 0; i < steps; i++) {
    const f = i / (steps - 1)
    if (isSaturn && ((f > 0.60 && f < 0.67) || (f > 0.924 && f < 0.946))) continue
    const rr = inner + span * f
    const fine = 0.30 + 0.70 * Math.pow(0.5 + 0.5 * Math.sin(i * 2.9 + 0.6) * Math.cos(i * 0.7), 1.35)
    c.globalAlpha = (half === 'rear' ? 0.18 : 0.42) * fine
    c.strokeStyle = isSaturn && i % 5 === 0 ? 'rgba(255, 248, 228, 0.78)' : rings.color
    c.lineWidth = Math.max(0.35, r * (0.0032 + (i % 7 === 0 ? 0.0052 : 0)))
    c.beginPath()
    c.arc(0, 0, rr, start, end)
    c.stroke()
  }

  // Planet umbra shadow cast across the rear half of the rings in detail view
  if (detailed && half === 'rear') {
    c.save()
    c.beginPath()
    c.arc(0, 0, outer, start, end)
    c.arc(0, 0, inner, end, start, true)
    c.closePath()
    c.clip()
    const antiSunX = -Math.cos(lightAngle - rings.tilt) * outer * 0.52
    const shadowGrad = c.createRadialGradient(antiSunX, -r * 0.85, r * 0.25, antiSunX, -r * 0.85, r * 1.48)
    shadowGrad.addColorStop(0, 'rgba(2, 4, 14, 0.92)')
    shadowGrad.addColorStop(0.55, 'rgba(2, 4, 14, 0.72)')
    shadowGrad.addColorStop(1, 'rgba(2, 4, 14, 0)')
    c.globalAlpha = 1
    c.fillStyle = shadowGrad
    c.fillRect(-outer, -outer, outer * 2, outer * 2)
    c.restore()
  }
  c.restore()
}

function drawMoons(
  c: CanvasRenderingContext2D,
  body: SolarBody,
  x: number,
  y: number,
  r: number,
  t: number,
  detailed: boolean,
  lightAngle = -2.45,
  layer: 'rear' | 'front' | 'all' = 'all',
) {
  if (!body.moons) return
  for (let i = 0; i < body.moons.length; i++) {
    const moon = body.moons[i]!
    const orbitR = r * (moon.orbit / (detailed ? 10.6 : 8))
    const a = t * (detailed ? 0.55 : 0.9) / Math.sqrt(moon.period) + i * 2.1
    const sinA = Math.sin(a)
    const isRear = sinA < 0
    if (detailed && layer === 'rear') {
      c.save()
      c.strokeStyle = 'rgba(200, 220, 255, 0.09)'
      c.setLineDash([3, 5])
      c.lineWidth = 0.75
      c.beginPath()
      c.ellipse(x, y, orbitR, orbitR * 0.34, 0, 0, Math.PI * 2)
      c.stroke()
      c.restore()
    }
    if ((layer === 'rear' && !isRear) || (layer === 'front' && isRear)) continue

    const mx = x + Math.cos(a) * orbitR
    const my = y + sinA * orbitR * (detailed ? 0.34 : 0.48)
    const depthScale = detailed ? 0.88 + 0.24 * (sinA * 0.5 + 0.5) : 1
    const mr = Math.max(1.1, moon.radius * (detailed ? 1.85 * depthScale : 0.7))

    if (detailed) {
      c.save()
      // Subtle outer glow
      const glow = c.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 2.4)
      glow.addColorStop(0, 'rgba(220, 232, 255, 0.22)')
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
      c.fillStyle = glow
      c.beginPath()
      c.arc(mx, my, mr * 2.4, 0, Math.PI * 2)
      c.fill()

      // Shaded 3D mini-sphere lit by detailLightAngle
      const lx = Math.cos(lightAngle) * mr * 0.48
      const ly = Math.sin(lightAngle) * mr * 0.48
      const shade = c.createRadialGradient(mx + lx, my + ly, mr * 0.12, mx, my, mr * 1.15)
      shade.addColorStop(0, '#ffffff')
      shade.addColorStop(0.28, moon.color)
      shade.addColorStop(0.82, 'rgba(14, 18, 34, 0.92)')
      shade.addColorStop(1, 'rgba(4, 6, 16, 0.98)')
      c.fillStyle = shade
      c.beginPath()
      c.arc(mx, my, mr, 0, Math.PI * 2)
      c.fill()

      // Subtle moon label
      c.font = '500 10px system-ui, -apple-system, sans-serif'
      c.textAlign = 'center'
      c.fillStyle = isRear ? 'rgba(196, 214, 245, 0.48)' : 'rgba(226, 238, 255, 0.78)'
      c.fillText(moon.name, mx, my + mr + 12)
      c.restore()
    } else {
      c.fillStyle = moon.color
      c.beginPath()
      c.arc(mx, my, mr, 0, Math.PI * 2)
      c.fill()
    }
  }
}

const INNER_EDGE_AU = 1.6
const OUTER_EDGE_AU = 30.069

/** Piecewise radial scale: expands the inner planets instead of crowding them. */
function orbitRadiusPx(au: number, maxR: number): number {
  if (au <= 0) return 0
  const base = 0.1
  const innerSpan = 0.44
  if (au <= INNER_EDGE_AU) {
    return maxR * (base + innerSpan * (1 - base) * Math.pow(au / INNER_EDGE_AU, 0.72))
  }
  const t = Math.min(1, (au - INNER_EDGE_AU) / (OUTER_EDGE_AU - INNER_EDGE_AU))
  const split = base + innerSpan * (1 - base)
  return maxR * (split + (1 - split) * Math.pow(t, 0.62))
}

function projectOverview(
  xAu: number,
  yAu: number,
  zAu: number,
  cx: number,
  cy: number,
  maxR: number,
): { x: number; y: number } {
  const au = Math.hypot(xAu, yAu)
  const scale = au > 0.00001 ? orbitRadiusPx(au, maxR) / au : 0
  const ca = Math.cos(viewAngle.value)
  const sa = Math.sin(viewAngle.value)
  const rx = xAu * scale * ca - yAu * scale * sa
  const ry = xAu * scale * sa + yAu * scale * ca
  return {
    x: cx + rx,
    y: cy + ry * viewTilt.value - zAu * scale * 0.1,
  }
}

function drawOrbitPath(
  c: CanvasRenderingContext2D,
  body: SolarBody,
  cx: number,
  cy: number,
  maxR: number,
  t: number,
) {
  const el = body.elements
  if (!el) return
  const highlighted = hoveredId.value === body.id || selectedId.value === body.id
  c.save()
  c.strokeStyle = highlighted ? body.glowColor : 'rgba(190, 206, 240, 0.11)'
  c.lineWidth = highlighted ? 1.4 : 0.85
  c.beginPath()
  const steps = 96
  const M0 = (el.L - el.lonPerihelion) * (Math.PI / 180)
  for (let i = 0; i <= steps; i++) {
    const M = M0 + (i / steps) * Math.PI * 2
    let E = M
    for (let k = 0; k < 4; k++) {
      E -= (E - el.eccentricity * Math.sin(E) - M) / (1 - el.eccentricity * Math.cos(E))
    }
    const r = body.distanceAu * (1 - el.eccentricity * Math.cos(E))
    const nu = 2 * Math.atan2(
      Math.sqrt(1 + el.eccentricity) * Math.sin(E / 2),
      Math.sqrt(1 - el.eccentricity) * Math.cos(E / 2),
    )
    const u = (el.lonPerihelion - el.lonAscending) * (Math.PI / 180) + nu
    const O = el.lonAscending * (Math.PI / 180)
    const inc = el.inclination * (Math.PI / 180)
    const x = r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * Math.cos(inc))
    const y = r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * Math.cos(inc))
    const z = r * Math.sin(u) * Math.sin(inc)
    const pt = projectOverview(x, y, z, cx, cy, maxR)
    if (i === 0) c.moveTo(pt.x, pt.y)
    else c.lineTo(pt.x, pt.y)
  }
  c.stroke()
  c.restore()
  void t
}

function drawTooltip(c: CanvasRenderingContext2D, body: SolarBody, x: number, y: number) {
  const lines = [body.name, body.englishName, `${body.distanceLabel}`, `公转 ${body.orbitalPeriodLabel}`]
  const padX = 12
  const boxW = 168
  const boxH = 86
  let bx = x + 16
  let by = y - boxH - 12
  if (bx + boxW > cssW - 12) bx = x - boxW - 16
  if (by < 64) by = y + 18
  c.save()
  c.fillStyle = 'rgba(7, 11, 26, 0.88)'
  c.strokeStyle = 'rgba(180, 205, 255, 0.28)'
  c.lineWidth = 1
  c.beginPath()
  c.roundRect(bx, by, boxW, boxH, 12)
  c.fill()
  c.stroke()
  c.textAlign = 'left'
  c.fillStyle = '#f4f8ff'
  c.font = '600 14px system-ui, -apple-system, sans-serif'
  c.fillText(`${body.name} · ${body.englishName}`, bx + padX, by + 23)
  c.fillStyle = 'rgba(196, 215, 245, 0.85)'
  c.font = '11px system-ui, -apple-system, sans-serif'
  c.fillText(body.distanceLabel, bx + padX, by + 44)
  c.fillText(`公转 ${body.orbitalPeriodLabel}`, bx + padX, by + 61)
  c.fillStyle = body.lightColor
  c.fillText('点击查看星球详情 →', bx + padX, by + 77)
  c.restore()
}

// ---------------------------------------------------------------------------
// Shared-element enter/leave morph between overview and planet detail
// ---------------------------------------------------------------------------
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function smoothstep01(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function detailGeometry() {
  const cx = isNarrow.value ? cssW * 0.5 : cssW * 0.34
  const cy = isNarrow.value ? cssH * 0.36 : cssH * 0.52
  const r = Math.min(
    isNarrow.value ? cssW * 0.27 : cssW * 0.2,
    isNarrow.value ? cssH * 0.21 : cssH * 0.3,
  )
  return { sx: cx, sy: cy, r }
}

function overviewTargetFor(id: string) {
  const body = BODY_BY_ID.get(id)
  if (!body || !cssW || !cssH) return null
  const minDim = Math.min(cssW, cssH)
  const cx = cssW * 0.5
  const cy = cssH * 0.5 + (isNarrow.value ? 22 : 14)
  const baseMaxR = minDim * (isNarrow.value ? 0.4 : 0.44)
  const maxR = (focusInner.value ? baseMaxR * 1.85 : baseMaxR) * zoom.value
  const pos = computeOrbitPosition(body, simTimeMs)
  const pt = projectOverview(pos.x, pos.y, pos.z, cx, cy, maxR)
  const r =
    body.id === 'sun'
      ? Math.max(10, Math.min(22, minDim * 0.024) * zoom.value)
      : Math.max(3.2, body.displayRadius * Math.min(1.35, zoom.value * 0.96))
  return { sx: pt.x, sy: pt.y, r }
}

function beginMorph(
  id: string,
  direction: 1 | -1,
  from: { sx: number; sy: number; r: number },
  to: { sx: number; sy: number; r: number },
) {
  if (reduceMotion) {
    morph = null
    return
  }
  morph = {
    id,
    direction,
    fromX: from.sx,
    fromY: from.sy,
    fromR: from.r,
    toX: to.sx,
    toY: to.sy,
    toR: to.r,
    start: performance.now(),
    duration: direction === 1 ? 820 : 620,
  }
}

function drawOverviewLayer(c: CanvasRenderingContext2D, alpha: number, skipId: string | null) {
  if (!canvasRef.value || alpha <= 0.01) return
  const pw = canvasRef.value.width
  const ph = canvasRef.value.height
  if (!transitionCanvas || transitionCanvas.width !== pw || transitionCanvas.height !== ph) {
    transitionCanvas = document.createElement('canvas')
    transitionCanvas.width = pw
    transitionCanvas.height = ph
  }
  const oc = transitionCanvas.getContext('2d')
  if (!oc) return
  oc.setTransform(dpr, 0, 0, dpr, 0, 0)
  oc.clearRect(0, 0, cssW, cssH)
  skipPlanetId = skipId
  drawOverview(oc, cssW, cssH, visualTime)
  skipPlanetId = null
  c.save()
  c.globalAlpha = alpha
  c.drawImage(transitionCanvas, 0, 0, cssW, cssH)
  c.restore()
}

function drawMorphingPlanet(c: CanvasRenderingContext2D, body: SolarBody, progress: number, direction: 1 | -1) {
  if (!morph) return
  const e = easeInOutCubic(progress)
  const x = lerp(morph.fromX, morph.toX, e)
  const y = lerp(morph.fromY, morph.toY, e)
  const r = lerp(morph.fromR, morph.toR, e)
  const overviewAngle = Math.atan2(
    cssH * 0.5 + 14 - (direction === 1 ? morph.fromY : morph.toY),
    cssW * 0.5 - (direction === 1 ? morph.fromX : morph.toX),
  )
  const lightAngle =
    direction === 1 ? lerp(overviewAngle, detailLightAngle, e) : lerp(detailLightAngle, overviewAngle, e)
  drawPlanetBody(c, body, x, y, r, lightAngle, detailSpin, visualTime, r > 36)
  if (body.moons && r > 20) drawMoons(c, body, x, y, r, visualTime, r > 60)
}

function drawOverview(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const minDim = Math.min(w, h)
  const cx = w * 0.5
  const cy = h * 0.5 + (isNarrow.value ? 22 : 14)
  const baseMaxR = minDim * (isNarrow.value ? 0.4 : 0.44)
  const maxR = (focusInner.value ? baseMaxR * 1.85 : baseMaxR) * zoom.value
  const sunR = Math.max(10, Math.min(22, minDim * 0.024) * zoom.value)

  // Asteroid belt between Mars and Jupiter + faint Kuiper belt beyond Neptune
  c.save()
  if (!focusInner.value) {
    for (const kb of kuiper) {
      const ang = kb.ang + t * kb.speed
      const pt = projectOverview(Math.cos(ang) * kb.a, Math.sin(ang) * kb.a, 0, cx, cy, maxR)
      if (pt.x < -10 || pt.x > w + 10 || pt.y < -10 || pt.y > h + 10) continue
      c.globalAlpha = kb.alpha
      c.fillStyle = '#9ec6e8'
      c.beginPath()
      c.arc(pt.x, pt.y, kb.size, 0, Math.PI * 2)
      c.fill()
    }
  }
  for (const ast of asteroids) {
    const ang = ast.ang + t * ast.speed
    const pt = projectOverview(Math.cos(ang) * ast.a, Math.sin(ang) * ast.a, 0, cx, cy, maxR)
    if (pt.x < -10 || pt.x > w + 10 || pt.y < -10 || pt.y > h + 10) continue
    c.globalAlpha = ast.alpha
    c.fillStyle = '#d6c7b4'
    c.beginPath()
    c.arc(pt.x, pt.y, ast.size, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()

  for (const body of planetBodies.value) {
    if (focusInner.value && body.distanceAu > 2) continue
    drawOrbitPath(c, body, cx, cy, maxR, t)
  }

  // Sun and planets sorted by depth so rear bodies sit behind the Sun
  const drawList = SOLAR_BODIES.filter((b) => !focusInner.value || b.distanceAu <= 2).map((body) => {
    const pos = computeOrbitPosition(body, simTimeMs)
    const pt = projectOverview(pos.x, pos.y, pos.z, cx, cy, maxR)
    return { body, pos, pt }
  })
  const sunDepth = 0
  drawList.sort((a, b) => (b.pos.z || sunDepth) - (a.pos.z || sunDepth))

  hitTargets = []
  for (const { body, pt } of drawList) {
    if (body.id === skipPlanetId) continue
    const isSun = body.id === 'sun'
    const r = isSun ? sunR : Math.max(3.2, body.displayRadius * Math.min(1.35, zoom.value * 0.96))
    const highlighted = hoveredId.value === body.id || selectedId.value === body.id

    // Orbital motion trail behind each planet
    if (!isSun) {
      const ex = pt.x - cx
      const ey = (pt.y - cy) / viewTilt.value
      const a0 = Math.atan2(ey, ex)
      const trailR = Math.hypot(ex, ey)
      c.save()
      c.translate(cx, cy)
      c.scale(1, viewTilt.value)
      for (let k = 0; k < 10; k++) {
        const f0 = k / 10
        const f1 = (k + 1) / 10
        c.strokeStyle = body.lightColor
        c.globalAlpha = (highlighted ? 0.42 : 0.17) * f1 * f1
        c.lineWidth = 0.8 + f1
        c.beginPath()
        c.arc(0, 0, trailR, a0 - 0.34 + 0.34 * f0, a0 - 0.34 + 0.34 * f1)
        c.stroke()
      }
      c.restore()
    }

    const lightAngle = Math.atan2(cy - pt.y, cx - pt.x)
    drawPlanetBody(c, body, pt.x, pt.y, r, lightAngle, isSun ? t * 0.12 : t * 0.35 + body.distanceAu * 2, t)
    if (!isSun) drawMoons(c, body, pt.x, pt.y, r, t, false)

    if (highlighted) {
      c.save()
      c.strokeStyle = body.lightColor
      c.globalAlpha = 0.85
      c.lineWidth = 1.2
      c.beginPath()
      c.arc(pt.x, pt.y, r + 6, 0, Math.PI * 2)
      c.stroke()
      c.restore()
    }
    c.save()
    c.textAlign = 'center'
    c.font = highlighted ? '600 12px system-ui, -apple-system, sans-serif' : '500 11px system-ui, -apple-system, sans-serif'
    c.fillStyle = highlighted ? '#ffffff' : 'rgba(214, 226, 248, 0.78)'
    c.fillText(body.name, pt.x, pt.y + r + 15)
    if (!isSun && (highlighted || zoom.value > 1.15)) {
      c.font = '10px system-ui, -apple-system, sans-serif'
      c.fillStyle = highlighted ? 'rgba(220, 235, 255, 0.72)' : 'rgba(160, 180, 215, 0.44)'
      c.fillText(`${body.distanceAu} AU`, pt.x, pt.y + r + 27)
    }
    c.restore()

    hitTargets.push({ id: body.id, sx: pt.x, sy: pt.y, r: Math.max(r + 8, 17), drawR: r })
  }

  const hovered = hoveredBody.value
  if (hovered) {
    const hit = hitTargets.find((h) => h.id === hovered.id)
    if (hit) drawTooltip(c, hovered, hit.sx, hit.sy)
  }
}

function drawDetail(c: CanvasRenderingContext2D, w: number, h: number, t: number, body: SolarBody) {
  const isSun = body.id === 'sun'
  const cx = isNarrow.value ? w * 0.5 : w * 0.34
  const cy = isNarrow.value ? h * 0.36 : h * 0.50
  const baseR = Math.min(
    isNarrow.value ? w * 0.27 : w * 0.21,
    isNarrow.value ? h * 0.21 : h * 0.31,
  )
  const r = baseR * detailZoom.value

  // Faint orbital arc framing the planet
  c.save()
  c.strokeStyle = 'rgba(184, 206, 255, 0.08)'
  c.lineWidth = 1
  c.beginPath()
  c.ellipse(cx, cy, r * 2.4, r * 0.75, -0.18, 0, Math.PI * 2)
  c.stroke()
  c.restore()

  // Layer rear moons behind the planet, then planet + rings, then foreground moons in front
  drawMoons(c, body, cx, cy, r, t, true, detailLightAngle, 'rear')
  drawPlanetBody(c, body, cx, cy, r, detailLightAngle, detailSpin, t, true)
  drawMoons(c, body, cx, cy, r, t, true, detailLightAngle, 'front')

  // Sun direction cue
  if (!isSun) {
    const lx = cx + Math.cos(detailLightAngle) * r * 2.9
    const ly = cy + Math.sin(detailLightAngle) * r * 2.9
    c.save()
    c.globalCompositeOperation = 'lighter'
    const solarGlow = c.createRadialGradient(lx, ly, 0, lx, ly, r * 0.72)
    solarGlow.addColorStop(0, 'rgba(255, 214, 138, 0.55)')
    solarGlow.addColorStop(1, 'rgba(255, 160, 70, 0)')
    c.fillStyle = solarGlow
    c.beginPath()
    c.arc(lx, ly, r * 0.72, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#fff2cc'
    c.beginPath()
    c.arc(lx, ly, Math.max(3, r * 0.055), 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
}

function frame(now: number) {
  rafId = window.requestAnimationFrame(frame)
  if (!ctx || !cssW || !cssH) return
  const dt = lastFrame ? Math.min(0.06, (now - lastFrame) / 1000) : 0
  lastFrame = now
  visualTime += dt
  if (!paused.value && activeSpeed.value.msPerSecond > 0 && !reduceMotion) {
    simTimeMs += dt * activeSpeed.value.msPerSecond
  }
  if (now - lastDateSync > 350) {
    lastDateSync = now
    displayDate.value = formatSolarDate(simTimeMs)
  }
  if (!paused.value) {
    detailSpin += dt * (selectedBody.value?.id === 'sun' ? 0.08 : 0.22)
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssW, cssH)
  drawBackground(ctx, cssW, cssH, visualTime)
  const mp = morph ? Math.min(1, (now - morph.start) / morph.duration) : 1
  if (morph && mp < 1) {
    const body = BODY_BY_ID.get(morph.id)
    if (morph.direction === 1 && body) {
      drawOverviewLayer(ctx, Math.max(0, 1 - smoothstep01(0, 0.42, mp)), morph.id)
      drawMorphingPlanet(ctx, body, mp, 1)
    } else if (morph.direction === -1) {
      drawOverviewLayer(ctx, smoothstep01(0.12, 0.72, mp), morph.id)
      if (body) drawMorphingPlanet(ctx, body, mp, -1)
    }
  } else if (selectedBody.value) {
    drawDetail(ctx, cssW, cssH, visualTime, selectedBody.value)
  } else {
    drawOverview(ctx, cssW, cssH, visualTime)
  }
  if (morph && mp >= 1) {
    morph = null
    skipPlanetId = null
  }
}

function hitTest(x: number, y: number): string | null {
  let best: string | null = null
  let bestDist = Infinity
  for (const target of hitTargets) {
    const d = Math.hypot(x - target.sx, y - target.sy)
    if (d <= target.r && d < bestDist) {
      best = target.id
      bestDist = d
    }
  }
  return best
}

function pointerPos(event: PointerEvent) {
  const rect = canvasRef.value?.getBoundingClientRect()
  return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) }
}

function handlePointerDown(event: PointerEvent) {
  const pos = pointerPos(event)
  dragging = true
  dragMoved = false
  dragStart = {
    x: pos.x,
    y: pos.y,
    angle: viewAngle.value,
    tilt: viewTilt.value,
    spin: detailLightAngle,
  }
  canvasRef.value?.setPointerCapture(event.pointerId)
}

function handlePointerMove(event: PointerEvent) {
  const pos = pointerPos(event)
  hoverPos = pos
  if (dragging) {
    const dx = pos.x - dragStart.x
    const dy = pos.y - dragStart.y
    if (Math.hypot(dx, dy) > 5) dragMoved = true
    if (selectedBody.value) {
      detailLightAngle = dragStart.spin + dx * 0.006
    } else {
      viewAngle.value = dragStart.angle + dx * 0.005
      viewTilt.value = Math.max(0.22, Math.min(0.92, dragStart.tilt - dy * 0.003))
    }
    return
  }
  hoveredId.value = selectedBody.value ? null : hitTest(pos.x, pos.y)
  if (canvasRef.value) {
    canvasRef.value.style.cursor = hoveredId.value ? 'pointer' : 'grab'
  }
}

function handlePointerUp(event: PointerEvent) {
  const pos = pointerPos(event)
  if (dragging && !dragMoved && !selectedBody.value) {
    const id = hitTest(pos.x, pos.y)
    if (id) {
      const target = hitTargets.find((h) => h.id === id)
      selectBody(id, target ? { sx: target.sx, sy: target.sy, r: target.drawR } : undefined)
    }
  }
  dragging = false
  void hoverPos
}

function handleWheel(event: WheelEvent) {
  event.preventDefault()
  if (selectedBody.value) {
    adjustDetailZoom(event.deltaY < 0 ? 0.1 : -0.1)
    return
  }
  adjustZoom(event.deltaY < 0 ? 0.1 : -0.1)
}

onMounted(() => {
  resize()
  if (typeof ResizeObserver !== 'undefined' && wrapRef.value) {
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(wrapRef.value)
  } else {
    window.addEventListener('resize', resize)
  }
  window.addEventListener('keydown', handleKeydown)
  const canvas = canvasRef.value
  canvas?.addEventListener('wheel', handleWheel, { passive: false })
  rafId = window.requestAnimationFrame(frame)
})

onBeforeUnmount(() => {
  window.cancelAnimationFrame(rafId)
  resizeObserver?.disconnect()
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', handleKeydown)
  canvasRef.value?.removeEventListener('wheel', handleWheel)
})
</script>

<template>
  <div ref="wrapRef" class="solar-page">
    <canvas
      ref="canvasRef"
      class="solar-canvas"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerUp"
      @pointercancel="handlePointerUp"
      @pointerleave="hoveredId = null"
    />

    <header class="solar-topbar">
      <div class="solar-topbar__left">
        <button type="button" class="solar-btn" @click="emit('back')">
          <Home :size="15" aria-hidden="true" />
          <span>返回主页</span>
        </button>
        <button v-if="selectedBody" type="button" class="solar-btn solar-btn--ghost" @click="selectBody(null)">
          <ArrowLeft :size="15" aria-hidden="true" />
          <span>太阳系总览</span>
        </button>
        <div class="solar-brand solar-brand--inline">
          <Orbit :size="14" aria-hidden="true" />
          <span>SOLAR SYSTEM</span>
          <span class="solar-brand__dot">·</span>
          <span class="solar-brand__live">实时星历</span>
        </div>
      </div>
      <div class="solar-clock">
        <Clock :size="14" aria-hidden="true" />
        <span>{{ displayDate }}</span>
        <button
          type="button"
          class="solar-clock__reset"
          title="回到当前真实时刻"
          @click="resetToNow"
        >
          <RotateCcw :size="13" aria-hidden="true" />
        </button>
      </div>
    </header>

    <!-- Overview controls -->
    <Transition name="solar-fade">
    <section v-if="!selectedBody" class="solar-overview" aria-label="太阳系总览控制">
      <aside class="solar-intro">
        <p class="solar-eyebrow"><Sparkles :size="13" aria-hidden="true" /> LIVE ORRERY · J2000 EPHEMERIS</p>
        <h1>太阳系 · 实时星轨</h1>
        <p class="solar-intro__desc">
          基于真实轨道根数与当前时刻推算八大行星的日心位置。拖拽调整视角，滚轮缩放，点击任意星体查看它的专属档案。
        </p>
        <div class="solar-hint">
          <Compass :size="13" aria-hidden="true" />
          <span>拖拽旋转 · 滚轮缩放 · 点击星球进入详情</span>
        </div>
      </aside>

      <div class="solar-controls">
        <div class="solar-control-group">
          <button
            type="button"
            class="solar-chip"
            :class="{ 'is-active': !focusInner }"
            @click="focusInner = false"
          >
            <Orbit :size="13" aria-hidden="true" /> 全太阳系
          </button>
          <button
            type="button"
            class="solar-chip"
            :class="{ 'is-active': focusInner }"
            @click="focusInner = true"
          >
            <Globe2 :size="13" aria-hidden="true" /> 内太阳系
          </button>
        </div>

        <div class="solar-control-group solar-speed">
          <button
            v-for="opt in SPEED_OPTIONS"
            :key="opt.id"
            type="button"
            class="solar-chip"
            :class="{ 'is-active': speedId === opt.id && !paused }"
            :title="opt.hint"
            @click="setSpeed(opt.id)"
          >
            <Pause v-if="opt.id === 'pause'" :size="12" aria-hidden="true" />
            <Play v-else-if="opt.id === 'realtime'" :size="12" aria-hidden="true" />
            <span>{{ opt.label }}</span>
          </button>
        </div>

        <div class="solar-control-group">
          <button type="button" class="solar-icon-btn" title="缩小" @click="adjustZoom(-0.14)">
            <ZoomOut :size="14" aria-hidden="true" />
          </button>
          <span class="solar-zoom-val">{{ Math.round(zoom * 100) }}%</span>
          <button type="button" class="solar-icon-btn" title="放大" @click="adjustZoom(0.14)">
            <ZoomIn :size="14" aria-hidden="true" />
          </button>
        </div>
      </div>

      <nav class="solar-planet-bar" aria-label="选择星体">
        <button
          v-for="body in SOLAR_BODIES"
          :key="body.id"
          type="button"
          class="solar-planet-pill"
          :class="{ 'is-hovered': hoveredId === body.id }"
          @click="selectBody(body.id)"
          @mouseenter="hoveredId = body.id"
          @mouseleave="hoveredId = null"
        >
          <span class="solar-planet-pill__dot" :style="{ background: body.baseColor, boxShadow: `0 0 10px ${body.glowColor}` }" />
          <span>{{ body.name }}</span>
        </button>
      </nav>
    </section>
    </Transition>

    <!-- Planet detail stage HUD -->
    <Transition name="solar-fade">
    <div v-if="selectedBody" class="solar-detail-hud" aria-label="星球观察控制">
      <button
        type="button"
        class="solar-icon-btn"
        :title="paused ? '继续自转' : '暂停自转'"
        @click="paused = !paused"
      >
        <Play v-if="paused" :size="13" aria-hidden="true" />
        <Pause v-else :size="13" aria-hidden="true" />
      </button>
      <div class="solar-detail-hud__divider" />
      <button type="button" class="solar-icon-btn" title="缩小星球" @click="adjustDetailZoom(-0.14)">
        <ZoomOut :size="13" aria-hidden="true" />
      </button>
      <span class="solar-zoom-val">{{ Math.round(detailZoom * 100) }}%</span>
      <button type="button" class="solar-icon-btn" title="放大细看表面" @click="adjustDetailZoom(0.14)">
        <ZoomIn :size="13" aria-hidden="true" />
      </button>
      <div class="solar-detail-hud__divider" />
      <button type="button" class="solar-icon-btn" title="重置光照与缩放" @click="resetDetailView">
        <RotateCcw :size="13" aria-hidden="true" />
      </button>
      <span class="solar-detail-hud__hint">拖拽调光照 · 滚轮放大</span>
    </div>
    </Transition>

    <!-- Planet detail panel -->
    <Transition name="solar-panel">
    <aside v-if="selectedBody" :key="selectedBody.id" class="solar-detail" aria-label="星球详情">
      <div class="solar-detail__head">
        <p class="solar-eyebrow">
          <Info :size="13" aria-hidden="true" />
          {{ selectedBody.category }}
        </p>
        <h2>{{ selectedBody.name }} <span>{{ selectedBody.englishName }}</span></h2>
        <p class="solar-detail__tagline">{{ selectedBody.tagline }}</p>
        <div class="solar-detail__links">
          <a
            :href="selectedBody.baikeUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="solar-encyclopedia-link"
          >
            <span>百度百科</span>
            <ExternalLink :size="12" aria-hidden="true" />
          </a>
          <a
            :href="selectedBody.wikiUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="solar-encyclopedia-link"
          >
            <span>维基百科</span>
            <ExternalLink :size="12" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div class="solar-stat-grid">
        <div class="solar-stat">
          <span class="solar-stat__label">直径</span>
          <strong>{{ selectedBody.diameterKm }}</strong>
        </div>
        <div class="solar-stat">
          <span class="solar-stat__label">质量（地球 = 1）</span>
          <strong>{{ selectedBody.massEarth }}</strong>
        </div>
        <div class="solar-stat">
          <span class="solar-stat__label">平均日距</span>
          <strong>{{ selectedBody.distanceLabel }}</strong>
        </div>
        <div class="solar-stat">
          <span class="solar-stat__label">公转周期</span>
          <strong>{{ selectedBody.orbitalPeriodLabel }}</strong>
        </div>
        <div class="solar-stat">
          <span class="solar-stat__label">自转周期</span>
          <strong>{{ selectedBody.rotationPeriodLabel }}</strong>
        </div>
        <div class="solar-stat">
          <span class="solar-stat__label">平均温度</span>
          <strong>{{ selectedBody.meanTempLabel }}</strong>
        </div>
        <div class="solar-stat">
          <span class="solar-stat__label">卫星</span>
          <strong>{{ selectedBody.moonsLabel }}</strong>
        </div>
      </div>

      <div class="solar-detail__section">
        <h3>大气组成</h3>
        <p>{{ selectedBody.atmosphere }}</p>
      </div>
      <div class="solar-detail__section">
        <h3>概览</h3>
        <p>{{ selectedBody.description }}</p>
      </div>
      <div class="solar-detail__section">
        <h3>你知道吗</h3>
        <ul>
          <li v-for="fact in selectedBody.facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>

      <div class="solar-detail__nav">
        <button type="button" class="solar-btn solar-btn--ghost" @click="stepBody(-1)">
          <ChevronLeft :size="15" aria-hidden="true" />
          <span>上一颗</span>
        </button>
        <button type="button" class="solar-btn" @click="stepBody(1)">
          <span>下一颗</span>
          <ChevronRight :size="15" aria-hidden="true" />
        </button>
      </div>
    </aside>
    </Transition>
  </div>
</template>

<style scoped>
.solar-page {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  background: #02030a;
  color: #e8eefc;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.solar-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  cursor: grab;
}
.solar-canvas:active {
  cursor: grabbing;
}

.solar-topbar {
  position: absolute;
  z-index: 5;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.35rem;
  pointer-events: none;
}
.solar-topbar > * {
  pointer-events: auto;
}
.solar-topbar__left {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.solar-btn,
.solar-chip,
.solar-icon-btn,
.solar-clock__reset {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  border-radius: 999px;
  border: 1px solid rgba(186, 208, 255, 0.2);
  background: rgba(10, 16, 34, 0.72);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: rgba(235, 242, 255, 0.92);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  pointer-events: auto;
  transition: border-color 0.2s, background 0.2s, color 0.2s, transform 0.2s;
}
.solar-btn {
  padding: 0.44rem 0.86rem;
}
.solar-chip {
  padding: 0.36rem 0.72rem;
}
.solar-icon-btn {
  width: 30px;
  height: 30px;
  padding: 0;
}
.solar-btn--ghost {
  background: rgba(10, 16, 34, 0.42);
}
.solar-btn:hover,
.solar-chip:hover,
.solar-icon-btn:hover,
.solar-clock__reset:hover {
  border-color: rgba(147, 197, 253, 0.65);
  background: rgba(24, 38, 72, 0.9);
  color: #ffffff;
}
.solar-chip.is-active {
  border-color: rgba(125, 211, 252, 0.7);
  background: rgba(56, 110, 184, 0.34);
  color: #ffffff;
  box-shadow: 0 0 18px rgba(96, 165, 250, 0.2);
}

.solar-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.42rem 0.9rem;
  border-radius: 999px;
  border: 1px solid rgba(186, 208, 255, 0.14);
  background: rgba(8, 12, 28, 0.55);
  backdrop-filter: blur(10px);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: rgba(214, 228, 252, 0.9);
}
.solar-brand--inline {
  padding: 0.38rem 0.72rem;
  font-size: 0.68rem;
  letter-spacing: 0.08em;
}
.solar-brand__dot {
  opacity: 0.4;
}
.solar-brand__live {
  letter-spacing: 0.04em;
  color: #8fd6ff;
}

.solar-clock {
  display: inline-flex;
  align-items: center;
  gap: 0.46rem;
  padding: 0.36rem 0.6rem 0.36rem 0.82rem;
  border-radius: 999px;
  border: 1px solid rgba(186, 208, 255, 0.18);
  background: rgba(8, 12, 28, 0.62);
  backdrop-filter: blur(10px);
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
  color: rgba(226, 238, 255, 0.92);
}
.solar-clock__reset {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  background: transparent;
  color: rgba(196, 215, 248, 0.8);
}

.solar-overview {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}
.solar-overview > * {
  pointer-events: auto;
}

.solar-intro {
  position: absolute;
  left: 1.5rem;
  top: 5.6rem;
  width: min(300px, 30vw);
  padding: 1.15rem 1.25rem;
  border-radius: 18px;
  border: 1px solid rgba(176, 200, 248, 0.16);
  background: linear-gradient(155deg, rgba(12, 18, 40, 0.78), rgba(6, 10, 24, 0.62));
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
}
.solar-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0 0 0.5rem;
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.13em;
  color: #8fd6ff;
}
.solar-intro h1 {
  margin: 0 0 0.55rem;
  font-size: 1.42rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  background: linear-gradient(100deg, #ffffff, #b8d9ff 65%, #ffd6a8);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.solar-intro__desc {
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.65;
  color: rgba(204, 218, 244, 0.78);
}
.solar-hint {
  display: flex;
  align-items: center;
  gap: 0.42rem;
  margin-top: 0.85rem;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(176, 200, 248, 0.12);
  font-size: 0.7rem;
  color: rgba(180, 202, 238, 0.72);
}

.solar-controls {
  position: absolute;
  left: 50%;
  bottom: 5.4rem;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.75rem;
  padding: 0.55rem 0.8rem;
  border-radius: 18px;
  border: 1px solid rgba(176, 200, 248, 0.16);
  background: rgba(8, 12, 28, 0.76);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.solar-control-group {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding-right: 0.7rem;
  border-right: 1px solid rgba(176, 200, 248, 0.13);
}
.solar-control-group:last-child {
  padding-right: 0;
  border-right: none;
}
.solar-zoom-val {
  min-width: 38px;
  text-align: center;
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
  color: rgba(204, 218, 244, 0.78);
}

.solar-planet-bar {
  position: absolute;
  left: 50%;
  bottom: 1.15rem;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.42rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgba(176, 200, 248, 0.14);
  background: rgba(8, 12, 28, 0.68);
  backdrop-filter: blur(12px);
}
.solar-planet-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
  padding: 0.32rem 0.62rem;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: rgba(214, 226, 248, 0.8);
  font: inherit;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.18s, color 0.18s, border-color 0.18s;
}
.solar-planet-pill:hover,
.solar-planet-pill.is-hovered {
  background: rgba(96, 146, 224, 0.2);
  border-color: rgba(147, 197, 253, 0.42);
  color: #ffffff;
}
.solar-planet-pill__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.solar-detail {
  position: absolute;
  z-index: 4;
  top: 5.2rem;
  right: 1.5rem;
  bottom: 1.25rem;
  width: min(410px, 38vw);
  overflow-y: auto;
  padding: 1.2rem 1.4rem;
  border-radius: 22px;
  border: 1px solid rgba(176, 200, 248, 0.18);
  background: linear-gradient(160deg, rgba(12, 18, 40, 0.86), rgba(6, 10, 24, 0.76));
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.48);
  scrollbar-width: thin;
}
.solar-detail__head h2 {
  margin: 0 0 0.4rem;
  font-size: 1.85rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.solar-detail__head h2 span {
  font-size: 0.95rem;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: rgba(178, 204, 244, 0.68);
  margin-left: 0.35rem;
}
.solar-detail__tagline {
  margin: 0;
  font-size: 0.84rem;
  color: rgba(216, 230, 252, 0.86);
}
.solar-detail__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.7rem;
}
.solar-encyclopedia-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.3rem 0.62rem;
  border-radius: 999px;
  border: 1px solid rgba(143, 214, 255, 0.24);
  background: rgba(143, 214, 255, 0.07);
  color: rgba(196, 229, 255, 0.9);
  font-size: 0.7rem;
  font-weight: 550;
  text-decoration: none;
  transition: background 180ms ease, border-color 180ms ease, color 180ms ease, transform 180ms ease;
}
.solar-encyclopedia-link:hover {
  background: rgba(143, 214, 255, 0.16);
  border-color: rgba(143, 214, 255, 0.5);
  color: #ffffff;
  transform: translateY(-1px);
}
.solar-encyclopedia-link:focus-visible {
  outline: 2px solid #8fd6ff;
  outline-offset: 2px;
}

.solar-stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
  margin: 1rem 0;
}
.solar-stat {
  display: flex;
  flex-direction: column;
  gap: 0.24rem;
  padding: 0.68rem 0.8rem;
  border-radius: 12px;
  border: 1px solid rgba(176, 200, 248, 0.11);
  background: rgba(255, 255, 255, 0.035);
}
.solar-stat:first-child {
  grid-column: span 2;
}
.solar-stat__label {
  font-size: 0.68rem;
  color: rgba(168, 192, 230, 0.7);
}
.solar-stat strong {
  font-size: 0.84rem;
  font-weight: 650;
  color: #f0f6ff;
}

.solar-detail__section {
  margin-bottom: 0.85rem;
}
.solar-detail__section h3 {
  margin: 0 0 0.42rem;
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #8fd6ff;
}
.solar-detail__section p {
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.7;
  color: rgba(206, 220, 244, 0.82);
}
.solar-detail__section ul {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.76rem;
  line-height: 1.75;
  color: rgba(206, 220, 244, 0.8);
}
.solar-detail__section li + li {
  margin-top: 0.26rem;
}

.solar-detail-hud {
  position: absolute;
  z-index: 4;
  left: 34%;
  bottom: 1.45rem;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
  padding: 0.42rem 0.78rem;
  border-radius: 999px;
  border: 1px solid rgba(176, 200, 248, 0.16);
  background: rgba(8, 12, 28, 0.72);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}
.solar-detail-hud__divider {
  width: 1px;
  height: 14px;
  margin: 0 0.15rem;
  background: rgba(176, 200, 248, 0.16);
}
.solar-detail-hud__hint {
  margin-left: 0.28rem;
  font-size: 0.7rem;
  color: rgba(188, 210, 244, 0.72);
  white-space: nowrap;
}

.solar-detail__nav {
  display: flex;
  justify-content: space-between;
  gap: 0.6rem;
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid rgba(176, 200, 248, 0.12);
}

/* Smooth gradient / scale transition when opening or closing a planet */
.solar-panel-enter-active {
  transition: opacity 660ms cubic-bezier(0.22, 1, 0.36, 1) 150ms,
    transform 660ms cubic-bezier(0.22, 1, 0.36, 1) 150ms,
    filter 660ms ease 150ms;
}
.solar-panel-leave-active {
  transition: opacity 220ms ease, transform 220ms ease;
}
.solar-panel-enter-from {
  opacity: 0;
  transform: translateX(38px) scale(0.965);
  filter: blur(9px);
}
.solar-panel-leave-to {
  opacity: 0;
  transform: translateX(18px);
}
.solar-fade-enter-active {
  transition: opacity 520ms ease 120ms;
}
.solar-fade-leave-active {
  transition: opacity 220ms ease;
}
.solar-fade-enter-from,
.solar-fade-leave-to {
  opacity: 0;
}

@media (max-width: 900px) {
  .solar-brand {
    display: none;
  }
  .solar-intro {
    top: 4.4rem;
    left: 0.9rem;
    right: 0.9rem;
    width: auto;
    padding: 0.85rem 1rem;
  }
  .solar-intro h1 {
    font-size: 1.12rem;
  }
  .solar-intro__desc,
  .solar-hint {
    display: none;
  }
  .solar-controls {
    bottom: 4.6rem;
    width: calc(100% - 1.6rem);
    padding: 0.45rem;
    gap: 0.4rem;
  }
  .solar-control-group {
    padding-right: 0;
    border-right: none;
  }
  .solar-planet-bar {
    bottom: 0.8rem;
    max-width: calc(100% - 1rem);
    overflow-x: auto;
  }
  .solar-detail {
    top: auto;
    left: 0.8rem;
    right: 0.8rem;
    bottom: 0.8rem;
    width: auto;
    max-height: 50vh;
    padding: 1rem 1.1rem;
  }
  .solar-detail-hud {
    display: none;
  }
  .solar-detail__head h2 {
    font-size: 1.35rem;
  }
}
</style>
