import { ref } from 'vue'
import mesozoicDinosaurRoar from '@/assets/history/07-mesozoic-dinosaurs.mp3'

const eraAudioFiles: Partial<Record<string, string>> = {
  'mesozoic-dinosaurs': mesozoicDinosaurRoar,
}

interface ActivePlayback {
  id: string
  masterGain: GainNode
  stopNodes: (() => void)[]
  timers: number[]
}

let audioCtx: AudioContext | null = null
let whiteNoiseBuffer: AudioBuffer | null = null
let brownNoiseBuffer: AudioBuffer | null = null
let currentPlayback: ActivePlayback | null = null
let currentAudioElement: HTMLAudioElement | null = null

const activeSoundId = ref<string | null>(null)
const isMuted = ref(false)
const audioBlocked = ref(false)

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) return null

  if (!audioCtx) {
    audioCtx = new AudioContextCtor()
  }
  return audioCtx
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (whiteNoiseBuffer && whiteNoiseBuffer.sampleRate === ctx.sampleRate) {
    return whiteNoiseBuffer
  }
  const length = ctx.sampleRate * 3
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1
  }
  whiteNoiseBuffer = buffer
  return buffer
}

function getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (brownNoiseBuffer && brownNoiseBuffer.sampleRate === ctx.sampleRate) {
    return brownNoiseBuffer
  }
  const length = ctx.sampleRate * 4
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let lastOut = 0
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1
    data[i] = (lastOut + 0.02 * white) / 1.02
    lastOut = data[i]!
    data[i]! *= 3.2
  }
  brownNoiseBuffer = buffer
  return buffer
}

function createLoopingNoise(
  ctx: AudioContext,
  type: 'white' | 'brown',
  playback: ActivePlayback,
): AudioBufferSourceNode {
  const src = ctx.createBufferSource()
  src.buffer = type === 'white' ? getWhiteNoiseBuffer(ctx) : getBrownNoiseBuffer(ctx)
  src.loop = true
  src.start()
  playback.stopNodes.push(() => {
    try {
      src.stop()
      src.disconnect()
    } catch {
      // Already stopped
    }
  })
  return src
}

function createOsc(
  ctx: AudioContext,
  type: OscillatorType,
  freq: number,
  playback: ActivePlayback,
): OscillatorNode {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, ctx.currentTime)
  osc.start()
  playback.stopNodes.push(() => {
    try {
      osc.stop()
      osc.disconnect()
    } catch {
      // Already stopped
    }
  })
  return osc
}

function scheduleTone(
  ctx: AudioContext,
  dest: AudioNode,
  options: {
    freq: number
    endFreq?: number
    type?: OscillatorType
    attack?: number
    duration: number
    gain: number
  },
) {
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = options.type ?? 'sine'
  osc.frequency.setValueAtTime(options.freq, now)
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, options.endFreq),
      now + options.duration,
    )
  }

  const attack = options.attack ?? 0.02
  env.gain.setValueAtTime(0.0001, now)
  env.gain.linearRampToValueAtTime(options.gain, now + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, now + options.duration)

  osc.connect(env)
  env.connect(dest)
  osc.start(now)
  osc.stop(now + options.duration + 0.05)
}

