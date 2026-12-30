<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  Check,
  Copy,
  Database,
  Globe,
  Images,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-vue-next'
import type {
  ServiceCategory,
  ServiceEntry,
  ServicesStatusResponse,
} from '@/types/servicesStatus'

const emit = defineEmits<{
  back: []
  gallery: []
}>()

const GALLERY_TITLE = '光影主题画廊 · 交互视界'

const data = ref<ServicesStatusResponse | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const errorMessage = ref('')
const activeCategory = ref<'all' | ServiceCategory>('all')
const copiedKey = ref<string | null>(null)
let copiedTimer: number | null = null
let pollTimer: number | null = null
let activeController: AbortController | null = null
let disposed = false
const REQUEST_TIMEOUT_MS = 10000

const categoryTabs: readonly { id: 'all' | ServiceCategory; label: string }[] = [
  { id: 'all', label: '全部服务' },
  { id: 'gateway', label: '网关与反代' },
  { id: 'webapp', label: 'Web 应用' },
  { id: 'database', label: '数据库与缓存' },
  { id: 'runtime', label: '运行环境' },
]

const filteredServices = computed<ServiceEntry[]>(() => {
  const list = data.value?.services ?? []
  if (activeCategory.value === 'all') return list
  return list.filter((item) => item.category === activeCategory.value)
})

const updatedTimeText = computed(() => {
  const ts = data.value?.timestamp
  if (!ts) return '—'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('zh-CN', { hour12: false })
})

function categoryIcon(category: ServiceCategory) {
  switch (category) {
    case 'gateway':
      return ShieldCheck
    case 'webapp':
      return Globe
    case 'database':
      return Database
    case 'runtime':
      return Boxes
  }
}

function categoryLabel(category: ServiceCategory) {
  switch (category) {
    case 'gateway':
      return '网关反代'
    case 'webapp':
      return 'Web 应用'
    case 'database':
      return '数据库 / 缓存'
    case 'runtime':
      return '运行环境'
  }
}

function isInternalHash(url: string) {
  return url.startsWith('#/')
}

