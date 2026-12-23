import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { centreOf, rotatePoint } from '../../src/renderer/src/scene/geometry'
import { boxes } from '../../src/renderer/src/library/boxes'
import { colourArt, libraryItems, searchLibrary, symbolArt } from '../../src/renderer/src/library/library'
import { affiliations, militaryArt, militaryGroups, militaryId, militaryName } from '../../src/renderer/src/library/military'
import { elementsInOrder } from '../../src/renderer/src/scene/model'
import { parseElements } from '../../src/renderer/src/scene/validate'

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

it('knows the box of every drawing', () => {
  expect(Object.keys(boxes).sort()).toEqual(libraryItems.map((item) => item.id).sort())
  const editor = new Editor()
  editor.addSymbol('radio/radar-screen', { x: 0, y: 0 })
  const [radar] = elementsInOrder(editor.getState().scene)
  expect(radar!.width).toBeCloseTo(radar!.height)
})

it('fits the boxes of symbols in older drawings, without moving what they show', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/dipole')
  const [made] = elementsInOrder(editor.getState().scene)
  // From when the box was a square of 106 around a drawing of 100.
  for (const rotation of [0, 30]) {
    const old = { ...made!, x: 100, y: 200, width: 212, height: 212, rotation, hasTightBox: undefined }
    const [now] = parseElements([old])
    expect(now).toMatchObject({ width: 176, height: 143, rotation })
    const corner = rotatePoint({ x: 100 + (6 + 3) * 2, y: 200 + (23.5 + 3) * 2 }, centreOf(old), rotation)
    const same = rotatePoint({ x: now!.x, y: now!.y }, centreOf(now!), rotation)
    expect(same.x).toBeCloseTo(corner.x)
    expect(same.y).toBeCloseTo(corner.y)
    // Only once.
    expect(parseElements([now])).toEqual([now])
  }
  const military = { ...made!, symbol: 'military/SFGPUCI--------', hasTightBox: undefined }
  expect(parseElements([military])[0]).toMatchObject({ x: made!.x, width: made!.width })
})
