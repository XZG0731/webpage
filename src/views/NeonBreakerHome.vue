<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  Flame,
  Heart,
  Images,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-vue-next'

const emit = defineEmits<{
  back: []
  gallery: []
}>()

const GALLERY_TITLE = '光影主题画廊 · 交互视界'
const STORAGE_KEY = 'webpage:neon-breaker:best'

const WORLD_W = 800
const WORLD_H = 600
const BASE_PADDLE_W = 114
const WIDE_PADDLE_W = 166
const PADDLE_H = 14
const PADDLE_Y = WORLD_H - 36
const BALL_R = 7.5
const MAX_BALLS = 12
const MAX_LIVES = 5

type GameStatus = 'ready' | 'playing' | 'paused' | 'stage-clear' | 'gameover'
type BrickKind = 'normal' | 'armor' | 'explosive' | 'power'
type PowerType = 'multi' | 'laser' | 'wide' | 'pierce' | 'shield' | 'life'

interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  speed: number
  stuck: boolean
  trail: { x: number; y: number }[]
}

interface Brick {
  id: number
  col: number
  row: number
  x: number
  y: number
  w: number
  h: number
  hp: number
  maxHp: number
  kind: BrickKind
  color: string
  glow: string
  hitFlash: number
  alive: boolean
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
  color: string
}

interface Shockwave {
  x: number
  y: number
  radius: number
  maxRadius: number
  life: number
  maxLife: number
  color: string
}

interface FloatingText {
  x: number
  y: number
  vy: number
  text: string
  color: string
  life: number
  maxLife: number
}

interface PowerUp {
  x: number
  y: number
  vy: number
  type: PowerType
  w: number
  h: number
}

interface LaserBeam {
  x: number
  y: number
  vy: number
}

interface LevelDef {
  name: string
  subtitle: string
  rows: string[]
}

const LEVELS: readonly LevelDef[] = [
  {
    name: '01 · 霓虹矩阵',
    subtitle: 'NEON MATRIX',
    rows: [
      '..PPPPPPPP..',
      '.CCCCCCCCCC.',
      '.MMBMMMMBMM.',
      '.VVVVWWVVVV.',
      '..GGGGGGGG..',
      '...CCCCCC...',
    ],
  },
  {
    name: '02 · 赛博双塔',
    subtitle: 'CYBER TOWERS',
    rows: [
      'AAAA....AAAA',
      'CMMC....CMMC',
      'CBBC.WW.CBBC',
      'VMMV.PP.VMMV',
      'GCCG.BB.GCCG',
      'AAAA....AAAA',
      '..CC.MM.CC..',
    ],
  },
  {
    name: '03 · 棱镜核心',
    subtitle: 'PRISM CORE',
    rows: [
      '.....AA.....',
      '....APPA....',
      '...AMBBMA...',
      '..ACWWWWCA..',
      '.AVMBBBBMVA.',
      '..ACWWWWCA..',
      '...AMBBMA...',
      '....GCCG....',
    ],
  },
  {
    name: '04 · 引力波纹',
    subtitle: 'GRAVITY WAVES',
    rows: [
      'C.M.V.G.M.C.',
      '.A.A.WW.A.A.',
      'M.B.C..C.B.M',
      '.V.P.AA.P.V.',
      'G.C.B..B.C.G',
      '.M.V.WW.V.M.',
      'A.C.M..M.C.A',
    ],
  },
  {
    name: '05 · 爆破迷宫',
    subtitle: 'BLAST MAZE',
    rows: [
      'AAABAAAAABAA',
      'A..M.WW.M..A',
      'A.CBCCCCBC.A',
      'A.V..PP..V.A',
      'A.MBMMMMBM.A',
      'A..G.BB.G..A',
      'AAAACCCCAAAA',
    ],
  },
  {
    name: '06 · 终极奇点',
    subtitle: 'SINGULARITY VAULT',
    rows: [
      'AAPPAWWAPPAA',
      'ABMMBPPBMMBA',
      'ACVVCBBCVVCA',
      'AMWWAAAAWWMA',
      'AGBBCPPCBBGA',
      'ACMMBWWBMMCA',
      'AAVVGGGGVVAA',
    ],
  },
]

const POWER_META: Record<
  PowerType,
  { short: string; name: string; color: string; desc: string }
> = {
  multi: { short: '×3', name: '多球分裂', color: '#38bdf8', desc: '场上弹球瞬间分裂 ×3' },
  laser: { short: 'LZ', name: '双联激光', color: '#f43f5e', desc: '挡板自动发射高频激光 10s' },
  wide: { short: 'WD', name: '宽幅挡板', color: '#34d399', desc: '挡板加宽 45% 持续 12s' },
  pierce: { short: 'PR', name: '穿透火球', color: '#fb923c', desc: '等离子火球穿透砖块 8s' },
  shield: { short: 'SH', name: '底部护盾', color: '#a78bfa', desc: '底部能量屏障阻挡一次漏球' },
  life: { short: '+1', name: '修复核心', color: '#f472b6', desc: '额外恢复 1 点核心生命' },
}

const canvasRef = ref<HTMLCanvasElement | null>(null)
const status = ref<GameStatus>('ready')
const score = ref(0)
const bestScore = ref(0)
const bestStage = ref(1)
const stage = ref(1)
const lives = ref(3)
const combo = ref(0)
const maxCombo = ref(0)
const soundEnabled = ref(true)
const selectedStartStage = ref(1)
const activePowerBanner = ref('')

// Reactive power-up timers for HUD badges
const wideTimer = ref(0)
const laserTimer = ref(0)
const pierceTimer = ref(0)
const shieldActive = ref(false)
const ballCount = ref(1)
const remainingBricks = ref(0)

const currentLevelDef = computed(
  () => LEVELS[(stage.value - 1) % LEVELS.length] ?? LEVELS[0]!,
)

const activeBuffs = computed(() => {
  const list: { key: PowerType; label: string; color: string; remain?: string }[] = []
  if (laserTimer.value > 0) {
    list.push({
      key: 'laser',
      label: '双联激光',
      color: POWER_META.laser.color,
      remain: `${laserTimer.value.toFixed(1)}s`,
    })
  }
  if (pierceTimer.value > 0) {
    list.push({
      key: 'pierce',
      label: '穿透火球',
      color: POWER_META.pierce.color,
      remain: `${pierceTimer.value.toFixed(1)}s`,
    })
  }
  if (wideTimer.value > 0) {
    list.push({
      key: 'wide',
      label: '宽幅挡板',
      color: POWER_META.wide.color,
      remain: `${wideTimer.value.toFixed(1)}s`,
    })
  }
  if (shieldActive.value) {
    list.push({
      key: 'shield',
      label: '能量护盾',
      color: POWER_META.shield.color,
      remain: '就绪',
    })
  }
  return list
})

