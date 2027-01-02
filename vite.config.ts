import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

import { serveAiAgent } from './server/aiAgent.ts'
import { serveDatabaseStatus } from './server/database.ts'
import { serveHotNews } from './server/hotNews.ts'
import { serveLifeDeals } from './server/lifeDeals.ts'
import { serveQqMusic } from './server/qqMusic.ts'
import { serveServicesStatus } from './server/servicesStatus.ts'
import { serveServerStatus } from './server/systemMetrics.ts'
import { serveTechFeed } from './server/techFeed.ts'
import { serveWorldNews } from './server/worldNews.ts'

function serverStatusApi(): Plugin {
  return {
    name: 'server-status-api',
    configureServer(server) {
      server.middlewares.use('/api/server-status', (req, res) => {
        void serveServerStatus(req, res)
      })
      server.middlewares.use('/api/database-status', (req, res) => {
        void serveDatabaseStatus(req, res)
      })
      server.middlewares.use('/api/qqmusic', (req, res) => {
        void serveQqMusic(req, res)
      })
      server.middlewares.use('/api/hot-news', (req, res) => {
        void serveHotNews(req, res)
      })
      server.middlewares.use('/api/life-deals', (req, res) => {
        void serveLifeDeals(req, res)
      })
      server.middlewares.use('/api/tech-feed', (req, res) => {
        void serveTechFeed(req, res)
      })
      server.middlewares.use('/api/world-news', (req, res) => {
        void serveWorldNews(req, res)
      })
      server.middlewares.use('/api/services-status', (req, res) => {
        void serveServicesStatus(req, res)
      })
      server.middlewares.use('/api/agent', (req, res) => {
        void serveAiAgent(req, res)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/server-status', (req, res) => {
        void serveServerStatus(req, res)
      })
      server.middlewares.use('/api/database-status', (req, res) => {
        void serveDatabaseStatus(req, res)
      })
      server.middlewares.use('/api/qqmusic', (req, res) => {
        void serveQqMusic(req, res)
      })
      server.middlewares.use('/api/hot-news', (req, res) => {
        void serveHotNews(req, res)
      })
      server.middlewares.use('/api/life-deals', (req, res) => {
        void serveLifeDeals(req, res)
      })
      server.middlewares.use('/api/tech-feed', (req, res) => {
        void serveTechFeed(req, res)
      })
      server.middlewares.use('/api/world-news', (req, res) => {
        void serveWorldNews(req, res)
      })
      server.middlewares.use('/api/services-status', (req, res) => {
        void serveServicesStatus(req, res)
      })
      server.middlewares.use('/api/agent', (req, res) => {
        void serveAiAgent(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // 相对资源路径，配合 hash 路由后可直接部署到 GitHub Pages 等子目录。
  base: './',
  plugins: [
    vue(),
    ...(command === 'serve' ? [vueDevTools()] : []),
    serverStatusApi(),
  ],
  server: {
    watch: {
      // 忽略浏览器调试配置、临时缓存等 .tmp-* 目录，避免被锁定时报 EBUSY
      ignored: ['**/.tmp-*'],
    },
  },
  build: {
    target: 'es2020',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
