<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Globe2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-vue-next'
import HistoryResourcesBar from '@/components/HistoryResourcesBar.vue'
import { useEraAudio } from '@/composables/useEraAudio'

const WorldHistoryGlobe = defineAsyncComponent(() => import('@/components/WorldHistoryGlobe.vue'))
import {
  getEraById,
  getPhaseById,
  historyEras,
  historyPhases,
  type HistoryEra,
  type HistoryPhaseId,
} from '@/data/history'
import {
  countryHistories,
  getRegionById,
  type CountryHistory,
} from '@/data/worldHistory'

const props = defineProps<{
  initialEraId?: string | null
}>()

const emit = defineEmits<{
  back: []
  eraChange: [eraId: string | null]
}>()

const GALLERY_TITLE = '光影主题画廊 · 交互视界'

const pageScrollRef = ref<HTMLElement | null>(null)
const detailScrollRef = ref<HTMLElement | null>(null)
const countryDetailScrollRef = ref<HTMLElement | null>(null)
const activeDetailSection = ref('intro')
const detailScrollProgress = ref(0)
const activeTimelineEraId = ref(historyEras[0]!.id)
const pageScrollProgress = ref(0)
const activeHistoryView = ref<'timeline' | 'atlas'>('timeline')
const activePhaseFilter = ref<HistoryPhaseId | 'all'>('all')
const hoveredEraId = ref<string | null>(null)
const highlightedEraId = ref<string | null>(null)
const selectedEraId = ref<string | null>(
  props.initialEraId && getEraById(props.initialEraId) ? props.initialEraId : null,
)
const hoveredCountry = ref<CountryHistory | null>(null)
const selectedCountry = ref<CountryHistory | null>(null)

interface DetailSectionNav {
  id: string
  label: string
}

const eraDetailSections: DetailSectionNav[] = [
  { id: 'intro', label: '纪元总览' },
  { id: 'metrics', label: '关键指标' },
  { id: 'overview', label: '纪元综述' },
  { id: 'milestones', label: '关键节点' },
  { id: 'turning', label: '纪元转折' },
  { id: 'quote', label: '纪元回响' },
]

const countryDetailSections: DetailSectionNav[] = [
  { id: 'intro', label: '国家总览' },
  { id: 'metrics', label: '国家概况' },
  { id: 'overview', label: '文明总览' },
  { id: 'stages', label: '历史进程' },
  { id: 'legacy', label: '文明遗产' },
  { id: 'quote', label: '历史回响' },
]

const {
  activeSoundId,
  isMuted,
  audioBlocked,
  unlockAudio,
  playEraSound,
  stopEraSound,
  toggleMute,
} = useEraAudio()

const isCurrentSoundPlaying = computed(
  () => selectedEra.value !== null && activeSoundId.value === selectedEra.value.id,
)

let highlightTimer: number | undefined

const selectedEra = computed<HistoryEra | null>(() =>
  selectedEraId.value ? (getEraById(selectedEraId.value) ?? null) : null,
)

const selectedEraIndex = computed(() =>
  selectedEra.value ? historyEras.findIndex((era) => era.id === selectedEra.value!.id) : -1,
)

const previousEra = computed<HistoryEra | null>(() =>
  selectedEraIndex.value > 0 ? (historyEras[selectedEraIndex.value - 1] ?? null) : null,
)

const nextEra = computed<HistoryEra | null>(() =>
  selectedEraIndex.value >= 0 && selectedEraIndex.value < historyEras.length - 1
    ? (historyEras[selectedEraIndex.value + 1] ?? null)
    : null,
)

const selectedPhase = computed(() =>
  selectedEra.value ? getPhaseById(selectedEra.value.phaseId) : null,
)

const selectedCountryIndex = computed(() =>
  selectedCountry.value
    ? countryHistories.findIndex((country) => country.isoId === selectedCountry.value!.isoId)
    : -1,
)

const previousCountry = computed<CountryHistory | null>(() =>
  selectedCountryIndex.value > 0
    ? (countryHistories[selectedCountryIndex.value - 1] ?? null)
    : null,
)

const nextCountry = computed<CountryHistory | null>(() =>
  selectedCountryIndex.value >= 0 && selectedCountryIndex.value < countryHistories.length - 1
    ? (countryHistories[selectedCountryIndex.value + 1] ?? null)
    : null,
)

const selectedCountryRegion = computed(() =>
  selectedCountry.value ? (getRegionById(selectedCountry.value.regionId) ?? null) : null,
)

const ambientEra = computed<HistoryEra>(() => {
  if (selectedEra.value) return selectedEra.value
  if (hoveredEraId.value) {
    const hovered = getEraById(hoveredEraId.value)
    if (hovered) return hovered
  }
  if (activePhaseFilter.value !== 'all') {
    const firstInPhase = historyEras.find((era) => era.phaseId === activePhaseFilter.value)
    if (firstInPhase) return firstInPhase
  }
  return historyEras[0]!
})

const pageAccentStyle = computed(() => {
  if (activeHistoryView.value === 'atlas') {
    const activeCountry = selectedCountry.value ?? hoveredCountry.value
    if (activeCountry) {
      return {
        '--era-accent': activeCountry.accent,
        '--era-accent-rgb': activeCountry.accentRgb,
      }
    }
    return {
      '--era-accent': '#8ab4ff',
      '--era-accent-rgb': '138, 180, 255',
    }
  }
  return {
    '--era-accent': ambientEra.value.accent,
    '--era-accent-rgb': ambientEra.value.accentRgb,
  }
})

const visiblePhases = computed(() => {
  const phases =
    activePhaseFilter.value === 'all'
      ? historyPhases
      : historyPhases.filter((phase) => phase.id === activePhaseFilter.value)

  return phases.map((phase) => ({
    ...phase,
    eras: historyEras.filter((era) => era.phaseId === phase.id),
  }))
})

const timelineRailEras = computed(() =>
  activePhaseFilter.value === 'all'
    ? historyEras
    : historyEras.filter((era) => era.phaseId === activePhaseFilter.value),
)

const activeTimelineEra = computed<HistoryEra>(
  () =>
    timelineRailEras.value.find((era) => era.id === activeTimelineEraId.value) ??
    timelineRailEras.value[0] ??
    historyEras[0]!,
)

watch(
  () => props.initialEraId,
  (nextId) => {
    const validId = nextId && getEraById(nextId) ? nextId : null
    if (validId !== selectedEraId.value) {
      selectedEraId.value = validId
    }
  },
)

watch(selectedEra, async (era) => {
  document.title = era
    ? `${era.title} · 宇宙与人类编年史`
    : '宇宙与人类编年史 · 138亿年时间轴'

  activeDetailSection.value = 'intro'
  detailScrollProgress.value = 0

  if (era) {
    playEraSound(era.id)
    await nextTick()
    if (detailScrollRef.value) {
      detailScrollRef.value.scrollTop = 0
    }
  } else {
    stopEraSound(false)
  }
})

watch(selectedCountry, async (country) => {
  activeDetailSection.value = 'intro'
  detailScrollProgress.value = 0

  if (country) {
    document.title = `${country.name}历史进程 · 世界文明地球`
    await nextTick()
    if (countryDetailScrollRef.value) {
      countryDetailScrollRef.value.scrollTop = 0
    }
  } else if (activeHistoryView.value === 'atlas') {
    document.title = '世界各国历史 · 可转动 3D 地球'
  }
})

watch(activeHistoryView, (view) => {
  if (view === 'atlas') {
    if (selectedEraId.value) {
      closeEra()
    }
    document.title = selectedCountry.value
      ? `${selectedCountry.value.name}历史进程 · 世界文明地球`
      : '世界各国历史 · 可转动 3D 地球'
  } else {
    selectedCountry.value = null
    document.title = selectedEra.value
      ? `${selectedEra.value.title} · 宇宙与人类编年史`
      : '宇宙与人类编年史 · 138亿年时间轴'
  }
})

watch(activePhaseFilter, async () => {
  await nextTick()
  updateTimelineScrollState()
})

watch(activeHistoryView, async (view) => {
  if (view === 'timeline') {
    await nextTick()
    updateTimelineScrollState()
  }
})

let detailScrollFrame: number | undefined

function getActiveDetailScroller(): HTMLElement | null {
  if (selectedEra.value) return detailScrollRef.value
  if (selectedCountry.value) return countryDetailScrollRef.value
  return null
}

function updateDetailScrollState() {
  const scroller = getActiveDetailScroller()
  if (!scroller) return

  const maxScroll = scroller.scrollHeight - scroller.clientHeight
  detailScrollProgress.value =
    maxScroll > 0 ? Math.min(1, Math.max(0, scroller.scrollTop / maxScroll)) : 0

  const sections = Array.from(scroller.querySelectorAll<HTMLElement>('[data-detail-section]'))
  if (!sections.length) return

  const topbar = scroller.querySelector<HTMLElement>('.detail-sheet__topbar')
  const topbarHeight = topbar?.getBoundingClientRect().height ?? 72
  const threshold =
    scroller.scrollTop + topbarHeight + Math.max(96, (scroller.clientHeight - topbarHeight) * 0.22)
  const scrollerTop = scroller.getBoundingClientRect().top
  let current = sections[0]!.dataset.detailSection ?? 'intro'

  for (const section of sections) {
    const sectionTop =
      section.getBoundingClientRect().top - scrollerTop + scroller.scrollTop
    if (sectionTop <= threshold) {
      current = section.dataset.detailSection ?? current
    } else {
      break
    }
  }

  if (maxScroll > 0 && scroller.scrollTop >= maxScroll - 2) {
    current = sections[sections.length - 1]!.dataset.detailSection ?? current
  }

  activeDetailSection.value = current
}

