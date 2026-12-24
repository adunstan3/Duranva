import { expect, it } from 'vitest'
import { foldersAround, formatDay, isAboveCui, markingInside, pathOf, placedBeside, sortDrawings, sortFolders } from '../../src/renderer/src/panels/files/items'
import { markInName } from '../../src/shared/fileNames'
import type { DrawingInfo, FolderInfo } from '../../src/shared/sharing'

const drawing = (name: string, place: number | null) => ({ id: name, name, place }) as DrawingInfo
const folder = (name: string, parent: string | null = null, place: number | null = null): FolderInfo => ({ id: name, name, role: 'owner', parent, place })
const names = (all: readonly { name: string }[]) => all.map(({ name }) => name).join(' ')

it('sorts by name, by the last change or in an own order, with new things where they stand out', () => {
  // As they come from the server, with the latest change first.
  const drawings = [drawing('b10', 2), drawing('new', null), drawing('b9', 1), drawing('a', 3)]
  expect(names(sortDrawings(drawings, 'latest'))).toBe('b10 new b9 a')
  expect(names(sortDrawings(drawings, 'name'))).toBe('a b9 b10 new')
  expect(names(sortDrawings(drawings, 'mine'))).toBe('new b9 b10 a')
  const folders = [folder('d'), folder('c'), folder('a', null, 2), folder('b', null, 1)]
  expect(names(sortFolders(folders, 'mine'))).toBe('b a c d')
  expect(names(sortFolders(folders, 'latest'))).toBe('a b c d')
})

it('puts something above or below another, from the same list or elsewhere', () => {
  expect(placedBeside(['a', 'b', 'c'], 'c', 'a', 'above')).toEqual(['c', 'a', 'b'])
  expect(placedBeside(['a', 'b', 'c'], 'a', 'b', 'below')).toEqual(['b', 'a', 'c'])
  expect(placedBeside(['a', 'b'], 'x', 'b', 'below')).toEqual(['a', 'b', 'x'])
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
