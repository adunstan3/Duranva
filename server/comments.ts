import type { Anchor, Comment, Mention, Person as PersonInfo, Thread } from '../src/shared/sharing'
import { logActivity, type Change, type Database } from './database'
import type { Drawings } from './drawings'
import type { Person } from './people'
import { notAllowed, notFound, Problem } from './problem'

const mostComments = 5000
const longestList = 100

interface Row {
  id: string
  thread_id: string | null
  person_id: string
  name: string
  colour: number
  text: string
  time: Date
  element_id: string | null
  x: number
  y: number
  fallback_x: number
  fallback_y: number
  is_resolved: boolean
}

/** What people say about a drawing. It stays on the server, and never ends up in a file. */
export class Comments {
  constructor(
    private readonly database: Database,
    private readonly drawings: Drawings
  ) {}

  list(person: Person, drawing: string): Promise<Thread[]> {
    return this.database.transaction(async (change) => {
      await this.drawings.drawing(change, person, drawing, 'viewer')
      const { rows } = await change.query<Row>('SELECT c.*, p.name, coalesce(o.number, 0) AS colour FROM comments c JOIN people p ON p.id = c.person_id LEFT JOIN drawing_colours o ON o.drawing_id = c.drawing_id AND o.person_id = c.person_id WHERE c.drawing_id = $1 ORDER BY c.number', [drawing])
      const mentions = await change.query<{ comment_id: string; id: string; name: string }>(
        'SELECT m.comment_id, p.id, p.name FROM mentions m JOIN people p ON p.id = m.person_id JOIN comments c ON c.id = m.comment_id WHERE c.drawing_id = $1',
        [drawing]
      )
      const commentOf = (row: Row): Comment => ({
        id: row.id,
        person: { id: row.person_id, name: row.name, colour: row.colour },
        text: row.text,
        time: row.time.toISOString(),
        mentions: mentions.rows.filter(({ comment_id }) => comment_id === row.id).map(({ id, name }) => ({ id, name }))
      })
      return rows
        .filter(({ thread_id }) => !thread_id)
        .map((first) => ({
          id: first.id,
          anchor: { element: first.element_id, x: first.x, y: first.y, fallback: { x: first.fallback_x, y: first.fallback_y } },
          isResolved: first.is_resolved,
          comments: [first, ...rows.filter(({ thread_id }) => thread_id === first.id)].map(commentOf)
        }))
    })
  }

  /** Starts a thread. Everyone who can see a drawing can comment on it. */
  add(person: Person, drawing: string, text: string, mentions: readonly string[], { element, x, y, fallback }: Anchor): Promise<{ id: string }> {
    return this.database.transaction(async (change) => {
      await this.drawings.drawing(change, person, drawing, 'viewer')
      const { rows } = await change.query<{ id: string }>(
        'INSERT INTO comments (drawing_id, person_id, text, element_id, x, y, fallback_x, fallback_y) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
        [drawing, person.id, text, element, x, y, fallback.x, fallback.y]
      )
      await this.finish(change, person, drawing, rows[0]!.id, mentions)
      return rows[0]!
    })
  }

