import { mkdir } from 'node:fs/promises'
import { chromium } from './.tmp-browser-tools/node_modules/playwright-core/index.mjs'

const baseUrl = 'http://127.0.0.1:5173/'
const previewDir = '.tmp-guide-smooth-preview'
await mkdir(previewDir, { recursive: true })

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
})

function check(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`)
  console.log(`✓ ${message}`)
}

function watch(page, errors, failures) {
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`)
  })
  page.on('requestfailed', (request) => {
    failures.push(`${request.method()} ${request.url()} — ${request.failure()?.errorText}`)
  })
}

async function installSampler(page) {
  await page.evaluate(() => {
    window.__smoothSamples = []
    let running = true
    let previous = performance.now()
    const record = (time) => {
      const portal = document.querySelector('.guide-portal')
      const portalImage = portal?.querySelector('.guide-portal__image')
      const portalVeil = portal?.querySelector('.guide-portal__veil')
      const portalStyle = portal ? getComputedStyle(portal) : null
      window.__smoothSamples.push({
        t: time,
        dt: time - previous,
        portal: Boolean(portal),
        clip: portalStyle?.clipPath ?? null,
        opacity: portalStyle ? Number(portalStyle.opacity) : null,
        veilOpacity: portalVeil ? Number(getComputedStyle(portalVeil).opacity) : null,
        transform: portalImage ? getComputedStyle(portalImage).transform : null,
        view: document.querySelector('.nav-page') ? 'guide' : 'gallery',
        hash: location.hash,
        launching: Boolean(document.querySelector('.gallery-app.is-launching')),
      })
      previous = time
      if (running) window.requestAnimationFrame(record)
    }
    window.requestAnimationFrame(record)
    window.__stopSampler = () => {
      running = false
    }
  })
}

function insetSummary(clipPath) {
  if (!clipPath) return null
  return clipPath
    .replace(/^inset\(/, '')
    .replace(/\)$/, '')
    .split(' ')
    .map((value) => Number.parseFloat(value) || 0)
}

/* --------------------------- Smooth desktop transition ------------------------ */
const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const desktop = await desktopContext.newPage()
const desktopErrors = []
const desktopFailures = []
watch(desktop, desktopErrors, desktopFailures)

await desktop.goto(baseUrl, { waitUntil: 'networkidle' })
await desktop.waitForSelector('.gallery-panel')
const guidePanel = desktop.locator('.gallery-panel').nth(2)
await guidePanel.hover()
await desktop.waitForTimeout(900)
await installSampler(desktop)

await guidePanel.click()
await desktop.waitForTimeout(150)
const early = await desktop.evaluate(() => {
  const portal = document.querySelector('.guide-portal')
  const portalImage = portal?.querySelector('.guide-portal__image')
  const portalRect = portal?.getBoundingClientRect()
  const gallery = document.querySelector('.gallery-app .gallery')
  const animations = portal?.getAnimations({ subtree: true }) ?? []
  const properties = [
    ...new Set(
      animations.flatMap((animation) =>
        animation.effect?.getKeyframes().flatMap((keyframe) => Object.keys(keyframe)) ?? [],
      ),
    ),
  ]
  return {
    portal: Boolean(portal),
    rect: portalRect
      ? { x: portalRect.x, y: portalRect.y, width: portalRect.width, height: portalRect.height }
      : null,
    clip: portal ? getComputedStyle(portal).clipPath : null,
    opacity: portal ? Number(getComputedStyle(portal).opacity) : null,
    transform: portalImage ? getComputedStyle(portalImage).transform : null,
    galleryOpacity: gallery ? Number(getComputedStyle(gallery).opacity) : null,
    galleryTransform: gallery ? getComputedStyle(gallery).transform : null,
    galleryFilter: gallery ? getComputedStyle(gallery).filter : null,
    galleryWillChange: gallery ? getComputedStyle(gallery).willChange : null,
    portalWillChange: portal ? getComputedStyle(portal).willChange : null,
    launching: Boolean(document.querySelector('.gallery-app.is-launching')),
    view: document.querySelector('.nav-page') ? 'guide' : 'gallery',
    hash: location.hash,
    animationProperties: properties,
    animationDurations: animations.map((animation) => animation.effect?.getTiming().duration),
  }
})
console.log('Early optimized transition:', early)

