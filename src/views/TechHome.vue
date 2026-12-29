<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowUpRight,
  Cpu,
  Globe,
  Layers,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-vue-next'
import TechFeedPanel, { type TechFeedItem } from '@/components/TechFeedPanel.vue'
import {
  techEcosystemLinks,
  techRadarTracks,
  type TechEcosystemLink,
  type TechRadarTrack,
} from '@/data/techIntel'

type EcoCategory = 'all' | TechEcosystemLink['category']

interface TechFeedPayload {
  updatedAt: string
  sources: {
    id: 'ai' | 'tech' | 'auto' | 'hn' | 'game'
    label: string
    ok: boolean
    count: number
  }[]
  items: TechFeedItem[]
}

const emit = defineEmits<{
  back: []
}>()

const feed = ref<TechFeedPayload | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const errorMessage = ref('')
const activeEcoTab = ref<EcoCategory>('all')
const searchQuery = ref('')
const expandedTrackId = ref<string>(techRadarTracks[0]?.id ?? '')

let activeController: AbortController | null = null
let disposed = false

const ecoTabs: readonly { id: EcoCategory; label: string }[] = [
  { id: 'all', label: '全部生态' },
  { id: 'AI Labs', label: 'AI Labs' },
  { id: 'Models & Arena', label: '模型与榜单' },
  { id: 'Research & Code', label: '论文与开源' },
  { id: 'Hardware & Infra', label: '算力与芯片' },
]

const quickKeywords = ['AI', '大模型', 'Agent', '汽车', '智驾', '游戏', '芯片', '机器人', 'NVIDIA'] as const

const updatedTimeText = computed(() => {
  const ts = feed.value?.updatedAt
  if (!ts) return '同步中'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('zh-CN', { hour12: false })
})

const onlineSourcesCount = computed(() => {
  const list = feed.value?.sources ?? []
  return list.filter((s) => s.ok).length
})

const filteredEcoLinks = computed<readonly TechEcosystemLink[]>(() => {
  if (activeEcoTab.value === 'all') return techEcosystemLinks
  return techEcosystemLinks.filter((link) => link.category === activeEcoTab.value)
})

function toggleTrack(track: TechRadarTrack) {
  expandedTrackId.value = expandedTrackId.value === track.id ? '' : track.id
}

function applyKeyword(kw: string) {
  searchQuery.value = searchQuery.value === kw ? '' : kw
}

