<script setup lang="ts">
import { computed, ref } from 'vue'
import GalleryPanel from '@/components/GalleryPanel.vue'
import { galleryItems } from '@/data/gallery'

const selectedIndex = ref(0)
const hoveredIndex = ref<number | null>(null)
const focusedIndex = ref<number | null>(null)
const announcement = ref('')

const displayedIndex = computed(
  () => focusedIndex.value ?? hoveredIndex.value ?? selectedIndex.value,
)

const displayedItem = computed(() => galleryItems[displayedIndex.value] ?? galleryItems[0]!)

function selectPanel(index: number) {
  selectedIndex.value = index

  const item = galleryItems[index]
  if (item) announcement.value = `${item.title} selected.`
}

function previewPanel(index: number | null) {
  hoveredIndex.value = index
}

function previewFocusedPanel(index: number | null) {
  focusedIndex.value = index
}
</script>

<template>
  <div class="gallery-app">
    <h1 class="sr-only">Five moods — an interactive photo gallery</h1>
    <p id="gallery-hint" class="sr-only">
      Use the arrow keys to explore the panels and press Enter or Space to select one.
    </p>

    <div class="gallery-backdrop" aria-hidden="true">
      <Transition name="backdrop">
        <div
          :key="displayedIndex"
          class="gallery-backdrop__image"
          :style="{ backgroundImage: `url(${displayedItem.image})` }"
        />
      </Transition>
      <div class="gallery-backdrop__veil" />
    </div>

    <main
      class="gallery"
      aria-label="Five moods gallery"
      aria-describedby="gallery-hint"
    >
      <GalleryPanel
        v-for="(item, index) in galleryItems"
        :key="item.id"
        :index="index"
        :number="String(index + 1).padStart(2, '0')"
        :eyebrow="item.eyebrow"
        :title="item.title"
        :description="item.description"
        :image="item.image"
        :is-open="displayedIndex === index"
        :is-selected="selectedIndex === index"
        @select="selectPanel"
        @preview="previewPanel"
        @focus-preview="previewFocusedPanel"
      />
    </main>

    <p class="sr-only" aria-live="polite">{{ announcement }}</p>
  </div>
</template>

<style scoped>
.gallery-app {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  background: #080a09;
}

.gallery-backdrop {
  position: absolute;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  background: #080a09;
}

.gallery-backdrop__image {
  position: absolute;
  inset: 0;
  background-position: center;
  background-size: cover;
  filter: blur(25px);
  transform: scale(1.15);
  will-change: opacity;
}

.gallery-backdrop__veil {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  pointer-events: none;
}

.backdrop-enter-active {
  transition: opacity 0.9s ease;
}

.backdrop-enter-from {
  opacity: 0;
}

.backdrop-leave-active {
  transition: opacity 0.9s ease;
}

.backdrop-leave-to {
  opacity: 1;
}

.gallery {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

@media (max-width: 820px) and (orientation: portrait) {
  .gallery {
    flex-direction: column;
  }
}

@media (prefers-reduced-motion: reduce) {
  .backdrop-enter-active {
    transition-duration: 0.01ms;
  }
}
</style>