await desktop.waitForSelector('.nav-page', { timeout: 4000 })
const atReveal = await desktop.evaluate(() => {
  const portal = document.querySelector('.guide-portal')
  const veil = portal?.querySelector('.guide-portal__veil')
  return {
    portal: Boolean(portal),
    clip: portal ? getComputedStyle(portal).clipPath : null,
    opacity: portal ? Number(getComputedStyle(portal).opacity) : null,
    veilOpacity: veil ? Number(getComputedStyle(veil).opacity) : null,
    navShellAnimation: getComputedStyle(document.querySelector('.nav-shell')).animationName,
  }
})
console.log('At navigation reveal:', atReveal)
await desktop.waitForFunction(
  () => {
    const portal = document.querySelector('.guide-portal')
    const veil = portal?.querySelector('.guide-portal__veil')
    return portal && veil && Number(getComputedStyle(veil).opacity) < 0.95
  },
  undefined,
  { timeout: 2500 },
)
const midFade = await desktop.evaluate(() => {
  const veil = document.querySelector('.guide-portal__veil')
  return veil ? Number(getComputedStyle(veil).opacity) : null
})
await desktop.waitForSelector('.guide-portal', { state: 'detached', timeout: 4000 })
await desktop.waitForTimeout(150)
const final = await desktop.evaluate(() => ({
  view: document.querySelector('.nav-page') ? 'guide' : 'gallery',
  hash: location.hash,
  portalCount: document.querySelectorAll('.guide-portal').length,
  galleryCount: document.querySelectorAll('.gallery-app').length,
  activeCategory: document.querySelector('.category-card.is-active .category-card__title')?.textContent?.trim(),
}))
await desktop.evaluate(() => window.__stopSampler())
const samples = await desktop.evaluate(() => window.__smoothSamples)
const portalFrames = samples.filter((sample) => sample.portal)
const frameIntervals = portalFrames.slice(1).map((sample) => sample.dt)
const sortedIntervals = [...frameIntervals].sort((a, b) => a - b)
const percentile = (p) => sortedIntervals[Math.min(sortedIntervals.length - 1, Math.floor(sortedIntervals.length * p))]
const frameStats = {
  frames: portalFrames.length,
  averageMs: Number((frameIntervals.reduce((sum, value) => sum + value, 0) / frameIntervals.length).toFixed(2)),
  medianMs: Number(percentile(0.5).toFixed(2)),
  p95Ms: Number(percentile(0.95).toFixed(2)),
  maxMs: Number(Math.max(...frameIntervals).toFixed(2)),
  framesOver25ms: frameIntervals.filter((value) => value > 25).length,
  lifetimeMs: Number((portalFrames.at(-1).t - portalFrames[0].t).toFixed(2)),
}
const revealFadeFrames = portalFrames.filter(
  (sample) => sample.view === 'guide' && sample.veilOpacity !== null && sample.veilOpacity < 1,
)
const revealFadeIntervals = revealFadeFrames.slice(1).map((sample) => sample.dt)
const revealFadeStats = {
  frames: revealFadeFrames.length,
  averageMs: Number(
    (revealFadeIntervals.reduce((sum, value) => sum + value, 0) / revealFadeIntervals.length).toFixed(2),
  ),
  maxMs: Number(Math.max(...revealFadeIntervals).toFixed(2)),
  framesOver25ms: revealFadeIntervals.filter((value) => value > 25).length,
}
console.log('Portal frame statistics:', frameStats)
console.log('Reveal fade frame statistics:', revealFadeStats)
console.log('Portal frames:', portalFrames.map(({ t, dt, clip, opacity, veilOpacity, view }) => ({ t: Math.round(t), dt: Math.round(dt), clip, opacity: opacity === null ? null : Number(opacity.toFixed(3)), veilOpacity: veilOpacity === null ? null : Number(veilOpacity.toFixed(3)), view })))
console.log('Final optimized state:', final)

