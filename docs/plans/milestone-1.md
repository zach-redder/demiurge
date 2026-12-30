# Milestone 1: Foundation

Goal: a usable, connected wiki. The owner can start writing for real when this is done.

## Data

Everything hangs off `entries` and `links`. All tables use UUIDs, `timestamptz` and soft delete, with no foreign keys.

| Table | Holds |
| --- | --- |
| `universes` | One row for now. Every world table carries `universe_id`, so a second universe needs no migration |
| `entry_types`, `type_fields` | Types and their fields, as data. A field has a kind (text, long text, number, date, choice, yes/no, one link, many links, image, color) and can be secret |
| `entries` | Title, aliases, summary, body (Tiptap JSON), plain text of the body, field values, author notes, canon status, color, icon, image, pin, version number, search index |
| `relation_types` | A name for each direction |
| `links` | Source, target, relation, where it came from (mention, field, by hand), field, sentences, note |
| `tags`, `entry_tags` | Tags |
| `revisions` | A full snapshot for every content save, including link fields |
| `assets`, `asset_uses` | File facts and credits, and where each file is used |
| `flags` | Kind, note and the exact spot |
| `saved_views` | Named filters, optionally pinned |
| `import_batches` | So an import can be undone as one |

### How links work

- **`[[` mentions** are nodes in the body that hold the target's id, never its name, so renaming breaks nothing. Every save compares the body's mentions with the `links` rows and fixes the difference in the same transaction. Each row keeps the sentences the mention sits in.
- **Link fields** (such as Homeworld) store nothing in the entry. Their value *is* the set of `links` rows for that field.
- **Backlinks** are the same rows read from the other end, using the relation's opposite name. They are indexed by target.
- A trashed entry keeps its rows; they are hidden until it is restored.

### Never losing work

- Each save sends the version it started from. If the entry changed elsewhere, the save is refused and the page says so; nothing is overwritten silently.
- Unsaved text is also kept in the browser until the server confirms, and offered back after a crash.
- Every content save writes a revision. Restoring one writes a new revision, so a restore can be undone too.
- Trash keeps items for 30 days.

## Files

One storage interface with two drivers: private Vercel Blob when it is connected, a local folder otherwise. Files are only served through the owner check.

## Screens

Entry page, section and type lists, search with filters and saved views, Inbox, capture box, Home, Media library, Graph, Flags, Trash, History, Import, Export, Settings (types, fields, relations).

## Order

1. Schema, starting types, entry and link services, tests
2. Entry page: title, fields, links, backlinks, autosave
3. Editor: `[[`, `/`, embeds, focus mode, flags
4. Lists, search, palette, saved views, capture, Inbox
5. Media, history, trash, Home
6. Import, export
7. Graph
8. Verification: unit, database, API and browser tests, screenshots at three widths

## Left for later

Eras and dated ranges on entries (Milestone 2), map objects and map flags (Milestone 3), nightly backups (Milestone 6).
