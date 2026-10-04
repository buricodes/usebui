import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TYGO = 'github.com/gzuidhof/tygo@v0.2.21'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const server = resolve(root, '../server-bui')
const output = join(root, 'src/types/api')

function hasGo() {
  try {
    execFileSync('go', ['version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

if (!existsSync(join(server, 'tygo.yaml'))) {
  console.log('gen:api skipped: ../server-bui not found, keeping the committed API types')
  process.exit(0)
}
if (!hasGo()) {
  console.log('gen:api skipped: Go is not installed, keeping the committed API types')
  process.exit(0)
}

function stripComments(source) {
  return source
    .replace(/\/\*[^*]*\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
}

execFileSync('go', ['run', TYGO, 'generate'], { cwd: server, stdio: 'inherit' })
for (const name of readdirSync(output)) {
  const file = join(output, name)
  writeFileSync(file, stripComments(readFileSync(file, 'utf8')))
}
execFileSync('pnpm', ['exec', 'prettier', '--write', '--log-level', 'warn', output], {
  cwd: root,
  stdio: 'inherit',
})
console.log('gen:api: src/types/api regenerated from ../server-bui')
