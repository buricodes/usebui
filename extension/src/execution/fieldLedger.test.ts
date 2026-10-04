import { describe, expect, it } from 'vitest'

import { describeLostField, FieldLedger, readFieldValues } from './fieldLedger'
import type { FieldValues } from './fieldLedger'
import type { HistoryEntry } from './jevTypes'

function values(entries: Record<string, string>): FieldValues {
  return new Map(Object.entries(entries).map(([ref, value]) => [ref, { label: ref, value }]))
}

function step(target: string): HistoryEntry {
  return { action: { type: 'click', target } }
}

describe('FieldLedger', () => {
  it('catches a picked date going back to its default, and frees the steps that set it', () => {
    const ledger = new FieldLedger()
    const typed = step('#70')
    const picked = step('#98')
    const today = 'Sun, 04 Oct 2026'

    expect(
      ledger.record(values({ '#70': today }), values({ '#70': '1 October' }), '#70', typed, false),
    ).toEqual([])
    expect(
      ledger.record(
        values({ '#70': '1 October' }),
        values({ '#70': 'Thu, 01 Oct 2026' }),
        '#98',
        picked,
        false,
      ),
    ).toEqual([])

    const lost = ledger.record(
      values({ '#70': 'Thu, 01 Oct 2026', '#83': '' }),
      values({ '#70': today, '#83': 'Debbie' }),
      '#83',
      step('#83'),
      false,
    )
    expect(lost).toEqual([{ ref: '#70', label: '#70', setTo: 'Thu, 01 Oct 2026', nowAt: today }])
    expect(describeLostField(lost[0]!)).toContain('is back to "Sun, 04 Oct 2026"')
    expect(ledger.firstLost()).toBe('#70')
    expect(ledger.undoneSteps(lost[0]!)).toEqual([typed, picked])

    ledger.record(
      values({ '#70': today }),
      values({ '#70': 'Thu, 01 Oct 2026' }),
      '#99',
      step('#99'),
      false,
    )
    expect(ledger.firstLost()).toBeUndefined()
  })

  it('frees the steps only once, so a value that keeps slipping cannot loop', () => {
    const ledger = new FieldLedger()
    ledger.record(values({ '#1': 'a' }), values({ '#1': 'b' }), '#1', step('#1'), false)
    const [lost] = ledger.record(
      values({ '#1': 'b' }),
      values({ '#1': 'a' }),
      '#2',
      step('#2'),
      false,
    )
    expect(ledger.undoneSteps(lost!)).toHaveLength(1)
    expect(ledger.undoneSteps(lost!)).toEqual([])
  })

  it('leaves alone a field the site empties on purpose, and anything a submit resets', () => {
    const ledger = new FieldLedger()
    ledger.record(
      values({ '#todo': '' }),
      values({ '#todo': 'buy milk' }),
      '#todo',
      step('#todo'),
      false,
    )
    expect(
      ledger.record(
        values({ '#todo': 'buy milk' }),
        values({ '#todo': '' }),
        '#add',
        step('#add'),
        false,
      ),
    ).toEqual([])

    ledger.record(values({ '#d': 'today' }), values({ '#d': 'monday' }), '#d', step('#d'), false)
    expect(
      ledger.record(
        values({ '#d': 'monday' }),
        values({ '#d': 'today' }),
        '#save',
        step('#save'),
        true,
      ),
    ).toEqual([])
  })

  it('does not count a change Bui makes to the field itself, or a site reformatting it', () => {
    const ledger = new FieldLedger()
    ledger.record(values({ '#x': 'old' }), values({ '#x': 'new' }), '#x', step('#x'), false)
    expect(
      ledger.record(values({ '#x': 'new' }), values({ '#x': 'old' }), '#x', step('#x'), false),
    ).toEqual([])
    ledger.record(values({ '#y': 'p' }), values({ '#y': '1/10' }), '#y', step('#y'), false)
    expect(
      ledger.record(
        values({ '#y': '1/10' }),
        values({ '#y': '01/10/2026' }),
        '#z',
        step('#z'),
        false,
      ),
    ).toEqual([])
  })

  it('reads values only from nodes that have a ref', () => {
    const read = readFieldValues({
      role: 'root',
      children: [
        { role: 'text', name: 'Date', ref: '#1', value: 'Mon' },
        { role: 'text', name: 'No ref', value: 'x' },
        { role: 'button', name: 'OK', ref: '#2' },
      ],
    })
    expect([...read.entries()]).toEqual([['#1', { label: 'Date', value: 'Mon' }]])
  })
})
