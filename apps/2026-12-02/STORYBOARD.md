# Quiltmark: Storyboard

**Story.** Priya is a front-end developer shipping a launch page for a small coffee roaster. The hero feels flat and the brief says "something crafted, in our terracotta and cream". Stock pattern sites give her nearly-right presets in the wrong colours, and the one she likes shows a hairline seam every 200 pixels. She opens Quiltmark and sees a woven quilt of arcs already repeating with no seam. She clicks a few tiles to break a pattern she does not like, turns on Kaleidoscope, drops in the roaster's two hex codes, presses Copy CSS and pastes one line into her stylesheet. The hero now has an original, on-brand background, and it took four minutes.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a dark studio; the stage shows the Saltmarsh quilt of Arcs in navy and gold, surrounded by eight dimmed copies of itself; controls on the right | Looks | Impressive instantly; the ghosted repeats prove the tile is seamless |
| 2 | Hovering the bright centre square highlights a single tile | Clicks three tiles | Each tile turns 90 degrees and the lines re-route; the repeats update too |
| 3 | Motif row: Arcs, Ribbons, Diagonals, Triangles, Fans, Half-moons with tiny live icons | Picks Triangles | The same rotations redraw as a bold triangle quilt |
| 4 | Symmetry segmented control: None / Mirror / Kaleido / Checker | Picks Kaleido | One quadrant is mirrored four ways into a rug-like medallion |
| 5 | Palette: Background, Ink, Accent, Alt background plus presets chips | Sets terracotta and cream, accent slider to 20% | Every tile recolours live; the chosen preset chip deselects |
| 6 | Grid, Weight, Seed sliders and Surprise me | Presses Surprise me twice | A whole new motif, palette and seed each time, always seamless |
| 7 | Export panel: SVG, PNG 1x, PNG 3x, Copy CSS, plus a CSS preview box | Clicks Copy CSS | Success: a toast says "CSS copied (3.2 kB)"; the code box shows the rule ready to paste |

## Main screen wireframe

```
+--------------------------------------------------------------------------------------+
| QUILTMARK  seamless Truchet pattern studio        [Surprise me] [Reset]  [x] Repeats |
+-----------------------------------------------------------+--------------------------+
|                                                           | MOTIF                    |
|        . . . . . . . . . . . . . . . . . . . . .          | [Arcs][Ribb][Diag]       |
|        .  dim copy  .  dim copy  .  dim copy  .           | [Tri ][Fans][Moon]       |
|        . . . . . . +-----------+ . . . . . . . .          | SYMMETRY                 |
|        .  dim copy | ))((  )(( |  dim copy  .             | [None|Mirror|Kaleido|Chk]|
|        .           | ((  ))(( )|            .             | PALETTE  presets chips   |
|        . . . . . . +-----------+ . . . . . . . .          | Bg[] Ink[] Accent[] Alt[]|
|        .  dim copy  .  dim copy  .  dim copy  .           | Grid ----o--  Weight -o- |
|        . . . . . . . . . . . . . . . . . . . . .          | Accent % --o- Seed ---o- |
|   8 x 8 tiles  ·  seed 4211  ·  click a tile to turn it   | EXPORT                   |
|                                                           | [SVG][PNG 1x][PNG 3x]    |
|                                                           | [Copy CSS]  css preview  |
+-----------------------------------------------------------+--------------------------+
```

At 360px the header wraps, the stage comes first at full width (square), and the control panel stacks under it in a single column; nothing scrolls sideways.

## Visual direction

- Palette: studio `#101217`, panel `#181B22`, border `#272B35`, text `#ECE8DF`, muted `#9AA0AD`, focus/accent `#E8B65A`, success `#6FCF97`.
- Default quilt (Saltmarsh): background `#14213D`, ink `#E9D8A6`, accent `#EE9B00`, alt `#1B2B4F`.
- Typography: system UI stack (`-apple-system, Segoe UI, Roboto, sans-serif`) for UI, `ui-monospace, SFMono-Regular, Menlo` for numbers and CSS output; small caps-style uppercase labels with letter spacing.
- Motion: a tile turns with a 180 ms ease-out rotation; quilt redraws are instant so sliders feel live; toasts slide up. Respect `prefers-reduced-motion`.
- Feel: a calm, dark craft table where the pattern is the only colourful thing.

## Data and logic

- State: `{motif, symmetry, grid, weight, accentPct, seed, bg, ink, accent, alt, repeats, overrides: {"x,y": quarterTurns}}`, saved to localStorage on every change.
- `rng(seed)` mulberry32; `buildRotations(state)` returns an N x N array of 0-3 plus a per-cell accent flag.
- Symmetry: generate the top-left quadrant, then fill other cells by mirroring coordinates and passing rotations through `MIRROR[kind].h / .v` tables (corner motifs `[1,0,3,2]` / `[3,2,1,0]`, edge motifs `[2,1,0,3]` / `[0,3,2,1]`). Checker mode adds 1 quarter turn to every other cell.
- Clicking a cell adds 1 to its override; `partners(x, y)` returns the mirrored cells so the symmetry survives edits.
- `MOTIFS[name] = {kind, draw(s, weight)}` returns SVG markup for a unit tile at rotation 0; `tileSvg()` wraps it in `<g transform="translate() rotate()">`.
- `quiltSvg(state, size)` returns the standalone unit SVG string; the stage embeds it once as `<g id="unit">` and adds eight `<use>` copies.
- Exports: Blob download for SVG; `Image` + canvas `toBlob` for PNG; `encodeURIComponent` data URI for CSS with `background-size` set to the unit size.

## Edge cases

- Empty input: there is no free text; every control has a range, and colours come from native pickers, so there is no invalid state.
- Huge input: grid capped at 16 x 16 (256 tiles, 2304 including repeats), which redraws in a few ms; PNG 3x capped at about 2900 px.
- Invalid saved state: localStorage is parsed in a try/catch and every field is validated and clamped; anything bad falls back to the default preset.
- Reset: the Reset button restores the Saltmarsh preset and clears overrides; changing grid size or seed clears overrides too.
- Mobile: stage is square and fits the viewport width; tiles are tappable; panel stacks below.
- Keyboard-only: stage is focusable; arrow keys move a visible cursor tile, Enter or Space turns it; all controls are native inputs and buttons with visible focus rings.
- Clipboard blocked: Copy CSS falls back to selecting the CSS text in the preview box and telling the user to press Ctrl/Cmd+C.

## Definition of done

- [ ] First load shows a finished, colourful quilt with ghosted repeats and no seam.
- [ ] All six motifs render correctly and connect across tile edges.
- [ ] All four symmetry modes work, and turning a tile turns its mirrored partners.
- [ ] Palette pickers, presets, grid, weight, accent and seed controls update the quilt live.
- [ ] Surprise me and Reset work; state persists across a reload.
- [ ] SVG, PNG 1x, PNG 3x downloads work offline; Copy CSS copies a valid rule and shows it.
- [ ] Keyboard: cursor moves with arrows, Enter/Space turns, focus is always visible.
- [ ] No horizontal scroll at 360px; `publish.py check` prints CHECK OK with no warnings.
