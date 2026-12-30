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
- Never put the owner's world into the database: no imports, seeds or copying from references/. He adds his world himself. Tests and demos use made-up sample data.

## Workflow
- Work on one milestone at a time. Plan first and wait for approval.
- Small commits that keep the app working. Run type checks, lint and tests before each commit.
- Write tests for the data layer (links, backlinks, imports, export) and for anything that could lose data.
- When the spec is unclear, ask; when a library choice changes, log why.

## Commands
- dev, build, test, lint, db:migrate, db:seed (fill in as created)
