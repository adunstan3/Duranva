import { describe, expect, it } from 'vitest'
import { addAsset, detectType, getAsset } from '../../src/renderer/src/document/assets'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { dragCrop, fullImageBounds, resetCrop, slideImage } from '../../src/renderer/src/images/crop'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { centreOf, rotatePoint } from '../../src/renderer/src/scene/geometry'
import type { SceneElement } from '../../src/renderer/src/scene/model'

const bytes = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)))
const image: SceneElement = createElement('image', { x: 0, y: 0, width: 400, height: 200 })

it('recognises images by what is in them', () => {
  expect(detectType(bytes('\x89PNG\r\n'))).toBe('image/png')
  expect(detectType(bytes('RIFF1234WEBP'))).toBe('image/webp')
  expect(detectType(bytes('<?xml version="1.0"?><svg xmlns="x">'))).toBe('image/svg+xml')
  expect(detectType(bytes('<html>'))).toBeNull()
  expect(detectType(bytes('MZ'))).toBeNull()
})

it('stores each picture once inside the drawing', async () => {
  const asset = (await addAsset(bytes('\x89PNG one')))!
  expect(await addAsset(bytes('\x89PNG one'))).toBe(asset)
  const editor = new Editor()
  editor.setView({ width: 1000, height: 800 })
  editor.addImages([
    { asset, name: 'Mast', width: 100, height: 50 },
    { asset, name: '', width: 100, height: 50 }
  ])
  const { scene } = editor.getState()
  expect(scene.order.map((id) => scene.elements[id]!.name)).toEqual(['Mast', 'Image 1'])
  expect(decodeDrawing(encodeDrawing(scene))).toEqual(scene)
  expect(getAsset(asset)!.bytes).toEqual(bytes('\x89PNG one'))
})

describe('cropping', () => {
  it('hides an edge without moving the picture, and undoes completely', () => {
    const cropped = { ...image, ...dragCrop(image, 'w', { x: 100, y: 0 }) }
    expect(cropped).toMatchObject({ x: 100, width: 300, crop: { x: 0.25, y: 0, width: 0.75, height: 1 } })
    expect(fullImageBounds(cropped)).toEqual({ x: 0, y: 0, width: 400, height: 200 })
    expect(resetCrop(cropped)).toMatchObject({ x: 0, y: 0, width: 400, height: 200, crop: image.crop })
  })

  it('stops at the edges of the picture', () => {
    expect(dragCrop(image, 'se', { x: 500, y: 500 })).toMatchObject({ width: 400, height: 200 })
    expect(dragCrop(image, 'nw', { x: -50, y: 900 })).toMatchObject({ x: 0, width: 400, height: 4 })
  })

  it('slides the picture behind the frame, but never past its edge', () => {
    const cropped = { ...image, ...dragCrop(image, 'e', { x: -200, y: 0 }) }
    expect(slideImage(cropped, { x: -100, y: 0 }).crop!.x).toBeCloseTo(0.25)
    expect(slideImage(cropped, { x: -900, y: 0 }).crop!.x).toBeCloseTo(0.5)
    expect(slideImage(cropped, { x: 50, y: 50 }).crop).toMatchObject({ x: 0, y: 0 })
  })

  it('keeps the other edge in place when turned', () => {
    const turned = { ...image, rotation: 90 }
    const cropped = { ...turned, ...dragCrop(turned, 'e', { x: 0, y: -100 }) }
    expect(cropped.width).toBeCloseTo(300)
    const leftEdge = (e: SceneElement) => rotatePoint({ x: e.x, y: e.y + e.height / 2 }, centreOf(e), e.rotation)
    expect(leftEdge(cropped).y).toBeCloseTo(leftEdge(turned).y)
  })
})
