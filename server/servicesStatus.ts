import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import net from 'node:net'
import os from 'node:os'
import { promisify } from 'node:util'

import type {
  ServiceCategory,
  ServiceConfigItem,
  ServiceEntry,
  ServiceOpsCommand,
  ServiceRunState,
  ServicesStatusResponse,
} from '../src/types/servicesStatus.ts'

const execFileAsync = promisify(execFile)

interface ServiceSpec {
  id: string
  name: string
  englishName: string
  category: ServiceCategory
  summary: string
  listenAddress: string
  port: number | null
  protocol: string
  runtime: string
  systemdUnit?: string
  probeHost?: string
  probePort?: number
  staticPath?: string
  entryUrl?: string
  entryLabel?: string
  configs: ServiceConfigItem[]
  commands: ServiceOpsCommand[]
}

interface SystemdProbe {
  active: boolean
  subState: string | null
  memoryMb: number | null
  startedAt: string | null
}

const SERVICE_SPECS: readonly ServiceSpec[] = [
  {
    id: 'caddy',
    name: 'Caddy 反向代理网关',
    englishName: 'Caddy Reverse Proxy & TLS',
    category: 'gateway',
    summary: '统一 HTTPS 入口网关，负责自动 ACME 证书签发、HTTP/2、预压缩静态直出与多服务反代路由。',
    listenAddress: '*:80 / *:443 / *:27088',
    port: 27088,
    protocol: 'HTTPS / HTTP/2',
    runtime: 'systemd · caddy.service',
    systemdUnit: 'caddy.service',
    probeHost: '127.0.0.1',
    probePort: 27088,
    entryUrl: 'https://cn.xxyxz.top:27088/webpage/',
    entryLabel: '访问主站入口',
    configs: [
      { label: '主配置文件', value: '/etc/caddy/Caddyfile', mono: true },
      { label: '域名站点配置', value: '/etc/caddy/acli.d/sites/webpage-domain.caddy', mono: true },
      { label: '高端口聚合配置', value: '/etc/caddy/acli.d/sites/hermes-webui.caddy', mono: true },
      { label: '静态压缩与缓存', value: 'precompressed zstd/gzip · /assets/* 1年 immutable' },
      { label: 'TLS 协议', value: 'ACME 自动签发 · HTTP/1.1 & HTTP/2' },
    ],
    commands: [
      { label: '校验配置', command: 'sudo caddy validate --config /etc/caddy/Caddyfile' },
      { label: '重启 Caddy', command: 'sudo systemctl restart caddy.service' },
      { label: '查看日志', command: 'sudo journalctl -u caddy.service -n 50 --no-pager' },
    ],
  },
  {
    id: 'qinglong',
    name: '青龙面板',
    englishName: 'Qinglong Task Scheduler',
    category: 'webapp',
    summary: '基于 Docker 运行的定时任务与脚本自动化管理面板，通过 Caddy 反向代理对外提供服务。',
    listenAddress: '127.0.0.1:5700',
    port: 5700,
    protocol: 'HTTP (Caddy 反代)',
    runtime: 'Docker · whyour/qinglong:latest',
    probeHost: '127.0.0.1',
    probePort: 5700,
    entryUrl: 'https://106.53.71.169:27088/qinglong/',
    entryLabel: '打开青龙面板',
    configs: [
      { label: '容器名称 / 镜像', value: 'qinglong · whyour/qinglong:latest', mono: true },
      { label: '公网路由', value: 'https://106.53.71.169:27088/qinglong/', mono: true },
      { label: '本机映射端口', value: '127.0.0.1:5700 -> 5700/tcp', mono: true },
      { label: '访问策略', value: '仅绑定本机回环，由 Caddy 27088 端口 TLS 代理' },
    ],
    commands: [
      { label: '查看容器状态', command: 'docker ps --filter name=qinglong' },
      { label: '查看实时日志', command: 'docker logs -f --tail 100 qinglong' },
      { label: '重启容器', command: 'docker restart qinglong' },
    ],
  },
  {
    id: 'redis',
    name: 'Redis 内存缓存',
    englishName: 'Redis In-Memory Store',
    category: 'database',
    summary: '高性能键值内存数据库与缓存服务，仅监听本机回环地址，供站内服务低延迟读写。',
    listenAddress: '127.0.0.1:6379 / [::1]:6379',
    port: 6379,
    protocol: 'RESP / TCP',
    runtime: 'systemd · redis-server.service',
    systemdUnit: 'redis-server.service',
    probeHost: '127.0.0.1',
    probePort: 6379,
    configs: [
      { label: '配置文件', value: '/etc/redis/redis.conf', mono: true },
      { label: '监听地址', value: '127.0.0.1:6379（仅本机可访问）', mono: true },
      { label: '服务单元', value: 'redis-server.service', mono: true },
      { label: '网络隔离', value: '未暴露公网端口，保障缓存安全' },
    ],
    commands: [
      { label: '连通测试', command: 'redis-cli ping' },
      { label: '查看内存统计', command: 'redis-cli info memory | head -n 20' },
      { label: '服务状态', command: 'sudo systemctl status redis-server.service --no-pager' },
    ],
  },
  {
    id: 'mysql',
    name: 'MySQL 数据库',
    englishName: 'MySQL Community Server',
    category: 'database',
    summary: '关系型数据库服务，承载本站应用数据库 app_db，并为监控面板提供实时连接与指标检测。',
    listenAddress: '127.0.0.1:3306 / 127.0.0.1:33060',
    port: 3306,
    protocol: 'MySQL / X Protocol',
    runtime: 'systemd · mysql.service',
    systemdUnit: 'mysql.service',
    probeHost: '127.0.0.1',
    probePort: 3306,
    entryUrl: '#/monitor',
    entryLabel: '查看数据库监控',
    configs: [
      { label: '配置文件', value: '/etc/mysql/mysql.conf.d/mysqld.cnf', mono: true },
      { label: '应用库名', value: 'app_db', mono: true },
      { label: '默认端口', value: '3306 (SQL) · 33060 (X Protocol)', mono: true },
      { label: '备份脚本', value: '/home/ubuntu/workspace/web/export_db.sh', mono: true },
    ],
    commands: [
      { label: '服务状态', command: 'sudo systemctl status mysql.service --no-pager' },
      { label: '导出数据库', command: '/home/ubuntu/workspace/web/export_db.sh' },
      { label: '查看错误日志', command: 'sudo tail -n 50 /var/log/mysql/error.log' },
    ],
  },
  {
    id: 'webpage-api',
    name: 'Webpage 站点与 API 服务',
    englishName: 'Webpage Static + Node API',
    category: 'webapp',
    summary: '本站前端静态资源由 Caddy 从 /var/www/webpage 直出，后端监控、热搜与音乐接口由纯 Node 轻量进程承载。',
    listenAddress: '127.0.0.1:4173',
    port: 4173,
    protocol: 'HTTP / JSON API',
    runtime: 'systemd · webpage-preview.service (Node 24)',
    systemdUnit: 'webpage-preview.service',
    probeHost: '127.0.0.1',
    probePort: 4173,
    entryUrl: '#/monitor',
    entryLabel: '打开状态监控',
    configs: [
      { label: '静态发布目录', value: '/var/www/webpage', mono: true },
      { label: '项目源码目录', value: '/home/ubuntu/workspace/web/webpage', mono: true },
      { label: '后端入口', value: 'server/monitor-server.ts (Node 24 原生 TS)', mono: true },
      { label: 'API 路由', value: '/webpage/api/{server-status,database-status,hot-news,qqmusic,services-status}', mono: true },
    ],
    commands: [
      { label: '一键构建发布', command: 'cd /home/ubuntu/workspace/web/webpage && npm run deploy' },
      { label: '重启 API 服务', command: 'sudo systemctl restart webpage-preview.service' },
      { label: '查看服务日志', command: 'sudo journalctl -u webpage-preview.service -n 50 --no-pager' },
    ],
  },
  {
    id: 'it-tools',
    name: 'IT-Tools 开发者工具箱',
    englishName: 'IT-Tools Static Suite',
    category: 'webapp',
    summary: '自托管的常用开发者在线工具集合（编解码、加解密、正则、网络换算等），由 Caddy 直出并启用基础认证保护。',
    listenAddress: 'Caddy 静态直出 (/it-tools/)',
    port: 27088,
    protocol: 'HTTPS + Basic Auth',
    runtime: 'Caddy file_server · /var/www/it-tools',
    staticPath: '/var/www/it-tools',
    entryUrl: 'https://106.53.71.169:27088/it-tools/',
    entryLabel: '打开 IT-Tools',
    configs: [
      { label: '静态目录', value: '/var/www/it-tools', mono: true },
      { label: '公网入口', value: 'https://106.53.71.169:27088/it-tools/', mono: true },
      { label: '访问保护', value: 'Caddy Basic Auth 认证' },
    ],
    commands: [
      { label: '检查目录文件', command: 'ls -la /var/www/it-tools' },
    ],
  },
  {
    id: 'agy-hub',
    name: 'Antigravity Web Hub',
    englishName: 'Antigravity CLI Web Hub',
    category: 'webapp',
    summary: 'AI 编程助手 Web 控制台，监听本机 4400 端口，由 Caddy 施加 Basic Auth 与启动 Token 双重保护。',
    listenAddress: '127.0.0.1:4400',
    port: 4400,
    protocol: 'HTTPS + Basic Auth',
    runtime: 'systemd · agy-hub.service',
    systemdUnit: 'agy-hub.service',
    probeHost: '127.0.0.1',
    probePort: 4400,
    configs: [
      { label: '服务单元', value: '/etc/systemd/system/agy-hub.service', mono: true },
      { label: '本机端口', value: '127.0.0.1:4400', mono: true },
      { label: '日志文件', value: '/home/ubuntu/workspace/web/agy-hub.log', mono: true },
      { label: '访问保护', value: 'Caddy Basic Auth + URL Fragment Token' },
    ],
    commands: [
      { label: '查看状态', command: 'sudo systemctl status agy-hub.service --no-pager' },
      { label: '查看日志', command: 'tail -n 50 /home/ubuntu/workspace/web/agy-hub.log' },
    ],
  },
  {
    id: 'docker',
    name: 'Docker 容器引擎',
    englishName: 'Docker Engine',
    category: 'runtime',
    summary: '服务器容器运行时，负责托管青龙面板等容器化应用并管理隔离网络与健康检查。',
    listenAddress: 'unix:///var/run/docker.sock',
    port: null,
    protocol: 'Unix Socket',
    runtime: 'systemd · docker.service',
    systemdUnit: 'docker.service',
    configs: [
      { label: '服务单元', value: 'docker.service', mono: true },
      { label: '运行容器', value: 'qinglong (whyour/qinglong:latest)' },
      { label: '网络策略', value: '容器端口仅映射 127.0.0.1 回环地址' },
    ],
    commands: [
      { label: '查看运行容器', command: 'docker ps' },
      { label: '查看资源占用', command: 'docker stats --no-stream' },
    ],
  },
]

