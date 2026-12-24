import { useEffect, useRef, useSyncExternalStore } from 'react'
import { toCanvas, toScreen } from '../editor/camera'
import { useEditor } from '../editor/useEditor'
import type { LiveDrawing } from '../live/drawing'
import { colourOf } from '../live/colours'
import { boundsOf, unionBounds } from '../scene/geometry'
import { drawablesIn } from '../scene/tree'

/** Where the others are pointing, and what they've selected. Lets them see the same of this person. */
export function LivePeople({ live }: { live: LiveDrawing }) {
  const { editor, state } = useEditor()
  const { camera, scene, selection } = state
  const people = useSyncExternalStore(live.subscribePeople, live.getPeople)
  const root = useRef<SVGSVGElement>(null)

  useEffect(() => live.show({ selection }), [live, selection])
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

  return (
    <svg ref={root} className="live-people" aria-hidden="true">
      {people.map(({ session, person, name, cursor, selection }) => {
        const colour = colourOf(person)
        const there = selection.filter((id) => scene.elements[id])
        const bounds = unionBounds(drawablesIn(scene, there).map(boundsOf))
        const place = cursor && toScreen(camera, { ...cursor, width: 0, height: 0 })
        const [firstName] = name.split(' ')
        return (
          <g key={session} data-person={person}>
            {bounds && <rect className="their-selection" {...toScreen(camera, bounds)} stroke={colour} />}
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
