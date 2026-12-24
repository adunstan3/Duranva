import { useEffect, useRef, useSyncExternalStore } from 'react'
import { toCanvas, toScreen } from '../editor/camera'
import { useEditor } from '../editor/useEditor'
import type { LiveDrawing } from '../live/drawing'
import { colourOf } from '../live/colours'
import { useMoving } from './useMoving'
import { boundsOf, centreOf, unionBounds } from '../scene/geometry'
import { movesIn } from '../live/moving'
import { drawablesIn } from '../scene/tree'

const dash = 14

/** When several people have the same selected, their colours take turns along the outline. */
function dashesOf({ width, height }: { width: number; height: number }, turn: number, turns: number) {
  if (turns < 2) return {}
  const around = 2 * (width + height)
  // Stretched a little, so that the colours also take turns where the outline closes.
  const length = around / (turns * Math.max(1, Math.round(around / (turns * dash))))
  return { strokeDasharray: `${length} ${length * (turns - 1)}`, strokeDashoffset: -length * turn }
}

/** In screen pixels, so that it doesn't cover this person's own outline of the same thing. */
const outside = 4

/** Where the others are pointing, and what they've selected. Lets them see the same of this person. */
export function LivePeople({ live }: { live: LiveDrawing }) {
  const { editor, state } = useEditor()
  const { camera, scene, selection, preview } = state
  const people = useSyncExternalStore(live.subscribePeople, live.getPeople)
  const moving = useMoving(live, scene)
  const root = useRef<SVGSVGElement>(null)

  useEffect(() => live.show({ selection }), [live, selection])
  useEffect(() => live.show({ moving: movesIn(scene.elements, preview) }), [live, scene, preview])
  useEffect(() => {
    const area = root.current!.parentElement!
    const onMove = ({ clientX, clientY }: PointerEvent) => {
      const { left, top } = area.getBoundingClientRect()
      live.show({ cursor: toCanvas(editor.getState().camera, { x: clientX - left, y: clientY - top }) })
    }
    const onLeave = () => live.show({ cursor: null })
    area.addEventListener('pointermove', onMove)
    area.addEventListener('pointerleave', onLeave)
    return () => {
      area.removeEventListener('pointermove', onMove)
      area.removeEventListener('pointerleave', onLeave)
    }
  }, [editor, live])

  const chosenBy = new Map<string, string[]>()
  const keyOf = (ids: readonly string[]) => ids.filter((id) => scene.elements[id]).toSorted().join(' ')
  for (const { person, selection } of people) {
    const key = keyOf(selection)
    const others = chosenBy.get(key) ?? []
    if (!others.includes(person)) chosenBy.set(key, [...others, person])
  }

  return (
    <svg ref={root} className="live-people" aria-hidden="true">
      {people.map(({ session, person, name, colour: number, cursor, selection }) => {
        const colour = colourOf(number)
        const there = selection.filter((id) => scene.elements[id])
        // Where things are now, also while this person is still dragging them.
        const elements = drawablesIn(scene, there).map((element) => ({ ...element, ...moving[element.id], ...preview[element.id] }))
        // As with this person's own selection, one element gets an outline that turns with it. Several share an upright one.
        const only = elements.length === 1 ? elements[0] : undefined
        const bounds = only ?? unionBounds(elements.map(boundsOf))
        const box = bounds && toScreen(camera, bounds)
        const outline = box && { x: box.x - outside, y: box.y - outside, width: box.width + outside * 2, height: box.height + outside * 2 }
        const centre = box && centreOf(box)
        const turn = only?.rotation && centre ? `rotate(${only.rotation} ${centre.x} ${centre.y})` : undefined
        const sharers = chosenBy.get(keyOf(selection))!
        const place = cursor && toScreen(camera, { ...cursor, width: 0, height: 0 })
        const [firstName] = name.split(' ')
        return (
          <g key={session} data-person={person}>
            {outline && <rect className="their-selection" {...outline} transform={turn} {...dashesOf(outline, sharers.indexOf(person), sharers.length)} stroke={colour} />}
            {place && (
              <g className="their-cursor" style={{ transform: `translate(${place.x}px, ${place.y}px)` }}>
                <path d="M0 0v16l4.5-4h6.5z" fill={colour} stroke="#fff" />
                <text x={14} y={24} fill={colour}>
                  {firstName}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
