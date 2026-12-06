# usebui

One repo, two apps: `extension/` (the Chrome extension, TypeScript) and `server/` (the Go backend). Before working
in either, read its own `CLAUDE.md` (`extension/CLAUDE.md`, `server/CLAUDE.md`) and `extension/CODING-POLICY.md`,
which covers both.

- Render deploys `main` (root directory `server`) on every push; there is no staging. Check before pushing.
- Local only, gitignored: `extension/docs/` and `server/docs/` (working notes, launch checklists), `.env` files,
  `extension/.secrets/`, and the paid font files in `extension/public/fonts`.
