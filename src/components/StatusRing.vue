<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  value: number
  label: string
  color: string
}>()

const radius = 46
const circumference = 2 * Math.PI * radius

const percent = computed(() => {
  if (!Number.isFinite(props.value)) return 0
  return Math.min(100, Math.max(0, props.value))
})
const roundedPercent = computed(() => Math.round(percent.value))
const dashOffset = computed(() => circumference * (1 - percent.value / 100))
</script>

<template>
  <div
    class="status-ring"
    :style="{ '--ring-color': color }"
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="roundedPercent"
    :aria-valuetext="`${roundedPercent}%`"
  >
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle class="status-ring__track" cx="60" cy="60" :r="radius" />
      <circle
        class="status-ring__value"
        cx="60"
        cy="60"
        :r="radius"
        :stroke="color"
        :stroke-dasharray="circumference"
        :stroke-dashoffset="dashOffset"
      />
    </svg>
    <div class="status-ring__readout" aria-hidden="true">
      <span class="status-ring__reading">
        <span class="status-ring__number">{{ roundedPercent }}</span>
        <span class="status-ring__unit">%</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.status-ring {
  position: relative;
  display: grid;
  width: min(100%, 10.25rem);
  aspect-ratio: 1;
  margin: 0 auto;
  place-items: center;
}

.status-ring svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  transform: rotate(-90deg);
}

.status-ring__track,
.status-ring__value {
  fill: none;
  stroke-width: 7.5;
}

.status-ring__track {
  stroke: rgba(255, 255, 255, 0.075);
}

.status-ring__value {
  stroke-linecap: round;
  transition:
    stroke-dashoffset 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    stroke 0.35s ease;
}

.status-ring__readout {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-variant-numeric: tabular-nums;
}

.status-ring__reading {
  display: flex;
  align-items: baseline;
}

.status-ring__number {
  font-size: clamp(2rem, 3.2vw, 2.65rem);
  font-weight: 650;
  line-height: 0.9;
  letter-spacing: -0.07em;
}

.status-ring__unit {
  margin-left: 2px;
  color: var(--ring-color);
  font-size: 0.82rem;
  font-weight: 650;
  line-height: 1;
  transition: color 0.35s ease;
}

@media (prefers-reduced-motion: reduce) {
  .status-ring__value {
    transition: none;
  }
}
</style>
