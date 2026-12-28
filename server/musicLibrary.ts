import type { RowDataPacket } from 'mysql2/promise'

import type { QqCustomPlaylist, QqTrack } from '../src/types/qqMusic.ts'
import { executeDatabase, queryDatabase, withDatabaseTransaction } from './database.ts'

let schemaInitPromise: Promise<void> | null = null

interface FavoriteRow extends RowDataPacket {
  mid: string
  song_id: string
  media_mid: string
  name: string
  artists: string
  album_name: string
  album_mid: string
  cover: string
  duration: number
  is_vip: number
  created_at: number
}

interface PlaylistRow extends RowDataPacket {
  id: string
  name: string
  created_at: number
}

interface PlaylistSongRow extends RowDataPacket {
  playlist_id: string
  mid: string
  song_id: string
  media_mid: string
  name: string
  artists: string
  album_name: string
  album_mid: string
  cover: string
  duration: number
  is_vip: number
  added_at: number
}

export interface MusicLibrarySnapshot {
  persisted: true
  userKey: string
  favorites: QqTrack[]
  customPlaylists: QqCustomPlaylist[]
}

export function resolveMusicUserKey(rawHeader: string | string[] | undefined, qqUin: string): string {
  const headerStr = Array.isArray(rawHeader) ? (rawHeader[0] ?? '') : (rawHeader ?? '')
  let decoded = headerStr.trim()
  try {
    decoded = decodeURIComponent(decoded).trim()
  } catch {
    // Keep raw trimmed header if not URI-encoded
  }

  // 1. Explicit custom user passphrase/nickname takes top priority (works across devices & overrides shared env cookie)
  if (decoded.startsWith('user:')) {
    const clean = decoded.slice(5).trim().replace(/\s+/g, ' ').slice(0, 80)
    if (clean) return `user:${clean}`
  }

  // 2. Logged-in QQ Music account UIN
  const cleanUin = qqUin.trim().replace(/[^\d]/g, '').slice(0, 32)
  if (cleanUin.length >= 5) {
    return `qq:${cleanUin}`
  }

  // 3. Auto-generated browser guest ID
  if (decoded.startsWith('guest:')) {
    const cleanGuest = decoded.slice(6).trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
    if (cleanGuest) return `guest:${cleanGuest}`
  }

  return 'guest:default'
}

function normalizeTrack(input: unknown): QqTrack | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Record<string, unknown>
  const mid = String(raw.mid ?? '').trim()
  const name = String(raw.name ?? '').trim()
  if (!mid || !name) return null

  const durationNum = Number(raw.duration ?? 0)
  return {
    id: String(raw.id ?? '').trim().slice(0, 64),
    mid: mid.slice(0, 64),
    mediaMid: String(raw.mediaMid ?? mid).trim().slice(0, 64),
    name: name.slice(0, 255),
    artists: String(raw.artists ?? '').trim().slice(0, 255),
    albumName: String(raw.albumName ?? '').trim().slice(0, 255),
    albumMid: String(raw.albumMid ?? '').trim().slice(0, 64),
    cover: String(raw.cover ?? '').trim().slice(0, 1024),
    duration: Number.isFinite(durationNum) && durationNum > 0 ? Math.round(durationNum) : 0,
    isVip: Boolean(raw.isVip),
  }
}

function rowToTrack(row: FavoriteRow | PlaylistSongRow): QqTrack {
  return {
    id: String(row.song_id ?? ''),
    mid: String(row.mid ?? ''),
    mediaMid: String(row.media_mid ?? row.mid ?? ''),
    name: String(row.name ?? ''),
    artists: String(row.artists ?? ''),
    albumName: String(row.album_name ?? ''),
    albumMid: String(row.album_mid ?? ''),
    cover: String(row.cover ?? ''),
    duration: Number(row.duration ?? 0),
    isVip: Boolean(row.is_vip),
  }
}

