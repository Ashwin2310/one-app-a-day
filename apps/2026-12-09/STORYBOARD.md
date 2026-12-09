# Snapcoil: Storyboard

**Story.** Maya is a front-end developer polishing a settings screen. The toggle and the confirmation
sheet feel dead with `ease-out`, and she knows a spring would fix it, but she does not want to pull a
40 KB animation library into a page that only needs two transitions. She has read that CSS `linear()`
can do springs, then sees that the examples are walls of 80 numbers with a magic duration. She opens
Snapcoil, picks a preset, nudges the damping until the toggle feels right, slides the precision down
until the string is 18 points long, and copies one custom property. Two minutes later her toggle
springs, in plain CSS, and she knows exactly how long the transition must be.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: dark studio, the Snappy spring's curve drawn on a grid with an orange overshoot band, four previews (toggle, card pop, sheet drop, tab slider) already looping, the linear() string below with "22 points · 540 ms" | None | Motion is visible within a second, so the value is obvious before any reading |
| 2 | Preset chips: Gentle, Snappy, Bouncy, Jelly, Stiff, Molasses, Drop, Pinball | Clicks Jelly | Sliders jump, curve rings three times, previews wobble, duration grows to match the settle time |
| 3 | Physics sliders (mass, stiffness, damping, velocity) with values | Drags Damping | Curve and kept points redraw live; the readouts show damping ratio ζ and overshoot % |
| 4 | Mode switch Spring / Bounce | Chooses Bounce, raises Bounciness | Ball-drop curve with shrinking hops; the floor line marks each impact |
| 5 | Precision slider with "Points" and "Max error" readouts | Drags to Loose | Point dots on the curve thin out, string shortens, worst error stays shown so the trade-off is honest |
| 6 | Export tabs: CSS variable, Transition rule, Web Animations JS | Presses Copy | Clipboard gets the snippet, button confirms "Copied", toast appears |
| 7 | Library strip | Presses Save, names it | Curve saved locally as a mini thumbnail; URL hash already encodes it for sharing |
| 8 | Previews replay with her curve | Presses Replay or a preview | Aha: the exact copied string is what is moving on screen |

## Main screen wireframe

```
+--------------------------------------------------------------------------------+
| (coil) Snapcoil   Springs and bounces as CSS linear()      [Share link] [Reset]  |
+--------------------------------------------------------------------------------+
| [Spring|Bounce]  Presets: (Gentle)(Snappy)(Bouncy)(Jelly)(Stiff)(Molasses)...  |
+-------------------------------------------+------------------------------------+
|  CURVE (SVG)                              |  PREVIEWS              [Replay]    |
|   1.0 ----------.~~~.--------------       |  [ toggle  o---]  [ card pop ]     |
|          /    overshoot                   |  [ sheet drop  ]  [ tab |___ ]     |
|        /                                  |                                    |
|  0 __/   playhead o                       |  Duration 540 ms  ζ 0.42  +18%     |
+-------------------------------------------+------------------------------------+
|  Mass ---o----  Stiffness ----o--        |  EXPORT [CSS var][Transition][JS]  |
|  Damping --o--  Velocity  o-------       |  --ease-snapcoil: linear(0, ...);  |
|  Precision  loose --o-- exact            |  22 points · max error 0.4%  [Copy]|
|  Points 22  Max error 0.4%               |  LIBRARY [Save]  [thumb][thumb]    |
+-------------------------------------------+------------------------------------+
```

At 360px everything stacks in one column: controls bar, curve, sliders, previews (2x2 grid of small
tiles), export, library; the preset chips scroll sideways inside their own row.

## Visual direction

- Palette: background `#0E0F13`, panels `#171922`, lines `#2A2D3A`, text `#ECEDF3`, muted `#9196A8`,
  accent spring orange `#FF7A45`, secondary teal `#3DD6C6`, overshoot band `rgba(255,122,69,0.12)`,
  focus ring `#FFD166`.
- Typography: system UI stack (`-apple-system, Segoe UI, Roboto, sans-serif`) for UI, `ui-monospace,
  SF Mono, Menlo, Consolas` for numbers and code. Tabular numerals on every readout.
- Motion and feel: an instrument panel. The curve is the hero; the playhead dot rides it while the
  previews move. Every UI micro-transition in the app itself uses the current curve, so the tool eats
  its own output. Reduced motion stops the auto loop.

## Data and logic

State:
`{mode: 'spring'|'bounce', mass, stiffness, damping, velocity, bounciness, gravity, precision, exportTab}`
plus a library array `[{name, state}]` in localStorage and the state in the URL hash.

Key functions:
- `springAt(t, p)`: closed-form position of a unit spring from 0 towards 1 for under-, critical- and
  over-damped cases.
- `settleTime(fn)`: scan in 1 ms steps, return the last time the motion was outside 0.1% (cap 5 s).
- `bounceCurve(p)`: piecewise parabolas: first fall time `sqrt(2/g)`, each later hop `2·e^k·v0/g`,
  stop after hop height < 0.001.
- `sample(fn, T, 600)` then `rdp(points, eps)` iteratively with a stack.
- `toLinear(points)`: writes `linear(0, 0.31 12.5%, ..., 1)`, rounding values to 4 decimals and
  percentages to 2, dropping the percentage when a stop is evenly spaced.
- `maxError(points, kept)`: worst vertical gap between the true samples and the simplified polyline.

Algorithm in plain words: simulate the real motion, find when it is truly still, take many samples,
then throw away every sample you could rebuild by drawing a straight line between its neighbours.

## Edge cases

- Empty input: sliders always hold a value; invalid hash values are clamped or replaced by defaults.
- Huge input: stiffness and mass ranges are bounded, settle time capped at 5 s, sample count fixed, so
  the string never exceeds a few hundred points even at the tightest precision.
- Invalid input: hash parsing ignores unknown keys and non-numbers; library entries are validated on load.
- Reset: restores the Snappy preset and clears the hash, keeps the library.
- Mobile: single column, previews in a 2x2 grid, chips scroll horizontally, no horizontal page scroll.
- Keyboard-only: every control is a native input or button with a visible focus ring, previews replay
  with Enter, tabs follow the ARIA tab pattern with arrow keys.
- Clipboard blocked: falls back to selecting the code block and asking the user to press Ctrl/Cmd+C.
- No linear() support: previews fall back to sampling the curve in JS; a note says so.

## Definition of done

- [ ] First load shows a drawn curve, kept points and four looping previews without any interaction.
- [ ] All eight presets work and update sliders, curve, previews and export.
- [ ] Spring and Bounce modes both produce curves that start at 0 and end at exactly 1.
- [ ] Duration comes from the measured settle time, shown in ms.
- [ ] Precision slider changes points kept and shows max error.
- [ ] Three export formats copy to the clipboard with confirmation.
- [ ] Library saves, loads and deletes curves in localStorage; URL hash restores a curve on reload.
- [ ] Reset works. Keyboard focus visible everywhere. No horizontal scroll at 360px.
- [ ] No network requests, no console errors, `publish.py check` prints CHECK OK.
