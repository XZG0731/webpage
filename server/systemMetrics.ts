import { readFileSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import os from 'node:os'
import path from 'node:path'

import { checkDatabase } from './database.ts'
import type {
  DiskMetrics,
  LoadMetrics,
  MemoryMetrics,
  NetworkMetrics,
  ServerMetrics,
  ServerStatusData,
} from '../src/types/serverStatus.ts'

interface CpuSample {
  idle: number
  total: number
}

interface NetworkCounters {
  rx: number
  tx: number
}

interface ProcMeminfo {
  totalBytes: number
  availableBytes: number
  swapTotalBytes: number
  swapFreeBytes: number
}

function clampPercent(value: number) {
  if (!Number.isFinite(value)) return 0
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10
}

function roundRate(value: number) {
  return Math.max(0, Math.round(value))
}

function readCpuSample(): CpuSample {
  let idle = 0
  let total = 0

  for (const cpu of os.cpus()) {
    const { user, nice, sys, irq, idle: cpuIdle } = cpu.times
    idle += cpuIdle
    total += user + nice + sys + irq + cpuIdle
  }

  return { idle, total }
}

let previousCpuSample = readCpuSample()

function sampleCpuPercent() {
  const current = readCpuSample()
  const totalDelta = current.total - previousCpuSample.total
  const idleDelta = current.idle - previousCpuSample.idle
  previousCpuSample = current

  if (totalDelta <= 0) return previousCpuSample.total > 0 ? clampPercent(100 - (100 * previousCpuSample.idle) / previousCpuSample.total) : 0
  return clampPercent((1 - idleDelta / totalDelta) * 100)
}

function readProcMeminfo(): ProcMeminfo | null {
  try {
    const raw = readFileSync('/proc/meminfo', 'utf8')
    const values = new Map<string, number>()

    for (const line of raw.split('\n')) {
      const match = /^([A-Za-z(]+):\s+(\d+)\s+kB/.exec(line)
      if (!match) continue
      const key = match[1]
      const value = match[2]
      if (key && value) values.set(key, Number(value))
    }

    const totalKb = values.get('MemTotal')
    if (!totalKb) return null

    const availableKb =
      values.get('MemAvailable') ??
      (values.get('MemFree') ?? 0) +
        (values.get('Buffers') ?? 0) +
        (values.get('Cached') ?? 0)
    const swapTotalKb = values.get('SwapTotal') ?? 0
    const swapFreeKb = values.get('SwapFree') ?? 0

    return {
      totalBytes: totalKb * 1024,
      availableBytes: availableKb * 1024,
      swapTotalBytes: swapTotalKb * 1024,
      swapFreeBytes: swapFreeKb * 1024,
    }
  } catch {
    // Non-Linux hosts use the portable os totals below.
    return null
  }
}

function sampleMemory(): MemoryMetrics {
  const proc = readProcMeminfo()

  if (proc) {
    const usedBytes = Math.max(0, proc.totalBytes - proc.availableBytes)
    const swapUsedBytes = Math.max(0, proc.swapTotalBytes - proc.swapFreeBytes)
    return {
      percent: clampPercent(proc.totalBytes > 0 ? (usedBytes / proc.totalBytes) * 100 : 0),
      usedBytes,
      totalBytes: proc.totalBytes,
      swapPercent:
        proc.swapTotalBytes > 0
          ? clampPercent((swapUsedBytes / proc.swapTotalBytes) * 100)
          : null,
      swapUsedBytes: proc.swapTotalBytes > 0 ? swapUsedBytes : null,
      swapTotalBytes: proc.swapTotalBytes > 0 ? proc.swapTotalBytes : null,
    }
  }

  const totalBytes = os.totalmem()
  const usedBytes = Math.max(0, totalBytes - os.freemem())
  return {
    percent: clampPercent(totalBytes > 0 ? (usedBytes / totalBytes) * 100 : 0),
    usedBytes,
    totalBytes,
    swapPercent: null,
    swapUsedBytes: null,
    swapTotalBytes: null,
  }
}

async function sampleDisk(): Promise<DiskMetrics> {
  const mount = process.platform === 'win32' ? path.parse(process.cwd()).root : '/'

  try {
    const stats = await statfs(mount)
    const blockSize = Number(stats.bsize)
    const totalBlocks = Number(stats.blocks)
    const freeBlocks = Number(stats.bfree)
    const usedBlocks = Math.max(0, totalBlocks - freeBlocks)
    const totalBytes = totalBlocks * blockSize
    const usedBytes = usedBlocks * blockSize

    return {
      percent: clampPercent(totalBlocks > 0 ? (usedBlocks / totalBlocks) * 100 : 0),
      usedBytes,
      totalBytes,
      mount,
    }
  } catch {
    return { percent: 0, usedBytes: 0, totalBytes: 0, mount }
  }
}

function readLinuxNetworkCounters(): NetworkCounters | null {
  if (process.platform !== 'linux') return null

  try {
    const raw = readFileSync('/proc/net/dev', 'utf8')
    let rx = 0
    let tx = 0
    let found = false

    for (const line of raw.split('\n').slice(2)) {
      const separator = line.indexOf(':')
      if (separator < 0) continue
      const interfaceName = line.slice(0, separator).trim()
      if (!interfaceName || interfaceName === 'lo') continue

      const fields = line.slice(separator + 1).trim().split(/\s+/)
      const received = Number(fields[0])
      const transmitted = Number(fields[8])
      if (!Number.isFinite(received) || !Number.isFinite(transmitted)) continue

      rx += received
      tx += transmitted
      found = true
    }

    return found ? { rx, tx } : null
  } catch {
    return null
  }
}

let previousNetworkCounters = readLinuxNetworkCounters()
let previousNetworkAt = Date.now()
let lastNetworkRates: NetworkMetrics = { rxBytesPerSecond: 0, txBytesPerSecond: 0 }

function sampleNetwork(): NetworkMetrics {
  const current = readLinuxNetworkCounters()
  if (!current || !previousNetworkCounters) return lastNetworkRates

  const now = Date.now()
  const elapsedSeconds = (now - previousNetworkAt) / 1000
  if (elapsedSeconds < 0.2) return lastNetworkRates

  const rxBytesPerSecond = roundRate(
    Math.max(0, current.rx - previousNetworkCounters.rx) / elapsedSeconds,
  )
  const txBytesPerSecond = roundRate(
    Math.max(0, current.tx - previousNetworkCounters.tx) / elapsedSeconds,
  )

  previousNetworkCounters = current
  previousNetworkAt = now
  lastNetworkRates = { rxBytesPerSecond, txBytesPerSecond }
  return lastNetworkRates
}

function sampleLoad(cores: number): LoadMetrics {
  const [one = 0, five = 0, fifteen = 0] = os.loadavg()
  const safeCores = Math.max(1, cores)

  return {
    percent: clampPercent((one / safeCores) * 100),
    one,
    five,
    fifteen,
  }
}

export async function collectServerStatus(): Promise<ServerStatusData> {
  const cpus = os.cpus()
  const cores = Math.max(1, cpus.length)
  const cpuModel = (cpus[0]?.model ?? 'Unknown processor').replace(/\s+/g, ' ').trim()
  const [disk, database] = await Promise.all([sampleDisk(), checkDatabase()])

  const metrics: ServerMetrics = {
    cpuPercent: sampleCpuPercent(),
    memory: sampleMemory(),
    disk,
    load: sampleLoad(cores),
    network: sampleNetwork(),
  }

  return {
    generatedAt: new Date().toISOString(),
    host: {
      hostname: os.hostname(),
      platform: os.platform(),
      osType: os.type(),
      release: os.release(),
      architecture: os.arch(),
      uptimeSeconds: os.uptime(),
      cpuModel,
      cores,
    },
    metrics,
    database,
  }
}

export async function serveServerStatus(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('X-Content-Type-Options', 'nosniff')

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  try {
    const payload = await collectServerStatus()
    res.statusCode = 200
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload))
  } catch (error) {
    console.error('Unable to collect server status', error)
    res.statusCode = 500
    res.end(JSON.stringify({ error: 'Unable to collect server status' }))
  }
}
