import { describe, expect, it } from 'vitest'
import { drawLink } from '../../src/renderer/src/arrows/links'
import { Editor } from '../../src/renderer/src/editor/editor'
import { resizePatches } from '../../src/renderer/src/editor/transform'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder, linkTypes } from '../../src/renderer/src/scene/model'
import { coveragePaths, outlineOf } from '../../src/renderer/src/scene/outline'
import { presetItems, presets } from '../../src/renderer/src/library/presets'

const coverage = (patch = {}) => ({ ...createElement('coverage', { x: 0, y: 0, width: 200, height: 200 }), ...patch })

describe('coverage', () => {
  it('spans its beam around the direction it points in', () => {
    const outline = outlineOf(coverage({ beamwidth: 90, rotation: 90 }))
    expect(outline[0]).toEqual({ x: 100, y: 100 })
    const xs = outline.map((p) => p.x)
    expect(Math.min(...xs)).toBeCloseTo(100)
    expect(Math.max(...xs)).toBeCloseTo(200)
  })
  it('draws a ring for every range but the last, which is the edge', () => {
    expect(coveragePaths(coverage({ rings: 4 })).rings.match(/M/g)).toHaveLength(3)
    expect(coveragePaths(coverage()).rings).toBe('')
  })
  it('keeps the antenna in place when resized', () => {
    const element = coverage()
    const patch = resizePatches([element], element, 'se', { x: 50, y: 50 }, true)[element.id]
    expect(patch).toMatchObject({ x: -50, y: -50, width: 300, height: 300 })
  })
  it('goes behind what is already there, and undoes in one step', () => {
    const editor = new Editor()
    editor.addPage('slide')
    editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
    editor.addSymbol('coverage/beam', { x: 0, y: 0 })
    const names = () => elementsInOrder(editor.getState().scene).map((e) => e.name)
    expect(names()).toEqual(['Section 1', 'Antenna beam 1', 'Yagi 1'])
    editor.undo()
    expect(names()).toEqual(['Section 1', 'Yagi 1'])
    editor.redo()
    expect(names()).toEqual(['Section 1', 'Antenna beam 1', 'Yagi 1'])
  })
})

describe('link lines', () => {
  it('start and end where the arrow does, whatever their style', () => {
    const path = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }]
    for (const link of linkTypes.filter((l) => l !== 'wired')) {
      const [stroke] = drawLink(link, path, 3)
      expect(stroke![0]).toEqual({ x: 0, y: 0 })
      expect(stroke!.at(-1)).toEqual({ x: 200, y: 100 })
    }
    expect(drawLink('wired', path, 3)).toHaveLength(2)
  })
  it('flow round corners without kinks', () => {
    const paths = [
      [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 150 }],
      [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 60, y: 90 }],
      [{ x: 0, y: 0 }, { x: 87, y: 20 }, { x: 130, y: 110 }, { x: 240, y: 60 }]
    ]
    for (const path of paths) {
      const [wave] = drawLink('radar', path, 3)
      const turns = wave!.slice(2, -2).map((p, i) => {
        const [before, after] = [wave![i + 1]!, wave![i + 3]!]
        const turn = Math.atan2(after.y - p.y, after.x - p.x) - Math.atan2(p.y - before.y, p.x - before.x)
        return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
      })
      expect(Math.max(...turns)).toBeLessThan(0.8)
    }
  })
  it('copes with an arrow that has no length', () => {
    for (const link of linkTypes) expect(drawLink(link, [{ x: 5, y: 5 }, { x: 5, y: 5 }], 3).flat()).not.toHaveLength(0)
  })
})

it('has a preset for every coverage and link item', () => {
  for (const { id } of presetItems) expect(presets[id]).toBeDefined()
})