// Mutable engine state
let paddleX = WORLD_W / 2 - BASE_PADDLE_W / 2
let paddleW = BASE_PADDLE_W
let paddleGlow = 0
let balls: Ball[] = []
let bricks: Brick[] = []
let particles: Particle[] = []
let shockwaves: Shockwave[] = []
let floatingTexts: FloatingText[] = []
let powerUps: PowerUp[] = []
let lasers: LaserBeam[] = []
let nextBrickId = 1
let laserCooldown = 0
let shakeTime = 0
let shakeMagnitude = 0
let bgPulse = 0
let bannerTimer: number | null = null
let rafId: number | null = null
let lastTs = 0
let pointerActive = false
const keys = { left: false, right: false }

// Web Audio API synth
let audioCtx: AudioContext | null = null

function ensureAudio(): AudioContext | null {
  if (!soundEnabled.value) return null
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AudioCtor) {
      audioCtx = new AudioCtor()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume()
  }
  return audioCtx
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.08,
  endFreq?: number,
) {
  const ctx = ensureAudio()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration)
    }
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.01)
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

function playBrickSound(hitCombo: number, destroyed: boolean) {
  const base = destroyed ? 340 : 210
  const pitch = Math.min(1180, base * Math.pow(1.065, Math.min(hitCombo, 18)))
  playTone(pitch, destroyed ? 0.09 : 0.055, destroyed ? 'triangle' : 'sine', destroyed ? 0.075 : 0.05, pitch * 1.18)
}

function playExplosionSound() {
  playTone(150, 0.24, 'sawtooth', 0.11, 42)
  playTone(95, 0.3, 'triangle', 0.12, 36)
}

function playLaserSound() {
  playTone(880, 0.065, 'sawtooth', 0.032, 320)
}

function playPowerSound() {
  playTone(520, 0.08, 'sine', 0.08, 780)
  window.setTimeout(() => playTone(780, 0.11, 'triangle', 0.075, 1080), 55)
}

function playPaddleSound() {
  playTone(260, 0.06, 'sine', 0.065, 340)
}

function playLoseLifeSound() {
  playTone(240, 0.24, 'sawtooth', 0.09, 85)
}

function playStageClearSound() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((n, idx) => {
    window.setTimeout(() => playTone(n, 0.16, 'triangle', 0.085, n * 1.03), idx * 80)
  })
}

function loadBestRecords() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as { score?: number; stage?: number }
    if (typeof parsed.score === 'number' && parsed.score > 0) bestScore.value = parsed.score
    if (typeof parsed.stage === 'number' && parsed.stage >= 1) bestStage.value = parsed.stage
  } catch {
    // Ignore malformed localStorage
  }
}

function saveBestRecords() {
  let changed = false
  if (score.value > bestScore.value) {
    bestScore.value = score.value
    changed = true
  }
  if (stage.value > bestStage.value) {
    bestStage.value = stage.value
    changed = true
  }
  if (changed) {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ score: bestScore.value, stage: bestStage.value }),
      )
    } catch {
      // Ignore storage quota errors
    }
  }
}

function showBanner(text: string) {
  activePowerBanner.value = text
  if (bannerTimer !== null) window.clearTimeout(bannerTimer)
  bannerTimer = window.setTimeout(() => {
    activePowerBanner.value = ''
  }, 1900)
}

function triggerShake(magnitude: number, duration: number) {
  shakeMagnitude = Math.max(shakeMagnitude, magnitude)
  shakeTime = Math.max(shakeTime, duration)
}

function spawnParticles(x: number, y: number, color: string, count = 14, speedScale = 1) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45
    const spd = (75 + Math.random() * 190) * speedScale
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      size: 1.8 + Math.random() * 2.8,
      life: 0,
      maxLife: 0.34 + Math.random() * 0.28,
      color,
    })
  }
  if (particles.length > 260) {
    particles.splice(0, particles.length - 260)
  }
}

function spawnShockwave(x: number, y: number, color: string, maxRadius = 68) {
  shockwaves.push({
    x,
    y,
    radius: 8,
    maxRadius,
    life: 0,
    maxLife: 0.38,
    color,
  })
}

function spawnFloatingText(x: number, y: number, text: string, color: string) {
  floatingTexts.push({
    x,
    y,
    vy: -48,
    text,
    color,
    life: 0,
    maxLife: 0.78,
  })
}

function baseBallSpeedForStage(stageNum: number) {
  const loopTier = Math.floor((stageNum - 1) / LEVELS.length)
  return Math.min(620, 425 + (stageNum - 1) * 16 + loopTier * 26)
}

function buildStageBricks(stageNum: number) {
  const def = LEVELS[(stageNum - 1) % LEVELS.length] ?? LEVELS[0]!
  const loopTier = Math.floor((stageNum - 1) / LEVELS.length)
  const rows = def.rows
  const cols = rows[0]?.length ?? 12
  const padX = 44
  const topY = 66
  const gap = 6
  const brickW = (WORLD_W - padX * 2 - gap * (cols - 1)) / cols
  const brickH = 24

  const palette: Record<string, { kind: BrickKind; hp: number; color: string; glow: string }> = {
    C: { kind: 'normal', hp: 1, color: '#22d3ee', glow: 'rgba(34, 211, 238, 0.55)' },
    M: { kind: 'normal', hp: 1, color: '#e879f9', glow: 'rgba(232, 121, 249, 0.55)' },
    V: { kind: 'normal', hp: 1, color: '#818cf8', glow: 'rgba(129, 140, 248, 0.55)' },
    G: { kind: 'normal', hp: 1, color: '#34d399', glow: 'rgba(52, 211, 153, 0.55)' },
    P: { kind: 'power', hp: 1, color: '#fbbf24', glow: 'rgba(251, 191, 36, 0.65)' },
    A: { kind: 'armor', hp: 2 + Math.min(2, loopTier), color: '#94a3b8', glow: 'rgba(148, 163, 184, 0.5)' },
    W: { kind: 'armor', hp: 2 + Math.min(2, loopTier), color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.6)' },
    B: { kind: 'explosive', hp: 1, color: '#fb7185', glow: 'rgba(251, 113, 133, 0.72)' },
  }

  bricks = []
  nextBrickId = 1

  rows.forEach((rowStr, r) => {
    for (let c = 0; c < rowStr.length; c++) {
      const ch = rowStr[c]
      if (!ch || ch === '.') continue
      const spec = palette[ch] ?? palette.C!
      const hp = spec.kind === 'normal' && loopTier >= 2 && (r + c) % 4 === 0 ? 2 : spec.hp
      bricks.push({
        id: nextBrickId++,
        col: c,
        row: r,
        x: padX + c * (brickW + gap),
        y: topY + r * (brickH + gap),
        w: brickW,
        h: brickH,
        hp,
        maxHp: hp,
        kind: spec.kind,
        color: spec.color,
        glow: spec.glow,
        hitFlash: 0,
        alive: true,
      })
    }
  })

  remainingBricks.value = bricks.length
}

