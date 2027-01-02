<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import antigravityIconUrl from '@/assets/agents/antigravity.svg'
import deepseekIconUrl from '@/assets/agents/deepseek.svg'
import hermesIconUrl from '@/assets/agents/hermes.svg'
import userNailongAvatarUrl from '@/assets/agents/user-nailong.jpg'
import {
  ArrowLeft,
  Check,
  Copy,
  FileCode2,
  FileText,
  Home,
  Image as ImageIcon,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Terminal,
  UploadCloud,
  X,
} from 'lucide-vue-next'

type AgentId = 'agy' | 'hermes' | 'dsh'

interface AgentDescriptor {
  id: AgentId
  name: string
  subtitle: string
  description: string
  safetyNote: string
  available: boolean
  supportsResume: boolean
}

interface PendingAttachment {
  id: string
  name: string
  size: number
  mimeType: string
  kind: 'text' | 'image'
  content: string
  previewUrl?: string
}

interface MessageAttachmentBadge {
  name: string
  size: number
  kind: 'text' | 'image'
  previewUrl?: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  agentId: AgentId
  createdAt: string
  durationMs?: number
  error?: string
  streaming?: boolean
  attachments?: MessageAttachmentBadge[]
}

interface AgentThreadState {
  sessionId: string | null
  messages: ChatMessage[]
}

const emit = defineEmits<{
  back: []
  gallery: []
}>()

const agentIconMap: Record<AgentId, string> = {
  hermes: hermesIconUrl,
  agy: antigravityIconUrl,
  dsh: deepseekIconUrl,
}

const MAX_ATTACHMENTS = 4
const MAX_TEXT_BYTES = 256 * 1024
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const STORAGE_KEY = 'webpage_ai_agent_threads_v1'
const ACTIVE_AGENT_STORAGE_KEY = 'webpage_ai_agent_active_v1'
const MAX_SAVED_MESSAGES_PER_AGENT = 60

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'json', 'yaml', 'yml', 'toml', 'ini', 'conf', 'cfg',
  'csv', 'tsv', 'log', 'xml', 'html', 'htm', 'css', 'scss', 'less',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'vue', 'svelte',
  'py', 'sh', 'bash', 'zsh', 'go', 'rs', 'java', 'kt', 'c', 'cpp', 'h', 'hpp',
  'sql', 'graphql', 'dockerfile', 'env', 'gitignore', 'caddy',
])

const agents = ref<AgentDescriptor[]>([])
const loadingAgents = ref(true)
const loadError = ref('')
const activeAgentId = ref<AgentId>('hermes')
const inputText = ref('')
const isStreaming = ref(false)
const copiedId = ref<string | null>(null)
const pendingAttachments = ref<PendingAttachment[]>([])
const attachmentNotice = ref('')
const isDraggingFile = ref(false)
const chatScrollRef = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

let activeAbortController: AbortController | null = null
let noticeTimer: ReturnType<typeof setTimeout> | null = null
let dragCounter = 0

const threads = ref<Record<AgentId, AgentThreadState>>({
  hermes: { sessionId: null, messages: [] },
  agy: { sessionId: null, messages: [] },
  dsh: { sessionId: null, messages: [] },
})

function loadPersistedState() {
  try {
    const savedAgent = window.localStorage.getItem(ACTIVE_AGENT_STORAGE_KEY)
    if (savedAgent === 'hermes' || savedAgent === 'agy' || savedAgent === 'dsh') {
      activeAgentId.value = savedAgent
    }
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<Record<AgentId, Partial<AgentThreadState>>>
    for (const id of ['hermes', 'agy', 'dsh'] as const) {
      const entry = parsed?.[id]
      if (!entry || typeof entry !== 'object') continue
      const restoredMessages = Array.isArray(entry.messages)
        ? entry.messages.slice(-MAX_SAVED_MESSAGES_PER_AGENT).map((m) => ({
            ...m,
            streaming: false,
            error: m.streaming && !m.content ? m.error || '页面刷新中断了本次生成' : m.error,
          }))
        : []
      threads.value[id] = {
        sessionId: typeof entry.sessionId === 'string' && entry.sessionId ? entry.sessionId : null,
        messages: restoredMessages,
      }
    }
  } catch {
    // ignore storage read errors
  }
}

function savePersistedState() {
  try {
    window.localStorage.setItem(ACTIVE_AGENT_STORAGE_KEY, activeAgentId.value)
    const compact: Record<AgentId, AgentThreadState> = {
      hermes: { sessionId: null, messages: [] },
      agy: { sessionId: null, messages: [] },
      dsh: { sessionId: null, messages: [] },
    }
    for (const id of ['hermes', 'agy', 'dsh'] as const) {
      const t = threads.value[id]
      compact[id] = {
        sessionId: t.sessionId,
        messages: t.messages.slice(-MAX_SAVED_MESSAGES_PER_AGENT).map((m) => ({
          ...m,
          attachments: m.attachments?.map(({ name, size, kind }) => ({ name, size, kind })),
        })),
      }
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact))
  } catch {
    // ignore quota / private mode errors
  }
}

