import type { IncomingMessage, ServerResponse } from 'node:http'

export type HotNewsCategory =
  | 'realtime'
  | 'tech'
  | 'world'
  | 'ai'
  | 'sports'
  | 'livelihood'

export interface HotNewsItem {
  rank: number
  title: string
  url: string
  hotScore: string | null
  tag: string | null
}

export interface HotNewsPayload {
  category: HotNewsCategory
  source: string
  updatedAt: string
  items: HotNewsItem[]
}

const VALID_CATEGORIES = new Set<HotNewsCategory>([
  'realtime',
  'tech',
  'world',
  'ai',
  'sports',
  'livelihood',
])

const CACHE_TTL_MS = 3 * 60 * 1000
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const cacheMap = new Map<HotNewsCategory, { expiresAt: number; payload: HotNewsPayload }>()

function formatHotScore(raw: unknown): string | null {
  const num = Number(raw)
  if (!Number.isFinite(num) || num <= 0) return null
  if (num >= 100_000_000) return `${(num / 100_000_000).toFixed(1)}亿`
  if (num >= 10_000) return `${Math.round(num / 10_000)}万`
  return String(Math.round(num))
}

function decodeXmlEntities(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim()
}

function parseRssItems(xml: string, limit: number): HotNewsItem[] {
  const items: HotNewsItem[] = []
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)
  const seen = new Set<string>()

  for (const match of itemMatches) {
    if (items.length >= limit) break
    const block = match[1] ?? ''
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)
    const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)
    const title = decodeXmlEntities(titleMatch?.[1] ?? '')
    if (!title || seen.has(title)) continue
    seen.add(title)

    const rawLink = decodeXmlEntities(linkMatch?.[1] ?? '')
    const url = rawLink.startsWith('http')
      ? rawLink
      : `https://www.bing.com/search?q=${encodeURIComponent(title)}`

    items.push({
      rank: items.length + 1,
      title,
      url,
      hotScore: null,
      tag: items.length < 2 ? '新' : null,
    })
  }

  return items
}

async function fetchBaiduBoard(
  tab: 'realtime' | 'sports' | 'livelihood',
  sourceLabel: string,
  limit: number,
): Promise<HotNewsPayload> {
  const response = await fetch(`https://top.baidu.com/api/board?platform=wise&tab=${tab}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Referer: 'https://top.baidu.com/',
      Accept: 'application/json, text/plain, */*',
    },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Baidu HTTP ${response.status}`)

  const json = (await response.json()) as Record<string, unknown>
  const data = (json.data as Record<string, unknown> | undefined) ?? {}
  const cards = Array.isArray(data.cards) ? (data.cards as Array<Record<string, unknown>>) : []
  const firstCard = cards[0] ?? {}
  const outerContent = Array.isArray(firstCard.content)
    ? (firstCard.content as Array<Record<string, unknown>>)
    : []
  const nested = Array.isArray(outerContent[0]?.content)
    ? (outerContent[0]!.content as Array<Record<string, unknown>>)
    : outerContent

  const items: HotNewsItem[] = []
  for (const entry of nested) {
    if (items.length >= limit) break
    const title = String(entry.word ?? entry.query ?? '').trim()
    if (!title) continue

    const rawUrl = String(entry.url ?? entry.rawUrl ?? '').trim()
    const url = rawUrl.startsWith('http')
      ? rawUrl
      : `https://www.bing.com/search?q=${encodeURIComponent(title)}`
    const tagRaw = String(entry.hotTag ?? entry.labelTagName ?? '').trim()
    const tag =
      tagRaw === '1'
        ? '新'
        : tagRaw === '3'
          ? '热'
          : tagRaw === '2'
            ? '商'
            : tagRaw && tagRaw.length <= 2
              ? tagRaw
              : null

    items.push({
      rank: items.length + 1,
      title,
      url,
      hotScore: formatHotScore(entry.hotScore),
      tag: tag === '商' ? null : tag,
    })
  }

  if (items.length === 0) throw new Error(`Baidu ${tab} board empty`)

  return {
    category: tab,
    source: sourceLabel,
    updatedAt: new Date().toISOString(),
    items,
  }
}

