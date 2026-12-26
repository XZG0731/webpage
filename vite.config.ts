import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

import { serveServerStatus } from './server/systemMetrics.ts'

function serverStatusApi(): Plugin {
  return {
    name: 'server-status-api',
    configureServer(server) {
      server.middlewares.use('/api/server-status', (req, res) => {
        void serveServerStatus(req, res)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/server-status', (req, res) => {
        void serveServerStatus(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // 相对资源路径，配合 hash 路由后可直接部署到 GitHub Pages 等子目录。
  base: './',
  plugins: [
    vue(),
    vueDevTools(),
    serverStatusApi(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