async function migrateLegacyTablesIfNeeded() {
  const cols = await queryDatabase<RowDataPacket[]>(
    `SELECT COLUMN_NAME AS col
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'music_favorites'
       AND COLUMN_NAME = 'user_key'`,
  )
  if (cols.length > 0) return

  const tables = await queryDatabase<RowDataPacket[]>(
    `SELECT TABLE_NAME AS tbl
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME IN ('music_favorites', 'music_playlists', 'music_playlist_songs')`,
  )
  if (tables.length === 0) return

  // Legacy single-user tables exist without user_key; migrate in place cleanly
  await executeDatabase('DROP TABLE IF EXISTS music_playlist_songs')
  await executeDatabase('DROP TABLE IF EXISTS music_playlists')
  await executeDatabase('DROP TABLE IF EXISTS music_favorites')
}

export async function ensureMusicLibrarySchema(): Promise<void> {
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      await migrateLegacyTablesIfNeeded()

      await executeDatabase(`
        CREATE TABLE IF NOT EXISTS music_favorites (
          user_key VARCHAR(100) NOT NULL,
          mid VARCHAR(64) NOT NULL,
          song_id VARCHAR(64) NOT NULL DEFAULT '',
          media_mid VARCHAR(64) NOT NULL DEFAULT '',
          name VARCHAR(255) NOT NULL,
          artists VARCHAR(255) NOT NULL DEFAULT '',
          album_name VARCHAR(255) NOT NULL DEFAULT '',
          album_mid VARCHAR(64) NOT NULL DEFAULT '',
          cover VARCHAR(1024) NOT NULL DEFAULT '',
          duration INT NOT NULL DEFAULT 0,
          is_vip TINYINT(1) NOT NULL DEFAULT 0,
          created_at BIGINT NOT NULL,
          PRIMARY KEY (user_key, mid),
          INDEX idx_music_favorites_user_created (user_key, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `)

      await executeDatabase(`
        CREATE TABLE IF NOT EXISTS music_playlists (
          user_key VARCHAR(100) NOT NULL,
          id VARCHAR(100) NOT NULL,
          name VARCHAR(255) NOT NULL,
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL,
          PRIMARY KEY (user_key, id),
          INDEX idx_music_playlists_user_created (user_key, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `)

      await executeDatabase(`
        CREATE TABLE IF NOT EXISTS music_playlist_songs (
          user_key VARCHAR(100) NOT NULL,
          playlist_id VARCHAR(100) NOT NULL,
          mid VARCHAR(64) NOT NULL,
          song_id VARCHAR(64) NOT NULL DEFAULT '',
          media_mid VARCHAR(64) NOT NULL DEFAULT '',
          name VARCHAR(255) NOT NULL,
          artists VARCHAR(255) NOT NULL DEFAULT '',
          album_name VARCHAR(255) NOT NULL DEFAULT '',
          album_mid VARCHAR(64) NOT NULL DEFAULT '',
          cover VARCHAR(1024) NOT NULL DEFAULT '',
          duration INT NOT NULL DEFAULT 0,
          is_vip TINYINT(1) NOT NULL DEFAULT 0,
          added_at BIGINT NOT NULL,
          PRIMARY KEY (user_key, playlist_id, mid),
          INDEX idx_music_playlist_songs_user_added (user_key, playlist_id, added_at),
          CONSTRAINT fk_music_playlist_songs_user_playlist
            FOREIGN KEY (user_key, playlist_id) REFERENCES music_playlists(user_key, id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `)
    })().catch((err) => {
      schemaInitPromise = null
      throw err
    })
  }
  await schemaInitPromise
}

