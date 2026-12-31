# Demiurge: spec and build plan

Dec 28, 2026 · @Zach

## Overview

Demiurge is a private website where one person builds an entire fictional universe in one connected place: the universe itself, its 3D map, its worlds, people and cultures, the stories set in it, and the plan for every piece of media that will tell those stories. Its first universe is *The Unwritten Hour*, but nothing in the code is specific to that world. Everything world-specific is data the owner creates.

**The name:** in Plato’s *Timaeus*, the demiurge is the craftsman who shapes an ordered cosmos out of what already exists. Tolkien called the same act “sub-creation.” Section names inside the site stay plain (Map, Characters, Timeline and so on).

It replaces a scattered set of tools (a world bible document, a hand-built star map, a release slate page, loose notes) with one system where every page links to every other page it touches.

**Who it’s for:** one owner, Zach, working mostly on a computer, sometimes on a phone. Nobody else can sign in. Later, the owner can share a read-only, spoiler-safe view with collaborators.

### Principles

When a tradeoff comes up, these decide it, in this order:

1. **Everything connects.** Any page can link to any other page, and every link is visible from both ends. A feature that creates information nobody can link to is the wrong design.
2. **A blank canvas with good defaults.** The site ships with sensible types, templates and map styles, and the owner can change, add or remove any of them. Nothing about a specific world is hard-coded.
3. **Capture fast, organize later.** Writing an idea down must take seconds. Structure can be added afterward without losing anything.
4. **Built to be relied on for decades.** Autosave, version history, backups and a full export. Losing work is the worst possible bug.
5. **It should feel good to use.** Fast, calm, beautiful, with little friction. Fewer features done well beats many features done halfway.
6. **One person’s tool.** Optimize for the owner’s own workflow, not for teams, permissions or scale.

## Look and feel

The site is dark, calm and modern, with a fantasy and science-fiction atmosphere carried by color, type and small details, never by clutter or skeuomorphic decoration.

**Visual direction**

- **Dark by default.** Deep near-black blue backgrounds, never pure black. Panels a step lighter, with thin borders. Easy on the eyes for long writing sessions.
- **Accent palette** drawn from the universe: brass gold as the primary accent, with teal, violet, ember orange and pale blue as secondary accents. Entry types and regions can each pick a color.
- **Type:** a sharp serif with character for titles and headings (Cinzel or similar), a clean, highly readable sans for interface text (Inter or similar), and a comfortable reading face for long prose (a book serif such as Literata). Body text at 16 to 18 px for writing.
- **Atmosphere in small doses:** a faint starfield or noise texture behind empty states and the home page, soft glows on focused elements, thin “engraved” rules between sections. Never behind text you are reading or writing.
- **Modern, not old-fashioned.** No parchment textures, no fake leather, no ornate frames. The feeling is a well-designed modern app that happens to belong to a mythic universe.

**Interaction**

- **Animations are short and purposeful:** 150 to 250 ms fades and slides when panels open, pages change or items are added. Nothing bounces, nothing blocks input. Respect the operating system’s reduced-motion setting.
- **Keyboard first on a computer:** every common action has a shortcut, and a command palette (Cmd/Ctrl+K) reaches everything.
- **Never lose context:** linked pages can open in a side panel or a split view instead of replacing what you’re working on. Hovering a link shows a preview card.
- **Autosave everywhere.** No save buttons. A quiet indicator shows saved, saving or offline. There is no offline editing: when the connection drops, a clear banner warns that changes are not being saved.
- **Empty states teach.** Every empty page explains what goes there and offers one obvious first action.

**Devices and speed**

- Built for a laptop or desktop first; fully usable on a phone for reading, quick capture and light editing.
- Pages open in under one second on a normal connection. Typing never lags, even in a 200,000-word manuscript.
- The 3D map runs smoothly (around 60 frames per second) on a recent laptop with a few thousand objects.

## Tech stack and architecture

