<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Globe2,
  Newspaper,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-vue-next'

type NewsFilter = 'all' | 'world' | 'geopolitics' | 'trending'

interface WorldNewsItem {
  id: string
  category: 'world' | 'geopolitics' | 'trending'
  source: string
  title: string
  summary?: string
  url: string
  imageUrl?: string
  publishedAt?: string
  hotScore?: string
  tag?: string
}

interface WorldNewsPayload {
  updatedAt: string
  sources: {
    id: 'world' | 'geopolitics' | 'trending'
    label: string
    ok: boolean
    count: number
  }[]
  items: WorldNewsItem[]
}

const emit = defineEmits<{
  back: []
}>()

const payload = ref<WorldNewsPayload | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const errorMessage = ref('')
const activeFilter = ref<NewsFilter>('all')
const searchQuery = ref('')
const currentPage = ref(1)
const failedImageIds = ref<Set<string>>(new Set())
const activeSlide = ref(0)
const carouselPaused = ref(false)

const PAGE_SIZE = 6
const CAROUSEL_COUNT = 5
const CAROUSEL_INTERVAL_MS = 10000

let activeController: AbortController | null = null
let carouselTimer: number | null = null
let disposed = false

const filterTabs: readonly { id: NewsFilter; label: string }[] = [
  { id: 'all', label: '全部国际' },
  { id: 'world', label: '国际聚焦' },
  { id: 'geopolitics', label: '地缘防务' },
  { id: 'trending', label: '全球热议' },
]

const updatedTimeText = computed(() => {
  const ts = payload.value?.updatedAt
  if (!ts) return '同步中'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('zh-CN', { hour12: false })
})

const onlineSourcesCount = computed(() => {
  const list = payload.value?.sources ?? []
  return list.filter((s) => s.ok).length
})

const filteredItems = computed<WorldNewsItem[]>(() => {
  const items = payload.value?.items ?? []
  const q = searchQuery.value.trim().toLowerCase()
  return items.filter((item) => {
    if (activeFilter.value !== 'all' && item.category !== activeFilter.value) return false
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      (item.summary?.toLowerCase().includes(q) ?? false) ||
      item.source.toLowerCase().includes(q)
    )
  })
})

const leadStories = computed<WorldNewsItem[]>(() => {
  if (searchQuery.value.trim() || currentPage.value > 1) return []
  return filteredItems.value.slice(0, CAROUSEL_COUNT)
})

const currentLeadStory = computed<WorldNewsItem | null>(() => {
  if (leadStories.value.length === 0) return null
  return leadStories.value[activeSlide.value % leadStories.value.length] ?? leadStories.value[0] ?? null
})

const gridPool = computed<WorldNewsItem[]>(() => {
  if (leadStories.value.length > 0) {
    return filteredItems.value.slice(leadStories.value.length)
  }
  return filteredItems.value
})

const totalPages = computed(() => Math.max(1, Math.ceil(gridPool.value.length / PAGE_SIZE)))

const pagedItems = computed<WorldNewsItem[]>(() => {
  const safePage = Math.min(currentPage.value, totalPages.value)
  const start = (safePage - 1) * PAGE_SIZE
  return gridPool.value.slice(start, start + PAGE_SIZE)
})

const pageNumbers = computed<(number | 'ellipsis')[]>(() => {
  const total = totalPages.value
  const cur = currentPage.value
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1)
  }
  const pages: (number | 'ellipsis')[] = [1]
  const start = Math.max(2, cur - 1)
  const end = Math.min(total - 1, cur + 1)
  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push('ellipsis')
  pages.push(total)
  return pages
})

watch([activeFilter, searchQuery], () => {
  currentPage.value = 1
  activeSlide.value = 0
  restartCarouselTimer()
})

watch(leadStories, (stories) => {
  if (activeSlide.value >= stories.length) {
    activeSlide.value = 0
  }
})

watch(totalPages, (nextTotal) => {
  if (currentPage.value > nextTotal) {
    currentPage.value = nextTotal
  }
})

function nextSlide() {
  const count = leadStories.value.length
  if (count <= 1) return
  activeSlide.value = (activeSlide.value + 1) % count
  restartCarouselTimer()
}

