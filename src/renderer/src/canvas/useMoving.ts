import { useMemo, useSyncExternalStore } from 'react'
import { completePatches } from '../arrows/solve'
import type { Patches } from '../editor/transform'
import type { LiveDrawing } from '../live/drawing'
import { noMoves } from '../live/moving'
import type { Scene } from '../scene/model'

const nobody = () => () => {}
const nothing = () => noMoves

/** What others are dragging right now, with the arrows that follow. */
export function useMoving(live: LiveDrawing | null, scene: Scene): Patches {
  const moving = useSyncExternalStore(live?.subscribePeople ?? nobody, live?.getMoving ?? nothing)
  return useMemo(() => (moving === noMoves || Object.keys(moving).length === 0 ? noMoves : completePatches(scene, moving)), [moving, scene])
}
