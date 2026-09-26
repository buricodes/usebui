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
glide across the page and scroll to the answer if it's off-screen. No new tab,
no copy-paste, no breaking your flow.

## What's working right now

- **Voice-only input, no chat box** — Bui used to show a floating dock with
  chat history and an input box; removed 2026-08-07 in favor of voice-only
  interaction. There's still no typed chat UI or persistent dock — the
  cursor (below) is the on-page indicator of what Bui's doing while
  listening/thinking. What Bui *shows* (as opposed to how you talk to it) is
  a different story, see the generative UI workspace panel below.
- **A generative UI workspace panel, for showing structured data Bui talks
  about** — separate from the voice conversation itself, backend can tell
  the frontend to hold and reveal a flowing mix of short narration text and
  validated component cards (a metric card, a time-series chart, a checklist,
  a "here's where things are on the page" card, a tip, a prose summary) in a
  floating panel. Built on [Tambo](https://tambo.co)'s direct-render path — a
  registered component list ([`src/ai/tambo/registry.ts`](src/ai/tambo/registry.ts))
  with Zod props schemas, validated before render
  ([`src/ai/tambo/buildComponentContent.ts`](src/ai/tambo/buildComponentContent.ts))
  so a malformed or unrecognized instruction fails loud instead of rendering
  garbage. The panel pre-opens empty ("Getting that ready…") the moment
  backend decides to show something, before the first block even arrives.
  Text blocks are real, independent panel prose (a genuine 3-4 line summary,
  not a copy of what's spoken aloud — decoupled on purpose, since the voice
  reply stays short/conversational while the panel can say more); cards flow
  left-to-right and share a row when their declared width allows (small/
  medium/full, one registry: [`src/ai/tambo/componentMeta.ts`](src/ai/tambo/componentMeta.ts)),
  wrapping to a new row otherwise, with a divider before each new text
  section. Copy and Download (via the existing artifact-document builder)
  are wired for real; Rewrite/Regenerate/Speak are stub icons only so far.
  Ships as [`src/ai/tambo/TamboRevealPanel.tsx`](src/ai/tambo/TamboRevealPanel.tsx),
  driven by `ui.block`/`ui.reveal` SSE events from the same `/api/v1/turn`
  call voice already uses. Dev tools for iterating on this without a live
  backend: `src/reveal-preview` (feeds the real panel hand-picked or
  real-backend-captured block samples — the main regression-check going
  forward) and `src/tambo-poc` (the hold/reveal mechanism in isolation);
  neither ships in the built extension.
- **A custom cursor** with its own personality: a tilted, glowing triangle that
  follows your real mouse with a soft spring, fades out when you switch tabs, and
  reappears instantly when you switch back. Swaps to a different animated glyph
  in the same spot depending on what Bui's doing — a pulsing 4-bar waveform while
  it's listening to you, a spinning gradient loader while it's waiting on a
  response — cross-fading between all three
  ([`src/content/Cursor.tsx`](src/content/Cursor.tsx)). While Bui is drawing on
  the page (see below) it becomes the pen: it shows a wiggling pencil badge and
  traces each stroke as the ink appears.
- **Draws explanations on the page** — ask _"explain this board"_, _"outline the
  Pro plan"_, _"what's the trend here"_ or _"I'm new to this, explain it"_ and
  Bui answers out loud while drawing on the page itself: hand-drawn outlines,
  circles, highlights, underlines, arrows, brackets and handwritten notes in a
  bundled handwriting font (Caveat, OFL), plus lines the screen doesn't show.
  On a chart with readable axes it draws in the chart's own units (a trend line
  computed from the plotted points, an average line, marks on number lines and
  timelines); on anything else it draws relative to what it found (arrows
  between things, a line parallel to one in an image, numbered steps, loops
  around a group, a path around an obstacle); and when a picture would teach
  it better it sketches from scratch in empty space on the page (a right
  triangle, a chart of a table, a simple circuit), built from plain lines,
  shapes, dots and text. The model never gives screen positions: code places
  every stroke, snaps line ends and dots to the real pixels, and keeps strokes
  inside the image or video they belong to. Invented strokes use their own
  accent colour, looser for rougher placements, with distinct colours for
  groups; helper lines draw first and words last. Each mark is drawn the moment
  the sentence that mentions it starts playing and Bui's cursor traces it.
  Pointing marks fade as the explanation moves on; a learning explanation or a
  sketch stays on screen until the page changes (scroll, navigation, the video
  playing), and Escape clears everything. How it works: `/turn` classifies the
  request as `annotate` (also for questions about a video, canvas or large
  image, which the page snapshot now lists), the background worker screenshots
  the tab (a follow-up on an unchanged page reuses it, never while a video
  plays) and streams [`server-bui`](../server-bui)'s `POST /api/v1/annotate`:
  a fast opener speaks at once while Claude Sonnet reads the screenshot and any
  chart frames, then the explanation continues with the marks. Ink colour
  follows the actual pixels under each mark. Annotate turns are remembered in
  the conversation memory, so a follow-up knows what was just explained. Code:
  [`src/annotation`](src/annotation), drawing engine
  [`src/content/Annotator.ts`](src/content/Annotator.ts), capture and streaming
  [`src/background/annotateCapture.ts`](src/background/annotateCapture.ts).
  Needs the `<all_urls>` host permission for tab capture. Known gaps: sketches
  for beginners still lean on symbols more than plain words, and a sketch turn
  takes 12 to 18 seconds.
