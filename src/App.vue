<script setup lang="ts">
import { Volume2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import GalleryPanel from '@/components/GalleryPanel.vue'
import { useGalleryMusic } from '@/composables/useGalleryMusic'
import { galleryItems } from '@/data/gallery'
import MonitorHome from '@/views/MonitorHome.vue'
import NavigationHome from '@/views/NavigationHome.vue'

const selectedIndex = ref(0)
const hoveredIndex = ref<number | null>(null)
const focusedIndex = ref<number | null>(null)
const announcement = ref('')
const panelNumerals = ['Geography', 'Mechanical', 'Guide', 'Travel', 'Sports'] as const

const displayedIndex = computed(
  () => focusedIndex.value ?? hoveredIndex.value ?? selectedIndex.value,
)

const displayedItem = computed(() => galleryItems[displayedIndex.value] ?? galleryItems[0]!)
const {
  soundEnabled,
  soundAvailable,
  isPlaying,
  volumePercent,
  setVolumePercent,
  toggleSound,
} = useGalleryMusic(
  galleryItems.map((item) => item.music),
  hoveredIndex,
)

type AppView = 'gallery' | 'guide' | 'monitor'

function viewFromHash(): AppView {
  const path = window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '')
  if (path === 'guide') return 'guide'
  if (path === 'monitor') return 'monitor'
  return 'gallery'
}

const currentView = ref<AppView>(viewFromHash())
const guidePortalElement = ref<HTMLElement | null>(null)
const guidePortalVisible = ref(false)
const guideLaunching = ref(false)
const guideIndex = galleryItems.findIndex((item) => item.destination)
const guideItem = galleryItems[guideIndex]
let guideTransitionOpen = false
let guideTransitionRun = 0
let guideAnimations: Animation[] = []

watch(currentView, (view) => {
  if (view !== 'gallery' && soundEnabled.value) toggleSound()
})

function selectPanel(index: number) {
  selectedIndex.value = index

  const item = galleryItems[index]
  if (!item) return

  if (item.destination) {
    openGuide()
    return
  }

  announcement.value = `${item.title} selected.`
}

function previewPanel(index: number | null) {
  hoveredIndex.value = index
}

function previewFocusedPanel(index: number | null) {
  focusedIndex.value = index
}

function panelNumber(index: number) {
  return panelNumerals[index] ?? String(index + 1).padStart(2, '0')
}

function handleSoundToggle() {
  const wasEnabled = soundEnabled.value
  toggleSound()

  if (wasEnabled) {
    announcement.value = 'Sound off.'
  } else {
    announcement.value = 'Sound on. Hover a panel to play its soundtrack once.'
  }
}

function handleVolumeInput(event: Event) {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return

  const wasEnabled = soundEnabled.value
  setVolumePercent(Number(input.value))

  if (!wasEnabled && soundEnabled.value) {
    announcement.value = `Sound on. Volume ${volumePercent.value} percent.`
  } else if (wasEnabled && !soundEnabled.value) {
    announcement.value = 'Sound off.'
  }
}

function syncViewFromHash() {
  currentView.value = viewFromHash()
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}

async function waitForNavigationAssets() {
  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>('.nav-categories .category-card__image'),
  )
  if (images.length === 0) return

  const decoded = Promise.all(
    images.map((image) =>
      image.decode().catch(() => {
        // A missing decorative image should not block the page transition.
      }),
    ),
  )
  await Promise.race([
    decoded,
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1200)
    }),
  ])
}

function commitGuideView() {
  window.location.hash = '#/guide'
  currentView.value = 'guide'
}

