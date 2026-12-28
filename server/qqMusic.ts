import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { Readable } from 'node:stream'

import type {
  QqAccountStatus,
  QqPlaylistDetail,
  QqPlaylistSummary,
  QqTrack,
} from '../src/types/qqMusic.ts'
import {
  getMusicLibrary,
  mutatePlaylistInDb,
  resolveMusicUserKey,
  saveFavoriteToDb,
  syncLocalLibraryToDb,
} from './musicLibrary.ts'

const envFilename = path.resolve(process.cwd(), '.env.local')
if (existsSync(envFilename)) process.loadEnvFile(envFilename)

const QQ_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const QQ_REFERER = 'https://y.qq.com/'
const QQ_DEFAULT_COVER = 'https://y.gtimg.cn/mediastyle/global/img/album_300.png'
const ALLOWED_AUDIO_HOSTS = [
  '.tc.qq.com',
  '.qqmusic.qq.com',
  '.music.qq.com',
  '.y.qq.com',
  '.gtimg.cn',
]

interface CookieContext {
  raw: string
  source: 'header' | 'env' | 'none'
  uin: string
  gtk: number
}

function parseCookieMap(rawCookie: string) {
  const map = new Map<string, string>()
  for (const part of rawCookie.split(';')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue
    const key = trimmed.slice(0, eqIndex).trim()
    const value = trimmed.slice(eqIndex + 1).trim()
    if (key) map.set(key, value)
  }
  return map
}

function normalizeUin(raw: string | undefined) {
  if (!raw) return ''
  const cleaned = raw.replace(/^o0*/i, '').replace(/[^\d]/g, '')
  return cleaned.length >= 5 ? cleaned : ''
}

function computeGtk(skey: string) {
  let hash = 5381
  for (let i = 0; i < skey.length; i += 1) {
    hash += (hash << 5) + skey.charCodeAt(i)
  }
  return hash & 0x7fffffff
}

function resolveCookieContext(req: IncomingMessage): CookieContext {
  const headerRaw = req.headers['x-qq-music-cookie']
  const headerCookie = Array.isArray(headerRaw)
    ? headerRaw.join('; ').trim()
    : (headerRaw ?? '').trim()
  const envCookie = (process.env.QQ_MUSIC_COOKIE ?? '').trim()

  const raw = headerCookie || envCookie
  const source: CookieContext['source'] = headerCookie
    ? 'header'
    : envCookie
      ? 'env'
      : 'none'

  if (!raw) {
    return { raw: '', source: 'none', uin: '', gtk: 5381 }
  }

  const map = parseCookieMap(raw)
  const uin =
    normalizeUin(map.get('uin')) ||
    normalizeUin(map.get('p_uin')) ||
    normalizeUin(map.get('o_cookie')) ||
    normalizeUin(map.get('wxuin'))
  const skey =
    map.get('qqmusic_key') ||
    map.get('qm_keyst') ||
    map.get('p_skey') ||
    map.get('skey') ||
    ''

  return {
    raw,
    source,
    uin,
    gtk: computeGtk(skey),
  }
}

function buildQqHeaders(cookie: string, referer = QQ_REFERER): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': QQ_USER_AGENT,
    Referer: referer,
    Origin: 'https://y.qq.com',
    Accept: 'application/json, text/plain, */*',
  }
  if (cookie) headers.Cookie = cookie
  return headers
}

async function fetchJson(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(12_000),
  })
  if (!response.ok) {
    throw new Error(`Upstream HTTP ${response.status}`)
  }
  const text = await response.text()
  const trimmed = text.trim()
  // Handle occasional JSONP wrappers like callback({...})
  const jsonText =
    trimmed.startsWith('{') || trimmed.startsWith('[')
      ? trimmed
      : trimmed.replace(/^[^(]+\(/, '').replace(/\);?\s*$/, '')
  return JSON.parse(jsonText) as Record<string, unknown>
}

function albumCoverUrl(albumMid: string | undefined) {
  const mid = (albumMid ?? '').trim()
  if (!mid || mid === '00000000000000') return QQ_DEFAULT_COVER
  return `https://y.gtimg.cn/music/photo_new/T002R300x300M000${mid}.jpg`
}

