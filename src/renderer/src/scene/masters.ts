import { createElement } from './defaults'
import type { Point } from './geometry'
import type { Scene, SceneElement } from './model'
import { isHidden, movablesIn, visibleElements } from './tree'

/** The words in a master page that are filled in on every page. */
export const masterFields = ['{page}', '{pages}', '{title}'] as const

const isPage = (e: SceneElement) => e.kind === 'section' && !e.isMaster

/** The pages of a drawing, without the masters behind them. */
export const pagesIn = (scene: Scene): SceneElement[] => visibleElements(scene).filter(isPage)

export const mastersIn = (scene: Scene): SceneElement[] =>
  scene.order.map((id) => scene.elements[id]!).filter((e) => e.kind === 'section' && e.isMaster)

/** What a page shows from its master, moved into place and with page numbers filled in. */
export function masterContents(scene: Scene, page: SceneElement): SceneElement[] {
  const master = page.master ? scene.elements[page.master] : undefined
  if (!isPage(page) || master?.kind !== 'section' || !master.isMaster) return []
  const pages = pagesIn(scene)
  const values: Record<string, string> = {
    '{page}': String(pages.findIndex((other) => other.id === page.id) + 1),
    '{pages}': String(pages.length),
    '{title}': page.name
  }
  const shift = (p: Point) => ({ x: p.x + page.x - master.x, y: p.y + page.y - master.y })
  return movablesIn(scene, [master.id])
    .filter((e) => e.id !== master.id && !isHidden(scene, e.id))
    .map((e) => ({
      ...e,
      ...shift(e),
      id: `${page.id}/${e.id}`,
      points: e.points.map(shift),
      path: e.path.map(shift),
      text: e.text.replace(/\{(?:page|pages|title)\}/g, (field) => values[field]!)
    }))
}

/** Puts what comes from masters behind the contents of each page. */
export const withMasters = (scene: Scene, elements: readonly SceneElement[]): SceneElement[] =>
  elements.flatMap((e) => (e.kind === 'section' ? [e, ...masterContents(scene, e)] : [e]))

/** A master to start from, with a title, a line under it and page numbers. */
export function createMaster(name: string, page: Pick<SceneElement, 'width' | 'height' | 'format'>, at: Point): SceneElement[] {
  const { width, height, format } = page
  const master = { ...createElement('section', { ...at, width, height }, name), format, isMaster: true }
  const margin = Math.round(Math.min(width, height) * 0.07)
  const inside = { parent: master.id, layerSet: null }
  const title = {
    ...createElement('text', { x: at.x + margin, y: at.y + margin, width: width - margin * 2, height: 44 }, 'Title'),
    ...inside,
    text: '{title}',
    fontSize: 36,
    bold: true,
    textColor: '#084A79'
  }
  const rule = {
    ...createElement('rectangle', { x: at.x + margin, y: at.y + margin + 50, width: width - margin * 2, height: 3 }, 'Line'),
    ...inside,
    fill: '#084A79',
    strokeWidth: 0
  }
  const number = {
    ...createElement('text', { x: at.x + width - margin - 160, y: at.y + height - margin - 12, width: 160, height: 22 }, 'Page number'),
    ...inside,
    text: '{page} / {pages}',
    fontSize: 18,
    align: 'right' as const
  }
  return [master, title, rule, number]
}
