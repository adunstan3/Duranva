import { useMemo, useState } from 'react'
import { useSession } from '../document/useSession'
import type { FoundMatch } from '../editor/editor'
import { countMatches, rangesIn } from '../editor/find'
import { useEditor } from '../editor/useEditor'
import { elementsInOrder, type Scene } from '../scene/model'
import { CloseIcon } from './CloseIcon'

const allMatches = (scene: Scene, query: string, matchCase: boolean): FoundMatch[] =>
  elementsInOrder(scene).flatMap((element) =>
    Array.from({ length: countMatches(element, query, { matchCase }) }, (_, index) => ({ id: element.id, index }))
  )

/** Finds and replaces words throughout the file. The drawing stays usable while it's open. */
export function FindPanel() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const [replacement, setReplacement] = useState('')
  const { scene, find } = state
  const { query, matchCase, current: chosen } = find ?? { query: '', matchCase: false, current: null }
  const matches = useMemo(() => allMatches(scene, query, matchCase), [scene, query, matchCase])
  const total = matches.length
  const current = chosen ? matches.findIndex(({ id, index }) => id === chosen.id && index === chosen.index) : -1

  const go = (step: 1 | -1) => {
    if (total === 0) return
    editor.goToMatch(matches[current < 0 ? (step > 0 ? 0 : total - 1) : (current + step + total) % total]!)
  }
  const tell = ({ replaced, locked }: { replaced: number; locked: number }) => {
    const left = locked > 0 ? ` ${locked} in locked objects left as they were.` : ''
    session.tell(`Replaced ${replaced}.${left}`)
  }
  const replaceAll = () => tell(editor.replaceText([...new Set(matches.map(({ id }) => id))], query, replacement, { matchCase }))
  /** Only the one that's marked. Then it's on to the next. */
  const replaceOne = () => {
    const { id, index } = matches[current]!
    const result = editor.replaceText([id], query, replacement, { matchCase }, index)
    tell(result)
    const left = allMatches(editor.getState().scene, query, matchCase)
    // The new words can match as well, and shouldn't be replaced again.
    const added = result.replaced > 0 ? rangesIn(replacement, query, { matchCase }).length : 1
    if (left.length > 0) editor.goToMatch(left[(current + added) % left.length]!)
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
        onChange={(event) => editor.lookFor(event.target.value, matchCase)}
        onKeyDown={(event) => event.key === 'Enter' && go(event.shiftKey ? -1 : 1)}
      />
      <span role="status">{query && (total === 0 ? 'No matches' : current >= 0 ? `${current + 1} of ${total}` : `${total} ${total === 1 ? 'match' : 'matches'}`)}</span>
      <button type="button" className="close" aria-label="Close" onClick={close}>
        <CloseIcon />
      </button>
      <input
        type="text"
        aria-label="Replace with"
        placeholder="Replace with"
        value={replacement}
        onChange={(event) => setReplacement(event.target.value)}
      />
      <label className="check">
        <input type="checkbox" checked={matchCase} onChange={(event) => editor.lookFor(query, event.target.checked)} />
        Match capitals
      </label>
      <div className="buttons">
        <button type="button" disabled={total === 0} onClick={() => go(-1)}>
          Previous
        </button>
        <button type="button" disabled={total === 0} onClick={() => go(1)}>
          Next
        </button>
        <button type="button" disabled={current < 0} onClick={() => replaceOne()}>
          Replace
        </button>
        <button type="button" disabled={total === 0} onClick={() => replaceAll()}>
          Replace all
        </button>
      </div>
    </section>
  )
}
