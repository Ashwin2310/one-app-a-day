# Marblewake: Storyboard

**Story.** Ines binds books at her kitchen table. She has a commission due: a quarter-bound notebook that needs marbled sides in the client's green and rust. Her last attempt at real marbling took an afternoon and ended with a muddy tray, and the scans she finds online are the wrong colours and go soft when enlarged. She opens Marblewake and a finished combed sheet is already floating in the tray. She swaps the inks, drags a comb across it, decides the very first pull was too wide, and simply changes it. Ten minutes later she has a vector file at the exact size she needs, and a picture of it on a book to send to the client.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a richly combed sheet fills the tray, with its recipe on the right and the same paper already wrapped on a book, an envelope and a phone below | Looks | Says "marbled paper, made here" without a word of explanation |
| 2 | Patterns strip of seven live thumbnails under the tray | Clicks "Nonpareil" | The sheet changes and the recipe lists the real steps a marbler would take |
| 3 | Tray replays: drops land and push each other, then combs pull through | Presses Replay | Shows how a pattern is actually built |
| 4 | Comb tool active, tine guides follow the pointer | Drags across the tray | Ink follows the comb live; the drag sets direction and length |
| 5 | Recipe step 2 highlighted, its sliders loaded in the tool panel | Moves "Tine spacing" | The aha moment: an early pull changes and every later one is recalculated on top |
| 6 | Ink shelf with five inks, a bath colour and eight ink sets | Picks "Kelp", then edits one ink | The sheet, thumbnails and previews recolour at once; the pattern is untouched |
| 7 | Export buttons in the header | Clicks SVG | A crisp, small vector file downloads and a message confirms its size |

## Main screen wireframe

```
+----------------------------------------------------------------------------------+
| Marblewake                      [Undo][Redo]   [Copy link] [SVG] [PNG size v][PNG]|
+---------------+------------------------------------------------+-----------------+
| TOOLS         |  +------------------------------------------+  | INKS            |
| [Drop][Sprnkl]|  |                                          |  | (o)(o)(o)(o)(o) |
| [Comb][Wave]  |  |              marbling tray               |  | bath [ ]  sets v|
| [Swirl][Styl.]|  |                                          |  +-----------------+
| spacing ---o- |  |                                          |  | RECIPE          |
| pull    --o-- |  +------------------------------------------+  | 1 Sprinkle 190  |
| angle   o---- |  [Replay]  timeline o--------o   sheet [3:2 v]  | 2 Comb ...   x  |
| [Pull comb]   |  PATTERNS [thumb][thumb][thumb][thumb]...      | 3 Comb ...   x  |
+---------------+------------------------------------------------+-----------------+
|  ON PAPER:   [ quarter-bound book ]   [ lined envelope ]   [ phone wallpaper ]    |
+----------------------------------------------------------------------------------+
```

At 360px everything stacks: tray, timeline, tools, patterns (sideways scrolling strip), inks, recipe, previews, all full width.

## Visual direction

- Palette: daylight on a workbench. Page `#CBD4D1`, panels `#EDF1EF`, ink `#14211E`, muted `#4C5A56`,
  lines `#B3BFBB`, zinc tray rim `#2B3835`, action vermilion `#A92C19`. Neutral and cool, so the sheet is the only loud thing on screen.
- Typography: a humanist sans, `Optima, Candara, "Gill Sans", "Noto Sans", sans-serif`, in sentence case;
  title 30 px, section heads 16 px, controls 14 px, tabular numbers for values.
- Motion and feel: motion happens only in the ink. Pulls ease in and out during replay; the interface stays still.
  With `prefers-reduced-motion`, replay steps through finished stages instead of animating.

## Data and logic

State, replaced immutably and saved to `localStorage["marblewake.v1"]`:

```
{ sheet: 'landscape' | 'square' | 'portrait',
  bath: '#hex', inks: ['#hex' x5],
  ops: [ {t:'drop', x,y,r,ink,rings} | {t:'sprinkle', n,size,seed,ink}
       | {t:'comb', x,y,angle,pull,space,tip,back} | {t:'wave', x,y,angle,pull,space}
       | {t:'swirl', x,y,r,twist,grid} | {t:'stylus', tip, pts:[x,y,...]} ] }
```

- Coordinates start at the tray centre, so changing the sheet shape crops or extends the same design.
- `applyOp(shapes, op, amount)` returns new outlines; `amount` from 0 to 1 drives live drags and replay.
- `warp(shapes, map, knot)` maps every point, splits any edge that becomes longer than the limit, and adds points on tine lines.
- `shapesAt(i)` returns the cached result after i steps and recalculates only from the first changed step.
- Formulas: drop `C + (P-C) * sqrt(1 + r²/d²)`; comb shift `pull * exp(-distance to tine / tip)`;
  wave shift `pull * sin(2*pi*n / space)`; swirl angle `twist * (1 - (d/r)²)²`; stylus follows the curl of a Gaussian stream function.
- Export: Douglas-Peucker simplification, relative integer path data, one group per sheet.

## Edge cases

- Empty tray: shows a short hint on the sheet, exports still work (plain bath colour), Replay is disabled.
- Huge input: the recipe is capped at 60 steps; the edge limit loosens as outlines grow, so a busy sheet stays responsive.
- Invalid input: a damaged link or saved state is rejected field by field and the app falls back to the starting sheet with a message.
- Reset: "Clear tray" empties the recipe and can be undone.
- Mobile: touch drags work on the tray and do not scroll the page; everything else scrolls normally.
- Keyboard only: the tray takes focus, arrow keys move the tool, Enter applies it with the slider settings; Ctrl/Cmd+Z and Shift+Z undo and redo.

## Definition of done

- [x] First load shows a finished sheet, a filled recipe and three previews, with no interaction.
- [x] All six tools work by pointer, by button and by keyboard.
- [x] Seven patterns load and have live thumbnails in the current inks.
- [x] Any step can be selected, retuned and deleted, with later steps recalculated.
- [x] Timeline scrubs and Replay animates; reduced motion is respected.
- [x] Inks, bath and ink sets recolour without changing the pattern.
- [x] SVG, PNG and link exports work; an opened link rebuilds the same sheet.
- [x] Undo, redo, clear and saved state work.
- [x] No horizontal scroll at 360px, visible focus, no console errors.
