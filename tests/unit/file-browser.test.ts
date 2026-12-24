import { expect, it } from 'vitest'
import { changedInside, commonActions, foldersAround, foldersInOwnOrder, formatDay, innermostFirst, inOwnOrder, isAboveCui, markingInside, nextOrder, outermost, ownerOf, pathOf, placedBeside, selectionAfter, sortableDrawing, sortBy, type Column, type FileItem, type Shared } from '../../src/renderer/src/panels/files/items'
import { copyName, markInName } from '../../src/shared/fileNames'
import type { DrawingInfo, FolderInfo } from '../../src/shared/sharing'

const drawing = (name: string, place: number | null) => ({ id: name, name, place }) as DrawingInfo
const folder = (name: string, parent: string | null = null, place: number | null = null): FolderInfo => ({ id: name, name, role: 'owner', parent, place, owners: [] })
const names = (all: readonly { name: string }[]) => all.map(({ name }) => name).join(' ')

it('keeps an own order, with new things where they stand out', () => {
  // As they come from the server, with the latest change first.
  expect(names(inOwnOrder([drawing('b10', 2), drawing('new', null), drawing('b9', 1), drawing('a', 3)]))).toBe('new b9 b10 a')
  expect(names(foldersInOwnOrder([folder('d'), folder('c'), folder('a', null, 2), folder('b', null, 1)]))).toBe('b a c d')
})

it('sorts by any column, both ways', () => {
  const file = (name: string, role: string, owner: string, marking: string, changedAt: string) => ({ name, role, owners: [owner], marking, changedAt }) as unknown as DrawingInfo
  const files = [file('b10', 'viewer', 'Carol', 'CUI', '2026-03-01'), file('b9', 'owner', 'Zoe', 'SECRET', '2026-01-01'), file('a', 'editor', 'Bob', 'UNCLASSIFIED', '2026-02-01')]
  const by = (column: Column, isReversed = false) => names(sortBy(files, { column, isReversed }, sortableDrawing))
  expect([by('name'), by('name', true)]).toEqual(['a b9 b10', 'b10 b9 a'])
  expect([by('changed'), by('changed', true)]).toEqual(['b10 a b9', 'b9 a b10'])
  expect([by('marking'), by('marking', true)]).toEqual(['b9 b10 a', 'a b10 b9'])
  expect([by('owner'), by('owner', true)]).toEqual(['b9 a b10', 'b10 a b9'])
  // An empty folder stays at the end either way.
  const some = [{ name: 'empty', owner: 'me', marking: null, changed: null }, ...files.map(sortableDrawing)]
  for (const isReversed of [false, true]) expect(sortBy(some, { column: 'changed', isReversed }, (item) => item).at(-1)!.name).toBe('empty')
})

it('sorts by a heading, then the other way around, then not at all', () => {
  const once = nextOrder(null, 'name')
  expect(once).toEqual({ column: 'name', isReversed: false })
  expect(nextOrder(once, 'name')).toEqual({ column: 'name', isReversed: true })
  expect(nextOrder(nextOrder(once, 'name'), 'name')).toBeNull()
  expect(nextOrder(once, 'changed')).toEqual({ column: 'changed', isReversed: false })
})

it('says who owns something', () => {
  expect(ownerOf({ role: 'owner', owners: ['Alice', 'Bob'] })).toBe('me')
  expect(ownerOf({ role: 'viewer', owners: ['Alice'] })).toBe('Alice')
  expect(ownerOf({ role: 'viewer', owners: ['Alice', 'Bob', 'Carol'] })).toBe('Alice + 2')
})

it('puts something above or below another, from the same list or elsewhere', () => {
  expect(placedBeside(['a', 'b', 'c'], ['c'], 'a', 'above')).toEqual(['c', 'a', 'b'])
  expect(placedBeside(['a', 'b', 'c'], ['a'], 'b', 'below')).toEqual(['b', 'a', 'c'])
  expect(placedBeside(['a', 'b'], ['x'], 'b', 'below')).toEqual(['a', 'b', 'x'])
  expect(placedBeside(['a', 'b', 'c', 'd'], ['a', 'c'], 'd', 'below')).toEqual(['b', 'd', 'a', 'c'])
})

it('knows what is around a folder, even if something is wrong', () => {
  const folders = [folder('Project'), folder('Photos', 'Project'), folder('Pier', 'Photos'), folder('x', 'y'), folder('y', 'x')]
  expect(pathOf(folders, 'Pier')).toBe('Project / Photos / Pier')
  expect(pathOf(folders, null)).toBe('')
  expect(foldersAround(folders, 'x')).toHaveLength(2)
})

it('writes a day without the time, and only another year', () => {
  const year = new Date().getFullYear()
  expect(formatDay(new Date(year, 2, 5, 14, 30).getTime())).not.toMatch(new RegExp(`${year}|:`))
  expect(formatDay(new Date(year - 1, 2, 5).getTime())).toContain(String(year - 1))
})