function normalizeImageUrl(url: string | undefined) {
  if (!url) return QQ_DEFAULT_COVER
  const trimmed = url.trim()
  if (!trimmed) return QQ_DEFAULT_COVER
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('http://')) return trimmed.replace(/^http:\/\//, 'https://')
  return trimmed
}

function mapTrack(raw: Record<string, unknown>): QqTrack | null {
  const mid = String(raw.mid ?? raw.songmid ?? '').trim()
  if (!mid) return null

  const file = (raw.file as Record<string, unknown> | undefined) ?? {}
  const album = (raw.album as Record<string, unknown> | undefined) ?? {}
  const pay = (raw.pay as Record<string, unknown> | undefined) ?? {}
  const singers = Array.isArray(raw.singer)
    ? (raw.singer as Array<Record<string, unknown>>)
    : []

  const albumMid = String(album.mid ?? raw.albummid ?? '').trim()
  const mediaMid = String(file.media_mid ?? raw.strMediaMid ?? mid).trim()
  const artists =
    singers
      .map((s) => String(s.name ?? '').trim())
      .filter(Boolean)
      .join(' / ') || '未知歌手'

  const payPlay = Number(pay.pay_play ?? pay.payplay ?? 0)

  return {
    id: String(raw.id ?? raw.songid ?? mid),
    mid,
    mediaMid,
    name: String(raw.name ?? raw.songname ?? raw.title ?? '未知歌曲').trim(),
    artists,
    albumName: String(album.name ?? raw.albumname ?? '').trim(),
    albumMid,
    cover: albumCoverUrl(albumMid),
    duration: Number(raw.interval ?? 0) || 0,
    isVip: payPlay === 1,
  }
}

async function fetchAccountStatus(ctx: CookieContext): Promise<QqAccountStatus> {
  if (!ctx.raw) {
    return {
      configured: false,
      source: 'none',
      loggedIn: false,
      uin: null,
      nickname: null,
      avatar: null,
      playlists: [],
      error: null,
    }
  }

  if (!ctx.uin) {
    return {
      configured: true,
      source: ctx.source,
      loggedIn: false,
      uin: null,
      nickname: null,
      avatar: null,
      playlists: [],
      error: 'Cookie 中未解析到 QQ 号（uin），请确认已复制完整的 y.qq.com Cookie。',
    }
  }

  const headers = buildQqHeaders(ctx.raw)
  const playlists: QqPlaylistSummary[] = []
  let nickname: string | null = null
  let avatar: string | null = null
  let loggedIn = false
  let errorMessage: string | null = null

  // 1. Fetch profile homepage (nickname, avatar, "我喜欢" dissid)
  try {
    const profileUrl =
      `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg` +
      `?format=json&inCharset=utf8&outCharset=utf-8&cid=205360838` +
      `&userid=${encodeURIComponent(ctx.uin)}&reqfrom=1&reqtype=0&g_tk=${ctx.gtk}`
    const profileJson = await fetchJson(profileUrl, { headers })
    const data = (profileJson.data as Record<string, unknown> | undefined) ?? {}
    const creator = (data.creator as Record<string, unknown> | undefined) ?? {}

    if (creator.nick) {
      nickname = String(creator.nick)
      loggedIn = true
    }
    if (creator.headpic) {
      avatar = normalizeImageUrl(String(creator.headpic))
    }

    const mymusic = Array.isArray(data.mymusic)
      ? (data.mymusic as Array<Record<string, unknown>>)
      : []
    const fav = mymusic[0]
    if (fav && fav.id) {
      playlists.push({
        id: String(fav.id),
        name: String(fav.title ?? '我喜欢'),
        cover: normalizeImageUrl(String(fav.picurl ?? '')),
        songCount: Number(fav.num0 ?? 0) || 0,
        isFavorite: true,
      })
    }
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : '无法获取 QQ 音乐账号信息'
  }

  // 2. Fetch user's created playlists
  try {
    const dissUrl =
      `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss` +
      `?hostuin=${encodeURIComponent(ctx.uin)}&sin=0&size=40&r=${Date.now()}` +
      `&g_tk=${ctx.gtk}&loginUin=${encodeURIComponent(ctx.uin)}&hostUin=0` +
      `&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0`
    const dissJson = await fetchJson(dissUrl, { headers })
    const data = (dissJson.data as Record<string, unknown> | undefined) ?? {}
    const disslist = Array.isArray(data.disslist)
      ? (data.disslist as Array<Record<string, unknown>>)
      : []

    if (data.hostname && !nickname) {
      nickname = String(data.hostname)
      loggedIn = true
    }

    const existingIds = new Set(playlists.map((item) => item.id))
    for (const item of disslist) {
      const tid = String(item.tid ?? '').trim()
      if (!tid || tid === '0' || existingIds.has(tid)) continue
      const dirId = Number(item.dirid ?? 0)
      existingIds.add(tid)
      playlists.push({
        id: tid,
        name: String(item.diss_name ?? '未命名歌单'),
        cover: normalizeImageUrl(String(item.diss_cover ?? '')),
        songCount: Number(item.song_cnt ?? 0) || 0,
        isFavorite: dirId === 201,
      })
    }
    if (playlists.length > 0) {
      loggedIn = true
      errorMessage = null
    }
  } catch (error) {
    if (!loggedIn && !errorMessage) {
      errorMessage = error instanceof Error ? error.message : '无法读取用户歌单'
    }
  }

  if (!loggedIn && !errorMessage) {
    errorMessage = '未能验证 QQ 音乐登录态，请检查 Cookie 是否有效或未过期。'
  }

  return {
    configured: true,
    source: ctx.source,
    loggedIn,
    uin: ctx.uin,
    nickname: nickname ?? `QQ ${ctx.uin}`,
    avatar,
    playlists,
    error: errorMessage,
  }
}

