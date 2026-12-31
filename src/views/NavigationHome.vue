<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Flame,
  Gift,
  Globe2,
  LoaderCircle,
  RefreshCw,
  Search,
} from 'lucide-vue-next'
import ThemeEffectCanvas from '@/components/ThemeEffectCanvas.vue'
import {
  defaultSearchProviderId,
  navCategories,
  searchProviders,
  type NavCategory,
  type NavLink,
  type SearchProvider,
} from '@/config/navigation'

const emit = defineEmits<{
  back: []
}>()

const GALLERY_TITLE = '光影主题画廊 · 交互视界'

const now = ref(new Date())
const activeIndex = ref(0)
const activeCategoryTabs = ref<Record<string, string>>({})
const activeProviderId = ref<SearchProvider['id']>(defaultSearchProviderId)
const query = ref('')
let clockTimer: number | undefined

type HotNewsCategoryId = 'realtime' | 'tech' | 'world' | 'ai' | 'sports' | 'livelihood'

interface HotNewsItem {
  rank: number
  title: string
  url: string
  hotScore: string | null
  tag: string | null
}

const hotNewsCategories: readonly { id: HotNewsCategoryId; label: string }[] = [
  { id: 'realtime', label: '实时' },
  { id: 'tech', label: '科技' },
  { id: 'world', label: '国际' },
  { id: 'ai', label: 'AI' },
  { id: 'sports', label: '体育' },
  { id: 'livelihood', label: '民生' },
]

const searchBoxRef = ref<HTMLElement | null>(null)
const hotNewsOpen = ref(false)
const activeHotCategory = ref<HotNewsCategoryId>('realtime')
const hotNewsLoading = ref(false)
const hotNewsError = ref<string | null>(null)
const hotNewsCache = ref<Partial<Record<HotNewsCategoryId, { source: string; items: HotNewsItem[] }>>>({})

const hotNewsSource = computed(
  () => hotNewsCache.value[activeHotCategory.value]?.source ?? '实时热点',
)
const hotNewsItems = computed(
  () => hotNewsCache.value[activeHotCategory.value]?.items ?? [],
)

interface LifeDealItem {
  id: string
  title: string
  url: string
  source: string
  tag: string
  publishedAt: number
}

const lifeDeals = ref<LifeDealItem[]>([])
const lifeDealsLoading = ref(false)
const lifeDealsError = ref<string | null>(null)
const lifeDealsUpdatedAt = ref<string | null>(null)

async function loadLifeDeals(force = false) {
  if (!force && lifeDeals.value.length > 0) return
  lifeDealsLoading.value = true
  lifeDealsError.value = null
  try {
    const queryStr = force ? '?refresh=1' : ''
    const response = await fetch(`./api/life-deals${queryStr}`, { cache: 'no-store' })
    const data = (await response.json()) as {
      items?: LifeDealItem[]
      updatedAt?: string
      error?: string
    }
    if (!response.ok) {
      throw new Error(data.error || `请求失败 (${response.status})`)
    }
    lifeDeals.value = Array.isArray(data.items) ? data.items : []
    lifeDealsUpdatedAt.value = data.updatedAt ?? null
  } catch (error) {
    lifeDealsError.value = error instanceof Error ? error.message : '暂时无法获取羊毛活动'
  } finally {
    lifeDealsLoading.value = false
  }
}

function formatDealTime(ts: number) {
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000))
  if (diffMin < 60) return `${diffMin}分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}小时前`
  const diffDay = Math.floor(diffHour / 24)
  return `${diffDay}天前`
}

const activeCategory = computed(
  () => navCategories[activeIndex.value] ?? navCategories[0]!,
)
const activeProvider = computed(
  () =>
    searchProviders.find((provider) => provider.id === activeProviderId.value) ??
    searchProviders[0]!,
)

const timeText = computed(() => {
  const hours = String(now.value.getHours()).padStart(2, '0')
  const minutes = String(now.value.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
})
const dateText = computed(() => {
  const month = now.value.getMonth() + 1
  const day = now.value.getDate()
  const weekday = now.value.toLocaleDateString('zh-CN', { weekday: 'long' })
  return `${month}月${day}日 · ${weekday}`
})
const greeting = computed(() => {
  const hour = now.value.getHours()
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})
const searchPlaceholder = computed(
  () => `用 ${activeProvider.value.name} 搜索，或输入关键词…`,
)

function refreshClock() {
  now.value = new Date()
}

function selectProvider(id: SearchProvider['id']) {
  activeProviderId.value = id
}

async function loadHotNews(force = false, category: HotNewsCategoryId = activeHotCategory.value) {
  if (!force && (hotNewsCache.value[category]?.items.length ?? 0) > 0) return

  hotNewsLoading.value = true
  hotNewsError.value = null
  try {
    const params = new URLSearchParams({
      category,
      limit: '10',
    })
    if (force) params.set('refresh', '1')
    const response = await fetch(`./api/hot-news?${params.toString()}`, { cache: 'no-store' })
    const text = await response.text()
    let data: { source?: string; items?: HotNewsItem[]; error?: string } | null = null
    try {
      data = text ? (JSON.parse(text) as { source?: string; items?: HotNewsItem[]; error?: string }) : null
    } catch {
      // Non-JSON response
    }
    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('热点接口未找到 (404)，请确认 Linux 服务端已更新并重启')
      }
      throw new Error(data?.error || `请求失败 (${response.status})`)
    }
    if (!data) {
      throw new Error('热点接口返回了非 JSON 内容')
    }
    hotNewsCache.value = {
      ...hotNewsCache.value,
      [category]: {
        source: data.source || '实时热点',
        items: Array.isArray(data.items) ? data.items.slice(0, 10) : [],
      },
    }
  } catch (error) {
    if (activeHotCategory.value === category) {
      hotNewsError.value = error instanceof Error ? error.message : '暂时无法加载热点新闻'
    }
  } finally {
    if (activeHotCategory.value === category) {
      hotNewsLoading.value = false
    }
  }
}

