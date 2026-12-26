/** Shared by the browser view and the Linux telemetry endpoint. */
export interface ServerHostInfo {
  hostname: string
  platform: string
  osType: string
  release: string
  architecture: string
  uptimeSeconds: number
  cpuModel: string
  cores: number
}

export interface MemoryMetrics {
  percent: number
  usedBytes: number
  totalBytes: number
  swapPercent: number | null
  swapUsedBytes: number | null
  swapTotalBytes: number | null
}

export interface DiskMetrics {
  percent: number
  usedBytes: number
  totalBytes: number
  mount: string
}

export interface LoadMetrics {
  percent: number
  one: number
  five: number
  fifteen: number
}

export interface NetworkMetrics {
  rxBytesPerSecond: number
  txBytesPerSecond: number
}

export interface ServerMetrics {
  cpuPercent: number
  memory: MemoryMetrics
  disk: DiskMetrics
  load: LoadMetrics
  network: NetworkMetrics
}

export interface ServerStatusData {
  generatedAt: string
  host: ServerHostInfo
  metrics: ServerMetrics
}