function prevSlide() {
  const count = leadStories.value.length
  if (count <= 1) return
  activeSlide.value = (activeSlide.value - 1 + count) % count
  restartCarouselTimer()
}

function goToSlide(index: number) {
  const count = leadStories.value.length
  if (count === 0) return
  activeSlide.value = Math.min(Math.max(0, index), count - 1)
  restartCarouselTimer()
}

function stopCarouselTimer() {
  if (carouselTimer !== null) {
    window.clearInterval(carouselTimer)
    carouselTimer = null
  }
}

function restartCarouselTimer() {
  stopCarouselTimer()
  carouselTimer = window.setInterval(() => {
    if (carouselPaused.value || document.hidden) return
    const count = leadStories.value.length
    if (count > 1) {
      activeSlide.value = (activeSlide.value + 1) % count
    }
  }, CAROUSEL_INTERVAL_MS)
}

function tabCount(id: NewsFilter): number {
  const items = payload.value?.items ?? []
  if (id === 'all') return items.length
  return items.filter((item) => item.category === id).length
}

function goToPage(page: number) {
  currentPage.value = Math.min(Math.max(1, page), totalPages.value)
}

function markImageFailed(id: string) {
  const next = new Set(failedImageIds.value)
  next.add(id)
  failedImageIds.value = next
}

function formatRelativeTime(raw?: string): string {
  if (!raw) return ''
  const ms = Date.parse(raw)
  if (!Number.isFinite(ms)) return ''
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60000))
  if (diffMin < 2) return '刚刚'
  if (diffMin < 60) return `${diffMin} 分钟前`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr} 小时前`
  const diffDay = Math.round(diffHr / 24)
  if (diffDay <= 7) return `${diffDay} 天前`
  return new Date(ms).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

function categoryIcon(cat: WorldNewsItem['category']) {
  switch (cat) {
    case 'world':
      return Globe2
    case 'geopolitics':
      return ShieldAlert
    case 'trending':
      return Flame
  }
}

async function fetchWorldNews(manual = false) {
  if (disposed) return
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller

  if (manual) refreshing.value = true
  else if (!payload.value) loading.value = true

  const timeoutId = window.setTimeout(() => controller.abort(), 14000)

  try {
    const res = await fetch(`api/world-news${manual ? '?refresh=1' : ''}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = (await res.json()) as WorldNewsPayload
    if (disposed || activeController !== controller) return
    payload.value = json
    errorMessage.value = json.items.length === 0 ? '暂未获取到国际热点新闻，请稍后刷新重试' : ''
  } catch (err) {
    if (disposed || activeController !== controller) return
    errorMessage.value = controller.signal.aborted
      ? '拉取国际新闻超时，请点击刷新重试'
      : err instanceof Error
        ? `暂时无法连接国际新闻源（${err.message}）`
        : '暂时无法连接国际新闻源'
  } finally {
    window.clearTimeout(timeoutId)
    if (!disposed && activeController === controller) {
      loading.value = false
      refreshing.value = false
    }
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && searchQuery.value) {
    searchQuery.value = ''
  }
}

onMounted(() => {
  document.title = '国际热点新闻 · Global News'
  void fetchWorldNews(false)
  restartCarouselTimer()
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  disposed = true
  stopCarouselTimer()
  activeController?.abort()
  window.removeEventListener('keydown', handleKeydown)
  document.title = '光影主题画廊 · 交互视界'
})
</script>