watch(activeAgentId, () => {
  savePersistedState()
})

const quickPrompts = [
  '帮我整理一份高效的一周工作复盘模板',
  '用通俗的话解释一下 HTTP/3 和 QUIC 的核心优势',
  '写一个清理 Linux 超过 7 天日志文件的安全 Shell 命令示例',
  '帮我润色一段简洁专业的技术方案汇报开场白',
]

const activeAgent = computed(
  () => agents.value.find((item) => item.id === activeAgentId.value) ?? agents.value[0] ?? null,
)

const activeThread = computed(() => threads.value[activeAgentId.value])

function showNotice(msg: string) {
  attachmentNotice.value = msg
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    attachmentNotice.value = ''
  }, 4000)
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatTime(date = new Date()): string {
  return date.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' })
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderMarkdown(raw: string): string {
  if (!raw) return ''
  const codeBlocks: string[] = []
  let text = raw.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang: string, code: string) => {
    const idx = codeBlocks.length
    const label = lang
      ? `<div class="md-code-head"><span class="md-code-lang">${escapeHtml(lang)}</span></div>`
      : ''
    codeBlocks.push(
      `<div class="md-code-wrap">${label}<pre class="md-pre"><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre></div>`,
    )
    return `\u0000CODEBLOCK_${idx}\u0000`
  })

  text = escapeHtml(text)
  text = text.replace(/`([^`\n]+)`/g, '<code class="md-inline-code">$1</code>')
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/^###\s+(.+)$/gm, '<h4 class="md-h4">$1</h4>')
  text = text.replace(/^##\s+(.+)$/gm, '<h3 class="md-h3">$1</h3>')
  text = text.replace(/^\s*[-*]\s+(.+)$/gm, '<span class="md-li">• $1</span>')
  text = text.replace(/\n/g, '<br />')

  codeBlocks.forEach((html, idx) => {
    text = text.replace(`\u0000CODEBLOCK_${idx}\u0000`, html)
  })
  return text
}

async function scrollToBottom() {
  await nextTick()
  const el = chatScrollRef.value
  if (el) {
    el.scrollTop = el.scrollHeight
  }
}

async function fetchAgents() {
  loadingAgents.value = true
  loadError.value = ''
  try {
    const res = await fetch('./api/agent/list', { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { agents?: AgentDescriptor[] }
    agents.value = data.agents ?? []
    const firstAvailable = agents.value.find((a) => a.available)
    if (firstAvailable && !agents.value.some((a) => a.id === activeAgentId.value && a.available)) {
      activeAgentId.value = firstAvailable.id
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '无法加载系统 Agent 列表'
  } finally {
    loadingAgents.value = false
  }
}

function selectAgent(id: AgentId) {
  if (isStreaming.value) return
  activeAgentId.value = id
  void scrollToBottom()
}

function resetCurrentThread() {
  if (isStreaming.value) {
    stopStreaming()
  }
  threads.value[activeAgentId.value] = {
    sessionId: null,
    messages: [],
  }
  savePersistedState()
}

function stopStreaming() {
  if (activeAbortController) {
    activeAbortController.abort()
    activeAbortController = null
  }
  isStreaming.value = false
}

async function copyText(msg: ChatMessage) {
  try {
    await navigator.clipboard.writeText(msg.content)
    copiedId.value = msg.id
    setTimeout(() => {
      if (copiedId.value === msg.id) copiedId.value = null
    }, 1800)
  } catch {
    // ignore
  }
}

function triggerFilePicker() {
  fileInputRef.value?.click()
}

function removeAttachment(id: string) {
  pendingAttachments.value = pendingAttachments.value.filter((item) => item.id !== id)
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

function isLikelyTextFile(file: File): boolean {
  if (file.type.startsWith('text/')) return true
  if (
    file.type === 'application/json' ||
    file.type === 'application/xml' ||
    file.type === 'application/javascript' ||
    file.type === 'application/x-yaml'
  ) {
    return true
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return TEXT_EXTENSIONS.has(ext)
}

async function addFiles(fileList: FileList | File[]) {
  const files = Array.from(fileList)
  if (files.length === 0) return

  for (const file of files) {
    if (pendingAttachments.value.length >= MAX_ATTACHMENTS) {
      showNotice(`单次最多添加 ${MAX_ATTACHMENTS} 个文件`)
      break
    }

    const isImage = file.type.startsWith('image/') && file.type !== 'image/svg+xml'

    if (isImage) {
      if (file.size > MAX_IMAGE_BYTES) {
        showNotice(`图片 ${file.name} 超过 4 MB 限制`)
        continue
      }
      try {
        const dataUrl = await readAsDataURL(file)
        pendingAttachments.value.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name || 'image.png',
          size: file.size,
          mimeType: file.type,
          kind: 'image',
          content: dataUrl,
          previewUrl: dataUrl,
        })
        if (activeAgentId.value !== 'hermes') {
          showNotice('提示：图片识别目前由 Hermes Agent 原生支持，可切换至 Hermes 提问')
        }
      } catch {
        showNotice(`无法读取图片 ${file.name}`)
      }
      continue
    }

    if (isLikelyTextFile(file) || file.size <= MAX_TEXT_BYTES) {
      if (file.size > MAX_TEXT_BYTES) {
        showNotice(`文本文件 ${file.name} 超过 256 KB 限制`)
        continue
      }
      try {
        const text = await file.text()
        if (text.includes('\u0000')) {
          showNotice(`暂不支持二进制文件：${file.name}`)
          continue
        }
        pendingAttachments.value.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'text/plain',
          kind: 'text',
          content: text,
        })
      } catch {
        showNotice(`无法读取文件 ${file.name}`)
      }
    } else {
      showNotice(`不支持的文件类型或过大：${file.name}`)
    }
  }
}

function handleFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files && input.files.length > 0) {
    void addFiles(input.files)
  }
  input.value = ''
}

function handlePaste(event: ClipboardEvent) {
  const files = event.clipboardData?.files
  if (files && files.length > 0) {
    event.preventDefault()
    void addFiles(files)
  }
}

function handleDragEnter(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return
  dragCounter += 1
  isDraggingFile.value = true
}

function handleDragLeave() {
  dragCounter = Math.max(0, dragCounter - 1)
  if (dragCounter === 0) {
    isDraggingFile.value = false
  }
}

function handleDrop(event: DragEvent) {
  dragCounter = 0
  isDraggingFile.value = false
  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    void addFiles(files)
  }
}

function applyQuickPrompt(prompt: string) {
  inputText.value = prompt
  void sendMessage()
}

async function sendMessage() {
  const prompt = inputText.value.trim()
  const attachmentsToSend = [...pendingAttachments.value]
  if ((!prompt && attachmentsToSend.length === 0) || isStreaming.value) return

  const agentId = activeAgentId.value
  const agentInfo = activeAgent.value
  if (agentInfo && !agentInfo.available) return

  const thread = threads.value[agentId]
  inputText.value = ''
  pendingAttachments.value = []
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
  }

  const userMsg: ChatMessage = {
    id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'user',
    content: prompt || '（已发送附件，请帮我分析）',
    agentId,
    createdAt: formatTime(),
    attachments:
      attachmentsToSend.length > 0
        ? attachmentsToSend.map((a) => ({
            name: a.name,
            size: a.size,
            kind: a.kind,
            previewUrl: a.previewUrl,
          }))
        : undefined,
  }
  const assistantMsg: ChatMessage = {
    id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'assistant',
    content: '',
    agentId,
    createdAt: formatTime(),
    streaming: true,
  }

  thread.messages.push(userMsg, assistantMsg)
  savePersistedState()
  isStreaming.value = true
  void scrollToBottom()

  const controller = new AbortController()
  activeAbortController = controller

  try {
    const res = await fetch('./api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: agentId,
        message: prompt,
        sessionId: thread.sessionId ?? undefined,
        attachments:
          attachmentsToSend.length > 0
            ? attachmentsToSend.map((a) => ({
                name: a.name,
                mimeType: a.mimeType,
                kind: a.kind,
                content: a.content,
              }))
            : undefined,
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      let errMsg = `请求失败 (HTTP ${res.status})`
      try {
        const errJson = (await res.json()) as { error?: string }
        if (errJson.error) errMsg = errJson.error
      } catch {
        // fallback
      }
      assistantMsg.error = errMsg
      assistantMsg.streaming = false
      return
    }

    if (!res.body) {
      assistantMsg.error = '浏览器不支持流式响应读取'
      assistantMsg.streaming = false
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let currentEvent = 'message'

    const processLine = (line: string) => {
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim()
        return
      }
      if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim()
        if (!dataStr) return
        try {
          const payload = JSON.parse(dataStr) as Record<string, unknown>
          if (currentEvent === 'meta') {
            if (typeof payload.sessionId === 'string' && payload.sessionId) {
              thread.sessionId = payload.sessionId
            }
          } else if (currentEvent === 'delta') {
            if (typeof payload.text === 'string') {
              assistantMsg.content += payload.text
              void scrollToBottom()
            }
          } else if (currentEvent === 'done') {
            if (typeof payload.sessionId === 'string' && payload.sessionId) {
              thread.sessionId = payload.sessionId
            }
            if (typeof payload.durationMs === 'number') {
              assistantMsg.durationMs = payload.durationMs
            }
          } else if (currentEvent === 'error') {
            assistantMsg.error =
              typeof payload.message === 'string' ? payload.message : 'Agent 执行出错'
          }
        } catch {
          // ignore malformed SSE chunk
        }
        return
      }
      if (line === '') {
        currentEvent = 'message'
      }
    }

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        processLine(line)
      }
    }
    if (buffer.trim()) {
      processLine(buffer.trim())
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      if (!assistantMsg.content) {
        assistantMsg.error = '已手动停止生成'
      }
    } else {
      assistantMsg.error = err instanceof Error ? err.message : '网络请求异常'
    }
  } finally {
    assistantMsg.streaming = false
    if (activeAbortController === controller) {
      activeAbortController = null
    }
    isStreaming.value = false
    savePersistedState()
    void scrollToBottom()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    void sendMessage()
  }
}

function autoResizeTextarea() {
  const el = textareaRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`
}

