import type { DocumentSession } from '../document/session'
import { openFeedback } from '../feedback/report'
import { selectedDrawing, turnIntoShapes } from '../import/toShapes'
import { canMeasure } from '../scene/labels'
import { mastersIn } from '../scene/masters'
import { isLocked } from '../scene/tree'
import { pageFormats, type PageFormat } from '../scene/model'
import { maximumColumns, maximumRows, type Cells } from '../text/table'
import type { Editor, Tool } from './editor'
import { changePreferences, getPreferences, type Preferences } from './preferences'
import { goToStep } from '../tutorial/progress'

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

const hasSection = (editor: Editor) => {
  const { scene, selection } = editor.getState()
  return selection.some((id) => scene.elements[id]?.kind === 'section')
}

/** The only thing selected, if it can be changed. */
const onlySelected = (editor: Editor) => {
  const { scene, selection } = editor.getState()
  return selection.length === 1 && hasEditable(editor) ? scene.elements[selection[0]!] : undefined
}
const measured = (editor: Editor, shown: boolean) =>
  editor.getState().scene.settings.scale !== null &&
  hasEditable(editor) &&
  editor.selectedElements().every((e) => canMeasure(e) && e.showDistance === shown)
const selectedPage = (editor: Editor) => {
  const element = onlySelected(editor)
  return element?.kind === 'section' ? element : undefined
}
/** The newest master that a selected section could use. */
const masterFor = (editor: Editor) => (selectedPage(editor)?.isMaster === false ? mastersIn(editor.getState().scene).at(-1) : undefined)

/** The table that was right-clicked, and where. */
const pointedTable = (editor: Editor) => {
  const table = onlySelected(editor)
  const { pointedCell } = editor.getState()
  if (table?.kind !== 'table' || pointedCell?.id !== table.id) return null
  const { cells } = table
  return { table, cells, row: Math.min(pointedCell.row, cells.length - 1), column: Math.min(pointedCell.column, cells[0]!.length - 1) }
}
type Pointed = NonNullable<ReturnType<typeof pointedTable>>
const tableCommand = (label: string, isPossible: (pointed: Pointed) => boolean, change: (pointed: Pointed) => Cells): Command => ({
  label,
  isAvailable: (editor) => {
    const pointed = pointedTable(editor)
    return !!pointed && isPossible(pointed)
  },
  run: (editor) => {
    const pointed = pointedTable(editor)
    if (pointed) editor.changeTable(pointed.table.id, change(pointed), pointed.table.hasHeader)
  }
})
const addRow = (label: string, after: number) =>
  tableCommand(label, ({ cells }) => cells.length < maximumRows, ({ cells, row }) => cells.toSpliced(row + after, 0, cells[0]!.map(() => '')))
const addColumn = (label: string, after: number) =>
  tableCommand(label, ({ cells }) => cells[0]!.length < maximumColumns, ({ cells, column }) => cells.map((line) => line.toSpliced(column + after, 0, '')))
const setHeading = (label: string, hasHeader: boolean): Command => ({
  label,
  isAvailable: (editor) => pointedTable(editor)?.table.hasHeader === !hasHeader,
  run: (editor) => {
    const pointed = pointedTable(editor)
    if (pointed) editor.changeTable(pointed.table.id, pointed.cells, hasHeader)
  }
})

