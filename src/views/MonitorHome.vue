<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpFromLine,
  Clock3,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  LoaderCircle,
  MemoryStick,
  Network,
  RefreshCw,
  Server,
  TriangleAlert,
  WifiOff,
} from 'lucide-vue-next'
import StatusRing from '@/components/StatusRing.vue'
import type { ServerStatusData } from '@/types/serverStatus'

interface Tone {
  key: 'healthy' | 'warning' | 'critical'
  label: string
  color: string
  rgb: string
  range: string
}

interface MetricCard {
  key: 'cpu' | 'memory' | 'disk' | 'load'
  title: string
  subtitle: string
  icon: Component
  percent: number
  detail: string
  detailTitle: string
  tone: Tone
}

const emit = defineEmits<{
  back: []
  gallery: []
}>()

const PAGE_TITLE = '状态监控 · Server Pulse'
const RESTORE_TITLE = 'Advanced Hover Expand Gallery'
const REFRESH_INTERVAL_MS = 3000
const REQUEST_TIMEOUT_MS = 6000
const configuredEndpoint = import.meta.env.VITE_MONITOR_API_URL
const MONITOR_ENDPOINT =
  typeof configuredEndpoint === 'string' && configuredEndpoint.trim()
    ? configuredEndpoint.trim()
    : './api/server-status'

const healthyTone: Tone = {
  key: 'healthy',
  label: '正常',
  color: '#c8f26e',
  rgb: '200, 242, 110',
  range: '0–64%',
}
const warningTone: Tone = {
  key: 'warning',
  label: '偏高',
  color: '#ffd166',
  rgb: '255, 209, 102',
  range: '65–84%',
}
const criticalTone: Tone = {
  key: 'critical',
  label: '告警',
  color: '#ff7a6b',
  rgb: '255, 122, 107',
  range: '85–100%',
}
const legendTones = [healthyTone, warningTone, criticalTone] as const

const status = ref<ServerStatusData | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const errorMessage = ref('')
let pollTimer: number | undefined
let activeRequest: AbortController | undefined
let disposed = false

function clampPercent(value: number) {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

function toneFor(percent: number) {
  const value = clampPercent(percent)
  if (value >= 85) return criticalTone
  if (value >= 65) return warningTone
  return healthyTone
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  if (unitIndex === 0) return `${Math.round(value)} B`
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(digits)} ${units[unitIndex]}`
}

function formatRate(bytesPerSecond: number) {
  return `${formatBytes(bytesPerSecond)}/s`
}

function formatUptime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)

  if (days > 0) return `${days} 天 ${hours} 小时`
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`
  return `${minutes} 分钟`
}

