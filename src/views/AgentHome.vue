<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import antigravityIconUrl from '@/assets/agents/antigravity.svg'
import deepseekIconUrl from '@/assets/agents/deepseek.svg'
import hermesIconUrl from '@/assets/agents/hermes.svg'
import userNailongAvatarUrl from '@/assets/agents/user-nailong.jpg'
import { extractSources, renderRichMarkdown } from '@/utils/agentMarkdown'
import {
  ArrowLeft,
  Brain,
  Check,
  Copy,
  FileCode2,
  FileText,
  Globe,
  Home,
  Image as ImageIcon,
  MessageSquare,
  Newspaper,
  PanelLeft,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  UploadCloud,
  X,
  Zap,
} from 'lucide-vue-next'

type AgentId = 'agy' | 'hermes' | 'dsh'
type AgentMode = 'fast' | 'deep'
type DigestSource = 'tech' | 'world' | 'hot' | 'deals'

interface AgentModelOption {
  id: string
  label: string
  group: string
  provider: string
  tag?: string
}

interface SavedCustomModel {
  id: string
  modelId: string
  label: string
  baseUrl?: string
  apiKey?: string
}

interface AgentDescriptor {
  id: AgentId
  name: string
  subtitle: string
  description: string
  safetyNote: string
  available: boolean
  supportsResume: boolean
  defaultModel: string
  models: AgentModelOption[]
}

interface PendingAttachment {
  id: string
  name: string
  size: number
  mimeType: string
  kind: 'text' | 'image' | 'document'
  content: string
  previewUrl?: string
}

interface MessageAttachmentBadge {
  name: string
  size: number
  kind: 'text' | 'image' | 'document'
  previewUrl?: string
}

interface AgentQuotaInfo {
  kind: 'percent' | 'balance' | 'unknown'
  label: string
  summary: string
  detail?: string
  primaryPercent?: number
  secondaryPercent?: number
  balance?: number
  currency?: string
  available: boolean
}

interface TurnUsageInfo {
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimated?: boolean
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  agentId: AgentId
  modelLabel?: string
  createdAt: string
  durationMs?: number
  usage?: TurnUsageInfo
  error?: string
  streaming?: boolean
  statusLabel?: string
  attachments?: MessageAttachmentBadge[]
}

interface ChatSession {
  id: string
  title: string
  backendSessionId: string | null
  updatedAt: number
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
const MAX_BINARY_BYTES = 5 * 1024 * 1024
const STORAGE_KEY_V2 = 'webpage_ai_agent_sessions_v2'
const STORAGE_KEY_V1 = 'webpage_ai_agent_threads_v1'
const ACTIVE_AGENT_STORAGE_KEY = 'webpage_ai_agent_active_v1'
const SELECTED_MODELS_STORAGE_KEY = 'webpage_ai_agent_models_v1'
const CUSTOM_MODELS_STORAGE_KEY = 'webpage_ai_agent_custom_models_v1'
const MAX_SESSIONS_PER_AGENT = 20
const MAX_SAVED_MESSAGES_PER_SESSION = 60

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'json', 'yaml', 'yml', 'toml', 'ini', 'conf', 'cfg',
  'csv', 'tsv', 'log', 'xml', 'html', 'htm', 'css', 'scss', 'less',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'vue', 'svelte',
  'py', 'sh', 'bash', 'zsh', 'go', 'rs', 'java', 'kt', 'c', 'cpp', 'h', 'hpp',
  'sql', 'graphql', 'dockerfile', 'env', 'gitignore', 'caddy',
])

const DOC_EXTENSIONS = new Set(['pdf', 'docx'])

function createEmptySession(): ChatSession {
  return {
    id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: '新对话',
    backendSessionId: null,
    updatedAt: Date.now(),
    messages: [],
  }
}

const agents = ref<AgentDescriptor[]>([])
const quotas = ref<Partial<Record<AgentId, AgentQuotaInfo>>>({})
const loadingQuota = ref(false)
const loadingAgents = ref(true)
const loadError = ref('')
const activeAgentId = ref<AgentId>('hermes')
const selectedModelByAgent = ref<Record<AgentId, string>>({
  hermes: 'deepseek-official/deepseek-flash',
  agy: 'Gemini Helium (Low)',
  dsh: 'deepseek-official/deepseek-flash',
})
const customModels = ref<SavedCustomModel[]>([])
const customModalOpen = ref(false)
const customForm = ref({
  modelId: '',
  label: '',
  baseUrl: '',
  apiKey: '',
})
const customFormError = ref('')
const agentMode = ref<AgentMode>('fast')
const sidebarOpen = ref(false)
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

const sessionsByAgent = ref<Record<AgentId, ChatSession[]>>({
  hermes: [createEmptySession()],
  agy: [createEmptySession()],
  dsh: [createEmptySession()],
})

const activeSessionIdByAgent = ref<Record<AgentId, string>>({
  hermes: sessionsByAgent.value.hermes[0]!.id,
  agy: sessionsByAgent.value.agy[0]!.id,
  dsh: sessionsByAgent.value.dsh[0]!.id,
})

const siteDigestChips: Array<{ id: DigestSource; label: string; prompt: string }> = [
  {
    id: 'tech',
    label: '今日科技前沿早报',
    prompt: '请基于站内今日科技前沿资讯，按 AI / 科技 / 开源等主题整理一份简洁的今日科技早报，并给出 3 条最值得关注的核心动态。',
  },
  {
    id: 'world',
    label: '国际热点精要',
    prompt: '请基于站内今日国际热点新闻，提炼 5 条重点事件并简述其影响。',
  },
  {
    id: 'hot',
    label: '全网热搜速览',
    prompt: '请基于站内今日全网热搜榜单，用简洁分类概括今天最受关注的话题。',
  },
  {
    id: 'deals',
    label: '精选生活优惠',
    prompt: '请基于站内今日生活优惠与限免信息，筛选出最划算、最值得关注的项目并列出要点。',
  },
]

const quickPrompts = [
  '帮我整理一份高效的一周工作复盘模板',
  '用通俗的话解释一下 HTTP/3 和 QUIC 的核心优势',
  '联网搜索最近一周最重要的 AI 大模型行业动态',
  '帮我润色一段简洁专业的技术方案汇报开场白',
]

const activeAgent = computed(
  () => agents.value.find((item) => item.id === activeAgentId.value) ?? agents.value[0] ?? null,
)

const activeAgentModels = computed(() => activeAgent.value?.models ?? [])

const supportsCustomModels = computed(
  () => activeAgentId.value === 'hermes' || activeAgentId.value === 'dsh',
)

const groupedActiveModels = computed(() => {
  const groups = new Map<string, AgentModelOption[]>()
  for (const m of activeAgentModels.value) {
    const g = m.group || m.provider || '默认'
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push(m)
  }
  if (supportsCustomModels.value && customModels.value.length > 0) {
    groups.set(
      '自定义模型',
      customModels.value.map((cm) => ({
        id: `custom:${cm.id}`,
        label: cm.label || cm.modelId,
        group: '自定义模型',
        provider: 'custom',
        tag: cm.baseUrl ? '自定义URL' : '自定义',
      })),
    )
  }
  return Array.from(groups.entries()).map(([group, items]) => ({ group, items }))
})

