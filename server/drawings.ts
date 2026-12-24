import { createHash } from 'node:crypto'
import type { DrawingInfo, EditRequest, FolderInfo, Member, Role, SharedKind, VersionInfo } from '../src/shared/sharing'
import { detectType, isAssetId } from '../src/renderer/src/document/assets'
import { encodeDrawing } from '../src/renderer/src/document/drva'
import { documentOf, picturesOf, sceneOfDocument, type LiveDocument } from '../src/renderer/src/live/change'
import type { Bounds } from '../src/renderer/src/scene/geometry'
import { parseSettings } from '../src/renderer/src/scene/settings'
import { parseElements } from '../src/renderer/src/scene/validate'
import { sceneOf } from '../src/renderer/src/scene/versions'
import { checkMarkings, markingTextOf, unpack } from './classification'
import { logActivity, type Change, type Database } from './database'
import type { People, Person } from './people'
import { notAllowed, notFound, Problem } from './problem'
import { rankOf, roleOf } from './roles'

/** How long a deleted drawing can be brought back. */
const daysKept = 30
/** How long a version stays that nobody gave a name. */
const daysAutomatic = 90
/** Of the ones with a name, for each drawing. */
const mostVersions = 500

/** How a drawing was at some moment. */
export interface Snapshot {
  readonly document: LiveDocument
  readonly revision: number
  readonly time: Date
  readonly person: string
}

/** Where an element was when it was removed. */
export type Gone = Bounds & { readonly element: string }

export interface Stored extends Snapshot {
  /** When a version was last kept, and of which revision. */
  readonly latest: { readonly time: Date; readonly revision: number } | null
}

function documentFrom(text: string): LiveDocument {
  const { elements, positions, settings } = JSON.parse(text) as LiveDocument
  // Fills in what an older version of the server didn't know of.
  const checked = parseElements(Object.values(elements))
  return { elements: Object.fromEntries(checked.map((element) => [element.id, element])), positions, settings: parseSettings(settings) }
}

interface DrawingRow {
  id: string
  name: string
  folder_id: string | null
  marking: string
  revision: number
  changed_at: Date
  changed_by: string
  deleted_at: Date | null
  rank: number
  place: number | null
  owners: string[] | null
}

const infoOf = (row: DrawingRow): DrawingInfo => ({
  id: row.id,
  name: row.name,
  folder: row.folder_id,
  marking: row.marking,
  revision: row.revision,
  changedAt: row.changed_at.toISOString(),
  changedBy: row.changed_by,
  deletedAt: row.deleted_at?.toISOString() ?? null,
  role: roleOf(row.rank),
  place: row.place,
  owners: row.owners ?? []
})

const isPicture = (id: string, content: Uint8Array) => isAssetId(id) && createHash('sha256').update(content).digest('hex') === id && detectType(content) !== null

const drawingColumns = 'd.id, d.name, d.folder_id, d.marking, d.revision, d.changed_at, p.name AS changed_by, d.deleted_at, a.rank, o.place, w.names AS owners'
/** The names of the owners of everything, from a view with who may do what. */
const ownersIn = (view: 'access' | 'folder_access', id: 'drawing_id' | 'folder_id') =>
  `(SELECT v.${id}, array_agg(q.name ORDER BY q.name) AS names FROM ${view} v JOIN people q ON q.id = v.person_id WHERE v.rank = 3 GROUP BY v.${id})`
const drawingTables = `drawings d JOIN access a ON a.drawing_id = d.id JOIN people p ON p.id = d.changed_by
  LEFT JOIN places o ON o.item_id = d.id AND o.person_id = a.person_id
  LEFT JOIN ${ownersIn('access', 'drawing_id')} w ON w.drawing_id = d.id`

/** Everything people can do with shared drawings and folders. Each action checks that they may. */
export class Drawings {
  constructor(
    private readonly database: Database,
    private readonly people: People,
    /** The classifications that may be on this server, in capitals. */
    private readonly accepted: readonly string[]
  ) {}

  /** Remembers someone, so that drawings can be shared with them. */
  async remember({ id, name, email }: Person, change: Pick<Change, 'query'> = this.database): Promise<void> {
    await change.query('INSERT INTO people VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $2, email = $3', [id, name, email])
  }