function formatClock(date: Date) {
  if (Number.isNaN(date.getTime())) return '--:--:--'
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function formatLatency(value: number | null) {
  return value === null ? '—' : `${value.toFixed(1)} ms`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isServerStatusData(value: unknown): value is ServerStatusData {
  if (!isRecord(value) || typeof value.generatedAt !== 'string') return false

  const host = value.host
  const metrics = value.metrics
  if (!isRecord(host) || !isRecord(metrics)) return false
  if (
    typeof host.hostname !== 'string' ||
    typeof host.platform !== 'string' ||
    typeof host.osType !== 'string' ||
    typeof host.release !== 'string' ||
    typeof host.architecture !== 'string' ||
    typeof host.cpuModel !== 'string' ||
    !isFiniteNumber(host.uptimeSeconds) ||
    !isFiniteNumber(host.cores)
  ) {
    return false
  }

  const memory = metrics.memory
  const disk = metrics.disk
  const load = metrics.load
  const network = metrics.network
  const database = value.database
  if (
    !isFiniteNumber(metrics.cpuPercent) ||
    !isRecord(memory) ||
    !isRecord(disk) ||
    !isRecord(load) ||
    !isRecord(network) ||
    !isRecord(database)
  ) {
    return false
  }

  return (
    isFiniteNumber(memory.percent) &&
    isFiniteNumber(memory.usedBytes) &&
    isFiniteNumber(memory.totalBytes) &&
    (memory.swapPercent === null || isFiniteNumber(memory.swapPercent)) &&
    (memory.swapUsedBytes === null || isFiniteNumber(memory.swapUsedBytes)) &&
    (memory.swapTotalBytes === null || isFiniteNumber(memory.swapTotalBytes)) &&
    isFiniteNumber(disk.percent) &&
    isFiniteNumber(disk.usedBytes) &&
    isFiniteNumber(disk.totalBytes) &&
    typeof disk.mount === 'string' &&
    isFiniteNumber(load.percent) &&
    isFiniteNumber(load.one) &&
    isFiniteNumber(load.five) &&
    isFiniteNumber(load.fifteen) &&
    isFiniteNumber(network.rxBytesPerSecond) &&
    isFiniteNumber(network.txBytesPerSecond) &&
    typeof database.checkedAt === 'string' &&
    typeof database.connected === 'boolean' &&
    typeof database.database === 'string' &&
    (database.account === null || typeof database.account === 'string') &&
    (database.version === null || typeof database.version === 'string') &&
    (database.latencyMs === null || isFiniteNumber(database.latencyMs)) &&
    typeof database.ssl === 'boolean' &&
    (database.tableCount === null || isFiniteNumber(database.tableCount)) &&
    Array.isArray(database.tables) &&
    database.tables.every((table) => typeof table === 'string') &&
    (database.error === null || typeof database.error === 'string')
  )
}

const metricCards = computed<MetricCard[]>(() => {
  const data = status.value
  if (!data) return []

  const { host, metrics } = data
  const swapSubtitle =
    metrics.memory.swapPercent === null
      ? '物理内存'
      : `物理内存 · Swap ${Math.round(metrics.memory.swapPercent)}%`

  return [
    {
      key: 'cpu',
      title: 'CPU 使用率',
      subtitle: '处理器占用',
      icon: Cpu,
      percent: clampPercent(metrics.cpuPercent),
      detail: `${host.cores} 核 · ${host.cpuModel}`,
      detailTitle: `${host.cores} 核 · ${host.cpuModel}`,
      tone: toneFor(metrics.cpuPercent),
    },
    {
      key: 'memory',
      title: '内存使用率',
      subtitle: swapSubtitle,
      icon: MemoryStick,
      percent: clampPercent(metrics.memory.percent),
      detail: `${formatBytes(metrics.memory.usedBytes)} / ${formatBytes(metrics.memory.totalBytes)}`,
      detailTitle: `${formatBytes(metrics.memory.usedBytes)} used of ${formatBytes(metrics.memory.totalBytes)}`,
      tone: toneFor(metrics.memory.percent),
    },
    {
      key: 'disk',
      title: '磁盘使用率',
      subtitle: `根目录 ${metrics.disk.mount}`,
      icon: HardDrive,
      percent: clampPercent(metrics.disk.percent),
      detail: `${formatBytes(metrics.disk.usedBytes)} / ${formatBytes(metrics.disk.totalBytes)}`,
      detailTitle: `${formatBytes(metrics.disk.usedBytes)} used of ${formatBytes(metrics.disk.totalBytes)}`,
      tone: toneFor(metrics.disk.percent),
    },
    {
      key: 'load',
      title: '系统负载',
      subtitle: '1 分钟平均 · 按核心数归一',
      icon: Gauge,
      percent: clampPercent(metrics.load.percent),
      detail: `1m ${metrics.load.one.toFixed(2)} · 5m ${metrics.load.five.toFixed(2)} · 15m ${metrics.load.fifteen.toFixed(2)}`,
      detailTitle: '最近 1 / 5 / 15 分钟平均负载',
      tone: toneFor(metrics.load.percent),
    },
  ]
})

const hostMeta = computed(() => {
  const host = status.value?.host
  if (!host) return '正在等待主机信息…'
  return `${host.architecture} · ${host.cores} 核 · ${host.osType} ${host.release}`
})

const osLabel = computed(() => {
  const host = status.value?.host
  if (!host) return '—'
  return `${host.osType} ${host.release}`
})

const uptimeText = computed(() => {
  const host = status.value?.host
  return host ? formatUptime(host.uptimeSeconds) : '—'
})

const swapSummary = computed(() => {
  const memory = status.value?.metrics.memory
  if (!memory || memory.swapPercent === null || memory.swapUsedBytes === null || memory.swapTotalBytes === null) {
    return '未启用'
  }
  return `${formatBytes(memory.swapUsedBytes)} / ${formatBytes(memory.swapTotalBytes)} · ${Math.round(memory.swapPercent)}%`
})

const databaseHeadline = computed(() => {
  const database = status.value?.database
  if (!database) return ''
  if (!database.connected) {
    return database.error === 'DATABASE_NOT_CONFIGURED'
      ? '数据库尚未配置'
      : `连接失败 · ${database.error ?? '未知错误'}`
  }

  const version = database.version?.split('-')[0] ?? 'MySQL'
  return `MySQL ${version} · ${database.ssl ? 'TLS 加密' : '未加密连接'}`
})

const liveLabel = computed(() => {
  if (!status.value) return errorMessage.value ? '连接失败' : '正在连接'
  return errorMessage.value ? '数据已过期' : '实时监控'
})

const telemetryEyebrow = computed(() =>
  status.value?.host.platform === 'linux'
    ? 'LINUX SERVER · LIVE TELEMETRY'
    : 'SERVER · LIVE TELEMETRY',
)

const connectionClass = computed(() => {
  if (errorMessage.value) return 'is-error'
  return status.value ? 'is-live' : 'is-connecting'
})

const updatedText = computed(() => {
  if (!status.value) return '等待服务器数据'
  return `更新于 ${formatClock(new Date(status.value.generatedAt))}`
})

async function refresh() {
  if (disposed) return

  if (pollTimer !== undefined) {
    window.clearTimeout(pollTimer)
    pollTimer = undefined
  }
  activeRequest?.abort()

  const controller = new AbortController()
  activeRequest = controller
  if (!status.value) loading.value = true
  refreshing.value = true

  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(MONITOR_ENDPOINT, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })

    if (!response.ok) throw new Error(`监控接口返回 HTTP ${response.status}`)

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new Error('监控接口返回的内容不是有效 JSON')
    }

    if (!isServerStatusData(payload)) throw new Error('监控接口返回的数据格式不正确')
    if (activeRequest !== controller) return

    status.value = payload
    errorMessage.value = ''
  } catch (error) {
    if (disposed || activeRequest !== controller) return

    if (controller.signal.aborted) {
      errorMessage.value = '监控接口请求超时，请稍后重试'
    } else {
      errorMessage.value = error instanceof Error ? error.message : '无法连接监控接口'
    }
  } finally {
    window.clearTimeout(timeout)

    if (!disposed && activeRequest === controller) {
      activeRequest = undefined
      refreshing.value = false
      loading.value = false
      if (!document.hidden) {
        pollTimer = window.setTimeout(() => {
          pollTimer = undefined
          void refresh()
        }, REFRESH_INTERVAL_MS)
      }
    }
  }
}

