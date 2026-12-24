import type { ElementId } from '../scene/model'

/**
 * Where an element is in the order, as text that sorts. There's always room for another between two,
 * so moving one element never disturbs the others.
 */
export type Position = string

const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
/** One that ends in the lowest digit would leave no room before it. */
export const isPosition = (value: unknown): value is Position => typeof value === 'string' && value.length <= 500 && /^[0-9A-Za-z]*[1-9A-Za-z]$/.test(value)

function middle(low: string, high: string | null): string {
  if (high !== null) {
    let same = 0
    while ((low[same] ?? digits[0]) === high[same]) same++
    if (same > 0) return high.slice(0, same) + middle(low.slice(same), high.slice(same))
  }
  const first = low ? digits.indexOf(low[0]!) : 0
  const last = high === null ? digits.length : digits.indexOf(high[0]!)
  if (last - first > 1) return digits[Math.floor((first + last) / 2)]!
  if (high !== null && high.length > 1) return high[0]!
  return digits[first]! + middle(low.slice(1), null)
}

/** Counts up, so that adding many things on top of each other doesn't make long positions. */
function next(low: string): string {
  const start = low.slice(0, 4).padEnd(4, digits[0])
  for (let i = 3; i >= 0; i--) {
    const digit = digits[digits.indexOf(start[i]!) + 1]
    // What follows starts again from the lowest, but never ends in it.
    if (digit) return start.slice(0, i) + digit + (i < 3 ? digits[1]!.padStart(3 - i, digits[0]) : '')
  }
  return low + middle('', null)
}

/** `low` has to sort before `high`. Null is the end. */
export const between = (low: Position | null, high: Position | null): Position => (high === null ? next(low ?? '') : middle(low ?? '', high))

/** The places, in an order that sorts already, of as many elements as possible. */
function longestRun(positions: readonly (Position | undefined)[]): Set<number> {
  const ends: number[] = []
  const previous: number[] = []
  positions.forEach((position, i) => {
    if (position === undefined) return
    let [from, to] = [0, ends.length]
    while (from < to) {
      const half = (from + to) >> 1
      if (positions[ends[half]!]! < position) from = half + 1
      else to = half
    }
    previous[i] = from > 0 ? ends[from - 1]! : -1
    ends[from] = i
  })
  const run = new Set<number>()
  for (let i = ends.at(-1) ?? -1; i >= 0; i = previous[i]!) run.add(i)
  return run
}

/** The fewest new positions that put elements in this order. */
export function positionsFor(order: readonly ElementId[], positions: Readonly<Record<ElementId, Position>>): Record<ElementId, Position> {
  const current = order.map((id) => (Object.hasOwn(positions, id) ? positions[id] : undefined))
  const kept = longestRun(current)
  const changed: Record<ElementId, Position> = {}
  let low: Position | null = null
  let nextKept = -1
  order.forEach((id, i) => {
    if (kept.has(i)) {
      low = current[i]!
      return
    }
    if (nextKept < i) {
      nextKept = i + 1
      while (nextKept < order.length && !kept.has(nextKept)) nextKept++
    }
    low = between(low, nextKept < order.length ? current[nextKept]! : null)
    changed[id] = low
  })
  return changed
}

export const orderOfPositions = (positions: readonly Position[]): Position[] => positions.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0))
