import { fileMark, markedName } from '../../../shared/fileNames'
import type { AgentFileType, AgentsApi } from '../../../shared/agents'
import { encodeDrawing } from '../document/drva'
import { locationName, type DocumentSession } from '../document/session'
import type { Editor } from '../editor/editor'
import { movePatches } from '../editor/transform'
import { renderPptx } from '../export/pptx'
import { rasteriser, renderPages, renderPng, renderSvg } from '../export/render'
import { pageTargets, pictureTarget, type ExportTarget } from '../export/targets'
import { searchLibrary } from '../library/library'
import { boundsOf, unionBounds, type Point } from '../scene/geometry'
import { highestOf, keyOf, versionsAbove } from '../scene/marking'
import { elementsInOrder, pageFormats, type ElementId, type ElementPatch, type Scene, type SceneElement } from '../scene/model'
import { markings, type Marking } from '../scene/settings'
import { isLocked, movablesIn, withDescendants } from '../scene/tree'
import { AgentError, describe, elementsFrom, makeable, patchFrom, type Given } from './elements'

export type Content = { readonly type: 'text'; readonly text: string } | { readonly type: 'image'; readonly data: string; readonly mimeType: string }

export interface Tool {
  readonly name: string
  readonly description: string
  /** What it can be given, as JSON Schema. */
  readonly input?: Readonly<Record<string, object>>
  readonly needed?: readonly string[]
  /** Whether it changes the drawing, or which one is open. */
  readonly changes?: boolean
  run(given: Given): Promise<unknown> | unknown
}

/** So that one answer doesn't fill all that an agent can remember. */
const mostElements = 200
const mostAdded = 500
/** In pixels, along the longer side of a picture. */
const pictureSize = 1400

const text = (description: string) => ({ type: 'string', description })
const texts = (description: string) => ({ type: 'array', items: { type: 'string' }, description })
const number = (description: string) => ({ type: 'number', description })
const flag = (description: string) => ({ type: 'boolean', description })

const looks = {
  name: text('Shown in the list of layers. For a section, its title.'),
  text: text('The words in it, or beside an arrow.'),
  x: number('Left edge.'),
  y: number('Top edge. Larger is further down.'),
  width: number('Width.'),
  height: number('Height.'),
  rotation: number('In degrees, clockwise.'),
  fill: text('Like #DCEAF4, or transparent.'),
  stroke: text('Colour of the border or line, like #084A79.'),
  strokeWidth: number('Thickness of the border or line.'),
  strokeStyle: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
  textColor: text('Like #001828.'),
  fontSize: number('Height of the letters.'),
  bold: { type: 'boolean' },
  italic: { type: 'boolean' },
  align: { type: 'string', enum: ['left', 'center', 'right'] },
  cells: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'For a table: its rows, each a list of cells.' }
}

const base64 = (bytes: Uint8Array): string => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

const isOpen = (marking: Marking | null) => !marking || keyOf(marking.text) === 'UNCLASSIFIED'

/** Whether anything in a drawing is above UNCLASSIFIED, CUI included. Agents can send what they read to other computers. */
export const isGuarded = (scene: Scene): boolean =>
  !isOpen(scene.settings.marking) ||
  elementsInOrder(scene).some((e) => e.kind === 'section' && !isOpen(e.marking)) ||
  versionsAbove(scene.settings.versions, markings[0]!).length > 0

/** Some sections as a drawing of their own, with the masters they use but without earlier versions. */
export function sectionsAlone(scene: Scene, ids: readonly ElementId[]): Scene {
  const masters = ids.map((id) => scene.elements[id]?.master).filter((id) => id !== null && id !== undefined)
  const order = withDescendants(scene, [...ids, ...masters])
  const kept = new Set(order)
  const cut = (element: SceneElement): SceneElement => {
    const { startAttachment, endAttachment } = element
    return {
      ...element,
      startAttachment: startAttachment && kept.has(startAttachment.id) ? startAttachment : null,
      endAttachment: endAttachment && kept.has(endAttachment.id) ? endAttachment : null
    }
  }
  const marking = highestOf(scene, ids)
  return { ...scene, order, elements: Object.fromEntries(order.map((id) => [id, cut(scene.elements[id]!)])), settings: { ...scene.settings, marking, versions: [] } }
}

