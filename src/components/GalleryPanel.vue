<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ThemeEffectCanvas, { type EffectTheme } from '@/components/ThemeEffectCanvas.vue'
import { useQualityTier } from '@/composables/useQualityTier'

const props = defineProps<{
  index: number
  eyebrow: string
  title: string
  description: string
  effectTheme: EffectTheme
  isOpen: boolean
  isSelected: boolean
}>()

const emit = defineEmits<{
  select: [index: number]
  preview: [index: number | null]
  focusPreview: [index: number | null]
}>()

const accessibleLabel = computed(
  () => `${props.title} — ${props.eyebrow}. ${props.description}`,
)

const panelElement = ref<HTMLButtonElement | null>(null)
const parallaxElement = ref<HTMLSpanElement | null>(null)
const { effectiveTier } = useQualityTier()
const pointerNormX = ref(0)
const pointerNormY = ref(0)
const zoomLevel = ref(1)
let lastPointer: { x: number; y: number } | null = null
let lightResizeObserver: ResizeObserver | undefined

const motionPresets = [
  { fromX: '-1.6%', fromY: '-0.8%', toX: '1.8%', toY: '1.0%', fromScale: '1.04', toScale: '1.11', duration: '20s', delay: '-2s' },
  { fromX: '1.5%', fromY: '1.2%', toX: '-1.7%', toY: '-1.0%', fromScale: '1.05', toScale: '1.12', duration: '17s', delay: '-6s' },
  { fromX: '-1.8%', fromY: '0.9%', toX: '1.6%', toY: '-1.1%', fromScale: '1.04', toScale: '1.10', duration: '22s', delay: '-11s' },
  { fromX: '1.4%', fromY: '-1.0%', toX: '-1.5%', toY: '1.1%', fromScale: '1.11', toScale: '1.04', duration: '19s', delay: '-4s' },
  { fromX: '-1.4%', fromY: '1.2%', toX: '1.7%', toY: '-1.2%', fromScale: '1.04', toScale: '1.12', duration: '16s', delay: '-9s' },
] as const

const motionStyle = computed(() => {
  const preset = motionPresets[props.index % motionPresets.length] ?? motionPresets[0]
  return {
    '--kb-from-x': preset.fromX,
    '--kb-from-y': preset.fromY,
    '--kb-to-x': preset.toX,
    '--kb-to-y': preset.toY,
    '--kb-from-scale': preset.fromScale,
    '--kb-to-scale': preset.toScale,
    '--kb-duration': preset.duration,
    '--kb-delay': preset.delay,
  }
})

let parallaxCurrentX = 0
let parallaxCurrentY = 0
let parallaxTargetX = 0
let parallaxTargetY = 0
let parallaxFrameId: number | null = null

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function stepParallax() {
  parallaxFrameId = null
  const dx = parallaxTargetX - parallaxCurrentX
  const dy = parallaxTargetY - parallaxCurrentY

  if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) {
    parallaxCurrentX = parallaxTargetX
    parallaxCurrentY = parallaxTargetY
  } else {
    parallaxCurrentX += dx * 0.09
    parallaxCurrentY += dy * 0.09
    parallaxFrameId = window.requestAnimationFrame(stepParallax)
  }

  const target = parallaxElement.value
  if (target) {
    target.style.transform = `translate3d(${parallaxCurrentX.toFixed(2)}px, ${parallaxCurrentY.toFixed(2)}px, 0)`
  }
}

function scheduleParallax() {
  if (parallaxFrameId === null) {
    parallaxFrameId = window.requestAnimationFrame(stepParallax)
  }
}

function updateParallaxTarget(clientX: number, clientY: number) {
  if (prefersReducedMotion()) return

  const panel = panelElement.value
  if (!panel) return

  const bounds = panel.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) return

  const normX = Math.max(-1, Math.min(1, ((clientX - bounds.left) / bounds.width - 0.5) * 2))
  const normY = Math.max(-1, Math.min(1, ((clientY - bounds.top) / bounds.height - 0.5) * 2))
  pointerNormX.value = normX
  pointerNormY.value = normY
  const maxX = Math.min(20, bounds.width * 0.026)
  const maxY = Math.min(14, bounds.height * 0.02)

  parallaxTargetX = -normX * maxX
  parallaxTargetY = -normY * maxY
  scheduleParallax()
}

