import { useEffect, useState } from 'react'
import type { FolderInfo } from '../../../shared/sharing'
import { useServer } from '../document/server'
import { locationName } from '../document/session'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { Dialog } from './Dialog'
import { Members } from './Members'
import { SignIn } from './SignIn'

/** Shares the open drawing. One that's only on this computer is uploaded first. */
export function ShareDialog() {
  const { editor } = useEditor()
  const { session, state } = useSession()
  const server = useServer()
  const { location } = state
  const close = () => editor.openDialog(null)

  if (server.status !== 'signed-in') {
    return (
      <Dialog title="Share" onClose={close}>
        <SignIn />
      </Dialog>
    )
  }
  if (location && 'shared' in location) {
    const { id, name, role, folder } = location.shared
    return (
      <Dialog title={`Share “${name}”`} onClose={close}>
        {folder && <p>Everyone in its folder can use this drawing too.</p>}
        <Members key={id} kind="drawing" id={id} isOwner={role === 'owner'} onLeave={() => void session.goHome()} />
      </Dialog>
    )
  }
  return <UploadDialog onClose={close} startName={locationName(location) ?? ''} accepted={server.accepted} />
}

function UploadDialog({ onClose, startName, accepted }: { onClose: () => void; startName: string; accepted: readonly string[] }) {
  const { editor } = useEditor()
  const { session } = useSession()
  const [name, setName] = useState(startName)
  const [folder, setFolder] = useState('')
  const [folders, setFolders] = useState<readonly FolderInfo[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void window.duranva.server.listFolders().then((answer) => answer.ok && setFolders(answer.value.filter(({ role }) => role !== 'viewer')))
  }, [])

  const upload = async () => {
    setBusy(true)
    const refusal = await session.upload(name.trim(), folder || null, accepted)
    setBusy(false)
    setProblem(refusal)
    // Straight on to choosing people.
    if (!refusal) editor.openDialog('share')
  }

  return (
    <Dialog
      title="Share this drawing"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="upload" className="primary" disabled={!name.trim() || busy}>
            Upload and share
          </button>
        </>
      }
    >
      <form
        id="upload"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim() && !busy) void upload()
        }}
      >
        <p>{window.duranva.isWebsite ? 'This puts the drawing on the server.' : 'This puts a copy on the server and opens it. The one on this computer stays as it is.'}</p>
        <label className="stacked">
          Name
          <input type="text" autoFocus maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {folders.length > 0 && (
          <label className="stacked">
            Folder
            <select value={folder} onChange={(event) => setFolder(event.target.value)}>
              <option value="">None</option>
              {folders.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {problem && <p role="alert">{problem}</p>}
      </form>
    </Dialog>
  )
}
