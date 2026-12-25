import { useEffect, useState } from 'react'
import { availableTips } from './tips'

const key = 'duranva.nextTip'
function readNext(): number {
  const saved = Number(localStorage.getItem(key))
  return Number.isSafeInteger(saved) && saved >= 0 ? saved : 0
}

/** Something people may not know about. Another one every time the home screen opens, until all have been shown. */
export function Tip() {
  const [tips] = useState(availableTips)
  const [index, setIndex] = useState(readNext)
  useEffect(() => localStorage.setItem(key, String((index + 1) % tips.length)), [index, tips])
  return (
    <aside className="tip" aria-label="Tip">
      <b>Tip</b>
      <span>{tips[index % tips.length]}</span>
      <button type="button" onClick={() => setIndex((index + 1) % tips.length)}>
        Next tip
      </button>
    </aside>
  )
}
