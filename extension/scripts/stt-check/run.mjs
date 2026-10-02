import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import puppeteer from 'puppeteer-core'

import { bundleEntry, chromePath, repoRoot } from '../lib/headless.mjs'

const SENTENCE =
  'I opened the billing dialog, picked March, and then went to the invoices page. Why is it still showing February?'
const EXPECTED_WORDS = ['billing', 'march', 'invoices', 'february']

function elevenLabsKey() {
  const env = readFileSync(path.join(repoRoot, '../server-bui/.env'), 'utf8')
  const line = env.split('\n').find((entry) => entry.startsWith('ELEVENLABS_API_KEY='))
  return line
    ?.slice('ELEVENLABS_API_KEY='.length)
    .replace(/^["']|["']$/g, '')
    .trim()
}

async function singleUseToken() {
  const response = await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe', {
    method: 'POST',
    headers: { 'xi-api-key': elevenLabsKey() ?? '' },
  })
  if (!response.ok) throw new Error(`token request failed: HTTP ${response.status}`)
  return (await response.json()).token
}

function spokenSentence() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'bui-stt-')), 'speech.wav')
  execFileSync('say', ['-o', file, '--data-format=LEI16@48000', SENTENCE])
  return readFileSync(file).toString('base64')
}

async function main() {
  const bundle = readFileSync(await bundleEntry('src/devtools/headlessStt.ts', 'stt-check'), 'utf8')
  const token = await singleUseToken()
  const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
  try {
    const page = await browser.newPage()
    await page.goto('about:blank')
    await page.evaluate(bundle)
    const { text, ms } = await page.evaluate(
      (value, wav) => window.__buiStt(value, wav),
      token,
      spokenSentence(),
    )
    const missing = EXPECTED_WORDS.filter((word) => !text?.toLowerCase().includes(word))
    console.log(`final text ${ms} ms after stop: ${JSON.stringify(text)}`)
    console.log(missing.length === 0 ? 'PASS' : `FAIL, missing: ${missing.join(', ')}`)
    process.exitCode = missing.length === 0 ? 0 : 1
  } finally {
    await browser.close()
  }
}

await main()