const activeModelId = computed({
  get: () => selectedModelByAgent.value[activeAgentId.value] || activeAgent.value?.defaultModel || '',
  set: (val: string) => {
    selectedModelByAgent.value[activeAgentId.value] = val
    try {
      window.localStorage.setItem(
        SELECTED_MODELS_STORAGE_KEY,
        JSON.stringify(selectedModelByAgent.value),
      )
    } catch {
      // ignore
    }
  },
})

function saveCustomModels() {
  try {
    window.localStorage.setItem(CUSTOM_MODELS_STORAGE_KEY, JSON.stringify(customModels.value))
  } catch {
    // ignore
  }
}

function openCustomModelModal() {
  customFormError.value = ''
  customForm.value = { modelId: '', label: '', baseUrl: '', apiKey: '' }
  customModalOpen.value = true
}

function addCustomModel() {
  const modelId = customForm.value.modelId.trim()
  const label = customForm.value.label.trim()
  const baseUrl = customForm.value.baseUrl.trim()
  const apiKey = customForm.value.apiKey.trim()

  if (!modelId || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(modelId)) {
    customFormError.value = '请输入合法的模型 ID（仅支持字母、数字、._:/-）'
    return
  }
  if (baseUrl && !/^https:\/\/[^\s]+$/i.test(baseUrl)) {
    customFormError.value = 'Base URL 必须以 https:// 开头'
    return
  }

  const entry: SavedCustomModel = {
    id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    modelId,
    label: label || modelId,
    baseUrl: baseUrl || undefined,
    apiKey: apiKey || undefined,
  }
  customModels.value.push(entry)
  saveCustomModels()
  activeModelId.value = `custom:${entry.id}`
  customModalOpen.value = false
}

function deleteCustomModel(id: string) {
  customModels.value = customModels.value.filter((item) => item.id !== id)
  saveCustomModels()
  for (const agentKey of ['hermes', 'dsh'] as const) {
    if (selectedModelByAgent.value[agentKey] === `custom:${id}`) {
      const def = agents.value.find((a) => a.id === agentKey)?.defaultModel || 'deepseek-official/deepseek-flash'
      selectedModelByAgent.value[agentKey] = def
    }
  }
}

const currentAgentSessions = computed(() => sessionsByAgent.value[activeAgentId.value])

const activeSession = computed(() => {
  const list = sessionsByAgent.value[activeAgentId.value]
  const targetId = activeSessionIdByAgent.value[activeAgentId.value]
  return list.find((s) => s.id === targetId) ?? list[0]!
})

function sumSessionTokens(session: ChatSession): { input: number; output: number; total: number } {
  let input = 0
  let output = 0
  let total = 0
  for (const m of session.messages) {
    if (m.usage) {
      input += m.usage.inputTokens || 0
      output += m.usage.outputTokens || 0
      total += m.usage.totalTokens || 0
    }
  }
  return { input, output, total }
}

const activeSessionUsage = computed(() => sumSessionTokens(activeSession.value))

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

async function fetchQuotas(force = false) {
  loadingQuota.value = true
  try {
    const res = await fetch(`./api/agent/quota${force ? '?refresh=1' : ''}`, { cache: 'no-store' })
    if (!res.ok) return
    const data = (await res.json()) as { quotas?: Partial<Record<AgentId, AgentQuotaInfo>> }
    if (data.quotas) {
      quotas.value = data.quotas
    }
  } catch {
    // ignore quota fetch errors
  } finally {
    loadingQuota.value = false
  }
}

const lastAssistantMsgId = computed(() => {
  const msgs = activeSession.value.messages
  for (let i = msgs.length - 1; i >= 0; i -= 1) {
    if (msgs[i]?.role === 'assistant') return msgs[i]!.id
  }
  return null
})

function loadPersistedState() {
  try {
    const savedAgent = window.localStorage.getItem(ACTIVE_AGENT_STORAGE_KEY)
    if (savedAgent === 'hermes' || savedAgent === 'agy' || savedAgent === 'dsh') {
      activeAgentId.value = savedAgent
    }
    const savedCustomRaw = window.localStorage.getItem(CUSTOM_MODELS_STORAGE_KEY)
    if (savedCustomRaw) {
      const parsedCustom = JSON.parse(savedCustomRaw) as SavedCustomModel[]
      if (Array.isArray(parsedCustom)) {
        customModels.value = parsedCustom.filter((c) => c && typeof c.id === 'string' && typeof c.modelId === 'string')
      }
    }
    const savedModelsRaw = window.localStorage.getItem(SELECTED_MODELS_STORAGE_KEY)
    if (savedModelsRaw) {
      const parsedModels = JSON.parse(savedModelsRaw) as Partial<Record<AgentId, string>>
      for (const id of ['hermes', 'agy', 'dsh'] as const) {
        if (typeof parsedModels[id] === 'string' && parsedModels[id]) {
          selectedModelByAgent.value[id] = parsedModels[id]!
        }
      }
    }

    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2)
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as {
        sessionsByAgent?: Partial<Record<AgentId, ChatSession[]>>
        activeSessionIdByAgent?: Partial<Record<AgentId, string>>
      }
      for (const id of ['hermes', 'agy', 'dsh'] as const) {
        const list = parsed.sessionsByAgent?.[id]
        if (Array.isArray(list) && list.length > 0) {
          sessionsByAgent.value[id] = list.slice(0, MAX_SESSIONS_PER_AGENT).map((s) => ({
            id: typeof s.id === 'string' && s.id ? s.id : createEmptySession().id,
            title: typeof s.title === 'string' && s.title ? s.title : '新对话',
            backendSessionId:
              typeof s.backendSessionId === 'string' && s.backendSessionId ? s.backendSessionId : null,
            updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
            messages: Array.isArray(s.messages)
              ? s.messages.slice(-MAX_SAVED_MESSAGES_PER_SESSION).map((m) => ({
                  ...m,
                  streaming: false,
                  statusLabel: undefined,
                  error: m.streaming && !m.content ? m.error || '页面刷新中断了本次生成' : m.error,
                }))
              : [],
          }))
          const wanted = parsed.activeSessionIdByAgent?.[id]
          activeSessionIdByAgent.value[id] = sessionsByAgent.value[id].some((s) => s.id === wanted)
            ? wanted!
            : sessionsByAgent.value[id][0]!.id
        }
      }
      return
    }

    // Migrate from v1 single-thread storage if present
    const rawV1 = window.localStorage.getItem(STORAGE_KEY_V1)
    if (rawV1) {
      const parsed = JSON.parse(rawV1) as Partial<
        Record<AgentId, { sessionId?: string | null; messages?: ChatMessage[] }>
      >
      for (const id of ['hermes', 'agy', 'dsh'] as const) {
        const entry = parsed?.[id]
        if (!entry || !Array.isArray(entry.messages) || entry.messages.length === 0) continue
        const firstUser = entry.messages.find((m) => m.role === 'user')?.content ?? '历史对话'
        const migrated: ChatSession = {
          id: createEmptySession().id,
          title: firstUser.slice(0, 22),
          backendSessionId: typeof entry.sessionId === 'string' ? entry.sessionId : null,
          updatedAt: Date.now(),
          messages: entry.messages.slice(-MAX_SAVED_MESSAGES_PER_SESSION).map((m) => ({
            ...m,
            streaming: false,
          })),
        }
        sessionsByAgent.value[id] = [migrated]
        activeSessionIdByAgent.value[id] = migrated.id
      }
    }
  } catch {
    // ignore storage read errors
  }
}

