#!/usr/bin/env node
import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUTPUT_PATH = path.resolve(__dirname, '../server/data/deals.json')
const LOCAL_PROXY = process.env.DEALS_PROXY || process.env.HTTPS_PROXY || 'http://127.0.0.1:7897'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/**
 * Fetch a URL using curl (direct first, optional fallback through local proxy).
 */
async function fetchText(url, { preferProxy = false, timeoutSec = 8 } = {}) {
  const runCurl = async (useProxy) => {
    const args = ['-sS', '-L', '--max-time', String(timeoutSec), '-A', USER_AGENT]
    if (useProxy) {
      args.push('-x', LOCAL_PROXY)
    } else {
      args.push('--noproxy', '*')
    }
    args.push(url)
    const { stdout } = await execFileAsync('curl', args, { maxBuffer: 4 * 1024 * 1024 })
    return stdout
  }

  try {
    return await runCurl(preferProxy)
  } catch {
    return await runCurl(!preferProxy)
  }
}

function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseRssItems(xml) {
  const items = []
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi
  let match
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1] || ''
    const title = decodeXmlEntities((block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')
    const link = decodeXmlEntities((block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '')
    const pubDateRaw = decodeXmlEntities(
      (block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '',
    )
    const ts = pubDateRaw ? Date.parse(pubDateRaw) : Date.now()
    if (title && link && /^https?:\/\//i.test(link)) {
      items.push({
        title,
        url: link,
        publishedAt: Number.isFinite(ts) ? ts : Date.now(),
      })
    }
  }
  return items
}

function classifyDealTag(title) {
  if (/麦当劳|肯德基|星巴克|瑞幸|美团|饿了么|外卖|奶茶|咖啡|鸡腿|吃|汉堡/.test(title)) {
    return '美食红包'
  }
  if (/银行|中行|工行|建行|农行|招行|微信立减|支付宝|云闪付|数币|数字人民币|港卡|信用卡/.test(title)) {
    return '银行立减'
  }
  if (/网盘|会员|VIP|话费|流量|宽带|鸡蛋|白嫖|签到|券/.test(title)) {
    return '生活福利'
  }
  if (/Epic|Steam|游戏|喜加一|免费领/.test(title)) {
    return '喜加一'
  }
  if (/降价|直降|国补|补贴|史低|秒杀|特惠|优惠/.test(title)) {
    return '数码特惠'
  }
  return '精选羊毛'
}

async function fetchV2exDeals() {
  const raw = await fetchText('https://www.v2ex.com/api/topics/show.json?node_name=deals', {
    preferProxy: true,
    timeoutSec: 8,
  })
  const list = JSON.parse(raw)
  if (!Array.isArray(list)) return []
  return list
    .filter((it) => it && it.title && it.url)
    .slice(0, 14)
    .map((it) => ({
      id: `v2ex-${it.id}`,
      title: String(it.title).trim(),
      url: String(it.url).trim(),
      source: 'V2EX 优惠',
      tag: classifyDealTag(String(it.title)),
      publishedAt: (Number(it.created) || Math.floor(Date.now() / 1000)) * 1000,
    }))
}

async function fetchEpicFreeGames() {
  const raw = await fetchText(
    'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=zh-CN&country=CN&allowCountries=CN',
    { preferProxy: false, timeoutSec: 8 },
  )
  const json = JSON.parse(raw)
  const elements = json?.data?.Catalog?.searchStore?.elements ?? []
  const now = Date.now()
  const results = []
  for (const el of elements) {
    const discountPrice = el?.price?.totalPrice?.discountPrice
    const originalPrice = el?.price?.totalPrice?.originalPrice
    const title = String(el?.title || '').trim()
    if (!title || discountPrice !== 0) continue
    const rawSlug =
      el?.catalogNs?.mappings?.[0]?.pageSlug ||
      el?.productSlug ||
      el?.urlSlug ||
      ''
    const slug = typeof rawSlug === 'string' && /^[a-z0-9][a-z0-9\-/]*$/i.test(rawSlug) ? rawSlug : ''
    const url = slug
      ? `https://store.epicgames.com/zh-CN/p/${slug.replace(/\/home$/, '')}`
      : 'https://store.epicgames.com/zh-CN/free-games'
    const label = originalPrice > 0 ? `Epic 免费领：${title}` : `Epic 限免活动：${title}`
    results.push({
      id: `epic-${el.id || title}`,
      title: label,
      url,
      source: 'Epic 限免',
      tag: '喜加一',
      publishedAt: now - 60_000,
    })
  }
  return results.slice(0, 4)
}

async function fetchFulibaDeals() {
  const xml = await fetchText('https://fuliba2023.net/feed', {
    preferProxy: false,
    timeoutSec: 8,
  })
  const items = parseRssItems(xml)
  const dealRe = /羊毛|立减|红包|免费|限免|福利|优惠|券|白嫖|线报|活动|会员|话费|外卖|补贴|秒杀|特惠|返现/
  return items
    .filter((it) => dealRe.test(it.title))
    .slice(0, 8)
    .map((it, idx) => ({
      id: `fuliba-${idx}-${it.publishedAt}`,
      title: it.title,
      url: it.url,
      source: '福利吧',
      tag: classifyDealTag(it.title),
      publishedAt: it.publishedAt,
    }))
}

async function fetchIthomeDeals() {
  const xml = await fetchText('https://www.ithome.com/rss/', {
    preferProxy: false,
    timeoutSec: 8,
  })
  const items = parseRssItems(xml)
  const strictRe = /立减|红包|国补|补贴|免费领|限免|优惠券|白嫖|羊毛|直降|降价|史低|秒杀|特惠|返现|满减/
  return items
    .filter((it) => strictRe.test(it.title))
    .slice(0, 6)
    .map((it, idx) => ({
      id: `ithome-${idx}-${it.publishedAt}`,
      title: it.title,
      url: it.url,
      source: 'IT之家优惠',
      tag: classifyDealTag(it.title),
      publishedAt: it.publishedAt,
    }))
}

export async function collectDeals({ writeDisk = true } = {}) {
  const collectors = [
    { name: 'V2EX 优惠', fn: fetchV2exDeals },
    { name: 'Epic 限免', fn: fetchEpicFreeGames },
    { name: '福利吧', fn: fetchFulibaDeals },
    { name: 'IT之家优惠', fn: fetchIthomeDeals },
  ]

  const settled = await Promise.allSettled(collectors.map((c) => c.fn()))
  const merged = []
  const activeSources = []

  settled.forEach((res, idx) => {
    const name = collectors[idx].name
    if (res.status === 'fulfilled' && Array.isArray(res.value) && res.value.length > 0) {
      activeSources.push(name)
      merged.push(...res.value)
    }
  })

  // Deduplicate by normalized title or URL
  const seen = new Set()
  const deduped = []
  for (const item of merged) {
    const key = item.url.replace(/\/$/, '').toLowerCase()
    const titleKey = item.title.replace(/\s+/g, '').slice(0, 26).toLowerCase()
    if (seen.has(key) || seen.has(titleKey)) continue
    seen.add(key)
    seen.add(titleKey)
    deduped.push(item)
  }

  deduped.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0))

  const payload = {
    updatedAt: new Date().toISOString(),
    sources: activeSources,
    total: deduped.length,
    items: deduped.slice(0, 24),
  }

  if (writeDisk) {
    await mkdir(path.dirname(OUTPUT_PATH), { recursive: true })
    await writeFile(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf-8')
  }

  return payload
}

// Direct CLI execution
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  collectDeals({ writeDisk: true })
    .then((data) => {
      console.log(
        `[collect-deals] Collected ${data.items.length} deals from [${data.sources.join(', ')}] -> ${OUTPUT_PATH}`,
      )
    })
    .catch((err) => {
      console.error('[collect-deals] Failed:', err)
      process.exitCode = 1
    })
}
