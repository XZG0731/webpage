import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { serveAiAgent } from './aiAgent.ts'
import { closeDatabase, serveDatabaseStatus } from './database.ts'
import { serveHotNews } from './hotNews.ts'
import { serveLifeDeals } from './lifeDeals.ts'
import { serveQqMusic } from './qqMusic.ts'
import { serveServicesStatus } from './servicesStatus.ts'
import { serveServerStatus } from './systemMetrics.ts'
import { serveTechFeed } from './techFeed.ts'
import { serveWorldNews } from './worldNews.ts'

const serverDirectory = path.dirname(fileURLToPath(import.meta.url))
const distDirectory = path.resolve(serverDirectory, '../dist')
const port = Number(process.env.PORT ?? 8787)
const host = process.env.HOST ?? '0.0.0.0'

const mimeTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

function resolveStaticFile(pathname: string) {
  const requestedPath = pathname === '/' ? '/index.html' : pathname
  const filePath = path.resolve(distDirectory, `.${requestedPath}`)
  const insideDist =
    filePath === distDirectory || filePath.startsWith(`${distDirectory}${path.sep}`)
  return insideDist ? filePath : null
}

const server = createServer(async (req, res) => {
  let requestUrl: URL
  try {
    requestUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Bad request')
    return
  }

  if (requestUrl.pathname === '/api/server-status') {
    await serveServerStatus(req, res)
    return
  }

  if (requestUrl.pathname === '/api/database-status') {
    await serveDatabaseStatus(req, res)
    return
  }

  if (requestUrl.pathname === '/api/qqmusic' || requestUrl.pathname.startsWith('/api/qqmusic/')) {
    await serveQqMusic(req, res)
    return
  }

  if (requestUrl.pathname === '/api/hot-news') {
    await serveHotNews(req, res)
    return
  }

  if (requestUrl.pathname === '/api/life-deals') {
    await serveLifeDeals(req, res)
    return
  }

  if (requestUrl.pathname === '/api/tech-feed') {
    await serveTechFeed(req, res)
    return
  }

  if (requestUrl.pathname === '/api/world-news') {
    await serveWorldNews(req, res)
    return
  }

  if (requestUrl.pathname === '/api/services-status') {
    await serveServicesStatus(req, res)
    return
  }

  if (requestUrl.pathname === '/api/agent' || requestUrl.pathname.startsWith('/api/agent/')) {
    await serveAiAgent(req, res)
    return
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Method not allowed')
    return
  }

  let pathname: string
  try {
    pathname = decodeURIComponent(requestUrl.pathname)
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Bad request')
    return
  }

  const filePath = resolveStaticFile(pathname)
  if (!filePath) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Forbidden')
    return
  }

  try {
    const contents = await readFile(filePath)
    const contentType = mimeTypes[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream'
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': contents.byteLength,
      'Cache-Control': pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : contents)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'EISDIR') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not found. Run `npm run build` first if the dist directory is missing.')
      return
    }

    console.error('Unable to serve static file', error)
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Internal server error')
  }
})

server.listen(port, host, () => {
  console.log(`Server monitor is available at http://localhost:${port}/#/monitor`)
  console.log(`Metrics endpoint: http://localhost:${port}/api/server-status`)
})

function closeServer() {
  server.close(() => {
    void closeDatabase()
      .catch(() => undefined)
      .finally(() => process.exit(0))
  })
}

process.on('SIGINT', closeServer)
process.on('SIGTERM', closeServer)