  // Drawings

  async list(person: Person): Promise<DrawingInfo[]> {
    const { rows } = await this.database.query<DrawingRow>(
      `SELECT ${drawingColumns} FROM ${drawingTables} WHERE a.person_id = $1 AND (d.deleted_at IS NULL OR a.rank = 3) ORDER BY d.changed_at DESC`,
      [person.id]
    )
    return rows.map(infoOf)
  }

  get(person: Person, id: string): Promise<DrawingInfo> {
    return this.database.transaction(async (change) => infoOf(await this.drawing(change, person, id, 'viewer')))
  }

  /** Always makes a new drawing, also from a copy that was downloaded before. */
  async create(person: Person, name: string, content: Uint8Array, folder: string | null): Promise<DrawingInfo> {
    const { scene, pictures } = unpack(content)
    try {
      checkMarkings(scene, this.accepted)
    } catch (error) {
      await this.logRefusal(person, null)
      throw error
    }
    const document = documentOf(scene)
    return this.database.transaction(async (change) => {
      if (folder) await this.folder(change, person, folder, 'editor')
      const { rows } = await change.query<{ id: string }>(
        'INSERT INTO drawings (name, folder_id, marking, document, changed_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [name, folder, markingTextOf(scene), JSON.stringify(document), person.id]
      )
      const { id } = rows[0]!
      const everything = new Set([document, ...scene.settings.versions.map((version) => documentOf(sceneOf(version)))].flatMap(picturesOf))
      for (const picture of everything) {
        const bytes = pictures.get(picture)
        // Its name in the file can be wrong.
        if (bytes && isPicture(picture, bytes)) await change.query('INSERT INTO pictures VALUES ($1, $2, $3)', [id, picture, bytes])
      }
      for (const version of scene.settings.versions) {
        await this.keep(change, id, { name: version.name, isAutomatic: false, document: documentOf(sceneOf(version)), revision: null, time: new Date(version.time), person: person.id })
      }
      // One in a folder belongs to the folder, so that nobody keeps it when they leave the team.
      if (!folder) await change.query('INSERT INTO drawing_members VALUES ($1, $2, 3)', [id, person.id])
      await logActivity(change, person.id, 'create', id)
      return infoOf(await this.drawing(change, person, id, 'viewer'))
    })
  }

  /** As a file, without the versions. */
  async download(person: Person, id: string): Promise<Uint8Array> {
    const document = await this.read(person, id)
    const { rows } = await this.database.query<{ id: string; content: Uint8Array }>('SELECT id, content FROM pictures WHERE drawing_id = $1', [id])
    const pictures = new Map(rows.map(({ id, content }) => [id, content]))
    return encodeDrawing(sceneOfDocument(document), (picture) => {
      const bytes = pictures.get(picture)
      const type = bytes && detectType(bytes)
      return type ? { type, bytes: new Uint8Array(bytes) } : undefined
    })
  }

