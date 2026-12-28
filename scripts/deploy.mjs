import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(rootDir, 'dist')
const targetDir = process.env.WEBPAGE_DEPLOY_DIR || '/var/www/webpage'
const compressibleExts = new Set(['.html', '.js', '.css', '.svg', '.json'])

function run(cmd, args, opts = {}) {
  execFileSync(cmd, args, { stdio: 'inherit', cwd: rootDir, ...opts })
}

function precompress(dir) {
  let count = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      count += precompress(full)
    } else if (compressibleExts.has(path.extname(entry.name))) {
      const buf = fs.readFileSync(full)
      if (buf.length < 256) continue
      fs.writeFileSync(`${full}.gz`, zlib.gzipSync(buf, { level: 9 }))
      fs.writeFileSync(
        `${full}.zst`,
        zlib.zstdCompressSync(buf, {
          params: { [zlib.constants.ZSTD_c_compressionLevel]: 19 },
        }),
      )
      count += 1
    }
  }
  return count
}

console.log('[1/3] Running type-check and production build...')
run('npm', ['run', 'build'])

console.log('[2/3] Generating .zst and .gz precompressed assets...')
const compressedCount = precompress(distDir)
console.log(`Precompressed ${compressedCount} text assets.`)

console.log(`[3/3] Syncing dist/ to ${targetDir}...`)
run('sudo', ['mkdir', '-p', targetDir])
run('sudo', ['rsync', '-a', '--delete', `${distDir}/`, `${targetDir}/`])
run('sudo', ['chmod', '-R', 'a+rX', targetDir])
console.log('Deploy complete.')
