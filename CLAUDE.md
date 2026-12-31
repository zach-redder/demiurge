# Demiurge

A private worldbuilding site for one owner. Read docs/SPEC.md before any work; it is the source of truth.
Record every significant decision in docs/DECISIONS.md (date, decision, why).

## Non-negotiables
- Everything is an entry; all connections are rows in the links table. Never store a relationship only as text.
- Nothing world-specific in code. Types, relations, styles, calendars and views are data.
- Every route and server action checks the owner's session. Secrets stay on the server.
- Autosave everywhere; every content save writes a revision; deletes go to trash.
- Dark theme from the design tokens only. No new colors, fonts or spacing values outside the tokens.
- Animations 150-250 ms, never blocking input; respect reduced motion.
- Never put the owner's world into the database unless he asks for it (he did once, on 2026-12-31). No seeds or copying from references/ otherwise. Tests and demos use made-up sample data.

## Workflow
- Work on one milestone at a time. Plan first and wait for approval.
- Small commits that keep the app working. Run type checks, lint and tests before each commit.
- Write tests for the data layer (links, backlinks, imports, export) and for anything that could lose data.
- When the spec is unclear, ask; when a library choice changes, log why.

## Commands
- `npm run dev`: starts the local database, applies migrations, serves http://localhost:4400 (the sign-in link prints in the terminal)
- `npm run build`, `npm run typecheck`, `npm run lint` (ESLint and the design token check)
- `npm test` (unit), `npm run test:db` (real Postgres), `npm run test:e2e` (browser and API; run `npm run build` first)
- `npm run test:speed`: load times and typing speed in a very large made-up world (run the browser tests once first)
- `npm run backup`, `npm run restore -- path/to/backup.zip` (only into an empty database)
- `node tests/review.mjs home worlds`: screenshots and accessibility for built pages
- `npm run db:generate` after a schema change, `npm run db:migrate`, `npm run db:seed` (made-up data, local database only), `npm run db:stop`
- Ports: 4400 to 4402 and 5440. Never stop a process by port; other projects run on this computer
