import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const compressibleExts = new Set(['.html', '.js', '.css', '.svg', '.json'])

function removeStaleCompressedFiles(dir) {
  let count = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      count += removeStaleCompressedFiles(full)
    } else if (entry.name.endsWith('.gz') || entry.name.endsWith('.zst')) {
      fs.unlinkSync(full)
      count += 1
    }
  }
  return count
}

function compressDirectory(dir) {
  let count = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      count += compressDirectory(full)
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

export function precompress(dir) {
  removeStaleCompressedFiles(dir)
  return compressDirectory(dir)
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const distDir = path.join(rootDir, 'dist')
  const compressedCount = precompress(distDir)
  console.log(`Precompressed ${compressedCount} text assets in ${distDir}.`)
}
