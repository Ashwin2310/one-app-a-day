# Quarrylight: Storyboard

**Story.** Mara has taken one weekend stained glass class and wants to make a round window for the landing.
Their paper sketch looks fine until the third piece snaps on the cutter, because it narrows to a sliver.
They open Quarrylight and see a finished rose window already throwing ruby and cobalt across a stone floor.
They repaint it, move a few pieces, and the cut check tells them which ones would break. One click repairs
them. They leave with a numbered pattern at true size, a shopping list of glass, and a picture of how the
landing will look at ten in the morning. (A *quarry* is the glazier's word for a small pane in a leaded light.)

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | A dark stone room. A lit window, visible light shafts, colour spilled across the floor. Controls on a pale light-table panel | Opens the page | The result is on screen before anything is asked of them |
| 2 | Daylight slider under the window | Drags it, or presses Play the day | Sun moves, shafts swing, colours slide over the floor and warm up at the ends of the day |
| 3 | Window shapes, layouts and glass palettes | Picks a different layout or palette | A complete new window appears, already checked for cutting |
| 4 | Eight glass swatches and four tools | Paints pieces, drags points | The window, floor light and cut list all update live; Mirror keeps both halves matched |
| 5 | Shrinking the window to 25 cm (or crowding points together) turns the cut check red | Presses Fix weak pieces | Seeds relax, and merge where they must, until every piece passes |
| 6 | Cutting pattern view: pale paper, numbered pieces, dimensions | Switches view | The picture becomes a plan that can be made |
| 7 | Cut list and export buttons | Downloads the pattern SVG | Aha: the window they were playing with can be printed and built |

## Main screen wireframe

```
+--------------------------------------------------------+---------------------+
| [Room | Cutting pattern]                               | Quarrylight         |
|                    .-''''-.                            | Window  O n ^ []    |
|                   / glass  \                           |  Width [50] cm      |
|                   \        /                           | Layout  chips       |
|                    '-.  .-'  \  \  shafts              |  Pieces ---o----    |
|  wall                          \  \                    | Glass   palettes    |
|----------------------------------------------- floor --| Cut check  OK / fix |
|                     colour pools on stone              | Cut list  table     |
+--------------------------------------------------------| Export  buttons     |
| Paint Move Add Remove | Mirror | Undo Redo | swatches  |                     |
| Daylight 10:30 -------o--------------- [Play the day]  |                     |
+--------------------------------------------------------+---------------------+
```

At 360px the stage comes first, then tools, swatches and daylight, then the panel as one column.

## Visual direction

- Two materials. The room: near-black stone `#14151A`, `#23242B`, lit only by the glass.
  The bench: light-table white-green `#E6ECE8`, card `#F5F8F6`, ink `#1B2328`, lead `#56626A`,
  cobalt action `#1D3FA8`, warning `#B3261E`.
- Type: the Gill Sans / Optima family of system humanist sans faces, tabular figures for measurements.
- Motion only where light moves: the day playing. No decorative animation. Controls respond at once.

## Data and logic

- State: `{shape, layout, pieces, loose, rng, palette, glass[8], seeds[{x,y,g}], widthCm, minMm, joint, time, mirror}`.
  Updates return a new object; undo and redo hold earlier ones.
- `voronoi(seeds, frame)`: each cell is the frame clipped by bisectors to its nearest seeds, stopping once a
  seed is more than twice as far away as the cell's furthest corner.
- `measure(cell)`: area, narrowest width, sharpest angle. `repair(state)`: relax flagged cells, merge as a last resort.
- `drawRoom`: stone, shafts (window slices at increasing depth), floor (one traced glass row per pixel row), glass.
- `patternSvg`: cells inset by half the seam gap, numbered, in millimetres, with a 100 mm check bar.

## Edge cases

- Empty or invalid width: kept within 10 to 200 cm, and the field returns to the last good value.
- Too many or too few pieces: adding stops at 240, removing stops at 3, with a message.
- A point dragged outside the frame is held at the edge; points cannot sit on top of each other.
- Broken share link or saved data: ignored, with the default window shown and a message.
- Replacing an edited window by changing layout can be undone.
- Keyboard: focus the window, arrows move between pieces, Enter applies the tool, Shift+arrows nudge, Delete
  removes, 1 to 8 pick glass, Ctrl/Cmd+Z undoes.
- Mobile: taps paint, the page still scrolls over the window except in Move.

## Definition of done

- [x] First load shows a lit window with light on the floor and no weak pieces.
- [x] All four shapes and five layouts work together, and each passes the cut check when generated.
- [x] Paint, Move, Add, Remove, Mirror, Undo and Redo work by pointer and by keyboard.
- [x] Daylight slider and Play the day move shafts and floor light.
- [x] Shrinking the window or crowding points together triggers flags, and Fix weak pieces clears them.
- [x] Cutting pattern view and SVG show numbered pieces at true size with the seam allowance.
- [x] Cut list totals match the window's area.
- [x] Share link restores the same window; a bad link does not break the page.
- [x] No horizontal scroll at 360px; visible focus; no console errors.
