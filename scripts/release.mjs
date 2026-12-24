// Builds the Windows installer into release/. With --publish, also puts it on GitHub Releases.
import { execFileSync } from 'node:child_process'
import console from 'node:console'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const publish = process.argv.includes('--publish')
const installer = `Duranva-Setup-${version}.exe`
// The same in every release, so that one link always leads to the newest installer.
const permanentName = 'Duranva-Setup.exe'
const files = [installer, `${installer}.blockmap`, 'latest.yml']

const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', ...options })
const read = (command, args) => execFileSync(command, args, { encoding: 'utf8' }).trim()

// Shown to everyone who's offered the update, so they must be about this version.
if (readFileSync('release-notes.md', 'utf8').split(/\r?\n/)[0] !== `# ${version}`) {
  throw new Error(`Describe version ${version} in release-notes.md first, under the heading "# ${version}".`)
}

if (publish) {
  if (read('git', ['status', '--porcelain'])) throw new Error('Commit or remove your changes first.')
  run('git', ['fetch', '--quiet', 'origin', 'main'])
  if (read('git', ['rev-parse', 'HEAD']) !== read('git', ['rev-parse', 'origin/main'])) {
    throw new Error('Releases are made from an up-to-date main.')
  }
}

// Built from a clean copy in a short folder: the installer tools can't open very long paths, and
// nothing containing the update token is left in the project.
const folder = mkdtempSync(join(tmpdir(), 'dv-'))
const node = (script, args) =>
  run(process.execPath, [join(folder, 'node_modules', script), ...args], {
    cwd: folder,
    env: { ...process.env, DURANVA_RELEASE: '1' }
  })
try {
  const sources = read('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0')
  for (const file of sources.filter(Boolean)) {
    mkdirSync(dirname(join(folder, file)), { recursive: true })
    cpSync(file, join(folder, file))
  }
  run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: folder, shell: true })
  node('electron-vite/bin/electron-vite.js', ['build', '--logLevel', 'warn'])
  // For testers, who can start a demo.
  node('vite/bin/vite.js', ['build', '-c', 'server/vite.config.mts', '--logLevel', 'warn'])
  node('vite/bin/vite.js', ['build', '-c', 'src/web/vite.config.mts', '--logLevel', 'warn'])
  node('electron-builder/cli.js', ['--win', '--publish', 'never'])

  mkdirSync('release', { recursive: true })
  for (const file of files) cpSync(join(folder, 'release', file), join('release', file))
  // The installed app without its installer, for testing.
  const unpacked = process.env.DURANVA_UNPACKED
  if (unpacked) cpSync(join(folder, 'release', 'win-unpacked'), unpacked, { recursive: true })
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

if (publish) {
  cpSync(join('release', installer), join('release', permanentName))
  const paths = [...files, permanentName].map((file) => join('release', file))
  const target = read('git', ['rev-parse', 'HEAD'])
  run('gh', ['release', 'create', `v${version}`, ...paths, '--target', target, '--title', `Duranva ${version}`, '--notes-file', 'release-notes.md', '--generate-notes'])
}
console.log(`Finished: release/${installer}`)
