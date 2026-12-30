# Milestone 6: Assistant and polish

Approved in advance on 2026-12-30, together with four ideas of the owner's: a name generator, an editor inside the pages, awareness of earlier works, and anything small that helps them make connections. The rule for all of it: **the assistant helps the owner's own creativity. It never writes the story, and nothing changes without a click.**

## 1. The editor (the centre of this milestone)

It lives in the text itself, on every page and in every workspace, not in a chat.

| Mode | What happens |
| --- | --- |
| **Writing** (the default) | Nothing is marked, nothing is sent. For drafting and brainstorming |
| **Editing** | Notes are marked in the text. Spelling and grammar are checked a few seconds after a paragraph changes. The deeper read runs when asked |

- One switch in the header, `Alt E` and the palette. The site remembers it.
- **Notes** are marks in the text with a small card: what it is, why, a suggested change where there is one, and links to the pages it rests on. *Apply* puts the change in the text like typing, so it can be undone. *Dismiss* is for good: the same note on the same words doesn't return.
- **Kinds:** Spelling and grammar; Contradiction; Not introduced yet; Already explained; Could be cut; Voice; Unclear.
- **The deeper read** covers a selection, a scene, a page or a whole piece, scene by scene, with the likely cost shown first.
- Notes are drawn over the text and never saved in it.

### How it knows the world
1. **The pages named in the text:** summary, facts, dates, ages, connections, rules.
2. **Story memory:** for each scene, a short record of what happens, who learns what, what is introduced or explained, and how people change. Made by the small, cheap model once per version of a scene. This is what lets it know an arc from book one while reading book three.
3. **Threads and reveals:** what readers have been told by this point in release order.

## 2. Ask, summaries, ideas, proposals
- **Ask your world:** Claude looks things up with read-only tools (search, open a page, story memory) and answers with links to the pages it used. It says so when the world has no answer.
- **Story so far:** a page's arc, a piece or a thread, summed up.
- **Ways this could go:** questions and options that rest on threads left open. Never prose to paste.
- **Proposals:** pages worth making from new names in a text. Accept, edit or discard each.

## 3. Names
- **Free and instant:** learns from the names already given to pages of a type, from a language's words, and from sample names typed in. Also joins words of a language and says what the name means.
- Says when a name is taken or very close to another.
- **With Claude, on request:** names with a reason, in the same conventions.
- One click makes the page or copies the name.

## 4. Small things that cost nothing
- **Names not linked yet:** pages named in a text without a link, linked in one click.
- **A question about this page:** asks about something the page doesn't say. The answer goes to the Inbox, linked to the page.
- **Two pages that have never met**, on Home: what connects them?

## 5. Costs
- Claude Opus 5.6 for reading and answers (Sonnet 5.6 can be chosen in Settings), Haiku 5.5 for spelling and story memory.
- Every use is recorded with its cost, without any of the text. A monthly limit stops requests before they are sent. It starts at $10.
- Without a key, everything that doesn't need Claude works, and the rest says how to set it up.

## 6. Presentation mode
One switch, kept in a cookie so the server knows before it answers. While it's on:
- The database itself hides things: a second connection reads through views that leave out author notes, secret facts, flags, history, and pages hidden by a reveal that isn't out yet. Search, map, graph, timelines and the assistant all read through them, so none can forget.
- That connection is read-only, so a page missing its secrets can never be saved over the real one.

## 7. Backups
- A route with its own secret writes a full export to storage each night and keeps the last 30. Settings lists them, with *Back up now*.
- A restore command fills an empty database from a backup. Every backup is read back and compared; a test restores one completely.

## 8. Speed and accessibility
- Measure page loads, a long manuscript, a very long single text, and a map with thousands of objects. Fix what's slow.
- Keyboard, focus, contrast, reduced motion, and automated checks on every new screen.

## Order
Names and free tools; Claude client, limits and a stand-in for tests; story memory and the editor; the other assistant tools; presentation mode; backups; speed and accessibility.

## Testing
Unit and database tests for each part. Browser and API tests against a local stand-in for Claude's API, since this computer has no key. So **what Claude really answers can't be tested here**; what's sent, limited, stored, shown and applied can.
