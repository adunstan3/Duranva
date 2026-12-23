import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { typeset } from '../../src/renderer/src/equations/typeset'

/** The area inside each closed part of an outline. Its sign says which way round it goes. */
const areas = (outline: string) =>
  outline
    .split(/(?=M)/)
    .map((part) => [...part.matchAll(/(-?[\d.e-]+) (-?[\d.e-]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const))
    .map((points) => points.reduce((total, [x, y], i) => total + x * points[(i + 1) % points.length]![1] - points[(i + 1) % points.length]![0] * y, 0))

it('turns an equation into one shape that fits its box', () => {
  const { outline, width, height } = typeset('\\frac{a}{b}')
  expect(outline).toMatch(/^M[-\d. eMLCQZ]+Z$/)
  const numbers = outline.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number)
  expect(Math.min(...numbers)).toBe(0)
  expect(Math.max(...numbers)).toBe(1)
  expect(height).toBeGreaterThan(width)
})

it('draws letters and bars the same way round, so that they never cancel out', () => {
  // A minus sign and a capital I have no holes, and the fraction adds a bar.
  for (const equation of ['I', '\\frac{I}{I}', '\\sqrt{I}', '\\left(\\begin{matrix}I\\\\I\\\\I\\\\I\\\\I\\end{matrix}\\right)']) {
    expect(areas(typeset(equation).outline).every((area) => area > 0)).toBe(true)
  }
  // A frame has a hole, and so has an o.
  expect(areas(typeset('\\boxed{I}').outline).filter((area) => area < 0)).toHaveLength(1)
  expect(areas(typeset('o').outline).filter((area) => area < 0)).toHaveLength(1)
})

it('keeps the stretched part of a tall bracket inside it', () => {
  const rows = (count: number) => typeset(`\\left(\\begin{matrix}${Array.from({ length: count }, () => 'I').join('\\\\')}\\end{matrix}\\right)`)
  expect(rows(10).height / rows(5).height).toBeCloseTo(2, 0)
})

it('reads the usual math, and explains what it cannot', () => {
  const radar = 'P_r = \\frac{P_t G^2 \\lambda^2 \\sigma}{(4\\pi)^3 R^4}'
  for (const good of [radar, '\\sum_{i=0}^{n} x_i^2', '\\int_0^\\infty e^{-x}\\,dx', '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}', '20\\log_{10}\\left(\\frac{4\\pi d}{\\lambda}\\right)\\text{ dB}']) {
    expect(typeset(good).outline).toContain('Z')
  }
  expect(() => typeset('\\frac{a')).toThrow(/brace/)
  expect(() => typeset('\\frac{a')).toThrow(Error)
  expect(() => typeset('\\nonsense')).toThrow(/nonsense/)
  expect(() => typeset('\\text{漢}')).toThrow("“漢” can't")
  expect(() => typeset(' ')).toThrow('Type an equation first.')
})

it('keeps the size of the letters and the middle when an equation changes, and saves it', () => {
  const editor = new Editor()
  const [short, long] = [typeset('x'), typeset('x+x')]
  editor.setEquation(null, 'x', short, null)
  const id = editor.getState().selection[0]!
  const at = () => editor.getState().scene.elements[id]!
  editor.setPreview({ [id]: { width: at().width * 2, height: at().height * 2 } })
  editor.commitPreview()
  const before = at()
  editor.setEquation(id, 'x+x', long, short)
  expect(at().width).toBeCloseTo(long.width * 64)
  expect(at().height).toBeCloseTo(long.height * 64)
  expect(at().x + at().width / 2).toBeCloseTo(before.x + before.width / 2)
  const saved = decodeDrawing(encodeDrawing(editor.getState().scene)).elements[id]!
  expect(saved).toMatchObject({ kind: 'freeform', equation: 'x+x', outline: long.outline })
  editor.undo()
  expect(at()).toMatchObject({ equation: 'x' })
})
