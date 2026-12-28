<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { geoContains, geoDistance, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import worldAtlas from 'world-atlas/countries-110m.json'
import {
  ArrowRight,
  Compass,
  Globe2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import {
  countryHistories,
  getCountryByIsoId,
  worldRegions,
  type CountryHistory,
  type WorldRegionId,
} from '@/data/worldHistory'

const props = defineProps<{
  selectedCountryIso?: string | null
  modalOpen?: boolean
}>()

const emit = defineEmits<{
  selectCountry: [country: CountryHistory]
  hoverCountry: [country: CountryHistory | null]
}>()

interface CountryFeatureProperties {
  name?: string
}

type CountryFeature = Feature<Geometry, CountryFeatureProperties>

const topology = worldAtlas as unknown as Topology<{
  countries: GeometryCollection<CountryFeatureProperties>
}>

const worldCountries = feature(
  topology,
  topology.objects.countries,
) as FeatureCollection<Geometry, CountryFeatureProperties>

const graticule = geoGraticule10()

const canvasStageRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const activeRegion = ref<WorldRegionId | 'all'>('all')
const isAutoRotating = ref(true)
const isDragging = ref(false)
const hoveredCountry = ref<CountryHistory | null>(null)
const hoveredOtherName = ref<string | null>(null)
const tooltipPos = ref<{ x: number; y: number } | null>(null)
const unmappedNotice = ref<string | null>(null)

const filteredCountries = computed(() =>
  activeRegion.value === 'all'
    ? countryHistories
    : countryHistories.filter((country) => country.regionId === activeRegion.value),
)

const filteredIsoSet = computed(() => new Set(filteredCountries.value.map((c) => c.isoId)))

// Globe spherical state: [lambda (lon), phi (lat), gamma]
let rotation: [number, number, number] = [-102, -26, 0]
let targetRotation: [number, number] | null = null
let velocity: [number, number] = [0, 0]
let zoomScale = 1
let targetZoom = 1

let stageWidth = 520
let stageHeight = 520
let animationFrameId: number | null = null
let lastTimestamp = 0
let lastDrawTimestamp = 0
let pulsePhase = 0
let noticeTimer: number | undefined
let resizeObserver: ResizeObserver | undefined
let intersectionObserver: IntersectionObserver | undefined
let isInViewport = true

// Pointer drag state
let activePointerId: number | null = null
let pointerDownPos: { x: number; y: number } | null = null
let lastDragPos: { x: number; y: number } | null = null
let dragDistance = 0
let pointerInside = false

function clampLat(lat: number) {
  return Math.max(-68, Math.min(68, lat))
}

function normalizeLonDelta(targetLon: number, currentLon: number) {
  let delta = ((targetLon - currentLon + 540) % 360) - 180
  if (delta < -180) delta += 360
  return delta
}

function flyToCoordinates(coords: [number, number], zoom = 1) {
  targetRotation = [-coords[0], clampLat(-coords[1])]
  targetZoom = zoom
  velocity = [0, 0]
}

function selectRegion(regionId: WorldRegionId | 'all') {
  activeRegion.value = regionId
  if (regionId === 'all') {
    targetZoom = 1
    return
  }
  const region = worldRegions.find((item) => item.id === regionId)
  if (region) {
    flyToCoordinates(region.center, 1.08)
  }
}

function resetView() {
  activeRegion.value = 'all'
  isAutoRotating.value = true
  flyToCoordinates([102, 26], 1)
}

function adjustZoom(delta: number) {
  targetZoom = Math.max(0.85, Math.min(1.65, targetZoom + delta))
}

function handleCardClick(country: CountryHistory) {
  flyToCoordinates(country.coordinates, Math.max(targetZoom, 1.1))
  emit('selectCountry', country)
}

function handleCardHover(country: CountryHistory | null) {
  hoveredCountry.value = country
  emit('hoverCountry', country)
  if (country && !isDragging.value) {
    flyToCoordinates(country.coordinates, targetZoom)
  }
}

function buildProjection() {
  const baseRadius = Math.min(stageWidth, stageHeight) * 0.43
  return geoOrthographic()
    .scale(baseRadius * zoomScale)
    .translate([stageWidth / 2, stageHeight / 2])
    .clipAngle(90)
    .rotate(rotation)
}

function hitTestCanvas(clientX: number, clientY: number): {
  featured: CountryHistory | null
  otherName: string | null
  localX: number
  localY: number
} {
  const canvas = canvasRef.value
  if (!canvas) return { featured: null, otherName: null, localX: 0, localY: 0 }

  const rect = canvas.getBoundingClientRect()
  const localX = clientX - rect.left
  const localY = clientY - rect.top

  const projection = buildProjection()
  const radius = projection.scale()
  const cx = stageWidth / 2
  const cy = stageHeight / 2
  const distFromCenter = Math.hypot(localX - cx, localY - cy)

  if (distFromCenter > radius) {
    return { featured: null, otherName: null, localX, localY }
  }

  // First check proximity to visible featured country markers (helps smaller countries like Japan/Greece/South Korea)
  const viewCenter: [number, number] = [-rotation[0], -rotation[1]]
  let closestPin: { country: CountryHistory; dist: number } | null = null
  for (const country of countryHistories) {
    if (geoDistance(country.coordinates, viewCenter) > Math.PI / 2 - 0.08) continue
    const projected = projection(country.coordinates)
    if (!projected) continue
    const d = Math.hypot(projected[0] - localX, projected[1] - localY)
    if (d <= 16 && (!closestPin || d < closestPin.dist)) {
      closestPin = { country, dist: d }
    }
  }
  if (closestPin) {
    return { featured: closestPin.country, otherName: null, localX, localY }
  }

  const lonLat = projection.invert?.([localX, localY])
  if (!lonLat) return { featured: null, otherName: null, localX, localY }

  for (const feat of worldCountries.features as CountryFeature[]) {
    if (geoContains(feat, lonLat)) {
      const matched = getCountryByIsoId(feat.id)
      if (matched) {
        return { featured: matched, otherName: null, localX, localY }
      }
      return {
        featured: null,
        otherName: feat.properties?.name ?? null,
        localX,
        localY,
      }
    }
  }

  return { featured: null, otherName: null, localX, localY }
}

function handlePointerDown(event: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas) return
  activePointerId = event.pointerId
  canvas.setPointerCapture(event.pointerId)
  isDragging.value = true
  pointerDownPos = { x: event.clientX, y: event.clientY }
  lastDragPos = { x: event.clientX, y: event.clientY }
  dragDistance = 0
  targetRotation = null
  velocity = [0, 0]
}

function handlePointerMove(event: PointerEvent) {
  pointerInside = true

  if (isDragging.value && activePointerId === event.pointerId && lastDragPos) {
    const dx = event.clientX - lastDragPos.x
    const dy = event.clientY - lastDragPos.y
    lastDragPos = { x: event.clientX, y: event.clientY }
    dragDistance += Math.hypot(dx, dy)

    const sensitivity = 0.28 / Math.sqrt(zoomScale)
    rotation = [
      (rotation[0] + dx * sensitivity) % 360,
      clampLat(rotation[1] - dy * sensitivity),
      0,
    ]
    velocity = [dx * sensitivity * 0.45, -dy * sensitivity * 0.45]
    tooltipPos.value = null
    return
  }

  if (event.pointerType === 'touch') return

  const hit = hitTestCanvas(event.clientX, event.clientY)
  if (hit.featured !== hoveredCountry.value) {
    hoveredCountry.value = hit.featured
    emit('hoverCountry', hit.featured)
  }
  hoveredOtherName.value = hit.otherName
  tooltipPos.value = hit.featured || hit.otherName ? { x: hit.localX, y: hit.localY } : null
}

function handlePointerUp(event: PointerEvent) {
  if (activePointerId !== event.pointerId) return
  const canvas = canvasRef.value
  if (canvas?.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId)
  }

  const wasClick = dragDistance < 6 && pointerDownPos !== null
  isDragging.value = false
  activePointerId = null
  pointerDownPos = null
  lastDragPos = null

  if (wasClick) {
    velocity = [0, 0]
    const hit = hitTestCanvas(event.clientX, event.clientY)
    if (hit.featured) {
      unmappedNotice.value = null
      flyToCoordinates(hit.featured.coordinates, Math.max(targetZoom, 1.08))
      emit('selectCountry', hit.featured)
    } else if (hit.otherName) {
      unmappedNotice.value = `${hit.otherName} 暂未收录详尽编年史，点击发光国家节点即可展开历史进程`
      if (noticeTimer !== undefined) window.clearTimeout(noticeTimer)
      noticeTimer = window.setTimeout(() => {
        unmappedNotice.value = null
      }, 3200)
    }
  }
}

