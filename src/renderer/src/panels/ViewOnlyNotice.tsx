import { useEffect, useState } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'

/** Long enough to read it and decide. */
const shownFor = 10_000

/** Appears when someone tries to change a drawing that they can only look at. */
export function ViewOnlyNotice() {
  const { editor, state } = useEditor()
  const { session, state: { location } } = useSession()
  /** The drawings that were asked about, so that the button doesn't come back. */
  const [asked, setAsked] = useState<readonly string[]>([])
  const drawing = location && 'shared' in location ? location.shared.id : null
  const hasAsked = drawing !== null && asked.includes(drawing)
  const { isEditBlocked } = state
  useEffect(() => {
    if (!isEditBlocked) return
    const timer = setTimeout(() => editor.closeBlockedMessage(), shownFor)
    return () => clearTimeout(timer)
  }, [editor, isEditBlocked, hasAsked])
  if (!isEditBlocked || !drawing) return null

  const ask = async () => {
    const answer = await window.duranva.server.askToEdit(drawing)
    if (answer.ok) setAsked([...asked, drawing])
    else session.report(new Error(answer.message))
  }
  return (
    <div className="notice view-only" role="status" aria-label="View only">
      <span>{hasAsked ? 'The owners can see that you would like to edit. You can start as soon as one of them allows it.' : 'This drawing is view only for you.'}</span>
      {!hasAsked && (
        <button type="button" onClick={() => void ask()}>
          Ask to edit
        </button>
      )}
      <button type="button" aria-label="Close" onClick={() => editor.closeBlockedMessage()}>
        ×
      </button>
    </div>
  )
}
