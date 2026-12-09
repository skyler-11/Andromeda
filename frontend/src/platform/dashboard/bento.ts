export type BentoSpan = 1 | 2 | 4
export type BentoCell = { span: BentoSpan; featured: boolean }

/**
 * Column spans (of four) for `count` cards, so every row of the bento grid is full: cards are
 * split into balanced rows of at most three. A row of three has one featured double-width card
 * (on alternate sides, row by row), a row of two has two halves and a lone card fills its row.
 */
export function bentoSpans(count: number): BentoCell[] {
  if (count <= 0) return []
  const rows = Math.ceil(count / 3)
  const cells: BentoCell[] = []
  const plain: BentoCell = { span: 1, featured: false }
  const wide: BentoCell = { span: 2, featured: true }
  let left = count
  for (let row = 0; row < rows; row += 1) {
    const size = Math.ceil(left / (rows - row))
    left -= size
    if (size === 1) cells.push({ span: 4, featured: true })
    else if (size === 2) cells.push({ span: 2, featured: false }, { span: 2, featured: false })
    else cells.push(...(row % 2 === 0 ? [wide, plain, plain] : [plain, plain, wide]))
  }
  return cells
}