function handleDetailScroll() {
  if (detailScrollFrame !== undefined) return
  detailScrollFrame = window.requestAnimationFrame(() => {
    detailScrollFrame = undefined
    updateDetailScrollState()
  })
}

function jumpToDetailSection(sectionId: string) {
  const scroller = getActiveDetailScroller()
  if (!scroller) return

  activeDetailSection.value = sectionId

  if (sectionId === 'intro') {
    scroller.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }

  const target = scroller.querySelector<HTMLElement>(
    `[data-detail-section="${sectionId}"]`,
  )
  if (!target) return

  const topbar = scroller.querySelector<HTMLElement>('.detail-sheet__topbar')
  const offset = (topbar?.getBoundingClientRect().height ?? 72) + 14
  const targetTop =
    target.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop -
    offset

  scroller.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' })
}

let pageScrollFrame: number | undefined

function updateTimelineScrollState() {
  const page = pageScrollRef.value
  if (!page) return

  const maxScroll = page.scrollHeight - page.clientHeight
  pageScrollProgress.value =
    maxScroll > 0 ? Math.min(1, Math.max(0, page.scrollTop / maxScroll)) : 0

  const eras = timelineRailEras.value
  if (!eras.length) return

  const pageTop = page.getBoundingClientRect().top
  const threshold = page.scrollTop + page.clientHeight * 0.5
  let current = eras[0]!.id

  for (const era of eras) {
    const card = document.getElementById(`era-card-${era.id}`)
    if (!card) continue
    const cardTop = card.getBoundingClientRect().top - pageTop + page.scrollTop
    if (cardTop <= threshold) {
      current = era.id
    } else {
      break
    }
  }

  if (maxScroll > 0 && page.scrollTop >= maxScroll - 2) {
    current = eras[eras.length - 1]!.id
  }

  activeTimelineEraId.value = current
}

function handlePageScroll() {
  if (pageScrollFrame !== undefined) return
  pageScrollFrame = window.requestAnimationFrame(() => {
    pageScrollFrame = undefined
    updateTimelineScrollState()
  })
}

function scrollTimelineToTop() {
  pageScrollRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

function scrollTimelineToBottom() {
  const page = pageScrollRef.value
  if (!page) return
  page.scrollTo({ top: page.scrollHeight, behavior: 'smooth' })
}

function openCountry(country: CountryHistory) {
  selectedCountry.value = country
}

function closeCountry() {
  selectedCountry.value = null
}

function openEra(eraId: string) {
  unlockAudio()
  selectedEraId.value = eraId
  playEraSound(eraId)
  emit('eraChange', eraId)
}

function closeEra() {
  stopEraSound(false)
  if (!selectedEraId.value) return
  selectedEraId.value = null
  emit('eraChange', null)
}

function handleToggleMute() {
  toggleMute()
  if (!isMuted.value && selectedEra.value) {
    playEraSound(selectedEra.value.id)
  }
}

function handleThumbClick() {
  if (!selectedEra.value) return
  unlockAudio()
  if (isMuted.value) {
    toggleMute()
    playEraSound(selectedEra.value.id)
    return
  }
  if (isCurrentSoundPlaying.value) {
    stopEraSound(false)
  } else {
    playEraSound(selectedEra.value.id)
  }
}

function selectPhaseFilter(phaseId: HistoryPhaseId | 'all') {
  activePhaseFilter.value = phaseId
}

async function jumpToEra(era: HistoryEra) {
  if (activePhaseFilter.value !== 'all' && activePhaseFilter.value !== era.phaseId) {
    activePhaseFilter.value = 'all'
    await nextTick()
  }

  activeTimelineEraId.value = era.id
  const target = document.getElementById(`era-card-${era.id}`)
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    highlightedEraId.value = era.id
    if (highlightTimer !== undefined) window.clearTimeout(highlightTimer)
    highlightTimer = window.setTimeout(() => {
      highlightedEraId.value = null
    }, 1400)
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (selectedCountry.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeCountry()
      return
    }
    if (event.key === 'ArrowLeft' && previousCountry.value) {
      event.preventDefault()
      openCountry(previousCountry.value)
      return
    }
    if (event.key === 'ArrowRight' && nextCountry.value) {
      event.preventDefault()
      openCountry(nextCountry.value)
    }
    return
  }

  if (!selectedEra.value) return

  if (event.key === 'Escape') {
    event.preventDefault()
    closeEra()
    return
  }

  if (event.key === 'ArrowLeft' && previousEra.value) {
    event.preventDefault()
    openEra(previousEra.value.id)
    return
  }

  if (event.key === 'ArrowRight' && nextEra.value) {
    event.preventDefault()
    openEra(nextEra.value.id)
  }
}

onMounted(() => {
  document.title = selectedEra.value
    ? `${selectedEra.value.title} · 宇宙与人类编年史`
    : '宇宙与人类编年史 · 138亿年时间轴'
  if (selectedEra.value) {
    playEraSound(selectedEra.value.id)
  }
  void nextTick(updateTimelineScrollState)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  if (highlightTimer !== undefined) window.clearTimeout(highlightTimer)
  if (detailScrollFrame !== undefined) window.cancelAnimationFrame(detailScrollFrame)
  if (pageScrollFrame !== undefined) window.cancelAnimationFrame(pageScrollFrame)
  stopEraSound(true)
  document.title = GALLERY_TITLE
})
</script>

