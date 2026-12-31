# Milestone 7: Feel

Asked for by the owner on 2026-12-31: six additions that make the site feel better to write and think in. No new AI features and no new costs.

## 1. Focus mode for writing
- `F9`, `Ctrl Shift F`, the button on the page or the palette. `Esc` leaves.
- The sidebar, top bar, facts, cover and buttons go. What's left is the title, the text and, in one corner, whether it's saved and the way out. Those fade while typing and come back when the mouse moves. A saving problem always shows.
- The line being written stays in the middle while typing. A click never moves the page, so selecting with the mouse stays steady.
- Other paragraphs dim to half. They keep enough contrast to be read.
- Stars at the far left and right only, never behind words, and none on a phone.

## 2. Read aloud
- `Alt R`, the button on the page or workspace, the palette, or *Read from here* on a selection.
- The browser's own voices, sentence by sentence. The sentence being read is marked and followed. Pause, back, forward, speed and voice; both choices are remembered in this browser.
- Voices on this computer come first. Voices that send the text to a company's servers say so, and are never chosen for the owner.
- Goes on to the next scene when a whole manuscript is open. Stops when the page is left.

## 3. Pages with a face
- Any page can have a wide cover, with its height in the frame adjustable. The page's glow takes the picture's main color.
- The color is found once, in the browser, when the picture is chosen, and stored with the cover. It is always light enough to read on every surface.

## 4. Continue
- First on Home: the text last written in, its last lines up to where the writing stopped, and one button that opens it with the caret in that place.
- The server works out the place from each save, so it also works from another device. Hidden while presenting.

## 5. Travel
- Cards show the page's picture. Opening one grows its picture (or its type mark) into its place on the page. The title is there at once, while the rest loads.
- 250 ms, nothing under reduced motion, never in the way of a click.

## 6. Idea boards
- A new kind of page, in the Workshop. An open canvas for pages, pictures and notes, moved freely, with lines between them.
- A drawn line is only an idea: it lives on the board. *Make it real* turns it into a row in the links table, and the board then shows the real connection. Connections that already exist between pages on the board are shown too.
- Double-click writes a note; `N`, `P`, `I` and `L` add a note, page, picture or line. A note can become a page and keeps its lines. Pictures, text and links to pages can be dropped or pasted in, and cards can be copied to another board.
- Saved, undone, kept in history, exported and backed up like everything else. Hidden while presenting, like the Inbox.

## Checks
Unit tests for sentences, tint, where writing stopped, and board changes. Database tests for covers, boards, links, revisions, export and the presenting views. Browser tests for each feature, on a phone, with reduced motion, by keyboard, and with an accessibility scan.
