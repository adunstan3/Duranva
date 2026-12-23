import { useMemo, useState } from 'react'
import { useSession } from '../document/useSession'
import { countMatches } from '../editor/find'
import { useEditor } from '../editor/useEditor'
import { elementsInOrder } from '../scene/model'

/** Finds and replaces words throughout the file. The drawing stays usable while it's open. */
export function FindPanel() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const { scene, selection } = state
  const matches = useMemo(
    () =>
      elementsInOrder(scene).flatMap((element) => {
        const count = countMatches(element, query, { matchCase })
        return count > 0 ? [{ id: element.id, count }] : []
      }),
    [scene, query, matchCase]
  )
  const total = matches.reduce((sum, { count }) => sum + count, 0)
  const current = selection.length === 1 ? matches.findIndex(({ id }) => id === selection[0]) : -1

  const go = (step: 1 | -1) => {
    if (matches.length === 0) return
    const next = current < 0 ? (step > 0 ? 0 : matches.length - 1) : (current + step + matches.length) % matches.length
    editor.reveal(matches[next]!.id)
  }
  const replace = (ids: readonly string[]) => {
    const { replaced, locked } = editor.replaceText(ids, query, replacement, { matchCase })
    const left = locked > 0 ? ` ${locked} in locked objects left as they were.` : ''
    session.tell(`Replaced ${replaced}.${left}`)
  }
  const close = () => {
    editor.openDialog(null)
    document.querySelector<SVGSVGElement>('.canvas')?.focus({ preventScroll: true })
  }

  return (
    <section
      className="find-panel floating"
      role="dialog"
      aria-label="Find and replace"
      onKeyDown={(event) => event.key === 'Escape' && close()}
    >
      <input
        type="text"
        aria-label="Find"
        placeholder="Find"
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && go(event.shiftKey ? -1 : 1)}
      />
      <span role="status">{query && (total === 0 ? 'No matches' : `${total} ${total === 1 ? 'match' : 'matches'}`)}</span>
      <button type="button" className="close" aria-label="Close" onClick={close}>
        ×
      </button>
      <input
        type="text"
        aria-label="Replace with"
        placeholder="Replace with"
        value={replacement}
        onChange={(event) => setReplacement(event.target.value)}
      />
      <label className="check">
        <input type="checkbox" checked={matchCase} onChange={(event) => setMatchCase(event.target.checked)} />
        Match capitals
      </label>
      <div className="buttons">
        <button type="button" disabled={total === 0} onClick={() => go(-1)}>
          Previous
        </button>
        <button type="button" disabled={total === 0} onClick={() => go(1)}>
          Next
        </button>
        <button type="button" disabled={current < 0} onClick={() => replace([matches[current]!.id])}>
          Replace
        </button>
        <button type="button" disabled={total === 0} onClick={() => replace(matches.map(({ id }) => id))}>
          Replace all
        </button>
      </div>
    </section>
  )
}
