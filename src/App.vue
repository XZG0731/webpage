<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { useDevice } from '@/composables/useDevice'
import { useQqMusic } from '@/composables/useQqMusic'
import { useQualityTier } from '@/composables/useQualityTier'
import { galleryItems, type GalleryItem } from '@/data/gallery'
import { applyTabMeta } from '@/utils/tabMeta'

const loadHistoryHome = () => import('@/views/HistoryHome.vue')
const loadNavigationHome = () => import('@/views/NavigationHome.vue')
const loadNewsHome = () => import('@/views/NewsHome.vue')
const loadSolarSystemHome = () => import('@/views/SolarSystemHome.vue')
const loadTechHome = () => import('@/views/TechHome.vue')

// Desktop WebGL/Canvas gallery components are lazy-loaded so mobile never downloads or compiles WebGL shaders!
const GalleryPanel = defineAsyncComponent(() => import('@/components/GalleryPanel.vue'))
const ThemeEffectCanvas = defineAsyncComponent(() => import('@/components/ThemeEffectCanvas.vue'))
const MobileGalleryHome = defineAsyncComponent(() => import('@/views/MobileGalleryHome.vue'))
const QqMusicPlayer = defineAsyncComponent(() => import('@/components/QqMusicPlayer.vue'))
const HistoryHome = defineAsyncComponent(loadHistoryHome)
const MonitorHome = defineAsyncComponent(() => import('@/views/MonitorHome.vue'))
const NavigationHome = defineAsyncComponent(loadNavigationHome)
const NewsHome = defineAsyncComponent(loadNewsHome)
const SolarSystemHome = defineAsyncComponent(loadSolarSystemHome)
const ServicesHome = defineAsyncComponent(() => import('@/views/ServicesHome.vue'))
const AgentHome = defineAsyncComponent(() => import('@/views/AgentHome.vue'))
const GachaHome = defineAsyncComponent(() => import('@/views/GachaHome.vue'))
const SudokuHome = defineAsyncComponent(() => import('@/views/SudokuHome.vue'))
const NeonBreakerHome = defineAsyncComponent(() => import('@/views/NeonBreakerHome.vue'))
const TechHome = defineAsyncComponent(loadTechHome)

const preloadedDestinations = new Set<string>()
function preloadDestination(destination?: string) {
  if (!destination || preloadedDestinations.has(destination)) return
  if (destination === '#/guide') {
    preloadedDestinations.add(destination)
    void loadNavigationHome()
  } else if (destination === '#/solar') {
    preloadedDestinations.add(destination)
    void loadSolarSystemHome()
  } else if (destination === '#/history') {
    preloadedDestinations.add(destination)
    void loadHistoryHome()
  } else if (destination === '#/tech') {
    preloadedDestinations.add(destination)
    void loadTechHome()
  } else if (destination === '#/news') {
    preloadedDestinations.add(destination)
    void loadNewsHome()
  }
}

const { isMobile } = useDevice()
const { mode: qualityMode, effectiveTier, setMode: setQualityMode } = useQualityTier()
const qqMusic = useQqMusic()

const qualityMenuOpen = ref(false)
const qualityDropdownRef = ref<HTMLElement | null>(null)

const tierLabelMap = {
  high: '高',
  medium: '中',
  low: '低',
} as const

const qualityOptions = computed(() => [
  {
    id: 'auto' as const,
    label: '自动',
    desc: `智能适配（当前：${tierLabelMap[effectiveTier.value]}）`,
    dot: effectiveTier.value,
  },
  {
    id: 'high' as const,
    label: '高画质',
    desc: '完整光追与全效渲染',
    dot: 'high',
  },
  {
    id: 'medium' as const,
    label: '中画质',
    desc: '折叠休眠，均衡流畅',
    dot: 'medium',
  },
  {
    id: 'low' as const,
    label: '低画质',
    desc: '极简轻享，零 GPU 负担',
    dot: 'low',
  },
])

const qualityButtonLabel = computed(() =>
  qualityMode.value === 'auto'
    ? `画质 · 自动(${tierLabelMap[effectiveTier.value]})`
    : `画质 · ${tierLabelMap[effectiveTier.value]}`,
)

function selectQualityOption(mode: 'auto' | 'high' | 'medium' | 'low') {
  setQualityMode(mode)
  qualityMenuOpen.value = false
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!qualityMenuOpen.value) return
  const root = qualityDropdownRef.value
  if (root && event.target instanceof Node && !root.contains(event.target)) {
    qualityMenuOpen.value = false
  }
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && qualityMenuOpen.value) {
    qualityMenuOpen.value = false
  }
}

