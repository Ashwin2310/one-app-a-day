# Gramfold: Storyboard

**Story.** Maya is baking brownies for a school fundraiser. The recipe is written for an 8-inch square tin, but she needs a 9x13 tray, and she has only 150 g of butter in the fridge. Her usual scaler says "multiply by 1.83" and leaves her staring at "0.916 cup cocoa". With Gramfold she pastes the recipe, picks the two pans, and instantly sees a list she can measure: "1 cup cocoa (85 g)", "3 2/3 eggs → use 4 small eggs or 3 large + 1 yolk". Then she switches to "I only have…", enters 150 g butter, and the whole recipe folds around it. She ticks lines off as she measures and feels in control instead of doing arithmetic with buttery hands.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: sample "Fudgy brownies" already scaled 8x8 square → 9x13 tray. Big factor badge "×1.83", two pans drawn to scale, scaled list with friendly fractions. | Nothing yet | The value is obvious in a screenshot: real measures, a to-scale pan picture. |
| 2 | Output toggle: Original units / US measures / Grams. | Click "Grams" | Cups of flour, sugar, cocoa become grams via density; liquids become ml. Small spoon amounts stay as tsp. |
| 3 | Mode tabs: Servings / Pan size / I only have… | Click "I only have…", choose butter, type 150, unit g | Factor recomputes from the limiting ingredient; every line rescales and the badge explains "150 g butter ÷ 113 g needed". |
| 4 | Servings tab with steppers and quick chips ½×, 2×, 3×. | Click "2×" | Servings target doubles, list updates. |
| 5 | Recipe textarea on the left. | Paste a new recipe | Lines parse live; unparsed lines pass through; section headers (ending ':') render as headings. |
| 6 | Scaled list with checkboxes and notes (half eggs, tiny leavening). | Tick items while measuring; click Copy | Checked lines dim; copy puts a clean text version on the clipboard with a toast. |
| 7 | Recipe box dropdown with Save / Delete. | Save as "Mum's banana bread" | Stored in localStorage; reload restores the box and the current recipe. Success moment: their own recipe, resized, ready to cook. |

## Main screen wireframe

```
+----------------------------------------------------------------------------+
|  ◐ Gramfold      scale any recipe, in real kitchen units     [Recipe box ▾]|
+--------------------------------+-------------------------------------------+
| RECIPE                         |  SCALE BY  [Servings][Pan size][I have…]  |
| Title [Fudgy brownies       ]  |  From [8x8 square ▾]  To [9x13 tray ▾]    |
| ┌────────────────────────────┐ |  ┌──────────────┐  ┌─────┐ ┌──────────┐   |
| │1/2 cup butter, melted      │ |  │   ×1.83      │  │ 8x8 │ │  9x13    │   |
| │1 cup sugar                 │ |  │ 117 vs 64 in²│  └─────┘ └──────────┘   |
| │2 eggs                      │ |  └──────────────┘                         |
| │...                         │ |  SHOW AS  [Original][US measures][Grams]  |
| └────────────────────────────┘ |  ☐ 1 cup butter, melted       227 g       |
| 12 lines parsed · 1 note      |  ☐ 1 3/4 cups sugar            ...         |
| [Save] [Delete] [Load sample] |  ☐ 3 2/3 eggs  ⚠ use 4 small eggs          |
|                                |  [Copy scaled recipe]  [Clear ticks]      |
+--------------------------------+-------------------------------------------+
```

At 360px the two columns stack (scale controls and result first, recipe editor below), tabs and segmented controls wrap to full width, and the pan drawing shrinks to the card width.

## Visual direction

- Palette: paper `#FBF6EE`, card `#FFFFFF`, ink `#2B2118`, muted ink `#6E6254`, tomato accent `#C2410C`, sage `#4F6F52`, butter highlight `#F6D58E`, line `#E8DDCC`.
- Typography: headings in `Georgia, 'Iowan Old Style', serif`; UI in `system-ui, -apple-system, Segoe UI, sans-serif`; quantities in `ui-monospace, SFMono-Regular, Menlo, monospace` with tabular numbers.
- Motion and feel: warm recipe-card look with soft shadows; quantities flash butter-yellow briefly when they change; pans animate their size with a 250 ms transition; respects `prefers-reduced-motion`.

## Data and logic

- State: `{title, text, mode: 'servings'|'pan'|'have', servingsFrom, servingsTo, panFrom, panTo, haveIndex, haveAmount, haveUnit, output: 'original'|'us'|'metric', checked: Set, library: [{id, title, text, servings}]}`.
- `parseLine(line)` → `{raw, qty, qtyMax, unit, unitKind, name, header}`; `toBase(qty, unit)`; `factor(state, lines)`; `formatUS(ml)`; `formatMetric(item)`; `density(name)`; `render()`.
- Algorithm: normalise each quantity to ml / g / count, multiply by the factor, then format. US formatting tries cups (whole + one of 0, 1/4, 1/3, 1/2, 2/3, 3/4) with spoon remainders, or spoons alone, and keeps the closest. Pan factor = area(to) / area(from). Limiting-ingredient factor converts "have" and "need" to a shared base (weight via density when the units differ).

## Edge cases

- Empty recipe: friendly empty state inviting a paste or a sample.
- Huge input (hundreds of lines): rendering is a single string build; capped at 400 lines with a note.
- Invalid input: lines with no number pass through unchanged; a zero or negative servings value is clamped to 1; "I have" with an unconvertible unit shows an explanation and falls back to ×1.
- Reset: "Load sample" and "Clear ticks" restore known states; deleting a saved recipe asks for confirmation inline.
- Mobile: single column at ≤ 820px, no horizontal scroll at 360px, tap targets ≥ 40px.
- Keyboard-only: all tabs are real buttons with `aria-pressed`, visible focus rings, checkboxes are native inputs, Copy works with Enter.

## Definition of done

- [ ] First load shows the scaled brownie sample in pan mode with the to-scale pan drawing and factor badge.
- [ ] Servings, pan size and "I only have…" modes all change the factor and every line.
- [ ] Original / US measures / Grams output all work; US output uses friendly fractions.
- [ ] Parser handles integers, decimals, fractions, mixed numbers, unicode fractions and ranges.
- [ ] Notes appear for fractional eggs and very small amounts.
- [ ] Checklist ticks, Copy to clipboard with toast, Clear ticks.
- [ ] Recipe box saves, loads and deletes recipes in localStorage; state survives reload.
- [ ] No horizontal scroll at 360px; visible focus states; labelled inputs; no console errors.
