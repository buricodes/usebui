import { describe, expect, it } from 'vitest'

import { parseTurnAction } from './actionSchema'

describe('parseTurnAction', () => {
  it('reads a reply', () => {
    expect(parseTurnAction({ type: 'reply', text: 'Hi' })).toEqual({ type: 'reply', text: 'Hi' })
  })

  it('reads a web lookup and drops one with no question', () => {
    expect(
      parseTurnAction({ type: 'web', goal: 'best budget keyboards', text: 'Checking.' }),
    ).toEqual({ type: 'web', goal: 'best budget keyboards', text: 'Checking.' })
    expect(parseTurnAction({ type: 'web', goal: ' ', text: 'Checking.' })).toBeNull()
  })

  it('reads a doing action, keeping only usable values and known final verbs', () => {
    expect(
      parseTurnAction({
        type: 'doing',
        text: 'On it',
        goal: 'Reply to Sam',
        values: { body: 'Thanks', empty: '  ', count: 3 },
        finalAction: 'send',
        mode: 'demo',
      }),
    ).toEqual({
      type: 'doing',
      text: 'On it',
      goal: 'Reply to Sam',
      values: { body: 'Thanks' },
      finalAction: 'send',
      mode: 'demo',
    })
  })

  it('reads a quick doing task and drops an unknown mode', () => {
    expect(parseTurnAction({ type: 'doing', goal: 'Fill the form', mode: 'quick' })).toMatchObject({
      mode: 'quick',
    })
    expect(parseTurnAction({ type: 'doing', goal: 'Fill the form', mode: 'turbo' })).toMatchObject({
      mode: undefined,
    })
  })

  it('keeps what to tell the user after a doing task, and drops a blank one', () => {
    expect(
      parseTurnAction({ type: 'doing', goal: 'Open the email', answerAfter: 'read it out loud' }),
    ).toMatchObject({ type: 'doing', answerAfter: 'read it out loud' })
    expect(
      parseTurnAction({ type: 'doing', goal: 'Open the email', answerAfter: '  ' }),
    ).toMatchObject({ type: 'doing', answerAfter: undefined })
  })

  it('drops an unknown final verb rather than inventing one', () => {
    const parsed = parseTurnAction({ type: 'doing', text: 'On it', goal: 'g', finalAction: 'pay' })
    expect(parsed).toMatchObject({ type: 'doing', finalAction: undefined })
  })

  it('reads a panel, with the panel it changes when there is one', () => {
    expect(parseTurnAction({ type: 'panel', text: 'On it', goal: 'g' })).toEqual({
      type: 'panel',
      text: 'On it',
      goal: 'g',
    })
    expect(
      parseTurnAction({ type: 'panel', text: 'On it', goal: 'g', refs: ['P2'] }),
    ).toMatchObject({ ref: 'P2' })
    expect(parseTurnAction({ type: 'panel', text: 'On it', goal: '  ' })).toBeNull()
  })
})

describe('parseTurnAction for hand offs', () => {
  it('reads annotate without text', () => {
    expect(parseTurnAction({ type: 'annotate', goal: 'Explain the chart' })).toEqual({
      type: 'annotate',
      text: '',
      goal: 'Explain the chart',
    })
  })

  it('reads discover and keeps only string synonyms', () => {
    expect(
      parseTurnAction({
        type: 'discover',
        text: 'Looking',
        goal: 'Invoices',
        synonyms: ['bills', 4],
      }),
    ).toEqual({ type: 'discover', text: 'Looking', goal: 'Invoices', synonyms: ['bills'] })
  })

  it('keeps the question a quiet discovery has to answer', () => {
    expect(
      parseTurnAction({
        type: 'discover',
        text: 'One sec.',
        goal: 'download details',
        answerAfter: 'say whether it is 64 bit',
      }),
    ).toMatchObject({ type: 'discover', answerAfter: 'say whether it is 64 bit' })
  })

  it('accepts a background task only for a known agent', () => {
    const task = { type: 'background_task', jobId: 7, taskType: 'download_markdown' }
    expect(parseTurnAction({ ...task, agentName: 'Wren' })).toMatchObject({ agentName: 'Wren' })
    expect(parseTurnAction({ ...task, agentName: 'Nobody' })).toBeNull()
  })

  it('keeps a doing or discover action whose text the server left out', () => {
    expect(parseTurnAction({ type: 'doing', goal: 'open inbox' })).toMatchObject({
      type: 'doing',
      text: '',
      goal: 'open inbox',
    })
    expect(parseTurnAction({ type: 'discover', goal: 'billing page' })).toMatchObject({
      type: 'discover',
      text: '',
    })
  })

  it('reads open only with a web address', () => {
    expect(
      parseTurnAction({ type: 'open', text: 'Off we go', url: 'https://github.com/org/repo' }),
    ).toEqual({ type: 'open', text: 'Off we go', url: 'https://github.com/org/repo' })
    expect(parseTurnAction({ type: 'open', url: 'javascript:alert(1)' })).toBeNull()
    expect(parseTurnAction({ type: 'open' })).toBeNull()
  })

  it('reads research even when the question was left out', () => {
    expect(parseTurnAction({ type: 'research', text: 'Peeking', refs: ['#267', '#279'] })).toEqual({
      type: 'research',
      text: 'Peeking',
      goal: '',
      refs: ['#267', '#279'],
    })
  })

  it('rejects malformed input', () => {
    expect(parseTurnAction(null)).toBeNull()
    expect(parseTurnAction('reply')).toBeNull()
    expect(parseTurnAction({ type: 'doing', text: 'missing goal' })).toBeNull()
    expect(parseTurnAction({ type: 'unknown' })).toBeNull()
  })
})
