import { encodeDrawing } from '../../../src/renderer/src/document/drva'
import { markings } from '../../../src/renderer/src/scene/settings'
import type { Comments } from '../../comments'
import type { Database } from '../../database'
import type { Drawings } from '../../drawings'
import type { Person } from '../../people'
import { madeUpPeople } from '../madeUpPeople'
import { folders, loose, type Sample, type SampleFolder } from './drawings'

const personOf = (id: string): Person => madeUpPeople.find((each) => each.id === id)!
const hour = 3_600_000

/** From lowest to highest. */
export const sampleMarkings: readonly string[] = markings.map(({ text }) => text)

/** Fills an empty server with the work of a small made-up company, for demos. */
export async function addSamples(database: Database, drawings: Drawings, comments: Comments): Promise<void> {
  for (const person of madeUpPeople) await drawings.remember(person)
  const now = Date.now()
  let count = 0

  const add = async (sample: Sample, folder: string | null, team: readonly string[]) => {
    const { name, by, make, with: guests = {}, comments: said = [] } = sample
    const owner = personOf(by)
    const scene = await make()
    const { id } = await drawings.create(owner, name, encodeDrawing(scene), folder)
    for (const [guest, role] of Object.entries(guests)) await drawings.share(owner, 'drawing', id, guest, role)

    // Spread over the past weeks, at times that differ from drawing to drawing.
    const age = count === 0 ? 1 : 3 + ((count * 37) % 101) * 9 + (count % 5)
    const editors = [by, ...team]
    await database.query('UPDATE drawings SET changed_at = $2, changed_by = $3 WHERE id = $1', [id, new Date(now - age * hour), editors[count % editors.length]])
    count++

    const shapes = scene.order.map((each) => scene.elements[each]!).filter(({ kind, locked }) => ['rectangle', 'symbol', 'freeform', 'table', 'note'].includes(kind) && !locked)
    const spot = shapes[Math.min(1, shapes.length - 1)]!
    let thread: string | null = null
    for (const [who, words] of said) {
      const person = personOf(who)
      await drawings.colourOf(person, id)
      const called = madeUpPeople.filter((each) => words.includes(`@${each.id}`))
      const text = called.reduce((all, each) => all.replaceAll(`@${each.id}`, `@${each.name}`), words)
      const mentions = called.map((each) => each.id)
      if (thread) await comments.reply(person, id, thread, text, mentions)
      else thread = (await comments.add(person, id, text, mentions, { element: spot.id, x: 1, y: 0, fallback: { x: spot.x + spot.width, y: spot.y } })).id
    }
    // Each answer an hour after the one before.
    await database.query(
      `UPDATE comments c SET time = $2::timestamptz + n.place * interval '1 hour'
       FROM (SELECT id, row_number() OVER (ORDER BY number) - $3::integer AS place FROM comments WHERE drawing_id = $1) n WHERE n.id = c.id`,
      [id, new Date(now - age * hour), said.length]
    )
    return id
  }

  for (const sample of loose) await add(sample, null, [])
  const addFolder = async ({ name, owner, members, drawings: inside, folders: deeper = [] }: SampleFolder, parent: string | null): Promise<void> => {
    const folder = await drawings.createFolder(personOf(owner), name, parent)
    for (const [member, role] of Object.entries(members)) await drawings.share(personOf(owner), 'folder', folder.id, member, role)
    const team = Object.keys(members).filter((member) => members[member as keyof typeof members] !== 'viewer')
    for (const sample of inside) await add(sample, folder.id, team)
    for (const each of deeper) await addFolder({ ...each, owner, members: {} }, folder.id)
  }
  for (const each of folders) await addFolder(each, null)

  // Something to go back to, and something to bring back.
  const alice = personOf('alice')
  const all = await drawings.list(alice)
  for (const { id, name, role } of all) {
    if (role !== 'viewer' && / - (?:System overview|Links under jamming)$|^Weekly meeting$/.test(name)) await drawings.saveVersion(alice, id, 'Agreed with the team', false)
  }
  const old = await add({ name: 'Old radar idea', by: 'alice', make: loose.find(({ name }) => name === 'Radar idea for small boats')!.make }, null, [])
  await drawings.remove(alice, old)
}