function handleVisibilityChange() {
  if (disposed) return
  if (document.hidden) {
    if (pollTimer !== undefined) {
      window.clearTimeout(pollTimer)
      pollTimer = undefined
    }
    activeRequest?.abort()
  } else {
    void refresh()
  }
}

onMounted(() => {
  document.title = PAGE_TITLE
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void refresh()
})

onBeforeUnmount(() => {
  disposed = true
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (pollTimer !== undefined) window.clearTimeout(pollTimer)
  activeRequest?.abort()
  document.title = RESTORE_TITLE
})
</script>

<template>
  <div class="monitor-page">
    <div class="monitor-atmosphere" aria-hidden="true" />

    <div class="monitor-shell">
      <header class="monitor-topbar">
        <div class="monitor-topbar__left">
          <div class="monitor-nav-group">
            <button type="button" class="monitor-back-btn" @click="emit('gallery')">
              <ArrowLeft :size="15" :stroke-width="1.9" aria-hidden="true" />
              <span>返回主页</span>
            </button>
            <button
              type="button"
              class="monitor-back-btn monitor-back-btn--ghost"
              @click="emit('back')"
            >
              <span>返回导航</span>
            </button>
          </div>

          <button
            type="button"
            class="monitor-brand"
            aria-label="返回个人导航"
            title="返回个人导航"
            @click="emit('back')"
          >
            <span class="monitor-brand__mark" aria-hidden="true">
              <Activity :size="22" :stroke-width="2" />
            </span>
            <span class="monitor-brand__copy">
              <span>SERVER PULSE</span>
              <strong>状态监控</strong>
            </span>
          </button>
        </div>

        <div class="monitor-actions">
          <div class="monitor-connection" :class="connectionClass">
            <span class="monitor-connection__dot" aria-hidden="true" />
            <span class="monitor-connection__copy">
              <strong>{{ liveLabel }}</strong>
              <span>{{ updatedText }}</span>
            </span>
          </div>

          <button
            type="button"
            class="monitor-refresh"
            :disabled="refreshing"
            :aria-label="refreshing ? '正在刷新服务器状态' : '刷新服务器状态'"
            :title="refreshing ? '正在刷新服务器状态' : '立即刷新服务器状态'"
            @click="refresh"
          >
            <RefreshCw
              :size="15"
              :stroke-width="1.9"
              :class="{ 'is-spinning': refreshing }"
              aria-hidden="true"
            />
            <span>刷新</span>
          </button>
        </div>
      </header>

      <main class="monitor-main">
        <section class="monitor-hero" aria-labelledby="monitor-title">
        <div class="monitor-hero__copy">
          <p class="monitor-eyebrow">
            <span class="monitor-eyebrow__line" aria-hidden="true" />
            {{ telemetryEyebrow }}
          </p>
          <h1 id="monitor-title">服务器状态，<span>一屏掌握。</span></h1>
          <p class="monitor-lede">
            实时汇总本机 CPU、内存、磁盘与系统负载，并同步检测 MySQL 数据库连接状态。
          </p>
        </div>

        <aside class="host-card" aria-label="当前服务器">
          <span class="host-card__icon" aria-hidden="true">
            <Server :size="20" :stroke-width="1.8" />
          </span>
          <span class="host-card__copy">
            <span class="host-card__label">当前主机</span>
            <strong class="host-card__name">{{ status?.host.hostname ?? '正在识别主机…' }}</strong>
            <span class="host-card__meta" :title="hostMeta">{{ hostMeta }}</span>
          </span>
          <span v-if="status" class="host-card__uptime">
            <Clock3 :size="13" :stroke-width="1.8" aria-hidden="true" />
            已运行 {{ uptimeText }}
          </span>
        </aside>
        </section>

        <section class="monitor-section" aria-labelledby="metrics-title">
        <div class="monitor-section-heading">
          <div>
            <p class="monitor-eyebrow">PERFORMANCE SNAPSHOT</p>
            <h2 id="metrics-title">核心性能指标</h2>
          </div>

          <ul class="status-legend" aria-label="环形进度条状态颜色说明">
            <li v-for="tone in legendTones" :key="tone.key">
              <span
                class="status-legend__dot"
                :style="{ backgroundColor: tone.color, color: tone.color }"
                aria-hidden="true"
              />
              <span>{{ tone.label }}</span>
              <small>{{ tone.range }}</small>
            </li>
          </ul>
        </div>

        <div
          v-if="!status && loading"
          class="monitor-placeholder"
          role="status"
          aria-live="polite"
        >
          <span class="monitor-placeholder__icon" aria-hidden="true">
            <LoaderCircle class="is-spinning" :size="26" :stroke-width="1.7" />
          </span>
          <h2>正在读取服务器指标</h2>
          <p>等待来自 ./api/server-status 的实时性能数据…</p>
        </div>

        <div
          v-else-if="!status"
          class="monitor-placeholder monitor-placeholder--error"
          role="alert"
        >
          <span class="monitor-placeholder__icon" aria-hidden="true">
            <WifiOff :size="26" :stroke-width="1.7" />
          </span>
          <h2>暂时无法读取服务器数据</h2>
          <p>{{ errorMessage }}。请确认监控接口 <code>./api/server-status</code> 已启动。</p>
          <p class="monitor-placeholder__hint">
            本地开发可直接使用 <code>npm run dev</code>；部署时请先构建，再运行
            <code>npm run monitor</code>。
          </p>
          <button type="button" class="monitor-retry" @click="refresh">
            <RefreshCw :size="15" :stroke-width="1.9" aria-hidden="true" />
            重新连接
          </button>
        </div>

        <template v-else>
          <div v-if="errorMessage" class="monitor-stale" role="status">
            <TriangleAlert :size="16" :stroke-width="1.9" aria-hidden="true" />
            <span>实时连接中断：{{ errorMessage }}。当前显示上次成功获取的数据，正在自动重试。</span>
          </div>

          <div class="metric-grid">
            <article
              v-for="metric in metricCards"
              :key="metric.key"
              class="metric-card"
              :class="`metric-card--${metric.tone.key}`"
              :style="{ '--metric-color': metric.tone.color, '--metric-rgb': metric.tone.rgb }"
            >
              <header class="metric-card__head">
                <span class="metric-card__icon" aria-hidden="true">
                  <component :is="metric.icon" :size="19" :stroke-width="1.8" />
                </span>
                <div class="metric-card__heading">
                  <h3>{{ metric.title }}</h3>
                  <p>{{ metric.subtitle }}</p>
                </div>
                <span class="metric-card__status">{{ metric.tone.label }}</span>
              </header>

              <StatusRing
                :value="metric.percent"
                :label="metric.title"
                :color="metric.tone.color"
              />

              <footer class="metric-card__foot">
                <p class="metric-card__detail" :title="metric.detailTitle">{{ metric.detail }}</p>
                <div class="metric-card__linear" aria-hidden="true">
                  <span :style="{ width: `${metric.percent}%` }" />
                </div>
              </footer>
            </article>
          </div>

          <div class="monitor-detail-grid">
            <article class="info-card" aria-labelledby="network-title">
              <header class="info-card__head">
                <span class="info-card__icon" aria-hidden="true">
                  <Network :size="18" :stroke-width="1.8" />
                </span>
                <div>
                  <h3 id="network-title">网络吞吐</h3>
                  <p>全机网卡实时速率 · 不包含回环接口</p>
                </div>
              </header>

              <div class="network-rates">
                <div class="network-rate network-rate--download">
                  <span class="network-rate__icon" aria-hidden="true">
                    <ArrowDownToLine :size="18" :stroke-width="1.9" />
                  </span>
                  <span class="network-rate__copy">
                    <span>下载</span>
                    <strong>{{ formatRate(status.metrics.network.rxBytesPerSecond) }}</strong>
                  </span>
                </div>
                <div class="network-rate network-rate--upload">
                  <span class="network-rate__icon" aria-hidden="true">
                    <ArrowUpFromLine :size="18" :stroke-width="1.9" />
                  </span>
                  <span class="network-rate__copy">
                    <span>上传</span>
                    <strong>{{ formatRate(status.metrics.network.txBytesPerSecond) }}</strong>
                  </span>
                </div>
              </div>
            </article>

            <article class="info-card" aria-labelledby="host-info-title">
              <header class="info-card__head">
                <span class="info-card__icon" aria-hidden="true">
                  <Server :size="18" :stroke-width="1.8" />
                </span>
                <div>
                  <h3 id="host-info-title">主机概况</h3>
                  <p>内核、架构与运行状态</p>
                </div>
              </header>

              <dl class="host-facts">
                <div>
                  <dt>系统</dt>
                  <dd :title="osLabel">{{ osLabel }}</dd>
                </div>
                <div>
                  <dt>架构</dt>
                  <dd>{{ status.host.architecture }}</dd>
                </div>
                <div>
                  <dt>运行时间</dt>
                  <dd>{{ uptimeText }}</dd>
                </div>
                <div>
                  <dt>交换分区</dt>
                  <dd :title="swapSummary">{{ swapSummary }}</dd>
                </div>
              </dl>

              <p class="host-info__cpu" :title="status.host.cpuModel">
                <Cpu :size="13" :stroke-width="1.8" aria-hidden="true" />
                {{ status.host.cpuModel }}
              </p>
            </article>
          </div>

          <article
            class="database-card"
            :class="{ 'is-offline': !status.database.connected }"
            aria-labelledby="database-title"
          >
            <div class="database-card__main">
              <span class="database-card__icon" aria-hidden="true">
                <Database :size="19" :stroke-width="1.8" />
              </span>
              <div class="database-card__copy">
                <div class="database-card__title-row">
                  <h3 id="database-title">数据库连接</h3>
                  <span class="database-card__badge">
                    {{ status.database.connected ? '已连接' : '连接异常' }}
                  </span>
                </div>
                <p>{{ databaseHeadline }}</p>
              </div>
            </div>

            <dl class="database-card__facts">
              <div>
                <dt>数据库</dt>
                <dd>{{ status.database.database || '—' }}</dd>
              </div>
              <div>
                <dt>账号</dt>
                <dd :title="status.database.account ?? undefined">
                  {{ status.database.account ?? '—' }}
                </dd>
              </div>
              <div>
                <dt>响应</dt>
                <dd>{{ formatLatency(status.database.latencyMs) }}</dd>
              </div>
              <div>
                <dt>数据表</dt>
                <dd>
                  {{
                    status.database.tableCount === null
                      ? '—'
                      : `${status.database.tableCount} 张`
                  }}
                </dd>
              </div>
            </dl>
          </article>
        </template>
        </section>
      </main>

      <footer class="monitor-footer">
        <p class="monitor-footer__source">
          数据来自当前主机与数据库 · 每 3 秒自动刷新
        </p>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.monitor-topbar__left {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.monitor-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.monitor-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.45rem 0.9rem;
  border-radius: 999px;
  border: 1px solid rgba(56, 224, 255, 0.28);
  background: rgba(12, 34, 68, 0.55);
  color: #dff7ff;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.2s ease;
}

