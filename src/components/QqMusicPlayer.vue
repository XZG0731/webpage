<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Disc3,
  ExternalLink,
  FolderPlus,
  Heart,
  KeyRound,
  ListMusic,
  ListPlus,
  LoaderCircle,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-vue-next'
import {
  DAILY_RECOMMEND_PLAYLIST_ID,
  formatDuration,
  useQqMusic,
} from '@/composables/useQqMusic'
import type { QqTrack } from '@/types/qqMusic'

type DrawerTab = 'playlist' | 'favorites' | 'search' | 'account'

const {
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
  currentLyricText,
  refreshAccount,
  saveCookie,
  clearCookie,
  createQrLogin,
  pollQrLogin,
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
} = useQqMusic()

const rootRef = ref<HTMLElement | null>(null)
const isHovered = ref(false)
const isPinned = ref(false)
const drawerOpen = ref(false)
const activeTab = ref<DrawerTab>('playlist')
const cookieDraft = ref(savedCookie.value)
const userKeyDraft = ref(customUserKey.value)
const customPlaylistId = ref('')
const savingCookie = ref(false)
const saveToServer = ref(true)
const showManualCookie = ref(false)
const qrSessionId = ref('')
const qrImage = ref('')
const qrState = ref<'idle' | 'loading' | 'waiting' | 'scanned' | 'expired' | 'success' | 'error'>('idle')
const qrMessage = ref('点击下方按钮生成手机 QQ 扫码登录二维码')
let qrPollTimer: number | undefined
const playlistPickerOpen = ref(false)
const pickerTrack = ref<QqTrack | null>(null)
const newPlaylistName = ref('')
let closeTimer: number | undefined

const isViewingCustomPlaylist = computed(() => isCustomPlaylistId(activePlaylistId.value))
const isViewingDailyRecommend = computed(
  () => activePlaylistId.value === DAILY_RECOMMEND_PLAYLIST_ID,
)

watch(savedCookie, (value) => {
  cookieDraft.value = value
})

watch(customUserKey, (value) => {
  userKeyDraft.value = value
})

const activeSpaceLabel = computed(() => {
  const key = libraryUserKey.value
  if (key.startsWith('user:')) return `自定义口令：${key.slice(5)}`
  if (key.startsWith('qq:')) return `QQ 账号空间 (${key.slice(3)})`
  if (key.startsWith('guest:')) return `独立访客 (${key.slice(6)})`
  return '正在连接数据库空间…'
})

async function handleSwitchUserKey() {
  await setCustomUserKey(userKeyDraft.value)
}

async function handleClearUserKey() {
  userKeyDraft.value = ''
  await clearCustomUserKey()
}

const isExpanded = computed(() => isHovered.value || isPinned.value || drawerOpen.value)
const isLoggedIn = computed(() => Boolean(account.value?.loggedIn))

const notchText = computed(() => {
  if (isPlaying.value && currentLyricText.value) return currentLyricText.value
  if (currentTrack.value) return `${currentTrack.value.name} · ${currentTrack.value.artists}`
  if (isLoggedIn.value) return `QQ 音乐 · ${account.value?.nickname ?? '已连接'}`
  return 'QQ 音乐'
})

const statusLabel = computed(() => {
  if (loadingAccount.value) return '连接中…'
  if (isLoggedIn.value) return account.value?.nickname || 'QQ 音乐'
  return '绑定 QQ 账号'
})

const trackTitle = computed(() => {
  if (currentTrack.value) return currentTrack.value.name
  if (isLoggedIn.value) return '选择歌单或搜索歌曲'
  return 'QQ 音乐播放器'
})

const trackSubtitle = computed(() => {
  if (favoriteNotice.value) return favoriteNotice.value
  if (playbackError.value) return playbackError.value
  if (currentLyricText.value && isPlaying.value) return currentLyricText.value
  if (currentTrack.value) return currentTrack.value.artists
  if (isLoggedIn.value) {
    const count = account.value?.playlists.length ?? 0
    return count > 0 ? `已同步 ${count} 个歌单 · 点击展开` : '点击展开搜索或导入歌单'
  }
  return '粘贴已登录 y.qq.com Cookie 即可播放'
})

const currentTrackFavorited = computed(() => isFavorite(currentTrack.value?.mid))

const playModeTitle = computed(() => {
  if (playMode.value === 'loop') return '单曲循环'
  if (playMode.value === 'shuffle') return '随机播放'
  return '顺序播放'
})

const volumePercent = computed(() => Math.round((isMuted.value ? 0 : volume.value) * 100))

function clearCloseTimer() {
  if (closeTimer !== undefined) {
    window.clearTimeout(closeTimer)
    closeTimer = undefined
  }
}

function handlePointerEnter() {
  clearCloseTimer()
  isHovered.value = true
}

function handlePointerLeave() {
  clearCloseTimer()
  closeTimer = window.setTimeout(() => {
    isHovered.value = false
    closeTimer = undefined
  }, 260)
}

function openDrawer(tab?: DrawerTab) {
  clearCloseTimer()
  isHovered.value = true
  if (tab) activeTab.value = tab
  else if (!isLoggedIn.value) activeTab.value = 'account'
  drawerOpen.value = true
}

function toggleDrawer(tab?: DrawerTab) {
  if (drawerOpen.value && (!tab || activeTab.value === tab)) {
    drawerOpen.value = false
    return
  }
  openDrawer(tab)
}

async function handleSaveCookie() {
  savingCookie.value = true
  try {
    await saveCookie(cookieDraft.value, saveToServer.value)
    if (account.value?.loggedIn) {
      activeTab.value = 'playlist'
    }
  } finally {
    savingCookie.value = false
  }
}

async function handleClearCookie() {
  cookieDraft.value = ''
  await clearCookie(account.value?.source === 'saved' || saveToServer.value)
}

function stopQrPolling() {
  if (qrPollTimer !== undefined) {
    window.clearTimeout(qrPollTimer)
    qrPollTimer = undefined
  }
}

async function startQrLogin() {
  stopQrPolling()
  qrState.value = 'loading'
  qrMessage.value = '正在向 QQ 申请登录二维码…'
  qrImage.value = ''
  qrSessionId.value = ''
  try {
    const res = await createQrLogin()
    qrSessionId.value = res.sessionId
    qrImage.value = res.qrImage
    qrState.value = 'waiting'
    qrMessage.value = '请使用手机 QQ 扫描二维码'
    scheduleQrPoll(res.sessionId)
  } catch (err) {
    qrState.value = 'error'
    qrMessage.value = err instanceof Error ? err.message : '获取二维码失败，请重试'
  }
}

function scheduleQrPoll(sessionId: string) {
  stopQrPolling()
  qrPollTimer = window.setTimeout(async () => {
    if (qrSessionId.value !== sessionId || !drawerOpen.value || activeTab.value !== 'account') return
    const result = await pollQrLogin(sessionId, saveToServer.value)
    if (qrSessionId.value !== sessionId) return
    qrState.value = result.state
    qrMessage.value = result.message
    if (result.state === 'waiting' || result.state === 'scanned') {
      scheduleQrPoll(sessionId)
    } else if (result.state === 'success') {
      stopQrPolling()
      window.setTimeout(() => {
        if (account.value?.loggedIn && activeTab.value === 'account') {
          activeTab.value = 'playlist'
        }
      }, 900)
    }
  }, 1800)
}

watch(
  [drawerOpen, activeTab, isLoggedIn],
  ([open, tab, logged]) => {
    if (open && tab === 'account' && !logged) {
      if (qrState.value === 'idle' || qrState.value === 'expired' || qrState.value === 'error') {
        void startQrLogin()
      }
    } else {
      stopQrPolling()
    }
  },
)

