import { toScreen, type Camera, type Size } from '../editor/camera'
import { keysHint } from '../editor/commands'
import { useEditor } from '../editor/useEditor'
import { boundsIntersect, boundsOf, centreOf, rotatePoint, unionBounds } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { ancestorsOf, isLocked } from '../scene/tree'

const closedPadlock = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z'
const openPadlock = 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v9H5z'
const distance = 22
/** Keeps clear of the rulers and the edges, so that it can be reached on something larger than the view. */
const inset = 36

const within = (value: number, size: number) => Math.min(size - inset, Math.max(inset, value))

/** Locks what's selected in place, or unlocks it. Sits just outside the top right corner. */
export function LockButton({ elements, camera, view }: { elements: readonly SceneElement[]; camera: Camera; view: Size }) {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const only = elements.length === 1 ? elements[0] : undefined
  const bounds = only ?? unionBounds(elements.map(boundsOf))
  if (!bounds || selection.length === 0) return null
  const box = toScreen(camera, bounds)
  if (!boundsIntersect(box, { x: 0, y: 0, ...view })) return null

  const rotation = only && only.kind !== 'arrow' ? only.rotation : 0
  const { x, y } = rotatePoint({ x: box.x + box.width + distance, y: box.y - distance }, centreOf(box), rotation)
  const locked = selection.every((id) => isLocked(scene, id))
  // Something inside a locked group is unlocked along with that group.
  const targets = new Set(
    locked ? selection.flatMap((id) => [id, ...ancestorsOf(scene, id)]).filter((id) => scene.elements[id]!.locked) : selection
  )
  const label = locked ? 'Unlock' : 'Lock'
  return (
    <g
      className={locked ? 'lock-button locked' : 'lock-button'}
      role="button"
      aria-label={label}
      transform={`translate(${within(x, view.width)} ${within(y, view.height)})`}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={() => editor.toggleFlag('locked', [...targets])}
    >
      <title>{(locked ? 'Unlock' : 'Lock in place') + keysHint(label)}</title>
      <circle r={12} />
      <path d={locked ? closedPadlock : openPadlock} transform="scale(0.62) translate(-12 -12)" />
    </g>
  )
}
