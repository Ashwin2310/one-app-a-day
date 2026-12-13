# Brimplate: Storyboard

**Story.** Priya lifts four times a week and tracks macros. It is 6:40 pm, breakfast and lunch are logged, and her tracker says she is 59 g of protein short with about 780 kcal left. She opens the fridge and has no idea what portion of what will get her there without blowing her fat target. She opens Brimplate. It has already done the maths: "4 eggs + 135 g salmon + 245 g boiled potato" lands within a few grams of every target. She taps "Log as dinner" and the rings close. She feels in control instead of guilty.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a demo day with breakfast, lunch and a snack logged, four partly filled rings, "59 g protein to go", and three plan cards already computed under "Fill the gap" | Reads the screen | Immediately shows the core idea: not just numbers, but an answer |
| 2 | Plan cards each list 1-3 foods in real units, with four thin "end of day" bars showing where each macro will land | Compares the plans | The projected bars make the trade-off between plans obvious at a glance |
| 3 | Pressing "Log as dinner" adds the foods to the Dinner group, rings animate toward full, plans recompute for the new (smaller) gap | Clicks a plan | The aha moment: one tap closes the day |
| 4 | Kitchen panel: chips for every food, ticked ones are in the pantry | Unticks "Salmon, baked" | Plans rebuild using only what is left, proving they respect the real kitchen |
| 5 | Add-food row: search box, filtered results list, grams field, meal select | Types "oat", arrows down, Enter | Logs a snack in seconds by keyboard; list items show kcal and protein per unit |
| 6 | Week chart: seven bars of calories with a dashed target line and an accuracy score per day | Hovers / focuses a bar | Shows consistency over time, not just today |
| 7 | Targets dialog: weight, protein g/kg, carbs, fat, calories, with a live "macros add up to X kcal" check | Changes protein to 2.0 g/kg and saves | Targets and the gap update everywhere instantly |
| 8 | Day complete: rings full, plans area says "You are on target. Nothing to fill." | — | Success state rather than an empty panel |

## Main screen wireframe

```
+--------------------------------------------------------------------------------+
| BRIMPLATE  Sun 13 Dec                     [Targets] [Export] [Reset demo]      |
+--------------------------------------+-----------------------------------------+
|  ( kcal )  ( prot )  ( carb ) ( fat )|  FILL THE GAP          remaining: 778 kcal|
|   1488/2140 102/150   ...      ...   |  +-----------------------------------+  |
|  "59 g protein to go"                |  | Best fit 4 eggs · 135 g salmon ...|  |
+--------------------------------------+  | kcal ======|  prot =======|  ... |  |
|  ADD FOOD                            |  | [Log as dinner v]                 |  |
|  [search......] [120 g] [Snack v][+] |  +-----------------------------------+  |
|   > Rolled oats  389 kcal/100g ...   |  | Plan B ...                        |  |
|  TODAY                               |  | Plan C ...                        |  |
|  Breakfast ........ 540 kcal         |  +-----------------------------------+  |
|    Rolled oats 60 g          [x]     |  KITCHEN  [x]Eggs [x]Yoghurt [ ]Rice ... |
|  Lunch ............ 948 kcal         |-----------------------------------------|
|  Dinner / Snacks (empty hints)       |  THIS WEEK  |||| bars + target line   |
+--------------------------------------+-----------------------------------------+
```

At 360px the two columns stack (rings in a 2x2 grid, then Fill the gap, Add food, Today, Kitchen, Week), all controls full width.

## Visual direction

- Palette: paper `#F6F2EA`, card `#FFFFFF`, ink `#1F2422`, muted `#6B706C`, line `#E4DED2`;
  calories indigo `#3B4BA6`, protein tomato `#D9472B`, carbs honey `#A87208` (darkened for text contrast), fat olive `#3F8A5F`; over-target `#B3261E`.
- Typography: `ui-rounded, "SF Pro Rounded", system-ui, sans-serif` for headings and numbers (tabular-nums),
  `system-ui` for body. Big numbers 28-34 px, labels 12 px uppercase with letter spacing.
- Motion and feel: calm, kitchen-notebook warmth. Ring strokes ease over 600 ms; plan cards fade up 180 ms when
  recomputed; no motion when `prefers-reduced-motion` is set.

## Data and logic

State (one object, replaced immutably, saved to `localStorage["brimplate.v1"]`):

```
{ targets: {kcal, p, c, f, weight, pPerKg},
  foods: [{id, name, kcal, p, c, f, unit?: {name, g}, custom?}],   // per 100 g
  pantry: [foodId],
  log: { "YYYY-MM-DD": [{id, foodId, grams, meal}] } }
```

Key functions: `totals(entries)`, `remaining(targets, totals)`, `solvePlans(gap, targets, pantryFoods)`,
`solvePortions(foods, gap, weights)`, `roundPortion(food, grams)`, `scorePlan(...)`, `render()`.

Algorithm: let the gap vector r = max(0, target - eaten) for (kcal, protein, carbs, fat) and weight each
dimension by 1/target. For each subset of 1-3 pantry foods, minimise sum_k w_k^2 (sum_j a_kj x_j - r_k)^2
with 0 <= x_j <= max_j (a realistic serving cap per food) by coordinate descent (each coordinate has a closed-form clamped update; 40 sweeps).
Round each x_j to whole units or 5 g, drop portions under 15 g, recompute the projection, and score
with an extra x3 penalty on calories above the gap. Deduplicate, then keep the best plan for each distinct lead food (largest calorie source) so the top three differ.

## Edge cases

- Empty input: blank search shows the most-used foods; grams must be 1-2000, otherwise the field is marked invalid and nothing is logged.
- Huge input: pantry is capped by combinatorics (40 foods -> 10,700 subsets) and still solves under ~100 ms; long food names ellipsis.
- Invalid input / corrupted storage: storage is schema-checked on load; failure falls back to the demo with a notice.
- Already at or over target: plans area shows the on-target message; over-target values turn red with "+X over".
- Empty pantry: plans area explains how to tick foods in the Kitchen list.
- Reset: "Reset demo" restores sample data after a confirm; delete has an Undo toast.
- Mobile: single column, no horizontal scroll at 360 px, 44 px tap targets.
- Keyboard-only: search list is a listbox driven by arrows/Enter/Escape, all chips and buttons are real buttons with visible focus rings, dialog traps Escape.

## Definition of done

- [ ] First load shows filled demo day, four rings and three computed plans with no interaction
- [ ] Logging a plan adds entries to the selected meal and recomputes rings and plans
- [ ] Toggling Kitchen chips changes the plans; empty pantry shows guidance
- [ ] Search + grams + meal logs food by mouse and by keyboard only
- [ ] Custom food can be added and is immediately searchable and pantry-eligible
- [ ] Delete entry works with Undo
- [ ] Targets dialog edits targets with the protein-per-kg helper and kcal check
- [ ] Week chart shows seven days with target line and accuracy
- [ ] Export downloads JSON; Reset restores demo; state persists across reloads
- [ ] No horizontal scroll at 360 px; `publish.py check` prints CHECK OK with no warnings
