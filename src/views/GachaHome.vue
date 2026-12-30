<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  BookOpen,
  Coins,
  Crown,
  Flame,
  History,
  Images,
  RotateCcw,
  Sparkles,
  Star,
  Zap,
} from 'lucide-vue-next'

import imgSsrSingularity from '@/assets/gacha/ssr-singularity.jpg'
import imgSsrNeurocore from '@/assets/gacha/ssr-neurocore.jpg'
import imgSsrAurora from '@/assets/gacha/ssr-aurora.jpg'
import imgSrArm from '@/assets/gacha/sr-arm.jpg'
import imgSrAstrolabe from '@/assets/gacha/sr-astrolabe.jpg'
import imgSrDune from '@/assets/gacha/sr-dune.jpg'
import imgSrLens from '@/assets/gacha/sr-lens.jpg'
import imgSrPrism from '@/assets/gacha/sr-prism.jpg'
import imgSrTide from '@/assets/gacha/sr-tide.jpg'
import imgRCrystal from '@/assets/gacha/r-crystal.jpg'
import imgRAcademy from '@/assets/gacha/r-academy.jpg'
import imgRFeather from '@/assets/gacha/r-feather.jpg'
import imgRFiber from '@/assets/gacha/r-fiber.jpg'

const emit = defineEmits<{
  back: []
  gallery: []
}>()

type Rarity = 5 | 4 | 3

interface GachaCard {
  id: string
  name: string
  title: string
  rarity: Rarity
  faction: string
  accent: string
  image: string
  quote: string
}

interface PullRecord {
  uid: string
  card: GachaCard
  isNew: boolean
  pullIndex: number
  timestamp: number
}

interface PersistedState {
  gems: number
  totalPulls: number
  pity5: number
  pity4: number
  collection: Record<string, number>
  history: { cardId: string; pullIndex: number; timestamp: number }[]
}

const STORAGE_KEY = 'webpage:gacha-state:v2'
const COST_SINGLE = 160
const COST_TEN = 1600
const HARD_PITY_5 = 80
const SOFT_PITY_5 = 65
const HARD_PITY_4 = 10

const CARD_POOL: readonly GachaCard[] = [
  // 5★ SSR — 传说级厚涂女神 (3 cards)
  {
    id: 'ssr-singularity',
    name: '璃渊 · 奇点观测者',
    title: '黑洞视界之主',
    rarity: 5,
    faction: '深空引力',
    accent: '#67e8f9',
    image: imgSsrSingularity,
    quote: '光在视界边缘停驻，唯有星尘铭记时间的弧度。',
  },
  {
    id: 'ssr-neurocore',
    name: '赛琳娜 · 苍穹主宰',
    title: '量子全息脑核',
    rarity: 5,
    faction: '未来智械',
    accent: '#a78bfa',
    image: imgSsrNeurocore,
    quote: '亿万突触在光速脉冲中觉醒，重构硅基文明的黎明。',
  },
  {
    id: 'ssr-aurora',
    name: '雪华 · 极光圣咏',
    title: '永夜冰湖女皇',
    rarity: 5,
    faction: '极境自然',
    accent: '#34d399',
    image: imgSsrAurora,
    quote: '翡翠光幕垂落冰镜湖面，整片北境随之静止。',
  },

  // 4★ SR — 史诗级精致少女 (5 cards)
  {
    id: 'sr-prism',
    name: '紫苑 · 棱镜圣女',
    title: '折射晶体矩阵',
    rarity: 4,
    faction: '深空引力',
    accent: '#c084fc',
    image: imgSrPrism,
    quote: '一束微光穿过棱镜，化作漫天流动的星晶丝带。',
  },
  {
    id: 'sr-arm',
    name: '零音 · 机械技师',
    title: '离子臂操持者',
    rarity: 4,
    faction: '未来智械',
    accent: '#38bdf8',
    image: imgSrArm,
    quote: '微米级伺服精度，专为驾驭中心粒子而生。',
  },
  {
    id: 'sr-lens',
    name: '星瞳 · 光学云台',
    title: '全频段扫描少女',
    rarity: 4,
    faction: '未来智械',
    accent: '#f472b6',
    image: imgSrLens,
    quote: '快门轻响，为你定格每一次粒子跃迁的星芒。',
  },
  {
    id: 'sr-astrolabe',
    name: '星遥 · 观星仪官',
    title: '远古天文历法',
    rarity: 4,
    faction: '文明纪元',
    accent: '#f59e0b',
    image: imgSrAstrolabe,
    quote: '黄铜环套刻满古星坐标，指引穿越世纪的航向。',
  },
  {
    id: 'sr-dune',
    name: '绯岚 · 沙海行者',
    title: '风蚀星盘斥候',
    rarity: 4,
    faction: '赤漠风涡',
    accent: '#fb923c',
    image: imgSrDune,
    quote: '沙丘每夜改写地形，唯有星盘铭记绿洲方位。',
  },
  {
    id: 'sr-tide',
    name: '汐澜 · 暮潮守灯人',
    title: '月海栈桥领航',
    rarity: 4,
    faction: '星海远航',
    accent: '#60a5fa',
    image: imgSrTide,
    quote: '海雾升起时，提灯暖光为归帆点亮最后十海里。',
  },

  // 3★ R — 清新赛璐璐见习少女 (4 cards)
  {
    id: 'r-crystal',
    name: '晴夏 · 晶簇见习生',
    title: '星院一年级',
    rarity: 3,
    faction: '星穹学院',
    accent: '#38bdf8',
    image: imgRCrystal,
    quote: '今天也在努力学习如何稳定蓝晶的能量输出！',
  },
  {
    id: 'r-academy',
    name: '浅羽 · 苍蓝学徒',
    title: '观测部记录员',
    rarity: 3,
    faction: '星穹学院',
    accent: '#60a5fa',
    image: imgRAcademy,
    quote: '把每一次星光闪烁都认真记进笔记本里。',
  },
  {
    id: 'r-feather',
    name: '白露 · 霜羽少女',
    title: '北境旅人',
    rarity: 3,
    faction: '极境自然',
    accent: '#7dd3fc',
    image: imgRFeather,
    quote: '围巾系暖一点，雪夜散步也不会觉得冷啦。',
  },
  {
    id: 'r-fiber',
    name: '薄荷 · 光纤信使',
    title: '极速情报速递',
    rarity: 3,
    faction: '未来智械',
    accent: '#67e8f9',
    image: imgRFiber,
    quote: '耳机一戴，全城最快的电波快递准时送达！',
  },
]

