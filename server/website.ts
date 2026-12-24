import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import type { FastifyInstance } from 'fastify'

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm'
}

/** The page can only load what comes from here, and nothing else can show it inside itself. */
const rules = [
  "default-src 'self'",
  // Finding the subject of a picture needs WebAssembly, which is code but not a script.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'"
].join('; ')

/** Serves the built website. Only the files that are there when the server starts exist. */
export function addWebsite(app: FastifyInstance, folder: string): void {
  const paths = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
  for (const path of paths) {
    const name = relative(folder, path).replaceAll('\\', '/')
    const content = readFileSync(path)
    const isPage = name === 'index.html'
    app.get(isPage ? '/' : `/${name}`, async (_request, reply) =>
      reply
        .headers({
          'content-security-policy': rules,
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'cross-origin-opener-policy': 'same-origin',
          // The names of the others change with what's in them.
          'cache-control': isPage ? 'no-cache' : 'public, max-age=31536000, immutable'
        })
        .type(types[extname(name)] ?? 'application/octet-stream')
        .send(content)
    )
  }
}