- **"Point to X"** — the actual mechanism, not just UI. Type _"where is the login
  button"_, _"I can't find pricing"_, _"show me the dashboard"_, or a dozen other
  natural phrasings, and Bui searches the real DOM, scrolls to the match if it's
  off-screen, and glides its cursor there.
- **"Scroll to X"** — the same search, minus the cursor theater. Also understands
  "scroll to top/bottom" and landmarks like "scroll to footer". Say "it"/"that"
  instead of naming something again and Bui resolves it to whatever it last found —
  _"point to Submit"_ then just _"scroll to it"_ works.
- **"Click X"** — the first action with a real side effect, so it doesn't fire
  instantly: Bui glides the cursor there, waits until it has actually arrived,
  plays a little press animation, and only then clicks for real — with a small
  ripple confirming the moment it lands. Works with "it"/"that" too:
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
- **Voice input** — hold **Cmd** then press **Ctrl** to start recording;
  there's no mic button, that's the only way in. Stops itself — Bui watches
  mic volume and cuts the recording after about a second of silence, so
  there's no second key press needed (pressing the combo again while it's
  listening still stops it early, if you want to cut it short). The combo
  lives in one place
  ([`src/hooks/useVoiceShortcut.ts`](src/hooks/useVoiceShortcut.ts)) if you
  want to retune it — it relies on the Meta key, so it's only verified on
  Mac; Windows/Linux (where Meta maps to the OS key, often intercepted
  before it reaches the page) is untested. Records with `MediaRecorder`; the
  moment recording stops, a short chime confirms Bui heard you before any
  network call happens
  ([`src/services/fillerAudio/chime.ts`](src/services/fillerAudio/chime.ts)).
  The raw audio blob then goes to [`server-bui`](../server-bui)'s
  `POST /api/v1/turn` — one streaming (SSE) call that does STT, the model
  call, and per-sentence TTS server-side, emitting events back as each stage
  finishes: the transcript as soon as it's ready, each reply sentence as
  it's composed, and that sentence's audio right behind it. Playback starts
  on the first sentence instead of waiting for the whole reply, and speaks
  sentence-by-sentence back-to-back via a small reorder/playback queue
  ([`src/services/tts/audioQueue.ts`](src/services/tts/audioQueue.ts))
  rather than one long clip. An action (point/click/fill/...) comes back as
  its own event and runs through the same execution pipeline typed input
  uses. Built behind a `VoiceService` abstraction
  ([`src/services/voice`](src/services/voice)): it only hands off the raw
  recording plus mic/state events — it never transcribes or talks to the
  backend itself, that's `useBuiConversation.ts`'s job as the turn's owner
  ([`src/services/turn`](src/services/turn) is the SSE client it drives).
  **One utterance is one turn** — unlike typed input's execution loop, a
  spoken multi-step request ("open the form and fill it") runs one action
  and stops; no auto-continuation yet, see Coming next. Full architecture:
  [`docs/voice-pipeline/turn-pipeline-design.md`](docs/voice-pipeline/turn-pipeline-design.md).
  No longer tied to Chrome specifically — the old Web Speech API dependency
  (Google-key-gated, so Brave and other privacy-focused Chromium forks
  couldn't use it) is gone, replaced by standard `MediaRecorder`/
  `getUserMedia`, though this hasn't been verified on non-Chrome browsers
  yet.
- **Filler audio while Bui's thinking** — the moment you stop talking (or submit
  typed text), a short spoken filler ("Checking...", "Let's see...", ...) plays
  right away, so the real multi-second backend round trip doesn't feel like
  dead air. Clips are grouped into categories
  ([`src/services/fillerAudio`](src/services/fillerAudio)) with room to grow —
  a `middle`/`end` escalation for waits that drag on is sketched but not wired
  up; today it's one play per request. Fully cancellable: if the real reply
  starts speaking, or a new request comes in, whatever filler is still playing
  gets cut off immediately instead of overlapping
  ([`src/hooks/useFillerAudio.ts`](src/hooks/useFillerAudio.ts)). TTS playback
  itself ([`src/hooks/useTtsPlayback.ts`](src/hooks/useTtsPlayback.ts)) got the
  same cancellable treatment, and both share one `AudioContext`
  ([`src/services/tts/playAudio.ts`](src/services/tts/playAudio.ts)),
  unlocked on the first real keypress/submit and re-resumed automatically if
  Chrome suspends it while the tab's backgrounded.