function selectHotCategory(category: HotNewsCategoryId) {
  activeHotCategory.value = category
  hotNewsError.value = null
  void loadHotNews(false, category)
}

function openHotNews() {
  hotNewsOpen.value = true
  void loadHotNews(false, activeHotCategory.value)
}

function searchHotItem(title: string) {
  query.value = title
  hotNewsOpen.value = false
  const target = `${activeProvider.value.searchUrl}${encodeURIComponent(title)}`
  window.open(target, '_blank', 'noopener,noreferrer')
}

function handleSearchOutsidePointer(event: PointerEvent) {
  if (!hotNewsOpen.value) return
  const box = searchBoxRef.value
  const target = event.target
  if (box && target instanceof Node && !box.contains(target)) {
    hotNewsOpen.value = false
  }
}

function handleSearchKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && hotNewsOpen.value) {
    hotNewsOpen.value = false
  }
}

function submitSearch() {
  const keyword = query.value.trim()
  if (!keyword) return
  hotNewsOpen.value = false
  const target = `${activeProvider.value.searchUrl}${encodeURIComponent(keyword)}`
  window.open(target, '_blank', 'noopener,noreferrer')
}

function activateCategory(index: number) {
  activeIndex.value = index
}

function getActiveCategoryTabId(category: NavCategory): string {
  if (!category.tabs?.length) return ''
  return activeCategoryTabs.value[category.id] ?? category.tabs[0]!.id
}

function selectCategoryTab(categoryId: string, tabId: string) {
  activeCategoryTabs.value = {
    ...activeCategoryTabs.value,
    [categoryId]: tabId,
  }
  if (tabId === 'life-service') {
    void loadLifeDeals(false)
  }
}

function getActiveCategoryTab(category: NavCategory) {
  if (!category.tabs?.length) return null
  const tabId = getActiveCategoryTabId(category)
  return category.tabs.find((tab) => tab.id === tabId) ?? category.tabs[0] ?? null
}

function getTabItemCount(tab: NonNullable<NavCategory['tabs']>[number]): number {
  if (tab.dynamicFeed === 'life-deals') return lifeDeals.value.length
  return tab.links.length
}

function getCategoryLinks(category: NavCategory): NavLink[] {
  if (!category.tabs?.length) return category.links
  const tabId = getActiveCategoryTabId(category)
  return category.tabs.find((tab) => tab.id === tabId)?.links ?? category.tabs[0]!.links
}

function getCategoryTotalCount(category: NavCategory): number {
  if (!category.tabs?.length) return category.links.length
  return category.tabs.reduce((sum, tab) => sum + getTabItemCount(tab), 0)
}

function handleCategoryHover(index: number, event: PointerEvent) {
  if (event.pointerType !== 'touch') activateCategory(index)
}

function focusCategory(index: number) {
  const total = navCategories.length
  const next = (index + total) % total
  activeIndex.value = next

  const triggers = document.querySelectorAll<HTMLButtonElement>(
    '.nav-categories .category-card__trigger',
  )
  triggers[next]?.focus()
}

function handleCategoryKeydown(event: KeyboardEvent, index: number) {
  if (event.altKey || event.ctrlKey || event.metaKey) return

  switch (event.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      event.preventDefault()
      focusCategory(index + 1)
      break
    case 'ArrowLeft':
    case 'ArrowUp':
      event.preventDefault()
      focusCategory(index - 1)
      break
    case 'Home':
      event.preventDefault()
      focusCategory(0)
      break
    case 'End':
      event.preventDefault()
      focusCategory(navCategories.length - 1)
      break
  }
}

function linkHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function isExternalLink(url: string) {
  return /^https?:\/\//i.test(url)
}

onMounted(() => {
  document.title = '我的导航 · Daily Launchpad'
  refreshClock()
  clockTimer = window.setInterval(refreshClock, 1000)
  document.addEventListener('pointerdown', handleSearchOutsidePointer)
  document.addEventListener('keydown', handleSearchKeydown)
  void loadLifeDeals(false)
})

onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
  document.removeEventListener('pointerdown', handleSearchOutsidePointer)
  document.removeEventListener('keydown', handleSearchKeydown)
  document.title = GALLERY_TITLE
})
</script>

