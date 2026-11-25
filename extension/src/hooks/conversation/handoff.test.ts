import { describe, expect, it, vi } from 'vitest'

import { routeHandoff } from './handoff'

function targets() {
  return {
    drawing: { forFast: vi.fn() },
    panel: { open: vi.fn() },
  }
}

describe('routeHandoff', () => {
  it('draws on the page straight away', () => {
    const to = targets()
    routeHandoff('show how this form works', 'annotate', to)
    expect(to.drawing.forFast).toHaveBeenCalledWith('show how this form works')
    expect(to.panel.open).not.toHaveBeenCalled()
  })

  it('builds the panel straight away', () => {
    const to = targets()
    routeHandoff('compare these two desks in a table', 'panel', to)
    expect(to.panel.open).toHaveBeenCalledWith('compare these two desks in a table')
    expect(to.drawing.forFast).not.toHaveBeenCalled()
  })

  it('builds a panel for any other hand off', () => {
    const to = targets()
    routeHandoff('look into this site', 'discover', to)
    routeHandoff('and this one', undefined, to)
    expect(to.panel.open).toHaveBeenCalledWith('look into this site')
    expect(to.panel.open).toHaveBeenCalledWith('and this one')
  })
})
