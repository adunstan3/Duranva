/** How well a name fits what was typed: lower is better. Null if it doesn't fit. */
export function rank(query: string, name: string, extra = ''): number | null {
  const wanted = query.trim().toLowerCase()
  if (!wanted) return null
  const title = name.toLowerCase()
  if (title.startsWith(wanted)) return 0
  const words = wanted.split(/\s+/)
  const starts = title.split(/[^\p{L}\p{N}]+/u)
  if (words.every((word) => starts.some((start) => start.startsWith(word)))) return 1
  if (words.every((word) => title.includes(word))) return 2
  const all = `${title} ${extra.toLowerCase()}`
  return words.every((word) => all.includes(word)) ? 3 : null
}
