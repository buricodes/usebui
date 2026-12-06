import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import puppeteer from 'puppeteer-core'

import { bundleEntry, chromePath, repoRoot } from '../lib/headless.mjs'

import { scenarios } from './scenarios.mjs'

const fixtures = path.join(repoRoot, 'scripts/page-changes/fixtures')

function labelOf(node) {
  return node.name ? `${node.role} "${node.name}"` : node.role
}

function contentLines(node, depth, out) {
  for (const child of node.children ?? []) {
    out.push(`${'  '.repeat(depth)}${labelOf(child)}${child.value ? ` = "${child.value}"` : ''}`)
    contentLines(child, depth + 1, out)
  }
  return out
}

function render(changes) {
  return changes
    .map((change) => {
      const head = `${(change.atMs / 1000).toFixed(1)} s: ${change.line}`
      return change.content ? [head, ...contentLines(change.content, 1, [])].join('\n') : head
    })
    .join('\n')
}

function renderJourney({ journey, pageChanges }) {
  const pages = journey.map(
    (page, index) =>
      `page ${index + 1} from ${(page.atMs / 1000).toFixed(1)} s: "${page.title}" (${page.address})${page.passedThrough ? ' passed through' : ''}\n${page.content ? contentLines(page.content, 1, []).join('\n') + '\n' : ''}${render(page.changes)}`,
  )
  return [...pages, `current page changes:\n${render(pageChanges)}`].join('\n')
}

function stubBackground() {
  const pages = new Map()
  const startedAt = Date.now()
  window.chrome = window.chrome ?? {}
  window.chrome.runtime = {
    sendMessage: async (message) => {
      if (message.type === 'bui/journey-page')
        pages.set(message.page.id, structuredClone(message.page))
      if (message.type === 'bui/journey-take') return { startedAt, pages: [...pages.values()] }
      return undefined
    },
  }
}

async function record(page, scenario) {
  if (!scenario.journey) {
    await page.evaluate(() => window.__buiChangesStart())
    await scenario.steps(page)
    return render(await page.evaluate(() => window.__buiChangesStop()))
  }
  await page.evaluate(stubBackground)
  if (scenario.unfocused) {
    await page.evaluate(() => {
      document.hasFocus = () => false
      window.dispatchEvent(new Event('blur'))
    })
  }
  await page.evaluate(() => window.__buiJourneyStart())
  await scenario.steps(page)
  const text = renderJourney(await page.evaluate(() => window.__buiJourneyFinish()))
  return text
}

function check(text, expect) {
  const problems = []
  let from = 0
  for (const pattern of expect.inOrder) {
    const match = pattern.exec(text.slice(from))
    if (!match) problems.push(`missing, or out of order: ${pattern}`)
    else from += match.index + match[0].length
  }
  for (const pattern of expect.absent) {
    if (pattern.test(text)) problems.push(`should not appear: ${pattern}`)
  }
  return problems
}

async function main() {
  const bundle = readFileSync(
    await bundleEntry('src/devtools/headlessChanges.ts', 'page-changes'),
    'utf8',
  )
  const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
  let failed = 0
  try {
    for (const scenario of scenarios) {
      const page = await browser.newPage()
      await page.setViewport({ width: 1280, height: 800 })
      await page.goto(pathToFileURL(path.join(fixtures, scenario.fixture)).href)
      await page.evaluate(bundle)
      const text = await record(page, scenario)
      const problems = check(text, scenario.expect)
      failed += problems.length > 0 ? 1 : 0
      console.log(`\n${problems.length === 0 ? 'PASS' : 'FAIL'} ${scenario.name}\n${text}`)
      for (const problem of problems) console.log(`  ✗ ${problem}`)
      await page.close()
    }
  } finally {
    await browser.close()
  }
  console.log(`\n${scenarios.length - failed}/${scenarios.length} scenarios passed`)
  process.exit(failed > 0 ? 1 : 0)
}

await main()