function buildEraSoundscape(ctx: AudioContext, eraId: string, playback: ActivePlayback) {
  const out = playback.masterGain
  const now = ctx.currentTime

  switch (eraId) {
    case 'big-bang': {
      // Sub-bass singularity boom + cosmic microwave shimmer
      const boom = createOsc(ctx, 'sine', 165, playback)
      boom.frequency.exponentialRampToValueAtTime(42, now + 1.8)
      const boomGain = ctx.createGain()
      boomGain.gain.setValueAtTime(0.45, now)
      boomGain.gain.exponentialRampToValueAtTime(0.24, now + 2.2)
      boom.connect(boomGain).connect(out)

      const drone = createOsc(ctx, 'triangle', 63, playback)
      const droneFilter = ctx.createBiquadFilter()
      droneFilter.type = 'lowpass'
      droneFilter.frequency.setValueAtTime(180, now)
      const droneGain = ctx.createGain()
      droneGain.gain.setValueAtTime(0.16, now)
      drone.connect(droneFilter).connect(droneGain).connect(out)

      const shimmer = createLoopingNoise(ctx, 'white', playback)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(2400, now)
      bp.Q.setValueAtTime(2.8, now)
      const shimmerGain = ctx.createGain()
      shimmerGain.gain.setValueAtTime(0.06, now)
      shimmer.connect(bp).connect(shimmerGain).connect(out)
      break
    }

    case 'stellar-era': {
      // Celestial nebula chord pad + sparkling star chimes
      const chord = [146.83, 220.0, 293.66, 369.99, 440.0]
      chord.forEach((freq, idx) => {
        const osc = createOsc(ctx, idx % 2 === 0 ? 'sine' : 'triangle', freq, playback)
        osc.detune.setValueAtTime((idx - 2) * 5, now)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.065, now)
        osc.connect(g).connect(out)
      })

      const stars = [880, 1174.66, 1318.51, 1479.98, 1760]
      const sparkle = () => {
        const freq = stars[Math.floor(Math.random() * stars.length)]!
        scheduleTone(ctx, out, { freq, type: 'sine', attack: 0.04, duration: 1.4, gain: 0.07 })
      }
      sparkle()
      playback.timers.push(window.setInterval(sparkle, 720))
      break
    }

    case 'solar-hadean': {
      // Molten magma rumble + meteor impact thuds
      const rumble = createLoopingNoise(ctx, 'brown', playback)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(140, now)
      const lfo = createOsc(ctx, 'sine', 0.35, playback)
      const lfoGain = ctx.createGain()
      lfoGain.gain.setValueAtTime(45, now)
      lfo.connect(lfoGain).connect(lp.frequency)
      const rumbleGain = ctx.createGain()
      rumbleGain.gain.setValueAtTime(0.55, now)
      rumble.connect(lp).connect(rumbleGain).connect(out)

      const thud = () => {
        scheduleTone(ctx, out, {
          freq: 110 + Math.random() * 40,
          endFreq: 34,
          type: 'triangle',
          attack: 0.01,
          duration: 0.65,
          gain: 0.2,
        })
      }
      thud()
      playback.timers.push(window.setInterval(thud, 1150))
      break
    }

    case 'archean-life': {
      // Deep ocean hydrothermal ambience + gentle rising bubbles
      const ocean = createLoopingNoise(ctx, 'brown', playback)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(320, now)
      const oceanGain = ctx.createGain()
      oceanGain.gain.setValueAtTime(0.32, now)
      ocean.connect(lp).connect(oceanGain).connect(out)

      const bubble = () => {
        const start = 280 + Math.random() * 260
        scheduleTone(ctx, out, {
          freq: start,
          endFreq: start * 1.9,
          type: 'sine',
          attack: 0.01,
          duration: 0.16,
          gain: 0.11,
        })
      }
      bubble()
      playback.timers.push(window.setInterval(bubble, 340))
      break
    }

    case 'proterozoic-goe': {
      // Glacial wind + crystalline ice chimes
      const wind = createLoopingNoise(ctx, 'white', playback)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(950, now)
      bp.Q.setValueAtTime(4.5, now)
      const lfo = createOsc(ctx, 'sine', 0.22, playback)
      const lfoGain = ctx.createGain()
      lfoGain.gain.setValueAtTime(360, now)
      lfo.connect(lfoGain).connect(bp.frequency)
      const windGain = ctx.createGain()
      windGain.gain.setValueAtTime(0.14, now)
      wind.connect(bp).connect(windGain).connect(out)

      const iceNotes = [1046.5, 1318.5, 1567.98, 2093.0]
      const chime = () => {
        const freq = iceNotes[Math.floor(Math.random() * iceNotes.length)]!
        scheduleTone(ctx, out, { freq, type: 'sine', attack: 0.015, duration: 1.6, gain: 0.08 })
      }
      chime()
      playback.timers.push(window.setInterval(chime, 880))
      break
    }

    case 'paleozoic-cambrian': {
      // Shallow sunlit sea waves + lively marine pulse
      const sea = createLoopingNoise(ctx, 'brown', playback)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(420, now)
      bp.Q.setValueAtTime(1.1, now)
      const lfo = createOsc(ctx, 'sine', 0.18, playback)
      const lfoGain = ctx.createGain()
      lfoGain.gain.setValueAtTime(220, now)
      lfo.connect(lfoGain).connect(bp.frequency)
      const seaGain = ctx.createGain()
      seaGain.gain.setValueAtTime(0.35, now)
      sea.connect(bp).connect(seaGain).connect(out)

      const notes = [392, 440, 523.25, 587.33, 659.25]
      let step = 0
      const pulse = () => {
        const freq = notes[step % notes.length]!
        step += 1
        scheduleTone(ctx, out, {
          freq,
          endFreq: freq * 1.12,
          type: 'sine',
          attack: 0.02,
          duration: 0.32,
          gain: 0.09,
        })
      }
      pulse()
      playback.timers.push(window.setInterval(pulse, 420))
      break
    }

    case 'mesozoic-dinosaurs':
      // Handled via real cinematic dinosaur roar audio file (eraAudioFiles)
      break

    case 'cenozoic-mammals': {
      // Open savanna breeze + warm bird chirps
      const breeze = createLoopingNoise(ctx, 'white', playback)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(640, now)
      bp.Q.setValueAtTime(2.2, now)
      const lfo = createOsc(ctx, 'sine', 0.25, playback)
      const lfoGain = ctx.createGain()
      lfoGain.gain.setValueAtTime(240, now)
      lfo.connect(lfoGain).connect(bp.frequency)
      const breezeGain = ctx.createGain()
      breezeGain.gain.setValueAtTime(0.16, now)
      breeze.connect(bp).connect(breezeGain).connect(out)

      const chirp = () => {
        const base = 1400 + Math.random() * 700
        scheduleTone(ctx, out, {
          freq: base,
          endFreq: base * 1.35,
          type: 'sine',
          attack: 0.015,
          duration: 0.12,
          gain: 0.07,
        })
        window.setTimeout(() => {
          if (currentPlayback !== playback) return
          scheduleTone(ctx, out, {
            freq: base * 1.28,
            endFreq: base * 0.96,
            type: 'sine',
            attack: 0.015,
            duration: 0.14,
            gain: 0.06,
          })
        }, 120)
      }
      chirp()
      playback.timers.push(window.setInterval(chirp, 1100))
      break
    }

    case 'stone-age-sapiens': {
      // Warm crackling campfire + pentatonic bone flute
      const embers = createLoopingNoise(ctx, 'brown', playback)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(240, now)
      const emberGain = ctx.createGain()
      emberGain.gain.setValueAtTime(0.26, now)
      embers.connect(lp).connect(emberGain).connect(out)

      const crackle = () => {
        scheduleTone(ctx, out, {
          freq: 1800 + Math.random() * 1600,
          endFreq: 600,
          type: 'square',
          attack: 0.003,
          duration: 0.035,
          gain: 0.035,
        })
      }
      playback.timers.push(window.setInterval(crackle, 210))

      const fluteNotes = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33]
      let idx = 0
      const playFlute = () => {
        const freq = fluteNotes[idx % fluteNotes.length]!
        idx += 1
        scheduleTone(ctx, out, {
          freq,
          type: 'triangle',
          attack: 0.12,
          duration: 0.78,
          gain: 0.1,
        })
      }
      playFlute()
      playback.timers.push(window.setInterval(playFlute, 900))
      break
    }

    case 'ancient-axial': {
      // Resonant bronze chime bell + pentatonic plucked string
      const strikeBell = () => {
        const partials = [
          { freq: 261.63, gain: 0.14, duration: 2.1 },
          { freq: 523.25, gain: 0.08, duration: 1.6 },
          { freq: 783.99, gain: 0.05, duration: 1.2 },
          { freq: 1108.73, gain: 0.03, duration: 0.85 },
        ]
        partials.forEach((p) =>
          scheduleTone(ctx, out, {
            freq: p.freq,
            type: 'sine',
            attack: 0.008,
            duration: p.duration,
            gain: p.gain,
          }),
        )
      }
      strikeBell()
      playback.timers.push(window.setInterval(strikeBell, 2300))

      const guqin = [293.66, 329.63, 392.0, 440.0, 523.25]
      let step = 0
      const pluck = () => {
        const freq = guqin[step % guqin.length]!
        step += 1
        scheduleTone(ctx, out, {
          freq,
          type: 'triangle',
          attack: 0.008,
          duration: 0.85,
          gain: 0.08,
        })
      }
      playback.timers.push(window.setInterval(pluck, 680))
      break
    }

    case 'medieval-scientific': {
      // Ocean sailing breeze + crisp astronomical clockwork ticks
      const seaWind = createLoopingNoise(ctx, 'white', playback)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(520, now)
      bp.Q.setValueAtTime(1.8, now)
      const windGain = ctx.createGain()
      windGain.gain.setValueAtTime(0.12, now)
      seaWind.connect(bp).connect(windGain).connect(out)

      let tickToggle = true
      const tick = () => {
        scheduleTone(ctx, out, {
          freq: tickToggle ? 1480 : 1120,
          endFreq: 420,
          type: 'triangle',
          attack: 0.002,
          duration: 0.055,
          gain: 0.14,
        })
        tickToggle = !tickToggle
      }
      tick()
      playback.timers.push(window.setInterval(tick, 500))
      break
    }

    case 'modern-present':
    default: {
      // Warm analog synth pad + futuristic digital telemetry arpeggio
      const padA = createOsc(ctx, 'sine', 130.81, playback)
      const padB = createOsc(ctx, 'triangle', 196.0, playback)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(620, now)
      const padGain = ctx.createGain()
      padGain.gain.setValueAtTime(0.11, now)
      padA.connect(lp)
      padB.connect(lp)
      lp.connect(padGain).connect(out)

      const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 783.99]
      let step = 0
      const pulse = () => {
        const freq = arp[step % arp.length]!
        step += 1
        scheduleTone(ctx, out, {
          freq,
          type: 'sine',
          attack: 0.01,
          duration: 0.24,
          gain: 0.085,
        })
      }
      pulse()
      playback.timers.push(window.setInterval(pulse, 260))
      break
    }
  }
}