export async function getMusicLibrary(userKey: string): Promise<MusicLibrarySnapshot> {
  await ensureMusicLibrarySchema()

  const [favRows, playlistRows, songRows] = await Promise.all([
    queryDatabase<FavoriteRow[]>(
      `SELECT mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, created_at
       FROM music_favorites
       WHERE user_key = ?
       ORDER BY created_at DESC`,
      [userKey],
    ),
    queryDatabase<PlaylistRow[]>(
      `SELECT id, name, created_at
       FROM music_playlists
       WHERE user_key = ?
       ORDER BY created_at DESC`,
      [userKey],
    ),
    queryDatabase<PlaylistSongRow[]>(
      `SELECT playlist_id, mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, added_at
       FROM music_playlist_songs
       WHERE user_key = ?
       ORDER BY added_at DESC`,
      [userKey],
    ),
  ])

  const songsByPlaylist = new Map<string, QqTrack[]>()
  for (const row of songRows) {
    const pid = String(row.playlist_id)
    const list = songsByPlaylist.get(pid) ?? []
    list.push(rowToTrack(row))
    songsByPlaylist.set(pid, list)
  }

  return {
    persisted: true,
    userKey,
    favorites: favRows.map(rowToTrack),
    customPlaylists: playlistRows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      createdAt: Number(row.created_at) || Date.now(),
      songs: songsByPlaylist.get(String(row.id)) ?? [],
    })),
  }
}

export async function saveFavoriteToDb(
  userKey: string,
  action: 'add' | 'remove',
  mid: string,
  trackInput?: unknown,
): Promise<boolean> {
  await ensureMusicLibrarySchema()
  const cleanMid = mid.trim().slice(0, 64)
  if (!cleanMid) return false

  if (action === 'remove') {
    await executeDatabase('DELETE FROM music_favorites WHERE user_key = ? AND mid = ?', [
      userKey,
      cleanMid,
    ])
    return true
  }

  const track = normalizeTrack(trackInput)
  if (!track) return false

  const now = Date.now()
  await executeDatabase(
    `INSERT INTO music_favorites
      (user_key, mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      song_id = VALUES(song_id),
      media_mid = VALUES(media_mid),
      name = VALUES(name),
      artists = VALUES(artists),
      album_name = VALUES(album_name),
      album_mid = VALUES(album_mid),
      cover = VALUES(cover),
      duration = VALUES(duration),
      is_vip = VALUES(is_vip),
      created_at = VALUES(created_at)`,
    [
      userKey,
      track.mid,
      track.id,
      track.mediaMid,
      track.name,
      track.artists,
      track.albumName,
      track.albumMid,
      track.cover,
      track.duration,
      track.isVip ? 1 : 0,
      now,
    ],
  )
  return true
}