<template>
  <div class="nav-page">
    <div class="nav-backdrop" aria-hidden="true">
      <Transition name="nav-background">
        <div
          :key="activeCategory.id"
          class="nav-backdrop__slide"
          :style="{ background: activeCategory.backdropGradient }"
        />
      </Transition>
      <div class="nav-backdrop__veil" />
    </div>

    <div class="nav-shell">
      <div class="nav-topbar">
        <button type="button" class="nav-back" @click="emit('back')">
          <ArrowLeft :size="16" :stroke-width="1.8" aria-hidden="true" />
          <span>返回主页</span>
        </button>
      </div>

      <header class="nav-header">
        <div class="nav-clock-block">
          <p class="nav-date">
            <CalendarDays :size="15" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ dateText }}</span>
          </p>

          <div class="nav-clock-row">
            <p class="nav-clock">{{ timeText }}</p>
            <div class="nav-greeting">
              <h1>{{ greeting }}，<span>今天想去哪里？</span></h1>
              <p>挑一个分类，把常用的网站放在最顺手的地方。</p>
            </div>
          </div>
        </div>

        <form
          ref="searchBoxRef"
          class="nav-search"
          role="search"
          @submit.prevent="submitSearch"
        >
          <div class="nav-search__providers" role="group" aria-label="选择搜索服务">
            <button
              v-for="provider in searchProviders"
              :key="provider.id"
              type="button"
              class="provider-chip"
              :aria-pressed="activeProviderId === provider.id"
              @click="selectProvider(provider.id)"
            >
              {{ provider.name }}
            </button>
          </div>

          <div class="nav-search__field">
            <Search
              class="nav-search__icon"
              :size="20"
              :stroke-width="1.8"
              aria-hidden="true"
            />
            <input
              v-model="query"
              class="nav-search__input"
              type="search"
              name="q"
              autocomplete="off"
              :placeholder="searchPlaceholder"
              aria-label="搜索关键词"
              :aria-expanded="hotNewsOpen"
              @focus="openHotNews"
              @click="openHotNews"
            />
            <button class="nav-search__submit" type="submit" aria-label="开始搜索" title="搜索">
              <ArrowUpRight :size="20" :stroke-width="2.1" aria-hidden="true" />
            </button>
          </div>

          <Transition name="hot-news">
            <section
              v-if="hotNewsOpen"
              class="hot-news-panel"
              aria-label="最近十条热点新闻"
            >
              <div class="hot-news-panel__head">
                <div class="hot-news-panel__title">
                  <Flame :size="15" :stroke-width="2" aria-hidden="true" />
                  <span>热点</span>
                  <span class="hot-news-panel__source">{{ hotNewsSource }}</span>
                </div>
                <button
                  type="button"
                  class="hot-news-panel__refresh"
                  title="刷新当前分类热点"
                  aria-label="刷新热点新闻"
                  :disabled="hotNewsLoading"
                  @click="loadHotNews(true, activeHotCategory)"
                >
                  <RefreshCw
                    :size="14"
                    :stroke-width="2"
                    :class="{ 'is-spinning': hotNewsLoading }"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div class="hot-news-tabs" role="tablist" aria-label="热点新闻分类">
                <button
                  v-for="cat in hotNewsCategories"
                  :key="cat.id"
                  type="button"
                  role="tab"
                  class="hot-news-tab"
                  :aria-selected="activeHotCategory === cat.id"
                  @click="selectHotCategory(cat.id)"
                >
                  {{ cat.label }}
                </button>
              </div>

              <div v-if="hotNewsLoading && hotNewsItems.length === 0" class="hot-news-panel__state">
                <LoaderCircle class="is-spinning" :size="16" aria-hidden="true" />
                <span>正在获取最新热点…</span>
              </div>

              <div v-else-if="hotNewsError && hotNewsItems.length === 0" class="hot-news-panel__state is-error">
                <span>{{ hotNewsError }}</span>
                <button type="button" class="hot-news-panel__retry" @click="loadHotNews(true)">
                  重试
                </button>
              </div>

              <ol v-else class="hot-news-list">
                <li
                  v-for="item in hotNewsItems"
                  :key="`${item.rank}-${item.title}`"
                  class="hot-news-item"
                >
                  <a
                    class="hot-news-link"
                    :href="`https://www.bing.com/search?q=${encodeURIComponent(item.title)}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    @click="hotNewsOpen = false"
                  >
                    <span
                      class="hot-news-link__rank"
                      :class="`is-rank-${item.rank <= 3 ? item.rank : 'other'}`"
                    >
                      {{ item.rank }}
                    </span>
                    <span class="hot-news-link__title">{{ item.title }}</span>
                    <span v-if="item.tag" class="hot-news-link__tag">{{ item.tag }}</span>
                    <span v-if="item.hotScore" class="hot-news-link__score">
                      {{ item.hotScore }}
                    </span>
                  </a>
                  <button
                    type="button"
                    class="hot-news-item__search"
                    :title="`用 ${activeProvider.name} 搜索`"
                    :aria-label="`用 ${activeProvider.name} 搜索：${item.title}`"
                    @click="searchHotItem(item.title)"
                  >
                    <Search :size="13" :stroke-width="2" aria-hidden="true" />
                  </button>
                </li>
              </ol>
            </section>
          </Transition>
        </form>
      </header>

      <main class="nav-main">
        <div class="nav-section-heading">
          <div>
            <p class="nav-eyebrow">DAILY SHORTCUTS</p>
            <h2>我的分类</h2>
          </div>
          <p class="nav-section-hint nav-section-hint--pointer">悬停封面展开 · 点击直达</p>
          <p class="nav-section-hint nav-section-hint--touch">点击封面展开 · 轻触直达</p>
        </div>

        <section class="nav-categories" aria-label="常用网站分类">
          <article
            v-for="(category, index) in navCategories"
            :key="category.id"
            class="category-card"
            :class="{ 'is-active': activeIndex === index }"
            @pointermove="handleCategoryHover(index, $event)"
          >
            <ThemeEffectCanvas
              class="category-card__image"
              :theme="category.effectTheme"
              :active="activeIndex === index"
            />
            <div class="category-card__scrim" aria-hidden="true" />

            <button
              type="button"
              class="category-card__trigger"
              :aria-expanded="activeIndex === index"
              :aria-controls="`category-links-${category.id}`"
              :aria-label="`${category.title}：${getCategoryTotalCount(category)} 个入口`"
              @focus="activateCategory(index)"
              @click="activateCategory(index)"
              @keydown="handleCategoryKeydown($event, index)"
            >
              <span class="category-card__topline">
                <span class="category-card__icon" aria-hidden="true">
                  <component :is="category.icon" :size="20" :stroke-width="1.8" />
                </span>
                <span class="category-card__meta">
                  <span class="category-card__number">0{{ index + 1 }}</span>
                  <span class="category-card__english">{{ category.englishTitle }}</span>
                </span>
              </span>

              <span class="category-card__caption">
                <span class="category-card__title">{{ category.title }}</span>
                <span class="category-card__description">{{ category.description }}</span>
              </span>
            </button>

            <div
              :id="`category-links-${category.id}`"
              class="category-card__panel"
              :aria-hidden="activeIndex !== index"
              :inert="activeIndex !== index ? true : undefined"
            >
              <div class="category-card__panel-inner">
                <div class="category-card__panel-head">
                  <span class="category-card__panel-title">
                    {{
                      getActiveCategoryTab(category)?.dynamicFeed === 'life-deals'
                        ? '生活服务 · 羊毛活动'
                        : category.title
                    }}
                  </span>
                  <div class="category-card__panel-actions">
                    <button
                      v-if="getActiveCategoryTab(category)?.dynamicFeed === 'life-deals'"
                      type="button"
                      class="category-deals-refresh"
                      :disabled="lifeDealsLoading"
                      title="刷新最新薅羊毛活动"
                      aria-label="刷新最新薅羊毛活动"
                      @click="loadLifeDeals(true)"
                    >
                      <RefreshCw
                        :size="12"
                        :stroke-width="2"
                        :class="{ 'is-spinning': lifeDealsLoading }"
                        aria-hidden="true"
                      />
                      <span>{{ lifeDealsLoading ? '更新中' : '刷新' }}</span>
                    </button>
                    <span class="category-card__panel-hint">
                      {{
                        getActiveCategoryTab(category)?.dynamicFeed === 'life-deals'
                          ? `${lifeDeals.length} 条活动`
                          : `${getCategoryLinks(category).length} 个入口`
                      }}
                    </span>
                  </div>
                </div>

                <div
                  v-if="category.tabs?.length"
                  class="category-card__tabs"
                  role="tablist"
                  :aria-label="`${category.title}子标签`"
                >
                  <button
                    v-for="tab in category.tabs"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    class="category-tab"
                    :aria-selected="getActiveCategoryTabId(category) === tab.id"
                    @click="selectCategoryTab(category.id, tab.id)"
                  >
                    <span>{{ tab.label }}</span>
                    <span class="category-tab__count">{{ getTabItemCount(tab) }}</span>
                  </button>
                </div>

                <div
                  v-if="getActiveCategoryTab(category)?.dynamicFeed === 'life-deals'"
                  class="category-deals-wrap"
                >
                  <div
                    v-if="lifeDealsLoading && lifeDeals.length === 0"
                    class="category-deals-state"
                  >
                    <LoaderCircle class="is-spinning" :size="15" aria-hidden="true" />
                    <span>正在搜集最新羊毛活动…</span>
                  </div>
                  <div
                    v-else-if="lifeDealsError && lifeDeals.length === 0"
                    class="category-deals-state is-error"
                  >
                    <span>{{ lifeDealsError }}</span>
                    <button
                      type="button"
                      class="category-deals-refresh"
                      @click="loadLifeDeals(true)"
                    >
                      重试
                    </button>
                  </div>
                  <ul v-else class="category-card__links">
                    <li v-for="deal in lifeDeals" :key="deal.id">
                      <a
                        class="category-link category-link--deal"
                        :href="deal.url"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span class="category-link__icon category-link__icon--deal" aria-hidden="true">
                          <Gift :size="16" :stroke-width="1.9" />
                        </span>
                        <span class="category-link__copy">
                          <span class="category-link__name category-link__name--deal">
                            {{ deal.title }}
                          </span>
                          <span class="category-deal-meta">
                            <span class="category-deal-tag">{{ deal.tag }}</span>
                            <span>{{ deal.source }}</span>
                            <span>· {{ formatDealTime(deal.publishedAt) }}</span>
                          </span>
                        </span>
                        <ArrowUpRight
                          class="category-link__arrow"
                          :size="14"
                          :stroke-width="1.9"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  </ul>
                </div>

                <ul v-else class="category-card__links">
                  <li v-for="link in getCategoryLinks(category)" :key="link.url">
                    <a
                      class="category-link"
                      :href="link.url"
                      :target="isExternalLink(link.url) ? '_blank' : undefined"
                      :rel="isExternalLink(link.url) ? 'noopener noreferrer' : undefined"
                    >
                      <span class="category-link__icon" aria-hidden="true">
                        <component
                          :is="link.lucideIcon"
                          v-if="link.lucideIcon"
                          :size="18"
                          :stroke-width="1.8"
                        />
                        <svg
                          v-else-if="link.icon"
                          viewBox="0 0 24 24"
                          role="presentation"
                          focusable="false"
                        >
                          <path :d="link.icon.path" fill="currentColor" />
                        </svg>
                        <Globe2 v-else :size="18" :stroke-width="1.8" />
                      </span>
                      <span class="category-link__copy">
                        <span class="category-link__name">{{ link.name }}</span>
                        <span class="category-link__host">
                          {{ link.hint ?? linkHost(link.url) }}
                        </span>
                      </span>
                      <ArrowUpRight
                        v-if="isExternalLink(link.url)"
                        class="category-link__arrow"
                        :size="16"
                        :stroke-width="1.8"
                        aria-hidden="true"
                      />
                      <ArrowRight
                        v-else
                        class="category-link__arrow"
                        :size="16"
                        :stroke-width="1.8"
                        aria-hidden="true"
                      />
                      <span v-if="isExternalLink(link.url)" class="sr-only">
                        （在新窗口打开）
                      </span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </article>
        </section>
      </main>

      <footer class="nav-footer">
        <p>Personal launchpad</p>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.nav-page {
  --accent: #c8f26e;
  --accent-rgb: 200, 242, 110;
  --text: #f4f7f1;
  --muted: rgba(244, 247, 241, 0.65);
  --stroke: rgba(255, 255, 255, 0.14);
  --glass: rgba(13, 18, 17, 0.56);

  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #080b0b;
  color: var(--text);
  scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
  scrollbar-width: thin;
}