function savePersistedState() {
  try {
    window.localStorage.setItem(ACTIVE_AGENT_STORAGE_KEY, activeAgentId.value)
    const compactSessions: Record<AgentId, ChatSession[]> = {
      hermes: [],
      agy: [],
      dsh: [],
    }
    for (const id of ['hermes', 'agy', 'dsh'] as const) {
      compactSessions[id] = sessionsByAgent.value[id]
        .slice(0, MAX_SESSIONS_PER_AGENT)
        .map((s) => ({
          ...s,
          messages: s.messages.slice(-MAX_SAVED_MESSAGES_PER_SESSION).map((m) => ({
            ...m,
            statusLabel: undefined,
            attachments: m.attachments?.map(({ name, size, kind }) => ({ name, size, kind })),
          })),
        }))
    }
    window.localStorage.setItem(
      STORAGE_KEY_V2,
      JSON.stringify({
        sessionsByAgent: compactSessions,
        activeSessionIdByAgent: activeSessionIdByAgent.value,
      }),
    )
  } catch {
    // ignore quota / private mode errors
  }
}

watch(activeAgentId, () => {
  savePersistedState()
})

function showNotice(msg: string) {
  attachmentNotice.value = msg
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    attachmentNotice.value = ''
  }, 4200)
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatTime(date = new Date()): string {
  return date.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' })
}

function formatSessionDate(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' })
  }
  return `${d.getMonth() + 1}/${d.getDate()}`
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
    for (const a of agents.value) {
      const cur = selectedModelByAgent.value[a.id]
      const isSavedCustom =
        (a.id === 'hermes' || a.id === 'dsh') &&
        cur?.startsWith('custom:') &&
        customModels.value.some((c) => `custom:${c.id}` === cur)
      if (!isSavedCustom && !a.models?.some((m) => m.id === cur)) {
        selectedModelByAgent.value[a.id] = a.defaultModel
      }
    }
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

function createNewSession() {
  if (isStreaming.value) stopStreaming()
  const id = activeAgentId.value
  const list = sessionsByAgent.value[id]
  // If current session is already empty, just stay on it
  if (activeSession.value.messages.length === 0) {
    sidebarOpen.value = false
    return
  }
  const fresh = createEmptySession()
  list.unshift(fresh)
  if (list.length > MAX_SESSIONS_PER_AGENT) {
    list.splice(MAX_SESSIONS_PER_AGENT)
  }
  activeSessionIdByAgent.value[id] = fresh.id
  savePersistedState()
  sidebarOpen.value = false
}

function switchSession(sessionId: string) {
  if (isStreaming.value) return
  activeSessionIdByAgent.value[activeAgentId.value] = sessionId
  savePersistedState()
  sidebarOpen.value = false
  void scrollToBottom()
}