function resetPaddleAndBall(stickToPaddle = true) {
  paddleW = wideTimer.value > 0 ? WIDE_PADDLE_W : BASE_PADDLE_W
  paddleX = (WORLD_W - paddleW) / 2
  const spd = baseBallSpeedForStage(stage.value)
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.42
  balls = [
    {
      x: paddleX + paddleW / 2,
      y: PADDLE_Y - BALL_R - 2,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      speed: spd,
      stuck: stickToPaddle,
      trail: [],
    },
  ]
  ballCount.value = balls.length
  lasers = []
  powerUps = []
}

function clearBuffs() {
  wideTimer.value = 0
  laserTimer.value = 0
  pierceTimer.value = 0
  shieldActive.value = false
  paddleW = BASE_PADDLE_W
}

function startNewGame(startAtStage = selectedStartStage.value) {
  ensureAudio()
  stage.value = startAtStage
  score.value = 0
  lives.value = 3
  combo.value = 0
  maxCombo.value = 0
  particles = []
  shockwaves = []
  floatingTexts = []
  clearBuffs()
  buildStageBricks(stage.value)
  resetPaddleAndBall(true)
  status.value = 'playing'
  saveBestRecords()
}

function launchStuckBalls() {
  let launched = false
  for (const ball of balls) {
    if (ball.stuck) {
      const spd = baseBallSpeedForStage(stage.value)
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.44
      ball.vx = Math.cos(angle) * spd
      ball.vy = Math.sin(angle) * spd
      ball.speed = spd
      ball.stuck = false
      launched = true
    }
  }
  if (launched) {
    playPaddleSound()
  }
}

function advanceToNextStage() {
  stage.value += 1
  combo.value = 0
  particles = []
  shockwaves = []
  floatingTexts = []
  lasers = []
  powerUps = []
  wideTimer.value = Math.min(wideTimer.value, 5)
  laserTimer.value = Math.min(laserTimer.value, 4)
  pierceTimer.value = 0
  buildStageBricks(stage.value)
  resetPaddleAndBall(true)
  status.value = 'playing'
  saveBestRecords()
}

function togglePause() {
  if (status.value === 'playing') {
    status.value = 'paused'
  } else if (status.value === 'paused') {
    status.value = 'playing'
    lastTs = performance.now()
  }
}

function pickRandomPowerType(): PowerType {
  const r = Math.random()
  if (r < 0.28) return 'multi'
  if (r < 0.52) return 'laser'
  if (r < 0.72) return 'wide'
  if (r < 0.86) return 'pierce'
  if (r < 0.95) return 'shield'
  return 'life'
}

function maybeSpawnPowerUp(brick: Brick) {
  const chance = brick.kind === 'power' ? 1 : brick.kind === 'armor' ? 0.28 : 0.16
  if (Math.random() > chance) return
  const type = pickRandomPowerType()
  powerUps.push({
    x: brick.x + brick.w / 2,
    y: brick.y + brick.h / 2,
    vy: 155 + Math.random() * 25,
    type,
    w: 44,
    h: 20,
  })
}

function applyPowerUp(type: PowerType) {
  playPowerSound()
  const meta = POWER_META[type]
  showBanner(`${meta.name} · ${meta.desc}`)
  spawnFloatingText(paddleX + paddleW / 2, PADDLE_Y - 18, meta.name, meta.color)

  if (type === 'multi') {
    const newBalls: Ball[] = []
    for (const b of balls) {
      if (balls.length + newBalls.length >= MAX_BALLS) break
      if (b.stuck) {
        b.stuck = false
      }
      const baseAngle = Math.atan2(b.vy, b.vx)
      for (const offset of [-0.34, 0.34]) {
        if (balls.length + newBalls.length >= MAX_BALLS) break
        const nextAngle = baseAngle + offset
        let vy = Math.sin(nextAngle) * b.speed
        let vx = Math.cos(nextAngle) * b.speed
        if (Math.abs(vy) < b.speed * 0.28) {
          vy = (vy >= 0 ? 1 : -1) * b.speed * 0.35
          vx = (vx >= 0 ? 1 : -1) * Math.sqrt(Math.max(1, b.speed * b.speed - vy * vy))
        }
        newBalls.push({
          x: b.x,
          y: b.y,
          vx,
          vy,
          speed: b.speed,
          stuck: false,
          trail: [...b.trail.slice(-6)],
        })
      }
    }
    balls.push(...newBalls)
    ballCount.value = balls.length
    spawnShockwave(paddleX + paddleW / 2, PADDLE_Y, meta.color, 90)
  } else if (type === 'laser') {
    laserTimer.value = Math.min(18, laserTimer.value + 10)
    laserCooldown = 0.05
  } else if (type === 'wide') {
    const center = paddleX + paddleW / 2
    wideTimer.value = Math.min(20, wideTimer.value + 12)
    paddleW = WIDE_PADDLE_W
    paddleX = Math.max(8, Math.min(WORLD_W - paddleW - 8, center - paddleW / 2))
  } else if (type === 'pierce') {
    pierceTimer.value = Math.min(14, pierceTimer.value + 8)
  } else if (type === 'shield') {
    shieldActive.value = true
  } else if (type === 'life') {
    lives.value = Math.min(MAX_LIVES, lives.value + 1)
  }
}

function damageBrick(brick: Brick, damage = 1, fromExplosion = false) {
  if (!brick.alive) return
  brick.hp -= damage
  brick.hitFlash = 1

  if (brick.hp > 0) {
    playBrickSound(combo.value, false)
    spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color, 6, 0.7)
    return
  }

  brick.alive = false
  remainingBricks.value = Math.max(0, remainingBricks.value - 1)
  combo.value += 1
  if (combo.value > maxCombo.value) maxCombo.value = combo.value

  const mult = Math.min(6, 1 + Math.floor(combo.value / 4))
  const basePts =
    brick.kind === 'explosive' ? 120 : brick.kind === 'armor' ? 90 : brick.kind === 'power' ? 80 : 50
  const gained = basePts * mult
  score.value += gained
  bgPulse = Math.min(1, bgPulse + 0.14)

  const cx = brick.x + brick.w / 2
  const cy = brick.y + brick.h / 2
  spawnParticles(cx, cy, brick.color, brick.kind === 'explosive' ? 28 : 14, brick.kind === 'explosive' ? 1.4 : 1)
  spawnFloatingText(
    cx,
    cy,
    mult > 1 ? `+${gained} ×${mult}` : `+${gained}`,
    brick.kind === 'explosive' ? '#fda4af' : brick.color,
  )

  if (brick.kind === 'explosive') {
    playExplosionSound()
    triggerShake(7.5, 0.24)
    spawnShockwave(cx, cy, '#fb7185', 112)
    // Detonate surrounding 3x3 bricks
    for (const other of bricks) {
      if (!other.alive || other.id === brick.id) continue
      if (Math.abs(other.col - brick.col) <= 1 && Math.abs(other.row - brick.row) <= 1) {
        damageBrick(other, 2, true)
      }
    }
  } else {
    if (!fromExplosion) {
      playBrickSound(combo.value, true)
      triggerShake(2.2, 0.08)
    }
    spawnShockwave(cx, cy, brick.color, 34)
  }

  maybeSpawnPowerUp(brick)
  saveBestRecords()

  if (remainingBricks.value <= 0 && status.value === 'playing') {
    status.value = 'stage-clear'
    score.value += 500 + lives.value * 100
    saveBestRecords()
    playStageClearSound()
  }
}

