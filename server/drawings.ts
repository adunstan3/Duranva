import { checkDrawing } from './classification'
import { logActivity, type Change, type Database } from './database'
import type { People, Person } from './people'
import { notAllowed, notFound, Problem } from './problem'
import { rankOf, roleOf, type Role } from './roles'

/** How long a deleted drawing can be brought back. */
const daysKept = 30

export interface DrawingInfo {
  readonly id: string
  readonly name: string
  readonly folder: string | null
  readonly marking: string
  readonly revision: number
  readonly changedAt: string
  readonly changedBy: string
  readonly deletedAt: string | null
  /** What the person who asked may do with it. */
  readonly role: Role
}

export interface FolderInfo {
  readonly id: string
  readonly name: string
  readonly role: Role
}

export interface Member extends Person {
  readonly role: Role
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
  role: roleOf(row.rank)
})

const drawingColumns = 'd.id, d.name, d.folder_id, d.marking, d.revision, d.changed_at, p.name AS changed_by, d.deleted_at, a.rank'
const drawingTables = 'drawings d JOIN access a ON a.drawing_id = d.id JOIN people p ON p.id = d.changed_by'

type Kind = 'drawing' | 'folder'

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

  read(person: Person, id: string): Promise<{ info: DrawingInfo; content: Uint8Array }> {
    return this.database.transaction(async (change) => {
      const info = infoOf(await this.drawing(change, person, id, 'viewer'))
      const { rows } = await change.query<{ content: Uint8Array }>('SELECT content FROM drawings WHERE id = $1', [id])
      await logActivity(change, person.id, 'read', id)
      return { info, content: rows[0]!.content }
    })
  }

  /** Always makes a new drawing, also from a copy that was downloaded before. */
  async create(person: Person, name: string, content: Uint8Array, folder: string | null): Promise<DrawingInfo> {
    const marking = await this.check(person, content, null)
    return this.database.transaction(async (change) => {
      if (folder) await this.folder(change, person, folder, 'editor')
      const { rows } = await change.query<{ id: string }>(
        'INSERT INTO drawings (name, folder_id, marking, content, changed_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [name, folder, marking, content, person.id]
      )
      const { id } = rows[0]!
      // One in a folder belongs to the folder, so that nobody keeps it when they leave the team.
      if (!folder) await change.query('INSERT INTO drawing_members VALUES ($1, $2, 3)', [id, person.id])
      await logActivity(change, person.id, 'create', id)
      return infoOf(await this.drawing(change, person, id, 'viewer'))
    })
  }

  /** Saves over a revision that the person has seen. */
  async save(person: Person, id: string, content: Uint8Array, revision: number): Promise<DrawingInfo> {
    // Whoever may not change it shouldn't learn anything from the other checks.
    await this.database.transaction((change) => this.drawing(change, person, id, 'editor'))
    const marking = await this.check(person, content, id)
    return this.database.transaction(async (change) => {
      const before = await this.drawing(change, person, id, 'editor')
      if (before.revision !== revision) throw new Problem(409, `${before.changed_by} changed this drawing in the meantime.`)
      await change.query('UPDATE drawings SET content = $2, marking = $3, revision = revision + 1, changed_at = now(), changed_by = $4 WHERE id = $1', [id, content, marking, person.id])
      await logActivity(change, person.id, 'save', id)
      return infoOf(await this.drawing(change, person, id, 'viewer'))
    })
  }

  private async check(person: Person, content: Uint8Array, id: string | null): Promise<string> {
    try {
      return checkDrawing(content, this.accepted)
    } catch (error) {
      // Without the reason, which can quote the drawing.
      await logActivity(this.database, person.id, 'refused', id)
      throw error
    }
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
  }

  // Folders

  async listFolders(person: Person): Promise<FolderInfo[]> {
    const { rows } = await this.database.query<{ id: string; name: string; rank: number }>(
      'SELECT f.id, f.name, m.rank FROM folders f JOIN folder_members m ON m.folder_id = f.id WHERE m.person_id = $1 ORDER BY lower(f.name), f.id',
      [person.id]
    )
    return rows.map(({ id, name, rank }) => ({ id, name, role: roleOf(rank) }))
  }

  createFolder(person: Person, name: string): Promise<FolderInfo> {
    return this.database.transaction(async (change) => {
      const { rows } = await change.query<{ id: string }>('INSERT INTO folders (name) VALUES ($1) RETURNING id', [name])
      const { id } = rows[0]!
      await change.query('INSERT INTO folder_members VALUES ($1, $2, 3)', [id, person.id])
      await logActivity(change, person.id, 'create folder', id)
      return { id, name, role: 'owner' }
    })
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
      const { rows } = await change.query('SELECT 1 FROM drawings WHERE folder_id = $1 LIMIT 1', [id])
      if (rows.length > 0) throw new Problem(409, 'Move the drawings out of this folder first, also the deleted ones.')
      await change.query('DELETE FROM folders WHERE id = $1', [id])
      await logActivity(change, person.id, 'delete folder', id)
    })
  }

  // Sharing

  /** Who something is shared with directly. A drawing in a folder is also shared with the people of that folder. */
  members(person: Person, kind: Kind, id: string): Promise<Member[]> {
    return this.database.transaction(async (change) => {
      await this.item(change, person, kind, id, 'viewer')
      const { rows } = await change.query<Person & { rank: number }>(
        `SELECT p.id, p.name, p.email, m.rank FROM ${kind}_members m JOIN people p ON p.id = m.person_id WHERE m.${kind}_id = $1 ORDER BY m.rank DESC, p.name`,
        [id]
      )
      return rows.map(({ rank, ...member }) => ({ ...member, role: roleOf(rank) }))
    })
  }

  async share(person: Person, kind: Kind, id: string, withId: string, role: Role): Promise<void> {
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
  unshare(person: Person, kind: Kind, id: string, otherId: string): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.item(change, person, kind, id, otherId === person.id ? 'viewer' : 'owner')
      await change.query(`DELETE FROM ${kind}_members WHERE ${kind}_id = $1 AND person_id = $2`, [id, otherId])
      await this.needsOwner(change, kind, id)
      await logActivity(change, person.id, 'unshare', id, otherId)
    })
  }

  /** Undoes the change if nobody could manage the item any more. */
  private async needsOwner(change: Change, kind: Kind, id: string): Promise<void> {
    const { rows } = await change.query(
      kind === 'drawing' ? 'SELECT 1 FROM access WHERE drawing_id = $1 AND rank = 3' : 'SELECT 1 FROM folder_members WHERE folder_id = $1 AND rank = 3',
      [id]
    )
    if (rows.length === 0) throw new Problem(409, `A ${kind} needs an owner. Make someone else the owner first.`)
  }

  // Permissions

  private item(change: Change, person: Person, kind: Kind, id: string, needed: Role): Promise<unknown> {
    return kind === 'drawing' ? this.drawing(change, person, id, needed) : this.folder(change, person, id, needed)
  }

  /** Finds a drawing if the person may do this with it. Others wait until the change is done. */
  private async drawing(change: Change, person: Person, id: string, needed: Role, isDeleted = false): Promise<DrawingRow> {
    await change.query('SELECT 1 FROM drawings WHERE id = $1 FOR UPDATE', [id])
    const { rows } = await change.query<DrawingRow>(`SELECT ${drawingColumns} FROM ${drawingTables} WHERE d.id = $1 AND a.person_id = $2`, [id, person.id])
    const row = rows[0]
    if (!row || !!row.deleted_at !== isDeleted) throw notFound()
    if (row.rank < rankOf(needed)) throw notAllowed(needed === 'owner' ? 'an owner' : 'an editor or owner')
    return row
  }

  private async folder(change: Change, person: Person, id: string, needed: Role): Promise<void> {
    await change.query('SELECT 1 FROM folders WHERE id = $1 FOR UPDATE', [id])
    const { rows } = await change.query<{ rank: number }>('SELECT rank FROM folder_members WHERE folder_id = $1 AND person_id = $2', [id, person.id])
    if (!rows[0]) throw notFound()
    if (rows[0].rank < rankOf(needed)) throw notAllowed(needed === 'owner' ? 'an owner of the folder' : 'an editor or owner of the folder')
  }
}
