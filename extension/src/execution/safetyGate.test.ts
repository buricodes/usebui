import { beforeEach, describe, expect, it } from 'vitest'

import { allowedFinalVerbs, checkAction, confirmFinalAction, keepsAsDraft } from './safetyGate'

function mount(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.querySelector<HTMLElement>('[data-target]')!
}

const click = { type: 'click', target: '#1' } as const
const fill = { type: 'fill', target: '#1', value: 'x' } as const

describe('checkAction', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('lets anything through when there is no element', () => {
    expect(checkAction(click, null)).toEqual({ kind: 'free' })
  })

  it('blocks payment buttons', () => {
    const element = mount('<button data-target>Place order</button>')
    expect(checkAction(click, element)).toMatchObject({ kind: 'blocked', reason: 'payment' })
  })

  it('blocks account buttons', () => {
    const element = mount('<button data-target>Delete my account</button>')
    expect(checkAction(click, element)).toMatchObject({ kind: 'blocked', reason: 'account' })
  })

  it('blocks filling a password, card or one time code field', () => {
    for (const html of [
      '<input data-target type="password">',
      '<input data-target autocomplete="cc-number">',
      '<input data-target autocomplete="one-time-code">',
      '<label for="c">Card number</label><input data-target id="c">',
    ]) {
      expect(checkAction(fill, mount(html))).toMatchObject({
        kind: 'blocked',
        reason: 'secret-field',
      })
    }
  })

  it('lets an ordinary field be filled', () => {
    const element = mount('<label for="n">Full name</label><input data-target id="n">')
    expect(checkAction(fill, element)).toEqual({ kind: 'free' })
  })

  it('marks send, delete and save buttons as final steps', () => {
    expect(checkAction(click, mount('<button data-target>Send</button>'))).toMatchObject({
      kind: 'final',
      verb: 'send',
    })
    expect(checkAction(click, mount('<button data-target>Remove</button>'))).toMatchObject({
      kind: 'final',
      verb: 'delete',
    })
    expect(checkAction(click, mount('<button data-target>Save changes</button>'))).toMatchObject({
      kind: 'final',
      verb: 'save',
    })
  })

  it('treats a reply button as final only when something has been typed', () => {
    const empty = mount(
      '<form><textarea></textarea><button data-target type="button">Reply</button></form>',
    )
    expect(checkAction(click, empty)).toEqual({ kind: 'free' })
    const filled = mount(
      '<form><textarea>Thanks!</textarea><button data-target type="button">Reply</button></form>',
    )
    expect(checkAction(click, filled)).toMatchObject({ kind: 'final', verb: 'send' })
  })

  it('judges Enter by what it would press', () => {
    const enter = { type: 'press', target: '#1', key: 'Enter' } as const
    const search = mount(
      '<form><input data-target name="q"><button type="submit">Search</button></form>',
    )
    expect(checkAction(enter, search)).toEqual({ kind: 'free' })
    const send = mount('<form><input data-target><button type="submit">Send</button></form>')
    expect(checkAction(enter, send)).toMatchObject({ kind: 'final', verb: 'send' })
    const pay = mount('<button data-target>Place order</button>')
    expect(checkAction(enter, pay)).toMatchObject({ kind: 'blocked', reason: 'payment' })
    const chat = mount('<div data-target contenteditable="true">hi</div>')
    expect(checkAction(enter, chat)).toMatchObject({ kind: 'final', verb: 'send' })
    const lone = mount('<input data-target>')
    expect(checkAction(enter, lone)).toEqual({ kind: 'free' })
    const signup = mount('<form><input data-target><button type="submit">Join</button></form>')
    expect(checkAction(enter, signup)).toMatchObject({ kind: 'final', verb: 'save' })
    const searchButton = mount(
      '<form role="search"><input><button data-target type="submit">Search</button></form>',
    )
    expect(checkAction(enter, searchButton)).toEqual({ kind: 'free' })
    expect(checkAction(click, searchButton)).toEqual({ kind: 'free' })
    const address = mount(
      '<form><input placeholder="Search address"><input name="email"><button data-target type="submit">Sign up</button></form>',
    )
    expect(checkAction(click, address)).toMatchObject({ kind: 'final', verb: 'save' })
  })

  it('lets other keys through', () => {
    const element = mount('<button data-target>Send</button>')
    expect(checkAction({ type: 'press', target: '#1', key: 'Escape' }, element)).toEqual({
      kind: 'free',
    })
  })

  it('lets an ordinary button through when it only sits inside a form', () => {
    const element = mount(
      '<form><input name="qty"><button data-target>Price history</button></form>',
    )
    expect(checkAction(click, element)).toEqual({ kind: 'free' })
    const addToBasket = mount(
      '<form><input data-target type="submit" value="Add to basket"></form>',
    )
    expect(checkAction(click, addToBasket)).toMatchObject({ kind: 'final' })
  })

  it('treats a form submit button as a final save', () => {
    const element = mount('<form><button data-target type="submit">Continue</button></form>')
    expect(checkAction(click, element)).toMatchObject({ kind: 'final', verb: 'save' })
  })

  it('never stops on ticking a checkbox or option', () => {
    const element = mount('<div data-target role="checkbox">Delete after reading</div>')
    expect(checkAction(click, element)).toEqual({ kind: 'free' })
  })

  it('lets a button through when it only opens the form', () => {
    for (const html of [
      '<button data-target aria-haspopup="dialog">Send feedback</button>',
      '<button data-target aria-expanded="false">Schedule</button>',
    ]) {
      expect(checkAction(click, mount(html))).toEqual({ kind: 'free' })
    }
    const invite = mount('<input placeholder="Search"><button data-target>Invite user</button>')
    expect(checkAction(click, invite, 'dialog_opens')).toEqual({ kind: 'free' })
    expect(checkAction(click, invite)).toMatchObject({ kind: 'final', verb: 'invite' })
  })

  it('still stops on an opener once something has been typed, or on delete', () => {
    for (const html of [
      '<input value="hi there"><button data-target>Send</button>',
      '<textarea>hi there</textarea><button data-target>Publish</button>',
      '<button data-target aria-haspopup="dialog">Delete project</button>',
      '<div role="dialog"><button data-target>Invite</button></div>',
    ]) {
      expect(checkAction(click, mount(html), 'dialog_opens')).toMatchObject({ kind: 'final' })
    }
  })

  it('lets a long label through unless it submits a form', () => {
    const long = 'Read the full delivery report for last week and the month before'
    expect(checkAction(click, mount(`<a data-target href="#">${long}</a>`))).toEqual({
      kind: 'free',
    })
  })
})

