import { getServer } from '../document/server'
import { useEditor } from '../editor/useEditor'
import { Dialog } from './Dialog'

/** Shown when a change would bring a classification into a shared drawing that the server doesn't take. */
export function RefusedDialog() {
  const { editor, state } = useEditor()
  const server = getServer()
  return (
    <Dialog title="That can't be in a shared drawing" onClose={() => editor.openDialog(null)}>
      <p>
        The server only accepts {server.status === 'signed-in' ? server.accepted.join(' and ') : 'some classifications'}, so {state.refused?.text ?? 'that classification'} wasn&apos;t added. Nothing has changed.
      </p>
    </Dialog>
  )
}
