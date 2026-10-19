import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clickUntilToggled, toggleSource } from './toggle'

function mount(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.querySelector<HTMLElement>('[data-target]')!
}

function sized(element: Element, size: number) {
  element.getBoundingClientRect = () => ({ width: size, height: size, x: 0, y: 0 }) as DOMRect
}

async function run(clicked: HTMLElement, click: () => void) {
  const result = clickUntilToggled(clicked, click)
  await vi.runAllTimersAsync()
  return result
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('toggleSource', () => {
  it('finds the checkbox behind its label', () => {
    const label = mount('<input id="c" type="checkbox"><label data-target for="c">Agree</label>')
    expect(toggleSource(label)).toBe(document.querySelector('input'))
  })

  it('ignores a big row that happens to hold one checkbox', () => {
    const row = mount('<div data-target><input type="checkbox"><a href="/x">Open</a></div>')
    sized(row, 400)
    expect(toggleSource(row)).toBeNull()
  })

  it('is nothing for a plain button', () => {
    expect(toggleSource(mount('<button data-target>Save</button>'))).toBeNull()
  })
})

describe('clickUntilToggled', () => {
  it('clicks once and stops when the box ticks', async () => {
    const box = mount('<input data-target type="checkbox">')
    const click = vi.fn(() => box.click())
    expect(await run(box, click)).toBe(true)
    expect(click).toHaveBeenCalledOnce()
    expect((box as HTMLInputElement).checked).toBe(true)
  })

  it('clicks a plain button once without checking anything', async () => {
    const button = mount('<button data-target>Save</button>')
    const click = vi.fn()
    expect(await run(button, click)).toBe(true)
    expect(click).toHaveBeenCalledOnce()
  })

  it('leaves a radio that is already chosen alone', async () => {
    const radio = mount('<input data-target type="radio" checked>')
    const onClick = vi.fn()
    radio.addEventListener('click', onClick)
    expect(await run(radio, () => {})).toBe(true)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('clicks the styled box drawn on top when the real one ignores the click', async () => {
    const input = mount(
      '<div><input data-target type="checkbox"><span class="box"></span></div>',
    ) as HTMLInputElement
    input.addEventListener('click', (event) => event.preventDefault())
    const box = document.querySelector<HTMLElement>('.box')!
    box.addEventListener('click', () => {
      input.checked = !input.checked
    })
    document.elementFromPoint = () => box
    expect(await run(input, () => input.click())).toBe(true)
    expect(input.checked).toBe(true)
  })

  it('presses Space on a custom switch that only listens to the keyboard', async () => {
    const toggle = mount('<div data-target role="switch" aria-checked="false" tabindex="0"></div>')
    toggle.addEventListener('keydown', (event) => {
      if (event.key === ' ') toggle.setAttribute('aria-checked', 'true')
    })
    document.elementFromPoint = () => toggle
    expect(await run(toggle, () => {})).toBe(true)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
  })

  it('stops trying once the box has left the page', async () => {
    const input = mount('<input data-target type="checkbox">') as HTMLInputElement
    const keydown = vi.fn()
    input.addEventListener('keydown', keydown)
    document.elementFromPoint = () => null
    expect(await run(input, () => input.remove())).toBe(true)
    expect(keydown).not.toHaveBeenCalled()
  })

  it('says so when nothing works', async () => {
    const toggle = mount('<div data-target role="checkbox" aria-checked="false"></div>')
    document.elementFromPoint = () => null
    expect(await run(toggle, () => {})).toBe(false)
  })
})
