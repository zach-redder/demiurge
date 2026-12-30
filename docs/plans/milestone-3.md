# Milestone 3: The 3D universe map

Goal: a thick ball of space the owner can fly through, build by hand, filter into charts, and play through time.

## How map objects relate to entries

An entry says what something **is**. A map object says only **where it sits and how it looks**, and always points at one entry.

| The map does | What is written |
| --- | --- |
| Put a moon in orbit around a world | Placement on the object, and the page's "Orbits" fact (a link) |
| Attach a gate to a world | Placement, and a "located in" link |
| Draw a path between places | Points on the object, and the path page's "Joins" fact |
| Add a member to a region | Only the link. A region's cloud is worked out from what is located in it |
| Add a stop to a journey | A link from the journey to the place, with dates |

- Taking an object off the map leaves its page alone.
- Moving a page to the trash asks what to do with its place: take it off the map too (it returns if the page is restored), or give the place to another page.
- Things that orbited or were attached to something that goes keep their position.

## Data

| Change | Holds |
| --- | --- |
| `map_objects` | entry, shape (body, region, path), position, parent and orbit, look, points, blobs, path style, custom layers, the view it belongs to, and how it looks after each state change |
| `map_styles` | The owner's path styles. Starting presets come with the universe, like entry types do |
| `map_layers` | Custom layers |
| `map_views` | Hidden layers and objects, label overrides, tint, which ships show, camera |
| `universes.map` (JSON) | Orientation guides and named stops |
| `entry_types.map_look` (JSON) | Each type's default 3D look |
| Link origin `stop` | A journey's stops: place, arrival, departure |
| New type **Journey**, new facts on **Line** | Who travels; days for each leg, days between departures, ships on the line |

## Scene

One three.js scene managed by a class (`components/map/scene.ts`), wrapped in one React component. React draws the panels; it never re-renders on a frame.

- **Bodies**: instanced meshes per shape (sphere, station, gate, ship hulls, ring, disk), so thousands of objects are a few draw calls. Worlds are shaded by a small noise shader; an image can be used instead.
- **Glow** and **stars**: one point cloud each, additive.
- **Regions, nebulae, belts, debris, comets, custom clouds**: a point cloud each; a region can be a glowing hull instead.
- **Paths**: ribbons in one buffer per style, with soft edges, dashes, flow and a travelling marker in the shader.
- **Labels**: a fixed pool of HTML labels, given each frame to the most important objects that are close enough and don't collide.
- **Picking**: nearest object on the screen, with a generous reach for fingers. No ray tests against meshes.
- **Camera**: `camera-controls`. The flat chart is the same scene seen from straight above without perspective.

It draws only when something changed or something is moving, and stops when the tab is hidden. Reduced motion stills orbits, flow and flights.

## Editing

- **Build** turns on tools: place, draw a path, sculpt a region, move. Every number can also be typed, so nothing needs a mouse.
- Placing and moving happen on a level plane; the plane's height is a control, and it can be switched off to place at the depth in view. Selected objects have a handle for height.
- Changes save by themselves through one queue that retries, keeps what couldn't be sent on this computer, and shows its state like pages do. Undo and redo cover the session.

## Time

- The scrubber shares its position with the Timeline. "All of time" shows everything.
- An object is there when its page says it exists. After a state change it takes the look, name or place the owner gave that change.
- A journey's traveller is where its dated stops put it, following drawn paths between them when the places are joined by some. A journey page can also have its own drawn path, which draws itself between its dates.
- Ships on a line follow its schedule.

## Order of work

1. Pure logic with tests: placement, orbits, curves, regions, visibility, time, routes, schedules.
2. Schema, service, `/api/map`, export, purge, with database and API tests.
3. Scene and viewer: sky, bodies, labels, picking, flying, cards, list, flat chart, picture export.
4. Building: place, move, orbit, attach, regions, phenomena, paths and styles.
5. Layers, views, overlays, guides.
6. Scrubber, state looks, journeys, lines, ships.
7. Flags on objects, mini-map on pages, the trash question.
8. A sample map in the invented world; browser tests, speed with 3,000 objects, screenshots, accessibility.