async function fetchStatus(manual = false) {
  if (disposed) return

  activeController?.abort()
  const controller = new AbortController()
  activeController = controller

  if (manual) refreshing.value = true
  else if (!data.value) loading.value = true

  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const res = await fetch('api/services-status', {
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = (await res.json()) as ServicesStatusResponse
    if (disposed || activeController !== controller) return
    data.value = json
    errorMessage.value = ''
  } catch (err) {
    if (disposed || activeController !== controller) return
    if (controller.signal.aborted) {
      errorMessage.value = '获取服务状态超时，请稍后重试'
    } else {
      errorMessage.value =
        err instanceof Error ? `无法获取服务状态（${err.message}）` : '无法获取服务状态'
    }
  } finally {
    window.clearTimeout(timeoutId)
    if (!disposed && activeController === controller) {
      activeController = null
      loading.value = false
      refreshing.value = false
    }
  }
}

function handleVisibilityChange() {
  if (disposed) return
  if (document.hidden) {
    activeController?.abort()
  } else {
    void fetchStatus()
  }
}

async function copyCommand(key: string, command: string) {
  try {
    await navigator.clipboard.writeText(command)
    copiedKey.value = key
    if (copiedTimer !== null) window.clearTimeout(copiedTimer)
    copiedTimer = window.setTimeout(() => {
      copiedKey.value = null
      copiedTimer = null
    }, 1600)
  } catch {
    // Fallback ignored when clipboard permission is unavailable
  }
}

onMounted(() => {
  document.title = '服务监控与配置总览 · 本站服务'
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void fetchStatus()
  pollTimer = window.setInterval(() => {
    if (!document.hidden) void fetchStatus()
  }, 15000)
})

onBeforeUnmount(() => {
  disposed = true
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  activeController?.abort()
  document.title = GALLERY_TITLE
  if (pollTimer !== null) window.clearInterval(pollTimer)
  if (copiedTimer !== null) window.clearTimeout(copiedTimer)
})
</script>

<template>
  <div class="services-page">
    <div class="services-backdrop" aria-hidden="true">
      <div class="services-backdrop__glow services-backdrop__glow--left" />
      <div class="services-backdrop__glow services-backdrop__glow--right" />
      <div class="services-backdrop__grid" />
    </div>

    <div class="services-shell">
      <header class="services-topbar">
        <div class="services-topbar__nav">
          <button type="button" class="nav-pill" @click="emit('back')">
            <ArrowLeft :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>返回导航</span>
          </button>
          <button type="button" class="nav-pill nav-pill--ghost" @click="emit('gallery')">
            <Images :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>返回主页</span>
          </button>
          <a href="#/gacha" class="nav-pill nav-pill--gacha">
            <Sparkles :size="15" :stroke-width="1.9" aria-hidden="true" />
            <span>星穹抽卡</span>
          </a>
        </div>

        <button
          type="button"
          class="nav-pill nav-pill--accent"
          :disabled="refreshing"
          @click="fetchStatus(true)"
        >
          <RefreshCw
            :size="15"
            :stroke-width="1.9"
            :class="{ 'is-spinning': refreshing }"
            aria-hidden="true"
          />
          <span>{{ refreshing ? '检测中...' : '刷新状态' }}</span>
        </button>
      </header>

      <section class="services-hero">
        <div class="services-hero__text">
          <p class="services-hero__eyebrow">
            <Server :size="14" :stroke-width="1.9" aria-hidden="true" />
            <span>SERVER SERVICES &amp; CONFIGURATION DIRECTORY</span>
          </p>
          <h1>服务监控与配置总览</h1>
          <p class="services-hero__desc">
            集中展示当前服务器运行中的 Caddy 网关、青龙面板、Redis、MySQL、IT-Tools、Webpage API 与容器环境状态、端口路由、配置文件路径及常用运维命令。
          </p>
        </div>

        <div class="services-stats" aria-label="服务运行概览">
          <div class="stat-card">
            <span class="stat-card__label">运行中 / 总计</span>
            <strong class="stat-card__value stat-card__value--ok">
              {{ data ? `${data.summary.running} / ${data.summary.total}` : '—' }}
            </strong>
          </div>
          <div class="stat-card">
            <span class="stat-card__label">主机名</span>
            <strong class="stat-card__value">{{ data?.hostname ?? '—' }}</strong>
          </div>
          <div class="stat-card">
            <span class="stat-card__label">最后刷新</span>
            <strong class="stat-card__value">{{ updatedTimeText }}</strong>
          </div>
        </div>
      </section>

      <nav class="category-bar" aria-label="按类别筛选服务">
        <button
          v-for="tab in categoryTabs"
          :key="tab.id"
          type="button"
          class="category-tab"
          :class="{ 'is-active': activeCategory === tab.id }"
          @click="activeCategory = tab.id"
        >
          {{ tab.label }}
        </button>
      </nav>

      <div v-if="errorMessage" class="status-banner status-banner--error" role="alert">
        {{ errorMessage }}
      </div>

      <div v-if="loading" class="services-loading">正在探测本机服务状态与配置...</div>

      <main v-else class="services-grid">
        <article
          v-for="service in filteredServices"
          :key="service.id"
          class="service-card"
          :data-category="service.category"
        >
          <header class="service-card__head">
            <div class="service-card__title-group">
              <span class="service-card__icon" :data-category="service.category" aria-hidden="true">
                <component :is="categoryIcon(service.category)" :size="20" :stroke-width="1.8" />
              </span>
              <div>
                <div class="service-card__title-row">
                  <h2>{{ service.name }}</h2>
                  <span class="category-chip">{{ categoryLabel(service.category) }}</span>
                </div>
                <p class="service-card__en">{{ service.englishName }}</p>
              </div>
            </div>

            <span class="status-pill" :class="`status-pill--${service.status}`">
              <span class="status-pill__dot" aria-hidden="true" />
              <span>{{ service.statusText }}</span>
            </span>
          </header>

          <p class="service-card__summary">{{ service.summary }}</p>

          <div class="service-card__metrics">
            <span class="metric-chip">
              <Activity :size="13" aria-hidden="true" />
              <span>{{ service.listenAddress }}</span>
            </span>
            <span class="metric-chip">{{ service.protocol }}</span>
            <span v-if="service.memoryMb !== null" class="metric-chip">
              内存 {{ service.memoryMb }} MB
            </span>
            <span v-if="service.latencyMs !== null" class="metric-chip">
              探测 {{ service.latencyMs }} ms
            </span>
          </div>

          <dl class="config-list">
            <div v-for="cfg in service.configs" :key="cfg.label" class="config-row">
              <dt>{{ cfg.label }}</dt>
              <dd :class="{ 'is-mono': cfg.mono }">{{ cfg.value }}</dd>
            </div>
          </dl>

          <div v-if="service.commands.length > 0" class="ops-block">
            <p class="ops-block__title">
              <Terminal :size="13" aria-hidden="true" />
              <span>常用运维命令</span>
            </p>
            <div class="ops-list">
              <div
                v-for="cmd in service.commands"
                :key="cmd.label"
                class="ops-item"
              >
                <span class="ops-item__label">{{ cmd.label }}</span>
                <code class="ops-item__code">{{ cmd.command }}</code>
                <button
                  type="button"
                  class="ops-item__copy"
                  :aria-label="`复制命令：${cmd.label}`"
                  @click="copyCommand(`${service.id}:${cmd.label}`, cmd.command)"
                >
                  <Check
                    v-if="copiedKey === `${service.id}:${cmd.label}`"
                    :size="13"
                    aria-hidden="true"
                  />
                  <Copy v-else :size="13" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <footer v-if="service.entryUrl" class="service-card__foot">
            <a
              v-if="isInternalHash(service.entryUrl)"
              class="entry-btn"
              :href="service.entryUrl"
            >
              <span>{{ service.entryLabel ?? '进入页面' }}</span>
              <ArrowUpRight :size="15" aria-hidden="true" />
            </a>
            <a
              v-else
              class="entry-btn"
              :href="service.entryUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{{ service.entryLabel ?? '打开服务' }}</span>
              <ArrowUpRight :size="15" aria-hidden="true" />
            </a>
          </footer>
        </article>
      </main>
    </div>
  </div>
</template>

<style scoped>
.services-page {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #060b12;
  color: #f1f5f9;
}

.services-backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}

