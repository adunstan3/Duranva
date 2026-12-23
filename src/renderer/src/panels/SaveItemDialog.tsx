import { useState } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { itemFrom, saveOwnItem } from '../library/ownItems'
import { Dialog } from './Dialog'

/** Keeps the selection in the library, or the whole drawing as a template. */
export function SaveItemDialog({ asTemplate }: { asTemplate: boolean }) {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const { scene, selection } = state
  const [name, setName] = useState(!asTemplate && selection.length === 1 ? (scene.elements[selection[0]!]?.name ?? '') : '')
  const close = () => editor.openDialog(null)

  const save = () => {
    close()
    const item = asTemplate
      ? { ...scene, settings: { ...scene.settings, versions: [], template: name.trim() } }
      : itemFrom(scene, selection, name.trim())
    saveOwnItem(item).then(
      () => session.tell(`“${name.trim()}” is ${asTemplate ? 'with your templates on the home screen' : 'in your library'}.`),
      session.report
    )
  }

  return (
    <Dialog
      title={asTemplate ? 'Save as a template' : 'Save to your library'}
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
        {asTemplate && <p>New drawings can start as a copy of this one. Packs from your library include templates too.</p>}
        <label className="stacked">
          Name
          <input type="text" autoFocus maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
      </form>
    </Dialog>
  )
}
