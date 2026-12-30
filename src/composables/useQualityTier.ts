import { computed, readonly, ref } from 'vue'

export type QualityTier = 'high' | 'medium' | 'low'
export type QualityMode = 'auto' | QualityTier

const STORAGE_KEY = 'gallery:quality-mode:v1'

const modeRef = ref<QualityMode>('auto')
const autoTierRef = ref<QualityTier>('high')
const measuredFpsRef = ref<number>(60)

let initialized = false
let fpsRafId: number | null = null

function loadSavedMode(): QualityMode {
  if (typeof window === 'undefined') return 'auto'
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === 'auto' || raw === 'high' || raw === 'medium' || raw === 'low') {
      return raw
    }
  } catch {
    // ignore storage errors
  }
  return 'auto'
}

function saveMode(next: QualityMode) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // ignore storage errors
  }
}

function probeGpuRenderer(): string {
  if (typeof document === 'undefined') return ''
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl || !('getExtension' in gl)) return ''
    const webgl = gl as WebGLRenderingContext
    const dbg = webgl.getExtension('WEBGL_debug_renderer_info')
    const renderer = dbg
      ? String(webgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(webgl.getParameter(webgl.RENDERER) ?? '')
    webgl.getExtension('WEBGL_lose_context')?.loseContext()
    return renderer
  } catch {
    return ''
  }
}

function detectInitialTier(): QualityTier {
  if (typeof window === 'undefined') return 'high'

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'low'
  }

  const cores = navigator.hardwareConcurrency || 4
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  const renderer = probeGpuRenderer()

  // Software / virtualized renderers -> Low immediately
  if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render|Mesa OffScreen/i.test(renderer)) {
    return 'low'
  }

  // Dedicated desktop GPUs & Apple Silicon -> High
  if (
    /RTX|GTX|GeForce|Radeon\s*RX|Quadro|Arc\s*A|Apple\s*M\d|Apple\s*GPU|AMD\s*Radeon\s*Pro/i.test(
      renderer,
    )
  ) {
    return 'high'
  }

  // Integrated GPUs -> Medium by default, Low on very constrained hardware
  if (/Intel.*(UHD|HD|Iris|Graphics)|Radeon\s*Graphics|Vega|Adreno|Mali/i.test(renderer)) {
    if (cores <= 4 && mem <= 4) return 'low'
    return 'medium'
  }

  // Masked GPU fallback: use CPU cores & RAM heuristics
  if (cores <= 4 && mem <= 4) return 'low'
  if (cores >= 8 && mem >= 8) return 'high'
  return 'medium'
}

function startFpsMonitor() {
  if (typeof window === 'undefined' || fpsRafId !== null) return

  let windowStart = performance.now()
  let frames = 0
  let lowStreak = 0
  let stableWindows = 0

  const tick = (now: number) => {
    fpsRafId = null
    if (modeRef.value !== 'auto' || autoTierRef.value === 'low') return

    if (document.hidden) {
      windowStart = now
      frames = 0
      fpsRafId = window.requestAnimationFrame(tick)
      return
    }

    frames++
    const elapsed = now - windowStart
    if (elapsed >= 1800) {
      const fps = Math.round((frames * 1000) / elapsed)
      measuredFpsRef.value = fps
      windowStart = now
      frames = 0

      if (autoTierRef.value === 'high' && fps < 32) {
        lowStreak++
        stableWindows = 0
        if (lowStreak >= 2) {
          autoTierRef.value = 'medium'
          lowStreak = 0
        }
      } else if (autoTierRef.value === 'medium' && fps < 22) {
        lowStreak++
        stableWindows = 0
        if (lowStreak >= 2) {
          autoTierRef.value = 'low'
          lowStreak = 0
          return
        }
      } else {
        lowStreak = 0
        stableWindows++
        // Stop probing once performance is confirmed stable (~18s) to avoid background overhead
        if (stableWindows >= 10) return
      }
    }

    fpsRafId = window.requestAnimationFrame(tick)
  }

  fpsRafId = window.requestAnimationFrame(tick)
}

function ensureInitialized() {
  if (initialized) return
  initialized = true
  modeRef.value = loadSavedMode()
  autoTierRef.value = detectInitialTier()
  if (modeRef.value === 'auto' && autoTierRef.value !== 'low') {
    startFpsMonitor()
  }
}

export function useQualityTier() {
  ensureInitialized()

  const effectiveTier = computed<QualityTier>(() =>
    modeRef.value === 'auto' ? autoTierRef.value : modeRef.value,
  )

  function setMode(next: QualityMode) {
    modeRef.value = next
    saveMode(next)
    if (next === 'auto' && autoTierRef.value !== 'low') {
      startFpsMonitor()
    }
  }

  function cycleMode() {
    const order: readonly QualityMode[] = ['auto', 'high', 'medium', 'low']
    const idx = order.indexOf(modeRef.value)
    setMode(order[(idx + 1) % order.length] ?? 'auto')
  }

  return {
    mode: readonly(modeRef),
    effectiveTier,
    fps: readonly(measuredFpsRef),
    setMode,
    cycleMode,
  }
}
