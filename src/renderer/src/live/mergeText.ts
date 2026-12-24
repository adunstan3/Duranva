/** Replaces the words from `start` up to `end`. */
interface Edit {
  readonly start: number
  readonly end: number
  readonly words: readonly string[]
}

/** Comparing takes longer the more words there are. Beyond this, everything that changed counts as one edit. */
const mostCompared = 1_000_000

const wordsIn = (text: string) => text.match(/\s|[^\s]+/g) ?? []

function editsBetween(before: readonly string[], after: readonly string[]): Edit[] {
  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) start++
  let same = 0
  while (same < before.length - start && same < after.length - start && before.at(-1 - same) === after.at(-1 - same)) same++
  const [old, fresh] = [before.slice(start, before.length - same), after.slice(start, after.length - same)]
  if (old.length === 0 && fresh.length === 0) return []
  if (old.length * fresh.length > mostCompared) return [{ start, end: start + old.length, words: fresh }]
  // How many words the rest of both have in common, from every place in them.
  const width = fresh.length + 1
  const common = new Uint32Array((old.length + 1) * width)
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = fresh.length - 1; j >= 0; j--) {
      common[i * width + j] = old[i] === fresh[j] ? common[(i + 1) * width + j + 1]! + 1 : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!)
    }
  }
  const edits: Edit[] = []
  let [i, j] = [0, 0]
  while (i < old.length || j < fresh.length) {
    if (i < old.length && j < fresh.length && old[i] === fresh[j]) {
      i++
      j++
      continue
    }
    const from = [i, j] as const
    while ((i < old.length || j < fresh.length) && !(i < old.length && j < fresh.length && old[i] === fresh[j])) {
      if (j >= fresh.length || (i < old.length && common[(i + 1) * width + j]! >= common[i * width + j + 1]!)) i++
      else j++
    }
    edits.push({ start: start + from[0], end: start + i, words: fresh.slice(from[1], j) })
  }
  return edits
}

const isSameEdit = (a: Edit, b: Edit) => a.start === b.start && a.end === b.end && a.words.join('') === b.words.join('')
const clash = (a: Edit, b: Edit) => a.start < b.end && b.start < a.end

/** Combines what two people did to the same text. Where both changed the same words, mine win. */
export function mergeText(before: string, mine: string, theirs: string): string {
  if (theirs === before || theirs === mine) return mine
  if (mine === before) return theirs
  const words = wordsIn(before)
  const own = editsBetween(words, wordsIn(mine))
  const others = editsBetween(words, wordsIn(theirs)).filter((edit) => !own.some((each) => isSameEdit(each, edit) || clash(each, edit)))
  let at = 0
  let result = ''
  for (const { start, end, words: added } of [...others, ...own].sort((a, b) => a.start - b.start || a.end - b.end)) {
    result += words.slice(at, start).join('') + added.join('')
    at = end
  }
  return result + words.slice(at).join('')
}
