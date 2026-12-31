export type SudokuDifficulty = 'easy' | 'medium' | 'hard' | 'expert'

export interface SudokuPuzzle {
  puzzle: number[]
  solution: number[]
}

export const SUDOKU_DIFFICULTY_CLUES: Record<SudokuDifficulty, number> = {
  easy: 44,
  medium: 36,
  hard: 30,
  expert: 25,
}

const ALL_DIGITS_MASK = 0x3fe

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const current = result[i]!
    result[i] = result[j]!
    result[j] = current
  }
  return result
}

function bitCount(mask: number): number {
  let count = 0
  let value = mask
  while (value) {
    value &= value - 1
    count += 1
  }
  return count
}

/** Build a valid completed grid quickly using a shuffled base pattern. */
function generateSolution(): number[] {
  const rowOrder = shuffle([0, 1, 2]).flatMap((band) =>
    shuffle([0, 1, 2]).map((row) => band * 3 + row),
  )
  const colOrder = shuffle([0, 1, 2]).flatMap((stack) =>
    shuffle([0, 1, 2]).map((col) => stack * 3 + col),
  )
  const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])

  const solution = new Array<number>(81)
  for (let row = 0; row < 9; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      const sourceRow = rowOrder[row]!
      const sourceCol = colOrder[col]!
      const base = (sourceRow * 3 + Math.floor(sourceRow / 3) + sourceCol) % 9
      solution[row * 9 + col] = digits[base]!
    }
  }
  return solution
}

/**
 * Count solutions for a board, stopping as soon as `limit` is reached.
 * Uses bit masks and always branches on the empty cell with the fewest candidates.
 */
function countSolutions(board: number[], limit = 2): number {
  const rows = new Array<number>(9).fill(0)
  const cols = new Array<number>(9).fill(0)
  const boxes = new Array<number>(9).fill(0)

  for (let index = 0; index < 81; index += 1) {
    const value = board[index]!
    if (value === 0) continue
    const row = Math.floor(index / 9)
    const col = index % 9
    const box = Math.floor(row / 3) * 3 + Math.floor(col / 3)
    const bit = 1 << value
    if ((rows[row]! & bit) || (cols[col]! & bit) || (boxes[box]! & bit)) {
      return 0
    }
    rows[row] = rows[row]! | bit
    cols[col] = cols[col]! | bit
    boxes[box] = boxes[box]! | bit
  }

  let count = 0

  function search(): void {
    if (count >= limit) return

    let bestIndex = -1
    let bestMask = 0
    let bestCount = 10

    for (let index = 0; index < 81; index += 1) {
      if (board[index] !== 0) continue
      const row = Math.floor(index / 9)
      const col = index % 9
      const box = Math.floor(row / 3) * 3 + Math.floor(col / 3)
      const mask = ALL_DIGITS_MASK & ~(rows[row]! | cols[col]! | boxes[box]!)
      const candidates = bitCount(mask)
      if (candidates === 0) return
      if (candidates < bestCount) {
        bestCount = candidates
        bestIndex = index
        bestMask = mask
        if (candidates === 1) break
      }
    }

    if (bestIndex === -1) {
      count += 1
      return
    }

    const row = Math.floor(bestIndex / 9)
    const col = bestIndex % 9
    const box = Math.floor(row / 3) * 3 + Math.floor(col / 3)
    let mask = bestMask
    while (mask) {
      const bit = mask & -mask
      mask ^= bit
      board[bestIndex] = Math.log2(bit)
      rows[row] = rows[row]! | bit
      cols[col] = cols[col]! | bit
      boxes[box] = boxes[box]! | bit

      search()

      board[bestIndex] = 0
      rows[row] = rows[row]! ^ bit
      cols[col] = cols[col]! ^ bit
      boxes[box] = boxes[box]! ^ bit
      if (count >= limit) return
    }
  }

  search()
  return count
}

export function generateSudoku(difficulty: SudokuDifficulty): SudokuPuzzle {
  const solution = generateSolution()
  const puzzle = [...solution]
  const targetClues = SUDOKU_DIFFICULTY_CLUES[difficulty]
  let clues = 81

  for (const position of shuffle(Array.from({ length: 81 }, (_, index) => index))) {
    if (clues <= targetClues) break
    const value = puzzle[position]!
    puzzle[position] = 0
    if (countSolutions(puzzle, 2) === 1) {
      clues -= 1
    } else {
      puzzle[position] = value
    }
  }

  return { puzzle, solution }
}