function resetParallaxTarget() {
  pointerNormX.value = 0
  pointerNormY.value = 0
  parallaxTargetX = 0
  parallaxTargetY = 0
  scheduleParallax()
}

function setLightPosition(clientX: number, clientY: number) {
  const panel = panelElement.value
  if (!panel) return

  const bounds = panel.getBoundingClientRect()
  panel.style.setProperty('--light-x', `${clientX - bounds.left}px`)
  panel.style.setProperty('--light-y', `${clientY - bounds.top}px`)
}

function updateLight(event: PointerEvent) {
  lastPointer = { x: event.clientX, y: event.clientY }
  setLightPosition(event.clientX, event.clientY)
  updateParallaxTarget(event.clientX, event.clientY)
}

function handlePointerEnter(event: PointerEvent) {
  if (event.pointerType === 'touch') return

  updateLight(event)
  emit('preview', props.index)
}

function handlePointerMove(event: PointerEvent) {
  if (event.pointerType === 'touch') return

  updateLight(event)
}

function handlePointerLeave(event: PointerEvent) {
  if (event.pointerType === 'touch') return

  lastPointer = null
  resetParallaxTarget()
  emit('preview', null)
}

function handleWheel(event: WheelEvent) {
  if (props.effectTheme !== 'nature') return
  event.preventDefault()
  const factor = event.deltaY > 0 ? 1.08 : 0.92
  zoomLevel.value = Math.max(0.45, Math.min(2.2, zoomLevel.value * factor))
}

function handleFocus(event: FocusEvent) {
  const panel = event.currentTarget

  // A mouse click also focuses the button. Only keyboard focus should open a preview.
  if (panel instanceof HTMLElement && panel.matches(':focus-visible')) {
    emit('focusPreview', props.index)
  }
}

function handleBlur() {
  emit('focusPreview', null)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return

  const panel = event.currentTarget
  if (!(panel instanceof HTMLElement)) return

  const panels = Array.from(
    panel.parentElement?.querySelectorAll<HTMLButtonElement>('.gallery-panel') ?? [],
  )
  const count = panels.length
  if (count === 0) return

  let target: number | null = null

  switch (event.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      target = (props.index + 1) % count
      break
    case 'ArrowLeft':
    case 'ArrowUp':
      target = (props.index - 1 + count) % count
      break
    case 'Home':
      target = 0
      break
    case 'End':
      target = count - 1
      break
  }

  if (target === null) return

  event.preventDefault()
  panels[target]?.focus({ preventScroll: true })
}

onMounted(() => {
  // The panel changes width while expanding. Keep the light and parallax beneath a stationary cursor.
  lightResizeObserver = new ResizeObserver(() => {
    if (lastPointer) {
      setLightPosition(lastPointer.x, lastPointer.y)
      updateParallaxTarget(lastPointer.x, lastPointer.y)
    }
  })

  if (panelElement.value) lightResizeObserver.observe(panelElement.value)
})

onBeforeUnmount(() => {
  lightResizeObserver?.disconnect()
  if (parallaxFrameId !== null) {
    window.cancelAnimationFrame(parallaxFrameId)
    parallaxFrameId = null
  }
})
</script>

<template>
  <button
    ref="panelElement"
    type="button"
    class="gallery-panel"
    :class="{ 'is-open': isOpen, 'is-selected': isSelected }"
    :style="motionStyle"
    :aria-label="accessibleLabel"
    :aria-pressed="isSelected"
    @click="emit('select', index)"
    @pointerenter="handlePointerEnter"
    @pointermove="handlePointerMove"
    @pointerleave="handlePointerLeave"
    @wheel="handleWheel"
    @focus="handleFocus"
    @blur="handleBlur"
    @keydown="handleKeydown"
  >
    <span class="gallery-panel__stage" aria-hidden="true">
      <span ref="parallaxElement" class="gallery-panel__parallax">
        <span
          v-if="effectiveTier === 'low'"
          class="gallery-panel__lite"
          :class="`is-${effectTheme}`"
        />
        <ThemeEffectCanvas
          v-else
          class="gallery-panel__image"
          :theme="effectTheme"
          :active="isOpen"
          :pointer-x="pointerNormX"
          :pointer-y="pointerNormY"
          :zoom="zoomLevel"
          :quality="effectiveTier"
        />
      </span>
    </span>
    <span class="gallery-panel__overlay" aria-hidden="true" />
    <span class="gallery-panel__light" aria-hidden="true" />

    <span class="gallery-panel__content" aria-hidden="true">
      <span class="gallery-panel__eyebrow">{{ eyebrow }}</span>
      <span class="gallery-panel__title">{{ title }}</span>
      <span class="gallery-panel__description">{{ description }}</span>
    </span>
  </button>