async function handleImportPlaylist() {
  const raw = customPlaylistId.value.trim()
  if (!raw) return

  const urlMatch = raw.match(/playlist\/(\d+)/i)
  const numericId = urlMatch ? urlMatch[1]! : /^\d+$/.test(raw) ? raw : ''

  if (numericId) {
    await selectPlaylist(numericId)
    customPlaylistId.value = ''
    return
  }

  activeTab.value = 'search'
  customPlaylistId.value = ''
  await runSearch(raw)
}

function handleProgressClick(event: MouseEvent) {
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const rect = target.getBoundingClientRect()
  if (rect.width <= 0) return
  const percent = ((event.clientX - rect.left) / rect.width) * 100
  seekToPercent(percent)
}

function handleVolumeInput(event: Event) {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  setVolume(Number(input.value) / 100)
}

function openPlaylistPicker(track?: QqTrack | null) {
  pickerTrack.value = track ?? null
  newPlaylistName.value = ''
  drawerOpen.value = true
  playlistPickerOpen.value = true
}

function closePlaylistPicker() {
  playlistPickerOpen.value = false
  pickerTrack.value = null
  newPlaylistName.value = ''
}

function handleCreateAndAddPlaylist() {
  const name = newPlaylistName.value.trim()
  if (!name) return
  const created = createCustomPlaylist(name, pickerTrack.value ?? undefined)
  if (created) {
    if (!pickerTrack.value) {
      activeTab.value = 'playlist'
    }
    closePlaylistPicker()
  }
}

function handlePickExistingPlaylist(playlistId: string) {
  if (!pickerTrack.value) {
    void selectPlaylist(playlistId)
    activeTab.value = 'playlist'
    closePlaylistPicker()
    return
  }
  addTrackToCustomPlaylist(playlistId, pickerTrack.value)
  closePlaylistPicker()
}

function handlePickFavorites() {
  if (!pickerTrack.value) return
  if (!isFavorite(pickerTrack.value.mid)) {
    void toggleFavorite(pickerTrack.value)
  }
  closePlaylistPicker()
}

function handleDocumentPointerDown(event: PointerEvent) {
  const root = rootRef.value
  const target = event.target
  if (root && target instanceof Node && !root.contains(target)) {
    playlistPickerOpen.value = false
    drawerOpen.value = false
    isHovered.value = false
  }
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (playlistPickerOpen.value) {
      closePlaylistPicker()
    } else if (drawerOpen.value) {
      drawerOpen.value = false
    } else if (isPinned.value || isHovered.value) {
      isPinned.value = false
      isHovered.value = false
    }
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  clearCloseTimer()
  stopQrPolling()
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
})
</script>