<template>
  <div
    ref="pageScrollRef"
    class="history-page"
    :style="pageAccentStyle"
    @scroll.passive="handlePageScroll"
  >
    <div class="history-backdrop" aria-hidden="true">
      <div
        class="history-backdrop__photo"
        style="background: radial-gradient(circle at 50% 35%, rgba(245, 166, 56, 0.24), transparent 60%), linear-gradient(160deg, #0f0805 0%, #24150a 52%, #120a05 100%)"
      />
      <div class="history-backdrop__stars" />
      <div class="history-backdrop__glow history-backdrop__glow--top" />
      <div class="history-backdrop__glow history-backdrop__glow--bottom" />
      <div class="history-backdrop__veil" />
    </div>

    <div class="history-shell">
      <header class="history-topbar">
        <div class="history-topbar__left">
          <button type="button" class="history-back" @click="emit('back')">
            <ArrowLeft :size="16" :stroke-width="1.9" aria-hidden="true" />
            <span>返回主页</span>
          </button>

          <div class="history-mode-switch" role="tablist" aria-label="历史视图切换">
            <button
              type="button"
              role="tab"
              class="mode-tab"
              :aria-selected="activeHistoryView === 'timeline'"
              @click="activeHistoryView = 'timeline'"
            >
              <Clock :size="14" :stroke-width="1.9" aria-hidden="true" />
              <span>宇宙时间轴</span>
            </button>
            <button
              type="button"
              role="tab"
              class="mode-tab"
              :aria-selected="activeHistoryView === 'atlas'"
              @click="activeHistoryView = 'atlas'"
            >
              <Globe2 :size="14" :stroke-width="1.9" aria-hidden="true" />
              <span>世界各国 · 3D地球</span>
            </button>
          </div>
        </div>

        <nav
          v-if="activeHistoryView === 'timeline'"
          class="phase-filters"
          aria-label="按宏观阶段筛选纪元"
        >
          <button
            type="button"
            class="phase-pill"
            :aria-pressed="activePhaseFilter === 'all'"
            @click="selectPhaseFilter('all')"
          >
            全部 · {{ historyEras.length }}
          </button>
          <button
            v-for="phase in historyPhases"
            :key="phase.id"
            type="button"
            class="phase-pill"
            :style="{ '--pill-accent': phase.accent }"
            :aria-pressed="activePhaseFilter === phase.id"
            @click="selectPhaseFilter(phase.id)"
          >
            <span class="phase-pill__dot" aria-hidden="true" />
            <span>{{ phase.order }} · {{ phase.title }}</span>
          </button>
        </nav>
      </header>

      <HistoryResourcesBar />

      <template v-if="activeHistoryView === 'atlas'">
        <section class="history-hero history-hero--atlas">
          <p class="history-hero__eyebrow">
            <Globe2 :size="14" :stroke-width="1.9" aria-hidden="true" />
            <span>INTERACTIVE WORLD CHRONICLE · 3D GLOBE</span>
          </p>
          <h1 class="history-hero__title">转动地球，探索各国历史进程</h1>
          <p class="history-hero__subtitle">
            自由拖拽旋转这颗 3D 地球，按大洲切换视角，直接点击地球上的高亮国家或右侧文明索引，即可弹出对应国家从古至今的完整历史编年史。
          </p>
        </section>

        <WorldHistoryGlobe
          :selected-country-iso="selectedCountry?.isoId ?? null"
          :modal-open="selectedCountry !== null"
          @select-country="openCountry"
          @hover-country="hoveredCountry = $event"
        />
      </template>

      <template v-else>
      <section class="history-hero">
        <p class="history-hero__eyebrow">
          <Sparkles :size="14" :stroke-width="1.9" aria-hidden="true" />
          <span>COSMIC CHRONICLE · 13.8 BILLION YEARS</span>
        </p>
        <h1 class="history-hero__title">从宇宙大爆炸到当下</h1>
        <p class="history-hero__subtitle">
          跨越 138 亿年的对数时间轴，将宇宙创生、生命演化、人类文明与现代跃迁分为四大阶段与十二个纪元节点。点击任意纪元卡片，进入深度详情与关键事件轴。
        </p>

        <div class="macro-rail" aria-label="全纪元快速跳转时间尺">
          <div class="macro-rail__head">
            <span class="macro-rail__label">
              <Compass :size="14" :stroke-width="1.8" aria-hidden="true" />
              全纪元时间尺 · 点击节点快速定位
            </span>
            <span class="macro-rail__span">138 亿年前 → 至今</span>
          </div>

          <div class="macro-rail__track">
            <div
              v-for="phase in historyPhases"
              :key="phase.id"
              class="macro-rail__segment"
              :style="{
                '--seg-accent': phase.accent,
                flexGrow: historyEras.filter((e) => e.phaseId === phase.id).length,
              }"
            >
              <div class="macro-rail__segment-bar" />
              <div class="macro-rail__segment-label">{{ phase.title }}</div>
              <div class="macro-rail__nodes">
                <button
                  v-for="era in historyEras.filter((e) => e.phaseId === phase.id)"
                  :key="era.id"
                  type="button"
                  class="rail-node"
                  :class="{
                    'is-active': selectedEraId === era.id || highlightedEraId === era.id,
                  }"
                  :style="{ '--node-accent': era.accent }"
                  :title="`${era.order} ${era.title}（${era.timeRange}）`"
                  :aria-label="`定位到 ${era.title}，${era.timeRange}`"
                  @pointerenter="hoveredEraId = era.id"
                  @pointerleave="hoveredEraId = null"
                  @click="jumpToEra(era)"
                >
                  <span class="rail-node__dot" />
                  <span class="rail-node__order">{{ era.order }}</span>
                  <span class="rail-node__tooltip">
                    <strong>{{ era.title }}</strong>
                    <span>{{ era.timeRange }}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main class="timeline-main" aria-label="宇宙与人类纪元时间轴">
        <section
          v-for="phase in visiblePhases"
          :key="phase.id"
          class="phase-section"
          :style="{
            '--phase-accent': phase.accent,
            '--phase-accent-rgb': phase.accentRgb,
          }"
        >
          <header class="phase-header">
            <div class="phase-header__badge">
              <span class="phase-header__order">PHASE {{ phase.order }}</span>
              <span class="phase-header__span">{{ phase.timeSpan }}</span>
            </div>
            <div class="phase-header__titles">
              <h2>{{ phase.title }}</h2>
              <span class="phase-header__en">{{ phase.englishTitle }}</span>
            </div>
            <p class="phase-header__desc">{{ phase.description }}</p>
          </header>

          <div class="era-list">
            <div class="era-list__spine" aria-hidden="true" />

            <article
              v-for="era in phase.eras"
              :id="`era-card-${era.id}`"
              :key="era.id"
              class="era-row"
              :class="{ 'is-highlighted': highlightedEraId === era.id }"
              :style="{
                '--card-accent': era.accent,
                '--card-accent-rgb': era.accentRgb,
              }"
            >
              <div class="era-row__rail" aria-hidden="true">
                <span class="era-row__node">
                  <span class="era-row__node-core" />
                </span>
                <span class="era-row__time">{{ era.timeRange }}</span>
              </div>

              <button
                type="button"
                class="era-card"
                @pointerenter="hoveredEraId = era.id"
                @pointerleave="hoveredEraId = null"
                @click="openEra(era.id)"
              >
                <div class="era-card__top">
                  <span class="era-card__order">{{ era.order }}</span>
                  <span class="era-card__mobile-time">{{ era.timeRange }}</span>
                  <span class="era-card__duration">
                    <Clock :size="13" :stroke-width="1.8" aria-hidden="true" />
                    {{ era.durationLabel }}
                  </span>
                </div>

                <div class="era-card__heading">
                  <h3>{{ era.title }}</h3>
                  <p class="era-card__en">{{ era.englishTitle }}</p>
                </div>

                <p class="era-card__summary">{{ era.summary }}</p>

                <div class="era-card__footer">
                  <ul class="era-card__tags" aria-label="关键标签">
                    <li v-for="tag in era.tags" :key="tag">{{ tag }}</li>
                  </ul>

                  <span class="era-card__cta">
                    <span>查看详情</span>
                    <ArrowRight :size="15" :stroke-width="2" aria-hidden="true" />
                  </span>
                </div>
              </button>
            </article>
          </div>
        </section>
      </main>
      </template>

      <footer class="history-footer">
        <p class="history-footer__note">Cosmic &amp; Human Timeline · Big Bang to Present</p>
      </footer>
    </div>

    <nav
      v-if="activeHistoryView === 'timeline' && !selectedEra && !selectedCountry && timelineRailEras.length"
      class="timeline-rail"
      aria-label="全纪元竖直导航滚动条"
      :style="{
        '--rail-accent': activeTimelineEra.accent,
        '--rail-accent-rgb': activeTimelineEra.accentRgb,
      }"
    >
      <button
        type="button"
        class="timeline-rail__edge"
        title="回到顶部"
        aria-label="回到顶部"
        :disabled="pageScrollProgress <= 0.005"
        @click="scrollTimelineToTop"
      >
        <span class="timeline-rail__label"><strong>回到顶部</strong></span>
        <ArrowUp :size="13" :stroke-width="2.2" aria-hidden="true" />
      </button>

      <div class="timeline-rail__body">
        <span class="timeline-rail__track" aria-hidden="true">
          <span
            class="timeline-rail__fill"
            :style="{ height: `${pageScrollProgress * 100}%` }"
          />
        </span>
        <div class="timeline-rail__nodes">
          <button
            v-for="era in timelineRailEras"
            :key="era.id"
            type="button"
            class="timeline-rail__node"
            :class="{ 'is-active': activeTimelineEraId === era.id }"
            :style="{
              '--node-accent': era.accent,
              '--node-accent-rgb': era.accentRgb,
            }"
            :title="`${era.order} ${era.title}（${era.timeRange}）`"
            :aria-label="`跳转到 ${era.order} ${era.title}`"
            :aria-current="activeTimelineEraId === era.id ? 'true' : undefined"
            @click="jumpToEra(era)"
          >
            <span class="timeline-rail__label">
              <strong>{{ era.order }} · {{ era.title }}</strong>
              <small>{{ era.timeRange }}</small>
            </span>
            <span class="timeline-rail__dot" aria-hidden="true" />
          </button>
        </div>
      </div>

      <button
        type="button"
        class="timeline-rail__edge"
        title="直达底部"
        aria-label="直达底部"
        :disabled="pageScrollProgress >= 0.995"
        @click="scrollTimelineToBottom"
      >
        <span class="timeline-rail__label"><strong>直达底部</strong></span>
        <ArrowDown :size="13" :stroke-width="2.2" aria-hidden="true" />
      </button>
    </nav>

    <Transition name="detail-modal">
      <div
        v-if="selectedEra && selectedPhase"
        class="detail-overlay"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`detail-title-${selectedEra.id}`"
        :style="{
          '--detail-accent': selectedEra.accent,
          '--detail-accent-rgb': selectedEra.accentRgb,
        }"
        @click.self="closeEra"
      >
        <div
          ref="detailScrollRef"
          class="detail-sheet"
          @scroll.passive="handleDetailScroll"
        >
          <div class="detail-sheet__topbar">
            <button type="button" class="detail-close" @click="closeEra">
              <ArrowLeft :size="16" :stroke-width="2" aria-hidden="true" />
              <span>返回时间轴</span>
            </button>

            <div class="detail-sheet__pager">
              <span class="detail-sheet__counter">
                纪元 {{ selectedEra.order }} / {{ String(historyEras.length).padStart(2, '0') }}
              </span>
              <div class="detail-sheet__arrows">
                <button
                  type="button"
                  class="detail-arrow"
                  :title="isMuted ? '取消静音' : '静音纪元音效'"
                  :aria-label="isMuted ? '取消静音' : '静音纪元音效'"
                  :aria-pressed="isMuted"
                  @click="handleToggleMute"
                >
                  <VolumeX v-if="isMuted" :size="17" :stroke-width="2" aria-hidden="true" />
                  <Volume2 v-else :size="17" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="detail-arrow"
                  :disabled="!previousEra"
                  :title="previousEra ? `上一纪元：${previousEra.title}` : '已是最初纪元'"
                  aria-label="上一纪元"
                  @click="previousEra && openEra(previousEra.id)"
                >
                  <ChevronLeft :size="18" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="detail-arrow"
                  :disabled="!nextEra"
                  :title="nextEra ? `下一纪元：${nextEra.title}` : '已是最新纪元'"
                  aria-label="下一纪元"
                  @click="nextEra && openEra(nextEra.id)"
                >
                  <ChevronRight :size="18" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="detail-arrow detail-arrow--close"
                  title="关闭详情 (ESC)"
                  aria-label="关闭详情"
                  @click="closeEra"
                >
                  <X :size="18" :stroke-width="2" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <article class="detail-body">
            <header class="detail-hero" data-detail-section="intro">
              <span class="detail-hero__watermark" aria-hidden="true">{{ selectedEra.order }}</span>
              <div class="detail-hero__grid">
                <div class="detail-hero__copy">
                  <div class="detail-hero__badges">
                    <span class="detail-badge detail-badge--phase">
                      PHASE {{ selectedPhase.order }} · {{ selectedPhase.title }}
                    </span>
                    <span class="detail-badge">{{ selectedEra.timeRange }}</span>
                    <span class="detail-badge">{{ selectedEra.durationLabel }}</span>
                  </div>
                  <h2 :id="`detail-title-${selectedEra.id}`" class="detail-hero__title">
                    {{ selectedEra.title }}
                  </h2>
                  <p class="detail-hero__en">{{ selectedEra.englishTitle }}</p>
                  <p class="detail-hero__scale">{{ selectedEra.scaleNote }}</p>
                </div>

                <button
                  type="button"
                  class="detail-media-card"
                  :class="{
                    'is-playing': isCurrentSoundPlaying,
                    'is-muted': isMuted,
                  }"
                  :aria-label="`${selectedEra.title}场景小图，点击可暂停或播放声音：${selectedEra.soundLabel}`"
                  @click="handleThumbClick"
                >
                  <img
                    class="detail-media-card__image"
                    :src="selectedEra.thumbnail"
                    :alt="`${selectedEra.title} 纪元场景`"
                    draggable="false"
                  />
                  <span class="detail-media-card__scrim" aria-hidden="true" />
                  <span class="detail-media-card__badge" aria-hidden="true">
                    <span v-if="isCurrentSoundPlaying" class="sound-eq">
                      <i /><i /><i /><i />
                    </span>
                    <VolumeX v-else-if="isMuted" :size="14" :stroke-width="2" />
                    <Volume2 v-else :size="14" :stroke-width="2" />
                    <span>
                      {{
                        isMuted
                          ? '已静音 · 点击开启'
                          : isCurrentSoundPlaying
                            ? '正在播放 · 点击暂停'
                            : audioBlocked
                              ? '点击启用音效'
                              : '已暂停 · 点击播放'
                      }}
                    </span>
                  </span>
                  <span class="detail-media-card__caption">
                    <strong>{{ selectedEra.soundLabel }}</strong>
                    <span>{{ selectedEra.soundDescription }}</span>
                  </span>
                </button>
              </div>
            </header>

            <section
              class="detail-metrics"
              aria-label="纪元关键指标"
              data-detail-section="metrics"
            >
              <div
                v-for="metric in selectedEra.metrics"
                :key="metric.label"
                class="metric-card"
              >
                <span class="metric-card__label">{{ metric.label }}</span>
                <strong class="metric-card__value">{{ metric.value }}</strong>
              </div>
            </section>

            <section class="detail-section" data-detail-section="overview">
              <h3 class="detail-section__title">纪元综述</h3>
              <div class="detail-overview">
                <p v-for="(paragraph, idx) in selectedEra.overview" :key="idx">
                  {{ paragraph }}
                </p>
              </div>
            </section>

            <section class="detail-section" data-detail-section="milestones">
              <h3 class="detail-section__title">关键节点事件</h3>
              <ol class="sub-timeline">
                <li
                  v-for="milestone in selectedEra.milestones"
                  :key="`${milestone.time}-${milestone.title}`"
                  class="sub-timeline__item"
                >
                  <span class="sub-timeline__dot" aria-hidden="true" />
                  <div class="sub-timeline__content">
                    <span class="sub-timeline__time">{{ milestone.time }}</span>
                    <h4>{{ milestone.title }}</h4>
                    <p>{{ milestone.detail }}</p>
                  </div>
                </li>
              </ol>
            </section>

            <section class="detail-turning" data-detail-section="turning">
              <p class="detail-turning__eyebrow">TURNING POINT · 纪元转折</p>
              <h3>{{ selectedEra.turningPoint.title }}</h3>
              <p>{{ selectedEra.turningPoint.description }}</p>
            </section>

            <blockquote class="detail-quote" data-detail-section="quote">
              <p>“{{ selectedEra.quote.text }}”</p>
              <footer>—— {{ selectedEra.quote.author }}</footer>
            </blockquote>

            <nav class="detail-footer-nav" aria-label="切换相邻纪元">
              <button
                v-if="previousEra"
                type="button"
                class="era-nav-card era-nav-card--prev"
                @click="openEra(previousEra.id)"
              >
                <span class="era-nav-card__dir">
                  <ArrowLeft :size="14" :stroke-width="2" aria-hidden="true" />
                  上一纪元 · {{ previousEra.order }}
                </span>
                <strong>{{ previousEra.title }}</strong>
                <span class="era-nav-card__time">{{ previousEra.timeRange }}</span>
              </button>
              <div v-else class="era-nav-card era-nav-card--empty">
                <span class="era-nav-card__dir">时间起点</span>
                <strong>宇宙大爆炸是一切历史的开端</strong>
              </div>

              <button
                v-if="nextEra"
                type="button"
                class="era-nav-card era-nav-card--next"
                @click="openEra(nextEra.id)"
              >
                <span class="era-nav-card__dir">
                  下一纪元 · {{ nextEra.order }}
                  <ArrowRight :size="14" :stroke-width="2" aria-hidden="true" />
                </span>
                <strong>{{ nextEra.title }}</strong>
                <span class="era-nav-card__time">{{ nextEra.timeRange }}</span>
              </button>
              <div v-else class="era-nav-card era-nav-card--empty era-nav-card--next">
                <span class="era-nav-card__dir">抵达当下</span>
                <strong>未来由此刻的我们继续书写</strong>
              </div>
            </nav>
          </article>
        </div>

        <nav class="detail-rail" aria-label="纪元详情章节导航">
          <span class="detail-rail__track" aria-hidden="true">
            <span
              class="detail-rail__fill"
              :style="{ height: `${detailScrollProgress * 100}%` }"
            />
          </span>
          <div class="detail-rail__nodes">
            <button
              v-for="section in eraDetailSections"
              :key="section.id"
              type="button"
              class="detail-rail__node"
              :class="{ 'is-active': activeDetailSection === section.id }"
              :aria-label="`跳转到${section.label}`"
              :aria-current="activeDetailSection === section.id ? 'true' : undefined"
              :title="section.label"
              @click="jumpToDetailSection(section.id)"
            >
              <span class="detail-rail__label">{{ section.label }}</span>
              <span class="detail-rail__dot" aria-hidden="true" />
            </button>
          </div>
        </nav>
      </div>
    </Transition>

    <Transition name="detail-modal">
      <div
        v-if="selectedCountry"
        class="detail-overlay"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`country-detail-title-${selectedCountry.isoId}`"
        :style="{
          '--detail-accent': selectedCountry.accent,
          '--detail-accent-rgb': selectedCountry.accentRgb,
        }"
        @click.self="closeCountry"
      >
        <div
          ref="countryDetailScrollRef"
          class="detail-sheet"
          @scroll.passive="handleDetailScroll"
        >
          <div class="detail-sheet__topbar">
            <button type="button" class="detail-close" @click="closeCountry">
              <ArrowLeft :size="16" :stroke-width="2" aria-hidden="true" />
              <span>返回 3D 地球</span>
            </button>

            <div class="detail-sheet__pager">
              <span class="detail-sheet__counter">
                国家 {{ String(selectedCountryIndex + 1).padStart(2, '0') }} /
                {{ String(countryHistories.length).padStart(2, '0') }}
              </span>
              <div class="detail-sheet__arrows">
                <button
                  type="button"
                  class="detail-arrow"
                  :disabled="!previousCountry"
                  :title="previousCountry ? `上一个国家：${previousCountry.name}` : '已是第一个国家'"
                  aria-label="上一个国家"
                  @click="previousCountry && openCountry(previousCountry)"
                >
                  <ChevronLeft :size="18" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="detail-arrow"
                  :disabled="!nextCountry"
                  :title="nextCountry ? `下一个国家：${nextCountry.name}` : '已是最后一个国家'"
                  aria-label="下一个国家"
                  @click="nextCountry && openCountry(nextCountry)"
                >
                  <ChevronRight :size="18" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="detail-arrow detail-arrow--close"
                  title="关闭详情 (ESC)"
                  aria-label="关闭详情"
                  @click="closeCountry"
                >
                  <X :size="18" :stroke-width="2" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <article class="detail-body">
            <header class="detail-hero" data-detail-section="intro">
              <span class="detail-hero__watermark" aria-hidden="true">
                {{ String(selectedCountryIndex + 1).padStart(2, '0') }}
              </span>
              <div class="detail-hero__copy">
                <div class="detail-hero__badges">
                  <span v-if="selectedCountryRegion" class="detail-badge detail-badge--phase">
                    {{ selectedCountryRegion.title }} · {{ selectedCountryRegion.englishTitle }}
                  </span>
                  <span class="detail-badge">{{ selectedCountry.timeSpan }}</span>
                  <span class="detail-badge">首都 · {{ selectedCountry.capital }}</span>
                </div>
                <h2
                  :id="`country-detail-title-${selectedCountry.isoId}`"
                  class="detail-hero__title"
                >
                  {{ selectedCountry.name }}
                </h2>
                <p class="detail-hero__en">{{ selectedCountry.englishName }}</p>
                <p class="detail-hero__scale">{{ selectedCountry.tagline }}</p>
                <ul class="country-modal-keywords" aria-label="国家历史关键词">
                  <li v-for="keyword in selectedCountry.keywords" :key="keyword">
                    {{ keyword }}
                  </li>
                </ul>
              </div>
            </header>

            <section
              class="detail-metrics"
              aria-label="国家概况指标"
              data-detail-section="metrics"
            >
              <div class="metric-card">
                <span class="metric-card__label">文明源头</span>
                <strong class="metric-card__value">{{ selectedCountry.civilizationOrigin }}</strong>
              </div>
              <div class="metric-card">
                <span class="metric-card__label">历史跨度</span>
                <strong class="metric-card__value">{{ selectedCountry.timeSpan }}</strong>
              </div>
              <div class="metric-card">
                <span class="metric-card__label">现代首都</span>
                <strong class="metric-card__value">{{ selectedCountry.capital }}</strong>
              </div>
              <div class="metric-card">
                <span class="metric-card__label">地理坐标</span>
                <strong class="metric-card__value">
                  {{ Math.abs(selectedCountry.coordinates[1]).toFixed(1) }}°{{
                    selectedCountry.coordinates[1] >= 0 ? 'N' : 'S'
                  }},
                  {{ Math.abs(selectedCountry.coordinates[0]).toFixed(1) }}°{{
                    selectedCountry.coordinates[0] >= 0 ? 'E' : 'W'
                  }}
                </strong>
              </div>
            </section>

            <section class="detail-section" data-detail-section="overview">
              <h3 class="detail-section__title">文明总览</h3>
              <div class="detail-overview">
                <p>{{ selectedCountry.summary }}</p>
              </div>
            </section>

            <section class="detail-section" data-detail-section="stages">
              <h3 class="detail-section__title">历史进程时间轴</h3>
              <ol class="sub-timeline">
                <li
                  v-for="stage in selectedCountry.stages"
                  :key="`${stage.period}-${stage.title}`"
                  class="sub-timeline__item"
                >
                  <span class="sub-timeline__dot" aria-hidden="true" />
                  <div class="sub-timeline__content">
                    <span class="sub-timeline__time">{{ stage.period }}</span>
                    <h4>{{ stage.title }}</h4>
                    <p>{{ stage.detail }}</p>
                    <span v-if="stage.highlight" class="country-stage-highlight">
                      {{ stage.highlight }}
                    </span>
                  </div>
                </li>
              </ol>
            </section>

            <section class="detail-turning" data-detail-section="legacy">
              <p class="detail-turning__eyebrow">CIVILIZATION LEGACY · 历史遗产与世界影响</p>
              <h3>{{ selectedCountry.name }}留给世界的印记</h3>
              <p>{{ selectedCountry.legacy }}</p>
            </section>

            <blockquote class="detail-quote" data-detail-section="quote">
              <p>“{{ selectedCountry.quote.text }}”</p>
              <footer>—— {{ selectedCountry.quote.author }}</footer>
            </blockquote>

            <nav class="detail-footer-nav" aria-label="切换相邻国家">
              <button
                v-if="previousCountry"
                type="button"
                class="era-nav-card era-nav-card--prev"
                @click="openCountry(previousCountry)"
              >
                <span class="era-nav-card__dir">
                  <ArrowLeft :size="14" :stroke-width="2" aria-hidden="true" />
                  上一个国家
                </span>
                <strong>{{ previousCountry.name }} · {{ previousCountry.englishName }}</strong>
                <span class="era-nav-card__time">{{ previousCountry.timeSpan }}</span>
              </button>
              <div v-else class="era-nav-card era-nav-card--empty">
                <span class="era-nav-card__dir">编年起点</span>
                <strong>已是收录列表中的第一个国家</strong>
              </div>

              <button
                v-if="nextCountry"
                type="button"
                class="era-nav-card era-nav-card--next"
                @click="openCountry(nextCountry)"
              >
                <span class="era-nav-card__dir">
                  下一个国家
                  <ArrowRight :size="14" :stroke-width="2" aria-hidden="true" />
                </span>
                <strong>{{ nextCountry.name }} · {{ nextCountry.englishName }}</strong>
                <span class="era-nav-card__time">{{ nextCountry.timeSpan }}</span>
              </button>
              <div v-else class="era-nav-card era-nav-card--empty era-nav-card--next">
                <span class="era-nav-card__dir">环游完毕</span>
                <strong>可返回 3D 地球继续自由探索</strong>
              </div>
            </nav>
          </article>
        </div>

        <nav class="detail-rail" aria-label="国家详情章节导航">
          <span class="detail-rail__track" aria-hidden="true">
            <span
              class="detail-rail__fill"
              :style="{ height: `${detailScrollProgress * 100}%` }"
            />
          </span>
          <div class="detail-rail__nodes">
            <button
              v-for="section in countryDetailSections"
              :key="section.id"
              type="button"
              class="detail-rail__node"
              :class="{ 'is-active': activeDetailSection === section.id }"
              :aria-label="`跳转到${section.label}`"
              :aria-current="activeDetailSection === section.id ? 'true' : undefined"
              :title="section.label"
              @click="jumpToDetailSection(section.id)"
            >
              <span class="detail-rail__label">{{ section.label }}</span>
              <span class="detail-rail__dot" aria-hidden="true" />
            </button>
          </div>
        </nav>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.history-page {
  --era-accent: #f6c26b;
  --era-accent-rgb: 246, 194, 107;
  --text: #f3f5f8;
  --muted: rgba(235, 240, 248, 0.68);
  --soft: rgba(235, 240, 248, 0.45);
  --stroke: rgba(255, 255, 255, 0.12);
  --glass: rgba(12, 15, 20, 0.64);

  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #07090c;
  color: var(--text);
  scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
  scrollbar-width: thin;
}

