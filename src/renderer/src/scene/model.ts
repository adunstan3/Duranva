import { defaultSettings, type Marking, type Settings } from './settings'

/**
 * The scene is plain data and knows nothing about React or SVG, so the renderer can be replaced
 * later. Every change is a small operation on an element with a stable ID, which keeps the door
 * open for collaborative editing.
 */
export type ElementId = string

export interface Bounds extends Point {
  readonly width: number
  readonly height: number
}

export const shapeKinds = ['rectangle', 'ellipse', 'triangle', 'diamond', 'polygon'] as const
export type ShapeKind = (typeof shapeKinds)[number]

export interface Point {
  readonly x: number
  readonly y: number
}

/** Ties an arrow end to a shape, at a fraction of the shape's width and height. */
export interface Attachment extends Point {
  readonly id: ElementId
}

/** The pictures that something needs, whether they show or not. */
export const picturesFor = ({ asset, uncut }: Partial<Pick<SceneElement, 'asset' | 'uncut'>>): string[] => [asset, uncut].flatMap((id) => id ?? [])

export const arrowHeads = ['none', 'triangle', 'open', 'circle', 'bar'] as const
export type ArrowHead = (typeof arrowHeads)[number]
export const arrowRoutes = ['straight', 'elbow', 'curved'] as const
export type ArrowRoute = (typeof arrowRoutes)[number]
export const linkTypes = ['plain', 'radio', 'radar', 'wired', 'jammed'] as const
export type LinkType = (typeof linkTypes)[number]

/**
 * A `text` element is a box whose height always follows its text. A `group` has no position or
 * style of its own: those belong to the elements inside it. A `section` is a named area that carries
 * its contents. A `note` is a comment for other people working on the drawing, left out of exports. `coverage` is what an antenna in the middle of its box reaches, pointing up before
 * it's rotated. A `freeform` is any other shape, drawn from its outline. Sections are never inside anything else. Pages and slides are sections of a fixed size.
 */
export const elementKinds = [...shapeKinds, 'freeform', 'text', 'image', 'symbol', 'coverage', 'note', 'table', 'arrow', 'group', 'section'] as const
export type ElementKind = (typeof elementKinds)[number]

export interface ElementStyle {
  /** A hex colour, or `transparent`. */
  readonly fill: string
  readonly stroke: string
  readonly strokeWidth: number
  readonly strokeStyle: 'solid' | 'dashed' | 'dotted'
  /** Only rectangles and images use this. */
  readonly cornerRadius: number
  /** How many sides a polygon has. */
  readonly sides: number
  /** Whether a polygon fills its box, with a flat side down. Older drawings have some that stand on a corner. */
  readonly standsFlat: boolean
  /** From 0 for a plain polygon to 0.95 for a thin-armed star. */
  readonly starDepth: number
  /** The angle that coverage spans, in degrees. 360 is all the way round. */
  readonly beamwidth: number
  /** How many evenly spaced ranges coverage shows. */
  readonly rings: number
  /** How coverage is filled in. */
  readonly pattern: 'plain' | 'hatched'
  /** From 0 to 1. */
  readonly opacity: number
  readonly fontFamily: string
  readonly fontSize: number
  readonly textColor: string
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly strikethrough: boolean
  /** Puts a bullet or a number before every paragraph. */
  readonly list: 'none' | 'bullet' | 'number'
  readonly align: 'left' | 'center' | 'right'
  readonly verticalAlign: 'top' | 'middle' | 'bottom'
  // These are only for arrows.
  readonly route: ArrowRoute
  /** What kind of connection the arrow stands for, which changes how its line looks. */
  readonly link: LinkType
  readonly startHead: ArrowHead
  readonly endHead: ArrowHead
}

export interface SceneElement extends ElementStyle {
  readonly id: ElementId
  readonly kind: ElementKind
  readonly name: string
  /** The container this element is in. */
  readonly parent: ElementId | null
  /** The layer set this belongs to, which can hide it. */
  readonly layerSet: string | null
  readonly locked: boolean
  readonly hidden: boolean
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** Degrees clockwise around the centre, from 0 up to 360. Arrows turn by moving their points. */
  readonly rotation: number
  readonly text: string
  /** The words in a table, row by row. Every row is equally long. Empty for everything else. */
  readonly cells: readonly (readonly string[])[]
  /** Whether a table's first row is a heading. */
  readonly hasHeader: boolean
  /** Which library symbol to draw. Its text is a caption underneath. */
  readonly symbol: string
  /** Whether the box of a symbol fits its drawing. It didn't in older drawings. */
  readonly hasTightBox: boolean
  /** The picture an image shows, stored alongside the drawing. */
  readonly asset: string | null
  /** That picture before its background was removed, so that parts can be brought back. */
  readonly uncut: string | null
  /**
   * The edge of a freeform, or of the part of an image that shows. An SVG path of M, L, C, Q and Z
   * commands, in fractions of the element's width and height. Empty means the whole box.
   */
  readonly outline: string
  /** The LaTeX that a freeform's outline was made from, so that it can be edited. Empty for everything else. */
  readonly equation: string
  /** The part of the picture that's shown, as fractions of its full size. If that's flipped, it's what is seen that counts. */
  readonly crop: Bounds
  /** Whether an image shows its picture mirrored. */
  readonly flipX: boolean
  readonly flipY: boolean
  /** The fixed size of a page or slide. A `free` section can be any size. */
  readonly format: PageFormat | 'free'
  /** The classification of a section, if it isn't simply that of the drawing. */
  readonly marking: Marking | null
  /** Whether this section is a master, whose contents appear on the pages that use it. */
  readonly isMaster: boolean
  /** Whether a drawn line came from the highlighter, which never has a fill. */
  readonly isHighlight: boolean
  /** The master a page uses. Ignored if that section is gone or is no longer a master. */
  readonly master: ElementId | null
  /** An arrow's start, bends and end. Empty for everything else. */
  readonly points: readonly Point[]
  /**
   * The direction of the first stretch of a square-cornered arrow that was shaped by hand, where every
   * bend holds one stretch in place. Null if it finds its own way, passing through its bends.
   */
  readonly squareFrom: 'x' | 'y' | null
  /** The line an arrow is drawn along, worked out from its points, route and attachments. */
  readonly path: readonly Point[]
  readonly startAttachment: Attachment | null
  readonly endAttachment: Attachment | null
}

