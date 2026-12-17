# Signalnook: Storyboard

**Story.** Noor works from the study at the far end of a brick flat. The router sits where the installer left it, on the floor by the front door, and Noor's video calls freeze twice a day. A mesh kit is in the shopping basket. Before paying, Noor opens Signalnook, sees the signal drawn like light leaking through a dark home, and learns that a longer cable and a few metres' move give the study what it needs. Noor empties the basket and moves the router.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | A furnished flat at night, lit by its router; the far study is dark. A headline says what to do about it | Opens the page | The problem and the answer are visible before any input |
| 2 | A line from router to study with each wall marked, and a bar listing what air, brick and doors took | Points anywhere on the plan | The map stops being magic: every lost dB has a cause |
| 3 | Three rows: where it is now, best spot for one router, best spot plus a node, each with a score | Compares them | Answers "move it or buy something?" |
| 4 | The router glides along the plan and light reaches the study | Presses "Move it" | The aha moment; device rows turn from short to enough |
| 5 | The plan recoloured by how good each router position would be, with out-of-reach spots dimmed | Chooses "Best spots" | Shows the search was exhaustive, and where second-best lies |
| 6 | Band, cable and wall controls | Shortens the cable or switches band | The recommendation changes live with real constraints |
| 7 | A blank plan with a grid | Draws walls, places devices | It becomes the user's own home |
| 8 | Own plan, solved | Copies a link or saves a PNG | The result can be shown to a landlord or housemate |

## Main screen wireframe

```
+------------------------------------------------------------------------------+
| Signalnook            [Two-bed flat v]  Undo Redo   Copy link   Save PNG     |
+---------------------------------------------------+--------------------------+
| Move the router 5 m and every device has enough   | Where it is now    52 ## |
| signal. Best spot: Hall, 6 m of cable.            | One router, best   85 ###|
| [Move][Draw][Device][Room][Erase]  Signal|Spots   |              [Move it]   |
| options for the tool or the selected item         | Router + node      96 ###|
| +-----------------------------------------------+ |              [Add it]    |
| |  night plan, glowing signal, walls, pins      | | Devices                  |
| |                                               | |  Work laptop  -71  short |
| |                                               | |  TV           -55  ok    |
| +-----------------------------------------------+ | Limits                   |
| Work laptop: [air 24][brick 10][door 4] = -71 dBm |  band / cable / wall     |
+---------------------------------------------------+--------------------------+
```

At 360px everything is one column: headline, tools, plan, breakdown, choices, devices, limits. Pin names hide, pins stay large enough to touch.

## Visual direction

Signal as light in a dark house. The plan is the only dark, saturated area; everything around it stays quiet.

- **Palette:** page `#ECEAF1`, panel `#F8F7FB`, ink `#23132E`, muted `#675A72`, action `#B8321F`. Signal ramp from dead to strong: `#160B22`, `#3B1650`, `#7D1F62`, `#C23B55`, `#F07A3C`, `#FFC04D`, `#FFF1B8`. The Best spots map uses a green ramp so the two maps are never confused.
- **Typography:** geometric system sans (Futura, Century Gothic, Avenir Next) for the name, headline and scores; system sans for controls.
- **Motion and feel:** one signature move, the router gliding while its light sweeps the rooms. A slow ring pulses from the router. Both are off under reduced motion.

## Data and logic

- **State (immutable):** `{w, h, segs:[{id,x1,y1,x2,y2,m}], devices:[{id,name,kind,x,y}], rooms:[{id,name,x,y}], router, node, socket, band, cable, wallOnly}` in metres.
- **Key functions:** `cutOpenings`, `geometry` (indoor mask, rooms, cable distances), `trace` (signal and what it crossed), `scoreOf`, `runSearch`, `headline`.
- **Technique:** log-distance path loss plus a loss per wall crossed. Flood fill for indoors and rooms, Dijkstra for cable, then exhaustive search over router spots, a 50 cm sweep of router and node pairs, and a fine-grid polish of the best pair. The best single spot is always included in the pair search.

## Edge cases

- **Empty input:** a blank plan treats the whole sheet as floor and invites the user to draw; no devices means coverage alone is scored.
- **Walls with a gap:** nothing counts as indoors, so the whole sheet is used and a note says to close the gap.
- **Huge input:** limits of 120 walls, 16 devices and 16 room names; the search grid coarsens on large floors.
- **Invalid input:** shared links and saved data are checked field by field; anything broken falls back to the example.
- **No allowed spot:** the row says so and suggests a longer cable.
- **Reset:** choosing a plan replaces the current one and can be undone.
- **Mobile:** the page still scrolls over the plan in Move mode; pins drag.
- **Keyboard only:** pins are focusable and move with arrows; the plan has a keyboard cursor for drawing, placing and erasing.

## Definition of done

- [x] First load shows the lit flat, a specific headline and three scored choices within 2 seconds
- [x] Moving the router in the example gives every device enough signal without a node
- [x] Dragging anything updates map, scores and devices live
- [x] Every point can be explained by its air and wall losses, and they add up
- [x] Suggested spots never exceed the cable length or the wall rule
- [x] Node option is never worse than the one-router option when a link is possible
- [x] Walls, doors, windows, devices and room names can be added, changed, deleted and undone
- [x] Share link and reload restore the same plan; damaged links do not break the page
- [x] No horizontal scroll at 360px; works by keyboard; respects reduced motion
