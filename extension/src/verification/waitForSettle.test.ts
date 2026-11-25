import { describe, expect, it } from 'vitest'

import { beginPace } from '@/lib/pace'

import { PAGE_REQUEST_EVENT } from '@/const/pageRequests'

import { listenForPageRequests } from './pageRequests'
import { isPageBusy, waitForSettle } from './waitForSettle'

function mount(html: string) {
  document.body.innerHTML = html
  document.querySelectorAll<HTMLElement>('*').forEach((element) => {
    const boxes = element.hasAttribute('data-shown') ? [{}] : []
    element.getClientRects = () => boxes as unknown as DOMRectList
  })
}

describe('isPageBusy', () => {
  it('sees a visible loading marker', () => {
    mount('<div data-shown aria-busy="true"></div>')
    expect(isPageBusy()).toBe(true)
    mount('<progress data-shown></progress>')
    expect(isPageBusy()).toBe(true)
    mount('<div data-shown role="progressbar"></div>')
    expect(isPageBusy()).toBe(true)
  })

  it('ignores hidden spinners and progress bars that show a value', () => {
    mount('<div aria-busy="true"></div>')
    expect(isPageBusy()).toBe(false)
    mount('<progress data-shown value="40" max="100"></progress>')
    expect(isPageBusy()).toBe(false)
    mount('<div data-shown role="progressbar" aria-valuenow="40"></div>')
    expect(isPageBusy()).toBe(false)
  })
})

describe('waitForSettle', () => {
  it('waits for a shorter quiet spell during a quick task', async () => {
    mount('<div></div>')
    const normal = await waitForSettle(location.href)
    const endPace = beginPace(true)
    const quick = await waitForSettle(location.href)
    endPace()
    expect(normal.waitedMs).toBeGreaterThanOrEqual(400)
    expect(quick.waitedMs).toBeLessThan(normal.waitedMs)
    expect(quick.waitedMs).toBeGreaterThanOrEqual(200)
  })
})

describe('waitForSettle on a busy looking page', () => {
  it('does not wait on a loading marker that was already there', async () => {
    mount('<div data-shown aria-busy="true"></div>')
    const settled = await waitForSettle(location.href)
    expect(settled.hitCeiling).toBe(false)
    expect(settled.waitedMs).toBeLessThan(1000)
  })

  it('still waits for a loading marker that appears after the step', async () => {
    mount('<div></div>')
    setTimeout(() => {
      const spinner = document.createElement('div')
      spinner.setAttribute('aria-busy', 'true')
      spinner.getClientRects = () => [{}] as unknown as DOMRectList
      document.body.append(spinner)
      setTimeout(() => spinner.remove(), 900)
    }, 100)
    const settled = await waitForSettle(location.href)
    expect(settled.waitedMs).toBeGreaterThanOrEqual(1000)
  })

  it('ignores a part of the page that never stops changing', async () => {
    mount('<div id="ticker"></div>')
    const ticker = document.getElementById('ticker')!
    let tick = 0
    const timer = setInterval(() => ticker.setAttribute('data-tick', String(tick++)), 30)
    const settled = await waitForSettle(location.href)
    clearInterval(timer)
    expect(settled.hitCeiling).toBe(false)
    expect(settled.waitedMs).toBeLessThan(1000)
  })
})

describe('waitForSettle and the page own requests', () => {
  it('waits for a request the step started, then finishes soon after', async () => {
    const stop = listenForPageRequests()
    mount('<div></div>')
    window.dispatchEvent(new CustomEvent(PAGE_REQUEST_EVENT, { detail: 'start:900' }))
    setTimeout(
      () => window.dispatchEvent(new CustomEvent(PAGE_REQUEST_EVENT, { detail: 'end:900' })),
      1200,
    )
    const settled = await waitForSettle(location.href)
    stop()
    expect(settled.hitCeiling).toBe(false)
    expect(settled.waitedMs).toBeGreaterThanOrEqual(1200)
    expect(settled.waitedMs).toBeLessThan(2000)
  })
})

describe('waitForSettle after a step that showed nothing', () => {
  it('reads the page as soon as it starts changing', async () => {
    mount('<div id="page"></div>')
    setTimeout(() => document.getElementById('page')?.append('loaded'), 600)
    const settled = await waitForSettle(location.href, 3000)
    expect(settled.waitedMs).toBeGreaterThanOrEqual(600)
    expect(settled.waitedMs).toBeLessThan(2000)
  })

  it('gives up waiting for a change that never comes', async () => {
    mount('<div></div>')
    const settled = await waitForSettle(location.href, 1000)
    expect(settled.waitedMs).toBeGreaterThanOrEqual(1000)
    expect(settled.waitedMs).toBeLessThan(1600)
  })
})