- **"Search X"** — _"search for react hooks"_, _"google the weather"_, _"look
  up cat pictures"_ opens a web search in a new tab; a domain-shaped query
  (_"google google.com"_) navigates straight there instead. Resolved from
  chat like every other action — no separate search UI.
- **Marquee selection** — double-click anywhere on the page to arm it, then drag
  to draw a selection box, same idea as a desktop file manager. The box is
  dashed with a visible gap between dashes while dragging; once you release,
  the finalized selection gets a solid highlight outline. The lookup popup that
  used to appear after a selection (copy content, find the element, search the
  web) has been pulled out for now — the underlying mechanism (drag-select,
  capture the selected text/HTML, copy-to-clipboard) is still there in
  [`useMarqueeSelection`](src/hooks/useMarqueeSelection.ts) and
  [`useClipboardNotice`](src/hooks/useClipboardNotice.ts), just not wired to
  any UI trigger right now.
- **Real language understanding, via a local backend** — every message goes
  to [`server-bui`](../server-bui), a small Go service, which decides
  point/scroll/click/fill/autofill/reply from natural phrasing instead of
  exact wording. Typed input calls `POST /api/v1/complete` with `claude-cli`
  as the provider; voice's `/api/v1/turn` call picks its own model tier
  server-side instead of the frontend choosing one. If the backend is
  unreachable, or the provider fails, Bui replies that it can't reach its
  backend rather than guessing.