async function fetchPlaylistDetail(
  ctx: CookieContext,
  dissId: string,
): Promise<QqPlaylistDetail> {
  const cleanId = dissId.replace(/[^\d]/g, '')
  if (!cleanId) throw new Error('无效的歌单 ID')

  const url =
    `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg` +
    `?type=1&json=1&utf8=1&onlysong=0&new_format=1&disstid=${cleanId}` +
    `&g_tk=${ctx.gtk}&loginUin=${encodeURIComponent(ctx.uin || '0')}&hostUin=0` +
    `&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0`

  const json = await fetchJson(url, {
    headers: buildQqHeaders(ctx.raw, `https://y.qq.com/n/ryqq/playlist/${cleanId}`),
  })

  const cdlist = Array.isArray(json.cdlist)
    ? (json.cdlist as Array<Record<string, unknown>>)
    : []
  const cd = cdlist[0]
  if (!cd) {
    throw new Error('未找到该歌单，请确认歌单 ID 正确且 Cookie 有访问权限')
  }

  const rawSongs = Array.isArray(cd.songlist)
    ? (cd.songlist as Array<Record<string, unknown>>)
    : []
  const songs = rawSongs
    .map(mapTrack)
    .filter((item): item is QqTrack => item !== null)

  return {
    id: String(cd.disstid ?? cleanId),
    name: String(cd.dissname ?? 'QQ 音乐歌单'),
    cover: normalizeImageUrl(String(cd.logo ?? '')),
    creator: String(cd.nickname ?? ''),
    songs,
  }
}

