import { readonly, ref } from 'vue'

export type DeviceType = 'mobile' | 'desktop'

const isMobileRef = ref(false)
let initialized = false

function detectMobile(): boolean {
  if (typeof window === 'undefined') return false

  const nav = navigator as Navigator & {
    userAgentData?: { mobile?: boolean }
  }
  if (typeof nav.userAgentData?.mobile === 'boolean') {
    if (nav.userAgentData.mobile) return true
  }

  const uaMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      navigator.userAgent,
    )

  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none) and (pointer: coarse)').matches

  const narrowViewport = window.innerWidth <= 820

  return uaMobile || (coarsePointer && narrowViewport)
}

function applyDeviceAttribute(mobile: boolean) {
  isMobileRef.value = mobile
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.device = mobile ? 'mobile' : 'desktop'
  }
}

export function initDeviceDetection(): boolean {
  const mobile = detectMobile()
  applyDeviceAttribute(mobile)

  if (!initialized && typeof window !== 'undefined') {
    initialized = true
    const update = () => applyDeviceAttribute(detectMobile())
    window.addEventListener('resize', update, { passive: true })
    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(hover: none) and (pointer: coarse)')
      mq.addEventListener?.('change', update)
    }
  }

  return mobile
}

export function useDevice() {
  if (!initialized) {
    initDeviceDetection()
  }

  return {
    isMobile: readonly(isMobileRef),
  }
}