const cardById = new Map(CARD_POOL.map((c) => [c.id, c]))
const ssrPool = CARD_POOL.filter((c) => c.rarity === 5)
const srPool = CARD_POOL.filter((c) => c.rarity === 4)
const rPool = CARD_POOL.filter((c) => c.rarity === 3)

function loadState(): PersistedState {
  const fallback: PersistedState = {
    gems: 3200,
    totalPulls: 0,
    pity5: 0,
    pity4: 0,
    collection: {},
    history: [],
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      gems: typeof parsed.gems === 'number' ? parsed.gems : fallback.gems,
      totalPulls: typeof parsed.totalPulls === 'number' ? parsed.totalPulls : 0,
      pity5: typeof parsed.pity5 === 'number' ? parsed.pity5 : 0,
      pity4: typeof parsed.pity4 === 'number' ? parsed.pity4 : 0,
      collection: parsed.collection && typeof parsed.collection === 'object' ? parsed.collection : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 100) : [],
    }
  } catch {
    return fallback
  }
}

const initial = loadState()
const gems = ref(initial.gems)
const totalPulls = ref(initial.totalPulls)
const pity5 = ref(initial.pity5)
const pity4 = ref(initial.pity4)
const collection = ref<Record<string, number>>(initial.collection)
const history = ref<{ cardId: string; pullIndex: number; timestamp: number }[]>(initial.history)

const activeTab = ref<'summon' | 'codex' | 'history'>('summon')
const codexFilter = ref<'all' | Rarity>('all')
const latestResults = ref<PullRecord[]>([])
const summoning = ref(false)
const flashRarity = ref<Rarity>(3)
const selectedCard = ref<GachaCard | null>(null)
const notice = ref('')
let summonTimer: number | null = null
let noticeTimer: number | null = null

function persist() {
  if (typeof window === 'undefined') return
  try {
    const payload: PersistedState = {
      gems: gems.value,
      totalPulls: totalPulls.value,
      pity5: pity5.value,
      pity4: pity4.value,
      collection: collection.value,
      history: history.value.slice(0, 100),
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // ignore storage errors
  }
}

function showNotice(msg: string) {
  notice.value = msg
  if (noticeTimer !== null) window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => {
    notice.value = ''
    noticeTimer = null
  }, 2400)
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!
}

function rollOneCard(): PullRecord {
  totalPulls.value += 1
  pity5.value += 1
  pity4.value += 1

  let rate5 = 0.016
  if (pity5.value >= HARD_PITY_5) {
    rate5 = 1
  } else if (pity5.value >= SOFT_PITY_5) {
    rate5 = 0.016 + (pity5.value - SOFT_PITY_5 + 1) * 0.062
  }

  let rarity: Rarity = 3
  const roll = Math.random()
  if (roll < rate5) {
    rarity = 5
    pity5.value = 0
    pity4.value = 0
  } else if (pity4.value >= HARD_PITY_4 || roll < rate5 + 0.12) {
    rarity = 4
    pity4.value = 0
  }

  const card =
    rarity === 5 ? pickRandom(ssrPool) : rarity === 4 ? pickRandom(srPool) : pickRandom(rPool)

  const prevCount = collection.value[card.id] ?? 0
  collection.value = { ...collection.value, [card.id]: prevCount + 1 }

  const timestamp = Date.now()
  history.value = [{ cardId: card.id, pullIndex: totalPulls.value, timestamp }, ...history.value].slice(
    0,
    100,
  )

  return {
    uid: `${totalPulls.value}-${card.id}-${timestamp}`,
    card,
    isNew: prevCount === 0,
    pullIndex: totalPulls.value,
    timestamp,
  }
}

function doPull(count: 1 | 10) {
  if (summoning.value) return
  const cost = count === 10 ? COST_TEN : COST_SINGLE
  if (gems.value < cost) {
    showNotice('星琼不足，点击右上角「免费补给」即可领取 +1600 星琼！')
    return
  }

  gems.value -= cost
  const results: PullRecord[] = []
  for (let i = 0; i < count; i++) {
    results.push(rollOneCard())
  }
  const maxRarity = results.reduce<Rarity>(
    (best, r) => (r.card.rarity > best ? r.card.rarity : best),
    3,
  )
  flashRarity.value = maxRarity
  summoning.value = true
  latestResults.value = []
  persist()

  if (summonTimer !== null) window.clearTimeout(summonTimer)
  summonTimer = window.setTimeout(() => {
    summoning.value = false
    latestResults.value = results
    summonTimer = null
  }, 520)
}

