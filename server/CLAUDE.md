# server-bui

Before any work, read `../extension/CODING-POLICY.md`: how code is written in both repos.

## The extension's API types are generated from this repo

The Bui extension (`../extension`) gets its TypeScript API types from the Go structs here, with `tygo`
(`tygo.yaml`): `internal/models` (except `server_only.go`, `clerk.go` and `payment.go`),
`pkg/apperr/wire.go` and `pkg/response`.

- After changing any of those structs, regenerate in `../extension` with `pnpm gen:api` (or `pnpm build`) and fix
  what tsc reports there. Commit the regenerated `Bui/src/types/api/*.generated.ts` with the change.
- Types the extension never sees go in `internal/models/server_only.go` or stay in their own package.
- String values the extension reads (error stages, SSE event names, act kinds, annotation kinds) are typed
  constants in `internal/models/enums.go`, named `<Type><Value>` (`ActKindSay`, `ErrorStageLLM`), so tygo
  turns them into TypeScript unions.
- Embedded structs need `tstype:",extends"` on the embedded field, or the TypeScript type gets a nested field
  instead of the flattened JSON.
- `/annotate` takes one JSON form field `payload` (`models.AnnotatePayload`) plus the image file.

## Prompt text lives in files

The long prompts are plain text in `internal/prompt/text/`, embedded into the binary. `{{name}}` marks a
value joined in from Go (for example `{{annotateVoice}}`).

- Editing one of these files changes what the model reads: bump the prompt's version constant, add an entry to
  the prompt changelog, then run `UPDATE_GOLDEN=1 go test ./internal/prompt/` and review the diff.
- Editors that add or strip a final newline change the prompt too. `TestPromptTextIsUnchanged` catches it.


## Project memory
Before working, read `~/Documents/Obsidian Vault/Projects/server-bui/server-bui.md`.
When you finish a task, update its "Current state", "Next step" (and the `next_step` property) and "Log" sections.
Write any new notes of your own into `~/Documents/Obsidian Vault/Agent/`, not elsewhere in the vault.
