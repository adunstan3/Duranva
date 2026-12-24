import { describe, expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { resizePatches, rotatePatches } from '../../src/renderer/src/editor/transform'
import { boundsOf, centreOf, unionBounds, type Bounds, type Point } from '../../src/renderer/src/scene/geometry'
import { elementsInOrder, type SceneElement } from '../../src/renderer/src/scene/model'

const names = (editor: Editor) =>
  elementsInOrder(editor.getState().scene)
    .filter((e) => e.kind === 'text')
    .map((e) => e.text)

it('lists each kind of symbol once and updates in place', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.addSymbol('antenna/yagi', { x: 200, y: 0 })
  expect(editor.addLegend()).toBe(true)
  expect(names(editor)).toEqual(['Legend', 'Yagi'])
  editor.addSymbol('antenna/loop', { x: 400, y: 0 })
  editor.addLegend()
  expect(names(editor)).toEqual(['Legend', 'Loop', 'Yagi'])
  const groups = elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'group')
  expect(groups).toHaveLength(1)
  editor.undo()
  expect(names(editor)).toEqual(['Legend', 'Yagi'])
})

it('brings a legend into view only when it is out of sight', () => {
  const editor = new Editor()
  editor.setView({ width: 800, height: 600 })
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.centreOn({ x: 100, y: 0 })
  const before = editor.getState().camera
  editor.addLegend()
  expect(editor.getState().camera).toEqual(before)

  editor.undo()
  editor.centreOn({ x: -3000, y: 2000 })
  const { zoom } = editor.getState().camera
  editor.addLegend()
  const { camera, scene } = editor.getState()
  expect(camera.zoom).toBe(zoom)
  const middle = centreOf(unionBounds(elementsInOrder(scene).filter((e) => e.kind === 'text' || e.name === 'Background').map(boundsOf))!)
  expect(camera.x + 400 / zoom).toBeCloseTo(middle.x)
  expect(camera.y + 300 / zoom).toBeCloseTo(middle.y)
})

it('does nothing when there is nothing to explain', () => {
  const editor = new Editor()
  expect(editor.addLegend()).toBe(false)
  expect(editor.getState().scene.order).toHaveLength(0)
})

const partsOf = (editor: Editor): SceneElement[] => {
  const all = elementsInOrder(editor.getState().scene)
  const group = all.find((e) => e.kind === 'group')!
  return all.filter((e) => e.parent === group.id)
}
const part = (editor: Editor, name: string) => partsOf(editor).find((e) => e.kind !== 'symbol' && e.name === name)!
const round = (e: Bounds) => [e.x, e.y, e.width, e.height].map((n) => Math.round(n * 100) / 100)
const change = (editor: Editor, patches: Parameters<Editor['setPreview']>[0]) => {
  editor.setPreview(patches)
  editor.commitPreview()
}
const drag = (editor: Editor, by: Point, keepAspect: boolean) => {
  const parts = partsOf(editor)
  change(editor, resizePatches(parts, unionBounds(parts.map(boundsOf))!, 'se', by, keepAspect))
}
function withLegend(): Editor {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.addLegend()
  return editor
}

it('keeps the size it was scaled to, and gets taller for a new item', () => {
  for (const [by, keepAspect] of [[{ x: 300, y: 300 }, true], [{ x: 200, y: 0 }, false], [{ x: 0, y: 150 }, false]] as const) {
    const editor = withLegend()
    drag(editor, by, keepAspect)
    const before = partsOf(editor).map((e) => [e.name, e.fontSize, ...round(e).slice(0, 2)])
    const box = part(editor, 'Background')
    // Nothing new, so nothing moves.
    editor.addLegend()
    expect(partsOf(editor).map((e) => [e.name, e.fontSize, ...round(e).slice(0, 2)])).toEqual(before)
    const same = part(editor, 'Background')
    expect([same.x, same.y, same.height].map(Math.round)).toEqual([box.x, box.y, box.height].map(Math.round))
    // Stretching only downwards makes the letters too big for the frame, so that gets wider.
    if (by.x > 0) expect(same.width).toBeCloseTo(box.width)
    else expect(same.width).toBeGreaterThan(box.width)

    editor.addSymbol('antenna/loop', { x: 900, y: 900 })
    editor.addLegend()
    const grown = part(editor, 'Background')
    const scale = part(editor, 'Yagi').fontSize / 16
    expect(round(grown).slice(0, 3)).toEqual(round(same).slice(0, 3))
    expect(grown.height).toBeCloseTo(box.height + 42 * scale, 1)
    expect(part(editor, 'Loop').fontSize).toBeCloseTo(part(editor, 'Yagi').fontSize)
  }
})

