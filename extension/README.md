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
- **Real language understanding, via a local backend** — every message goes to
  [`server-bui`](../server-bui), a small Go service, which routes it to a
  configured AI provider (`claude-cli` today, `ollama` as a fallback) and
  decides point/scroll/click/fill/autofill/reply from natural phrasing instead
  of exact wording. If the backend is unreachable, or every provider fails,
  Bui replies that it can't reach its backend rather than guessing.
- **Multi-step tasks that survive navigation** — a request that takes several
  actions (open a form, fill it, submit) is tracked as a `TaskState`
  ([`src/session/taskState.ts`](src/session/taskState.ts)), persisted per-tab
  in `chrome.storage.session` so it survives a full page reload or Bui's own
  "search" opening a new tab, and auto-resumes on the new page with no
  retyping. Capped at 8 actions per task, with built-in repeat detection so a
  stuck task says so instead of looping forever.
- **A real Observer, not just booleans** — after every action, Bui compares
  the page before and after
  ([`src/verification`](src/verification), mechanical diffing only) and turns
  that into specific, named events
  ([`src/observation/events.ts`](src/observation/events.ts): a dialog opened,
  a field's value was confirmed, a target wasn't found at all) fed back into
  the next decision — instead of a generic "something changed," Bui gets told
  _what_ changed. The page snapshot itself
  ([`src/browser/context`](src/browser/context)) stays a purely factual
  description of the DOM; it never decides what a fact means, that's the
  Observer's job, kept deliberately separate so it doesn't turn into a pile of
  special cases.

Point, Scroll, Click, Fill, Autofill, and Search are the browser action engine
so far (highlight-many next), all resolved through the same `BuiAction` shape
regardless of which provider answered.

## Coming next

- Expanding the action vocabulary — select/dropdown, checkbox/radio, and
  actual form submission are still missing, needed for real-world forms
- Rich-text/contentEditable field support (many real "description" fields
  aren't plain inputs)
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
  background/     MV3 background service worker — AI/TTS relay, taskStore.ts
                  (chrome.storage.session-backed task persistence, keyed per tab)
  components/
    ui/           shadcn/ui primitives (generated via `npx shadcn add <name>`)
    common/       shared, hand-written components
  content/        the on-page overlay: dock, cursor, highlight, chat
  hooks/          shared React hooks (mouse tracking, cursor targeting, ...)
    useBuiConversation.ts   orchestrates a whole task: submits, resumes a
                  pending task on mount, wires the execution loop's callbacks
  lib/            framework-agnostic library code (e.g. `cn`, `wait`)
  ai/             AI decision layer — provider interface, ProviderResolver
                  (tries each configured provider in order, falls back to an
                  offline reply if none answer), and the action/correction
                  prompt schemas. `plan: string[]` (remaining sub-goals) rides
                  alongside the chosen action as advisory context, never
                  overriding what the live page snapshot says to actually do
    providers/    BackendProvider — talks to server-bui's /api/v1/complete
  browser/
    context/      the Observer's factual layer — collectors gather raw DOM
                  facts only (buttons, links, inputs, headings, the active
                  dialog if one is open), never interpret them; formatForPrompt.ts
                  is the one place that decides what to foreground for the AI
    actions/      DOM search/matching (elementFinder.ts) and the actual
                  point/scroll/click/fill/autofill handlers (useElementActions.ts)
  execution/      the Executor — executeStep.ts runs one action, executionLoop.ts
                  is the plan → act → observe → replan loop itself (capped at
                  8 iterations per task, stops on a repeat, an error, or a reply)
  verification/   mechanical before/after page-snapshot diffing only (booleans:
                  did the URL change, did a dialog change, ...), no interpretation
  observation/    the Observer's semantic layer — turns the mechanical diff into
                  named `ObservationEvent`s (a dialog opened/closed, a field's
                  value was confirmed, a target wasn't found), added only when
                  a real reproduced failure justifies a new event type
  session/        `TaskState` (the in-progress goal: original request, plan,
                  last interaction, iteration count) and its React-state mirror
  services/       DOM search + supporting browser-facing services
    tts/          text-to-speech, proxied through server-bui's /api/v1/speech
    speech/       SpeechProvider interface + createSpeechProvider() factory —
                  the swap point for a future Whisper/Deepgram/etc. provider
    tabs/         chrome.tabs message protocol used by the search action (a
                  content script can't call chrome.tabs.create directly)
    tasks/        the relay client for saving/loading/clearing TaskState,
                  mirrors how the AI/TTS relays talk to the background script
  stores/         app state (e.g. Zustand stores, to be added later)
  styles/         global CSS, Tailwind entry point
  types/          shared TypeScript types, grouped into one folder per domain
    chat/         e.g. `ChatMessage` (src/types/chat/message.ts, barrelled via index.ts)
    browserContext/   the factual page-snapshot shape the Observer produces
  utils/          small pure helper functions
  sidepanel/      side panel entry (HTML + React root)
  options/        options page entry (HTML + React root)
```

The Planner/Executor/Observer split referenced in `docs/*.md`'s design discussions maps onto this
structure informally today: `browser/context` + `verification` + `observation` together are the
Observer, `execution/*` is the Executor, and there's no separate Planner module yet — the plan is
still produced by the same call that picks the action (`ai/actionSchema.ts`'s `plan` field).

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

Set `VITE_BUI_BACKEND_URL` to where [`server-bui`](../server-bui) is running
(`http://localhost:8787` in development) to enable real language understanding
and speech. Without it, or if the backend is unreachable, Bui still runs but
just replies that it can't reach its backend instead of resolving an action.

Secrets (AI provider keys, ElevenLabs) live in `server-bui`'s own environment,
never in this extension's `.env` — nothing secret should ever ship inside the
built extension bundle.