const hasOneEquation = (editor: Editor) => {
  const { scene, selection } = editor.getState()
  return selection.length === 1 && hasEditable(editor) && scene.elements[selection[0]!]?.equation !== ''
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
    { label: 'Add linked copy', shortcut: 'Ctrl+Shift+D', isAvailable: (e) => hasSelection(e) && !hasSection(e), run: (e) => e.addLinkedCopy() },
    { label: 'Go to original', isAvailable: (e) => e.originalOfSelection() !== null, run: (e) => e.reveal(e.originalOfSelection()!) },
    { label: 'Unlink from original', isAvailable: (e) => e.originalOfSelection() !== null, run: (e) => e.unlinkSelection() },
    { label: 'Copy style', shortcut: 'Ctrl+Shift+C', isAvailable: hasEditable, run: (e) => e.copyStyle() },
    { label: 'Paste style', shortcut: 'Ctrl+Shift+V', isAvailable: (e) => e.hasCopiedStyle && hasEditable(e), run: (e) => e.pasteStyle() },
    { label: 'Edit equation…', isAvailable: hasOneEquation, run: (e) => e.startEditing(e.getState().selection[0]!) },
    { label: 'Delete', shortcut: 'Delete', isAvailable: hasEditable, run: (e) => e.deleteSelection() }
  ],
  [
    addRow('Add row above', 0),
    addRow('Add row below', 1),
    addColumn('Add column to the left', 0),
    addColumn('Add column to the right', 1),
    tableCommand('Remove row', ({ cells }) => cells.length > 1, ({ cells, row }) => cells.toSpliced(row, 1)),
    tableCommand('Remove column', ({ cells }) => cells[0]!.length > 1, ({ cells, column }) => cells.map((line) => line.toSpliced(column, 1))),
    setHeading('Make the first row a heading', true),
    setHeading('Make the first row ordinary', false)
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
    { label: 'Object data…', isAvailable: (e) => (onlySelected(e)?.kind ?? 'group') !== 'group', run: (e) => e.openDialog('data') },
    { label: 'Show real distance', isAvailable: (e) => measured(e, false), run: (e) => e.styleSelection({ showDistance: true }) },
    { label: 'Hide real distance', isAvailable: (e) => measured(e, true), run: (e) => e.styleSelection({ showDistance: false }) },
    {
      label: 'Use the master section',
      isAvailable: (e) => !!masterFor(e) && !mastersIn(e.getState().scene).some(({ id }) => id === selectedPage(e)?.master),
      run: (e) => e.styleSelection({ master: masterFor(e)!.id })
    },
    {
      label: 'Stop using the master section',
      isAvailable: (e) => mastersIn(e.getState().scene).some(({ id }) => id === selectedPage(e)?.master),
      run: (e) => e.styleSelection({ master: null })
    },
    { label: 'Make this a master section', isAvailable: (e) => selectedPage(e)?.isMaster === false, run: (e) => e.setMaster(selectedPage(e)!.id, true) },
    { label: 'Make this an ordinary section', isAvailable: (e) => selectedPage(e)?.isMaster === true, run: (e) => e.setMaster(selectedPage(e)!.id, false) }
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
  { label: 'Search for anything…', shortcut: 'Ctrl+K', isAvailable: () => true, run: (e) => e.openDialog('search') },
  { label: 'Find and replace…', shortcut: 'Ctrl+F', isAvailable: () => true, run: (e) => e.openDialog('find') },
  { label: 'Check spelling…', shortcut: 'F7', isAvailable: () => true, run: (e) => e.openDialog('spelling') },
  {
    label: 'Tidy up',
    shortcut: 'Ctrl+Shift+Y',
    isAvailable: () => true,
    run: (e, session) => {
      if (!e.tidyUp()) session.tell('Nothing to tidy. Join shapes with arrows first, or select the ones to line up.')
    }
  },
  { label: 'Add master section', isAvailable: () => true, run: (e) => e.addMaster() },
  { label: 'Map scale…', isAvailable: () => true, run: (e) => e.openDialog('scale') },
  { label: 'Add or update legend', isAvailable: hasLegendItems, run: (e) => e.addLegend() },
  { label: 'Version history…', isAvailable: () => true, run: (e) => e.openDialog('versions') },
  {
    label: 'Save as template…',
    isAvailable: (e) => e.getState().scene.order.length > 0,
    run: (e) => e.openDialog('save-template')
  },
  { label: 'Classification…', isAvailable: () => true, run: (e) => e.openDialog('marking') },
  { label: 'Dark mode', isAvailable: () => !getPreferences().dark, run: () => changePreferences({ dark: true }) },
  { label: 'Light mode', isAvailable: () => getPreferences().dark, run: () => changePreferences({ dark: false }) }
]

const always = () => true

export const helpCommands: readonly Command[] = [
  { label: 'Tutorial', isAvailable: always, run: () => goToStep(0) },
  { label: 'Keyboard shortcuts…', isAvailable: always, run: (e) => e.openDialog('shortcuts') },
  { label: 'Report a problem…', isAvailable: always, run: (e, session) => void openFeedback(e).catch(session.report) }
]

/** The View menu, with the names used there. `isOn` is for what can be shown or hidden. */
export const viewCommands: readonly { name: string; isOn?: (preferences: Preferences) => boolean; command: Command }[] = [
  {
    name: 'Fit everything',
    command: { label: 'Fit everything', shortcut: 'Shift+1', isAvailable: always, run: (e) => e.zoomToFit() }
  },
  {
    name: 'Rulers',
    isOn: ({ showRulers }) => showRulers,
    command: {
      label: 'Show or hide the rulers',
      shortcut: 'Shift+R',
      isAvailable: always,
      run: () => changePreferences({ showRulers: !getPreferences().showRulers })
    }
  },
  {
    name: 'Minimap',
    isOn: ({ map }) => map,
    command: {
      label: 'Show or hide the minimap',
      shortcut: 'Shift+M',
      isAvailable: always,
      run: () => changePreferences({ map: !getPreferences().map })
    }
  },
  {
    name: 'Presentation mode',
    command: { label: 'Presentation mode', shortcut: 'F5', isAvailable: always, run: (e) => e.openDialog('present') }
  }
]

const tool = (name: Tool, label: string, shortcut: string): Command => ({
  label: `${label} tool`,
  shortcut,
  isAvailable: always,
  run: (e) => e.setTool(name)
})

