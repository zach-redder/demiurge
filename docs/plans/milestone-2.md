# Milestone 2: Content pieces and timelines

Goal: every story, from first idea to release, sits on two timelines: when it comes out, and when it happens.

## Data

| Change | Why |
| --- | --- |
| `entries.times` (JSON) | When something exists in the world (from, to) and its dated state changes. It is part of the page, so autosave, history and restore cover it |
| `links.starts`, `links.ends` | The same for a connection ("member of the wardens, years 1 to 10") |
| `links.kind`, `links.spot`, origin `beat` | A beat is a link from a plot thread or reveal to a piece: setup, development, payoff, hint or reveal. No separate table, so backlinks and the graph know about it |
| `type_fields.key` | A stable handle for facts the timelines read (medium, stage, release date, phase). The owner can rename them, but not remove them |
| `universes.calendar` (JSON) | Eras, in order, with their length; the parts of a year; how a date is written. Each era is an Era page, so it can be written about and linked |
| `tasks`, `commissions`, `assets.commission_id` | The business of making a piece |
| `universes.starter_version` | Adds new starting types and facts to a universe that already exists, once, without touching what the owner changed or removed |

**World dates** hold an era, a year, and optionally a part of the year and a day. Their order is worked out from the calendar when read, so changing an era's length moves everything after it.

**Real dates** can be rough: a year, a season, a month or a day.

## Screens

- **Timeline** gets four views: Release slate, Story chronology, Both orders, What the audience knows.
- **Piece pages** gain a stage strip, where the piece sits in both orders, the cast with their ages, beats, and tabs for Production and Brief.
- **Thread and reveal pages** list their beats in release and story order.
- **Series and phase pages** list their pieces in order.
- **Every page** gets "In the world's time": from, to and state changes.
- **Production** and **Coverage** join the Workshop tools. **Calendar** joins Settings.
- **Home** shows work in progress, what comes out next, and threads that need attention.

## The release slate

Phases are panels of sky in their own color, each with a central engraved line carrying its name. Pieces are title cards on stems, alternating above and below. Cards stand at their true date unless that would make them overlap; then they are nudged apart, in order.

- Titles have a treatment (engraved, broadcast, neon, storybook, wide), chosen for a series or one piece. Built from the existing fonts and accents.
- Drag a card sideways for a new date, onto another panel for a new phase. The date keeps its precision. The overview has the same edits for the keyboard.
- On a phone the line stands upright and the cards follow it.
- Presenting fills the screen, one phase at a time, with a slow crossing between them.

## The story chronology

Eras as bands, events as markers, spans as bars, pieces as brackets on their own row. Lanes by region, faction, character or series. Its position is remembered, so the map can share it in Milestone 3.

## Order

1. Calendar and release date logic, with tests
2. Schema, starting-data upgrade, services, tests
3. Times on pages and links; calendar settings
4. Piece, thread, reveal, series and phase pages
5. Slate, chronology, both orders, audience view
6. Production, briefs, coverage, Home
7. Sample data, API and browser tests, screenshots at three widths

## Left for later

Scenes inside pieces as beat locations (Milestone 4, once scenes exist), PDF briefs (Milestone 4; printing works now), presentation mode for the whole site (Milestone 6).
