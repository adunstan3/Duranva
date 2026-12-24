import { describe, expect, it } from 'vitest'
import { Editor } from '../../../src/renderer/src/editor/editor'
import { applyChange, changeBetween, documentOf, isNothing, orderOf, sceneOfDocument, undoChange, type Change, type LiveDocument } from '../../../src/renderer/src/live/change'
import { checkChange, withRepairs } from '../../../src/renderer/src/live/check'
import { mergeText } from '../../../src/renderer/src/live/mergeText'
import { between, isPosition, positionsFor } from '../../../src/renderer/src/live/positions'
import { randomFrom } from './random'
import type { Scene } from '../../../src/renderer/src/scene/model'

function start(): { document: LiveDocument; scene: Scene } {
  const editor = new Editor()
  editor.addShape('rectangle', { x: 0, y: 0, width: 100, height: 100 })
  editor.addShape('ellipse', { x: 200, y: 0, width: 100, height: 100 })
  editor.addShape('text', { x: 0, y: 200, width: 200, height: 30 }, { text: 'one two three' })
  const { scene } = editor.getState()
  return { scene, document: documentOf(scene) }
}
/** What someone does who sees this document. */
function edit(document: LiveDocument, act: (editor: Editor, scene: Scene) => void): Change {
  const editor = new Editor()
  const before = sceneOfDocument(document)
  editor.load(before)
  act(editor, before)
  return changeBetween(before, editor.getState().scene, document.positions)
}

describe('positions', () => {
  it('always has room in between', () => {
    const random = randomFrom(1)
    const list: string[] = []
    for (let i = 0; i < 3000; i++) {
      const at = random(4) === 0 ? 0 : random(list.length + 1)
      const position = between(list[at - 1] ?? null, list[at] ?? null)
      expect(isPosition(position)).toBe(true)
      if (at > 0) expect(position > list[at - 1]!).toBe(true)
      if (at < list.length) expect(position < list[at]!).toBe(true)
      list.splice(at, 0, position)
    }
  })
  it('stays short when things are added on top', () => {
    let last: string | null = null
    for (let i = 0; i < 10_000; i++) {
      const next: string = between(last, null)
      expect(last === null || next > last).toBe(true)
      last = next
    }
    expect(last!.length).toBeLessThanOrEqual(4)
  })
  it('moves as few as possible, also when two are in the same place', () => {
    const positions = positionsFor(['a', 'b', 'c', 'd'], {})
    expect(Object.keys(positionsFor(['b', 'c', 'd', 'a'], positions))).toEqual(['a'])
    expect(positionsFor(['a', 'b', 'c', 'd'], positions)).toEqual({})
    const same = { a: 'V', b: 'V', c: 'W' }
    const fixed = { ...same, ...positionsFor(['b', 'a', 'c'], same) }
    expect(fixed.b < fixed.a && fixed.a < fixed.c).toBe(true)
  })
})

describe('text', () => {
  it.each([
    ['one two three', 'one 2 three', 'one two three four', 'one 2 three four'],
    ['one two three', 'zero one two three', 'one two 3', 'zero one two 3'],
    ['one two three', 'one TWO three', 'one 2 three', 'one TWO three'],
    ['one two three', 'one three', 'one two three!', 'one three!'],
    ['', 'mine', 'theirs', 'theirsmine'],
    ['a\nb', 'a\nb\nc', 'z\nb', 'z\nb\nc'],
    ['same', 'new', 'new', 'new']
  ])('combines what two people did to "%s"', (before, mine, theirs, result) => expect(mergeText(before, mine, theirs)).toBe(result))
})