async function fetchFeed(manual = false) {
  if (disposed) return
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller

  if (manual) refreshing.value = true
  else if (!feed.value) loading.value = true

  const timeoutId = window.setTimeout(() => controller.abort(), 14000)

  try {
    const res = await fetch(`api/tech-feed${manual ? '?refresh=1' : ''}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = (await res.json()) as TechFeedPayload
    if (disposed || activeController !== controller) return
    feed.value = json
    errorMessage.value =
      json.items.length === 0 ? '暂未拉取到外部实时快讯，可点击刷新重试' : ''
  } catch (err) {
    if (disposed || activeController !== controller) return
    errorMessage.value = controller.signal.aborted
      ? '拉取实时情报超时，请点击刷新重试'
      : err instanceof Error
        ? `暂时无法连接实时情报源（${err.message}）`
        : '暂时无法连接实时情报源'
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
  document.title = '前沿科技与 AI 情报台 · Technology'
  void fetchFeed(false)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  disposed = true
  activeController?.abort()
  window.removeEventListener('keydown', handleKeydown)
  document.title = '光影主题画廊 · 交互视界'
})
</script>

<template>
  <div class="tech-page">
    <!-- Ambient cyber backdrop -->
    <div class="tech-bg" aria-hidden="true">
      <div class="tech-bg__orb tech-bg__orb--cyan" />
      <div class="tech-bg__orb tech-bg__orb--violet" />
      <div class="tech-bg__grid" />
    </div>

    <!-- Top sticky HUD bar -->
    <header class="tech-topbar">
      <div class="tech-topbar__inner">
        <div class="tech-topbar__left">
          <button type="button" class="tech-back-btn" @click="emit('back')">
            <ArrowLeft :size="16" />
            <span>返回主页</span>
          </button>
          <span class="tech-topbar__divider" aria-hidden="true" />
          <div class="tech-brand">
            <Cpu :size="16" class="tech-brand__icon" />
            <span class="tech-brand__code">TECH // AI PULSE</span>
          </div>
        </div>

        <div class="tech-topbar__right">
          <div class="tech-status-pill" :class="{ 'is-live': onlineSourcesCount > 0 }">
            <span class="tech-status-pill__dot" />
            <span>{{ onlineSourcesCount }}/4 情报源在线</span>
            <span class="tech-status-pill__time">更新 {{ updatedTimeText }}</span>
          </div>
          <button
            type="button"
            class="tech-refresh-btn"
            :disabled="refreshing"
            @click="fetchFeed(true)"
          >
            <RefreshCw :size="15" :class="{ 'is-spinning': refreshing }" />
            <span>{{ refreshing ? '同步中' : '刷新' }}</span>
          </button>
        </div>
      </div>
    </header>

    <main class="tech-main">
      <!-- Hero Command Section -->
      <section class="tech-hero">
        <div class="tech-hero__eyebrow">
          <Sparkles :size="14" />
          <span>INNOVATION &amp; ARTIFICIAL INTELLIGENCE RADAR</span>
        </div>
        <h1 class="tech-hero__title">前沿科技 · AI 进化视界</h1>
        <p class="tech-hero__subtitle">
          实时聚合全球人工智能、硬核科技、Hacker News 极客热议与 arXiv 最新学术论文，一站洞察下一代技术浪潮。
        </p>

        <!-- Search & Quick Filter Bar -->
        <div class="tech-search-bar">
          <div class="tech-search-input-wrap">
            <Search :size="17" class="tech-search-input-wrap__icon" />
            <input
              v-model="searchQuery"
              type="text"
              class="tech-search-input"
              placeholder="搜索实时资讯、模型名称、论文关键词（如 DeepSeek、Agent、NVIDIA、LLM）..."
              aria-label="搜索科技与 AI 资讯"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="tech-search-clear"
              aria-label="清空搜索"
              @click="searchQuery = ''"
            >
              <X :size="15" />
            </button>
          </div>
          <div class="tech-quick-chips">
            <button
              v-for="kw in quickKeywords"
              :key="kw"
              type="button"
              class="tech-chip"
              :class="{ 'is-active': searchQuery.toLowerCase() === kw.toLowerCase() }"
              @click="applyKeyword(kw)"
            >
              # {{ kw }}
            </button>
          </div>
        </div>
      </section>

      <!-- Main Intelligence Bento Layout -->
      <section class="tech-bento">
        <!-- Left: Paginated Live Multi-Source Intelligence Feed Component -->
        <TechFeedPanel
          :items="feed?.items ?? []"
          :loading="loading"
          :error-message="errorMessage"
          :search-query="searchQuery"
          :page-size="6"
          @refresh="fetchFeed(true)"
          @clear-search="searchQuery = ''"
        />

        <!-- Right: Frontier Tech Radar Sidebar -->
        <aside class="tech-radar-col">
          <div class="tech-section-head tech-section-head--compact">
            <div class="tech-section-title">
              <Radar :size="18" class="tech-icon-violet" />
              <h2>前沿技术风向标</h2>
            </div>
            <span class="tech-radar-hint">点击展开突破亮点</span>
          </div>

          <div class="tech-radar-list">
            <article
              v-for="track in techRadarTracks"
              :key="track.id"
              class="tech-radar-card"
              :class="[
                `is-accent-${track.accent}`,
                { 'is-expanded': expandedTrackId === track.id },
              ]"
            >
              <button
                type="button"
                class="tech-radar-card__trigger"
                :aria-expanded="expandedTrackId === track.id"
                @click="toggleTrack(track)"
              >
                <div class="tech-radar-card__top">
                  <span class="tech-radar-code">{{ track.code }}</span>
                  <span class="tech-radar-stage">{{ track.stage }}</span>
                </div>
                <h3 class="tech-radar-card__title">{{ track.title }}</h3>
                <p class="tech-radar-card__sub">{{ track.subtitle }}</p>
                <div class="tech-heat-row">
                  <span class="tech-heat-label">前沿热度</span>
                  <div class="tech-heat-bar">
                    <div class="tech-heat-bar__fill" :style="{ width: `${track.heat}%` }" />
                  </div>
                  <span class="tech-heat-val">{{ track.heat }}</span>
                </div>
              </button>

              <div v-if="expandedTrackId === track.id" class="tech-radar-card__detail">
                <p class="tech-radar-summary">{{ track.summary }}</p>
                <ul class="tech-breakthroughs">
                  <li v-for="(point, idx) in track.breakthroughs" :key="idx">
                    {{ point }}
                  </li>
                </ul>
                <div class="tech-track-keywords">
                  <button
                    v-for="kw in track.keywords"
                    :key="kw"
                    type="button"
                    class="tech-mini-kw"
                    @click="applyKeyword(kw)"
                  >
                    {{ kw }}
                  </button>
                </div>
              </div>
            </article>
          </div>
        </aside>
      </section>

      <!-- Global AI & Tech Ecosystem Matrix -->
      <section class="tech-eco-section">
        <div class="tech-section-head">
          <div class="tech-section-title">
            <Globe :size="18" class="tech-icon-cyan" />
            <h2>全球 AI 与前沿科技生态直达</h2>
          </div>
          <div class="tech-tabs" role="tablist" aria-label="生态分类">
            <button
              v-for="tab in ecoTabs"
              :key="tab.id"
              type="button"
              role="tab"
              class="tech-tab"
              :aria-selected="activeEcoTab === tab.id"
              :class="{ 'is-active': activeEcoTab === tab.id }"
              @click="activeEcoTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <div class="tech-eco-grid">
          <a
            v-for="link in filteredEcoLinks"
            :key="link.name"
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            class="tech-eco-card"
          >
            <div class="tech-eco-card__head">
              <div class="tech-eco-card__title-wrap">
                <Layers :size="15" class="tech-eco-card__icon" />
                <span class="tech-eco-card__name">{{ link.name }}</span>
              </div>
              <span class="tech-eco-card__badge">{{ link.badge }}</span>
            </div>
            <p class="tech-eco-card__desc">{{ link.description }}</p>
            <div class="tech-eco-card__foot">
              <span>{{ link.category }}</span>
              <ArrowUpRight :size="15" class="tech-eco-card__arrow" />
            </div>
          </a>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.tech-page {
  position: relative;
  height: 100vh;
  height: 100svh;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
  background: #020714;
  color: #e6f2ff;
  font-family:
    'Inter',
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    Roboto,
    sans-serif;
}

/* Ambient Sci-Fi Cyber Background */
.tech-bg {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.tech-bg__orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(110px);
  opacity: 0.34;
}

.tech-bg__orb--cyan {
  top: -140px;
  left: 12%;
  width: 560px;
  height: 560px;
  background: radial-gradient(circle, rgba(56, 232, 255, 0.52), transparent 68%);
}

.tech-bg__orb--violet {
  top: 18%;
  right: -120px;
  width: 540px;
  height: 540px;
  background: radial-gradient(circle, rgba(217, 70, 239, 0.42), transparent 68%);
}

.tech-bg__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(56, 224, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 224, 255, 0.045) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 85% 65% at 50% 18%, #000 30%, transparent 100%);
}

/* Topbar */
.tech-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  background: rgba(3, 10, 26, 0.78);
  border-bottom: 1px solid rgba(56, 224, 255, 0.14);
}

.tech-topbar__inner {
  max-width: 1320px;
  margin: 0 auto;
  padding: 0.85rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.tech-topbar__left,
.tech-topbar__right {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.tech-back-btn {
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

.tech-back-btn:hover {
  border-color: rgba(125, 249, 255, 0.72);
  background: rgba(18, 52, 98, 0.82);
  transform: translateX(-2px);
}

.tech-topbar__divider {
  width: 1px;
  height: 18px;
  background: rgba(148, 197, 255, 0.22);
}

.tech-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #7df9ff;
}

.tech-brand__icon {
  color: #38e8ff;
}

.tech-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.36rem 0.8rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 197, 255, 0.18);
  background: rgba(10, 22, 46, 0.65);
  font-size: 0.78rem;
  color: #a5c4e6;
}

.tech-status-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
}

.tech-status-pill.is-live .tech-status-pill__dot {
  background: #22f0b2;
  box-shadow: 0 0 10px rgba(34, 240, 178, 0.85);
}

.tech-status-pill__time {
  color: #6e92ba;
  font-variant-numeric: tabular-nums;
}

.tech-refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.42rem 0.85rem;
  border-radius: 999px;
  border: 1px solid rgba(217, 70, 239, 0.36);
  background: rgba(88, 28, 135, 0.28);
  color: #f5d0fe;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.tech-refresh-btn:hover:not(:disabled) {
  border-color: rgba(232, 121, 249, 0.78);
  background: rgba(126, 34, 206, 0.42);
}

.tech-refresh-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.is-spinning {
  animation: tech-spin 0.9s linear infinite;
}

@keyframes tech-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Main Container */
.tech-main {
  position: relative;
  z-index: 1;
  max-width: 1320px;
  margin: 0 auto;
  padding: 2.4rem 1.5rem 4.5rem;
  display: flex;
  flex-direction: column;
  gap: 2.8rem;
}

/* Hero */
.tech-hero {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.tech-hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  width: fit-content;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 232, 255, 0.3);
  background: rgba(8, 32, 68, 0.55);
  color: #7df9ff;
  font-size: 0.74rem;
  font-weight: 600;
  letter-spacing: 0.16em;
}

.tech-hero__title {
  margin: 0;
  font-size: clamp(2rem, 4.4vw, 3.25rem);
  font-weight: 800;
  letter-spacing: -0.025em;
  line-height: 1.12;
  background: linear-gradient(100deg, #ffffff 0%, #99f6ff 48%, #e879f9 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.tech-hero__subtitle {
  margin: 0;
  max-width: 46rem;
  color: #9bb8d9;
  font-size: 1rem;
  line-height: 1.7;
}

/* Search & Chips */
.tech-search-bar {
  margin-top: 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.tech-search-input-wrap {
  position: relative;
  max-width: 42rem;
}

.tech-search-input-wrap__icon {
  position: absolute;
  left: 1rem;
  top: 50%;
  transform: translateY(-50%);
  color: #56c2e8;
  pointer-events: none;
}

.tech-search-input {
  width: 100%;
  padding: 0.82rem 2.6rem 0.82rem 2.75rem;
  border-radius: 14px;
  border: 1px solid rgba(56, 224, 255, 0.24);
  background: rgba(7, 18, 42, 0.78);
  color: #edf7ff;
  font-size: 0.94rem;
  outline: none;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.tech-search-input::placeholder {
  color: #6787ad;
}

.tech-search-input:focus {
  border-color: rgba(125, 249, 255, 0.72);
  box-shadow: 0 0 0 3px rgba(56, 224, 255, 0.14);
}

.tech-search-clear {
  position: absolute;
  right: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 50%;
  background: rgba(148, 197, 255, 0.14);
  color: #cce7ff;
  cursor: pointer;
}

.tech-quick-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.tech-chip {
  padding: 0.3rem 0.72rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 224, 255, 0.18);
  background: rgba(10, 26, 56, 0.55);
  color: #9cc6ea;
  font-size: 0.8rem;
  cursor: pointer;
  transition: all 0.18s ease;
}

.tech-chip:hover,
.tech-chip.is-active {
  border-color: rgba(125, 249, 255, 0.75);
  background: rgba(14, 62, 108, 0.75);
  color: #ffffff;
}

/* Bento Layout */
.tech-bento {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.95fr);
  gap: 1.75rem;
  align-items: start;
}

.tech-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.tech-section-head--compact {
  margin-bottom: 1rem;
}

.tech-section-title {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}

.tech-section-title h2 {
  margin: 0;
  font-size: 1.18rem;
  font-weight: 700;
  color: #f0f9ff;
}

.tech-icon-cyan {
  color: #38e8ff;
}

.tech-icon-violet {
  color: #e879f9;
}

.tech-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.42rem;
}

.tech-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  padding: 0.38rem 0.78rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 197, 255, 0.18);
  background: rgba(9, 22, 48, 0.6);
  color: #96b9dc;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.tech-tab:hover {
  border-color: rgba(56, 224, 255, 0.45);
  color: #e6f6ff;
}

.tech-tab.is-active {
  border-color: rgba(125, 249, 255, 0.78);
  background: linear-gradient(135deg, rgba(14, 78, 134, 0.8), rgba(107, 33, 168, 0.55));
  color: #ffffff;
}

.tech-tab__count {
  padding: 0.05rem 0.42rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}

/* Feed Cards */
.tech-feed-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tech-feed-card {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 1.05rem 1.2rem;
  border-radius: 16px;
  border: 1px solid rgba(56, 224, 255, 0.15);
  background: linear-gradient(155deg, rgba(8, 22, 48, 0.78), rgba(4, 12, 30, 0.85));
  color: inherit;
  text-decoration: none;
  transition:
    border-color 0.22s ease,
    transform 0.22s ease,
    box-shadow 0.22s ease;
}

.tech-feed-card:hover {
  border-color: rgba(125, 249, 255, 0.55);
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(4, 18, 46, 0.65);
}

.tech-feed-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.76rem;
}

.tech-source-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  font-weight: 600;
}

.tech-source-badge.is-ai {
  background: rgba(56, 232, 255, 0.15);
  color: #7df9ff;
}

.tech-source-badge.is-tech {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
}

.tech-source-badge.is-hn {
  background: rgba(245, 158, 11, 0.16);
  color: #fcd34d;
}

.tech-source-badge.is-arxiv {
  background: rgba(217, 70, 239, 0.16);
  color: #f0abfc;
}

.tech-tag-pill {
  padding: 0.12rem 0.45rem;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #cbd5e1;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.tech-meta-text {
  color: #82a7cf;
}

.tech-time-text {
  margin-left: auto;
  color: #6b8db3;
  font-variant-numeric: tabular-nums;
}

.tech-feed-card__body {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.tech-feed-card__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.48;
  color: #f1f8ff;
}

.tech-feed-card:hover .tech-feed-card__title {
  color: #8ef7ff;
}

.tech-feed-card__arrow {
  flex-shrink: 0;
  margin-top: 0.15rem;
  color: #5ea3d4;
  transition: transform 0.2s ease, color 0.2s ease;
}

.tech-feed-card:hover .tech-feed-card__arrow {
  color: #7df9ff;
  transform: translate(2px, -2px);
}

.tech-feed-card__summary {
  margin: 0;
  color: #8fb0d4;
  font-size: 0.86rem;
  line-height: 1.6;
}

/* Skeleton & Empty */
.tech-feed-skeleton {
  padding: 1.1rem 1.2rem;
  border-radius: 16px;
  border: 1px solid rgba(56, 224, 255, 0.12);
  background: rgba(8, 22, 48, 0.55);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.tech-skel-line {
  height: 12px;
  border-radius: 6px;
  background: linear-gradient(90deg, rgba(56, 224, 255, 0.08), rgba(125, 249, 255, 0.18), rgba(56, 224, 255, 0.08));
  background-size: 200% 100%;
  animation: tech-shimmer 1.4s ease infinite;
}

.tech-skel-line--sm {
  width: 32%;
}

.tech-skel-line--lg {
  width: 88%;
  height: 16px;
}

.tech-skel-line--md {
  width: 68%;
}

@keyframes tech-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.tech-empty-card {
  padding: 2.2rem 1.5rem;
  border-radius: 16px;
  border: 1px dashed rgba(56, 224, 255, 0.26);
  background: rgba(7, 19, 44, 0.55);
  text-align: center;
  color: #96b9dc;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
}

.tech-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 1rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 224, 255, 0.45);
  background: rgba(14, 58, 104, 0.65);
  color: #e6f9ff;
  font-size: 0.85rem;
  cursor: pointer;
}

/* Right Column: Tech Radar */
.tech-radar-hint {
  font-size: 0.78rem;
  color: #7093ba;
}

.tech-radar-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tech-radar-card {
  border-radius: 16px;
  border: 1px solid rgba(148, 197, 255, 0.16);
  background: linear-gradient(160deg, rgba(10, 24, 54, 0.82), rgba(5, 12, 30, 0.9));
  overflow: hidden;
  transition: border-color 0.22s ease;
}

.tech-radar-card.is-expanded {
  border-color: rgba(125, 249, 255, 0.48);
}

.tech-radar-card__trigger {
  width: 100%;
  padding: 1rem 1.15rem;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.tech-radar-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.72rem;
}

.tech-radar-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #7df9ff;
}

.tech-radar-stage {
  padding: 0.12rem 0.5rem;
  border-radius: 999px;
  background: rgba(217, 70, 239, 0.15);
  color: #f0abfc;
  font-weight: 600;
}

.tech-radar-card__title {
  margin: 0.15rem 0 0;
  font-size: 0.98rem;
  font-weight: 700;
  color: #f1f8ff;
}

.tech-radar-card__sub {
  margin: 0;
  font-size: 0.76rem;
  color: #7093ba;
}

.tech-heat-row {
  margin-top: 0.45rem;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 0.74rem;
  color: #8eb2d8;
}

.tech-heat-bar {
  flex: 1;
  height: 5px;
  border-radius: 999px;
  background: rgba(148, 197, 255, 0.14);
  overflow: hidden;
}

.tech-heat-bar__fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #38e8ff, #e879f9);
}

.tech-heat-val {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: #a5f3fc;
}

.tech-radar-card__detail {
  padding: 0 1.15rem 1.1rem;
  border-top: 1px solid rgba(56, 224, 255, 0.12);
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.tech-radar-summary {
  margin: 0.75rem 0 0;
  font-size: 0.84rem;
  line-height: 1.65;
  color: #a4c3e6;
}

.tech-breakthroughs {
  margin: 0;
  padding-left: 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.82rem;
  line-height: 1.55;
  color: #cde4fb;
}

.tech-track-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tech-mini-kw {
  padding: 0.2rem 0.55rem;
  border-radius: 8px;
  border: 1px solid rgba(56, 224, 255, 0.24);
  background: rgba(14, 46, 86, 0.55);
  color: #8eeeff;
  font-size: 0.74rem;
  cursor: pointer;
  transition: all 0.16s ease;
}

.tech-mini-kw:hover {
  border-color: rgba(125, 249, 255, 0.75);
  background: rgba(20, 74, 128, 0.8);
}

/* Global Ecosystem Matrix */
.tech-eco-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
  gap: 0.95rem;
}

.tech-eco-card {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 1rem 1.1rem;
  border-radius: 15px;
  border: 1px solid rgba(56, 224, 255, 0.14);
  background: rgba(7, 19, 44, 0.72);
  color: inherit;
  text-decoration: none;
  transition:
    border-color 0.2s ease,
    transform 0.2s ease,
    background 0.2s ease;
}

.tech-eco-card:hover {
  border-color: rgba(125, 249, 255, 0.58);
  background: rgba(12, 34, 72, 0.85);
  transform: translateY(-2px);
}

.tech-eco-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.tech-eco-card__title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.tech-eco-card__icon {
  color: #38e8ff;
}

.tech-eco-card__name {
  font-size: 0.96rem;
  font-weight: 700;
  color: #f0f9ff;
}

.tech-eco-card__badge {
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background: rgba(56, 232, 255, 0.12);
  color: #7df9ff;
  font-size: 0.7rem;
  font-weight: 600;
}

.tech-eco-card__desc {
  margin: 0;
  font-size: 0.83rem;
  line-height: 1.55;
  color: #8eb0d4;
  flex: 1;
}

.tech-eco-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.74rem;
  color: #678bb4;
}

.tech-eco-card__arrow {
  color: #5ca2d6;
  transition: transform 0.18s ease, color 0.18s ease;
}

.tech-eco-card:hover .tech-eco-card__arrow {
  color: #7df9ff;
  transform: translate(2px, -2px);
}

@media (max-width: 960px) {
  .tech-bento {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .tech-topbar__inner {
    padding: 0.75rem 1rem;
  }

  .tech-status-pill__time {
    display: none;
  }

  .tech-main {
    padding: 1.6rem 1rem 3.5rem;
  }
}
</style>