/** Everything else that has a key or can be searched for. */
export const generalCommands: readonly Command[] = [
  { label: 'New drawing', shortcut: 'Ctrl+N', isAvailable: always, run: (_e, session) => void session.createNew() },
  { label: 'Open a file…', shortcut: 'Ctrl+O', isAvailable: always, run: (_e, session) => void session.open() },
  { label: 'Save', shortcut: 'Ctrl+S', isAvailable: always, run: (_e, session) => void session.save() },
  { label: 'Save as…', shortcut: 'Ctrl+Shift+S', isAvailable: always, run: (_e, session) => void session.saveAs() },
  { label: 'Go to your files', isAvailable: always, run: (_e, session) => void session.goHome() },
  { label: 'Undo', shortcut: 'Ctrl+Z', isAvailable: (e) => e.getState().canUndo, run: (e) => e.undo() },
  { label: 'Redo', shortcut: 'Ctrl+Y', isAvailable: (e) => e.getState().canRedo, run: (e) => e.redo() },
  { label: 'Select all', shortcut: 'Ctrl+A', isAvailable: always, run: (e) => e.selectAll() },
  { label: 'Zoom in', shortcut: 'Ctrl+=', isAvailable: always, run: (e) => e.zoomBy(1.25) },
  { label: 'Zoom out', shortcut: 'Ctrl+-', isAvailable: always, run: (e) => e.zoomBy(0.8) },
  { label: 'Zoom to 100%', shortcut: 'Ctrl+0', isAvailable: always, run: (e) => e.resetZoom() },
  tool('select', 'Select', 'V'),
  tool('hand', 'Pan', 'H'),
  tool('rectangle', 'Rectangle', 'R'),
  tool('ellipse', 'Ellipse', 'O'),
  tool('polygon', 'Polygon', 'P'),
  tool('arrow', 'Arrow', 'A'),
  tool('line', 'Line', 'L'),
  tool('section', 'Section', 'S'),
  tool('text', 'Text', 'T'),
  tool('note', 'Sticky note', 'N'),
  tool('table', 'Table', 'G'),
  { label: 'Add equation…', shortcut: 'E', isAvailable: always, run: (e) => e.startEquation() },
  tool('pen', 'Pen', 'B'),
  tool('highlighter', 'Highlighter', 'M'),
  ...Object.entries(pageFormats).map(
    ([format, { label }]): Command => ({ label: `Add section: ${label}`, isAvailable: always, run: (e) => e.addPage(format as PageFormat) })
  )
]

export const allCommands: readonly Command[] = [...commandGroups.flat(), ...toolCommands, ...viewCommands.map(({ command }) => command), ...helpCommands, ...generalCommands]

const clipboardShortcuts = ['Ctrl+X', 'Ctrl+C', 'Ctrl+V']

/** Keys whose letter depends on Shift or the layout go by where they are on the keyboard. */
const codes: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Equal: '=',
  NumpadAdd: '=',
  Minus: '-',
  NumpadSubtract: '-'
}

/** What's being pressed, written like a shortcut. */
export function pressedKeys(event: KeyboardEvent): string {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1]
  const key = codes[event.code] ?? digit ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)
  return `${event.ctrlKey ? 'Ctrl+' : ''}${event.shiftKey ? 'Shift+' : ''}${key}`
}

export function findCommand(event: KeyboardEvent, editor: Editor): Command | undefined {
  const pressed = pressedKeys(event)
  // The browser turns these keys into clipboard events by itself.
  if (clipboardShortcuts.includes(pressed)) return undefined
  return allCommands.find((command) => shortcutOf(command) === pressed && command.isAvailable(editor))
}

/** Keys that always do the same thing, or that the browser handles by itself. */
const reserved = [...clipboardShortcuts, 'Ctrl+P', 'Ctrl+Shift+Z', 'Escape', 'Enter', 'Tab', ' ', 'Backspace', 'F2', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']

export const isReservedKey = (keys: string) => reserved.includes(keys) || reserved.includes(keys.replace(/^(?:Ctrl\+)?(?:Shift\+)?(?=Escape|Enter|Tab| |Backspace|Arrow)/, ''))

export const canChangeShortcut = ({ shortcut }: Command) => !clipboardShortcuts.includes(shortcut ?? '')

/** The keys for a command, as chosen by the user or as they come. */
export const shortcutOf = ({ label, shortcut }: Command): string | undefined => (getPreferences().shortcuts[label] ?? shortcut) || undefined

/** The keys for a command in brackets, to put after its name. */
export function keysHint(label: string): string {
  const command = allCommands.find((c) => c.label === label)
  const keys = command && shortcutOf(command)
  return keys ? ` (${keys})` : ''
}

/** Gives a command other keys, or none. Returns the name of the command that had them before. */
export function changeShortcut(label: string, keys: string): string | null {
  const chosen = allCommands.find((command) => command.label === label)!
  const isTogether = (command: Command) => command === chosen || (!!chosen.shortcut && command.shortcut === chosen.shortcut)
  const taken = keys ? allCommands.filter((command) => !isTogether(command) && shortcutOf(command) === keys) : []
  const next = { ...getPreferences().shortcuts }
  for (const command of allCommands.filter(isTogether)) next[command.label] = keys
  for (const command of taken) next[command.label] = ''
  // Whatever is back to normal needn't be remembered.
  for (const command of allCommands) if (next[command.label] === (command.shortcut ?? '')) delete next[command.label]
  changePreferences({ shortcuts: next })
  return taken[0]?.label.replace(/…$/, '') ?? null
}