function updateGame(dt: number) {
  // Smooth visual decay
  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt)
    if (shakeTime === 0) shakeMagnitude = 0
  }
  if (paddleGlow > 0) paddleGlow = Math.max(0, paddleGlow - dt * 3.5)
  if (bgPulse > 0) bgPulse = Math.max(0, bgPulse - dt * 1.8)

  // Update particles/shockwaves/texts even on stage-clear for polish
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!
    p.life += dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= 0.96
    p.vy = p.vy * 0.96 + 240 * dt
    if (p.life >= p.maxLife) particles.splice(i, 1)
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const s = shockwaves[i]!
    s.life += dt
    const t = Math.min(1, s.life / s.maxLife)
    s.radius = 8 + (s.maxRadius - 8) * (1 - Math.pow(1 - t, 3))
    if (s.life >= s.maxLife) shockwaves.splice(i, 1)
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i]!
    ft.life += dt
    ft.y += ft.vy * dt
    if (ft.life >= ft.maxLife) floatingTexts.splice(i, 1)
  }

  for (const b of bricks) {
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5)
  }

  if (status.value !== 'playing') return

  // Keyboard paddle control
  const keySpeed = 620
  if (keys.left) paddleX -= keySpeed * dt
  if (keys.right) paddleX += keySpeed * dt
  paddleX = Math.max(8, Math.min(WORLD_W - paddleW - 8, paddleX))

  // Power-up timers
  if (wideTimer.value > 0) {
    wideTimer.value = Math.max(0, wideTimer.value - dt)
    if (wideTimer.value === 0) {
      const center = paddleX + paddleW / 2
      paddleW = BASE_PADDLE_W
      paddleX = Math.max(8, Math.min(WORLD_W - paddleW - 8, center - paddleW / 2))
    }
  }
  if (pierceTimer.value > 0) {
    pierceTimer.value = Math.max(0, pierceTimer.value - dt)
  }
  if (laserTimer.value > 0) {
    laserTimer.value = Math.max(0, laserTimer.value - dt)
    laserCooldown -= dt
    if (laserCooldown <= 0 && balls.some((b) => !b.stuck)) {
      lasers.push(
        { x: paddleX + 12, y: PADDLE_Y - 8, vy: -760 },
        { x: paddleX + paddleW - 12, y: PADDLE_Y - 8, vy: -760 },
      )
      playLaserSound()
      laserCooldown = 0.24
    }
  }

  // Lasers update
  for (let i = lasers.length - 1; i >= 0; i--) {
    const l = lasers[i]!
    l.y += l.vy * dt
    if (l.y < -14) {
      lasers.splice(i, 1)
      continue
    }
    let hit = false
    for (const brick of bricks) {
      if (!brick.alive) continue
      if (l.x >= brick.x && l.x <= brick.x + brick.w && l.y <= brick.y + brick.h && l.y >= brick.y) {
        damageBrick(brick, 1)
        hit = true
        break
      }
    }
    if (hit) lasers.splice(i, 1)
  }

  // Power-up capsules update
  for (let i = powerUps.length - 1; i >= 0; i--) {
    const pu = powerUps[i]!
    pu.y += pu.vy * dt
    if (
      pu.x + pu.w / 2 >= paddleX &&
      pu.x - pu.w / 2 <= paddleX + paddleW &&
      pu.y + pu.h / 2 >= PADDLE_Y &&
      pu.y - pu.h / 2 <= PADDLE_Y + PADDLE_H + 6
    ) {
      applyPowerUp(pu.type)
      powerUps.splice(i, 1)
      continue
    }
    if (pu.y > WORLD_H + 30) {
      powerUps.splice(i, 1)
    }
  }

  // Balls update
  const isPiercing = pierceTimer.value > 0
  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i]!
    if (ball.stuck) {
      ball.x = paddleX + paddleW / 2
      ball.y = PADDLE_Y - BALL_R - 2
      continue
    }

    ball.trail.push({ x: ball.x, y: ball.y })
    if (ball.trail.length > 14) ball.trail.shift()

    ball.x += ball.vx * dt
    ball.y += ball.vy * dt

    // Wall collisions
    if (ball.x - BALL_R < 0) {
      ball.x = BALL_R
      ball.vx = Math.abs(ball.vx)
      playTone(190, 0.04, 'sine', 0.03)
    } else if (ball.x + BALL_R > WORLD_W) {
      ball.x = WORLD_W - BALL_R
      ball.vx = -Math.abs(ball.vx)
      playTone(190, 0.04, 'sine', 0.03)
    }
    if (ball.y - BALL_R < 0) {
      ball.y = BALL_R
      ball.vy = Math.abs(ball.vy)
      playTone(210, 0.04, 'sine', 0.03)
    }

    // Paddle collision
    if (
      ball.vy > 0 &&
      ball.y + BALL_R >= PADDLE_Y &&
      ball.y - BALL_R <= PADDLE_Y + PADDLE_H &&
      ball.x + BALL_R >= paddleX - 2 &&
      ball.x - BALL_R <= paddleX + paddleW + 2
    ) {
      const hitNorm = Math.max(-1, Math.min(1, (ball.x - (paddleX + paddleW / 2)) / (paddleW / 2)))
      const bounceAngle = hitNorm * 1.12 - Math.PI / 2
      ball.speed = Math.min(680, ball.speed + 2.5)
      ball.vx = Math.cos(bounceAngle) * ball.speed
      ball.vy = Math.sin(bounceAngle) * ball.speed
      ball.y = PADDLE_Y - BALL_R - 0.5
      combo.value = 0
      paddleGlow = 1
      playPaddleSound()
      spawnParticles(ball.x, PADDLE_Y, '#38bdf8', 7, 0.65)
    }

    // Brick collisions
    for (const brick of bricks) {
      if (!brick.alive) continue
      const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.w))
      const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.h))
      const dx = ball.x - closestX
      const dy = ball.y - closestY
      if (dx * dx + dy * dy <= BALL_R * BALL_R) {
        if (!isPiercing) {
          const overlapLeft = ball.x + BALL_R - brick.x
          const overlapRight = brick.x + brick.w - (ball.x - BALL_R)
          const overlapTop = ball.y + BALL_R - brick.y
          const overlapBottom = brick.y + brick.h - (ball.y - BALL_R)
          const minOverlapX = Math.min(overlapLeft, overlapRight)
          const minOverlapY = Math.min(overlapTop, overlapBottom)
          if (minOverlapX < minOverlapY) {
            ball.vx = -ball.vx
          } else {
            ball.vy = -ball.vy
          }
          // Prevent flat horizontal stall
          if (Math.abs(ball.vy) < ball.speed * 0.18) {
            ball.vy = (ball.vy >= 0 ? 1 : -1) * ball.speed * 0.24
            ball.vx =
              (ball.vx >= 0 ? 1 : -1) *
              Math.sqrt(Math.max(1, ball.speed * ball.speed - ball.vy * ball.vy))
          }
        }
        damageBrick(brick, isPiercing ? 2 : 1)
        if (!isPiercing) break
      }
    }

    // Bottom shield or miss
    if (ball.y - BALL_R > WORLD_H - 6) {
      if (shieldActive.value) {
        shieldActive.value = false
        ball.y = WORLD_H - 12 - BALL_R
        ball.vy = -Math.abs(ball.vy)
        playPowerSound()
        triggerShake(4, 0.16)
        spawnShockwave(ball.x, WORLD_H - 10, '#a78bfa', 96)
        spawnFloatingText(ball.x, WORLD_H - 28, '护盾反弹!', '#c4b5fd')
      } else if (ball.y - BALL_R > WORLD_H + 12) {
        balls.splice(i, 1)
      }
    }
  }

  ballCount.value = balls.length

  if (balls.length === 0 && status.value === 'playing') {
    lives.value -= 1
    combo.value = 0
    playLoseLifeSound()
    triggerShake(8, 0.28)
    if (lives.value <= 0) {
      status.value = 'gameover'
      saveBestRecords()
    } else {
      laserTimer.value = 0
      pierceTimer.value = 0
      resetPaddleAndBall(true)
    }
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function renderGame(ctx: CanvasRenderingContext2D) {
  ctx.save()

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, WORLD_H)
  bg.addColorStop(0, '#050816')
  bg.addColorStop(0.55, '#090d22')
  bg.addColorStop(1, '#0d061d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, WORLD_W, WORLD_H)

  // Subtle synthwave grid
  ctx.strokeStyle = `rgba(56, 189, 248, ${0.06 + bgPulse * 0.06})`
  ctx.lineWidth = 1
  const gridStep = 40
  ctx.beginPath()
  for (let x = gridStep; x < WORLD_W; x += gridStep) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, WORLD_H)
  }
  for (let y = gridStep; y < WORLD_H; y += gridStep) {
    ctx.moveTo(0, y)
    ctx.lineTo(WORLD_W, y)
  }
  ctx.stroke()

  // Screen shake transform
  if (shakeTime > 0 && shakeMagnitude > 0) {
    const sx = (Math.random() - 0.5) * 2 * shakeMagnitude
    const sy = (Math.random() - 0.5) * 2 * shakeMagnitude
    ctx.translate(sx, sy)
  }

  // Bottom energy shield
  if (shieldActive.value) {
    ctx.save()
    ctx.strokeStyle = '#a78bfa'
    ctx.shadowColor = '#a78bfa'
    ctx.shadowBlur = 16
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(10, WORLD_H - 8)
    ctx.lineTo(WORLD_W - 10, WORLD_H - 8)
    ctx.stroke()
    ctx.restore()
  }

  // Bricks
  for (const brick of bricks) {
    if (!brick.alive) continue
    ctx.save()
    ctx.shadowColor = brick.glow
    ctx.shadowBlur = brick.kind === 'explosive' ? 14 : 9

    const grad = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + brick.h)
    grad.addColorStop(0, brick.hitFlash > 0.2 ? '#ffffff' : brick.color)
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.85)')
    drawRoundedRect(ctx, brick.x, brick.y, brick.w, brick.h, 6)
    ctx.fillStyle = grad
    ctx.fill()

    ctx.lineWidth = brick.kind === 'armor' ? 1.8 : 1.1
    ctx.strokeStyle = brick.hitFlash > 0.1 ? '#ffffff' : brick.color
    ctx.stroke()

    // Top specular highlight
    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.fillRect(brick.x + 6, brick.y + 3, brick.w - 12, 2.5)

    // Armor HP indicator / explosive core / power badge
    if (brick.kind === 'explosive') {
      ctx.fillStyle = '#fff1f2'
      ctx.font = '700 11px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('✦', brick.x + brick.w / 2, brick.y + brick.h / 2 + 1)
    } else if (brick.kind === 'power') {
      ctx.fillStyle = '#fef3c7'
      ctx.font = '700 11px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('⚡', brick.x + brick.w / 2, brick.y + brick.h / 2 + 1)
    } else if (brick.maxHp > 1) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.font = '700 10px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`${brick.hp}`, brick.x + brick.w / 2, brick.y + brick.h / 2 + 1)
    }
    ctx.restore()
  }

  // Lasers
  for (const l of lasers) {
    ctx.save()
    ctx.strokeStyle = '#fb7185'
    ctx.shadowColor = '#f43f5e'
    ctx.shadowBlur = 12
    ctx.lineWidth = 3.2
    ctx.beginPath()
    ctx.moveTo(l.x, l.y)
    ctx.lineTo(l.x, l.y + 16)
    ctx.stroke()
    ctx.restore()
  }

  // Power-up capsules
  for (const pu of powerUps) {
    const meta = POWER_META[pu.type]
    ctx.save()
    ctx.shadowColor = meta.color
    ctx.shadowBlur = 14
    drawRoundedRect(ctx, pu.x - pu.w / 2, pu.y - pu.h / 2, pu.w, pu.h, 10)
    ctx.fillStyle = 'rgba(9, 13, 28, 0.92)'
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = meta.color
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.fillStyle = meta.color
    ctx.font = '700 11px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(meta.short, pu.x, pu.y + 0.5)
    ctx.restore()
  }

  // Shockwaves
  for (const s of shockwaves) {
    const alpha = Math.max(0, 1 - s.life / s.maxLife)
    ctx.save()
    ctx.strokeStyle = s.color
    ctx.globalAlpha = alpha * 0.72
    ctx.lineWidth = 2.2 * alpha
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // Particles
  for (const p of particles) {
    const alpha = Math.max(0, 1 - p.life / p.maxLife)
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.shadowColor = p.color
    ctx.shadowBlur = 8
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // Paddle
  ctx.save()
  const paddleColor =
    laserTimer.value > 0 ? '#f43f5e' : wideTimer.value > 0 ? '#34d399' : '#38bdf8'
  ctx.shadowColor = paddleColor
  ctx.shadowBlur = 16 + paddleGlow * 14
  const pGrad = ctx.createLinearGradient(paddleX, PADDLE_Y, paddleX + paddleW, PADDLE_Y)
  pGrad.addColorStop(0, '#e879f9')
  pGrad.addColorStop(0.5, paddleColor)
  pGrad.addColorStop(1, '#e879f9')
  drawRoundedRect(ctx, paddleX, PADDLE_Y, paddleW, PADDLE_H, 8)
  ctx.fillStyle = pGrad
  ctx.fill()

  // Paddle inner core highlight
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
  drawRoundedRect(ctx, paddleX + 10, PADDLE_Y + 3, paddleW - 20, 3.5, 2)
  ctx.fill()

  // Laser turrets if active
  if (laserTimer.value > 0) {
    ctx.fillStyle = '#fb7185'
    ctx.fillRect(paddleX + 9, PADDLE_Y - 6, 5, 7)
    ctx.fillRect(paddleX + paddleW - 14, PADDLE_Y - 6, 5, 7)
  }
  ctx.restore()

  // Balls & glowing trails
  const isPiercing = pierceTimer.value > 0
  for (const ball of balls) {
    const trailColor = isPiercing ? '#fb923c' : '#38bdf8'
    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i]!
      const frac = (i + 1) / ball.trail.length
      ctx.save()
      ctx.globalAlpha = frac * 0.42
      ctx.fillStyle = trailColor
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, BALL_R * (0.28 + 0.66 * frac), 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    ctx.save()
    ctx.shadowColor = isPiercing ? '#f97316' : '#38bdf8'
    ctx.shadowBlur = 18
    ctx.fillStyle = isPiercing ? '#ffedd5' : '#f0f9ff'
    ctx.beginPath()
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // Launch prompt when ball is stuck
  if (status.value === 'playing' && balls.some((b) => b.stuck)) {
    ctx.save()
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)'
    ctx.font = '600 13px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('点击画布或按 空格键 发射弹球', WORLD_W / 2, PADDLE_Y - 26)
    ctx.restore()
  }

  // Floating texts
  for (const ft of floatingTexts) {
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife)
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = ft.color
    ctx.font = '700 13px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(ft.text, ft.x, ft.y)
    ctx.restore()
  }

  ctx.restore()
}