describe('changes', () => {
  it('keeps both when different things change', () => {
    const { document, scene } = start()
    const [box, , words] = scene.order
    const mine = edit(document, (e) => (e.select([box!]), e.styleSelection({ fill: '#112233' })))
    const theirs = edit(document, (e) => (e.select([box!]), e.styleSelection({ strokeWidth: 9 })))
    const typed = edit(document, (e) => (e.startEditing(words!), e.setEditingText('one two three four'), e.finishEditing()))
    const alsoTyped = edit(document, (e) => (e.startEditing(words!), e.setEditingText('1 two three'), e.finishEditing()))
    const result = [mine, theirs, typed, alsoTyped].reduce(applyChange, document)
    expect(result.elements[box!]).toMatchObject({ fill: '#112233', strokeWidth: 9 })
    expect(result.elements[words!]!.text).toBe('1 two three four')
  })

  it('undoes only what is still yours', () => {
    const { document, scene } = start()
    const [box, round] = scene.order
    const mine = edit(document, (e) => (e.select([box!, round!]), e.styleSelection({ fill: '#112233' })))
    const afterMine = applyChange(document, mine)
    const theirs = edit(afterMine, (e) => (e.select([box!]), e.styleSelection({ fill: '#445566' })))
    const now = applyChange(afterMine, theirs)
    const undone = applyChange(now, undoChange(mine, document, now))
    expect(undone.elements[box!]!.fill).toBe('#445566')
    expect(undone.elements[round!]).toEqual(document.elements[round!])
  })

  it('brings back what was deleted, in its place, and takes back what was added', () => {
    const { document, scene } = start()
    const removal = edit(document, (e) => (e.select([scene.order[0]!]), e.deleteSelection()))
    const without = applyChange(document, removal)
    expect(orderOf(without)).toHaveLength(2)
    const back = applyChange(without, undoChange(removal, document, without))
    expect(sceneOfDocument(back)).toEqual(scene)
    expect(isNothing(undoChange(removal, document, back))).toBe(true)
  })

  it('repairs a group that loses its parent while something joins it', () => {
    const { document, scene } = start()
    const grouping = edit(document, (e) => (e.select(scene.order.slice(0, 2)), e.groupSelection()))
    const grouped = applyChange(document, grouping)
    const group = Object.values(grouped.elements).find((e) => e.kind === 'group')!.id
    const inside = edit(grouped, (e) => e.moveInTree([scene.order[2]!], group, 'inside'))
    const removal = edit(grouped, (e) => (e.select([group]), e.deleteSelection()))
    const result = sceneOfDocument([removal, inside].reduce(applyChange, grouped))
    expect(result.order).toEqual([scene.order[2]])
    expect(result.elements[scene.order[2]!]!.parent).toBeNull()
  })

  it('moves a section that lands where another one just did', () => {
    const { document } = start()
    const section = (x: number) => (e: Editor) => e.addShape('section', { x, y: 1000, width: 400, height: 300 })
    const [first, second] = [edit(document, section(0)), edit(document, section(100))]
    const after = applyChange(document, first)
    const repaired = applyChange(after, withRepairs(after, checkChange(after, second), ['UNCLASSIFIED'], true))
    const [a, b] = Object.values(repaired.elements).filter((e) => e.kind === 'section')
    expect(Math.abs(b!.x - a!.x) >= 400 || Math.abs(b!.y - a!.y) >= 300).toBe(true)
  })

  it('never leaves a section above the drawing', () => {
    const { document } = start()
    const cui = { text: 'CUI', colour: '#502B85' }
    const withSection = applyChange(document, edit(document, (e) => (e.changeSettings({ marking: cui }), e.addShape('section', { x: 0, y: 1000, width: 400, height: 300 }))))
    const id = Object.values(withSection.elements).find((e) => e.kind === 'section')!.id
    const raise = edit(withSection, (e) => e.chooseMarking(cui, id))
    const lower = edit(withSection, (e) => e.chooseMarking({ text: 'UNCLASSIFIED', colour: '#007A33' }, null))
    for (const [first, second] of [[raise, lower], [lower, raise]] as const) {
      const after = applyChange(withSection, first)
      expect(applyChange(after, withRepairs(after, checkChange(after, second), ['UNCLASSIFIED', 'CUI'], true)).settings.marking?.text).toBe('CUI')
    }
  })

  it('drops nonsense from outside', () => {
    const { document, scene } = start()
    const [box] = scene.order
    const hostile = JSON.parse(
      `{"added":[{"id":"__proto__","kind":"rectangle"},{"id":"constructor","kind":"rectangle"},{"id":"ok","kind":"ellipse","width":"wide","extra":1},{"kind":"virus"}],
        "removed":["toString",7],"updated":{"${box}":{"x":"left","fill":"url(evil)","height":50,"id":"other"},"__proto__":{"polluted":true},"gone":{"x":1}},
        "positions":{"ok":"!!","${box}":"V0"},"texts":{},"layerSets":{"set":[{"id":1}],"removed":null,"order":"x"},"marking":{"text":"","colour":"red"}}`
    )
    const checked = checkChange(document, hostile)
    expect(checked.added.map((e) => e.id)).toEqual(['ok'])
    expect(checked.added[0]).toMatchObject({ width: 100 })
    expect(checked.added[0]).not.toHaveProperty('extra')
    expect(checked).toMatchObject({ removed: [], marking: null, layerSets: { set: [], removed: [], order: null } })
    // A damaged value falls back to its usual one, and never becomes the damaged one.
    expect(checked.updated[box!]).toMatchObject({ height: 50 })
    expect(JSON.stringify(checked)).not.toMatch(/evil|left|polluted/)
    expect(isPosition(checked.positions.ok)).toBe(true)
    expect(checked.positions[box!]).toBeUndefined()
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
    for (const input of [null, 3, [], 'x', { updated: [], added: {} }]) expect(isNothing({ ...checkChange(document, input) })).toBe(true)
  })
})
