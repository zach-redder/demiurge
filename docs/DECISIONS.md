# Decision log

Record every significant decision: date, decision, why. Newest first.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-28 | Universe switcher hidden until a second universe exists | One universe for now; the data model already supports more |
| 2026-12-28 | Sign-in with email magic link and Google, owner's email only | Convenience on every device, nobody else gets in |
| 2026-12-28 | No collaborators or share links for now; presentation mode is built | Owner-only site at this stage |
| 2026-12-28 | No video uploads; all video (including shorts) hosted on YouTube, Instagram or TikTok and embedded | Avoids storage costs; the platforms host video well |
| 2026-12-28 | No offline editing; clear warning when changes can't be saved | Simpler and safer than offline sync |
| 2026-12-28 | Claude Code designs the default card frames and comic page templates in Milestone 4 | Following the style guide |
| 2026-12-28 | Postgres through the Vercel Marketplace (Neon), Vercel Blob for files | Vercel's own Postgres is retired; the Marketplace is the replacement |
| 2026-12-28 | Everything is an entry; all relationships are rows in a links table | Makes backlinks, the graph, maps and timelines work from one model |
| 2026-12-28 | Build in milestones 0 to 6 as listed in docs/SPEC.md | Each milestone is used for real before the next begins |
| 2026-12-28 | The site is called Demiurge; section names inside it stay plain | From Plato's Timaeus: the craftsman who shapes a cosmos from what exists |
| 2026-12-28 | Added types: Religion or faith, Calling or order, Creature, System, Law, Ability or power, Ship; ships move on the 3D map along dated voyages | Rules (physics) and laws (decrees) kept separate; space travel documented as a System page |
| 2026-12-28 | Ships get a role (shuttle, cargo, ferry, courier...), Ship class, and Line (scheduled service) types; line ships follow their schedule on the map automatically | Routine traffic shouldn't need plotting trip by trip |
| 2026-12-28 | The site starts empty; Claude Code never imports, seeds or copies the owner's world. Import tools are optional and run only by the owner; the world bible is removed from references/ | The owner wants to add his world himself |
