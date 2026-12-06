import { beforeEach, describe, expect, it } from 'vitest'

import { getAccessibleText } from './text'

function mount(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.querySelector<HTMLElement>('[data-target]')!
}

describe('getAccessibleText', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('keeps a visible name first', () => {
    const element = mount(
      '<button data-target aria-labelledby="t">Save</button><span id="t">Other</span>',
    )
    expect(getAccessibleText(element)).toBe('Save')
  })

  it('names an icon button from the element it is labelled by', () => {
    const element = mount(
      '<button data-target aria-labelledby="t"><svg></svg></button><span id="t" hidden>Open user navigation menu</span>',
    )
    expect(getAccessibleText(element)).toBe('Open user navigation menu')
  })

  it('names an icon button from a tooltip linked to it', () => {
    const element = mount(
      '<button data-target id="b"><svg></svg></button><tool-tip for="b" popover="manual">Notifications</tool-tip>',
    )
    expect(getAccessibleText(element)).toBe('Notifications')
  })

  it('names an icon button from the image or icon inside it', () => {
    expect(getAccessibleText(mount('<button data-target><img alt="buricodes"></button>'))).toBe(
      'buricodes',
    )
    expect(
      getAccessibleText(mount('<a data-target href="#"><svg><title>Issues</title></svg></a>')),
    ).toBe('Issues')
  })

  it('stays empty when nothing names it', () => {
    expect(getAccessibleText(mount('<button data-target><svg></svg></button>'))).toBe('')
  })
})
