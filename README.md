<div align="center">

<img src="extension/.github/assets/banner.png" alt="Bui" width="100%" />

### Bui

**Your buddy that lives in your browser.** Talk to it about the page you are on: it answers, points things out
on the page, and sends helpers off to research for you.

[usebui.com](https://usebui.com) · [Chrome Web Store](https://usebui.com)

</div>

## What is in here

| Folder | What it is |
| --- | --- |
| [`extension/`](extension) | The Chrome extension: React, TypeScript, Vite, Manifest V3 |
| [`server/`](server) | The backend: Go, PostgreSQL, the Claude API |

Each folder has its own README with setup steps. The extension's API types are generated from the server's Go
structs (`pnpm gen:api` in `extension/`), which is why both live in one repo.

## Run it locally

1. Start the server: see [`server/README.md`](server/README.md).
2. Build the extension and load it in Chrome: see [`extension/README.md`](extension/README.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: every change goes through a pull
request, and the checks must pass before it is merged.

## Licence

Bui is under the [Functional Source License 1.1 (Apache 2.0 future licence)](LICENSE.md). In short:

- You can read, run, change and share the code for any purpose **except** offering a product or service that
  competes with Bui.
- Two years after each version is released, that version becomes Apache 2.0 open source.

The paid fonts the store version uses are not in this repo. Builds from here fall back to the system font.
