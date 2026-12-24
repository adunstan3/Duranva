import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

/*
 * AI apps start this by themselves, and talk to it line by line. It passes everything on to the
 * running app. That way their settings don't need the secret, which only this computer's user can read.
 */

const settingsPath = process.argv[2]!

interface Message {
  readonly id?: string | number | null
}

async function pass(line: string): Promise<string | null> {
  const { secret, port } = JSON.parse(readFileSync(settingsPath, 'utf8')) as { secret: string; port: number | null }
  if (!port) throw new Error('off')
  const response = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: line })
  return response.status === 202 ? null : (await response.text()).replaceAll('\n', ' ')
}

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  void pass(line)
    .catch(() => {
      let id: Message['id']
      try {
        id = (JSON.parse(line) as Message).id
      } catch {
        id = null
      }
      const message = "Duranva isn't open, or AI agents are turned off. Open Duranva, then turn them on in Tools, AI agents."
      return id === undefined ? null : JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message } })
    })
    .then((answer) => answer && process.stdout.write(`${answer}\n`))
})
