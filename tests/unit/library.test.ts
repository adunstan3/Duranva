import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { colourArt, libraryItems, searchLibrary, symbolArt } from '../../src/renderer/src/library/library'
import { affiliations, militaryArt, militaryGroups, militaryId, militaryName } from '../../src/renderer/src/library/military'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

it('has a drawing for everything, under names that are never reused', () => {
  expect(new Set(libraryItems.map((item) => item.id)).size).toBe(libraryItems.length)
  for (const { id, art } of libraryItems) {
    expect(art.length, id).toBeGreaterThan(10)
    expect(art, id).not.toMatch(/NaN|undefined|<svg/)
  }
})

it('has a valid military symbol for every entry and side', () => {
  for (const entry of Object.values(militaryGroups).flat()) {
    for (const side of Object.keys(affiliations) as (keyof typeof affiliations)[]) {
      const id = militaryId(entry, side, '-F')
      expect(militaryArt(id), `${entry[0]} ${id}`).not.toBeNull()
      expect(militaryName(id)).toBe(entry[0])
    }
  }
})

it('ignores symbol names it does not know', () => {
  for (const id of ['', 'antenna/none', 'military/<script>', 'military/SFGPUCI']) expect(symbolArt(id)).toBeNull()
})

it('finds symbols by what they are for', () => {
  expect(searchLibrary('wideband anten').map((i) => i.name)).toContain('Discone')
  expect(searchLibrary('uav').map((i) => i.name)).toEqual(['Fixed-wing drone', 'Quadcopter'])
  expect(searchLibrary('zzz')).toEqual([])
})

it('recolours, and numbers symbols by name', () => {
  expect(colourArt('<path stroke="%STROKE%" fill="%FILL%"/>', '#111111', 'transparent')).toBe('<path stroke="#111111" fill="none"/>')
  const editor = new Editor()
  editor.addSymbol('antenna/yagi')
  editor.duplicateSelection()
  expect(elementsInOrder(editor.getState().scene).map((e) => e.name)).toEqual(['Yagi 1', 'Yagi 2'])
})

it('draws the SUV without its loose spare wheel', () => {
  const { body } = symbolArt('icon/car-suv')!
  expect(body).toContain('M3 9h14')
  expect(body).not.toContain('M2 7v4')
})