- **Real, verified user identity on every backend call** — the background
  service worker syncs a live Clerk session from smartBui-web
  ([`src/background/clerkAuth.ts`](src/background/clerkAuth.ts), via
  [`@clerk/chrome-extension`](https://clerk.com/docs/guides/sessions/sync-host)'s
  Sync Host) and sends it as `Authorization: Bearer <token>` on both
  `/api/v1/complete` and `/api/v1/turn`. `server-bui` verifies the token
  against Clerk's JWKS (`clerk-sdk-go/v2`) and resolves it to a real user row
  rather than trusting anything the extension claims — no more manual test
  header. The Clerk client is warmed at service worker startup rather than on
  the first turn, since it's the one meaningfully-sized dependency in the
  background bundle and cold-initializing it costs real time otherwise.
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
  special cases. Repeat-detection now grades its own confidence too
  ([`src/observation/index.ts`](src/observation/index.ts)) — a modal actually
  opening is treated as strong evidence something happened, but a generic
  page-diff alone is only weak evidence, and a weak "already done" verdict
  gets one more check before Bui says so: is there an unverified status
  marker (`aria-describedby`/`role="status"`/`aria-live`) sitting near the
  target ([`src/verification/readRelatedStatusText.ts`](src/verification/readRelatedStatusText.ts))?
  If so, it's not actually done.
- **A Narrator, separate from the Executor** — the execution loop itself
  ([`src/execution`](src/execution)) no longer produces any user-facing text;
  it only reports what happened (the action, the verification, the events).
  [`src/narration/narrateStep.ts`](src/narration/narrateStep.ts) is the one
  place that turns a step's outcome into words, and decides chat text vs.
  spoken text independently — a plain "clicked it" only shows up in chat,
  while "looks like that's already done" gets said out loud too.
- **Deep Discovery: finding a page anywhere on the site** — ask for a page
  that isn't on screen ("find the Expo Location page", "where are the
  referrals") and Bui explores the site in the background while you keep
  working. `/api/v1/turn` returns a `discover` action; the service worker
  runs a best-first search ([`src/background/discovery`](src/background/discovery))
  where Jev judges each page in one call (`/api/v1/discover/step`: is this
  it, which link leads closer). Static sites are read with a plain fetch;
  logged-in apps are opened in short-lived tabs of an unfocused worker
  window (at most 10 open, each closed as soon as it's read, images and
  fonts blocked). A live panel next to Bui's cursor shows what Jev is
  weighing ([`src/content/DiscoveryPanel.tsx`](src/content/DiscoveryPanel.tsx));
  Bui then says the route out loud and Enter opens the page. Stops on a
  found page, 10 s of Jev thinking time or a 60 s safety limit. Button-only
  apps (React Native web) are not supported yet. Details:
  `docs/discovery/deep-discovery.md`.

Point, Scroll, Click, Fill, Autofill, and Search are the browser action engine
so far (highlight-many next), all resolved through the same `BuiAction` shape
regardless of which provider answered.

## Coming next

- Deep Discovery follow-ups: button and tab navigation for React Native web
  apps (built, parked on branch `feat/deep-discovery-react-native` because
  it made link-based sites much slower), site memory so
  repeat questions skip the search, reusing one loaded tab on heavy apps,
  an eval set, and step-by-step route guidance on the user's own page

- More gen-UI component types — today's registry (metric card, time-series
  chart, checklist, page-target card, tip, prose summary) covers what's been
  needed so far; more will get added as real usage surfaces a shape that
  doesn't fit an existing one
- The `LeftSidebar`'s Agents/saved-docs/skills sections are still hardcoded
  mock data ([`src/components/overlay/mockData.ts`](src/components/overlay/mockData.ts))
  — real data wiring deliberately deferred until there's a concrete
  requirement, not forgotten
- `src/components/overlay/AssistantOverlay.tsx` (plus `MainColumn`/
  `RightSidebar`/`OverlayFooterBar`/`StatusMessage`/`TranscriptMessage`) is
  the original full design-mockup panel, viewable via `src/dev-preview` —
  superseded by `TamboRevealPanel` as what actually ships; still an open
  call whether to keep it around as a design reference or retire it
- Rewrite/Regenerate/Speak on the gen-UI panel's action bar are stub icons
  only, not wired to real behavior yet
- Expanding the action vocabulary — select/dropdown, checkbox/radio, and
  actual form submission are still missing, needed for real-world forms.
  Also a real Observer gap, not just a missing action: clicking a
  listbox/menu/combobox popover open produces zero verification signal today
  (`compareContexts.ts` and `dialogCollector.ts` only track buttons/links/
  inputs/forms/`role="dialog"`, nothing for `role="listbox"`/`role="menu"`
  popovers), so Bui can't tell a dropdown click worked at all — confirmed on
  a real page, not yet fixed
- Selection-aware operations (explain/summarize/rewrite/fix selected text) —
  designed but not built yet, see `docs/context/context-operations-design.md`