async function fetchDailyRecommend(ctx: CookieContext): Promise<QqPlaylistDetail> {
  const seen = new Set<string>()
  const songs: QqTrack[] = []

  const pushUnique = (raw: Record<string, unknown>) => {
    const mapped = mapTrack(raw)
    if (!mapped || seen.has(mapped.mid)) return
    seen.add(mapped.mid)
    songs.push(mapped)
  }

  try {
    const payload = {
      comm: {
        ct: 24,
        cv: 4747474,
        uin: ctx.uin || '0',
      },
      req_1: {
        module: 'music.recommend.TrackRelationServer',
        method: 'GetRadarSong',
        param: { Page: 1, ReqType: 0, Fav: 0, PageSize: 10 },
      },
      req_2: {
        module: 'music.recommend.TrackRelationServer',
        method: 'GetRadarSong',
        param: { Page: 2, ReqType: 0, Fav: 0, PageSize: 10 },
      },
      req_3: {
        module: 'music.recommend.TrackRelationServer',
        method: 'GetRadarSong',
        param: { Page: 3, ReqType: 0, Fav: 0, PageSize: 10 },
      },
    }

    const json = await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST',
      headers: {
        ...buildQqHeaders(ctx.raw),
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
    })

    for (const key of ['req_1', 'req_2', 'req_3'] as const) {
      const block = json[key] as Record<string, unknown> | undefined
      const data = block?.data as Record<string, unknown> | undefined
      const vecSongs = Array.isArray(data?.VecSongs)
        ? (data.VecSongs as Array<Record<string, unknown>>)
        : []
      for (const entry of vecSongs) {
        const track = (entry.Track as Record<string, unknown> | undefined) ?? entry
        pushUnique(track)
      }
    }
  } catch {
    // Fall back to QQ Music hot toplist below
  }

  if (songs.length < 5) {
    const fallbackPayload = {
      comm: {
        ct: 24,
        cv: 4747474,
        uin: ctx.uin || '0',
      },
      toplist: {
        module: 'musicToplist.ToplistInfoServer',
        method: 'GetDetail',
        param: { topId: 26, offset: 0, num: 30 },
      },
    }
    const fallbackJson = await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST',
      headers: {
        ...buildQqHeaders(ctx.raw),
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(fallbackPayload),
    })
    const toplistBlock = fallbackJson.toplist as Record<string, unknown> | undefined
    const data = toplistBlock?.data as Record<string, unknown> | undefined
    const list = Array.isArray(data?.songInfoList)
      ? (data.songInfoList as Array<Record<string, unknown>>)
      : []
    for (const item of list) {
      pushUnique(item)
    }
  }

  return {
    id: 'qq:daily-recommend',
    name: 'QQ 音乐每日推荐',
    cover: songs[0]?.cover ?? QQ_DEFAULT_COVER,
    creator: ctx.uin ? '为你每日推荐' : 'QQ 音乐推荐',
    songs: songs.slice(0, 30),
  }
}

async function searchSongs(ctx: CookieContext, keyword: string, limit = 20): Promise<QqTrack[]> {
  const trimmed = keyword.trim()
  if (!trimmed) return []

  const payload = {
    comm: {
      ct: '19',
      cv: '1859',
      uin: ctx.uin || '0',
    },
    req: {
      method: 'DoSearchForQQMusicDesktop',
      module: 'music.search.SearchCgiService',
      param: {
        grp: 1,
        num_per_page: Math.min(Math.max(limit, 1), 30),
        page_num: 1,
        query: trimmed,
        search_type: 0,
      },
    },
  }

  const json = await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    headers: {
      ...buildQqHeaders(ctx.raw),
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify(payload),
  })

  const reqBlock = (json.req as Record<string, unknown> | undefined) ?? {}
  const reqCode = Number(reqBlock.code ?? 0)
  if (reqCode === 2001) {
    throw new Error('QQ 音乐搜索需要有效的登录态，请先在「账号」中填入已登录的 y.qq.com Cookie')
  }

  const reqData = reqBlock.data as Record<string, unknown> | undefined
  const body = (reqData?.body as Record<string, unknown> | undefined) ?? {}
  const songBlock = (body.song as Record<string, unknown> | undefined) ?? {}
  const list = Array.isArray(songBlock.list)
    ? (songBlock.list as Array<Record<string, unknown>>)
    : []

  return list.map(mapTrack).filter((item): item is QqTrack => item !== null)
}