<template>
  <div class="news-page">
    <!-- Ambient Editorial Backdrop -->
    <div class="news-bg" aria-hidden="true">
      <div class="news-bg__orb news-bg__orb--crimson" />
      <div class="news-bg__orb news-bg__orb--amber" />
      <div class="news-bg__grid" />
    </div>

    <!-- Top Sticky Bar (Unified Top-Left Back Button) -->
    <header class="news-topbar">
      <div class="news-topbar__inner">
        <div class="news-topbar__left">
          <button type="button" class="news-back-btn" @click="emit('back')">
            <ArrowLeft :size="16" />
            <span>返回主页</span>
          </button>
          <span class="news-topbar__divider" aria-hidden="true" />
          <div class="news-brand">
            <Newspaper :size="16" class="news-brand__icon" />
            <span>WORLD // GLOBAL NEWS</span>
          </div>
        </div>

        <div class="news-topbar__right">
          <div class="news-status-pill" :class="{ 'is-live': onlineSourcesCount > 0 }">
            <span class="news-status-pill__dot" />
            <span>{{ onlineSourcesCount }}/3 国际源在线</span>
            <span class="news-status-pill__time">更新 {{ updatedTimeText }}</span>
          </div>
          <button
            type="button"
            class="news-refresh-btn"
            :disabled="refreshing"
            @click="fetchWorldNews(true)"
          >
            <RefreshCw :size="15" :class="{ 'is-spinning': refreshing }" />
            <span>{{ refreshing ? '同步中' : '刷新' }}</span>
          </button>
        </div>
      </div>
    </header>

    <main class="news-main">
      <!-- Hero & Controls -->
      <section class="news-hero">
        <div class="news-hero__head">
          <div>
            <div class="news-hero__eyebrow">
              <Globe2 :size="14" />
              <span>BREAKING INTERNATIONAL BRIEFING</span>
            </div>
            <h1 class="news-hero__title">国际热点新闻 · 全球视界</h1>
          </div>

          <div class="news-search-wrap">
            <Search :size="16" class="news-search-wrap__icon" />
            <input
              v-model="searchQuery"
              type="text"
              class="news-search-input"
              placeholder="搜索国家、人物、国际事件关键词..."
              aria-label="搜索国际新闻"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="news-search-clear"
              aria-label="清空搜索"
              @click="searchQuery = ''"
            >
              <X :size="14" />
            </button>
          </div>
        </div>

        <div class="news-tabs" role="tablist" aria-label="国际新闻分类">
          <button
            v-for="tab in filterTabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="news-tab"
            :aria-selected="activeFilter === tab.id"
            :class="{ 'is-active': activeFilter === tab.id }"
            @click="activeFilter = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span v-if="!loading && payload" class="news-tab__count">{{ tabCount(tab.id) }}</span>
          </button>
        </div>
      </section>

      <!-- Error / Empty / Loading -->
      <div v-if="errorMessage && filteredItems.length === 0" class="news-empty">
        <p>{{ errorMessage }}</p>
        <button type="button" class="news-retry-btn" @click="fetchWorldNews(true)">
          <RefreshCw :size="14" />
          <span>重新拉取国际新闻</span>
        </button>
      </div>

      <div v-else-if="loading" class="news-skeleton-grid">
        <div v-for="n in 6" :key="n" class="news-skel-card">
          <div class="news-skel-img" />
          <div class="news-skel-body">
            <div class="news-skel-line news-skel-line--sm" />
            <div class="news-skel-line news-skel-line--lg" />
            <div class="news-skel-line news-skel-line--md" />
          </div>
        </div>
      </div>

      <div v-else-if="filteredItems.length === 0" class="news-empty">
        <p>没有匹配「{{ searchQuery }}」的国际热点新闻。</p>
        <button
          type="button"
          class="news-retry-btn"
          @click="searchQuery = ''; activeFilter = 'all'"
        >
          查看全部国际新闻
        </button>
      </div>

      <template v-else>
        <!-- Featured Lead Headline Carousel -->
        <section
          v-if="currentLeadStory"
          class="news-carousel"
          aria-label="国际焦点头条轮播"
          @mouseenter="carouselPaused = true"
          @mouseleave="carouselPaused = false"
          @focusin="carouselPaused = true"
          @focusout="carouselPaused = false"
        >
          <div class="news-carousel__stage">
            <Transition name="carousel-fade" mode="out-in">
              <a
                :key="currentLeadStory.id"
                :href="currentLeadStory.url"
                target="_blank"
                rel="noopener noreferrer"
                class="news-lead"
              >
                <div class="news-lead__media">
                  <img
                    v-if="currentLeadStory.imageUrl && !failedImageIds.has(currentLeadStory.id)"
                    :src="currentLeadStory.imageUrl"
                    :alt="currentLeadStory.title"
                    referrerpolicy="no-referrer"
                    loading="eager"
                    @error="markImageFailed(currentLeadStory.id)"
                  />
                  <div v-else class="news-fallback-cover">
                    <Globe2 :size="44" />
                  </div>
                  <div class="news-lead__scrim" />
                </div>

                <div class="news-lead__content">
                  <div class="news-lead__badges">
                    <span class="news-badge is-breaking">
                      焦点头条 {{ activeSlide + 1 }}/{{ leadStories.length }}
                    </span>
                    <span class="news-source-pill" :class="`is-${currentLeadStory.category}`">
                      <component :is="categoryIcon(currentLeadStory.category)" :size="12" />
                      <span>{{ currentLeadStory.source }}</span>
                    </span>
                    <span v-if="currentLeadStory.hotScore" class="news-hot-score">
                      热度 {{ currentLeadStory.hotScore }}
                    </span>
                    <span v-if="formatRelativeTime(currentLeadStory.publishedAt)" class="news-time">
                      {{ formatRelativeTime(currentLeadStory.publishedAt) }}
                    </span>
                  </div>

                  <h2 class="news-lead__title">{{ currentLeadStory.title }}</h2>
                  <p v-if="currentLeadStory.summary" class="news-lead__summary">
                    {{ currentLeadStory.summary }}
                  </p>

                  <span class="news-lead__cta">
                    <span>阅读完整报道</span>
                    <ArrowUpRight :size="16" />
                  </span>
                </div>
              </a>
            </Transition>

            <!-- Manual Prev / Next Buttons -->
            <button
              v-if="leadStories.length > 1"
              type="button"
              class="carousel-arrow carousel-arrow--prev"
              aria-label="上一条头条"
              @click.stop.prevent="prevSlide"
            >
              <ChevronLeft :size="20" />
            </button>
            <button
              v-if="leadStories.length > 1"
              type="button"
              class="carousel-arrow carousel-arrow--next"
              aria-label="下一条头条"
              @click.stop.prevent="nextSlide"
            >
              <ChevronRight :size="20" />
            </button>

            <!-- Bottom-Pinned Centered Hover-Switch Thumbnails Inside Carousel -->
            <div
              v-if="leadStories.length > 1"
              class="carousel-thumbs"
              role="tablist"
              aria-label="缩略图切换头条"
            >
              <button
                v-for="(story, idx) in leadStories"
                :key="story.id"
                type="button"
                role="tab"
                class="carousel-thumb"
                :class="{ 'is-active': idx === activeSlide }"
                :aria-selected="idx === activeSlide"
                :aria-label="`切换到第 ${idx + 1} 条头条：${story.title}`"
                :title="story.title"
                @mouseenter="goToSlide(idx)"
                @focus="goToSlide(idx)"
                @click.stop.prevent="goToSlide(idx)"
              >
                <img
                  v-if="story.imageUrl && !failedImageIds.has(story.id)"
                  :src="story.imageUrl"
                  :alt="story.title"
                  referrerpolicy="no-referrer"
                  loading="lazy"
                  @error="markImageFailed(story.id)"
                />
                <span v-else class="carousel-thumb__fallback">
                  <Globe2 :size="16" />
                </span>
                <span class="carousel-thumb__scrim" />
                <span class="carousel-thumb__num">{{ String(idx + 1).padStart(2, '0') }}</span>
              </button>
            </div>
          </div>
        </section>

        <!-- Paginated Photo News Grid -->
        <section class="news-panel" aria-label="国际热点新闻列表">
          <div class="news-grid">
            <a
              v-for="item in pagedItems"
              :key="item.id"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="news-card"
            >
              <div class="news-card__media">
                <img
                  v-if="item.imageUrl && !failedImageIds.has(item.id)"
                  :src="item.imageUrl"
                  :alt="item.title"
                  referrerpolicy="no-referrer"
                  loading="lazy"
                  @error="markImageFailed(item.id)"
                />
                <div v-else class="news-fallback-cover">
                  <Globe2 :size="30" />
                </div>
                <span class="news-card__tag" :class="`is-${item.category}`">
                  <component :is="categoryIcon(item.category)" :size="11" />
                  <span>{{ item.source }}</span>
                </span>
              </div>

              <div class="news-card__body">
                <div class="news-card__meta">
                  <span v-if="item.hotScore" class="news-hot-score">热度 {{ item.hotScore }}</span>
                  <span v-if="formatRelativeTime(item.publishedAt)" class="news-time">
                    {{ formatRelativeTime(item.publishedAt) }}
                  </span>
                </div>
                <h3 class="news-card__title">{{ item.title }}</h3>
                <p v-if="item.summary" class="news-card__summary">{{ item.summary }}</p>
                <div class="news-card__foot">
                  <span>查看详情</span>
                  <ArrowUpRight :size="15" class="news-card__arrow" />
                </div>
              </div>
            </a>
          </div>

          <!-- Pagination Bar -->
          <nav v-if="totalPages > 1" class="news-pagination" aria-label="国际新闻分页">
            <div class="news-pagination__info">
              第 <strong>{{ currentPage }}</strong> / {{ totalPages }} 页 · 共
              {{ filteredItems.length }} 条国际热点
            </div>
            <div class="news-pagination__controls">
              <button
                type="button"
                class="news-page-btn"
                :disabled="currentPage <= 1"
                @click="goToPage(currentPage - 1)"
              >
                <ChevronLeft :size="15" />
                <span>上一页</span>
              </button>

              <div class="news-page-nums">
                <template v-for="(entry, idx) in pageNumbers" :key="`${entry}-${idx}`">
                  <span v-if="entry === 'ellipsis'" class="news-page-ellipsis">…</span>
                  <button
                    v-else
                    type="button"
                    class="news-page-num"
                    :class="{ 'is-active': entry === currentPage }"
                    @click="goToPage(entry)"
                  >
                    {{ entry }}
                  </button>
                </template>
              </div>

              <button
                type="button"
                class="news-page-btn"
                :disabled="currentPage >= totalPages"
                @click="goToPage(currentPage + 1)"
              >
                <span>下一页</span>
                <ChevronRight :size="15" />
              </button>
            </div>
          </nav>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.news-page {
  position: relative;
  height: 100vh;
  height: 100svh;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  background: #0b0508;
  color: #f8eff2;
  font-family:
    'Inter',
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    Roboto,
    sans-serif;
}

