import { useEffect, useRef, type CSSProperties } from 'react'
import { toScreen, type Camera } from '../editor/camera'
import { useEditor } from '../editor/useEditor'
import { centreOf } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { fontStack } from '../text/fonts'
import { layoutText } from '../text/layout'

/** A text field laid exactly over the element's text while it's being typed. */
export function TextEditor({ element, camera }: { element: SceneElement; camera: Camera }) {
  const { editor } = useEditor()
  const field = useRef<HTMLTextAreaElement>(null)
  const { box, lineHeight, indent, markers } = layoutText(element)
  const look: CSSProperties = {
    color: element.textColor,
    fontFamily: fontStack(element.fontFamily),
    fontSize: element.fontSize,
    fontWeight: element.bold ? 700 : 400,
    fontStyle: element.italic ? 'italic' : 'normal',
    lineHeight: `${lineHeight}px`
  }
  const { x, y } = toScreen(camera, box)
  const centre = centreOf(toScreen(camera, element))

  useEffect(() => {
    field.current!.focus()
    field.current!.select()
    // The settings bar can have the focus instead. Then a click anywhere else ends the typing.
    const onPointerDown = (event: PointerEvent) => {
      if (document.activeElement === field.current || (event.target as Element).closest('.text-editor, .properties, .colour-picker')) return
      editor.finishEditing()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [editor])

  return (
    <div
      className="text-frame"
      style={{
        transform: `translate(${centre.x}px, ${centre.y}px) rotate(${element.rotation}deg) translate(${x - centre.x}px, ${y - centre.y}px) scale(${camera.zoom})`
      }}
    >
    <textarea
      ref={field}
      className="text-editor"
      aria-label="Edit text"
      spellCheck={false}
      value={element.text}
      onChange={(event) => editor.setEditingText(event.target.value)}
      onBlur={(event) => !event.relatedTarget?.closest('.properties') && editor.finishEditing()}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || (event.key === 'Enter' && event.ctrlKey)) {
          event.preventDefault()
          editor.finishEditing()
          document.querySelector<SVGSVGElement>('.canvas')?.focus()
        }
      }}
      style={{
        ...look,
        width: box.width,
        height: box.height,
        paddingLeft: indent,
        textDecoration: [element.underline && 'underline', element.strikethrough && 'line-through'].filter(Boolean).join(' ') || 'none',
        textAlign: element.align
      }}
    />
      {markers.map((marker) => (
        <span key={marker.line} aria-hidden="true" style={{ ...look, left: marker.x, top: marker.line * lineHeight }}>
          {marker.text}
        </span>
      ))}
    </div>
  )
}