.services-backdrop__glow {
  position: absolute;
  width: 44rem;
  height: 44rem;
  border-radius: 50%;
  filter: blur(90px);
  opacity: 0.24;
}

.services-backdrop__glow--left {
  top: -16rem;
  left: -12rem;
  background: radial-gradient(circle, #38bdf8, transparent 70%);
}

.services-backdrop__glow--right {
  right: -14rem;
  bottom: -16rem;
  background: radial-gradient(circle, #34d399, transparent 70%);
}

.services-backdrop__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(148, 163, 184, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 163, 184, 0.05) 1px, transparent 1px);
  background-size: 40px 40px;
  mask-image: radial-gradient(circle at 50% 20%, #000 35%, transparent 90%);
}

.services-shell {
  position: relative;
  z-index: 1;
  max-width: 78rem;
  margin: 0 auto;
  padding: clamp(1.25rem, 3vw, 2.5rem) clamp(1rem, 3vw, 2rem) 4rem;
}

.services-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 1.75rem;
}

.services-topbar__nav {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  flex-wrap: wrap;
}

.nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.52rem 0.95rem;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.7);
  color: #e2e8f0;
  font-size: 0.875rem;
  cursor: pointer;
  backdrop-filter: blur(12px);
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.nav-pill:hover:not(:disabled) {
  background: rgba(30, 41, 59, 0.9);
  border-color: rgba(148, 163, 184, 0.45);
  transform: translateY(-1px);
}

.nav-pill:disabled {
  opacity: 0.6;
  cursor: wait;
}

.nav-pill--ghost {
  background: rgba(15, 23, 42, 0.4);
}

.nav-pill--accent {
  border-color: rgba(56, 189, 248, 0.35);
  background: rgba(14, 116, 144, 0.25);
  color: #bae6fd;
}

.nav-pill--gacha {
  text-decoration: none;
  border-color: rgba(251, 191, 36, 0.42);
  background: linear-gradient(135deg, rgba(146, 64, 14, 0.36), rgba(107, 33, 168, 0.36));
  color: #fde68a;
}

.is-spinning {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.services-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  gap: 1.5rem;
  align-items: end;
  margin-bottom: 1.5rem;
}

.services-hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0 0 0.6rem;
  color: #38bdf8;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.14em;
}

.services-hero h1 {
  margin: 0 0 0.6rem;
  font-size: clamp(1.75rem, 3.2vw, 2.4rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #f8fafc;
}

.services-hero__desc {
  margin: 0;
  color: rgba(203, 213, 225, 0.85);
  font-size: 0.95rem;
  line-height: 1.65;
}

.services-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
}

.stat-card {
  padding: 0.9rem 1rem;
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.65);
  backdrop-filter: blur(12px);
}

.stat-card__label {
  display: block;
  font-size: 0.75rem;
  color: rgba(148, 163, 184, 0.9);
  margin-bottom: 0.35rem;
}

.stat-card__value {
  display: block;
  font-size: 1.05rem;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stat-card__value--ok {
  color: #34d399;
}

.category-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

.category-tab {
  padding: 0.46rem 0.95rem;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.55);
  color: #cbd5e1;
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.category-tab:hover {
  border-color: rgba(56, 189, 248, 0.45);
  color: #f8fafc;
}

.category-tab.is-active {
  border-color: rgba(56, 189, 248, 0.7);
  background: rgba(56, 189, 248, 0.2);
  color: #e0f2fe;
  font-weight: 600;
}

.status-banner {
  padding: 0.85rem 1.1rem;
  border-radius: 12px;
  margin-bottom: 1.25rem;
  font-size: 0.9rem;
}

.status-banner--error {
  border: 1px solid rgba(248, 113, 113, 0.4);
  background: rgba(127, 29, 29, 0.35);
  color: #fecaca;
}

.services-loading {
  padding: 3rem 1rem;
  text-align: center;
  color: #94a3b8;
}

.services-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.15rem;
}