.news-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}

.news-bg__orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.3;
}

.news-bg__orb--crimson {
  top: -150px;
  left: 10%;
  width: 560px;
  height: 560px;
  background: radial-gradient(circle, rgba(244, 63, 94, 0.52), transparent 68%);
}

.news-bg__orb--amber {
  top: 22%;
  right: -120px;
  width: 520px;
  height: 520px;
  background: radial-gradient(circle, rgba(251, 146, 60, 0.38), transparent 68%);
}

.news-bg__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 160, 140, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 160, 140, 0.04) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 85% 65% at 50% 18%, #000 30%, transparent 100%);
}

/* Topbar */
.news-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  background: rgba(14, 6, 10, 0.8);
  border-bottom: 1px solid rgba(255, 140, 120, 0.14);
}

.news-topbar__inner {
  max-width: 1320px;
  margin: 0 auto;
  padding: 0.85rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.news-topbar__left,
.news-topbar__right {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.news-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.45rem 0.9rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 224, 255, 0.28);
  background: rgba(12, 34, 68, 0.55);
  color: #dff7ff;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.2s ease;
}

.news-back-btn:hover {
  border-color: rgba(125, 249, 255, 0.72);
  background: rgba(18, 52, 98, 0.82);
  transform: translateX(-2px);
}

