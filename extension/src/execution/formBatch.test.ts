import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  applyFills,
  describeBatchResult,
  emptyFieldsNear,
  planRestOfForm,
  planWholeForm,
  TICK,
} from './formBatch'

const requestFillPlan = vi.fn()

vi.mock('@/browser/dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/browser/dom')>()),
  isVisible: () => true,
}))

vi.mock('@/services/decide', () => ({
  requestFillPlan: (request: unknown) => requestFillPlan(request),
}))

function mount(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.querySelector<HTMLElement>('[data-acted]')!
}

const source = { userRequest: 'Sign up as Aman', userWords: 'sign me up' }

type Asked = { fields: { ref: string; label: string; kind?: string; options?: string[] }[] }

function answer(pick: (fields: Asked['fields']) => { ref: string; value: string }[]) {
  requestFillPlan.mockImplementation(async (request: Asked) => ({
    ok: true,
    data: pick(request.fields),
  }))
}

const SIGN_UP = `<form>
  <input aria-label="Name">
  <input aria-label="Email">
  <input type="password" aria-label="Password">
  <input id="m" type="radio" name="gender"><label for="m">Male</label>
  <input id="f" type="radio" name="gender"><label for="f">Female</label>
  <input id="news" type="checkbox"><label for="news">Send me news</label>
  <select aria-label="Country"><option value="">Pick one</option><option>UK</option></select>
</form>`

beforeEach(() => {
  requestFillPlan.mockReset()
})

describe('emptyFieldsNear', () => {
  it('offers the other empty fields of the form, never secrets or filled, closed ones', () => {
    const acted = mount(`<form>
      <input data-acted aria-label="Name" value="Aman">
      <input aria-label="Email">
      <input aria-label="City" value="Leeds">
      <input type="password" aria-label="Password">
      <input aria-label="Card number">
      <input aria-label="Locked" disabled>
      <input aria-label="Fixed" readonly>
      <select aria-label="Country"><option value="">Pick one</option><option>UK</option></select>
    </form>`)
    const labels = emptyFieldsNear(acted).map((field) => field.getAttribute('aria-label'))
    expect(labels).toEqual(['Email', 'Country'])
  })

  it('finds the fields of a form without a form tag', () => {
    const acted = mount(`<div><div>
      <input data-acted aria-label="Name"><input aria-label="Email"><input aria-label="Phone">
    </div></div>`)
    expect(emptyFieldsNear(acted)).toHaveLength(2)
  })

  it('offers nothing for a lone search box', () => {
    const acted = mount('<header><form><input data-acted aria-label="Search"></form></header>')
    expect(emptyFieldsNear(acted)).toEqual([])
  })
})

describe('planWholeForm', () => {
  it('asks about every kind of field once: text, choices, checkboxes and lists', async () => {
    mount(SIGN_UP)
    answer(() => [])
    await planWholeForm(source, new Set())
    const asked = (requestFillPlan.mock.calls[0]?.[0] as Asked).fields
    expect(asked.map(({ label, kind, options }) => ({ label, kind, options }))).toEqual([
      { label: 'Name', kind: 'text', options: undefined },
      { label: 'Email', kind: 'text', options: undefined },
      { label: 'gender', kind: 'choice', options: ['Male', 'Female'] },
      { label: 'Send me news', kind: 'checkbox', options: [TICK] },
      { label: 'Country', kind: 'select', options: ['Pick one', 'UK'] },
    ])
  })

  it('never offers the same field twice in one task', async () => {
    mount(SIGN_UP)
    answer(() => [])
    const offered = new Set<HTMLElement>()
    await planWholeForm(source, offered)
    await planWholeForm(source, offered)
    expect(requestFillPlan).toHaveBeenCalledOnce()
  })

  it('fills nothing when the plan call fails', async () => {
    mount(SIGN_UP)
    requestFillPlan.mockResolvedValue({ ok: false, error: { reason: 'network' } })
    expect(await planWholeForm(source, new Set())).toEqual([])
  })
})

describe('applyFills', () => {
  it('puts every value in at once, ticks and chooses, and reports each field', async () => {
    mount(SIGN_UP)
    answer((fields) => {
      const ref = (label: string) => fields.find((field) => field.label === label)!.ref
      return [
        { ref: ref('Name'), value: 'Aman' },
        { ref: ref('gender'), value: 'Male' },
        { ref: ref('Send me news'), value: TICK },
        { ref: ref('Country'), value: 'UK' },
      ]
    })
    const fills = await planWholeForm(source, new Set())
    await applyFills(fills)
    expect(document.querySelector<HTMLInputElement>('[aria-label="Name"]')!.value).toBe('Aman')
    expect(document.querySelector<HTMLInputElement>('#m')!.checked).toBe(true)
    expect(document.querySelector<HTMLInputElement>('#news')!.checked).toBe(true)
    expect(describeBatchResult(fills)).toEqual([
      'Also filled "Name" with "Aman"',
      'Also chose "Male" for "gender"',
      'Also ticked "Send me news"',
      'Also filled "Country" with "UK"',
    ])
  })

  it('says which fields did not hold and which the page marks as wrong', async () => {
    mount(`<form>
      <input data-acted aria-label="Name">
      <input aria-label="Phone">
      <input aria-label="Postcode" aria-describedby="pc-error">
      <p id="pc-error">Enter a real postcode</p>
    </form>`)
    const phone = document.querySelector<HTMLInputElement>('[aria-label="Phone"]')!
    phone.addEventListener('input', () => {
      phone.value = ''
    })
    const postcode = document.querySelector<HTMLInputElement>('[aria-label="Postcode"]')!
    postcode.addEventListener('input', () => postcode.setAttribute('aria-invalid', 'true'))
    answer((fields) => [
      { ref: fields[0]!.ref, value: '0113 496 0000' },
      { ref: fields[1]!.ref, value: 'XX' },
    ])
    const acted = document.querySelector<HTMLElement>('[data-acted]')!
    const fills = await planRestOfForm(acted, source, new Set())
    await applyFills(fills)
    expect(describeBatchResult(fills)).toEqual([
      'Also filled "Phone": the value did not stay',
      'Also filled "Postcode": the page marks it as wrong, "Enter a real postcode"',
    ])
  })
})
