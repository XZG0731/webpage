export type ServiceCategory = 'gateway' | 'webapp' | 'database' | 'runtime'

export type ServiceRunState = 'running' | 'degraded' | 'stopped'

export interface ServiceConfigItem {
  label: string
  value: string
  mono?: boolean
}

export interface ServiceOpsCommand {
  label: string
  command: string
}

export interface ServiceEntry {
  id: string
  name: string
  englishName: string
  category: ServiceCategory
  summary: string
  status: ServiceRunState
  statusText: string
  listenAddress: string
  port: number | null
  protocol: string
  runtime: string
  entryUrl?: string
  entryLabel?: string
  memoryMb: number | null
  latencyMs: number | null
  startedAt: string | null
  configs: ServiceConfigItem[]
  commands: ServiceOpsCommand[]
}

export interface ServicesStatusResponse {
  timestamp: string
  hostname: string
  summary: {
    total: number
    running: number
    degraded: number
    stopped: number
  }
  services: ServiceEntry[]
}