onMounted(() => {
  loadPersistedState()
  void fetchAgents()
  void scrollToBottom()
})

onBeforeUnmount(() => {
  stopStreaming()
  if (noticeTimer) clearTimeout(noticeTimer)
})
</script>

<template>
  <div
    class="agent-page"
    :class="`theme-${activeAgentId}`"
    @dragenter.prevent="handleDragEnter"
    @dragover.prevent
    @dragleave.prevent="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <div class="agent-bg" aria-hidden="true">
      <div class="bg-orb bg-orb--a" />
      <div class="bg-orb bg-orb--b" />
    </div>

    <div v-if="isDraggingFile" class="drop-overlay">
      <div class="drop-card">
        <UploadCloud :size="36" />
        <p>释放文件以添加到当前对话</p>
        <span>支持代码、Markdown、JSON、日志、CSV 与图片（最多 4 个）</span>
      </div>
    </div>

    <header class="agent-header">
      <div class="header-left">
        <button type="button" class="nav-btn" @click="emit('back')">
          <ArrowLeft :size="15" />
          <span>返回导航</span>
        </button>
        <button type="button" class="nav-btn nav-btn--ghost" @click="emit('gallery')">
          <Home :size="15" />
          <span>首页</span>
        </button>
      </div>

      <div class="header-title">
        <span class="header-brand-icon" :class="`icon-${activeAgentId}`" aria-hidden="true">
          <img :src="agentIconMap[activeAgentId]" :alt="activeAgent?.name ?? activeAgentId" class="brand-img" />
        </span>
        <h1>AI Agent 控制台</h1>
        <span class="safety-badge" title="所有网页调用均运行在只读/纯对话模式，禁止写文件与执行系统命令">
          <ShieldCheck :size="13" />
          <span>只读安全模式</span>
        </span>
      </div>

      <div class="header-right">
        <button
          type="button"
          class="nav-btn"
          :disabled="activeThread.messages.length === 0 && !activeThread.sessionId"
          @click="resetCurrentThread"
        >
          <RotateCcw :size="14" />
          <span>新对话</span>
        </button>
      </div>
    </header>

    <section class="agent-switcher" aria-label="选择系统 AI Agent">
      <div v-if="loadingAgents" class="switcher-hint">正在检测系统已安装的 AI Agent…</div>
      <div v-else-if="loadError" class="switcher-hint switcher-hint--err">{{ loadError }}</div>
      <div v-else class="switcher-grid">
        <button
          v-for="item in agents"
          :key="item.id"
          type="button"
          class="agent-card"
          :class="[
            `card-${item.id}`,
            {
              'is-active': activeAgentId === item.id,
              'is-disabled': !item.available || isStreaming,
            },
          ]"
          :disabled="!item.available || (isStreaming && activeAgentId !== item.id)"
          @click="selectAgent(item.id)"
        >
          <span class="agent-card__icon" :class="`icon-${item.id}`" aria-hidden="true">
            <img :src="agentIconMap[item.id]" :alt="item.name" class="brand-img" />
          </span>

          <div class="agent-card__body">
            <div class="agent-card__top">
              <span class="agent-card__name">{{ item.name }}</span>
              <span class="agent-card__dot" :class="item.available ? 'is-online' : 'is-offline'" />
              <span v-if="threads[item.id].sessionId" class="agent-card__session">会话中</span>
            </div>
            <div class="agent-card__sub">{{ item.subtitle }}</div>
          </div>
        </button>
      </div>

      <div v-if="activeAgent" class="safety-strip">
        <Terminal :size="12" />
        <span>当前隔离策略：{{ activeAgent.safetyNote }}</span>
      </div>
    </section>

    <main ref="chatScrollRef" class="chat-body">
      <div v-if="activeThread.messages.length === 0" class="empty-state">
        <div class="empty-icon" :class="`icon-${activeAgentId}`">
          <img :src="agentIconMap[activeAgentId]" :alt="activeAgent?.name ?? activeAgentId" class="brand-img" />
        </div>
        <h2>{{ activeAgent ? activeAgent.name : 'AI Agent' }}</h2>
        <p>{{ activeAgent?.description || '直接调用本机已部署的 AI Agent，支持流式输出、多轮对话与文件分析。' }}</p>

        <div class="quick-prompts">
          <button
            v-for="q in quickPrompts"
            :key="q"
            type="button"
            class="quick-chip"
            :disabled="isStreaming || !activeAgent?.available"
            @click="applyQuickPrompt(q)"
          >
            {{ q }}
          </button>
        </div>
      </div>

      <div v-else class="message-list">
        <article
          v-for="msg in activeThread.messages"
          :key="msg.id"
          class="msg-row"
          :class="msg.role === 'user' ? 'msg-row--user' : 'msg-row--assistant'"
        >
          <div
            v-if="msg.role === 'assistant'"
            class="msg-avatar"
            :class="`icon-${msg.agentId}`"
            aria-hidden="true"
          >
            <img :src="agentIconMap[msg.agentId]" :alt="msg.agentId" class="brand-img" />
          </div>

          <div class="msg-bubble">
            <div class="msg-meta">
              <span class="msg-role">
                {{ msg.role === 'user' ? '你' : activeAgent?.name ?? msg.agentId }}
              </span>
              <span class="msg-time">{{ msg.createdAt }}</span>
              <span v-if="msg.durationMs" class="msg-dur">
                {{ (msg.durationMs / 1000).toFixed(1) }}s
              </span>
              <button
                v-if="msg.role === 'assistant' && msg.content && !msg.streaming"
                type="button"
                class="copy-btn"
                title="复制回复"
                @click="copyText(msg)"
              >
                <Check v-if="copiedId === msg.id" :size="13" />
                <Copy v-else :size="13" />
              </button>
            </div>

            <div v-if="msg.attachments?.length" class="msg-attachments">
              <div v-for="(att, idx) in msg.attachments" :key="idx" class="msg-att-chip">
                <img v-if="att.previewUrl" :src="att.previewUrl" :alt="att.name" class="msg-att-thumb" />
                <FileText v-else :size="14" class="msg-att-icon" />
                <span class="msg-att-name">{{ att.name }}</span>
                <span class="msg-att-size">{{ formatSize(att.size) }}</span>
              </div>
            </div>

            <div
              v-if="msg.content"
              class="msg-content"
              :class="{ 'is-streaming': msg.streaming }"
              v-html="renderMarkdown(msg.content)"
            />
            <div v-else-if="msg.streaming" class="msg-thinking">
              <span class="dot-pulse" />
              <span>Agent 正在思考并生成回复…</span>
            </div>

            <div v-if="msg.error" class="msg-error">{{ msg.error }}</div>
          </div>

          <div v-if="msg.role === 'user'" class="msg-avatar msg-avatar--user" aria-hidden="true">
            <img :src="userNailongAvatarUrl" alt="奶龙" class="user-avatar-img" />
          </div>
        </article>
      </div>
    </main>

    <footer class="chat-composer">
      <div class="composer-shell">
        <div v-if="attachmentNotice" class="composer-notice">{{ attachmentNotice }}</div>

        <div v-if="pendingAttachments.length > 0" class="pending-attachments">
          <div v-for="att in pendingAttachments" :key="att.id" class="att-chip">
            <img v-if="att.previewUrl" :src="att.previewUrl" :alt="att.name" class="att-chip__thumb" />
            <span v-else class="att-chip__icon">
              <ImageIcon v-if="att.kind === 'image'" :size="14" />
              <FileCode2 v-else :size="14" />
            </span>
            <div class="att-chip__info">
              <span class="att-chip__name">{{ att.name }}</span>
              <span class="att-chip__size">{{ formatSize(att.size) }}</span>
            </div>
            <button
              type="button"
              class="att-chip__remove"
              title="移除附件"
              @click="removeAttachment(att.id)"
            >
              <X :size="13" />
            </button>
          </div>
        </div>

        <div class="composer-box">
          <input
            ref="fileInputRef"
            type="file"
            multiple
            class="sr-file-input"
            accept=".txt,.md,.json,.yaml,.yml,.csv,.log,.js,.ts,.tsx,.jsx,.vue,.py,.sh,.html,.css,.sql,.xml,.toml,.ini,.conf,image/png,image/jpeg,image/webp,image/gif"
            @change="handleFileInputChange"
          />

          <button
            type="button"
            class="attach-btn"
            title="添加文件或图片（支持拖拽 / 粘贴）"
            :disabled="isStreaming || !activeAgent?.available || pendingAttachments.length >= MAX_ATTACHMENTS"
            @click="triggerFilePicker"
          >
            <Paperclip :size="17" />
          </button>

          <textarea
            ref="textareaRef"
            v-model="inputText"
            rows="1"
            class="composer-input"
            :placeholder="
              activeAgent
                ? `向 ${activeAgent.name} 提问，或拖入代码/文档/图片…（Enter 发送）`
                : '输入问题…'
            "
            :disabled="isStreaming || !activeAgent?.available"
            @input="autoResizeTextarea"
            @keydown="handleKeydown"
            @paste="handlePaste"
          />

          <button
            v-if="isStreaming"
            type="button"
            class="send-btn send-btn--stop"
            title="停止生成"
            @click="stopStreaming"
          >
            <Square :size="14" />
            <span>停止</span>
          </button>
          <button
            v-else
            type="button"
            class="send-btn"
            :disabled="(!inputText.trim() && pendingAttachments.length === 0) || !activeAgent?.available"
            @click="sendMessage"
          >
            <Send :size="14" />
            <span>发送</span>
          </button>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.agent-page {
  --accent: #f59e0b;
  --accent-2: #fbbf24;
  --accent-soft: rgba(245, 158, 11, 0.16);
  --accent-border: rgba(251, 191, 36, 0.52);

  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  background: #050914;
  color: #e6f0ff;
}

