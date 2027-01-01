export interface SolarBody {
  id: string
  name: string
  englishName: string
  /** External encyclopedia entries */
  baikeUrl: string
  wikiUrl: string
  category: string
  tagline: string
  description: string
  facts: readonly string[]
  /** Visual palette */
  baseColor: string
  lightColor: string
  darkColor: string
  glowColor: string
  /** Physical facts */
  diameterKm: string
  massEarth: string
  distanceAu: number
  distanceLabel: string
  orbitalPeriodDays: number
  orbitalPeriodLabel: string
  rotationPeriodLabel: string
  meanTempLabel: string
  moonsLabel: string
  atmosphere: string
  /** Visual scale */
  displayRadius: number
  /** J2000 mean orbital elements (degrees); null for the Sun */
  elements: {
    L: number
    lonPerihelion: number
    lonAscending: number
    eccentricity: number
    inclination: number
  } | null
  rings?: {
    inner: number
    outer: number
    color: string
    tilt: number
  }
  moons?: readonly { name: string; radius: number; orbit: number; period: number; color: string }[]
}

function encyclopediaUrls(name: string) {
  return {
    baikeUrl: `https://baike.baidu.com/item/${encodeURIComponent(name)}`,
    wikiUrl: `https://zh.wikipedia.org/wiki/${encodeURIComponent(name)}`,
  }
}

