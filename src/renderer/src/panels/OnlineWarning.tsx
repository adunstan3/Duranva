import { useEditor } from '../editor/useEditor'
import type { Marking } from '../scene/settings'
import { Dialog } from './Dialog'

export const OnlineNote = ({ marking, hasTitle = false }: { marking: Marking; /** Whether the title says it already. */ hasTitle?: boolean }) => (
  <p className="online-note">
    {!hasTitle && 'This computer is connected to the internet. '}If this work is classified, it belongs on a classified network. Are you sure you want to mark it {marking.text}?
  </p>
)

/** Shown before a change that brings in a classification above CUI, or one of the user's own, while online. */
export function OnlineWarning() {
  const { editor, state } = useEditor()
  if (!state.heldChange) return null
  const { marking } = state.heldChange
  const close = () => editor.openDialog(null)
  return (
    <Dialog
      title="You're connected to the internet"
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => editor.commitHeld()}>
            Mark as {marking.text}
          </button>
        </>
      }
    >
      <OnlineNote marking={marking} hasTitle />
    </Dialog>
  )
}
