<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  Eraser,
  Grid3X3,
  Images,
  Lightbulb,
  Pencil,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Undo2,
} from 'lucide-vue-next'
import {
  SUDOKU_DIFFICULTY_CLUES,
  generateSudoku,
  type SudokuDifficulty,
} from '@/utils/sudoku'

const emit = defineEmits<{
  back: []
  gallery: []
}>()

interface DifficultyOption {
  id: SudokuDifficulty
  label: string
  note: string
  clues: number
}

const DIFFICULTIES: readonly DifficultyOption[] = [
  { id: 'easy', label: '简单', note: '轻松热身', clues: SUDOKU_DIFFICULTY_CLUES.easy },
  { id: 'medium', label: '中等', note: '标准挑战', clues: SUDOKU_DIFFICULTY_CLUES.medium },
  { id: 'hard', label: '困难', note: '烧脑推理', clues: SUDOKU_DIFFICULTY_CLUES.hard },
  { id: 'expert', label: '专家', note: '极限挑战', clues: SUDOKU_DIFFICULTY_CLUES.expert },
]

interface UndoSnapshot {
  board: number[]
  notes: number[]
  mistakes: number
  hintsUsed: number
}

const BEST_TIMES_KEY = 'webpage:sudoku-best:v1'

const board = ref<number[]>(Array<number>(81).fill(0))
const puzzle = ref<number[]>(Array<number>(81).fill(0))
const solution = ref<number[]>(Array<number>(81).fill(0))
const notes = ref<number[]>(Array<number>(81).fill(0))
const selected = ref<number | null>(null)
const noteMode = ref(false)
const difficulty = ref<SudokuDifficulty>('easy')
const mistakes = ref(0)
const hintsUsed = ref(0)
const elapsed = ref(0)
const status = ref<'generating' | 'playing' | 'won'>('generating')
const undoStack = ref<UndoSnapshot[]>([])
const bestTimes = ref<Record<SudokuDifficulty, number | null>>({
  easy: null,
  medium: null,
  hard: null,
  expert: null,
})
const isNewBest = ref(false)

let timerId: number | undefined
let timerStartedAt = 0
let generationToken = 0
let generationTimer: number | undefined

const difficultyLabel = computed(
  () => DIFFICULTIES.find((option) => option.id === difficulty.value)?.label ?? '简单',
)

const timeText = computed(() => formatTime(elapsed.value))
const bestTimeText = computed(() => {
  const best = bestTimes.value[difficulty.value]
  return best === null ? '—' : formatTime(best)
})

const filledCount = computed(() => board.value.reduce((total, value) => total + (value ? 1 : 0), 0))

const remainingDigits = computed(() => {
  const counts = new Array<number>(10).fill(0)
  for (const value of board.value) {
    if (value >= 1 && value <= 9) counts[value] = (counts[value] ?? 0) + 1
  }
  return counts.map((count, digit) => (digit === 0 ? 0 : Math.max(0, 9 - count)))
})

const canUndo = computed(() => undoStack.value.length > 0 && status.value === 'playing')

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function loadBestTimes() {
  try {
    const raw = window.localStorage.getItem(BEST_TIMES_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const next = { ...bestTimes.value }
    for (const option of DIFFICULTIES) {
      const value = parsed[option.id]
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        next[option.id] = value
      }
    }
    bestTimes.value = next
  } catch {
    // 本地存储不可用时忽略，不影响游戏。
  }
}

function saveBestTimes() {
  try {
    window.localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(bestTimes.value))
  } catch {
    // ignore storage errors
  }
}

function stopTimer() {
  if (timerId !== undefined) {
    window.clearInterval(timerId)
    timerId = undefined
  }
}

function startTimer() {
  stopTimer()
  timerStartedAt = Date.now()
  elapsed.value = 0
  timerId = window.setInterval(() => {
    elapsed.value = Math.floor((Date.now() - timerStartedAt) / 1000)
  }, 500)
}

