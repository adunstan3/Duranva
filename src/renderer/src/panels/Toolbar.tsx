import { useRef, type ReactNode } from 'react'
import { useSession } from '../document/useSession'
import type { Tool } from '../editor/editor'
import { useEditor } from '../editor/useEditor'
import { importImages } from '../images/importImages'
import { pageFormats, type PageFormat } from '../scene/model'
import { usePopover } from './usePopover'

const tools: { tool: Tool; label: string; shortcut: string; icon: ReactNode }[] = [
  { tool: 'select', label: 'Select', shortcut: 'V', icon: <path d="M5 3l14 8-6.5 1.8L9.5 19z" /> },
  {
    tool: 'hand',
    label: 'Pan',
    shortcut: 'H',
    icon: <path d="M12 3v18M3 12h18M12 3l-3 3m3-3l3 3M12 21l-3-3m3 3l3-3M3 12l3-3m-3 3l3 3M21 12l-3-3m3 3l-3 3" />
  },
  { tool: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: <rect x="3" y="5" width="18" height="14" rx="1" /> },
  { tool: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: <ellipse cx="12" cy="12" rx="9" ry="8" /> },
  { tool: 'triangle', label: 'Triangle', shortcut: 'Y', icon: <path d="M12 4l9 16H3z" /> },
  { tool: 'diamond', label: 'Diamond', shortcut: 'D', icon: <path d="M12 3l9 9-9 9-9-9z" /> },
  { tool: 'polygon', label: 'Polygon', shortcut: 'P', icon: <path d="M8 4h8l5 8-5 8H8l-5-8z" /> },
  { tool: 'arrow', label: 'Arrow', shortcut: 'A', icon: <path d="M4 20L20 4M11 4h9v9" /> },
  { tool: 'line', label: 'Line', shortcut: 'L', icon: <path d="M4 20L20 4" /> },
  { tool: 'section', label: 'Section', shortcut: 'S', icon: <path d="M4 8h16v12H4zM4 4h7" /> },
  { tool: 'text', label: 'Text', shortcut: 'T', icon: <path d="M5 7V5h14v2M12 5v14M9 19h6" /> },
  { tool: 'note', label: 'Sticky note', shortcut: 'N', icon: <path d="M4 4h16v11l-5 5H4zM20 15h-5v5M8 9h8M8 13h4" /> },
  { tool: 'table', label: 'Table', shortcut: 'G', icon: <path d="M3 5h18v14H3zM3 10h18M3 14.5h18M10 5v14" /> },
  { tool: 'pen', label: 'Pen', shortcut: 'B', icon: <path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4" /> },
  { tool: 'highlighter', label: 'Highlighter', shortcut: 'M', icon: <path d="M9 14l-2 5h5l2-2M9 14l7-10 5 4-7 9zM9 14l5 3M3 21h18" /> }
]

function PageButton() {
  const { editor } = useEditor()
  const { open, setOpen, root } = usePopover()
  return (
    <div className="popover-root" ref={root} onMouseDown={(event) => event.preventDefault()}>
      <button type="button" aria-label="Page" title="Add a page or slide" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h8l4 4v14H6zM12 10v6M9 13h6" />
        </svg>
      </button>
      {open && (
        <div className="popover page-menu" role="dialog" aria-label="Add a page">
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

export function Toolbar() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const picker = useRef<HTMLInputElement>(null)
  return (
    <div className="toolbar floating" role="toolbar" aria-label="Tools">
      {tools.map(({ tool, label, shortcut, icon }) => (
        <button
          key={tool}
          type="button"
          aria-label={label}
          aria-pressed={state.tool === tool}
          title={`${label} (${shortcut})`}
          // Keep keyboard focus on the canvas when a tool is picked with the mouse.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.setTool(tool)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {icon}
          </svg>
        </button>
      ))}
      <PageButton />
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
