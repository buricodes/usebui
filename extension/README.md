<div align="center">

<img src=".github/assets/banner.png" alt="Bui — that gets you to result, without breaking your flow" width="100%" />

<br />

<img src="public/logo.png" alt="Bui logo" width="72" />

### Bui

**The AI buddy that lives on the page.**

Ask anything. Get answers. Take action. All in your browser.

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-orange)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![React 19](https://img.shields.io/badge/React-19-149eca)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff)](https://vitejs.dev)

</div>

---

## What is Bui?

Most AI browser assistants make you describe your screen to a chatbot in a sidebar,
then copy the answer back into the page yourself. Bui skips that. It sits in the
corner of any website, reads the actual page — not a screenshot — and when you ask
it something, it **points, scrolls, and highlights right there on the page you're
already looking at.**

Ask "where's the sign out button" or "point to pricing", and watch Bui's own cursor
glide across the page, scroll to the answer if it's off-screen, and pulse a
highlight around it. No new tab, no copy-paste, no breaking your flow.

## What's working right now

- **A floating dock** (mic + wake button) that lives quietly in the corner of every
  page, styled as its own isolated overlay — never touches the host page's CSS.
  A small lock icon lets you unlock and drag it anywhere on the page — the
  cursor switches to grab, and the dock is clamped to the viewport so it can
  reach any corner but never go off-screen. Locked by default.
- **A custom cursor** with its own personality: a tilted, glowing triangle that
  follows your real mouse with a soft spring, fades out when you switch tabs, and
  reappears instantly when you switch back.
- **"Point to X"** — the actual mechanism, not just UI. Type _"where is the login
  button"_, _"I can't find pricing"_, _"show me the dashboard"_, or a dozen other
  natural phrasings, and Bui searches the real DOM, scrolls to the match if it's
  off-screen, glides its cursor there, and pulses a highlight around it.
- **"Scroll to X"** — the same search, minus the cursor theater. Also understands
  "scroll to top/bottom" and landmarks like "scroll to footer". Say "it"/"that"
  instead of naming something again and Bui resolves it to whatever it last found —
  _"point to Submit"_ then just _"scroll to it"_ works.
- **"Click X"** — the first action with a real side effect, so it doesn't fire
  instantly: Bui glides the cursor there, highlights it, waits until the cursor has
  actually arrived, plays a little press animation, and only then clicks for real —
  with a small ripple confirming the moment it lands. Works with "it"/"that" too:
  _"point to Save changes"_ then _"click it"_.
- **"Fill X with Y"** — types into a form field on command (_"fill email with
  test@example.com"_, _"type hello into the search box"_, _"set username to
  jane"_). Finds the field by its label/placeholder rather than visible text
  (form fields don't have any), and sets the value the way real typing would —
  through the native input setter plus a dispatched `input` event — so
  React/Vue/etc.-controlled fields on the host page actually notice the change,
  not just the DOM.
- **"Autofill"** — _"fill all fields with random data"_ or _"autofill this
  form"_ fills every empty field on the page at once, not just one. Skips
  anything already filled in, and picks a plausible value per field — a real
  email shape for an `email` input, a phone-shaped string for `tel`, and for
  generic text fields, a value inferred from the field's own label ("name" →
  a name, "message" → a sentence) rather than the same filler everywhere.
- **Voice input** — press **Option+Space** (Mac) or **Ctrl+Shift+Space**
  (Windows/Linux), or click the mic button, to start listening; press/click
  again to stop (a toggle, not a hold). Speech transcribes live into the same
  input box you'd otherwise type into — stopping submits the final transcript
  exactly like pressing Enter would. Built behind a swappable `SpeechProvider`
  interface ([`src/services/speech`](src/services/speech)) over today's free,
  built-in Web Speech API, so a future paid streaming provider (Whisper,
  Deepgram, ...) is a drop-in replacement, not a rewrite.
  **Requires Google Chrome** — the underlying Web Speech API needs a
  Google-issued key baked into the browser to reach its speech servers, which
  privacy-focused Chromium forks like Brave deliberately don't ship with.
  Everything else in Bui works the same in either browser; only voice needs
  Chrome for now.
- **"Search X"** — _"search for react hooks"_, _"google the weather"_, _"look
  up cat pictures"_ opens a web search in a new tab; a domain-shaped query
  (_"google google.com"_) navigates straight there instead. Resolved from
  chat like every other action — no separate search UI.
- **Marquee selection** — no setup needed: just hold the mouse down and drag
  anywhere on the page to draw a selection box, same as a desktop file
  manager, and everything it touches gets outlined. Visual only for now —
  acting on a selection (highlight all, click all, ...) is the natural next
  step.
- **A persistent chat** — the input stays open across turns, so it's a real
  back-and-forth, not a one-shot dialog. History scrolls with the newest 5 messages
  visible, older ones fading out as new ones arrive.
- **Real language understanding, with a local fallback** — every message first
  goes to Gemini (see [`src/services/GeminiAi`](src/services/GeminiAi)), which
  decides point/scroll/click/fill/autofill/reply from natural phrasing instead
  of exact wording. If no API key is configured, or the call fails or times
  out, Bui falls back to the original local pattern-matcher
  ([`src/services/BuiAi`](src/services/BuiAi)) so the assistant never just goes
  silent.

Point, Scroll, Click, Fill, Autofill, and Search are the browser action engine
so far (highlight-many next) that Gemini orchestrates the same way today's
regex layer did — same `BuiAction` shape either way, so the two are a drop-in
swap for each other.

## Coming next

- Highlight-many — extending the same action engine
- Batch actions on a marquee selection (highlight all / click all / ...)
- Options page and side panel content
- An `offscreen`-document mic capture path, so voice input only needs
  microphone permission once (extension-wide) instead of per-website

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

Once loaded, open any page, click the orange wake button bottom-right, and try:

```
where is login
point to pricing
I can't find the sign out
scroll to footer
scroll to it
click save
point to submit
click it
fill email with test@example.com
type hello into the search box
set username to jane
fill all fields with random data
autofill this form
search for react hooks
google google.com
```

Or skip typing entirely — press **Option+Space** (Mac) / **Ctrl+Shift+Space** (Windows/Linux)
anywhere on the page (or click the mic button), say any of the above out loud, then press/click
again to stop. First use on a given site will prompt for microphone permission (per-site, a
known limitation — see below).

## Stack

- React 19 + TypeScript (strict)
- Vite + `@crxjs/vite-plugin` (MV3 build pipeline, HMR)
- Tailwind CSS v4 + shadcn/ui (configured, no components installed yet)
- Motion (cursor physics, chat animation)
- Lucide React (icons)
- ESLint + Prettier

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
  content/        the on-page overlay: dock, cursor, highlight, chat
  hooks/          shared React hooks (mouse tracking, cursor targeting, ...)
  lib/            framework-agnostic library code (e.g. `cn`, `wait`)
  services/       DOM search + the "what should Bui do" decision layer
    GeminiAi/     real language understanding (resolveWithGemini), tried first
    BuiAi/        local pattern-matching brain (resolveLocalAction), the
                  fallback used when Gemini isn't configured or fails
    resolveBuiAction.ts   entry point: tries GeminiAi, falls back to BuiAi
    speech/       SpeechProvider interface + createSpeechProvider() factory —
                  the swap point for a future Whisper/Deepgram/etc. provider
    tabs/         chrome.tabs message protocol used by the search action (a
                  content script can't call chrome.tabs.create directly)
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

Set `VITE_GEMINI_API_KEY` to a [Gemini API key](https://aistudio.google.com/apikey) to enable
real language understanding. Without it, Bui works exactly as before, just on the local
pattern-matcher — no broken experience either way, and no rebuild needed to add the key later,
just add it to `.env` and rebuild.

**Note:** like any client-side extension calling a model API directly, this key ships inside the
built bundle and can be extracted by anyone who unpacks it. Fine for personal use with a
usage-capped key; a real deployment would route this through a backend proxy instead.
