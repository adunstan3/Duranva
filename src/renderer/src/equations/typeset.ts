import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js'
import 'mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js'
import { mathjax } from 'mathjax-full/js/mathjax.js'
import { SVG } from 'mathjax-full/js/output/svg.js'

/** An equation as one shape, so that it's drawn, coloured and exported like any other. */
export interface TypesetEquation {
  /** In fractions of the width and height. */
  readonly outline: string
  /** Compared to the size of the letters. */
  readonly width: number
  readonly height: number
}

/** A node of the picture that MathJax makes. */
interface Drawn {
  readonly kind: string
  readonly attributes?: Readonly<Record<string, string>>
  readonly children?: readonly Drawn[]
  readonly value?: string
}

type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]
type Pair = readonly [x: number, y: number]
type Write = (letter: string, points: readonly Pair[]) => void

export const longestEquation = 2000

const unitsPerEm = 1000

RegisterHTMLHandler(liteAdaptor())
const page = mathjax.document('', {
  InputJax: new TeX({
    packages: ['base', 'ams', 'boldsymbol'],
    // Its own errors have a message but aren't real ones.
    formatError: (_input: unknown, { message }: { message: string }) => {
      throw new Error(message)
    }
  }),
  OutputJax: new SVG({ fontCache: 'none' })
})

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5]
]

function readTransform(text = ''): Matrix {
  let result: Matrix = [1, 0, 0, 1, 0, 0]
  for (const [, name, list] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [x = 0, y] = list!.split(/[\s,]+/).filter(Boolean).map(Number)
    if (name === 'translate') result = multiply(result, [1, 0, 0, 1, x, y ?? 0])
    else if (name === 'scale') result = multiply(result, [x, 0, 0, y ?? x, 0, 0])
    else throw new Error("This equation can't be drawn.")
  }
  return result
}

/** How many numbers follow each command. */
const lengths: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, Q: 4, T: 2, C: 6, Z: 0 }

/** Reads the path of a letter, with every command written out in full. */
function readPath(d: string, write: Write): void {
  let at: Pair = [0, 0]
  let start: Pair = at
  // Where the last curve was heading, which T carries on from.
  let heading: Pair | null = null
  for (const [, letter, list] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const numbers = (list!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number)
    const length = lengths[letter!]
    if (length === undefined) throw new Error("This equation can't be drawn.")
    if (letter === 'Z') {
      write('Z', [])
      at = start
      heading = null
      continue
    }
    for (let i = 0; i + length <= numbers.length; i += length) {
      const part = numbers.slice(i, i + length)
      const pairs: Pair[] = []
      if (letter === 'H') pairs.push([part[0]!, at[1]])
      else if (letter === 'V') pairs.push([at[0], part[0]!])
      else for (let j = 0; j < part.length; j += 2) pairs.push([part[j]!, part[j + 1]!])
      if (letter === 'T') pairs.unshift(heading ? [2 * at[0] - heading[0], 2 * at[1] - heading[1]] : at)
      const isQuadratic = letter === 'Q' || letter === 'T'
      write(letter === 'M' ? (i === 0 ? 'M' : 'L') : letter === 'H' || letter === 'V' ? 'L' : isQuadratic ? 'Q' : letter!, pairs)
      heading = isQuadratic ? pairs[0]! : null
      at = pairs.at(-1)!
      if (letter === 'M' && i === 0) start = at
    }
  }
}

/** Letters go round clockwise on screen. Bars have to as well, or they'd cancel out where they touch. */
function writeBox(write: Write, x: number, y: number, width: number, height: number, isHole = false): void {
  const corners: Pair[] = [
    [x, y],
    [x, y + height],
    [x + width, y + height],
    [x + width, y]
  ]
  ;(isHole ? corners.reverse() : corners).forEach((corner, i) => write(i === 0 ? 'M' : 'L', [corner]))
  write('Z', [])
}

function draw(node: Drawn, matrix: Matrix, write: Write): void {
  const { kind, attributes = {}, children = [] } = node
  const number = (name: string) => Number.parseFloat(attributes[name] ?? '0') || 0
  const placed = multiply(matrix, readTransform(attributes.transform))
  const writePlaced: Write = (letter, points) =>
    write(
      letter,
      points.map(([x, y]) => [placed[0] * x + placed[2] * y + placed[4], placed[1] * x + placed[3] * y + placed[5]])
    )
  if (kind === 'text') {
    const words = children.map((child) => child.value ?? '').join('')
    throw new Error(`“${words}” can't be used in an equation.`)
  }
  if (kind === 'path') return readPath(attributes.d ?? '', writePlaced)
  if (kind === 'rect') {
    const [x, y, width, height] = [number('x'), number('y'), number('width'), number('height')]
    if (attributes.fill !== 'none') return writeBox(writePlaced, x, y, width, height)
    // A frame.
    const half = number('stroke-width') / 2
    writeBox(writePlaced, x - half, y - half, width + half * 2, height + half * 2)
    return writeBox(writePlaced, x + half, y + half, width - half * 2, height - half * 2, true)
  }
  if (kind === 'svg') {
    // The stretched middle of a tall bracket. It's straight, so what's outside its box can be pushed in.
    const [left = 0, top = 0, width = 0, height = 0] = (attributes.viewBox ?? '').split(/\s+/).map(Number)
    const inside = multiply(placed, [1, 0, 0, 1, number('x') - left, number('y') - top])
    const clamp = (value: number, from: number, size: number) => Math.min(from + size, Math.max(from, value))
    const writeInside: Write = (letter, points) =>
      write(
        letter,
        points.map(([px, py]) => {
          const [x, y] = [clamp(px, left, width), clamp(py, top, height)]
          return [inside[0] * x + inside[2] * y + inside[4], inside[1] * x + inside[3] * y + inside[5]]
        })
      )
    return children.forEach((child) => draw(child, [1, 0, 0, 1, 0, 0], writeInside))
  }
  children.forEach((child) => draw(child, placed, write))
}

/** Sets an equation written in LaTeX. Throws an explanation if it can't be read. */
export function typeset(equation: string): TypesetEquation {
  if (equation.length > longestEquation) throw new Error('This equation is too long.')
  const container = page.convert(equation, { display: true }) as unknown as Drawn
  const picture = container.children?.find((child) => child.kind === 'svg')
  const commands: { letter: string; points: readonly Pair[] }[] = []
  picture?.children?.forEach((child) => draw(child, [1, 0, 0, 1, 0, 0], (letter, points) => commands.push({ letter, points })))
  const points = commands.flatMap((command) => command.points)
  if (points.length === 0) throw new Error('Type an equation first.')

  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  const [width, height] = [Math.max(1, right - left), Math.max(1, bottom - top)]
  const round = (value: number) => Math.round(value * 1e5) / 1e5
  return {
    outline: commands
      .map(({ letter, points }) => letter + points.map(([x, y]) => `${round((x - left) / width)} ${round((y - top) / height)}`).join(' '))
      .join(''),
    width: width / unitsPerEm,
    height: height / unitsPerEm
  }
}
