import { afterEach, describe, expect, it, vi } from 'vitest'

import { attachBuiRoot } from '@/browser/dom'
import { BUI_HOST_ID } from '@/const/dom'

import { showPanelPart } from './panelShow'

function buiWindow() {
  const host = document.createElement('div')
  host.id = BUI_HOST_ID
  document.body.append(host)
  const root = attachBuiRoot(host)
  const sidebar = document.createElement('div')
  const flow = document.createElement('div')
  flow.setAttribute('data-panel-flow', '')
  root.append(sidebar, flow)
  const row = (target: string) => {
    const button = document.createElement('button')
    button.setAttribute('data-bui-target', target)
    sidebar.append(button)
    return button
  }
  const part = (index: number) => {
    const element = document.createElement('div')
    element.setAttribute('data-part-index', String(index))
    element.animate = vi.fn()
    flow.append(element)
    return element
  }
  return { row, part }
}

afterEach(() => document.getElementById(BUI_HOST_ID)?.remove())

describe('showPanelPart', () => {
  it('clicks the conversation, then the panel, then points at the part', async () => {
    const ui = buiWindow()
    ui.row('conversation:c1')
    const steps: string[] = []
    const deps = {
      ensureOpen: async () => void steps.push('open'),
      showTarget: async () => false,
      clickAt: async (target: string) => {
        steps.push(`click ${target}`)
        if (target === 'conversation:c1') ui.row('panel:p1')
        if (target === 'panel:p1') ui.part(2)
        return true
      },
      pointAt: async (target: string) => Boolean(steps.push(`point ${target}`)),
    }
    await showPanelPart(
      'P1.3',
      { 'P1.3': { conversationId: 'c1', panelId: 'p1', partIndex: 2 } },
      deps,
    )
    expect(steps).toEqual(['open', 'click conversation:c1', 'click panel:p1', 'point P1.3'])
  })

  it('unfolds a folded conversations section before clicking a row in it', async () => {
    const ui = buiWindow()
    ui.row('section:conversations').setAttribute('aria-expanded', 'false')
    const steps: string[] = []
    const deps = {
      ensureOpen: async () => undefined,
      showTarget: async () => false,
      clickAt: async (target: string) => {
        steps.push(target)
        if (target === 'section:conversations') ui.row('conversation:c1')
        if (target === 'conversation:c1') ui.row('panel:p1')
        return true
      },
      pointAt: vi.fn(),
    }
    await showPanelPart('P1', { P1: { conversationId: 'c1', panelId: 'p1' } }, deps)
    expect(steps).toEqual(['section:conversations', 'conversation:c1', 'panel:p1'])
  })

  it('opens the panel directly when the sidebar rows never appear', async () => {
    buiWindow()
    const showTarget = vi.fn(async () => true)
    const deps = {
      ensureOpen: async () => undefined,
      showTarget,
      clickAt: vi.fn(),
      pointAt: vi.fn(),
    }
    await showPanelPart('P2', { P2: { conversationId: 'gone', panelId: 'p9' } }, deps)
    expect(showTarget).toHaveBeenCalledWith({ conversationId: 'gone', panelId: 'p9' })
  })
})