function probeTcpPort(host: string, port: number, timeoutMs = 900): Promise<{ ok: boolean; latencyMs: number | null }> {
  return new Promise((resolve) => {
    const start = performance.now()
    const socket = net.createConnection({ host, port })
    let settled = false

    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve({ ok, latencyMs: ok ? Math.max(0.1, Math.round((performance.now() - start) * 10) / 10) : null })
    }

    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

async function probeSystemd(unit: string): Promise<SystemdProbe> {
  try {
    const { stdout } = await execFileAsync(
      'systemctl',
      [
        'show',
        unit,
        '--property=ActiveState,SubState,MemoryCurrent,ActiveEnterTimestamp',
        '--no-pager',
      ],
      { timeout: 1200 },
    )
    const map = new Map<string, string>()
    for (const line of stdout.split('\n')) {
      const idx = line.indexOf('=')
      if (idx > 0) {
        map.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim())
      }
    }
    const activeState = map.get('ActiveState') ?? ''
    const subState = map.get('SubState') || null
    const memRaw = Number(map.get('MemoryCurrent'))
    const memoryMb =
      Number.isFinite(memRaw) && memRaw > 0 && memRaw < 1e15
        ? Math.round((memRaw / 1024 / 1024) * 10) / 10
        : null
    const tsRaw = map.get('ActiveEnterTimestamp') ?? ''
    const startedAt = tsRaw && tsRaw !== 'n/a' ? tsRaw : null
    return {
      active: activeState === 'active',
      subState,
      memoryMb,
      startedAt,
    }
  } catch {
    return { active: false, subState: null, memoryMb: null, startedAt: null }
  }
}

async function checkPathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath)
    return true
  } catch {
    return false
  }
}

