import { computed, ref } from 'vue'
import type {
  QqAccountStatus,
  QqCustomPlaylist,
  QqLyricLine,
  QqPlayMode,
  QqPlaylistDetail,
  QqPlaylistSummary,
  QqTrack,
} from '@/types/qqMusic'

const STORAGE_COOKIE_KEY = 'guide_qqmusic_cookie'
const STORAGE_VOLUME_KEY = 'guide_qqmusic_volume'
const STORAGE_MODE_KEY = 'guide_qqmusic_mode'
const STORAGE_PLAYLIST_KEY = 'guide_qqmusic_playlist'
const STORAGE_FAVORITES_KEY = 'guide_qqmusic_favorites'
const STORAGE_CUSTOM_PLAYLISTS_KEY = 'guide_qqmusic_custom_playlists'
const STORAGE_GUEST_ID_KEY = 'guide_qqmusic_guest_id'
const STORAGE_USER_KEY = 'guide_qqmusic_user_key'
export const DAILY_RECOMMEND_PLAYLIST_ID = 'qq:daily-recommend'

function getOrCreateGuestId(): string {
  const existing = readStorage(STORAGE_GUEST_ID_KEY).trim()
  if (existing) return existing
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  writeStorage(STORAGE_GUEST_ID_KEY, generated)
  return generated
}

function readCustomPlaylists(): QqCustomPlaylist[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_CUSTOM_PLAYLISTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is QqCustomPlaylist =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.songs),
    )
  } catch {
    return []
  }
}

function writeCustomPlaylists(playlists: QqCustomPlaylist[]) {
  try {
    window.localStorage.setItem(STORAGE_CUSTOM_PLAYLISTS_KEY, JSON.stringify(playlists))
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function readFavorites(): QqTrack[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_FAVORITES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as QqTrack[]) : []
  } catch {
    return []
  }
}

