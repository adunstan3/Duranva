import { expect, it } from 'vitest'
import { fileMark, markedName } from '../../src/shared/fileNames'

it('writes a classification so that Windows allows it in a name', () => {
  expect(['CUI', 'SECRET//NOFORN', ' : ', '', undefined, 'UNCLASSIFIED', 'Unclassified'].map(fileMark)).toEqual([null, 'SECRET-NOFORN', '-', null, null, null, null])
  expect(fileMark('A'.repeat(200))).toHaveLength(60)
})

it('puts the classification in a name once, in place of another', () => {
  expect(markedName('Plan', 'CUI')).toBe('Plan (CUI)')
  expect(markedName('Plan (CUI)', 'CUI')).toBe('Plan (CUI)')
  expect(markedName('Plan (CUI) (2)', 'CUI')).toBe('Plan (CUI) (2)')
  expect(markedName('Plan (CUI)', 'SECRET')).toBe('Plan (SECRET)')
  expect(markedName('Plan (SECRET)', 'SECRET-NOFORN')).toBe('Plan (SECRET-NOFORN)')
  expect(markedName('Plan (SECRET-REL TO USA, FVEY)', 'CUI')).toBe('Plan (CUI)')
  // Without knowing that the app put it there, it stays.
  expect(markedName('Plan (SECRET)', null)).toBe('Plan (SECRET)')
  expect(markedName('Plan (SECRET) (2)', null, 'SECRET')).toBe('Plan (2)')
  expect(markedName('Plan (COMPANY)', 'SECRET', 'COMPANY')).toBe('Plan (SECRET)')
})