async function resolveSongPlayUrl(
  ctx: CookieContext,
  songMid: string,
  mediaMid?: string,
): Promise<{ mid: string; url: string | null; message?: string }> {
  const cleanMid = songMid.trim()
  if (!cleanMid) throw new Error('缺少歌曲 mid')

  const fileMid = (mediaMid ?? cleanMid).trim() || cleanMid
  const candidates = [
    `M500${fileMid}.mp3`,
    `C400${fileMid}.m4a`,
    `M800${fileMid}.mp3`,
  ]

  for (const filename of candidates) {
    const payload = {
      comm: {
        uin: ctx.uin || '0',
        format: 'json',
        ct: 24,
        cv: 0,
      },
      req_0: {
        module: 'vkey.GetVkeyServer',
        method: 'CgiGetVkey',
        param: {
          guid: '10000',
          songmid: [cleanMid],
          songtype: [0],
          uin: ctx.uin || '0',
          loginflag: 1,
          platform: '20',
          filename: [filename],
        },
      },
    }

    try {
      const json = await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
        method: 'POST',
        headers: {
          ...buildQqHeaders(ctx.raw),
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(payload),
      })

      const req0 = (json.req_0 as Record<string, unknown> | undefined)?.data as
        | Record<string, unknown>
        | undefined
      const midurlinfo = Array.isArray(req0?.midurlinfo)
        ? (req0?.midurlinfo as Array<Record<string, unknown>>)
        : []
      const sip = Array.isArray(req0?.sip) ? (req0?.sip as string[]) : []
      const purl = String(midurlinfo[0]?.purl ?? '').trim()

      if (purl) {
        const base =
          sip.find((item) => item.startsWith('https://')) ||
          sip[0] ||
          'https://ws.stream.qqmusic.qq.com/'
        const normalizedBase = base.replace(/^http:\/\//, 'https://')
        const fullUrl = purl.startsWith('http') ? purl : `${normalizedBase}${purl}`
        return {
          mid: cleanMid,
          url: `./api/qqmusic/audio?target=${encodeURIComponent(fullUrl)}`,
        }
      }
    } catch {
      // Try next audio quality candidate
    }
  }

  return {
    mid: cleanMid,
    url: null,
    message: ctx.raw
      ? '未能获取播放链接（可能需要 VIP 权限、版权受限或 Cookie 已过期）'
      : '请先填入已登录的 QQ 音乐 Cookie 后播放',
  }
}

async function fetchLyric(ctx: CookieContext, songMid: string) {
  const cleanMid = songMid.trim()
  if (!cleanMid) return { mid: '', lyric: '', trans: '' }

  const url =
    `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg` +
    `?songmid=${encodeURIComponent(cleanMid)}&g_tk=${ctx.gtk}` +
    `&format=json&inCharset=utf8&outCharset=utf-8&nobase64=1`

  try {
    const json = await fetchJson(url, {
      headers: buildQqHeaders(ctx.raw),
    })
    return {
      mid: cleanMid,
      lyric: String(json.lyric ?? ''),
      trans: String(json.trans ?? ''),
    }
  } catch {
    return { mid: cleanMid, lyric: '', trans: '' }
  }
}

function isAllowedAudioTarget(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    const hostname = parsed.hostname.toLowerCase()
    return ALLOWED_AUDIO_HOSTS.some((suffix) => hostname.endsWith(suffix))
  } catch {
    return false
  }
}

async function proxyAudioStream(req: IncomingMessage, res: ServerResponse, target: string) {
  if (!isAllowedAudioTarget(target)) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: '不允许的音频目标地址' }))
    return
  }

  const upstreamHeaders: Record<string, string> = {
    'User-Agent': QQ_USER_AGENT,
    Referer: QQ_REFERER,
  }
  if (typeof req.headers.range === 'string' && req.headers.range) {
    upstreamHeaders.Range = req.headers.range
  }

  const upstream = await fetch(target, {
    headers: upstreamHeaders,
    signal: AbortSignal.timeout(20_000),
  })

  if (!upstream.ok && upstream.status !== 206) {
    res.statusCode = upstream.status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: `音频流请求失败 (${upstream.status})` }))
    return
  }

  res.statusCode = upstream.status
  const passthroughHeaders = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
  ]
  for (const name of passthroughHeaders) {
    const value = upstream.headers.get(name)
    if (value) res.setHeader(name, value)
  }
  if (!upstream.headers.get('content-type')) {
    res.setHeader('Content-Type', 'audio/mpeg')
  }
  res.setHeader('Cache-Control', 'private, max-age=300')

  if (req.method === 'HEAD' || !upstream.body) {
    res.end()
    return
  }

  const nodeStream = Readable.fromWeb(
    upstream.body as Parameters<typeof Readable.fromWeb>[0],
  )
  nodeStream.on('error', () => {
    if (!res.writableEnded) res.end()
  })
  nodeStream.pipe(res)
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown, method?: string) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(method === 'HEAD' ? undefined : JSON.stringify(data))
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > 64 * 1024) throw new Error('Request body too large')
    chunks.push(buf)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (!text) return {}
  return JSON.parse(text) as Record<string, unknown>
}

