import { useCallback, useEffect, useRef, useState } from 'react'
import type { VersionInfo } from '../../../shared/sharing'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import type { LiveDrawing } from '../live/drawing'
import type { Scene } from '../scene/model'
import { Thumbnail } from './Thumbnail'

const patience = 10_000

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const titleOf = ({ name }: VersionInfo) => name ?? 'Saved automatically'

/** Loads what a version looks like once it's scrolled into view. A click enlarges it. */
function Picture({ version, load, isLarge, onClick }: { version: VersionInfo; load: () => Promise<Scene>; isLarge: boolean; onClick: () => void }) {
  const root = useRef<HTMLButtonElement>(null)
  const [scene, setScene] = useState<Scene | null>(null)
  useEffect(() => {
    let isGone = false
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return
      observer.disconnect()
      // Restoring it says what's wrong, if something is.
      load().then((loaded) => !isGone && setScene(loaded), () => {})
    })
    observer.observe(root.current!)
    return () => {
      isGone = true
      observer.disconnect()
    }
  }, [load])
  return (
    <button ref={root} type="button" className="version-picture" aria-expanded={isLarge} aria-label={`Look at ${titleOf(version)}, ${formatDate(version.time)}`} title={isLarge ? 'Make smaller' : 'Look closer'} onClick={onClick}>
      {scene && <Thumbnail scene={scene} />}
    </button>
  )
}

function Row({ version, live, isLarge, onEnlarge, act }: { version: VersionInfo; live: LiveDrawing; isLarge: boolean; onEnlarge: () => void; act: (task: () => Promise<void>) => void }) {
  const { editor } = useEditor()
  const { session } = useSession()
  const [newName, setNewName] = useState<string | null>(null)
  const { id: drawing, role } = live.info
  const { id } = version
  const title = titleOf(version)

  const load = useCallback(async () => {
    const answer = await window.duranva.server.readVersion(drawing, id)
    if (!answer.ok) throw new Error(answer.message)
    return live.sceneOf(answer.value)
  }, [drawing, id, live])

  const restore = async () => {
    const scene = await load()
    if (!(await live.settle(patience))) throw new Error("Your latest changes haven't reached the server yet, so nothing was restored.")
    const kept = await window.duranva.server.saveVersion(drawing, `Before going back to ${version.name ?? formatDate(version.time)}`, true)
    if (!kept.ok) throw new Error(kept.message)
    editor.openDialog(null)
    if (editor.goBackTo(scene)) session.tell('Went back for everyone. How it was before is in the version history too.')
  }
  const rename = async () => {
    const answer = await window.duranva.server.nameVersion(drawing, id, newName!.trim())
    if (!answer.ok) throw new Error(answer.message)
    setNewName(null)
  }
  const remove = async () => {
    const answer = await window.duranva.server.removeVersion(drawing, id)
    if (!answer.ok) throw new Error(answer.message)
  }

  return (
    <li className={isLarge ? 'large' : undefined}>
      <Picture version={version} load={load} isLarge={isLarge} onClick={onEnlarge} />
      {newName === null ? (
        <div>
          <b>{title}</b>
          <span>
            {formatDate(version.time)} · {version.person}
          </span>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (newName.trim()) act(rename)
          }}
        >
          <input type="text" aria-label="New name" autoFocus maxLength={100} value={newName} onChange={(event) => setNewName(event.target.value)} />
          <button type="submit" disabled={!newName.trim()}>
            Keep
          </button>
        </form>
      )}
      {role !== 'viewer' && (
        <button type="button" aria-label={`Restore ${title}`} onClick={() => act(restore)}>
          Restore
        </button>
      )}
      <button type="button" title="Leaves the shared drawing as it is" aria-label={`Open ${title} as a new drawing`} onClick={() => act(async () => session.createNew(await load(), version.name ?? live.info.name))}>
        Open as new
      </button>
      {role !== 'viewer' && newName === null && (
        <button type="button" title={version.isAutomatic ? 'A version with a name is kept until someone deletes it' : 'Change the name'} aria-label={`Name ${title}`} onClick={() => setNewName(version.name ?? '')}>
          Name
        </button>
      )}
      {role === 'owner' && (
        <button type="button" aria-label={`Delete ${title}`} onClick={() => act(remove)}>
          Delete
        </button>
      )}
    </li>
  )
}

/** The versions of a drawing on the server, which everyone who can open it sees. */
export function SharedVersions({ live }: { live: LiveDrawing }) {
  const [versions, setVersions] = useState<readonly VersionInfo[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [large, setLarge] = useState<string | null>(null)
  const [name, setName] = useState('')
  const { id, role } = live.info

  const refresh = useCallback(async () => {
    const answer = await window.duranva.server.listVersions(id)
    if (!answer.ok) throw new Error(answer.message)
    setVersions(answer.value)
  }, [id])
  const act = (task: () => Promise<void>) => {
    setProblem(null)
    setIsBusy(true)
    task()
      .then(refresh)
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)))
      .finally(() => setIsBusy(false))
  }
  useEffect(() => {
    refresh().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)))
  }, [refresh])

  const save = async () => {
    if (!(await live.settle(patience))) throw new Error("Your latest changes haven't reached the server yet.")
    const answer = await window.duranva.server.saveVersion(id, name.trim() || formatDate(new Date().toISOString()), false)
    if (!answer.ok) throw new Error(answer.message)
    setName('')
  }

  return (
    <>
      <p>The server keeps versions by itself while people work, and deletes those after 90 days. Ones with a name stay. Everyone who can open this drawing sees them, and going back to one changes the drawing for all of them.</p>
      {role !== 'viewer' && (
        <form
          className="scale-row"
          onSubmit={(event) => {
            event.preventDefault()
            act(save)
          }}
        >
          <input type="text" aria-label="Version name" placeholder="Name, such as Sent for review" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="primary" disabled={isBusy}>
            Save version
          </button>
        </form>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {versions?.length === 0 && <p className="hint">No versions yet.</p>}
      <ul className="versions shared" aria-busy={isBusy || !versions}>
        {versions?.map((version) => (
          <Row key={version.id} version={version} live={live} act={act} isLarge={large === version.id} onEnlarge={() => setLarge(large === version.id ? null : version.id)} />
        ))}
      </ul>
    </>
  )
}
