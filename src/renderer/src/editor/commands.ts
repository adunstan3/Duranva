import type { DocumentSession } from '../document/session'
import { selectedDrawing, turnIntoShapes } from '../import/toShapes'
import { isLocked } from '../scene/tree'
import type { Editor } from './editor'

export interface Command {
  readonly label: string
  /** As shown to the user, such as `Ctrl+Shift+G`. */
  readonly shortcut?: string
  readonly isAvailable: (editor: Editor) => boolean
  readonly run: (editor: Editor, session: DocumentSession) => void
}

const hasSelection = (editor: Editor) => editor.getState().selection.length > 0
const hasEditable = (editor: Editor) => {
  const { scene, selection } = editor.getState()
  return selection.some((id) => !isLocked(scene, id))
}
const all = (flag: 'locked' | 'hidden') => (editor: Editor) => {
  const { scene, selection } = editor.getState()
  return selection.length > 0 && selection.every((id) => scene.elements[id]?.[flag])
}

const hasLegendItems = (editor: Editor) =>
  Object.values(editor.getState().scene.elements).some(
    ({ kind, link }) => kind === 'symbol' || kind === 'coverage' || (kind === 'arrow' && link !== 'plain')
  )

/** Everything that acts on the selection. Shared by the keyboard and the right-click menu. */
export const commandGroups = [
  [
    // These three go through the browser, which raises the matching clipboard event.
    { label: 'Cut', shortcut: 'Ctrl+X', isAvailable: hasEditable, run: () => document.execCommand('cut') },
    { label: 'Copy', shortcut: 'Ctrl+C', isAvailable: hasSelection, run: () => document.execCommand('copy') },
    { label: 'Paste', shortcut: 'Ctrl+V', isAvailable: () => true, run: () => void window.duranva.paste() },
    { label: 'Duplicate', shortcut: 'Ctrl+D', isAvailable: hasSelection, run: (e) => e.duplicateSelection() },
    { label: 'Copy style', shortcut: 'Ctrl+Shift+C', isAvailable: hasEditable, run: (e) => e.copyStyle() },
    { label: 'Paste style', shortcut: 'Ctrl+Shift+V', isAvailable: (e) => e.hasCopiedStyle && hasEditable(e), run: (e) => e.pasteStyle() },
    { label: 'Delete', shortcut: 'Delete', isAvailable: hasEditable, run: (e) => e.deleteSelection() }
  ],
  [
    {
      label: 'Group',
      shortcut: 'Ctrl+G',
      isAvailable: (e) => hasEditable(e) && e.getState().selection.length > 1,
      run: (e) => e.groupSelection()
    },
    {
      label: 'Ungroup',
      shortcut: 'Ctrl+Shift+G',
      isAvailable: (e) => {
        const { scene, selection } = e.getState()
        return selection.some((id) => scene.elements[id]?.kind === 'group' && !isLocked(scene, id))
      },
      run: (e) => e.ungroupSelection()
    }
  ],
  [
    { label: 'Bring to front', shortcut: 'Ctrl+Shift+]', isAvailable: hasEditable, run: (e) => e.arrangeSelection('front') },
    { label: 'Bring forward', shortcut: 'Ctrl+]', isAvailable: hasEditable, run: (e) => e.arrangeSelection('forward') },
    { label: 'Send backward', shortcut: 'Ctrl+[', isAvailable: hasEditable, run: (e) => e.arrangeSelection('backward') },
    { label: 'Send to back', shortcut: 'Ctrl+Shift+[', isAvailable: hasEditable, run: (e) => e.arrangeSelection('back') }
  ],
  [
    {
      label: 'Use as background',
      isAvailable: (e) => hasEditable(e) && e.selectedElements().every(({ kind }) => kind === 'image'),
      run: (e) => e.useAsBackground()
    },
    {
      label: 'Turn into shapes',
      isAvailable: (e) => selectedDrawing(e) !== null,
      run: (e, session) => void turnIntoShapes(e, session).catch(session.report)
    }
  ],
  [
    { label: 'Save to my library…', isAvailable: hasSelection, run: (e) => e.openDialog('save-item') },
    { label: 'Export or print…', shortcut: 'Ctrl+E', isAvailable: () => true, run: (e) => e.openDialog('export') }
  ],
  [
    {
      label: 'Lock',
      shortcut: 'Ctrl+L',
      isAvailable: (e) => hasSelection(e) && !all('locked')(e),
      run: (e) => e.toggleFlag('locked')
    },
    { label: 'Unlock', shortcut: 'Ctrl+L', isAvailable: all('locked'), run: (e) => e.toggleFlag('locked') },
    {
      label: 'Hide',
      shortcut: 'Ctrl+Shift+H',
      isAvailable: (e) => hasSelection(e) && !all('hidden')(e),
      run: (e) => e.toggleFlag('hidden')
    },
    { label: 'Show', shortcut: 'Ctrl+Shift+H', isAvailable: all('hidden'), run: (e) => e.toggleFlag('hidden') }
  ]
] as const satisfies readonly (readonly Command[])[]

/** Things that act on the whole drawing, listed in the Tools menu. */
export const toolCommands: readonly Command[] = [
  { label: 'Present', shortcut: 'F5', isAvailable: () => true, run: (e) => e.openDialog('present') },
  { label: 'Add master page', isAvailable: () => true, run: (e) => e.addMaster() },
  { label: 'Map scale…', isAvailable: () => true, run: (e) => e.openDialog('scale') },
  { label: 'Add or update legend', isAvailable: hasLegendItems, run: (e) => e.addLegend() },
  { label: 'Version history…', isAvailable: () => true, run: (e) => e.openDialog('versions') },
  {
    label: 'Save as template…',
    isAvailable: (e) => e.getState().scene.order.length > 0,
    run: (e) => e.openDialog('save-template')
  },
  { label: 'Classification…', isAvailable: () => true, run: (e) => e.openDialog('marking') }
]

const clipboardShortcuts = ['Ctrl+X', 'Ctrl+C', 'Ctrl+V']

const codes: Record<string, string> = { BracketLeft: '[', BracketRight: ']' }

export function findCommand(event: KeyboardEvent, editor: Editor): Command | undefined {
  const key = codes[event.code] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)
  const pressed = `${event.ctrlKey ? 'Ctrl+' : ''}${event.shiftKey ? 'Shift+' : ''}${key}`
  // The browser turns these keys into clipboard events by itself.
  if (clipboardShortcuts.includes(pressed)) return undefined
  const commands: readonly Command[] = [...commandGroups.flat(), ...toolCommands]
  return commands.find((command) => command.shortcut === pressed && command.isAvailable(editor))
}
