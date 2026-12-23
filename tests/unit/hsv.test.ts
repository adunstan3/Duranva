import { expect, it } from 'vitest'
import { toHex, toHsv } from '../../src/renderer/src/panels/properties/hsv'

it('turns colours into hues and back', () => {
  for (const hex of ['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#084A79', '#FF8C00', '#757575', '#D81B60']) {
    expect(toHex(toHsv(hex))).toBe(hex)
  }
  expect(toHsv('#00FF00')).toEqual({ h: 120, s: 1, v: 1 })
})
