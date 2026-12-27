<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { BookOpen, ChevronDown, ExternalLink } from 'lucide-vue-next'

interface HistoryResource {
  id: string
  domain: string
  name: string
  url: string
  accent: string
  accentRgb: string
  description: string
  highlights: readonly string[]
}

const resources: readonly HistoryResource[] = [
  {
    id: 'allhistory',
    domain: 'allhistory.com',
    name: '全历史',
    url: 'https://www.allhistory.com/',
    accent: '#f5b963',
    accentRgb: '245, 185, 99',
    description: '以时空轴、人物关系图谱、全地图与全画作串联中外历史脉络，适合系统浏览与深度检索。',
    highlights: ['中外时间轴', '关系图谱', '历史全地图'],
  },
  {
    id: 'chronas',
    domain: 'chronas.org',
    name: 'Chronas',
    url: 'https://chronas.org/',
    accent: '#8ab4ff',
    accentRgb: '138, 180, 255',
    description: '覆盖数千年的交互式世界历史地图，可按年份滑动观察全球政权疆域演变并联动维基百科条目。',
    highlights: ['逐年疆域演变', '全球历史地图', '维基联动'],
  },
  {
    id: 'ageeye',
    domain: 'ageeye.cn',
    name: '观沧海',
    url: 'https://www.ageeye.cn/',
    accent: '#4fd1c5',
    accentRgb: '79, 209, 197',
    description: '专注中国历代疆域、古代战役与地理变迁的高清历史地图社区，查阅中国史地理细节非常直观。',
    highlights: ['中国历代疆域', '高清历史地图', '古地名考据'],
  },
]

const rootRef = ref<HTMLElement | null>(null)
const openId = ref<string | null>(null)

function toggleDropdown(id: string) {
  openId.value = openId.value === id ? null : id
}

function closeDropdown() {
  openId.value = null
}

function handleDocumentClick(event: MouseEvent) {
  if (!openId.value) return
  const target = event.target
  if (rootRef.value && target instanceof Node && !rootRef.value.contains(target)) {
    closeDropdown()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && openId.value) {
    closeDropdown()
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <aside
    ref="rootRef"
    class="history-resources"
    aria-label="延伸历史资料推荐"
  >
    <div class="history-resources__prompt">
      <BookOpen :size="15" :stroke-width="1.9" aria-hidden="true" />
      <span>如果想了解更详细的历史，欢迎访问以下专业历史站点：</span>
    </div>

    <div class="history-resources__dropdowns">
      <div
        v-for="item in resources"
        :key="item.id"
        class="resource-dropdown"
        :class="{ 'is-open': openId === item.id }"
        :style="{
          '--res-accent': item.accent,
          '--res-accent-rgb': item.accentRgb,
        }"
      >
        <button
          type="button"
          class="resource-trigger"
          :aria-expanded="openId === item.id"
          :aria-controls="`resource-menu-${item.id}`"
          @click="toggleDropdown(item.id)"
        >
          <span class="resource-trigger__dot" aria-hidden="true" />
          <span class="resource-trigger__label">
            <strong>{{ item.name }}</strong>
            <span class="resource-trigger__domain">{{ item.domain }}</span>
          </span>
          <ChevronDown class="resource-trigger__chevron" :size="15" :stroke-width="2" aria-hidden="true" />
        </button>

        <Transition name="dropdown-pop">
          <div
            v-if="openId === item.id"
            :id="`resource-menu-${item.id}`"
            class="resource-menu"
            role="region"
            :aria-label="`${item.name} 站点详情`"
          >
            <p class="resource-menu__desc">{{ item.description }}</p>

            <ul class="resource-menu__tags" aria-label="站点特色">
              <li v-for="tag in item.highlights" :key="tag">{{ tag }}</li>
            </ul>

            <a
              class="resource-menu__link"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              @click="closeDropdown"
            >
              <span>立即前往 {{ item.domain }}</span>
              <ExternalLink :size="14" :stroke-width="2" aria-hidden="true" />
            </a>
          </div>
        </Transition>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.history-resources {
  position: relative;
  z-index: 25;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
  margin-bottom: clamp(22px, 3.6vh, 34px);
  padding: 13px 18px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 18px;
  background: rgba(13, 17, 25, 0.68);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.history-resources__prompt {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: rgba(235, 240, 248, 0.8);
  font-size: 0.84rem;
  line-height: 1.5;
}

.history-resources__prompt svg {
  color: var(--era-accent, #8ab4ff);
  flex-shrink: 0;
}

.history-resources__dropdowns {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.resource-dropdown {
  position: relative;
}

.resource-trigger {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 8px 13px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 12px;
  background: rgba(20, 26, 38, 0.78);
  color: #f3f5f8;
  font-size: 0.82rem;
  cursor: pointer;
  transition:
    border-color 0.22s ease,
    background-color 0.22s ease,
    box-shadow 0.22s ease;
}

.resource-trigger:hover,
.resource-dropdown.is-open .resource-trigger {
  border-color: rgba(var(--res-accent-rgb), 0.7);
  background: rgba(var(--res-accent-rgb), 0.14);
  box-shadow: 0 0 20px -8px var(--res-accent);
}

.resource-trigger__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--res-accent);
  box-shadow: 0 0 8px var(--res-accent);
  flex-shrink: 0;
}

.resource-trigger__label {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}

.resource-trigger__label strong {
  font-weight: 600;
}

.resource-trigger__domain {
  color: rgba(235, 240, 248, 0.54);
  font-size: 0.75rem;
}

.resource-trigger__chevron {
  color: rgba(235, 240, 248, 0.58);
  transition: transform 0.22s ease, color 0.22s ease;
}

.resource-dropdown.is-open .resource-trigger__chevron {
  color: var(--res-accent);
  transform: rotate(180deg);
}

.resource-menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 40;
  width: min(300px, calc(100vw - 44px));
  padding: 15px 16px;
  border: 1px solid rgba(var(--res-accent-rgb), 0.36);
  border-radius: 16px;
  background: rgba(10, 14, 22, 0.96);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.65);
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
}

.resource-menu__desc {
  margin: 0 0 11px;
  color: rgba(235, 240, 248, 0.8);
  font-size: 0.8rem;
  line-height: 1.6;
}

.resource-menu__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 13px;
  padding: 0;
  list-style: none;
}

.resource-menu__tags li {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(var(--res-accent-rgb), 0.14);
  color: var(--res-accent);
  font-size: 0.72rem;
}

.resource-menu__link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 9px 13px;
  border: 1px solid rgba(var(--res-accent-rgb), 0.5);
  border-radius: 11px;
  background: rgba(var(--res-accent-rgb), 0.16);
  color: #fff;
  font-size: 0.82rem;
  font-weight: 600;
  text-decoration: none;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    transform 0.2s ease;
}

.resource-menu__link:hover {
  border-color: var(--res-accent);
  background: rgba(var(--res-accent-rgb), 0.28);
  transform: translateY(-1px);
}

.dropdown-pop-enter-active,
.dropdown-pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.dropdown-pop-enter-from,
.dropdown-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 760px) {
  .history-resources {
    padding: 12px 14px;
  }

  .resource-menu {
    right: auto;
    left: 0;
  }
}
</style>
