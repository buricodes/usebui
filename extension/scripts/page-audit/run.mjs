import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import puppeteer from 'puppeteer-core'
import { build } from 'vite'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const bundleDir = path.join(repoRoot, 'node_modules/.cache/bui-page-audit')
const bundlePath = path.join(bundleDir, 'audit.js')
const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const { values: args } = parseArgs({
  options: {
    corpus: { type: 'string', default: path.join(homedir(), 'Downloads/bui-corpus') },
    only: { type: 'string', default: '' },
  },
})

async function bundleAudit() {
  await build({
    configFile: false,
    logLevel: 'warn',
    root: repoRoot,
    resolve: { alias: { '@': path.join(repoRoot, 'src') } },
    build: {
      outDir: bundleDir,
      emptyOutDir: true,
      minify: false,
      lib: {
        entry: path.join(repoRoot, 'src/devtools/headlessAudit.ts'),
        formats: ['iife'],
        name: 'BuiHeadlessAudit',
        fileName: () => 'audit.js',
      },
    },
  })
}

function labelsOf(node, out = []) {
  if (node.ref || node.role === 'statictext') {
    out.push(node.name ? `${node.role} "${node.name}"` : node.role)
  }
  for (const child of node.children ?? []) labelsOf(child, out)
  return out
}

function readJson(file, fallback) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback
}

function checkExpectations(expect, labels, primaryContent) {
  const haystack = [...labels, primaryContent ?? '']
  return (expect.mustContain ?? []).map((wanted) => {
    const literal = /^\/(.+)\/([a-z]*)$/.exec(wanted)
    const pattern = literal ? new RegExp(literal[1], literal[2]) : null
    const found = haystack.some((text) => (pattern ? pattern.test(text) : text.includes(wanted)))
    return { wanted, found }
  })
}

function percent(score) {
  return `${Math.round(score * 100)}%`.padStart(5)
}

async function auditPage(browser, dir) {
  const meta = readJson(path.join(dir, 'meta.json'), null)
  const liveMap = readJson(path.join(dir, 'live-map.json'), null)
  const expect = readJson(path.join(dir, 'expect.json'), { mustContain: [] })
  const page = await browser.newPage()
  try {
    await page.setViewport({
      width: meta.viewport.width,
      height: meta.viewport.height,
      deviceScaleFactor: meta.viewport.devicePixelRatio ?? 1,
    })
    await page.goto(pathToFileURL(path.join(dir, 'page.mhtml')).href, {
      waitUntil: 'load',
      timeout: 60000,
    })
    await page.evaluate(({ x, y }) => window.scrollTo(x, y), meta.scroll)
    await page.evaluate(readFileSync(bundlePath, 'utf8'))
    const result = await page.evaluate(() => window.__buiPageAudit())
    const headlessLabels = labelsOf(result.map)
    const liveLabels = liveMap ? labelsOf(liveMap) : []
    const liveSet = new Set(liveLabels)
    const shared = headlessLabels.filter((label) => liveSet.has(label)).length
    const fidelity = liveLabels.length === 0 ? 1 : shared / liveLabels.length
    const expectations = checkExpectations(expect, headlessLabels, result.primaryContent)
    writeFileSync(
      path.join(dir, 'headless-audit.json'),
      JSON.stringify({ ...result, fidelity, expectations }, null, 2),
    )
    return {
      name: path.basename(dir),
      result,
      fidelity,
      liveCount: liveLabels.length,
      expectations,
    }
  } finally {
    await page.close()
  }
}

async function main() {
  if (!existsSync(args.corpus)) {
    console.error(
      `No corpus at ${args.corpus}. Save pages with the overlay's "Save page" button first.`,
    )
    process.exit(1)
  }
  const dirs = readdirSync(args.corpus, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.includes(args.only))
    .map((entry) => path.join(args.corpus, entry.name))
    .filter((dir) => existsSync(path.join(dir, 'page.mhtml')))
  if (dirs.length === 0) {
    console.error('No saved pages found.')
    process.exit(1)
  }

  await bundleAudit()
  const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
  const rows = []
  try {
    for (const dir of dirs) {
      try {
        rows.push(await auditPage(browser, dir))
      } catch (error) {
        rows.push({ name: path.basename(dir), error: String(error?.message ?? error) })
      }
    }
  } finally {
    await browser.close()
  }

  console.log(
    `\n${'page'.padEnd(34)} ${'live'.padStart(5)} ${'sent'.padStart(5)} ${'match'.padStart(5)} ${'click'.padStart(5)} ${'reach'.padStart(5)} ${'named'.padStart(5)} ${'value'.padStart(5)} ${'text'.padStart(5)}  expects`,
  )
  for (const row of rows) {
    if (row.error) {
      console.log(`${row.name.padEnd(34)} error: ${row.error}`)
      continue
    }
    const { scores, counts } = row.result.audit
    const passed = row.expectations.filter((item) => item.found).length
    console.log(
      `${row.name.slice(0, 34).padEnd(34)} ${String(row.liveCount).padStart(5)} ${String(counts.sent).padStart(5)} ${percent(row.fidelity)} ${percent(scores.clickableCoverage)} ${percent(scores.reachable)} ${percent(scores.fieldsNamed)} ${percent(scores.fieldValuesShown)} ${percent(scores.textCoverage)}  ${passed}/${row.expectations.length}`,
    )
    for (const item of row.expectations.filter((entry) => !entry.found)) {
      console.log(`${''.padEnd(36)}missing: ${item.wanted}`)
    }
  }
  console.log(
    '\nlive: refs Bui saw when the page was saved · sent: refs in the headless map · match: share of live labels the headless map reproduces',
  )
  console.log('Details per page in headless-audit.json next to page.mhtml.')
}

await main()