function deleteSession(sessionId: string) {
  if (isStreaming.value && activeSession.value.id === sessionId) {
    stopStreaming()
  }
  const id = activeAgentId.value
  const list = sessionsByAgent.value[id]
  const next = list.filter((s) => s.id !== sessionId)
  if (next.length === 0) {
    const fresh = createEmptySession()
    sessionsByAgent.value[id] = [fresh]
    activeSessionIdByAgent.value[id] = fresh.id
  } else {
    sessionsByAgent.value[id] = next
    if (activeSessionIdByAgent.value[id] === sessionId) {
      activeSessionIdByAgent.value[id] = next[0]!.id
    }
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

function handleMessageListClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  const btn = target?.closest<HTMLButtonElement>('.md-copy-code')
  if (!btn) return
  const encoded = btn.dataset.copyCode
  if (!encoded) return
  try {
    const code = decodeURIComponent(encoded)
    void navigator.clipboard.writeText(code)
    const oldText = btn.textContent
    btn.textContent = '已复制 ✓'
    btn.classList.add('is-copied')
    setTimeout(() => {
      btn.textContent = oldText || '复制代码'
      btn.classList.remove('is-copied')
    }, 1600)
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
    reader.onerror = () => reject(new Error('读取文件失败'))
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

    const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
    const isImage = file.type.startsWith('image/') && file.type !== 'image/svg+xml'
    const isDocument = DOC_EXTENSIONS.has(ext) || file.type === 'application/pdf'

    if (isImage) {
      if (file.size > MAX_BINARY_BYTES) {
        showNotice(`图片 ${file.name} 超过 5 MB 限制`)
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

    if (isDocument) {
      if (file.size > MAX_BINARY_BYTES) {
        showNotice(`文档 ${file.name} 超过 5 MB 限制`)
        continue
      }
      try {
        const dataUrl = await readAsDataURL(file)
        pendingAttachments.value.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/pdf',
          kind: 'document',
          content: dataUrl,
        })
      } catch {
        showNotice(`无法读取文档 ${file.name}`)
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
          showNotice(`暂不支持该二进制文件：${file.name}`)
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

function triggerSiteDigest(chip: { id: DigestSource; label: string; prompt: string }) {
  inputText.value = chip.prompt
  void sendMessage(chip.id)
}

function regenerateLast() {
  if (isStreaming.value) return
  const session = activeSession.value
  const msgs = session.messages
  if (msgs.length < 2) return
  const last = msgs[msgs.length - 1]
  const prevUser = msgs[msgs.length - 2]
  if (last?.role !== 'assistant' || prevUser?.role !== 'user') return
  const prompt = prevUser.content
  msgs.splice(msgs.length - 2, 2)
  savePersistedState()
  inputText.value = prompt
  void sendMessage()
}

async function sendMessage(digestSource?: DigestSource) {
  const prompt = inputText.value.trim()
  const attachmentsToSend = [...pendingAttachments.value]
  if ((!prompt && attachmentsToSend.length === 0 && !digestSource) || isStreaming.value) return

  const agentId = activeAgentId.value
  const agentInfo = activeAgent.value
  if (agentInfo && !agentInfo.available) return

  const session = activeSession.value
  inputText.value = ''
  pendingAttachments.value = []
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
  }

  if (session.messages.length === 0) {
    const titleSeed = prompt || attachmentsToSend[0]?.name || '新对话'
    session.title = titleSeed.replace(/\s+/g, ' ').slice(0, 22)
  }
  session.updatedAt = Date.now()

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
    statusLabel: agentMode.value === 'deep' ? '深度思考模式 · 正在分析…' : '正在连接引擎…',
  }

  session.messages.push(userMsg, assistantMsg)
  savePersistedState()
  isStreaming.value = true
  void scrollToBottom()

  const controller = new AbortController()
  activeAbortController = controller

  const selectedVal = activeModelId.value
  const matchedCustom =
    supportsCustomModels.value && selectedVal.startsWith('custom:')
      ? customModels.value.find((c) => `custom:${c.id}` === selectedVal) ?? null
      : null

  try {
    const res = await fetch('./api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent: agentId,
        model: matchedCustom ? undefined : selectedVal || undefined,
        customModel: matchedCustom
          ? {
              modelId: matchedCustom.modelId,
              label: matchedCustom.label,
              baseUrl: matchedCustom.baseUrl,
              apiKey: matchedCustom.apiKey,
            }
          : undefined,
        mode: agentMode.value,
        message: prompt,
        digestSource,
        sessionId: session.backendSessionId ?? undefined,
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
              session.backendSessionId = payload.sessionId
            }
          } else if (currentEvent === 'status') {
            if (typeof payload.label === 'string') {
              assistantMsg.statusLabel = payload.label
            }
          } else if (currentEvent === 'delta') {
            if (typeof payload.text === 'string') {
              assistantMsg.content += payload.text
              void scrollToBottom()
            }
          } else if (currentEvent === 'done') {
            if (typeof payload.sessionId === 'string' && payload.sessionId) {
              session.backendSessionId = payload.sessionId
            }
            if (typeof payload.durationMs === 'number') {
              assistantMsg.durationMs = payload.durationMs
            }
            if (typeof payload.model === 'string' && payload.model) {
              assistantMsg.modelLabel = payload.model
            }
            if (payload.usage && typeof payload.usage === 'object') {
              const u = payload.usage as Partial<TurnUsageInfo>
              if (typeof u.totalTokens === 'number' && u.totalTokens > 0) {
                assistantMsg.usage = {
                  inputTokens: Number(u.inputTokens ?? 0),
                  outputTokens: Number(u.outputTokens ?? 0),
                  totalTokens: u.totalTokens,
                  estimated: Boolean(u.estimated),
                }
              }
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
    assistantMsg.statusLabel = undefined
    session.updatedAt = Date.now()
    if (activeAbortController === controller) {
      activeAbortController = null
    }
    isStreaming.value = false
    savePersistedState()
    void fetchQuotas(true)
    void scrollToBottom()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    void sendMessage()
  }
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    createNewSession()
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
  void fetchQuotas()
  void scrollToBottom()
  window.addEventListener('keydown', handleGlobalKeydown)
})

onBeforeUnmount(() => {
  stopStreaming()
  window.removeEventListener('keydown', handleGlobalKeydown)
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
        <span>支持代码、Markdown、JSON、CSV、PDF、Word(.docx) 与图片（最多 4 个）</span>
      </div>
    </div>

    <!-- Custom Model Modal (for Hermes & DSH) -->
    <div v-if="customModalOpen" class="modal-backdrop" @click.self="customModalOpen = false">
      <div class="custom-modal" role="dialog" aria-label="管理自定义模型">
        <div class="custom-modal__head">
          <h3>自定义模型（Hermes &amp; DSH 共用）</h3>
          <button type="button" class="icon-close-btn" @click="customModalOpen = false">
            <X :size="15" />
          </button>
        </div>

        <div class="custom-form">
          <label class="field">
            <span>模型 ID <em>*</em></span>
            <input
              v-model="customForm.modelId"
              type="text"
              placeholder="例如：deepseek-chat / gpt-4o / MiniMax-M4"
            />
          </label>
          <label class="field">
            <span>显示名称（可选）</span>
            <input v-model="customForm.label" type="text" placeholder="留空则直接使用模型 ID" />
          </label>
          <label class="field">
            <span>Base URL（可选，留空默认走 DeepSeek 官方）</span>
            <input v-model="customForm.baseUrl" type="url" placeholder="https://api.example.com/v1" />
          </label>
          <label class="field">
            <span>API Key（可选，仅存本机浏览器 localStorage）</span>
            <input v-model="customForm.apiKey" type="password" placeholder="sk-..." autocomplete="off" />
          </label>
          <div v-if="customFormError" class="custom-form-err">{{ customFormError }}</div>
          <button type="button" class="custom-save-btn" @click="addCustomModel">
            <Plus :size="14" />
            <span>添加并选中此模型</span>
          </button>
        </div>

        <div v-if="customModels.length > 0" class="custom-list">
          <div class="custom-list__title">已保存的自定义模型 ({{ customModels.length }})</div>
          <div v-for="cm in customModels" :key="cm.id" class="custom-list__item">
            <div class="custom-list__info">
              <strong>{{ cm.label }}</strong>
              <span>{{ cm.modelId }}{{ cm.baseUrl ? ` · ${cm.baseUrl}` : ' · DeepSeek 官方' }}</span>
            </div>
            <button type="button" class="sidebar-item__del" title="删除" @click="deleteCustomModel(cm.id)">
              <Trash2 :size="13" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <header class="agent-header">
      <div class="header-left">
        <button type="button" class="nav-btn" @click="emit('back')">
          <ArrowLeft :size="15" />
          <span class="hide-xs">导航</span>
        </button>
        <button type="button" class="nav-btn nav-btn--ghost" title="返回首页" @click="emit('gallery')">
          <Home :size="15" />
        </button>
      </div>

      <div class="header-title">
        <span class="header-brand-icon" :class="`icon-${activeAgentId}`" aria-hidden="true">
          <img :src="agentIconMap[activeAgentId]" :alt="activeAgent?.name ?? activeAgentId" class="brand-img" />
        </span>
        <h1>AI Agent 控制台</h1>
        <span class="safety-badge" title="所有网页调用均运行在只读/纯对话模式，含四层敏感信息防泄露校验">
          <ShieldCheck :size="13" />
          <span>安全隔离</span>
        </span>
        <span class="header-divider" aria-hidden="true" />
        <button
          type="button"
          class="session-pill-btn"
          :class="{ 'is-open': sidebarOpen }"
          title="展开/收起历史会话"
          @click="sidebarOpen = !sidebarOpen"
        >
          <PanelLeft :size="14" />
          <span class="hide-xs">历史会话</span>
          <span class="session-pill-count">{{ currentAgentSessions.length }}</span>
        </button>
      </div>

      <div class="header-right">
        <button type="button" class="nav-btn" title="新建对话 (Ctrl+K)" @click="createNewSession">
          <Plus :size="14" />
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
              <span
                v-if="sessionsByAgent[item.id].some((s) => s.messages.length > 0)"
                class="agent-card__session"
              >
                {{ sessionsByAgent[item.id].length }} 会话
              </span>
            </div>
            <div class="agent-card__sub">{{ item.subtitle }}</div>
            <div v-if="quotas[item.id]" class="agent-card__quota" :title="quotas[item.id]?.detail || quotas[item.id]?.summary">
              <span class="quota-text">{{ quotas[item.id]?.summary }}</span>
              <span
                v-if="quotas[item.id]?.kind === 'percent' && quotas[item.id]?.primaryPercent !== undefined"
                class="quota-bar"
              >
                <span
                  class="quota-bar__fill"
                  :style="{ width: `${Math.max(0, Math.min(100, quotas[item.id]?.primaryPercent ?? 0))}%` }"
                />
              </span>
            </div>
          </div>
        </button>
      </div>

      <div v-if="activeAgent" class="safety-strip">
        <div class="safety-strip__left">
          <Terminal :size="12" />
          <span>{{ activeAgent.safetyNote }}</span>
        </div>
        <div class="safety-strip__right">
          <span
            v-if="activeSessionUsage.total > 0"
            class="session-usage-pill"
            :title="`输入 ${activeSessionUsage.input} · 输出 ${activeSessionUsage.output}`"
          >
            本对话 {{ formatTokens(activeSessionUsage.total) }} tok
          </span>
          <button
            type="button"
            class="quota-refresh-btn"
            :disabled="loadingQuota"
            title="刷新各 Agent 实时额度"
            @click="fetchQuotas(true)"
          >
            <RefreshCw :size="11" :class="{ 'is-spin': loadingQuota }" />
            <span>{{ loadingQuota ? '刷新额度…' : '刷新额度' }}</span>
          </button>
        </div>
      </div>
    </section>

    <div class="chat-workspace">
      <main ref="chatScrollRef" class="chat-body">
      <div v-if="activeSession.messages.length === 0" class="empty-state">
        <div class="empty-icon" :class="`icon-${activeAgentId}`">
          <img :src="agentIconMap[activeAgentId]" :alt="activeAgent?.name ?? activeAgentId" class="brand-img" />
        </div>
        <h2>{{ activeAgent ? activeAgent.name : 'AI Agent' }}</h2>
        <p>{{ activeAgent?.description || '直接调用本机已部署的 AI Agent，支持流式输出、多轮对话与文件分析。' }}</p>

        <div class="digest-bar">
          <div class="digest-bar__label">
            <Newspaper :size="13" />
            <span>一键解读站内实时资讯</span>
          </div>
          <div class="digest-chips">
            <button
              v-for="chip in siteDigestChips"
              :key="chip.id"
              type="button"
              class="digest-chip"
              :disabled="isStreaming || !activeAgent?.available"
              @click="triggerSiteDigest(chip)"
            >
              <Sparkles :size="12" />
              <span>{{ chip.label }}</span>
            </button>
          </div>
        </div>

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

      <div v-else class="message-list" @click="handleMessageListClick">
        <article
          v-for="msg in activeSession.messages"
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
              <span v-if="msg.modelLabel" class="msg-model">{{ msg.modelLabel }}</span>
              <span class="msg-time">{{ msg.createdAt }}</span>
              <span v-if="msg.durationMs" class="msg-dur">
                {{ (msg.durationMs / 1000).toFixed(1) }}s
              </span>
              <span
                v-if="msg.usage && msg.usage.totalTokens > 0"
                class="msg-tok"
                :title="`输入 ${msg.usage.inputTokens} · 输出 ${msg.usage.outputTokens}${msg.usage.estimated ? '（估算）' : ''}`"
              >
                {{ msg.usage.estimated ? '~' : '' }}{{ formatTokens(msg.usage.totalTokens) }} tok
              </span>
              <div class="msg-actions">
                <button
                  v-if="msg.role === 'assistant' && msg.id === lastAssistantMsgId && !msg.streaming && !isStreaming"
                  type="button"
                  class="copy-btn"
                  title="重新生成"
                  @click="regenerateLast"
                >
                  <RefreshCw :size="13" />
                </button>
                <button
                  v-if="msg.role === 'assistant' && msg.content && !msg.streaming"
                  type="button"
                  class="copy-btn"
                  title="复制全文"
                  @click="copyText(msg)"
                >
                  <Check v-if="copiedId === msg.id" :size="13" />
                  <Copy v-else :size="13" />
                </button>
              </div>
            </div>

            <div v-if="msg.attachments?.length" class="msg-attachments">
              <div v-for="(att, idx) in msg.attachments" :key="idx" class="msg-att-chip">
                <img v-if="att.previewUrl" :src="att.previewUrl" :alt="att.name" class="msg-att-thumb" />
                <FileText v-else :size="14" class="msg-att-icon" />
                <span class="msg-att-name">{{ att.name }}</span>
                <span class="msg-att-size">{{ formatSize(att.size) }}</span>
              </div>
            </div>

            <div v-if="msg.streaming && msg.statusLabel && !msg.content" class="msg-thinking">
              <span class="dot-pulse" />
              <span>{{ msg.statusLabel }}</span>
            </div>

            <div
              v-if="msg.content"
              class="msg-content"
              :class="{ 'is-streaming': msg.streaming }"
              v-html="renderRichMarkdown(msg.content)"
            />

            <div
              v-if="msg.role === 'assistant' && !msg.streaming && extractSources(msg.content).length > 0"
              class="sources-tray"
            >
              <div class="sources-tray__title">
                <Globe :size="12" />
                <span>参考来源 ({{ extractSources(msg.content).length }})</span>
              </div>
              <div class="sources-tray__list">
                <a
                  v-for="src in extractSources(msg.content)"
                  :key="src.url"
                  :href="src.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="source-chip"
                  :title="src.url"
                >
                  <span class="source-chip__label">{{ src.label }}</span>
                  <span class="source-chip__ext">↗</span>
                </a>
              </div>
            </div>

            <div v-if="msg.error" class="msg-error">{{ msg.error }}</div>
          </div>

          <div v-if="msg.role === 'user'" class="msg-avatar msg-avatar--user" aria-hidden="true">
            <img :src="userNailongAvatarUrl" alt="奶龙" class="user-avatar-img" />
          </div>
        </article>
      </div>
      </main>

      <Transition name="panel-slide">
        <aside v-if="sidebarOpen" class="history-panel" aria-label="历史会话">
          <div class="sidebar-head">
            <div class="sidebar-title">
              <MessageSquare :size="15" />
              <span>{{ activeAgent?.name ?? '历史会话' }}</span>
            </div>
            <button type="button" class="icon-close-btn" title="收起" @click="sidebarOpen = false">
              <X :size="15" />
            </button>
          </div>

          <button type="button" class="sidebar-new-btn" @click="createNewSession">
            <Plus :size="14" />
            <span>新建对话（Ctrl+K）</span>
          </button>

          <div class="sidebar-list">
            <div
              v-for="s in currentAgentSessions"
              :key="s.id"
              class="sidebar-item"
              :class="{ 'is-active': s.id === activeSession.id }"
              @click="switchSession(s.id)"
            >
              <div class="sidebar-item__main">
                <span class="sidebar-item__title">{{ s.title }}</span>
                <span class="sidebar-item__meta">
                  {{ s.messages.length }} 条消息
                  <template v-if="sumSessionTokens(s).total > 0">
                    · {{ formatTokens(sumSessionTokens(s).total) }} tok
                  </template>
                  · {{ formatSessionDate(s.updatedAt) }}
                </span>
              </div>
              <button
                type="button"
                class="sidebar-item__del"
                title="删除此会话"
                @click.stop="deleteSession(s.id)"
              >
                <Trash2 :size="13" />
              </button>
            </div>
          </div>
        </aside>
      </Transition>
    </div>

    <footer class="chat-composer">
      <div class="composer-shell">
        <div v-if="attachmentNotice" class="composer-notice">{{ attachmentNotice }}</div>

        <div v-if="pendingAttachments.length > 0" class="pending-attachments">
          <div v-for="att in pendingAttachments" :key="att.id" class="att-chip">
            <img v-if="att.previewUrl" :src="att.previewUrl" :alt="att.name" class="att-chip__thumb" />
            <span v-else class="att-chip__icon">
              <ImageIcon v-if="att.kind === 'image'" :size="14" />
              <FileText v-else-if="att.kind === 'document'" :size="14" />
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
            accept=".txt,.md,.json,.yaml,.yml,.csv,.log,.js,.ts,.tsx,.jsx,.vue,.py,.sh,.html,.css,.sql,.xml,.toml,.ini,.conf,.pdf,.docx,image/png,image/jpeg,image/webp,image/gif"
            @change="handleFileInputChange"
          />

          <textarea
            ref="textareaRef"
            v-model="inputText"
            rows="2"
            class="composer-input"
            :placeholder="
              activeAgent
                ? `向 ${activeAgent.name} 提问，或拖入代码 / PDF / Word / 图片…`
                : '输入问题…'
            "
            :disabled="isStreaming || !activeAgent?.available"
            @input="autoResizeTextarea"
            @keydown="handleKeydown"
            @paste="handlePaste"
          />

          <div class="composer-toolbar">
            <div class="composer-toolbar__left">
              <button
                type="button"
                class="attach-btn"
                title="添加代码、文档(PDF/Word)或图片（支持拖拽/粘贴）"
                :disabled="isStreaming || !activeAgent?.available || pendingAttachments.length >= MAX_ATTACHMENTS"
                @click="triggerFilePicker"
              >
                <Paperclip :size="15" />
                <span class="hide-xs">附件</span>
              </button>

              <select
                v-if="groupedActiveModels.length > 0"
                v-model="activeModelId"
                class="model-select"
                :disabled="isStreaming || !activeAgent?.available"
                aria-label="选择模型"
                title="按 Provider 分组切换模型"
              >
                <optgroup v-for="grp in groupedActiveModels" :key="grp.group" :label="grp.group">
                  <option v-for="m in grp.items" :key="m.id" :value="m.id">
                    {{ m.label }}{{ m.tag ? ` · ${m.tag}` : '' }}
                  </option>
                </optgroup>
              </select>

              <button
                v-if="supportsCustomModels"
                type="button"
                class="custom-model-btn"
                :disabled="isStreaming"
                title="添加或管理自定义模型"
                @click="openCustomModelModal"
              >
                <Plus :size="13" />
                <span>自定义</span>
              </button>

              <button
                type="button"
                class="mode-toggle"
                :class="{ 'is-deep': agentMode === 'deep' }"
                :disabled="isStreaming"
                :title="agentMode === 'fast' ? '当前：快速模式（点击切换深度思考）' : '当前：深度思考模式（点击切换快速）'"
                @click="agentMode = agentMode === 'fast' ? 'deep' : 'fast'"
              >
                <Brain v-if="agentMode === 'deep'" :size="14" />
                <Zap v-else :size="14" />
                <span>{{ agentMode === 'deep' ? '深度' : '快速' }}</span>
              </button>
            </div>

            <div class="composer-toolbar__right">
              <span class="composer-shortcut hide-xs">Enter 发送 · Shift+Enter 换行</span>
              <button
                v-if="isStreaming"
                type="button"
                class="send-btn send-btn--stop"
                title="停止生成"
                @click="stopStreaming"
              >
                <Square :size="13" />
                <span>停止</span>
              </button>
              <button
                v-else
                type="button"
                class="send-btn"
                :disabled="(!inputText.trim() && pendingAttachments.length === 0) || !activeAgent?.available"
                @click="sendMessage()"
              >
                <Send :size="13" />
                <span>发送</span>
              </button>
            </div>
          </div>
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

/* Docked History Panel inside Chat Workspace */
.chat-workspace {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.history-panel {
  width: 276px;
  flex-shrink: 0;
  margin: 0.9rem 1.2rem 0.9rem 0;
  padding: 0.85rem;
  border-radius: 16px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(10, 18, 34, 0.86);
  backdrop-filter: blur(16px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  display: flex;
  flex-direction: column;
  gap: 0.68rem;
  overflow: hidden;
}

.panel-slide-enter-active,
.panel-slide-leave-active {
  transition: opacity 0.18s ease, transform 0.2s ease;
}

.panel-slide-enter-from,
.panel-slide-leave-to {
  opacity: 0;
  transform: translateX(18px);
}

.sidebar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sidebar-title {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.88rem;
  font-weight: 600;
  color: #e2efff;
}

.icon-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
}

.icon-close-btn:hover {
  background: rgba(148, 163, 184, 0.16);
  color: #ffffff;
}

.sidebar-new-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.56rem 0.8rem;
  border-radius: 10px;
  border: 1px solid var(--accent-border);
  background: var(--accent-soft);
  color: #f8fafc;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}

.sidebar-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
}

.sidebar-item {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.58rem 0.68rem;
  border-radius: 10px;
  border: 1px solid transparent;
  background: rgba(15, 23, 42, 0.55);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.sidebar-item:hover {
  background: rgba(23, 36, 62, 0.82);
}

.sidebar-item.is-active {
  border-color: var(--accent-border);
  background: linear-gradient(135deg, rgba(16, 28, 52, 0.92), var(--accent-soft));
}

.sidebar-item__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}

.sidebar-item__title {
  font-size: 0.82rem;
  font-weight: 500;
  color: #e2e8f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-item__meta {
  font-size: 0.69rem;
  color: rgba(148, 163, 184, 0.8);
}

.sidebar-item__del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(148, 163, 184, 0.65);
  cursor: pointer;
}

.sidebar-item__del:hover {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
}

/* Header (offset below top-center QQ Music dock notch, mathematically centered middle group) */
.agent-header {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.75rem;
  padding: 2.85rem 1.25rem 0.78rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(7, 12, 24, 0.78);
  backdrop-filter: blur(16px);
}

.header-left {
  justify-self: start;
}

.header-right {
  justify-self: end;
}

.header-title {
  justify-self: center;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  min-width: 0;
}

.session-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.38rem 0.56rem 0.38rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--accent-border);
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.85), var(--accent-soft));
  color: #f1f5f9;
  font: inherit;
  font-size: 0.79rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.24);
  transition: transform 0.15s ease, box-shadow 0.18s ease, filter 0.16s ease;
}