function claimFreeGems() {
  gems.value += 1600
  persist()
  showNotice('已领取免费补给 +1600 星琼！')
}

function resetProgress() {
  if (summoning.value) return
  gems.value = 3200
  totalPulls.value = 0
  pity5.value = 0
  pity4.value = 0
  collection.value = {}
  history.value = []
  latestResults.value = []
  persist()
  showNotice('已重置抽卡记录与图鉴，获赠 3200 星琼')
}

const unlockedCount = computed(() => Object.keys(collection.value).length)
const ssrOwnedCount = computed(() =>
  ssrPool.filter((c) => (collection.value[c.id] ?? 0) > 0).length,
)

const filteredCodex = computed(() =>
  codexFilter.value === 'all'
    ? CARD_POOL
    : CARD_POOL.filter((c) => c.rarity === codexFilter.value),
)

const resolvedHistory = computed(() =>
  history.value
    .map((h) => ({ ...h, card: cardById.get(h.cardId) }))
    .filter((h): h is { cardId: string; pullIndex: number; timestamp: number; card: GachaCard } =>
      Boolean(h.card),
    ),
)

function rarityLabel(r: Rarity) {
  return r === 5 ? 'SSR · 5★' : r === 4 ? 'SR · 4★' : 'R · 3★'
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && selectedCard.value) {
    selectedCard.value = null
  }
}

onMounted(() => {
  document.title = '星穹抽卡 · 本站服务'
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  if (summonTimer !== null) window.clearTimeout(summonTimer)
  if (noticeTimer !== null) window.clearTimeout(noticeTimer)
})
</script>