export function createTools(editor: Editor, session: DocumentSession, agents: AgentsApi): Tool[] {
  /** The drawing as an agent last left it, so that it can only undo its own work. */
  let ownWork: Scene | null = null
  const nameNow = () => locationName(session.getState().location) ?? 'Untitled'

  /** The open drawing, if the agent may use it. */
  async function drawing(): Promise<Scene> {
    if (!session.getState().location) throw new AgentError('No drawing is open. Use list_drawings and open_drawing, or new_drawing.')
    const { scene } = editor.getState()
    if (isGuarded(scene) && !(await agents.getState()).allowsSensitive) {
      throw new AgentError("The open drawing is classified above UNCLASSIFIED, and the user doesn't let agents use those.")
    }
    return scene
  }

  /** The open drawing, if it can be changed right now. */
  async function changeable(): Promise<Scene> {
    const scene = await drawing()
    const { limits, preview, editing } = editor.getState()
    if (limits.isReadOnly) throw new AgentError('The user can only look at this drawing.')
    if (editing || Object.keys(preview).length > 0) throw new AgentError('The user is changing something this very moment. Try again in a few seconds.')
    return scene
  }

  function done(isChanged: boolean): void {
    if (!isChanged) throw new AgentError('Nothing changed. It was the same already, or Duranva is asking the user something about it.')
    ownWork = editor.getState().scene
  }

  const elementFrom = (scene: Scene, id: unknown): SceneElement => {
    const element = scene.elements[String(id)]
    if (!element) throw new AgentError(`There's no element “${String(id)}”. Use read_drawing for the IDs.`)
    return element
  }
  const listFrom = (value: unknown, name: string): unknown[] => {
    if (!Array.isArray(value) || value.length === 0) throw new AgentError(`“${name}” has to be a list with something in it.`)
    return value
  }
  const idsFrom = (scene: Scene, value: unknown) => listFrom(value, 'ids').map((id) => elementFrom(scene, id).id)
  const free = (scene: Scene, ids: readonly ElementId[]) => {
    const locked = ids.find((id) => isLocked(scene, id))
    if (locked) throw new AgentError(`“${scene.elements[locked]!.name}” is locked. Only the user can unlock it.`)
    return ids
  }

  /** Sections by title or ID. */
  const sectionsFrom = (scene: Scene, value: unknown): SceneElement[] | null => {
    if (value === undefined || value === null) return null
    const all = elementsInOrder(scene).filter((e) => e.kind === 'section')
    return listFrom(value, 'sections').map((wanted) => {
      const found = all.find((e) => e.id === wanted) ?? all.find((e) => e.name.toLowerCase() === String(wanted).toLowerCase())
      if (!found) throw new AgentError(`There's no section “${String(wanted)}”. The sections are: ${all.map((e) => e.name).join(', ') || 'none'}.`)
      return found
    })
  }

  /** Below everything, for what has no place of its own. */
  const freeSpot = (scene: Scene): Point => {
    const all = unionBounds(elementsInOrder(scene).filter((e) => e.kind !== 'group').map(boundsOf))
    return all ? { x: all.x, y: all.y + all.height + 80 } : { x: 0, y: 0 }
  }

  async function findFile(name: string) {
    const files = await agents.listFiles()
    const wanted = name.toLowerCase().replace(/\.drva$/, '')
    const file = files.find((each) => each.path === name) ?? files.find((each) => each.name.toLowerCase() === wanted)
    if (!file) throw new AgentError(`There's no drawing “${name}” in the folder for agents. It has: ${files.map((each) => each.name).join(', ') || 'none'}.`)
    return file
  }

  return [
    {
      name: 'list_drawings',
      description: 'Lists the drawings in the folder that the user shares with agents, and says which drawing is open now.',
      run: async () => ({
        open: session.getState().location ? nameNow() : null,
        folder: (await agents.getState()).folder,
        drawings: (await agents.listFiles()).map(({ name, modified }) => ({ name, changed: new Date(modified).toISOString() }))
      })
    },
    {
      name: 'open_drawing',
      description: 'Opens a drawing from the folder for agents, in the window the user sees. What was open is saved first.',
      input: { name: text('As in list_drawings.') },
      needed: ['name'],
      changes: true,
      run: async ({ name }) => {
        const file = await findFile(String(name))
        await session.open(file.path)
        const { location } = session.getState()
        if (!location || !('file' in location) || location.file.path !== file.path) throw new AgentError("It couldn't be opened.")
        await drawing()
        return `“${file.name}” is open.`
      }
    },
    {
      name: 'new_drawing',
      description: 'Starts an empty drawing, in the window the user sees. What was open is saved first. Use save to give it a name.',
      changes: true,
      run: async () => {
        const before = session.getState().location
        await session.createNew()
        if (session.getState().location === before) throw new AgentError("The open drawing couldn't be saved, so it stays open.")
        return 'An empty drawing is open.'
      }
    },
    {
      name: 'read_drawing',
      description: `Says what is in the open drawing: its sections, shapes, words and arrows, with their IDs and positions. Gives ${mostElements} elements at a time.`,
      input: {
        sections: texts('Only what is in these sections, by title or ID.'),
        containing: text('Only elements with these words in their text or name.'),
        withStyle: flag('Also give colours, lines and letters.'),
        after: number('How many elements to skip, to read on.')
      },
      run: async ({ sections, containing, withStyle, after }) => {
        const scene = await drawing()
        const chosen = sectionsFrom(scene, sections)
        const ids = chosen ? withDescendants(scene, chosen.map((e) => e.id)) : scene.order
        const words = typeof containing === 'string' ? containing.toLowerCase() : ''
        const all = ids
          .map((id) => scene.elements[id]!)
          .filter((e) => !words || [e.name, e.text, ...e.cells.flat()].some((part) => part.toLowerCase().includes(words)))
        const start = Math.max(0, Math.floor(Number(after) || 0))
        const shown = all.slice(start, start + mostElements)
        return {
          name: nameNow(),
          classification: scene.settings.marking?.text ?? null,
          total: all.length,
          elements: shown.map((e) => describe(scene, e, withStyle === true)),
          ...(start + shown.length < all.length && { more: `Use after: ${start + shown.length} for the rest.` })
        }
      }
    },
    {
      name: 'see_drawing',
      description: 'Gives a picture of the open drawing, of a section or of some elements.',
      input: { section: text('Its title or ID.'), ids: texts('Only these elements.') },
      run: async ({ section, ids }) => {
        const scene = await drawing()
        const chosen = section === undefined ? null : sectionsFrom(scene, [section])
        const target = chosen ? pageTargets(scene, chosen.map((e) => e.id), true)[0] : pictureTarget(scene, nameNow(), ids === undefined ? undefined : idsFrom(scene, ids), true)
        if (!target) return 'There is nothing to see yet.'
        const scale = Math.min(2, pictureSize / Math.max(target.bounds.width, target.bounds.height))
        return [{ type: 'image', data: base64(await renderPng(target, scale, false)), mimeType: 'image/png' }] satisfies Content[]
      }
    },
    {
      name: 'add_elements',
      description: 'Adds shapes, words, tables, symbols, arrows and sections to the open drawing, as one step that the user can undo. Without x and y, they go below what is there.',
      input: {
        elements: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: [...makeable] },
              key: text('A name of your choice, so that arrows and “inside” in this list can refer to it.'),
              ...looks,
              from: text('For an arrow: the key or ID of what it starts at.'),
              to: text('For an arrow: the key or ID of what it points to.'),
              points: { type: 'array', items: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } }, description: 'For an arrow that is not joined to anything.' },
              route: { type: 'string', enum: ['straight', 'elbow', 'curved'], description: 'For an arrow.' },
              symbol: text('For a symbol: its ID from find_symbols.'),
              format: { type: 'string', enum: ['free', ...Object.keys(pageFormats)], description: 'For a section: a page or slide size.' },
              inside: text('The key or ID of the section it belongs in. Its position is still on the whole canvas.')
            },
            required: ['type']
          }
        }
      },
      needed: ['elements'],
      changes: true,
      run: async ({ elements }) => {
        const scene = await changeable()
        const list = listFrom(elements, 'elements') as Given[]
        if (list.length > mostAdded) throw new AgentError(`Add at most ${mostAdded} at a time.`)
        if (list.some((each) => typeof each !== 'object' || each === null)) throw new AgentError('Each element has to be an object with a type.')
        const made = elementsFrom(scene, list, (label, others) => editor.nextName(label, others), freeSpot(scene))
        done(editor.addElements(made))
        const now = editor.getState().scene
        return { added: made.map((e) => describe(now, now.elements[e.id]!, false)) }
      }
    },
    {
      name: 'change_elements',
      description: 'Changes elements of the open drawing, as one step that the user can undo. Joined arrows follow, and a section or group brings along what is in it. Only give what should change.',
      input: { elements: { type: 'array', items: { type: 'object', properties: { id: text('From read_drawing.'), ...looks }, required: ['id'] } } },
      needed: ['elements'],
      changes: true,
      run: async ({ elements }) => {
        const scene = await changeable()
        const list = listFrom(elements, 'elements') as Given[]
        const patches: Record<ElementId, ElementPatch> = {}
        for (const { id, ...given } of list) {
          const element = elementFrom(scene, id)
          free(scene, [element.id])
          const fixed = ['key', 'type', 'from', 'to', 'points', 'symbol', 'format', 'inside', ...(element.kind === 'arrow' ? ['x', 'y', 'width', 'height', 'rotation'] : [])].find((key) => given[key] !== undefined)
          if (fixed) throw new AgentError(`The ${fixed} of this ${element.kind} can't be changed. Delete it and add another.`)
          const { x, y, ...patch } = patchFrom(given, element)
          if (x !== undefined || y !== undefined) {
            const holds = element.kind === 'section' || element.kind === 'group'
            const parts = holds ? movablesIn(scene, [element.id]) : [element]
            const from = element.kind === 'group' ? unionBounds(parts.map(boundsOf)) : element
            if (from) for (const [moved, step] of Object.entries(movePatches(parts, { x: (x ?? from.x) - from.x, y: (y ?? from.y) - from.y }))) patches[moved] = { ...patches[moved], ...step }
          }
          patches[element.id] = { ...patches[element.id], ...patch }
        }
        done(editor.changeElements(patches))
        const now = editor.getState().scene
        return { changed: list.map(({ id }) => describe(now, now.elements[String(id)]!, false)) }
      }
    },
    {
      name: 'delete_elements',
      description: 'Deletes elements from the open drawing, with everything in them, as one step that the user can undo.',
      input: { ids: texts('From read_drawing.') },
      needed: ['ids'],
      changes: true,
      run: async ({ ids }) => {
        const scene = await changeable()
        const wanted = free(scene, idsFrom(scene, ids))
        done(editor.removeElements(wanted))
        return 'Deleted.'
      }
    },
    {
      name: 'tidy_up',
      description: 'Lays out shapes that are joined by arrows neatly.',
      input: { ids: texts('The shapes. Leave this out for the whole drawing.') },
      changes: true,
      run: async ({ ids }) => {
        const scene = await changeable()
        const { selection } = editor.getState()
        editor.select(ids === undefined ? [] : idsFrom(scene, ids))
        editor.tidyUp()
        editor.select(selection)
        done(editor.getState().scene !== scene)
        return 'Tidied.'
      }
    },
    {
      name: 'undo',
      description: 'Takes back your own last change, if nobody has changed the drawing since.',
      changes: true,
      run: async () => {
        const scene = await changeable()
        if (!ownWork || scene !== ownWork) throw new AgentError("The last change isn't yours, so only the user can undo it.")
        editor.undo()
        ownWork = null
        return 'Undone.'
      }
    },
    {
      name: 'find_symbols',
      description: 'Looks for ready-made symbols, such as antennas, vehicles, buildings and everyday icons.',
      input: { words: text('In English, such as “antenna”.') },
      needed: ['words'],
      run: ({ words }) => {
        const found = searchLibrary(String(words))
        return { total: found.length, symbols: found.slice(0, 40).map(({ id, name, category }) => ({ symbol: id, name, category })) }
      }
    },
    {
      name: 'export',
      description: 'Saves a copy of the open drawing or of some sections in the folder for agents. It never replaces a file. A drva file can be opened in Duranva again.',
      input: {
        type: { type: 'string', enum: ['png', 'svg', 'pdf', 'pptx', 'drva'] },
        sections: texts('Only these, by title or ID. PNG and SVG give a file for each.'),
        name: text('For the file, without its ending.')
      },
      needed: ['type'],
      run: async ({ type, sections, name }) => {
        const scene = await drawing()
        const kind = (['png', 'svg', 'pdf', 'pptx', 'drva'] as const).find((each) => each === type) as AgentFileType | undefined
        if (!kind) throw new AgentError('The type is one of: png, svg, pdf, pptx, drva.')
        const chosen = sectionsFrom(scene, sections)
        const ids = chosen?.map((e) => e.id)
        const base = String(name ?? (chosen?.length === 1 ? `${nameNow()} - ${chosen[0]!.name}` : nameNow()))
        const own = ids ? highestOf(scene, ids) : scene.settings.marking
        const save = (title: string, data: Uint8Array | string) => agents.save(kind, markedName(title, fileMark(own?.text)), data)
        if (kind === 'drva') return { saved: [await save(base, encodeDrawing(ids ? sectionsAlone(scene, ids) : scene))] }

        const pages = pageTargets(scene, ids)
        const whole = pictureTarget(scene, base)
        const targets: ExportTarget[] = ids || (pages.length > 0 && (kind === 'pdf' || kind === 'pptx')) ? pages : whole ? [whole] : []
        if (targets.length === 0) throw new AgentError('There is nothing to export.')
        if (kind === 'pdf') return { saved: [await save(base, await renderPages(targets, 'pdf'))] }
        if (kind === 'pptx') return { saved: [await save(base, await renderPptx(targets, rasteriser))] }
        const saved: string[] = []
        for (const target of targets) {
          const data = kind === 'png' ? await renderPng(target, 2, false) : new TextEncoder().encode(await renderSvg(target, false))
          saved.push(await save(targets.length === 1 ? base : `${base} - ${target.name}`, data))
        }
        return { saved }
      }
    },
    {
      name: 'save',
      description: 'Saves the open drawing where it is kept. A new drawing goes in the folder for agents, so give it a name.',
      input: { name: text('Only for a new drawing.') },
      changes: true,
      run: async ({ name }) => {
        const scene = await drawing()
        const { location } = session.getState()
        if (!location || !('draftId' in location)) {
          if (!(await session.flush())) throw new AgentError("It couldn't be saved. Duranva is telling the user why.")
          return 'Saved.'
        }
        if (typeof name !== 'string' || !name.trim()) throw new AgentError('This drawing is new, so give it a name.')
        const path = await agents.save('drva', markedName(name, fileMark(scene.settings.marking?.text)), encodeDrawing(scene))
        await session.open(path)
        const next = session.getState().location
        if (!next || !('file' in next) || next.file.path !== path) throw new AgentError(`It's saved as ${path}, but couldn't be opened.`)
        // It's a file now, so the draft would only be a second copy.
        await window.duranva.removeDraft(location.draftId, false)
        return { saved: path }
      }
    }
  ]
}
