import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'

import { createPool } from 'mysql2/promise'
import type {
  ExecuteValues,
  Pool,
  PoolOptions,
  PoolConnection,
  QueryValues,
  RowDataPacket,
} from 'mysql2/promise'

import type { DatabaseStatusData } from '../src/types/serverStatus.ts'

const envFilename = path.resolve(process.cwd(), '.env.local')
if (existsSync(envFilename)) process.loadEnvFile(envFilename)

interface DatabaseConfig {
  host: string
  port: number
  user: string
  password: string
  database: string
  sslEnabled: boolean
  ssl: PoolOptions['ssl']
}

let pool: Pool | undefined

function parseBoolean(value: string | undefined, fallback = false) {
  if (value === undefined || value.trim() === '') return fallback
  return /^(1|true|yes|on)$/i.test(value.trim())
}

function parsePort(value: string | undefined, fallback: number) {
  const port = Number(value)
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : fallback
}

function resolveProjectFile(filePath: string) {
  return path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath)
}

function readDatabaseConfig(): DatabaseConfig {
  const host = process.env.DB_HOST?.trim() ?? ''
  const user = process.env.DB_USER?.trim() ?? ''
  const password = process.env.DB_PASSWORD ?? ''
  const database = process.env.DB_NAME?.trim() ?? ''
  const sslEnabled = parseBoolean(process.env.DB_SSL)

  let ssl: PoolOptions['ssl']
  if (sslEnabled) {
    const caPath = process.env.DB_SSL_CA?.trim()
    const ca = caPath ? readFileSync(resolveProjectFile(caPath), 'utf8') : undefined
    const servername = process.env.DB_SSL_SERVER_NAME?.trim() || undefined
    ssl = {
      minVersion: 'TLSv1.2' as const,
      rejectUnauthorized: parseBoolean(process.env.DB_SSL_REJECT_UNAUTHORIZED, true),
      ...(ca ? { ca } : {}),
      ...(servername ? { servername } : {}),
    } as NonNullable<PoolOptions['ssl']>
  }

  return {
    host,
    port: parsePort(process.env.DB_PORT, 3306),
    user,
    password,
    database,
    sslEnabled,
    ssl,
  }
}

function isConfigured(config: DatabaseConfig) {
  return Boolean(config.host && config.user && config.database)
}

function getPool() {
  if (pool) return pool

  const config = readDatabaseConfig()
  if (!isConfigured(config)) {
    throw new Error('DATABASE_NOT_CONFIGURED')
  }

  pool = createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    charset: 'utf8mb4',
    connectTimeout: 4000,
    waitForConnections: true,
    connectionLimit: 5,
    maxIdle: 2,
    idleTimeout: 60_000,
    enableKeepAlive: true,
    ssl: config.ssl,
  })
  return pool
}

/**
 * Run a parameterised SQL query against the configured application database.
 * Keep database credentials and raw SQL on the server; never expose this
 * helper directly as an arbitrary user-provided query endpoint.
 */
export async function queryDatabase<T extends RowDataPacket[]>(
  sql: string,
  params: QueryValues = [],
) {
  const [rows] = await getPool().query<T>(sql, params)
  return rows
}

export async function executeDatabase(sql: string, params: ExecuteValues = []) {
  const [result] = await getPool().execute(sql, params)
  return result
}

export async function withDatabaseTransaction<T>(
  work: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const connection = await getPool().getConnection()

  try {
    await connection.beginTransaction()
    const result = await work(connection)
    await connection.commit()
    return result
  } catch (error) {
    try {
      await connection.rollback()
    } catch (rollbackError) {
      console.error('[database] transaction rollback failed', rollbackError)
    }
    throw error
  } finally {
    connection.release()
  }
}

function databaseErrorCode(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code
  }
  if (error instanceof Error && error.message === 'DATABASE_NOT_CONFIGURED') {
    return 'DATABASE_NOT_CONFIGURED'
  }
  return 'DATABASE_ERROR'
}

export async function checkDatabase(): Promise<DatabaseStatusData> {
  const checkedAt = new Date().toISOString()
  const startedAt = process.hrtime.bigint()
  let config: DatabaseConfig | undefined

  try {
    config = readDatabaseConfig()
    const identityRows = await queryDatabase<RowDataPacket[]>(
      'SELECT VERSION() AS version, CURRENT_USER() AS account, DATABASE() AS databaseName',
    )
    const tableRows = await queryDatabase<RowDataPacket[]>(
      'SELECT TABLE_NAME AS tableName FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',
      [config.database],
    )
    const identity = identityRows[0] ?? {}
    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 10) / 10

    return {
      checkedAt,
      connected: true,
      database: String(identity.databaseName ?? config.database),
      account: identity.account ? String(identity.account) : null,
      version: identity.version ? String(identity.version) : null,
      latencyMs,
      ssl: config.sslEnabled,
      tableCount: tableRows.length,
      tables: tableRows.map((row) => String(row.tableName)),
      error: null,
    }
  } catch (error) {
    const code = databaseErrorCode(error)
    console.error(`[database] connection check failed (${code})`)

    return {
      checkedAt,
      connected: false,
      database: config?.database ?? process.env.DB_NAME?.trim() ?? '',
      account: null,
      version: null,
      latencyMs: null,
      ssl: config?.sslEnabled ?? parseBoolean(process.env.DB_SSL),
      tableCount: null,
      tables: [],
      error: code,
    }
  }
}

export async function serveDatabaseStatus(req: IncomingMessage, res: ServerResponse) {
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
    const payload = await checkDatabase()
    res.statusCode = 200
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload))
  } catch (error) {
    console.error('Unable to check database status', error)
    res.statusCode = 500
    res.end(JSON.stringify({ error: 'Unable to check database status' }))
  }
}

export async function closeDatabase() {
  if (!pool) return
  const currentPool = pool
  pool = undefined
  await currentPool.end()
}