function gameLoop(ts: number) {
  if (!lastTs) lastTs = ts
  const rawDt = (ts - lastTs) / 1000
  lastTs = ts
  const dt = Math.min(0.032, Math.max(0.001, rawDt))

  updateGame(dt)

  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (ctx) {
    renderGame(ctx)
  }

  rafId = window.requestAnimationFrame(gameLoop)
}

function syncCanvasResolution() {
  const canvas = canvasRef.value
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WORLD_W * dpr
  canvas.height = WORLD_H * dpr
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
}

function mapClientXToWorld(clientX: number) {
  const canvas = canvasRef.value
  if (!canvas) return WORLD_W / 2
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0) return WORLD_W / 2
  return ((clientX - rect.left) / rect.width) * WORLD_W
}

function handlePointerDown(event: PointerEvent) {
  pointerActive = true
  ensureAudio()
  const wx = mapClientXToWorld(event.clientX)
  paddleX = Math.max(8, Math.min(WORLD_W - paddleW - 8, wx - paddleW / 2))
  if (status.value === 'playing') {
    launchStuckBalls()
  }
}

function handlePointerMove(event: PointerEvent) {
  if (status.value !== 'playing') return
  if (event.pointerType === 'touch' && !pointerActive) return
  const wx = mapClientXToWorld(event.clientX)
  paddleX = Math.max(8, Math.min(WORLD_W - paddleW - 8, wx - paddleW / 2))
}