it('gives a folder the highest classification inside it, however deep', () => {
  const folders = [folder('Project'), folder('Photos', 'Project'), folder('Pier', 'Photos'), folder('Other'), folder('Empty')]
  const marked = (name: string, place: string | null, marking: string) => ({ ...drawing(name, null), folder: place, marking }) as DrawingInfo
  const drawings = [marked('a', 'Project', 'UNCLASSIFIED'), marked('b', 'Photos', 'CUI'), marked('c', 'Other', 'UNCLASSIFIED'), marked('d', 'Other', 'UNCLASSIFIED'), marked('e', null, 'TOP SECRET')]
  const inside = (id: string, more: DrawingInfo[] = []) => markingInside(id, folders, [...more, ...drawings], [])
  expect(['Project', 'Photos', 'Pier', 'Other', 'Empty'].map((id) => inside(id))).toEqual(['CUI', 'CUI', null, 'UNCLASSIFIED', null])
  const secret = [marked('f', 'Pier', 'SECRET')]
  expect(['Project', 'Photos', 'Pier', 'Other'].map((id) => inside(id, secret))).toEqual(['SECRET', 'SECRET', 'SECRET', 'UNCLASSIFIED'])
  const dated = [{ ...marked('h', 'Pier', 'CUI'), changedAt: '2026-01-02' }, { ...marked('i', 'Project', 'CUI'), changedAt: '2026-01-01' }]
  expect(changedInside('Project', folders, dated)).toBe(Date.parse('2026-01-02'))
  expect(changedInside('Empty', folders, dated)).toBeNull()
  // The user's own classifications count where the user put them.
  const own = [{ text: 'COMPANY ONLY', colour: '', after: 'UNCLASSIFIED' }]
  expect(markingInside('Other', folders, [...drawings, marked('g', 'Other', 'COMPANY ONLY')], own)).toBe('COMPANY ONLY')
  expect(markingInside('Project', folders, [...drawings, marked('g', 'Project', 'COMPANY ONLY')], own)).toBe('CUI')
})

it('points out what is above CUI', () => {
  expect(['UNCLASSIFIED', 'CUI', 'SECRET', 'SECRET//NOFORN'].map(isAboveCui)).toEqual([false, false, true, true])
  expect(isAboveCui(null)).toBe(false)
  expect(['Plan', 'Plan (CUI)', 'Plan (SECRET)', 'Plan (TOP SECRET-SI) (2)', 'Plan (SECRETARY)'].map(markInName)).toEqual([null, null, 'SECRET', 'TOP SECRET-SI', null])
})

it('selects one, several apart, or everything between two', () => {
  const all = ['a', 'b', 'c', 'd', 'e']
  const [plain, ctrl, shift, both] = [[false, false], [true, false], [false, true], [true, true]].map(([ctrlKey, shiftKey]) => ({ ctrlKey: ctrlKey!, shiftKey: shiftKey! }))
  expect(selectionAfter(all, ['a', 'b'], 'a', 'd', plain!)).toEqual(['d'])
  expect(selectionAfter(all, ['a'], 'a', 'd', ctrl!)).toEqual(['a', 'd'])
  expect(selectionAfter(all, ['a', 'd'], 'a', 'a', ctrl!)).toEqual(['d'])
  expect(selectionAfter(all, ['b'], 'b', 'd', shift!)).toEqual(['b', 'c', 'd'])
  expect(selectionAfter(all, ['d'], 'd', 'b', shift!)).toEqual(['b', 'c', 'd'])
  expect(selectionAfter(all, ['a', 'c'], 'c', 'd', both!)).toEqual(['a', 'c', 'd'])
  // Without a start, or if that's gone.
  expect(selectionAfter(all, [], null, 'c', shift!)).toEqual(['c'])
  expect(selectionAfter(all, ['x'], 'x', 'c', shift!)).toEqual(['c'])
})

it('only offers what can be done with everything that is selected', () => {
  const done: string[] = []
  const [remove, move] = [(items: readonly FileItem[]) => void done.push(items.map(({ key }) => key).join()), () => {}]
  const item = (key: string, ...actions: FileItem['actions'][number][]): FileItem => ({ key, name: key, actions })
  const [run, a, b] = [() => {}, 'a', 'b']
  const items = [item(a, { label: 'People', run }, { label: 'Move', run, runAll: move }, { label: 'Delete', run, runAll: remove }), item(b, { label: 'People', run }, { label: 'Delete', run, runAll: remove })]
  const actions = commonActions(items)
  expect(actions.map(({ label }) => label)).toEqual(['Delete'])
  actions[0]!.run()
  expect(done).toEqual(['a,b'])
  // The same word for something else, such as a draft.
  expect(commonActions([items[0]!, item('c', { label: 'Delete', run, runAll: () => {} })])).toEqual([])
})

it('moves folders with what is in them, and empties them before they go', () => {
  const folders = [folder('Project'), folder('Photos', 'Project'), folder('Other')]
  const inFolder = (name: string, place: string | null): Shared => ({ kind: 'drawing', info: { ...drawing(name, null), folder: place } })
  const some: Shared[] = [{ kind: 'folder', info: folders[0]! }, { kind: 'folder', info: folders[1]! }, inFolder('pier', 'Photos'), inFolder('loose', null)]
  const ids = (all: readonly Shared[]) => all.map(({ info }) => info.id)
  expect(ids(outermost(some, folders))).toEqual(['Project', 'loose'])
  expect(ids(innermostFirst(some, folders))).toEqual(['pier', 'loose', 'Photos', 'Project'])
})

it('names copies, with the classification at the end', () => {
  expect([copyName('Plan', 1), copyName('Plan', 2), copyName('Plan (SECRET)', 1), copyName('Plan (SECRET)', 3)]).toEqual(['Plan copy', 'Plan copy 2', 'Plan copy (SECRET)', 'Plan copy 3 (SECRET)'])
})
