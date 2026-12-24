import { expect, it } from 'vitest'
import { solveArrow } from '../../src/renderer/src/arrows/solve'
import { pictureTarget } from '../../src/renderer/src/export/targets'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { emptyScene, type Scene, type SceneElement } from '../../src/renderer/src/scene/model'
import { parseElements } from '../../src/renderer/src/scene/validate'
import { isTikz, readTikz } from '../../src/renderer/src/tikz/read'
import { calculate, listOf } from '../../src/renderer/src/tikz/syntax'
import { writeTikz } from '../../src/renderer/src/tikz/write'
import { plainMaths } from '../../src/renderer/src/tikz/words'

const cm = 96 / 2.54
const picture = (body: string, options = '') => readTikz(`\\begin{tikzpicture}${options}\n${body}\n\\end{tikzpicture}`)
const read = (body: string, options = '') => {
  const { elements, skipped } = picture(body, options)
  expect(skipped).toEqual([])
  // Whatever comes out has to be something that a file can hold.
  expect(parseElements(JSON.parse(JSON.stringify(elements)))).toHaveLength(elements.length)
  return elements
}
const kinds = (elements: readonly SceneElement[]) => elements.map((e) => e.kind)
const middle = ({ x, y, width, height }: SceneElement) => [(x + width / 2) / cm, -(y + height / 2) / cm]
const near = (actual: number[], expected: number[]) => expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 1))

it('works out sums, units and lists', () => {
  expect(calculate('2*(3+1)-1')).toEqual({ value: 7, hasUnit: false })
  expect(calculate('10mm + 1cm')).toEqual({ value: 2, hasUnit: true })
  expect(calculate('2*cos(60)')!.value).toBeCloseTo(1)
  expect(calculate('-2^2')!.value).toBe(-4)
  expect(calculate('north')).toBeNull()
  expect(listOf('{0,...,3}')).toEqual(['0', '1', '2', '3'])
  expect(listOf('{0,0.5,...,1.5,9}')).toEqual(['0', '0.5', '1', '1.5', '9'])
  expect(listOf('a,...,d')).toEqual(['a', 'b', 'c', 'd'])
  expect(plainMaths('f_0 \\approx 10^{6}')).toBe('f₀ ≈10⁶')
  expect(plainMaths('\\frac{1}{2}')).toBeNull()
})

it('knows TikZ from other text', () => {
  expect(isTikz('\\begin{tikzpicture}')).toBe(true)
  expect(isTikz('  \\draw[->] (0,0) -- (1,1);')).toBe(true)
  expect(isTikz('We will draw (0,0) next.')).toBe(false)
})

it('reads boxes joined by arrows, as the arrows of a diagram', () => {
  const [radio, relay, arrow] = read(String.raw`
    \tikzset{box/.style={draw=blue!50!black, fill=blue!10, thick, rounded corners, minimum width=3cm, minimum height=1cm}}
    \node[box] (a) {Radio \\ set}; % a comment; with a semicolon
    \node[box, right=2cm of a] (b) {\textbf{Relay}};
    \draw[-{Latex[length=3mm]}, very thick] (a) -- node[midway, above] {} (b);`)
  expect(radio).toMatchObject({ kind: 'rectangle', text: 'Radio\nset', stroke: '#000080', fill: '#E6E6FF' })
  expect(radio!.width).toBeCloseTo(3 * cm)
  expect(relay).toMatchObject({ text: 'Relay', bold: true })
  near(middle(relay!), [5, 0])
  expect(arrow).toMatchObject({ kind: 'arrow', endHead: 'triangle', startHead: 'none' })
  expect(arrow!.startAttachment).toMatchObject({ id: radio!.id, x: 1 })
  expect(arrow!.endAttachment).toMatchObject({ id: relay!.id, x: 0 })
})

it('gives words on an arrow to that arrow, and others a place of their own', () => {
  const elements = read(String.raw`
    \node[circle, draw] (a) at (0,0) {A}; \node[circle, draw] (b) at (4,0) {B};
    \path[->] (a) edge node {x} (b) edge[bend left] node[above] {y} (b);`)
  expect(kinds(elements)).toEqual(['ellipse', 'ellipse', 'arrow', 'arrow', 'text'])
  expect(elements[2]).toMatchObject({ text: 'x', route: 'straight' })
  expect(elements[3]).toMatchObject({ text: '', route: 'curved', endHead: 'open' })
  // Bending to the left of a line to the right goes up.
  expect(Math.min(...elements[3]!.points.map((p) => p.y))).toBeLessThan(-10)
})

