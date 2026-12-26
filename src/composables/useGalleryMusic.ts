import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

const TRACK_VOLUME_PERCENT = 58
const FADE_IN_SECONDS = 0.45
const FADE_OUT_SECONDS = 0.24
const VOLUME_RAMP_SECONDS = 0.06
const HOVER_DELAY_MS = 70

interface ActiveTrack {
  index: number
  source: AudioBufferSourceNode
  gain: GainNode
}

function clampVolumePercent(value: number) {
  if (!Number.isFinite(value)) return TRACK_VOLUME_PERCENT
  return Math.min(100, Math.max(0, Math.round(value)))
}

/**
 * Plays each soundtrack once when its panel is hovered, with an adjustable
 * volume. Nothing starts on its own: visitors first opt in with the sound
 * button (or by moving the volume slider).
 *
 * Only `hoveredIndex` is watched. Selecting or focusing a panel must not start
 * a track, and a track that has finished must never restart until the pointer
 * enters a panel again. Tracks are intentionally not looped.
 */
export function useGalleryMusic(
  tracks: readonly string[],
  hoveredIndex: Ref<number | null>,
) {
  const soundEnabled = ref(false)
  const isPlaying = ref(false)
  const volumePercent = ref(TRACK_VOLUME_PERCENT)
  const soundAvailable = typeof window !== 'undefined' && 'AudioContext' in window

  let context: AudioContext | null = null
  let active: ActiveTrack | null = null
  let generation = 0
  let switchTimer: ReturnType<typeof setTimeout> | undefined
  let suspendTimer: ReturnType<typeof setTimeout> | undefined
  let lastAudibleVolumePercent = TRACK_VOLUME_PERCENT

  const buffers = new Map<number, AudioBuffer>()
  const loading = new Map<number, Promise<AudioBuffer>>()

  function getContext() {
    if (!context) context = new AudioContext()
    return context
  }

  function clearSwitchTimer() {
    if (switchTimer !== undefined) {
      clearTimeout(switchTimer)
      switchTimer = undefined
    }
  }

  function clearSuspendTimer() {
    if (suspendTimer !== undefined) {
      clearTimeout(suspendTimer)
      suspendTimer = undefined
    }
  }

  function rampGain(gain: GainNode, target: number, seconds: number) {
    if (!context) return

    const now = context.currentTime
    if (typeof gain.gain.cancelAndHoldAtTime === 'function') {
      gain.gain.cancelAndHoldAtTime(now)
    } else {
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(gain.gain.value, now)
    }
    gain.gain.linearRampToValueAtTime(target, now + Math.max(seconds, 0.01))
  }

  function loadTrack(index: number) {
    const cached = buffers.get(index)
    if (cached) return Promise.resolve(cached)

    const pending = loading.get(index)
    if (pending) return pending

    const url = tracks[index]
    if (!url) return Promise.reject(new Error(`Missing soundtrack for track ${index}`))

    const request = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to load soundtrack (${response.status})`)
        }
        return response.arrayBuffer()
      })
      .then((data) => getContext().decodeAudioData(data))
      .then((buffer) => {
        buffers.set(index, buffer)
        return buffer
      })
      .finally(() => {
        loading.delete(index)
      })

    loading.set(index, request)
    return request
  }

  function fadeOutActiveTrack() {
    if (!active || !context) {
      active = null
      isPlaying.value = false
      return
    }

    const { source, gain } = active
    active = null
    isPlaying.value = false
    const now = context.currentTime

    rampGain(gain, 0, FADE_OUT_SECONDS)
    try {
      source.stop(now + FADE_OUT_SECONDS + 0.03)
    } catch {
      // The source may have already reached its natural end.
    }
  }

  async function playTrackOnce(index: number) {
    if (!soundEnabled.value || volumePercent.value === 0) return

    const run = ++generation
    fadeOutActiveTrack()

    let buffer: AudioBuffer
    try {
      buffer = await loadTrack(index)
    } catch (error) {
      if (run !== generation) return
      console.error('Unable to play gallery soundtrack', error)
      disableSound()
      return
    }

    if (run !== generation || !soundEnabled.value || volumePercent.value === 0) return

    const ctx = getContext()
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    const now = ctx.currentTime
    const volume = volumePercent.value / 100

    source.buffer = buffer
    source.loop = false
    source.connect(gain)
    gain.connect(ctx.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (active?.source === source) {
        active = null
        isPlaying.value = false
      }
    }

    active = { index, source, gain }
    isPlaying.value = true
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(volume, now + FADE_IN_SECONDS)

    // A hover is not a browser "user activation", so the context may still be
    // suspended if sound was enabled programmatically. This resumes it only
    // after the visitor has opted in.
    if (ctx.state === 'suspended') {
      void ctx.resume().catch((error: unknown) => {
        console.error('Unable to resume audio playback', error)
        disableSound()
      })
    }

    try {
      source.start(now)
    } catch (error) {
      active = null
      isPlaying.value = false
      source.disconnect()
      gain.disconnect()
      console.error('Unable to start gallery soundtrack', error)
    }
  }

  function enableSound() {
    if (!soundAvailable) return

    clearSuspendTimer()
    soundEnabled.value = true

    const ctx = getContext()
    void ctx.resume().catch((error: unknown) => {
      console.error('Unable to resume audio playback', error)
      disableSound()
    })

    // Warm the buffers in the background for immediate hover playback. No
    // track starts until the pointer enters a panel.
    tracks.forEach((_, index) => {
      void loadTrack(index).catch(() => {
        // A track that fails during prefetch can still be retried on demand.
      })
    })
  }

  function disableSound() {
    soundEnabled.value = false
    generation += 1
    clearSwitchTimer()
    fadeOutActiveTrack()
    clearSuspendTimer()

    suspendTimer = setTimeout(() => {
      suspendTimer = undefined
      if (!soundEnabled.value && context?.state === 'running') {
        void context.suspend().catch(() => {})
      }
    }, (FADE_OUT_SECONDS + 0.08) * 1000)
  }

  function setVolumePercent(value: number) {
    if (!soundAvailable) return

    const next = clampVolumePercent(value)
    volumePercent.value = next

    if (next === 0) {
      if (soundEnabled.value) disableSound()
      return
    }

    lastAudibleVolumePercent = next
    if (!soundEnabled.value) {
      // Moving the volume slider is also an explicit opt-in to sound.
      enableSound()
    }
    if (active) rampGain(active.gain, next / 100, VOLUME_RAMP_SECONDS)
  }

  function toggleSound() {
    if (soundEnabled.value) {
      disableSound()
      return
    }

    if (volumePercent.value === 0) volumePercent.value = lastAudibleVolumePercent
    enableSound()
  }

  watch(hoveredIndex, (index) => {
    clearSwitchTimer()
    if (index === null) return

    // Skip the in-between value when the pointer moves directly between panels.
    switchTimer = setTimeout(() => {
      switchTimer = undefined
      if (soundEnabled.value && hoveredIndex.value === index) {
        void playTrackOnce(index)
      }
    }, HOVER_DELAY_MS)
  })

  onBeforeUnmount(() => {
    generation += 1
    clearSwitchTimer()
    clearSuspendTimer()
    fadeOutActiveTrack()
    if (context) void context.close().catch(() => {})
    context = null
  })

  return {
    soundEnabled,
    soundAvailable,
    isPlaying,
    volumePercent,
    setVolumePercent,
    toggleSound,
  }
}