function handlePointerUp() {
  pointerActive = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
    keys.left = true
  } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
    keys.right = true
  } else if (event.key === ' ' || event.key === 'Spacebar') {
    if (status.value === 'playing') {
      event.preventDefault()
      launchStuckBalls()
    } else if (status.value === 'ready') {
      event.preventDefault()
      startNewGame(selectedStartStage.value)
    } else if (status.value === 'stage-clear') {
      event.preventDefault()
      advanceToNextStage()
    }
  } else if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
    if (status.value === 'playing' || status.value === 'paused') {
      event.preventDefault()
      togglePause()
    }
  }
}

function handleKeyup(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
    keys.left = false
  } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
    keys.right = false
  }
}

onMounted(() => {
  document.title = '霓虹弹球 · Neon Breaker'
  loadBestRecords()
  syncCanvasResolution()
  buildStageBricks(selectedStartStage.value)
  resetPaddleAndBall(true)
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('keyup', handleKeyup)
  window.addEventListener('resize', syncCanvasResolution)
  lastTs = performance.now()
  rafId = window.requestAnimationFrame(gameLoop)
})

onBeforeUnmount(() => {
  document.title = GALLERY_TITLE
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  if (bannerTimer !== null) window.clearTimeout(bannerTimer)
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('keyup', handleKeyup)
  window.removeEventListener('resize', syncCanvasResolution)
  if (audioCtx) {
    void audioCtx.close()
    audioCtx = null
  }
})
</script>