function pushUndo() {
  undoStack.value.push({
    board: [...board.value],
    notes: [...notes.value],
    mistakes: mistakes.value,
    hintsUsed: hintsUsed.value,
  })
  if (undoStack.value.length > 100) undoStack.value.shift()
}

function isPeerIndex(first: number, second: number): boolean {
  const firstRow = Math.floor(first / 9)
  const firstCol = first % 9
  const secondRow = Math.floor(second / 9)
  const secondCol = second % 9
  return (
    firstRow === secondRow ||
    firstCol === secondCol ||
    (Math.floor(firstRow / 3) === Math.floor(secondRow / 3) &&
      Math.floor(firstCol / 3) === Math.floor(secondCol / 3))
  )
}

function clearPeerNotes(index: number, digit: number) {
  const bit = 1 << digit
  for (let peer = 0; peer < 81; peer += 1) {
    if (peer === index) continue
    if (isPeerIndex(index, peer)) {
      notes.value[peer] = (notes.value[peer] ?? 0) & ~bit
    }
  }
}

function isSameNumber(index: number): boolean {
  const active = selected.value
  if (active === null) return false
  const value = board.value[index]
  return value !== 0 && value === board.value[active]
}

function isPeerCell(index: number): boolean {
  const active = selected.value
  return active !== null && active !== index && isPeerIndex(active, index)
}

function cellClass(index: number) {
  const row = Math.floor(index / 9)
  const col = index % 9
  return {
    'is-given': puzzle.value[index] !== 0,
    'is-selected': selected.value === index,
    'is-peer': isPeerCell(index),
    'is-same': isSameNumber(index),
    'is-error': board.value[index] !== 0 && board.value[index] !== solution.value[index],
    'is-box-right': col % 3 === 2 && col !== 8,
    'is-box-bottom': row % 3 === 2 && row !== 8,
  }
}

function cellLabel(index: number): string {
  const row = Math.floor(index / 9) + 1
  const col = (index % 9) + 1
  const value = board.value[index]
  return value ? `第${row}行第${col}列，数字${value}` : `第${row}行第${col}列，空`
}

function hasNote(index: number, digit: number): boolean {
  return ((notes.value[index] ?? 0) & (1 << digit)) !== 0
}

function selectCell(index: number) {
  if (status.value !== 'playing') return
  selected.value = index
}

function checkWin() {
  if (status.value !== 'playing') return
  if (!board.value.every((value, index) => value === solution.value[index])) return

  status.value = 'won'
  stopTimer()
  selected.value = null

  const previousBest = bestTimes.value[difficulty.value]
  const isBest = previousBest === null || elapsed.value < previousBest
  isNewBest.value = isBest
  if (isBest) {
    bestTimes.value = { ...bestTimes.value, [difficulty.value]: elapsed.value }
    saveBestTimes()
  }
}

function setValue(digit: number) {
  if (status.value !== 'playing' || selected.value === null) return
  const index = selected.value
  if (puzzle.value[index] !== 0) return

  if (noteMode.value) {
    if (board.value[index] !== 0) return
    pushUndo()
    notes.value[index] = (notes.value[index] ?? 0) ^ (1 << digit)
    return
  }

  if (board.value[index] === digit) {
    pushUndo()
    board.value[index] = 0
    return
  }

  pushUndo()
  board.value[index] = digit
  notes.value[index] = 0

  if (digit !== solution.value[index]) {
    mistakes.value += 1
  } else {
    clearPeerNotes(index, digit)
  }
  checkWin()
}

function eraseSelected() {
  if (status.value !== 'playing' || selected.value === null) return
  const index = selected.value
  if (puzzle.value[index] !== 0) return
  if (board.value[index] === 0 && notes.value[index] === 0) return

  pushUndo()
  board.value[index] = 0
  notes.value[index] = 0
}

