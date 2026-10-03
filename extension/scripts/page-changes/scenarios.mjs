const settle = () => new Promise((resolve) => setTimeout(resolve, 900))

export const scenarios = [
  {
    name: 'dialog, select, typing, tooltip, toast',
    fixture: 'settings.html',
    async steps(page) {
      await page.click('#choose-plan')
      await settle(page)
      await page.select('#month', 'March')
      await settle(page)
      await page.type('#note', 'Paid by', { delay: 60 })
      await settle(page)
      await page.type('#note', ' card', { delay: 60 })
      await settle(page)
      await page.evaluate(() => window.flashTooltip())
      await settle(page)
      await page.click('#close')
      await settle(page)
      await page.click('#save')
      await settle(page)
    },
    expect: {
      inOrder: [
        /opened: dialog "Billing"/,
        /Pro plan, £12 a month/,
        /changed: combobox "Month".*"February" to "March"/,
        /changed: text "Invoice note" value now "Paid by card"/,
        /closed: dialog "Billing"/,
        /Settings saved/,
      ],
      absent: [/30 days/, /value now "Paid by"$/m],
    },
  },
  {
    name: 'custom dropdown list',
    fixture: 'settings.html',
    async steps(page) {
      await page.click('#sort')
      await settle(page)
      await page.click('[role="option"]:nth-child(2)')
      await settle(page)
    },
    expect: {
      inOrder: [
        /opened: (listbox|group) "Sort order"/,
        /option "Oldest"[\s\S]*option "Newest"[\s\S]*option "Most viewed"/,
        /changed: button "Sort by: Oldest" now shows "Sort by: Newest"/,
        /closed: (listbox|group) "Sort order"/,
      ],
      absent: [],
    },
  },
  {
    name: 'modal that hides the rest of the page',
    fixture: 'settings.html',
    async steps(page) {
      await page.click('#delete')
      await settle(page)
      await page.click('#cancel')
      await settle(page)
    },
    expect: {
      inOrder: [
        /opened: dialog "Are you absolutely sure\?"/,
        /This cannot be undone/,
        /closed: dialog/,
      ],
      absent: [/Danger zone/, /Choose plan/],
    },
  },
  {
    name: 'address change inside the page',
    fixture: 'settings.html',
    async steps(page) {
      await page.click('#choose-plan')
      await settle(page)
      await page.click('#close')
      await settle(page)
      await page.click('#switch-library')
      await settle(page)
    },
    expect: {
      inOrder: [/opened: dialog "Billing"/, /closed: dialog "Billing"/],
      absent: [/disappeared/, /Settings built with React Aria/],
    },
  },
  {
    name: 'journey across an address change',
    fixture: 'settings.html',
    journey: true,
    async steps(page) {
      await page.click('#choose-plan')
      await settle(page)
      await page.click('#close')
      await settle(page)
      await page.click('#switch-library')
      await settle(page)
      await page.click('a[href="#a"]')
      await settle(page)
    },
    expect: {
      inOrder: [
        /page 1 from 0\.0 s: "Account settings"/,
        /opened: dialog "Billing"/,
        /closed: dialog "Billing"/,
        /current page changes:/,
      ],
      absent: [/page 2/, /disappeared/],
    },
  },
  {
    name: 'text that changes in place',
    fixture: 'settings.html',
    async steps(page) {
      await page.evaluate(() => {
        document.querySelector('main > p').firstChild.data = 'You have 4 unread invoices.'
      })
      await settle(page)
    },
    expect: {
      inOrder: [/4 unread invoices/],
      absent: [],
    },
  },
  {
    name: 'journey with a page passed through quickly',
    fixture: 'settings.html',
    journey: true,
    async steps(page) {
      await page.click('#choose-plan')
      await settle(page)
      await page.click('#close')
      await settle(page)
      await page.click('#switch-library')
      await new Promise((resolve) => setTimeout(resolve, 600))
      await page.click('#switch-base')
      await settle(page)
    },
    expect: {
      inOrder: [
        /page 1 from 0\.0 s: "Account settings"/,
        /opened: dialog "Billing"/,
        /page 2 from [0-9.]+ s: "React Aria settings" .*passed through/,
        /current page changes:/,
      ],
      absent: [/page 3/, /Settings built with React Aria/],
    },
  },
  {
    name: 'journey sends a repeated menu once',
    fixture: 'settings.html',
    journey: true,
    async steps(page) {
      await page.click('#choose-plan')
      await settle(page)
      await page.click('#close')
      await settle(page)
      await page.click('#switch-library')
      await settle(page)
    },
    expect: {
      inOrder: [
        /page 1 from 0\.0 s: "Account settings"/,
        /same group "Main menu" as on the current page/,
        /opened: dialog "Billing"/,
      ],
      absent: [/link "Medication"/],
    },
  },
  {
    name: 'page that finishes loading after arrival',
    fixture: 'settings.html',
    journey: true,
    async steps(page) {
      await page.click('#switch-library')
      await new Promise((resolve) => setTimeout(resolve, 3000))
    },
    expect: {
      inOrder: [/current page changes:/],
      absent: [/Recent invoices/, /Invoice 1001/],
    },
  },
  {
    name: 'a tab that is open but not in use records nothing',
    fixture: 'settings.html',
    journey: true,
    unfocused: true,
    async steps(page) {
      await page.evaluate(() => document.getElementById('choose-plan').click())
      await settle(page)
    },
    expect: {
      inOrder: [/^current page changes:\n$/],
      absent: [/page 1/, /Billing/],
    },
  },
]