</template>

<style scoped>
.gallery-panel {
  --panel-gutter: 3.125rem;
  position: relative;
  isolation: isolate;
  display: block;
  flex: 1 1 0%;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow: hidden;
  appearance: none;
  border: 0;
  border-radius: 0;
  background: #0b0e0d;
  color: #fff;
  font: inherit;
  line-height: normal;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: flex-grow 0.8s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.gallery-panel.is-open {
  flex-grow: 5;
}

.gallery-panel:focus {
  outline: none;
}

.gallery-panel:focus-visible {
  z-index: 2;
  outline: 2px solid rgba(255, 255, 255, 0.88);
  outline-offset: -6px;
}

.gallery-panel__stage {
  position: absolute;
  inset: 0;
  display: block;
  pointer-events: none;
  transform: scale(1.03);
  transition: transform 0.8s cubic-bezier(0.2, 0.8, 0.2, 1);
  will-change: transform;
}

.gallery-panel.is-open .gallery-panel__stage {
  transform: scale(1.09);
}

.gallery-panel__parallax {
  position: absolute;
  inset: 0;
  display: block;
  pointer-events: none;
  will-change: transform;
}

.gallery-panel__image {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
  user-select: none;
  backface-visibility: hidden;
}

/* Low-spec PC mode: zero WebGL / zero Canvas pure-CSS luminous backdrops */
.gallery-panel__lite {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.gallery-panel__lite.is-nature {
  background:
    radial-gradient(circle at 50% 48%, #04050c 0 11%, rgba(89, 219, 238, 0.72) 12.2%, rgba(252, 115, 191, 0.42) 22%, rgba(107, 76, 255, 0.2) 38%, transparent 62%),
    linear-gradient(160deg, #070815 0%, #14102b 52%, #081520 100%);
}

.gallery-panel__lite.is-technology {
  background:
    radial-gradient(circle at 50% 46%, rgba(56, 232, 255, 0.34), rgba(168, 85, 247, 0.22) 38%, transparent 68%),
    linear-gradient(160deg, #06102b 0%, #11265c 52%, #1d1244 100%);
}

.gallery-panel__lite.is-journey {
  background:
    radial-gradient(circle at 52% 62%, rgba(253, 211, 130, 0.46), rgba(244, 114, 182, 0.22) 36%, transparent 66%),
    linear-gradient(175deg, #0e1638 0%, #2b295e 48%, #5e384b 78%, #121d38 100%);
}

.gallery-panel__lite.is-history {
  background:
    radial-gradient(circle at 50% 44%, rgba(251, 191, 36, 0.38), rgba(217, 119, 6, 0.16) 40%, transparent 68%),
    linear-gradient(160deg, #1b1008 0%, #3d2411 52%, #1d120a 100%);
}

.gallery-panel__lite.is-courage {
  background:
    radial-gradient(circle at 50% 48%, rgba(255, 130, 96, 0.38), rgba(236, 72, 153, 0.2) 40%, transparent 68%),
    linear-gradient(160deg, #210a10 0%, #4b1924 52%, #2c150e 100%);
}

@keyframes gallery-ken-burns {
  0% {
    transform: translate3d(var(--kb-from-x, -1.5%), var(--kb-from-y, -0.8%), 0)
      scale(var(--kb-from-scale, 1.04));
  }
  100% {
    transform: translate3d(var(--kb-to-x, 1.5%), var(--kb-to-y, 0.8%), 0)
      scale(var(--kb-to-scale, 1.11));
  }
}

.gallery-panel__overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.75),
    rgba(0, 0, 0, 0.2),
    rgba(0, 0, 0, 0.3)
  );
}

.gallery-panel__light {
  position: absolute;
  z-index: 1;
  left: var(--light-x, 50%);
  top: var(--light-y, 50%);
  width: clamp(11.25rem, 17.5vw, 15.625rem);
  aspect-ratio: 1;
  border-radius: 50%;
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, rgba(255, 255, 255, 0.35), transparent 70%);
  transition: opacity 0.3s ease;
}

@media (hover: hover) and (pointer: fine) {
  .gallery-panel:hover .gallery-panel__light {
    opacity: 1;
  }
}

.gallery-panel__content {
  position: absolute;
  z-index: 2;
  right: var(--panel-gutter);
  bottom: var(--panel-gutter);
  left: var(--panel-gutter);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  max-width: 21.25rem;
  pointer-events: none;
}

.gallery-panel__eyebrow {
  display: inline-block;
  color: rgba(255, 255, 255, 0.92);
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.2;
  letter-spacing: 0.21em;
  text-transform: uppercase;
  white-space: nowrap;
  opacity: 0;
  transform: translateX(-2.5rem);
  transition:
    opacity 0.22s ease,
    transform 0.28s ease;
}

.gallery-panel__title {
  margin: 0.15em 0;
  font-size: 3.75rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.025em;
  opacity: 0;
  transform: translateY(3.75rem);
  transition:
    opacity 0.22s ease,
    transform 0.28s ease;
}

.gallery-panel__description {
  width: 100%;
  max-width: 20rem;
  color: rgba(255, 255, 255, 0.88);
  font-size: 1rem;
  line-height: 1.7;
  opacity: 0;
  transform: translateY(2.5rem);
  transition:
    opacity 0.22s ease,
    transform 0.28s ease;
}

.gallery-panel.is-open .gallery-panel__eyebrow {
  opacity: 1;
  transform: translateX(0);
  transition:
    opacity 0.45s ease 0.2s,
    transform 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) 0.2s;
}

.gallery-panel.is-open .gallery-panel__title {
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity 0.5s ease 0.26s,
    transform 0.65s cubic-bezier(0.2, 0.8, 0.2, 1) 0.26s;
}

.gallery-panel.is-open .gallery-panel__description {
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity 0.55s ease 0.33s,
    transform 0.75s cubic-bezier(0.2, 0.8, 0.2, 1) 0.33s;
}

@media (max-width: 900px) {
  .gallery-panel {
    --panel-gutter: clamp(1.5rem, 4vw, 2rem);
  }

  .gallery-panel__eyebrow {
    font-size: 0.8125rem;
    letter-spacing: 0.18em;
  }

  .gallery-panel__title {
    font-size: 2.25rem;
    letter-spacing: -0.02em;
  }

  .gallery-panel__description {
    max-width: 16.25rem;
    font-size: 0.9375rem;
    line-height: 1.6;
  }
}

@media (max-height: 520px) {
  .gallery-panel {
    --panel-gutter: 1.25rem;
  }

  .gallery-panel__eyebrow {
    font-size: 0.6875rem;
    letter-spacing: 0.18em;
  }

  .gallery-panel__title {
    margin: 0.08em 0;
    font-size: clamp(2rem, 9vh, 2.75rem);
  }

  .gallery-panel__description {
    max-width: 16.25rem;
    font-size: 0.875rem;
    line-height: 1.5;
  }
}

:global(:root[data-device='mobile']) .gallery-panel {
  transition: flex-grow 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}

:global(:root[data-device='mobile']) .gallery-panel__stage {
  transform: scale(1.01);
  transition: transform 0.36s ease;
}

:global(:root[data-device='mobile']) .gallery-panel.is-open .gallery-panel__stage {
  transform: scale(1.04);
}

:global(:root[data-device='mobile']) .gallery-panel__image {
  animation-duration: 24s;
}

:global(:root[data-device='mobile']) .gallery-panel__light {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  .gallery-panel {
    transition-duration: 0.01ms;
  }

  .gallery-panel__stage,
  .gallery-panel__image,
  .gallery-panel__light,
  .gallery-panel__eyebrow,
  .gallery-panel__title,
  .gallery-panel__description {
    transition-duration: 0.01ms !important;
    transition-delay: 0s !important;
  }

  .gallery-panel__image {
    animation: none !important;
    transform: none !important;
  }
}
</style>