.nav-backdrop {
  position: fixed;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  background: #080b0b;
  pointer-events: none;
}

.nav-backdrop__slide {
  position: absolute;
  inset: -2%;
  background-position: center;
  background-size: cover;
  filter: brightness(0.58) saturate(0.82);
  transform: scale(1.04);
  will-change: opacity;
}

.nav-backdrop__veil {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 36%, rgba(6, 10, 10, 0.16) 0%, rgba(6, 10, 10, 0.6) 72%),
    linear-gradient(180deg, rgba(5, 8, 9, 0.78) 0%, rgba(5, 8, 9, 0.3) 42%, rgba(5, 8, 9, 0.9) 100%);
}

.nav-background-enter-active,
.nav-background-leave-active {
  transition: opacity 0.6s ease;
}

.nav-background-enter-from,
.nav-background-leave-to {
  opacity: 0;
}

.nav-shell {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: clamp(16px, 2.5vh, 28px);
  width: 100%;
  max-width: 1440px;
  min-height: 100%;
  margin: 0 auto;
  padding: clamp(72px, 8.5vh, 92px) clamp(24px, 4.4vw, 64px) clamp(18px, 3vh, 28px);
}

.nav-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 32px;
}

.nav-clock-block {
  min-width: 0;
}

.nav-date {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  color: rgba(244, 247, 241, 0.72);
  font-size: 0.8rem;
  line-height: 1.2;
  letter-spacing: 0.045em;
}

