import { useRef, type ReactNode } from 'react'
import { useSession } from '../document/useSession'
import { keysHint } from '../editor/commands'
import type { Tool } from '../editor/editor'
import { usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { importImages } from '../images/importImages'
import { pageFormats, type PageFormat } from '../scene/model'
import { usePopover } from './usePopover'

interface ToolButton {
  tool: Tool
  label: string
  icon: ReactNode
}

const pointing: readonly ToolButton[] = [
  { tool: 'select', label: 'Select', icon: <path d="M5 3l14 8-6.5 1.8L9.5 19z" /> },
  {
    tool: 'hand',
    label: 'Pan',
    icon: <path d="M12 3v18M3 12h18M12 3l-3 3m3-3l3 3M12 21l-3-3m3 3l3-3M3 12l3-3m-3 3l3 3M21 12l-3-3m3 3l-3 3" />
  }
]

const drawing: readonly ToolButton[] = [
  { tool: 'rectangle', label: 'Rectangle', icon: <rect x="3" y="5" width="18" height="14" rx="1" /> },
  { tool: 'ellipse', label: 'Ellipse', icon: <ellipse cx="12" cy="12" rx="9" ry="8" /> },
  { tool: 'polygon', label: 'Polygon', icon: <path d="M8 4h8l5 8-5 8H8l-5-8z" /> },
  { tool: 'arrow', label: 'Arrow', icon: <path d="M4 20L20 4M11 4h9v9" /> },
  { tool: 'line', label: 'Line', icon: <path d="M4 20L20 4" /> },
  { tool: 'pen', label: 'Pen', icon: <path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4" /> },
  { tool: 'highlighter', label: 'Highlighter', icon: <path d="M9 14l-2 5h5l2-2M9 14l7-10 5 4-7 9zM9 14l5 3M3 21h18" /> }
]

const writing: readonly ToolButton[] = [
  { tool: 'text', label: 'Text', icon: <path d="M5 7V5h14v2M12 5v14M9 19h6" /> },
  { tool: 'note', label: 'Sticky note', icon: <path d="M4 4h16v11l-5 5H4zM20 15h-5v5M8 9h8M8 13h4" /> }
]

const table: ToolButton = { tool: 'table', label: 'Table', icon: <path d="M3 5h18v14H3zM3 10h18M3 14.5h18M10 5v14" /> }

/** Sections of a standard size are added straight away. A custom one is drawn. */
function SectionButton() {
  const { editor, state } = useEditor()
  const { open, setOpen, root } = usePopover()
  return (
    <div className="popover-root" ref={root} onMouseDown={(event) => event.preventDefault()}>
      <button type="button" aria-label="Section" title={'Add a section, such as a slide or a page' + keysHint('Section tool')} aria-pressed={state.tool === 'section'} aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 8h16v12H4zM4 4h7" />
        </svg>
      </button>
      {open && (
        <div className="popover page-menu" role="dialog" aria-label="Add a section">
          <button
            type="button"
            title="Drag on the canvas to draw a section of any size"
            onClick={() => {
              setOpen(false)
              editor.setTool('section')
            }}
          >
            Custom
          </button>
          {Object.entries(pageFormats).map(([format, { label }]) => (
            <button
              key={format}
              type="button"
              onClick={() => {
                setOpen(false)
                editor.addPage(format as PageFormat)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Down the left side, two to a row, in groups. */
export function Toolbar() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  // Shown in the tooltips.
  usePreferences()
  const picker = useRef<HTMLInputElement>(null)
  const button = ({ tool, label, icon }: ToolButton) => (
    <button
      key={tool}
      type="button"
      aria-label={label}
      aria-pressed={state.tool === tool}
      title={label + keysHint(`${label} tool`)}
      // Keep keyboard focus on the canvas when a tool is picked with the mouse.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => editor.setTool(tool)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {icon}
      </svg>
    </button>
  )
  return (
    // Choosing a tool ends any typing. The buttons themselves never take the focus.
    <div className="toolbar" role="toolbar" aria-label="Tools" onPointerDownCapture={() => editor.finishEditing()}>
      {pointing.map(button)}
      <span className="divider" />
      {drawing.map(button)}
      <span className="divider" />
      {writing.map(button)}
      <button type="button" aria-label="Equation" title={'Equation' + keysHint('Add equation…')} onMouseDown={(event) => event.preventDefault()} onClick={() => editor.startEquation()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 13l3-1 4 8L13 4h9M14 11l6 8M20 11l-6 8" />
        </svg>
      </button>
      {button(table)}
      <span className="divider" />
      <SectionButton />
      <button
        type="button"
        aria-label="Image"
        title="Add images. You can also paste them or drop them on the canvas."
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => picker.current!.click()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01" />
        </svg>
      </button>
      <input
        ref={picker}
        type="file"
        aria-label="Image files"
        accept=".png,.jpg,.jpeg,.gif,.webp,.bmp,.svg"
        multiple
        hidden
        onChange={(event) => {
          const files = [...event.target.files!]
          // Cleared so that picking the same file again still counts as a change.
          event.target.value = ''
          importImages(editor, files).catch(session.report)
        }}
      />
    </div>
  )
}