The site is a Next.js app on Vercel, backed by Postgres from the Vercel Marketplace and Vercel Blob for files. These are the starting choices; Claude Code can swap a library if it finds a clearly better fit, and should say why.

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), TypeScript, React | Requested; one codebase for pages and API |
| Hosting | Vercel, default `.vercel.app` domain | Requested |
| Database | Postgres through the Vercel Marketplace (Neon recommended) | Vercel’s own Postgres has been retired; the Marketplace is the replacement ([Vercel docs](https://vercel.com/docs/postgres)) |
| Database access | Drizzle ORM with migrations in the repo | Typed queries, readable schema, safe migrations |
| Files (images, audio) | Vercel Blob | Built into Vercel; signed or private URLs |
| Sign-in | Better Auth with a single allowed email (email magic link and Google, both offered), enforced by the proxy on every request and again in every page, route and action | Only the owner gets in; a guessed URL shows nothing |
| Rich text | Tiptap (ProseMirror) with custom nodes for mentions, embeds and screenplay formatting | Handles `[[` links, embeds and long documents |
| Styling | Tailwind CSS plus a small set of design tokens | Consistent dark theme |
| Interface parts | Radix primitives (or shadcn/ui), Framer Motion for animation | Accessible, smooth, customizable |
| 3D map | three.js with camera-controls | The standard for 3D on the web; used directly, so thousands of objects draw in a few calls |
| 2D maps | SVG drawn by our own components | Layers, shapes, images, pins. The page, thumbnails and exported files share one drawing |
| Search | Postgres full-text search plus trigram matching | Fast enough for one person’s world; no extra service |
| Graph view | A force-directed graph (react-force-graph or similar) | Obsidian-style link graph |
| AI (later) | Anthropic API, called only from the server | Key never reaches the browser |

**Architecture rules**

- **One source of truth.** All content lives in Postgres; files live in Blob and are referenced from Postgres. Nothing important is stored only in the browser.
- **Server-side access only.** The database and API keys are used only on the server. Every server action and API route checks the session.
- **Content as structured JSON.** Rich text is stored as Tiptap JSON, so links inside text can be indexed and backlinks computed. Plain text is extracted alongside it for search.
- **Soft delete and history.** Deleting moves an item to a trash for 30 days. Every save of a page’s content writes a revision.
- **Preview deployments use their own database branch,** so experiments never touch real data.

## Data model

Everything in the world is an **entry**, and entries are joined by **typed links**. This one decision is what makes the site feel woven together: a character, a moon, a Bellgate, a novel, a card, a term and a half-formed idea are all entries, so any of them can link to any other, and every page can show what links to it.

### Entries

Every entry has the same core:

- **Title**, optional **aliases** (other names it goes by), a **type**, an **icon or image**, and a **color**.
- A **summary** (one or two sentences, shown in previews and cards) and a **body** (rich text).
- **Fields** defined by its type (see below), stored as structured JSON.
- **Tags**, a **canon status** (Brainstorm, Draft, Canon, Retired), and optional **era** and **in-world dates**.
- **Author-only notes and secret fields**, hidden in presentation mode.
- Created and updated times, revision history, and soft delete.

### Entry types

Types are data, not code: the owner can add, rename or remove types and their fields in a settings page. Each type defines its fields (text, number, date, choice, link to another entry, list of links, image, color), its default template, its icon and color, and which page layout it uses.

The site ships with these types, grouped:

| Group | Starting types |
| --- | --- |
| Cosmos | Universe, Region, Star system, World, Moon, Station or port, Bellgate, Phenomenon, Path |
| People | Character, Species or people, Calling or order, Creature, Faction, House or family, Culture, Language, Religion or faith |
| Lore | System (how a big part of the world works), Rule, Law, Term, Ability or power, Item or technology, Ship, Ship class, Line (scheduled service), Event, Era |
| Story | Content piece, Series, Phase, Plot thread, Reveal, Scene idea |
| Workshop | Idea board, Brainstorm, Inbox note, Research note, Asset, Creator |

### Links

A link connects two entries and has a **relation type** with a name for each direction: *homeworld of* and *home world*, *orbits* and *has moon*, *member of* and *has member*, *appears in* and *features*, *set in*, *sequel to* and *prequel to*, *part of series*, *causes*, *reveals*. The owner can add relation types.

Links are created in three ways, and all three land in the same table:

1. Typing `[[` anywhere in rich text (an untyped *mentions* link).
2. Filling a link field on an entry (a typed link, such as Homeworld).
3. Drawing on a map (a path between two places, a moon assigned to a world).

Every link can carry a time range and a note (“member of the Kestrels, years 1 to 10”).

### Time

Time is a first-class value, not text:

- A **custom calendar** for each universe: named eras, an ordering, and a date format (for *The Unwritten Hour*: Era 0 to Era V, years, seasons, Metron beats).
- Any entry or link can have an **existence range** (when it begins and ends) and **state changes** over time (a gate drifts, a world goes quiet, a House falls). The 3D map and the story chronology both read these.
- Content pieces also have a **real-world release date**, which is separate from where they sit in the story.

### Supporting tables

| Table | Holds |
| --- | --- |
| Revisions | Every saved version of an entry’s body and fields |
| Assets and asset uses | Uploaded files with credits, and every place each file is used |
| Map objects | An entry’s position and style on a map (3D or 2D); the entry holds the meaning, the map object holds the placement |
| Styles | Reusable looks for map objects and paths (color, shape, dash, glow, animation) |
| Saved views | Named sets of filters, hidden items and label overrides (for maps, lists and timelines) |
| Settings | Types, relation types, calendar, theme options |

## Core experience

These parts exist on every page and make the site feel like one connected place.

### Layout

- **Left sidebar:** search (a universe switcher appears only once a second universe exists), Home, Inbox, then sections (Universe, Map, Worlds, Characters, Peoples and cultures, Lore, Stories and media, Timeline, Workshop), and pinned pages. Collapsible.
- **Main area:** the open page.
- **Right panel (toggle):** backlinks, linked entries grouped by relation, the entry’s timeline, and a page outline. Can also hold a second page side by side.

### Entry pages

- A header with image, title, type, canon status, tags, era and a short summary.
- The type’s fields, shown as a tidy info box (like a wiki infobox) that’s editable in place.
- The body as a rich-text document.
- **Backlinks and mentions** at the bottom: every entry that links here, grouped by relation, with the sentence each mention sits in.
- A **mini-map** when the entry is on a map, and a **mini-timeline** of its dated events.

### Editor

- Rich text with headings, lists, quotes, tables, callouts, images, galleries, video embeds (YouTube, Instagram and TikTok links; videos are never uploaded), audio uploads, and toggles.
- **`[[` link menu:** fuzzy search across all entries; Enter links; typing a name that doesn’t exist offers “create as stub” with a type picker.
- **Embeds of entries:** drop another entry in as a card, or embed a live map view or a timeline slice.
- **Slash menu** (`/`) for inserting blocks, and Markdown shortcuts while typing.
- Focus mode for long writing: hides the interface, widens the text, shows a word count.

### Flags and open questions

- Any sentence, field or map object can be **flagged** (needs work, open question, check facts, idea) with an optional note.
- One **Flags** page gathers every flag across the world, filterable by kind and section, with a link straight to the spot. Resolving a flag removes it.
- Open flags show as a count on Home and on each entry.

### Search and the command palette

- **Cmd/Ctrl+K** opens the palette: search everything (titles, aliases, body text), jump to a page, run commands (new character, new note, open map, toggle presentation mode).
- Full search page with filters by type, tag, era, canon status and “links to”.
- **Saved views:** any filtered list can be saved (“all characters in the Choir”, “pieces in draft”) and pinned.

### Graph

- An Obsidian-style graph of entries and links, filterable by type and relation, with a local graph (one entry and its neighbours) on every entry page.

### Quick capture and the inbox

- A capture button (and a shortcut) opens a small box from anywhere: type an idea, optionally tag or link it, done. It lands in the **Inbox**.
- Capture works well on a phone, including adding a photo.
- From the Inbox, an item can be turned into any entry type, merged into an existing entry, or filed as a brainstorm.

### Home

- First of all, Continue: the text last written in, its last lines up to where the writing stopped, and one press to be back at that very place.
- Recently edited pages, the Inbox count, content pieces in progress with their status, the next items on the release slate, open plot threads with no recent progress, and a random “rediscover” entry from the archive.

### Presentation mode

- One switch hides author-only notes, secret fields and anything marked as a reveal not yet released. Used for showing the world to collaborators without spoilers, and for read-only share links later.

## The 3D universe map

The universe map is a navigable 3D volume, not a flat chart: a thick, irregular ball of space with worlds, moons, stations, phenomena and paths at real depth. It is both a viewer and an editor, and every object on it is an entry.

The current hand-built map of *The Unwritten Hour* (flat and 3D views, about 220 places, Chordways, Kestrel routes, songwhale migrations, faction charts, a timeline) is the reference for how it should look and behave. It is a reference only: none of its places, lanes or routes are copied into the site. The owner builds the map himself.

### Viewing

- Orbit, pan and zoom with mouse, trackpad or touch. Double-click or pick from search to fly the camera to an object.
- Labels fade by distance and importance; minor places appear only up close.
- Clicking an object opens its card (summary, fields, links) with a button to open the full page.
- A flat top-down chart view of the same data, for planning and printing.
- Orientation guides the owner can name and place (for this universe: the Staff band, Strikeward and Hushward, the Margin).

### Building

- **Place objects** by clicking in space; adjust position with drag handles and a height control. Snap to a reference plane when wanted.
- **Object kinds** come from entry types: star, world, moon, station, gate, phenomenon, ship (moving along its voyages as the timeline plays), and any type the owner adds. Each kind has a default 3D look that can be overridden per object (size, color, rings, glow, texture image).
- **Moons and orbits:** assign a moon to a world and it orbits automatically; set orbit radius, tilt and speed.
- **Attachments:** attach a Bellgate (or any marker) to a world; it travels with the world.
- **Regions:** draw a region as a soft volume (cloud of particles or a glowing hull) from a set of members or by sculpting a shape; name and color it.
- **Paths:** draw a path through a sequence of points or between objects. The path follows a smooth curve in 3D; points can be moved.
- **Path styles are presets the owner defines:** name, color, width, dash pattern, glow, animated flow, and an optional moving marker (such as a small whale). Starting presets mirror the current map: Chordway, Spur, Ghost lane, Raw Interval route, Hedge gate route, Secret chord, Kestrel route, Songwhale migration.
- **Areas and phenomena:** nebula, black hole with disk, asteroid belt, debris field, beacon, comet with orbit, and a custom kind built from particles and glow.

### Layers and views

- Every object belongs to layers (by type, by style, or custom). Layers toggle on and off.
- **Saved views** store which layers show, which objects hide, label overrides and an optional tint. This is how faction charts work: the Imperial Chart, the Kestrel Chart and the Tidereaders’ Chart are each a saved view.
- Overlays defined as views can add extra objects visible only in that view (patrol circuits, safe houses, trade flows).

### Time

- A **timeline scrubber** across the bottom shows the map at any point in the story chronology. Objects appear, disappear and change state according to their existence ranges and state changes.
- Named stops (eras, key events) can be jumped to, with a caption and event markers.
- Journeys: a path can be tied to a character and a time range, and draws itself as time advances.

### Rules

- Map objects never store meaning. Deleting a planet from the map does not delete its entry; deleting an entry asks what to do with its map objects.
- The map loads only what’s needed and keeps a few thousand objects smooth.

## World pages and 2D maps

Every world, moon and station has a rich page, and any of them can have one or more hand-made 2D maps of its surface, cities or interiors.

### World pages

- An infobox with type, region, star system, moons (linked), gate and lanes, climate, day length, population, rulers, peoples, resources, era range.
- A **mini 3D view** of the world and its moons, with a button to open it on the universe map.
- **Sections** from the type’s template: overview, geography, peoples and cultures, history, politics, economy, places of note, in the stories.
- **Auto-gathered lists:** characters from here (homeworld links), events set here, content pieces set here, factions present, items made here.
- Galleries of art and reference images.
- A list of the world’s 2D maps, with thumbnails.

### 2D map maker

Good-looking maps without the complexity of professional map software. The goal is “enough to make a beautiful, useful map,” not a painting program.

- **Base:** upload an image (hand-drawn, AI-generated or painted elsewhere), or start from a blank canvas with a background color or texture.
- **Layers:** terrain shapes, water, regions or borders, roads and routes, labels, pins. Show, hide, lock and reorder layers.
- **Shapes:** freehand and polygon areas with fill, texture and soft edges; lines and paths with styles (road, river, border, route); a small built-in set of symbols (city, town, ruin, fort, port, landmark, gate) in one consistent style, plus custom uploaded symbols.
- **Labels** with a few curated map fonts, curved text along a path, sizes and letter spacing.
- **Pins** that link to entries: click a pin to see the card, open the page.
- **Map types:** world, region, city, building interior, ship deck plan.
- Pan and zoom, a scale bar and compass the owner can rename, a grid toggle.
- **Export** as PNG or SVG at high resolution.
- Undo and redo for every action; autosave.

Out of scope for the map maker: procedural terrain generation, 3D terrain, and brush-based painting tools. Detailed art is made elsewhere and uploaded as a base layer.

## Content pieces and medium workspaces

Every planned or finished work (a novel, a short film, a card set, a poem) is a **content piece** entry. Each piece shares one common shell, and inside it a **workspace shaped for its medium**, so writing a screenplay feels different from designing a card.

### The shared shell (every piece)

- Title, thumbnail or poster, medium, series, phase, release date (real world), story placement (era and in-world dates), canon status.
- **Status pipeline:** Idea, Outline, Drafting, Revising, Done, Released (the owner can rename stages).
- **Links:** cast (characters), settings (places), threads it advances, reveals it hints or delivers, sequel and prequel links, series membership.
- **Logline and pitch,** a notes area, research links, and a credits list (who worked on it).
- Progress at a glance: word count, page count, cards designed, episodes scripted, depending on medium.

### Production

Every piece has a production tab for the business of making it, so contracts and deadlines don’t live in a separate spreadsheet.

- **Tasks** with due dates, owners (the owner or a creator) and status.
- **Commissions:** what was asked for, from which creator, the amount, and a status (Briefed, In progress, Delivered, Paid). Delivered files link straight into the media library with credits filled in.
- **Briefs:** a one-page brief generated from the piece’s links (characters, places, style guide, reference sheets) that can be exported and sent to a creator.
- A **Production** page lists every open task and commission across all pieces, with totals paid and owed.

### Workspaces by medium

| Medium | Workspace |
| --- | --- |
| Novel, novella, short story | Chapters and scenes in a binder; each scene has a card (POV, place, time, threads, goal); manuscript view; outline board; word targets and daily count |
| Very short story, flash fiction | A single focused page with word count and an optional collection it belongs to |
| Film, short film | Screenplay editor with standard formatting (scene headings, action, character, dialogue, transitions; Tab and Enter move between them); beat sheet; shot list; storyboard grid of uploaded frames |
| TV show | A show bible plus seasons and episodes; each episode uses the screenplay editor; season arc board |
| YouTube video, shorts | Script with an A/V two-column layout, shot list, thumbnail concepts, title options, publish checklist |
| Comic, manga | Script by page and panel (panel description, captions, dialogue, sound effects); page thumbnail layout sketch from page templates Claude Code designs; reading direction setting |
| Trading card game | Card designer (name, cost, type, rules text, flavor text, art, rarity, set number) with a live card preview from a frame template (Claude Code designs the default frames); set list; keyword and mechanics glossary; balance notes |
| Board game | Components list, rules document, setup diagram images, playtest log (date, players, result, notes) |
| Video game | Game design document: pillars, core loop, mechanics, areas or levels (linked to world maps), quests, characters, progression, art and audio direction |
| Song, score | Lyrics with sections (verse, chorus), motifs (each a linked entry), audio uploads and versions, which pieces use which motif |
| Poem | Verse editor that keeps line breaks, indentation and spacing exactly; optional constraint notes (acrostic, meter) |
| ARG, puzzle | A clue chain: each clue, where it’s hidden (piece, site, image), what it unlocks, the solution, and the reveal it leads to; a solve-order diagram |
| Map (as a product) | Links to a 2D or 3D map and its export settings |
| Art print, artbook, sketchbook | A gallery with ordering, captions, credits and print sizes |
| Handbook, guidebook | Built from chosen entries; the handbook updates as the world changes; export to PDF |
| Website | A page list with linked entries and notes on structure |

### Series and phases

- A **series** groups pieces in order (The Unwritten Hour books, Quiet Records volumes, Undertone seasons) with its own page.
- A **phase** groups pieces in a release window (Phase 0: The Tuning) with its own color, name and description. Both feed the release timeline.

## Timelines

The site has two timelines that share the same pieces and can be switched between: the **release slate** (when pieces come out in real life) and the **story chronology** (when things happen in the world).

### The release slate

The signature view of the site, styled like a studio’s convention-stage phase reveal.

- **Phases as panels**, each with its own color wash, name and years, laid along a central line.
- **Pieces as title cards** staggered above and below the line: poster or thumbnail, stylized title, series kicker, medium, release date. Headliners are larger.
- **Convergence events** (one story told across several media in the same week) shown as a marked band linking their pieces.
- **Filters:** by medium, series, character, world, status; a headliners-only toggle.
- **Zoom levels:** the whole saga at a glance, one phase, one year.
- **Click a card** for a quick overview (logline, cast, setting, status, links); click again to open the piece’s page.
- **Edit in place:** drag a card to a new date or phase, add a piece directly on the timeline, set a card’s image.
- **Presentation mode** for showing it full screen, with slow, cinematic transitions between phases.

The current headliner and full-slate pages for *The Unwritten Hour* are the visual reference.

### The story chronology

- A horizontal timeline of the world’s history on the custom calendar: eras as bands, events as markers, spans as bars.
- **Lanes** the owner chooses: by region, faction, character or series. A character’s lane shows their life and appearances.
- Every content piece appears as a bracket over the stretch of history it covers, so you can see which pieces cover which events and where the gaps are.
- Events are entries: click one for its card and page.
- Shares its time position with the 3D map: scrubbing one can move the other.

### Between the two

- A toggle to see the same pieces in **release order** or **story order**, with lines showing how the orders differ.
- On any piece: “released in year 7, set in Era IV, after the Burning”.

## Story tools

These tools keep a story told across dozens of pieces and many years consistent: plot threads, reveals, secrets and canon status.

### Plot threads

- A thread (“Ansa’s favor”, “the shard”, “who burned the Founding Echo”) is an entry with **beats**. Each beat links to the piece and scene where it happens and has a type: setup, development, payoff.
- The thread page shows its beats in release order and story order.
- **Warnings:** threads with a setup but no payoff, or no beat in the last N releases, show on Home.

### Reveals and secrets

- A **reveal** is an entry for a secret (“Static is Hollis Fane”). It records hints (each linked to a piece) and the piece where it’s revealed.
- **What the audience knows:** pick any point on the release slate and see every reveal already delivered, every hint already given, and every secret still hidden at that moment.
- **Secret fields and author notes** on any entry are hidden in presentation mode. A reveal can also hide whole entries until its reveal piece’s release date is “reached” in presentation mode.

### Canon status

- Brainstorm, Draft, Canon, Retired, on every entry.
- Retired entries stay searchable but are clearly marked and excluded from maps, timelines and handbooks by default.
- A canon filter on every list and map: show only canon, or include drafts and brainstorms.

### Consistency helpers

- Each entry’s **“facts” list** (short statements such as “Vesper does not turn”) can be pinned, and appears wherever the entry is linked.
- Dates and ages are computed from the calendar, so a character’s age in any scene is shown, not guessed.

### Coverage

A coverage view shows where the stories don’t go yet, built automatically from links:

- Worlds, regions and eras with no content piece set in them.
- Characters with no appearances, or none for a long stretch of the slate.
- A grid of characters or places against phases, shaded by how often each appears, so gaps and overuse show at a glance.

## Reference

The reference sections hold the knowledge of the world itself: its overview, rules, glossary, peoples, cultures and languages, plus the workshop for unfinished ideas.

- **Universe overview:** a top page per universe that introduces it, with links into every section. It’s an ordinary editable page, pinned at the top of the sidebar.
- **How the world works:** each rule is a Rule entry (“Echoglass forms from loud moments”) with its consequences, exceptions and the pieces that show it. A rules index groups them by subject.
- **Glossary:** every Term entry in alphabetical order with its one-line definition; hovering a term anywhere shows its definition. Terms can be auto-linked when first mentioned on a page.
- **Characters:** profile with portrait gallery, aliases, species or people, homeworld, factions (with time ranges), family and relationships (a small relationship graph), arc notes, voice notes (how they speak), casting (the voice used for them in audio and video, such as an ElevenLabs voice or a voice actor), first appearance, and every appearance gathered automatically.
- **Species and peoples, cultures:** physiology, lifespan, homeworlds, customs, beliefs, food, dress, art, naming conventions, and their members.
- **Languages:** a lexicon of words (word, pronunciation, meaning, part of speech, root, notes), a phrasebook, naming rules, and which cultures speak it. Words can be inserted into text with their meaning on hover.
- **Factions and Houses:** goals, leaders, members over time, territory (linked to the map), allies and enemies.
- **Items and technology:** what it does, how it works, its rules, who made it, where it’s found.
- **Systems:** one page for each big working of the world that explains it end to end and gathers its rules, terms, items and abilities. *Space travel* is the first: how ships move, Bellgates and Chordways, navigation and the words for distance and direction, what ships can’t do, and what it costs. Others: Harmonics, the calendar, trade and money, the Toll and the Hush.
- **Rules and laws are different things.** A Rule is how the universe works and can’t be broken. A Law is something people decreed: who made it, where it holds (linked to a faction, world or region), when it was in force, the penalty, and the characters who broke it. Each faction gets a law-code view, and laws show on the timeline.
- **Religions and faiths:** what is believed and revered, origin story, scripture (linked to Poem entries such as the Hymnal), rites and holy days (on the calendar), clergy and ranks, holy sites (on the map), sects and schisms, and followers over time.
- **Callings and orders:** kinds of people defined by what they do, such as worldsingers, mapmakers and bellwrights. Training, ranks, tools, customs, abilities they use, and members past and present.
- **Creatures:** animals and other non-sapient life (sapient peoples stay Species or peoples). Habitat (on the map), size, behaviour, diet, danger, uses, the sound it makes (audio), and a **bestiary** view with images.
- **Abilities and powers:** what it does, who can use it and how it’s learned, its cost and limits, the Rule it rests on, and every character who has it. Characters show their abilities on their page.
- **Ships:** each ship has its own page: a description of what it is and what it’s like aboard, its **role** (shuttle, cargo hauler, ferry or passenger liner, courier, warship, survey ship, private yacht, and any role the owner adds), its class, maker and age, size and capacity (crew, passengers, cargo), the crew roster and captains over time (linked characters, with their posts), home port, owner (a faction, house or person), cargo it carries, notable voyages, its fate, and a reference sheet so it stays consistent across media.
- **Ship classes:** the design a ship is built from (a cargo hauler class, a ferry class). Shared specs, deck plans and images live on the class; each ship of that class inherits them and adds its own history and changes.
- **Lines (scheduled services):** a ship or fleet that runs a set route on a schedule: a ferry between Ashkaal’s moons, a grain run through three gates, a mail courier, a pilgrim route. A line has its stops in order (worlds, ports and Bellgates on the map), how often it runs and how long each leg takes in days down the road, what it carries (passengers, cargo, resources, mail, people being moved by force), who operates it, the ships assigned to it over time, fares or tariffs, and the years it ran. Lines draw on the 3D map as their own layer, and a world’s page lists every line that calls there.
- **Ships in space:** ships also appear on the 3D universe map as their own objects, shaped like real ships. Each voyage is a set of stops with dates, so dragging the timeline shows where a ship was in any year and plays it moving along its Chordways and through Bellgates. Ships on a line follow its schedule automatically, so routine trips never need plotting by hand; only one-off voyages get their own stops. A ship layer can show one ship, a fleet, one role (every ferry, every cargo hauler) or every ship at once, and clicking a ship opens its page.

**Family trees.** Houses and families get a proper family-tree view built from parent, child and marriage links: heirs, marriages, deaths with dates, and who held the title when. It follows the timeline, so the tree can be viewed as it stood in any year.

### The workshop

- **Brainstorms:** loose pages for ideas not yet part of the world. They can link to real entries without changing them, and can be promoted to canon in one step.
- **Scene ideas:** a fragment of a scene or a moment, with a slot for which piece it might belong to.
- **Inbox:** everything from quick capture, waiting to be sorted.
- **Research notes:** references, inspiration and links, kept separate from the world.

## Media library and credits

Every image, audio file and linked video lives in one library, and every file records who made it and where it is used.

- **Upload anywhere** (drag into a page, a gallery, a card, a map); the file goes to the library automatically.
- **For each asset:** title, description, tags, linked entries (who or what it shows), and **credits**: made by the owner, by an AI tool, or by a creator.
- **AI-made assets** record the tool and model (for example Nano Banana Pro, Veo 3.1, Suno), the prompt, and the date. Re-running a prompt is one click to copy it.
- **Creators** are entries (name, role, contact, portfolio link, rate notes). An asset by a paid artist records the creator, the commission, the license and what was paid.
- **Versions:** an asset can have versions (sketch, revision, final), with one marked current.
- **Where it’s used:** every asset page lists the pages, cards, maps and pieces that use it.
- Library views: grid, filters by entry, creator, tool, type and tag.
- Video is never uploaded: every video, including shorts, lives on YouTube, Instagram or TikTok and is linked or embedded, with its credits and uses tracked like any asset. Audio: upload and play inline.

### Style guide and reference sheets

Art made by different tools and different artists should still look like one world.

- A **style guide** per universe: palette, mood, lighting, recurring prompt wording, things to avoid, and example images.
- **Reference sheets** on characters, worlds, ships and items: approved images, colors, distinguishing features and design notes, kept current as designs evolve.
- **Copy prompt with references:** one click builds a prompt from the style guide plus an entry’s reference sheet, ready to paste into an image or video tool.
- Briefs for commissions pull from the same style guide and sheets.

## Import, export and backups

The site starts empty. (On 2026-12-31 the owner asked for his map and saga slate to be added once; see DECISIONS.) Otherwise, nothing from the owner’s world is put into it for him: no imports, no seed data, nothing copied from the reference files. He adds his world himself. Import tools exist as an option he can choose to run on his own files; Claude Code builds and tests them with made-up sample files only. Everything can always come back out.

### Import

| Source the owner can choose to import | What it becomes | Milestone built |
| --- | --- | --- |
| Word or Markdown documents | Entries, one per section, for the owner to review | 1 |
| Markdown folders (for example an Obsidian vault) | Entries, with `[[links]]` turned into real links | 1 |
| Images | Assets in the library | 1 |

Imports run through a **preview step**: show what will be created, flag likely duplicates, let the owner untick items, then commit. Every import can be undone as a batch.

### Export and backups

- **Full export** at any time: a zip of JSON (every table) plus a Markdown folder (one file per entry, links as `[[links]]`) plus every uploaded file. Readable without the site.
- **Single-page export:** PDF or Markdown for any entry or content piece; PDF and Word for manuscripts and scripts; PNG for maps and timelines.
- **Automatic backups:** a scheduled job writes a full export to storage every night and keeps the last 30.
- Postgres point-in-time restore from the database provider as a second safety net.

## The world assistant

In the last milestone, an assistant panel connected to the Anthropic API answers questions about the world using only what the owner has written, and helps without ever changing anything on its own.

- **Ask your world:** “Which characters have been to Vesper?” “What do we know about how Bellgates drift?” Answers cite the entries they came from, as links.
- **Consistency check:** select a passage or a whole draft and ask what contradicts canon (rules, dates, facts lists, who knows what when).
- **Summaries:** summarize a piece, a thread or a character’s arc so far.
- **Draft help on request:** propose a glossary entry, a stub page for a new name, or prompts for images. Every suggestion arrives as a proposal the owner accepts, edits or discards.
- **Privacy:** the API key stays on the server; requests send only the entries needed to answer; author secrets are included only when the owner is not in presentation mode.
- Search for the assistant uses the same full-text index first; vector search (embeddings) is added only if full-text proves too weak.

## Build plan

The site is built in seven milestones. Each one ends with something the owner uses for real before the next begins, and each has a checklist that defines done. Milestones 0 and 1 matter most: everything later depends on the entry and link model being right.

*Diagram: Seven milestones, each usable before the next (build order · 7 milestones)*

0 · Setup · Sign-in, database · design system · app shell\
1 · Foundation · Entries and links · editor and search · export, backups\
2 · Timelines · Content pieces · release slate · story chronology\
3 · 3D map · Viewer and editor · path styles, views · time scrubber\
4 · Workspaces · Manuscripts, scripts · comics, cards · every medium\
5 · Worlds and 2D · World pages · 2D map maker · languages\
6 · Assistant · Ask your world · sharing, backups · final polish\
Highlighted: the foundation every later milestone builds on.

The milestones run in order; Milestone 1 is highlighted because every later feature depends on its entries and links.

### Milestone 0: Setup and design system

Repository, hosting, database, sign-in, the visual language and the empty app shell.

- [ ] Next.js app deployed to Vercel; Postgres and Blob connected; preview deployments use a database branch
- [x] Sign-in works for the owner’s email only; every route and API rejects anyone else
- [x] Design tokens (colors, type, spacing, radii, motion) and a component sheet page showing every component
- [x] App shell: sidebar, main area, right panel, command palette stub, dark theme, responsive down to phone width
- [x] CLAUDE.md, this spec in the repo, a decision log, and a seed script that fills a local test database with made-up sample data (never the owner’s world)

### Milestone 1: Foundation

Entries, links, the editor, search and capture: the site becomes a usable connected wiki.

- [x] Entry types and fields editable in settings; starting types from the data model
- [x] Entry pages with infobox, body editor, backlinks grouped by relation
- [x] `[[` linking with create-as-stub; typed link fields; relation types
- [x] Slash menu, embeds (images, galleries, video links, entry cards), focus mode
- [x] Cmd/Ctrl+K palette and full search with filters; saved views
- [x] Quick capture and Inbox, including on a phone
- [x] Home page, revisions with restore, trash, canon status, tags
- [x] Media library with credits (basic)
- [x] Optional import tools for documents, Markdown folders and images, with a preview step, tested on made-up sample files only; full export
- [x] Local graph on entry pages and a full graph view

* [x] Flags on text, fields and map objects, and the Flags page (map objects follow with the map in Milestone 3)

### Milestone 2: Content pieces and timelines

The shared shell for every piece, series and phases, the custom calendar, and both timelines.

- [x] Content piece shell with status pipeline, links and credits; series and phases
- [x] Custom calendar with eras; existence ranges and state changes on entries
- [x] Release slate view (phase panels, staggered title cards, headliners, convergences, filters, zoom, edit in place, presentation mode)
- [x] Story chronology view with lanes and pieces as brackets
- [x] Plot threads with beats; reveals with hints and the “what the audience knows” view

* [x] Production tab with tasks, commissions and briefs; the Production page
* [x] Coverage view

### Milestone 3: The 3D universe map

The viewer and editor for the universe in three dimensions.

- [x] 3D viewer with orbit, fly-to, labels by distance, cards, flat chart toggle
- [x] Placing and moving objects; moons with orbits; attachments; regions; phenomena
- [x] Path drawing with owner-defined path styles
- [x] Layers, saved views with overlays and label overrides
- [x] Timeline scrubber driven by existence ranges and state changes; journeys

### Milestone 4: Medium workspaces

The workspace inside each content piece.

- [x] Manuscript binder for novels and stories, with scene cards and word targets
- [x] Screenplay editor (film, TV, shorts) with beat sheet, shot list and storyboard
- [x] Comic page and panel scripting
- [x] Card designer with live preview and set list
- [x] Board game, video game, song and score, poem, ARG and puzzle, art, handbook, website and YouTube workspaces
- [x] Manuscript and script export to PDF and Word

* [x] Style guide, reference sheets and copy prompt with references

Build workspaces in the order the owner needs them, starting with manuscripts for the short stories in progress; add the rest when a project calls for one.

### Milestone 5: Worlds and 2D maps

Rich world pages and the 2D map maker.

- [x] World page layout with mini 3D view and auto-gathered lists
- [x] 2D map maker: base image, layers, shapes, paths, symbols, labels, pins linked to entries, export
- [x] Character relationship graph; languages lexicon and phrasebook

* [x] Family trees for Houses and families, viewable at any year

### Milestone 6: Assistant and polish

The world assistant, sharing, and a pass over everything for speed and feel.

- [x] Ask your world, consistency check, summaries, proposals
- [x] Presentation mode everywhere (share links are deferred: no collaborators for now)
- [x] Nightly backups verified by a test restore (the scheduled job was run once by hand on the hosted site and stored a backup)
- [x] Performance pass (page loads, editor with long manuscripts, map with thousands of objects)
- [x] Accessibility pass (keyboard, focus, contrast, reduced motion)

* [x] An editor inside the pages: spelling, continuity, cuts and explained-already notes, off while drafting
* [x] Names in the manner of the ones already given, or from the world's own languages
* [x] Questions, openings and pages that have never met, to start the owner thinking

### Milestone 7: Feel

Writing, thinking and moving around should feel good, with no new AI and no new costs. Details in `docs/plans/milestone-7.md`.

- [x] Focus mode: only the words, the current line in the middle, the rest dimmed, stars at the edges
- [x] Read aloud with the browser's own voices, sentence by sentence
- [x] Covers: a wide picture at the top of any page, with the page's glow in the picture's color
- [x] Continue on Home, back to the exact line where the writing stopped
- [x] A card's picture grows into the page it opens
- [x] Idea boards: pages, pictures and notes on an open canvas with drawn lines between them. A drawn line is an idea and belongs to the board; one press makes it a real row in the links table

### Later: the public Archive

The release slate includes *The Archive*, a public in-world encyclopedia that unlocks over twenty years. It is not part of this build, but no decision should make it impossible: canon status, reveals tied to release dates and presentation mode together could one day publish the Archive straight from this site, with entries and secrets unlocking as each piece releases.

## Working with Claude Code

Claude Code builds one milestone at a time from this spec, which lives in the repository as `docs/SPEC.md`, with a short `CLAUDE.md` that points to it and sets the rules.

### How each milestone runs

1. Start a fresh session with the milestone’s kickoff prompt (below).
2. Claude Code reads the spec and the decision log, then writes a **plan** for the milestone (screens, schema changes, components, order of work) and stops for approval.
3. It builds in small, working steps, committing after each, and deploys a preview.
4. At the end, it walks the checklist, fixes gaps, updates the decision log, and lists what it deferred.
5. The owner uses the milestone for real for a few days, notes what feels wrong, and that feedback opens the next session.

### CLAUDE.md

```markdown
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
- dev, build, test, lint, db:migrate, db:seed (fill in as created)
```

### Kickoff prompts

Paste one of these to start each milestone.

**Milestone 0:** “Read docs/SPEC.md and CLAUDE.md. We are starting Milestone 0: Setup and design system. Propose the project structure, the design tokens and the component list, and show me the plan before writing code. The visual direction in the Look and feel section matters a lot; make the component sheet page beautiful.”

**Milestone 1:** “Read docs/SPEC.md, CLAUDE.md and docs/DECISIONS.md. We are starting Milestone 1: Foundation. Plan the schema for entries, types, fields, links, relation types, revisions and assets first, and explain how backlinks and `[[` links are stored and indexed. Wait for approval, then build in the checklist’s order. Don’t put any of my world into the database; use made-up sample data for testing.”

**Milestone 2:** “Read the spec and the decision log. We are starting Milestone 2: Content pieces and timelines. The release slate is the signature view of the site; use the attached headliner and full-slate pages as the visual reference. Plan first.”

**Milestone 3:** “Read the spec and the decision log. We are starting Milestone 3: The 3D universe map. Use the attached map file as the reference for look and behavior only; don’t copy its places into the database. Plan the scene structure, the editing tools and how map objects relate to entries first.”

**Milestones 4 to 6:** the same pattern: name the milestone, attach any references, ask for a plan first.

### What to hand Claude Code

- This spec, exported as Markdown, saved as `docs/SPEC.md`.
- The headliner and full-slate HTML pages for Milestone 2, as a visual reference only.
- `Map of the universe.html` for Milestone 3, as a visual reference only.

## Open questions

None right now. New questions go here as they come up.

### Decided

| Question | Decision |
| --- | --- |
| More than one universe | Supported in the data model; the universe switcher stays hidden until a second universe is created |
| Sign-in method | Both: email magic link and Google, for the owner’s email only |
| Sharing | No collaborators for now. Presentation mode is built; share links are deferred |
| Video | No video uploads. Every video, including shorts, lives on YouTube, Instagram or TikTok and is linked or embedded |
| Offline use | No offline editing; a clear warning when changes can’t be saved |
| Card frames and comic page templates | Claude Code designs them in Milestone 4, following the style guide |
| Name | Demiurge. Used in the title bar, sign-in page and exports; section names stay plain. Domain still to be bought |
