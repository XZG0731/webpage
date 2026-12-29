<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Flame,
  RefreshCw,
  Sparkles,
  Terminal,
} from 'lucide-vue-next'

export type TechFeedCategory = 'all' | 'ai' | 'tech' | 'hn' | 'arxiv'

export interface TechFeedItem {
  id: string
  category: 'ai' | 'tech' | 'hn' | 'arxiv'
  source: string
  title: string
  summary?: string
  url: string
  publishedAt?: string
  meta?: string
  tag?: string
}

const props = withDefaults(
  defineProps<{
    items: TechFeedItem[]
    loading: boolean
    errorMessage: string
    searchQuery: string
    pageSize?: number
  }>(),
  {
    pageSize: 6,
  },
)

const emit = defineEmits<{
  refresh: []
  clearSearch: []
}>()

const activeTab = ref<TechFeedCategory>('all')
const currentPage = ref(1)

const feedTabs: readonly { id: TechFeedCategory; label: string }[] = [
  { id: 'all', label: '全部情报' },
  { id: 'ai', label: 'AI 前沿' },
  { id: 'tech', label: '硬核科技' },
  { id: 'hn', label: 'Hacker News' },
  { id: 'arxiv', label: 'arXiv 论文' },
]

const filteredItems = computed<TechFeedItem[]>(() => {
  const q = props.searchQuery.trim().toLowerCase()
  return props.items.filter((item) => {
    if (activeTab.value !== 'all' && item.category !== activeTab.value) return false
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      (item.summary?.toLowerCase().includes(q) ?? false) ||
      item.source.toLowerCase().includes(q) ||
      (item.meta?.toLowerCase().includes(q) ?? false)
    )
  })
})

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredItems.value.length / props.pageSize)),
)