async function syncFavoriteToQq(
  ctx: CookieContext,
  action: 'add' | 'remove',
  mid: string,
  songId: string,
): Promise<{ ok: boolean; syncedToQq: boolean; message: string }> {
  if (!ctx.raw || !ctx.uin) {
    return {
      ok: true,
      syncedToQq: false,
      message: action === 'add' ? '已收藏到本地' : '已取消本地收藏',
    }
  }

  try {
    if (action === 'add') {
      const form = new URLSearchParams({
        loginUin: ctx.uin,
        hostUin: '0',
        format: 'json',
        inCharset: 'utf8',
        outCharset: 'utf-8',
        notice: '0',
        platform: 'yqq.post',
        needNewCode: '0',
        uin: ctx.uin,
        midlist: mid,
        typelist: '13',
        dirid: '201',
        addtype: '',
        formsender: '4',
        source: '153',
        r2: '0',
        r3: '1',
        utf8: '1',
        g_tk: String(ctx.gtk),
      })
      const json = await fetchJson(
        `https://c.y.qq.com/splcloud/fcgi-bin/fcg_music_add2songdir.fcg?g_tk=${ctx.gtk}`,
        {
          method: 'POST',
          headers: {
            ...buildQqHeaders(ctx.raw, 'https://y.qq.com/n/ryqq/profile/like/song'),
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          },
          body: form.toString(),
        },
      )
      const code = Number(json.code ?? -1)
      if (code === 0) {
        return { ok: true, syncedToQq: true, message: '已收藏并同步到 QQ 音乐「我喜欢」' }
      }
      return { ok: true, syncedToQq: false, message: '已收藏到本地（QQ 音乐云端未同步）' }
    }

    const numericId = songId.replace(/[^\d]/g, '')
    if (!numericId) {
      return { ok: true, syncedToQq: false, message: '已取消本地收藏' }
    }

    const form = new URLSearchParams({
      loginUin: ctx.uin,
      hostUin: '0',
      format: 'json',
      inCharset: 'utf8',
      outCharset: 'utf-8',
      notice: '0',
      platform: 'yqq.post',
      needNewCode: '0',
      uin: ctx.uin,
      dirid: '201',
      ids: numericId,
      source: '103',
      types: '3',
      formsender: '4',
      flag: '2',
      utf8: '1',
      from: '3',
      g_tk: String(ctx.gtk),
    })
    const json = await fetchJson(
      `https://c.y.qq.com/splcloud/fcgi-bin/fcg_music_delbatchsong.fcg?g_tk=${ctx.gtk}`,
      {
        method: 'POST',
        headers: {
          ...buildQqHeaders(ctx.raw, 'https://y.qq.com/n/ryqq/profile/like/song'),
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        },
        body: form.toString(),
      },
    )
    const code = Number(json.code ?? -1)
    if (code === 0) {
      return { ok: true, syncedToQq: true, message: '已取消收藏并同步到 QQ 音乐' }
    }
    return { ok: true, syncedToQq: false, message: '已取消本地收藏（QQ 音乐云端未同步）' }
  } catch {
    return {
      ok: true,
      syncedToQq: false,
      message: action === 'add' ? '已收藏到本地' : '已取消本地收藏',
    }
  }
}