  reply(person: Person, drawing: string, thread: string, text: string, mentions: readonly string[]): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawings.drawing(change, person, drawing, 'viewer')
      // Also opens it again, so that nobody misses the answer.
      await this.changeThread(change, drawing, thread, false)
      const { rows } = await change.query<{ id: string }>('INSERT INTO comments (drawing_id, thread_id, person_id, text) VALUES ($1, $2, $3, $4) RETURNING id', [drawing, thread, person.id, text])
      await this.finish(change, person, drawing, rows[0]!.id, mentions)
    })
  }

  private async finish(change: Change, person: Person, drawing: string, comment: string, mentions: readonly string[]): Promise<void> {
    const { rows } = await change.query<{ count: number }>('SELECT count(*)::integer AS count FROM comments WHERE drawing_id = $1', [drawing])
    if (rows[0]!.count > mostComments) throw new Problem(409, 'This drawing has too many comments. Delete some first.')
    // Someone who can't see the drawing isn't told about it.
    await change.query('INSERT INTO mentions SELECT $1::uuid, person_id FROM access WHERE drawing_id = $2 AND person_id = ANY($3::text[]) AND person_id <> $4', [comment, drawing, mentions, person.id])
    await logActivity(change, person.id, 'comment', drawing)
  }

  resolve(person: Person, drawing: string, thread: string, isResolved: boolean): Promise<void> {
    return this.database.transaction(async (change) => {
      await this.drawings.drawing(change, person, drawing, 'viewer')
      await this.changeThread(change, drawing, thread, isResolved)
      await logActivity(change, person.id, isResolved ? 'resolve comment' : 'reopen comment', drawing)
    })
  }

  private async changeThread(change: Change, drawing: string, thread: string, isResolved: boolean): Promise<void> {
    const { rows } = await change.query('UPDATE comments SET is_resolved = $3 WHERE id = $1 AND drawing_id = $2 AND thread_id IS NULL RETURNING id', [thread, drawing, isResolved])
    if (rows.length === 0) throw notFound()
  }

  /** People can take back what they said, but not together with the answers of others. Owners can delete anything. */
  remove(person: Person, drawing: string, comment: string): Promise<void> {
    return this.database.transaction(async (change) => {
      const { rank } = await this.drawings.drawing(change, person, drawing, 'viewer')
      const { rows } = await change.query<{ person_id: string }>('SELECT person_id FROM comments WHERE id = $1 AND drawing_id = $2', [comment, drawing])
      if (!rows[0]) throw notFound()
      if (rank < 3) {
        if (rows[0].person_id !== person.id) throw notAllowed('an owner, or whoever wrote it')
        const answers = await change.query('SELECT 1 FROM comments WHERE thread_id = $1 AND person_id <> $2 LIMIT 1', [comment, person.id])
        if (answers.rows.length > 0) throw new Problem(409, 'Others have answered this. Resolve it, or ask an owner to delete it.')
      }
      await change.query('DELETE FROM comments WHERE id = $1', [comment])
      await logActivity(change, person.id, 'delete comment', drawing)
    })
  }

  /** Everyone who can be mentioned. */
  people(person: Person, drawing: string): Promise<PersonInfo[]> {
    return this.database.transaction(async (change) => {
      await this.drawings.drawing(change, person, drawing, 'viewer')
      return (await change.query<PersonInfo>('SELECT p.id, p.name, p.email FROM access a JOIN people p ON p.id = a.person_id WHERE a.drawing_id = $1 ORDER BY p.name, p.id', [drawing])).rows
    })
  }

  /** Where someone was mentioned, newest first. Only in drawings they can still see. */
  async mentions(person: Person): Promise<Mention[]> {
    const { rows } = await this.database.query<{ comment: string; thread: string; drawing: string; name: string; person: string; text: string; time: Date; is_seen: boolean }>(
      `SELECT c.id AS comment, coalesce(c.thread_id, c.id) AS thread, d.id AS drawing, d.name, p.name AS person, c.text, c.time, m.is_seen
       FROM mentions m
       JOIN comments c ON c.id = m.comment_id
       JOIN drawings d ON d.id = c.drawing_id
       JOIN people p ON p.id = c.person_id
       JOIN access a ON a.drawing_id = d.id AND a.person_id = m.person_id
       WHERE m.person_id = $1 AND d.deleted_at IS NULL ORDER BY m.is_seen, c.number DESC LIMIT ${longestList}`,
      [person.id]
    )
    return rows.map(({ time, is_seen, ...row }) => ({ ...row, time: time.toISOString(), isSeen: is_seen }))
  }

  /** In one thread, or everywhere. */
  async see(person: Person, thread: string | null): Promise<void> {
    await this.database.query('UPDATE mentions m SET is_seen = true FROM comments c WHERE c.id = m.comment_id AND m.person_id = $1 AND ($2::uuid IS NULL OR coalesce(c.thread_id, c.id) = $2::uuid)', [person.id, thread])
  }
}