<template>
  <div
    ref="rootRef"
    class="qq-dock"
    :class="{
      'is-expanded': isExpanded,
      'is-playing': isPlaying,
      'is-drawer-open': drawerOpen,
    }"
    @pointerenter="handlePointerEnter"
    @pointerleave="handlePointerLeave"
  >
    <!-- Top-edge minimalist notch pill (always visible at top center) -->
    <button
      type="button"
      class="qq-notch"
      :aria-expanded="isExpanded"
      aria-label="展开顶部 QQ 音乐栏"
      @click="isHovered = !isExpanded"
    >
      <span class="qq-notch__eq" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span class="qq-notch__text">{{ notchText }}</span>
      <ChevronDown class="qq-notch__arrow" :size="13" :stroke-width="2.2" aria-hidden="true" />
    </button>

    <!-- Slide-down frosted glass top music bar -->
    <div class="qq-panel-wrap">
      <div class="qq-bar">
        <div
          v-if="currentTrack?.cover"
          class="qq-bar__ambient"
          :style="{ backgroundImage: `url(${currentTrack.cover})` }"
          aria-hidden="true"
        />

        <div class="qq-bar__main">
          <!-- Left: Cover + Track Info -->
          <div class="qq-bar__left">
            <button
              type="button"
              class="qq-cover-btn"
              :title="drawerOpen ? '收起歌单面板' : '打开歌单面板'"
              @click="toggleDrawer('playlist')"
            >
              <img
                v-if="currentTrack?.cover"
                class="qq-cover-btn__img"
                :src="currentTrack.cover"
                alt=""
                referrerpolicy="no-referrer"
              />
              <Disc3 v-else class="qq-cover-btn__disc" :size="20" :stroke-width="1.8" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-meta-btn"
              @click="toggleDrawer()"
            >
              <span class="qq-meta-btn__title-row">
                <span class="qq-meta-btn__title">{{ trackTitle }}</span>
                <span v-if="currentTrack?.isVip" class="qq-vip-badge">VIP</span>
              </span>
              <span
                class="qq-meta-btn__sub"
                :class="{
                  'is-error': Boolean(playbackError) && !favoriteNotice,
                  'is-notice': Boolean(favoriteNotice),
                }"
              >
                {{ trackSubtitle }}
              </span>
            </button>

            <button
              v-if="currentTrack"
              type="button"
              class="qq-fav-btn"
              :class="{ 'is-favorited': currentTrackFavorited }"
              :aria-pressed="currentTrackFavorited"
              :aria-label="currentTrackFavorited ? '取消收藏当前歌曲' : '收藏当前歌曲'"
              :title="currentTrackFavorited ? '取消收藏' : '收藏歌曲'"
              @click="toggleFavorite(currentTrack)"
            >
              <Heart
                :size="15"
                :stroke-width="2"
                :fill="currentTrackFavorited ? 'currentColor' : 'none'"
                aria-hidden="true"
              />
            </button>

            <button
              v-if="currentTrack"
              type="button"
              class="qq-fav-btn"
              aria-label="添加当前歌曲到歌单"
              title="添加到歌单"
              @click="openPlaylistPicker(currentTrack)"
            >
              <ListPlus :size="15" :stroke-width="2" aria-hidden="true" />
            </button>
          </div>

          <!-- Center: Transport Controls -->
          <div class="qq-bar__center">
            <button
              type="button"
              class="qq-ctrl-btn"
              :title="playModeTitle"
              :aria-label="playModeTitle"
              @click="cyclePlayMode"
            >
              <Repeat1 v-if="playMode === 'loop'" :size="14" aria-hidden="true" />
              <Shuffle v-else-if="playMode === 'shuffle'" :size="14" aria-hidden="true" />
              <Repeat v-else :size="14" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-ctrl-btn"
              aria-label="上一首"
              title="上一首"
              :disabled="!currentTrack"
              @click="playPrev"
            >
              <SkipBack :size="16" :stroke-width="2" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-play-btn"
              :aria-label="isPlaying ? '暂停' : '播放'"
              :title="isPlaying ? '暂停' : '播放'"
              @click="isLoggedIn || currentTrack ? togglePlay() : openDrawer('account')"
            >
              <LoaderCircle
                v-if="loadingTrack"
                class="qq-spin"
                :size="18"
                :stroke-width="2.2"
                aria-hidden="true"
              />
              <Pause v-else-if="isPlaying" :size="18" :stroke-width="2.2" aria-hidden="true" />
              <Play v-else :size="18" :stroke-width="2.2" class="qq-play-icon" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-ctrl-btn"
              aria-label="下一首"
              title="下一首"
              :disabled="!currentTrack"
              @click="playNext"
            >
              <SkipForward :size="16" :stroke-width="2" aria-hidden="true" />
            </button>

            <span class="qq-time-compact">
              {{ formatDuration(currentTime) }}<span>/</span>{{ formatDuration(duration || currentTrack?.duration || 0) }}
            </span>
          </div>

          <!-- Right: Volume + Playlist/Search/Account + Pin -->
          <div class="qq-bar__right">
            <div class="qq-volume-inline">
              <button
                type="button"
                class="qq-ctrl-btn"
                :aria-label="isMuted ? '取消静音' : '静音'"
                :title="isMuted ? '取消静音' : '静音'"
                @click="toggleMute"
              >
                <VolumeX v-if="isMuted || volumePercent === 0" :size="15" aria-hidden="true" />
                <Volume2 v-else :size="15" aria-hidden="true" />
              </button>
              <input
                type="range"
                min="0"
                max="100"
                :value="volumePercent"
                class="qq-volume-slider"
                aria-label="音乐音量"
                @input="handleVolumeInput"
              />
            </div>

            <div class="qq-bar__divider" aria-hidden="true" />

            <button
              type="button"
              class="qq-icon-chip"
              :class="{ 'is-active': drawerOpen && activeTab === 'playlist' }"
              title="我的歌单"
              @click="toggleDrawer('playlist')"
            >
              <ListMusic :size="14" :stroke-width="2" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-icon-chip"
              :class="{ 'is-active': drawerOpen && activeTab === 'favorites' }"
              :title="`我的收藏 (${favorites.length})`"
              @click="toggleDrawer('favorites')"
            >
              <Heart
                :size="14"
                :stroke-width="2"
                :fill="drawerOpen && activeTab === 'favorites' ? 'currentColor' : 'none'"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              class="qq-icon-chip"
              :class="{ 'is-active': drawerOpen && activeTab === 'search' }"
              title="搜索 QQ 音乐"
              @click="toggleDrawer('search')"
            >
              <Search :size="14" :stroke-width="2" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-account-btn"
              :class="{ 'is-connected': isLoggedIn, 'is-active': drawerOpen && activeTab === 'account' }"
              :title="isLoggedIn ? `已登录：${account?.nickname}` : '绑定 QQ 账号'"
              @click="toggleDrawer('account')"
            >
              <img
                v-if="isLoggedIn && account?.avatar"
                class="qq-account-btn__avatar"
                :src="account.avatar"
                alt=""
                referrerpolicy="no-referrer"
              />
              <KeyRound v-else :size="13" :stroke-width="2" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="qq-icon-chip"
              :class="{ 'is-active': isPinned }"
              :title="isPinned ? '取消固定顶部栏' : '固定展开顶部栏'"
              :aria-pressed="isPinned"
              @click="isPinned = !isPinned"
            >
              <PinOff v-if="isPinned" :size="13" :stroke-width="2" aria-hidden="true" />
              <Pin v-else :size="13" :stroke-width="2" aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- Bottom sleek interactive progress bar -->
        <div
          class="qq-progress-track"
          role="progressbar"
          :aria-valuenow="Math.round(progressPercent)"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-label="播放进度"
          @click="handleProgressClick"
        >
          <span class="qq-progress-fill" :style="{ width: `${progressPercent}%` }" />
        </div>
      </div>

      <!-- Expandable Dropdown Drawer (Playlist / Search / Account) -->
      <Transition name="qq-drawer">
        <section
          v-if="drawerOpen"
          class="qq-drawer"
          aria-label="QQ 音乐面板"
        >
          <div class="qq-drawer__head">
            <div class="qq-tabs" role="tablist" aria-label="QQ 音乐功能切换">
              <button
                type="button"
                role="tab"
                class="qq-tab"
                :aria-selected="activeTab === 'playlist'"
                @click="activeTab = 'playlist'"
              >
                <ListMusic :size="14" :stroke-width="2" aria-hidden="true" />
                歌单
              </button>
              <button
                type="button"
                role="tab"
                class="qq-tab"
                :aria-selected="activeTab === 'favorites'"
                @click="activeTab = 'favorites'"
              >
                <Heart :size="13" :stroke-width="2" aria-hidden="true" />
                收藏
                <span v-if="favorites.length > 0" class="qq-tab__badge">{{ favorites.length }}</span>
              </button>
              <button
                type="button"
                role="tab"
                class="qq-tab"
                :aria-selected="activeTab === 'search'"
                @click="activeTab = 'search'"
              >
                <Search :size="14" :stroke-width="2" aria-hidden="true" />
                搜索
              </button>
              <button
                type="button"
                role="tab"
                class="qq-tab"
                :aria-selected="activeTab === 'account'"
                @click="activeTab = 'account'"
              >
                <KeyRound :size="14" :stroke-width="2" aria-hidden="true" />
                账号 · {{ statusLabel }}
              </button>
            </div>

            <button
              type="button"
              class="qq-close-btn"
              aria-label="关闭面板"
              @click="drawerOpen = false"
            >
              <X :size="15" :stroke-width="2" aria-hidden="true" />
            </button>
          </div>

          <!-- Playlist Tab -->
          <div v-if="activeTab === 'playlist'" class="qq-drawer__body">
            <div class="qq-playlist-chips">
              <button
                v-for="item in allPlaylistSummaries"
                :key="item.id"
                type="button"
                class="qq-playlist-chip"
                :class="{
                  'is-active': activePlaylistId === item.id,
                  'is-daily': item.isDaily,
                  'is-custom': item.isCustom,
                }"
                @click="selectPlaylist(item.id)"
              >
                <Heart v-if="item.isFavorite" :size="12" :stroke-width="2.2" aria-hidden="true" />
                <Sparkles v-else-if="item.isDaily" :size="12" :stroke-width="2.2" aria-hidden="true" />
                <ListMusic v-else-if="item.isCustom" :size="12" :stroke-width="2.1" aria-hidden="true" />
                <span>{{ item.name }}</span>
                <span class="qq-playlist-chip__count">{{ item.songCount }}</span>
              </button>

              <button
                type="button"
                class="qq-playlist-chip qq-playlist-chip--new"
                title="新建本地歌单"
                @click="openPlaylistPicker(null)"
              >
                <Plus :size="12" :stroke-width="2.4" aria-hidden="true" />
                <span>新建歌单</span>
              </button>
            </div>

            <div v-if="isViewingDailyRecommend && activePlaylist" class="qq-custom-bar">
              <span class="qq-custom-bar__meta">
                {{ activePlaylist.creator || 'QQ 音乐每日推荐' }} · {{ activePlaylist.songs.length }} 首
              </span>
              <button
                type="button"
                class="qq-custom-bar__refresh"
                :disabled="loadingPlaylist"
                @click="selectPlaylist(DAILY_RECOMMEND_PLAYLIST_ID)"
              >
                <RefreshCw
                  :size="12"
                  :stroke-width="2"
                  :class="{ 'qq-spin': loadingPlaylist }"
                  aria-hidden="true"
                />
                换一批
              </button>
            </div>

            <div v-else-if="isViewingCustomPlaylist && activePlaylist" class="qq-custom-bar">
              <span class="qq-custom-bar__meta">
                自建歌单 · {{ activePlaylist.songs.length }} 首歌曲
              </span>
              <button
                type="button"
                class="qq-custom-bar__del"
                @click="deleteCustomPlaylist(activePlaylist.id)"
              >
                <Trash2 :size="12" :stroke-width="2" aria-hidden="true" />
                删除歌单
              </button>
            </div>

            <form class="qq-inline-form" @submit.prevent="handleImportPlaylist">
              <input
                v-model="customPlaylistId"
                type="text"
                class="qq-inline-input"
                placeholder="输入歌单 ID 加载，或输入歌名/歌手搜索…"
                aria-label="歌单 ID 或搜索关键词"
              />
              <button type="submit" class="qq-inline-submit" :disabled="!customPlaylistId.trim()">
                前往
              </button>
            </form>

            <div v-if="loadingPlaylist" class="qq-empty">
              <LoaderCircle class="qq-spin" :size="18" aria-hidden="true" />
              <span>正在加载歌单…</span>
            </div>
            <div v-else-if="playlistError" class="qq-empty is-error">
              <span>{{ playlistError }}</span>
            </div>
            <div v-else-if="!activePlaylist?.songs.length" class="qq-empty">
              <span>
                {{
                  isLoggedIn
                    ? '当前歌单暂无可显示的歌曲'
                    : '请先在「账号」页填入已登录的 QQ 音乐 Cookie，或在上方输入公开歌单 ID。'
                }}
              </span>
              <button
                v-if="!isLoggedIn"
                type="button"
                class="qq-primary-btn"
                @click="activeTab = 'account'"
              >
                去绑定 QQ 音乐 Cookie
              </button>
            </div>
            <ul v-else class="qq-track-list">
              <li v-for="(song, idx) in activePlaylist.songs" :key="song.mid" class="qq-track-item">
                <button
                  type="button"
                  class="qq-track-row"
                  :class="{ 'is-current': currentTrack?.mid === song.mid }"
                  @click="playTrack(song, activePlaylist.songs)"
                >
                  <span class="qq-track-row__index">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <img
                    class="qq-track-row__cover"
                    :src="song.cover"
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                  />
                  <span class="qq-track-row__info">
                    <span class="qq-track-row__name">
                      {{ song.name }}
                      <span v-if="song.isVip" class="qq-vip-badge">VIP</span>
                    </span>
                    <span class="qq-track-row__artist">{{ song.artists }}</span>
                  </span>
                  <span class="qq-track-row__dur">{{ formatDuration(song.duration) }}</span>
                </button>
                <button
                  type="button"
                  class="qq-row-fav"
                  title="添加到歌单"
                  aria-label="添加到歌单"
                  @click="openPlaylistPicker(song)"
                >
                  <ListPlus :size="14" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  v-if="isViewingCustomPlaylist && activePlaylist"
                  type="button"
                  class="qq-row-fav qq-row-fav--danger"
                  title="从当前歌单移除"
                  aria-label="从当前歌单移除"
                  @click="removeTrackFromCustomPlaylist(activePlaylist.id, song.mid)"
                >
                  <Trash2 :size="13" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="qq-row-fav"
                  :class="{ 'is-favorited': isFavorite(song.mid) }"
                  :aria-pressed="isFavorite(song.mid)"
                  :title="isFavorite(song.mid) ? '取消收藏' : '收藏'"
                  @click="toggleFavorite(song)"
                >
                  <Heart
                    :size="14"
                    :stroke-width="2"
                    :fill="isFavorite(song.mid) ? 'currentColor' : 'none'"
                    aria-hidden="true"
                  />
                </button>
              </li>
            </ul>
          </div>

          <!-- Favorites Tab -->
          <div v-else-if="activeTab === 'favorites'" class="qq-drawer__body">
            <div v-if="favorites.length === 0" class="qq-empty">
              <Heart :size="20" :stroke-width="1.6" aria-hidden="true" />
              <span>还没有收藏歌曲，点击播放器或歌单里的爱心图标即可收藏。</span>
            </div>
            <ul v-else class="qq-track-list">
              <li v-for="(song, idx) in favorites" :key="song.mid" class="qq-track-item">
                <button
                  type="button"
                  class="qq-track-row"
                  :class="{ 'is-current': currentTrack?.mid === song.mid }"
                  @click="playTrack(song, favorites)"
                >
                  <span class="qq-track-row__index">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <img
                    class="qq-track-row__cover"
                    :src="song.cover"
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                  />
                  <span class="qq-track-row__info">
                    <span class="qq-track-row__name">
                      {{ song.name }}
                      <span v-if="song.isVip" class="qq-vip-badge">VIP</span>
                    </span>
                    <span class="qq-track-row__artist">{{ song.artists }}</span>
                  </span>
                  <span class="qq-track-row__dur">{{ formatDuration(song.duration) }}</span>
                </button>
                <button
                  type="button"
                  class="qq-row-fav"
                  title="添加到歌单"
                  aria-label="添加到歌单"
                  @click="openPlaylistPicker(song)"
                >
                  <ListPlus :size="14" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="qq-row-fav is-favorited"
                  aria-pressed="true"
                  title="取消收藏"
                  @click="toggleFavorite(song)"
                >
                  <Heart :size="14" :stroke-width="2" fill="currentColor" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </div>

          <!-- Search Tab -->
          <div v-else-if="activeTab === 'search'" class="qq-drawer__body">
            <form class="qq-inline-form" @submit.prevent="runSearch()">
              <input
                v-model="searchQuery"
                type="search"
                class="qq-inline-input"
                placeholder="搜索歌名、歌手或专辑…"
                aria-label="搜索 QQ 音乐"
              />
              <button type="submit" class="qq-inline-submit" :disabled="searching">
                搜索
              </button>
            </form>

            <div v-if="searching" class="qq-empty">
              <LoaderCircle class="qq-spin" :size="18" aria-hidden="true" />
              <span>正在搜索 QQ 音乐…</span>
            </div>
            <div v-else-if="searchError" class="qq-empty is-error">
              <span>{{ searchError }}</span>
            </div>
            <div v-else-if="searchResults.length === 0" class="qq-empty">
              <span>输入关键词搜索 QQ 音乐曲库</span>
            </div>
            <ul v-else class="qq-track-list">
              <li v-for="(song, idx) in searchResults" :key="song.mid" class="qq-track-item">
                <button
                  type="button"
                  class="qq-track-row"
                  :class="{ 'is-current': currentTrack?.mid === song.mid }"
                  @click="playTrack(song, searchResults)"
                >
                  <span class="qq-track-row__index">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <img
                    class="qq-track-row__cover"
                    :src="song.cover"
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                  />
                  <span class="qq-track-row__info">
                    <span class="qq-track-row__name">
                      {{ song.name }}
                      <span v-if="song.isVip" class="qq-vip-badge">VIP</span>
                    </span>
                    <span class="qq-track-row__artist">{{ song.artists }}</span>
                  </span>
                  <span class="qq-track-row__dur">{{ formatDuration(song.duration) }}</span>
                </button>
                <button
                  type="button"
                  class="qq-row-fav"
                  title="添加到歌单"
                  aria-label="添加到歌单"
                  @click="openPlaylistPicker(song)"
                >
                  <ListPlus :size="14" :stroke-width="2" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="qq-row-fav"
                  :class="{ 'is-favorited': isFavorite(song.mid) }"
                  :aria-pressed="isFavorite(song.mid)"
                  :title="isFavorite(song.mid) ? '取消收藏' : '收藏'"
                  @click="toggleFavorite(song)"
                >
                  <Heart
                    :size="14"
                    :stroke-width="2"
                    :fill="isFavorite(song.mid) ? 'currentColor' : 'none'"
                    aria-hidden="true"
                  />
                </button>
              </li>
            </ul>
          </div>

          <!-- Account / Cookie Tab -->
          <div v-else class="qq-drawer__body qq-account-panel">
            <!-- User Library Space Switcher -->
            <div class="qq-space-card">
              <div class="qq-account-card__info">
                <UserRound :size="18" class="qq-ok-icon" aria-hidden="true" />
                <div>
                  <p class="qq-account-card__title">收藏空间 · {{ activeSpaceLabel }}</p>
                  <p class="qq-account-card__desc">
                    已登 QQ 自动按 QQ 号隔离；也可输入自定义口令切换空间并跨设备同步
                  </p>
                </div>
              </div>

              <form class="qq-space-form" @submit.prevent="handleSwitchUserKey">
                <input
                  v-model="userKeyDraft"
                  type="text"
                  class="qq-space-input"
                  maxlength="80"
                  placeholder="输入昵称或口令（如 xzg）…"
                  aria-label="自定义用户口令"
                />
                <button
                  type="submit"
                  class="qq-primary-btn qq-space-btn"
                  :disabled="switchingUser || !userKeyDraft.trim()"
                >
                  {{ switchingUser ? '切换中…' : '切换空间' }}
                </button>
                <button
                  v-if="customUserKey"
                  type="button"
                  class="qq-danger-btn qq-space-btn"
                  :disabled="switchingUser"
                  @click="handleClearUserKey"
                >
                  恢复默认
                </button>
              </form>
            </div>

            <div class="qq-account-card" :class="{ 'is-connected': isLoggedIn }">
              <div class="qq-account-card__info">
                <CheckCircle2 v-if="isLoggedIn" :size="18" class="qq-ok-icon" aria-hidden="true" />
                <KeyRound v-else :size="18" class="qq-muted-icon" aria-hidden="true" />
                <div>
                  <p class="qq-account-card__title">
                    {{ isLoggedIn ? `${account?.nickname} (${account?.uin})` : '尚未绑定 QQ 音乐账号' }}
                  </p>
                  <p class="qq-account-card__desc">
                    <template v-if="isLoggedIn">
                      登录态来源：{{
                        account?.source === 'saved'
                          ? '服务端自动持久化（多设备共享）'
                          : account?.source === 'env'
                            ? '服务端 .env.local'
                            : '本地浏览器存储'
                      }}
                    </template>
                    <template v-else-if="account?.error">
                      {{ account.error }}
                    </template>
                    <template v-else>
                      使用手机 QQ 扫码即可自动保存 Cookie 并同步歌单
                    </template>
                  </p>
                </div>
              </div>

              <button
                type="button"
                class="qq-ctrl-btn"
                title="刷新登录态"
                :disabled="loadingAccount"
                @click="refreshAccount"
              >
                <RefreshCw
                  :size="14"
                  :class="{ 'qq-spin': loadingAccount }"
                  aria-hidden="true"
                />
              </button>
            </div>

            <!-- QQ QR Code Scan Login Card -->
            <div class="qq-qr-card">
              <div class="qq-qr-card__head">
                <div class="qq-qr-card__title">
                  <QrCode :size="15" aria-hidden="true" />
                  <span>{{ isLoggedIn ? '重新扫码 / 切换 QQ 账号' : '手机 QQ 扫码登录' }}</span>
                </div>
                <button
                  type="button"
                  class="qq-qr-refresh"
                  :disabled="qrState === 'loading'"
                  @click="startQrLogin"
                >
                  <RefreshCw :size="12" :class="{ 'qq-spin': qrState === 'loading' }" aria-hidden="true" />
                  <span>{{ qrImage ? '刷新二维码' : '获取二维码' }}</span>
                </button>
              </div>

              <div v-if="qrImage || qrState === 'loading'" class="qq-qr-stage">
                <div class="qq-qr-frame" :class="`is-${qrState}`">
                  <LoaderCircle
                    v-if="qrState === 'loading'"
                    :size="28"
                    class="qq-spin qq-qr-loader"
                    aria-hidden="true"
                  />
                  <img
                    v-else-if="qrImage"
                    :src="qrImage"
                    alt="QQ 音乐扫码登录二维码"
                    class="qq-qr-img"
                  />
                  <button
                    v-if="qrState === 'expired' || qrState === 'error'"
                    type="button"
                    class="qq-qr-overlay"
                    @click="startQrLogin"
                  >
                    <RefreshCw :size="18" aria-hidden="true" />
                    <span>点击刷新</span>
                  </button>
                </div>

                <div class="qq-qr-info">
                  <p class="qq-qr-status" :class="`is-${qrState}`">{{ qrMessage }}</p>
                  <label class="qq-qr-sync-opt">
                    <input v-model="saveToServer" type="checkbox" />
                    <span>同步保存到服务端（换设备/清缓存免重登）</span>
                  </label>
                </div>
              </div>

              <div v-else class="qq-qr-idle-bar">
                <label class="qq-qr-sync-opt">
                  <input v-model="saveToServer" type="checkbox" />
                  <span>同步保存到服务端（多设备免重登）</span>
                </label>
                <button
                  v-if="hasLocalCookie || account?.source === 'saved'"
                  type="button"
                  class="qq-danger-btn"
                  @click="handleClearCookie"
                >
                  <Trash2 :size="13" aria-hidden="true" />
                  退出登录
                </button>
              </div>
            </div>

            <!-- Collapsible Manual Cookie Fallback -->
            <div class="qq-manual-wrap">
              <button
                type="button"
                class="qq-manual-toggle"
                @click="showManualCookie = !showManualCookie"
              >
                <KeyRound :size="12" aria-hidden="true" />
                <span>{{ showManualCookie ? '收起手动粘贴 Cookie' : '高级选项：手动粘贴 y.qq.com Cookie' }}</span>
                <ChevronDown
                  :size="13"
                  class="qq-manual-arrow"
                  :class="{ 'is-open': showManualCookie }"
                  aria-hidden="true"
                />
              </button>

              <div v-if="showManualCookie" class="qq-manual-body">
                <ol class="qq-guide-steps">
                  <li>
                    打开
                    <a href="https://y.qq.com" target="_blank" rel="noopener noreferrer">
                      y.qq.com <ExternalLink :size="11" aria-hidden="true" />
                    </a>
                    并登录 QQ 账号，按 <code>F12</code> → <strong>Network</strong> 复制完整 <code>Cookie</code>
                  </li>
                </ol>

                <textarea
                  v-model="cookieDraft"
                  class="qq-cookie-input"
                  rows="3"
                  placeholder="粘贴 y.qq.com 的完整 Cookie（包含 uin / qqmusic_key 等字段）…"
                  aria-label="QQ 音乐 Cookie"
                />

                <div class="qq-cookie-actions">
                  <button
                    type="button"
                    class="qq-primary-btn"
                    :disabled="savingCookie || !cookieDraft.trim()"
                    @click="handleSaveCookie"
                  >
                    {{ savingCookie ? '验证中…' : '保存并连接' }}
                  </button>
                  <button
                    v-if="hasLocalCookie || account?.source === 'saved'"
                    type="button"
                    class="qq-danger-btn"
                    @click="handleClearCookie"
                  >
                    <Trash2 :size="13" aria-hidden="true" />
                    清除登录态
                  </button>
                </div>
              </div>
            </div>
          </div>
          <!-- Quick Add-to-Playlist / Create-Playlist Overlay -->
          <Transition name="qq-drawer">
            <div v-if="playlistPickerOpen" class="qq-picker" role="dialog" aria-label="添加到歌单">
              <div class="qq-picker__head">
                <div class="qq-picker__title-group">
                  <FolderPlus :size="15" :stroke-width="2" aria-hidden="true" />
                  <span>{{ pickerTrack ? '添加到歌单' : '新建自建歌单' }}</span>
                </div>
                <button
                  type="button"
                  class="qq-close-btn"
                  aria-label="关闭添加歌单窗口"
                  @click="closePlaylistPicker"
                >
                  <X :size="15" :stroke-width="2" aria-hidden="true" />
                </button>
              </div>

              <div v-if="pickerTrack" class="qq-picker__track">
                <img
                  v-if="pickerTrack.cover"
                  class="qq-picker__cover"
                  :src="pickerTrack.cover"
                  alt=""
                  referrerpolicy="no-referrer"
                />
                <div class="qq-picker__track-copy">
                  <strong>{{ pickerTrack.name }}</strong>
                  <span>{{ pickerTrack.artists }}</span>
                </div>
              </div>

              <form class="qq-inline-form" @submit.prevent="handleCreateAndAddPlaylist">
                <input
                  v-model="newPlaylistName"
                  type="text"
                  class="qq-inline-input"
                  maxlength="32"
                  placeholder="输入新歌单名称…"
                  aria-label="新歌单名称"
                />
                <button
                  type="submit"
                  class="qq-inline-submit"
                  :disabled="!newPlaylistName.trim()"
                >
                  {{ pickerTrack ? '新建并添加' : '创建歌单' }}
                </button>
              </form>

              <div v-if="pickerTrack || customPlaylists.length > 0" class="qq-picker__list">
                <button
                  v-if="pickerTrack"
                  type="button"
                  class="qq-picker__item"
                  :class="{ 'is-added': isFavorite(pickerTrack.mid) }"
                  @click="handlePickFavorites"
                >
                  <span class="qq-picker__item-icon">
                    <Heart
                      :size="14"
                      :stroke-width="2"
                      :fill="isFavorite(pickerTrack.mid) ? 'currentColor' : 'none'"
                      aria-hidden="true"
                    />
                  </span>
                  <span class="qq-picker__item-copy">
                    <strong>我的收藏</strong>
                    <span>{{ favorites.length }} 首歌曲</span>
                  </span>
                  <Check
                    v-if="isFavorite(pickerTrack.mid)"
                    class="qq-picker__check"
                    :size="15"
                    aria-hidden="true"
                  />
                  <Plus v-else class="qq-picker__plus" :size="15" aria-hidden="true" />
                </button>

                <button
                  v-for="pl in customPlaylists"
                  :key="pl.id"
                  type="button"
                  class="qq-picker__item"
                  :class="{ 'is-added': pickerTrack ? isTrackInCustomPlaylist(pl.id, pickerTrack.mid) : false }"
                  @click="handlePickExistingPlaylist(pl.id)"
                >
                  <span class="qq-picker__item-icon">
                    <ListMusic :size="14" :stroke-width="2" aria-hidden="true" />
                  </span>
                  <span class="qq-picker__item-copy">
                    <strong>{{ pl.name }}</strong>
                    <span>{{ pl.songs.length }} 首歌曲</span>
                  </span>
                  <Check
                    v-if="pickerTrack && isTrackInCustomPlaylist(pl.id, pickerTrack.mid)"
                    class="qq-picker__check"
                    :size="15"
                    aria-hidden="true"
                  />
                  <Plus v-else class="qq-picker__plus" :size="15" aria-hidden="true" />
                </button>

                <p v-if="customPlaylists.length === 0 && pickerTrack" class="qq-picker__hint">
                  还没有自建歌单，在上方输入名称即可新建并快捷加入。
                </p>
              </div>
            </div>
          </Transition>
        </section>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.qq-dock {
  --qq-accent: #c8f26e;
  --qq-accent-rgb: 200, 242, 110;
  --qq-text: #f4f7f1;
  --qq-muted: rgba(244, 247, 241, 0.64);
  --qq-stroke: rgba(255, 255, 255, 0.14);

  position: fixed;
  top: 0;
  left: 50%;
  z-index: 80;
  display: flex;
  flex-direction: column;
  align-items: center;
  color: var(--qq-text);
  transform: translateX(-50%);
  pointer-events: none;
}