export async function serveQqMusic(req: IncomingMessage, res: ServerResponse) {
  let requestUrl: URL
  try {
    requestUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  } catch {
    sendJson(res, 400, { error: 'Invalid request URL' }, req.method)
    return
  }

  // Works both when mounted at /api/qqmusic (Vite middleware strips prefix) and full path (monitor-server)
  const subPath = requestUrl.pathname.replace(/^\/api\/qqmusic/, '') || '/'
  const ctx = resolveCookieContext(req)
  const userKey = resolveMusicUserKey(req.headers['x-music-user'], ctx.uin)

  try {
    if (subPath === '/audio') {
      const target = requestUrl.searchParams.get('target') ?? ''
      await proxyAudioStream(req, res, target)
      return
    }

    if (subPath === '/library') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD')
        sendJson(res, 405, { error: 'Method not allowed' }, req.method)
        return
      }
      const snapshot = await getMusicLibrary(userKey)
      sendJson(res, 200, snapshot, req.method)
      return
    }

    if (subPath === '/library/sync') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        sendJson(res, 405, { error: 'Method not allowed' }, req.method)
        return
      }
      const body = await readJsonBody(req)
      const snapshot = await syncLocalLibraryToDb(userKey, body)
      sendJson(res, 200, snapshot, req.method)
      return
    }

    if (subPath === '/library/playlists') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        sendJson(res, 405, { error: 'Method not allowed' }, req.method)
        return
      }
      const body = await readJsonBody(req)
      const ok = await mutatePlaylistInDb(userKey, body)
      sendJson(res, ok ? 200 : 400, { ok, userKey }, req.method)
      return
    }

    if (subPath === '/favorite') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        sendJson(res, 405, { error: 'Method not allowed' }, req.method)
        return
      }
      const body = await readJsonBody(req)
      const action = body.action === 'remove' ? 'remove' : 'add'
      const mid = String(body.mid ?? '').trim()
      const id = String(body.id ?? '').trim()
      if (!mid) {
        sendJson(res, 400, { error: '缺少歌曲 mid' }, req.method)
        return
      }
      let persistedToDb = false
      try {
        persistedToDb = await saveFavoriteToDb(userKey, action, mid, body.track)
      } catch (dbErr) {
        console.error('[qqmusic] failed to persist favorite to MySQL:', dbErr)
      }
      const result = await syncFavoriteToQq(ctx, action, mid, id)
      sendJson(
        res,
        200,
        {
          ...result,
          persistedToDb,
          message:
            result.syncedToQq
              ? result.message
              : persistedToDb
                ? action === 'add'
                  ? '已收藏到数据库'
                  : '已从数据库取消收藏'
                : result.message,
        },
        req.method,
      )
      return
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD')
      sendJson(res, 405, { error: 'Method not allowed' }, req.method)
      return
    }

    if (subPath === '/status') {
      const status = await fetchAccountStatus(ctx)
      sendJson(res, 200, status, req.method)
      return
    }

    if (subPath === '/daily-recommend') {
      const detail = await fetchDailyRecommend(ctx)
      sendJson(res, 200, detail, req.method)
      return
    }

    if (subPath === '/playlist') {
      const id = requestUrl.searchParams.get('id') ?? ''
      const detail =
        id === 'qq:daily-recommend'
          ? await fetchDailyRecommend(ctx)
          : await fetchPlaylistDetail(ctx, id)
      sendJson(res, 200, detail, req.method)
      return
    }

    if (subPath === '/search') {
      const q = requestUrl.searchParams.get('q') ?? ''
      const limit = Number(requestUrl.searchParams.get('limit') ?? 20) || 20
      const songs = await searchSongs(ctx, q, limit)
      sendJson(res, 200, { keyword: q, songs }, req.method)
      return
    }

    if (subPath === '/song-url') {
      const mid = requestUrl.searchParams.get('mid') ?? ''
      const mediaMid = requestUrl.searchParams.get('mediaMid') ?? undefined
      const result = await resolveSongPlayUrl(ctx, mid, mediaMid)
      sendJson(res, 200, result, req.method)
      return
    }

    if (subPath === '/lyric') {
      const mid = requestUrl.searchParams.get('mid') ?? ''
      const result = await fetchLyric(ctx, mid)
      sendJson(res, 200, result, req.method)
      return
    }

    sendJson(res, 404, { error: `Unknown QQ Music endpoint: ${subPath}` }, req.method)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'QQ Music proxy error'
    console.error('[qqmusic]', subPath, message)
    sendJson(res, 502, { error: message }, req.method)
  }
}
