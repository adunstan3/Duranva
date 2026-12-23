import { strFromU8, unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { packReport } from '../../src/renderer/src/feedback/report'
import { withoutHome } from '../../src/shared/privacy'

it('hides the name of the user however a path is written', () => {
  const home = 'C:\\Users\\Pat Smith'
  expect(withoutHome('Open C:\\Users\\Pat Smith\\plan.drva', home)).toBe('Open ~\\plan.drva')
  expect(withoutHome('file:///c:/users/Pat%20Smith/app/index.js:3', home)).toBe('file:///~/app/index.js:3')
  expect(withoutHome('"C:\\\\Users\\\\Pat Smith\\\\a"', home)).toBe('"~\\\\a"')
  expect(withoutHome('D:\\Shared\\plan.drva', home)).toBe('D:\\Shared\\plan.drva')
})

it('packs only what was agreed to', () => {
  const base = { description: 'It broke\nbadly', system: 'Duranva 1', log: 'error: x', picture: null, drawing: null }
  const files = unzipSync(packReport(base))
  expect(Object.keys(files)).toEqual(['report.txt', 'log.txt'])
  expect(strFromU8(files['report.txt']!)).toContain('It broke\r\nbadly')
  expect(Object.keys(unzipSync(packReport({ ...base, picture: new Uint8Array(1), drawing: new Uint8Array(1) })))).toHaveLength(4)
})
