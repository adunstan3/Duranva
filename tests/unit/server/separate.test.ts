import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('keeps the made-up people out of everything but the local server', () => {
  const files = readdirSync('server').filter((name) => name.endsWith('.ts'))
  expect(files).toContain('app.ts')
  for (const file of files) expect(readFileSync(`server/${file}`, 'utf8'), file).not.toMatch(/['"]\.\/local\//)
})