<template>
  <div class="gacha-page">
    <div class="gacha-bg" aria-hidden="true">
      <div class="gacha-bg__orb gacha-bg__orb--cyan" />
      <div class="gacha-bg__orb gacha-bg__orb--gold" />
      <div class="gacha-bg__grid" />
    </div>

    <div class="gacha-shell">
      <header class="gacha-topbar">
        <div class="gacha-topbar__left">
          <button type="button" class="pill-btn" @click="emit('back')">
            <ArrowLeft :size="15" />
            <span>返回导航</span>
          </button>
          <button type="button" class="pill-btn pill-btn--ghost" @click="emit('gallery')">
            <Images :size="15" />
            <span>返回主页</span>
          </button>
        </div>

        <div class="gacha-topbar__right">
          <div class="gem-counter" title="当前星琼余额">
            <Coins :size="15" class="gem-counter__icon" />
            <strong>{{ gems.toLocaleString() }}</strong>
            <span>星琼</span>
          </div>
          <button type="button" class="pill-btn pill-btn--gold" @click="claimFreeGems">
            <Zap :size="14" />
            <span>免费补给 +1600</span>
          </button>
        </div>
      </header>

      <section class="gacha-hero">
        <div class="gacha-hero__copy">
          <p class="gacha-eyebrow">
            <Sparkles :size="14" />
            <span>ASTRAL WARP · ANIME GACHA</span>
          </p>
          <h1>星穹跃迁 · 二次元少女卡池</h1>
          <p class="gacha-desc">
            5★ SSR 史诗厚涂女神基础概率 1.6%（65 抽起软保底递增，80 抽必出 5★）；每 10 抽必出 4★ 或以上。点击任意卡面可欣赏高清立绘与角色台词。
          </p>
        </div>

        <div class="gacha-stats">
          <div class="g-stat">
            <span>距 5★ 保底</span>
            <strong class="is-gold">{{ HARD_PITY_5 - pity5 }} 抽</strong>
            <small>已垫 {{ pity5 }} / {{ HARD_PITY_5 }}</small>
          </div>
          <div class="g-stat">
            <span>图鉴进度</span>
            <strong class="is-cyan">{{ unlockedCount }} / {{ CARD_POOL.length }}</strong>
            <small>5★ 女神 {{ ssrOwnedCount }} / {{ ssrPool.length }}</small>
          </div>
          <div class="g-stat">
            <span>累计跃迁</span>
            <strong>{{ totalPulls }} 抽</strong>
            <small>4★ 保底 {{ pity4 }} / {{ HARD_PITY_4 }}</small>
          </div>
        </div>
      </section>

      <div v-if="notice" class="gacha-toast" role="status">{{ notice }}</div>

      <nav class="gacha-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="g-tab"
          :class="{ 'is-active': activeTab === 'summon' }"
          @click="activeTab = 'summon'"
        >
          <Flame :size="15" />
          <span>祈愿跃迁</span>
        </button>
        <button
          type="button"
          role="tab"
          class="g-tab"
          :class="{ 'is-active': activeTab === 'codex' }"
          @click="activeTab = 'codex'"
        >
          <BookOpen :size="15" />
          <span>少女图鉴 ({{ unlockedCount }}/{{ CARD_POOL.length }})</span>
        </button>
        <button
          type="button"
          role="tab"
          class="g-tab"
          :class="{ 'is-active': activeTab === 'history' }"
          @click="activeTab = 'history'"
        >
          <History :size="15" />
          <span>抽卡记录 ({{ history.length }})</span>
        </button>
      </nav>

      <!-- TAB 1: SUMMON STAGE -->
      <section v-if="activeTab === 'summon'" class="summon-panel">
        <div class="summon-stage" :class="[summoning ? `is-flashing is-r${flashRarity}` : '']">
          <div v-if="summoning" class="warp-meteor" :class="`is-r${flashRarity}`">
            <div class="warp-meteor__core" />
            <p class="warp-meteor__text">
              {{ flashRarity === 5 ? '金色传说 · SSR 女神降临！' : flashRarity === 4 ? '紫晶星芒共鸣…' : '星穹信号跃迁中…' }}
            </p>
          </div>

          <div v-else-if="latestResults.length === 0" class="stage-banner">
            <div class="stage-banner__showcase">
              <button
                v-for="card in ssrPool"
                :key="card.id"
                type="button"
                class="banner-ssr-card"
                :style="{ '--accent': card.accent }"
                @click="selectedCard = card"
              >
                <img :src="card.image" :alt="card.name" class="banner-ssr-card__img" decoding="async" />
                <span class="banner-ssr-card__foil" aria-hidden="true" />
                <span class="banner-ssr-card__shade" aria-hidden="true" />
                <span class="banner-ssr-card__top">
                  <Crown :size="12" />
                  <span>SSR · ★★★★★</span>
                </span>
                <span class="banner-ssr-card__info">
                  <strong>{{ card.name }}</strong>
                  <small>{{ card.title }}</small>
                </span>
              </button>
            </div>
            <p class="stage-banner__hint">本期 UP 传说女神 · 点击下方「单抽」或「十连跃迁」开启召唤</p>
          </div>

          <div
            v-else
            class="results-grid"
            :class="{ 'is-single': latestResults.length === 1 }"
          >
            <button
              v-for="(rec, idx) in latestResults"
              :key="rec.uid"
              type="button"
              class="g-card"
              :class="`is-r${rec.card.rarity}`"
              :style="{
                '--accent': rec.card.accent,
                '--delay': `${idx * 45}ms`,
              }"
              @click="selectedCard = rec.card"
            >
              <img :src="rec.card.image" :alt="rec.card.name" class="g-card__img" decoding="async" />
              <span class="g-card__foil" aria-hidden="true" />
              <span class="g-card__shade" aria-hidden="true" />
              <span class="g-card__head">
                <span class="g-card__rarity">{{ rarityLabel(rec.card.rarity) }}</span>
                <span v-if="rec.isNew" class="g-card__new">NEW</span>
              </span>
              <span class="g-card__foot">
                <span class="g-card__stars">
                  <Star v-for="s in rec.card.rarity" :key="s" :size="11" fill="currentColor" />
                </span>
                <strong class="g-card__name">{{ rec.card.name }}</strong>
                <small class="g-card__title">{{ rec.card.title }}</small>
              </span>
            </button>
          </div>
        </div>

        <div class="summon-actions">
          <button
            type="button"
            class="pull-btn pull-btn--single"
            :disabled="summoning"
            @click="doPull(1)"
          >
            <span class="pull-btn__main">单抽 ×1</span>
            <span class="pull-btn__cost">
              <Coins :size="13" />
              <span>{{ COST_SINGLE }} 星琼</span>
            </span>
          </button>

          <button
            type="button"
            class="pull-btn pull-btn--ten"
            :disabled="summoning"
            @click="doPull(10)"
          >
            <span class="pull-btn__badge">必出 4★+</span>
            <span class="pull-btn__main">十连跃迁 ×10</span>
            <span class="pull-btn__cost">
              <Coins :size="13" />
              <span>{{ COST_TEN }} 星琼</span>
            </span>
          </button>
        </div>
      </section>

      <!-- TAB 2: CODEX -->
      <section v-else-if="activeTab === 'codex'" class="codex-panel">
        <div class="codex-filters">
          <button
            v-for="f in [
              { id: 'all', label: '全部' },
              { id: 5, label: '★★★★★ SSR' },
              { id: 4, label: '★★★★ SR' },
              { id: 3, label: '★★★ R' },
            ] as const"
            :key="String(f.id)"
            type="button"
            class="filter-chip"
            :class="{ 'is-active': codexFilter === f.id }"
            @click="codexFilter = f.id"
          >
            {{ f.label }}
          </button>
        </div>

        <div class="codex-grid">
          <button
            v-for="card in filteredCodex"
            :key="card.id"
            type="button"
            class="g-card is-codex"
            :class="[`is-r${card.rarity}`, { 'is-locked': !(collection[card.id] ?? 0) }]"
            :style="{ '--accent': card.accent }"
            @click="(collection[card.id] ?? 0) && (selectedCard = card)"
          >
            <img :src="card.image" :alt="card.name" class="g-card__img" loading="lazy" decoding="async" />
            <span v-if="collection[card.id]" class="g-card__foil" aria-hidden="true" />
            <span class="g-card__shade" aria-hidden="true" />
            <span class="g-card__head">
              <span class="g-card__rarity">{{ rarityLabel(card.rarity) }}</span>
              <span v-if="collection[card.id]" class="g-card__count">×{{ collection[card.id] }}</span>
            </span>
            <span class="g-card__foot">
              <strong class="g-card__name">
                {{ (collection[card.id] ?? 0) ? card.name : '未解锁剪影' }}
              </strong>
              <small class="g-card__title">
                {{ (collection[card.id] ?? 0) ? card.faction : '待跃迁邂逅' }}
              </small>
            </span>
          </button>
        </div>
      </section>

      <!-- TAB 3: HISTORY -->
      <section v-else class="history-panel">
        <div class="history-head">
          <span>显示最近 {{ resolvedHistory.length }} 条跃迁记录</span>
          <button type="button" class="pill-btn pill-btn--danger" @click="resetProgress">
            <RotateCcw :size="14" />
            <span>重置存档</span>
          </button>
        </div>

        <div v-if="resolvedHistory.length === 0" class="history-empty">
          还没有抽卡记录，快去「祈愿跃迁」试试手气吧！
        </div>

        <div v-else class="history-list">
          <div
            v-for="row in resolvedHistory"
            :key="`${row.pullIndex}-${row.timestamp}`"
            class="history-row"
            :class="`is-r${row.card.rarity}`"
            @click="selectedCard = row.card"
          >
            <span class="history-row__idx">#{{ row.pullIndex }}</span>
            <img :src="row.card.image" :alt="row.card.name" class="history-row__avatar" />
            <span class="history-row__badge">{{ rarityLabel(row.card.rarity) }}</span>
            <strong class="history-row__name">{{ row.card.name }}</strong>
            <span class="history-row__title">{{ row.card.title }}</span>
            <span class="history-row__time">{{ formatTime(row.timestamp) }}</span>
          </div>
        </div>
      </section>
    </div>

    <!-- FULL PORTRAIT CARD DETAIL MODAL -->
    <div
      v-if="selectedCard"
      class="card-modal"
      role="dialog"
      aria-modal="true"
      @click.self="selectedCard = null"
    >
      <div
        class="card-modal__box"
        :class="`is-r${selectedCard.rarity}`"
        :style="{ '--accent': selectedCard.accent }"
      >
        <div class="card-modal__portrait">
          <img :src="selectedCard.image" :alt="selectedCard.name" class="card-modal__img" />
          <span class="card-modal__foil" aria-hidden="true" />
          <div class="card-modal__top">
            <span class="card-modal__badge">
              <Crown v-if="selectedCard.rarity === 5" :size="14" />
              <span>{{ rarityLabel(selectedCard.rarity) }}</span>
            </span>
            <span class="card-modal__faction">{{ selectedCard.faction }}</span>
          </div>
        </div>

        <div class="card-modal__body">
          <h2>{{ selectedCard.name }}</h2>
          <p class="card-modal__subtitle">{{ selectedCard.title }}</p>
          <p class="card-modal__quote">“{{ selectedCard.quote }}”</p>
          <div class="card-modal__footer">
            <span class="card-modal__meta">
              已拥有 <strong>{{ collection[selectedCard.id] ?? 0 }}</strong> 张
            </span>
            <button type="button" class="card-modal__close" @click="selectedCard = null">关闭</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gacha-page {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #060914;
  color: #f1f5f9;
}

