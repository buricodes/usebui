import { describe, expect, it, vi } from 'vitest'

vi.mock('@/browser/dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/browser/dom')>()),
  isVisible: (element: HTMLElement) => !element.hidden,
}))

const { changesForm, continuesForm, listLeftOpen } = await import('./formFlow')

describe('continuesForm', () => {
  it('is a save that moves the form on', () => {
    const verdict = { kind: 'final', label: 'Save & Continue', verb: 'save' } as const
    expect(continuesForm(verdict, true)).toBe(true)
    expect(continuesForm({ ...verdict, label: 'Next step' }, true)).toBe(true)
  })

  it('is not a plain save, a send, or a save the user did not allow', () => {
    expect(continuesForm({ kind: 'final', label: 'Save', verb: 'save' }, true)).toBe(false)
    expect(continuesForm({ kind: 'final', label: 'Send', verb: 'send' }, true)).toBe(false)
    expect(continuesForm({ kind: 'final', label: 'Save & Continue', verb: 'save' }, false)).toBe(
      false,
    )
    expect(continuesForm({ kind: 'free' }, true)).toBe(false)
  })
})

describe('listLeftOpen', () => {
  it('notices a list that stays open after choosing an option', () => {
    document.body.innerHTML =
      '<div role="listbox"><div role="option" id="a">Self Harm</div><div role="option">Abuse</div></div>'
    expect(listLeftOpen(document.getElementById('a'))).toBe(true)
  })

  it('is quiet once the list has closed, or when the click was not an option', () => {
    document.body.innerHTML =
      '<div role="listbox" hidden><div role="option" id="a">Self Harm</div></div><button id="b">Go</button>'
    expect(listLeftOpen(document.getElementById('a'))).toBe(false)
    expect(listLeftOpen(document.getElementById('b'))).toBe(false)
  })
})

describe('changesForm', () => {
  it('counts typing and choosing options as changing a form, not clicking a link', () => {
    document.body.innerHTML =
      '<input type="radio" id="r"><a id="l" href="/x">Products</a><div role="option" id="o">SaaS</div>'
    const radio = document.getElementById('r')!
    expect(changesForm({ type: 'fill' }, radio)).toBe(true)
    expect(changesForm({ type: 'click' }, radio)).toBe(true)
    expect(changesForm({ type: 'click' }, document.getElementById('o')!)).toBe(true)
    expect(changesForm({ type: 'click' }, document.getElementById('l')!)).toBe(false)
  })
})