function undo() {
  if (!canUndo.value) return
  const snapshot = undoStack.value.pop()
  if (!snapshot) return
  board.value = snapshot.board
  notes.value = snapshot.notes
  mistakes.value = snapshot.mistakes
  hintsUsed.value = snapshot.hintsUsed
}

function useHint() {
  if (status.value !== 'playing') return

  const isUnsolved = (index: number) =>
    puzzle.value[index] === 0 && board.value[index] !== solution.value[index]
  let index = selected.value
  if (index === null || !isUnsolved(index)) {
    const found = board.value.findIndex((_, candidate) => isUnsolved(candidate))
    if (found < 0) return
    index = found
    selected.value = index
  }

  pushUndo()
  board.value[index] = solution.value[index] ?? 0
  notes.value[index] = 0
  hintsUsed.value += 1
  clearPeerNotes(index, board.value[index] ?? 0)
  checkWin()
}

function newGame(nextDifficulty: SudokuDifficulty = difficulty.value) {
  difficulty.value = nextDifficulty
  status.value = 'generating'
  selected.value = null
  noteMode.value = false
  mistakes.value = 0
  hintsUsed.value = 0
  elapsed.value = 0
  isNewBest.value = false
  undoStack.value = []
  board.value = Array<number>(81).fill(0)
  puzzle.value = Array<number>(81).fill(0)
  solution.value = Array<number>(81).fill(0)
  notes.value = Array<number>(81).fill(0)
  stopTimer()

  const token = ++generationToken
  if (generationTimer !== undefined) window.clearTimeout(generationTimer)
  generationTimer = window.setTimeout(() => {
    if (token !== generationToken) return
    const generated = generateSudoku(nextDifficulty)
    puzzle.value = generated.puzzle
    solution.value = generated.solution
    board.value = [...generated.puzzle]
    notes.value = Array<number>(81).fill(0)
    const firstEmpty = generated.puzzle.findIndex((value) => value === 0)
    selected.value = firstEmpty >= 0 ? firstEmpty : null
    status.value = 'playing'
    startTimer()
    generationTimer = undefined
  }, 40)
}

function handleKeydown(event: KeyboardEvent) {
  if (status.value !== 'playing' || event.metaKey || event.ctrlKey || event.altKey) return

  const target = event.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  ) {
    return
  }

  if (event.key >= '1' && event.key <= '9') {
    event.preventDefault()
    setValue(Number(event.key))
    return
  }

  if (event.key === 'Backspace' || event.key === 'Delete') {
    event.preventDefault()
    eraseSelected()
    return
  }

  if (event.key.toLowerCase() === 'n') {
    event.preventDefault()
    noteMode.value = !noteMode.value
    return
  }

  const moves: Record<string, readonly [number, number]> = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
  }
  const delta = moves[event.key]
  if (!delta) return

  event.preventDefault()
  const current = selected.value ?? 40
  const row = Math.floor(current / 9) + delta[0]
  const col = (current % 9) + delta[1]
  if (row >= 0 && row < 9 && col >= 0 && col < 9) {
    selected.value = row * 9 + col
  }
}

onMounted(() => {
  loadBestTimes()
  newGame('easy')
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  stopTimer()
  generationToken += 1
  if (generationTimer !== undefined) window.clearTimeout(generationTimer)
})
</script>