/* Top-edge sleek resting notch pill */
.qq-notch {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: min(300px, calc(100vw - 40px));
  height: 30px;
  padding: 0 15px 1px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-top: 0;
  border-radius: 0 0 16px 16px;
  background: rgba(11, 16, 15, 0.72);
  color: rgba(244, 247, 241, 0.86);
  box-shadow:
    0 10px 28px -10px rgba(0, 0, 0, 0.75),
    0 1px 0 rgba(var(--qq-accent-rgb), 0.18);
  -webkit-backdrop-filter: blur(20px) saturate(1.3);
  backdrop-filter: blur(20px) saturate(1.3);
  font: inherit;
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.015em;
  cursor: pointer;
  pointer-events: auto;
  transition:
    opacity 0.25s ease,
    transform 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.qq-dock.is-playing .qq-notch {
  border-color: rgba(var(--qq-accent-rgb), 0.35);
  box-shadow:
    0 10px 30px -10px rgba(0, 0, 0, 0.8),
    0 2px 14px -6px rgba(var(--qq-accent-rgb), 0.5);
}

.qq-dock.is-expanded .qq-notch {
  opacity: 0;
  transform: translateY(-100%);
  pointer-events: none;
}

.qq-notch__eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 11px;
  flex: none;
}

.qq-notch__eq span {
  display: block;
  width: 2px;
  border-radius: 999px;
  background: var(--qq-accent);
  opacity: 0.7;
  transition: height 0.25s ease;
}

