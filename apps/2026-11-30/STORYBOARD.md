# Ringtally: Storyboard

**Story.** Maya pays for streaming, music, cloud storage, a gym, a VPN and a design tool. Her bank
app shows each charge after it lands, so the annual VPN renewal and the yearly design-tool fee
always feel like a surprise. One evening a "your trial has ended" email arrives for a service she
forgot she had tried. She opens Ringtally, sees the next 12 months as a ring of charges, notices
that March is her heaviest month, and finds three services that cost her more than £3 per use.
She ticks cancel on two of them, sees £214 a year come back (about £1,200 in five years if she
saves it) and exports a calendar file so the next renewal never surprises her. She leaves calm
and in control.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a dark dashboard with a glowing year ring full of coloured charge dots, four stat tiles (per month, per year, next 30 days, heaviest month) and a renewal radar. Sample data is already in. | Looks | Impressive in seconds: the ring shows the whole year of spending at once. |
| 2 | Ring hover / focus: a tooltip names the service, date and amount; the month segment lights up and its total shows in the centre. | Hovers or tabs through dots | The "surprise" annual charges become visible months ahead. |
| 3 | Renewal radar: the next 30 days as a list with countdown chips; a trial row is marked "Trial ends in 4 days, then £9.99/mo". | Reads | Catches the trial before it converts. |
| 4 | Cut list: services ranked by value score, the worst three marked "cut candidate", each with a cancel checkbox. | Ticks cancel on two | Ring dots fade, the stat tiles drop, a savings banner shows monthly, yearly and 5-year invested value. |
| 5 | Overlap hints: "3 streaming services: rotate and keep one at a time to save £x a year". | Reads | A smarter option than cancelling outright. |
| 6 | Add form: name, price, cycle, next charge, category, uses per month, optional trial end. | Adds their own subscription | It joins the ring, the radar and the ranking immediately and is saved. |
| 7 | Toolbar: currency picker, Export calendar (.ics), Export CSV, Reset sample. | Exports calendar | A file with reminders two days before every renewal: the success moment. |

## Main screen wireframe

```
+--------------------------------------------------------------------------------+
| (o) Ringtally   Every renewal, one ring        [£ v] [Calendar] [CSV] [Reset]   |
+--------------------------------------------------------------------------------+
| [ £148 /month ] [ £1,776 /year ] [ £212 next 30 days ] [ Mar heaviest £301 ]    |
+-----------------------------------------+--------------------------------------+
|              . o  O .                   |  RENEWAL RADAR (next 30 days)        |
|          o              o               |  3d  Streamly      £10.99            |
|        O     MARCH        o             |  4d  Trial: Lumen  then £9.99/mo     |
|        .     £301         O             |  12d Cloudvault    £2.49             |
|          o              .               |--------------------------------------|
|              o  . O                     |  SAVINGS  £214/yr -> £1,214 in 5 yrs |
|   [month bars J F M A M J J A S O N D]  |                                      |
+-----------------------------------------+--------------------------------------+
| CUT LIST  rank | service | £/mo | uses | £/use | score | [ ] cancel           |
| OVERLAPS  "3 streaming services: rotate to save £..."                           |
| ADD SUBSCRIPTION  [name][price][cycle][next][category][uses][trial end] [Add]   |
+--------------------------------------------------------------------------------+
```

At 360px everything stacks into one column: stat tiles go 2x2, the ring scales to the screen
width, and the cut list becomes cards with the cancel checkbox on the right.

## Visual direction

- Palette: night `#0E1116`, panel `#161B22`, line `#2A313C`, text `#E9EDF2`, muted `#9AA4B2`,
  accent mint `#5EEAD4`, warning amber `#FBBF24`, danger coral `#FB7185`.
  Category colours: streaming `#F472B6`, music `#A78BFA`, software `#60A5FA`, cloud `#5EEAD4`,
  fitness `#FBBF24`, news `#FB923C`, other `#94A3B8`.
- Type: system UI stack (`-apple-system, Segoe UI, Roboto, sans-serif`); numbers with
  `font-variant-numeric: tabular-nums`; big stat numbers 28-32px weight 700.
- Motion: dots grow in on load with a short stagger, cancelled services fade to 20% opacity,
  totals ease to new values. All motion is off under `prefers-reduced-motion`.
- Feel: calm, precise, a little like an instrument panel.

## Data and logic

- State: `{currency, subs: [{id, name, price, cycle, next, category, uses, trialEnd, cancelled}]}`
  in localStorage key `ringtally.v1`.
- `addCycle(date, cycle, anchorDay)` steps a date by one cycle, clamping to the month's last day.
- `chargesWithin(sub, start, days)` lists every charge date in the window (trial subs start at
  `trialEnd`).
- `monthly(sub)` normalises: weekly x 52/12, quarterly / 3, yearly / 12.
- `valueScore(sub)` = cost per use x 0.7 + monthly cost x 0.3 (uses 0 counts as 0.25 so it ranks
  worst). Top three with cost per use above 1.5 units are cut candidates.
- `overlaps()` groups active subs by category; groups of 2+ in streaming, music or news suggest
  keeping the most-used one and saving the rest.
- `futureValue(monthlySaving)` = P x ((1 + r)^n - 1) / r with r = 5%/12, n = 60.
- `buildIcs()` writes one VEVENT per sub with an RRULE matching the cycle and a VALARM two days
  before.
- Ring: angle = day offset / 365 x 360 degrees, starting at today at 12 o'clock; dots on the same
  day stack outward; radius scales with the square root of the amount.

## Edge cases

- Empty list: ring shows empty month segments and a friendly "Add your first subscription" note;
  stats show zero; exports still work (empty file with headers).
- Huge input: 100+ subs stay fast (ring dots are a single SVG redraw); prices above 100,000 are
  rejected.
- Invalid input: name required, price must be a positive number, date must be valid; inline error
  message, focus moves to the bad field.
- Reset: restores the sample data at once, with an Undo button in a toast (delete works the same way).
- Mobile: single column, no horizontal scroll at 360px, touch shows the tooltip on tap.
- Keyboard: each month segment is a Tab stop (Enter pins it); the ring's dots are one Tab stop with
  arrow keys moving through charges in date order, each with an aria-label; checkboxes, buttons and
  the form are reachable by Tab with visible focus rings; Escape closes the tooltip.

## Definition of done

- [ ] First load shows the sample ring, stats, radar, cut list and overlaps with no interaction.
- [ ] Hover/focus on a dot shows a tooltip and highlights its month total in the ring centre.
- [ ] Trial subscriptions show in the radar with the price they convert to.
- [ ] Ticking cancel updates ring, stats, and the savings banner with 5-year value.
- [ ] Overlap hints appear for categories with two or more services.
- [ ] Add form validates and adds a subscription; delete works; state persists after reload.
- [ ] Currency picker changes every amount.
- [ ] Calendar (.ics) and CSV export download valid files.
- [ ] Reset restores the sample data.
- [ ] No horizontal scroll at 360px; visible focus states; reduced-motion respected.
- [ ] `publish.py check` prints CHECK OK with no warnings.
