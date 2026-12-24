import { describe, expect, it } from 'vitest'
import { addAsset, detectType, getAsset } from '../../src/renderer/src/document/assets'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { dragCrop, dragEdge, fullImageBounds, slideImage } from '../../src/renderer/src/images/crop'
import { flipPatch, flipTransform } from '../../src/renderer/src/images/flip'
import { documentOf, picturesOf } from '../../src/renderer/src/live/change'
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

it('keeps what a picture was before its background went, in the file and on the server', async () => {
  const [asset, uncut] = [(await addAsset(bytes('\x89PNG cut')))!, (await addAsset(bytes('\x89PNG whole')))!]
  const editor = new Editor()
  editor.addImages([{ asset: uncut, name: 'Mast', width: 100, height: 50 }])
  const [id] = editor.getState().scene.order
  editor.replaceImage(id!, asset, uncut)
  const { scene } = editor.getState()
  const found: string[] = []
  expect(decodeDrawing(encodeDrawing(scene), { onPicture: (picture) => void found.push(picture) })).toEqual(scene)
  expect(new Set(found)).toEqual(new Set([asset, uncut]))
  expect(new Set(picturesOf(documentOf(scene)))).toEqual(new Set([asset, uncut]))
})

describe('cropping', () => {
  it('hides an edge without moving the picture', () => {
    const cropped = { ...image, ...dragCrop(image, 'w', { x: 100, y: 0 }) }
    expect(cropped).toMatchObject({ x: 100, width: 300, crop: { x: 0.25, y: 0, width: 0.75, height: 1 } })
    expect(fullImageBounds(cropped)).toEqual({ x: 0, y: 0, width: 400, height: 200 })
  })

  it('brings back what an edge cropped, and stretches past the picture', () => {
    const cropped = { ...image, ...dragEdge(image, 'w', { x: 100, y: 0 }, 10) }
    expect(cropped).toMatchObject({ x: 100, width: 300, crop: { x: 0.25, width: 0.75 } })
    // A little too far still stops at the edge.
    expect(dragEdge(cropped, 'w', { x: -108, y: 0 }, 10)).toMatchObject({ x: 0, width: 400, height: 200, crop: image.crop })
    expect(dragEdge(cropped, 'w', { x: -160, y: 0 }, 10)).toMatchObject({ x: -50, width: 450, height: 200, crop: image.crop })
    expect(dragEdge(image, 's', { x: 0, y: 60 }, 10)).toMatchObject({ y: 0, width: 400, height: 250, crop: image.crop })
    // Stretching one side leaves the other side cropped.
    expect(dragEdge(cropped, 'e', { x: 70, y: 0 }, 10)).toMatchObject({ x: 100, width: 360, crop: { x: 0.25, width: 0.75 } })
  })

  it('stretches a turned picture without moving its other edge', () => {
    const turned = { ...image, rotation: 90 }
    const stretched = { ...turned, ...dragEdge(turned, 'e', { x: 0, y: 110 }, 10) }
    expect(stretched.width).toBeCloseTo(500)
    const leftEdge = (e: SceneElement) => rotatePoint({ x: e.x, y: e.y + e.height / 2 }, centreOf(e), e.rotation)
    expect(leftEdge(stretched).y).toBeCloseTo(leftEdge(turned).y)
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

it('flips what shows in place, and back again', () => {
  const cropped = { ...image, crop: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, outline: 'M0 0L1 0L0.25 1Z', rotation: 30 }
  const across = { ...cropped, ...flipPatch(cropped, 'x') }
  expect(across).toMatchObject({ x: 0, y: 0, width: 400, height: 200, rotation: 30, flipX: true, flipY: false, crop: { x: 0.25, y: 0.5 }, outline: 'M1 0L0 0L0.75 1Z' })
  const both = { ...across, ...flipPatch(across, 'y') }
  expect(both).toMatchObject({ flipX: true, flipY: true, crop: { x: 0.25, y: 0.25 }, outline: 'M1 1L0 1L0.75 0Z' })
  const down = { ...both, ...flipPatch(both, 'x') }
  expect({ ...down, ...flipPatch(down, 'y') }).toEqual(cropped)
  expect(flipTransform(image, image)).toBeUndefined()
  expect(flipTransform(across, { x: 10, y: 0, width: 100, height: 50 })).toBe('translate(120 0) scale(-1 1)')
})