.gacha-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}

.gacha-bg__orb {
  position: absolute;
  width: 42rem;
  height: 42rem;
  border-radius: 50%;
  filter: blur(95px);
  opacity: 0.22;
}

.gacha-bg__orb--cyan {
  top: -16rem;
  left: -12rem;
  background: radial-gradient(circle, #38bdf8, transparent 70%);
}

.gacha-bg__orb--gold {
  right: -14rem;
  bottom: -16rem;
  background: radial-gradient(circle, #f59e0b, transparent 70%);
}

.gacha-bg__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(148, 163, 184, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 163, 184, 0.05) 1px, transparent 1px);
  background-size: 38px 38px;
}

.gacha-shell {
  position: relative;
  z-index: 1;
  max-width: 74rem;
  margin: 0 auto;
  padding: clamp(1.2rem, 3vw, 2.2rem) clamp(1rem, 3vw, 2rem) 4.5rem;
}

.gacha-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

.gacha-topbar__left,
.gacha-topbar__right {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.5rem 0.92rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.74);
  color: #e2e8f0;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  backdrop-filter: blur(12px);
  transition: all 0.2s ease;
}

.pill-btn:hover {
  border-color: rgba(125, 249, 255, 0.55);
  background: rgba(24, 38, 68, 0.88);
  color: #ffffff;
  transform: translateY(-1px);
}

.pill-btn--ghost {
  background: rgba(15, 23, 42, 0.42);
}

.pill-btn--gold {
  border-color: rgba(251, 191, 36, 0.45);
  background: rgba(146, 64, 14, 0.34);
  color: #fde68a;
}

.pill-btn--danger {
  border-color: rgba(248, 113, 113, 0.35);
  background: rgba(127, 29, 29, 0.28);
  color: #fecaca;
}

.gem-counter {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.48rem 0.9rem;
  border-radius: 999px;
  border: 1px solid rgba(251, 191, 36, 0.34);
  background: rgba(17, 24, 39, 0.78);
  font-size: 0.84rem;
  color: #fde68a;
}

.gem-counter__icon {
  color: #fbbf24;
}

.gem-counter strong {
  font-variant-numeric: tabular-nums;
  color: #ffffff;
}

.gacha-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.35rem;
}

.gacha-hero__copy {
  max-width: 38rem;
}

.gacha-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0 0 0.45rem;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: #7dd3fc;
}

