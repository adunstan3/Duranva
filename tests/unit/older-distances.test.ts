import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

const path = [{ x: 0, y: 0 }, { x: 30, y: 40 }]
const arrow = { ...createElement('arrow', { x: 0, y: 0, width: 30, height: 40 }, 'Arrow 1'), points: path, path, text: 'Link', showDistance: true }
const rings = { ...createElement('coverage', { x: 0, y: 0, width: 100, height: 100 }, 'Range rings'), text: '', showDistance: true }

/** Opens a drawing from when there was a map scale, and saves it. */
function reopen(scale: unknown, elements: unknown[]) {
  const versions = [{ id: 'v', name: 'First', time: 1, elements, settings: { scale } }]
  const content = { format: 'duranva', version: 1, settings: { scale, versions }, elements }
  const scene = decodeDrawing(zipSync({ 'document.json': strToU8(JSON.stringify(content)) }))
  return { scene, saved: strFromU8(unzipSync(encodeDrawing(scene))['document.json']!) }
}

it('turns a distance that showed on an arrow into text, also in saved versions', () => {
  const { scene, saved } = reopen({ perPixel: 0.05, unit: 'km' }, [arrow, rings, { ...arrow, id: 'other', showDistance: false }])
  expect(elementsInOrder(scene).map((e) => e.text)).toEqual(['Link\n2.5 km', '', 'Link'])
  expect(scene.settings.versions[0]!.elements[0]!.text).toBe('Link\n2.5 km')
  expect(saved).not.toMatch(/showDistance|perPixel/)
  // Only once.
  expect(elementsInOrder(decodeDrawing(encodeDrawing(scene)))[0]!.text).toBe('Link\n2.5 km')
})

it('leaves the text alone without a sensible scale', () => {
  for (const bad of [null, 5, { perPixel: 0, unit: 'km' }, { perPixel: 1, unit: 'toString' }, { perPixel: '1', unit: 'km' }]) {
    expect(elementsInOrder(reopen(bad, [arrow]).scene)[0]!.text).toBe('Link')
  }
  const damaged = { ...arrow, path: [null, 'x'] }
  expect(elementsInOrder(reopen({ perPixel: 1, unit: 'km' }, [damaged]).scene)[0]!.text).toBe('Link')
})