function teardownPlayback(playback: ActivePlayback, immediate = false) {
  playback.timers.forEach((timerId) => window.clearInterval(timerId))
  playback.timers = []

  const ctx = audioCtx
  if (!ctx || immediate) {
    playback.stopNodes.forEach((fn) => fn())
    playback.stopNodes = []
    try {
      playback.masterGain.disconnect()
    } catch {
      // Already disconnected
    }
    return
  }

  const now = ctx.currentTime
  playback.masterGain.gain.cancelScheduledValues(now)
  playback.masterGain.gain.setValueAtTime(Math.max(playback.masterGain.gain.value, 0.0001), now)
  playback.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)

  window.setTimeout(() => {
    playback.stopNodes.forEach((fn) => fn())
    playback.stopNodes = []
    try {
      playback.masterGain.disconnect()
    } catch {
      // Already disconnected
    }
  }, 360)
}

export function useEraAudio() {
  function unlockAudio() {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          audioBlocked.value = false
        })
        .catch(() => {
          audioBlocked.value = true
        })
    } else {
      audioBlocked.value = false
    }
  }

  function stopEraSound(immediate = false) {
    if (currentAudioElement) {
      currentAudioElement.onended = null
      currentAudioElement.pause()
      currentAudioElement.currentTime = 0
      currentAudioElement = null
    }
    if (currentPlayback) {
      teardownPlayback(currentPlayback, immediate)
      currentPlayback = null
    }
    activeSoundId.value = null
  }

  function playEraSound(eraId: string) {
    if (isMuted.value) return
    if (activeSoundId.value === eraId && (currentPlayback?.id === eraId || currentAudioElement)) {
      return
    }

    const audioFileUrl = eraAudioFiles[eraId]
    if (audioFileUrl) {
      stopEraSound(true)
      const audio = new Audio(audioFileUrl)
      audio.volume = 0.26
      currentAudioElement = audio
      activeSoundId.value = eraId
      audioBlocked.value = false

      audio.onended = () => {
        if (currentAudioElement === audio) {
          currentAudioElement = null
          if (activeSoundId.value === eraId) {
            activeSoundId.value = null
          }
        }
      }

      void audio.play().catch(() => {
        if (currentAudioElement === audio) {
          currentAudioElement = null
          activeSoundId.value = null
          audioBlocked.value = true
        }
      })
      return
    }

    const ctx = getAudioContext()
    if (!ctx) return

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          audioBlocked.value = false
          if (!isMuted.value && activeSoundId.value === eraId) {
            return
          }
          startPlayback(ctx, eraId)
        })
        .catch(() => {
          audioBlocked.value = true
        })
      return
    }

    audioBlocked.value = false
    startPlayback(ctx, eraId)
  }

  function startPlayback(ctx: AudioContext, eraId: string) {
    stopEraSound(false)

    const masterGain = ctx.createGain()
    const now = ctx.currentTime
    masterGain.gain.setValueAtTime(0.0001, now)
    masterGain.gain.linearRampToValueAtTime(0.14, now + 0.25)
    masterGain.connect(ctx.destination)

    const playback: ActivePlayback = {
      id: eraId,
      masterGain,
      stopNodes: [],
      timers: [],
    }
    currentPlayback = playback
    activeSoundId.value = eraId
    buildEraSoundscape(ctx, eraId, playback)
  }

  function toggleMute() {
    isMuted.value = !isMuted.value
    if (isMuted.value) {
      stopEraSound(false)
    } else {
      unlockAudio()
    }
  }

  return {
    activeSoundId,
    isMuted,
    audioBlocked,
    unlockAudio,
    playEraSound,
    stopEraSound,
    toggleMute,
  }
}
