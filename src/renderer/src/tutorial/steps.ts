import { createElement } from '../scene/defaults'
import type { SceneElement } from '../scene/model'
import type { Marking } from '../scene/settings'
import type { Camera } from '../editor/camera'

/** What a step looks at to tell whether it was tried. */
export interface Progress {
  readonly elements: readonly SceneElement[]
  /** A new object every time the view is moved, zoomed or fitted, even if it ends up the same. */
  readonly camera: Camera
  readonly marking: Marking | null
}

interface Step {
  readonly title: string
  readonly text: string
  /** Finds what the step is about, to put a ring around it. */
  readonly target?: string
  /** Whether the user has tried it, for the steps with something to try. `before` is from when the step opened. */
  readonly isDone?: (now: Progress, before: Progress) => boolean
}

const usualFill = createElement('rectangle', { x: 0, y: 0, width: 1, height: 1 }, '').fill
const isShape = ({ kind }: SceneElement) => kind === 'rectangle' || kind === 'ellipse' || kind === 'polygon'

/** These follow the welcome, on a blank drawing. */
export const steps: readonly Step[] = [
  {
    title: 'Draw a shape',
    text: 'Choose the rectangle on the left, then drag on the canvas.',
    target: '.toolbar [aria-label="Rectangle"]',
    isDone: ({ elements }) => elements.some(isShape)
  },
  {
    title: 'Change how it looks',
    text: 'While something is selected, its settings float at the top of the canvas. Try another fill colour. If the settings are gone, click the shape.',
    target: '.properties',
    isDone: ({ elements }) => elements.some((e) => isShape(e) && e.fill !== usualFill)
  },
  {
    title: 'Write in it',
    text: 'Double-click the shape and type. Click beside it when you’re done.',
    isDone: ({ elements }) => elements.some((e) => isShape(e) && e.text.trim() !== '')
  },
  {
    title: 'Connect it',
    text: 'Click the shape, then a + beside it to add a connected copy. The arrow stays attached when you move either one.',
    target: '.connect-handle',
    isDone: ({ elements }) => elements.some((e) => e.kind === 'arrow')
  },
  {
    title: 'Use ready-made symbols',
    text: 'The Library has antennas, vehicles, terrain, and military symbols. Click one to add it, or drag it to where you want it.',
    target: '.panel-button:nth-of-type(2)',
    isDone: ({ elements }) => elements.some((e) => e.kind === 'symbol' || e.kind === 'coverage')
  },
  {
    title: 'Look around',
    text: 'Scroll to move, and hold Ctrl while you scroll to zoom. “Fit everything” in the View menu brings it all back into sight.',
    target: '.actions .popover-root:nth-of-type(2) > button',
    isDone: (now, before) => now.camera !== before.camera
  },
  {
    title: 'Set the classification',
    text: 'Right-click this bar to change it. It’s also on every section, export, and printout.',
    target: '.workspace .marking-strip',
    isDone: (now, before) => now.marking?.text !== before.marking?.text
  },
  {
    title: 'Save and export',
    text: 'Your work is kept as you go. Use the File menu to save it as a file of your own, or to export or print it.',
    target: '.actions .popover-root:nth-of-type(1) > button'
  },
  {
    title: 'That’s the basics',
    text: 'You can go through this again at any time: choose Tutorial in the Help menu.',
    target: '.help > button'
  }
]