.history-backdrop {
  position: fixed;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.history-backdrop__photo {
  position: absolute;
  inset: -4%;
  background-position: center;
  background-size: cover;
  filter: blur(18px) brightness(0.28) saturate(0.75);
  transform: scale(1.06);
}

.history-backdrop__stars {
  position: absolute;
  inset: 0;
  opacity: 0.35;
  background-image:
    radial-gradient(1px 1px at 14% 22%, rgba(255, 255, 255, 0.7), transparent),
    radial-gradient(1px 1px at 36% 74%, rgba(255, 255, 255, 0.5), transparent),
    radial-gradient(1.5px 1.5px at 68% 18%, rgba(255, 255, 255, 0.65), transparent),
    radial-gradient(1px 1px at 84% 58%, rgba(255, 255, 255, 0.45), transparent),
    radial-gradient(1px 1px at 52% 44%, rgba(255, 255, 255, 0.55), transparent);
  background-size: 360px 360px;
}

.history-backdrop__glow {
  position: absolute;
  border-radius: 50%;
  transition: opacity 0.6s ease;
}

.history-backdrop__glow--top {
  top: -18vh;
  right: -8vw;
  width: 64vw;
  height: 64vw;
  max-width: 820px;
  max-height: 820px;
  background: radial-gradient(
    circle,
    rgba(var(--era-accent-rgb), 0.22) 0%,
    rgba(var(--era-accent-rgb), 0.06) 42%,
    transparent 72%
  );
}

.history-backdrop__glow--bottom {
  bottom: -22vh;
  left: -10vw;
  width: 60vw;
  height: 60vw;
  max-width: 780px;
  max-height: 780px;
  background: radial-gradient(
    circle,
    rgba(var(--era-accent-rgb), 0.16) 0%,
    rgba(var(--era-accent-rgb), 0.04) 44%,
    transparent 72%
  );
}

.history-backdrop__veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(6, 8, 12, 0.76) 0%,
    rgba(6, 8, 12, 0.62) 45%,
    rgba(6, 8, 12, 0.92) 100%
  );
}

