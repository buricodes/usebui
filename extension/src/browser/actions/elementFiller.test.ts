import { describe, expect, it } from 'vitest'

import { fillElementValue, holdsValue, optionFor } from './elementFiller'

function monthSelect(): HTMLSelectElement {
  const select = document.createElement('select')
  select.innerHTML =
    '<option value="">Choose</option><option value="1">January</option><option value="3">March</option><option disabled>Closed</option>'
  document.body.appendChild(select)
  return select
}

describe('native dropdowns', () => {
  it('finds an option by its text, its value or part of its text, never a disabled one', () => {
    const select = monthSelect()
    expect(optionFor(select, 'march')?.text).toBe('March')
    expect(optionFor(select, '1')?.text).toBe('January')
    expect(optionFor(select, 'Jan')?.text).toBe('January')
    expect(optionFor(select, 'Closed')).toBeUndefined()
  })

  it('chooses the option, tells the site, and reports whether it holds', () => {
    const select = monthSelect()
    const changes: string[] = []
    select.addEventListener('change', () => changes.push(select.value))
    fillElementValue(select, 'March')
    expect(changes).toEqual(['3'])
    expect(holdsValue(select, 'March')).toBe(true)
    fillElementValue(select, 'December')
    expect(holdsValue(select, 'December')).toBe(false)
    expect(select.value).toBe('3')
  })
})