/** Sizes that pages can have, in pixels at 96 to the inch, as on paper. */
export const pageFormats = {
  slide: { label: 'Slide (16:9)', width: 1280, height: 720 },
  'a4-portrait': { label: 'A4 portrait', width: 794, height: 1123 },
  'a4-landscape': { label: 'A4 landscape', width: 1123, height: 794 },
  'letter-portrait': { label: 'Letter portrait', width: 816, height: 1056 },
  'letter-landscape': { label: 'Letter landscape', width: 1056, height: 816 }
} as const
export type PageFormat = keyof typeof pageFormats

/** The kind only ever changes from one shape to another. */
export type ElementPatch = Partial<Omit<SceneElement, 'id'>>

export interface Scene {
  readonly elements: Readonly<Record<ElementId, SceneElement>>
  /** Back to front. */
  readonly order: readonly ElementId[]
  readonly settings: Settings
}

export type Operation =
  | { readonly type: 'add'; readonly element: SceneElement; readonly index: number }
  | { readonly type: 'remove'; readonly id: ElementId }
  | { readonly type: 'reorder'; readonly id: ElementId; readonly index: number }
  | { readonly type: 'update'; readonly id: ElementId; readonly patch: ElementPatch }
  | { readonly type: 'settings'; readonly patch: Partial<Settings> }
  | { readonly type: 'replace'; readonly scene: Scene }

export const emptyScene: Scene = { elements: {}, order: [], settings: defaultSettings }

/** Whether this is an ordinary shape, which can become another one. */
export const isShape = ({ kind, equation }: SceneElement): boolean => !equation && (shapeKinds as readonly ElementKind[]).includes(kind)

export function elementsInOrder(scene: Scene): SceneElement[] {
  return scene.order.map((id) => getElement(scene, id))
}

function getElement(scene: Scene, id: ElementId): SceneElement {
  const element = scene.elements[id]
  if (!element) throw new Error(`No element with ID ${id}`)
  return element
}

/** Applies one operation and returns the new scene with the operation that reverses it. */
export function applyOperation(scene: Scene, operation: Operation): { scene: Scene; inverse: Operation } {
  switch (operation.type) {
    case 'add': {
      const { element, index } = operation
      if (scene.elements[element.id]) throw new Error(`Element ${element.id} already exists`)
      return {
        scene: {
          ...scene,
          elements: { ...scene.elements, [element.id]: element },
          order: scene.order.toSpliced(index, 0, element.id)
        },
        inverse: { type: 'remove', id: element.id }
      }
    }
    case 'remove': {
      const element = getElement(scene, operation.id)
      const index = scene.order.indexOf(operation.id)
      const elements = { ...scene.elements }
      delete elements[operation.id]
      return {
        scene: { ...scene, elements, order: scene.order.toSpliced(index, 1) },
        inverse: { type: 'add', element, index }
      }
    }
    case 'reorder': {
      const { id, index } = operation
      const previous = scene.order.indexOf(getElement(scene, id).id)
      return {
        scene: { ...scene, order: scene.order.toSpliced(previous, 1).toSpliced(index, 0, id) },
        inverse: { type: 'reorder', id, index: previous }
      }
    }
    case 'replace':
      return { scene: operation.scene, inverse: { type: 'replace', scene } }
    case 'settings': {
      const previous = Object.fromEntries(
        Object.keys(operation.patch).map((key) => [key, scene.settings[key as keyof Settings]])
      ) as Partial<Settings>
      return {
        scene: { ...scene, settings: { ...scene.settings, ...operation.patch } },
        inverse: { type: 'settings', patch: previous }
      }
    }
    case 'update': {
      const element = getElement(scene, operation.id)
      const previous = Object.fromEntries(
        Object.keys(operation.patch).map((key) => [key, element[key as keyof ElementPatch]])
      ) as ElementPatch
      return {
        scene: { ...scene, elements: { ...scene.elements, [element.id]: { ...element, ...operation.patch } } },
        inverse: { type: 'update', id: element.id, patch: previous }
      }
    }
  }
}

/** Applies operations in order. The returned inverses are already in the order needed to undo them. */
export function applyOperations(
  scene: Scene,
  operations: readonly Operation[]
): { scene: Scene; inverses: Operation[] } {
  const inverses: Operation[] = []
  for (const operation of operations) {
    const result = applyOperation(scene, operation)
    scene = result.scene
    inverses.unshift(result.inverse)
  }
  return { scene, inverses }
}
