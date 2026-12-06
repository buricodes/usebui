import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import puppeteer from 'puppeteer-core'

import { bundleEntry, chromePath } from '../lib/headless.mjs'

const { values: args } = parseArgs({
  options: {
    corpus: { type: 'string', default: path.join(homedir(), 'Downloads/bui-corpus') },
    only: { type: 'string', default: '' },
    url: { type: 'string', multiple: true, default: [] },
    out: { type: 'string', default: path.join(tmpdir(), 'bui-page-read') },
  },
})

function corpusTargets() {
  if (args.url.length > 0 || !existsSync(args.corpus)) return []
  return readdirSync(args.corpus, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.includes(args.only))
    .map((entry) => path.join(args.corpus, entry.name))
    .filter((dir) => existsSync(path.join(dir, 'page.mhtml')))
    .map((dir) => ({
      name: path.basename(dir),
      href: pathToFileURL(path.join(dir, 'page.mhtml')).href,
      dir,
    }))
}

function nameFor(href) {
  const url = new URL(href)
  return `${url.hostname}${url.pathname}${url.hash}`.replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '')
}

function urlTargets() {
  return args.url.map((href) => ({ name: nameFor(href), href, dir: args.out }))
}

async function readTarget(browser, target, bundle) {
  const page = await browser.newPage()
  try {
    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(target.href, { waitUntil: 'networkidle2', timeout: 60000 })
    await page.evaluate(bundle)
    const read = await page.evaluate(() => window.__buiPageRead())
    mkdirSync(target.dir, { recursive: true })
    const file = path.join(
      target.dir,
      target.dir === args.out ? `${target.name}.json` : 'page-read.json',
    )
    writeFileSync(file, JSON.stringify(read, null, 2))
    return { name: target.name, read, file }
  } finally {
    await page.close()
  }
}

function summary({ name, read, file }) {
  const chars = read.sections.reduce((sum, section) => sum + section.text.length, 0)
  const rows = read.tables.map((table) => `${table.rows.length}/${table.total}`).join(' ')
  return `${name.slice(0, 40).padEnd(40)} ${String(read.sections.length).padStart(4)} ${String(chars).padStart(7)} ${String(read.tables.length).padStart(3)} [${rows}] ${String(read.images.length).padStart(3)}${read.truncated ? ' truncated' : ''}\n${''.padEnd(41)}${file}`
}

const targets = [...corpusTargets(), ...urlTargets()]
if (targets.length === 0) {
  console.error('Nothing to read: pass --url <address> or save pages into the corpus.')
  process.exit(1)
}
const bundle = readFileSync(
  await bundleEntry('src/devtools/headlessPageRead.ts', 'page-read'),
  'utf8',
)
const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
console.log(
  `${'page'.padEnd(40)} ${'secs'.padStart(4)} ${'chars'.padStart(7)} tbl [rows/total] img`,
)
try {
  for (const target of targets) {
    try {
      console.log(summary(await readTarget(browser, target, bundle)))
    } catch (error) {
      console.log(`${target.name.padEnd(40)} error: ${error?.message ?? error}`)
    }
  }
} finally {
  await browser.close()
}