.agent-page.theme-agy {
  --accent: #38bdf8;
  --accent-2: #818cf8;
  --accent-soft: rgba(56, 189, 248, 0.16);
  --accent-border: rgba(56, 189, 248, 0.58);
}

.agent-page.theme-dsh {
  --accent: #3b82f6;
  --accent-2: #6366f1;
  --accent-soft: rgba(59, 130, 246, 0.18);
  --accent-border: rgba(96, 165, 250, 0.58);
}

.agent-bg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  background: linear-gradient(165deg, #050914 0%, #091225 52%, #060a15 100%);
}

.bg-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.24;
  transition: background 0.45s ease;
}

.bg-orb--a {
  top: -120px;
  left: -80px;
  width: 420px;
  height: 420px;
  background: var(--accent);
}

.bg-orb--b {
  right: -100px;
  bottom: -140px;
  width: 460px;
  height: 460px;
  background: var(--accent-2);
}

.drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(5, 9, 20, 0.78);
  backdrop-filter: blur(10px);
}

.drop-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.55rem;
  padding: 2.2rem 3rem;
  border-radius: 20px;
  border: 2px dashed var(--accent-border);
  background: rgba(12, 20, 38, 0.9);
  color: #f1f5f9;
  text-align: center;
}

.drop-card p {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
}

