import type { IncomingMessage, ServerResponse } from 'node:http'

export type WorldNewsCategory = 'world' | 'geopolitics' | 'trending'

export interface WorldNewsItem {
  id: string
  category: WorldNewsCategory
  source: string
  title: string
  summary?: string
  url: string
  imageUrl?: string
  publishedAt?: string
  hotScore?: string
  tag?: string
}

export interface WorldNewsPayload {
  updatedAt: string
  sources: {
    id: WorldNewsCategory
    label: string
    ok: boolean
    count: number
  }[]
  items: WorldNewsItem[]
}

const CACHE_TTL_MS = 5 * 60 * 1000
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

let cachedPayload: { expiresAt: number; payload: WorldNewsPayload } | null = null

const GEOPOLITICS_REGEX =
  /美军|军事|军演|空袭|导弹|冲突|停火|战争|武器|制裁|北约|五角大楼|防务|安全|抗议|袭击|爆炸|古巴|俄乌|乌克兰|加沙|以色列|伊朗|中东|巴以|朝鲜|总统|首相|外交|峰会|大选|议会|撤离/i

const ECONOMY_GLOBAL_REGEX =
  /美联储|关税|油价|黄金|股市|汇率|美元|欧元|日元|通胀|央行|贸易|出口|半导体|芯片|AI|人工智能|特斯拉|英伟达|苹果|谷歌|微软|欧盟|全球|国际|海外|世界银行|IMF|OPEC|能源/i

function toHttpsUrl(raw?: string): string | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('http://')) return `https://${trimmed.slice(7)}`
  if (trimmed.startsWith('https://')) return trimmed
  return undefined
}

function normalizeText(text: unknown): string {
  return String(text ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseCctvJsonp(raw: string): Array<Record<string, unknown>> {
  const cleaned = raw.trim().replace(/^[a-zA-Z0-9_]+\(/, '').replace(/\)\s*;?$/, '')
  const parsed = JSON.parse(cleaned) as { data?: { list?: Array<Record<string, unknown>> } }
  return Array.isArray(parsed.data?.list) ? parsed.data.list : []
}

async function fetchCctvChannel(channel: string): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(
    `https://news.cctv.com/2019/07/gaiban/cmsdatainterface/page/${channel}.jsonp?cb=${channel}`,
    {
      headers: {
        'User-Agent': USER_AGENT,
        Referer: 'https://news.cctv.com/world/',
        Accept: 'text/javascript, application/json, */*',
      },
      signal: AbortSignal.timeout(8000),
    },
  )
  if (!res.ok) throw new Error(`CCTV ${channel} HTTP ${res.status}`)
  const text = await res.text()
  return parseCctvJsonp(text)
}

async function loadWorldNews(forceRefresh: boolean): Promise<WorldNewsPayload> {
  const now = Date.now()
  if (!forceRefresh && cachedPayload && cachedPayload.expiresAt > now) {
    return cachedPayload.payload
  }

  const [worldRes, econRes] = await Promise.allSettled([
    fetchCctvChannel('world_1'),
    fetchCctvChannel('economy_zixun_1'),
  ])

  const worldRaw = worldRes.status === 'fulfilled' ? worldRes.value : []
  const econRaw = econRes.status === 'fulfilled' ? econRes.value : []

  const seen = new Set<string>()
  const items: WorldNewsItem[] = []
  let worldCount = 0
  let geoCount = 0
  let trendCount = 0

  for (const entry of worldRaw) {
    const title = normalizeText(entry.title)
    const url = toHttpsUrl(String(entry.url ?? ''))
    const imageUrl = toHttpsUrl(String(entry.image ?? ''))
    if (!title || !url || !imageUrl || seen.has(title)) continue
    seen.add(title)

    const summary = normalizeText(entry.brief)
    const focusDate = normalizeText(entry.focus_date)
    const isGeo = GEOPOLITICS_REGEX.test(title) || GEOPOLITICS_REGEX.test(summary)
    const category: WorldNewsCategory = isGeo ? 'geopolitics' : 'world'
    if (category === 'geopolitics') geoCount += 1
    else worldCount += 1

    items.push({
      id: `cctv-${normalizeText(entry.id) || items.length}`,
      category,
      source: '央视网国际',
      title,
      summary: summary || undefined,
      url,
      imageUrl,
      publishedAt: focusDate ? `${focusDate.replace(' ', 'T')}+08:00` : undefined,
      tag: category === 'geopolitics' ? '地缘' : '国际',
    })
  }

  // Supplement with global economy / market headlines from CCTV Economy
  for (const entry of econRaw) {
    if (trendCount >= 16) break
    const title = normalizeText(entry.title)
    const summary = normalizeText(entry.brief)
    const url = toHttpsUrl(String(entry.url ?? ''))
    const imageUrl = toHttpsUrl(String(entry.image ?? ''))
    if (!title || !url || !imageUrl || seen.has(title)) continue
    if (!ECONOMY_GLOBAL_REGEX.test(title) && !ECONOMY_GLOBAL_REGEX.test(summary)) continue
    seen.add(title)
    trendCount += 1

    const focusDate = normalizeText(entry.focus_date)
    items.push({
      id: `cctv-econ-${normalizeText(entry.id) || items.length}`,
      category: 'trending',
      source: '央视网全球财经',
      title,
      summary: summary || undefined,
      url,
      imageUrl,
      publishedAt: focusDate ? `${focusDate.replace(' ', 'T')}+08:00` : undefined,
      tag: '热议',
    })
  }

  // Sort newest first
  items.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0)
  })

  const payload: WorldNewsPayload = {
    updatedAt: new Date().toISOString(),
    sources: [
      { id: 'world', label: '国际聚焦', ok: worldCount > 0, count: worldCount },
      { id: 'geopolitics', label: '地缘防务', ok: geoCount > 0, count: geoCount },
      { id: 'trending', label: '全球财经', ok: trendCount > 0, count: trendCount },
    ],
    items: items.slice(0, 48),
  }

  if (payload.items.length > 0) {
    cachedPayload = {
      expiresAt: now + CACHE_TTL_MS,
      payload,
    }
  }

  return payload
}

export async function serveWorldNews(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('X-Content-Type-Options', 'nosniff')

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  let requestUrl: URL
  try {
    requestUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  } catch {
    res.statusCode = 400
    res.end(JSON.stringify({ error: 'Invalid request URL' }))
    return
  }

  const forceRefresh = requestUrl.searchParams.get('refresh') === '1'

  try {
    const payload = await loadWorldNews(forceRefresh)
    res.statusCode = 200
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to fetch world news'
    console.error('[world-news]', message)
    res.statusCode = 502
    res.end(JSON.stringify({ error: '暂时无法获取最新国际热点新闻，请稍后重试' }))
  }
}