  read(person: Person, id: string): Promise<LiveDocument> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'viewer')
      await logActivity(change, person.id, 'read', id)
      return (await this.stored(change, id)).document
    })
  }

  private async stored(change: Pick<Change, 'query'>, id: string): Promise<Snapshot> {
    const { rows } = await change.query<{ document: string; revision: number; changed_at: Date; changed_by: string }>('SELECT document, revision, changed_at, changed_by FROM drawings WHERE id = $1', [id])
    const [row] = rows
    if (!row) throw notFound()
    return { document: documentFrom(row.document), revision: row.revision, time: row.changed_at, person: row.changed_by }
  }

  // Working live. Whoever calls these has checked what the person may do.

  async loadLive(id: string): Promise<Stored> {
    const { rows } = await this.database.query<{ time: Date; revision: number }>('SELECT time, revision FROM versions WHERE drawing_id = $1 AND revision IS NOT NULL ORDER BY revision DESC LIMIT 1', [id])
    return { ...(await this.stored(this.database, id)), latest: rows[0] ?? null }
  }

  /** Together with how it was at times worth going back to. */
  saveLive(id: string, { document, revision, person }: Omit<Snapshot, 'time'>, versions: readonly Snapshot[], gone: readonly Gone[]): Promise<void> {
    return this.database.transaction(async (change) => {
      for (const version of versions) await this.keep(change, id, { ...version, name: null, isAutomatic: true })
      await change.query('UPDATE drawings SET document = $2, marking = $3, revision = $4, changed_at = now(), changed_by = $5 WHERE id = $1', [id, JSON.stringify(document), markingTextOf(document), revision, person])
      if (gone.length === 0) return
      // Comments on something that's gone stay where it was.
      await change.query(
        `UPDATE comments c SET fallback_x = g.x + c.x * g.width, fallback_y = g.y + c.y * g.height
         FROM jsonb_to_recordset($2::jsonb) AS g(element text, x float8, y float8, width float8, height float8)
         WHERE c.drawing_id = $1 AND c.element_id = g.element`,
        [id, JSON.stringify(gone)]
      )
    })
  }

  logLive(person: Person, id: string, action: 'read' | 'change' | 'refused'): Promise<unknown> {
    return logActivity(this.database, person.id, action, id)
  }

  /** Null if someone may no longer see it, or if it was deleted. */
  async look(person: Person, id: string): Promise<DrawingInfo | null> {
    const { rows } = await this.database.query<DrawingRow>(`SELECT ${drawingColumns} FROM ${drawingTables} WHERE d.id = $1 AND a.person_id = $2 AND d.deleted_at IS NULL`, [id, person.id])
    return rows[0] ? infoOf(rows[0]) : null
  }

  /** The number of someone's colour in a drawing. It stays the same. */
  colourOf(person: Person, id: string): Promise<number> {
    return this.database.transaction(async (change) => {
      // One at a time, so that two people never get the same one.
      await change.query('SELECT 1 FROM drawings WHERE id = $1 FOR UPDATE', [id])
      await change.query(
        'INSERT INTO drawing_colours SELECT $1::uuid, $2::text, coalesce(max(number) + 1, 0) FROM drawing_colours WHERE drawing_id = $1::uuid ON CONFLICT (drawing_id, person_id) DO NOTHING',
        [id, person.id]
      )
      const { rows } = await change.query<{ number: number }>('SELECT number FROM drawing_colours WHERE drawing_id = $1 AND person_id = $2', [id, person.id])
      return rows[0]!.number
    })
  }

  // Pictures

  async addPicture(person: Person, id: string, picture: string, content: Uint8Array): Promise<void> {
    await this.database.transaction((change) => this.drawing(change, person, id, 'editor'))
    if (!isPicture(picture, content)) throw new Problem(422, "This isn't a picture that Duranva can show.")
    await this.database.query('INSERT INTO pictures VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, picture, content])
  }

  readPicture(person: Person, id: string, picture: string): Promise<Uint8Array> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'viewer')
      const { rows } = await change.query<{ content: Uint8Array }>('SELECT content FROM pictures WHERE drawing_id = $1 AND id = $2', [id, picture])
      if (!rows[0]) throw notFound()
      return rows[0].content
    })
  }

  /** Removes the pictures that nothing shows any more. */
  async tidyPictures(id: string, document: LiveDocument): Promise<void> {
    await this.database.query(
      'DELETE FROM pictures p WHERE p.drawing_id = $1 AND NOT (p.id = ANY($2::text[])) AND NOT EXISTS (SELECT 1 FROM versions v WHERE v.drawing_id = $1 AND p.id = ANY(v.pictures))',
      [id, picturesOf(document)]
    )
  }

  // Versions

  private async keep(change: Change, drawing: string, version: { name: string | null; isAutomatic: boolean; document: LiveDocument; revision: number | null; time: Date; person: string }): Promise<void> {
    const { name, isAutomatic, document, revision, time, person } = version
    // The server doesn't have to keep the same thing twice.
    if (isAutomatic && (await change.query('SELECT 1 FROM versions WHERE drawing_id = $1 AND revision = $2', [drawing, revision])).rows.length > 0) return
    await change.query(
      'INSERT INTO versions (drawing_id, name, is_automatic, time, person_id, marking, revision, document, pictures) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
      [drawing, name, isAutomatic, time, person, markingTextOf(document), revision, JSON.stringify(document), picturesOf(document)]
    )
  }

  listVersions(person: Person, id: string): Promise<VersionInfo[]> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'viewer')
      const { rows } = await change.query<{ id: string; name: string | null; is_automatic: boolean; time: Date; person: string; marking: string }>(
        'SELECT v.id, v.name, v.is_automatic, v.time, v.marking, p.name AS person FROM versions v JOIN people p ON p.id = v.person_id WHERE v.drawing_id = $1 ORDER BY v.time DESC, v.revision DESC',
        [id]
      )
      return rows.map(({ is_automatic, time, ...row }) => ({ ...row, isAutomatic: is_automatic, time: time.toISOString() }))
    })
  }

  readVersion(person: Person, id: string, version: string): Promise<LiveDocument> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'viewer')
      const { rows } = await change.query<{ document: string }>('SELECT document FROM versions WHERE id = $1 AND drawing_id = $2', [version, id])
      if (!rows[0]) throw notFound()
      return documentFrom(rows[0].document)
    })
  }

  /** Keeps the drawing as it's stored now. An automatic one is there in case going back was a mistake. */
  saveVersion(person: Person, id: string, name: string, isAutomatic: boolean): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'editor')
      const { rows } = await change.query<{ count: number }>('SELECT count(*)::integer AS count FROM versions WHERE drawing_id = $1 AND NOT is_automatic', [id])
      if (!isAutomatic && rows[0]!.count >= mostVersions) throw new Problem(409, `A drawing can have ${mostVersions} versions with a name. Delete some first.`)
      const { document, revision } = await this.stored(change, id)
      await this.keep(change, id, { name, isAutomatic, document, revision, time: new Date(), person: person.id })
      await logActivity(change, person.id, 'save version', id)
    })
  }

  /** One with a name stays until someone deletes it. */
  nameVersion(person: Person, id: string, version: string, name: string): Promise<void> {
    return this.changeVersion(person, id, version, 'editor', 'name version', 'UPDATE versions SET name = $3, is_automatic = false WHERE id = $1 AND drawing_id = $2 RETURNING id', [name])
  }

  removeVersion(person: Person, id: string, version: string): Promise<void> {
    return this.changeVersion(person, id, version, 'owner', 'delete version', 'DELETE FROM versions WHERE id = $1 AND drawing_id = $2 RETURNING id')
  }

  private changeVersion(person: Person, id: string, version: string, needed: Role, action: string, query: string, values: readonly unknown[] = []): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, needed)
      const { rows } = await change.query(query, [version, id, ...values])
      if (rows.length === 0) throw notFound()
      await logActivity(change, person.id, action, id)
    })
  }

  /** Returns the drawings that had old versions, whose pictures may no longer be needed. */
  async clearVersions(): Promise<string[]> {
    const { rows } = await this.database.query<{ drawing_id: string }>('DELETE FROM versions WHERE is_automatic AND time < now() - make_interval(days => $1) RETURNING drawing_id', [daysAutomatic])
    return [...new Set(rows.map(({ drawing_id }) => drawing_id))]
  }

  /** Without the reason, which can quote the drawing. */
  private logRefusal(person: Person, id: string | null): Promise<unknown> {
    return logActivity(this.database, person.id, 'refused', id)
  }

  rename(person: Person, id: string, name: string): Promise<DrawingInfo> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'editor')
      await change.query('UPDATE drawings SET name = $2 WHERE id = $1', [id, name])
      await logActivity(change, person.id, 'rename', id)
      return infoOf(await this.drawing(change, person, id, 'viewer'))
    })
  }

  /** Moves a drawing to a folder, or out of all of them. The people of the old folder lose what they had through it. */
  move(person: Person, id: string, folder: string | null): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'owner')
      if (folder) await this.folder(change, person, folder, 'editor')
      await change.query('UPDATE drawings SET folder_id = $2 WHERE id = $1', [id, folder])
      // Outside a folder, whoever moved it keeps it.
      if (!folder) await change.query('INSERT INTO drawing_members VALUES ($1, $2, 3) ON CONFLICT (drawing_id, person_id) DO UPDATE SET rank = 3', [id, person.id])
      await logActivity(change, person.id, 'move', id, folder)
    })
  }

  /** It can be brought back for a while. */
  remove(person: Person, id: string): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'owner')
      await change.query('UPDATE drawings SET deleted_at = now() WHERE id = $1', [id])
      await logActivity(change, person.id, 'delete', id)
    })
  }

  restore(person: Person, id: string): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'owner', true)
      await change.query('UPDATE drawings SET deleted_at = NULL WHERE id = $1', [id])
      await logActivity(change, person.id, 'restore', id)
    })
  }

  /** Removes what was deleted long ago for good. */
  async clearDeleted(): Promise<void> {
    await this.database.query('DELETE FROM drawings WHERE deleted_at < now() - make_interval(days => $1)', [daysKept])
    await this.database.query('DELETE FROM places o WHERE NOT EXISTS (SELECT 1 FROM drawings WHERE id = o.item_id) AND NOT EXISTS (SELECT 1 FROM folders WHERE id = o.item_id)')
  }

  // Folders

  async listFolders(person: Person): Promise<FolderInfo[]> {
    // Someone can have access to a folder without seeing the one around it, whose ID then stays out.
    const { rows } = await this.database.query<{ id: string; name: string; rank: number; parent: string | null; place: number | null; owners: string[] | null }>(
      `SELECT f.id, f.name, m.rank, outside.folder_id AS parent, o.place, w.names AS owners
       FROM folders f
       JOIN folder_access m ON m.folder_id = f.id
       LEFT JOIN folder_access outside ON outside.folder_id = f.parent_id AND outside.person_id = m.person_id
       LEFT JOIN places o ON o.item_id = f.id AND o.person_id = m.person_id
       LEFT JOIN ${ownersIn('folder_access', 'folder_id')} w ON w.folder_id = f.id
       WHERE m.person_id = $1 ORDER BY lower(f.name), f.id`,
      [person.id]
    )
    return rows.map(({ id, name, rank, parent, place, owners }) => ({ id, name, role: roleOf(rank), parent, place, owners: owners ?? [] }))
  }

  createFolder(person: Person, name: string, parent: string | null = null): Promise<FolderInfo> {
    return this.database.transaction(async (change) => {
      const rank = parent ? await this.folder(change, person, parent, 'editor') : rankOf('owner')
      const { rows } = await change.query<{ id: string }>('INSERT INTO folders (name, parent_id) VALUES ($1, $2) RETURNING id', [name, parent])
      const { id } = rows[0]!
      // One inside another belongs to that folder, like a drawing.
      if (!parent) await change.query('INSERT INTO folder_members VALUES ($1, $2, 3)', [id, person.id])
      await logActivity(change, person.id, 'create folder', id, parent)
      const owners = await change.query<{ name: string }>('SELECT p.name FROM folder_access m JOIN people p ON p.id = m.person_id WHERE m.folder_id = $1 AND m.rank = 3 ORDER BY p.name', [id])
      return { id, name, role: roleOf(rank), parent, place: null, owners: owners.rows.map(({ name }) => name) }
    })
  }

  /** Moves a folder with everything in it into another one, or out of all of them. The people of the old one lose what they had through it. */
  moveFolder(person: Person, id: string, parent: string | null): Promise<void> {
    return this.database.transaction(async (change) => {
      // One move at a time, so that two together can never make a circle.
      await change.query('SELECT 1 FROM folders ORDER BY id FOR UPDATE')
      await this.folder(change, person, id, 'owner')
      if (parent) {
        await this.folder(change, person, parent, 'editor')
        const { rows } = await change.query(
          `WITH RECURSIVE around(id) AS (SELECT $1::uuid UNION SELECT f.parent_id FROM around a JOIN folders f ON f.id = a.id WHERE f.parent_id IS NOT NULL)
           SELECT 1 FROM around WHERE id = $2`,
          [parent, id]
        )
        if (rows.length > 0) throw new Problem(409, "A folder can't go inside itself.")
      }
      await change.query('UPDATE folders SET parent_id = $2 WHERE id = $1', [id, parent])
      // Outside another folder, whoever moved it keeps it.
      if (!parent) await change.query('INSERT INTO folder_members VALUES ($1, $2, 3) ON CONFLICT (folder_id, person_id) DO UPDATE SET rank = 3', [id, person.id])
      await logActivity(change, person.id, 'move folder', id, parent)
    })
  }

  /** Remembers the order of these drawings and folders, for this person alone. */
  async arrange(person: Person, items: readonly string[]): Promise<void> {
    await this.database.query(
      `INSERT INTO places SELECT $1, item, place FROM unnest($2::uuid[]) WITH ORDINALITY AS all_items(item, place)
       WHERE EXISTS (SELECT 1 FROM access WHERE drawing_id = item AND person_id = $1) OR EXISTS (SELECT 1 FROM folder_access WHERE folder_id = item AND person_id = $1)
       ON CONFLICT (person_id, item_id) DO UPDATE SET place = excluded.place`,
      [person.id, items]
    )
  }

  renameFolder(person: Person, id: string, name: string): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.folder(change, person, id, 'owner')
      await change.query('UPDATE folders SET name = $2 WHERE id = $1', [id, name])
      await logActivity(change, person.id, 'rename folder', id)
    })
  }

  removeFolder(person: Person, id: string): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.folder(change, person, id, 'owner')
      const { rows } = await change.query('SELECT 1 FROM drawings WHERE folder_id = $1 AND deleted_at IS NULL LIMIT 1', [id])
      if (rows.length > 0) throw new Problem(409, 'Move the drawings out of this folder first.')
      if ((await change.query('SELECT 1 FROM folders WHERE parent_id = $1 LIMIT 1', [id])).rows.length > 0) throw new Problem(409, 'Move the folders out of this folder first.')
      // Those who could bring back a deleted drawing still can. It just has no folder to go back to.
      await change.query(
        `INSERT INTO drawing_members SELECT d.id, m.person_id, 3 FROM drawings d JOIN folder_access m ON m.folder_id = d.folder_id WHERE d.folder_id = $1 AND m.rank = 3
         ON CONFLICT (drawing_id, person_id) DO UPDATE SET rank = 3`,
        [id]
      )
      await change.query('UPDATE drawings SET folder_id = NULL WHERE folder_id = $1', [id])
      await change.query('DELETE FROM folders WHERE id = $1', [id])
      await logActivity(change, person.id, 'delete folder', id)
    })
  }

  // Sharing

  /** Who something is shared with directly. A drawing in a folder is also shared with the people of that folder. */
  members(person: Person, kind: SharedKind, id: string): Promise<Member[]> {
    return this.database.transaction(async (change) => {
      await this.item(change, person, kind, id, 'viewer')
      const { rows } = await change.query<Person & { rank: number }>(
        `SELECT p.id, p.name, p.email, m.rank FROM ${kind}_members m JOIN people p ON p.id = m.person_id WHERE m.${kind}_id = $1 ORDER BY m.rank DESC, p.name`,
        [id]
      )
      return rows.map(({ rank, ...member }) => ({ ...member, role: roleOf(rank) }))
    })
  }

  async share(person: Person, kind: SharedKind, id: string, withId: string, role: Role): Promise<void> {
    // Asked outside the change below, because the answer comes from elsewhere.
    const other = await this.people.find(withId)
    await this.database.transaction(async (change) => {
      await this.item(change, person, kind, id, 'owner')
      if (!other) throw new Problem(422, "That person couldn't be found.")
      await this.remember(other, change)
      await change.query(`INSERT INTO ${kind}_members VALUES ($1, $2, $3) ON CONFLICT (${kind}_id, person_id) DO UPDATE SET rank = $3`, [id, other.id, rankOf(role)])
      await this.needsOwner(change, kind, id)
      await logActivity(change, person.id, 'share', id, `${other.id} as ${role}`)
    })
  }

  /** Anyone can leave. Removing others is for owners. */
  unshare(person: Person, kind: SharedKind, id: string, otherId: string): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.item(change, person, kind, id, otherId === person.id ? 'viewer' : 'owner')
      await change.query(`DELETE FROM ${kind}_members WHERE ${kind}_id = $1 AND person_id = $2`, [id, otherId])
      await this.needsOwner(change, kind, id)
      await logActivity(change, person.id, 'unshare', id, otherId)
    })
  }

  /** Undoes the change if nobody could manage the item any more. */
  private async needsOwner(change: Change, kind: SharedKind, id: string): Promise<void> {
    const { rows } = await change.query(
      kind === 'drawing' ? 'SELECT 1 FROM access WHERE drawing_id = $1 AND rank = 3' : 'SELECT 1 FROM folder_access WHERE folder_id = $1 AND rank = 3',
      [id]
    )
    if (rows.length === 0) throw new Problem(409, `A ${kind} needs an owner. Make someone else the owner first.`)
  }

  // Asking for more

  /** Shows the owners that someone who can only look would like to edit. Once, however often they ask. */
  askToEdit(person: Person, id: string): Promise<void> {
    return this.database.transaction(async (change) => {
      const { rank } = await this.drawing(change, person, id, 'viewer')
      if (rank >= rankOf('editor')) return
      await change.query('INSERT INTO edit_requests VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, person.id])
      await logActivity(change, person.id, 'ask to edit', id)
    })
  }

  /** What this person can allow. It ends by itself once the other can edit, or can no longer see the drawing. */
  async editRequests(person: Person): Promise<EditRequest[]> {
    const { rows } = await this.database.query<{ drawing: string; name: string; person_id: string; person_name: string; time: Date }>(
      `SELECT d.id AS drawing, d.name, p.id AS person_id, p.name AS person_name, r.time
       FROM edit_requests r
       JOIN drawings d ON d.id = r.drawing_id AND d.deleted_at IS NULL
       JOIN people p ON p.id = r.person_id
       JOIN access owner ON owner.drawing_id = d.id AND owner.person_id = $1 AND owner.rank = 3
       JOIN access theirs ON theirs.drawing_id = d.id AND theirs.person_id = p.id AND theirs.rank = 1
       ORDER BY r.time DESC`,
      [person.id]
    )
    return rows.map(({ drawing, name, person_id, person_name, time }) => ({ drawing, name, person: { id: person_id, name: person_name }, time: time.toISOString() }))
  }

  /** Either way, it's no longer shown to anyone. */
  answerRequest(person: Person, id: string, otherId: string, isAllowed: boolean): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawing(change, person, id, 'owner')
      const { rows } = await change.query('DELETE FROM edit_requests WHERE drawing_id = $1 AND person_id = $2 RETURNING person_id', [id, otherId])
      if (rows.length === 0) throw notFound()
      if (!isAllowed) return
      // Someone who can no longer see it doesn't get it back this way.
      const { rows: theirs } = await change.query('SELECT 1 FROM access WHERE drawing_id = $1 AND person_id = $2', [id, otherId])
      if (theirs.length === 0) throw notFound()
      await change.query('INSERT INTO drawing_members VALUES ($1, $2, 2) ON CONFLICT (drawing_id, person_id) DO UPDATE SET rank = greatest(drawing_members.rank, 2)', [id, otherId])
      await logActivity(change, person.id, 'share', id, `${otherId} as editor`)
    })
  }

  // Permissions

  private item(change: Change, person: Person, kind: SharedKind, id: string, needed: Role): Promise<unknown> {
    return kind === 'drawing' ? this.drawing(change, person, id, needed) : this.folder(change, person, id, needed)
  }

  /** Finds a drawing if the person may do this with it. Others wait until the change is done. */
  async drawing(change: Change, person: Person, id: string, needed: Role, isDeleted = false): Promise<DrawingRow> {
    await change.query('SELECT 1 FROM drawings WHERE id = $1 FOR UPDATE', [id])
    const { rows } = await change.query<DrawingRow>(`SELECT ${drawingColumns} FROM ${drawingTables} WHERE d.id = $1 AND a.person_id = $2`, [id, person.id])
    const row = rows[0]
    if (!row || !!row.deleted_at !== isDeleted) throw notFound()
    if (row.rank < rankOf(needed)) throw notAllowed(needed === 'owner' ? 'an owner' : 'an editor or owner')
    return row
  }

  private async folder(change: Change, person: Person, id: string, needed: Role): Promise<number> {
    await change.query('SELECT 1 FROM folders WHERE id = $1 FOR UPDATE', [id])
    const { rows } = await change.query<{ rank: number }>('SELECT rank FROM folder_access WHERE folder_id = $1 AND person_id = $2', [id, person.id])
    if (!rows[0]) throw notFound()
    if (rows[0].rank < rankOf(needed)) throw notAllowed(needed === 'owner' ? 'an owner of the folder' : 'an editor or owner of the folder')
    return rows[0].rank
  }
}
