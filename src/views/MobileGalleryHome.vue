<script setup lang="ts">
import { ArrowUpRight, Compass, Cpu, Flame, Landmark, Sparkles } from 'lucide-vue-next'
import type { GalleryItem } from '@/data/gallery'

defineProps<{
  items: readonly GalleryItem[]
}>()

const emit = defineEmits<{
  select: [index: number]
}>()

const actionLabels: Record<string, string> = {
  nature: '深空视界',
  technology: 'AI · 科技 · 汽车 · 游戏',
  journey: '个人导航与工具',
  history: '世界历史时间轴',
  courage: '实时国际热点',
}

function themeIcon(id: string) {
  switch (id) {
    case 'technology':
      return Cpu
    case 'journey':
      return Compass
    case 'history':
      return Landmark
    case 'courage':
      return Flame
    default:
      return Sparkles
  }
}
</script>

<template>
  <div class="mobile-home">
    <header class="mobile-home__header">
      <div class="mobile-home__brand">
        <span class="mobile-home__dot" aria-hidden="true" />
        <span class="mobile-home__kicker">INTERACTIVE GALLERY</span>
      </div>
      <h1 class="mobile-home__title">光影视界</h1>
      <p class="mobile-home__subtitle">极速轻享版 · 零 GPU 负担畅享全部模块</p>
    </header>

    <main class="mobile-home__list" aria-label="Five moods mobile gallery">
      <button
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        class="m-card"
        :class="[`is-${item.id}`, { 'is-link': Boolean(item.destination) }]"
        @click="emit('select', index)"
      >
        <span class="m-card__decor" aria-hidden="true" />
        <span class="m-card__top">
          <span class="m-card__badge">
            <component :is="themeIcon(item.id)" :size="13" />
            <span>{{ item.eyebrow }}</span>
          </span>
          <span v-if="item.destination" class="m-card__enter">
            <span>进入</span>
            <ArrowUpRight :size="14" />
          </span>
        </span>

        <span class="m-card__body">
          <span class="m-card__title">{{ item.title }}</span>
          <span class="m-card__sub">{{ actionLabels[item.id] ?? item.description }}</span>
          <span class="m-card__desc">{{ item.description }}</span>
        </span>
      </button>
    </main>
  </div>
</template>

<style scoped>
.mobile-home {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  background: linear-gradient(180deg, #16223d 0%, #111a30 48%, #0e1628 100%);
  color: #ffffff;
  padding:
    max(1.25rem, env(safe-area-inset-top))
    1rem
    max(5.5rem, calc(env(safe-area-inset-bottom) + 4.5rem));
}

.mobile-home__header {
  max-width: 560px;
  margin: 0 auto 1.15rem;
  padding: 0.25rem 0.25rem 0;
}

.mobile-home__brand {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.35rem;
}

.mobile-home__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #67e8f9;
  box-shadow: 0 0 12px rgba(103, 232, 249, 0.95);
}

.mobile-home__kicker {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: #bae6fd;
}

.mobile-home__title {
  margin: 0;
  font-size: 1.72rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #ffffff;
}

.mobile-home__subtitle {
  margin: 0.3rem 0 0;
  font-size: 0.85rem;
  color: rgba(226, 238, 255, 0.86);
}

.mobile-home__list {
  max-width: 560px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.m-card {
  position: relative;
  isolation: isolate;
  width: 100%;
  min-height: 136px;
  padding: 1.1rem 1.15rem;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 10px 26px rgba(4, 10, 24, 0.32);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.82rem;
  text-align: left;
  color: #ffffff;
  font: inherit;
  cursor: pointer;
  appearance: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.16s ease, border-color 0.2s ease;
}

.m-card:active {
  transform: scale(0.985);
}

.m-card__decor {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

/* 1. Black Hole — Bright cyan/pink/purple cosmic accretion glow */
.m-card.is-nature {
  background: linear-gradient(135deg, #161836 0%, #272054 55%, #163b52 100%);
  border-color: rgba(103, 232, 249, 0.45);
}
.m-card.is-nature .m-card__decor {
  background:
    radial-gradient(circle at 82% 48%, rgba(8, 10, 22, 0.95) 0 18px, rgba(103, 232, 249, 0.88) 20px, rgba(244, 114, 182, 0.56) 36px, rgba(139, 92, 246, 0.28) 58px, transparent 78%);
}

/* 2. Technology — Bright sapphire-cyan & electric violet */
.m-card.is-technology {
  background: linear-gradient(135deg, #122a63 0%, #1d448f 54%, #3c227a 100%);
  border-color: rgba(96, 228, 255, 0.48);
}
.m-card.is-technology .m-card__decor {
  background:
    radial-gradient(circle at 84% 36%, rgba(56, 232, 255, 0.46), transparent 56%),
    radial-gradient(circle at 70% 80%, rgba(192, 132, 252, 0.38), transparent 54%);
}

/* 3. Guide — Luminous twilight sunset horizon */
.m-card.is-journey {
  background: linear-gradient(135deg, #1e2e66 0%, #3d3b7d 52%, #7a4a5e 100%);
  border-color: rgba(253, 211, 130, 0.46);
}
.m-card.is-journey .m-card__decor {
  background:
    radial-gradient(circle at 84% 50%, rgba(253, 211, 130, 0.52), rgba(244, 114, 182, 0.28) 44%, transparent 72%);
}

/* 4. History — Warm sunlit amber-gold heritage */
.m-card.is-history {
  background: linear-gradient(135deg, #382114 0%, #613a1c 54%, #472a18 100%);
  border-color: rgba(251, 191, 36, 0.46);
}
.m-card.is-history .m-card__decor {
  background:
    radial-gradient(circle at 84% 44%, rgba(251, 191, 36, 0.48), rgba(245, 158, 11, 0.24) 46%, transparent 74%);
}

/* 5. News — Vibrant desert coral-crimson */
.m-card.is-courage {
  background: linear-gradient(135deg, #421722 0%, #732735 54%, #5c2e1c 100%);
  border-color: rgba(253, 164, 175, 0.46);
}
.m-card.is-courage .m-card__decor {
  background:
    radial-gradient(circle at 84% 45%, rgba(255, 146, 112, 0.48), rgba(244, 114, 182, 0.26) 46%, transparent 74%);
}

.m-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.m-card__badge {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.22rem 0.62rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.22);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #ffffff;
}

.m-card__enter {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.24rem 0.68rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  border: 1px solid rgba(255, 255, 255, 0.26);
  font-size: 0.75rem;
  font-weight: 700;
  color: #ffffff;
}

.m-card__body {
  display: flex;
  flex-direction: column;
  gap: 0.24rem;
  max-width: 82%;
}

.m-card__title {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: #ffffff;
  text-shadow: 0 1px 10px rgba(0, 0, 0, 0.25);
}

.m-card__sub {
  font-size: 0.85rem;
  font-weight: 600;
  color: rgba(244, 249, 255, 0.95);
}

.m-card__desc {
  margin-top: 0.12rem;
  font-size: 0.78rem;
  line-height: 1.48;
  color: rgba(232, 242, 255, 0.84);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