.drop-card span {
  font-size: 0.8rem;
  color: rgba(186, 208, 238, 0.78);
}

.agent-header {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.8rem 1.25rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(7, 12, 24, 0.76);
  backdrop-filter: blur(16px);
}

.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 0.48rem;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}

.header-brand-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  overflow: hidden;
  padding: 3px;
  flex-shrink: 0;
}

.brand-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  border-radius: inherit;
}

.header-title h1 {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.icon-hermes {
  color: #fbbf24;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.24), rgba(251, 191, 36, 0.1));
  border: 1px solid rgba(251, 191, 36, 0.34);
}

.icon-agy {
  color: #38bdf8;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.24), rgba(129, 140, 248, 0.14));
  border: 1px solid rgba(56, 189, 248, 0.36);
}

.icon-dsh {
  color: #60a5fa;
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.26), rgba(99, 102, 241, 0.16));
  border: 1px solid rgba(96, 165, 250, 0.36);
}

.safety-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.18rem 0.56rem;
  border-radius: 999px;
  font-size: 0.72rem;
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.28);
  white-space: nowrap;
}

.nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
  padding: 0.4rem 0.76rem;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.72);
  color: #e2efff;
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}

.nav-btn:hover:not(:disabled) {
  border-color: var(--accent-border);
  background: rgba(25, 36, 58, 0.88);
}

