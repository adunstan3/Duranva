import { PGlite, type Transaction } from '@electric-sql/pglite'

export type Database = PGlite
/** What a change is made through, so that all of it happens or none of it. */
export type Change = Transaction

const schema = `
  CREATE TABLE IF NOT EXISTS people (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL
  );
  CREATE TABLE IF NOT EXISTS folders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL
  );
  CREATE TABLE IF NOT EXISTS folder_members (
    folder_id uuid NOT NULL REFERENCES folders ON DELETE CASCADE,
    person_id text NOT NULL REFERENCES people,
    rank smallint NOT NULL CHECK (rank BETWEEN 1 AND 3),
    PRIMARY KEY (folder_id, person_id)
  );
  CREATE TABLE IF NOT EXISTS drawings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    folder_id uuid REFERENCES folders,
    marking text NOT NULL,
    -- A live document as JSON, without its pictures.
    document text NOT NULL,
    -- Goes up with every change.
    revision integer NOT NULL DEFAULT 1,
    changed_at timestamptz NOT NULL DEFAULT now(),
    changed_by text NOT NULL REFERENCES people,
    deleted_at timestamptz
  );
  -- Named by a fingerprint of what's in them. They never change.
  CREATE TABLE IF NOT EXISTS pictures (
    drawing_id uuid NOT NULL REFERENCES drawings ON DELETE CASCADE,
    id text NOT NULL,
    content bytea NOT NULL,
    PRIMARY KEY (drawing_id, id)
  );
  -- How a drawing was before. Those without a name were kept by the server itself.
  CREATE TABLE IF NOT EXISTS versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    drawing_id uuid NOT NULL REFERENCES drawings ON DELETE CASCADE,
    name text,
    -- These are deleted after a while.
    is_automatic boolean NOT NULL,
    time timestamptz NOT NULL,
    person_id text NOT NULL REFERENCES people,
    marking text NOT NULL,
    -- Null for one that came with an uploaded file.
    revision integer,
    document text NOT NULL,
    -- The pictures in it, which have to stay as long as it does.
    pictures text[] NOT NULL
  );
  CREATE INDEX IF NOT EXISTS versions_of_drawing ON versions (drawing_id, time);
  CREATE TABLE IF NOT EXISTS comments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    number bigint GENERATED ALWAYS AS IDENTITY,
    drawing_id uuid NOT NULL REFERENCES drawings ON DELETE CASCADE,
    -- Null for the first one of a conversation, which has the place and whether it's resolved.
    thread_id uuid REFERENCES comments ON DELETE CASCADE,
    person_id text NOT NULL REFERENCES people,
    text text NOT NULL,
    time timestamptz NOT NULL DEFAULT now(),
    is_resolved boolean NOT NULL DEFAULT false,
    element_id text,
    -- Within the element, as a part of its size.
    x double precision NOT NULL DEFAULT 0,
    y double precision NOT NULL DEFAULT 0,
    -- On the canvas, for when there's no element or it's gone.
    fallback_x double precision NOT NULL DEFAULT 0,
    fallback_y double precision NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS comments_of_drawing ON comments (drawing_id, number);
  CREATE TABLE IF NOT EXISTS mentions (
    comment_id uuid NOT NULL REFERENCES comments ON DELETE CASCADE,
    person_id text NOT NULL REFERENCES people,
    is_seen boolean NOT NULL DEFAULT false,
    PRIMARY KEY (comment_id, person_id)
  );
  CREATE INDEX IF NOT EXISTS mentions_of_person ON mentions (person_id);
  CREATE TABLE IF NOT EXISTS drawing_members (
    drawing_id uuid NOT NULL REFERENCES drawings ON DELETE CASCADE,
    person_id text NOT NULL REFERENCES people,
    rank smallint NOT NULL CHECK (rank BETWEEN 1 AND 3),
    PRIMARY KEY (drawing_id, person_id)
  );
  -- Who can only look at a drawing and asked its owners for more.
  CREATE TABLE IF NOT EXISTS edit_requests (
    drawing_id uuid NOT NULL REFERENCES drawings ON DELETE CASCADE,
    person_id text NOT NULL REFERENCES people,
    time timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (drawing_id, person_id)
  );
  -- In the order in which people first opened a drawing. Decides their colour.
  CREATE TABLE IF NOT EXISTS drawing_colours (
    drawing_id uuid NOT NULL REFERENCES drawings ON DELETE CASCADE,
    person_id text NOT NULL REFERENCES people,
    number integer NOT NULL,
    PRIMARY KEY (drawing_id, person_id),
    UNIQUE (drawing_id, number)
  );
  -- Never holds what's in a drawing, or its name.
  CREATE TABLE IF NOT EXISTS activity (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    time timestamptz NOT NULL DEFAULT now(),
    person_id text NOT NULL,
    action text NOT NULL,
    target text,
    detail text
  );
  -- Null for a folder that isn't in another one.
  ALTER TABLE folders ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES folders;
  -- The order that someone gave to their drawings and folders. Others don't see it.
  CREATE TABLE IF NOT EXISTS places (
    person_id text NOT NULL REFERENCES people,
    item_id uuid NOT NULL,
    place integer NOT NULL,
    PRIMARY KEY (person_id, item_id)
  );
  -- What someone may do in a folder: the highest of what they get there and in the folders around it.
  CREATE OR REPLACE VIEW folder_access AS
    WITH RECURSIVE around(folder_id, outer_id) AS (
      SELECT id, id FROM folders
      UNION
      SELECT a.folder_id, f.parent_id FROM around a JOIN folders f ON f.id = a.outer_id WHERE f.parent_id IS NOT NULL
    )
    SELECT a.folder_id, m.person_id, max(m.rank) AS rank
    FROM around a JOIN folder_members m ON m.folder_id = a.outer_id GROUP BY a.folder_id, m.person_id;
  -- The higher of what someone gets directly and through the folder.
  CREATE OR REPLACE VIEW access AS
    SELECT drawing_id, person_id, max(rank) AS rank FROM (
      SELECT drawing_id, person_id, rank FROM drawing_members
      UNION ALL
      SELECT d.id, m.person_id, m.rank FROM drawings d JOIN folder_access m ON m.folder_id = d.folder_id
    ) AS every_way GROUP BY drawing_id, person_id;
`

/** PostgreSQL inside this process, so that nothing has to be installed. Without a folder, it's gone afterwards. */
export async function openDatabase(folder?: string): Promise<Database> {
  const database = await PGlite.create(folder)
  await database.exec(schema)
  return database
}

export const logActivity = (change: Pick<Change, 'query'>, person: string, action: string, target: string | null = null, detail: string | null = null) =>
  change.query('INSERT INTO activity (person_id, action, target, detail) VALUES ($1, $2, $3, $4)', [person, action, target, detail])