.monitor-back-btn:hover {
  border-color: rgba(125, 249, 255, 0.72);
  background: rgba(18, 52, 98, 0.82);
  transform: translateX(-2px);
}

.monitor-back-btn--ghost {
  border-color: rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: var(--muted);
}

.monitor-back-btn--ghost:hover {
  border-color: rgba(200, 242, 110, 0.55);
  background: rgba(200, 242, 110, 0.12);
  color: var(--accent);
}

.monitor-page {
  --accent: #c8f26e;
  --accent-rgb: 200, 242, 110;
  --text: #f4f7f1;
  --muted: rgba(244, 247, 241, 0.62);
  --line: rgba(255, 255, 255, 0.1);
  --panel: rgba(12, 19, 16, 0.68);

  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #070b09;
  color: var(--text);
  scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
  scrollbar-width: thin;
}

.monitor-atmosphere {
  position: fixed;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  background:
    radial-gradient(circle at 8% -8%, rgba(var(--accent-rgb), 0.14), transparent 32%),
    radial-gradient(circle at 94% 4%, rgba(91, 147, 255, 0.1), transparent 26%),
    linear-gradient(180deg, #080d0b 0%, #060907 100%);
  pointer-events: none;
}

.monitor-atmosphere::before {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.035) 1px, transparent 1px);
  background-size: 58px 58px;
  content: '';
  -webkit-mask-image: radial-gradient(ellipse at 50% 0%, #000 12%, transparent 74%);
  mask-image: radial-gradient(ellipse at 50% 0%, #000 12%, transparent 74%);
  opacity: 0.72;
}

.monitor-atmosphere::after {
  position: absolute;
  right: -14rem;
  bottom: -20rem;
  width: 42rem;
  height: 42rem;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(74, 161, 121, 0.14), transparent 68%);
  content: '';
  filter: blur(14px);
}