.service-card {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.25rem;
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 18px;
  background: rgba(12, 19, 34, 0.76);
  backdrop-filter: blur(14px);
  transition: border-color 0.22s ease, transform 0.22s ease;
}

.service-card:hover {
  border-color: rgba(56, 189, 248, 0.38);
  transform: translateY(-2px);
}

.service-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.service-card__title-group {
  display: flex;
  align-items: flex-start;
  gap: 0.8rem;
  min-width: 0;
}

.service-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 12px;
  background: rgba(56, 189, 248, 0.16);
  color: #38bdf8;
}

.service-card__icon[data-category='database'] {
  background: rgba(52, 211, 153, 0.16);
  color: #34d399;
}

.service-card__icon[data-category='webapp'] {
  background: rgba(167, 139, 250, 0.16);
  color: #a78bfa;
}

.service-card__icon[data-category='runtime'] {
  background: rgba(251, 191, 36, 0.16);
  color: #fbbf24;
}

.service-card__title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.service-card h2 {
  margin: 0;
  font-size: 1.08rem;
  font-weight: 600;
  color: #f8fafc;
}

.category-chip {
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.14);
  color: #cbd5e1;
  font-size: 0.7rem;
}

.service-card__en {
  margin: 0.18rem 0 0;
  font-size: 0.78rem;
  color: rgba(148, 163, 184, 0.85);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  flex-shrink: 0;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.status-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.status-pill--running {
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}

.status-pill--running .status-pill__dot {
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}

.status-pill--degraded {
  background: rgba(245, 158, 11, 0.16);
  color: #fcd34d;
}

.status-pill--degraded .status-pill__dot {
  background: #fbbf24;
}

.status-pill--stopped {
  background: rgba(239, 68, 68, 0.16);
  color: #fca5a5;
}

.status-pill--stopped .status-pill__dot {
  background: #f87171;
}

.service-card__summary {
  margin: 0;
  color: rgba(203, 213, 225, 0.86);
  font-size: 0.86rem;
  line-height: 1.55;
}

.service-card__metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.metric-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.24rem 0.6rem;
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.7);
  color: #cbd5e1;
  font-size: 0.76rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.config-list {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
  margin: 0;
  padding: 0.75rem 0.85rem;
  border-radius: 12px;
  background: rgba(6, 11, 20, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.1);
}

.config-row {
  display: grid;
  grid-template-columns: 6.4rem minmax(0, 1fr);
  gap: 0.6rem;
  align-items: baseline;
  font-size: 0.8rem;
}

.config-row dt {
  color: #94a3b8;
}

.config-row dd {
  margin: 0;
  color: #e2e8f0;
  word-break: break-all;
}

.config-row dd.is-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.76rem;
  color: #bae6fd;
}

.ops-block {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.ops-block__title {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  margin: 0;
  font-size: 0.75rem;
  color: #94a3b8;
}

.ops-list {
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
}

.ops-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.55rem;
  padding: 0.42rem 0.6rem;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

.ops-item__label {
  font-size: 0.74rem;
  color: #94a3b8;
  white-space: nowrap;
}

.ops-item__code {
  overflow-x: auto;
  white-space: nowrap;
  color: #a7f3d0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.74rem;
  scrollbar-width: none;
}

.ops-item__code::-webkit-scrollbar {
  display: none;
}

.ops-item__copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.7rem;
  height: 1.7rem;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 7px;
  background: rgba(30, 41, 59, 0.7);
  color: #cbd5e1;
  cursor: pointer;
  transition: all 0.18s ease;
}

.ops-item__copy:hover {
  border-color: rgba(56, 189, 248, 0.55);
  color: #e0f2fe;
}

.service-card__foot {
  margin-top: auto;
  padding-top: 0.2rem;
}

.entry-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.95rem;
  border: 1px solid rgba(56, 189, 248, 0.42);
  border-radius: 10px;
  background: rgba(56, 189, 248, 0.16);
  color: #e0f2fe;
  font-size: 0.84rem;
  font-weight: 500;
  text-decoration: none;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.entry-btn:hover {
  background: rgba(56, 189, 248, 0.28);
  border-color: rgba(125, 211, 252, 0.7);
}

@media (max-width: 960px) {
  .services-hero {
    grid-template-columns: 1fr;
  }

  .services-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .services-stats {
    grid-template-columns: 1fr;
  }

  .config-row {
    grid-template-columns: 1fr;
    gap: 0.18rem;
  }
}
</style>
