import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { workElements, workTemplates } from '../../src/renderer/src/library/workTemplates'
import { boundsOf } from '../../src/renderer/src/scene/geometry'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

it.each(workTemplates.map((template) => [template.name, template] as const))('%s comes as one group, with arrows that stay attached', (name, template) => {
  const editor = new Editor()
  editor.addCopies(workElements(template), { x: 0, y: 0 }, false)
  const { scene, selection } = editor.getState()
  expect(selection).toEqual([])
  const all = elementsInOrder(scene)
  const [group] = all
  expect(all.filter((e) => e.parent === null).map((e) => [e.kind, e.name])).toEqual([['group', name]])
  for (const element of all.slice(1)) {
    expect(Object.values(boundsOf(element)).every(Number.isFinite)).toBe(true)
    for (const end of [element.startAttachment, element.endAttachment]) if (end) expect(scene.elements[end.id]?.parent).toBe(group!.id)
  }
  // Adding one is a single step.
  editor.undo()
  expect(editor.getState().scene.order).toEqual([])
})