function handlePointerLeave() {
  pointerInside = false
  if (!isDragging.value) {
    hoveredCountry.value = null
    hoveredOtherName.value = null
    tooltipPos.value = null
    emit('hoverCountry', null)
  }
}

function drawGlobe() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const targetW = Math.round(stageWidth * dpr)
  const targetH = Math.round(stageHeight * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, stageWidth, stageHeight)

  const projection = buildProjection()
  const path = geoPath(projection, ctx)
  const cx = stageWidth / 2
  const cy = stageHeight / 2
  const radius = projection.scale()

  // 1. Outer atmospheric halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.9, cx, cy, radius * 1.24)
  halo.addColorStop(0, 'rgba(138, 180, 255, 0.24)')
  halo.addColorStop(0.45, 'rgba(79, 209, 197, 0.08)')
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(cx, cy, radius * 1.24, 0, Math.PI * 2)
  ctx.fill()

  // 2. Ocean sphere with 3D lighting gradient
  const ocean = ctx.createRadialGradient(
    cx - radius * 0.32,
    cy - radius * 0.34,
    radius * 0.08,
    cx,
    cy,
    radius,
  )
  ocean.addColorStop(0, '#162742')
  ocean.addColorStop(0.55, '#0c1629')
  ocean.addColorStop(1, '#060a14')
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fillStyle = ocean
  ctx.fill()

  // Clip interior layers to sphere
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.clip()

  // 3. Latitude / longitude graticule
  ctx.beginPath()
  path(graticule)
  ctx.strokeStyle = 'rgba(160, 196, 255, 0.085)'
  ctx.lineWidth = 0.7
  ctx.stroke()

  // 4. Country polygons
  const activeHoverIso = hoveredCountry.value?.isoId ?? null
  const activeSelectedIso = props.selectedCountryIso ?? null
  const filterActive = activeRegion.value !== 'all'

  for (const feat of worldCountries.features as CountryFeature[]) {
    const featured = getCountryByIsoId(feat.id)
    ctx.beginPath()
    path(feat)

    if (featured) {
      const isHovered = activeHoverIso === featured.isoId
      const isSelected = activeSelectedIso === featured.isoId
      const inRegion = !filterActive || filteredIsoSet.value.has(featured.isoId)

      if (isHovered || isSelected) {
        ctx.fillStyle = `rgba(${featured.accentRgb}, 0.56)`
        ctx.strokeStyle = `rgba(${featured.accentRgb}, 0.98)`
        ctx.lineWidth = 1.45
      } else if (inRegion) {
        ctx.fillStyle = `rgba(${featured.accentRgb}, 0.24)`
        ctx.strokeStyle = `rgba(${featured.accentRgb}, 0.58)`
        ctx.lineWidth = 0.95
      } else {
        ctx.fillStyle = 'rgba(42, 54, 74, 0.72)'
        ctx.strokeStyle = 'rgba(148, 174, 214, 0.22)'
        ctx.lineWidth = 0.65
      }
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.76)'
      ctx.strokeStyle = 'rgba(148, 174, 214, 0.18)'
      ctx.lineWidth = 0.55
      ctx.fill()
      ctx.stroke()
    }
  }

  // 5. Glowing beacons & labels for featured countries on visible hemisphere
  const viewCenter: [number, number] = [-rotation[0], -rotation[1]]
  const pulse = (Math.sin(pulsePhase) + 1) * 0.5

  for (const country of countryHistories) {
    const angularDist = geoDistance(country.coordinates, viewCenter)
    if (angularDist > Math.PI / 2 - 0.12) continue

    const projected = projection(country.coordinates)
    if (!projected) continue

    const [px, py] = projected
    const edgeFade = Math.min(1, Math.max(0, (Math.PI / 2 - 0.12 - angularDist) / 0.35))
    const inRegion = !filterActive || filteredIsoSet.value.has(country.isoId)
    const isHovered = activeHoverIso === country.isoId
    const isSelected = activeSelectedIso === country.isoId
    const alpha = edgeFade * (inRegion || isHovered || isSelected ? 1 : 0.35)

    // Outer pulse ring
    const ringRadius = (isHovered || isSelected ? 9 : 6) + pulse * 4.5
    ctx.beginPath()
    ctx.arc(px, py, ringRadius, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(${country.accentRgb}, ${(0.48 - pulse * 0.28) * alpha})`
    ctx.lineWidth = isHovered || isSelected ? 1.6 : 1.1
    ctx.stroke()

    // Core dot
    ctx.beginPath()
    ctx.arc(px, py, isHovered || isSelected ? 4.2 : 3.1, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${country.accentRgb}, ${alpha})`
    ctx.fill()

    ctx.beginPath()
    ctx.arc(px, py, 1.4, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * alpha})`
    ctx.fill()

    // Country label when reasonably centered or hovered
    if ((angularDist < 1.05 && inRegion) || isHovered || isSelected) {
      ctx.font =
        isHovered || isSelected
          ? '600 12px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'
          : '500 10.5px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillStyle = `rgba(6, 10, 18, ${0.72 * alpha})`
      ctx.fillText(country.name, px + 1, py - 8)
      ctx.fillStyle =
        isHovered || isSelected
          ? `rgba(255, 255, 255, ${alpha})`
          : `rgba(236, 242, 252, ${0.86 * alpha})`
      ctx.fillText(country.name, px, py - 9)
    }
  }

  // 6. Subtle rim shading for spherical depth
  const rimShadow = ctx.createRadialGradient(
    cx - radius * 0.22,
    cy - radius * 0.22,
    radius * 0.52,
    cx,
    cy,
    radius,
  )
  rimShadow.addColorStop(0, 'rgba(0, 0, 0, 0)')
  rimShadow.addColorStop(0.8, 'rgba(0, 0, 0, 0.14)')
  rimShadow.addColorStop(1, 'rgba(2, 6, 14, 0.56)')
  ctx.fillStyle = rimShadow
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()

  // 7. Crisp atmospheric limb border
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(155, 198, 255, 0.26)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  ctx.restore()
}

function shouldRunLoop() {
  return !document.hidden && isInViewport && !props.modalOpen
}

function startGlobeLoop() {
  if (animationFrameId !== null || !shouldRunLoop()) return
  lastTimestamp = 0
  lastDrawTimestamp = 0
  animationFrameId = window.requestAnimationFrame(tick)
}

function stopGlobeLoop() {
  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId)
    animationFrameId = null
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopGlobeLoop()
  } else {
    startGlobeLoop()
  }
}

function tick(timestamp: number) {
  animationFrameId = null
  if (!shouldRunLoop()) return

  const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0.016
  lastTimestamp = timestamp
  pulsePhase += dt * 2.2

  let isMoving = isDragging.value

  // Smooth zoom interpolation
  if (Math.abs(targetZoom - zoomScale) > 0.0005) {
    zoomScale += (targetZoom - zoomScale) * Math.min(1, dt * 8)
    isMoving = true
  } else {
    zoomScale = targetZoom
  }

  if (!isDragging.value) {
    if (targetRotation) {
      isMoving = true
      const dLon = normalizeLonDelta(targetRotation[0], rotation[0])
      const dLat = targetRotation[1] - rotation[1]
      const factor = Math.min(1, dt * 5.2)
      rotation = [
        (rotation[0] + dLon * factor) % 360,
        clampLat(rotation[1] + dLat * factor),
        0,
      ]
      if (Math.abs(dLon) < 0.15 && Math.abs(dLat) < 0.15) {
        rotation = [targetRotation[0], targetRotation[1], 0]
        targetRotation = null
      }
    } else if (Math.abs(velocity[0]) > 0.02 || Math.abs(velocity[1]) > 0.02) {
      isMoving = true
      rotation = [
        (rotation[0] + velocity[0]) % 360,
        clampLat(rotation[1] + velocity[1]),
        0,
      ]
      velocity = [velocity[0] * 0.93, velocity[1] * 0.93]
    } else if (
      isAutoRotating.value &&
      !pointerInside &&
      !props.modalOpen &&
      !hoveredCountry.value
    ) {
      isMoving = true
      rotation = [(rotation[0] + dt * 5.5) % 360, rotation[1], 0]
    }
  }

  // Full 60fps while moving/interacting; throttle idle pulse redraws to ~20fps
  const minInterval = isMoving ? 0 : 50
  if (timestamp - lastDrawTimestamp >= minInterval) {
    lastDrawTimestamp = timestamp
    drawGlobe()
  }

  animationFrameId = window.requestAnimationFrame(tick)
}

function updateStageSize() {
  const el = canvasStageRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0) {
    stageWidth = rect.width
    stageHeight = rect.height
    drawGlobe()
  }
}

watch(
  () => props.selectedCountryIso,
  (iso) => {
    const country = getCountryByIsoId(iso)
    if (country) {
      flyToCoordinates(country.coordinates, Math.max(targetZoom, 1.08))
    }
  },
)

watch(
  () => props.modalOpen,
  (open) => {
    if (open) {
      stopGlobeLoop()
    } else {
      startGlobeLoop()
    }
  },
)

onMounted(() => {
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion) {
    isAutoRotating.value = false
  }

  updateStageSize()
  resizeObserver = new ResizeObserver(() => {
    updateStageSize()
  })
  if (canvasStageRef.value) {
    resizeObserver.observe(canvasStageRef.value)
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0]
          isInViewport = entry ? entry.isIntersecting : true
          if (isInViewport) {
            startGlobeLoop()
          } else {
            stopGlobeLoop()
          }
        },
        { threshold: 0.01 },
      )
      intersectionObserver.observe(canvasStageRef.value)
    }
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  drawGlobe()
  startGlobeLoop()
})

onBeforeUnmount(() => {
  stopGlobeLoop()
  resizeObserver?.disconnect()
  intersectionObserver?.disconnect()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (noticeTimer !== undefined) {
    window.clearTimeout(noticeTimer)
  }
})
</script>

<template>
  <section class="world-atlas" aria-label="交互式 3D 地球与世界各国历史">
    <div class="world-atlas__regions" role="tablist" aria-label="按地区旋转地球">
      <button
        type="button"
        class="region-pill"
        :aria-pressed="activeRegion === 'all'"
        @click="selectRegion('all')"
      >
        <Globe2 :size="14" :stroke-width="1.9" aria-hidden="true" />
        <span>全球文明 · {{ countryHistories.length }}</span>
      </button>
      <button
        v-for="region in worldRegions"
        :key="region.id"
        type="button"
        class="region-pill"
        :style="{ '--region-accent': region.accent }"
        :aria-pressed="activeRegion === region.id"
        @click="selectRegion(region.id)"
      >
        <span class="region-pill__dot" aria-hidden="true" />
        <span>{{ region.title }}</span>
      </button>
    </div>

    <div class="world-atlas__layout">
      <div class="globe-card">
        <div class="globe-card__header">
          <span class="globe-card__hint">
            <Compass :size="14" :stroke-width="1.9" aria-hidden="true" />
            拖拽转动地球 · 点击高亮国家查看历史进程
          </span>

          <div class="globe-controls">
            <button
              type="button"
              class="globe-ctrl"
              :title="isAutoRotating ? '暂停自转' : '开启自转'"
              :aria-label="isAutoRotating ? '暂停自转' : '开启自转'"
              @click="isAutoRotating = !isAutoRotating"
            >
              <Pause v-if="isAutoRotating" :size="15" :stroke-width="2" />
              <Play v-else :size="15" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="globe-ctrl"
              title="放大地球"
              aria-label="放大地球"
              @click="adjustZoom(0.18)"
            >
              <ZoomIn :size="15" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="globe-ctrl"
              title="缩小地球"
              aria-label="缩小地球"
              @click="adjustZoom(-0.18)"
            >
              <ZoomOut :size="15" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="globe-ctrl"
              title="重置视角"
              aria-label="重置视角"
              @click="resetView"
            >
              <RotateCcw :size="15" :stroke-width="2" />
            </button>
          </div>
        </div>

        <div
          ref="canvasStageRef"
          class="globe-stage"
          :class="{
            'is-dragging': isDragging,
            'is-clickable': hoveredCountry !== null,
          }"
        >
          <canvas
            ref="canvasRef"
            class="globe-canvas"
            @pointerdown="handlePointerDown"
            @pointermove="handlePointerMove"
            @pointerup="handlePointerUp"
            @pointercancel="handlePointerUp"
            @pointerleave="handlePointerLeave"
          />

          <div
            v-if="tooltipPos && (hoveredCountry || hoveredOtherName)"
            class="globe-tooltip"
            :style="{
              left: `${Math.min(Math.max(tooltipPos.x, 86), stageWidth - 86)}px`,
              top: `${Math.max(tooltipPos.y - 16, 48)}px`,
              '--tip-accent': hoveredCountry?.accent ?? '#94a3b8',
            }"
          >
            <template v-if="hoveredCountry">
              <div class="globe-tooltip__title">
                <strong>{{ hoveredCountry.name }}</strong>
                <span>{{ hoveredCountry.englishName }}</span>
              </div>
              <p class="globe-tooltip__span">{{ hoveredCountry.timeSpan }}</p>
              <p class="globe-tooltip__cta">点击展开历史进程 →</p>
            </template>
            <template v-else>
              <div class="globe-tooltip__title">
                <strong>{{ hoveredOtherName }}</strong>
              </div>
              <p class="globe-tooltip__span">暂未收录详尽编年史</p>
            </template>
          </div>

          <Transition name="notice-fade">
            <p v-if="unmappedNotice" class="globe-notice" role="status">
              {{ unmappedNotice }}
            </p>
          </Transition>
        </div>
      </div>

      <aside class="country-directory" aria-label="已收录国家历史索引">
        <div class="country-directory__head">
          <h3>国家文明索引</h3>
          <span>{{ filteredCountries.length }} 个国家</span>
        </div>

        <div class="country-directory__list">
          <button
            v-for="country in filteredCountries"
            :key="country.isoId"
            type="button"
            class="country-item"
            :class="{
              'is-hovered': hoveredCountry?.isoId === country.isoId,
              'is-selected': selectedCountryIso === country.isoId,
            }"
            :style="{
              '--country-accent': country.accent,
              '--country-accent-rgb': country.accentRgb,
            }"
            @pointerenter="handleCardHover(country)"
            @pointerleave="handleCardHover(null)"
            @click="handleCardClick(country)"
          >
            <div class="country-item__top">
              <span class="country-item__dot" aria-hidden="true" />
              <strong class="country-item__name">{{ country.name }}</strong>
              <span class="country-item__en">{{ country.englishName }}</span>
              <ArrowRight class="country-item__arrow" :size="14" :stroke-width="2" />
            </div>
            <p class="country-item__tagline">{{ country.tagline }}</p>
            <span class="country-item__span">{{ country.timeSpan }}</span>
          </button>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.world-atlas {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.world-atlas__regions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.region-pill {
  --region-accent: #8ab4ff;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 999px;
  background: rgba(14, 18, 26, 0.65);
  color: rgba(235, 240, 248, 0.78);
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease,
    color 0.25s ease,
    transform 0.25s ease;
}

.region-pill:hover {
  border-color: rgba(255, 255, 255, 0.28);
  color: #fff;
  transform: translateY(-1px);
}

.region-pill[aria-pressed='true'] {
  border-color: var(--region-accent);
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  box-shadow: 0 0 22px -6px var(--region-accent);
}

.region-pill__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--region-accent);
  box-shadow: 0 0 10px var(--region-accent);
}

.world-atlas__layout {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.85fr);
  gap: 22px;
  align-items: stretch;
}

.globe-card {
  position: relative;
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 26px;
  background:
    radial-gradient(circle at 50% 48%, rgba(28, 46, 78, 0.34), rgba(9, 12, 18, 0.82) 72%),
    rgba(10, 13, 19, 0.74);
  overflow: hidden;
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.globe-card__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 8px;
  position: relative;
  z-index: 2;
}

.globe-card__hint {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: rgba(226, 234, 248, 0.72);
  font-size: 0.8rem;
  letter-spacing: 0.02em;
}

.globe-controls {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.globe-ctrl {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 10px;
  background: rgba(16, 22, 32, 0.76);
  color: rgba(240, 245, 252, 0.86);
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.globe-ctrl:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}

.globe-stage {
  position: relative;
  width: 100%;
  height: clamp(390px, 58vh, 560px);
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.globe-stage.is-dragging {
  cursor: grabbing;
}

.globe-stage.is-clickable:not(.is-dragging) {
  cursor: pointer;
}

.globe-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.globe-tooltip {
  position: absolute;
  z-index: 4;
  min-width: 164px;
  padding: 10px 13px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-left: 3px solid var(--tip-accent);
  border-radius: 12px;
  background: rgba(8, 12, 20, 0.9);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  transform: translate(-50%, -100%);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}

.globe-tooltip__title {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.globe-tooltip__title strong {
  color: #fff;
  font-size: 0.94rem;
  font-weight: 600;
}

.globe-tooltip__title span {
  color: rgba(226, 234, 248, 0.56);
  font-size: 0.74rem;
}

.globe-tooltip__span {
  margin: 4px 0 0;
  color: rgba(226, 234, 248, 0.72);
  font-size: 0.74rem;
}

.globe-tooltip__cta {
  margin: 6px 0 0;
  color: var(--tip-accent);
  font-size: 0.74rem;
  font-weight: 500;
}

.globe-notice {
  position: absolute;
  z-index: 4;
  right: 18px;
  bottom: 16px;
  left: 18px;
  margin: 0 auto;
  max-width: 440px;
  padding: 10px 14px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 12px;
  background: rgba(10, 14, 22, 0.88);
  color: rgba(235, 240, 248, 0.88);
  font-size: 0.8rem;
  text-align: center;
  pointer-events: none;
}

.notice-fade-enter-active,
.notice-fade-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.notice-fade-enter-from,
.notice-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

.country-directory {
  display: flex;
  flex-direction: column;
  max-height: 628px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 26px;
  background: rgba(11, 14, 21, 0.72);
  overflow: hidden;
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.country-directory__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.country-directory__head h3 {
  margin: 0;
  color: #f3f5f8;
  font-size: 0.96rem;
  font-weight: 600;
}

.country-directory__head span {
  color: rgba(235, 240, 248, 0.52);
  font-size: 0.78rem;
}

.country-directory__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 18px;
  overflow-y: auto;
  scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
  scrollbar-width: thin;
}

.country-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  padding: 13px 15px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.03);
  color: #f3f5f8;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.25s ease,
    background-color 0.25s ease,
    transform 0.25s ease;
}

.country-item:hover,
.country-item.is-hovered,
.country-item.is-selected {
  border-color: rgba(var(--country-accent-rgb), 0.62);
  background: rgba(var(--country-accent-rgb), 0.11);
  transform: translateX(3px);
}

.country-item__top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.country-item__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--country-accent);
  box-shadow: 0 0 10px var(--country-accent);
  flex-shrink: 0;
}

.country-item__name {
  font-size: 0.96rem;
  font-weight: 600;
}

.country-item__en {
  color: rgba(235, 240, 248, 0.48);
  font-size: 0.76rem;
}

.country-item__arrow {
  margin-left: auto;
  color: rgba(235, 240, 248, 0.42);
  transition: transform 0.2s ease, color 0.2s ease;
}

.country-item:hover .country-item__arrow,
.country-item.is-hovered .country-item__arrow {
  color: var(--country-accent);
  transform: translateX(3px);
}

.country-item__tagline {
  margin: 0;
  color: rgba(235, 240, 248, 0.74);
  font-size: 0.8rem;
  line-height: 1.48;
}

.country-item__span {
  color: rgba(var(--country-accent-rgb), 0.88);
  font-size: 0.74rem;
}

@media (max-width: 960px) {
  .world-atlas__layout {
    grid-template-columns: 1fr;
  }

  .globe-stage {
    height: clamp(320px, 52vw, 440px);
  }

  .country-directory {
    max-height: none;
  }

  .country-directory__list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    overflow-y: visible;
  }
}
</style>
