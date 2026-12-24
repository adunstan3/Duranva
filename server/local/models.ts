import { readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { Problem } from '../problem'

/** Names end in a fingerprint, which differs between the app and the website. */
const plainName = (file: string) => /^(.+)-[\w-]{8}(\.(?:onnx|wasm))$/.exec(file)?.slice(1).join('')

/** The background remover is large, so the website in an installed copy uses the one that the app has. */
export function addModels(app: FastifyInstance, folder: string): void {
  const files = new Map(readdirSync(folder).flatMap((file) => (plainName(file) ? [[plainName(file)!, file] as const] : [])))
  app.get<{ Params: { name: string } }>('/assets/:name', async ({ params }, reply) => {
    const file = files.get(plainName(params.name) ?? '')
    if (!file) throw new Problem(404, "This doesn't exist.")
    return reply.type(file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream').send(await readFile(join(folder, file)))
  })
}