export const SOLAR_BODIES: readonly SolarBody[] = [
  {
    id: 'sun',
    name: '太阳',
    englishName: 'Sun',
    ...encyclopediaUrls('太阳'),
    category: 'G2V 主序恒星',
    tagline: '太阳系的心脏，占系统总质量的 99.86%',
    description:
      '太阳是一颗位于银河系猎户臂的黄矮星，核心每秒将约 6 亿吨氢聚变为氦，释放的光与热维系着整个太阳系的行星气候与生命。',
    facts: [
      '核心温度约 1,500 万 K，表面光球约 5,500 °C',
      '光从太阳抵达地球需要约 8 分 20 秒',
      '直径约为地球的 109 倍，可容纳约 130 万个地球',
    ],
    baseColor: '#ffb347',
    lightColor: '#fff6c8',
    darkColor: '#e2541c',
    glowColor: 'rgba(255, 168, 62, 0.65)',
    diameterKm: '1,392,700 km',
    massEarth: '332,946 ×',
    distanceAu: 0,
    distanceLabel: '太阳系中心',
    orbitalPeriodDays: 0,
    orbitalPeriodLabel: '约 2.3 亿年（绕银河系）',
    rotationPeriodLabel: '25.4 天（赤道）',
    meanTempLabel: '5,500 °C（表面）',
    moonsLabel: '8 颗行星环绕',
    atmosphere: '氢 73.5% · 氦 24.9% · 氧/碳/铁等 1.6%',
    displayRadius: 17,
    elements: null,
  },
  {
    id: 'mercury',
    name: '水星',
    englishName: 'Mercury',
    ...encyclopediaUrls('水星'),
    category: '类地行星',
    tagline: '离太阳最近、公转最快的岩石世界',
    description:
      '水星几乎没有大气保温，昼夜温差超过 300 °C。表面布满古老的撞击坑与巨大的卡洛里盆地，铁核占了行星半径的约 85%。',
    facts: [
      '公转一圈只需 88 个地球日',
      '太阳一日（日出到下一次日出）长达 176 个地球日',
      '轨道偏心率在八大行星中最大，近日点与远日点差约 2400 万 km',
    ],
    baseColor: '#a89b92',
    lightColor: '#ded4c8',
    darkColor: '#4d4442',
    glowColor: 'rgba(196, 178, 160, 0.35)',
    diameterKm: '4,879 km',
    massEarth: '0.055 ×',
    distanceAu: 0.387,
    distanceLabel: '0.387 AU · 5,790 万 km',
    orbitalPeriodDays: 87.969,
    orbitalPeriodLabel: '88.0 天',
    rotationPeriodLabel: '58.6 天',
    meanTempLabel: '167 °C（昼夜 -180 ~ 430 °C）',
    moonsLabel: '0 颗',
    atmosphere: '极稀薄外逸层：氧 · 钠 · 氢 · 氦 · 钾',
    displayRadius: 4.6,
    elements: { L: 252.251, lonPerihelion: 77.457, lonAscending: 48.331, eccentricity: 0.20563, inclination: 7.005 },
  },
  {
    id: 'venus',
    name: '金星',
    englishName: 'Venus',
    ...encyclopediaUrls('金星'),
    category: '类地行星',
    tagline: '被浓密硫酸云包裹的炽热星球',
    description:
      '金星大小与地球接近，却因失控温室效应成为太阳系最热的行星。厚重的二氧化碳大气使表面气压达到地球的 92 倍，且自转方向与多数行星相反。',
    facts: [
      '自转方向与地球相反，在金星上太阳从西边升起',
      '表面温度约 464 °C，足以熔化铅',
      '夜空中最亮的行星，常被称为启明星或长庚星',
    ],
    baseColor: '#e6c282',
    lightColor: '#fff0c4',
    darkColor: '#87603d',
    glowColor: 'rgba(255, 210, 140, 0.45)',
    diameterKm: '12,104 km',
    massEarth: '0.815 ×',
    distanceAu: 0.723,
    distanceLabel: '0.723 AU · 1.082 亿 km',
    orbitalPeriodDays: 224.701,
    orbitalPeriodLabel: '224.7 天',
    rotationPeriodLabel: '243.0 天（逆行）',
    meanTempLabel: '464 °C',
    moonsLabel: '0 颗',
    atmosphere: '二氧化碳 96.5% · 氮气 3.5% · 硫酸云',
    displayRadius: 7.2,
    elements: { L: 181.98, lonPerihelion: 131.533, lonAscending: 76.68, eccentricity: 0.00677, inclination: 3.395 },
  },
  {
    id: 'earth',
    name: '地球',
    englishName: 'Earth',
    ...encyclopediaUrls('地球'),
    category: '类地行星',
    tagline: '目前已知唯一孕育生命的蓝色绿洲',
    description:
      '地球位于太阳系的宜居带内，液态水覆盖约 71% 的表面。磁场与大气层共同屏蔽太阳风与有害辐射，月球则稳定了地轴倾角与潮汐节律。',
    facts: [
      '自转轴倾斜 23.44°，造就四季更替',
      '唯一已知拥有板块构造与活跃液态水循环的行星',
      '月球正以每年约 3.8 cm 的速度远离地球',
    ],
    baseColor: '#3a8fd8',
    lightColor: '#a8e2ff',
    darkColor: '#123a6b',
    glowColor: 'rgba(86, 178, 255, 0.55)',
    diameterKm: '12,742 km',
    massEarth: '1.000 ×',
    distanceAu: 1.0,
    distanceLabel: '1.000 AU · 1.496 亿 km',
    orbitalPeriodDays: 365.256,
    orbitalPeriodLabel: '365.26 天',
    rotationPeriodLabel: '23.93 小时',
    meanTempLabel: '15 °C',
    moonsLabel: '1 颗（月球）',
    atmosphere: '氮气 78% · 氧气 21% · 氩气/二氧化碳 1%',
    displayRadius: 7.5,
    elements: { L: 100.464, lonPerihelion: 102.947, lonAscending: -11.26, eccentricity: 0.01671, inclination: 0.0 },
    moons: [{ name: '月球', radius: 2.0, orbit: 15, period: 4.2, color: '#cfc9be' }],
  },
  {
    id: 'mars',
    name: '火星',
    englishName: 'Mars',
    ...encyclopediaUrls('火星'),
    category: '类地行星',
    tagline: '覆盖氧化铁尘埃的红色星球',
    description:
      '火星表面遍布干涸河床、峡谷与火山，奥林帕斯山高达约 22 km，是太阳系最高的火山。稀薄大气与极地冰盖使它成为人类深空探索的首要目标。',
    facts: [
      '一天（火星日）为 24 小时 37 分，与地球惊人接近',
      '拥有两颗小型不规则卫星：火卫一与火卫二',
      '沙尘暴可席卷整颗行星并持续数月',
    ],
    baseColor: '#d96b46',
    lightColor: '#ffb48a',
    darkColor: '#6e2a1e',
    glowColor: 'rgba(235, 112, 72, 0.42)',
    diameterKm: '6,779 km',
    massEarth: '0.107 ×',
    distanceAu: 1.524,
    distanceLabel: '1.524 AU · 2.279 亿 km',
    orbitalPeriodDays: 686.98,
    orbitalPeriodLabel: '687.0 天',
    rotationPeriodLabel: '24.62 小时',
    meanTempLabel: '-65 °C',
    moonsLabel: '2 颗（火卫一 · 火卫二）',
    atmosphere: '二氧化碳 95.3% · 氮气 2.6% · 氩气 1.9%',
    displayRadius: 5.8,
    elements: { L: 355.453, lonPerihelion: 336.041, lonAscending: 49.578, eccentricity: 0.0934, inclination: 1.85 },
    moons: [
      { name: '火卫一', radius: 1.1, orbit: 12, period: 2.6, color: '#a99588' },
      { name: '火卫二', radius: 0.9, orbit: 18, period: 5.1, color: '#96847a' },
    ],
  },
  {
    id: 'jupiter',
    name: '木星',
    englishName: 'Jupiter',
    ...encyclopediaUrls('木星'),
    category: '气态巨行星',
    tagline: '太阳系最大的行星，一颗失败的恒星',
    description:
      '木星质量是其余七大行星总和的 2.5 倍以上，由氢与氦构成。标志性的云带与大红斑是持续数百年的巨型反气旋，强大引力也为内太阳系挡下不少彗星。',
    facts: [
      '大红斑是比地球还宽的巨型风暴，已持续观测三百余年',
      '已确认卫星超过 95 颗，其中木卫二冰壳下可能有海洋',
      '自转仅约 10 小时，是太阳系自转最快的行星',
    ],
    baseColor: '#d3a479',
    lightColor: '#f5dfc0',
    darkColor: '#7d4d37',
    glowColor: 'rgba(226, 168, 112, 0.42)',
    diameterKm: '139,820 km',
    massEarth: '317.8 ×',
    distanceAu: 5.203,
    distanceLabel: '5.203 AU · 7.785 亿 km',
    orbitalPeriodDays: 4332.589,
    orbitalPeriodLabel: '11.86 年',
    rotationPeriodLabel: '9.93 小时',
    meanTempLabel: '-110 °C（云顶）',
    moonsLabel: '95 颗已确认',
    atmosphere: '氢 89.8% · 氦 10.2% · 甲烷/氨微量',
    displayRadius: 14.5,
    elements: { L: 34.404, lonPerihelion: 14.331, lonAscending: 100.464, eccentricity: 0.04849, inclination: 1.304 },
    moons: [
      { name: '木卫一', radius: 2.0, orbit: 26, period: 2.0, color: '#e8d57a' },
      { name: '木卫二', radius: 1.8, orbit: 33, period: 3.3, color: '#d9d1c2' },
      { name: '木卫三', radius: 2.6, orbit: 41, period: 5.2, color: '#a99a8c' },
      { name: '木卫四', radius: 2.4, orbit: 49, period: 8.1, color: '#857b73' },
    ],
  },
  {
    id: 'saturn',
    name: '土星',
    englishName: 'Saturn',
    ...encyclopediaUrls('土星'),
    category: '气态巨行星',
    tagline: '佩戴冰环冠冕的轻盈巨行星',
    description:
      '土星以壮观的环系闻名，环主要由无数冰块与岩石碎屑组成，宽达数十万公里却平均厚度仅约 10 米。它的平均密度比水还低。',
    facts: [
      '平均密度约 0.687 g/cm³，比水还轻',
      '北极存在稳定的六边形急流风暴',
      '土卫六拥有浓密大气与液态甲烷湖泊',
    ],
    baseColor: '#e0c48c',
    lightColor: '#f8e8c2',
    darkColor: '#8b6d45',
    glowColor: 'rgba(238, 206, 145, 0.44)',
    diameterKm: '116,460 km',
    massEarth: '95.16 ×',
    distanceAu: 9.537,
    distanceLabel: '9.537 AU · 14.27 亿 km',
    orbitalPeriodDays: 10759.22,
    orbitalPeriodLabel: '29.45 年',
    rotationPeriodLabel: '10.66 小时',
    meanTempLabel: '-140 °C（云顶）',
    moonsLabel: '146 颗已确认',
    atmosphere: '氢 96.3% · 氦 3.25% · 甲烷/氨微量',
    displayRadius: 12.4,
    elements: { L: 49.944, lonPerihelion: 92.432, lonAscending: 113.665, eccentricity: 0.05551, inclination: 2.486 },
    rings: { inner: 1.35, outer: 2.35, color: 'rgba(232, 210, 166, 0.82)', tilt: 0.34 },
    moons: [
      { name: '土卫六', radius: 2.7, orbit: 43, period: 4.8, color: '#d9a55f' },
      { name: '土卫五', radius: 1.8, orbit: 34, period: 3.1, color: '#c9c2b6' },
    ],
  },
  {
    id: 'uranus',
    name: '天王星',
    englishName: 'Uranus',
    ...encyclopediaUrls('天王星'),
    category: '冰巨星',
    tagline: '几乎横躺着绕太阳滚动的淡青色冰巨星',
    description:
      '天王星自转轴倾角达 97.77°，几乎是躺倒在轨道平面上公转，造成长达 42 年的极昼与极夜。大气中的甲烷吸收红光，使其呈现柔和的青蓝色。',
    facts: [
      '轴倾角 97.77°，是太阳系中「最歪」的行星',
      '拥有 13 道暗淡的环，且环几乎竖直排列',
      '最冷的行星大气记录低至 -224 °C',
    ],
    baseColor: '#8fd8e0',
    lightColor: '#d8f7f8',
    darkColor: '#3f8b9c',
    glowColor: 'rgba(136, 226, 232, 0.44)',
    diameterKm: '50,724 km',
    massEarth: '14.54 ×',
    distanceAu: 19.191,
    distanceLabel: '19.191 AU · 28.71 亿 km',
    orbitalPeriodDays: 30688.5,
    orbitalPeriodLabel: '84.0 年',
    rotationPeriodLabel: '17.24 小时（逆行）',
    meanTempLabel: '-195 °C',
    moonsLabel: '28 颗',
    atmosphere: '氢 82.5% · 氦 15.2% · 甲烷 2.3%',
    displayRadius: 9.6,
    elements: { L: 313.232, lonPerihelion: 170.964, lonAscending: 74.006, eccentricity: 0.0463, inclination: 0.77 },
    rings: { inner: 1.55, outer: 1.95, color: 'rgba(176, 224, 232, 0.38)', tilt: 1.25 },
  },
  {
    id: 'neptune',
    name: '海王星',
    englishName: 'Neptune',
    ...encyclopediaUrls('海王星'),
    category: '冰巨星',
    tagline: '太阳系最遥远、风暴最狂暴的深蓝行星',
    description:
      '海王星是唯一先由数学推算、再被望远镜发现的行星。深邃的蓝色来自甲烷大气，风速可超过 2,000 km/h，是太阳系已知最快的风。',
    facts: [
      '1846 年依据天王星轨道摄动被发现',
      '风速最高可达约 2,100 km/h，远超地球台风',
      '公转一周需 165 年，自 1846 年发现至今仅绕行一圈',
    ],
    baseColor: '#4c78e8',
    lightColor: '#a9c7ff',
    darkColor: '#1c317f',
    glowColor: 'rgba(96, 138, 255, 0.52)',
    diameterKm: '49,244 km',
    massEarth: '17.15 ×',
    distanceAu: 30.069,
    distanceLabel: '30.069 AU · 44.95 亿 km',
    orbitalPeriodDays: 60182,
    orbitalPeriodLabel: '164.8 年',
    rotationPeriodLabel: '16.11 小时',
    meanTempLabel: '-200 °C',
    moonsLabel: '16 颗',
    atmosphere: '氢 80% · 氦 19% · 甲烷 1.5%',
    displayRadius: 9.4,
    elements: { L: 304.88, lonPerihelion: 44.971, lonAscending: 131.784, eccentricity: 0.00899, inclination: 1.77 },
    moons: [{ name: '海卫一', radius: 2.2, orbit: 22, period: 3.9, color: '#d6d2d0' }],
  },
]

