import { describe, expect, it } from 'vitest'

import { refsNamedIn } from './bringIntoView'

describe('refsNamedIn', () => {
  it('finds the refs named in a drawing brief', () => {
    expect(refsNamedIn('Point out the Glow listing (#126), not #108 or #115')).toEqual([
      '#126',
      '#108',
      '#115',
    ])
    expect(refsNamedIn('Explain this chart')).toEqual([])
  })
})