.gacha-hero h1 {
  margin: 0;
  font-size: clamp(1.65rem, 3.2vw, 2.35rem);
  font-weight: 800;
  letter-spacing: -0.02em;
  background: linear-gradient(120deg, #ffffff 15%, #7dd3fc 58%, #fde68a 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.gacha-desc {
  margin: 0.5rem 0 0;
  font-size: 0.88rem;
  line-height: 1.6;
  color: #94a3b8;
}

.gacha-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(112px, 1fr));
  gap: 0.7rem;
}

.g-stat {
  padding: 0.75rem 0.9rem;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(12, 20, 38, 0.72);
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
}

.g-stat span {
  font-size: 0.72rem;
  color: #94a3b8;
}

.g-stat strong {
  font-size: 1.18rem;
  font-variant-numeric: tabular-nums;
  color: #f8fafc;
}

.g-stat strong.is-gold {
  color: #fbbf24;
}

.g-stat strong.is-cyan {
  color: #67e8f9;
}

.g-stat small {
  font-size: 0.7rem;
  color: #64748b;
}

.gacha-toast {
  margin-bottom: 1rem;
  padding: 0.62rem 1rem;
  border-radius: 12px;
  border: 1px solid rgba(251, 191, 36, 0.4);
  background: rgba(120, 53, 15, 0.36);
  color: #fef3c7;
  font-size: 0.84rem;
}

.gacha-tabs {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.15rem;
}

.g-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.52rem 1rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(12, 20, 38, 0.65);
  color: #94a3b8;
  font: inherit;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.g-tab.is-active {
  border-color: rgba(103, 232, 249, 0.7);
  background: linear-gradient(135deg, rgba(14, 96, 158, 0.72), rgba(107, 33, 168, 0.55));
  color: #ffffff;
}

.summon-stage {
  min-height: 400px;
  padding: 1.35rem;
  border-radius: 22px;
  border: 1px solid rgba(56, 224, 255, 0.2);
  background: linear-gradient(165deg, rgba(10, 18, 38, 0.86), rgba(5, 10, 24, 0.94));
  box-shadow: 0 22px 50px rgba(0, 0, 0, 0.48);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.summon-stage.is-flashing.is-r5 {
  border-color: rgba(251, 191, 36, 0.9);
  box-shadow: 0 0 68px rgba(251, 191, 36, 0.36);
}

.summon-stage.is-flashing.is-r4 {
  border-color: rgba(192, 132, 252, 0.88);
  box-shadow: 0 0 54px rgba(192, 132, 252, 0.3);
}

.warp-meteor {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
}

.warp-meteor__core {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: radial-gradient(circle, #ffffff 0%, #38bdf8 55%, transparent 100%);
  animation: meteor-pulse 0.45s ease-in-out infinite alternate;
}

.warp-meteor.is-r5 .warp-meteor__core {
  background: radial-gradient(circle, #ffffff 0%, #fbbf24 55%, transparent 100%);
  box-shadow: 0 0 56px rgba(251, 191, 36, 0.95);
}

.warp-meteor.is-r4 .warp-meteor__core {
  background: radial-gradient(circle, #ffffff 0%, #c084fc 55%, transparent 100%);
  box-shadow: 0 0 46px rgba(192, 132, 252, 0.88);
}

.warp-meteor__text {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #f8fafc;
}

@keyframes meteor-pulse {
  from {
    transform: scale(0.82);
    opacity: 0.8;
  }
  to {
    transform: scale(1.24);
    opacity: 1;
  }
}

.stage-banner {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.15rem;
}

.stage-banner__showcase {
  display: grid;
  grid-template-columns: repeat(3, minmax(175px, 225px));
  gap: 1.15rem;
  justify-content: center;
}

.banner-ssr-card {
  position: relative;
  aspect-ratio: 3 / 4;
  border-radius: 18px;
  border: 2px solid rgba(251, 191, 36, 0.85);
  overflow: hidden;
  padding: 0;
  background: #090e1f;
  cursor: pointer;
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.55),
    0 0 28px rgba(251, 191, 36, 0.25);
  transition: transform 0.24s ease, box-shadow 0.24s ease;
}

.banner-ssr-card:hover {
  transform: translateY(-6px) scale(1.02);
  box-shadow:
    0 20px 44px rgba(0, 0, 0, 0.62),
    0 0 38px rgba(251, 191, 36, 0.45);
}

.banner-ssr-card__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
  display: block;
}

.banner-ssr-card__foil {
  position: absolute;
  inset: -40%;
  background: linear-gradient(115deg, transparent 36%, rgba(254, 243, 199, 0.32) 48%, rgba(103, 232, 249, 0.22) 52%, transparent 64%);
  animation: foil-sweep 3.8s ease-in-out infinite;
  pointer-events: none;
}

.banner-ssr-card__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(4, 8, 22, 0.42) 0%, rgba(4, 8, 22, 0) 35%, rgba(4, 8, 22, 0.9) 100%);
  pointer-events: none;
}

.banner-ssr-card__top {
  position: absolute;
  top: 0.6rem;
  left: 0.6rem;
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  background: rgba(15, 10, 4, 0.72);
  border: 1px solid rgba(251, 191, 36, 0.6);
  color: #fde68a;
  font-size: 0.66rem;
  font-weight: 800;
}

.banner-ssr-card__info {
  position: absolute;
  left: 0.75rem;
  right: 0.75rem;
  bottom: 0.75rem;
  display: flex;
  flex-direction: column;
  text-align: left;
  gap: 0.12rem;
}