<template>
  <div class="breaker-page">
    <div class="breaker-backdrop" aria-hidden="true">
      <div class="breaker-backdrop__glow breaker-backdrop__glow--cyan" />
      <div class="breaker-backdrop__glow breaker-backdrop__glow--magenta" />
      <div class="breaker-backdrop__grid" />
    </div>

    <div class="breaker-shell">
      <header class="breaker-topbar">
        <div class="breaker-topbar__left">
          <button type="button" class="nav-pill" @click="emit('back')">
            <ArrowLeft :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>返回导航</span>
          </button>
          <button type="button" class="nav-pill nav-pill--ghost" @click="emit('gallery')">
            <Images :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>返回主页</span>
          </button>
          <div class="breaker-title-chip">
            <Zap :size="15" :stroke-width="2" aria-hidden="true" />
            <span>NEON BREAKER · 霓虹弹球</span>
          </div>
        </div>

        <div class="breaker-topbar__actions">
          <button
            type="button"
            class="nav-pill"
            :title="soundEnabled ? '关闭合成音效' : '开启合成音效'"
            @click="soundEnabled = !soundEnabled"
          >
            <Volume2 v-if="soundEnabled" :size="15" :stroke-width="1.9" aria-hidden="true" />
            <VolumeX v-else :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>{{ soundEnabled ? '音效开' : '静音' }}</span>
          </button>
          <button
            v-if="status === 'playing' || status === 'paused'"
            type="button"
            class="nav-pill"
            @click="togglePause"
          >
            <Pause v-if="status === 'playing'" :size="15" :stroke-width="1.9" aria-hidden="true" />
            <Play v-else :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>{{ status === 'playing' ? '暂停' : '继续' }}</span>
          </button>
          <button
            type="button"
            class="nav-pill nav-pill--accent"
            @click="startNewGame(stage)"
          >
            <RotateCcw :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>重开本关</span>
          </button>
        </div>
      </header>

      <section class="breaker-hud" aria-label="游戏状态栏">
        <div class="hud-card">
          <span class="hud-card__label">SCORE</span>
          <strong class="hud-card__value hud-card__value--cyan">{{ score.toLocaleString() }}</strong>
        </div>
        <div class="hud-card">
          <span class="hud-card__label">
            <Trophy :size="12" aria-hidden="true" />
            BEST
          </span>
          <strong class="hud-card__value hud-card__value--gold">{{ bestScore.toLocaleString() }}</strong>
        </div>
        <div class="hud-card">
          <span class="hud-card__label">STAGE</span>
          <strong class="hud-card__value">{{ currentLevelDef.name }}</strong>
        </div>
        <div class="hud-card">
          <span class="hud-card__label">COMBO</span>
          <strong class="hud-card__value hud-card__value--pink">
            {{ combo > 1 ? `×${combo}` : '—' }}
          </strong>
        </div>
        <div class="hud-card hud-card--lives">
          <span class="hud-card__label">LIVES · 弹球 {{ ballCount }}</span>
          <div class="lives-row" :aria-label="`剩余生命 ${lives}`">
            <Heart
              v-for="n in MAX_LIVES"
              :key="n"
              :size="15"
              :class="['life-heart', { 'is-active': n <= lives }]"
              :fill="n <= lives ? 'currentColor' : 'none'"
              aria-hidden="true"
            />
          </div>
        </div>
      </section>

      <div class="buff-strip">
        <Transition name="fade-pill" mode="out-in">
          <span v-if="activePowerBanner" :key="activePowerBanner" class="buff-banner">
            <Sparkles :size="13" aria-hidden="true" />
            {{ activePowerBanner }}
          </span>
          <div v-else-if="activeBuffs.length" key="buffs" class="buff-pills">
            <span
              v-for="buff in activeBuffs"
              :key="buff.key"
              class="buff-pill"
              :style="{ '--buff-color': buff.color }"
            >
              <Flame v-if="buff.key === 'pierce'" :size="12" aria-hidden="true" />
              <Shield v-else-if="buff.key === 'shield'" :size="12" aria-hidden="true" />
              <Zap v-else :size="12" aria-hidden="true" />
              <span>{{ buff.label }}</span>
              <small v-if="buff.remain">{{ buff.remain }}</small>
            </span>
          </div>
          <span v-else key="hint" class="buff-hint">
            鼠标 / 手指拖动或 A/D · ←/→ 控制挡板 · 剩余砖块 {{ remainingBricks }}
          </span>
        </Transition>
      </div>

      <main class="arena-wrap">
        <div class="arena-frame">
          <canvas
            ref="canvasRef"
            class="arena-canvas"
            @pointerdown="handlePointerDown"
            @pointermove="handlePointerMove"
            @pointerup="handlePointerUp"
            @pointercancel="handlePointerUp"
          />

          <Transition name="overlay-fade">
            <div v-if="status === 'ready'" class="arena-overlay">
              <p class="overlay-eyebrow">CYBERPUNK ARCADE · PHYSICS PINBALL</p>
              <h1 class="overlay-title">赛博霓虹弹球</h1>
              <p class="overlay-desc">
                粒子光尾 · 连锁爆破 · 多球分裂 ×3 · 双联激光炮 · 穿透火焰球
              </p>

              <div class="stage-picker" role="group" aria-label="选择起始关卡">
                <button
                  v-for="(lv, idx) in LEVELS"
                  :key="lv.name"
                  type="button"
                  class="stage-chip"
                  :class="{ 'is-selected': selectedStartStage === idx + 1 }"
                  @click="
                    selectedStartStage = idx + 1;
                    stage = idx + 1;
                    buildStageBricks(idx + 1);
                    resetPaddleAndBall(true);
                  "
                >
                  {{ lv.name }}
                </button>
              </div>

              <div class="power-legend">
                <div
                  v-for="(meta, key) in POWER_META"
                  :key="key"
                  class="legend-item"
                  :style="{ '--legend-color': meta.color }"
                >
                  <span class="legend-badge">{{ meta.short }}</span>
                  <span class="legend-name">{{ meta.name }}</span>
                </div>
              </div>

              <button
                type="button"
                class="primary-cta"
                @click="startNewGame(selectedStartStage)"
              >
                <Play :size="17" :stroke-width="2.2" aria-hidden="true" />
                <span>开始游戏</span>
              </button>
            </div>

            <div v-else-if="status === 'paused'" class="arena-overlay arena-overlay--compact">
              <p class="overlay-eyebrow">SYSTEM PAUSED</p>
              <h2 class="overlay-title">游戏已暂停</h2>
              <div class="overlay-actions">
                <button type="button" class="primary-cta" @click="togglePause">
                  <Play :size="16" aria-hidden="true" />
                  <span>继续战斗</span>
                </button>
                <button type="button" class="secondary-cta" @click="startNewGame(stage)">
                  <RotateCcw :size="15" aria-hidden="true" />
                  <span>重开本关</span>
                </button>
              </div>
            </div>

            <div v-else-if="status === 'stage-clear'" class="arena-overlay arena-overlay--compact">
              <p class="overlay-eyebrow">SECTOR CLEARED · +{{ 500 + lives * 100 }} BONUS</p>
              <h2 class="overlay-title">{{ currentLevelDef.name }} 通关！</h2>
              <p class="overlay-desc">
                当前得分 <strong>{{ score.toLocaleString() }}</strong> · 最高连击 <strong>×{{ maxCombo }}</strong>
              </p>
              <button type="button" class="primary-cta" @click="advanceToNextStage">
                <Play :size="16" aria-hidden="true" />
                <span>进入第 {{ stage + 1 }} 关</span>
              </button>
            </div>

            <div v-else-if="status === 'gameover'" class="arena-overlay arena-overlay--compact">
              <p class="overlay-eyebrow">SIGNAL LOST</p>
              <h2 class="overlay-title">挑战结束</h2>
              <p class="overlay-desc">
                最终得分 <strong>{{ score.toLocaleString() }}</strong> · 历史最高
                <strong>{{ bestScore.toLocaleString() }}</strong> · 最高连击 <strong>×{{ maxCombo }}</strong>
              </p>
              <div class="overlay-actions">
                <button type="button" class="primary-cta" @click="startNewGame(stage)">
                  <RotateCcw :size="16" aria-hidden="true" />
                  <span>再战本关</span>
                </button>
                <button type="button" class="secondary-cta" @click="startNewGame(1)">
                  <span>从第 1 关开始</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.breaker-page {
  position: relative;
  isolation: isolate;
  width: 100%;
  min-height: 100vh;
  min-height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #040610;
  color: #eef4ff;
}