.history-shell {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1220px;
  margin: 0 auto;
  padding: clamp(24px, 4vh, 40px) clamp(20px, 4vw, 48px) 64px;
}

.history-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: clamp(28px, 5vh, 48px);
}

.history-topbar__left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.history-mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--stroke);
  border-radius: 999px;
  background: rgba(12, 16, 23, 0.72);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.mode-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.25s ease,
    color 0.25s ease,
    box-shadow 0.25s ease;
}

.mode-tab:hover {
  color: #fff;
}

.mode-tab[aria-selected='true'] {
  background: rgba(var(--era-accent-rgb), 0.22);
  color: #fff;
  box-shadow: inset 0 0 0 1px rgba(var(--era-accent-rgb), 0.55);
}

.history-hero--atlas {
  margin-bottom: 24px;
}

.country-modal-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}

.country-modal-keywords li {
  padding: 5px 12px;
  border: 1px solid rgba(var(--detail-accent-rgb), 0.35);
  border-radius: 999px;
  background: rgba(var(--detail-accent-rgb), 0.12);
  color: rgba(255, 255, 255, 0.9);
  font-size: 0.76rem;
}

.country-stage-highlight {
  display: inline-block;
  margin-top: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(var(--detail-accent-rgb), 0.14);
  color: var(--detail-accent);
  font-size: 0.74rem;
  font-weight: 500;
}