.banner-ssr-card__info strong {
  font-size: 0.96rem;
  color: #ffffff;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.75);
}

.banner-ssr-card__info small {
  font-size: 0.74rem;
  color: #fde68a;
}

.stage-banner__hint {
  margin: 0;
  font-size: 0.86rem;
  color: #94a3b8;
}

.results-grid {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.9rem;
}

.results-grid.is-single {
  grid-template-columns: minmax(210px, 260px);
  justify-content: center;
}

.g-card {
  position: relative;
  overflow: hidden;
  aspect-ratio: 3 / 4;
  padding: 0;
  border-radius: 16px;
  border: 1.5px solid rgba(148, 163, 184, 0.28);
  background: #091022;
  color: #ffffff;
  font: inherit;
  text-align: left;
  cursor: pointer;
  animation: card-reveal 0.44s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--delay, 0ms);
  transition: transform 0.22s ease, box-shadow 0.22s ease;
}

.g-card:hover {
  transform: translateY(-5px);
}

.g-card__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
  display: block;
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}

.g-card:hover .g-card__img {
  transform: scale(1.06);
}

.g-card.is-r5 {
  border: 2px solid rgba(251, 191, 36, 0.95);
  box-shadow:
    0 0 30px rgba(251, 191, 36, 0.38),
    inset 0 0 18px rgba(254, 240, 138, 0.35);
}

.g-card.is-r4 {
  border: 1.8px solid rgba(192, 132, 252, 0.85);
  box-shadow: 0 0 22px rgba(168, 85, 247, 0.28);
}

.g-card.is-r3 {
  border-color: rgba(56, 189, 248, 0.4);
}

.g-card.is-locked {
  border-color: rgba(148, 163, 184, 0.16);
  cursor: default;
}

.g-card.is-locked .g-card__img {
  filter: brightness(0.14) saturate(0) blur(3px);
}

.g-card__foil {
  position: absolute;
  inset: -45%;
  pointer-events: none;
  opacity: 0;
}

.g-card.is-r5 .g-card__foil {
  opacity: 1;
  background: linear-gradient(
    115deg,
    transparent 35%,
    rgba(254, 243, 199, 0.38) 47%,
    rgba(103, 232, 249, 0.26) 52%,
    transparent 64%
  );
  animation: foil-sweep 3.2s ease-in-out infinite;
}

.g-card.is-r4 .g-card__foil {
  opacity: 0.7;
  background: linear-gradient(
    115deg,
    transparent 40%,
    rgba(233, 213, 255, 0.24) 50%,
    transparent 60%
  );
  animation: foil-sweep 4.6s ease-in-out infinite;
}

@keyframes foil-sweep {
  0%,
  100% {
    transform: translateX(-45%);
  }
  50% {
    transform: translateX(45%);
  }
}

.g-card__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(4, 9, 22, 0.5) 0%,
    rgba(4, 9, 22, 0) 34%,
    rgba(4, 9, 22, 0.16) 62%,
    rgba(4, 9, 22, 0.92) 100%
  );
  pointer-events: none;
}

@keyframes card-reveal {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.92);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.g-card__head {
  position: absolute;
  top: 0.52rem;
  left: 0.52rem;
  right: 0.52rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.3rem;
  z-index: 2;
}

.g-card__rarity {
  font-size: 0.64rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  padding: 0.14rem 0.44rem;
  border-radius: 6px;
  background: rgba(4, 9, 22, 0.72);
  backdrop-filter: blur(6px);
}

.g-card.is-r5 .g-card__rarity {
  color: #fde68a;
  border: 1px solid rgba(251, 191, 36, 0.55);
}

.g-card.is-r4 .g-card__rarity {
  color: #e9d5ff;
  border: 1px solid rgba(192, 132, 252, 0.45);
}

.g-card.is-r3 .g-card__rarity {
  color: #bae6fd;
}

.g-card__new {
  padding: 0.12rem 0.4rem;
  border-radius: 6px;
  background: #f43f5e;
  color: #ffffff;
  font-size: 0.62rem;
  font-weight: 800;
}

.g-card__count {
  padding: 0.12rem 0.42rem;
  border-radius: 6px;
  background: rgba(4, 9, 22, 0.72);
  font-size: 0.68rem;
  font-weight: 700;
  color: #e2e8f0;
}

.g-card__foot {
  position: absolute;
  left: 0.6rem;
  right: 0.6rem;
  bottom: 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  z-index: 2;
}

.g-card__stars {
  display: inline-flex;
  gap: 1px;
  color: #fbbf24;
}

.g-card.is-r4 .g-card__stars {
  color: #d8b4fe;
}

.g-card.is-r3 .g-card__stars {
  color: #7dd3fc;
}

.g-card__name {
  font-size: 0.86rem;
  font-weight: 700;
  line-height: 1.22;
  color: #ffffff;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85);
}

.g-card__title {
  font-size: 0.68rem;
  color: rgba(226, 238, 255, 0.82);
}

