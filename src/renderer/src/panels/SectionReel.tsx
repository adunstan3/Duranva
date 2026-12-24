import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { MarkingBands } from '../canvas/MarkingBands'
import { ShapeView } from '../canvas/ShapeView'
import { useEditor } from '../editor/useEditor'
import { withMasters } from '../scene/masters'
import { markingOf } from '../scene/marking'
import type { Scene, SceneElement } from '../scene/model'
import { isHidden, movablesIn } from '../scene/tree'

/** Only drawn again when the drawing changes, not while moving around it. */
const Preview = memo(function Preview({ scene, section }: { scene: Scene; section: SceneElement }) {
  const { x, y, width, height } = section
  const marking = markingOf(section, scene.settings)
  const elements = withMasters(scene, movablesIn(scene, [section.id]).filter((e) => !isHidden(scene, e.id)))
  return (
    <svg viewBox={`${x} ${y} ${width} ${height}`} aria-hidden="true">
      {elements.map((element) => (
        <ShapeView key={element.id} element={element} />
      ))}
      {marking && <MarkingBands marking={marking} area={section} />}
    </svg>
  )
})

/** While a section fills the view: a small picture of every section, to go to with a click. */
export function SectionReel() {
  const { editor, state } = useEditor()
  const { scene, focused } = state
  const list = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ before: false, after: false })
  const sections = editor.focusableSections()

  const measure = useCallback(() => {
    const { scrollLeft, clientWidth, scrollWidth } = list.current!
    const next = { before: scrollLeft > 1, after: scrollLeft + clientWidth < scrollWidth - 1 }
    setRoom((now) => (now.before === next.before && now.after === next.after ? now : next))
  }, [])
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    observer.observe(list.current!)
    return () => observer.disconnect()
  }, [measure])
  useEffect(measure, [measure, sections.length])
  useEffect(() => {
    list.current!.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [focused?.id])

  const scroll = (direction: number) => list.current!.scrollBy({ left: direction * list.current!.clientWidth * 0.8, behavior: 'smooth' })
  return (
    // The keyboard stays with the canvas.
    <nav className="section-reel" aria-label="Sections" onMouseDown={(event) => event.preventDefault()}>
      {room.before && (
        <button type="button" className="reel-arrow" aria-label="Earlier sections" onClick={() => scroll(-1)}>
          ‹
        </button>
      )}
      <div
        ref={list}
        className="reel-list"
        onScroll={measure}
        // Two fingers sideways scroll by themselves. A mouse wheel only goes up and down.
        onWheel={(event) => event.deltaX === 0 && !event.ctrlKey && list.current!.scrollBy({ left: event.deltaY })}
      >
        {sections.map((section) => (
          <button key={section.id} type="button" title={section.name} aria-current={section.id === focused?.id || undefined} onClick={() => editor.focusSection(section.id)}>
            <Preview scene={scene} section={section} />
            <span>{section.name}</span>
          </button>
        ))}
      </div>
      {room.after && (
        <button type="button" className="reel-arrow" aria-label="Later sections" onClick={() => scroll(1)}>
          ›
        </button>
      )}
    </nav>
  )
}