export const BODY_BY_ID: ReadonlyMap<string, SolarBody> = new Map(
  SOLAR_BODIES.map((body) => [body.id, body]),
)

const DEG = Math.PI / 180
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0)

export interface OrbitPosition {
  /** Heliocentric ecliptic X in AU */
  x: number
  /** Heliocentric ecliptic Y in AU */
  y: number
  /** Heliocentric ecliptic Z in AU */
  z: number
  /** Distance from Sun in AU */
  radius: number
  /** Angle from perihelion (radians) */
  trueAnomaly: number
}

/** Keplerian heliocentric position for a given Unix timestamp (ms). */
export function computeOrbitPosition(body: SolarBody, timestampMs: number): OrbitPosition {
  const el = body.elements
  if (!el) return { x: 0, y: 0, z: 0, radius: 0, trueAnomaly: 0 }

  const days = (timestampMs - J2000_MS) / 86400000
  const meanMotion = 360 / body.orbitalPeriodDays
  let meanAnomaly = ((el.L - el.lonPerihelion + meanMotion * days) * DEG) % (Math.PI * 2)
  if (meanAnomaly < 0) meanAnomaly += Math.PI * 2

  let E = meanAnomaly
  for (let i = 0; i < 6; i++) {
    const delta = (E - el.eccentricity * Math.sin(E) - meanAnomaly) / (1 - el.eccentricity * Math.cos(E))
    E -= delta
    if (Math.abs(delta) < 1e-7) break
  }

  const a = body.distanceAu
  const radius = a * (1 - el.eccentricity * Math.cos(E))
  const trueAnomaly =
    2 *
    Math.atan2(
      Math.sqrt(1 + el.eccentricity) * Math.sin(E / 2),
      Math.sqrt(1 - el.eccentricity) * Math.cos(E / 2),
    )
  const argPeri = (el.lonPerihelion - el.lonAscending) * DEG
  const omega = el.lonAscending * DEG
  const inc = el.inclination * DEG

  const u = argPeri + trueAnomaly
  const cosU = Math.cos(u)
  const sinU = Math.sin(u)
  const cosO = Math.cos(omega)
  const sinO = Math.sin(omega)
  const cosI = Math.cos(inc)
  const sinI = Math.sin(inc)

  return {
    x: radius * (cosO * cosU - sinO * sinU * cosI),
    y: radius * (sinO * cosU + cosO * sinU * cosI),
    z: radius * (sinU * sinI),
    radius,
    trueAnomaly,
  }
}

/** Compress the huge 0.387..30 AU span into a legible radial layout. */
export function orbitVisualRadius(distanceAu: number, maxRadius: number): number {
  if (distanceAu <= 0) return 0
  return (Math.pow(distanceAu, 0.35) / Math.pow(30.069, 0.35)) * maxRadius
}

export function formatSolarDate(timestampMs: number): string {
  const date = new Date(timestampMs)
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}