.history-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border: 1px solid var(--stroke);
  border-radius: 999px;
  background: rgba(14, 18, 24, 0.66);
  color: var(--text);
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease,
    transform 0.25s ease;
}

.history-back:hover {
  border-color: rgba(255, 255, 255, 0.32);
  background: rgba(255, 255, 255, 0.1);
  transform: translateX(-2px);
}

.phase-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.phase-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border: 1px solid var(--stroke);
  border-radius: 999px;
  background: rgba(14, 18, 24, 0.56);
  color: var(--muted);
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  transition:
    color 0.25s ease,
    border-color 0.25s ease,
    background-color 0.25s ease;
}

.phase-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pill-accent, var(--era-accent));
  box-shadow: 0 0 10px var(--pill-accent, var(--era-accent));
}

.phase-pill:hover {
  color: var(--text);
  border-color: rgba(255, 255, 255, 0.28);
}

.phase-pill[aria-pressed='true'] {
  border-color: rgba(var(--era-accent-rgb), 0.65);
  background: rgba(var(--era-accent-rgb), 0.16);
  color: #fff;
}

.history-hero {
  margin-bottom: clamp(40px, 6vh, 64px);
}

.history-hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  color: var(--era-accent);
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  transition: color 0.5s ease;
}

.history-hero__title {
  margin: 0 0 14px;
  font-size: clamp(2.1rem, 4.6vw, 3.6rem);
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.03em;
}

.history-hero__subtitle {
  max-width: 760px;
  margin: 0 0 28px;
  color: var(--muted);
  font-size: clamp(0.95rem, 1.3vw, 1.06rem);
  line-height: 1.75;
}

/* Macro horizontal timeline rail */
.macro-rail {
  padding: 18px 22px 22px;
  border: 1px solid var(--stroke);
  border-radius: 22px;
  background: var(--glass);
  -webkit-backdrop-filter: blur(22px);
  backdrop-filter: blur(22px);
  box-shadow: 0 22px 60px -30px rgba(0, 0, 0, 0.8);
}

.macro-rail__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 16px;
  font-size: 0.78rem;
  color: var(--muted);
}

.macro-rail__label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.macro-rail__span {
  color: var(--soft);
  font-variant-numeric: tabular-nums;
}

.macro-rail__track {
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.macro-rail__segment {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.macro-rail__segment-bar {
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--seg-accent), rgba(255, 255, 255, 0.25));
  opacity: 0.85;
}

.macro-rail__segment-label {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--seg-accent);
  letter-spacing: 0.04em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.macro-rail__nodes {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.rail-node {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 6px 4px;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    color 0.2s ease,
    transform 0.2s ease;
}

.rail-node__dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid var(--node-accent);
  background: #0b0f15;
  transition:
    transform 0.25s ease,
    background-color 0.25s ease,
    box-shadow 0.25s ease;
}

.rail-node__order {
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}

.rail-node:hover,
.rail-node.is-active {
  color: #fff;
  transform: translateY(-2px);
}

.rail-node:hover .rail-node__dot,
.rail-node.is-active .rail-node__dot {
  background: var(--node-accent);
  box-shadow: 0 0 14px var(--node-accent);
  transform: scale(1.22);
}

.rail-node__tooltip {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 50%;
  z-index: 12;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 152px;
  padding: 8px 11px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 12px;
  background: rgba(11, 15, 22, 0.94);
  color: #fff;
  font-size: 0.75rem;
  text-align: center;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, 6px);
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.6);
}

.rail-node__tooltip span {
  color: var(--muted);
  font-size: 0.7rem;
}

.rail-node:hover .rail-node__tooltip,
.rail-node:focus-visible .rail-node__tooltip {
  opacity: 1;
  transform: translate(-50%, 0);
}

/* Segmented timeline */
.timeline-main {
  display: flex;
  flex-direction: column;
  gap: clamp(44px, 7vh, 72px);
}

.phase-section {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.phase-header {
  padding-bottom: 18px;
  border-bottom: 1px solid rgba(var(--phase-accent-rgb), 0.25);
}

.phase-header__badge {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.phase-header__order {
  padding: 4px 11px;
  border-radius: 999px;
  background: rgba(var(--phase-accent-rgb), 0.16);
  border: 1px solid rgba(var(--phase-accent-rgb), 0.45);
  color: var(--phase-accent);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.phase-header__span {
  color: var(--muted);
  font-size: 0.84rem;
  font-variant-numeric: tabular-nums;
}

.phase-header__titles {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 8px;
}

.phase-header__titles h2 {
  margin: 0;
  font-size: clamp(1.45rem, 2.5vw, 2rem);
  font-weight: 700;
  letter-spacing: -0.02em;
}

.phase-header__en {
  color: var(--soft);
  font-size: 0.82rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.phase-header__desc {
  max-width: 760px;
  margin: 0;
  color: var(--muted);
  font-size: 0.92rem;
  line-height: 1.7;
}

.era-list {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.era-list__spine {
  position: absolute;
  top: 26px;
  bottom: 26px;
  left: 190px;
  width: 2px;
  background: linear-gradient(
    180deg,
    rgba(var(--phase-accent-rgb), 0.65),
    rgba(255, 255, 255, 0.12)
  );
}

.era-row {
  position: relative;
  display: grid;
  grid-template-columns: 170px 42px minmax(0, 1fr);
  align-items: stretch;
  gap: 0;
}

.era-row__rail {
  grid-column: 1 / 3;
  display: grid;
  grid-template-columns: 170px 42px;
  align-items: flex-start;
  padding-top: 24px;
}

.era-row__time {
  grid-column: 1;
  grid-row: 1;
  padding-right: 16px;
  text-align: right;
  color: var(--card-accent);
  font-size: 0.86rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}

.era-row__node {
  grid-column: 2;
  grid-row: 1;
  justify-self: center;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgba(var(--card-accent-rgb), 0.16);
  border: 1px solid rgba(var(--card-accent-rgb), 0.65);
  box-shadow: 0 0 18px rgba(var(--card-accent-rgb), 0.35);
}

.era-row__node-core {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--card-accent);
}

.era-card {
  grid-column: 3;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  margin-left: 14px;
  padding: 22px 26px;
  border: 1px solid var(--stroke);
  border-radius: 22px;
  background: var(--glass);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
  transition:
    transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.3s ease,
    background-color 0.3s ease,
    box-shadow 0.3s ease;
}

.era-card::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  border-radius: 22px 0 0 22px;
  background: var(--card-accent);
  opacity: 0.55;
  transition: opacity 0.3s ease;
}

.era-card:hover,
.era-row.is-highlighted .era-card {
  transform: translateY(-3px);
  border-color: rgba(var(--card-accent-rgb), 0.55);
  background: rgba(18, 22, 30, 0.82);
  box-shadow:
    0 24px 54px -26px rgba(0, 0, 0, 0.85),
    0 0 0 1px rgba(var(--card-accent-rgb), 0.2);
}

.era-card:hover::before,
.era-row.is-highlighted .era-card::before {
  opacity: 1;
}

.era-card:focus-visible {
  outline: 2px solid var(--card-accent);
  outline-offset: 3px;
}

.era-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.era-card__order {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 24px;
  padding: 0 8px;
  border-radius: 8px;
  background: rgba(var(--card-accent-rgb), 0.16);
  color: var(--card-accent);
  font-size: 0.76rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.era-card__mobile-time {
  display: none;
  color: var(--card-accent);
  font-size: 0.82rem;
  font-weight: 600;
}

.era-card__duration {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--soft);
  font-size: 0.78rem;
}

.era-card__heading h3 {
  margin: 0 0 4px;
  font-size: clamp(1.18rem, 1.8vw, 1.42rem);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.015em;
}

.era-card__en {
  margin: 0;
  color: var(--soft);
  font-size: 0.78rem;
  letter-spacing: 0.06em;
}

.era-card__summary {
  margin: 0;
  color: var(--muted);
  font-size: 0.93rem;
  line-height: 1.72;
}

.era-card__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 6px;
}

.era-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.era-card__tags li {
  padding: 4px 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: rgba(235, 240, 248, 0.76);
  font-size: 0.74rem;
}

.era-card__cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--card-accent);
  font-size: 0.84rem;
  font-weight: 600;
  transition: transform 0.25s ease;
}

.era-card:hover .era-card__cta {
  transform: translateX(4px);
}

.history-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 64px;
  padding-top: 24px;
  border-top: 1px solid var(--stroke);
}

.history-footer__note {
  margin: 0;
  color: var(--soft);
  font-size: 0.8rem;
  letter-spacing: 0.08em;
}