.nav-date svg {
  flex: none;
  color: var(--accent);
}

.nav-clock-row {
  display: flex;
  align-items: flex-end;
  gap: clamp(16px, 2vw, 28px);
}

.nav-clock {
  margin: 0;
  color: #fff;
  font-size: clamp(3.8rem, 6vw, 6.25rem);
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  line-height: 0.88;
  letter-spacing: -0.06em;
  text-shadow: 0 16px 40px rgba(0, 0, 0, 0.25);
}

.nav-greeting {
  padding-bottom: 2px;
}

.nav-greeting h1 {
  margin: 0 0 6px;
  font-size: clamp(1.05rem, 1.45vw, 1.375rem);
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: -0.025em;
  white-space: nowrap;
}

.nav-greeting h1 span {
  color: var(--accent);
}

.nav-greeting p {
  margin: 0;
  color: var(--muted);
  font-size: 0.8rem;
  line-height: 1.6;
}

.nav-search {
  position: relative;
  z-index: 25;
  display: flex;
  flex: 0 1 560px;
  flex-direction: column;
  gap: 10px;
  min-width: 320px;
  padding: 12px;
  border: 1px solid var(--stroke);
  border-radius: 30px;
  background: var(--glass);
  box-shadow:
    0 24px 70px -26px rgba(0, 0, 0, 0.72),
    inset 0 1px 0 rgba(255, 255, 255, 0.07);
  -webkit-backdrop-filter: blur(24px) saturate(1.2);
  backdrop-filter: blur(24px) saturate(1.2);
}

.nav-search__providers {
  display: flex;
  align-self: flex-start;
  gap: 4px;
  max-width: 100%;
  padding: 3px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.22);
}

.provider-chip {
  padding: 6px 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-family: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition:
    background-color 0.3s ease,
    color 0.3s ease;
}

.provider-chip:hover {
  color: var(--text);
}

.provider-chip[aria-pressed='true'] {
  background: var(--accent);
  color: #12180b;
}

.provider-chip:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

.nav-search__field {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 52px;
  padding: 0 6px 0 16px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.065);
  transition:
    background-color 0.3s ease,
    border-color 0.3s ease;
}

.nav-search__field:focus-within {
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(255, 255, 255, 0.085);
}

.nav-search__icon {
  flex: none;
  color: var(--muted);
}

.nav-search__input {
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.93rem;
  line-height: 1.4;
  caret-color: var(--accent);
}

.nav-search__input::placeholder {
  color: rgba(244, 247, 241, 0.48);
}

.nav-search__submit {
  display: grid;
  flex: 0 0 44px;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 16px;
  background: var(--accent);
  color: #10150b;
  cursor: pointer;
  transition:
    box-shadow 0.3s ease,
    transform 0.3s ease;
}

.nav-search__submit:hover {
  box-shadow: 0 10px 25px -10px rgba(var(--accent-rgb), 0.8);
  transform: translateY(-2px);
}

.nav-search__submit:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.hot-news-panel {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 24px;
  background: rgba(11, 16, 15, 0.9);
  box-shadow:
    0 28px 70px -20px rgba(0, 0, 0, 0.85),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  -webkit-backdrop-filter: blur(28px) saturate(1.25);
  backdrop-filter: blur(28px) saturate(1.25);
}

.hot-news-enter-active,
.hot-news-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.hot-news-enter-from,
.hot-news-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.985);
}