<template>
  <div class="sudoku-page">
    <div class="sudoku-bg" aria-hidden="true">
      <div class="sudoku-bg__orb sudoku-bg__orb--gold" />
      <div class="sudoku-bg__orb sudoku-bg__orb--cyan" />
      <div class="sudoku-bg__grid" />
    </div>

    <div class="sudoku-shell">
      <header class="sudoku-topbar">
        <div class="sudoku-topbar__left">
          <button type="button" class="sd-pill" @click="emit('back')">
            <ArrowLeft :size="15" aria-hidden="true" />
            <span>返回导航</span>
          </button>
          <button type="button" class="sd-pill sd-pill--ghost" @click="emit('gallery')">
            <Images :size="15" aria-hidden="true" />
            <span>返回主页</span>
          </button>
        </div>
        <span class="sudoku-badge">
          <Grid3X3 :size="14" aria-hidden="true" />
          9 × 9 · CLASSIC SUDOKU
        </span>
      </header>

      <section class="sudoku-hero">
        <div class="sudoku-hero__copy">
          <p class="sudoku-eyebrow">
            <Sparkles :size="14" aria-hidden="true" />
            <span>NUMBER PUZZLE · LOGIC &amp; FOCUS</span>
          </p>
          <h1>数独 · 九宫格推理</h1>
          <p class="sudoku-desc">
            在 9 × 9 棋盘中填入 1–9，让每一行、每一列与每个 3 × 3 宫格内的数字都不重复。每题都只有唯一解。
          </p>
        </div>

        <div class="sudoku-stats" aria-label="本局状态">
          <div class="sd-stat">
            <span class="sd-stat__label"><Timer :size="13" aria-hidden="true" /> 用时</span>
            <strong>{{ timeText }}</strong>
            <small>最佳 {{ bestTimeText }}</small>
          </div>
          <div class="sd-stat">
            <span class="sd-stat__label">错误</span>
            <strong :class="{ 'is-danger': mistakes > 0 }">{{ mistakes }}</strong>
            <small>{{ difficultyLabel }}难度</small>
          </div>
          <div class="sd-stat">
            <span class="sd-stat__label">完成度</span>
            <strong>{{ filledCount }} / 81</strong>
            <small>提示 {{ hintsUsed }} 次</small>
          </div>
        </div>
      </section>

      <div class="sudoku-layout">
        <section class="sudoku-board-card" aria-label="数独棋盘">
          <div class="sudoku-board-wrap">
            <div
              class="sudoku-board"
              role="grid"
              aria-label="数独棋盘"
              :aria-busy="status === 'generating'"
            >
              <button
                v-for="(value, index) in board"
                :key="index"
                type="button"
                class="sudoku-cell"
                :class="cellClass(index)"
                role="gridcell"
                :aria-label="cellLabel(index)"
                :aria-selected="selected === index"
                @click="selectCell(index)"
              >
                <template v-if="value">{{ value }}</template>
                <span v-else-if="notes[index]" class="sudoku-notes" aria-hidden="true">
                  <span
                    v-for="digit in 9"
                    :key="digit"
                    :class="{ 'is-on': hasNote(index, digit) }"
                  >
                    {{ digit }}
                  </span>
                </span>
              </button>
            </div>

            <div v-if="status === 'generating'" class="sudoku-loading" role="status">
              <span class="sudoku-spinner" aria-hidden="true" />
              <span>正在生成唯一解题目…</span>
            </div>

            <div
              v-if="status === 'won'"
              class="sudoku-win"
              role="dialog"
              aria-modal="true"
              aria-labelledby="sudoku-win-title"
            >
              <div class="sudoku-win__card">
                <Trophy :size="34" aria-hidden="true" />
                <h2 id="sudoku-win-title">数独完成！</h2>
                <p>{{ difficultyLabel }}难度 · 用时 {{ timeText }} · 错误 {{ mistakes }} 次</p>
                <p v-if="isNewBest" class="sudoku-win__best">新的最佳成绩！</p>
                <button type="button" class="sd-primary" @click="newGame()">
                  <RotateCcw :size="16" aria-hidden="true" />
                  再来一局
                </button>
              </div>
            </div>
          </div>

          <div class="sudoku-board-foot">
            <span>行 / 列 / 宫格自动高亮</span>
            <span>键盘：1–9 填数 · N 笔记 · 方向键移动</span>
          </div>
        </section>

        <aside class="sudoku-panel" aria-label="游戏控制">
          <section class="sudoku-panel__section">
            <div class="sudoku-panel__heading">
              <h2>难度</h2>
              <button type="button" class="sd-link" @click="newGame()">
                <RotateCcw :size="13" aria-hidden="true" />
                新游戏
              </button>
            </div>
            <div class="difficulty-grid">
              <button
                v-for="option in DIFFICULTIES"
                :key="option.id"
                type="button"
                class="difficulty-btn"
                :class="{ 'is-active': difficulty === option.id }"
                @click="newGame(option.id)"
              >
                <strong>{{ option.label }}</strong>
                <small>{{ option.note }}</small>
              </button>
            </div>
          </section>

          <section class="sudoku-panel__section">
            <div class="sudoku-panel__heading">
              <h2>输入</h2>
              <span class="sudoku-panel__hint">剩余可填</span>
            </div>
            <div class="numpad">
              <button
                v-for="digit in 9"
                :key="digit"
                type="button"
                class="numpad__digit"
                :disabled="status !== 'playing'"
                :aria-label="`填入数字 ${digit}`"
                @click="setValue(digit)"
              >
                <span>{{ digit }}</span>
                <small>{{ remainingDigits[digit] }}</small>
              </button>
            </div>
            <div class="action-grid">
              <button
                type="button"
                class="action-btn"
                :class="{ 'is-active': noteMode }"
                :aria-pressed="noteMode"
                :disabled="status !== 'playing'"
                @click="noteMode = !noteMode"
              >
                <Pencil :size="15" aria-hidden="true" />
                笔记
              </button>
              <button
                type="button"
                class="action-btn"
                :disabled="status !== 'playing'"
                @click="eraseSelected"
              >
                <Eraser :size="15" aria-hidden="true" />
                擦除
              </button>
              <button type="button" class="action-btn" :disabled="!canUndo" @click="undo">
                <Undo2 :size="15" aria-hidden="true" />
                撤销
              </button>
              <button
                type="button"
                class="action-btn"
                :disabled="status !== 'playing'"
                @click="useHint"
              >
                <Lightbulb :size="15" aria-hidden="true" />
                提示
              </button>
            </div>
          </section>

          <section class="sudoku-panel__section sudoku-panel__tips">
            <h2>玩法</h2>
            <ul>
              <li>点击空格后选择数字，或直接按键盘 1–9。</li>
              <li>开启「笔记」可在空格里标记候选数。</li>
              <li>填错会立刻标红并累计错误次数；可用撤销修正。</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sudoku-page {
  --sd-accent: #f4b860;
  --sd-accent-2: #5ad8d4;
  --sd-danger: #fb7185;
  --sd-text: #f3f6fb;
  --sd-muted: rgba(226, 235, 246, 0.65);
  --sd-soft: rgba(226, 235, 246, 0.42);
  --sd-line: rgba(148, 163, 184, 0.18);
  --sd-panel: rgba(9, 15, 27, 0.76);
  --sd-border: rgba(148, 163, 184, 0.2);

  position: relative;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow-x: hidden;
  overflow-y: auto;
  background: #050912;
  color: var(--sd-text);
}

