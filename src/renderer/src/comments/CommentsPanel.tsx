import { useSyncExternalStore } from 'react'
import type { Thread } from '../../../shared/sharing'
import { placeOf, type Comments } from '../document/comments'
import { useEditor } from '../editor/useEditor'

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** Every conversation about the drawing. */
export function CommentsPanel({ comments }: { comments: Comments }) {
  const { editor } = useEditor()
  const { threads, open, isPlacing } = useSyncExternalStore(comments.subscribe, comments.getState)
  const show = (thread: Thread) => {
    const place = placeOf(editor.getState().scene, thread.anchor)
    if (place) editor.centreOn(place)
    comments.open(thread.id)
  }
  const list = (shown: readonly Thread[]) => (
    <ul>
      {shown.toReversed().map((thread) => {
        const [first, ...replies] = thread.comments
        return (
          <li key={thread.id}>
            <button type="button" aria-pressed={thread.id === open} onClick={() => show(thread)}>
              <b>{first!.person.name}</b>
              <span>{formatDate(first!.time)}</span>
              <p>{first!.text}</p>
              {replies.length > 0 && <span>{replies.length === 1 ? '1 reply' : `${replies.length} replies`}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
  const current = threads.filter(({ isResolved }) => !isResolved)
  const resolved = threads.filter(({ isResolved }) => isResolved)
  return (
    <aside className="comments-panel" aria-label="Comments">
      <button type="button" className="primary" aria-pressed={isPlacing} onClick={() => (isPlacing ? comments.close() : comments.choosePlace())}>
        Add a comment
      </button>
      {current.length === 0 && <p className="hint">No open comments. Everyone who can open this drawing sees comments, but they aren’t in copies or exports.</p>}
      {list(current)}
      {resolved.length > 0 && (
        <details>
          <summary>Resolved ({resolved.length})</summary>
          {list(resolved)}
        </details>
      )}
    </aside>
  )
}
