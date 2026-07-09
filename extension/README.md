# Bui

AI-powered browser assistant — Chrome Extension (Manifest V3), built with React, TypeScript, and Vite.

## Stack

- React 19 + TypeScript (strict)
- Vite + `@crxjs/vite-plugin` (MV3 build pipeline, HMR)
- Tailwind CSS v4 + shadcn/ui (configured, no components installed yet)
- Motion (animation)
- Lucide React (icons)
- ESLint + Prettier

## Getting started

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts Vite in watch mode and writes an unpacked extension to `dist-dev/`.
`pnpm build` writes a standalone production build to `dist/`. The two never overwrite
each other, so you can keep both loaded as separate unpacked extensions if you want.

**Dev mode caveat:** the `dist-dev` build's content script depends on a live connection
to the Vite dev server (`ws://localhost:5173`) for HMR. Browsers block that insecure
`ws://` connection on `https://` pages (mixed content), so `dist-dev` only works on plain
`http://` pages (e.g. `http://localhost:3000`). It will silently do nothing on real sites
like YouTube, Discord, or any HTTPS site. For testing on real websites, always use the
`dist/` production build instead — it has no dev-server dependency and works everywhere
`<all_urls>` matches.

## Load into Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select `dist/` (production) or `dist-dev/` (dev mode with HMR, `http://` pages only)
5. Reload the extension from `chrome://extensions` after each change — `dist-dev` gets
   most UI updates automatically via HMR, but background/manifest changes and any
   `dist/` production rebuild need a manual reload

## Scripts

| Command             | Description                         |
| ------------------- | ----------------------------------- |
| `pnpm dev`          | Start dev build with HMR            |
| `pnpm build`        | Type-check and produce a prod build |
| `pnpm preview`      | Preview the production build        |
| `pnpm lint`         | Run ESLint                          |
| `pnpm format`       | Format with Prettier                |
| `pnpm format:check` | Check formatting without writing    |

## Folder structure

```
src/
  app/            shared app-level composition (providers, routers, etc.)
  assets/         static assets imported by code (images, fonts)
  background/     MV3 background service worker
  components/
    ui/           shadcn/ui primitives (generated via `npx shadcn add <name>`)
    common/       shared, hand-written components
  content/        content script(s) injected into web pages
  hooks/          shared React hooks
  lib/            framework-agnostic library code (e.g. `cn` helper)
  services/       external integrations (APIs, chrome.* wrappers, AI providers)
  stores/         app state (e.g. Zustand stores, to be added later)
  styles/         global CSS, Tailwind entry point
  types/          shared TypeScript types, grouped into one folder per domain
    chat/         e.g. `ChatMessage` (src/types/chat/message.ts, barrelled via index.ts)
  utils/          small pure helper functions
  sidepanel/      side panel entry (HTML + React root)
  options/        options page entry (HTML + React root)
```

Path alias `@` points to `src/` (configured in both `vite.config.ts` and `tsconfig.app.json`).

Shared types live under `src/types/<domain>/`, one folder per domain (e.g. `chat`), each
with an `index.ts` barrel export — don't drop loose `.ts` files directly in `types/`.
Small prop types that only one component uses can stay co-located with that component.

## Adding shadcn/ui components

```bash
npx shadcn@latest add button
```

`components.json` is already configured for the Tailwind v4 / New York setup, so new components land in `src/components/ui`.

## Environment variables

Copy `.env.example` to `.env`. Only variables prefixed with `VITE_` are exposed to client code via `import.meta.env`.