.sudoku-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

.sudoku-bg__orb {
  position: absolute;
  width: 40rem;
  height: 40rem;
  border-radius: 50%;
  filter: blur(100px);
  opacity: 0.2;
}

.sudoku-bg__orb--gold {
  top: -18rem;
  right: -12rem;
  background: radial-gradient(circle, #f4b860, transparent 70%);
}

.sudoku-bg__orb--cyan {
  bottom: -20rem;
  left: -14rem;
  background: radial-gradient(circle, #22d3ee, transparent 70%);
}

.sudoku-bg__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(148, 163, 184, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 163, 184, 0.045) 1px, transparent 1px);
  background-size: 40px 40px;
  mask-image: linear-gradient(180deg, black, transparent 90%);
}

.sudoku-shell {
  position: relative;
  z-index: 1;
  max-width: 72rem;
  margin: 0 auto;
  padding: clamp(1.2rem, 3vw, 2.2rem) clamp(1rem, 3vw, 2rem) 4rem;
}

.sudoku-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 1.4rem;
}

.sudoku-topbar__left {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.sd-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.5rem 0.92rem;
  border: 1px solid var(--sd-border);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.74);
  color: #e2e8f0;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  backdrop-filter: blur(12px);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
}

.sd-pill:hover {
  border-color: rgba(244, 184, 96, 0.55);
  background: rgba(24, 38, 68, 0.88);
  color: #fff;
  transform: translateY(-1px);
}

