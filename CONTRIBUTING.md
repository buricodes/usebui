# Contributing to Bui

Thanks for helping. A few rules keep the code easy to follow and the live service safe.

## How a change gets in

1. Fork the repo and make a branch from `main`.
2. Make your change. Keep one pull request to one change.
3. Run the checks locally (below).
4. Open a pull request against `main` and fill in the template.
5. The checks run, a maintainer reviews it, and it is merged with a squash merge.

Nobody pushes to `main` directly, maintainers included. Merging to `main` deploys the server, so every change
is reviewed first.

## Before you write code

- Read [`extension/CODING-POLICY.md`](extension/CODING-POLICY.md): how code is written in both folders.
- For a bigger change (a new feature, a new dependency, a change to how the server and extension talk), open an
  issue first so we can agree on the approach before you spend time on it.

## Checks

Extension (`extension/`):

```sh
pnpm install
pnpm exec tsc -b
pnpm exec eslint src scripts
pnpm exec prettier --check src scripts
pnpm test
```

Server (`server/`):

```sh
gofmt -l .
go vet ./...
go test ./...
```

## Rules that catch people out

- **API types are generated.** `extension/src/types/api/*.generated.ts` come from the Go structs in `server/`.
  Change the Go struct, then run `pnpm gen:api` in `extension/`. Never edit the generated files by hand.
- **Prompts are versioned.** Changing a file in `server/internal/prompt/text/` changes what the model reads:
  bump that prompt's version constant, then run `UPDATE_GOLDEN=1 go test ./internal/prompt/` and include the
  updated test files.
- **Database changes** go through `server/schema.sql` and a new migration (see `server/README.md`). Never edit
  a migration that is already merged.
- **Privacy.** Usage stats never carry what people say, page text or full addresses: only event names, counts,
  timings and the site's domain. Pull requests that send more are not merged.
- **No secrets.** Keys live in `.env` files, which git ignores. Never commit one, not even a test key.

## Licence of contributions

By opening a pull request you agree that your contribution is released under this repo's
[licence](LICENSE.md), and that the maintainer may relicense it along with the rest of the project.

## Security

Found a security problem? Do not open a public issue. Use GitHub's "Report a vulnerability" button on the
Security tab, and we will reply there.
