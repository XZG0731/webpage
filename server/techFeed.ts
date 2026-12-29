import type { IncomingMessage, ServerResponse } from 'node:http'

export type TechFeedSourceId = 'ai' | 'tech' | 'auto' | 'hn' | 'game'

export interface TechFeedItem {
  id: string
  category: TechFeedSourceId
  source: string
  title: string
  summary?: string
  url: string
  image?: string
  publishedAt?: string
  meta?: string
  tag?: string
}

export interface TechFeedPayload {
  updatedAt: string
  sources: {
    id: TechFeedSourceId
    label: string
    ok: boolean
    count: number
  }[]
  items: TechFeedItem[]
}

const CACHE_TTL_MS = 5 * 60 * 1000
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

let cachedFeed: { expiresAt: number; payload: TechFeedPayload } | null = null

function decodeXmlEntities(text: string): string {
  const unwrapped = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  const decoded = unwrapped
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
  return decoded
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanSummary(text: string): string {
  return text
    .replace(/^IT之家\s*\d+\s*月\s*\d+\s*日消息[，,：:]\s*/i, '')
    .replace(/^量子位\s*报道\s*[｜|]\s*/i, '')
    .trim()
}

// 过滤电商促销、家电数码带货、车企销量公关及软文广告
const AD_PROMO_REGEX =
  /到手价|预售价|首发价|补贴价|券后|直降|立减|满减|限时优惠|百亿补贴|国补|低至\s*\d+|官方指导价|\d+\s*[-~—]\s*\d+\s*元|\d+(?:\.\d+)?\s*万元起|\d+\s*元起|京东|天猫|淘宝|拼多多|上架|开售|预售|抢购|好价|种草|新品预告|发布会定档|吹风机|充电宝|空调|冰箱|洗衣机|系列电视|吸尘器|电饭煲|扫地机|牙刷|剃须刀|加湿器|净水器|热水器|油烟机|燃气灶|微波炉|烤箱|按摩仪|护眼灯|一机一码|免费领取|报名开启|战略合作|签约仪式|荣膺|斩获大奖|年销百万|正式下线|第\s*\d+\s*万辆|履新|助力.*发布|筑基.*经济|赋能.*升级|免费开放|两新.*政策|以旧换新|电视机/i

const AD_SUMMARY_REGEX =
  /现已在京东|京东自营|天猫旗舰店|点击购买|领券下单|到手仅需|立即抢购|官方商城|现货开售|预约抢购|广告声明|含有的对外跳转链接/i

function isSuspectedAd(title: string, summary?: string): boolean {
  if (AD_PROMO_REGEX.test(title)) return true
  if (summary && AD_SUMMARY_REGEX.test(summary)) return true
  return false
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  return `${text.slice(0, maxLen - 1).trim()}…`
}

function extractRssImage(block: string): string | undefined {
  const decoded = block
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')

  const candidates: string[] = []
  const encMatch = decoded.match(/<enclosure[^>]+url=["'](https?:\/\/[^"']+)["']/i)
  if (encMatch?.[1]) candidates.push(encMatch[1])
  const mediaMatch = decoded.match(/<media:(?:content|thumbnail)[^>]+url=["'](https?:\/\/[^"']+)["']/i)
  if (mediaMatch?.[1]) candidates.push(mediaMatch[1])
  for (const m of decoded.matchAll(/<img[^>]+src=["'](https?:\/\/[^"'\s>]+)["']/gi)) {
    if (m[1]) candidates.push(m[1])
  }

  for (const raw of candidates) {
    if (/avatar|icon|logo|emoji|pixel|tracker|1x1|hm\.baidu/i.test(raw)) continue
    return raw.replace(/^http:\/\//i, 'https://')
  }
  return undefined
}

function parseRssFeed(
  xml: string,
  category: 'ai' | 'tech' | 'auto' | 'game',
  source: string,
  limit: number,
  filterFn?: (title: string, summary: string) => boolean,
): TechFeedItem[] {
  const items: TechFeedItem[] = []
  const matches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)
  const seen = new Set<string>()

  for (const match of matches) {
    if (items.length >= limit) break
    const block = match[1] ?? ''
    const title = decodeXmlEntities(block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
    if (!title || seen.has(title)) continue

    const rawDesc = decodeXmlEntities(
      block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? '',
    )
    if (isSuspectedAd(title, rawDesc)) continue
    if (filterFn && !filterFn(title, rawDesc)) continue

    seen.add(title)
    const desc = cleanSummary(rawDesc)
    const rawLink = decodeXmlEntities(block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? '')
    const pubDate = decodeXmlEntities(
      block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '',
    )

    const url = rawLink.startsWith('http')
      ? rawLink
      : `https://www.bing.com/search?q=${encodeURIComponent(title)}`
    const image = extractRssImage(block)

    items.push({
      id: `${category}-${items.length}-${title.slice(0, 16)}`,
      category,
      source,
      title,
      summary: desc ? truncateText(desc, 130) : undefined,
      url,
      image,
      publishedAt: pubDate || undefined,
      tag:
        items.length < 2
          ? 'HOT'
          : category === 'ai'
            ? 'AI'
            : category === 'auto'
              ? 'AUTO'
              : category === 'game'
                ? 'GAME'
                : 'TECH',
    })
  }

  return items
}

const AUTO_TOPIC_REGEX =
  /汽车|新能源|电动车|智驾|自动驾驶|特斯拉|Tesla|比亚迪|BYD|小米汽车|SU7|YU7|理想|蔚来|NIO|小鹏|XPeng|问界|鸿蒙智行|极氪|Zeekr|阿维塔|零跑|奇瑞|吉利|长城|宝马|奔驰|奥迪|保时捷|丰田|本田|大众|仰望|方程豹|腾势|尊界|智界|享界|尚界|车企|动力电池|固态电池|激光雷达|超充|换电|SUV|MPV|轿跑|纯电|混动|增程|纽北|赛车/i

async function fetchItHomeXml(): Promise<string> {
  const res = await fetch('https://www.ithome.com/rss/', {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`ITHome HTTP ${res.status}`)
  return res.text()
}

async function fetchCnEvPostAuto(limit: number): Promise<TechFeedItem[]> {
  try {
    const res = await fetch('https://cnevpost.com/feed/', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    const xml = await res.text()
    return parseRssFeed(xml, 'auto', 'CnEVPost 汽车', limit).map((item, idx) => ({
      ...item,
      id: `auto-cnev-${idx}-${item.title.slice(0, 14)}`,
      tag: idx === 0 ? 'EV' : 'AUTO',
    }))
  } catch {
    return []
  }
}

async function fetchAutoNews(itHomeXml: string | null, limit: number): Promise<TechFeedItem[]> {
  const cnItems = itHomeXml
    ? parseRssFeed(itHomeXml, 'auto', 'IT之家 汽车', limit, (title) => AUTO_TOPIC_REGEX.test(title))
    : []
  if (cnItems.length >= limit) return cnItems.slice(0, limit)
  const globalItems = await fetchCnEvPostAuto(limit - cnItems.length)
  return [...cnItems, ...globalItems].slice(0, limit)
}

async function fetchQbitAi(limit: number): Promise<TechFeedItem[]> {
  try {
    const res = await fetch('https://www.qbitai.com/feed', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`QbitAI HTTP ${res.status}`)
    const xml = await res.text()
    const items = parseRssFeed(xml, 'ai', '量子位 AI', limit)
    if (items.length > 0) return items
  } catch {
    // fallback to IT之家 filtered for AI
  }

  const res = await fetch('https://www.ithome.com/rss/', {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`ITHome AI fallback HTTP ${res.status}`)
  const xml = await res.text()
  const all = parseRssFeed(xml, 'ai', 'IT之家 AI', 45)
  const aiRegex = /AI|人工智能|大模型|GPT|Claude|Gemini|DeepSeek|OpenAI|算力|智能体|机器人|芯片|英伟达|NVIDIA/i
  const filtered = all.filter((item) => aiRegex.test(item.title))
  return (filtered.length > 0 ? filtered : all).slice(0, limit)
}

async function fetchItHomeTech(itHomeXml: string | null, limit: number): Promise<TechFeedItem[]> {
  const xml = itHomeXml ?? (await fetchItHomeXml())
  return parseRssFeed(xml, 'tech', 'IT之家', limit, (title) => !AUTO_TOPIC_REGEX.test(title))
}

async function fetchHackerNews(limit: number): Promise<TechFeedItem[]> {
  const res = await fetch(
    `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=${limit}`,
    {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    },
  )
  if (!res.ok) throw new Error(`HN HTTP ${res.status}`)
  const json = (await res.json()) as { hits?: Array<Record<string, unknown>> }
  const hits = Array.isArray(json.hits) ? json.hits : []

  const items: TechFeedItem[] = []
  for (const hit of hits) {
    const title = String(hit.title ?? '').trim()
    if (!title) continue
    const objectId = String(hit.objectID ?? items.length)
    const rawUrl = String(hit.url ?? '').trim()
    const url = rawUrl.startsWith('http')
      ? rawUrl
      : `https://news.ycombinator.com/item?id=${encodeURIComponent(objectId)}`
    const points = Number(hit.points ?? 0)
    const comments = Number(hit.num_comments ?? 0)
    const createdAt = String(hit.created_at ?? '')

    items.push({
      id: `hn-${objectId}`,
      category: 'hn',
      source: 'Hacker News',
      title,
      url,
      publishedAt: createdAt || undefined,
      meta: `${points} pts · ${comments} comments`,
      tag: points >= 200 ? 'TRENDING' : 'GEEK',
    })
  }
  return items
}

async function fetchGameNews(limit: number): Promise<TechFeedItem[]> {
  const half = Math.ceil(limit / 2)
  const [gcoresRes, yystvRes] = await Promise.allSettled([
    fetch('https://www.gcores.com/rss', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' },
      signal: AbortSignal.timeout(8000),
    }).then(async (r) => {
      if (!r.ok) throw new Error(`GCORES HTTP ${r.status}`)
      return parseRssFeed(await r.text(), 'game', '机核 GCORES', half + 2)
    }),
    fetch('https://www.yystv.cn/rss/feed', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' },
      signal: AbortSignal.timeout(8000),
    }).then(async (r) => {
      if (!r.ok) throw new Error(`YYStv HTTP ${r.status}`)
      return parseRssFeed(await r.text(), 'game', '游研社', half + 2)
    }),
  ])

  const gcores = gcoresRes.status === 'fulfilled' ? gcoresRes.value : []
  const yystv = yystvRes.status === 'fulfilled' ? yystvRes.value : []

  // Interleave GCORES and YYStv so both gaming sources appear evenly on page 1
  const merged: TechFeedItem[] = []
  const maxLen = Math.max(gcores.length, yystv.length)
  for (let i = 0; i < maxLen && merged.length < limit; i++) {
    if (gcores[i] && merged.length < limit) {
      merged.push({ ...gcores[i]!, id: `game-gcores-${i}` })
    }
    if (yystv[i] && merged.length < limit) {
      merged.push({ ...yystv[i]!, id: `game-yystv-${i}` })
    }
  }
  return merged
}

async function loadTechFeed(forceRefresh: boolean): Promise<TechFeedPayload> {
  const now = Date.now()
  if (!forceRefresh && cachedFeed && cachedFeed.expiresAt > now) {
    return cachedFeed.payload
  }

  const itHomeXml = await fetchItHomeXml().catch(() => null)

  const [aiRes, techRes, autoRes, hnRes, gameRes] = await Promise.allSettled([
    fetchQbitAi(12),
    fetchItHomeTech(itHomeXml, 12),
    fetchAutoNews(itHomeXml, 12),
    fetchHackerNews(12),
    fetchGameNews(12),
  ])

  const aiItems = aiRes.status === 'fulfilled' ? aiRes.value : []
  const techItems = techRes.status === 'fulfilled' ? techRes.value : []
  const autoItems = autoRes.status === 'fulfilled' ? autoRes.value : []
  const hnItems = hnRes.status === 'fulfilled' ? hnRes.value : []
  const gameItems = gameRes.status === 'fulfilled' ? gameRes.value : []

  // Interleave categories so "全部情报" page 1 immediately showcases rich photo coverage across tech, auto, game & AI
  const interleaved: TechFeedItem[] = []
  const buckets = [techItems, autoItems, gameItems, aiItems, hnItems]
  const maxLen = Math.max(...buckets.map((b) => b.length))
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      if (bucket[i]) interleaved.push(bucket[i]!)
    }
  }

  const payload: TechFeedPayload = {
    updatedAt: new Date().toISOString(),
    sources: [
      { id: 'ai', label: 'AI 前沿', ok: aiItems.length > 0, count: aiItems.length },
      { id: 'tech', label: '科技快讯', ok: techItems.length > 0, count: techItems.length },
      { id: 'auto', label: '汽车智驾', ok: autoItems.length > 0, count: autoItems.length },
      { id: 'hn', label: 'Hacker News', ok: hnItems.length > 0, count: hnItems.length },
      { id: 'game', label: '游戏资讯', ok: gameItems.length > 0, count: gameItems.length },
    ],
    items: interleaved,
  }

  if (payload.items.length > 0) {
    cachedFeed = {
      expiresAt: now + CACHE_TTL_MS,
      payload,
    }
  }

  return payload
}

export async function serveTechFeed(req: IncomingMessage, res: ServerResponse) {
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
    const payload = await loadTechFeed(forceRefresh)
    res.statusCode = 200
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to fetch tech feed'
    console.error('[tech-feed]', message)
    res.statusCode = 502
    res.end(JSON.stringify({ error: '暂时无法获取最新科技与 AI 资讯，请稍后重试' }))
  }
}