.breaker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}

.breaker-backdrop__glow {
  position: absolute;
  width: 56vw;
  height: 56vw;
  border-radius: 50%;
  filter: blur(110px);
  opacity: 0.24;
}

.breaker-backdrop__glow--cyan {
  top: -18%;
  left: -14%;
  background: radial-gradient(circle, #22d3ee, transparent 68%);
}

.breaker-backdrop__glow--magenta {
  right: -14%;
  bottom: -20%;
  background: radial-gradient(circle, #e879f9, transparent 68%);
}

.breaker-backdrop__grid {
  position: absolute;
  inset: 0;
  opacity: 0.14;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.22) 1px, transparent 1px),
    linear-gradient(90deg, rgba(232, 121, 249, 0.18) 1px, transparent 1px);
  background-size: 48px 48px;
}

.breaker-shell {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 980px;
  margin: 0 auto;
  padding: clamp(12px, 2vw, 22px) clamp(12px, 2.4vw, 24px) 28px;
}

.breaker-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.breaker-topbar__left,
.breaker-topbar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(12, 18, 34, 0.72);
  color: #e2e8f0;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    background-color 0.18s ease,
    transform 0.18s ease;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.nav-pill:hover {
  border-color: rgba(56, 189, 248, 0.55);
  background: rgba(18, 28, 52, 0.88);
}

.nav-pill--ghost {
  background: rgba(12, 18, 34, 0.48);
}

.nav-pill--accent {
  border-color: rgba(232, 121, 249, 0.45);
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(232, 121, 249, 0.22));
  color: #f8fafc;
}

.breaker-title-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid rgba(34, 211, 238, 0.32);
  border-radius: 999px;
  background: rgba(6, 20, 36, 0.7);
  color: #67e8f9;
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.breaker-hud {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.hud-card {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 9px 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  background: rgba(10, 15, 30, 0.76);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.hud-card__label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: rgba(203, 213, 225, 0.62);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.hud-card__value {
  color: #f8fafc;
  font-size: 0.98rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hud-card__value--cyan {
  color: #38bdf8;
}

.hud-card__value--gold {
  color: #fbbf24;
}

.hud-card__value--pink {
  color: #f472b6;
}

.lives-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.life-heart {
  color: rgba(148, 163, 184, 0.35);
  transition: color 0.2s ease, transform 0.2s ease;
}

.life-heart.is-active {
  color: #fb7185;
  filter: drop-shadow(0 0 6px rgba(251, 113, 133, 0.65));
}

.buff-strip {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
}

.buff-banner {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 14px;
  border: 1px solid rgba(56, 189, 248, 0.5);
  border-radius: 999px;
  background: rgba(14, 116, 144, 0.28);
  color: #e0f2fe;
  font-size: 0.78rem;
  font-weight: 600;
}

.buff-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.buff-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 11px;
  border: 1px solid color-mix(in srgb, var(--buff-color) 55%, transparent);
  border-radius: 999px;
  background: rgba(10, 16, 30, 0.84);
  color: var(--buff-color);
  font-size: 0.74rem;
  font-weight: 600;
}

.buff-pill small {
  color: #e2e8f0;
  font-size: 0.7rem;
}

.buff-hint {
  color: rgba(203, 213, 225, 0.64);
  font-size: 0.78rem;
}

.arena-wrap {
  display: flex;
  justify-content: center;
}

.arena-frame {
  position: relative;
  width: 100%;
  max-width: 860px;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border: 1px solid rgba(56, 189, 248, 0.34);
  border-radius: 18px;
  background: #050816;
  box-shadow:
    0 0 0 1px rgba(232, 121, 249, 0.16),
    0 24px 64px rgba(2, 6, 23, 0.72),
    0 0 42px rgba(34, 211, 238, 0.14);
}

.arena-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: crosshair;
}

.arena-overlay {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 20px;
  text-align: center;
  background: rgba(4, 7, 18, 0.8);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.overlay-eyebrow {
  margin: 0;
  color: #67e8f9;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.16em;
}

.overlay-title {
  margin: 0;
  font-size: clamp(1.5rem, 3.4vw, 2.2rem);
  font-weight: 800;
  letter-spacing: 0.04em;
  background: linear-gradient(120deg, #67e8f9, #f0abfc 55%, #fbbf24);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.overlay-desc {
  margin: 0;
  max-width: 520px;
  color: rgba(226, 232, 240, 0.8);
  font-size: 0.88rem;
  line-height: 1.5;
}

.overlay-desc strong {
  color: #fff;
}

.stage-picker {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  max-width: 580px;
}

.stage-chip {
  padding: 6px 11px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  color: rgba(226, 232, 240, 0.78);
  font-size: 0.76rem;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.stage-chip:hover {
  border-color: rgba(56, 189, 248, 0.55);
  color: #fff;
}

.stage-chip.is-selected {
  border-color: #38bdf8;
  background: rgba(14, 116, 144, 0.38);
  color: #e0f2fe;
  box-shadow: 0 0 14px rgba(56, 189, 248, 0.32);
}

.power-legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  max-width: 560px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  background: rgba(10, 15, 28, 0.72);
  font-size: 0.72rem;
}

.legend-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  padding: 1px 5px;
  border: 1px solid var(--legend-color);
  border-radius: 999px;
  color: var(--legend-color);
  font-family: ui-monospace, monospace;
  font-size: 0.68rem;
  font-weight: 700;
}

.legend-name {
  color: rgba(226, 232, 240, 0.85);
}

.overlay-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

.primary-cta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 26px;
  border: 1px solid rgba(103, 232, 249, 0.65);
  border-radius: 999px;
  background: linear-gradient(135deg, #06b6d4, #a855f7);
  color: #fff;
  font-size: 0.94rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  box-shadow: 0 10px 28px rgba(56, 189, 248, 0.34);
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.primary-cta:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 34px rgba(168, 85, 247, 0.46);
}

.secondary-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 20px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  color: #e2e8f0;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
}

.secondary-cta:hover {
  border-color: rgba(255, 255, 255, 0.38);
}

.overlay-fade-enter-active,
.overlay-fade-leave-active,
.fade-pill-enter-active,
.fade-pill-leave-active {
  transition: opacity 0.2s ease;
}

.overlay-fade-enter-from,
.overlay-fade-leave-to,
.fade-pill-enter-from,
.fade-pill-leave-to {
  opacity: 0;
}

@media (max-width: 768px) {
  .breaker-hud {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .hud-card--lives {
    grid-column: span 2;
  }

  .breaker-title-chip {
    display: none;
  }

  .power-legend {
    display: none;
  }
}

:global(:root[data-device='mobile']) .nav-pill,
:global(:root[data-device='mobile']) .hud-card,
:global(:root[data-device='mobile']) .arena-overlay {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
</style>
