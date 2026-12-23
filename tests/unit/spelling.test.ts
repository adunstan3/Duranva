import { expect, it } from 'vitest'
import { countMatches } from '../../src/renderer/src/editor/find'
import { loadChecker } from '../../src/renderer/src/spelling/checker'
import { isOwnWord, ownWords, parseWords, wordsIn } from '../../src/renderer/src/spelling/words'
import { createElement } from '../../src/renderer/src/scene/defaults'

it('finds words, but not addresses, file names and numbers', () => {
  expect(wordsIn("The radio's range, and/or its ‘power’.")).toEqual(['The', "radio's", 'range', 'and', 'or', 'its', 'power'])
  expect(wordsIn('See https://durandal.us/x or plan_final.drva, a@b.us, 3km, AN/PRC-117G, C2')).toEqual(['See', 'or'])
  expect(wordsIn('Range 5 km\nZürich')).toEqual(['Range', 'km', 'Zürich'])
})

it('checks and suggests with the dictionary that comes with the app', async () => {
  const checker = await loadChecker()
  expect(['antenna', 'Antenna', 'ANTENNA', 'radio’s'].map(checker.isCorrect)).toEqual([true, true, true, true])
  expect(checker.isCorrect('anntenna')).toBe(false)
  expect(checker.suggest('anntenna')).toContain('antenna')
})

it("knows the user's own words", () => {
  const own = ownWords(parseWords('KRAKEN, Quillfish\nzorble'))
  expect(['KRAKEN', "KRAKEN's", 'Zorble', 'SATCOM'].map((word) => isOwnWord(word, own))).toEqual([true, true, true, true])
  expect(['Kraken', 'quillfish'].map((word) => isOwnWord(word, own))).toEqual([false, false])
})

it('changes whole words only', () => {
  const element = { ...createElement('rectangle', { x: 0, y: 0, width: 100, height: 60 }, 'Rectangle 1'), text: 'teh tehran TEH teh.' }
  expect(countMatches(element, 'teh', { matchCase: true, wholeWords: true })).toBe(2)
})
