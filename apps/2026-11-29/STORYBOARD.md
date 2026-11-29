# Lathewell: Storyboard

**Story.** Maya is a freelance designer laying out gift vouchers and a commemorative certificate for a small hotel. The client wants that engraved, old-money look: fine woven rosettes and a lacy border like the ones on stock certificates. Her stock-site options are generic and cannot be resized to her layout, and building a spirograph by hand in a vector editor eats an afternoon. She opens Lathewell, watches a seal engrave itself, picks the Stock certificate preset, nudges the waves and twist until the border fits, switches the ink to the hotel's deep green and downloads an SVG that drops straight into her layout. She leaves with an original pattern nobody else has and keeps the share link to tweak later.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a cream paper artboard where a multi-layer Heritage seal draws itself in fine navy lines, layer panel on the left, controls on the right | Watches | Impressive within a second; the draw-in shows the engraving is generated, not an image |
| 2 | Layer list: Outer ring, Inner ring, Rosette, each with an eye toggle and type icon | Clicks "Outer ring" | Its sliders load in the inspector; the layer is highlighted in the list |
| 3 | Inspector sliders: Radius, Amplitude, Waves, Harmonic waves, Harmonic amp, Lines, Twist, Weight, Opacity, Ink | Drags Waves from 18 to 24 and Twist up | The mesh re-weaves live every frame; stats update (lines, points, SVG kB) |
| 4 | Preset menu and format switch (Square / Certificate / Ticket) | Chooses Stock certificate | Artboard becomes landscape with a woven border frame plus a central medallion |
| 5 | Paper and ink colour pickers in the top bar | Sets ink to deep green | Every layer recolours that follows the global ink; per-layer colours stay |
| 6 | Toolbar: Engrave new, Add ring / border / spiro | Presses R three times | Fresh harmonious seeded designs appear each time; Undo-free because Save is automatic |
| 7 | Export menu: SVG file, Copy SVG, PNG 2x, PNG 4x, Copy share link | Clicks Export SVG | Success: a clean vector file downloads, toast confirms the size; reopening the link restores the design |

## Main screen wireframe

```
+------------------------------------------------------------------------------------------+
| LATHEWELL  guilloché engraving studio   [Preset v] [Sq|Cert|Ticket] Paper[] Ink[]         |
|                                          [Engrave new] [Export v]                        |
+--------------------+--------------------------------------------+------------------------+
| LAYERS             |                                            | INSPECTOR: Outer ring  |
| [o] Outer ring  ^v |          +--------------------------+      | Type: Ring             |
| [o] Inner ring  ^v |          |   .-~~-.  woven lines    |      | Radius     ----o---    |
| [o] Rosette     ^v |          |  ( (@@) )  on paper      |      | Amplitude  --o-----    |
|                    |          |   `-~~-'                 |      | Waves      -----o--    |
| [+Ring][+Border]   |          +--------------------------+      | Harm. waves ---o---    |
| [+Spiro]           |                                            | Lines      ------o-    |
| [Dup] [Delete]     |     3 layers · 168 lines · 220k pts · 410kB | Twist, Weight, Opacity |
+--------------------+--------------------------------------------+ Ink [ ] [x] use global|
                                                                  +------------------------+
```

At 360px the top bar wraps to two rows, the artboard comes first at full width, then the layer list, then the inspector; nothing scrolls sideways.

## Visual direction

- Palette: studio background `#14161C`, panels `#1C1F27`, borders `#2A2E39`, text `#E9E6DD`, muted `#9A9AA3`, accent brass `#C9A45C`; default paper `#F4EEDF`, default ink `#1E2A55`.
- Typography: system serif (`"Iowan Old Style", "Palatino Linotype", Georgia, serif`) for the wordmark and headings to evoke engraving; system UI sans for controls; tabular numerals for slider values.
- Motion: lathe draw-in over about 1.4 s on load and on preset change; panels are still and calm; brass focus rings. Reduced-motion users get the finished plate instantly.
- Feel: a quiet engraver's workbench where the artboard is the only bright object.

## Data and logic

- State: `{format, paper, ink, selected, layers:[{id, type:'ring'|'border'|'spiro', name, visible, radius, inset, corner, amp, waves, harmWaves, harmAmp, lines, twist, R, r, d, weight, opacity, color, useInk}]}`.
- `basePath(layer, board)` returns sampled points and normals for a circle, rounded rectangle (arc-length parameterised) or hypotrochoid.
- `layerLines(layer, board)` returns N polylines: each point offset along its normal by `amp·sin(waves·s + i·step·twist) + harmAmp·sin(harmWaves·s)`; spiro layers rotate N copies around the centre.
- `render(progress)` draws to Canvas (high-DPI); `toSVG()` writes the same polylines as paths; `encode/decode` pack the state into a URL hash; `validate()` clamps every field on load.
- `engraveNew(seed)` uses a small seeded PRNG (mulberry32) to pick harmonious integer wave counts and radii.

## Edge cases

- Empty: deleting every layer shows an "Add a ring to start engraving" hint on the artboard and disables export.
- Huge: lines and sample counts are capped (lines 1-120, samples scale down when total points exceed a budget) so the UI stays responsive.
- Invalid: a broken share hash or corrupt localStorage falls back to the default preset with a toast.
- Reset: choosing a preset replaces the design; "Engrave new" never touches paper colour.
- Mobile: touch-friendly 44px controls, stacked layout at 360px, canvas resizes to its container.
- Keyboard: every control is a native input/button with labels; R = engrave new, arrow keys adjust focused sliders, Delete removes selected layer when the list has focus.

## Definition of done

- [ ] First load draws the Heritage seal with the draw-in animation, no console errors.
- [ ] Ring, border and spiro layers all render, close cleanly and respond live to every slider.
- [ ] Layers can be added, selected, hidden, duplicated, reordered and deleted.
- [ ] Six presets and three formats work; paper and ink colours apply.
- [ ] Engrave new (button and R key) produces varied designs.
- [ ] Export SVG, Copy SVG, PNG 2x/4x and Copy link all work; link restores the design.
- [ ] Autosave restores the last design on reload; invalid data falls back safely.
- [ ] Stats line shows layers, lines, points and SVG size.
- [ ] Responsive at 360px with no horizontal scroll; visible focus states; labelled controls.