.monitor-shell {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: clamp(18px, 2.5vh, 26px);
  width: 100%;
  max-width: 1480px;
  min-height: 100%;
  margin: 0 auto;
  padding: clamp(20px, 3.3vh, 32px) clamp(20px, 4.2vw, 58px) clamp(16px, 2.5vh, 24px);
}

.monitor-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 24px;
}

.monitor-brand {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.monitor-brand__mark {
  display: grid;
  flex: none;
  width: 2.8rem;
  height: 2.8rem;
  place-items: center;
  border-radius: 0.9rem;
  background: var(--accent);
  box-shadow: 0 14px 35px -14px rgba(var(--accent-rgb), 0.75);
  color: #11180b;
  transition:
    box-shadow 0.3s ease,
    transform 0.3s ease;
}

.monitor-brand:hover .monitor-brand__mark {
  box-shadow: 0 18px 42px -14px rgba(var(--accent-rgb), 0.9);
  transform: translateY(-2px) rotate(-3deg);
}

.monitor-brand__copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.monitor-brand__copy span {
  color: var(--accent);
  font-size: 0.57rem;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.2em;
}

.monitor-brand__copy strong {
  font-size: 1.04rem;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.02em;
}

.monitor-brand:focus-visible,
.monitor-refresh:focus-visible,
.monitor-retry:focus-visible,
.monitor-footer__button:focus-visible {
  border-radius: 999px;
  outline: 2px solid var(--accent);
  outline-offset: 4px;
}

.monitor-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 9px;
}

.monitor-connection {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 2.35rem;
  padding: 6px 13px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(10, 15, 12, 0.52);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}

.monitor-connection__dot {
  position: relative;
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent);
}

.monitor-connection.is-live .monitor-connection__dot {
  animation: monitor-pulse 2.1s ease-out infinite;
}

.monitor-connection.is-error {
  border-color: rgba(255, 122, 107, 0.24);
}

.monitor-connection.is-error .monitor-connection__dot {
  background: #ff7a6b;
  box-shadow: 0 0 9px rgba(255, 122, 107, 0.65);
}

.monitor-connection.is-connecting .monitor-connection__dot {
  background: #ffd166;
  box-shadow: 0 0 9px rgba(255, 209, 102, 0.55);
}

.monitor-connection__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.15;
}