.hot-news-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 14px 9px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.hot-news-panel__title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text);
}

.hot-news-panel__title svg {
  color: var(--accent);
}

.hot-news-panel__source {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  color: var(--muted);
  font-size: 0.66rem;
  font-weight: 500;
}

.hot-news-panel__refresh {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.hot-news-panel__refresh:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.09);
  color: var(--accent);
}

.hot-news-panel__refresh:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.hot-news-tabs {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 8px 12px 6px;
  overflow-x: auto;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  scrollbar-width: none;
}

.hot-news-tabs::-webkit-scrollbar {
  display: none;
}

.hot-news-tab {
  flex: none;
  padding: 4px 11px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--muted);
  font: inherit;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.hot-news-tab:hover {
  color: var(--text);
}

.hot-news-tab[aria-selected='true'] {
  border-color: rgba(var(--accent-rgb), 0.45);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
}

.hot-news-panel__state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 110px;
  padding: 16px;
  color: var(--muted);
  font-size: 0.78rem;
}

.hot-news-panel__state.is-error {
  color: #fca5a5;
}

.hot-news-panel__retry {
  padding: 4px 10px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text);
  font: inherit;
  font-size: 0.72rem;
  cursor: pointer;
}

.hot-news-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: min(390px, 54vh);
  margin: 0;
  padding: 8px;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
}

.hot-news-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.hot-news-link {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 7px 9px;
  border-radius: 12px;
  color: var(--text);
  text-decoration: none;
  transition: background-color 0.2s ease;
}

.hot-news-link:hover {
  background: rgba(255, 255, 255, 0.075);
}

.hot-news-link__rank {
  display: grid;
  flex: none;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--muted);
  font-size: 0.7rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.hot-news-link__rank.is-rank-1 {
  background: rgba(255, 107, 107, 0.2);
  color: #ff8585;
}

.hot-news-link__rank.is-rank-2 {
  background: rgba(255, 179, 71, 0.2);
  color: #ffc266;
}

.hot-news-link__rank.is-rank-3 {
  background: rgba(var(--accent-rgb), 0.2);
  color: var(--accent);
}

.hot-news-link__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.hot-news-link__tag {
  flex: none;
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
  font-size: 0.62rem;
  font-weight: 700;
}

.hot-news-link__score {
  flex: none;
  color: var(--muted);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
}

.hot-news-item__search {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--muted);
  opacity: 0;
  cursor: pointer;
  transition:
    opacity 0.18s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.hot-news-item:hover .hot-news-item__search,
.hot-news-item__search:focus-visible {
  opacity: 1;
}

.hot-news-item__search:hover {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent);
}

.is-spinning {
  animation: hot-spin 1s linear infinite;
}

@keyframes hot-spin {
  to {
    transform: rotate(360deg);
  }
}

.nav-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: clamp(16px, 2.5vh, 24px);
  min-height: 0;
}

.nav-section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
}

.nav-eyebrow {
  margin: 0 0 6px;
  color: var(--accent);
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.18em;
}

.nav-section-heading h2 {
  margin: 0;
  font-size: clamp(1.4rem, 2vw, 1.85rem);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.nav-section-hint {
  margin: 0;
  padding-bottom: 2px;
  color: var(--muted);
  font-size: 0.75rem;
  line-height: 1.5;
}

.nav-section-hint--touch {
  display: none;
}

.nav-categories {
  display: flex;
  gap: clamp(12px, 1.35vw, 18px);
  align-items: stretch;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
}

.category-card {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: clamp(360px, 46vh, 430px);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 30px;
  background: #131918;
  box-shadow: 0 20px 50px -28px rgba(0, 0, 0, 0.7);
  opacity: 0.76;
  transform: translateY(0);
  transform-origin: center bottom;
  transition:
    flex-grow 0.5s cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 0.4s ease,
    transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.4s ease,
    border-color 0.4s ease;
  will-change: flex-grow, transform;
}

.category-card.is-active {
  flex-grow: 1.24;
  border-color: rgba(var(--accent-rgb), 0.46);
  box-shadow:
    0 34px 70px -28px rgba(0, 0, 0, 0.82),
    0 0 72px -36px rgba(var(--accent-rgb), 0.65);
  opacity: 1;
  transform: translateY(-6px);
}

.category-card__image {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  filter: brightness(0.82) saturate(0.8);
  pointer-events: none;
  user-select: none;
  transform: scale(1.001);
  transition:
    filter 0.45s ease,
    transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.category-card.is-active .category-card__image {
  filter: brightness(0.95) saturate(1);
  transform: scale(1.065);
}

.category-card__scrim {
  position: absolute;
  z-index: 1;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(5, 8, 9, 0.22) 0%,
    rgba(5, 8, 9, 0.05) 34%,
    rgba(5, 8, 9, 0.86) 100%
  );
  pointer-events: none;
}

.category-card__trigger {
  position: absolute;
  z-index: 2;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: space-between;
  width: 100%;
  padding: 20px;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: #fff;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.category-card__trigger:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -5px;
}

.category-card__topline {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.category-card__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 14px;
  background: rgba(8, 12, 12, 0.42);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  transition:
    background-color 0.35s ease,
    border-color 0.35s ease,
    color 0.35s ease;
}

.category-card.is-active .category-card__icon {
  border-color: transparent;
  background: var(--accent);
  color: #10150b;
}

.category-card__meta {
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
  overflow: hidden;
}

.category-card__number,
.category-card__english {
  white-space: nowrap;
}

.category-card__number {
  color: rgba(255, 255, 255, 0.54);
  font-size: 0.62rem;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
}

.category-card:not(.is-active) .category-card__number {
  display: none;
}

.category-card__english {
  overflow: hidden;
  color: rgba(255, 255, 255, 0.76);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-overflow: ellipsis;
  text-transform: uppercase;
}

.category-card__caption {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 0 1px 2px;
  transform: translateY(0);
  transition:
    opacity 0.3s ease,
    transform 0.4s ease;
}

.category-card.is-active .category-card__caption {
  opacity: 0;
  transform: translateY(12px);
}

.category-card__title {
  font-size: clamp(2rem, 2.65vw, 2.75rem);
  font-weight: 650;
  line-height: 1;
  letter-spacing: -0.04em;
  text-shadow: 0 14px 30px rgba(0, 0, 0, 0.38);
}

.category-card__description {
  max-width: 15rem;
  color: rgba(255, 255, 255, 0.78);
  font-size: 0.83rem;
  line-height: 1.55;
}

.category-card__panel {
  position: absolute;
  z-index: 3;
  top: 76px;
  right: 10px;
  bottom: 10px;
  left: 10px;
  display: flex;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 23px;
  background: rgba(10, 15, 14, 0.64);
  box-shadow:
    0 18px 44px -24px rgba(0, 0, 0, 0.7),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
  opacity: 0;
  visibility: hidden;
  transform: translateY(18px) scale(0.985);
  pointer-events: none;
  -webkit-backdrop-filter: blur(22px) saturate(1.24);
  backdrop-filter: blur(22px) saturate(1.24);
  transition:
    opacity 0.3s ease,
    transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1),
    visibility 0s linear 0.4s;
}