.session-pill-btn:hover,
.session-pill-btn.is-open {
  transform: translateY(-1px);
  filter: brightness(1.1);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32), 0 0 0 1px var(--accent-soft);
}

.session-pill-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 0.36rem;
  border-radius: 999px;
  background: var(--accent);
  color: #050914;
  font-size: 0.7rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.agent-page.theme-dsh .session-pill-count,
.agent-page.theme-agy .session-pill-count {
  color: #ffffff;
}

.header-divider {
  width: 1px;
  height: 18px;
  margin: 0 0.15rem;
  background: rgba(148, 163, 184, 0.22);
}

.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 0.45rem;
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
  font-size: 0.96rem;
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
  gap: 0.28rem;
  padding: 0.18rem 0.54rem;
  border-radius: 999px;
  font-size: 0.71rem;
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.28);
  white-space: nowrap;
}

.nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.38rem 0.7rem;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.72);
  color: #e2efff;
  font: inherit;
  font-size: 0.79rem;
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

/* Switcher */
.agent-switcher {
  position: relative;
  z-index: 2;
  padding: 0.68rem 1.2rem 0.52rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
  background: rgba(7, 13, 25, 0.52);
  backdrop-filter: blur(12px);
}

.switcher-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
  max-width: 960px;
  margin: 0 auto;
}