.monitor-connection__copy strong {
  font-size: 0.68rem;
  font-weight: 600;
}

.monitor-connection__copy span {
  color: var(--muted);
  font-size: 0.62rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.monitor-refresh,
.monitor-retry {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 2.35rem;
  padding: 0.5rem 0.86rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.055);
  color: var(--text);
  font: inherit;
  font-size: 0.72rem;
  line-height: 1;
  cursor: pointer;
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease,
    color 0.25s ease;
}

.monitor-refresh:hover:not(:disabled),
.monitor-retry:hover {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.monitor-refresh:disabled {
  opacity: 0.62;
  cursor: wait;
}

.monitor-refresh .is-spinning,
.monitor-placeholder .is-spinning {
  animation: monitor-spin 0.95s linear infinite;
}

.monitor-main {
  display: flex;
  flex-direction: column;
  gap: inherit;
  min-width: 0;
}

.monitor-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px 36px;
}

.monitor-hero__copy {
  min-width: 0;
}

.monitor-eyebrow {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0 0 9px;
  color: var(--accent);
  font-size: 0.63rem;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.18em;
}

.monitor-eyebrow__line {
  width: 1.4rem;
  height: 1px;
  background: currentColor;
  opacity: 0.65;
}

.monitor-hero h1 {
  margin: 0;
  color: #fff;
  font-size: clamp(2.5rem, 4.6vw, 4.7rem);
  font-weight: 600;
  line-height: 1.08;
  letter-spacing: -0.06em;
  text-wrap: balance;
}

.monitor-hero h1 span {
  color: var(--accent);
}

.monitor-lede {
  max-width: 43rem;
  margin: 14px 0 0;
  color: var(--muted);
  font-size: 0.86rem;
  line-height: 1.75;
}

.host-card {
  position: relative;
  display: flex;
  flex: 0 1 450px;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 13px 15px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 21px;
  background: linear-gradient(135deg, rgba(17, 28, 22, 0.84), rgba(9, 14, 12, 0.66));
  box-shadow:
    0 24px 65px -34px rgba(0, 0, 0, 0.86),
    inset 0 1px 0 rgba(255, 255, 255, 0.055);
  -webkit-backdrop-filter: blur(22px) saturate(1.15);
  backdrop-filter: blur(22px) saturate(1.15);
}

.host-card::before {
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.68), transparent);
  content: '';
}

.host-card__icon {
  display: grid;
  flex: none;
  width: 2.55rem;
  height: 2.55rem;
  place-items: center;
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  border-radius: 0.8rem;
  background: rgba(var(--accent-rgb), 0.11);
  color: var(--accent);
}

.host-card__copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.host-card__label {
  color: var(--muted);
  font-size: 0.57rem;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.host-card__name {
  overflow: hidden;
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-card__meta {
  overflow: hidden;
  color: var(--muted);
  font-size: 0.64rem;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-card__uptime {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  padding: 6px 9px;
  border: 1px solid rgba(255, 255, 255, 0.075);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.035);
  color: rgba(244, 247, 241, 0.7);
  font-size: 0.61rem;
  line-height: 1.2;
  white-space: nowrap;
}

.monitor-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.monitor-section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 24px;
}

.monitor-section-heading .monitor-eyebrow {
  margin-bottom: 4px;
}

.monitor-section-heading h2 {
  margin: 0;
  color: var(--text);
  font-size: clamp(1.15rem, 1.5vw, 1.5rem);
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.03em;
}

.status-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.status-legend li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 0.65rem;
  line-height: 1.4;
  white-space: nowrap;
}

.status-legend__dot {
  width: 0.44rem;
  height: 0.44rem;
  border-radius: 50%;
  box-shadow: 0 0 9px currentColor;
}

.status-legend small {
  color: rgba(244, 247, 241, 0.38);
  font-size: 0.59rem;
  font-variant-numeric: tabular-nums;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: clamp(12px, 1.35vw, 18px);
}

.metric-card {
  --metric-color: #c8f26e;
  --metric-rgb: 200, 242, 110;

  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 16px 16px 15px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.095);
  border-radius: 24px;
  background: linear-gradient(
    160deg,
    rgba(var(--metric-rgb), 0.08) 0%,
    rgba(13, 20, 17, 0.74) 35%,
    rgba(9, 14, 12, 0.76) 100%
  );
  box-shadow:
    0 24px 52px -35px rgba(0, 0, 0, 0.86),
    inset 0 1px 0 rgba(255, 255, 255, 0.045);
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
  transition:
    border-color 0.35s ease,
    transform 0.3s ease;
}

.metric-card::after {
  position: absolute;
  inset: 0 0 auto;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--metric-color), transparent);
  content: '';
  opacity: 0.78;
  pointer-events: none;
}

.metric-card:hover {
  border-color: rgba(var(--metric-rgb), 0.31);
  transform: translateY(-2px);
}

.metric-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.metric-card__icon {
  display: grid;
  flex: none;
  width: 2.2rem;
  height: 2.2rem;
  place-items: center;
  border: 1px solid rgba(var(--metric-rgb), 0.13);
  border-radius: 0.72rem;
  background: rgba(var(--metric-rgb), 0.11);
  color: var(--metric-color);
  transition: color 0.3s ease;
}

.metric-card__heading {
  min-width: 0;
}

