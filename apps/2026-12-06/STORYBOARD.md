# Driftquill: Storyboard

**Story.** Maya is an illustrator who just bought a second-hand pen plotter. She loves the combed, wood-grain look of flow-field art she keeps seeing on Instagram, but every tutorial starts with "open p5.js" and ends with a PNG her plotter can't use. She opens Driftquill and a teal-and-amber field is already drawing itself on screen. Two minutes later she has dropped three swirls, picked the Paper & Ink palette, and exported an SVG with one layer per pen colour. She feels like she has a new instrument rather than a coding project.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | Dark studio: left control panel, a square artwork in the centre drawing itself line by line in the Tidepool palette, a stats line underneath | Opens the page | The app looks finished and alive in the first second; nothing to configure first |
| 2 | Same artwork, new seed number in the seed field | Presses R / clicks "Randomize seed" | An entirely new field animates in; she sees the variety in one click |
| 3 | Artwork with a small ring marker where she clicked; the lines now spiral around it | Clicks the canvas, Shift-clicks another spot, drags a marker | The field bends locally around swirls: she is shaping the piece, not just rolling dice |
| 4 | Lines get finer and denser, stats show "2,140 lines" | Drags Separation down and Density up | Redraws instantly without tangles, because the spacing algorithm keeps lines apart |
| 5 | Cream paper background, black and terracotta ink; Style set to Dots | Picks the Paper & Ink palette, edits an ink swatch, switches style | Colour and style change in place; geometry stays the same |
| 6 | Artwork reshapes to 4:5 poster | Chooses Format "Poster 4:5" | Field is retraced for the new canvas size |
| 7 | Toast "SVG saved: driftquill-48213.svg (2 colour layers)" | Clicks Export SVG, then Copy link | She gets a plotter-ready vector and a URL that rebuilds this exact piece: the "aha" |

## Main screen wireframe

```
+----------------------------------------------------------------------------------+
| [quill logo] Driftquill  flow-field studio        [Randomize] [Replay] [Export v] |
+---------------------------+------------------------------------------------------+
| SEED   [ 48213 ] [dice]   |                                                      |
| FORMAT [Square 1:1   v]   |          +------------------------------+            |
| -- Field --               |          |  ~~~~~~~~~~~~~~~~~~~~~~~~~~  |            |
| Noise scale  ---o------   |          |  ~~~~~~~ (o) ~~~~~~~~~~~~~~  |            |
| Curl         -----o----   |          |  ~~~~~~~~~~~~~~~~~ (o) ~~~~  |            |
| Detail       --o-------   |          |  ~~~~~~~~~~~~~~~~~~~~~~~~~~  |            |
| Swirls: 2 [Add] [Clear]   |          +------------------------------+            |
| -- Lines --               |   1,284 lines · 96k points · 38 ms                   |
| Density / Separation /    |   Click: add swirl · Shift-click: reverse · drag     |
| Step / Max length         |                                                      |
| -- Look --                |   [Export SVG] [PNG 1x|2x|4x] [Copy link]            |
| Palette [chips x7]        |                                                      |
| bg [■] inks [■][■][■][■]  |                                                      |
| Colour by [Random v]      |                                                      |
| Style [Lines|Dashes|Dots] |                                                      |
| Width / Opacity           |                                                      |
+---------------------------+------------------------------------------------------+
```

At 360px the artwork and its actions stack on top, full width, and the control panel flows below it in a single column.

## Visual direction

- **Chrome palette:** background `#0E0F13`, panel `#161820`, raised `#1E212B`, border `#2A2E3A`, text `#ECEDF1`, muted `#9AA0AE`, accent quill amber `#F2B544`, focus ring `#7CC8FF`.
- **Art palettes:** Tidepool `#0B1D26` / `#2EC4B6 #CBF3F0 #FFBF69 #FF9F1C`; Paper & Ink `#F4EFE6` / `#1B1B1F #E07A5F`; Ember `#120A0A` / `#FF4D2E #FF9E3D #FFD166 #8A2B1E`; Aurora `#070B1A` / `#59F8E8 #7B61FF #B8F35B #F26DF9`; Riso `#F7F3EA` / `#FF48B0 #0078BF #FFB800 #00A95C`; Moss `#E9EDE1` / `#2F3E2E #5B7553 #A3B18A #C08552`; Graphite `#FFFFFF` / `#111111`.
- **Type:** `system-ui` stack for UI, `ui-monospace` for numeric readouts. Small caps-style section labels at 11px with letter spacing.
- **Motion:** artwork draws in over about 0.9 s in batches; slider moves redraw instantly with no animation; buttons lift 1px on hover; respects `prefers-reduced-motion` (no draw-in).
- **Feel:** a quiet dark studio that lets the artwork glow; the artwork has a soft drop shadow like a print on a desk.

## Data and logic

- **State:** `{seed, format, noiseScale, curl, octaves, density, separation, stepLen, maxLen, minLen, width, opacity, style, colorMode, paletteName, bg, inks[], swirls:[{x, y, dir}]}` with swirl positions normalised 0-1.
- **Key functions:** `mulberry32(seed)`, `makeNoise(seed)` (simplex 2D), `fieldAngle(x, y)`, `traceLines(state, W, H)` returns `[{pts, color}]`, `drawLines(ctx, lines, scale, upto)`, `toSVG(lines)`, `encodeState` / `decodeState` for the URL hash, `render({animate})`.
- **Technique:** angle = fbm(x·scale, y·scale) · π · curl; swirls add a tangential unit vector weighted by `exp(-d²/r²)`; the sum is normalised. Each seed point is rejected if its grid neighbourhood is occupied; otherwise it is traced in both directions by midpoint integration, stopping at the canvas edge, at max length, or when any point from another line lies within the separation distance (checked in the 3×3 cell neighbourhood). Points are added to the grid only after the line is accepted, while the line's own recent points are ignored.

## Edge cases

- **Empty:** if every candidate is rejected (huge separation), the stats say "0 lines: lower Separation" instead of a blank silent canvas.
- **Huge input:** density, max length and separation are clamped by slider ranges; a hard cap of 200k points keeps redraws fast; PNG 4x is capped at 8,000 px on the long side.
- **Invalid input:** seed field accepts digits only, clamped to 0-999999; a malformed URL hash or localStorage value falls back to the default piece.
- **Reset:** "Reset" restores the default piece and clears swirls.
- **Mobile:** canvas fits the viewport width; tapping adds a swirl, markers can be dragged with touch (pointer events); no horizontal scroll at 360px.
- **Keyboard-only:** every control is a native input or button; swirl markers are focusable buttons (arrow keys move, Delete removes, Enter flips direction); shortcuts R randomize, Space replay, S SVG, P PNG (ignored while typing in a field).

## Definition of done

- [ ] First load shows an animated, finished-looking artwork with no interaction.
- [ ] Randomize, Replay, Reset and every slider change the artwork live.
- [ ] Clicking the canvas adds a swirl; Shift-click reverses; markers drag, move by keyboard and delete.
- [ ] Lines stay evenly spaced (no tangles) at all separation values.
- [ ] Seven palettes, editable bg and ink colours, three colour modes and three styles all work.
- [ ] Five formats retrace the field at the right aspect ratio.
- [ ] Export SVG (grouped by colour), PNG at 1x/2x/4x, and Copy link all work; loading the link restores the piece.
- [ ] Last piece restored from localStorage on reload.
- [ ] No console errors, no network requests, no horizontal scroll at 360px, visible focus states.
