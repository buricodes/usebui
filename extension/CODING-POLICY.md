# Coding policy

Read this before writing any code in Bui or server-bui. It keeps the code the way the October 2026 cleanup left it,
so nobody has to clean it up again.

## Before you write

- Look for something to reuse first. Common helpers: `src/lib/timing.ts` (`wait`, `withTimeout`),
  `src/lib/geometry.ts` (`centreOf`, `clamp`, `Point`), `src/lib/text.ts` (`truncate`, `wordsOf`), `src/browser/dom/`
  (visibility, fields, element state, sliders), `src/narration/oneOf.ts`, `src/messaging/`.
- Find the existing pattern for what you are adding and follow it. If two places would share code, make one helper.
- Rules are general. Never fix one website; find the pattern that website follows and handle the pattern.

## Shape of the code

- Small functions: at most 80 lines, complexity 15, nesting depth 4, 5 parameters. Check every file you change:
  `npx eslint --rule '{"max-lines-per-function":["warn",80],"complexity":["warn",15],"max-depth":["warn",4],"max-params":["warn",5]}' <file>`
  (one file per call). Never make an over limit function worse; leave it better when you touch it.
- Prefer a table to a long `if` or `switch` chain (see `ENDING_LINES` in `narrateJev.ts`, `ROLE_DESCRIBERS` and
  `SELECTOR_ROLES` in `domTree.ts`).
- Keep logic out of React hooks and components: write it as a plain function the hook calls, so it can be unit tested
  (see `createPermissionAnnouncer`, `createTurnSession`).
- No comments at all. Names say what things are, never an example (`MetricCard`, not `StorageCard`).
- No dead code. Delete it; git remembers.

## Where things go

- Background only code lives in `src/background/` and is reached through a typed message: a `protocol.ts`, a small
  client, an entry in `src/messaging/messageMap.ts`, and a `listen` or `listenFromTab` handler. Lint enforces the
  boundary.
- API types in `src/types/api/*.generated.ts` come from the Go structs (`pnpm gen:api`); never edit them. Shared string
  values are typed constants in `server-bui/internal/models/enums.go`.
- Page actions in `src/browser/actions/`, the doing loop in `src/execution/`, spoken lines in `src/narration/`.
- Every line Bui speaks is in Bui's voice: playful, short, UK English, no dashes; use `oneOf` for lines heard often.

## Server (Go)

- `gofmt`, `go vet ./...`, `go test ./...` clean.
- Prompts live in `internal/prompt/text/`. Any prompt change bumps its version, gets an entry in
  `Bui/docs/personality/changelog.md`, and regenerates the golden with `UPDATE_GOLDEN=1`; read the golden diff.
- Any change to Jev's questions or decide logic: run `go run ./cmd/decide-eval` before and after (it costs credit).
- Errors go through `pkg/apperr`.

## Before you hand over

- Bui: `npx tsc -b --noEmit` (not `-p .`, which checks nothing), `npx eslint .`, `rtk proxy npx prettier --check .`,
  `npx vitest run`, `pnpm build`, `pnpm page-changes`. After a page map change (`domTree.ts`), run `pnpm page-audit`
  and compare the maps.
- Refactors prove themselves: goldens and snapshots stay unchanged.

## Working with the user

- Stage everything before starting a new change, so the latest change shows on its own. Never commit or push unless
  asked. Never run `pnpm dev`.
- What the user says is final. Hard stops only for safety: payments, secret fields, account changes, final buttons
  without a yes.
- Log progress in `docs/execution/progress.md` as you go.