async function inspectService(spec: ServiceSpec): Promise<ServiceEntry> {
  const [sys, tcp, staticOk] = await Promise.all([
    spec.systemdUnit ? probeSystemd(spec.systemdUnit) : Promise.resolve(null),
    spec.probeHost && spec.probePort
      ? probeTcpPort(spec.probeHost, spec.probePort)
      : Promise.resolve(null),
    spec.staticPath ? checkPathExists(spec.staticPath) : Promise.resolve(null),
  ])

  let status: ServiceRunState = 'stopped'
  let statusText = '未运行'

  if (sys && tcp) {
    if (sys.active && tcp.ok) {
      status = 'running'
      statusText = '运行中'
    } else if (sys.active || tcp.ok) {
      status = 'degraded'
      statusText = sys.active ? '端口未响应' : '端口可达'
    } else {
      status = 'stopped'
      statusText = '已停止'
    }
  } else if (sys) {
    status = sys.active ? 'running' : 'stopped'
    statusText = sys.active ? '运行中' : '已停止'
  } else if (tcp) {
    status = tcp.ok ? 'running' : 'stopped'
    statusText = tcp.ok ? '运行中' : '端口离线'
  } else if (staticOk !== null) {
    status = staticOk ? 'running' : 'stopped'
    statusText = staticOk ? '静态托管正常' : '目录缺失'
  }

  return {
    id: spec.id,
    name: spec.name,
    englishName: spec.englishName,
    category: spec.category,
    summary: spec.summary,
    status,
    statusText,
    listenAddress: spec.listenAddress,
    port: spec.port,
    protocol: spec.protocol,
    runtime: spec.runtime,
    entryUrl: spec.entryUrl,
    entryLabel: spec.entryLabel,
    memoryMb: sys?.memoryMb ?? null,
    latencyMs: tcp?.latencyMs ?? null,
    startedAt: sys?.startedAt ?? null,
    configs: spec.configs,
    commands: spec.commands,
  }
}

export async function serveServicesStatus(_req: IncomingMessage, res: ServerResponse) {
  try {
    const services = await Promise.all(SERVICE_SPECS.map((spec) => inspectService(spec)))
    const summary = {
      total: services.length,
      running: services.filter((s) => s.status === 'running').length,
      degraded: services.filter((s) => s.status === 'degraded').length,
      stopped: services.filter((s) => s.status === 'stopped').length,
    }
    const payload: ServicesStatusResponse = {
      timestamp: new Date().toISOString(),
      hostname: os.hostname(),
      summary,
      services,
    }

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(JSON.stringify(payload))
  } catch (error) {
    console.error('Failed to collect services status', error)
    res.writeHead(500, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify({ error: 'Unable to inspect server services' }))
  }
}
