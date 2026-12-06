# Bui

Before any work, read `CODING-POLICY.md` (how code is written here) and `docs/START-HERE.md` (local, gitignored): the
reading order for each area, the working rules, the standing checks to run after every change, and the live checks
still to do.

## API types are generated

`src/types/api/*.generated.ts` are generated from the Go structs in `../server` (`internal/models`,
`pkg/apperr/wire.go`, `pkg/response`), configured in `server/tygo.yaml`. Never edit them by hand.

- To change what the server and the extension send each other, change the Go struct, then run `pnpm build` or
  `pnpm gen:api` here. tsc then shows every place in the extension that no longer matches.
- `pnpm build` regenerates them first when `../server` sits next to this repo; otherwise it keeps the
  committed files.
- New string values (turn types, agent names, error stages, event names) are typed constants in
  `server/internal/models/enums.go`, named `<Type><Value>` (for example `TurnTypeReply`), so they come out
  as TypeScript unions.
- Extension only additions stay in TypeScript, next to the generated type they extend (for example the
  `network`, `extension` and `microphone` error reasons in `src/lib/backendError.ts`).

## Project memory

Before working, read `~/Documents/Obsidian Vault/Projects/Bui/Bui.md`.
When you finish a task, update its "Current state", "Next step" (and the `next_step` property) and "Log" sections.
Write any new notes of your own into `~/Documents/Obsidian Vault/Agent/`, not elsewhere in the vault, except the
Brain (`~/Documents/Obsidian Vault/Brain/`): read it before work and write lessons, decisions and green or red light
entries back to it, as the global CLAUDE.md says.
