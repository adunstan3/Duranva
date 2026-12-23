import { keysHint } from '../../editor/commands'
import { useEditor } from '../../editor/useEditor'
import { ancestorsOf, isLocked } from '../../scene/tree'
import { Field } from './Field'

const closedPadlock = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z'
const openPadlock = 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v9H5z'

/** Locks what's selected in place, or unlocks it. */
export function LockButton() {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const locked = selection.every((id) => isLocked(scene, id))
  // Something inside a locked group is unlocked along with that group.
  const targets = new Set(
    locked ? selection.flatMap((id) => [id, ...ancestorsOf(scene, id)]).filter((id) => scene.elements[id]!.locked) : selection
  )
  const label = locked ? 'Unlock' : 'Lock'
  return (
    <Field label={locked ? 'Locked' : 'Lock'}>
      <button
        type="button"
        className={locked ? 'is-locked' : undefined}
        aria-label={label}
        title={(locked ? 'Unlock' : 'Lock in place') + keysHint(label)}
        onClick={() => editor.toggleFlag('locked', [...targets])}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={locked ? closedPadlock : openPadlock} />
        </svg>
      </button>
    </Field>
  )
}