.nav-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.nav-btn--ghost {
  background: transparent;
}

.agent-switcher {
  position: relative;
  z-index: 2;
  padding: 0.72rem 1.25rem 0.56rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
  background: rgba(7, 13, 25, 0.52);
  backdrop-filter: blur(12px);
}

.switcher-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
  max-width: 960px;
  margin: 0 auto;
}

.agent-card {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.62rem 0.82rem;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(13, 21, 39, 0.62);
  color: #dceafe;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease, transform 0.15s ease;
}

.agent-card:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(148, 163, 184, 0.36);
  background: rgba(18, 30, 54, 0.82);
}

.agent-card.is-active {
  border-color: var(--accent-border);
  background: linear-gradient(135deg, rgba(16, 28, 52, 0.92), var(--accent-soft));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.agent-card.is-disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.agent-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  overflow: hidden;
  padding: 4px;
  flex-shrink: 0;
}

.agent-card__body {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.agent-card__top {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.agent-card__name {
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.agent-card__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.agent-card__dot.is-online {
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.8);
}

.agent-card__dot.is-offline {
  background: #64748b;
}

.agent-card__session {
  margin-left: auto;
  font-size: 0.66rem;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  color: #e0f2fe;
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  white-space: nowrap;
}

.agent-card__sub {
  font-size: 0.72rem;
  color: rgba(186, 208, 238, 0.74);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.safety-strip {
  max-width: 960px;
  margin: 0.45rem auto 0;
  display: flex;
  align-items: center;
  gap: 0.38rem;
  font-size: 0.72rem;
  color: rgba(148, 179, 214, 0.78);
}

.switcher-hint {
  max-width: 960px;
  margin: 0 auto;
  font-size: 0.82rem;
  color: rgba(186, 208, 238, 0.8);
}

.switcher-hint--err {
  color: #fca5a5;
}

.chat-body {
  position: relative;
  z-index: 1;
  flex: 1;
  overflow-y: auto;
  padding: 1.4rem 1.25rem;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.25) transparent;
}

.empty-state {
  max-width: 740px;
  margin: 2.2rem auto 0;
  text-align: center;
}

.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 60px;
  border-radius: 18px;
  overflow: hidden;
  padding: 8px;
  margin-bottom: 0.95rem;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}

.empty-state h2 {
  margin: 0 0 0.45rem;
  font-size: 1.32rem;
  font-weight: 600;
}

.empty-state p {
  margin: 0 auto 1.6rem;
  max-width: 540px;
  font-size: 0.88rem;
  line-height: 1.62;
  color: rgba(186, 208, 238, 0.8);
}

.quick-prompts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.7rem;
}

