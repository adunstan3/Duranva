import { useState } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { sceneOf } from '../scene/versions'
import { Dialog } from './Dialog'
import { Thumbnail } from './Thumbnail'

const formatDate = (time: number) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function VersionsDialog() {
  const { editor, state } = useEditor()
  const { session, state: document } = useSession()
  const isShared = document.live !== null
  const { versions } = state.scene.settings
  const [name, setName] = useState('')
  const close = () => editor.openDialog(null)

  return (
    <Dialog title="Version history" onClose={close} wide>
      <p>Keep a named copy of the drawing as it is now, and go back to it whenever you like. {isShared ? 'Everyone who can open this drawing sees its versions, and going back to one changes it for all of them.' : 'Versions are saved inside the file, so anyone you send it to can see them.'}</p>
      <form
        className="scale-row"
        onSubmit={(event) => {
          event.preventDefault()
          editor.saveVersion(name.trim() || formatDate(Date.now()))
          setName('')
        }}
      >
        <input type="text" aria-label="Version name" placeholder="Name, such as Sent for review" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="primary">
          Save version
        </button>
      </form>
      {versions.length === 0 && <p className="hint">No versions yet.</p>}
      <ul className="versions">
        {versions.toReversed().map((version) => (
          <li key={version.id}>
            <Thumbnail scene={sceneOf(version)} />
            <div>
              <b>{version.name}</b>
              <span>{formatDate(version.time)}</span>
            </div>
            <button
              type="button"
              aria-label={`Restore ${version.name}`}
              onClick={() => {
                close()
                if (editor.restoreVersion(version.id)) session.tell(`Went back to “${version.name}”. How it was before is in the version history too.`)
              }}
            >
              Restore
            </button>
            <button type="button" aria-label={`Delete ${version.name}`} onClick={() => editor.removeVersion(version.id)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
