import { useState } from 'react'
import { isOnline } from '../editor/connection'
import { useEditor } from '../editor/useEditor'
import { isSensitive } from '../scene/marking'
import { Dialog } from './Dialog'

/** Shown before pasting something from a higher classification than that of the drawing. */
export function PasteDialog() {
  const { editor, state } = useEditor()
  const { heldPaste, scene } = state
  const [isWarned] = useState(() => !!heldPaste && isSensitive(heldPaste.marking) && isOnline())
  if (!heldPaste) return null
  const { mustRaise } = heldPaste
  const copied = heldPaste.marking.text
  const own = scene.settings.marking?.text
  const close = () => editor.openDialog(null)
  return (
    <Dialog
      title={`Paste something marked ${copied}?`}
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          {!mustRaise && (
            <button type="button" onClick={() => editor.confirmPaste(false, isWarned)}>
              {own ? `Paste and keep ${own}` : 'Paste without marking'}
            </button>
          )}
          <button type="button" className="primary" onClick={() => editor.confirmPaste(true, isWarned)}>
            Paste and mark as {copied}
          </button>
        </>
      }
    >
      <p>
        What you copied is marked {copied}. This drawing {own ? `is only ${own}` : 'has no classification'}.
      </p>
      {mustRaise ? (
        <p>It includes a section with a higher classification of its own, so the whole drawing has to become {copied} too.</p>
      ) : (
        <p>Only keep the drawing as it is if you&apos;re sure that nothing you copied is {copied}.</p>
      )}
      {isWarned && <p className="online-note">This computer is connected to the internet. If this work is classified, it belongs on a classified network.</p>}
    </Dialog>
  )
}