.qq-notch__eq span:nth-child(1) {
  height: 5px;
}

.qq-notch__eq span:nth-child(2) {
  height: 9px;
}

.qq-notch__eq span:nth-child(3) {
  height: 6px;
}

.qq-dock.is-playing .qq-notch__eq span {
  opacity: 1;
  animation: qq-eq 0.8s ease-in-out infinite alternate;
}

.qq-dock.is-playing .qq-notch__eq span:nth-child(1) {
  animation-delay: -0.25s;
}

.qq-dock.is-playing .qq-notch__eq span:nth-child(2) {
  animation-delay: -0.05s;
}

.qq-dock.is-playing .qq-notch__eq span:nth-child(3) {
  animation-delay: -0.4s;
}

.qq-notch__text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.qq-notch__arrow {
  flex: none;
  opacity: 0.6;
}

/* Slide-down bar wrapper */
.qq-panel-wrap {
  position: fixed;
  top: 0;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(920px, calc(100vw - 32px));
  padding-top: 10px;
  opacity: 0;
  visibility: hidden;
  transform: translate(-50%, -22px) scale(0.97);
  pointer-events: none;
  transition:
    opacity 0.26s ease,
    transform 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    visibility 0s linear 0.38s;
}

.qq-dock.is-expanded .qq-panel-wrap {
  opacity: 1;
  visibility: visible;
  transform: translate(-50%, 0) scale(1);
  pointer-events: auto;
  transition:
    opacity 0.24s ease,
    transform 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    visibility 0s linear 0s;
}

