import type { InjectOptions } from 'fastify'
import { createApp } from '../../../server/app'
import { openDatabase, type Database } from '../../../server/database'
import { addMadeUpSignIn, MadeUpPeople } from '../../../server/local/madeUpPeople'
import { encodeDrawing } from '../../../src/renderer/src/document/drva'
import { Editor } from '../../../src/renderer/src/editor/editor'
import type { Marking } from '../../../src/renderer/src/scene/settings'

export const marked = (text: string): Marking => ({ text, colour: '#007A33' })

/** A small drawing, changed by `edit` before it's packed. */
export function drawing(edit: (editor: Editor) => void = () => {}): Uint8Array {
  const editor = new Editor()
  editor.addPage('slide')
  edit(editor)
  return encodeDrawing(editor.getState().scene)
}

export async function startServer(accepted = ['UNCLASSIFIED']) {
  const database: Database = await openDatabase()
  const people = new MadeUpPeople()
  const app = createApp({ database, people, accepted })
  addMadeUpSignIn(app, people)
  await app.ready()

  const as = (id: string) => {
    const token = people.signIn(id)!
    const send = async (method: InjectOptions['method'], url: string, payload?: unknown, headers: Record<string, string> = {}) => {
      const isFile = payload instanceof Uint8Array
      const response = await app.inject({
        method,
        url: `/api${url}`,
        headers: { authorization: `Bearer ${token}`, ...(isFile ? { 'content-type': 'application/octet-stream' } : {}), ...headers },
        ...(payload === undefined ? {} : { payload: isFile ? Buffer.from(payload) : (payload as object) })
      })
      const isJson = response.headers['content-type']?.includes('json')
      return { status: response.statusCode, body: isJson ? response.json() : response.rawPayload, headers: response.headers }
    }
    const upload = (name: string, content = drawing(), folder?: string) =>
      send('POST', '/drawings', content, { 'duranva-name': encodeURIComponent(name), ...(folder ? { 'duranva-folder': folder } : {}) })
    return { send, upload }
  }
  return { app, database, people, as, close: async () => (await app.close(), await database.close()) }
}
