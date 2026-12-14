<div align="center">

<img src="extension/public/icons/icon-128.png" alt="Bui" width="96" />

# Bui

**Your buddy in the browser.**

Hold two keys and ask out loud about the page you're on. Bui answers out loud,<br />
draws on the page to show you where to click, and can do the clicking while you watch.

[![GitHub stars](https://img.shields.io/github/stars/buricodes/usebui?style=flat-square&logo=github)](https://github.com/buricodes/usebui/stargazers)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/ionophdmchlhdbemejfbfpmdhioihbkj?style=flat-square&logo=googlechrome&logoColor=white&label=chrome%20web%20store)](https://chromewebstore.google.com/detail/bui/ionophdmchlhdbemejfbfpmdhioihbkj)
[![Licence: FSL-1.1-ALv2](https://img.shields.io/badge/licence-FSL--1.1--ALv2-f26b3a?style=flat-square)](LICENSE.md)

<a href="https://chromewebstore.google.com/detail/bui/ionophdmchlhdbemejfbfpmdhioihbkj"><img alt="Add to Chrome" src="https://img.shields.io/badge/Add%20to%20Chrome-f26b3a?style=for-the-badge&logo=googlechrome&logoColor=white" height="40"></a> <a href="https://usebui.com/#watch"><img alt="Watch the launch film" src="https://img.shields.io/badge/Watch%20the%20film-111111?style=for-the-badge&logo=youtube&logoColor=white" height="40"></a> <a href="https://x.com/intent/follow?screen_name=buricodes"><img alt="Follow on X" src="https://img.shields.io/badge/Follow%20on%20X-000000?style=for-the-badge&logo=x&logoColor=white" height="40"></a>

<br />

<a href="https://usebui.com/#watch"><img src=".github/readme/hero.jpg" alt="A browser toolbar with the Bui icon next to the address bar, typed in: usebui.com. Below it: Your buddy in the browser." width="900" /></a>

<sub>Works in Chrome, Brave, Arc and Edge on Mac and Windows. Free to start.</sub>

</div>

## What Bui does

It's 11 PM, the report is due at nine, and you're forty tabs deep in an app you've never used. Bui is the
friend who sits next to you and looks at the same screen.

- **Ask out loud.** Hold ⌘ + Control (Windows key + Control on Windows), say what you need, let go. Bui
  already sees the page, so there is nothing to copy, paste or screenshot.
- **It shows you, on the real page.** Circles, arrows and numbered steps drawn right where you need to click.
- **It does the fiddly steps while you watch.** Anything final, like paying, sending or deleting, is left for
  you to press. Press Esc and it stops at once.
- **It writes for you.** Click into an email, a message or a form, say it messy, and Bui writes it properly
  into the box.
- **Helpers research in the background.** Send one off with a question and keep working; it comes back with a
  report, pictures and sources.

## See it

### Shown where to click, in apps you've never used

<img src=".github/readme/where-to-click.gif" alt="Bui in the Rive editor: asked how to make the car move, it draws numbered notes and an arrow from the animation panel to the state machine." width="800" />

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/one-answer.jpg" alt="Forty tabs of headphone reviews become one answer card comparing four noise cancelling headphones." />
      <br /><b>Forty tabs become one clear answer.</b> Ask a question that spans pages; Bui reads them and
      answers once.
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/helpers.jpg" alt="A helper's research map: the question How are 3D sites like this made? linked to the pages it read." />
      <br /><b>Helpers go down the rabbit hole for you.</b> They search, read and come back with a report while
      you carry on.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/writes.jpg" alt="A quarterly report written and sent at 11:48 PM." />
      <br /><b>Done before midnight.</b> Bui writes what you say into the box; you read it and press send.
    </td>
    <td width="50%" valign="top">
      <a href="https://usebui.com/#watch"><img src=".github/readme/hero.jpg" alt="The end card of the Bui launch film." /></a>
      <br /><b>Watch the 56 second launch film</b> on <a href="https://usebui.com/#watch">usebui.com</a>.
    </td>
  </tr>
</table>

## Get started

1. Add Bui from the [Chrome Web Store](https://chromewebstore.google.com/detail/bui/ionophdmchlhdbemejfbfpmdhioihbkj)
   (Chrome, Brave, Arc or Edge, version 116 or newer).
2. Create a free account at [usebui.com](https://usebui.com).
3. On any page, hold ⌘ + Control and ask.

## Privacy

Bui only looks at a page when you ask it something; it doesn't watch in the background or read your other tabs.
It only records while you hold the talk keys, and it never reads passwords, card numbers or one time codes. The
full policy is at [usebui.com/privacy](https://usebui.com/privacy), and the code that does all of this is right
here.

## What is in this repo

| Folder | What it is |
| --- | --- |
| [`extension/`](extension) | The Chrome extension: React, TypeScript, Vite, Manifest V3 |
| [`server/`](server) | The backend: Go, PostgreSQL, the Claude API |

Each folder has its own README with setup steps. The extension's API types are generated from the server's Go
structs (`pnpm gen:api` in `extension/`), which is why both live in one repo.

### Run it locally

1. Start the server: see [`server/README.md`](server/README.md).
2. Build the extension and load it in Chrome: see [`extension/README.md`](extension/README.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: every change goes through a pull
request, and the checks must pass before it is merged. Found a security problem? Report it privately from the
[Security tab](https://github.com/buricodes/usebui/security), not in an issue.

## Licence

Bui is under the [Functional Source License 1.1 (Apache 2.0 future licence)](LICENSE.md). In short:

- You can read, run, change and share the code for any purpose **except** offering a product or service that
  competes with Bui.
- Two years after each version is released, that version becomes Apache 2.0 open source.

The paid fonts the store version uses are not in this repo. Builds from here fall back to the system font.

## Thanks

Thanks to everyone who stars, tries, breaks and fixes Bui.

<a href="https://github.com/buricodes/usebui/graphs/contributors">
  <img alt="People who have contributed to Bui" src="https://contrib.rocks/image?repo=buricodes/usebui" />
</a>

<a href="https://www.star-history.com/#buricodes/usebui&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=buricodes/usebui&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=buricodes/usebui&type=Date" />
    <img alt="Bui GitHub star history" src="https://api.star-history.com/svg?repos=buricodes/usebui&type=Date" />
  </picture>
</a>
