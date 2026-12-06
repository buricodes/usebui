# server-bui

Backend for Bui (Chrome extension) and smartBui-web.

## API types for the extension

The Bui extension's TypeScript API types are generated from this repo's Go structs with `tygo` (see
`tygo.yaml` and `CLAUDE.md`). After changing `internal/models`, `pkg/apperr/wire.go` or `pkg/response`, run
`pnpm gen:api` in `../Bui`.

