<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Globe2,
  Search,
} from 'lucide-vue-next'
import {
  defaultSearchProviderId,
  navCategories,
  searchProviders,
  type SearchProvider,
} from '@/config/navigation'

const emit = defineEmits<{
  back: []
}>()

const GALLERY_TITLE = 'Advanced Hover Expand Gallery'

const now = ref(new Date())
const activeIndex = ref(0)
const activeProviderId = ref<SearchProvider['id']>(defaultSearchProviderId)
const query = ref('')
let clockTimer: number | undefined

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

function submitSearch() {
  const keyword = query.value.trim()
  if (!keyword) return
  const target = `${activeProvider.value.searchUrl}${encodeURIComponent(keyword)}`
  window.open(target, '_blank', 'noopener,noreferrer')
}

function activateCategory(index: number) {
  activeIndex.value = index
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
})

onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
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
          :style="{ backgroundImage: `url(${activeCategory.background})` }"
        />
      </Transition>
      <div class="nav-backdrop__veil" />
    </div>

    <div class="nav-shell">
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

        <form class="nav-search" role="search" @submit.prevent="submitSearch">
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
            />
            <button class="nav-search__submit" type="submit" aria-label="开始搜索" title="搜索">
              <ArrowUpRight :size="20" :stroke-width="2.1" aria-hidden="true" />
            </button>
          </div>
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
            <img
              class="category-card__image"
              :src="category.background"
              alt=""
              draggable="false"
              decoding="async"
            />
            <div class="category-card__scrim" aria-hidden="true" />

            <button
              type="button"
              class="category-card__trigger"
              :aria-expanded="activeIndex === index"
              :aria-controls="`category-links-${category.id}`"
              :aria-label="`${category.title}：${category.links.length} 个入口`"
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
                  <span class="category-card__panel-title">{{ category.title }}</span>
                  <span class="category-card__panel-hint">
                    {{ category.links.length }} 个入口
                  </span>
                </div>

                <ul class="category-card__links">
                  <li v-for="link in category.links" :key="link.url">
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
        <button type="button" class="nav-back" @click="emit('back')">
          <ArrowLeft :size="16" :stroke-width="1.8" aria-hidden="true" />
          返回影像相册
        </button>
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
  gap: clamp(20px, 3.2vh, 34px);
  width: 100%;
  max-width: 1440px;
  min-height: 100%;
  margin: 0 auto;
  padding: clamp(24px, 4.2vh, 44px) clamp(24px, 4.4vw, 64px) clamp(18px, 3vh, 28px);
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

.nav-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
}

.nav-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 2px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.78rem;
  line-height: 1.4;
  cursor: pointer;
  transition:
    color 0.3s ease,
    gap 0.3s ease;
}

.nav-back:hover {
  gap: 11px;
  color: var(--accent);
}

.nav-back:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 4px;
  border-radius: 6px;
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
    gap: 18px;
    padding-top: 22px;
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
    gap: 24px;
    padding: 24px 24px 22px;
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
    gap: 20px;
    padding: 20px 18px 18px;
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