.sd-pill--ghost {
  background: rgba(15, 23, 42, 0.42);
}

.sudoku-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  padding: 0.42rem 0.8rem;
  border: 1px solid rgba(244, 184, 96, 0.22);
  border-radius: 999px;
  background: rgba(244, 184, 96, 0.08);
  color: rgba(253, 230, 138, 0.9);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
}

.sudoku-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

.sudoku-hero__copy {
  min-width: min(100%, 34rem);
  flex: 1 1 34rem;
}

.sudoku-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0 0 0.6rem;
  color: var(--sd-accent);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.16em;
}

.sudoku-hero h1 {
  margin: 0 0 0.55rem;
  font-size: clamp(2rem, 4vw, 3rem);
  line-height: 1.12;
  letter-spacing: -0.02em;
}

.sudoku-desc {
  max-width: 44rem;
  margin: 0;
  color: var(--sd-muted);
  font-size: 0.94rem;
  line-height: 1.75;
}

.sudoku-stats {
  display: flex;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.sd-stat {
  min-width: 7.4rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--sd-border);
  border-radius: 1rem;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(12px);
}

.sd-stat__label {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--sd-soft);
  font-size: 0.68rem;
}

.sd-stat strong {
  display: block;
  margin-top: 0.15rem;
  color: #fff;
  font-size: 1.25rem;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.sd-stat strong.is-danger {
  color: var(--sd-danger);
}

.sd-stat small {
  display: block;
  margin-top: 0.25rem;
  color: var(--sd-soft);
  font-size: 0.64rem;
}

.sudoku-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(270px, 320px);
  gap: 1.2rem;
  align-items: start;
}

.sudoku-board-card {
  padding: clamp(0.7rem, 1.6vw, 1.1rem);
  border: 1px solid var(--sd-border);
  border-radius: 1.5rem;
  background: var(--sd-panel);
  box-shadow: 0 30px 80px -40px rgba(0, 0, 0, 0.9);
  backdrop-filter: blur(18px);
}

.sudoku-board-wrap {
  position: relative;
}

.sudoku-board {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  width: 100%;
  max-width: 38rem;
  margin: 0 auto;
  aspect-ratio: 1;
  overflow: hidden;
  border: 2px solid rgba(244, 184, 96, 0.42);
  border-radius: 1rem;
  background: #0a1220;
  box-shadow:
    inset 0 0 50px rgba(3, 8, 18, 0.75),
    0 22px 60px -35px rgba(0, 0, 0, 0.9);
}

.sudoku-cell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: 0;
  border: 0;
  border-right: 1px solid var(--sd-line);
  border-bottom: 1px solid var(--sd-line);
  background: rgba(255, 255, 255, 0.018);
  color: #dfeaff;
  font: inherit;
  font-size: clamp(1.05rem, 2.9vw, 1.72rem);
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;
}

.sudoku-cell:nth-child(9n) {
  border-right: 0;
}

.sudoku-cell:nth-last-child(-n + 9) {
  border-bottom: 0;
}

.sudoku-cell.is-box-right {
  border-right: 2px solid rgba(244, 184, 96, 0.35);
}

.sudoku-cell.is-box-bottom {
  border-bottom: 2px solid rgba(244, 184, 96, 0.35);
}

.sudoku-cell.is-given {
  background: rgba(255, 255, 255, 0.04);
  color: #f8fbff;
  font-weight: 700;
}

