import { BODY_BY_ID } from '@/data/solarSystem'

export type TabView =
  | 'gallery'
  | 'guide'
  | 'monitor'
  | 'history'
  | 'services'
  | 'agent'
  | 'gacha'
  | 'sudoku'
  | 'breaker'
  | 'tech'
  | 'news'
  | 'solar'

export interface TabMetaInput {
  view: TabView
  solarPlanetId?: string | null
  playingTrackName?: string | null
}

interface TabThemeSpec {
  title: string
  themeColor: string
  svg: string
}

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`
}

function makePlanetIconSvg(baseColor: string, lightColor: string, hasRings: boolean): string {
  const ringBack = hasRings
    ? `<ellipse cx="32" cy="32" rx="25" ry="7.8" transform="rotate(-20 32 32)" fill="none" stroke="${lightColor}" stroke-width="3.2" opacity=".78"/>`
    : ''
  const ringFront = hasRings
    ? `<path d="M9.5 38.6 A25 7.8 -20 0 0 54.5 25.4" fill="none" stroke="${lightColor}" stroke-width="3.4" stroke-linecap="round"/>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="p" cx="35%" cy="32%" r="68%">
        <stop offset="0%" stop-color="${lightColor}"/>
        <stop offset="62%" stop-color="${baseColor}"/>
        <stop offset="100%" stop-color="#0a0c18"/>
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="#050712"/>
    ${ringBack}
    <circle cx="32" cy="32" r="15.5" fill="url(#p)"/>
    ${ringFront}
    <circle cx="50" cy="14" r="1.7" fill="#eef6ff" opacity=".9"/>
  </svg>`
}

const VIEW_SPECS: Record<TabView, TabThemeSpec> = {
  gallery: {
    title: '光影视界 · Interactive Gallery',
    themeColor: '#060710',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs>
        <radialGradient id="bg" cx="50%" cy="46%" r="58%">
          <stop offset="0%" stop-color="#181430"/>
          <stop offset="100%" stop-color="#04040a"/>
        </radialGradient>
        <linearGradient id="ring" x1="8%" y1="78%" x2="92%" y2="22%">
          <stop offset="0%" stop-color="#c46ba8"/>
          <stop offset="46%" stop-color="#f6fbff"/>
          <stop offset="100%" stop-color="#4be2f2"/>
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#bg)"/>
      <ellipse cx="32" cy="32" rx="24.5" ry="8.4" transform="rotate(-22 32 32)" fill="none" stroke="url(#ring)" stroke-width="2.6"/>
      <circle cx="32" cy="32" r="12.5" fill="#05050b" stroke="#6cebf7" stroke-width="1.6"/>
      <path d="M10.5 39.2 A24.5 8.4 -22 0 0 53.5 24.8" fill="none" stroke="url(#ring)" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="49" cy="14" r="2" fill="#e8fbff"/>
    </svg>`,
  },
  solar: {
    title: 'Astra · 太阳系实时星历',
    themeColor: '#040612',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs>
        <radialGradient id="sun" cx="42%" cy="40%" r="60%">
          <stop offset="0%" stop-color="#fff4c4"/>
          <stop offset="55%" stop-color="#ffaa42"/>
          <stop offset="100%" stop-color="#d44d1a"/>
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#040612"/>
      <ellipse cx="32" cy="32" rx="24" ry="11" transform="rotate(-18 32 32)" fill="none" stroke="#67d8f7" stroke-width="1.6" opacity=".7"/>
      <circle cx="32" cy="32" r="10.5" fill="url(#sun)"/>
      <circle cx="51" cy="24" r="3.4" fill="#6ee7ff"/>
      <circle cx="15" cy="41" r="2.3" fill="#f4b28a"/>
    </svg>`,
  },
  tech: {
    title: 'Technology · 科技与前沿',
    themeColor: '#040b1d',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs>
        <linearGradient id="tg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#a855f7"/>
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#050b1d"/>
      <polygon points="32,10 52,22 52,42 32,54 12,42 12,22" fill="none" stroke="url(#tg)" stroke-width="3"/>
      <circle cx="32" cy="32" r="6.5" fill="#7dd3fc"/>
    </svg>`,
  },
  guide: {
    title: 'Guide · 个人导航',
    themeColor: '#121024',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs>
        <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#3b215c"/>
          <stop offset="65%" stop-color="#d96b62"/>
          <stop offset="100%" stop-color="#f6bd68"/>
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#sky)"/>
      <circle cx="32" cy="36" r="10" fill="#ffe6a8"/>
      <rect x="0" y="42" width="64" height="22" rx="0" fill="#181226" opacity=".68"/>
      <line x1="18" y1="48" x2="46" y2="48" stroke="#ffd28a" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="24" y1="54" x2="40" y2="54" stroke="#ffd28a" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
    </svg>`,
  },
  history: {
    title: 'History · 世界历史时间轴',
    themeColor: '#140c06',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#140c06"/>
      <circle cx="32" cy="32" r="19" fill="none" stroke="#f5b856" stroke-width="2.6"/>
      <circle cx="32" cy="32" r="12" fill="none" stroke="#f5b856" stroke-width="1.3" opacity=".55"/>
      <path d="M32 18 L32 32 L42 38" fill="none" stroke="#ffe4a8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  news: {
    title: 'News · 国际热点',
    themeColor: '#18060a',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#18060a"/>
      <circle cx="32" cy="32" r="18" fill="none" stroke="#ff6b4a" stroke-width="2.4"/>
      <ellipse cx="32" cy="32" rx="9" ry="18" fill="none" stroke="#ff9b70" stroke-width="1.8"/>
      <line x1="14" y1="32" x2="50" y2="32" stroke="#ff9b70" stroke-width="1.8"/>
      <circle cx="46" cy="18" r="4" fill="#ff4d3d"/>
    </svg>`,
  },
  monitor: {
    title: 'Monitor · 系统监控',
    themeColor: '#050c14',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#050c14"/>
      <polyline points="10,36 22,36 28,18 36,46 42,28 54,28" fill="none" stroke="#34d399" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  services: {
    title: 'Services · 生活服务与优惠',
    themeColor: '#0a1220',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#0a1220"/>
      <circle cx="32" cy="32" r="16" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <path d="M24 32 L30 38 L42 25" fill="none" stroke="#7dd3fc" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  agent: {
    title: 'AI Agent · 智能助手控制台',
    themeColor: '#060b16',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#060b16"/>
      <rect x="14" y="18" width="36" height="28" rx="9" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <circle cx="25" cy="32" r="3.2" fill="#7dd3fc"/>
      <circle cx="39" cy="32" r="3.2" fill="#7dd3fc"/>
      <line x1="32" y1="10" x2="32" y2="18" stroke="#6366f1" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  gacha: {
    title: 'Gacha · 星愿祈愿池',
    themeColor: '#120822',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#120822"/>
      <path d="M32 10 L37 26 L54 32 L37 38 L32 54 L27 38 L10 32 L27 26 Z" fill="#ffd166"/>
    </svg>`,
  },
  sudoku: {
    title: 'Sudoku · 数独挑战',
    themeColor: '#091020',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#091020"/>
      <rect x="14" y="14" width="36" height="36" rx="5" fill="none" stroke="#60a5fa" stroke-width="2.6"/>
      <line x1="26" y1="14" x2="26" y2="50" stroke="#60a5fa" stroke-width="1.8"/>
      <line x1="38" y1="14" x2="38" y2="50" stroke="#60a5fa" stroke-width="1.8"/>
      <line x1="14" y1="26" x2="50" y2="26" stroke="#60a5fa" stroke-width="1.8"/>
      <line x1="14" y1="38" x2="50" y2="38" stroke="#60a5fa" stroke-width="1.8"/>
    </svg>`,
  },
  breaker: {
    title: 'Neon Breaker · 霓虹打砖块',
    themeColor: '#0d061c',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill="#0d061c"/>
      <rect x="14" y="16" width="16" height="7" rx="3" fill="#f472b6"/>
      <rect x="34" y="16" width="16" height="7" rx="3" fill="#38bdf8"/>
      <circle cx="32" cy="35" r="4.5" fill="#fef08a"/>
      <rect x="20" y="46" width="24" height="5" rx="2.5" fill="#22d3ee"/>
    </svg>`,
  },
}

let lastIconHref = ''
let lastThemeColor = ''

export function applyTabMeta({ view, solarPlanetId, playingTrackName }: TabMetaInput) {
  if (typeof document === 'undefined') return

  let baseTitle = VIEW_SPECS[view].title
  let themeColor = VIEW_SPECS[view].themeColor
  let svg = VIEW_SPECS[view].svg

  if (view === 'solar' && solarPlanetId) {
    const body = BODY_BY_ID.get(solarPlanetId)
    if (body) {
      baseTitle = `${body.name} ${body.englishName} · Astra`
      svg = makePlanetIconSvg(body.baseColor, body.lightColor, Boolean(body.rings))
    }
  }

  const cleanTrack = playingTrackName?.trim()
  document.title = cleanTrack ? `♪ ${cleanTrack} · ${baseTitle}` : baseTitle

  const nextHref = encodeSvgDataUri(svg)
  if (nextHref !== lastIconHref) {
    lastIconHref = nextHref
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.type = 'image/svg+xml'
    link.href = nextHref
  }

  if (themeColor !== lastThemeColor) {
    lastThemeColor = themeColor
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.content = themeColor
  }
}
