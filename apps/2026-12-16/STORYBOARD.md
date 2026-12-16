# Servetide: Storyboard

**Story.** It is Sunday afternoon and Priya has promised a roast for half past six. The chicken, potatoes, Yorkshires, carrots, greens and gravy each come with their own recipe, and every recipe assumes it has the kitchen to itself. Last time the potatoes went cold while the oven climbed for the Yorkshires. This time Priya opens Servetide, sees the whole evening laid out backwards from the moment of serving, and gets one list that says what to do next. Priya cooks calmly, pushes dinner by five minutes when a guest is late, and everything arrives on the table hot.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | A finished Sunday roast plan: start time in large type, a six-dish timeline ending on a serve line, station strips, and a printed run sheet | Opens the page | The value is visible before any input: six dishes, one finish |
| 2 | The same timeline with bars piled against the serve line and hatched overloads in the station strips | Chooses "Recipes alone" | Shows the hidden problem: how often the recipes need the same hands or oven |
| 3 | Bars slide apart into the plan | Chooses "Servetide plan" | The untangling is the proof that the scheduler did something |
| 4 | Kitchen settings and the bottleneck line | Adds the cook, shelf or ring it suggests | Less food waits around or the start moves later; the user learns what limits them |
| 5 | Dish cards with editable steps | Adds a dish, changes minutes or the oven temperature | Plan, strips and run sheet update as they type |
| 6 | Cook bar with a large countdown, running timers and a moving now-line | Presses Rehearse or Start cooking | One job at a time instead of six timers |
| 7 | A short notice saying what moved | Presses "Push dinner 5 min" | Started steps stay put and the rest is planned again |
| 8 | "Dinner is served" with every job behind the now-line | Reaches the serve line | The aha moment: all dishes finish together |

## Main screen wireframe

```
+--------------------------------------------------------------------------------+
| Servetide        Dinner at [18:30]   Cooks -1+  Shelves -2+  Rings -2+   C/F   |
+=========================== steel ticket rail ==================================+
| Start at 4:20 pm.                                     |  RUN SHEET             |
| Everything lands at 6:30 pm.    [Start] [Rehearse]    |  Sunday roast          |
| [Recipes alone | Servetide plan]                      |  4:20  Preheat 190     |
| Chicken    [prep]....[ roast              ][ rest ]|  |  4:25  Season chicken  |
| Potatoes      [prep]...[boil][..][ roast          ]|  |  4:40  ...             |
| Yorkshires         [prep].............[ bake      ]|  |  ...                   |
| Carrots / Greens / Gravy                           |  |  6:30  SERVE           |
| Hands  _-_--__-   Oven 190___205__   Hob __--_     |  |  [Copy] [Print]        |
| Bottleneck: what one more shelf saves                |  /\/\/\/\/\/\/\/\     |
+--------------------------------------------------------------------------------+
| Menu: [Sunday roast v]                          [Add a dish v]                 |
| [dish card] [dish card] [dish card]                                            |
+--------------------------------------------------------------------------------+
```

At 360px everything is one column (plan, run sheet, dishes); the timeline scrolls sideways inside its own frame with dish names pinned above their bars.

## Visual direction

The pass of a restaurant kitchen: brushed steel, a ticket rail, and one long printed ticket.

- **Palette:** steel `#DDE3E6`, panel `#F3F6F7`, ink `#15212B`, ticket `#FFFFFF`. Colour always means a station: hands blue `#2355BD`, oven red `#C93A1E`, hob amber `#F4AE24`, resting sage `#B5CDC6`.
- **Typography:** condensed heavy system sans for times and headings (Avenir Next Condensed, Roboto Condensed, Arial Narrow), system sans for controls, system monospace on the ticket only.
- **Motion and feel:** one signature movement, bars sliding from clash to plan in 0.7 s; a steady now-line in cook mode. All of it is disabled under reduced motion.

## Data and logic

- **State:** `{menu, serve: "18:30", unit, sound, kitchen: {cooks, shelves, rings}, dishes: [{id, name, hold, steps: [{id, name, station, mins, temp, wait, hands}]}]}`.
- **Key functions:** `blocksOf` (split at steps that can wait), `latestFit` (latest conflict-free position of a block), `solve` (search over dish orders), `thermostat` (oven settings), `buildEvents` (run sheet), `findBottleneck`, `pushDinner`.
- **Technique:** reverse list scheduling. Time runs backwards from the serving minute. Each block goes as late as possible; on a conflict the block jumps to the first position that clears it. Plans are scored by minutes of cooling past what a dish tolerates, then by how late the cook can start.

## Edge cases

- **Empty input:** no dishes shows an invitation with two ready-made menus; a nameless dish or step gets a fallback name on the run sheet.
- **Huge input:** at most 14 dishes, 10 steps each, 12 hours per step; menus over 6 dishes use a bounded search.
- **Invalid input:** numbers are clamped when leaving the field; damaged saved data falls back to the sample.
- **Too late to start:** the headline says so and offers the earliest possible dinner time.
- **Impossible to keep hot:** the plan still appears and names the dish that will wait too long.
- **Reset:** loading a menu or removing a dish can be undone.
- **Mobile:** single column, large targets, no page-level sideways scroll.
- **Keyboard only:** every control is a native button, input or select; timeline bars are buttons that jump to their step.

## Definition of done

- [x] First load shows a solved sample plan that starts in the future
- [x] "Recipes alone" shows clashes and the plan shows none
- [x] No plan ever exceeds cooks, shelves or rings, or mixes oven temperatures more than 10°C apart
- [x] Editing any field updates timeline, strips, run sheet and bottleneck line
- [x] Rehearsal runs to "Dinner is served"; Start cooking uses the real clock and survives a reload
- [x] Pushing dinner keeps started steps in place and replans the rest
- [x] Copy, print, undo, °C/°F and sound all work
- [x] No horizontal page scroll at 360px, visible focus, reduced motion respected
- [x] `publish.py check` prints CHECK OK without warnings