.sudoku-cell.is-peer {
  background: rgba(90, 216, 212, 0.07);
}

.sudoku-cell.is-same {
  background: rgba(90, 216, 212, 0.15);
  color: #fff;
}

.sudoku-cell.is-error {
  color: var(--sd-danger);
  background: rgba(251, 113, 133, 0.1);
}

.sudoku-cell.is-selected {
  z-index: 1;
  background: rgba(244, 184, 96, 0.22);
  color: #fff;
  box-shadow: inset 0 0 0 2px rgba(244, 184, 96, 0.9);
}

.sudoku-cell:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--sd-accent-2);
}

.sudoku-notes {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  width: 100%;
  height: 100%;
  padding: 3px;
  font-size: clamp(0.42rem, 1.25vw, 0.66rem);
  font-weight: 500;
  line-height: 1;
  pointer-events: none;
}

.sudoku-notes span {
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  color: var(--sd-accent-2);
}

.sudoku-notes span.is-on {
  opacity: 1;
}

.sudoku-loading {
  position: absolute;
  inset: 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.7rem;
  border-radius: 0.9rem;
  background: rgba(5, 9, 18, 0.78);
  color: var(--sd-muted);
  font-size: 0.82rem;
  backdrop-filter: blur(8px);
}

.sudoku-spinner {
  width: 1.4rem;
  height: 1.4rem;
  border: 2px solid rgba(244, 184, 96, 0.25);
  border-top-color: var(--sd-accent);
  border-radius: 50%;
  animation: sudoku-spin 0.8s linear infinite;
}

@keyframes sudoku-spin {
  to {
    transform: rotate(360deg);
  }
}

.sudoku-win {
  position: absolute;
  inset: 2px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  border-radius: 0.9rem;
  background: rgba(5, 9, 18, 0.78);
  backdrop-filter: blur(10px);
}

.sudoku-win__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  max-width: 22rem;
  padding: 1.4rem 1.6rem;
  border: 1px solid rgba(244, 184, 96, 0.38);
  border-radius: 1.25rem;
  background: rgba(11, 18, 32, 0.96);
  text-align: center;
  color: var(--sd-accent);
  box-shadow: 0 24px 60px -30px #000;
}

.sudoku-win__card h2 {
  margin: 0;
  color: #fff;
  font-size: 1.4rem;
}

.sudoku-win__card p {
  margin: 0;
  color: var(--sd-muted);
  font-size: 0.82rem;
  line-height: 1.6;
}

.sudoku-win__best {
  color: #fde68a !important;
  font-weight: 600;
}

.sudoku-board-foot {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.75rem 0.35rem 0.1rem;
  color: var(--sd-soft);
  font-size: 0.68rem;
}

.sudoku-panel {
  display: flex;
  flex-direction: column;
  gap: 0;
  border: 1px solid var(--sd-border);
  border-radius: 1.5rem;
  background: var(--sd-panel);
  backdrop-filter: blur(18px);
  box-shadow: 0 30px 80px -50px rgba(0, 0, 0, 0.9);
}

.sudoku-panel__section {
  padding: 1rem 1rem 1.05rem;
}

.sudoku-panel__section + .sudoku-panel__section {
  border-top: 1px solid var(--sd-line);
}

.sudoku-panel__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  margin-bottom: 0.7rem;
}

.sudoku-panel h2 {
  margin: 0;
  color: #fff;
  font-size: 0.9rem;
  font-weight: 600;
}

.sudoku-panel__hint {
  color: var(--sd-soft);
  font-size: 0.65rem;
}

.sd-link {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.28rem 0.55rem;
  border: 1px solid var(--sd-border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--sd-muted);
  font: inherit;
  font-size: 0.68rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.sd-link:hover {
  border-color: rgba(244, 184, 96, 0.55);
  color: #fff;
}

.difficulty-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.difficulty-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding: 0.62rem 0.72rem;
  border: 1px solid var(--sd-border);
  border-radius: 0.8rem;
  background: rgba(255, 255, 255, 0.025);
  color: var(--sd-muted);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: all 0.2s ease;
}

