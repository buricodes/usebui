<div align="center">

<img src=".github/assets/banner.png" alt="Bui — that gets you to result, without breaking your flow" width="100%" />

<br />

<img src="public/logo.png" alt="Bui logo" width="72" />

### Bui

**Bui is your buddy that lives in your browser.**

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
  listening/thinking. What Bui _shows_ (as opposed to how you talk to it) is
  a different story, see the generative UI workspace panel below.
- **A generative UI workspace panel, for showing structured data Bui talks
  about** — separate from the voice conversation itself, backend can tell
  the frontend to hold and reveal a flowing mix of short narration text and
  validated component cards (a metric card, a time-series chart, a checklist,
  a "here's where things are on the page" card, a tip, a prose summary) in a
  floating panel. Built on [Tambo](https://tambo.co)'s direct-render path — a
  registered component list ([`src/workspace/registry.ts`](src/workspace/registry.ts))
  with Zod props schemas, validated before render
  ([`src/workspace/buildComponentContent.ts`](src/workspace/buildComponentContent.ts))
  so a malformed or unrecognized instruction fails loud instead of rendering
  garbage. The panel pre-opens empty ("Getting that ready…") the moment
  backend decides to show something, before the first block even arrives.
  Text blocks are real, independent panel prose (a genuine 3-4 line summary,
  not a copy of what's spoken aloud — decoupled on purpose, since the voice
  reply stays short/conversational while the panel can say more); cards flow
  left-to-right and share a row when their declared width allows (small/
  medium/full, one registry: [`src/workspace/componentMeta.ts`](src/workspace/componentMeta.ts)),
  wrapping to a new row otherwise, with a divider before each new text
  section. Copy and Download (via the existing artifact-document builder)
  are wired for real; Rewrite/Regenerate/Speak are stub icons only so far.
  Ships as [`src/workspace/WorkspacePanel.tsx`](src/workspace/WorkspacePanel.tsx),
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
  ([`src/cursor/Cursor.tsx`](src/cursor/Cursor.tsx)). While Bui is drawing on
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
  [`src/annotation/Annotator.ts`](src/annotation/Annotator.ts), capture and streaming
  [`src/background/annotateCapture.ts`](src/background/annotateCapture.ts).
  Needs the `<all_urls>` host permission for tab capture. Known gaps: sketches
  for beginners still lean on symbols more than plain words, and a sketch turn
  takes 12 to 18 seconds.
- **Doing tasks on the page, step by step** ("create a daily log for the first
  of September with the category Health", "mark the first two unread emails as
  read", "draft a reply saying thanks"). `/api/v1/turn` hands a `doing` request
  over with a resolved goal and any exact text the user gave (`values`); from
  then on Jev picks every step through `/api/v1/decide`: the action (click,
  fill, point, scroll, search, done) and the element. The loop
  ([`src/execution/jevContinuationLoop.ts`](src/execution/jevContinuationLoop.ts))
  acts, waits for the page to settle, diffs the page before and after, and
  tells Jev exactly what changed next time. Text for a field comes from the
  turn's `values` when one clearly matches the field, otherwise from
  `/api/v1/field-value`. A safety gate
  ([`src/execution/safetyGate.ts`](src/execution/safetyGate.ts)) never pays,
  never changes account settings, never types into password or card fields,
  and asks before any final step (send, save, delete, post) the user did not
  ask for; drafting is never permission to send. Clicks use a real pointer
  and mouse sequence, glide the cursor by distance (about 0.3 to 0.5 s for a
  click on screen) and scroll only when needed. Every ending is spoken and
  remembered for the next turn. A task survives a page load for 20 s
  (checkpoint and resume), gets stuck recovery (wait, scroll, then a
  screenshot fallback through `/api/v1/locate`, at most twice), and can be
  rescued by Deep Discovery. Plan and history:
  [`docs/execution/prd-action-loop.md`](docs/execution/prd-action-loop.md),
  [`docs/execution/progress.md`](docs/execution/progress.md); where it stands
  and how to test it: [`docs/execution/jev-doing-status.md`](docs/execution/jev-doing-status.md).
- **The page map Jev reads** ([`src/browser/context/domTree.ts`](src/browser/context/domTree.ts)):
  every button, link, field, checkbox, radio, switch, option, menu item, tab
  and row with a stable `#ref`, the controls sites style as clickable
  (pointer cursor) or name only by a tooltip, each field's current value
  (never secret fields), checked, pressed, expanded and disabled state, and
  the visible text in place so label and value pairs read together. Elements
  hidden behind an open form or popup are left out, and at most 250
  choices are sent. Change detection
  ([`src/browser/context/diffContext.ts`](src/browser/context/diffContext.ts))
  and quick tripwires ([`src/execution/outcome/tripwires.ts`](src/execution/outcome/tripwires.ts))
  describe each step's effect; changes made while the user is speaking reach
  `/turn` too.
- **Open the panel**: tap **Space** twice quickly anywhere outside a text field, a button or a video player
  (or press **Alt+Shift+B**). The page scrolls back to where it was, and nothing happens while media is
  playing ([`src/hooks/shortcuts/useSpaceKey.ts`](src/hooks/shortcuts/useSpaceKey.ts)).
- **Jev live panel** (development builds only): hold **Space** anywhere (not in a text field) and a panel
  by the cursor shows the running task: Jev's current step with its top
  choices, the scores, what changed, earlier steps and the spoken ending
  ([`src/content/panels/JevPanel.tsx`](src/content/panels/JevPanel.tsx)). Every
  task is also written to a trace file on the server
  (`server-bui/logs/jev-traces/latest.log`).
- **Page map dev tools** (development builds only): press **Ctrl+Shift** to
  draw the page map over any page, with a box and label per element (red
  unnamed, dashed grey not sent, light blue dotted page text). The panel's
  **Audit** button marks clickable things missing from the map in orange and
  elements behind something in pink with five scores; **Save page** captures
  the page (after a 3 s countdown, for hover states) to
  `~/Downloads/bui-corpus/<name>/`, and `pnpm page-audit` reruns the map and
  audit headless on every saved page against its `expect.json` list
  ([`src/devtools`](src/devtools), [`scripts/page-audit`](scripts/page-audit)).
- **Voice input**: hold **Cmd** then press **Ctrl** to start recording;
  there's no mic button, that's the only way in. The combo lives in
  [`src/hooks/shortcuts/useVoiceShortcut.ts`](src/hooks/shortcuts/useVoiceShortcut.ts)
  and relies on the Meta key, so it's only verified on Mac. Recording happens
  in a hidden offscreen extension page
  ([`src/offscreen`](src/offscreen), [`src/background/handlers/mic.ts`](src/background/handlers/mic.ts)),
  not inside the website, so it works on sites that block the microphone
  (`Permissions-Policy: microphone=()`, for example tambo.co and rive.app) and
  keeps going when you change page, site or tab; the combo stops it from any
  page. The mic permission is granted once for Bui, on the options page, which
  opens by itself the first time (choose "Allow while visiting the site").
  Silence stops it after 1.7 s of quiet and 3 s without clicks, keys, typing
  or scrolling; the limit is 120 s. Bui's voice and chimes play from the same
  offscreen page, so a site cannot mute them
  ([`src/services/speech/clipPlayer.ts`](src/services/speech/clipPlayer.ts)); the
  in page recorder and player stay as a fallback. The audio goes to
  [`server-bui`](../server-bui)'s `POST /api/v1/turn`, one streaming (SSE)
  call that does speech to text, the model call and per sentence text to
  speech, so playback starts on the first sentence
  ([`src/services/speech/speechQueue.ts`](src/services/speech/speechQueue.ts) keeps
  them in order). Built behind a `VoiceService` abstraction
  ([`src/services/voice`](src/services/voice)); `useBuiConversation.ts` owns
  the turn. Full architecture:
  [`docs/voice-pipeline/turn-pipeline-design.md`](docs/voice-pipeline/turn-pipeline-design.md).
- **Circle or point while you talk**: while Bui is listening, hold **Shift**
  and circle or point at something on the page. The stroke is drawn in Bui's
  annotation pen and fades once Bui has answered, and the elements under it are
  sent with the turn so "what is this?" means the thing you circled
  ([`src/hooks/shortcuts/useGestureShortcut.ts`](src/hooks/shortcuts/useGestureShortcut.ts),
  [`src/hooks/useGestureCapture.ts`](src/hooks/useGestureCapture.ts),
  [`src/cursor/useGestureSketch.ts`](src/cursor/useGestureSketch.ts)). Shift is
  ignored while you are typing in a field, so capitals and symbols never start
  a gesture, and moving the mouse with Shift held keeps the mic from stopping
  for silence.
- **Knows what you did while you were talking**: while the mic is open Bui
  keeps a timed diary of what you see and do, so "I opened this, picked that,
  went there and it still doesn't work" is understood. Anything that opens
  (dialog, drawer, menu, list) is recorded with its full content, changes with
  old and new values, things that close by name; tooltips, spinners, typing
  pauses, content behind a modal and a page finishing loading are filtered
  out ([`src/liveChanges/pageChangeLog.ts`](src/liveChanges/pageChangeLog.ts)).
  Each page or tab you stay on becomes a journey entry
  ([`src/liveChanges/journeyRecorder.ts`](src/liveChanges/journeyRecorder.ts)):
  pages left within 3 s with nothing done send only their title, menus and
  sidebars repeated across pages are sent once
  ([`src/liveChanges/journeyDedupe.ts`](src/liveChanges/journeyDedupe.ts)),
  and the server shrinks the oldest pages past a budget
  (`turn.journeyBudgetChars`, 80,000 characters). What you did is also kept in
  the conversation memory for follow up questions. Plan and status:
  [`docs/live-changes/`](docs/live-changes) (local).
- **Filler audio while Bui's thinking** — a short spoken filler plays the
  moment you stop talking, so the backend round trip doesn't feel like dead
  air ([`src/services/fillerAudio`](src/services/fillerAudio)), and is cut off
  as soon as the real reply starts. All speech shares one `AudioContext`
  ([`src/services/speech/pagePlayback.ts`](src/services/speech/pagePlayback.ts)).
- **"Search X"** — _"search for react hooks"_ opens a web search in a new tab;
  a domain shaped query navigates straight there.
- **Understanding requests, on the backend** — every turn goes to
  [`server-bui`](../server-bui)'s `/api/v1/turn` on Claude Sonnet 5 (low
  effort), which decides the type (reply, annotate, discover, doing, a
  background task) and writes the goal; Claude Haiku speaks the quick
  acknowledgement and writes field values; Jev (TypeSafe, through OpenRouter)
  picks each step of a doing task. If the backend is unreachable or a
  provider fails, Bui says so plainly (the error notice by the cursor).
- **Real, verified user identity on every backend call** — the background
  service worker syncs a live Clerk session from smartBui-web
  ([`src/background/clerkAuth.ts`](src/background/clerkAuth.ts), via
  [`@clerk/chrome-extension`](https://clerk.com/docs/guides/sessions/sync-host)'s
  Sync Host) and sends it as `Authorization: Bearer <token>` on every call.
  `server-bui` verifies the token against Clerk's signing keys (cached for an
  hour) and resolves it to a real user row (cached for 60 s).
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
  weighing ([`src/content/panels/DiscoveryPanel.tsx`](src/content/panels/DiscoveryPanel.tsx));
  Bui then says the route out loud and Enter opens the page. Stops on a
  found page, 10 s of Jev thinking time or a 60 s safety limit. Button-only
  apps (React Native web) are not supported yet. Details:
  `docs/discovery/deep-discovery.md`.

## Coming next

- Doing tasks, the remaining plan steps (see
  [`docs/execution/jev-doing-status.md`](docs/execution/jev-doing-status.md)):
  one Jev question for action and target together, code checks before and
  after acting, trimming loop rules the replay suite no longer needs, and a
  live run of the regression list
- The "done" bar: finished work scores 0.70 to 0.87 from Jev against a 0.85
  bar, so many endings say "not sure it's all finished"
- Live changes follow ups: an enforced reply format (Sonnet sometimes answers
  in plain text, which leaves no summary for memory), a decision on streaming
  transcription, and the ideas in `docs/live-changes/later.md`
- Native `<select>` dropdowns are now in the page map, but Jev cannot set one
  yet; same origin iframes and Flutter apps are not in the page map yet
- Deep Discovery follow-ups: button and tab navigation for React Native web
  apps (parked on branch `feat/deep-discovery-react-native`), site memory so
  repeat questions skip the search, and an eval set
- More gen UI component types as real use needs them; Rewrite, Regenerate and
  Speak on the panel's action bar are still stubs
- The `PanelSidebar`'s sections use mock data
  ([`src/workspace/cards/mockup/mockData.ts`](src/workspace/cards/mockup/mockData.ts)),
  and `AssistantOverlay` with `mockup/MainColumn`, `RightSidebar`, `OverlayFooterBar`,
  `StatusMessage` and `TranscriptMessage` is the original design mockup,
  kept on purpose for now
- Selection aware operations (explain, summarise, rewrite or fix selected
  text), designed in `docs/context/context-operations-design.md`
- Filler audio escalation: `middle` and `end` clip tiers exist in
  [`src/services/fillerAudio`](src/services/fillerAudio) but nothing plays
  them yet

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
  direct-render path and props validation, see `src/workspace/`
- Motion (cursor physics)
- Lucide React (icons)
- ESLint + Prettier

## Scripts

| Command             | Description                                                       |
| ------------------- | ----------------------------------------------------------------- |
| `pnpm dev`          | Start dev build with HMR                                          |
| `pnpm build`        | Regenerate the API types, type-check and build (load `dist/`)     |
| `pnpm gen:api`      | Regenerate `src/types/api` from the Go structs in `../server-bui` |
| `pnpm page-audit`   | Rerun the page map and audit on saved pages (`--only <name>`)     |
| `pnpm page-changes` | Headless tests for what Bui records while the user talks          |
| `pnpm preview`      | Preview the production build                                      |
| `pnpm lint`         | Run ESLint                                                        |
| `pnpm format`       | Format with Prettier                                              |
| `pnpm format:check` | Check formatting without writing                                  |

The Jev replay suite lives in server-bui: `go run ./cmd/decide-eval` (see
[`docs/execution/jev-doing-status.md`](docs/execution/jev-doing-status.md)).

## API types

`src/types/api/*.generated.ts` are generated from the Go structs in
[`server-bui`](../server-bui) with `tygo` (`server-bui/tygo.yaml`), so the
extension and the server cannot drift apart. Never edit them: change the Go
struct, then run `pnpm gen:api` (or `pnpm build`, which does it first when
`../server-bui` is next to this repo) and fix what tsc reports. `/turn` and
`/annotate` send one JSON `payload` (`TurnPayload`, `AnnotatePayload`) plus the
audio or image.

## Folder structure

```
src/
  ai/             turn action parsing: actionSchema.ts (the /turn JSON shape),
                  buiAction.ts, turnAction.ts
  annotation/     drawing on the page: Annotator.ts (the pen and every stroke
                  type), runAnnotation.ts, renderAnnotations.ts, resolver.ts, ink.ts
  background/     MV3 service worker: every backend relay (index.ts,
                  backendFetch.ts), clerkAuth.ts, annotate capture, locate,
                  page capture for the corpus (development only)
    discovery/    Deep Discovery's search (best first frontier, worker tabs,
                  Jev verdicts via /discover/step)
    stores/       tab scoped stores on chrome.storage.session: tasks,
                  conversation memory, pending replies, agent jobs
  browser/
    context/      the page map: domTree.ts (tree, refs, covered elements, page
                  text), diffContext.ts (change lines), collectors/
    dom/          reading elements: visibility, text, state, field labels and
                  secret fields, shared by the page map and actions
    actions/      finding and acting on elements: elementFinder.ts (text
                  search fallback), elementFiller.ts (pointer click, typing),
                  useElementActions.ts (cursor pacing, click, fill)
  components/     PlaceholderPage.tsx
  const/          small shared constants
  content/        the content script: index.tsx (mount), App.tsx,
                  discoveryWorker.ts
    panels/       JevPanel.tsx (hold Space, development), DiscoveryPanel.tsx, ErrorNote.tsx
  cursor/         Bui's cursor: Cursor, ClickRipple, the gesture sketch and
                  their hooks, exported from index.ts
  devtools/       development only: pageMapOverlay.ts (Ctrl+Shift), pageAudit.ts,
                  pageCapture.ts, headlessAudit.ts (the headless runner's entry)
  discovery/      page reading for Deep Discovery: extractPage.ts, urls.ts, pageName.ts
  execution/      the doing loop: jevContinuationLoop.ts (JevRun), stepExecutor.ts,
                  safetyGate.ts, jevSummary.ts, jevLive.ts (the live panel's store)
    outcome/      what a step did: events.ts, tripwires.ts, observeOutcome
  hooks/          useBuiConversation.ts (composes a turn), useDiscovery.ts,
                  useGestureCapture.ts, useVoiceInput.ts
    conversation/ the turn's parts: turnSession.ts, turnRequest.ts,
                  useSpeechOutput, useWorkspacePanel, useAgentJobs, useDoingLoop
    shortcuts/    keyboard shortcuts (voice, gesture, double and hold Space, page map),
                  exported from index.ts
  lib/            framework agnostic helpers: timing.ts (cursor pacing),
                  backendError.ts and errorNotice.ts (the error system), env.ts,
                  geometry.ts, colour.ts, valuesOf.ts
  liveChanges/    what the user did while speaking: contextChangeWatcher.ts,
                  pageChangeLog.ts, journeyRecorder.ts, journeyDedupe.ts
  messaging/      the typed message map and send/listen helpers
  narration/      spoken endings for doing tasks: narrateJev.ts
  options/        options page entry
  offscreen/      the offscreen page: mic.ts, playback.ts, streamingTranscriber.ts,
                  protocol.ts (every bui/offscreen-* message)
  services/       message protocols and clients per feature (turn, decide,
                  speech, voice, discovery, locate, trace, memory, tasks, ...)
  session/        the doing task (doingTask.ts), conversation memory, last interaction
  stubs/          module stubs used by the Vite alias
  styles/         global CSS, Tailwind entry point
  types/          shared types, one file per domain (annotation.ts,
                  browserContext.ts, discovery.ts, overlay.ts); api/ is
                  generated from server-bui
  verification/   waitForSettle.ts (the settle rule), withVerification.ts
  workspace/      the card panel: registry.ts (cards and Zod schemas),
                  buildComponentContent.ts (validation gate), componentMeta.ts,
                  WorkspaceFlow.tsx (layout), WorkspacePanel.tsx, CardRenderer.tsx
    cards/        MetricCard, TimeSeriesCard, ProgressStepsCard, PageLocationsCard,
                  SummaryCard, TipCallout and their parts
      mockup/     the design mockup pieces and mockData.ts
scripts/
  page-audit/     run.mjs: bundles the audit and runs it headless on saved pages
```

`src/dev-preview/` is a local, gitignored sandbox for design experiments.

Path alias `@` points to `src/` (configured in both `vite.config.ts` and `tsconfig.app.json`).

Shared types live in `src/types/`, one file per domain. Small prop types that only one
component uses can stay co-located with that component.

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
