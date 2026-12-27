<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{
  index: number
  number: string
  eyebrow: string
  title: string
  description: string
  image: string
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
let lastPointer: { x: number; y: number } | null = null
let lightResizeObserver: ResizeObserver | undefined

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
  emit('preview', null)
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
  // The panel changes width while expanding. Keep the light beneath a stationary cursor.
  lightResizeObserver = new ResizeObserver(() => {
    if (lastPointer) setLightPosition(lastPointer.x, lastPointer.y)
  })

  if (panelElement.value) lightResizeObserver.observe(panelElement.value)
})

onBeforeUnmount(() => lightResizeObserver?.disconnect())
</script>

<template>
  <button
    ref="panelElement"
    type="button"
    class="gallery-panel"
    :class="{ 'is-open': isOpen, 'is-selected': isSelected }"
    :aria-label="accessibleLabel"
    :aria-pressed="isSelected"
    @click="emit('select', index)"
    @pointerenter="handlePointerEnter"
    @pointermove="handlePointerMove"
    @pointerleave="handlePointerLeave"
    @focus="handleFocus"
    @blur="handleBlur"
    @keydown="handleKeydown"
  >
    <img class="gallery-panel__image" :src="image" alt="" draggable="false" decoding="async" />
    <span class="gallery-panel__overlay" aria-hidden="true" />
    <span class="gallery-panel__light" aria-hidden="true" />
    <span class="gallery-panel__number" aria-hidden="true">{{ number }}</span>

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

.gallery-panel__image {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  pointer-events: none;
  user-select: none;
  transform: scale(1.001);
  transition: transform 0.7s ease;
}

.gallery-panel.is-open .gallery-panel__image {
  transform: scale(1.1);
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

.gallery-panel__number {
  position: absolute;
  z-index: 2;
  top: clamp(1.125rem, 2.08vw, 1.875rem);
  right: clamp(1.125rem, 2.08vw, 1.875rem);
  color: rgba(255, 255, 255, 0.2);
  font-size: clamp(2.625rem, 4.86vw, 4.375rem);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 0.9;
  letter-spacing: -0.04em;
  pointer-events: none;
  transition: color 0.35s ease;
}

.gallery-panel.is-open .gallery-panel__number {
  color: rgba(255, 255, 255, 0.24);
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

  .gallery-panel__number {
    top: 1.125rem;
    right: 1.25rem;
    font-size: clamp(2.25rem, 7vw, 2.75rem);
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

  .gallery-panel__number {
    top: 1rem;
    right: 1.125rem;
    font-size: 2.25rem;
  }
}

:global(:root[data-device='mobile']) .gallery-panel {
  transition: flex-grow 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}

:global(:root[data-device='mobile']) .gallery-panel__image {
  transition: transform 0.36s ease;
}

:global(:root[data-device='mobile']) .gallery-panel.is-open .gallery-panel__image {
  transform: scale(1.03);
}

:global(:root[data-device='mobile']) .gallery-panel__light {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  .gallery-panel {
    transition-duration: 0.01ms;
  }

  .gallery-panel__image,
  .gallery-panel__light,
  .gallery-panel__number,
  .gallery-panel__eyebrow,
  .gallery-panel__title,
  .gallery-panel__description {
    transition-duration: 0.01ms !important;
    transition-delay: 0s !important;
  }
}
</style>