const selectedIndex = ref(0)
const hoveredIndex = ref<number | null>(null)
const focusedIndex = ref<number | null>(null)
const announcement = ref('')

const displayedIndex = computed(
  () => focusedIndex.value ?? hoveredIndex.value ?? selectedIndex.value,
)

const displayedItem = computed(() => galleryItems[displayedIndex.value] ?? galleryItems[0]!)

type AppView =
  | 'gallery'
  | 'guide'
  | 'monitor'
  | 'history'
  | 'services'
  | 'agent'
  | 'gacha'
  | 'sudoku'
  | 'breaker'
  | 'tech'
  | 'news'
  | 'solar'

function parseHash(): {
  view: AppView
  historyEraId: string | null
  solarPlanetId: string | null
} {
  const path = window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '')
  if (path === 'guide') return { view: 'guide', historyEraId: null, solarPlanetId: null }
  if (path === 'tech') return { view: 'tech', historyEraId: null, solarPlanetId: null }
  if (path === 'news') return { view: 'news', historyEraId: null, solarPlanetId: null }
  if (path === 'solar') return { view: 'solar', historyEraId: null, solarPlanetId: null }
  if (path.startsWith('solar/')) {
    const planetId = decodeURIComponent(path.slice('solar/'.length))
    return { view: 'solar', historyEraId: null, solarPlanetId: planetId || null }
  }
  if (path === 'monitor') return { view: 'monitor', historyEraId: null, solarPlanetId: null }
  if (path === 'services') return { view: 'services', historyEraId: null, solarPlanetId: null }
  if (path === 'agent') return { view: 'agent', historyEraId: null, solarPlanetId: null }
  if (path === 'gacha') return { view: 'gacha', historyEraId: null, solarPlanetId: null }
  if (path === 'sudoku') return { view: 'sudoku', historyEraId: null, solarPlanetId: null }
  if (path === 'breaker') return { view: 'breaker', historyEraId: null, solarPlanetId: null }
  if (path === 'history') return { view: 'history', historyEraId: null, solarPlanetId: null }
  if (path.startsWith('history/')) {
    const eraId = decodeURIComponent(path.slice('history/'.length))
    return { view: 'history', historyEraId: eraId || null, solarPlanetId: null }
  }
  return { view: 'gallery', historyEraId: null, solarPlanetId: null }
}

const initialRoute = parseHash()
const currentView = ref<AppView>(initialRoute.view)
const historyEraId = ref<string | null>(initialRoute.historyEraId)
const solarPlanetId = ref<string | null>(initialRoute.solarPlanetId)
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

  if (item.destination === '#/solar') {
    openDestination(index, 'solar', '#/solar')
    return
  }

  if (item.destination === '#/guide') {
    openDestination(index, 'guide', '#/guide')
    return
  }

  if (item.destination === '#/history') {
    openDestination(index, 'history', '#/history')
    return
  }

  if (item.destination === '#/tech') {
    openDestination(index, 'tech', '#/tech')
    return
  }

  if (item.destination === '#/news') {
    openDestination(index, 'news', '#/news')
    return
  }

  announcement.value = `${item.title} selected.`
}

function previewPanel(index: number | null) {
  hoveredIndex.value = index
  if (index !== null) {
    preloadDestination(galleryItems[index]?.destination)
  }
}

function previewFocusedPanel(index: number | null) {
  focusedIndex.value = index
  if (index !== null) {
    preloadDestination(galleryItems[index]?.destination)
  }
}

function syncViewFromHash() {
  const route = parseHash()
  currentView.value = route.view
  historyEraId.value = route.historyEraId
  solarPlanetId.value = route.solarPlanetId
}

function handleHistoryEraChange(eraId: string | null) {
  historyEraId.value = eraId
  const nextHash = eraId ? `#/history/${encodeURIComponent(eraId)}` : '#/history'
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash
  }
}

function handleSolarPlanetChange(planetId: string | null) {
  solarPlanetId.value = planetId
  const nextHash = planetId ? `#/solar/${encodeURIComponent(planetId)}` : '#/solar'
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash
  }
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}

function commitDestinationView(targetView: AppView, targetHash: string) {
  window.location.hash = targetHash
  currentView.value = targetView
  if (targetView !== 'history') {
    historyEraId.value = null
  }
  if (targetView !== 'solar') {
    solarPlanetId.value = null
  }
}