/* Main frosted glass bar */
.qq-bar {
  position: relative;
  width: 100%;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 24px;
  background: rgba(11, 16, 15, 0.8);
  box-shadow:
    0 24px 64px -18px rgba(0, 0, 0, 0.82),
    0 0 0 1px rgba(var(--qq-accent-rgb), 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  -webkit-backdrop-filter: blur(28px) saturate(1.35);
  backdrop-filter: blur(28px) saturate(1.35);
}

.qq-bar__ambient {
  position: absolute;
  inset: -40%;
  background-position: center;
  background-size: cover;
  filter: blur(42px) saturate(1.5);
  opacity: 0.16;
  pointer-events: none;
}

.qq-bar__main {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(180px, 1fr) auto auto;
  align-items: center;
  gap: 18px;
  padding: 11px 16px 13px;
}

.qq-bar__left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.qq-cover-btn {
  position: relative;
  display: grid;
  flex: 0 0 42px;
  place-items: center;
  width: 42px;
  height: 42px;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 13px;
  background: rgba(0, 0, 0, 0.35);
  color: var(--qq-accent);
  box-shadow: 0 8px 18px -8px rgba(0, 0, 0, 0.7);
  cursor: pointer;
  transition: transform 0.25s ease;
}

.qq-cover-btn:hover {
  transform: scale(1.04);
}

.qq-cover-btn__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.qq-dock.is-playing .qq-cover-btn__disc {
  animation: qq-spin 6s linear infinite;
}

.qq-meta-btn {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.qq-meta-btn__title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.qq-meta-btn__title {
  overflow: hidden;
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.qq-meta-btn__sub {
  overflow: hidden;
  color: var(--qq-muted);
  font-size: 0.7rem;
  line-height: 1.3;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.qq-meta-btn__sub.is-error {
  color: #fca5a5;
}

.qq-meta-btn__sub.is-notice {
  color: var(--qq-accent);
}

.qq-fav-btn {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--qq-muted);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
}

.qq-fav-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fb7185;
  transform: scale(1.08);
}

.qq-fav-btn.is-favorited {
  color: #fb7185;
}

.qq-vip-badge {
  flex: none;
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(var(--qq-accent-rgb), 0.18);
  color: var(--qq-accent);
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

/* Center controls */
.qq-bar__center {
  display: flex;
  align-items: center;
  gap: 4px;
}

.qq-ctrl-btn {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--qq-muted);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.qq-ctrl-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
  color: var(--qq-text);
}

.qq-ctrl-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.qq-play-btn {
  display: grid;
  flex: 0 0 38px;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: var(--qq-accent);
  color: #10150b;
  box-shadow: 0 8px 22px -8px rgba(var(--qq-accent-rgb), 0.7);
  cursor: pointer;
  transition:
    box-shadow 0.25s ease,
    transform 0.25s ease;
}

.qq-play-btn:hover {
  box-shadow: 0 10px 26px -6px rgba(var(--qq-accent-rgb), 0.9);
  transform: translateY(-1px) scale(1.03);
}

.qq-play-icon {
  transform: translateX(1px);
}

.qq-time-compact {
  margin-left: 4px;
  color: var(--qq-muted);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.qq-time-compact span {
  margin: 0 2px;
  opacity: 0.5;
}

/* Right actions */
.qq-bar__right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.qq-volume-inline {
  display: flex;
  align-items: center;
  gap: 6px;
}

.qq-volume-slider {
  width: 72px;
  accent-color: var(--qq-accent);
  cursor: pointer;
}

.qq-bar__divider {
  width: 1px;
  height: 18px;
  margin: 0 4px;
  background: rgba(255, 255, 255, 0.14);
}

.qq-icon-chip {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--qq-muted);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.qq-icon-chip:hover,
.qq-icon-chip.is-active {
  border-color: rgba(var(--qq-accent-rgb), 0.35);
  background: rgba(var(--qq-accent-rgb), 0.16);
  color: var(--qq-accent);
}

.qq-account-btn {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.06);
  color: var(--qq-muted);
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    transform 0.2s ease;
}

.qq-account-btn.is-connected {
  border-color: rgba(var(--qq-accent-rgb), 0.55);
}

.qq-account-btn:hover,
.qq-account-btn.is-active {
  border-color: var(--qq-accent);
  color: var(--qq-accent);
  transform: scale(1.05);
}

.qq-account-btn__avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Progress track */
.qq-progress-track {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 4px;
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
}

.qq-progress-fill {
  display: block;
  height: 100%;
  border-radius: 0 999px 999px 0;
  background: linear-gradient(90deg, rgba(var(--qq-accent-rgb), 0.72), var(--qq-accent));
  box-shadow: 0 0 12px rgba(var(--qq-accent-rgb), 0.65);
  transition: width 0.2s linear;
}

/* Dropdown Drawer */
.qq-drawer {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  max-height: min(460px, 64vh);
  margin-top: 10px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 24px;
  background: rgba(11, 16, 15, 0.9);
  box-shadow:
    0 32px 80px -20px rgba(0, 0, 0, 0.88),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  -webkit-backdrop-filter: blur(28px) saturate(1.3);
  backdrop-filter: blur(28px) saturate(1.3);
}

.qq-drawer-enter-active,
.qq-drawer-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.qq-drawer-enter-from,
.qq-drawer-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
}

.qq-drawer__head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 12px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.qq-tabs {
  display: flex;
  gap: 4px;
  min-width: 0;
  padding: 3px;
  overflow-x: auto;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.3);
  scrollbar-width: none;
}