export async function mutatePlaylistInDb(
  userKey: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  await ensureMusicLibrarySchema()
  const action = String(body.action ?? '')

  if (action === 'create') {
    const id = String(body.id ?? '').trim().slice(0, 100)
    const name = String(body.name ?? '').trim().slice(0, 255)
    const createdAt = Number(body.createdAt) || Date.now()
    if (!id || !name) return false
    const initialTrack = normalizeTrack(body.initialTrack)

    await withDatabaseTransaction(async (conn) => {
      await conn.execute(
        `INSERT INTO music_playlists (user_key, id, name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), updated_at = VALUES(updated_at)`,
        [userKey, id, name, createdAt, Date.now()],
      )
      if (initialTrack) {
        await conn.execute(
          `INSERT INTO music_playlist_songs
            (user_key, playlist_id, mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, added_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE added_at = VALUES(added_at)`,
          [
            userKey,
            id,
            initialTrack.mid,
            initialTrack.id,
            initialTrack.mediaMid,
            initialTrack.name,
            initialTrack.artists,
            initialTrack.albumName,
            initialTrack.albumMid,
            initialTrack.cover,
            initialTrack.duration,
            initialTrack.isVip ? 1 : 0,
            Date.now(),
          ],
        )
      }
    })
    return true
  }

  if (action === 'delete') {
    const id = String(body.playlistId ?? body.id ?? '').trim().slice(0, 100)
    if (!id) return false
    await executeDatabase('DELETE FROM music_playlists WHERE user_key = ? AND id = ?', [
      userKey,
      id,
    ])
    return true
  }

  if (action === 'add-track') {
    const playlistId = String(body.playlistId ?? '').trim().slice(0, 100)
    const track = normalizeTrack(body.track)
    if (!playlistId || !track) return false

    await withDatabaseTransaction(async (conn) => {
      await conn.execute(
        'UPDATE music_playlists SET updated_at = ? WHERE user_key = ? AND id = ?',
        [Date.now(), userKey, playlistId],
      )
      await conn.execute(
        `INSERT INTO music_playlist_songs
          (user_key, playlist_id, mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, added_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          song_id = VALUES(song_id),
          media_mid = VALUES(media_mid),
          name = VALUES(name),
          artists = VALUES(artists),
          album_name = VALUES(album_name),
          album_mid = VALUES(album_mid),
          cover = VALUES(cover),
          duration = VALUES(duration),
          is_vip = VALUES(is_vip),
          added_at = VALUES(added_at)`,
        [
          userKey,
          playlistId,
          track.mid,
          track.id,
          track.mediaMid,
          track.name,
          track.artists,
          track.albumName,
          track.albumMid,
          track.cover,
          track.duration,
          track.isVip ? 1 : 0,
          Date.now(),
        ],
      )
    })
    return true
  }

  if (action === 'remove-track') {
    const playlistId = String(body.playlistId ?? '').trim().slice(0, 100)
    const mid = String(body.mid ?? '').trim().slice(0, 64)
    if (!playlistId || !mid) return false
    await executeDatabase(
      'DELETE FROM music_playlist_songs WHERE user_key = ? AND playlist_id = ? AND mid = ?',
      [userKey, playlistId, mid],
    )
    return true
  }

  return false
}

export async function syncLocalLibraryToDb(
  userKey: string,
  body: Record<string, unknown>,
): Promise<MusicLibrarySnapshot> {
  await ensureMusicLibrarySchema()
  const rawFavs = Array.isArray(body.favorites) ? body.favorites : []
  const rawPlaylists = Array.isArray(body.customPlaylists) ? body.customPlaylists : []

  const now = Date.now()
  await withDatabaseTransaction(async (conn) => {
    for (let i = 0; i < rawFavs.length; i++) {
      const track = normalizeTrack(rawFavs[i])
      if (!track) continue
      const ts = now - i
      await conn.execute(
        `INSERT IGNORE INTO music_favorites
          (user_key, mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userKey,
          track.mid,
          track.id,
          track.mediaMid,
          track.name,
          track.artists,
          track.albumName,
          track.albumMid,
          track.cover,
          track.duration,
          track.isVip ? 1 : 0,
          ts,
        ],
      )
    }

    for (const rawPl of rawPlaylists) {
      if (!rawPl || typeof rawPl !== 'object') continue
      const pl = rawPl as Record<string, unknown>
      const id = String(pl.id ?? '').trim().slice(0, 100)
      const name = String(pl.name ?? '').trim().slice(0, 255)
      const createdAt = Number(pl.createdAt) || now
      if (!id || !name) continue

      await conn.execute(
        `INSERT IGNORE INTO music_playlists (user_key, id, name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [userKey, id, name, createdAt, now],
      )

      const songs = Array.isArray(pl.songs) ? pl.songs : []
      for (let j = 0; j < songs.length; j++) {
        const track = normalizeTrack(songs[j])
        if (!track) continue
        await conn.execute(
          `INSERT IGNORE INTO music_playlist_songs
            (user_key, playlist_id, mid, song_id, media_mid, name, artists, album_name, album_mid, cover, duration, is_vip, added_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userKey,
            id,
            track.mid,
            track.id,
            track.mediaMid,
            track.name,
            track.artists,
            track.albumName,
            track.albumMid,
            track.cover,
            track.duration,
            track.isVip ? 1 : 0,
            now - j,
          ],
        )
      }
    }
  })

  return getMusicLibrary(userKey)
}