.quick-chip {
  padding: 0.82rem 0.96rem;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(13, 22, 42, 0.62);
  color: #dbeafe;
  font: inherit;
  font-size: 0.82rem;
  line-height: 1.48;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.15s ease;
}

.quick-chip:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: var(--accent-border);
  background: rgba(20, 34, 60, 0.86);
}

.message-list {
  max-width: 920px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.msg-row {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  animation: msgIn 0.22s ease-out both;
}

@keyframes msgIn {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.msg-row--user {
  justify-content: flex-end;
}

.msg-row--assistant {
  justify-content: flex-start;
}

.msg-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  overflow: hidden;
  padding: 4px;
  flex-shrink: 0;
  margin-top: 2px;
}

.msg-avatar--user {
  padding: 0;
  border: 1.5px solid rgba(251, 191, 36, 0.55);
  box-shadow: 0 4px 12px rgba(245, 158, 11, 0.28);
}

.user-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.msg-bubble {
  max-width: min(82%, 740px);
  padding: 0.88rem 1.08rem;
  border-radius: 18px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(12, 21, 39, 0.84);
  backdrop-filter: blur(14px);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.24);
}

.msg-row--assistant .msg-bubble {
  border-top-left-radius: 6px;
}

.msg-row--user .msg-bubble {
  border-top-right-radius: 6px;
  background: linear-gradient(135deg, rgba(14, 116, 144, 0.46), rgba(37, 99, 235, 0.38));
  border-color: rgba(56, 189, 248, 0.34);
}

.msg-meta {
  display: flex;
  align-items: center;
  gap: 0.48rem;
  margin-bottom: 0.44rem;
  font-size: 0.72rem;
  color: rgba(168, 194, 228, 0.75);
}

.msg-role {
  font-weight: 600;
  color: #e0f2fe;
}

.msg-dur {
  padding: 0.06rem 0.4rem;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
}

.copy-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(186, 208, 238, 0.75);
  cursor: pointer;
}

.copy-btn:hover {
  background: rgba(148, 163, 184, 0.18);
  color: #ffffff;
}

.msg-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.55rem;
}

.msg-att-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.3rem 0.55rem;
  border-radius: 10px;
  background: rgba(5, 11, 24, 0.45);
  border: 1px solid rgba(148, 163, 184, 0.25);
  font-size: 0.74rem;
}

.msg-att-thumb {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  object-fit: cover;
}

.msg-att-icon {
  color: #7dd3fc;
}