.qq-tabs::-webkit-scrollbar {
  display: none;
}

.qq-tab {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--qq-muted);
  font: inherit;
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.qq-tab:hover {
  color: var(--qq-text);
}

.qq-tab[aria-selected='true'] {
  background: var(--qq-accent);
  color: #10150b;
}

.qq-tab__badge {
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 0.64rem;
  font-variant-numeric: tabular-nums;
}

.qq-tab[aria-selected='true'] .qq-tab__badge {
  background: rgba(16, 21, 11, 0.18);
}

.qq-close-btn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--qq-muted);
  cursor: pointer;
}

.qq-close-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  color: var(--qq-text);
}

.qq-drawer__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  padding: 12px;
  overflow: hidden;
}

.qq-playlist-chips {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding-bottom: 2px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.qq-playlist-chips::-webkit-scrollbar {
  display: none;
}

.qq-playlist-chip {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--qq-muted);
  font: inherit;
  font-size: 0.72rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.qq-playlist-chip:hover {
  color: var(--qq-text);
}

.qq-playlist-chip.is-active {
  border-color: rgba(var(--qq-accent-rgb), 0.5);
  background: rgba(var(--qq-accent-rgb), 0.15);
  color: var(--qq-accent);
}

.qq-playlist-chip__count {
  opacity: 0.65;
  font-size: 0.65rem;
}

.qq-playlist-chip--new {
  border-style: dashed;
  border-color: rgba(var(--qq-accent-rgb), 0.36);
  color: var(--qq-accent);
}

.qq-playlist-chip--new:hover {
  border-color: rgba(var(--qq-accent-rgb), 0.72);
  background: rgba(var(--qq-accent-rgb), 0.14);
}

.qq-custom-bar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  font-size: 0.72rem;
}

.qq-custom-bar__meta {
  color: var(--qq-muted);
}

.qq-custom-bar__del {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgba(255, 138, 128, 0.85);
  font: inherit;
  font-size: 0.7rem;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.qq-custom-bar__del:hover {
  background: rgba(255, 107, 107, 0.14);
  color: #ff8a80;
}

.qq-custom-bar__refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border: 0;
  border-radius: 8px;
  background: rgba(var(--qq-accent-rgb), 0.12);
  color: var(--qq-accent);
  font: inherit;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s ease, opacity 0.2s ease;
}

.qq-custom-bar__refresh:hover:not(:disabled) {
  background: rgba(var(--qq-accent-rgb), 0.22);
}

.qq-custom-bar__refresh:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.qq-row-fav--danger:hover {
  color: #ff8a80;
}

.qq-picker {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  background: rgba(11, 16, 15, 0.97);
}

.qq-picker__head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.qq-picker__title-group {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--qq-accent);
  font-size: 0.84rem;
  font-weight: 600;
}

.qq-picker__track {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
}

.qq-picker__cover {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  object-fit: cover;
  flex: none;
}

.qq-picker__track-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.qq-picker__track-copy strong {
  overflow: hidden;
  color: var(--qq-text);
  font-size: 0.8rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qq-picker__track-copy span {
  overflow: hidden;
  color: var(--qq-muted);
  font-size: 0.7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qq-picker__list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
}

.qq-picker__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 11px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--qq-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.qq-picker__item:hover {
  border-color: rgba(var(--qq-accent-rgb), 0.45);
  background: rgba(var(--qq-accent-rgb), 0.1);
}

.qq-picker__item.is-added {
  border-color: rgba(var(--qq-accent-rgb), 0.35);
}

.qq-picker__item-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.07);
  color: var(--qq-accent);
}