.category-card.is-active .category-card__panel {
  opacity: 1;
  visibility: visible;
  transform: translateY(0) scale(1);
  pointer-events: auto;
  transition:
    opacity 0.4s ease 0.07s,
    transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) 0.07s,
    visibility 0s linear 0s;
}

.category-card__panel-inner {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  padding: 12px;
}

.category-card__panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 1px 4px 8px;
}

.category-card__panel-title {
  font-size: 0.84rem;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.02em;
}

.category-card__panel-hint {
  color: var(--muted);
  font-size: 0.66rem;
  line-height: 1.3;
  letter-spacing: 0.1em;
}

.category-card__tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 2px 8px;
}

.category-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--muted);
  font-size: 0.72rem;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease;
}

.category-tab:hover {
  border-color: rgba(255, 255, 255, 0.28);
  color: #fff;
}

.category-tab[aria-selected='true'] {
  border-color: rgba(232, 121, 249, 0.55);
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.34), rgba(236, 72, 153, 0.26));
  color: #fff;
}

.category-tab__count {
  font-size: 0.64rem;
  opacity: 0.75;
}

.category-card__panel-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.category-deals-refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid rgba(251, 146, 60, 0.36);
  border-radius: 999px;
  background: rgba(251, 146, 60, 0.14);
  color: #fed7aa;
  font-size: 0.66rem;
  cursor: pointer;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}

.category-deals-refresh:hover:not(:disabled) {
  border-color: rgba(251, 146, 60, 0.65);
  background: rgba(251, 146, 60, 0.24);
}

.category-deals-refresh:disabled {
  opacity: 0.6;
  cursor: wait;
}

.category-deals-wrap {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.category-deals-state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 12px;
  color: var(--muted);
  font-size: 0.78rem;
}

.category-deals-state.is-error {
  color: #fda4af;
}

.category-link__icon--deal {
  color: #fdba74;
  background: rgba(251, 146, 60, 0.16);
}

.category-link__name--deal {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: normal;
  line-height: 1.32;
  font-size: 0.78rem;
}

.category-deal-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  color: var(--muted);
  font-size: 0.65rem;
}

.category-deal-tag {
  padding: 1px 6px;
  border: 1px solid rgba(251, 146, 60, 0.42);
  border-radius: 999px;
  background: rgba(251, 146, 60, 0.16);
  color: #fed7aa;
  font-size: 0.62rem;
  font-weight: 600;
}

.category-card__links {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 5px;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: none;
}

.category-card__links::-webkit-scrollbar {
  display: none;
}

.category-link {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 47px;
  padding: 6px 10px;
  border: 1px solid transparent;
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text);
  text-decoration: none;
  transition:
    background-color 0.3s ease,
    border-color 0.3s ease,
    transform 0.3s ease;
}

.category-link:hover {
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.13);
  transform: translateX(3px);
}

.category-link:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  background: rgba(var(--accent-rgb), 0.13);
}

.category-link__icon {
  display: grid;
  flex: 0 0 32px;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.075);
  color: rgba(255, 255, 255, 0.86);
}

.category-link__icon svg {
  width: 17px;
  height: 17px;
}

.category-link__copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.category-link__name,
.category-link__host {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.category-link__name {
  font-size: 0.86rem;
  font-weight: 600;
  line-height: 1.35;
}

.category-link__host {
  color: var(--muted);
  font-size: 0.66rem;
  line-height: 1.35;
}

.category-link__arrow {
  flex: none;
  color: var(--muted);
  transition:
    color 0.3s ease,
    transform 0.3s ease;
}

.category-link:hover .category-link__arrow {
  color: var(--accent);
  transform: translate(2px, -2px);
}

.nav-topbar {
  position: fixed;
  top: clamp(14px, 2vh, 22px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 1440px;
  padding: 0 clamp(24px, 4.4vw, 64px);
  pointer-events: none;
}

.nav-topbar .nav-back {
  pointer-events: auto;
}

.nav-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 20px;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
}

.nav-back {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.45rem 0.9rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 224, 255, 0.28);
  background: rgba(12, 34, 68, 0.55);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: #dff7ff;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.2s ease;
}