describe('confirmFinalAction', () => {
  it('keeps the final step when the user asked for the outcome', () => {
    expect(confirmFinalAction('send', 'reply to Sam and send it')).toBe('send')
  })

  it('drops the final step when the user only asked for a draft', () => {
    expect(confirmFinalAction('send', 'draft a reply to Sam')).toBeUndefined()
  })

  it('keeps it when a draft request still names the outcome', () => {
    expect(confirmFinalAction('send', 'draft a reply and send it')).toBe('send')
  })

  it('keeps it when there are no user words to check', () => {
    expect(confirmFinalAction('save', undefined)).toBe('save')
  })
})

describe('keepsAsDraft', () => {
  it('hears a request to stop before the final button', () => {
    for (const words of [
      'try drafting that invite, just keep it draft',
      "fill it in but don't send it",
      "set the role to owner, I'll save it myself",
    ]) {
      expect(keepsAsDraft(words)).toBe(true)
    }
  })

  it('does not hear it in a plain request', () => {
    expect(keepsAsDraft('invite Sam as an owner')).toBe(false)
    expect(keepsAsDraft(undefined)).toBe(false)
  })
})

describe('allowedFinalVerbs', () => {
  it('allows every final action the user named in their own words', () => {
    const allowed = allowedFinalVerbs('save', 'just delete the old ones and create Pro and Plus')
    expect([...allowed].sort()).toEqual(['delete', 'save'])
  })

  it('never allows an action the user said not to do, or anything beyond a draft', () => {
    expect([...allowedFinalVerbs(undefined, "fill it in but don't send it")]).toEqual([])
    expect([...allowedFinalVerbs('save', 'do not delete anything, just create Pro')]).toEqual([
      'save',
    ])
  })

  it('takes no permission from words alone when the request granted none', () => {
    const complaint =
      'why did you ask me to confirm whether you want to delete it, I asked you to move it'
    expect([...allowedFinalVerbs(undefined, complaint)]).toEqual([])
  })
})