it('gets wider only for a name that does not fit', () => {
  const editor = withLegend()
  drag(editor, { x: 150, y: 150 }, true)
  const box = part(editor, 'Background')
  editor.addSymbol('antenna/log-periodic', { x: 900, y: 900 })
  editor.addLegend()
  const grown = part(editor, 'Background')
  expect(grown.x).toBeCloseTo(box.x)
  expect(grown.width).toBeGreaterThan(box.width)
  for (const e of partsOf(editor)) expect(e.x + e.width).toBeLessThanOrEqual(grown.x + grown.width)
})

it('keeps its colours, title and rotation', () => {
  const editor = withLegend()
  change(editor, { [part(editor, 'Background').id]: { fill: '#C1D2DE' }, [part(editor, 'Legend').id]: { text: 'Legend of the site', width: 200 }, [part(editor, 'Yagi').id]: { textColor: '#D32F2F' } })
  const parts = partsOf(editor)
  change(editor, rotatePatches(parts, centreOf(part(editor, 'Background')), 90))
  // The box of the title fits its new words more tightly.
  const places = () => partsOf(editor).filter((e) => e.name !== 'Legend' && e.name !== 'Background').map((e) => [e.name, e.rotation, ...round(e)])
  const before = places()
  editor.addLegend()
  expect(places()).toEqual(before)
  expect(part(editor, 'Background').fill).toBe('#C1D2DE')
  expect(part(editor, 'Legend').text).toBe('Legend of the site')
  editor.addSymbol('antenna/loop', { x: 900, y: 900 })
  editor.addLegend()
  expect(part(editor, 'Loop')).toMatchObject({ textColor: '#D32F2F', rotation: 90 })
})

describe('in a section', () => {
  const labels = (editor: Editor, legend: string) => elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'text' && e.parent === legend).map((e) => e.text)
  const legends = (editor: Editor) => elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'group' && e.name === 'Legend')
  /** A yagi in a section, and a loop outside of it. */
  function drawing() {
    const editor = new Editor()
    editor.addShape('section', { x: 0, y: 0, width: 1000, height: 800 })
    const section = editor.getState().selection[0]!
    editor.addSymbol('antenna/yagi', { x: 700, y: 400 })
    const yagi = editor.getState().selection[0]!
    expect(editor.getState().scene.elements[yagi]!.parent).toBe(section)
    editor.addSymbol('antenna/loop', { x: 2000, y: 400 })
    return { editor, section, yagi, loop: editor.getState().selection[0]! }
  }

  it('explains only what is in there, and the whole drawing outside', () => {
    const { editor, section, yagi, loop } = drawing()
    editor.select([yagi])
    editor.addLegend()
    const [inside] = legends(editor)
    expect(inside!.parent).toBe(section)
    expect(labels(editor, inside!.id)).toEqual(['Legend', 'Yagi'])

    // The one in the section is left alone, and what's in it isn't explained again.
    editor.select([loop])
    editor.addLegend()
    expect(legends(editor).map((e) => [e.parent, ...labels(editor, e.id)])).toEqual([[section, 'Legend', 'Yagi'], [null, 'Legend', 'Loop', 'Yagi']])
  })

  it('updates each one for its own place when nothing is selected', () => {
    const { editor, section, yagi, loop } = drawing()
    for (const id of [yagi, loop]) {
      editor.select([id])
      editor.addLegend()
    }
    editor.addSymbol('antenna/parabolic-dish', { x: 700, y: 600 })
    editor.select([])
    editor.addLegend()
    const all = legends(editor)
    expect(all.map((e) => e.parent)).toEqual([section, null])
    expect(all.map((e) => labels(editor, e.id).length)).toEqual([3, 4])
    editor.undo()
    expect(legends(editor).map((e) => labels(editor, e.id).length)).toEqual([2, 3])
  })

  it('changes along when it is moved in or out', () => {
    const { editor, section } = drawing()
    editor.addLegend()
    const [outside] = legends(editor)
    expect(labels(editor, outside!.id)).toEqual(['Legend', 'Loop', 'Yagi'])
    const box = unionBounds(elementsInOrder(editor.getState().scene).filter((e) => e.parent === outside!.id).map(boundsOf))!
    editor.moveSelection({ x: 100 - box.x, y: 100 - box.y })
    const [inside] = legends(editor)
    expect(inside!.parent).toBe(section)
    expect(labels(editor, inside!.id)).toEqual(['Legend', 'Yagi'])
    expect(editor.getState().selection).toEqual([inside!.id])
    // One step to undo.
    editor.undo()
    expect(labels(editor, legends(editor)[0]!.id)).toEqual(['Legend', 'Loop', 'Yagi'])
    expect(legends(editor)[0]!.parent).toBe(null)
    editor.redo()
    expect(labels(editor, legends(editor)[0]!.id)).toEqual(['Legend', 'Yagi'])
    editor.select([legends(editor)[0]!.id])
    editor.moveSelection({ x: 3000, y: 0 })
    expect(labels(editor, legends(editor)[0]!.id)).toEqual(['Legend', 'Loop', 'Yagi'])
  })
})