.news-topbar__divider {
  width: 1px;
  height: 18px;
  background: rgba(255, 190, 180, 0.22);
}

.news-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #fda4af;
}

.news-brand__icon {
  color: #fb7185;
}

.news-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.36rem 0.8rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 190, 180, 0.18);
  background: rgba(28, 12, 18, 0.65);
  font-size: 0.78rem;
  color: #e2b8c2;
}

.news-status-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
}

.news-status-pill.is-live .news-status-pill__dot {
  background: #fb7185;
  box-shadow: 0 0 10px rgba(251, 113, 133, 0.88);
}

.news-status-pill__time {
  color: #a67c87;
  font-variant-numeric: tabular-nums;
}

.news-refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.42rem 0.85rem;
  border-radius: 999px;
  border: 1px solid rgba(251, 146, 60, 0.36);
  background: rgba(124, 45, 18, 0.32);
  color: #fed7aa;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.news-refresh-btn:hover:not(:disabled) {
  border-color: rgba(251, 191, 36, 0.75);
  background: rgba(154, 52, 18, 0.48);
}

.news-refresh-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.is-spinning {
  animation: news-spin 0.9s linear infinite;
}

@keyframes news-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Main */
.news-main {
  position: relative;
  z-index: 1;
  max-width: 1320px;
  margin: 0 auto;
  padding: 1.8rem 1.5rem 3.8rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.news-hero {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.news-hero__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.news-hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  border: 1px solid rgba(251, 113, 133, 0.32);
  background: rgba(88, 18, 34, 0.5);
  color: #fda4af;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.15em;
  margin-bottom: 0.55rem;
}

.news-hero__title {
  margin: 0;
  font-size: clamp(1.85rem, 3.8vw, 2.75rem);
  font-weight: 800;
  letter-spacing: -0.025em;
  line-height: 1.12;
  background: linear-gradient(100deg, #ffffff 0%, #fecdd3 52%, #fdba74 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.news-search-wrap {
  position: relative;
  width: min(360px, 100%);
}

.news-search-wrap__icon {
  position: absolute;
  left: 0.9rem;
  top: 50%;
  transform: translateY(-50%);
  color: #e0919f;
  pointer-events: none;
}

.news-search-input {
  width: 100%;
  padding: 0.68rem 2.3rem 0.68rem 2.45rem;
  border-radius: 12px;
  border: 1px solid rgba(251, 113, 133, 0.24);
  background: rgba(24, 10, 16, 0.78);
  color: #fff1f2;
  font-size: 0.88rem;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.news-search-input::placeholder {
  color: #9e7480;
}

.news-search-input:focus {
  border-color: rgba(251, 146, 60, 0.72);
  box-shadow: 0 0 0 3px rgba(251, 113, 133, 0.14);
}

.news-search-clear {
  position: absolute;
  right: 0.65rem;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  color: #ffe4e6;
  cursor: pointer;
}

.news-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.news-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  padding: 0.38rem 0.82rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 190, 180, 0.18);
  background: rgba(24, 10, 16, 0.65);
  color: #dfb7c2;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.news-tab:hover {
  border-color: rgba(251, 113, 133, 0.55);
  color: #fff;
}

.news-tab.is-active {
  border-color: rgba(251, 146, 60, 0.82);
  background: linear-gradient(135deg, rgba(159, 18, 57, 0.78), rgba(180, 83, 9, 0.62));
  color: #fff;
}

.news-tab__count {
  padding: 0.04rem 0.4rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
}

/* Featured Lead Story Carousel */
.news-carousel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.news-carousel__stage {
  position: relative;
  border-radius: 22px;
}

.news-lead {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  min-height: 336px;
  border-radius: 22px;
  overflow: hidden;
  border: 1px solid rgba(251, 113, 133, 0.24);
  background: linear-gradient(150deg, rgba(30, 12, 20, 0.9), rgba(14, 6, 10, 0.95));
  color: inherit;
  text-decoration: none;
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.5);
  transition: border-color 0.24s ease;
}