.msg-att-name {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.msg-att-size {
  color: rgba(186, 208, 238, 0.7);
}

.msg-content {
  font-size: 0.91rem;
  line-height: 1.7;
  word-break: break-word;
}

.msg-content.is-streaming::after {
  content: '▍';
  margin-left: 2px;
  color: var(--accent);
  animation: blink 0.9s steps(2, start) infinite;
}

@keyframes blink {
  to {
    opacity: 0;
  }
}

.msg-content :deep(.md-h3) {
  margin: 0.7rem 0 0.35rem;
  font-size: 1rem;
  color: #e0f2fe;
}

.msg-content :deep(.md-h4) {
  margin: 0.55rem 0 0.3rem;
  font-size: 0.94rem;
  color: #bae6fd;
}

.msg-content :deep(.md-li) {
  display: inline-block;
  padding-left: 0.25rem;
}

.msg-content :deep(.md-inline-code) {
  padding: 0.12rem 0.38rem;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.22);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.84em;
  color: #7dd3fc;
}

.msg-content :deep(.md-code-wrap) {
  margin: 0.65rem 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(4, 8, 18, 0.94);
}

.msg-content :deep(.md-code-head) {
  padding: 0.28rem 0.78rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(15, 23, 42, 0.65);
}

.msg-content :deep(.md-code-lang) {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgba(148, 163, 184, 0.88);
}

.msg-content :deep(.md-pre) {
  margin: 0;
  padding: 0.78rem 0.9rem;
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.82rem;
  line-height: 1.56;
  color: #e2e8f0;
}

.msg-thinking {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.84rem;
  color: rgba(186, 208, 238, 0.82);
}

.dot-pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
  animation: pulse 1.1s ease-in-out infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1.18);
  }
}

.msg-error {
  margin-top: 0.55rem;
  padding: 0.52rem 0.74rem;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(248, 113, 113, 0.32);
  color: #fecaca;
  font-size: 0.8rem;
  line-height: 1.5;
}

.chat-composer {
  position: relative;
  z-index: 2;
  padding: 0.75rem 1.25rem 1.05rem;
  border-top: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(6, 11, 22, 0.86);
  backdrop-filter: blur(16px);
}

.composer-shell {
  max-width: 920px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.composer-notice {
  padding: 0.38rem 0.72rem;
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.34);
  color: #fde68a;
  font-size: 0.76rem;
}

.pending-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.att-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.48rem;
  padding: 0.34rem 0.52rem;
  border-radius: 11px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.85);
}

.att-chip__thumb {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  object-fit: cover;
}

.att-chip__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--accent-soft);
  color: var(--accent-2);
}

.att-chip__info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.att-chip__name {
  max-width: 150px;
  font-size: 0.76rem;
  font-weight: 500;
  color: #e2e8f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.att-chip__size {
  font-size: 0.68rem;
  color: rgba(148, 163, 184, 0.8);
}

.att-chip__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(148, 163, 184, 0.8);
  cursor: pointer;
}

.att-chip__remove:hover {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
}

.sr-file-input {
  display: none;
}

.composer-box {
  display: flex;
  align-items: flex-end;
  gap: 0.55rem;
  padding: 0.52rem 0.62rem;
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(13, 21, 38, 0.88);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.composer-box:focus-within {
  border-color: var(--accent-border);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.34), 0 0 0 1px var(--accent-soft);
}

.attach-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.72);
  color: #cbd5e1;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.16s ease, color 0.16s ease, background 0.16s ease;
}

.attach-btn:hover:not(:disabled) {
  border-color: var(--accent-border);
  color: #ffffff;
  background: rgba(30, 41, 59, 0.9);
}

.attach-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.composer-input {
  flex: 1;
  min-height: 24px;
  max-height: 160px;
  padding: 0.42rem 0.2rem;
  border: 0;
  outline: none;
  resize: none;
  background: transparent;
  color: #f1f5f9;
  font: inherit;
  font-size: 0.9rem;
  line-height: 1.5;
}

.composer-input::placeholder {
  color: rgba(148, 163, 184, 0.7);
}

.send-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
  height: 36px;
  padding: 0 0.95rem;
  border-radius: 10px;
  border: 0;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #050914;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
  transition: opacity 0.16s ease, transform 0.12s ease;
}

.agent-page.theme-dsh .send-btn,
.agent-page.theme-agy .send-btn {
  color: #ffffff;
}

.send-btn:hover:not(:disabled) {
  opacity: 0.92;
  transform: translateY(-1px);
}

.send-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.send-btn--stop {
  background: linear-gradient(135deg, #ef4444, #f97316);
  color: #ffffff;
}

@media (max-width: 720px) {
  .agent-header {
    padding: 0.7rem 0.85rem;
  }

  .safety-badge {
    display: none;
  }

  .switcher-grid {
    grid-template-columns: 1fr;
  }

  .quick-prompts {
    grid-template-columns: 1fr;
  }

  .msg-bubble {
    max-width: 90%;
  }
}
</style>