.metric-card__heading h3 {
  margin: 0;
  color: var(--text);
  font-size: 0.79rem;
  font-weight: 600;
  line-height: 1.2;
}

.metric-card__heading p {
  overflow: hidden;
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 0.6rem;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-card__status {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  margin-left: auto;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(var(--metric-rgb), 0.1);
  color: var(--metric-color);
  font-size: 0.62rem;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
}

.metric-card__status::before {
  width: 0.36rem;
  height: 0.36rem;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 8px currentColor;
  content: '';
}

.metric-card .status-ring {
  margin: clamp(6px, 1.3vh, 13px) auto clamp(4px, 1vh, 10px);
}

.metric-card__foot {
  margin-top: auto;
}

.metric-card__detail {
  overflow: hidden;
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 0.64rem;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-card__linear {
  height: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
}

.metric-card__linear span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(var(--metric-rgb), 0.52), var(--metric-color));
  box-shadow: 0 0 12px rgba(var(--metric-rgb), 0.28);
  transition:
    width 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    background-color 0.35s ease;
}

.monitor-detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: clamp(12px, 1.35vw, 18px);
}

.info-card {
  min-width: 0;
  padding: 15px 17px;
  border: 1px solid var(--line);
  border-radius: 22px;
  background: rgba(12, 19, 16, 0.62);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035);
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
}

.info-card__head {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 11px;
}

.info-card__icon {
  display: grid;
  flex: none;
  width: 2.1rem;
  height: 2.1rem;
  place-items: center;
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: 0.7rem;
  background: rgba(var(--accent-rgb), 0.09);
  color: var(--accent);
}

.info-card__head h3 {
  margin: 0;
  color: var(--text);
  font-size: 0.79rem;
  font-weight: 600;
  line-height: 1.25;
}

.info-card__head p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 0.6rem;
  line-height: 1.4;
}

.network-rates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.network-rate {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 10px 11px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.03);
}

.network-rate__icon {
  display: grid;
  flex: none;
  width: 2rem;
  height: 2rem;
  place-items: center;
  border-radius: 0.66rem;
}

.network-rate--download .network-rate__icon {
  background: rgba(107, 197, 255, 0.11);
  color: #7bceff;
}

.network-rate--upload .network-rate__icon {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.network-rate__copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.network-rate__copy span {
  color: var(--muted);
  font-size: 0.6rem;
  line-height: 1.2;
}

.network-rate__copy strong {
  overflow: hidden;
  color: var(--text);
  font-size: clamp(0.9rem, 1.35vw, 1.1rem);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-facts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
  margin: 0;
}

.host-facts div {
  min-width: 0;
  padding-right: 8px;
  border-right: 1px solid rgba(255, 255, 255, 0.065);
}

.host-facts div:last-child {
  padding-right: 0;
  border-right: 0;
}

.host-facts dt {
  color: var(--muted);
  font-size: 0.58rem;
  line-height: 1.3;
  letter-spacing: 0.05em;
}

.host-facts dd {
  overflow: hidden;
  margin: 4px 0 0;
  color: var(--text);
  font-size: 0.69rem;
  font-weight: 500;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-info__cpu {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.065);
  color: var(--muted);
  font-size: 0.61rem;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-info__cpu svg {
  flex: none;
  color: var(--accent);
}

.database-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 24px;
  padding: 13px 17px;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: 20px;
  background: linear-gradient(100deg, rgba(var(--accent-rgb), 0.065), rgba(12, 19, 16, 0.62) 38%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035);
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
}

.database-card.is-offline {
  border-color: rgba(255, 122, 107, 0.24);
  background: linear-gradient(100deg, rgba(255, 122, 107, 0.07), rgba(12, 19, 16, 0.62) 38%);
}

.database-card__main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.database-card__icon {
  display: grid;
  flex: none;
  width: 2.2rem;
  height: 2.2rem;
  place-items: center;
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  border-radius: 0.72rem;
  background: rgba(var(--accent-rgb), 0.11);
  color: var(--accent);
}

.database-card.is-offline .database-card__icon {
  border-color: rgba(255, 122, 107, 0.15);
  background: rgba(255, 122, 107, 0.1);
  color: #ff7a6b;
}

.database-card__copy {
  min-width: 0;
}

.database-card__title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.database-card__title-row h3 {
  margin: 0;
  color: var(--text);
  font-size: 0.79rem;
  font-weight: 600;
  line-height: 1.25;
}

.database-card__badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--accent);
  font-size: 0.6rem;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
}

.database-card__badge::before {
  width: 0.34rem;
  height: 0.34rem;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 7px currentColor;
  content: '';
}

.database-card.is-offline .database-card__badge {
  color: #ff7a6b;
}

.database-card__copy p {
  overflow: hidden;
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 0.62rem;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.database-card__facts {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px 22px;
  min-width: 0;
  margin: 0;
}

.database-card__facts div {
  min-width: 0;
}

.database-card__facts dt {
  color: var(--muted);
  font-size: 0.57rem;
  line-height: 1.3;
  letter-spacing: 0.05em;
}

.database-card__facts dd {
  overflow: hidden;
  max-width: 11rem;
  margin: 4px 0 0;
  color: var(--text);
  font-size: 0.69rem;
  font-weight: 500;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.monitor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 20px;
  margin-top: auto;
}

.monitor-footer__links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 20px;
}