it('reads lines, shapes, arcs, grids and relative places', () => {
  const elements = read(String.raw`
    \draw[step=1cm, gray, very thin] (0,0) grid (3,2);
    \draw[red, dashed] (0,0) -- (1,0) -- ++(0,1) -- +(1,0);
    \filldraw[fill=green!20!white, draw=black] (1,1) circle (0.5cm);
    \fill[blue, opacity=0.5] (0,0) rectangle (2,1);
    \draw (0,0) -- (2,0) -- (1,1) -- cycle;
    \draw (3,0) arc (0:90:3);
    \draw (0,0) .. controls (1,1) and (2,1) .. (3,0);
    \draw (0,0) ellipse (2cm and 1cm);
    \draw (1,0) |- (3,2);`)
  expect(kinds(elements)).toEqual(['freeform', 'arrow', 'ellipse', 'rectangle', 'freeform', 'freeform', 'freeform', 'ellipse', 'arrow'])
  expect(elements[1]!.points.map(({ x, y }) => [Math.round(x / cm), Math.round(0 - y / cm)])).toEqual([[0, 0], [1, 0], [1, 1], [2, 1]])
  expect(elements[1]).toMatchObject({ stroke: '#FF0000', strokeStyle: 'dashed' })
  expect(elements[2]).toMatchObject({ fill: '#CCFFCC' })
  near(middle(elements[2]!), [1, 1])
  expect(elements[3]).toMatchObject({ opacity: 0.5, strokeWidth: 0 })
  expect(elements[4]!.outline).toContain('Z')
  // A quarter of a circle, from (3,0) to (0,3).
  near([elements[5]!.x / cm, -elements[5]!.y / cm, elements[5]!.width / cm], [0, 3, 3])
  expect(elements[8]!.points).toHaveLength(3)
})

it('fills in loops, macros and sums', () => {
  const elements = read(String.raw`
    \def\gap{2} \newcommand{\dot}[2]{\fill (#1,#2) circle (2pt);} \pgfmathsetmacro{\high}{\gap/2}
    \foreach \x in {0,...,3} { \dot{\x*\gap}{\high} }
    \foreach \name/\y [count=\i] in {One/0, Two/-1} \node[draw] (n\i) at (0,\y) {\name};
    \foreach \x in {1,2} \foreach \y in {1,2} \draw (\x,\y) circle (1pt);
    \draw (n1) -- (n2);`)
  expect(kinds(elements)).toEqual([...Array(4).fill('ellipse'), 'rectangle', 'rectangle', ...Array(4).fill('ellipse'), 'arrow'])
  expect(elements.slice(0, 4).map((e) => Math.round(middle(e)[0]!))).toEqual([0, 2, 4, 6])
  expect(elements[5]!.text).toBe('Two')
  expect(elements[10]!.endAttachment!.id).toBe(elements[5]!.id)
})

it('turns, moves and scales parts, and calculates places', () => {
  const elements = read(
    String.raw`
    \begin{scope}[shift={(2,0)}, rotate=90] \fill (1,0) circle (0.1); \draw (0,0) rectangle (2,1); \end{scope}
    \coordinate (a) at (0,0); \coordinate (b) at (4,2);
    \fill ($(a)!0.5!(b)$) circle (0.1); \fill (a |- b) circle (0.1); \fill (45:2) circle (0.1); \fill ($(b)+(1,0)$) circle (0.1);`,
    '[scale=2]'
  )
  near(middle(elements[0]!), [4, 2])
  near([elements[1]!.width / cm, elements[1]!.height / cm], [2, 4])
  near(middle(elements[2]!), [4, 2])
  near(middle(elements[3]!), [0, 4])
  near(middle(elements[4]!), [2 * Math.SQRT2, 2 * Math.SQRT2])
  near(middle(elements[5]!), [10, 4])
})

it('keeps formulas, and simple maths as words', () => {
  const elements = read(String.raw`\node at (0,0) {$\frac{a}{b}$}; \node[draw] at (2,0) {$\alpha_1$ at 5\,GHz}; \node[label=above:Top, draw] at (5,0) {};`)
  expect(elements[0]).toMatchObject({ kind: 'freeform', equation: '\\frac{a}{b}' })
  expect(elements[1]!.text).toBe('α₁ at 5 GHz')
  expect(elements[3]).toMatchObject({ kind: 'text', text: 'Top' })
})

it('says what it leaves out, and keeps the rest', () => {
  const { elements, skipped } = picture(String.raw`\draw (0,0) -- (nowhere); \draw plot[domain=0:1] (\x,\x); \node[draw, sparkly] {Here}; \matrix {a & b \\};`)
  expect(kinds(elements)).toEqual(['rectangle'])
  expect(skipped).toEqual(['what refers to “nowhere”', 'graphs of functions', 'the setting “sparkly”', '\\matrix'])
  expect(() => picture(String.raw`\foreach \a in {1,...,4000} \foreach \b in {1,...,4000} \draw (0,0) -- (1,1);`)).toThrow()
  // A macro that uses itself comes to an end.
  expect(() => picture(String.raw`\def\a{\a\a} \draw (\a,0) -- (1,1);`)).not.toThrow(RangeError)
})