async function openDestination(panelIndex: number, targetView: AppView, targetHash: string) {
  const item = galleryItems[panelIndex]
  if (!item || currentView.value !== 'gallery' || guideTransitionOpen) return

  const sourcePanel = document.querySelectorAll<HTMLElement>('.gallery-panel')[panelIndex]
  const rect = sourcePanel?.getBoundingClientRect()
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (isMobile.value || effectiveTier.value === 'low' || !rect || reduceMotion) {
    commitDestinationView(targetView, targetHash)
    return
  }

  // ThemeEffectCanvas is an async component; on the very first portal render it is still a
  // placeholder, so .guide-portal__image would be missing and the whole transition would be
  // skipped by the fallback below. Resolve its loader first (cached; no extra bundle cost).
  const asyncCanvas = ThemeEffectCanvas as unknown as { __asyncLoader?: () => Promise<unknown> }
  if (typeof asyncCanvas.__asyncLoader === 'function') {
    try {
      await asyncCanvas.__asyncLoader()
    } catch {
      // Fallback below will gracefully commit the destination if the canvas cannot load.
    }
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

  const startClip = `inset(${rect.top - fullRect.top}px ${fullRect.right - rect.right}px ${fullRect.bottom - rect.bottom}px ${rect.left - fullRect.left}px)`
  const endClip = 'inset(0px 0px 0px 0px)'

  guideLaunching.value = true
  portal.style.clipPath = startClip
  portal.style.opacity = '0'

  const isWarpTransition =
    targetView === 'history' ||
    targetView === 'guide' ||
    targetView === 'tech' ||
    targetView === 'news' ||
    targetView === 'solar'
  const expandDuration =
    targetView === 'tech'
      ? 1650
      : targetView === 'solar'
        ? 980
        : targetView === 'history'
          ? 720
          : targetView === 'guide' || targetView === 'news'
            ? 680
            : 520
  const endScale =
    targetView === 'guide'
      ? 'scale(1.16)'
      : targetView === 'history' ||
          targetView === 'tech' ||
          targetView === 'news' ||
          targetView === 'solar'
        ? 'scale(1.14)'
        : 'scale(1.01)'

  const expansion = portal.animate(
    [
      { clipPath: startClip, opacity: 0 },
      { opacity: 1, offset: 0.18 },
      { clipPath: endClip, opacity: 1 },
    ],
    {
      duration: expandDuration,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'both',
    },
  )
  guideAnimations.push(expansion)

  const imageZoom = portalImage.animate(
    isWarpTransition
      ? [{ transform: 'scale(1.04)' }, { transform: endScale }]
      : [{ transform: 'scale(1.06)' }, { transform: 'scale(1.01)' }],
    {
      duration: expandDuration,
      easing: isWarpTransition ? 'cubic-bezier(0.32, 0, 0.2, 1)' : 'cubic-bezier(0.2, 0.8, 0.2, 1)',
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
  portalImage.style.transform = endScale
  expansion.cancel()
  imageZoom.cancel()
  guideAnimations = guideAnimations.filter(
    (animation) => animation !== expansion && animation !== imageZoom,
  )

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

watchEffect(() => {
  applyTabMeta({
    view: currentView.value,
    solarPlanetId: solarPlanetId.value,
    playingTrackName: qqMusic.isPlaying.value ? qqMusic.currentTrack.value?.name ?? null : null,
  })
})

onMounted(() => {
  window.addEventListener('hashchange', syncViewFromHash)
  window.addEventListener('pointerdown', handleDocumentPointerDown)
  window.addEventListener('keydown', handleDocumentKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', syncViewFromHash)
  window.removeEventListener('pointerdown', handleDocumentPointerDown)
  window.removeEventListener('keydown', handleDocumentKeydown)
  guideTransitionRun += 1
  guideAnimations.forEach((animation) => animation.cancel())
  guideAnimations = []
})
</script>

<template>
  <SolarSystemHome
    v-if="currentView === 'solar'"
    :initial-planet-id="solarPlanetId"
    @back="closeGuide"
    @planet-change="handleSolarPlanetChange"
  />
  <NavigationHome v-else-if="currentView === 'guide'" @back="closeGuide" />
  <TechHome v-else-if="currentView === 'tech'" @back="closeGuide" />
  <NewsHome v-else-if="currentView === 'news'" @back="closeGuide" />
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
  <ServicesHome
    v-else-if="currentView === 'services'"
    @back="returnToGuide"
    @gallery="closeGuide"
  />
  <AgentHome
    v-else-if="currentView === 'agent'"
    @back="returnToGuide"
    @gallery="closeGuide"
  />
  <GachaHome
    v-else-if="currentView === 'gacha'"
    @back="returnToGuide"
    @gallery="closeGuide"
  />
  <SudokuHome
    v-else-if="currentView === 'sudoku'"
    @back="returnToGuide"
    @gallery="closeGuide"
  />
  <NeonBreakerHome
    v-else-if="currentView === 'breaker'"
    @back="returnToGuide"
    @gallery="closeGuide"
  />
  <MobileGalleryHome
    v-else-if="isMobile"
    :items="galleryItems"
    @select="selectPanel"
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
          :style="{ background: displayedItem.backdropGradient }"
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
        :eyebrow="item.eyebrow"
        :title="item.title"
        :description="item.description"
        :effect-theme="item.effectTheme"
        :is-open="displayedIndex === index"
        :is-selected="selectedIndex === index"
        @select="selectPanel"
        @preview="previewPanel"
        @focus-preview="previewFocusedPanel"
      />
    </main>

    <p class="sr-only" aria-live="polite">{{ announcement }}</p>

    <div ref="qualityDropdownRef" class="quality-dropdown">
      <button
        type="button"
        class="quality-pill"
        :class="[`is-${effectiveTier}`, { 'is-open': qualityMenuOpen }]"
        aria-haspopup="listbox"
        :aria-expanded="qualityMenuOpen"
        @click="qualityMenuOpen = !qualityMenuOpen"
      >
        <span class="quality-pill__dot" aria-hidden="true" />
        <span>{{ qualityButtonLabel }}</span>
        <span class="quality-pill__chevron" aria-hidden="true">▾</span>
      </button>

      <div v-if="qualityMenuOpen" class="quality-menu" role="listbox" aria-label="画质档位选择">
        <button
          v-for="opt in qualityOptions"
          :key="opt.id"
          type="button"
          role="option"
          class="quality-menu__item"
          :class="{ 'is-selected': qualityMode === opt.id }"
          :aria-selected="qualityMode === opt.id"
          @click="selectQualityOption(opt.id)"
        >
          <span class="quality-pill__dot" :class="`dot-${opt.dot}`" aria-hidden="true" />
          <span class="quality-menu__text">
            <span class="quality-menu__label">{{ opt.label }}</span>
            <span class="quality-menu__desc">{{ opt.desc }}</span>
          </span>
          <span v-if="qualityMode === opt.id" class="quality-menu__check" aria-hidden="true">✓</span>
        </button>
      </div>
    </div>
  </div>

  <div
    v-if="guidePortalVisible && portalItem"
    ref="guidePortalElement"
    class="guide-portal"
    aria-hidden="true"
  >
    <ThemeEffectCanvas
      class="guide-portal__image"
      :theme="portalItem.effectTheme"
      :active="true"
      :warp="
        portalItem.effectTheme === 'history' ||
        portalItem.effectTheme === 'journey' ||
        portalItem.effectTheme === 'technology'
      "
    />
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

.quality-dropdown {
  position: fixed;
  z-index: 25;
  top: 1rem;
  right: 1.15rem;
}

.quality-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.44rem;
  padding: 0.38rem 0.82rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(8, 12, 22, 0.56);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: rgba(236, 244, 255, 0.9);
  font: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
}

.quality-pill:hover,
.quality-pill.is-open {
  border-color: rgba(125, 249, 255, 0.58);
  background: rgba(12, 20, 38, 0.84);
  color: #ffffff;
}

.quality-pill__chevron {
  font-size: 0.72rem;
  opacity: 0.75;
  transition: transform 0.2s ease;
}

.quality-pill.is-open .quality-pill__chevron {
  transform: rotate(180deg);
}

.quality-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.quality-pill.is-high .quality-pill__dot,
.quality-pill__dot.dot-high {
  background: #38e8ff;
  box-shadow: 0 0 8px rgba(56, 232, 255, 0.85);
}

.quality-pill.is-medium .quality-pill__dot,
.quality-pill__dot.dot-medium {
  background: #fbbf24;
  box-shadow: 0 0 8px rgba(251, 191, 36, 0.85);
}

.quality-pill.is-low .quality-pill__dot,
.quality-pill__dot.dot-low {
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.85);
}

.quality-menu {
  position: absolute;
  top: calc(100% + 0.45rem);
  right: 0;
  min-width: 212px;
  padding: 0.35rem;
  border-radius: 14px;
  border: 1px solid rgba(125, 249, 255, 0.22);
  background: rgba(7, 13, 28, 0.9);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.quality-menu__item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.52rem 0.65rem;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #e2efff;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
}

.quality-menu__item:hover {
  background: rgba(56, 224, 255, 0.12);
}

.quality-menu__item.is-selected {
  background: rgba(56, 224, 255, 0.18);
  color: #ffffff;
}

.quality-menu__text {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  flex: 1;
  min-width: 0;
}

.quality-menu__label {
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.2;
}

.quality-menu__desc {
  font-size: 0.68rem;
  color: rgba(168, 194, 226, 0.78);
  line-height: 1.25;
}

.quality-menu__check {
  font-size: 0.8rem;
  font-weight: 700;
  color: #7df9ff;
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