const earlyInset = insetSummary(early.clip)
check(early.portal && early.launching, '点击后仍然创建全屏过渡层并使相册进入退出状态')
check(
  early.rect &&
    Math.abs(early.rect.x) < 0.5 &&
    Math.abs(early.rect.y) < 0.5 &&
    Math.abs(early.rect.width - 1440) < 0.5 &&
    Math.abs(early.rect.height - 900) < 0.5,
  '过渡层从第一帧起就是固定全屏，不再逐帧修改宽高定位',
)
check(
  earlyInset && earlyInset.some((value) => value > 0.5) && earlyInset.some((value) => value < 20),
  '过渡通过 inset clip-path 裁切而非布局尺寸实现展开',
)
check(early.opacity !== null && early.opacity > 0 && early.opacity <= 1, '过渡层正在淡入')
check(early.galleryFilter === 'none', '相册退出已移除高开销的模糊滤镜')
check(early.galleryOpacity !== null && early.galleryOpacity < 1, '相册扬通过透明度与位移退场')
check(early.galleryTransform && early.galleryTransform !== 'none', '相册退出使用合成层 transform')
check(
  early.animationProperties.every(
    (property) => !['top', 'left', 'width', 'height', 'filter'].includes(property),
  ),
  '动画关键帧不包含任何触发布局或模糊重绘的属性',
)
check(
  early.animationProperties.includes('clipPath') &&
    early.animationProperties.includes('transform') &&
    early.animationProperties.includes('opacity'),
  '展开动画仅使用 clip-path、transform、opacity',
)
check(
  early.portalWillChange.includes('clip-path') &&
    early.galleryWillChange.includes('transform') &&
    early.galleryWillChange.includes('opacity'),
  '参与动画的图层已声明 will-change 合成提示',
)
check(early.view === 'gallery' && early.hash !== '#/guide', '展开阶段尚未提前切换导航页')
check(atReveal.portal && atReveal.clip === 'none', '导航页挂载时已清除裁切，只保留独立遮罩层')
check(atReveal.veilOpacity !== null && atReveal.veilOpacity > 0.5, '导航页挂载时仍被纯色遮罩覆盖')
check(midFade !== null && midFade > 0 && midFade < 0.95, '导航页露出时纯色遮罩仍在平滑淡出')
check(atReveal.navShellAnimation === 'none', '已移除导航页大面积内容的额外入场动画，避免与淡出叠加掉帧')
check(portalFrames.length > 15, '优化后的动画仍有足够连续帧')
check(new Set(portalFrames.map((sample) => sample.clip)).size > 5, 'clip-path 在多帧间连续变化')
check(revealFadeFrames.length > 5, '淡出阶段记录到连续多帧纯色遮罩透明变化')
check(frameStats.averageMs < 25, `动画平均帧间隔 ${frameStats.averageMs}ms，优于 25ms`)
check(frameStats.p95Ms < 40, `95% 帧间隔 ${frameStats.p95Ms}ms，无持续卡顿`)
check(revealFadeStats.averageMs < 22, `导航页露出阶段平均帧间隔 ${revealFadeStats.averageMs}ms`)
check(revealFadeStats.framesOver25ms <= 1, '导航页露出阶段的纯色遮罩淡出基本无掉帧')
check(frameStats.lifetimeMs > 700 && frameStats.lifetimeMs < 1400, `整段动画约 1 秒（逐帧实测 ${frameStats.lifetimeMs}ms）`)
check(final.view === 'guide' && final.hash === '#/guide' && final.portalCount === 0, '动画结束后导航页正常显示且过渡层已清理')
check(final.galleryCount === 0, '动画结束后相册已卸载')
check(desktopErrors.length === 0, '桌面动画过程无页面错误')
check(desktopFailures.length === 0, '桌面动画过程无资源加载失败')
console.log('Desktop errors:', desktopErrors)
console.log('Desktop failed requests:', desktopFailures)

/* ------------------------------ Keyboard + reduced --------------------------- */
await desktop.locator('.nav-back').click()
await desktop.waitForSelector('.gallery-app')
await desktop.waitForTimeout(100)
await guidePanel.focus()
await desktop.waitForTimeout(900)
await desktop.keyboard.press('Enter')
await desktop.waitForTimeout(150)
check((await desktop.locator('.guide-portal').count()) === 1, '键盘 Enter 同样触发优化后的过渡层')
await desktop.waitForSelector('.nav-page', { timeout: 4000 })
await desktop.waitForSelector('.guide-portal', { state: 'detached', timeout: 4000 })
check(new URL(desktop.url()).hash === '#/guide', '键盘触发动画后进入导航页')
await desktopContext.close()

const reducedContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
})
const reduced = await reducedContext.newPage()
const reducedErrors = []
const reducedFailures = []
watch(reduced, reducedErrors, reducedFailures)
await reduced.goto(baseUrl, { waitUntil: 'networkidle' })
await reduced.waitForSelector('.gallery-panel')
await reduced.evaluate(() => {
  window.__portalSeen = false
  new MutationObserver(() => {
    if (document.querySelector('.guide-portal')) window.__portalSeen = true
  }).observe(document.body, { childList: true, subtree: true })
})
await reduced.locator('.gallery-panel').nth(2).click()
await reduced.waitForSelector('.nav-page')
await reduced.waitForTimeout(100)
check(!(await reduced.evaluate(() => window.__portalSeen)), '减少动态效果模式下不创建过渡层')
check(new URL(reduced.url()).hash === '#/guide', '减少动态效果模式直接进入导航页')
check(reducedErrors.length === 0, '减少动态效果模式无页面错误')
await reducedContext.close()

/* ---------------------------------- Mobile ---------------------------------- */
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const mobile = await mobileContext.newPage()
const mobileErrors = []
const mobileFailures = []
watch(mobile, mobileErrors, mobileFailures)
await mobile.goto(baseUrl, { waitUntil: 'networkidle' })
await mobile.waitForSelector('.gallery-panel')
const mobileGuide = mobile.locator('.gallery-panel').nth(2)
const mobileOrigin = await mobileGuide.boundingBox()
console.log('Mobile guide origin (collapsed, off-center):', mobileOrigin)
await installSampler(mobile)
await mobileGuide.tap()
await mobile.waitForTimeout(150)
const mobileEarly = await mobile.evaluate(() => {
  const portal = document.querySelector('.guide-portal')
  const image = portal?.querySelector('.guide-portal__image')
  const rect = portal?.getBoundingClientRect()
  return {
    portal: Boolean(portal),
    rect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
    clip: portal ? getComputedStyle(portal).clipPath : null,
    transform: image ? getComputedStyle(image).transform : null,
    launching: Boolean(document.querySelector('.gallery-app.is-launching')),
    view: document.querySelector('.nav-page') ? 'guide' : 'gallery',
  }
})
console.log('Mobile optimized early state:', mobileEarly)
await mobile.waitForSelector('.nav-page', { timeout: 4000 })
await mobile.waitForSelector('.guide-portal', { state: 'detached', timeout: 4000 })
await mobile.waitForTimeout(150)
const mobileFinal = await mobile.evaluate(() => ({
  view: document.querySelector('.nav-page') ? 'guide' : 'gallery',
  hash: location.hash,
  portalCount: document.querySelectorAll('.guide-portal').length,
  navWidth: document.querySelector('.nav-page')?.clientWidth,
  scrollWidth: document.querySelector('.nav-page')?.scrollWidth,
  activeCategory: document.querySelector('.category-card.is-active .category-card__title')?.textContent?.trim(),
  cardCount: document.querySelectorAll('.category-card').length,
}))
await mobile.evaluate(() => window.__stopSampler())
const mobileSamples = await mobile.evaluate(() => window.__smoothSamples)
const mobilePortalFrames = mobileSamples.filter((sample) => sample.portal)
console.log('Mobile final optimized state:', mobileFinal)
check(mobileEarly.portal && mobileEarly.launching, '手机端轻触仍触发全屏裁切展开动画')
check(
  mobileEarly.rect &&
    Math.abs(mobileEarly.rect.x) < 0.5 &&
    Math.abs(mobileEarly.rect.y) < 0.5 &&
    Math.abs(mobileEarly.rect.width - 390) < 0.5 &&
    Math.abs(mobileEarly.rect.height - 844) < 0.5,
  '手机端过渡层同样从固定全屏层开始',
)
check(mobileEarly.view === 'gallery', '手机端展开阶段尚未提前切换视图')
check(mobilePortalFrames.length > 15, '手机端动画同样有连续多帧')
check(
  new Set(mobilePortalFrames.map((sample) => sample.clip)).size > 5,
  '手机端 clip-path 连续过渡',
)
check(mobileFinal.view === 'guide' && mobileFinal.hash === '#/guide' && mobileFinal.portalCount === 0, '手机端动画结束后导航页正常显示')
check(mobileFinal.cardCount === 5 && mobileFinal.activeCategory === '常用', '手机端导航页内容完整且恢复默认分类')
check(mobileFinal.navWidth === 390 && mobileFinal.scrollWidth === 390, '手机动画结束后没有横向溢出')
check(mobileErrors.length === 0, '手机动画过程无页面错误')
check(mobileFailures.length === 0, '手机动画过程无资源加载失败')
console.log('Mobile errors:', mobileErrors)
console.log('Mobile failed requests:', mobileFailures)
await mobileContext.close()

await browser.close()
console.log('\nAll optimized Guide transition checks passed.')