async function fetchToutiaoHotNews(limit: number): Promise<HotNewsPayload> {
  const response = await fetch('https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc', {
    headers: {
      'User-Agent': USER_AGENT,
      Referer: 'https://www.toutiao.com/',
      Accept: 'application/json, text/plain, */*',
    },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Toutiao HTTP ${response.status}`)

  const json = (await response.json()) as Record<string, unknown>
  const list = Array.isArray(json.data) ? (json.data as Array<Record<string, unknown>>) : []

  const items: HotNewsItem[] = []
  for (const entry of list) {
    if (items.length >= limit) break
    const title = String(entry.Title ?? '').trim()
    if (!title) continue

    const rawUrl = String(entry.Url ?? '').trim()
    const url = rawUrl.startsWith('http')
      ? rawUrl
      : `https://www.bing.com/search?q=${encodeURIComponent(title)}`
    const label = String(entry.Label ?? '').trim()
    const tag = label === 'hot' ? '热' : label === 'new' ? '新' : null

    items.push({
      rank: items.length + 1,
      title,
      url,
      hotScore: formatHotScore(entry.HotValue),
      tag,
    })
  }

  if (items.length === 0) throw new Error('Toutiao hot board empty')

  return {
    category: 'realtime',
    source: '今日头条热榜',
    updatedAt: new Date().toISOString(),
    items,
  }
}

async function fetchRssCategory(
  category: 'tech' | 'world' | 'ai',
  rssUrl: string,
  sourceLabel: string,
  limit: number,
): Promise<HotNewsPayload> {
  const response = await fetch(rssUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/rss+xml, application/xml, text/xml, */*',
    },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`${sourceLabel} HTTP ${response.status}`)

  const xml = await response.text()
  const items = parseRssItems(xml, limit)
  if (items.length === 0) throw new Error(`${sourceLabel} feed empty`)

  return {
    category,
    source: sourceLabel,
    updatedAt: new Date().toISOString(),
    items,
  }
}

async function loadHotNews(
  category: HotNewsCategory,
  limit: number,
  forceRefresh: boolean,
): Promise<HotNewsPayload> {
  const now = Date.now()
  const cached = cacheMap.get(category)
  if (!forceRefresh && cached && cached.expiresAt > now && cached.payload.items.length >= limit) {
    return {
      ...cached.payload,
      items: cached.payload.items.slice(0, limit),
    }
  }

  const fetchLimit = Math.max(limit, 10)
  let payload: HotNewsPayload

  switch (category) {
    case 'tech':
      payload = await fetchRssCategory('tech', 'https://www.ithome.com/rss/', 'IT之家', fetchLimit)
      break
    case 'world':
      payload = await fetchRssCategory(
        'world',
        'https://www.chinanews.com.cn/rss/world.xml',
        '中新网国际',
        fetchLimit,
      )
      break
    case 'ai':
      try {
        payload = await fetchRssCategory('ai', 'https://www.qbitai.com/feed', '量子位 AI', fetchLimit)
      } catch {
        const techFallback = await fetchRssCategory('ai', 'https://www.ithome.com/rss/', 'IT之家 AI', 50)
        const aiRegex = /AI|人工智能|大模型|GPT|Claude|Gemini|DeepSeek|OpenAI|算力|智能体|机器人|芯片/i
        const filtered = techFallback.items
          .filter((item) => aiRegex.test(item.title))
          .slice(0, fetchLimit)
          .map((item, idx) => ({ ...item, rank: idx + 1 }))
        payload = {
          ...techFallback,
          items: filtered.length > 0 ? filtered : techFallback.items.slice(0, fetchLimit),
        }
      }
      break
    case 'sports':
      payload = await fetchBaiduBoard('sports', '百度体育', fetchLimit)
      break
    case 'livelihood':
      payload = await fetchBaiduBoard('livelihood', '百度民生', fetchLimit)
      break
    case 'realtime':
    default:
      try {
        payload = await fetchBaiduBoard('realtime', '百度热搜', fetchLimit)
      } catch {
        payload = await fetchToutiaoHotNews(fetchLimit)
      }
      break
  }

  cacheMap.set(category, {
    expiresAt: now + CACHE_TTL_MS,
    payload,
  })

  return {
    ...payload,
    items: payload.items.slice(0, limit),
  }
}

export async function serveHotNews(req: IncomingMessage, res: ServerResponse) {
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

  const rawCategory = (requestUrl.searchParams.get('category') ?? 'realtime').trim() as HotNewsCategory
  const category: HotNewsCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'realtime'
  const limitParam = Number(requestUrl.searchParams.get('limit') ?? 10)
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.round(limitParam), 1), 20) : 10
  const forceRefresh = requestUrl.searchParams.get('refresh') === '1'

  try {
    const payload = await loadHotNews(category, limit, forceRefresh)
    res.statusCode = 200
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload))
  } catch (error) {
    const message = error instanceof Error ? error.message : '无法获取热点新闻'
    console.error('[hot-news]', category, message)
    res.statusCode = 502
    res.end(JSON.stringify({ error: '暂时无法获取该分类热点，请稍后重试' }))
  }
}
