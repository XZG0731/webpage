export interface QqTrack {
  id: string
  mid: string
  mediaMid: string
  name: string
  artists: string
  albumName: string
  albumMid: string
  cover: string
  duration: number
  isVip: boolean
}

export interface QqPlaylistSummary {
  id: string
  name: string
  cover: string
  songCount: number
  isFavorite?: boolean
  isDaily?: boolean
  isCustom?: boolean
}

export interface QqCustomPlaylist {
  id: string
  name: string
  createdAt: number
  songs: QqTrack[]
}

export interface QqPlaylistDetail {
  id: string
  name: string
  cover: string
  creator: string
  songs: QqTrack[]
}

export interface QqAccountStatus {
  configured: boolean
  source: 'header' | 'saved' | 'env' | 'none'
  loggedIn: boolean
  uin: string | null
  nickname: string | null
  avatar: string | null
  playlists: QqPlaylistSummary[]
  error: string | null
}

export interface QqQrCreateResult {
  sessionId: string
  qrImage: string
  expiresInSec: number
}

export interface QqQrStatusResult {
  state: 'waiting' | 'scanned' | 'expired' | 'success' | 'error'
  message: string
  cookie?: string
  uin?: string
  nickname?: string
  savedToServer?: boolean
}

export interface QqLyricLine {
  time: number
  text: string
}

export type QqPlayMode = 'sequence' | 'loop' | 'shuffle'