const drawing = (...elements: SceneElement[]): Scene => ({ ...emptyScene, elements: Object.fromEntries(elements.map((e) => [e.id, e])), order: elements.map((e) => e.id), settings: { ...emptyScene.settings, marking: null } })
const write = (scene: Scene, isWhole = false) => writeTikz([pictureTarget(scene, 'Test')!], { isWhole, fitsWidth: !isWhole }, async () => [])

it('writes a diagram that reads back the same', async () => {
  const a = { ...createElement('rectangle', { x: 100, y: 100, width: 200, height: 80 }, 'A'), text: '100% & more\n[x_1]', strokeWidth: 2, cornerRadius: 8 }
  const b = { ...createElement('ellipse', { x: 500, y: 100, width: 160, height: 80 }, 'B'), text: 'Größe 5 °C', fill: '#DCEAF4', rotation: 0 }
  const plain = { ...createElement('arrow', { x: 0, y: 0, width: 1, height: 1 }, 'C'), text: 'VHF', startAttachment: { id: a.id, x: 1, y: 0.5 }, endAttachment: { id: b.id, x: 0, y: 0.5 } }
  const c = { ...plain, ...solveArrow(plain, (id) => (id === a.id ? a : b)) }
  const d = createElement('triangle', { x: 100, y: 300, width: 100, height: 100 }, 'D')
  const code = await write(drawing(a, b, c, d))
  expect(code).toContain('(100 more x 1.east) --')
  expect(code).toContain('100\\% \\& more \\\\ {}[x\\_1]')
  expect(code).toContain('\\resizebox{\\linewidth}{!}{%')
  const { elements, skipped } = readTikz(code)
  expect(skipped).toEqual([])
  expect(kinds(elements)).toEqual(['rectangle', 'ellipse', 'arrow', 'freeform'])
  expect(elements[0]).toMatchObject({ text: a.text, fill: a.fill, stroke: a.stroke, cornerRadius: 8, fontSize: 20 })
  expect(elements[1]).toMatchObject({ text: b.text, fill: '#DCEAF4' })
  expect(elements[2]).toMatchObject({ text: 'VHF', endHead: 'triangle', startAttachment: { id: elements[0]!.id }, endAttachment: { id: elements[1]!.id } })
  const offset = elements[0]!.x - a.x
  for (const [i, from] of [a, b, null, d].entries()) if (from) near([elements[i]!.x / cm, elements[i]!.width / cm, elements[i]!.height / cm], [(from.x + offset) / cm, from.width / cm, from.height / cm])
})

it('writes documents that stand alone, with brackets that match', async () => {
  const table = { ...createElement('table', { x: 0, y: 0, width: 300, height: 120 }, 'T'), cells: [['A', 'B'], ['1', '2']] }
  const cover = { ...createElement('coverage', { x: 400, y: 0, width: 200, height: 200 }, 'K'), beamwidth: 90, rings: 3 }
  const code = await write(drawing(table, cover), true)
  expect(code).toMatch(/^\\documentclass\[tikz, border=4pt\]\{standalone\}/)
  for (const [open, close] of ['{}', '[]', '()']) expect(code.split(open!).length, open).toBe(code.split(close!).length)
  expect(readTikz(code).skipped).toEqual([])
  expect(readTikz(code).elements.filter((e) => e.kind === 'rectangle').map((e) => e.text)).toEqual(['A', 'B', '1', '2'])
})

it('writes signs, dashes and tight shapes in a way that LaTeX can typeset', async () => {
  const words = 'a -- b --- √2 ∑ ✓ f₀ 10⁶ 2 − 1'
  const box = { ...createElement('rectangle', { x: 0, y: 0, width: 400, height: 80 }, 'A'), text: words, strokeWidth: 2, strokeStyle: 'dashed' as const }
  const tight = { ...createElement('diamond', { x: 500, y: 0, width: 100, height: 60 }, 'B'), text: 'Too\nmany\nlines', opacity: 0.5, strokeWidth: 2, strokeStyle: 'dotted' as const }
  const code = await write(drawing(box, tight), true)
  // Everything outside the usual fonts has a command.
  expect([...code].filter((letter) => letter > '\u017f')).toEqual([])
  expect(code).not.toContain('need XeLaTeX')
  const { elements, skipped } = readTikz(code)
  expect(skipped).toEqual([])
  expect(elements[0]).toMatchObject({ text: words, strokeStyle: 'dashed' })
  // A shape doesn't grow around words that don't fit. They're on top of it, and as faded.
  expect(elements[1]).toMatchObject({ kind: 'diamond', text: '', strokeStyle: 'dotted' })
  near([elements[1]!.width / cm, elements[1]!.height / cm], [100 / cm, 60 / cm])
  expect(elements[2]).toMatchObject({ kind: 'text', text: 'Too\nmany\nlines', opacity: 0.5 })
  expect(await write(drawing({ ...box, text: 'Київ' }))).toContain('% These letters need XeLaTeX or LuaLaTeX, and a font that has them: Київ')
})