.news-lead:hover {
  border-color: rgba(251, 191, 36, 0.62);
}

.carousel-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid rgba(255, 210, 200, 0.28);
  background: rgba(16, 6, 11, 0.72);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: #fff1f2;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    transform 0.2s ease;
}

.carousel-arrow:hover {
  border-color: rgba(251, 191, 36, 0.85);
  background: rgba(159, 18, 57, 0.82);
  transform: translateY(-50%) scale(1.06);
}

.carousel-arrow--prev {
  left: 14px;
}

.carousel-arrow--next {
  right: 14px;
}

/* Centered Thumbnail Switcher Strip Pinned at Bottom Inside Carousel */
.carousel-thumbs {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  max-width: calc(100% - 28px);
  padding: 6px 8px;
  border-radius: 14px;
  background: rgba(12, 5, 9, 0.72);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 200, 190, 0.18);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
}

.carousel-thumb {
  position: relative;
  width: 78px;
  height: 44px;
  padding: 0;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid rgba(255, 190, 180, 0.2);
  background: #1a0b12;
  cursor: pointer;
  opacity: 0.65;
  flex-shrink: 0;
  transition:
    opacity 0.2s ease,
    border-color 0.2s ease,
    transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.2s ease;
}

.carousel-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.carousel-thumb__fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(253, 164, 175, 0.5);
}

