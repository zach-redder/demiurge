# Milestone 4: Medium workspaces

Goal: every piece can be written, planned or designed here, in a workspace shaped for its medium, and taken out as PDF or Word.

## The idea

**What a piece is made of is also a page.** A chapter, scene, draft, episode, shot, card or clue is an entry of its own type. It gets autosave, history, trash, flags, search and links without new code, and a character's page can list every scene told from their point of view.

| Change | Why |
| --- | --- |
| Types with layout `part` (chapter, scene, draft, season, episode, beat card, shot, card, keyword, component, playtest, section, mechanic, area, quest, clue, web page, reference sheet) | What pieces are made of. Data like any type: the owner can add facts ("Attack") or rename them. Kept out of "New page" and the section lists |
| Link origin `part` | A part belongs to one container, in order. One live row per part |
| Link origin `pick`, `links.slot` | Pages and files a piece gathers without owning them: a gallery, recordings, motifs, handbook chapters. `slot` says which list |
| `entries.work` (JSON) | Workspace settings: card frame, reading direction, checklist, title options. Part of the page, so history covers it |
| `entries.words`, table `writing_days` | Word counts without reading every text; what was written each day |
| `medium` options gain `workspaces` | Which workspace each medium opens. Data: a new medium can be given one |
| Types `motif`, `style_guide` | Motifs are shared between pieces; the style guide is one page per universe |

Trashing a container takes its parts along, and restoring brings back the ones that went with it.

A **beat can point at a scene or episode**, not only a piece. The timelines still count it for the piece.

## Script lines

Screenplays, comic scripts and lyrics are one editor with one block, a *line* with a kind. Each mode says which kinds exist, what Enter and Tab do, and how it looks.

| Mode | Kinds |
| --- | --- |
| Screenplay | Scene heading, action, character, parenthetical, dialogue, transition |
| Comic | Page, panel, caption, character, dialogue, sound effect |
| Lyrics | Section, line |
| Two-column | Rows with what is seen beside what is heard |
| Verse | Plain lines; spaces, indents and breaks kept exactly |

## Workspaces

Each opens at `/e/<id>/work`, at full width. The piece's own page keeps its notes and shows progress.

| Workspace | Made of |
| --- | --- |
| Manuscript | Binder of chapters and scenes, scene editor with its card, manuscript view, outline board, targets |
| Single page | One draft, word count |
| Screenplay | Drafts with scene navigator and page count, beat sheet, shot list, storyboard |
| TV show | Show bible, seasons and episodes (each with a script), arc board |
| Video | Two-column script, shots, titles, thumbnails, checklist |
| Comic | Script, page layouts from templates, reading direction |
| Card game | Designer with live preview, set list, keywords, balance |
| Board game | Components, rules, setup pictures, playtests |
| Video game | Design document, mechanics, areas, quests |
| Song and score | Lyrics, motifs, recordings |
| Poem | Verse, constraint notes, acrostic and syllable helpers |
| Puzzle | Clue chain, solve-order diagram |
| Art | Gallery with captions, credits and print sizes |
| Handbook | Chosen pages, always current, live preview |
| Website | Page tree with linked pages and notes |
| Map | Chosen map view |

## Taking it out

One layout engine turns blocks into pages. It is plain code with a measuring function, so page breaks can be tested, and the screenplay editor can show a page count. It feeds PDF; Word uses the same blocks. Used for manuscripts, scripts, handbooks, briefs and single pages.

## Style guide and reference sheets

The style guide is a page: palette, mood, lighting, prompt wording, what to avoid, examples. A reference sheet is a part of a character, world, ship or item: approved pictures, colors, features, notes. **Copy prompt** joins both. Briefs use both.

## Order

1. Schema, types, parts service, word counts, tests
2. Work store and API
3. Binder, scene editor, manuscript view, board, targets
4. Script editor and its modes
5. Lists, shots, cards, clues, arc board, picks, checklists
6. Layout engine, PDF and Word
7. Style guide, reference sheets, prompts, briefs
8. Sample data, API and browser tests, screenshots at three widths
