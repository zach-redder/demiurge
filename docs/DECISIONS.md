# Decision log

Record every significant decision: date, decision, why. Newest first.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-29 | Better Auth instead of Auth.js (owner's choice) | Auth.js is now part of Better Auth, whose docs recommend Better Auth for new projects; Auth.js v5 is still beta |
| 2026-12-29 | Cinzel for short names, Literata for titles over 24 characters and headings in documents (owner's choice) | Cinzel has no lowercase, so long titles read as walls of capitals |
| 2026-12-29 | Tailwind's default theme is cleared and lint fails on values outside src/styles/tokens.css | Keeps "design tokens only" true without relying on memory |
| 2026-12-29 | Own components on Radix primitives, not shadcn/ui; Phosphor icons; CSS for animation, no Framer Motion yet | No second theme to override; entry types need a large icon set; nothing so far needs an animation library |
| 2026-12-29 | Next.js Cache Components on | Becomes standard in the next major version, and keeps a page's state when navigating away |
| 2026-12-29 | npm, TypeScript 5.9 and happy-dom | pnpm isn't installed; Next.js scaffolds TypeScript 5; current jsdom needs a newer Node than 22.15 |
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
| 2026-12-29 | One light source: lit top edges, entries glow in their own color, nebula behind openings only | The first sheet was orderly but flat. The owner asked for an otherworldly feel that is still modern and solid to use |
| 2026-12-29 | Local Postgres runs from the installed PostgreSQL programs in its own folder and port, not Docker | Docker Desktop does not work on the owner's computer; a separate cluster leaves other databases alone |
| 2026-12-29 | The GitHub repository stays public for now | The owner's choice, made knowing that `references/` is in it |
| 2026-12-30 | The proxy checks the session in the database, not just that a cookie exists | A forged cookie would otherwise tell real addresses from made-up ones |
| 2026-12-30 | Sign-in links always go to the address in the settings, never to the one typed, and are sent after the response | Nothing typed on the page can redirect a link, and response time gives nothing away |
| 2026-12-30 | Milestones 1 to 5 are built without approval stops: plan, build, test, then the next. Milestone 6 waits | The owner's instruction |
| 2026-12-30 | Hosting (Vercel, Neon, Blob, Google, Resend) is connected later | It needs the owner's accounts and secrets; nothing in Milestones 1 to 5 depends on it |
| 2026-12-30 | Autosave goes through a plain route with a version number, not a server action | Actions run one at a time and can't finish while a page closes; the version stops two tabs from overwriting each other |
| 2026-12-30 | Unsaved work is also kept in the browser until the server accepts it | A dropped connection or closed tab shouldn't cost a sentence. This is a safety net, not offline editing |
| 2026-12-30 | The full export leaves out the sign-in tables | They hold sessions, not the world, and would be a risk in a file that gets copied around |
| 2026-12-30 | No underline in the editor | Links are underlined; two meanings for one mark is confusing |
| 2026-12-30 | Errors are logged without the values that caused them | Database errors quote what was being saved, which is the owner's writing |
| 2026-12-30 | Uploads go through the site for now; large files need direct uploads to Blob once hosted | Vercel refuses requests over 4.5 MB; locally there is no such limit |
| 2026-12-30 | Browser tests use their own database, emptied before each run and filled with the invented world | Every run starts the same, and no other data can be touched |
| 2026-12-30 | World dates are stored on the page itself, as part of its content | Autosave, history and restore cover them without extra work |
| 2026-12-30 | A beat is a link from a thread or reveal to a piece, not a table of its own | Backlinks and the graph know about it, and there is one model for connections |
| 2026-12-30 | Each era is an Era page; the calendar only holds order, length and how years count | Eras can be written about and linked. Changing a length moves every later date |
| 2026-12-30 | Facts the timelines read (medium, stage, release date, phase) have a fixed handle; they can be renamed but not removed | Renaming a fact must not break a timeline |
| 2026-12-30 | New starting types and facts are added to an existing universe once, by version | Existing universes gain them without undoing the owner’s changes |
| 2026-12-30 | Release dates can be a year, season, month or day; rough ones are ordered by their middle | Plans are vague at first, and a card should stand where its date is |
| 2026-12-30 | Slate titles use treatments built from the existing fonts and accents | The look of a poster without new fonts or uploaded logos |
| 2026-12-30 | The crossing between phases when presenting takes 1200 ms, outside the 150 to 250 ms rule | It is a show, not a control. It never blocks a key press and is off with reduced motion |
| 2026-12-30 | Printing swaps the color tokens for dark ink on white | Briefs get printed; a dark page wastes ink and reads badly |
| 2026-12-30 | The map uses three.js and camera-controls directly, not react-three-fiber and drei | Thousands of objects are drawn in a few batches from one plain scene; a React component per object would add work to every frame |
| 2026-12-30 | Changes on the map have undo and soft delete, but no revisions | Placement is not writing. Undo covers the session, and removed objects can be put back |
| 2026-12-30 | A journey is a page, and its stops are links to places with dates | Backlinks show who called where, and the map and the page edit the same stops |
| 2026-12-30 | What an object moves with is stored with its place, and the matching fact is linked on the page. Taking the object off leaves the page alone | The map should fill in facts, never erase them |
| 2026-12-30 | Trashing a page takes it off the map or hands its place to another page; merging hands the place over unless the target has one | A place on the map should not vanish without a word |
| 2026-12-30 | Retired pages are hidden on the map until asked for | The map shows the world as it stands |
| 2026-12-30 | The names of the starting path styles come from the spec | They are the owner's own list there; they are data and can be renamed or removed |
| 2026-12-30 | Chapters, scenes, drafts, cards, clues and other parts of a piece are entries, tied to it by part links | They get history, trash, search, links and beats like any page, with one way of saving |
| 2026-12-30 | A medium opens its workspace through data on the medium fact; a piece can choose another | New mediums can be added without code |
| 2026-12-30 | Pictures, recordings and pages chosen inside a workspace are links with a slot and an order | Nothing is copied, and the library knows where each file is used |
| 2026-12-30 | A script's word count is that of its last draft | Adding every draft together would count the same scene many times |
| 2026-12-30 | PDFs are laid out by our own small engine and drawn with pdfkit; Word files use docx; pictures go through sharp | Scripts need exact page rules (55 lines, MORE and CONT’D), and the page count while writing uses the same engine |
| 2026-12-30 | Literata and Courier Prime are kept in the repo as TrueType files, with their licenses | PDFs must embed fonts, and pdfkit can't cut down the web versions |
| 2026-12-30 | Exports leave secret facts out unless asked, and never hold author notes | A file gets sent to people |
| 2026-12-30 | The oldest style guide page is the world's style guide. Reference sheets are parts of the page they describe | Prompts and briefs read both live, so they never go stale |
| 2026-12-30 | A prompt never holds a fact marked secret | It gets pasted into other companies' tools |
| 2026-12-30 | Once hosted, exports over 4.5 MB need to go through Blob | Vercel limits answers as well as uploads. Text alone stays far below it; many pictures may not |
| 2026-12-30 | 2D maps are SVG, not Konva | One drawing serves the editor, the page, thumbnails and exported files. Text follows curves by itself, and it can be tested without a screen |
| 2026-12-30 | A map is a page, and its whole drawing is saved with it | Autosave, history, restore, trash and conflict checks work as they do for any page |
| 2026-12-30 | Every save of a map keeps the whole drawing in history | History must be complete. A map of 1,500 items is about 257 KB, so long sessions on large maps make the database grow; thinning old versions would need the owner's say |
| 2026-12-30 | Pins on a map are links, rebuilt from the drawing on each save | A connection is always a row, so the page a pin stands for knows which maps show it |
| 2026-12-30 | Map inks and textures are design tokens; the owner can mix any other color for their own drawing | Maps look like one set, without limiting them |
| 2026-12-30 | What a world's page gathers is worked out from links when it opens, through its moons and cities | Nobody keeps a list, and nothing goes stale |
| 2026-12-30 | Parents, marriages, heirs and titles are ordinary links with dates; the tree and the relationship graph only draw them | One set of facts, so a year chosen on the tree agrees with the timeline |
| 2026-12-30 | Words and phrases are parts of a language | Each can be linked in text with its meaning on hover, and has history and trash. A pasted list is added in one request, all or nothing per 200 lines |
| 2026-12-30 | A lexicon settles its order when something is added, searched or sorted, not while typing | A word must not jump away while its name is being typed |
| 2026-12-30 | The assistant uses Claude's Messages API from our own server, not Anthropic's hosted agents | The world's text stays in our database, only what a question needs is sent, and there is no session to pay for or delete |
| 2026-12-30 | Claude Opus 5.6 reads and answers; Haiku 5.5 checks spelling and remembers scenes. Sonnet 5.6 can be chosen in Settings. A monthly limit, $10 to begin with, stops requests before they are sent | Good judgment where it matters, and small jobs cost next to nothing |
| 2026-12-30 | The editor marks text only while editing is on, and never rewrites by itself | It should help the owner's writing, not replace it, and stay out of the way while drafting |
| 2026-12-30 | Names are made without AI, from the names and languages already in the world. Claude can suggest more on request | It is free, instant and keeps to the owner's own conventions |
| 2026-12-30 | While presenting, the server reads through database views on a connection that can't write | What's hidden never leaves the database, so no screen, search or export can forget to hide it. A test compares every view with its table |
| 2026-12-30 | Pages read while presenting have a negative version, which no save accepts | A page missing its secrets can never be saved over the real one |
| 2026-12-30 | Writes are refused with 503 while presenting | Another open tab keeps its unsaved work and tries again, instead of dropping it |
| 2026-12-30 | The Inbox, flags, history, tasks, names, settings and other tools of the owner's are closed while presenting, and every edit control is hidden | Unsorted ideas can say anything, and a button that can't work shouldn't show |
| 2026-12-30 | A picture is hidden while presenting unless it is placed on a page an audience may see. A credit or a passing link doesn't count as a place | A portrait's credit must not give the character away |
| 2026-12-30 | Names of hidden pages typed as plain words are not hidden while presenting. Links are | The site can't tell a secret's name from any other word. Linking it is what makes it safe |
| 2026-12-30 | Nightly backups run as a private scheduled function on Vercel, not a public address with a password | Nothing on the internet can start it, and there is no secret to keep |
| 2026-12-30 | Every backup is read back and compared before the oldest is deleted; the newest 30 stay. A restore only fills an empty database, all or nothing | A backup nobody has read may not be one, and restoring must never cost work |
| 2026-12-30 | Closing any dialog returns the keyboard to where it was | Radix does this only for dialogs with their own button, and most of ours open from a shortcut or a menu |
| 2026-12-30 | Hosted on Vercel at demiurge-five.vercel.app, publishing main. Preview deployments are off | Previews would need their own database; without one they could only fail or touch the real world |
| 2026-12-30 | The database is Neon and files are in a private Vercel Blob store, both in the same region as the site and both for production only | Fast, on free plans, and nothing local can reach the real world by accident |
| 2026-12-30 | Sign-in emails go only from the hosted site. On this computer the link is always printed | Keys for the hosted site can sit in .env without changing local sign-in |
| 2026-12-31 | Focus mode dims other paragraphs to half and keeps stars at the far edges only, never behind words | Dimmed text must still be readable, and stars behind words get in the way of reading |
| 2026-12-31 | Reading aloud uses the browser's own voices. Voices on this computer come first; ones that send text to a company's servers are labelled and never picked automatically | Free, and the owner's unpublished text only leaves the computer by their own choice |
| 2026-12-31 | A cover's color is worked out once in the browser, at a fixed lightness, and stored with the cover | Every picture then gives a glow that stays readable, and pages don't have to wait for it |
| 2026-12-31 | Where the writing stopped is worked out on the server from each save, only for the owner's own edits. Pages written before this have no place yet | It works from any device, and a guess about old pages could be wrong |
| 2026-12-31 | An idea board is an entry whose cards and lines are stored as one drawing, with its pages also listed as links | Saving, history, trash, export and backups then work as for everything else |
| 2026-12-31 | A line drawn on a board is an idea and not a connection until the owner makes it real. It then becomes a row in the links table and leaves the board and its undo steps | The links table stays the only place for what is true, and an idea never stands beside the fact it became |
| 2026-12-31 | Idea boards are never shown to an audience, like the Inbox | They hold guesses and spoilers |
| 2026-12-31 | Maps and boards share one piece of code for saving, unsaved work and changes from another tab | Work must be equally safe in both, and one copy is easier to keep right |
| 2026-12-31 | Cards grow into pages with React's view transitions, 250 ms, off under reduced motion | The browser does the work, clicks are never blocked, and older browsers just open the page |
| 2026-12-31 | Any page holding a board with something on it is hidden from an audience, also after a merge or a change of type. Emptying the board shows the page again | A board's notes are part of the page's searchable text, so hiding only pages of the board type could show guesses |
| 2026-12-31 | At the owner's request, the map and saga slate from references/ were added to the live site once, as one import that can be undone. The loading script is not kept in the project | The owner wanted to see what a full universe looks like. One import means one Undo, and nothing world-specific stays in the code |
