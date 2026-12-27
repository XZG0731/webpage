<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import GalleryPanel from '@/components/GalleryPanel.vue'
import { useDevice } from '@/composables/useDevice'
import { galleryItems, type GalleryItem } from '@/data/gallery'

const QqMusicPlayer = defineAsyncComponent(() => import('@/components/QqMusicPlayer.vue'))
const HistoryHome = defineAsyncComponent(() => import('@/views/HistoryHome.vue'))
const MonitorHome = defineAsyncComponent(() => import('@/views/MonitorHome.vue'))
const NavigationHome = defineAsyncComponent(() => import('@/views/NavigationHome.vue'))

const { isMobile } = useDevice()

const selectedIndex = ref(0)
const hoveredIndex = ref<number | null>(null)
const focusedIndex = ref<number | null>(null)
const announcement = ref('')
const panelNumerals = ['Geography', 'Technology', 'Guide', 'History', 'Sports'] as const

const displayedIndex = computed(
  () => focusedIndex.value ?? hoveredIndex.value ?? selectedIndex.value,
)

const displayedItem = computed(() => galleryItems[displayedIndex.value] ?? galleryItems[0]!)

type AppView = 'gallery' | 'guide' | 'monitor' | 'history'

function parseHash(): { view: AppView; historyEraId: string | null } {
  const path = window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '')
  if (path === 'guide') return { view: 'guide', historyEraId: null }
  if (path === 'monitor') return { view: 'monitor', historyEraId: null }
  if (path === 'history') return { view: 'history', historyEraId: null }
  if (path.startsWith('history/')) {
    const eraId = decodeURIComponent(path.slice('history/'.length))
    return { view: 'history', historyEraId: eraId || null }
  }
  return { view: 'gallery', historyEraId: null }
}

const initialRoute = parseHash()
const currentView = ref<AppView>(initialRoute.view)
const historyEraId = ref<string | null>(initialRoute.historyEraId)
const guidePortalElement = ref<HTMLElement | null>(null)
const guidePortalVisible = ref(false)
const guideLaunching = ref(false)
const portalItem = ref<GalleryItem | null>(null)
let guideTransitionOpen = false
let guideTransitionRun = 0
let guideAnimations: Animation[] = []

function selectPanel(index: number) {
  selectedIndex.value = index

  const item = galleryItems[index]
  if (!item) return

  if (item.destination === '#/guide') {
    openDestination(index, 'guide', '#/guide')
    return
  }

  if (item.destination === '#/history') {
    openDestination(index, 'history', '#/history')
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

function syncViewFromHash() {
  const route = parseHash()
  currentView.value = route.view
  historyEraId.value = route.historyEraId
}

function handleHistoryEraChange(eraId: string | null) {
  historyEraId.value = eraId
  const nextHash = eraId ? `#/history/${encodeURIComponent(eraId)}` : '#/history'
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash
  }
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

function commitDestinationView(targetView: AppView, targetHash: string) {
  window.location.hash = targetHash
  currentView.value = targetView
  if (targetView !== 'history') {
    historyEraId.value = null
  }
}

async function openDestination(panelIndex: number, targetView: AppView, targetHash: string) {
  const item = galleryItems[panelIndex]
  if (!item || currentView.value !== 'gallery' || guideTransitionOpen) return

  const sourcePanel = document.querySelectorAll<HTMLElement>('.gallery-panel')[panelIndex]
  const sourceImage = sourcePanel?.querySelector<HTMLImageElement>('.gallery-panel__image')
  const rect = sourcePanel?.getBoundingClientRect()
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (
    isMobile.value ||
    !rect ||
    !sourceImage ||
    !sourceImage.naturalWidth ||
    !sourceImage.naturalHeight ||
    reduceMotion
  ) {
    commitDestinationView(targetView, targetHash)
    return
  }

  const run = ++guideTransitionRun
  guideTransitionOpen = true
  portalItem.value = item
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
    portalItem.value = null
    guideTransitionOpen = false
    commitDestinationView(targetView, targetHash)
    return
  }

  const fullRect = portal.getBoundingClientRect()
  if (!fullRect.width || !fullRect.height) {
    guidePortalVisible.value = false
    portalItem.value = null
    guideTransitionOpen = false
    commitDestinationView(targetView, targetHash)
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
  const offsetX = imageRect.left + imageRect.width / 2 - (fullRect.left + fullRect.width / 2)
  const offsetY = imageRect.top + imageRect.height / 2 - (fullRect.top + fullRect.height / 2)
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

  commitDestinationView(targetView, targetHash)
  await nextTick()
  if (targetView === 'guide') {
    await waitForNavigationAssets()
  }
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
  portalItem.value = null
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
  <HistoryHome
    v-else-if="currentView === 'history'"
    :initial-era-id="historyEraId"
    @back="closeGuide"
    @era-change="handleHistoryEraChange"
  />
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
      Guide panel opens the personal navigation.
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

    <p class="sr-only" aria-live="polite">{{ announcement }}</p>
  </div>

  <div
    v-if="guidePortalVisible && portalItem"
    ref="guidePortalElement"
    class="guide-portal"
    aria-hidden="true"
  >
    <img class="guide-portal__image" :src="portalItem.image" alt="" draggable="false" />
    <span class="guide-portal__overlay" />
    <span class="guide-portal__veil" />
  </div>

  <QqMusicPlayer v-if="!guidePortalVisible" />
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

@media (max-width: 820px) and (orientation: portrait) {
  .gallery {
    flex-direction: column;
  }
}

:global(:root[data-device='mobile']) .gallery-backdrop__image {
  filter: none;
  transform: none;
  opacity: 0.32;
}

:global(:root[data-device='mobile']) .backdrop-enter-active,
:global(:root[data-device='mobile']) .backdrop-leave-active {
  transition-duration: 0.3s;
}

@media (prefers-reduced-motion: reduce) {
  .backdrop-enter-active {
    transition-duration: 0.01ms;
  }
}
</style>