.qq-picker__item-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.qq-picker__item-copy strong {
  overflow: hidden;
  font-size: 0.8rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qq-picker__item-copy span {
  color: var(--qq-muted);
  font-size: 0.69rem;
}

.qq-picker__check {
  flex: none;
  color: var(--qq-accent);
}

.qq-picker__plus {
  flex: none;
  color: var(--qq-muted);
}

.qq-picker__hint {
  margin: 4px 0 0;
  color: var(--qq-muted);
  font-size: 0.72rem;
  text-align: center;
}

.qq-inline-form {
  display: flex;
  flex: none;
  gap: 6px;
}

.qq-inline-input {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--qq-text);
  font: inherit;
  font-size: 0.8rem;
  outline: none;
}

.qq-inline-input:focus {
  border-color: rgba(var(--qq-accent-rgb), 0.5);
}

.qq-inline-submit {
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 12px;
  background: var(--qq-accent);
  color: #10150b;
  font: inherit;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.qq-inline-submit:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.qq-track-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
}

.qq-track-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.qq-track-row {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 13px;
  background: transparent;
  color: var(--qq-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.qq-row-fav {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: rgba(244, 247, 241, 0.36);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
}

.qq-track-item:hover .qq-row-fav {
  color: var(--qq-muted);
}

.qq-row-fav:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fb7185 !important;
  transform: scale(1.08);
}

.qq-row-fav.is-favorited {
  color: #fb7185 !important;
}

.qq-track-row:hover {
  background: rgba(255, 255, 255, 0.07);
}

.qq-track-row.is-current {
  border-color: rgba(var(--qq-accent-rgb), 0.35);
  background: rgba(var(--qq-accent-rgb), 0.12);
}

.qq-track-row__index {
  width: 20px;
  color: var(--qq-muted);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
  text-align: center;
  flex: none;
}

.qq-track-row.is-current .qq-track-row__index {
  color: var(--qq-accent);
  font-weight: 700;
}

.qq-track-row__cover {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  object-fit: cover;
  flex: none;
}

.qq-track-row__info {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.qq-track-row__name {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.qq-track-row__artist {
  overflow: hidden;
  color: var(--qq-muted);
  font-size: 0.68rem;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.qq-track-row__dur {
  flex: none;
  color: var(--qq-muted);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
}

.qq-empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 130px;
  padding: 16px;
  color: var(--qq-muted);
  font-size: 0.78rem;
  text-align: center;
  line-height: 1.55;
}

.qq-empty.is-error {
  color: #fca5a5;
}

.qq-account-panel {
  overflow-y: auto;
}

.qq-space-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 16px;
  border: 1px solid rgba(52, 211, 153, 0.24);
  background: rgba(52, 211, 153, 0.06);
}

.qq-space-form {
  display: flex;
  align-items: center;
  gap: 6px;
}

.qq-space-input {
  flex: 1;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(0, 0, 0, 0.28);
  color: rgba(255, 255, 255, 0.94);
  font-size: 12px;
  outline: none;
  transition: border-color 0.18s ease;
}

.qq-space-input:focus {
  border-color: rgba(52, 211, 153, 0.58);
}

.qq-space-btn {
  flex-shrink: 0;
  padding: 7px 10px;
  font-size: 12px;
}

.qq-account-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.045);
}

.qq-account-card.is-connected {
  border-color: rgba(var(--qq-accent-rgb), 0.35);
  background: rgba(var(--qq-accent-rgb), 0.08);
}

.qq-account-card__info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.qq-ok-icon {
  flex: none;
  color: var(--qq-accent);
}

.qq-muted-icon {
  flex: none;
  color: var(--qq-muted);
}

.qq-account-card__title {
  margin: 0;
  font-size: 0.82rem;
  font-weight: 600;
}

.qq-account-card__desc {
  margin: 2px 0 0;
  color: var(--qq-muted);
  font-size: 0.7rem;
  line-height: 1.4;
}

.qq-guide-steps {
  margin: 0;
  padding-left: 18px;
  color: var(--qq-muted);
  font-size: 0.72rem;
  line-height: 1.65;
}

.qq-guide-steps a {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--qq-accent);
  text-decoration: none;
}

.qq-guide-steps a:hover {
  text-decoration: underline;
}

.qq-guide-steps code {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.08);
  color: var(--qq-text);
  font-size: 0.68rem;
}

.qq-cookie-input {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.3);
  color: var(--qq-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  line-height: 1.45;
  resize: vertical;
  outline: none;
}

.qq-cookie-input:focus {
  border-color: rgba(var(--qq-accent-rgb), 0.5);
}

.qq-qr-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
}

.qq-qr-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.qq-qr-card__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.92);
}

.qq-qr-refresh {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.86);
  font: inherit;
  font-size: 0.7rem;
  cursor: pointer;
  transition: background 150ms ease, border-color 150ms ease;
}

.qq-qr-refresh:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.28);
}

.qq-qr-stage {
  display: flex;
  align-items: center;
  gap: 14px;
}

.qq-qr-frame {
  position: relative;
  flex-shrink: 0;
  width: 112px;
  height: 112px;
  border-radius: 12px;
  overflow: hidden;
  background: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.32);
}

.qq-qr-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.qq-qr-loader {
  color: #1c2430;
}

.qq-qr-overlay {
  position: absolute;
  inset: 0;
  border: 0;
  background: rgba(12, 16, 24, 0.82);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font: inherit;
  font-size: 0.72rem;
  cursor: pointer;
}

.qq-qr-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.qq-qr-status {
  margin: 0;
  font-size: 0.76rem;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.85);
}

.qq-qr-status.is-scanned {
  color: #7dd3fc;
}

.qq-qr-status.is-success {
  color: #6ee7b7;
  font-weight: 600;
}

.qq-qr-status.is-expired,
.qq-qr-status.is-error {
  color: #fda4af;
}

.qq-qr-idle-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.qq-qr-sync-opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.71rem;
  color: rgba(255, 255, 255, 0.68);
  cursor: pointer;
  user-select: none;
}

.qq-qr-sync-opt input {
  accent-color: var(--qq-accent);
  margin: 0;
}

.qq-manual-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.qq-manual-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  padding: 4px 2px;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.62);
  font: inherit;
  font-size: 0.72rem;
  cursor: pointer;
}

.qq-manual-toggle:hover {
  color: rgba(255, 255, 255, 0.9);
}

.qq-manual-arrow {
  transition: transform 180ms ease;
}

.qq-manual-arrow.is-open {
  transform: rotate(180deg);
}

.qq-manual-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.qq-cookie-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.qq-primary-btn {
  padding: 8px 14px;
  border: 0;
  border-radius: 12px;
  background: var(--qq-accent);
  color: #10150b;
  font: inherit;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.qq-primary-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.qq-danger-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 12px;
  border: 1px solid rgba(252, 165, 165, 0.28);
  border-radius: 12px;
  background: rgba(239, 68, 68, 0.12);
  color: #fca5a5;
  font: inherit;
  font-size: 0.74rem;
  cursor: pointer;
}

.qq-spin {
  animation: qq-spin 1s linear infinite;
}

@keyframes qq-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes qq-eq {
  0% {
    transform: scaleY(0.35);
  }
  100% {
    transform: scaleY(1);
  }
}

@media (max-width: 880px) {
  .qq-bar__main {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    padding: 9px 10px 10px;
  }

  .qq-bar__right {
    grid-column: 1 / -1;
    justify-content: space-between;
    padding-top: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .qq-time-compact {
    display: none;
  }
}

:global(:root[data-device='mobile']) .qq-bar,
:global(:root[data-device='mobile']) .qq-drawer,
:global(:root[data-device='mobile']) .qq-popover {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  background: rgba(12, 16, 18, 0.95);
}

:global(:root[data-device='mobile']) .qq-drawer__backdrop {
  filter: none;
  opacity: 0.18;
}
</style>