.carousel-thumb__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(14, 5, 10, 0.65), transparent 55%);
  pointer-events: none;
}

.carousel-thumb__num {
  position: absolute;
  right: 5px;
  bottom: 3px;
  font-size: 0.64rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: rgba(255, 240, 242, 0.85);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
}

.carousel-thumb:hover,
.carousel-thumb.is-active {
  opacity: 1;
  border-color: #fbbf24;
  transform: translateY(-2px) scale(1.04);
  box-shadow: 0 8px 20px rgba(251, 113, 133, 0.34);
}

.carousel-fade-enter-active,
.carousel-fade-leave-active {
  transition:
    opacity 0.34s ease,
    transform 0.34s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.carousel-fade-enter-from {
  opacity: 0;
  transform: translateX(14px);
}

.carousel-fade-leave-to {
  opacity: 0;
  transform: translateX(-14px);
}

.news-lead__media {
  position: relative;
  overflow: hidden;
  min-height: 240px;
  background: #1a0b12;
}

.news-lead__media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.news-lead:hover .news-lead__media img {
  transform: scale(1.04);
}

.news-lead__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(to right, transparent 58%, rgba(22, 9, 15, 0.92));
  pointer-events: none;
}

.news-lead__content {
  padding: 1.5rem 1.75rem 4.8rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.8rem;
}

.news-lead__badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.76rem;
}

.news-badge.is-breaking {
  padding: 0.16rem 0.55rem;
  border-radius: 6px;
  background: linear-gradient(90deg, #e11d48, #ea580c);
  color: #fff;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.news-source-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  font-weight: 600;
}

.news-source-pill.is-world {
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
}

.news-source-pill.is-geopolitics {
  background: rgba(244, 63, 94, 0.18);
  color: #fda4af;
}

.news-source-pill.is-trending {
  background: rgba(251, 146, 60, 0.18);
  color: #fdba74;
}

.news-lead__title {
  margin: 0;
  font-size: clamp(1.25rem, 2.2vw, 1.68rem);
  font-weight: 750;
  line-height: 1.35;
  color: #fff5f7;
}

.news-lead__summary {
  margin: 0;
  color: #cfb0ba;
  font-size: 0.9rem;
  line-height: 1.65;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.news-lead__cta {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  width: fit-content;
  margin-top: 0.25rem;
  color: #fdba74;
  font-size: 0.88rem;
  font-weight: 600;
}

/* Paginated Grid Panel */
.news-panel {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  padding: 1.2rem;
  border-radius: 22px;
  border: 1px solid rgba(255, 160, 140, 0.14);
  background: rgba(18, 8, 13, 0.78);
}

.news-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.1rem;
}

.news-card {
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid rgba(255, 160, 140, 0.14);
  background: rgba(28, 12, 19, 0.72);
  color: inherit;
  text-decoration: none;
  transition:
    border-color 0.22s ease,
    transform 0.22s ease,
    box-shadow 0.22s ease;
}

.news-card:hover {
  border-color: rgba(251, 146, 60, 0.58);
  transform: translateY(-3px);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45);
}

.news-card__media {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #1a0b12;
}

.news-card__media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.news-card:hover .news-card__media img {
  transform: scale(1.05);
}

.news-fallback-cover {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #2d0f1d 0%, #14070d 100%);
  color: rgba(253, 164, 175, 0.45);
}

.news-card__tag {
  position: absolute;
  left: 0.65rem;
  top: 0.65rem;
  display: inline-flex;
  align-items: center;
  gap: 0.26rem;
  padding: 0.2rem 0.56rem;
  border-radius: 999px;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  background: rgba(14, 6, 10, 0.76);
  border: 1px solid rgba(255, 255, 255, 0.14);
  font-size: 0.7rem;
  font-weight: 600;
  color: #ffe4e6;
}

.news-card__tag.is-world {
  color: #7dd3fc;
}

.news-card__tag.is-geopolitics {
  color: #fda4af;
}

.news-card__tag.is-trending {
  color: #fdba74;
}

.news-card__body {
  flex: 1;
  padding: 0.95rem 1rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.news-card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.74rem;
}

.news-hot-score {
  color: #fdba74;
  font-weight: 600;
}

.news-time {
  color: #a47b87;
  font-variant-numeric: tabular-nums;
}

