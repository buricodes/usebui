import { afterEach, describe, expect, it } from 'vitest'

import { BUI_UI_ATTRIBUTE } from '@/const/dom'

import { prepareScreenForCapture } from './captureScreen'

afterEach(() => document.body.replaceChildren())

describe('prepareScreenForCapture', () => {
  it('hides Bui for the capture and puts it back as it was', async () => {
    const bui = document.createElement('div')
    bui.setAttribute(BUI_UI_ATTRIBUTE, '')
    const page = document.createElement('p')
    document.body.append(bui, page)

    const restore = await prepareScreenForCapture()
    expect(bui.style.visibility).toBe('hidden')
    expect(page.style.visibility).toBe('')

    restore()
    expect(bui.style.visibility).toBe('')
  })

  it('keeps Bui hidden until the last of two overlapping captures ends', async () => {
    const bui = document.createElement('div')
    bui.setAttribute(BUI_UI_ATTRIBUTE, '')
    document.body.append(bui)

    const first = await prepareScreenForCapture()
    const second = await prepareScreenForCapture()
    first()
    expect(bui.style.visibility).toBe('hidden')
    second()
    expect(bui.style.visibility).toBe('')
    second()
    expect(bui.style.visibility).toBe('')
  })
})