function writeFavorites(tracks: QqTrack[]) {
  try {
    window.localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(tracks))
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function readStorage(key: string) {
  try {
    return window.localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value)
    else window.localStorage.removeItem(key)
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function parseLrc(raw: string): QqLyricLine[] {
  if (!raw) return []
  const lines: QqLyricLine[] = []
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g

  for (const row of raw.split(/\r?\n/)) {
    const matches = [...row.matchAll(timeRegex)]
    if (matches.length === 0) continue
    const text = row.replace(timeRegex, '').trim()
    if (!text) continue

    for (const match of matches) {
      const minutes = Number(match[1] ?? 0)
      const seconds = Number(match[2] ?? 0)
      const fractionRaw = match[3] ?? '0'
      const fraction = Number(fractionRaw.padEnd(3, '0').slice(0, 3)) / 1000
      lines.push({
        time: minutes * 60 + seconds + fraction,
        text,
      })
    }
  }

  return lines.sort((a, b) => a.time - b.time)
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00'
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function createQqMusicStore() {
  const savedCookie = ref(readStorage(STORAGE_COOKIE_KEY))
  const guestId = getOrCreateGuestId()
  const customUserKey = ref(readStorage(STORAGE_USER_KEY).trim())
  const libraryUserKey = ref('')
  const switchingUser = ref(false)
  const account = ref<QqAccountStatus | null>(null)
  const loadingAccount = ref(false)

  const activePlaylistId = ref(readStorage(STORAGE_PLAYLIST_KEY))
  const activePlaylist = ref<QqPlaylistDetail | null>(null)
  const loadingPlaylist = ref(false)
  const playlistError = ref<string | null>(null)

  const searchQuery = ref('')
  const searchResults = ref<QqTrack[]>([])
  const searching = ref(false)
  const searchError = ref<string | null>(null)

  const favorites = ref<QqTrack[]>(readFavorites())
  const customPlaylists = ref<QqCustomPlaylist[]>(readCustomPlaylists())
  const dailyRecommendCount = ref(30)
  const favoriteNotice = ref<string | null>(null)
  let noticeTimer: number | undefined

  const queue = ref<QqTrack[]>([])
  const currentIndex = ref(-1)
  const isPlaying = ref(false)
  const loadingTrack = ref(false)
  const playbackError = ref<string | null>(null)
  const currentTime = ref(0)
  const duration = ref(0)

  const initialVolume = Number(readStorage(STORAGE_VOLUME_KEY))
  const volume = ref(
    Number.isFinite(initialVolume) && initialVolume > 0 && initialVolume <= 1
      ? initialVolume
      : 0.72,
  )
  const isMuted = ref(false)

  const initialMode = readStorage(STORAGE_MODE_KEY)
  const playMode = ref<QqPlayMode>(
    initialMode === 'loop' || initialMode === 'shuffle' ? initialMode : 'sequence',
  )

  const lyrics = ref<QqLyricLine[]>([])
  let audio: HTMLAudioElement | null = null
  let playGeneration = 0
  let initialized = false

  const currentTrack = computed(() =>
    currentIndex.value >= 0 ? (queue.value[currentIndex.value] ?? null) : null,
  )

  const progressPercent = computed(() => {
    const total = duration.value || currentTrack.value?.duration || 0
    if (total <= 0) return 0
    return Math.min(100, Math.max(0, (currentTime.value / total) * 100))
  })

  const activeLyricIndex = computed(() => {
    const list = lyrics.value
    if (list.length === 0) return -1
    const now = currentTime.value
    let idx = -1
    for (let i = 0; i < list.length; i += 1) {
      if (list[i]!.time <= now + 0.25) idx = i
      else break
    }
    return idx
  })

  const currentLyricText = computed(() => {
    if (activeLyricIndex.value < 0) return ''
    return lyrics.value[activeLyricIndex.value]?.text ?? ''
  })

  const hasLocalCookie = computed(() => savedCookie.value.trim().length > 0)
  const favoriteMidSet = computed(() => new Set(favorites.value.map((item) => item.mid)))

  const allPlaylistSummaries = computed<QqPlaylistSummary[]>(() => {
    const remote = [...(account.value?.playlists ?? [])]
    const dailySummary: QqPlaylistSummary = {
      id: DAILY_RECOMMEND_PLAYLIST_ID,
      name: '每日推荐',
      cover: '',
      songCount: dailyRecommendCount.value,
      isDaily: true,
    }
    const favIndex = remote.findIndex((item) => item.isFavorite)
    if (favIndex >= 0) {
      remote.splice(favIndex + 1, 0, dailySummary)
    } else {
      remote.unshift(dailySummary)
    }

    const local: QqPlaylistSummary[] = customPlaylists.value.map((item) => ({
      id: item.id,
      name: item.name,
      cover: item.songs[0]?.cover ?? '',
      songCount: item.songs.length,
      isCustom: true,
    }))
    return [...remote, ...local]
  })

  function isCustomPlaylistId(id: string | undefined | null) {
    return Boolean(id && id.startsWith('local:'))
  }

  function isTrackInCustomPlaylist(playlistId: string, trackMid: string | undefined) {
    if (!trackMid) return false
    const playlist = customPlaylists.value.find((item) => item.id === playlistId)
    return playlist ? playlist.songs.some((song) => song.mid === trackMid) : false
  }

  function syncActiveCustomPlaylist(playlist: QqCustomPlaylist) {
    if (activePlaylistId.value !== playlist.id) return
    activePlaylist.value = {
      id: playlist.id,
      name: playlist.name,
      cover: playlist.songs[0]?.cover ?? '',
      creator: '自建歌单',
      songs: [...playlist.songs],
    }
  }

  function persistPlaylistMutation(payload: Record<string, unknown>) {
    void fetch('./api/qqmusic/library/playlists', {
      method: 'POST',
      headers: {
        ...buildHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }).catch(() => {
      // LocalStorage already mirrors the playlist state.
    })
  }

  async function hydrateLibraryFromDatabase(allowLocalMigration = true) {
    try {
      const response = await fetch('./api/qqmusic/library', {
        headers: buildHeaders(),
        cache: 'no-store',
      })
      if (!response.ok) return
      const remote = (await response.json()) as {
        persisted?: boolean
        userKey?: string
        favorites?: QqTrack[]
        customPlaylists?: QqCustomPlaylist[]
      }
      if (!remote.persisted) return
      if (remote.userKey) libraryUserKey.value = remote.userKey

      const dbFavs = Array.isArray(remote.favorites) ? remote.favorites : []
      const dbPlaylists = Array.isArray(remote.customPlaylists) ? remote.customPlaylists : []

      const dbFavMids = new Set(dbFavs.map((item) => item.mid))
      const dbPlIds = new Set(dbPlaylists.map((item) => item.id))
      const hasLocalOnlyFavs =
        allowLocalMigration && favorites.value.some((item) => !dbFavMids.has(item.mid))
      const hasLocalOnlyPlaylists =
        allowLocalMigration && customPlaylists.value.some((item) => !dbPlIds.has(item.id))

      if (hasLocalOnlyFavs || hasLocalOnlyPlaylists) {
        const syncRes = await fetch('./api/qqmusic/library/sync', {
          method: 'POST',
          headers: {
            ...buildHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            favorites: favorites.value,
            customPlaylists: customPlaylists.value,
          }),
        })
        if (syncRes.ok) {
          const merged = (await syncRes.json()) as {
            userKey?: string
            favorites?: QqTrack[]
            customPlaylists?: QqCustomPlaylist[]
          }
          if (merged.userKey) libraryUserKey.value = merged.userKey
          if (Array.isArray(merged.favorites)) {
            favorites.value = merged.favorites
            writeFavorites(favorites.value)
          }
          if (Array.isArray(merged.customPlaylists)) {
            customPlaylists.value = merged.customPlaylists
            writeCustomPlaylists(customPlaylists.value)
          }
        }
      } else {
        favorites.value = dbFavs
        writeFavorites(favorites.value)
        customPlaylists.value = dbPlaylists
        writeCustomPlaylists(customPlaylists.value)
      }

      const activeCustom = customPlaylists.value.find((item) => item.id === activePlaylistId.value)
      if (activeCustom) {
        syncActiveCustomPlaylist(activeCustom)
      } else if (isCustomPlaylistId(activePlaylistId.value)) {
        const fallback = allPlaylistSummaries.value[0]
        if (fallback) {
          void selectPlaylist(fallback.id)
        } else {
          activePlaylistId.value = ''
          activePlaylist.value = null
          writeStorage(STORAGE_PLAYLIST_KEY, '')
        }
      }
    } catch {
      // Keep localStorage fallback when database API is unreachable.
    }
  }

  async function setCustomUserKey(rawKey: string) {
    const cleaned = rawKey.trim().replace(/\s+/g, ' ').slice(0, 80)
    customUserKey.value = cleaned
    writeStorage(STORAGE_USER_KEY, cleaned)
    switchingUser.value = true
    try {
      await hydrateLibraryFromDatabase(false)
      showFavoriteNotice(cleaned ? `已切换收藏空间：${cleaned}` : '已恢复默认收藏空间')
    } finally {
      switchingUser.value = false
    }
  }

  async function clearCustomUserKey() {
    await setCustomUserKey('')
  }

  function createCustomPlaylist(rawName: string, initialTrack?: QqTrack): QqCustomPlaylist | null {
    const name = rawName.trim()
    if (!name) return null

    const existing = customPlaylists.value.find(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    )
    if (existing) {
      if (initialTrack) {
        addTrackToCustomPlaylist(existing.id, initialTrack)
      } else {
        showFavoriteNotice(`歌单「${existing.name}」已存在`)
      }
      return existing
    }

    const created: QqCustomPlaylist = {
      id: `local:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      createdAt: Date.now(),
      songs: initialTrack ? [initialTrack] : [],
    }
    customPlaylists.value = [created, ...customPlaylists.value]
    writeCustomPlaylists(customPlaylists.value)
    persistPlaylistMutation({
      action: 'create',
      id: created.id,
      name: created.name,
      createdAt: created.createdAt,
      initialTrack,
    })

    if (initialTrack) {
      showFavoriteNotice(`已新建「${created.name}」并添加「${initialTrack.name}」`)
    } else {
      showFavoriteNotice(`已新建歌单「${created.name}」`)
      void selectPlaylist(created.id)
    }

    return created
  }

  function addTrackToCustomPlaylist(playlistId: string, track: QqTrack): boolean {
    const idx = customPlaylists.value.findIndex((item) => item.id === playlistId)
    if (idx < 0) return false

    const target = customPlaylists.value[idx]!
    if (target.songs.some((song) => song.mid === track.mid)) {
      showFavoriteNotice(`「${track.name}」已在「${target.name}」中`)
      return false
    }

    const updated: QqCustomPlaylist = {
      ...target,
      songs: [track, ...target.songs],
    }
    const nextList = [...customPlaylists.value]
    nextList[idx] = updated
    customPlaylists.value = nextList
    writeCustomPlaylists(customPlaylists.value)
    persistPlaylistMutation({ action: 'add-track', playlistId, track })
    syncActiveCustomPlaylist(updated)
    showFavoriteNotice(`已将「${track.name}」添加到「${updated.name}」`)
    return true
  }

  function removeTrackFromCustomPlaylist(playlistId: string, trackMid: string) {
    const idx = customPlaylists.value.findIndex((item) => item.id === playlistId)
    if (idx < 0) return

    const target = customPlaylists.value[idx]!
    const removed = target.songs.find((song) => song.mid === trackMid)
    const updated: QqCustomPlaylist = {
      ...target,
      songs: target.songs.filter((song) => song.mid !== trackMid),
    }
    const nextList = [...customPlaylists.value]
    nextList[idx] = updated
    customPlaylists.value = nextList
    writeCustomPlaylists(customPlaylists.value)
    persistPlaylistMutation({ action: 'remove-track', playlistId, mid: trackMid })
    syncActiveCustomPlaylist(updated)
    if (removed) {
      showFavoriteNotice(`已从「${updated.name}」移除「${removed.name}」`)
    }
  }

  function deleteCustomPlaylist(playlistId: string) {
    const target = customPlaylists.value.find((item) => item.id === playlistId)
    if (!target) return

    customPlaylists.value = customPlaylists.value.filter((item) => item.id !== playlistId)
    writeCustomPlaylists(customPlaylists.value)
    persistPlaylistMutation({ action: 'delete', playlistId })
    showFavoriteNotice(`已删除歌单「${target.name}」`)

    if (activePlaylistId.value === playlistId) {
      const fallback = allPlaylistSummaries.value[0]
      if (fallback) {
        void selectPlaylist(fallback.id)
      } else {
        activePlaylistId.value = ''
        activePlaylist.value = null
        writeStorage(STORAGE_PLAYLIST_KEY, '')
      }
    }
  }

  function isFavorite(mid: string | undefined) {
    if (!mid) return false
    return favoriteMidSet.value.has(mid)
  }

  function showFavoriteNotice(message: string) {
    favoriteNotice.value = message
    if (noticeTimer !== undefined) window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => {
      favoriteNotice.value = null
      noticeTimer = undefined
    }, 2400)
  }

  async function toggleFavorite(track: QqTrack) {
    const alreadyFavorited = favoriteMidSet.value.has(track.mid)
    const action: 'add' | 'remove' = alreadyFavorited ? 'remove' : 'add'

    if (alreadyFavorited) {
      favorites.value = favorites.value.filter((item) => item.mid !== track.mid)
    } else {
      favorites.value = [track, ...favorites.value.filter((item) => item.mid !== track.mid)]
    }
    writeFavorites(favorites.value)
    showFavoriteNotice(action === 'add' ? `已收藏「${track.name}」` : `已取消收藏「${track.name}」`)

    try {
      const response = await fetch('./api/qqmusic/favorite', {
        method: 'POST',
        headers: {
          ...buildHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action,
          mid: track.mid,
          id: track.id,
          track,
        }),
      })
      if (response.ok) {
        const res = (await response.json()) as {
          syncedToQq?: boolean
          persistedToDb?: boolean
          message?: string
        }
        if ((res.syncedToQq || res.persistedToDb) && res.message) {
          showFavoriteNotice(res.message)
        }
      }
    } catch {
      // Local favorite state is already persisted.
    }
  }

  function buildHeaders() {
    const headers: Record<string, string> = {}
    const cookie = savedCookie.value.trim()
    if (cookie) headers['X-QQ-Music-Cookie'] = cookie
    const custom = customUserKey.value.trim()
    headers['X-Music-User'] = custom ? `user:${encodeURIComponent(custom)}` : `guest:${guestId}`
    return headers
  }

  async function apiGet<T>(path: string): Promise<T> {
    const response = await fetch(path, {
      headers: buildHeaders(),
      cache: 'no-store',
    })
    const text = await response.text()
    let data: (T & { error?: string }) | null = null
    try {
      data = text ? (JSON.parse(text) as T & { error?: string }) : null
    } catch {
      // Non-JSON response (e.g. 404 Not Found from static host or outdated backend)
    }
    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('接口未找到 (404)，请确认 Linux 服务端已更新并重启')
      }
      throw new Error(data?.error || `请求失败 (${response.status})`)
    }
    if (!data) {
      throw new Error('服务端返回了空响应或非 JSON 内容')
    }
    return data
  }

  function ensureAudio() {
    if (audio) return audio
    audio = new Audio()
    audio.preload = 'auto'
    audio.volume = isMuted.value ? 0 : volume.value

    audio.addEventListener('timeupdate', () => {
      if (audio) currentTime.value = audio.currentTime
    })
    audio.addEventListener('loadedmetadata', () => {
      if (audio && Number.isFinite(audio.duration)) {
        duration.value = audio.duration
      }
    })
    audio.addEventListener('play', () => {
      isPlaying.value = true
    })
    audio.addEventListener('pause', () => {
      isPlaying.value = false
    })
    audio.addEventListener('ended', () => {
      if (playMode.value === 'loop' && audio) {
        audio.currentTime = 0
        void audio.play().catch(() => {})
        return
      }
      void playNext()
    })
    audio.addEventListener('error', () => {
      isPlaying.value = false
      loadingTrack.value = false
      playbackError.value = '音频加载失败，可能链接已过期或需要 VIP 权限'
    })

    return audio
  }

  async function refreshAccount() {
    loadingAccount.value = true
    try {
      const status = await apiGet<QqAccountStatus>('./api/qqmusic/status')
      account.value = status

      const available = allPlaylistSummaries.value
      if (available.length > 0) {
        const preferred =
          available.find((item) => item.id === activePlaylistId.value) ?? available[0]!
        await selectPlaylist(preferred.id)
      }
    } catch (error) {
      account.value = {
        configured: hasLocalCookie.value,
        source: hasLocalCookie.value ? 'header' : 'none',
        loggedIn: false,
        uin: null,
        nickname: null,
        avatar: null,
        playlists: [],
        error: error instanceof Error ? error.message : '连接 QQ 音乐代理失败',
      }
    } finally {
      loadingAccount.value = false
    }
  }

  async function saveCookie(rawCookie: string) {
    const cleaned = rawCookie
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .replace(/^Cookie:\s*/i, '')
    savedCookie.value = cleaned
    writeStorage(STORAGE_COOKIE_KEY, cleaned)
    playbackError.value = null
    await refreshAccount()
    await hydrateLibraryFromDatabase(false)
  }

  async function clearCookie() {
    savedCookie.value = ''
    writeStorage(STORAGE_COOKIE_KEY, '')
    activePlaylist.value = null
    activePlaylistId.value = ''
    writeStorage(STORAGE_PLAYLIST_KEY, '')
    await refreshAccount()
    await hydrateLibraryFromDatabase(false)
  }

  async function selectPlaylist(playlistId: string) {
    const cleanId = playlistId.trim()
    if (!cleanId) return
    activePlaylistId.value = cleanId
    writeStorage(STORAGE_PLAYLIST_KEY, cleanId)
    playlistError.value = null

    if (isCustomPlaylistId(cleanId)) {
      const local = customPlaylists.value.find((item) => item.id === cleanId)
      if (!local) {
        playlistError.value = '未找到该自建歌单'
        activePlaylist.value = null
        return
      }
      loadingPlaylist.value = false
      activePlaylist.value = {
        id: local.id,
        name: local.name,
        cover: local.songs[0]?.cover ?? '',
        creator: '自建歌单',
        songs: [...local.songs],
      }
      if (queue.value.length === 0 && local.songs.length > 0) {
        queue.value = [...local.songs]
        currentIndex.value = 0
        duration.value = local.songs[0]!.duration
      }
      return
    }

    loadingPlaylist.value = true

    try {
      const endpoint =
        cleanId === DAILY_RECOMMEND_PLAYLIST_ID
          ? './api/qqmusic/daily-recommend'
          : `./api/qqmusic/playlist?id=${encodeURIComponent(cleanId)}`
      const detail = await apiGet<QqPlaylistDetail>(endpoint)
      if (cleanId === DAILY_RECOMMEND_PLAYLIST_ID) {
        dailyRecommendCount.value = detail.songs.length
      }
      activePlaylist.value = detail
      if (queue.value.length === 0 && detail.songs.length > 0) {
        queue.value = [...detail.songs]
        currentIndex.value = 0
        duration.value = detail.songs[0]!.duration
      }
    } catch (error) {
      playlistError.value = error instanceof Error ? error.message : '歌单加载失败'
    } finally {
      loadingPlaylist.value = false
    }
  }

  async function runSearch(keyword?: string) {
    const q = (keyword ?? searchQuery.value).trim()
    searchQuery.value = q
    if (!q) {
      searchResults.value = []
      searchError.value = null
      return
    }

    searching.value = true
    searchError.value = null
    try {
      const res = await apiGet<{ keyword: string; songs: QqTrack[] }>(
        `./api/qqmusic/search?q=${encodeURIComponent(q)}&limit=20`,
      )
      searchResults.value = res.songs
    } catch (error) {
      searchError.value = error instanceof Error ? error.message : '搜索失败'
    } finally {
      searching.value = false
    }
  }

  async function loadLyrics(mid: string, run: number) {
    lyrics.value = []
    try {
      const res = await apiGet<{ mid: string; lyric: string }>(
        `./api/qqmusic/lyric?mid=${encodeURIComponent(mid)}`,
      )
      if (run !== playGeneration) return
      lyrics.value = parseLrc(res.lyric)
    } catch {
      // Lyrics are optional; ignore errors.
    }
  }

  async function playTrack(track: QqTrack, nextQueue?: QqTrack[]) {
    if (nextQueue && nextQueue.length > 0) {
      queue.value = [...nextQueue]
    } else if (!queue.value.some((item) => item.mid === track.mid)) {
      queue.value = [track, ...queue.value]
    }

    const idx = queue.value.findIndex((item) => item.mid === track.mid)
    currentIndex.value = idx >= 0 ? idx : 0

    const run = ++playGeneration
    loadingTrack.value = true
    playbackError.value = null
    currentTime.value = 0
    duration.value = track.duration

    void loadLyrics(track.mid, run)

    try {
      const res = await apiGet<{ mid: string; url: string | null; message?: string }>(
        `./api/qqmusic/song-url?mid=${encodeURIComponent(track.mid)}&mediaMid=${encodeURIComponent(track.mediaMid)}`,
      )
      if (run !== playGeneration) return

      if (!res.url) {
        loadingTrack.value = false
        isPlaying.value = false
        playbackError.value = res.message ?? '无法播放该歌曲'
        return
      }

      const player = ensureAudio()
      player.src = res.url
      player.currentTime = 0
      await player.play()
      if (run === playGeneration) {
        loadingTrack.value = false
      }
    } catch (error) {
      if (run !== playGeneration) return
      loadingTrack.value = false
      isPlaying.value = false
      playbackError.value =
        error instanceof Error ? error.message : '播放失败，请检查 Cookie 状态'
    }
  }

  async function togglePlay() {
    if (!currentTrack.value) {
      const fallback = activePlaylist.value?.songs[0] ?? searchResults.value[0]
      if (fallback) {
        await playTrack(fallback, activePlaylist.value?.songs ?? searchResults.value)
      }
      return
    }

    const player = ensureAudio()
    if (!player.src) {
      await playTrack(currentTrack.value)
      return
    }

    if (player.paused) {
      playbackError.value = null
      try {
        await player.play()
      } catch {
        await playTrack(currentTrack.value)
      }
    } else {
      player.pause()
    }
  }

  async function playNext() {
    const total = queue.value.length
    if (total === 0) return

    let nextIndex = 0
    if (playMode.value === 'shuffle' && total > 1) {
      do {
        nextIndex = Math.floor(Math.random() * total)
      } while (nextIndex === currentIndex.value)
    } else {
      nextIndex = (currentIndex.value + 1) % total
    }

    const target = queue.value[nextIndex]
    if (target) await playTrack(target)
  }

  async function playPrev() {
    const total = queue.value.length
    if (total === 0) return

    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0
      return
    }

    const prevIndex = (currentIndex.value - 1 + total) % total
    const target = queue.value[prevIndex]
    if (target) await playTrack(target)
  }

  function seekToPercent(percent: number) {
    const total = duration.value || currentTrack.value?.duration || 0
    if (!audio || total <= 0) return
    const clamped = Math.min(100, Math.max(0, percent))
    const nextTime = (clamped / 100) * total
    audio.currentTime = nextTime
    currentTime.value = nextTime
  }

  function setVolume(next: number) {
    const clamped = Math.min(1, Math.max(0, next))
    volume.value = clamped
    isMuted.value = clamped === 0
    writeStorage(STORAGE_VOLUME_KEY, String(clamped))
    if (audio) audio.volume = clamped
  }

  function toggleMute() {
    isMuted.value = !isMuted.value
    if (audio) audio.volume = isMuted.value ? 0 : volume.value
  }

  function cyclePlayMode() {
    const order: QqPlayMode[] = ['sequence', 'loop', 'shuffle']
    const next = order[(order.indexOf(playMode.value) + 1) % order.length]!
    playMode.value = next
    writeStorage(STORAGE_MODE_KEY, next)
  }

  function ensureInitialized() {
    if (initialized) return
    initialized = true
    void hydrateLibraryFromDatabase()
    void refreshAccount()
  }

  return {
    savedCookie,
    hasLocalCookie,
    customUserKey,
    libraryUserKey,
    switchingUser,
    setCustomUserKey,
    clearCustomUserKey,
    account,
    loadingAccount,
    activePlaylistId,
    activePlaylist,
    loadingPlaylist,
    playlistError,
    searchQuery,
    searchResults,
    searching,
    searchError,
    favorites,
    customPlaylists,
    allPlaylistSummaries,
    favoriteNotice,
    isFavorite,
    isCustomPlaylistId,
    isTrackInCustomPlaylist,
    toggleFavorite,
    createCustomPlaylist,
    addTrackToCustomPlaylist,
    removeTrackFromCustomPlaylist,
    deleteCustomPlaylist,
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    loadingTrack,
    playbackError,
    currentTime,
    duration,
    progressPercent,
    volume,
    isMuted,
    playMode,
    lyrics,
    activeLyricIndex,
    currentLyricText,
    ensureInitialized,
    refreshAccount,
    saveCookie,
    clearCookie,
    selectPlaylist,
    runSearch,
    playTrack,
    togglePlay,
    playNext,
    playPrev,
    seekToPercent,
    setVolume,
    toggleMute,
    cyclePlayMode,
  }
}

let singletonStore: ReturnType<typeof createQqMusicStore> | null = null

export function useQqMusic() {
  if (!singletonStore) {
    singletonStore = createQqMusicStore()
  }
  singletonStore.ensureInitialized()
  return singletonStore
}