.agent-card {
  display: flex;
  align-items: center;
  gap: 0.68rem;
  padding: 0.58rem 0.78rem;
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
  width: 36px;
  height: 36px;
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
  gap: 0.18rem;
}

.agent-card__top {
  display: flex;
  align-items: center;
  gap: 0.38rem;
}

.agent-card__name {
  font-size: 0.83rem;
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
  font-size: 0.65rem;
  padding: 0.06rem 0.38rem;
  border-radius: 999px;
  color: #e0f2fe;
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  white-space: nowrap;
}

.agent-card__sub {
  font-size: 0.71rem;
  color: rgba(186, 208, 238, 0.74);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.agent-card__quota {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-top: 0.14rem;
  font-size: 0.69rem;
  color: #6ee7b7;
}

.quota-text {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.quota-bar {
  flex: 1;
  max-width: 72px;
  height: 4px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
}

.quota-bar__fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #34d399, #38bdf8);
}

.safety-strip {
  max-width: 960px;
  margin: 0.44rem auto 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  flex-wrap: wrap;
  font-size: 0.71rem;
  color: rgba(148, 179, 214, 0.78);
}

.safety-strip__left,
.safety-strip__right {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.session-usage-pill {
  padding: 0.1rem 0.48rem;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.28);
  color: #bae6fd;
  font-variant-numeric: tabular-nums;
}

.quota-refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.26rem;
  padding: 0.12rem 0.48rem;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.65);
  color: #cbd5e1;
  font: inherit;
  font-size: 0.69rem;
  cursor: pointer;
}