const pagedItems = computed<TechFeedItem[]>(() => {
  const safePage = Math.min(currentPage.value, totalPages.value)
  const start = (safePage - 1) * props.pageSize
  return filteredItems.value.slice(start, start + props.pageSize)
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

watch([activeTab, () => props.searchQuery], () => {
  currentPage.value = 1
})

watch(totalPages, (nextTotal) => {
  if (currentPage.value > nextTotal) {
    currentPage.value = nextTotal
  }
})

function tabCount(id: TechFeedCategory): number {
  if (id === 'all') return props.items.length
  return props.items.filter((item) => item.category === id).length
}

function goToPage(page: number) {
  currentPage.value = Math.min(Math.max(1, page), totalPages.value)
}

function resetFilters() {
  activeTab.value = 'all'
  currentPage.value = 1
  emit('clearSearch')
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

function categoryIcon(cat: TechFeedItem['category']) {
  switch (cat) {
    case 'ai':
      return Sparkles
    case 'tech':
      return Cpu
    case 'hn':
      return Terminal
    case 'arxiv':
      return BookOpen
  }
}
</script>

<template>
  <section class="feed-panel" aria-label="实时科技与 AI 情报流">
    <div class="feed-panel__head">
      <div class="feed-panel__title">
        <Flame :size="18" class="feed-panel__title-icon" />
        <h2>实时科技 &amp; AI 情报流</h2>
      </div>
      <div class="feed-panel__tabs" role="tablist" aria-label="情报分类">
        <button
          v-for="tab in feedTabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="feed-tab"
          :aria-selected="activeTab === tab.id"
          :class="{ 'is-active': activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          <span>{{ tab.label }}</span>
          <span v-if="!loading && items.length > 0" class="feed-tab__count">
            {{ tabCount(tab.id) }}
          </span>
        </button>
      </div>
    </div>

    <div v-if="errorMessage && filteredItems.length === 0" class="feed-empty">
      <p>{{ errorMessage }}</p>
      <button type="button" class="feed-retry-btn" @click="emit('refresh')">
        <RefreshCw :size="14" />
        <span>重新拉取实时资讯</span>
      </button>
    </div>

    <div v-else-if="loading" class="feed-list">
      <div v-for="n in pageSize" :key="n" class="feed-skeleton">
        <div class="feed-skel-line feed-skel-line--sm" />
        <div class="feed-skel-line feed-skel-line--lg" />
        <div class="feed-skel-line feed-skel-line--md" />
      </div>
    </div>

    <div v-else-if="filteredItems.length === 0" class="feed-empty">
      <p>没有匹配「{{ searchQuery }}」的实时情报，试试更换关键词或切换分类。</p>
      <button type="button" class="feed-retry-btn" @click="resetFilters">查看全部情报</button>
    </div>

    <template v-else>
      <div class="feed-list">
        <a
          v-for="item in pagedItems"
          :key="item.id"
          :href="item.url"
          target="_blank"
          rel="noopener noreferrer"
          class="feed-card"
        >
          <div class="feed-card__meta">
            <span class="feed-source" :class="`is-${item.category}`">
              <component :is="categoryIcon(item.category)" :size="12" />
              <span>{{ item.source }}</span>
            </span>
            <span v-if="item.tag" class="feed-tag">{{ item.tag }}</span>
            <span v-if="item.meta" class="feed-meta-text">{{ item.meta }}</span>
            <span v-if="formatRelativeTime(item.publishedAt)" class="feed-time">
              {{ formatRelativeTime(item.publishedAt) }}
            </span>
          </div>
          <div class="feed-card__body">
            <h3 class="feed-card__title">{{ item.title }}</h3>
            <ArrowUpRight :size="16" class="feed-card__arrow" />
          </div>
          <p v-if="item.summary" class="feed-card__summary">
            {{ item.summary }}
          </p>
        </a>
      </div>

      <!-- Pagination Bar -->
      <nav class="feed-pagination" aria-label="情报分页导航">
        <div class="feed-pagination__info">
          第 <strong>{{ currentPage }}</strong> / {{ totalPages }} 页 · 共
          {{ filteredItems.length }} 条
        </div>
        <div class="feed-pagination__controls">
          <button
            type="button"
            class="feed-page-btn"
            :disabled="currentPage <= 1"
            aria-label="上一页"
            @click="goToPage(currentPage - 1)"
          >
            <ChevronLeft :size="15" />
            <span>上一页</span>
          </button>

          <div class="feed-page-nums">
            <template v-for="(entry, idx) in pageNumbers" :key="`${entry}-${idx}`">
              <span v-if="entry === 'ellipsis'" class="feed-page-ellipsis">…</span>
              <button
                v-else
                type="button"
                class="feed-page-num"
                :class="{ 'is-active': entry === currentPage }"
                :aria-current="entry === currentPage ? 'page' : undefined"
                @click="goToPage(entry)"
              >
                {{ entry }}
              </button>
            </template>
          </div>

          <button
            type="button"
            class="feed-page-btn"
            :disabled="currentPage >= totalPages"
            aria-label="下一页"
            @click="goToPage(currentPage + 1)"
          >
            <span>下一页</span>
            <ChevronRight :size="15" />
          </button>
        </div>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.feed-panel {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.15rem 1.2rem;
  border-radius: 20px;
  border: 1px solid rgba(56, 224, 255, 0.16);
  background: linear-gradient(165deg, rgba(6, 17, 40, 0.84), rgba(3, 9, 24, 0.9));
  box-shadow: 0 18px 42px rgba(2, 8, 24, 0.55);
}

.feed-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.feed-panel__title {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.feed-panel__title h2 {
  margin: 0;
  font-size: 1.12rem;
  font-weight: 700;
  color: #f0f9ff;
}

.feed-panel__title-icon {
  color: #38e8ff;
}

.feed-panel__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.feed-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.34rem 0.72rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 197, 255, 0.18);
  background: rgba(9, 22, 48, 0.6);
  color: #96b9dc;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.feed-tab:hover {
  border-color: rgba(56, 224, 255, 0.48);
  color: #e6f6ff;
}

.feed-tab.is-active {
  border-color: rgba(125, 249, 255, 0.8);
  background: linear-gradient(135deg, rgba(14, 78, 134, 0.82), rgba(107, 33, 168, 0.56));
  color: #ffffff;
}

.feed-tab__count {
  padding: 0.04rem 0.38rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
}

.feed-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.feed-card {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
  padding: 0.88rem 1rem;
  border-radius: 14px;
  border: 1px solid rgba(56, 224, 255, 0.13);
  background: rgba(8, 22, 48, 0.64);
  color: inherit;
  text-decoration: none;
  transition:
    border-color 0.2s ease,
    transform 0.2s ease,
    background 0.2s ease;
}

.feed-card:hover {
  border-color: rgba(125, 249, 255, 0.54);
  background: rgba(12, 32, 68, 0.8);
  transform: translateY(-1px);
}

.feed-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  font-size: 0.74rem;
}

.feed-source {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  font-weight: 600;
}

.feed-source.is-ai {
  background: rgba(56, 232, 255, 0.15);
  color: #7df9ff;
}

.feed-source.is-tech {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
}

.feed-source.is-hn {
  background: rgba(245, 158, 11, 0.16);
  color: #fcd34d;
}

.feed-source.is-arxiv {
  background: rgba(217, 70, 239, 0.16);
  color: #f0abfc;
}

.feed-tag {
  padding: 0.1rem 0.42rem;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #cbd5e1;
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.feed-meta-text {
  color: #82a7cf;
}

.feed-time {
  margin-left: auto;
  color: #6b8db3;
  font-variant-numeric: tabular-nums;
}

.feed-card__body {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.65rem;
}

.feed-card__title {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 600;
  line-height: 1.44;
  color: #f1f8ff;
}

.feed-card:hover .feed-card__title {
  color: #8ef7ff;
}

.feed-card__arrow {
  flex-shrink: 0;
  margin-top: 0.14rem;
  color: #5ea3d4;
  transition: transform 0.18s ease, color 0.18s ease;
}

.feed-card:hover .feed-card__arrow {
  color: #7df9ff;
  transform: translate(2px, -2px);
}

.feed-card__summary {
  margin: 0;
  color: #8fb0d4;
  font-size: 0.82rem;
  line-height: 1.52;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Pagination Bar */
.feed-pagination {
  margin-top: 0.2rem;
  padding-top: 0.85rem;
  border-top: 1px solid rgba(56, 224, 255, 0.14);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.feed-pagination__info {
  font-size: 0.8rem;
  color: #86a9cf;
  font-variant-numeric: tabular-nums;
}

.feed-pagination__info strong {
  color: #7df9ff;
}

.feed-pagination__controls {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.feed-page-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.36rem 0.72rem;
  border-radius: 10px;
  border: 1px solid rgba(56, 224, 255, 0.24);
  background: rgba(10, 28, 60, 0.68);
  color: #d7f1ff;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.feed-page-btn:hover:not(:disabled) {
  border-color: rgba(125, 249, 255, 0.72);
  background: rgba(16, 48, 92, 0.86);
}

.feed-page-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.feed-page-nums {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.feed-page-num {
  min-width: 30px;
  height: 30px;
  padding: 0 0.4rem;
  border-radius: 9px;
  border: 1px solid rgba(148, 197, 255, 0.18);
  background: rgba(8, 22, 48, 0.65);
  color: #9ec0e4;
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: all 0.18s ease;
}

.feed-page-num:hover {
  border-color: rgba(56, 224, 255, 0.55);
  color: #ffffff;
}

.feed-page-num.is-active {
  border-color: rgba(125, 249, 255, 0.85);
  background: linear-gradient(135deg, rgba(14, 96, 158, 0.9), rgba(126, 34, 206, 0.72));
  color: #ffffff;
}

.feed-page-ellipsis {
  padding: 0 0.2rem;
  color: #6b8db3;
  font-size: 0.82rem;
}

/* Skeleton & Empty */
.feed-skeleton {
  padding: 0.95rem 1rem;
  border-radius: 14px;
  border: 1px solid rgba(56, 224, 255, 0.12);
  background: rgba(8, 22, 48, 0.55);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.feed-skel-line {
  height: 11px;
  border-radius: 6px;
  background: linear-gradient(
    90deg,
    rgba(56, 224, 255, 0.08),
    rgba(125, 249, 255, 0.18),
    rgba(56, 224, 255, 0.08)
  );
  background-size: 200% 100%;
  animation: feed-shimmer 1.4s ease infinite;
}

.feed-skel-line--sm {
  width: 32%;
}

.feed-skel-line--lg {
  width: 88%;
  height: 15px;
}

.feed-skel-line--md {
  width: 66%;
}

@keyframes feed-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.feed-empty {
  padding: 2.2rem 1.4rem;
  border-radius: 14px;
  border: 1px dashed rgba(56, 224, 255, 0.24);
  background: rgba(7, 19, 44, 0.45);
  text-align: center;
  color: #96b9dc;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
}

.feed-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.48rem 0.95rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 224, 255, 0.45);
  background: rgba(14, 58, 104, 0.65);
  color: #e6f9ff;
  font-size: 0.84rem;
  cursor: pointer;
}

@media (max-width: 640px) {
  .feed-panel {
    padding: 0.95rem;
  }

  .feed-page-btn span {
    display: none;
  }
}
</style>
