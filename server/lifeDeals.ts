import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// @ts-expect-error ESM script module without separate .d.ts
import { collectDeals } from '../scripts/collect-deals.mjs'

interface LifeDealItem {
  id: string
  title: string
  url: string
  source: string
  tag: string
  publishedAt: number
}

interface LifeDealsPayload {
  updatedAt: string
  sources: string[]
  total: number
  items: LifeDealItem[]
}

const serverDir = path.dirname(fileURLToPath(import.meta.url))
const CACHE_FILE = path.resolve(serverDir, 'data/deals.json')
const CACHE_TTL_MS = 30 * 60 * 1000

let memoryCache: LifeDealsPayload | null = null
let inflight: Promise<LifeDealsPayload> | null = null

async function readDiskCache(): Promise<LifeDealsPayload | null> {
  try {
    const raw = await readFile(CACHE_FILE, 'utf-8')
    const parsed = JSON.parse(raw) as LifeDealsPayload
    if (parsed && Array.isArray(parsed.items)) {
      return parsed
    }
  } catch {
    // Missing or unreadable cache file
  }
  return null
}

function isFresh(payload: LifeDealsPayload | null): boolean {
  if (!payload || !payload.updatedAt || payload.items.length === 0) return false
  const updatedMs = Date.parse(payload.updatedAt)
  return Number.isFinite(updatedMs) && Date.now() - updatedMs < CACHE_TTL_MS
}

async function getLifeDeals(forceRefresh: boolean): Promise<LifeDealsPayload> {
  if (!forceRefresh) {
    if (isFresh(memoryCache)) return memoryCache!
    const disk = await readDiskCache()
    if (disk) {
      memoryCache = disk
      if (isFresh(disk)) return disk
    }
  }

  if (!inflight) {
    inflight = (collectDeals({ writeDisk: true }) as Promise<LifeDealsPayload>)
      .then((fresh) => {
        if (fresh.items.length > 0) {
          memoryCache = fresh
          return fresh
        }
        return memoryCache ?? fresh
      })
      .finally(() => {
        inflight = null
      })
  }

  return inflight
}

export async function serveLifeDeals(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  let forceRefresh = false
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    forceRefresh = url.searchParams.get('refresh') === '1'
  } catch {
    // Ignore URL parse error
  }

  try {
    const data = await getLifeDeals(forceRefresh)
    const body = JSON.stringify(data)
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to collect deals'
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: message }))
  }
}
