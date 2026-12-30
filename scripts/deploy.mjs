import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { precompress } from './precompress.mjs'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(rootDir, 'dist')
const targetDir = process.env.WEBPAGE_DEPLOY_DIR || '/var/www/webpage'

function run(cmd, args, opts = {}) {
  execFileSync(cmd, args, { stdio: 'inherit', cwd: rootDir, ...opts })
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