/* Detail Modal Overlay */
.detail-overlay {
  position: fixed;
  z-index: 60;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(12px, 2.5vw, 28px);
  background: rgba(4, 6, 10, 0.78);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.detail-sheet {
  position: relative;
  width: 100%;
  max-width: 920px;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  border: 1px solid rgba(var(--detail-accent-rgb), 0.28);
  border-radius: 28px;
  background:
    radial-gradient(
      circle at 88% 0%,
      rgba(var(--detail-accent-rgb), 0.15) 0%,
      transparent 44%
    ),
    rgba(11, 14, 20, 0.95);
  box-shadow: 0 36px 90px -24px rgba(0, 0, 0, 0.9);
  scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
  scrollbar-width: thin;
}

/* Vertical timeline era rail (fixed scrollbar with all era nodes) */
.timeline-rail {
  position: fixed;
  top: 50%;
  right: clamp(10px, 1.8vw, 24px);
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  width: 26px;
  transform: translateY(-50%);
  pointer-events: none;
}

.timeline-rail__body {
  position: relative;
  width: 100%;
}

.timeline-rail__edge {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-right: -3px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 50%;
  background: rgba(11, 14, 20, 0.84);
  color: var(--muted);
  cursor: pointer;
  pointer-events: auto;
  transition:
    color 0.18s ease,
    border-color 0.18s ease,
    background-color 0.18s ease,
    box-shadow 0.18s ease,
    opacity 0.18s ease;
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}

.timeline-rail__edge:focus-visible {
  outline: none;
}

.timeline-rail__edge:not(:disabled):hover,
.timeline-rail__edge:not(:disabled):focus-visible {
  border-color: rgba(var(--rail-accent-rgb), 0.7);
  background: rgba(var(--rail-accent-rgb), 0.16);
  color: #fff;
  box-shadow: 0 0 12px rgba(var(--rail-accent-rgb), 0.42);
}

.timeline-rail__edge:not(:disabled):hover .timeline-rail__label,
.timeline-rail__edge:not(:disabled):focus-visible .timeline-rail__label {
  border-color: rgba(var(--rail-accent-rgb), 0.48);
  opacity: 1;
  transform: translateY(-50%);
}

.timeline-rail__edge:disabled {
  opacity: 0.32;
  cursor: default;
}

.timeline-rail__track {
  position: absolute;
  top: 12px;
  right: 8px;
  bottom: 12px;
  width: 2px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
}

.timeline-rail__fill {
  display: block;
  width: 100%;
  height: 0;
  border-radius: inherit;
  background: linear-gradient(
    180deg,
    rgba(var(--rail-accent-rgb), 0.35),
    var(--rail-accent)
  );
  transition: height 0.24s ease;
}

.timeline-rail__nodes {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  width: 100%;
}

.timeline-rail__node {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  height: clamp(22px, 3.4vh, 28px);
  padding: 0 5px 0 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}

.timeline-rail__node:focus-visible {
  outline: none;
}

.timeline-rail__dot {
  flex: none;
  width: 8px;
  height: 8px;
  border: 1px solid rgba(255, 255, 255, 0.48);
  border-radius: 50%;
  background: #0b0e14;
  transition:
    transform 0.18s ease,
    background-color 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.timeline-rail__node:hover .timeline-rail__dot,
.timeline-rail__node:focus-visible .timeline-rail__dot {
  border-color: var(--node-accent);
  background: rgba(var(--node-accent-rgb), 0.35);
}

.timeline-rail__node.is-active .timeline-rail__dot {
  border-color: var(--node-accent);
  background: var(--node-accent);
  box-shadow:
    0 0 0 4px rgba(var(--node-accent-rgb), 0.18),
    0 0 14px rgba(var(--node-accent-rgb), 0.65);
  transform: scale(1.35);
}

.timeline-rail__label {
  position: absolute;
  top: 50%;
  right: calc(100% + 10px);
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(11, 14, 20, 0.88);
  color: var(--soft);
  line-height: 1;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transform: translateY(-50%) translateX(6px);
  transition:
    opacity 0.18s ease,
    transform 0.18s ease,
    color 0.18s ease,
    border-color 0.18s ease;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.timeline-rail__label strong {
  color: #fff;
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.03em;
}

.timeline-rail__label small {
  color: var(--muted);
  font-size: 0.65rem;
  font-weight: 400;
}

.timeline-rail__node.is-active .timeline-rail__label,
.timeline-rail__node:hover .timeline-rail__label,
.timeline-rail__node:focus-visible .timeline-rail__label {
  border-color: rgba(var(--node-accent-rgb), 0.48);
  opacity: 1;
  transform: translateY(-50%);
}

/* Vertical detail section rail (scrollbar with current section node) */
.detail-rail {
  position: absolute;
  top: 50%;
  right: calc(max(clamp(12px, 2.5vw, 28px), (100vw - 920px) / 2) + 14px);
  z-index: 7;
  width: 24px;
  transform: translateY(-50%);
  pointer-events: none;
}

.detail-rail__track {
  position: absolute;
  top: 13px;
  right: 7px;
  bottom: 13px;
  width: 2px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
}

.detail-rail__fill {
  display: block;
  width: 100%;
  height: 0;
  border-radius: inherit;
  background: linear-gradient(
    180deg,
    rgba(var(--detail-accent-rgb), 0.35),
    var(--detail-accent)
  );
  transition: height 0.24s ease;
}

.detail-rail__nodes {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  width: 100%;
}

.detail-rail__node {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  height: 26px;
  padding: 0 4px 0 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}

.detail-rail__node:focus-visible {
  outline: none;
}

.detail-rail__dot {
  flex: none;
  width: 8px;
  height: 8px;
  border: 1px solid rgba(255, 255, 255, 0.48);
  border-radius: 50%;
  background: #0b0e14;
  transition:
    transform 0.18s ease,
    background-color 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.detail-rail__node:hover .detail-rail__dot {
  border-color: rgba(var(--detail-accent-rgb), 0.85);
}

.detail-rail__node.is-active .detail-rail__dot {
  border-color: var(--detail-accent);
  background: var(--detail-accent);
  box-shadow:
    0 0 0 4px rgba(var(--detail-accent-rgb), 0.16),
    0 0 14px rgba(var(--detail-accent-rgb), 0.65);
  transform: scale(1.35);
}

.detail-rail__label {
  position: absolute;
  top: 50%;
  right: calc(100% + 8px);
  padding: 4px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(11, 14, 20, 0.88);
  color: var(--soft);
  font-size: 0.7rem;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.04em;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transform: translateY(-50%) translateX(6px);
  transition:
    opacity 0.18s ease,
    transform 0.18s ease,
    color 0.18s ease,
    border-color 0.18s ease;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.detail-rail__node.is-active .detail-rail__label,
.detail-rail__node:hover .detail-rail__label,
.detail-rail__node:focus-visible .detail-rail__label {
  border-color: rgba(var(--detail-accent-rgb), 0.42);
  color: #fff;
  opacity: 1;
  transform: translateY(-50%);
}

.detail-sheet__topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px clamp(18px, 3vw, 32px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(11, 14, 20, 0.86);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}

.detail-close {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border: 1px solid var(--stroke);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text);
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.detail-close:hover {
  border-color: rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.1);
}

.detail-sheet__pager {
  display: flex;
  align-items: center;
  gap: 12px;
}

.detail-sheet__counter {
  color: var(--muted);
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}

.detail-sheet__arrows {
  display: flex;
  align-items: center;
  gap: 6px;
}

.detail-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--stroke);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    opacity 0.2s ease;
}

.detail-arrow:hover:not(:disabled) {
  border-color: rgba(var(--detail-accent-rgb), 0.65);
  background: rgba(var(--detail-accent-rgb), 0.16);
}

.detail-arrow:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.detail-arrow--close {
  margin-left: 4px;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 30px;
  padding: clamp(24px, 4vw, 40px) clamp(20px, 4vw, 40px) 40px;
}

.detail-hero {
  position: relative;
}

.detail-hero__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 310px);
  align-items: center;
  gap: 24px;
}

.detail-hero__copy {
  position: relative;
  z-index: 1;
  min-width: 0;
}

.detail-media-card {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(var(--detail-accent-rgb), 0.36);
  border-radius: 18px;
  background: #0a0d13;
  color: #fff;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 18px 40px -22px rgba(0, 0, 0, 0.85);
  transition:
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.3s ease,
    box-shadow 0.3s ease;
}

.detail-media-card:hover,
.detail-media-card.is-playing {
  transform: translateY(-3px) scale(1.015);
  border-color: rgba(var(--detail-accent-rgb), 0.85);
  box-shadow:
    0 24px 50px -22px rgba(0, 0, 0, 0.9),
    0 0 26px -4px rgba(var(--detail-accent-rgb), 0.45);
}

.detail-media-card:focus-visible {
  outline: 2px solid var(--detail-accent);
  outline-offset: 3px;
}

.detail-media-card__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
}

.detail-media-card:hover .detail-media-card__image,
.detail-media-card.is-playing .detail-media-card__image {
  transform: scale(1.07);
}

.detail-media-card__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(6, 9, 14, 0.22) 0%,
    rgba(6, 9, 14, 0.14) 38%,
    rgba(6, 9, 14, 0.88) 100%
  );
  pointer-events: none;
}

.detail-media-card__badge {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  background: rgba(8, 12, 18, 0.72);
  color: rgba(244, 247, 252, 0.92);
  font-size: 0.72rem;
  font-weight: 600;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease,
    color 0.25s ease;
}

.detail-media-card.is-playing .detail-media-card__badge {
  border-color: rgba(var(--detail-accent-rgb), 0.75);
  background: rgba(var(--detail-accent-rgb), 0.24);
  color: #fff;
}

.sound-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 11px;
}

.sound-eq i {
  display: block;
  width: 2.5px;
  height: 4px;
  border-radius: 999px;
  background: var(--detail-accent);
  animation: eqBounce 0.75s ease-in-out infinite alternate;
}

.sound-eq i:nth-child(2) {
  animation-delay: 0.16s;
}

