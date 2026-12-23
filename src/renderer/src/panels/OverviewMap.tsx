import { memo, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ShapeView } from '../canvas/ShapeView'
import { useEditor } from '../editor/useEditor'
import { boundsOf, unionBounds, type Bounds } from '../scene/geometry'
import type { Scene } from '../scene/model'
import { visibleElements } from '../scene/tree'

const size = { width: 220, height: 150 }

/** Everything on the canvas. Only drawn again when the drawing changes, not while moving around it. */
const Contents = memo(function Contents({ scene }: { scene: Scene }) {
  return visibleElements(scene).map((element) => <ShapeView key={element.id} element={element} />)
})

/** A small view of the whole canvas. Clicking or dragging on it moves the main view there. */
export function OverviewMap() {
  const { editor, state } = useEditor()
  const { scene, camera, view } = state
  // Stays put during a drag, or the map would slide away under the pointer.
  const [held, setHeld] = useState<Bounds | null>(null)
  const shown = { x: camera.x, y: camera.y, width: view.width / camera.zoom, height: view.height / camera.zoom }
  const all = unionBounds([...visibleElements(scene).map(boundsOf), shown])!
  const area = held ?? { x: all.x - all.width * 0.03, y: all.y - all.height * 0.03, width: all.width * 1.06, height: all.height * 1.06 }
  const scale = Math.min(size.width / area.width, size.height / area.height)

  const go = (event: ReactPointerEvent<SVGSVGElement>) => {
    const { left, top } = event.currentTarget.getBoundingClientRect()
    editor.centreOn({
      x: area.x + area.width / 2 + (event.clientX - left - size.width / 2) / scale,
      y: area.y + area.height / 2 + (event.clientY - top - size.height / 2) / scale
    })
  }

  return (
    <svg
      className="overview"
      role="img"
      aria-label="Overview map"
      {...size}
      viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`}
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        setHeld(area)
        go(event)
      }}
      onPointerMove={(event) => held && go(event)}
      onPointerUp={() => setHeld(null)}
      onPointerCancel={() => setHeld(null)}
    >
      <g pointerEvents="none">
        <Contents scene={scene} />
        <rect className="overview-view" {...shown} vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  )
}