- Rich-text/contentEditable field support (many real "description" fields
  aren't plain inputs)
- Highlight-many — extending the same action engine
- Batch actions on a marquee selection (highlight all / click all / ...)
- Options page and side panel content
- An `offscreen`-document mic capture path, so voice input only needs
  microphone permission once (extension-wide) instead of per-website
- Filler-audio escalation — `middle`/`end` clip tiers already exist
  ([`src/services/fillerAudio`](src/services/fillerAudio)) but nothing plays
  them yet for waits that drag on past the first filler
- A way to open the input for typing that doesn't go through the voice
  shortcut — right now opening it and starting to listen are the same action
- Voice multi-step continuation — one utterance is one `/api/v1/turn` call
  today, so a spoken multi-step request runs one action and stops; typed
  input's 8-iteration execution loop doesn't apply to voice yet, even though
  backend's action events already carry a `plan`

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

Once loaded, open any page and hold **Cmd** then press **Ctrl** — this starts listening
immediately, no visible UI involved. Say any of the following out loud and stop talking; Bui
notices the silence and sends it itself. Watch the page's console for debug logs if you want to
see what's happening. First use on a given site will prompt for microphone permission (per-site,
a known limitation — see below).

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

## Stack

- React 19 + TypeScript (strict)
- Vite + `@crxjs/vite-plugin` (MV3 build pipeline, HMR)
- Tailwind CSS v4 + shadcn/ui (configured, no components installed yet)
- [Tambo](https://tambo.co) (`@tambo-ai/react`) + Zod — the gen-UI panel's
  direct-render path and props validation, see `src/ai/tambo/`
- Motion (cursor physics)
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
    discovery/    Deep Discovery's search: index.ts (jobs per tab, fetch or
                  worker-tab mode per site), runDiscovery.ts (best-first
                  frontier, worker pool, stop rules), workerTabs.ts (the
                  worker window, 10-tab limit, resource blocking),
                  fetchPage.ts, requestVerdict.ts (Jev via /discover/step)
  discovery/      page reading for Deep Discovery: extractPage.ts (links with
                  landmark and sidebar path, headings, main text), urls.ts
                  (normalising, blocked paths, URL templates), pageName.ts
  components/
    ui/           shadcn/ui primitives (generated via `npx shadcn add <name>`)
    common/       shared, hand-written components
    overlay/      the gen-UI panel's card components (StatCard, TrendCard,
                  WorkingOnItCard, ShowMeOnPageCard, TipCallout, SummaryCard,
                  LeftSidebar) plus the original full design-mockup tree
                  (AssistantOverlay, MainColumn, RightSidebar,
                  OverlayFooterBar, StatusMessage, TranscriptMessage) that
                  TamboRevealPanel superseded — see "Coming next"
  content/        the on-page overlay: cursor, highlight, marquee selection —
                  no chat/dock UI, voice-only for input, see "Voice-only
                  input" above (App.tsx also mounts the gen-UI reveal panel)
  hooks/          shared React hooks (mouse tracking, cursor targeting, ...)
    useBuiConversation.ts   orchestrates a whole task: submits, resumes a
                  pending task on mount, wires the execution loop's callbacks
  lib/            framework-agnostic library code (e.g. `cn`, `wait`)
  ai/             AI decision layer for typed input — provider interface,
                  ProviderResolver (tries each configured provider in order,
                  falls back to an offline reply if none answer), and
                  parseBuiAction, which validates the JSON that comes back
                  into a typed BuiAction. The system instruction itself is
                  backend-owned (server-bui's internal/prompt package) for
                  both /api/v1/complete and /api/v1/turn now — this layer
                  only sends the raw message/context and parses the result,
                  it doesn't compose or send a prompt. `plan: string[]`
                  (remaining sub-goals) rides alongside the chosen action as
                  advisory context, never overriding what the live page
                  snapshot says to actually do
    providers/    BackendProvider — talks to server-bui's /api/v1/complete
    tambo/        the gen-UI panel's own layer, unrelated to the typed-input
                  AI decision layer above — registry.ts (the six registered
                  components + Zod props schemas), buildComponentContent.ts
                  (the validation gate: unknown component or schema mismatch
                  fails loud instead of rendering), componentMeta.ts (one
                  registry for per-component width/title/copy-download text
                  extraction), WorkspaceFlow.tsx (the layout engine), and
                  TamboRevealPanel.tsx (the actual panel, pre-opens empty
                  before the first block arrives)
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
                  a real reproduced failure justifies a new event type.
                  `Observation.confidence` ('strong'/'weak') separates a
                  specific confirmation from a generic page-diff fallback
  narration/      the Narrator — narrateStep.ts is the only place an
                  ExecutionStep becomes user-facing text, and the only place
                  that decides chat vs. speech; the Executor itself never
                  produces text
  session/        `TaskState` (the in-progress goal: original request, plan,
                  last interaction, iteration count) and its React-state mirror
  services/       DOM search + supporting browser-facing services
    turn/         the /api/v1/turn SSE client — sseStream.ts parses the raw
                  byte stream into typed events, runTurn.ts drives one turn
                  from the background service worker and relays each event
                  to the tab as it arrives; one AbortController per in-flight
                  turn so starting a new recording supersedes (barge-in) the
                  last one
    tts/          text-to-speech. playAudio.ts/speakText is the one-shot
                  path (proxied through server-bui's /api/v1/speech, used by
                  typed input and by narrateStep's spoken narration);
                  audioQueue.ts is the turn-specific sentence-by-sentence
                  playback queue voice uses instead, with its own reorder
                  buffer and stall-then-skip degradation. Both decode/play
                  through the one shared AudioContext (playAudio.ts) and
                  return a cancellable handle rather than a bare promise
    fillerAudio/  short local clips played while a request is in flight,
                  decoded once and cached per clip, cancellable the same
                  way; also owns the short confirmation chime played the
                  instant recording stops, before any network call
    voice/        VoiceService interface + createPushToTalkVoiceService() —
                  records with MediaRecorder and hands the raw blob off via
                  onRecording(); no longer transcribes or talks to the
                  backend itself, that moved to services/turn/ +
                  useBuiConversation.ts
    tabs/         chrome.tabs message protocol used by the search action (a
                  content script can't call chrome.tabs.create directly)
    tasks/        the relay client for saving/loading/clearing TaskState,
                  mirrors how the AI/TTS relays talk to the background script
    discovery/    message protocol and client for starting/cancelling a Deep
                  Discovery search and receiving its live updates
  stores/         app state (e.g. Zustand stores, to be added later)
  styles/         global CSS, Tailwind entry point
  types/          shared TypeScript types, grouped into one folder per domain
    chat/         e.g. `ChatMessage` (src/types/chat/message.ts, barrelled via index.ts)
    browserContext/   the factual page-snapshot shape the Observer produces
  utils/          small pure helper functions
  sidepanel/      side panel entry (HTML + React root)
  options/        options page entry (HTML + React root)
  dev-preview/    standalone Vite entry showing AssistantOverlay full-screen
                  with mock data — no auth, no backend, doesn't ship
  reveal-preview/ standalone Vite entry showing the real TamboRevealPanel fed
                  hand-picked or real-backend-captured block samples —
                  doesn't ship, primary tool for checking a panel/layout
                  change without a live backend
  tambo-poc/      standalone Vite entry proving out the hold/reveal mechanism
                  and raw Tambo rendering in isolation — doesn't ship
```

`test-fixtures/` (sibling to `src/`, not under it) holds dense manual test pages
(a stress-test page with realistic tables/charts-worth-of-data, a clean minimal
one) used to exercise the gen-UI panel against real page content — self-contained
static HTML, open directly via `file://`, not served by Vite or shipped in the build.

The Planner/Executor/Observer/Narrator split referenced in `docs/*.md`'s design discussions maps
onto this structure informally today: `browser/context` + `verification` + `observation` together
are the Observer, `execution/*` is the Executor, `narration/*` is the Narrator, and there's no
separate Planner module yet — the plan is still produced by the same call that picks the action
(`ai/actionSchema.ts`'s `plan` field).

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

Set `VITE_CLERK_PUBLISHABLE_KEY` (from Clerk's API keys page) and
`VITE_CLERK_SYNC_HOST` (smartBui-web's origin, `http://localhost:3000` in
development) to enable real auth. Both are read at build time too —
`manifest.config.ts` decodes the Clerk Frontend API domain straight out of
the publishable key and adds both domains to `host_permissions`, so a stale
value there means the extension can't reach Clerk at all, not just a runtime
config issue. Without a valid session, backend calls simply go out
unauthenticated and `server-bui` rejects them.

Secrets (AI provider keys, ElevenLabs, `CLERK_SECRET_KEY`) live in
`server-bui`'s own environment, never in this extension's `.env` — nothing
secret should ever ship inside the built extension bundle. The publishable
key is the exception; it's meant to be public.