.monitor-footer__button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 2px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.71rem;
  line-height: 1.4;
  cursor: pointer;
  transition:
    gap 0.25s ease,
    color 0.25s ease;
}

.monitor-footer__button:hover {
  gap: 10px;
  color: var(--accent);
}

.monitor-footer__source {
  margin: 0;
  color: rgba(255, 255, 255, 0.34);
  font-size: 0.61rem;
  line-height: 1.5;
  letter-spacing: 0.01em;
}

.monitor-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 19rem;
  padding: 30px 24px;
  border: 1px dashed rgba(255, 255, 255, 0.15);
  border-radius: 24px;
  background: rgba(10, 16, 13, 0.52);
  text-align: center;
}

.monitor-placeholder__icon {
  display: grid;
  width: 3.6rem;
  height: 3.6rem;
  margin-bottom: 2px;
  place-items: center;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

.monitor-placeholder--error .monitor-placeholder__icon {
  background: rgba(255, 122, 107, 0.1);
  color: #ff7a6b;
}

.monitor-placeholder h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.monitor-placeholder p {
  max-width: 38rem;
  margin: 0;
  color: var(--muted);
  font-size: 0.78rem;
  line-height: 1.65;
}

.monitor-placeholder__hint {
  color: rgba(244, 247, 241, 0.45) !important;
  font-size: 0.7rem !important;
}

.monitor-placeholder code {
  padding: 2px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.065);
  color: rgba(244, 247, 241, 0.78);
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-size: 0.92em;
}

.monitor-retry {
  margin-top: 6px;
  color: var(--text);
}

.monitor-stale {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 13px;
  border: 1px solid rgba(255, 209, 102, 0.24);
  border-radius: 14px;
  background: rgba(255, 209, 102, 0.075);
  color: #ffd166;
  font-size: 0.71rem;
  line-height: 1.55;
}

.monitor-stale svg {
  flex: none;
}

@keyframes monitor-spin {
  to {
    transform: rotate(1turn);
  }
}

@keyframes monitor-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(var(--accent-rgb), 0.38);
  }

  70%,
  100% {
    box-shadow: 0 0 0 7px rgba(var(--accent-rgb), 0);
  }
}

@media (max-width: 1180px) {
  .monitor-hero {
    align-items: flex-start;
    flex-direction: column;
    gap: 20px;
  }

  .host-card {
    flex-basis: auto;
    width: min(100%, 39rem);
  }

  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .monitor-detail-grid {
    grid-template-columns: 1fr;
  }

  .database-card__facts {
    justify-content: space-between;
    width: 100%;
  }
}

@media (max-width: 640px) {
  .monitor-shell {
    gap: 20px;
    padding: 18px 15px 18px;
  }

  .monitor-topbar {
    align-items: flex-start;
  }

  .monitor-brand__mark {
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 0.8rem;
  }

  .monitor-actions {
    gap: 7px;
  }

  .monitor-connection {
    padding: 6px 10px;
  }

  .monitor-hero h1 {
    font-size: clamp(2.35rem, 11.5vw, 3.6rem);
  }

  .monitor-lede {
    margin-top: 11px;
    font-size: 0.8rem;
  }

  .host-card {
    flex-wrap: wrap;
    width: 100%;
    padding: 12px;
  }

  .host-card__uptime {
    margin-left: 3.15rem;
  }

  .monitor-section-heading {
    align-items: flex-start;
  }

  .status-legend {
    gap: 6px 12px;
  }

  .host-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 11px 0;
  }

  .host-facts div:nth-child(2) {
    padding-right: 0;
    border-right: 0;
  }

  .database-card {
    padding: 12px 13px;
  }

  .database-card__facts {
    justify-content: flex-start;
    gap: 10px 18px;
  }

  .monitor-footer {
    align-items: flex-start;
  }
}

@media (max-width: 560px) {
  .metric-grid {
    grid-template-columns: 1fr;
  }

  .metric-card .status-ring {
    width: min(100%, 11rem);
  }

  .network-rates {
    grid-template-columns: 1fr;
  }

  .monitor-placeholder {
    min-height: 16rem;
    padding: 25px 16px;
  }
}

@media (max-width: 380px) {
  .monitor-brand__copy span {
    letter-spacing: 0.13em;
  }

  .monitor-actions {
    width: 100%;
    justify-content: space-between;
  }

  .monitor-connection__copy span {
    font-size: 0.58rem;
  }
}

:global(:root[data-device='mobile']) .monitor-backdrop__glow {
  filter: none;
}

:global(:root[data-device='mobile']) .monitor-refresh,
:global(:root[data-device='mobile']) .monitor-connection,
:global(:root[data-device='mobile']) .metric-card,
:global(:root[data-device='mobile']) .service-card,
:global(:root[data-device='mobile']) .database-card,
:global(:root[data-device='mobile']) .monitor-footer__button {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

@media (prefers-reduced-motion: reduce) {
  .monitor-brand__mark,
  .monitor-refresh,
  .monitor-retry,
  .monitor-connection.is-live .monitor-connection__dot,
  .monitor-refresh .is-spinning,
  .monitor-placeholder .is-spinning,
  .metric-card,
  .metric-card__linear span,
  .monitor-footer__button {
    animation: none;
    transition: none;
  }
}
</style>
