import { boundsOf, boundsOfPoints, centreOf, rotatePoint, unionBounds, type Bounds } from '../scene/geometry'
import type { ElementId, Scene, SceneElement } from '../scene/model'
import { mastersIn, pagesIn, withMasters } from '../scene/masters'
import { isHidden, movablesIn, sectionsFirst, withDescendants } from '../scene/tree'
import { bandHeight, type Marking } from '../scene/settings'
import { markableSections, markingOf } from '../scene/marking'
import { layoutText } from '../text/layout'

/** One picture or page to export. */
export interface ExportTarget {
  readonly name: string
  readonly bounds: Bounds
  readonly elements: readonly SceneElement[]
  readonly marking: Marking | null
}

const grow = ({ x, y, width, height }: Bounds, by: number): Bounds => ({
  x: x - by,
  y: y - by,
  width: width + by * 2,
  height: height + by * 2
})

/** A symbol with room for the half of its lines that is outside its box. */
export const symbolArea = (symbol: SceneElement): Bounds => grow(symbol, symbol.strokeWidth / 2)

/** Everything that's drawn, including borders, arrowheads and text that overflows. */
export function visualBounds(element: SceneElement): Bounds {
  const { kind, strokeWidth, rotation, text } = element
  const margin = kind === 'arrow' ? 3 + strokeWidth * 2 : strokeWidth / 2
  const shape = grow(boundsOf(element), margin)
  if (!text) return shape
  const { x, y, width, height } = layoutText(element).box
  const corners = [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height }
  ]
  const words = boundsOfPoints(corners.map((corner) => rotatePoint(corner, centreOf(element), rotation)))
  return unionBounds(kind === 'arrow' || kind === 'symbol' ? [shape, words] : [shape, { ...words, x: shape.x, width: shape.width }])!
}

/** Notes are for people working on the drawing, so they only show when asked for. */
const isShown = (scene: Scene, notes: boolean) => (e: SceneElement) => (notes || e.kind !== 'note') && !isHidden(scene, e.id)

function pageTarget(scene: Scene, section: SceneElement, notes: boolean, banners: boolean): ExportTarget {
  const { x, y, width, height, name } = section
  const elements = withMasters(scene, movablesIn(scene, [section.id]).filter(isShown(scene, notes)))
  const marking = banners ? markingOf(section, scene.settings) : null
  return { name, bounds: { x, y, width, height }, elements, marking }
}

export function pageTargets(scene: Scene, ids?: readonly ElementId[], notes = false, banners = true): ExportTarget[] {
  return pagesIn(scene)
    .filter((page) => !ids || ids.includes(page.id))
    .map((page) => pageTarget(scene, page, notes, banners))
}

/** A single picture of the given elements, or of the whole canvas. */
export function pictureTarget(scene: Scene, name: string, ids?: readonly ElementId[], notes = false, banners = true): ExportTarget | null {
  // Masters are only for editing, so a picture of everything leaves them out.
  const masters = new Set(ids ? [] : withDescendants(scene, mastersIn(scene).map((e) => e.id)))
  const wanted = movablesIn(scene, ids ?? scene.order).filter(isShown(scene, notes)).filter((e) => !masters.has(e.id))
  const elements = withMasters(scene, sectionsFirst(wanted))
  const bounds = unionBounds(elements.map(visualBounds))
  if (!bounds) return null
  // Whole pixels keep edges sharp.
  const [x, y] = [Math.floor(bounds.x), Math.floor(bounds.y)]
  const width = Math.max(1, Math.ceil(bounds.x + bounds.width) - x)
  const height = Math.max(1, Math.ceil(bounds.y + bounds.height) - y)
  // Something from a single section has the classification of that section.
  const owner = markableSections(scene).find((section) => {
    const inside = new Set(withDescendants(scene, [section.id]))
    return wanted.every((e) => inside.has(e.id))
  })
  const marking = !banners ? null : owner ? markingOf(owner, scene.settings) : scene.settings.marking
  const tight = { x, y, width, height }
  // A section that is the whole picture keeps its shape: its bands go inside, as they do on the canvas.
  const isSection = elements.some((e) => e.kind === 'section' && e.x === x && e.y === y && e.width === width && e.height === height)
  if (!marking || isSection) return { name, bounds: tight, elements, marking }
  // Room for the bands, so they never cover the drawing.
  const band = Math.ceil(bandHeight({ width, height: height * 1.1 }))
  return { name, bounds: { ...tight, y: y - band, height: height + band * 2 }, elements, marking }
}
