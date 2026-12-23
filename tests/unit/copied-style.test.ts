import { expect, it } from 'vitest'
import { matchStyle } from '../../src/renderer/src/editor/copiedStyle'
import { createElement } from '../../src/renderer/src/scene/defaults'
import type { ElementKind } from '../../src/renderer/src/scene/model'

const make = (kind: ElementKind) => createElement(kind, { x: 0, y: 0, width: 100, height: 60 })

it('copies the look but not the size, place, words or number of sides', () => {
  const source = { ...make('polygon'), fill: '#FF0000', bold: true, sides: 9, text: 'Hello' }
  const patch = matchStyle(source, make('rectangle'))
  expect(patch).toMatchObject({ fill: '#FF0000', bold: true })
  for (const key of ['x', 'width', 'text', 'sides', 'route']) expect(patch).not.toHaveProperty(key)
})

it('copies arrow ends only between arrows, and only letters to or from a text box', () => {
  const arrow = { ...make('arrow'), link: 'radio' as const, stroke: '#00FF00' }
  expect(matchStyle(arrow, make('arrow'))).toMatchObject({ link: 'radio', endHead: 'triangle' })
  expect(matchStyle(arrow, make('ellipse'))).not.toHaveProperty('link')
  const toText = matchStyle({ ...make('rectangle'), italic: true }, make('text'))
  expect(toText).toMatchObject({ italic: true })
  expect(toText).not.toHaveProperty('fill')
})
