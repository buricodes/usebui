import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import puppeteer from 'puppeteer-core'

import { bundleEntry, chromePath, repoRoot } from '../lib/headless.mjs'

const SENTENCE =
  'I opened the billing dialog, picked March, and then went to the invoices page. Why is it still showing February?'
const EXPECTED_WORDS = ['billing', 'march', 'invoices', 'february']

const PROVIDER = process.argv[2] ?? 'deepgram'

function serverKey(name) {
  const env = readFileSync(path.join(repoRoot, '../server/.env'), 'utf8')
  const line = env.split('\n').find((entry) => entry.startsWith(`${name}=`))
  return line
    ?.slice(name.length + 1)
    .replace(/^["']|["']$/g, '')
    .trim()
}

const GRANTS = {
  elevenlabs: {
    url: 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe',
    headers: () => ({ 'xi-api-key': serverKey('ELEVENLABS_API_KEY') ?? '' }),
    body: undefined,
    token: (json) => json.token,
  },
  deepgram: {
    url: 'https://api.deepgram.com/v1/auth/grant',
    headers: () => ({
      Authorization: `Token ${serverKey('DEEPGRAM_KEY') ?? ''}`,
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify({ ttl_seconds: 60 }),
    token: (json) => json.access_token,
  },
}

async function listenGrant() {
  const grant = GRANTS[PROVIDER]
  if (!grant) throw new Error(`unknown provider ${PROVIDER}: use deepgram or elevenlabs`)
  const response = await fetch(grant.url, {
    method: 'POST',
    headers: grant.headers(),
    body: grant.body,
  })
  if (!response.ok) throw new Error(`token request failed: HTTP ${response.status}`)
  return { token: grant.token(await response.json()), provider: PROVIDER }
}

function spokenSentence() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'bui-stt-')), 'speech.wav')
  execFileSync('say', ['-o', file, '--data-format=LEI16@48000', SENTENCE])
  return readFileSync(file).toString('base64')
}

async function main() {
  const bundle = readFileSync(await bundleEntry('src/devtools/headlessStt.ts', 'stt-check'), 'utf8')
  const grant = await listenGrant()
  const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
  try {
    const page = await browser.newPage()
    await page.goto('about:blank')
    await page.evaluate(bundle)
    const { text, ms } = await page.evaluate(
      (value, wav) => window.__buiStt(value, wav),
      grant,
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
