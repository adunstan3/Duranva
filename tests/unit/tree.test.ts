import { beforeEach, describe, expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { createElement } from '../../src/renderer/src/scene/defaults'
import type { ElementId } from '../../src/renderer/src/scene/model'
import { ancestorsOf, childrenOf, clickTarget, nextLevelTarget } from '../../src/renderer/src/scene/tree'
import { parseElements, sceneFromElements } from '../../src/renderer/src/scene/validate'

const box = { x: 0, y: 0, width: 10, height: 10 }
let editor: Editor
let ids: ElementId[]
const scene = () => editor.getState().scene
/** The tree as text, back to front, such as `a [b c]`. */
const show = (parent: ElementId | null = null): string =>
  childrenOf(scene(), parent)
    .map((id) => (scene().elements[id]!.kind === 'group' ? `[${show(id)}]` : 'abcde'[ids.indexOf(id)]))
    .join(' ')
const select = (letters: string) => editor.select([...letters].map((l) => ids['abcde'.indexOf(l)]!))

/** Containers must always come directly before their contents. */
function expectTidy(): void {
  const { order, elements } = scene()
  const open: ElementId[] = []
  for (const id of order) {
    const { parent } = elements[id]!
    while (open.length && open.at(-1) !== parent) open.pop()
    expect(open.at(-1) ?? null).toBe(parent)
    open.push(id)
  }
}

beforeEach(() => {
  editor = new Editor()
  for (let i = 0; i < 5; i++) editor.addShape('rectangle', box)
  ids = [...scene().order]
})

describe('groups', () => {
  it('groups at the depth of the front member, and ungroups again', () => {
    select('ac')
    editor.groupSelection()
    expect(show()).toBe('b [a c] d e')
    expectTidy()
    editor.ungroupSelection()
    expect(show()).toBe('b a c d e')
    editor.undo()
    editor.undo()
    expect(show()).toBe('a b c d e')
  })

  it('nests, and removes a group that ends up empty', () => {
    select('ab')
    editor.groupSelection()
    editor.select([...editor.getState().selection, ids[3]!])
    editor.groupSelection()
    expect(show()).toBe('c [[a b] d] e')
    expectTidy()
    select('ab')
    editor.deleteSelection()
    expect(show()).toBe('c [d] e')
    editor.undo()
    expect(show()).toBe('c [[a b] d] e')
    select('abe')
    editor.groupSelection()
    expect(show()).toBe('c [d] [a b e]')
    expectTidy()
  })

  it('selects a whole group first, then goes one level deeper at a time', () => {
    select('ab')
    editor.groupSelection()
    const [inner] = editor.getState().selection
    editor.select([inner!, ids[2]!])
    editor.groupSelection()
    const [outer] = editor.getState().selection
    const [a, b] = ids
    expect(clickTarget(scene(), a!, [])).toBe(outer)
    expect(nextLevelTarget(scene(), a!, [outer!])).toBe(inner)
    expect(nextLevelTarget(scene(), a!, [inner!])).toBe(a)
    expect(nextLevelTarget(scene(), a!, [a!])).toBeNull()
    expect(clickTarget(scene(), b!, [a!])).toBe(b)
  })
})

it('arranges among siblings only', () => {
  select('bcd')
  editor.groupSelection()
  select('b')
  editor.arrangeSelection('front')
  expect(show()).toBe('a [c d b] e')
  editor.arrangeSelection('backward')
  expect(show()).toBe('a [c b d] e')
  select('ae')
  editor.arrangeSelection('forward')
  expect(show()).toBe('[c b d] a e')
  editor.arrangeSelection('back')
  expect(show()).toBe('a e [c b d]')
  expectTidy()
})

it('moves layers into, out of and between groups', () => {
  select('bc')
  editor.groupSelection()
  const [group] = editor.getState().selection
  editor.moveInTree([ids[0]!], group!, 'inside')
  expect(show()).toBe('[b c a] d e')
  editor.moveInTree([ids[1]!], ids[4]!, 'above')
  expect(show()).toBe('[c a] d e b')
  editor.moveInTree([ids[2]!, ids[0]!], ids[3]!, 'below')
  expect(show()).toBe('c a d e b')
  expectTidy()
})

it('refuses to move a group into itself', () => {
  select('bc')
  editor.groupSelection()
  const [group] = editor.getState().selection
  editor.moveInTree([group!], ids[1]!, 'above')
  expect(show()).toBe('a [b c] d e')
})

it('protects locked elements', () => {
  select('ab')
  editor.toggleFlag('locked')
  editor.selectAll()
  expect(editor.getState().selection).toEqual(ids.slice(2))
  select('ac')
  editor.moveSelection({ x: 5, y: 0 })
  expect(scene().elements[ids[0]!]!.x).toBe(0)
  expect(scene().elements[ids[2]!]!.x).toBe(5)
  editor.deleteSelection()
  expect(show()).toBe('a b d e')
})

it('duplicates groups with their structure and new IDs', () => {
  select('ab')
  editor.groupSelection()
  editor.duplicateSelection()
  const { selection } = editor.getState()
  expect(selection).toHaveLength(1)
  expect(childrenOf(scene(), selection[0]!)).toHaveLength(2)
  expect(scene().elements[selection[0]!]!.name).toBe('Group 2')
  expect(new Set(scene().order).size).toBe(9)
  expectTidy()
})

describe('reading outside data', () => {
  it('drops nonsense and repairs damaged values', () => {
    const good = createElement('rectangle', box, 'Good')
    const [first, ...rest] = parseElements([
      { ...good, fill: 'url(#evil)', width: -5, opacity: 'x', extra: 1 },
      { ...good },
      { kind: 'script', id: 'x' },
      null,
      7
    ])
    expect(rest).toEqual([])
    expect(first).toMatchObject({ id: good.id, name: 'Good', fill: '#C1D2DE', width: 100, opacity: 1 })
    expect(first).not.toHaveProperty('extra')
    expect(parseElements('nope')).toEqual([])
  })

  it('repairs missing, circular and non-container parents', () => {
    const make = (id: string, kind: 'group' | 'rectangle', parent: string | null) => ({ ...createElement(kind, box), id, parent })
    const repaired = sceneFromElements([
      make('g1', 'group', 'g2'),
      make('g2', 'group', 'g1'),
      make('child', 'rectangle', 'g1'),
      make('lost', 'rectangle', 'gone'),
      make('odd', 'rectangle', 'child')
    ])
    expect(repaired.order).toHaveLength(5)
    expect(repaired.elements.lost!.parent).toBeNull()
    expect(repaired.elements.odd!.parent).toBeNull()
    for (const id of repaired.order) expect(ancestorsOf(repaired, id).length).toBeLessThan(3)
  })
})