.news-card__title {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 650;
  line-height: 1.44;
  color: #fff5f7;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.news-card:hover .news-card__title {
  color: #fed7aa;
}

.news-card__summary {
  margin: 0;
  color: #be9ba6;
  font-size: 0.82rem;
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.news-card__foot {
  margin-top: auto;
  padding-top: 0.4rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
  color: #9e7380;
}

.news-card__arrow {
  transition: transform 0.18s ease, color 0.18s ease;
}

.news-card:hover .news-card__arrow {
  color: #fdba74;
  transform: translate(2px, -2px);
}

/* Pagination */
.news-pagination {
  padding-top: 0.85rem;
  border-top: 1px solid rgba(255, 160, 140, 0.14);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.news-pagination__info {
  font-size: 0.8rem;
  color: #b88f9b;
  font-variant-numeric: tabular-nums;
}

.news-pagination__info strong {
  color: #fdba74;
}

.news-pagination__controls {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.news-page-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.36rem 0.74rem;
  border-radius: 10px;
  border: 1px solid rgba(251, 113, 133, 0.26);
  background: rgba(42, 16, 26, 0.72);
  color: #ffe4e6;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.news-page-btn:hover:not(:disabled) {
  border-color: rgba(251, 146, 60, 0.75);
  background: rgba(88, 24, 42, 0.85);
}

.news-page-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.news-page-nums {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.news-page-num {
  min-width: 30px;
  height: 30px;
  padding: 0 0.4rem;
  border-radius: 9px;
  border: 1px solid rgba(255, 190, 180, 0.18);
  background: rgba(30, 12, 20, 0.72);
  color: #dfb7c2;
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: all 0.18s ease;
}

.news-page-num:hover {
  border-color: rgba(251, 146, 60, 0.6);
  color: #fff;
}

.news-page-num.is-active {
  border-color: rgba(251, 146, 60, 0.85);
  background: linear-gradient(135deg, rgba(190, 18, 60, 0.88), rgba(194, 65, 12, 0.78));
  color: #fff;
}

.news-page-ellipsis {
  padding: 0 0.2rem;
  color: #9e7480;
}

/* Skeleton & Empty */
.news-skeleton-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.1rem;
}

.news-skel-card {
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid rgba(255, 160, 140, 0.12);
  background: rgba(24, 10, 16, 0.65);
}

.news-skel-img {
  aspect-ratio: 16 / 9;
  background: linear-gradient(90deg, rgba(255, 140, 140, 0.06), rgba(255, 170, 150, 0.15), rgba(255, 140, 140, 0.06));
  background-size: 200% 100%;
  animation: news-shimmer 1.4s ease infinite;
}

.news-skel-body {
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.news-skel-line {
  height: 11px;
  border-radius: 6px;
  background: rgba(255, 160, 150, 0.12);
}

.news-skel-line--sm {
  width: 35%;
}

.news-skel-line--lg {
  width: 90%;
  height: 15px;
}

.news-skel-line--md {
  width: 70%;
}

@keyframes news-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.news-empty {
  padding: 2.5rem 1.5rem;
  border-radius: 18px;
  border: 1px dashed rgba(251, 113, 133, 0.28);
  background: rgba(22, 9, 15, 0.6);
  text-align: center;
  color: #d9b2be;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
}

.news-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 1rem;
  border-radius: 999px;
  border: 1px solid rgba(251, 146, 60, 0.5);
  background: rgba(124, 45, 18, 0.55);
  color: #ffedd5;
  font-size: 0.85rem;
  cursor: pointer;
}

@media (max-width: 1024px) {
  .news-grid,
  .news-skeleton-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .news-lead {
    grid-template-columns: 1fr;
  }

  .news-lead__scrim {
    background: linear-gradient(to bottom, transparent 55%, rgba(22, 9, 15, 0.95));
  }
}

@media (max-width: 640px) {
  .news-topbar__inner {
    padding: 0.75rem 1rem;
  }

  .news-status-pill__time {
    display: none;
  }

  .news-main {
    padding: 1.25rem 1rem 3rem;
  }

  .news-grid,
  .news-skeleton-grid {
    grid-template-columns: 1fr;
  }

  .news-page-btn span {
    display: none;
  }
}
</style>
