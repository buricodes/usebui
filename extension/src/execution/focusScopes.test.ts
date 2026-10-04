import { describe, expect, it, vi } from 'vitest'

import type { ContextChange } from '@/browser/context/diffContext'
import type { ContextSnapshot } from '@/browser/context/domTree'
import type { ContextNode } from '@/types/browserContext'

vi.mock('@/browser/dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/browser/dom')>()),
  isVisible: (element: HTMLElement) => !element.hidden,
}))

const { FocusScopes } = await import('./focusScopes')

type Built = { node: ContextNode; elements: Map<ContextNode, HTMLElement> }

function button(ref: string, parent: HTMLElement, elements: Map<ContextNode, HTMLElement>) {
  const element = document.createElement('button')
  parent.appendChild(element)
  const node: ContextNode = { role: 'button', name: ref, ref }
  elements.set(node, element)
  return node
}

function calendarNextToField(): Built & { popup: HTMLElement } {
  const elements = new Map<ContextNode, HTMLElement>()
  const wrapper = document.createElement('div')
  document.body.appendChild(wrapper)
  const field = document.createElement('input')
  wrapper.appendChild(field)
  const fieldNode: ContextNode = { role: 'text', name: 'Set Date', ref: '#70' }
  elements.set(fieldNode, field)
  const popup = document.createElement('div')
  popup.style.position = 'absolute'
  wrapper.appendChild(popup)
  const days = ['#98', '#99', '#177'].map((ref) => button(ref, popup, elements))
  const node: ContextNode = { role: 'group', children: [fieldNode, ...days] }
  elements.set(node, wrapper)
  return { node, elements, popup }
}

function cardsWithOverlays(): Built {
  const elements = new Map<ContextNode, HTMLElement>()
  const list = document.createElement('div')
  document.body.appendChild(list)
  const cards: ContextNode[] = []
  for (const card of ['a', 'b', 'c']) {
    const element = document.createElement('div')
    list.appendChild(element)
    const overlay = document.createElement('div')
    overlay.style.position = 'absolute'
    element.appendChild(overlay)
    cards.push({
      role: 'group',
      children: [button(`#${card}1`, overlay, elements), button(`#${card}2`, overlay, elements)],
    })
  }
  const node: ContextNode = { role: 'group', children: cards }
  elements.set(node, list)
  return { node, elements }
}

function added(node: ContextNode): ContextChange {
  return { kind: 'added', anchor: null, node }
}

function snapshotOf(built: Built): () => ContextSnapshot {
  return () => ({ tree: built.node, elements: built.elements })
}

describe('FocusScopes', () => {
  it('keeps Bui inside a floating picker until it closes', () => {
    const scopes = new FocusScopes()
    const calendar = calendarNextToField()
    const snapshot = snapshotOf(calendar)

    scopes.update([added(calendar.node)], snapshot(), false, null)
    expect(scopes.refs(snapshot)).toEqual(['#98', '#99', '#177'])

    scopes.update([], snapshot(), false, null)
    expect(scopes.refs(snapshot)).toEqual(['#98', '#99', '#177'])

    calendar.popup.hidden = true
    scopes.update([], snapshot(), false, null)
    expect(scopes.refs(snapshot)).toEqual([])
  })

  it('does not trap Bui in one card of a newly loaded list', () => {
    const scopes = new FocusScopes()
    const cards = cardsWithOverlays()
    scopes.update([added(cards.node)], snapshotOf(cards)(), false, null)
    expect(scopes.refs(snapshotOf(cards))).toEqual([])
  })

  it('does not treat a small toolbar that pops up while typing as something to finish', () => {
    const elements = new Map<ContextNode, HTMLElement>()
    const toolbar = document.createElement('div')
    toolbar.style.position = 'absolute'
    document.body.appendChild(toolbar)
    const node: ContextNode = {
      role: 'group',
      children: [button('#205', toolbar, elements), button('#206', toolbar, elements)],
    }
    elements.set(node, toolbar)
    const scopes = new FocusScopes()
    scopes.update([added(node)], snapshotOf({ node, elements })(), false, null)
    expect(scopes.refs(snapshotOf({ node, elements }))).toEqual([])
  })

  it('hands back what opened a popup that is still open when Bui leaves it', () => {
    const calendar = calendarNextToField()
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    const scopes = new FocusScopes()
    scopes.update([added(calendar.node)], snapshotOf(calendar)(), false, opener)
    expect(scopes.release()).toBe(opener)
    expect(scopes.refs(snapshotOf(calendar))).toEqual([])

    scopes.update([added(calendar.node)], snapshotOf(calendar)(), false, opener)
    calendar.popup.hidden = true
    expect(scopes.release()).toBeNull()
  })

  it('lets go after a recovery', () => {
    const scopes = new FocusScopes()
    const calendar = calendarNextToField()
    scopes.update([added(calendar.node)], snapshotOf(calendar)(), false, null)
    scopes.clear()
    expect(scopes.refs(snapshotOf(calendar))).toEqual([])
  })
})
