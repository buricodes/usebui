import { describe, expect, it } from 'vitest'

import { isDevPanelPage, readDevPanelRequest } from './devPanelBridge'

describe('readDevPanelRequest', () => {
  it('accepts asks, panels and pings from the test bar', () => {
    expect(readDevPanelRequest({ source: 'bui-dev-panel', action: 'ask', text: ' hi ' })).toEqual({
      action: 'ask',
      text: 'hi',
    })
    expect(readDevPanelRequest({ source: 'bui-dev-panel', action: 'ping' })).toEqual({
      action: 'ping',
      text: '',
    })
  })

  it('ignores anything else', () => {
    expect(readDevPanelRequest({ source: 'other', action: 'ask', text: 'hi' })).toBeNull()
    expect(
      readDevPanelRequest({ source: 'bui-dev-panel', action: 'delete', text: 'hi' }),
    ).toBeNull()
    expect(readDevPanelRequest({ source: 'bui-dev-panel', action: 'panel', text: '  ' })).toBeNull()
    expect(readDevPanelRequest('bui-dev-panel')).toBeNull()
  })

  it('only runs on local pages', () => {
    expect(isDevPanelPage('localhost')).toBe(true)
    expect(isDevPanelPage('shop.example.com')).toBe(false)
  })
})
