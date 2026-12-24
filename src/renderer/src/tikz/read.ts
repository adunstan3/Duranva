import { attachmentAt } from '../arrows/attach'
import { solveArrow } from '../arrows/solve'
import { typeset } from '../equations/typeset'
import { boundsOfPath, type Segment } from '../import/svgPath'
import { createElement } from '../scene/defaults'
import { boundsOf, unionBounds } from '../scene/geometry'
import type { Attachment, ElementKind, Point, SceneElement } from '../scene/model'
import { completePatch, textWidth } from '../text/layout'
import { moved, multiply, plainStyle, rotation, StyleReader, turned, unmoved, type Style } from './style'
import { calculate, endOf, listOf, splitAt, withoutBraces, withoutComments } from './syntax'
import { readWords } from './words'

export interface ReadTikz {
  readonly elements: readonly SceneElement[]
  /** What couldn't be kept, in words that follow “without”. */
  readonly skipped: readonly string[]
}

/** Whether some text looks like a TikZ picture. */
export const isTikz = (text: string): boolean => /\\begin\s*\{tikzpicture\}|\\tikz\b|^\s*\\(?:draw|node|filldraw|fill|path)\s*[[(]/m.test(text)

const pixels = 96 / 2.54
const point = 2.54 / 72.27
const mostElements = 3000
const mostSteps = 50_000

class TooBigError extends Error {}

/** A named place. Distances are in centimetres, with y going up. */
interface Node {
  readonly centre: Point
  readonly halfWidth: number
  readonly halfHeight: number
  readonly shape: string
  readonly rotate: number
  /** Null for a place without anything to see. */
  readonly element: SceneElement | null
}
/** A place on a path. */
interface Place {
  readonly at: Point
  /** The node it stops at the edge of. */
  readonly node: Node | null
  /** The node it's joined to, at the edge or at a place on it. */
  readonly owner: Node | null
}
interface Line {
  readonly places: Place[]
  /** One for each stretch between places. Null is a straight one. */
  readonly bends: (readonly [Point, Point] | null)[]
  isClosed: boolean
}
interface Label {
  readonly style: string
  readonly name: string | null
  readonly at: string | null
  readonly words: string
}

const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const times = (a: Point, by: number): Point => ({ x: a.x * by, y: a.y * by })
const mix = (a: Point, b: Point, t: number): Point => add(times(a, 1 - t), times(b, t))
const sizeOf = ({ x, y }: Point) => Math.hypot(x, y)
const free = (at: Point): Place => ({ at, node: null, owner: null })
const directionAt = (degrees: number): Point => ({ x: Math.cos((degrees * Math.PI) / 180), y: Math.sin((degrees * Math.PI) / 180) })
const toCanvas = ({ x, y }: Point): Point => ({ x: x * pixels, y: 0 - y * pixels })

const sides: Readonly<Record<string, Point>> = {
  center: { x: 0, y: 0 }, mid: { x: 0, y: 0 }, base: { x: 0, y: 0 }, text: { x: 0, y: 0 },
  north: { x: 0, y: 1 }, south: { x: 0, y: -1 }, east: { x: 1, y: 0 }, west: { x: -1, y: 0 },
  'north east': { x: 1, y: 1 }, 'north west': { x: -1, y: 1 }, 'south east': { x: 1, y: -1 }, 'south west': { x: -1, y: -1 },
  'base east': { x: 1, y: 0 }, 'base west': { x: -1, y: 0 }, 'mid east': { x: 1, y: 0 }, 'mid west': { x: -1, y: 0 }
}
const isRound = ({ shape }: Pick<Node, 'shape'>) => shape === 'circle' || shape === 'ellipse'

/** The edge of a node in a direction from its middle. */
function edgeTowards(node: Node, direction: Point): Point {
  const { halfWidth: w, halfHeight: h, rotate, shape, centre } = node
  const { x, y } = turned(rotation(-rotate), direction)
  if ((x === 0 && y === 0) || w === 0 || h === 0) return centre
  const [u, v] = [Math.abs(x) / w, Math.abs(y) / h]
  const far = isRound(node) ? Math.hypot(u, v) : shape === 'diamond' ? u + v : Math.max(u, v)
  return add(centre, turned(rotation(rotate), { x: x / far, y: y / far }))
}

/** A named anchor or an angle on a node. Null if there's no such thing. */
function anchorOf(node: Node, name: string): Point | null {
  const side = sides[name]
  const angle = Number(name)
  if (!side) return name !== '' && Number.isFinite(angle) ? edgeTowards(node, turned(rotation(node.rotate), directionAt(angle))) : null
  const { halfWidth, halfHeight, rotate, centre, shape } = node
  // The corners of something round are on its edge.
  const isCorner = side.x !== 0 && side.y !== 0
  const share = !isCorner ? 1 : isRound(node) ? Math.SQRT1_2 : shape === 'diamond' ? 0.5 : 1
  return add(centre, turned(rotation(rotate), { x: side.x * halfWidth * share, y: side.y * halfHeight * share }))
}

const cubicAt = (a: Point, [b, c]: readonly [Point, Point], d: Point, t: number): Point => mix(mix(mix(a, b, t), mix(b, c, t), t), mix(mix(b, c, t), mix(c, d, t), t), t)

class PictureReader {
  readonly elements: SceneElement[] = []
  private readonly nodes = new Map<string, Node>()
  private readonly counts = new Map<string, number>()
  private steps = 0

  constructor(
    private readonly macros: Map<string, { readonly count: number; readonly body: string }>,
    private readonly reader: StyleReader,
    readonly skip: (what: string) => void
  ) {}

  private name(label: string): string {
    const count = (this.counts.get(label) ?? 0) + 1
    this.counts.set(label, count)
    return `${label} ${count}`
  }

  private push(element: SceneElement): SceneElement {
    if (this.elements.length >= mostElements) throw new TooBigError('This picture has too many parts.')
    this.elements.push(element)
    return element
  }

  private step(): void {
    if (++this.steps > mostSteps) throw new TooBigError('This picture repeats too much.')
  }

  // Code

  private expand(text: string): string {
    for (let pass = 0; pass < 20 && text.includes('\\'); pass++) {
      const before = text
      for (const [name, { count, body }] of this.macros) {
        const place = new RegExp(`\\\\${name}(?![A-Za-z])`)
        for (let match, i = 0; i < 1000 && (match = place.exec(text)); i++) {
          let end = match.index + match[0].length
          const given: string[] = []
          for (let n = 0; n < count; n++) {
            while (/\s/.test(text[end] ?? '')) end++
            const last = text[end] === '{' ? endOf(text, end) : end
            given.push(text[end] === '{' ? text.slice(end + 1, last) : (text[end] ?? ''))
            end = last + 1
          }
          text = text.slice(0, match.index) + body.replace(/#(\d)/g, (_all, n: string) => given[Number(n) - 1] ?? '') + text.slice(end)
          if (text.length > 1_000_000) throw new TooBigError('This code is too long once its macros are filled in.')
        }
      }
      if (text === before) break
    }
    return text
  }

  /** Runs code statement by statement. Outside a picture, only definitions count. */
  run(code: string, style: Style, isPicture = true): void {
    let i = 0
    let own = style
    const space = () => {
      while (/\s/.test(code[i] ?? '')) i++
    }
    /** What's between the brackets that come next, if there are any. */
    const bracket = (open: '{' | '['): string | null => {
      space()
      if (code[i] !== open) return null
      const end = endOf(code, i)
      const inside = code.slice(i + 1, end)
      i = end + 1
      return inside
    }
    const statement = (): string => {
      const from = i
      while (i < code.length && code[i] !== ';') i = code[i] === '\\' ? i + 2 : '{[('.includes(code[i]!) ? endOf(code, i) + 1 : i + 1
      return code.slice(from, i++)
    }
    while (i < code.length) {
      this.step()
      // Around a picture, a bracket can close after it.
      if (code[i] === '{' && isPicture) {
        const inside = bracket('{')!
        this.run(inside, own)
        continue
      }
      const command = /^\\([A-Za-z]+)\*?/.exec(code.slice(i, i + 60))
      if (!command) {
        i++
        continue
      }
      i += command[0].length
      const name = command[1]!
      switch (name) {
        case 'definecolor':
          this.reader.define(bracket('{') ?? '', bracket('{') ?? '', this.expand(bracket('{') ?? ''))
          break
        case 'colorlet': {
          const [colour, value] = [bracket('{') ?? '', this.reader.colour(bracket('{') ?? '')]
          if (value) this.reader.colours.set(colour, value)
          break
        }
        case 'tikzset':
          own = this.reader.apply(own, bracket('{') ?? '')
          break
        case 'tikzstyle': {
          const key = bracket('{') ?? ''
          i = code.indexOf('[', i)
          this.reader.styles.set(key, bracket('[') ?? '')
          break
        }
        case 'newcommand': case 'renewcommand': case 'providecommand': case 'def': case 'pgfmathsetmacro': case 'pgfmathtruncatemacro': case 'pgfmathsetlengthmacro': {
          space()
          const written = code[i] === '{' ? bracket('{')! : (/^\\[A-Za-z]+/.exec(code.slice(i))?.[0] ?? '')
          if (code[i] === '\\') i += written.length
          const count = Number(bracket('[') ?? 0)
          const args = name === 'def' ? /^(?:#\d)+/.exec(code.slice(i))?.[0] : undefined
          i += args?.length ?? 0
          const body = bracket('{') ?? ''
          const value = name.startsWith('pgfmath') ? this.result(body, name === 'pgfmathtruncatemacro') : body
          this.macros.delete(written.trim().slice(1))
          if (written.trim()) this.macros.set(written.trim().slice(1), { count: args ? args.length / 2 : count, body: value })
          break
        }
        case 'foreach': {
          const from = i
          const inAt = /\sin\b|(?<=[}\]])in\b/.exec(code.slice(i))
          if (!inAt) return
          const heading = code.slice(i, i + inAt.index)
          i += inAt.index + inAt[0].length
          space()
          const list = code[i] === '{' ? `{${bracket('{')!}}` : (/^\\[A-Za-z]+/.exec(code.slice(i))?.[0] ?? '')
          if (code[i] === '\\' && code[i - 1] !== '}') i += list.length
          space()
          const bodyFrom = i
          const body = code[i] === '{' ? bracket('{')! : code.startsWith('\\foreach', i) ? ((i = this.endOfLoop(code, i)), code.slice(bodyFrom, i)) : `${statement()};`
          if (!isPicture || from === i) break
          const variables = heading.replace(/\[[\s\S]*\]/, '').split('/').map((part) => part.trim().slice(1))
          const count = /count=\s*\\([A-Za-z]+)(?:\s+from\s+(\d+))?/.exec(heading)
          if (/evaluate/.test(heading)) this.skip('sums in the heading of \\foreach')
          listOf(this.expand(list)).forEach((item, index) => {
            const values = splitAt(item, '/')
            const old = new Map(this.macros)
            variables.forEach((variable, n) => {
              this.macros.delete(variable)
              this.macros.set(variable, { count: 0, body: (values[n] ?? values.at(-1)!).trim() })
            })
            if (count) this.macros.set(count[1]!, { count: 0, body: String(index + Number(count[2] ?? 1)) })
            this.run(body, own)
            this.macros.clear()
            for (const [key, value] of old) this.macros.set(key, value)
          })
          break
        }
        case 'begin': {
          const kind = bracket('{') ?? ''
          const end = this.endOfPart(code, i, kind)
          if (kind === 'scope' && isPicture) {
            const options = bracket('[')
            this.run(code.slice(i, end), options === null ? own : this.reader.apply(own, this.expand(options)))
          } else if (kind === 'pgfonlayer' && isPicture) {
            bracket('{')
            this.run(code.slice(i, end), own)
          } else if (isPicture) this.skip(kind.includes('axis') ? 'graphs made with pgfplots' : `the ${kind} in it`)
          else if (kind === 'document' || kind === 'figure' || kind === 'center') break
          i = end
          break
        }
        case 'draw': case 'fill': case 'filldraw': case 'path': case 'node': case 'coordinate': case 'shade': case 'shadedraw': case 'matrix': case 'clip': case 'pic': case 'graph': case 'calendar': {
          const text = statement()
          if (!isPicture) break
          if (name === 'clip') this.skip('cut-off edges')
          else if (['matrix', 'pic', 'graph', 'calendar'].includes(name)) this.skip(`\\${name}`)
          else this.attempt(name, text, own)
          break
        }
        default: {
          const macro = this.macros.get(name)
          if (macro && isPicture) {
            // Whatever it stands for can be drawing code as well.
            let rest = `\\${name}`
            for (let n = 0; n < macro.count; n++) rest += `{${bracket('{') ?? ''}}`
            const text = this.expand(rest)
            if (text !== rest) this.run(text, own)
          }
        }
      }
    }
  }

  private endOfPart(code: string, from: number, kind: string): number {
    const pattern = new RegExp(`\\\\(begin|end)\\s*\\{${kind.replace(/[^A-Za-z]/g, '\\$&')}\\}`, 'g')
    pattern.lastIndex = from
    let depth = 1
    for (let match; (match = pattern.exec(code)); ) if ((depth += match[1] === 'begin' ? 1 : -1) === 0) return match.index
    return code.length
  }

  /** Where a loop inside a loop ends. */
  private endOfLoop(code: string, from: number): number {
    const inAt = /\sin\b/.exec(code.slice(from))
    let i = from + (inAt ? inAt.index + inAt[0].length : 0)
    const space = () => {
      while (/\s/.test(code[i] ?? '')) i++
    }
    space()
    i = code[i] === '{' ? endOf(code, i) + 1 : i + (/^\\[A-Za-z]+/.exec(code.slice(i))?.[0].length ?? 1)
    space()
    if (code[i] === '{') return endOf(code, i) + 1
    if (code.startsWith('\\foreach', i)) return this.endOfLoop(code, i)
    while (i < code.length && code[i] !== ';') i = '{[('.includes(code[i]!) ? endOf(code, i) + 1 : i + 1
    return i + 1
  }

  private result(sum: string, isWhole: boolean): string {
    const found = calculate(this.expand(sum))
    if (!found) return sum
    const value = isWhole ? Math.trunc(found.value) : Number(found.value.toFixed(6))
    return found.hasUnit ? `${value}cm` : String(value)
  }

  /** One mistake doesn't spoil the rest of the picture. */
  private attempt(command: string, text: string, style: Style): void {
    try {
      this.path(command, this.expand(text), style)
    } catch (error) {
      if (error instanceof TooBigError) throw error
      this.skip(error instanceof Error && error.message ? error.message : `\\${command}${text.slice(0, 40)}`)
    }
  }

  // Places

  private vector(text: string, style: Style): Point {
    const parts = splitAt(text, ',')
    if (parts.length >= 2) {
      const read = (part: string | undefined, unit: Point, isAcross: boolean): Point => {
        const found = calculate(part ?? '')
        if (!found) throw new Error(`the place (${text.trim()})`)
        return found.hasUnit ? (isAcross ? { x: found.value, y: 0 } : { x: 0, y: found.value }) : times(unit, found.value)
      }
      const flat = add(read(parts[0], style.unitX, true), read(parts[1], style.unitY, false))
      return parts.length > 2 ? add(flat, read(parts[2], { x: -0.385, y: -0.385 }, true)) : flat
    }
    const [angle, distance] = splitAt(text, ':')
    const degrees = calculate(angle!)
    const [across, up] = (distance ?? '').split(/\s+and\s+/)
    if (!degrees || calculate(across!) === null) throw new Error(`the place (${text.trim()})`)
    const direction = directionAt(degrees.value)
    return { x: direction.x * this.reader.length(across!, style, 'x'), y: direction.y * this.reader.length(up ?? across!, style, 'y') }
  }

  /** What's between round brackets. */
  private place(text: string, style: Style): Place {
    let inside = text.trim()
    let shift: Point = { x: 0, y: 0 }
    if (inside.startsWith('[')) {
      const end = endOf(inside, 0)
      const { matrix } = this.reader.apply({ ...style, matrix: unmoved }, inside.slice(1, end))
      shift = turned(style.matrix, { x: matrix[4], y: matrix[5] })
      inside = inside.slice(end + 1).trim()
    }
    const by = ({ at, node, owner }: Place): Place => (shift.x || shift.y ? free(add(at, shift)) : { at, node, owner })
    if (inside.startsWith('$')) return by(free(this.sum(inside.replace(/^\$|\$$/g, ''), style)))
    const corner = /^(.*?)\s*(\|-|-\|)\s*(.*)$/.exec(inside)
    if (corner) {
      const [first, second] = [corner[1]!, corner[3]!].map((part) => this.place(part.trim().replace(/^\((.*)\)$/, '$1'), style).at) as [Point, Point]
      return by(free(corner[2] === '|-' ? { x: first.x, y: second.y } : { x: second.x, y: first.y }))
    }
    if (splitAt(inside, ',').length > 1 || splitAt(inside, ':').length > 1) return by(free(moved(style.matrix, this.vector(inside, style))))
    const whole = this.nodes.get(inside)
    if (whole) return by({ at: whole.centre, node: whole.halfWidth > 0 ? whole : null, owner: whole })
    const dot = inside.lastIndexOf('.')
    const node = this.nodes.get(inside.slice(0, dot).trim())
    const at = node && anchorOf(node, inside.slice(dot + 1).trim())
    if (!node || !at) throw new Error(`what refers to “${inside}”`)
    return by({ at, node: null, owner: node })
  }

  /** Sums of places, such as (a)!0.5!(b) or (a)+(1,0). */
  private sum(text: string, style: Style): Point {
    let i = 0
    const space = () => {
      while (/\s/.test(text[i] ?? '')) i++
    }
    const wrong = () => new Error(`the place ($${text}$)`)
    /** Only the first one is a place. The others are distances, unless they have a name. */
    const read = (isFirst: boolean): Point => {
      space()
      let factor = 1
      if (text[i] !== '(' || !/^\([^)]*\)\s*\*/.test(text.slice(i))) {
        const star = /^([^(!]+)\*\s*(?=\()/.exec(text.slice(i))
        if (star) {
          factor = calculate(star[1]!)?.value ?? 1
          i += star[0].length
        }
      }
      if (text[i] !== '(') throw wrong()
      const end = endOf(text, i)
      const inside = text.slice(i + 1, end)
      i = end + 1
      const isNumbers = !inside.trim().startsWith('$') && (splitAt(inside, ',').length > 1 || splitAt(inside, ':').length > 1)
      return times(isNumbers && !isFirst ? turned(style.matrix, this.vector(inside, style)) : this.place(inside, style).at, factor)
    }
    const term = (isFirst: boolean): Point => {
      let value = read(isFirst)
      for (space(); text[i] === '!'; space()) {
        const next = /^!([^!]*?)!\s*(?=\()/.exec(text.slice(i))
        if (!next) throw wrong()
        i += next[0].length
        const [share, angle] = next[1]!.includes(':') && !next[1]!.includes('(') ? next[1]!.split(':') : [next[1]!, undefined]
        const towards = minus(read(true), value)
        const found = calculate(share!)
        if (!found) throw wrong()
        const step = times(towards, found.hasUnit ? found.value / (sizeOf(towards) || 1) : found.value)
        value = add(value, angle === undefined ? step : turned(rotation(calculate(angle)?.value ?? 0), step))
      }
      return value
    }
    let value = term(true)
    for (space(); i < text.length; space()) {
      const sign = text[i++]
      if (sign !== '+' && sign !== '-') throw wrong()
      value = add(value, times(term(false), sign === '+' ? 1 : -1))
    }
    return value
  }

  // Paths

  private path(command: string, text: string, scope: Style): void {
    const start: Partial<Style> =
      command === 'draw' ? { draw: 'current' } : command === 'fill' || command === 'shade' ? { fill: 'current' } : command === 'filldraw' || command === 'shadedraw' ? { draw: 'current', fill: 'current' } : {}
    let style: Style = { ...scope, draw: null, fill: null, start: scope.start, end: scope.end, ...start }
    style = this.reader.apply(style, [...(this.reader.styles.has('every path') ? [{ key: 'every path', value: null }] : [])])
    if (command === 'shade') this.skip('colour gradients')

    let i = 0
    const lines: Line[] = []
    let line: Line | null = null
    /** Where `cycle` goes back to. */
    let home: Place | null = null
    let current: Place = free(moved(style.matrix, { x: 0, y: 0 }))
    const shapes: (() => void)[] = []
    const labels: (() => void)[] = []
    /** The stretch that was drawn last, for words halfway along it. */
    let last: { from: Point; to: Point; at: (t: number) => Point } | null = null

    const space = () => {
      while (/\s/.test(text[i] ?? '')) i++
    }
    const next = (pattern: RegExp): string | null => {
      space()
      const match = pattern.exec(text.slice(i))
      if (!match || match.index !== 0) return null
      i += match[0].length
      return match[0]
    }
    const bracket = (open: '{' | '[' | '('): string | null => {
      space()
      if (text[i] !== open) return null
      const end = endOf(text, i)
      const inside = text.slice(i + 1, end)
      i = end + 1
      return inside
    }
    /** What follows the word `node`. */
    const readLabel = (isCoordinate = false): Label => {
      let [options, name, at] = ['', null as string | null, null as string | null]
      for (;;) {
        const setting = bracket('[')
        const named = setting === null ? bracket('(') : null
        if (setting !== null) options += `${options && ','}${setting}`
        else if (named !== null) name = named.trim()
        else if (next(/^at\b/)) at = bracket('(')
        else break
      }
      return { style: isCoordinate ? `coordinate, ${options}` : options, name, at, words: isCoordinate ? '' : (bracket('{') ?? '') }
    }
    /** The nodes written before the end of a stretch. */
    const readLabels = (): Label[] => {
      const found: Label[] = []
      for (;;) {
        if (next(/^node\b/)) found.push(readLabel())
        else if (next(/^coordinate\b/)) found.push(readLabel(true))
        else return found
      }
    }
    const readPlace = (): Place | 'cycle' => {
      if (next(/^cycle\b/)) return 'cycle'
      const relative = next(/^\+\+?/)
      const inside = bracket('(')
      if (inside === null) throw new Error(`“${text.slice(i, i + 30).trim()}”`)
      if (!relative) return this.place(inside, style)
      const isNumbers = splitAt(inside, ',').length > 1 || splitAt(inside, ':').length > 1
      return free(isNumbers ? add(current.at, turned(style.matrix, this.vector(inside, style))) : this.place(inside, style).at)
    }
    const begin = (place: Place) => {
      line = { places: [place], bends: [], isClosed: false }
      lines.push(line)
    }
    const extend = (to: Place | 'cycle', bend: ((from: Point, to: Point) => readonly [Point, Point]) | null = null) => {
      if (!line) begin(current)
      const open = line!
      const goal = to === 'cycle' ? (home ?? open.places[0]!) : to
      const from = current.node ? (bend ? current.at : edgeTowards(current.node, minus(goal.at, current.at))) : current.at
      const end = goal.node ? (bend ? goal.at : edgeTowards(goal.node, minus(current.at, goal.at))) : goal.at
      const curve = bend?.(from, end) ?? null
      open.bends.push(curve)
      last = { from, to: end, at: (t) => (curve ? cubicAt(from, curve, end, t) : mix(from, end, t)) }
      if (to === 'cycle') {
        // After a stop at a node, going back is only one more line.
        if (goal === open.places[0]) open.isClosed = true
        else open.places.push(goal)
        line = null
        current = goal
        return
      }
      open.places.push(to)
      current = to
      // The line stops at a node, and a new one leaves on its other side.
      if (to.node) line = null
    }
    const addLabels = (found: readonly Label[], usual: number) => {
      const [stretch, here] = [last, current.at]
      for (const label of found) labels.push(() => this.node(label, style, here, stretch, usual))
    }

    if (command === 'node' || command === 'coordinate') addLabels([readLabel(command === 'coordinate')], 1)
    for (space(); i < text.length; space()) {
      this.step()
      if (text[i] === '[') style = this.reader.apply(style, bracket('[')!)
      else if (text[i] === '(' || text[i] === '+') {
        const place = readPlace() as Place
        current = place
        line = null
        last = null
        // It only turns into a line once something follows.
        begin(place)
        home = place
      } else if (next(/^--/)) {
        const found = readLabels()
        extend(readPlace())
        addLabels(found, 0.5)
      } else if (text.startsWith('-|', i) || text.startsWith('|-', i)) {
        const isAcross = text[i] === '-'
        i += 2
        const found = readLabels()
        const goal = readPlace()
        const end = goal === 'cycle' ? home! : goal
        const [from, to] = [current.at, end.at]
        extend(free(isAcross ? { x: to.x, y: from.y } : { x: from.x, y: to.y }))
        const corner: Point = last!.to
        extend(goal)
        const [first, second] = [from, to]
        last = { from: first, to: second, at: (t): Point => (t < 0.5 ? mix(first, corner, t * 2) : mix(corner, second, t * 2 - 1)) }
        addLabels(found, 0.5)
      } else if (next(/^\.\.\s*controls\b/)) {
        const first = readPlace() as Place
        const second = next(/^and\b/) ? (readPlace() as Place) : first
        if (!next(/^\.\./)) throw new Error('a curve')
        const found = readLabels()
        extend(readPlace(), () => [first.at, second.at])
        addLabels(found, 0.5)
      } else if (next(/^to\b/) || next(/^edge\b/)) {
        const isEdge = text.slice(0, i).endsWith('edge')
        const own = this.reader.apply({ ...style, bend: 0, out: null, in: null }, bracket('[') ?? '')
        const found = readLabels()
        if (!isEdge) {
          const goal = readPlace()
          extend(goal, this.bendOf(own, current, goal === 'cycle' ? home! : goal))
        } else {
          const from = current
          const goal = readPlace() as Place
          const bend = this.bendOf(own, from, goal)
          const [a, b] = [from.node && !bend ? edgeTowards(from.node, minus(goal.at, from.at)) : from.at, goal.node && !bend ? edgeTowards(goal.node, minus(from.at, goal.at)) : goal.at]
          const curve = bend?.(a, b) ?? null
          last = { from: a, to: b, at: (t) => (curve ? cubicAt(a, curve, b, t) : mix(a, b, t)) }
          shapes.push(() => this.line({ places: [from, goal], bends: [curve], isClosed: false }, { ...own, draw: own.draw ?? 'current', fill: null }))
        }
        addLabels(found, 0.5)
      } else if (next(/^rectangle\b/)) {
        const from = current.at
        const found = readLabels()
        const goal = readPlace() as Place
        // The corners are in line with the picture, which can be turned.
        const inverse = turned(rotation(-angleOf(style)), minus(goal.at, from))
        const across = turned(rotation(angleOf(style)), { x: inverse.x, y: 0 })
        const [b, d] = [add(from, across), minus(goal.at, across)]
        const drawn = style
        shapes.push(() => this.rectangle([from, b, goal.at, d], drawn))
        current = goal
        line = null
        last = { from, to: goal.at, at: (t) => mix(from, goal.at, t) }
        addLabels(found, 0.5)
      } else if (next(/^(?:circle|ellipse)\b/)) {
        const setting = bracket('[')
        const size = setting === null ? bracket('(') : null
        const own = setting === null ? style : this.reader.apply(style, setting)
        const [across, up] = (size ?? '').split(/\s+and\s+/)
        const radius = size === null ? (own.radius ?? { x: 0, y: 0 }) : { x: this.reader.length(across!, style, 'x'), y: this.reader.length(up ?? across!, style, up ? 'y' : 'y') }
        const centre = current.at
        shapes.push(() => this.ellipse(centre, radius, own))
      } else if (next(/^arc\b/)) {
        const setting = bracket('[')
        const size = setting === null ? bracket('(') : null
        const own = setting === null ? style : this.reader.apply(style, setting)
        const [from, to, wide] = size === null ? [] : splitAt(size, ':')
        const [across, up] = (wide ?? '').split(/\s+and\s+/)
        const { start: begins, end, delta } = own.angles
        const first = size === null ? (begins ?? (end ?? 0) - (delta ?? 0)) : (calculate(from!)?.value ?? 0)
        const second = size === null ? (end ?? first + (delta ?? 0)) : (calculate(to!)?.value ?? 0)
        const radius = size === null ? (own.radius ?? { x: 0, y: 0 }) : { x: this.reader.length(across!, style, 'x'), y: this.reader.length(up ?? across!, style, 'y') }
        const count = Math.min(200, Math.max(1, Math.ceil(Math.abs(second - first) / 90)))
        const step = (second - first) / count
        const reach = (4 / 3) * Math.tan((step * Math.PI) / 720)
        const on = (angle: number): Point => ({ x: directionAt(angle).x * radius.x, y: directionAt(angle).y * radius.y })
        const slope = (angle: number): Point => ({ x: -directionAt(angle).y * radius.x * reach, y: directionAt(angle).x * radius.y * reach })
        const base = current.at
        const by = (p: Point) => add(base, turned(style.matrix, minus(p, on(first))))
        for (let n = 0; n < count; n++) {
          const [a, b] = [first + step * n, first + step * (n + 1)]
          extend(free(by(on(b))), () => [by(add(on(a), slope(a))), by(minus(on(b), slope(b)))])
        }
      } else if (next(/^grid\b/)) {
        const own = this.reader.apply(style, bracket('[') ?? '')
        const from = current.at
        const goal = readPlace() as Place
        shapes.push(() => this.grid(from, goal.at, own))
        current = goal
      } else if (next(/^plot\b/)) {
        const own = this.reader.apply(style, bracket('[') ?? '')
        if (!next(/^coordinates\b/)) throw new Error('graphs of functions')
        const inside = bracket('{') ?? ''
        const places: Place[] = []
        for (let at = inside.indexOf('('); at >= 0; ) {
          const end = endOf(inside, at)
          places.push(this.place(inside.slice(at + 1, end), style))
          at = inside.indexOf('(', end)
        }
        const [first, ...rest] = places
        if (!first) continue
        current = first
        begin(first)
        home = first
        const all = places.map((place, n) => (place.node ? edgeTowards(place.node, minus((places[n + 1] ?? places[n - 1] ?? place).at, place.at)) : place.at))
        rest.forEach((place, n) => {
          if (!own.isSmooth) return extend(place)
          const [before, a, b, after] = [all[n - 1] ?? all[n]!, all[n]!, all[n + 1]!, all[n + 2] ?? all[n + 1]!]
          extend(n < rest.length - 1 ? free(place.at) : place, () => [add(a, times(minus(b, before), 1 / 6)), minus(b, times(minus(after, a), 1 / 6))])
        })
        if (own.isClosedPlot) extend('cycle')
      } else if (next(/^node\b/)) addLabels([readLabel()], 1)
      else if (next(/^coordinate\b/)) addLabels([readLabel(true)], 1)
      else if (next(/^cycle\b/)) extend('cycle')
      else {
        const word = /^\\?[A-Za-z]+/.exec(text.slice(i))?.[0]
        if (word === 'child') throw new Error('trees made with “child”')
        throw new Error(word ? `“${word}” in a path` : `“${text.slice(i, i + 20).trim()}”`)
      }
    }
    // Nodes lie on top of their line.
    const drawn = lines.filter((each) => each.bends.length > 0)
    const isArea = style.fill !== null && drawn.length > 1 && drawn.some((each) => each.isClosed)
    if (isArea) this.area(drawn, style)
    else for (const each of drawn) this.line(each, style)
    for (const shape of shapes) shape()
    // The words in the middle of an arrow can belong to it.
    for (const label of labels) label()
  }

  private bendOf(style: Style, from: Place, goal: Place): ((a: Point, b: Point) => readonly [Point, Point]) | null {
    const { bend, out, in: into, looseness } = style
    if (!bend && out === null && into === null) return null
    const way = minus(goal.at, from.at)
    const straight = (Math.atan2(way.y, way.x) * 180) / Math.PI
    const turn = angleOf(style)
    const [leaving, arriving] = [out === null ? straight + bend : out + turn, into === null ? straight + 180 - bend : into + turn]
    return () => {
      const [a, b] = [from.node ? edgeTowards(from.node, directionAt(leaving)) : from.at, goal.node ? edgeTowards(goal.node, directionAt(arriving)) : goal.at]
      const reach = 0.3915 * looseness * sizeOf(minus(b, a))
      return [add(a, times(directionAt(leaving), reach)), add(b, times(directionAt(arriving), reach))]
    }
  }

  // Shapes

  private paint(value: Style['draw'], { colour }: Style): string | null {
    return value === 'current' ? colour : value
  }

  private look(style: Style): Partial<SceneElement> {
    const [draw, fill] = [this.paint(style.draw, style), this.paint(style.fill, style)]
    const isFaint = fill !== null && style.fillOpacity < 1
    // Without a border, the whole shape can be see-through.
    const own = isFaint && draw === null ? style.fillOpacity : 1
    return {
      fill: fill === null ? 'transparent' : isFaint && draw !== null ? faded(fill, style.fillOpacity) : fill,
      stroke: draw ?? '#000000',
      strokeWidth: draw === null ? 0 : Math.max(0.5, Math.round(style.lineWidth * pixels * 100) / 100),
      strokeStyle: style.dash,
      opacity: Math.min(1, Math.max(0, style.opacity * own))
    }
  }

  private isSeen = (style: Style) => (style.draw !== null || style.fill !== null) && style.opacity > 0

  private make(kind: ElementKind, label: string, corners: readonly Point[], patch: Partial<SceneElement>): SceneElement {
    const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)]
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    return { ...createElement(kind, { x, y, width: Math.max(0.5, Math.max(...xs) - x), height: Math.max(0.5, Math.max(...ys) - y) }, this.name(label)), ...patch }
  }

  private rectangle(corners: readonly [Point, Point, Point, Point], style: Style): void {
    if (!this.isSeen(style)) return
    const [a, b] = corners
    const isLevel = Math.abs(a.y - b.y) < 1e-6 || Math.abs(a.x - b.x) < 1e-6
    if (isLevel) this.push(this.make('rectangle', 'Rectangle', corners.map(toCanvas), { ...this.look(style), cornerRadius: Math.round(style.rounded * pixels) }))
    else this.area([{ places: corners.map(free), bends: [null, null, null, null], isClosed: true }], style)
  }

  private ellipse(centre: Point, radius: Point, style: Style): void {
    if (!this.isSeen(style) || radius.x === 0) return
    const [a, b, c, d] = style.matrix
    const [across, up] = [turned([a, b, c, d, 0, 0], { x: radius.x, y: 0 }), turned([a, b, c, d, 0, 0], { x: 0, y: radius.y })]
    const isUpright = (Math.abs(across.y) < 1e-6 && Math.abs(up.x) < 1e-6) || Math.abs(sizeOf(across) - sizeOf(up)) < 1e-6
    if (isUpright) {
      const half = { x: sizeOf(across), y: sizeOf(up) }
      this.push(this.make('ellipse', 'Ellipse', [minus(centre, half), add(centre, half)].map(toCanvas), this.look(style)))
      return
    }
    const reach = 0.5523
    const at = (u: number, v: number): Point => add(centre, add(times(across, u), times(up, v)))
    const corners: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
    const bends = corners.map(([u, v], n): readonly [Point, Point] => {
      const [s, t] = corners[(n + 1) % 4]!
      return [at(u + s * reach, v + t * reach), at(s + u * reach, t + v * reach)]
    })
    this.area([{ places: corners.map(([u, v]) => free(at(u, v))), bends, isClosed: true }], style)
  }

  private grid(from: Point, to: Point, style: Style): void {
    const [low, high] = [{ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) }, { x: Math.max(from.x, to.x), y: Math.max(from.y, to.y) }]
    const step = { x: style.step * Math.hypot(...pair(turned(style.matrix, style.unitX))), y: style.step * Math.hypot(...pair(turned(style.matrix, style.unitY))) }
    if (!(step.x > 0 && step.y > 0) || (high.x - low.x) / step.x + (high.y - low.y) / step.y > 400) throw new Error('a very fine grid')
    const lines: Line[] = []
    const between = (a: Point, b: Point) => lines.push({ places: [free(a), free(b)], bends: [null], isClosed: false })
    for (let x = Math.ceil(low.x / step.x - 1e-6) * step.x; x <= high.x + 1e-6; x += step.x) between({ x, y: low.y }, { x, y: high.y })
    for (let y = Math.ceil(low.y / step.y - 1e-6) * step.y; y <= high.y + 1e-6; y += step.y) between({ x: low.x, y }, { x: high.x, y })
    if (lines.length > 0) this.area(lines, { ...style, fill: null })
  }

  /** Any outline, as one shape. */
  private area(lines: readonly Line[], style: Style): void {
    if (!this.isSeen(style)) return
    const segments: Segment[] = lines.flatMap((line): Segment[] => {
      const places = line.places.map((place, n) => toCanvas(endAt(line, n) ?? place.at))
      return [
        { type: 'M', points: [places[0]!] },
        ...line.bends.map((bend, n): Segment => {
          const to = places[n + 1] ?? places[0]!
          return bend ? { type: 'C', points: [toCanvas(bend[0]), toCanvas(bend[1]), to] } : { type: 'L', points: [to] }
        }),
        ...(line.isClosed ? [{ type: 'Z', points: [] } as Segment] : [])
      ]
    })
    const box = boundsOfPath(segments)
    const size = { width: Math.max(0.5, box.width), height: Math.max(0.5, box.height) }
    const part = (value: number) => Number(value.toFixed(5))
    const outline = segments.map(({ type, points }) => type + points.map((p) => `${part((p.x - box.x) / size.width)} ${part((p.y - box.y) / size.height)}`).join(' ')).join('')
    this.push({ ...createElement('freeform', { x: box.x, y: box.y, ...size }, this.name('Shape')), ...this.look(style), outline })
  }

  private line(line: Line, style: Style): void {
    if (!this.isSeen(style)) return
    const { places, bends, isClosed } = line
    const isCurved = bends.some(Boolean)
    const hasHeads = style.start !== 'none' || style.end !== 'none'
    if (isClosed || style.fill !== null || (isCurved && !hasHeads && !places.some(({ owner }) => owner?.element))) return this.area([line], style)
    const ends = places.map((place, n) => endAt(line, n) ?? place.at)
    // A curved arrow goes through its bends, so a few places along the curve keep its form.
    const through = bends.flatMap((bend, n) => {
      const [a, b] = [ends[n]!, ends[n + 1]!]
      return [...(bend ? [cubicAt(a, bend, b, 0.5)] : []), ...(n < bends.length - 1 ? [b] : [])]
    })
    const points = [ends[0]!, ...through, ends.at(-1)!].map(toCanvas)
    const hold = (place: Place, end: Point): Attachment | null => (place.owner?.element ? attachmentAt(place.owner.element, toCanvas(end)) : null)
    const arrow: SceneElement = {
      ...createElement('arrow', { x: 0, y: 0, width: 1, height: 1 }, this.name(hasHeads ? 'Arrow' : 'Line')),
      ...this.look(style),
      route: isCurved ? 'curved' : 'straight',
      startHead: style.start,
      endHead: style.end,
      points,
      startAttachment: hold(places[0]!, ends[0]!),
      endAttachment: hold(places.at(-1)!, ends.at(-1)!)
    }
    this.push({ ...arrow, ...solveArrow(arrow, (id) => this.elements.find((e) => e.id === id)) })
  }

  // Nodes

  private node(label: Label, path: Style, here: Point, stretch: { from: Point; to: Point; at: (t: number) => Point } | null, usual: number): void {
    const { reader } = this
    // The path's own settings don't carry over, apart from its colour and letters.
    const plain: Style = { ...path, draw: null, fill: null, start: 'none', end: 'none', rounded: 0, dash: 'solid', lineWidth: plainStyle.lineWidth, matrix: unmoved, rotate: 0, labels: [], fillOpacity: 1 }
    let style = reader.styles.has('every node') ? reader.apply(plain, 'every node') : plain
    style = reader.apply(style, label.style)
    const every = `every ${style.shape} node`
    if (reader.styles.has(every)) style = reader.apply(reader.apply(plain, every), label.style)
    const name = label.name ?? style.name
    const { side, beside, gap } = style

    // Where it is, and which part of it is there.
    let [at, anchor] = [here, style.anchor]
    const position = style.position ?? (stretch && usual !== 1 ? usual : null)
    if (stretch && position !== null) at = stretch.at(position)
    const given = label.at ?? style.at
    if (given !== null) at = this.place(given, path).at
    const isMidway = stretch !== null && position !== null && given === null
    if (side) {
      const [up, across] = [side.includes('above') ? 1 : side.includes('below') ? -1 : 0, side.includes('right') ? 1 : side.includes('left') ? -1 : 0]
      const opposite = [up > 0 ? 'south' : up < 0 ? 'north' : '', across > 0 ? 'west' : across < 0 ? 'east' : ''].filter(Boolean).join(' ')
      if (beside) {
        const target = this.place(beside.replace(/[()]/g, ''), path)
        const distance = gap ?? style.nodeDistance
        const facing = [up > 0 ? 'north' : up < 0 ? 'south' : '', across > 0 ? 'east' : across < 0 ? 'west' : ''].filter(Boolean).join(' ')
        at = add((target.node && anchorOf(target.node, facing)) ?? target.at, { x: across * distance.x, y: up * distance.y })
      } else if (gap) at = add(at, { x: across * gap.x, y: up * gap.y })
      anchor = opposite
    } else if (style.auto && isMidway) {
      const way = minus(stretch.to, stretch.from)
      const normal = style.auto === 'left' ? { x: -way.y, y: way.x } : { x: way.y, y: -way.x }
      const length = sizeOf(normal) || 1
      const [x, y] = [Math.round(normal.x / length), Math.round(normal.y / length)]
      anchor = [y > 0 ? 'south' : y < 0 ? 'north' : '', x > 0 ? 'west' : x < 0 ? 'east' : ''].filter(Boolean).join(' ') || 'center'
    }
    at = add(at, moved(style.matrix, { x: 0, y: 0 }))

    if (style.shape === 'coordinate') {
      if (name) this.nodes.set(name, { centre: at, halfWidth: 0, halfHeight: 0, shape: 'coordinate', rotate: 0, element: null })
      return
    }

    const words = readWords(label.words, style.font, this.skip)
    const fontSize = Math.round(words.size * point * pixels * 10) / 10
    const colour = (words.colour && reader.colour(words.colour)) ?? this.paint(style.text, style) ?? style.colour
    const letters: Partial<SceneElement> = { text: words.text, fontSize, bold: words.bold, italic: words.italic, underline: words.underline, textColor: colour }
    const measured = { ...createElement('text', { x: 0, y: 0, width: 10, height: 10 }), ...letters }
    let equation = null
    if (words.equation !== null) {
      try {
        equation = typeset(words.equation)
      } catch {
        this.skip(`the formula “${words.equation}”`)
      }
    }
    const lines = words.text ? words.text.split('\n') : []
    const natural = Math.max(0, ...lines.map((line) => textWidth(line, measured)))
    const wide = (style.textWidth !== null ? style.textWidth : (equation ? equation.width * fontSize : natural) / pixels) + 2 * style.innerX
    const wrapped = style.textWidth !== null ? completePatch({ ...measured, width: style.textWidth * pixels }, {}).height! / pixels : 0
    const tall = Math.max(wrapped, equation ? (equation.height * fontSize) / pixels : (lines.length * fontSize * 1.2) / pixels) + 2 * style.innerY

    const isBox = this.paint(style.draw, style) !== null || this.paint(style.fill, style) !== null
    const { shape } = style
    const grows = isRound({ shape }) ? Math.SQRT2 : shape === 'diamond' ? 2 : 1
    let [width, height] = [Math.max(style.minimumWidth, wide * grows), Math.max(style.minimumHeight, tall * grows)]
    if (isBox && natural > 0 && style.textWidth === null) {
      // The app leaves a little more space around words than TikZ, and would break the line without it.
      const part = isRound({ shape }) || shape === 'polygon' ? 0.708 : shape === 'diamond' || shape === 'triangle' ? 0.5 : 1
      width = Math.max(width, (natural + 18) / pixels / part)
    }
    if (shape === 'circle' || shape === 'polygon' || shape === 'star') width = height = Math.max(width, height)
    if (style.fit) {
      const inside = [...style.fit.matchAll(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map(([, text]) => this.place(text!, path))
      const corners = inside.flatMap(({ at: middle, node }) => (node ? ['north', 'south', 'east', 'west'].map((each) => anchorOf(node, each)!) : [middle]))
      if (corners.length > 0) {
        const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)]
        const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        ;[width, height] = [Math.max(style.minimumWidth, right - left + 2 * style.innerX), Math.max(style.minimumHeight, high - low + 2 * style.innerY)]
        at = { x: (left + right) / 2, y: (low + high) / 2 }
        anchor = 'center'
      }
    }

    const middle: Node = { centre: { x: 0, y: 0 }, halfWidth: width / 2, halfHeight: height / 2, shape, rotate: style.rotate, element: null }
    const held = anchorOf(middle, anchor)
    if (!held) this.skip(`the anchor “${anchor}”`)
    const centre = minus(at, held ?? { x: 0, y: 0 })
    const element = this.drawNode({ ...middle, centre }, style, { ...letters, align: style.align ?? (style.textWidth === null ? 'center' : 'left') }, isBox, isMidway && anchor === 'center' ? stretch : null)
    if (equation) this.equation(words.equation!, equation, centre, fontSize, colour, style.rotate)
    const node: Node = { ...middle, centre, element }
    if (name) this.nodes.set(name, node)
    for (const each of style.labels) this.besideNode(each, node, path)
  }

  private drawNode(node: Node, style: Style, letters: Partial<SceneElement>, isBox: boolean, stretch: { from: Point; to: Point } | null): SceneElement | null {
    const { centre, halfWidth, halfHeight, shape } = node
    const half = { x: halfWidth, y: halfHeight }
    const box = [minus(centre, half), add(centre, half)].map(toCanvas)
    const turn = (((-style.rotate % 360) + 360) % 360)
    if (!isBox || (stretch && style.draw === null && letters.text)) {
      if (!letters.text) return null
      // Words halfway along an arrow are part of it.
      const isNear = (a: Point | undefined, b: Point) => a !== undefined && sizeOf(minus(a, toCanvas(b))) < 1
      const line = stretch ? this.elements.findLastIndex((e) => e.kind === 'arrow' && !e.text && e.points.length === 2 && isNear(e.points[0], stretch.from) && isNear(e.points[1], stretch.to)) : -1
      if (line >= 0) {
        this.elements[line] = { ...this.elements[line]!, ...letters, align: 'center' }
        return null
      }
      const width = (style.textWidth ?? halfWidth * 2 - 2 * style.innerX) * pixels + 2
      const middle = toCanvas(centre)
      const text = { ...createElement('text', { x: middle.x - width / 2, y: middle.y, width, height: 0 }, this.name('Text')), ...letters, ...(isBox ? { fill: this.look(style).fill! } : {}), opacity: style.opacity }
      const { height } = { ...text, ...completePatch(text, {}) }
      return this.push({ ...text, height, y: middle.y - height / 2, rotation: turn })
    }
    const kinds: Record<string, readonly [ElementKind, string]> = { circle: ['ellipse', 'Ellipse'], ellipse: ['ellipse', 'Ellipse'], diamond: ['diamond', 'Diamond'], polygon: ['polygon', 'Polygon'], star: ['polygon', 'Star'], triangle: ['triangle', 'Triangle'] }
    const [kind, label] = kinds[shape] ?? ['rectangle', 'Rectangle']
    return this.push(
      this.make(kind, label, box, {
        ...this.look(style),
        ...letters,
        rotation: turn,
        cornerRadius: shape === 'pill' ? Math.round(halfHeight * pixels) : Math.round(style.rounded * pixels),
        ...(kind === 'polygon' ? { sides: style.sides, starDepth: shape === 'star' ? 0.4 : 0 } : {})
      })
    )
  }

  private equation(equation: string, drawing: ReturnType<typeof typeset>, centre: Point, fontSize: number, colour: string, rotate: number): void {
    const [width, height] = [drawing.width * fontSize, drawing.height * fontSize]
    const { x, y } = toCanvas(centre)
    this.push({ ...createElement('freeform', { x: x - width / 2, y: y - height / 2, width, height }, this.name('Equation')), equation, outline: drawing.outline, fill: colour, strokeWidth: 0, rotation: ((-rotate % 360) + 360) % 360 })
  }

  /** What `label` and `pin` add next to a node. */
  private besideNode(text: string, node: Node, path: Style): void {
    const options = text.startsWith('[') ? text.slice(1, endOf(text, 0)) : ''
    const rest = options ? text.slice(endOf(text, 0) + 1) : text
    const [where, ...words] = splitAt(rest, ':')
    const direction = words.length > 0 ? where!.trim() : 'above'
    const angles: Readonly<Record<string, number>> = { right: 0, 'above right': 45, above: 90, 'above left': 135, left: 180, 'below left': 225, below: 270, 'below right': 315, center: 90 }
    const angle = angles[direction] ?? calculate(direction)?.value ?? 90
    const way = directionAt(angle)
    const side = [way.y > 0.4 ? 'above' : way.y < -0.4 ? 'below' : '', way.x > 0.4 ? 'right' : way.x < -0.4 ? 'left' : ''].filter(Boolean).join(' ')
    const at = edgeTowards(node, way)
    this.node({ style: `${side}, ${options}`, name: null, at: null, words: withoutBraces(words.length > 0 ? words.join(':') : where!) }, { ...path, matrix: unmoved }, at, null, 1)
  }
}

const pair = ({ x, y }: Point): [number, number] => [x, y]
/** How far a picture is turned. */
const angleOf = ({ matrix }: Style) => (Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI
const faded = (hex: string, share: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * share + 255 * (1 - share)).toString(16).padStart(2, '0')).join('')}`.toUpperCase()

/** Where a line stops at the edge of a node, or null if it ends at the place itself. */
function endAt({ places, bends }: Line, n: number): Point | null {
  const { node, at } = places[n]!
  if (!node) return null
  const isStart = n === 0
  const bend = isStart ? bends[0] : bends[n - 1]
  const other = bend ? bend[isStart ? 0 : 1] : places[isStart ? 1 : n - 1]?.at
  return other ? edgeTowards(node, minus(other, at)) : null
}

/** Turns TikZ pictures into elements, one below the other. Throws if there's nothing in them. */
export function readTikz(source: string): ReadTikz {
  const code = withoutComments(source)
  const skipped = new Set<string>()
  const skip = (what: string) => void (skipped.size < 40 && skipped.add(what.trim()))
  const macros = new Map<string, { count: number; body: string }>()
  const pictures: { from: number; inside: string; options: string }[] = []
  const pattern = /\\begin\s*\{tikzpicture\}|\\tikz(?![A-Za-z])/g
  for (let match; (match = pattern.exec(code)); ) {
    let i = match.index + match[0].length
    while (/\s/.test(code[i] ?? '')) i++
    const optionsEnd = code[i] === '[' ? endOf(code, i) : i - 1
    const options = code[i] === '[' ? code.slice(i + 1, optionsEnd) : ''
    i = optionsEnd + 1
    let end: number
    if (match[0].startsWith('\\begin')) {
      end = code.indexOf('\\end{tikzpicture}', i)
      if (end < 0) end = code.length
    } else {
      while (/\s/.test(code[i] ?? '')) i++
      end = code[i] === '{' ? endOf(code, i) + 1 : code.indexOf(';', i) + 1 || code.length
    }
    pictures.push({ from: match.index, inside: code.slice(i, end), options })
    pattern.lastIndex = end
  }
  if (pictures.length === 0) pictures.push({ from: 0, inside: code, options: '' })

  const all: SceneElement[] = []
  let top = 0
  let before = 0
  const reader: StyleReader = new StyleReader(skip, (text, style) => new PlaceReader(style).read(text))
  for (const { from, inside, options } of pictures) {
    const picture = new PictureReader(macros, reader, skip)
    // Colours, styles and macros from earlier in the document.
    picture.run(code.slice(before, from), plainStyle, false)
    before = from + inside.length
    const style = reader.apply(plainStyle, reader.styles.has('every picture') ? `every picture, ${options}` : options)
    picture.run(inside, style)
    const box = unionBounds(picture.elements.map(boundsOf))
    if (!box) continue
    const down = pictures.length === 1 ? 0 : top - box.y
    all.push(...picture.elements.map((e) => ({ ...e, y: e.y + down, points: e.points.map((p) => ({ x: p.x, y: p.y + down })), path: e.path.map((p) => ({ x: p.x, y: p.y + down })) })))
    top += box.height + 60
  }
  return { elements: all, skipped: [...skipped] }
}

/** Reads a place in a setting, where only numbers make sense. */
class PlaceReader {
  constructor(private readonly style: Style) {}
  read(text: string): Point {
    const { unitX, unitY, matrix } = this.style
    const [x, y] = splitAt(text, ',').map((part) => calculate(part))
    if (!x || !y) throw new Error(`the place (${text})`)
    return moved(multiply(matrix, unmoved), add(x.hasUnit ? { x: x.value, y: 0 } : times(unitX, x.value), y.hasUnit ? { x: 0, y: y.value } : times(unitY, y.value)))
  }
}