.quota-refresh-btn:hover:not(:disabled) {
  border-color: var(--accent-border);
  color: #ffffff;
}

.is-spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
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

/* Chat Body */
.chat-body {
  position: relative;
  z-index: 1;
  flex: 1;
  overflow-y: auto;
  padding: 1.35rem 1.2rem;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.25) transparent;
}

.empty-state {
  max-width: 760px;
  margin: 1.4rem auto 0;
  text-align: center;
}

.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  border-radius: 17px;
  overflow: hidden;
  padding: 8px;
  margin-bottom: 0.85rem;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}

.empty-state h2 {
  margin: 0 0 0.4rem;
  font-size: 1.28rem;
  font-weight: 600;
}

.empty-state p {
  margin: 0 auto 1.35rem;
  max-width: 540px;
  font-size: 0.86rem;
  line-height: 1.6;
  color: rgba(186, 208, 238, 0.8);
}

.digest-bar {
  margin-bottom: 1.15rem;
  padding: 0.8rem 0.95rem;
  border-radius: 15px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(12, 20, 38, 0.64);
}

.digest-bar__label {
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
  margin-bottom: 0.6rem;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-2);
}

.digest-chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}

.digest-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  padding: 0.42rem 0.78rem;
  border-radius: 999px;
  border: 1px solid var(--accent-border);
  background: var(--accent-soft);
  color: #f1f5f9;
  font: inherit;
  font-size: 0.78rem;
  cursor: pointer;
  transition: transform 0.14s ease, filter 0.16s ease;
}

.digest-chip:hover:not(:disabled) {
  transform: translateY(-1px);
  filter: brightness(1.12);
}

.quick-prompts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.68rem;
}

.quick-chip {
  padding: 0.78rem 0.94rem;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(13, 22, 42, 0.62);
  color: #dbeafe;
  font: inherit;
  font-size: 0.81rem;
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

/* Messages */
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
  max-width: min(84%, 760px);
  padding: 0.95rem 1.15rem;
  border-radius: 18px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(12, 21, 39, 0.86);
  backdrop-filter: blur(14px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.06);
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
  gap: 0.46rem;
  margin-bottom: 0.44rem;
  font-size: 0.72rem;
  color: rgba(168, 194, 228, 0.75);
}

.msg-role {
  font-weight: 600;
  color: #e0f2fe;
}

.msg-model {
  padding: 0.05rem 0.42rem;
  border-radius: 999px;
  font-size: 0.67rem;
  color: #e9d5ff;
  background: rgba(139, 92, 246, 0.16);
  border: 1px solid rgba(167, 139, 250, 0.28);
}

.msg-dur,
.msg-tok {
  padding: 0.06rem 0.4rem;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  font-variant-numeric: tabular-nums;
}

.msg-tok {
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.12);
}

.msg-actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}