.sound-eq i:nth-child(3) {
  animation-delay: 0.34s;
}

.sound-eq i:nth-child(4) {
  animation-delay: 0.52s;
}

@keyframes eqBounce {
  0% {
    height: 3px;
  }
  100% {
    height: 11px;
  }
}

.detail-media-card__caption {
  position: absolute;
  right: 12px;
  bottom: 10px;
  left: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail-media-card__caption strong {
  color: #fff;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.3;
}

.detail-media-card__caption span {
  color: rgba(235, 240, 248, 0.76);
  font-size: 0.72rem;
  line-height: 1.35;
}

.detail-hero__watermark {
  position: absolute;
  top: -12px;
  right: 0;
  color: rgba(var(--detail-accent-rgb), 0.12);
  font-size: clamp(4.2rem, 9vw, 6.8rem);
  font-weight: 800;
  line-height: 0.9;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  user-select: none;
}

.detail-hero__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.detail-badge {
  padding: 5px 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--muted);
  font-size: 0.76rem;
  font-weight: 500;
}

.detail-badge--phase {
  border-color: rgba(var(--detail-accent-rgb), 0.45);
  background: rgba(var(--detail-accent-rgb), 0.14);
  color: var(--detail-accent);
  font-weight: 600;
}

.detail-hero__title {
  margin: 0 0 6px;
  font-size: clamp(1.8rem, 3.6vw, 2.6rem);
  font-weight: 700;
  line-height: 1.18;
  letter-spacing: -0.025em;
}

.detail-hero__en {
  margin: 0 0 8px;
  color: var(--detail-accent);
  font-size: 0.92rem;
  letter-spacing: 0.06em;
}

.detail-hero__scale {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
}

.detail-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.metric-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.035);
}

.metric-card__label {
  color: var(--soft);
  font-size: 0.74rem;
}

.metric-card__value {
  color: #fff;
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.4;
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-section__title {
  margin: 0;
  color: #fff;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.detail-overview {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-overview p {
  margin: 0;
  color: rgba(235, 240, 248, 0.84);
  font-size: 0.96rem;
  line-height: 1.85;
}

.sub-timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 4px 0 4px 22px;
  list-style: none;
}

.sub-timeline::before {
  content: '';
  position: absolute;
  top: 12px;
  bottom: 12px;
  left: 5px;
  width: 2px;
  background: linear-gradient(
    180deg,
    rgba(var(--detail-accent-rgb), 0.75),
    rgba(255, 255, 255, 0.12)
  );
}

.sub-timeline__item {
  position: relative;
  padding: 14px 18px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.03);
}

.sub-timeline__dot {
  position: absolute;
  top: 20px;
  left: -22px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--detail-accent);
  background: #0b0e14;
  box-shadow: 0 0 10px rgba(var(--detail-accent-rgb), 0.6);
}

.sub-timeline__time {
  display: inline-block;
  margin-bottom: 4px;
  color: var(--detail-accent);
  font-size: 0.78rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.sub-timeline__content h4 {
  margin: 0 0 4px;
  font-size: 0.98rem;
  font-weight: 600;
  color: #fff;
}

.sub-timeline__content p {
  margin: 0;
  color: var(--muted);
  font-size: 0.88rem;
  line-height: 1.65;
}

.detail-turning {
  padding: 20px 22px;
  border: 1px solid rgba(var(--detail-accent-rgb), 0.35);
  border-radius: 18px;
  background: linear-gradient(
    135deg,
    rgba(var(--detail-accent-rgb), 0.12),
    rgba(255, 255, 255, 0.02)
  );
}

.detail-turning__eyebrow {
  margin: 0 0 6px;
  color: var(--detail-accent);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.detail-turning h3 {
  margin: 0 0 8px;
  font-size: 1.08rem;
}

.detail-turning p {
  margin: 0;
  color: rgba(235, 240, 248, 0.84);
  font-size: 0.92rem;
  line-height: 1.72;
}

.detail-quote {
  margin: 0;
  padding: 14px 20px;
  border-left: 3px solid var(--detail-accent);
  background: rgba(255, 255, 255, 0.025);
  border-radius: 0 14px 14px 0;
}

.detail-quote p {
  margin: 0 0 6px;
  color: rgba(244, 247, 252, 0.9);
  font-size: 0.96rem;
  line-height: 1.7;
  font-style: italic;
}

.detail-quote footer {
  color: var(--soft);
  font-size: 0.82rem;
}

.detail-footer-nav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.era-nav-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 16px 18px;
  border: 1px solid var(--stroke);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease,
    transform 0.25s ease;
}

.era-nav-card:hover:not(.era-nav-card--empty) {
  border-color: rgba(var(--detail-accent-rgb), 0.5);
  background: rgba(var(--detail-accent-rgb), 0.1);
  transform: translateY(-2px);
}

.era-nav-card--next {
  align-items: flex-end;
  text-align: right;
}

.era-nav-card--empty {
  cursor: default;
  opacity: 0.55;
}

.era-nav-card__dir {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--detail-accent);
  font-size: 0.75rem;
  font-weight: 600;
}

.era-nav-card strong {
  font-size: 0.98rem;
  line-height: 1.35;
}

.era-nav-card__time {
  color: var(--soft);
  font-size: 0.78rem;
}

.detail-modal-enter-active,
.detail-modal-leave-active {
  transition: opacity 0.28s ease;
}

.detail-modal-enter-active .detail-sheet,
.detail-modal-leave-active .detail-sheet {
  transition:
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.28s ease;
}

.detail-modal-enter-from,
.detail-modal-leave-to {
  opacity: 0;
}

.detail-modal-enter-from .detail-sheet,
.detail-modal-leave-to .detail-sheet {
  opacity: 0;
  transform: translateY(18px) scale(0.98);
}

@media (max-width: 900px) {
  .macro-rail__track {
    flex-direction: column;
    gap: 14px;
  }

  .macro-rail__nodes {
    justify-content: flex-start;
    flex-wrap: wrap;
    gap: 12px;
  }

  .detail-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .detail-hero__grid {
    grid-template-columns: 1fr;
  }

  .detail-media-card {
    max-width: 380px;
  }
}

@media (max-width: 760px) {
  .era-list__spine {
    left: 11px;
  }

  .era-row {
    grid-template-columns: 24px minmax(0, 1fr);
  }

  .era-row__rail {
    grid-column: 1;
    grid-template-columns: 24px;
    padding-top: 22px;
  }

  .era-row__time {
    display: none;
  }

  .era-row__node {
    grid-column: 1;
  }

  .era-card {
    grid-column: 2;
    margin-left: 12px;
    padding: 18px;
  }

  .era-card__mobile-time {
    display: inline-block;
  }

  .detail-footer-nav {
    grid-template-columns: 1fr;
  }

  .era-nav-card--next {
    align-items: flex-start;
    text-align: left;
  }

  .timeline-rail {
    right: 6px;
    width: 20px;
  }

  .timeline-rail__edge {
    width: 20px;
    height: 20px;
    margin-right: -3px;
  }

  .timeline-rail__track {
    right: 6px;
  }

  .timeline-rail__node {
    padding-right: 3px;
  }

  .timeline-rail__label {
    display: none;
  }

  .detail-rail {
    right: 6px;
    width: 22px;
  }

  .detail-body {
    padding-right: 34px;
  }

  .detail-rail__label {
    display: none;
  }
}

:global(:root[data-device='mobile']) .history-backdrop__photo {
  filter: brightness(0.24) saturate(0.75);
  transform: none;
}

:global(:root[data-device='mobile']) .history-back,
:global(:root[data-device='mobile']) .phase-pill,
:global(:root[data-device='mobile']) .macro-rail,
:global(:root[data-device='mobile']) .timeline-rail__edge,
:global(:root[data-device='mobile']) .timeline-rail__label,
:global(:root[data-device='mobile']) .era-card,
:global(:root[data-device='mobile']) .detail-overlay,
:global(:root[data-device='mobile']) .detail-sheet__topbar,
:global(:root[data-device='mobile']) .detail-media-card__badge {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

:global(:root[data-device='mobile']) .history-back,
:global(:root[data-device='mobile']) .phase-pill {
  background: rgba(14, 18, 26, 0.92);
}

:global(:root[data-device='mobile']) .macro-rail,
:global(:root[data-device='mobile']) .era-card {
  background: rgba(13, 17, 24, 0.92);
}

:global(:root[data-device='mobile']) .detail-overlay {
  background: rgba(4, 6, 10, 0.92);
}

:global(:root[data-device='mobile']) .detail-sheet__topbar {
  background: rgba(11, 14, 20, 0.98);
}

:global(:root[data-device='mobile']) .era-row {
  content-visibility: auto;
  contain-intrinsic-size: auto 240px;
}

@media (prefers-reduced-motion: reduce) {
  .history-backdrop__glow,
  .era-card,
  .timeline-rail__edge,
  .timeline-rail__fill,
  .timeline-rail__dot,
  .timeline-rail__label,
  .detail-rail__fill,
  .detail-rail__dot,
  .detail-rail__label,
  .detail-modal-enter-active,
  .detail-modal-leave-active,
  .detail-modal-enter-active .detail-sheet,
  .detail-modal-leave-active .detail-sheet {
    transition-duration: 0.01ms !important;
  }
}
</style>