async function openGuide() {
  if (!guideItem || currentView.value !== 'gallery' || guideTransitionOpen) return

  if (soundEnabled.value) toggleSound()

  const sourcePanel = document.querySelectorAll<HTMLElement>('.gallery-panel')[guideIndex]
  const sourceImage = sourcePanel?.querySelector<HTMLImageElement>('.gallery-panel__image')
  const rect = sourcePanel?.getBoundingClientRect()
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (
    !rect ||
    !sourceImage ||
    !sourceImage.naturalWidth ||
    !sourceImage.naturalHeight ||
    reduceMotion
  ) {
    commitGuideView()
    return
  }

  const run = ++guideTransitionRun
  guideTransitionOpen = true
  guidePortalVisible.value = true
  await nextTick()

  const portal = guidePortalElement.value
  const portalImage = portal?.querySelector<HTMLElement>('.guide-portal__image')
  const portalVeil = portal?.querySelector<HTMLElement>('.guide-portal__veil')
  const portalOverlay = portal?.querySelector<HTMLElement>('.guide-portal__overlay')
  if (
    !portal ||
    !portalImage ||
    !portalVeil ||
    !portalOverlay ||
    typeof portal.animate !== 'function'
  ) {
    guidePortalVisible.value = false
    guideTransitionOpen = false
    commitGuideView()
    return
  }

  const fullRect = portal.getBoundingClientRect()
  if (!fullRect.width || !fullRect.height) {
    guidePortalVisible.value = false
    guideTransitionOpen = false
    commitGuideView()
    return
  }

  // Match the guide image's cover crop inside the clicked panel, then grow
  // from that exact geometry using a clip-path + transform compositor layer.
  const imageRect = sourceImage.getBoundingClientRect()
  const imageScale = rect.width > 0 ? imageRect.width / rect.width : 1
  const naturalWidth = sourceImage.naturalWidth
  const naturalHeight = sourceImage.naturalHeight
  const sourceCoverScale = Math.max(rect.width / naturalWidth, rect.height / naturalHeight)
  const viewportCoverScale = Math.max(fullRect.width / naturalWidth, fullRect.height / naturalHeight)
  const startScale = (sourceCoverScale * imageScale) / viewportCoverScale
  const offsetX = rect.left + rect.width / 2 - (fullRect.left + fullRect.width / 2)
  const offsetY = rect.top + rect.height / 2 - (fullRect.top + fullRect.height / 2)
  const startTransform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${startScale})`
  const endTransform = 'translate3d(0px, 0px, 0px) scale(1.02)'
  const startClip = `inset(${rect.top - fullRect.top}px ${fullRect.right - rect.right}px ${fullRect.bottom - rect.bottom}px ${rect.left - fullRect.left}px)`
  const endClip = 'inset(0px 0px 0px 0px)'

  guideLaunching.value = true
  portal.style.clipPath = startClip
  portal.style.opacity = '0'
  portalImage.style.transform = startTransform

  const expansion = portal.animate(
    [
      { clipPath: startClip, opacity: 0 },
      { opacity: 1, offset: 0.18 },
      { clipPath: endClip, opacity: 1 },
    ],
    {
      duration: 520,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'both',
    },
  )
  guideAnimations.push(expansion)

  const imageZoom = portalImage.animate(
    [{ transform: startTransform }, { transform: endTransform }],
    {
      duration: 520,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      fill: 'both',
    },
  )
  guideAnimations.push(imageZoom)

  try {
    await Promise.all([expansion.finished, imageZoom.finished])
  } catch {
    // A cancelled animation means we are leaving this view; nothing else to do.
  }

  if (run !== guideTransitionRun) return

  portal.style.clipPath = endClip
  portal.style.opacity = '1'
  portalImage.style.transform = endTransform
  expansion.cancel()
  imageZoom.cancel()
  guideAnimations = guideAnimations.filter(
    (animation) => animation !== expansion && animation !== imageZoom,
  )

  // Fade a solid veil over the enlarged image first. It is much cheaper to
  // composite than fading the textured image while the blurred navigation page
  // is underneath. The veil is the exact page background colour, so the next
  // step is a seamless dark-to-page reveal.
  const dipToDark = portalVeil.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 180,
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
    fill: 'both',
  })
  guideAnimations.push(dipToDark)

  try {
    await dipToDark.finished
  } catch {
    // A cancelled animation means we are leaving this view; nothing else to do.
  }

  if (run !== guideTransitionRun) return

  portalImage.style.visibility = 'hidden'
  portalOverlay.style.visibility = 'hidden'
  portal.style.clipPath = 'none'
  portal.style.background = 'transparent'
  portal.style.willChange = 'auto'
  portalVeil.style.opacity = '1'
  dipToDark.cancel()
  guideAnimations = guideAnimations.filter((animation) => animation !== dipToDark)

  commitGuideView()
  await nextTick()
  await waitForNavigationAssets()
  await waitForPaint()
  await waitForPaint()

  if (run !== guideTransitionRun || !guidePortalVisible.value) return

  const fadeOut = portalVeil.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 320,
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
    fill: 'both',
  })
  guideAnimations.push(fadeOut)

  try {
    await fadeOut.finished
  } catch {
    // The animation was cancelled during cleanup.
  }

  if (run !== guideTransitionRun) return

  guidePortalVisible.value = false
  guideLaunching.value = false
  guideTransitionOpen = false
  const finishedAnimations = guideAnimations
  guideAnimations = []
  await nextTick()
  finishedAnimations.forEach((animation) => animation.cancel())
}

function closeGuide() {
  window.location.hash = '#/'
  currentView.value = 'gallery'
}

function returnToGuide() {
  window.location.hash = '#/guide'
  currentView.value = 'guide'
}

onMounted(() => window.addEventListener('hashchange', syncViewFromHash))
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', syncViewFromHash)
  guideTransitionRun += 1
  guideAnimations.forEach((animation) => animation.cancel())
  guideAnimations = []
})
</script>

<template>
  <NavigationHome v-if="currentView === 'guide'" @back="closeGuide" />
  <MonitorHome
    v-else-if="currentView === 'monitor'"
    @back="returnToGuide"
    @gallery="closeGuide"
  />

  <div
    v-else
    class="gallery-app"
    :class="{ 'is-launching': guideLaunching }"
    :inert="guideLaunching ? true : undefined"
  >
    <h1 class="sr-only">Five moods — an interactive photo gallery</h1>
    <p id="gallery-hint" class="sr-only">
      Use the arrow keys to explore the panels and press Enter or Space to select one. The
      Guide panel opens the personal navigation. Turn on sound, then hover a panel to play
      its soundtrack once. Use the volume slider beside the sound button to adjust the volume.
    </p>

    <div class="gallery-backdrop" aria-hidden="true">
      <Transition name="backdrop">
        <div
          :key="displayedIndex"
          class="gallery-backdrop__image"
          :style="{ backgroundImage: `url(${displayedItem.image})` }"
        />
      </Transition>
      <div class="gallery-backdrop__veil" />
    </div>

    <main
      class="gallery"
      aria-label="Five moods gallery"
      aria-describedby="gallery-hint"
    >
      <GalleryPanel
        v-for="(item, index) in galleryItems"
        :key="item.id"
        :index="index"
        :number="panelNumber(index)"
        :eyebrow="item.eyebrow"
        :title="item.title"
        :description="item.description"
        :image="item.image"
        :is-open="displayedIndex === index"
        :is-selected="selectedIndex === index"
        @select="selectPanel"
        @preview="previewPanel"
        @focus-preview="previewFocusedPanel"
      />
    </main>

    <div
      class="sound-controls"
      :class="{ 'is-on': soundEnabled, 'is-playing': isPlaying }"
    >
      <button
        type="button"
        class="sound-toggle"
        :aria-pressed="soundEnabled"
        :aria-label="
          soundAvailable
            ? soundEnabled
              ? 'Turn gallery music off'
              : 'Turn gallery music on'
            : 'Gallery music unavailable'
        "
        :title="
          soundAvailable
            ? soundEnabled
              ? 'Sound on — hover a panel to play its music once'
              : 'Turn sound on, then hover a panel to play its music once'
            : 'Audio is not supported in this browser'
        "
        :disabled="!soundAvailable"
        @click="handleSoundToggle"
      >
        <span class="sound-toggle__bars" aria-hidden="true">
          <span v-for="bar in 4" :key="bar" />
        </span>
        <span class="sound-toggle__label">
          {{ soundAvailable ? (soundEnabled ? 'Sound on' : 'Sound off') : 'No audio' }}
        </span>
      </button>

      <span class="sound-controls__divider" aria-hidden="true" />

      <div class="sound-volume" :class="{ 'is-muted': volumePercent === 0 }">
        <Volume2 :size="16" :stroke-width="1.8" aria-hidden="true" />
        <input
          id="gallery-volume"
          class="sound-volume__slider"
          type="range"
          min="0"
          max="100"
          step="1"
          :value="volumePercent"
          :style="{ '--volume-progress': `${volumePercent}%` }"
          aria-label="Gallery music volume"
          :aria-valuetext="`${volumePercent} percent`"
          :disabled="!soundAvailable"
          @input="handleVolumeInput"
        />
        <output class="sound-volume__value" for="gallery-volume" aria-hidden="true">
          {{ volumePercent }}%
        </output>
      </div>
    </div>

    <p class="sr-only" aria-live="polite">{{ announcement }}</p>
  </div>

  <div
    v-if="guidePortalVisible && guideItem"
    ref="guidePortalElement"
    class="guide-portal"
    aria-hidden="true"
  >
    <img class="guide-portal__image" :src="guideItem.image" alt="" draggable="false" />
    <span class="guide-portal__overlay" />
    <span class="guide-portal__veil" />
  </div>
</template>

<style scoped>
.gallery-app {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  background: #080a09;
}

.gallery-backdrop {
  position: absolute;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  background: #080a09;
}

.gallery-backdrop__image {
  position: absolute;
  inset: 0;
  background-position: center;
  background-size: cover;
  filter: blur(25px);
  transform: scale(1.15);
  will-change: opacity;
}

.gallery-backdrop__veil {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  pointer-events: none;
}

.backdrop-enter-active {
  transition: opacity 0.9s ease;
}

.backdrop-enter-from {
  opacity: 0;
}

.backdrop-leave-active {
  transition: opacity 0.9s ease;
}

.backdrop-leave-to {
  opacity: 1;
}

.gallery {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.gallery-app.is-launching {
  pointer-events: none;
}

.gallery-app.is-launching .gallery {
  opacity: 0.28;
  transform: scale(1.035);
  will-change: transform, opacity;
  transition:
    opacity 0.34s ease,
    transform 0.58s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.gallery-app.is-launching .sound-controls {
  opacity: 0;
  pointer-events: none;
  transform: translateY(-6px);
  transition:
    opacity 0.2s ease,
    transform 0.25s ease;
}

.guide-portal {
  position: fixed;
  z-index: 100;
  inset: 0;
  overflow: hidden;
  background: #080b0b;
  pointer-events: none;
  will-change: clip-path, opacity;
}

.guide-portal__image {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  pointer-events: none;
  user-select: none;
  backface-visibility: hidden;
  will-change: transform;
}

.guide-portal__overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.75),
    rgba(0, 0, 0, 0.2) 50%,
    rgba(0, 0, 0, 0.3)
  );
  pointer-events: none;
}

.guide-portal__veil {
  position: absolute;
  z-index: 1;
  inset: 0;
  background: #080b0b;
  opacity: 0;
  pointer-events: none;
  will-change: opacity;
}

.sound-controls {
  position: absolute;
  z-index: 4;
  top: clamp(1.1rem, 2.08vw, 1.8rem);
  left: clamp(1.1rem, 2.08vw, 1.8rem);
  display: flex;
  align-items: center;
  gap: 0.2rem;
  max-width: calc(100% - 2.2rem);
  min-height: 2.65rem;
  padding: 0.22rem 0.35rem 0.22rem 0.22rem;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  background: rgba(8, 10, 9, 0.48);
  color: rgba(255, 255, 255, 0.72);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition:
    background-color 0.25s ease,
    border-color 0.25s ease,
    color 0.25s ease;
}

.sound-controls:hover {
  border-color: rgba(255, 255, 255, 0.42);
  background: rgba(8, 10, 9, 0.68);
}

.sound-controls.is-on {
  border-color: rgba(255, 255, 255, 0.38);
  background: rgba(16, 24, 20, 0.68);
  color: #fff;
}

.sound-toggle {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  min-height: 2rem;
  padding: 0.46rem 0.62rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.sound-toggle:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.09);
  color: #fff;
}

.sound-toggle:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.9);
  outline-offset: 1px;
}

.sound-toggle:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.sound-toggle__bars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 1rem;
  height: 0.95rem;
}

.sound-toggle__bars span {
  display: block;
  width: 2px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.75;
  transform: scaleY(0.3);
  transform-origin: center;
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.sound-toggle__bars span:nth-child(1) {
  height: 55%;
}

.sound-toggle__bars span:nth-child(2) {
  height: 80%;
}

.sound-toggle__bars span:nth-child(3) {
  height: 100%;
}

.sound-toggle__bars span:nth-child(4) {
  height: 65%;
}

.sound-controls.is-on:not(.is-playing) .sound-toggle__bars span {
  opacity: 0.9;
  transform: scaleY(0.68);
}

.sound-controls.is-playing .sound-toggle__bars span {
  opacity: 1;
  animation: sound-level 0.72s ease-in-out infinite alternate;
}

.sound-controls.is-playing .sound-toggle__bars span:nth-child(1) {
  animation-delay: -0.24s;
}

.sound-controls.is-playing .sound-toggle__bars span:nth-child(2) {
  animation-delay: -0.08s;
}

.sound-controls.is-playing .sound-toggle__bars span:nth-child(3) {
  animation-delay: -0.32s;
}

.sound-controls.is-playing .sound-toggle__bars span:nth-child(4) {
  animation-delay: -0.16s;
}

.sound-toggle__label {
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  white-space: nowrap;
}

.sound-controls__divider {
  flex: none;
  width: 1px;
  height: 1.1rem;
  background: rgba(255, 255, 255, 0.18);
}

.sound-volume {
  display: flex;
  align-items: center;
  gap: 0.42rem;
  min-width: 0;
  padding-right: 0.4rem;
  color: rgba(255, 255, 255, 0.68);
  cursor: default;
  transition: color 0.2s ease;
}

.sound-volume:hover,
.sound-controls.is-on .sound-volume {
  color: rgba(255, 255, 255, 0.9);
}

.sound-volume > svg {
  flex: none;
  opacity: 0.75;
}

.sound-volume__slider {
  --volume-progress: 58%;
  flex: 0 1 auto;
  width: clamp(4.25rem, 9vw, 6.5rem);
  min-width: 3rem;
  height: 2rem;
  margin: 0;
  padding: 0;
  appearance: none;
  -webkit-appearance: none;
  border: 0;
  background: transparent;
  color: #fff;
  cursor: pointer;
}

.sound-volume__slider:focus {
  outline: none;
}

.sound-volume__slider::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    rgba(255, 255, 255, 0.88) 0 var(--volume-progress),
    rgba(255, 255, 255, 0.2) var(--volume-progress) 100%
  );
}

.sound-volume__slider::-webkit-slider-thumb {
  width: 0.85rem;
  height: 0.85rem;
  margin-top: -0.33125rem;
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  border: 2px solid rgba(10, 14, 12, 0.9);
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  transition: transform 0.18s ease;
}

.sound-volume__slider:hover::-webkit-slider-thumb {
  transform: scale(1.12);
}

.sound-volume__slider:focus-visible::-webkit-slider-thumb {
  outline: 2px solid rgba(255, 255, 255, 0.95);
  outline-offset: 2px;
}

.sound-volume__slider::-moz-range-track {
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
}

.sound-volume__slider::-moz-range-progress {
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.88);
}

.sound-volume__slider::-moz-range-thumb {
  box-sizing: border-box;
  width: 0.85rem;
  height: 0.85rem;
  border: 2px solid rgba(10, 14, 12, 0.9);
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}

.sound-volume__slider:focus-visible::-moz-range-thumb {
  outline: 2px solid rgba(255, 255, 255, 0.95);
  outline-offset: 2px;
}

.sound-volume__slider:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.sound-volume__value {
  flex: none;
  min-width: 2.8ch;
  color: inherit;
  font-size: 0.66rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: 0.04em;
  text-align: right;
  opacity: 0.82;
}

@keyframes sound-level {
  from {
    transform: scaleY(0.28);
  }

  to {
    transform: scaleY(1);
  }
}

@media (max-width: 820px) and (orientation: portrait) {
  .gallery {
    flex-direction: column;
  }
}

@media (prefers-reduced-motion: reduce) {
  .backdrop-enter-active {
    transition-duration: 0.01ms;
  }

  .sound-controls.is-playing .sound-toggle__bars span {
    animation: none;
    transform: scaleY(0.8);
  }
}
</style>