.copy-btn {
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

/* Rich Markdown + URL Styling */
.msg-content {
  font-size: 0.91rem;
  line-height: 1.72;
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

.msg-content :deep(.md-p) {
  margin: 0.38rem 0;
}

.msg-content :deep(.md-p:first-child) {
  margin-top: 0;
}

.msg-content :deep(.md-p:last-child) {
  margin-bottom: 0;
}

.msg-content :deep(.md-h3) {
  margin: 0.78rem 0 0.38rem;
  font-size: 1.02rem;
  color: #f0f9ff;
}

.msg-content :deep(.md-h4) {
  margin: 0.62rem 0 0.32rem;
  font-size: 0.94rem;
  color: #bae6fd;
}

.msg-content :deep(.md-ul),
.msg-content :deep(.md-ol) {
  margin: 0.42rem 0;
  padding-left: 1.35rem;
}

.msg-content :deep(li) {
  margin: 0.22rem 0;
}

.msg-content :deep(.md-hr) {
  margin: 0.75rem 0;
  border: 0;
  border-top: 1px solid rgba(148, 163, 184, 0.2);
}

.msg-content :deep(.md-quote) {
  margin: 0.55rem 0;
  padding: 0.45rem 0.8rem;
  border-left: 3px solid var(--accent);
  border-radius: 0 8px 8px 0;
  background: rgba(15, 23, 42, 0.55);
  color: rgba(203, 224, 248, 0.9);
}

.msg-content :deep(.md-link) {
  color: #7dd3fc;
  text-decoration: none;
  border-bottom: 1px dashed rgba(125, 211, 252, 0.45);
  transition: color 0.15s ease, border-color 0.15s ease;
}

.msg-content :deep(.md-link:hover) {
  color: #bae6fd;
  border-bottom-color: #bae6fd;
}

.msg-content :deep(.md-url-pill) {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  padding: 0.04rem 0.44rem;
  margin: 0 0.12rem;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #7dd3fc;
  font-size: 0.78em;
  line-height: 1.5;
  text-decoration: none;
  vertical-align: baseline;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.msg-content :deep(.md-url-pill:hover) {
  background: rgba(56, 189, 248, 0.25);
  border-color: rgba(125, 211, 252, 0.65);
  color: #ffffff;
}

.msg-content :deep(.md-ext) {
  margin-left: 2px;
  font-size: 0.78em;
  opacity: 0.78;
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.32rem 0.78rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(15, 23, 42, 0.72);
}

.msg-content :deep(.md-code-lang) {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgba(148, 163, 184, 0.88);
}

.msg-content :deep(.md-copy-code) {
  padding: 0.14rem 0.5rem;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.7);
  color: #cbd5e1;
  font: inherit;
  font-size: 0.7rem;
  cursor: pointer;
}

.msg-content :deep(.md-copy-code:hover),
.msg-content :deep(.md-copy-code.is-copied) {
  border-color: var(--accent-border);
  color: #ffffff;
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

.msg-content :deep(.md-table-wrap) {
  margin: 0.65rem 0;
  overflow-x: auto;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.2);
}

.msg-content :deep(.md-table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.83rem;
}

.msg-content :deep(.md-table th),
.msg-content :deep(.md-table td) {
  padding: 0.48rem 0.7rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  text-align: left;
}

.msg-content :deep(.md-table th) {
  background: rgba(15, 23, 42, 0.8);
  color: #e0f2fe;
  font-weight: 600;
}

.msg-content :deep(.md-table tr:last-child td) {
  border-bottom: 0;
}

/* Sources Tray */
.sources-tray {
  margin-top: 0.7rem;
  padding-top: 0.58rem;
  border-top: 1px solid rgba(148, 163, 184, 0.14);
}

.sources-tray__title {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  margin-bottom: 0.4rem;
  font-size: 0.71rem;
  color: rgba(148, 179, 214, 0.82);
}

.sources-tray__list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.38rem;
}

.source-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
  max-width: 210px;
  padding: 0.2rem 0.56rem;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.22);
  color: #bae6fd;
  font-size: 0.72rem;
  text-decoration: none;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.source-chip:hover {
  border-color: var(--accent-border);
  background: var(--accent-soft);
  color: #ffffff;
}

.source-chip__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-chip__ext {
  opacity: 0.7;
  flex-shrink: 0;
}

.msg-thinking {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.84rem;
  color: rgba(186, 208, 238, 0.85);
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

/* Composer */
.chat-composer {
  position: relative;
  z-index: 2;
  padding: 0.72rem 1.2rem 1rem;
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
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.72rem 0.85rem 0.62rem;
  border-radius: 18px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(12, 20, 38, 0.92);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.composer-box:focus-within {
  border-color: var(--accent-border);
  box-shadow: 0 14px 38px rgba(0, 0, 0, 0.4), 0 0 0 1px var(--accent-soft);
}

.composer-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  padding-top: 0.45rem;
  border-top: 1px solid rgba(148, 163, 184, 0.12);
  flex-wrap: wrap;
}

.composer-toolbar__left,
.composer-toolbar__right {
  display: flex;
  align-items: center;
  gap: 0.42rem;
  flex-wrap: wrap;
}

.composer-shortcut {
  font-size: 0.7rem;
  color: rgba(148, 163, 184, 0.66);
  margin-right: 0.25rem;
}

.attach-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  height: 32px;
  padding: 0 0.62rem;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.72);
  color: #cbd5e1;
  font: inherit;
  font-size: 0.75rem;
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

.model-select {
  height: 32px;
  max-width: 220px;
  padding: 0 0.56rem;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.86);
  color: #e2efff;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
  outline: none;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.model-select:hover:not(:disabled),
.model-select:focus {
  border-color: var(--accent-border);
  background: rgba(20, 32, 56, 0.95);
}

.model-select:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.custom-model-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
  height: 32px;
  padding: 0 0.54rem;
  border-radius: 9px;
  border: 1px dashed rgba(148, 163, 184, 0.34);
  background: rgba(15, 23, 42, 0.6);
  color: #cbd5e1;
  font: inherit;
  font-size: 0.74rem;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.16s ease, color 0.16s ease, background 0.16s ease;
}

.custom-model-btn:hover:not(:disabled) {
  border-color: var(--accent-border);
  color: #ffffff;
  background: var(--accent-soft);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(3, 6, 14, 0.72);
  backdrop-filter: blur(8px);
}

.custom-modal {
  width: min(460px, 100%);
  max-height: 85vh;
  overflow-y: auto;
  padding: 1.15rem;
  border-radius: 18px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(9, 15, 30, 0.96);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.custom-modal__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.custom-modal__head h3 {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 600;
  color: #f1f5f9;
}

.custom-form {
  display: flex;
  flex-direction: column;
  gap: 0.68rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  font-size: 0.76rem;
  color: rgba(186, 208, 238, 0.85);
}

.field em {
  color: #f87171;
  font-style: normal;
}

.field input {
  padding: 0.5rem 0.68rem;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font: inherit;
  font-size: 0.82rem;
  outline: none;
}

.field input:focus {
  border-color: var(--accent-border);
}

.custom-form-err {
  font-size: 0.76rem;
  color: #fca5a5;
}

.custom-save-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  padding: 0.55rem 0.9rem;
  border-radius: 10px;
  border: 0;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #050914;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.custom-list {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
  padding-top: 0.65rem;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
}

.custom-list__title {
  font-size: 0.74rem;
  color: rgba(148, 163, 184, 0.85);
}

.custom-list__item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.48rem 0.65rem;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.14);
}

.custom-list__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
}

.custom-list__info strong {
  font-size: 0.8rem;
  color: #e2e8f0;
}

.custom-list__info span {
  font-size: 0.7rem;
  color: rgba(148, 163, 184, 0.8);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mode-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  height: 32px;
  padding: 0 0.58rem;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(15, 23, 42, 0.72);
  color: #cbd5e1;
  font: inherit;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
}

.mode-toggle:hover:not(:disabled) {
  border-color: var(--accent-border);
  color: #ffffff;
}

.mode-toggle.is-deep {
  border-color: rgba(168, 85, 247, 0.55);
  background: rgba(168, 85, 247, 0.18);
  color: #e9d5ff;
}

.mode-toggle:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.composer-input {
  width: 100%;
  min-height: 44px;
  max-height: 160px;
  padding: 0.1rem 0.15rem;
  border: 0;
  outline: none;
  resize: none;
  background: transparent;
  color: #f1f5f9;
  font: inherit;
  font-size: 0.92rem;
  line-height: 1.55;
}

.composer-input::placeholder {
  color: rgba(148, 163, 184, 0.68);
}

.send-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  height: 32px;
  padding: 0 0.9rem;
  border-radius: 9px;
  border: 0;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #050914;
  font: inherit;
  font-size: 0.8rem;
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
    padding: 2.65rem 0.8rem 0.65rem;
  }

  .history-panel {
    position: absolute;
    top: 0.6rem;
    right: 0.6rem;
    bottom: 0.6rem;
    z-index: 12;
    margin: 0;
    width: min(280px, calc(100% - 1.2rem));
  }

  .safety-badge,
  .hide-xs {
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