.nav-back:hover {
  border-color: rgba(125, 249, 255, 0.72);
  background: rgba(18, 52, 98, 0.82);
  transform: translateX(-2px);
}

.nav-back:focus-visible {
  outline: 2px solid rgba(125, 249, 255, 0.85);
  outline-offset: 3px;
  border-radius: 999px;
}

.nav-footer p {
  margin: 0;
  color: rgba(255, 255, 255, 0.36);
  font-size: 0.66rem;
  line-height: 1.4;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

@media (max-height: 720px) and (min-width: 961px) {
  .nav-shell {
    gap: 14px;
    padding-top: 66px;
    padding-bottom: 16px;
  }

  .nav-date {
    margin-bottom: 8px;
  }

  .nav-clock {
    font-size: 3.4rem;
  }

  .nav-search {
    gap: 8px;
    padding: 10px;
  }

  .nav-search__field {
    height: 48px;
  }

  .nav-search__submit {
    flex-basis: 40px;
    width: 40px;
    height: 40px;
    border-radius: 14px;
  }

  .nav-main {
    gap: 14px;
  }

  .category-card {
    height: clamp(350px, 46vh, 400px);
  }
}

@media (max-width: 1279px) {
  .nav-categories {
    width: calc(100% + 24px);
    margin-right: -12px;
    margin-left: -12px;
    padding: 12px 12px 22px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-left: 12px;
    scrollbar-width: none;
  }

  .nav-categories::-webkit-scrollbar {
    display: none;
  }

  .category-card {
    flex: 0 0 min(76vw, 330px);
    height: clamp(360px, 50svh, 400px);
    scroll-snap-align: start;
  }

  .category-card.is-active {
    flex-grow: 0;
    transform: translateY(-4px) scale(1.012);
  }
}

@media (max-width: 960px) {
  .nav-shell {
    gap: 22px;
    padding: 64px 24px 22px;
  }

  .nav-header {
    flex-direction: column;
    align-items: stretch;
    gap: 22px;
  }

  .nav-search {
    flex: none;
    width: 100%;
    max-width: 640px;
    min-width: 0;
  }

  .nav-main {
    flex: none;
    justify-content: flex-start;
    gap: 16px;
  }
}

@media (max-width: 620px) {
  .nav-shell {
    gap: 18px;
    padding: 54px 18px 18px;
  }

  .nav-header {
    gap: 20px;
  }

  .nav-date {
    margin-bottom: 8px;
    font-size: 0.74rem;
  }

  .nav-clock-row {
    gap: 14px;
  }

  .nav-clock {
    font-size: 3.35rem;
  }

  .nav-greeting h1 {
    margin-bottom: 3px;
    font-size: 0.99rem;
    white-space: normal;
  }

  .nav-greeting p {
    font-size: 0.72rem;
  }

  .nav-search {
    gap: 8px;
    padding: 10px;
    border-radius: 26px;
  }

  .provider-chip {
    padding: 5px 12px;
    font-size: 0.72rem;
  }

  .nav-search__field {
    height: 48px;
    padding-left: 13px;
    border-radius: 19px;
  }

  .nav-search__input {
    font-size: 0.85rem;
  }

  .nav-search__submit {
    flex-basis: 40px;
    width: 40px;
    height: 40px;
    border-radius: 14px;
  }

  .nav-section-hint {
    max-width: 7.5rem;
    padding-bottom: 0;
    font-size: 0.67rem;
    text-align: right;
  }

  .nav-categories {
    width: calc(100% + 36px);
    margin-right: -18px;
    margin-left: -18px;
    padding-right: 18px;
    padding-left: 18px;
    scroll-padding-left: 18px;
  }

  .category-card {
    flex-basis: min(82vw, 330px);
    border-radius: 26px;
  }

  .category-card__trigger {
    padding: 18px;
  }

  .category-card__panel {
    top: 72px;
    right: 8px;
    bottom: 8px;
    left: 8px;
    border-radius: 21px;
  }

  .category-card__panel-inner {
    padding: 12px;
  }

  .category-link {
    min-height: 48px;
    padding: 7px 9px;
  }

  .nav-footer p {
    display: none;
  }
}

@media (hover: none) {
  .nav-section-hint--pointer {
    display: none;
  }

  .nav-section-hint--touch {
    display: block;
  }
}

:global(:root[data-device='mobile']) .nav-search,
:global(:root[data-device='mobile']) .hot-news-panel,
:global(:root[data-device='mobile']) .category-card__icon,
:global(:root[data-device='mobile']) .category-card__panel,
:global(:root[data-device='mobile']) .nav-back {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

:global(:root[data-device='mobile']) .nav-search,
:global(:root[data-device='mobile']) .category-card__panel {
  background: rgba(12, 17, 17, 0.92);
}

:global(:root[data-device='mobile']) .hot-news-panel {
  background: rgba(11, 16, 16, 0.97);
}

@media (prefers-reduced-motion: reduce) {
  .nav-background-enter-active,
  .nav-background-leave-active,
  .category-card,
  .category-card__image,
  .category-card__panel,
  .category-card__caption,
  .nav-search,
  .nav-search__field,
  .provider-chip,
  .nav-search__submit,
  .category-link,
  .category-link__arrow,
  .nav-back {
    transition-duration: 0.01ms !important;
    transition-delay: 0s !important;
  }
}
</style>
