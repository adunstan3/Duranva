import { describe, expect, it } from 'vitest'
import { Comments } from '../../../server/comments'
import { openDatabase } from '../../../server/database'
import { Drawings } from '../../../server/drawings'
import { MadeUpPeople } from '../../../server/local/madeUpPeople'
import { folders, loose } from '../../../server/local/samples/drawings'
import { addSamples, sampleMarkings } from '../../../server/local/samples/seed'
import { libraryItems } from '../../../src/renderer/src/library/library'
import { sectionsAbove } from '../../../src/renderer/src/scene/marking'
import type { DrawingInfo, FolderInfo, Mention } from '../../../src/shared/sharing'
import { startServer } from './setup'

describe('the drawings in a demo', () => {
  const all = [...loose, ...folders.flatMap(({ drawings, folders = [] }) => [...drawings, ...folders.flatMap((each) => each.drawings)])]

  it('are about a hundred, with names of their own', () => {
    expect(all.length).toBeGreaterThan(90)
    expect(new Set(all.map(({ name }) => name)).size).toBe(all.length)
  })

  it('only use what the library has, keep arrows attached, and show many features', async () => {
    const known = new Set(libraryItems.map(({ id }) => id))
    const seen = new Set<string>()
    for (const { name, make } of all) {
      const { elements, order, settings } = await make()
      expect(order.length, name).toBeGreaterThan(3)
      if (settings.layerSets.length > 0) seen.add('layer sets')
      for (const element of Object.values(elements)) {
        seen.add(element.kind)
        if (element.kind === 'symbol' && !element.symbol!.startsWith('military/')) expect(known, `${name}: ${element.symbol}`).toContain(element.symbol)
        if (element.kind === 'image') expect(element.asset, name).toBeTruthy()
        if (element.kind === 'arrow' && element.link !== 'plain') seen.add(element.link)
        if (element.isMaster) seen.add('master')
        if (element.list !== 'none') seen.add(element.list)
        for (const value of [element.x, element.y, element.width, element.height]) expect(Number.isFinite(value), `${name}: ${element.name}`).toBe(true)
      }
    }
    for (const feature of ['rectangle', 'ellipse', 'diamond', 'text', 'arrow', 'table', 'note', 'image', 'symbol', 'coverage', 'freeform', 'section', 'layer sets', 'radio', 'radar', 'wired', 'jammed', 'master', 'bullet', 'number']) expect(seen, feature).toContain(feature)
  })

  it('show sections with a lower classification than the drawing, and never a higher one', async () => {
    const drawn = await Promise.all(all.map(({ make }) => make()))
    const mixed = drawn.filter(({ settings, elements }) => Object.values(elements).some(({ marking }) => marking && marking.text !== settings.marking!.text))
    expect(mixed.length).toBeGreaterThan(1)
    for (const scene of drawn) expect(sectionsAbove(scene, scene.settings.marking!)).toEqual([])
  })

  it('are shared like in a real team', async () => {
    const database = await openDatabase()
    const people = new MadeUpPeople()
    const drawings = new Drawings(database, people, sampleMarkings)
    await addSamples(database, drawings, new Comments(database, drawings))
    const { as, close } = await startServer(['UNCLASSIFIED'], database, people)
    const seenBy = async (id: string) => {
      const [list, inFolders, mentions] = await Promise.all(['/drawings', '/folders', '/mentions'].map(async (url) => (await as(id).send('GET', url)).body))
      return { list: list as DrawingInfo[], folders: (inFolders as FolderInfo[]).map(({ name }) => name), mentions: mentions as Mention[] }
    }
    const [alice, frank] = [await seenBy('alice'), await seenBy('frank')]
    expect(alice.list.length).toBeGreaterThan(50)
    expect(alice.list[0]!.name).toBe('Start here')
    expect(alice.list.filter(({ deletedAt }) => deletedAt).map(({ name }) => name)).toEqual(['Old radar idea'])
    expect(alice.folders).toContain('Antenna Test Range')
    const markings = new Map(alice.list.map(({ name, marking }) => [name, marking]))
    expect(new Set(markings.values())).toEqual(new Set(['UNCLASSIFIED', 'CUI', 'SECRET', 'SECRET//REL TO USA, FVEY']))
    expect(alice.folders).toContain('Installation')
    expect(alice.mentions.length).toBeGreaterThan(1)
    expect(frank.folders).not.toContain('Antenna Test Range')
    expect(frank.list.map(({ name }) => name)).not.toContain('Songs I can play')
    expect(new Set(alice.list.map(({ changedAt }) => changedAt)).size).toBe(alice.list.length)
    await close()
  }, 60_000)
})
