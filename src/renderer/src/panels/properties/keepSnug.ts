const topOf = (element: Element) => element.getBoundingClientRect().top + element.getBoundingClientRect().height / 2
/** Things in one row are centred on the same line. */
const areInOneRow = (a: Element, b: Element) => Math.abs(topOf(a) - topOf(b)) < 4

const itemsIn = (bar: HTMLElement) => [...bar.children].flatMap((child) => (child.matches('.text-settings') ? [...child.children] : [child])) as HTMLElement[]

function fit(bar: HTMLElement): void {
  bar.style.width = ''
  const items = itemsIn(bar)
  for (const item of items) if (item.matches('.divider')) item.style.display = ''
  if (items.length === 0 || items.every((item) => areInOneRow(item, items[0]!))) return
  // A line between two groups means nothing at the end of a row, or at its start.
  const loose = items.filter((item, i) => item.matches('.divider') && [items[i - 1], items[i + 1]].some((other) => !other || !areInOneRow(item, other)))
  for (const divider of loose) divider.style.display = 'none'
  const boxes = items.filter((item) => !loose.includes(item)).map((item) => item.getBoundingClientRect())
  const widest = Math.max(...boxes.map(({ right }) => right)) - Math.min(...boxes.map(({ left }) => left))
  const { paddingLeft, paddingRight } = getComputedStyle(bar)
  // Rounded up, because the slightest bit too little would move something to another row.
  bar.style.width = `${Math.ceil(widest + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 1}px`
}

/**
 * Keeps a bar as wide as its longest row. By itself, one that needs a second row becomes as wide as
 * there's room for. Used as a `ref`.
 */
export function keepSnug(bar: HTMLElement | null): (() => void) | undefined {
  if (!bar) return
  fit(bar)
  const room = new ResizeObserver(() => fit(bar))
  room.observe(bar.parentElement!)
  const contents = new MutationObserver(() => fit(bar))
  contents.observe(bar, { childList: true, characterData: true, subtree: true })
  return () => {
    room.disconnect()
    contents.disconnect()
  }
}