.summon-actions {
  margin-top: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.pull-btn {
  position: relative;
  min-width: 196px;
  padding: 0.85rem 1.5rem;
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  color: #ffffff;
  font: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  transition: transform 0.18s ease, box-shadow 0.2s ease, opacity 0.2s ease;
}

.pull-btn:hover:not(:disabled) {
  transform: translateY(-2px);
}

.pull-btn:disabled {
  opacity: 0.55;
  cursor: wait;
}

.pull-btn--single {
  background: linear-gradient(135deg, rgba(15, 42, 82, 0.92), rgba(22, 78, 99, 0.85));
  border-color: rgba(56, 189, 248, 0.55);
}

.pull-btn--ten {
  background: linear-gradient(135deg, #b45309 0%, #d97706 48%, #7e22ce 100%);
  border-color: rgba(253, 224, 71, 0.72);
  box-shadow: 0 10px 30px rgba(217, 119, 6, 0.34);
}

.pull-btn__badge {
  position: absolute;
  top: -0.55rem;
  right: 0.75rem;
  padding: 0.12rem 0.5rem;
  border-radius: 999px;
  background: #fef08a;
  color: #451a03;
  font-size: 0.66rem;
  font-weight: 800;
}

.pull-btn__main {
  font-size: 1rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.pull-btn__cost {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.76rem;
  color: rgba(254, 243, 199, 0.92);
}

.codex-filters {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.filter-chip {
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(12, 20, 38, 0.7);
  color: #94a3b8;
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}

.filter-chip.is-active {
  border-color: rgba(103, 232, 249, 0.72);
  color: #ffffff;
  background: rgba(14, 78, 128, 0.7);
}

.codex-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 0.9rem;
}

.g-card.is-codex {
  animation: none;
}

.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
  font-size: 0.86rem;
  color: #94a3b8;
}

.history-empty {
  padding: 2.5rem;
  border-radius: 16px;
  border: 1px dashed rgba(148, 163, 184, 0.24);
  text-align: center;
  color: #94a3b8;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 0.48rem;
}

.history-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 0.9rem;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(10, 18, 36, 0.72);
  font-size: 0.85rem;
  cursor: pointer;
}

.history-row.is-r5 {
  border-color: rgba(251, 191, 36, 0.5);
  background: rgba(120, 53, 15, 0.22);
}

.history-row.is-r4 {
  border-color: rgba(192, 132, 252, 0.38);
}

.history-row__avatar {
  width: 34px;
  height: 44px;
  border-radius: 6px;
  object-fit: cover;
  object-position: center top;
  flex-shrink: 0;
}

.history-row__idx {
  color: #64748b;
  font-variant-numeric: tabular-nums;
  min-width: 2.2rem;
}

.history-row__badge {
  font-size: 0.72rem;
  font-weight: 700;
  min-width: 4.5rem;
}

.history-row.is-r5 .history-row__badge {
  color: #fbbf24;
}

.history-row.is-r4 .history-row__badge {
  color: #d8b4fe;
}

.history-row.is-r3 .history-row__badge {
  color: #7dd3fc;
}

.history-row__name {
  color: #f8fafc;
}

.history-row__title {
  color: #94a3b8;
  font-size: 0.8rem;
}

.history-row__time {
  margin-left: auto;
  color: #64748b;
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
}

.card-modal {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(2, 6, 18, 0.8);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.card-modal__box {
  width: 100%;
  max-width: 380px;
  border-radius: 22px;
  overflow: hidden;
  border: 2px solid color-mix(in srgb, var(--accent) 72%, transparent);
  background: #0a1226;
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.72);
}

.card-modal__box.is-r5 {
  border-color: rgba(251, 191, 36, 0.92);
  box-shadow: 0 0 50px rgba(251, 191, 36, 0.34);
}

.card-modal__portrait {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  max-height: 58vh;
  overflow: hidden;
  background: #070d1e;
}

.card-modal__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
  display: block;
}

.card-modal__foil {
  position: absolute;
  inset: -40%;
  pointer-events: none;
}

.card-modal__box.is-r5 .card-modal__foil {
  background: linear-gradient(115deg, transparent 36%, rgba(254, 243, 199, 0.34) 48%, transparent 62%);
  animation: foil-sweep 3.4s ease-in-out infinite;
}

.card-modal__top {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  right: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
}

.card-modal__badge {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.22rem 0.62rem;
  border-radius: 999px;
  background: rgba(4, 9, 22, 0.74);
  backdrop-filter: blur(8px);
  font-weight: 800;
  color: #fde68a;
}

.card-modal__faction {
  padding: 0.2rem 0.56rem;
  border-radius: 999px;
  background: rgba(4, 9, 22, 0.68);
  color: #e2efff;
}

.card-modal__body {
  padding: 1.15rem 1.25rem 1.2rem;
}

.card-modal__body h2 {
  margin: 0;
  font-size: 1.32rem;
  color: #ffffff;
}

.card-modal__subtitle {
  margin: 0.22rem 0 0.65rem;
  font-size: 0.84rem;
  color: #7dd3fc;
}

.card-modal__quote {
  margin: 0 0 0.95rem;
  font-size: 0.84rem;
  line-height: 1.58;
  color: #cbd5e1;
}

.card-modal__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-modal__meta {
  font-size: 0.82rem;
  color: #94a3b8;
}

.card-modal__close {
  padding: 0.45rem 1.35rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  font: inherit;
  font-size: 0.84rem;
  cursor: pointer;
}

@media (max-width: 860px) {
  .results-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stage-banner__showcase {
    grid-template-columns: 1fr;
    max-width: 240px;
  }

  .gacha-stats {
    width: 100%;
  }
}
</style>
