# Milestone 5: Worlds and 2D maps

Goal: a world's page gathers everything about the place, any place can have hand-made maps, and families, relationships and languages get views of their own.

## Data

| Change | Why |
| --- | --- |
| Type `chart` ("Map"), with the fact *Shows* (relation `map_of`) | A map is a page: it has history, trash, tags and links. One place can have many |
| `entries.drawing` (JSON) | The whole drawing, saved with the page. Autosave, history, restore and conflict checks need no new code. Lists never read it |
| Link origin `pin` (relation `shows`) | A pin on a drawing is a connection, so it is a row. Rebuilt from the drawing on each save, as mentions are from text |
| Types `word` and `phrase`, parts of a language | A word can be linked in any text with `[[`, and its meaning shows on hover |
| Relations `map_of`, `comes_from`, `heir_to` | Maps of places, roots of words, heirs |
| Pick slot `gallery`, already there from Milestone 4 | A gallery on places and characters |

## 2D map maker

SVG, not a canvas library: one drawing function serves the editor, thumbnails, the page and the exported file; text follows curves natively; it can be tested without a screen.

- **Ground:** ink and texture, or an uploaded picture.
- **Layers** hold items: areas, lines, symbols, labels, pins, pictures. Show, hide, lock, rename, reorder, fade.
- **Tools:** select, area, freehand area, line, freehand line, symbol, label, pin, picture, hand.
- **Select:** move, reshape points, turn, resize, copy, group select, arrow keys.
- **Undo** for every step in the session; history for older versions.
- **Kinds:** world, region, city, interior, deck plan. A kind sets the starting layers, ground, grid and which symbols come first.
- **Export:** PNG up to 8192 px and SVG, with fonts and pictures inside the file.

Inks and textures are tokens. The owner can also use any color of their own.

## World pages

For types with layout `world`: 3D view of the world and what orbits it, maps with thumbnails, gathered lists by type (including what is on its moons and in its cities), gallery.

## People

- **Relationships** on a character: the people around them, how each is connected, and the ties between those people. Follows a year.
- **Family tree** on a character, house or family: parents above children, partners side by side, births and deaths, who led when, heirs. Follows a year.

Both are drawn from the same links the rest of the site uses, and both can add to them.

## Languages

A workspace with a lexicon (sortable, searchable, add many at once by pasting) and a phrasebook.

## Order

1. Data, geometry and family layout, with tests
2. Map maker, map pages, export
3. World pages
4. Relationships and family trees
5. Languages
6. Browser and API tests, accessibility, three widths, speed with a large drawing