.difficulty-btn strong {
  color: #fff;
  font-size: 0.84rem;
}

.difficulty-btn small {
  color: var(--sd-soft);
  font-size: 0.64rem;
}

.difficulty-btn:hover {
  border-color: rgba(244, 184, 96, 0.5);
}

.difficulty-btn.is-active {
  border-color: rgba(244, 184, 96, 0.7);
  background: rgba(244, 184, 96, 0.12);
  box-shadow: inset 0 0 0 1px rgba(244, 184, 96, 0.18);
}

.difficulty-btn.is-active strong {
  color: #fde68a;
}

.numpad {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.48rem;
}

.numpad__digit {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  border: 1px solid var(--sd-border);
  border-radius: 0.8rem;
  background: rgba(255, 255, 255, 0.035);
  color: #f3f6fb;
  font: inherit;
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.numpad__digit:hover:not(:disabled) {
  border-color: rgba(90, 216, 212, 0.6);
  background: rgba(90, 216, 212, 0.1);
}

.numpad__digit:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.numpad__digit small {
  position: absolute;
  top: 0.28rem;
  right: 0.4rem;
  color: var(--sd-soft);
  font-size: 0.58rem;
  font-weight: 400;
}

.action-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.48rem;
  margin-top: 0.55rem;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 2.4rem;
  padding: 0.45rem 0.5rem;
  border: 1px solid var(--sd-border);
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.03);
  color: var(--sd-muted);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.action-btn:hover:not(:disabled) {
  border-color: rgba(244, 184, 96, 0.5);
  color: #fff;
}

.action-btn.is-active {
  border-color: rgba(90, 216, 212, 0.6);
  background: rgba(90, 216, 212, 0.12);
  color: #ccfbf1;
}

.action-btn:disabled {
  cursor: not-allowed;
  opacity: 0.38;
}

.sudoku-panel__tips ul {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0.55rem 0 0;
  padding-left: 1.05rem;
  color: var(--sd-soft);
  font-size: 0.7rem;
  line-height: 1.65;
}

.sd-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.7rem 1.1rem;
  border: 1px solid rgba(244, 184, 96, 0.65);
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(244, 184, 96, 0.28), rgba(90, 216, 212, 0.16));
  color: #fff0c2;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.sd-primary:hover {
  border-color: rgba(244, 184, 96, 0.95);
  background: linear-gradient(135deg, rgba(244, 184, 96, 0.4), rgba(90, 216, 212, 0.22));
  transform: translateY(-1px);
}

@media (max-width: 900px) {
  .sudoku-layout {
    grid-template-columns: 1fr;
  }

  .sudoku-board {
    max-width: 34rem;
  }

  .sudoku-panel {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .sudoku-panel__section + .sudoku-panel__section {
    border-top: 0;
    border-left: 1px solid var(--sd-line);
  }

  .sudoku-panel__tips {
    grid-column: 1 / -1;
    border-top: 1px solid var(--sd-line) !important;
    border-left: 0 !important;
  }
}

@media (max-width: 640px) {
  .sudoku-stats {
    width: 100%;
  }

  .sd-stat {
    flex: 1 1 5.5rem;
    min-width: 0;
  }

  .sudoku-panel {
    display: flex;
  }

  .sudoku-panel__section + .sudoku-panel__section {
    border-top: 1px solid var(--sd-line);
    border-left: 0;
  }

  .sudoku-board-foot {
    font-size: 0.6rem;
  }

  .sudoku-cell {
    font-size: clamp(0.95rem, 5vw, 1.35rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sudoku-spinner {
    animation: none;
  }

  .sudoku-cell,
  .sd-pill,
  .difficulty-btn,
  .numpad__digit,
  .action-btn,
  .sd-primary {
    transition-duration: 0.01ms;
  }
}
</style>
