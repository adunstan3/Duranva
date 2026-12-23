import { useState } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { itemFrom, saveOwnItem } from '../library/ownItems'
import { Dialog } from './Dialog'

export function SaveItemDialog() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const { scene, selection } = state
  const [name, setName] = useState(selection.length === 1 ? (scene.elements[selection[0]!]?.name ?? '') : '')
  const close = () => editor.openDialog(null)

  const save = () => {
    close()
    saveOwnItem(itemFrom(scene, selection, name.trim())).then(
      () => session.tell(`“${name.trim()}” is in your library.`),
      session.report
    )
  }

  return (
    <Dialog
      title="Save to your library"
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" form="save-item" className="primary" disabled={!name.trim()}>
            Save
          </button>
        </>
      }
    >
      <form
        id="save-item"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim()) save()
        }}
      >
        <label className="stacked">
          Name
          <input type="text" autoFocus maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
      </form>
    </Dialog>
  )
}
