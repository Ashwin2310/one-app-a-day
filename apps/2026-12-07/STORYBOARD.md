# Hourseam: Storyboard

**Story.** Maya runs a five-person product team split across San Francisco, New York, London, Bengaluru and Sydney. Every Monday she books the team call with a world clock, picks the hour that "mostly works", and moves on. Three months later Arjun in Bengaluru mentions, carefully, that he has taken every call at 10:30 p.m. since spring. Maya opens Hourseam: the team is already on screen as aligned bands of green, amber and midnight blue. She sees at a glance that there is no painless hour, picks the fairest slot, and then opens the rotation plan, which spreads the early and late calls so nobody carries more than their share. A note at the bottom warns her that London's clocks change in three weeks and the call will move by an hour for two people. She copies the invite text and feels, for the first time, that the schedule is fair and she can prove it.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a sample team of five on an aligned 24-hour timeline. Each row is coloured by cost (green work, amber stretch, violet personal, navy sleep). A live "now" line and local clocks tick. The best slot is already selected and highlighted. | Looks | Impressive in seconds: the shape of the problem (no hour is green for everyone) is visible immediately. |
| 2 | Under the timeline, a "Selected meeting" strip lists each person's local time and a cost badge. Right panel: Fairest slots, three cards with a score and worst-off person. | Clicks the second suggestion | The selection band jumps, local times and badges update; the user compares the trade-off between options. |
| 3 | The timeline itself. | Clicks or drags across a column, or focuses it and presses the arrow keys | Selection moves in 30-minute steps; the readout and the invite text update live. |
| 4 | Fair rotation panel: an 8-week table (date, start time in the view zone, worst person) and per-person bars: "Fixed slot" against "Rotation". | Reads the bars, changes duration to 60 min | The aha: with one fixed slot one person carries most of the pain; the rotation evens it out. |
| 5 | DST watch panel: "29 Mar: London moves +1h; your 15:00 meeting becomes 16:00 for Leila". | Changes the date | The scan follows the new date; clock changes that would silently break the meeting are spelled out. |
| 6 | Team editor: list of people with remove buttons and an add form (name, time zone, work start/end, works weekends). | Adds themselves with their own zone | Row appears in the timeline, scores and rotation recompute, everything is saved to localStorage. |
| 7 | "Copy invite" button and a toast. | Clicks Copy invite | Text listing the meeting in each person's local time is copied: the success moment. |

## Main screen wireframe

```
+--------------------------------------------------------------------------------------+
| (o) Hourseam  fair meeting times    [Date ▾] [Duration ▾] [View in ▾]   [Copy invite] |
+-----------------------------------------------------------+--------------------------+
| TIMELINE                     00   03   06   09   12   15  | FAIREST SLOTS            |
| Maya  San Francisco  07:12 |▓▓▓▓▓▓░░████████░░▒▒▒▒▓▓▓▓|  | [1] 16:00  score 9  ★    |
| Sam   New York       10:12 |▓▓▓░░████████░░▒▒▒▒▓▓▓▓▓▓|  | [2] 08:00  score 12      |
| Leila London         15:12 |░████████░░▒▒▒▓▓▓▓▓▓▓▓░░█|  | [3] 22:30  score 14      |
| Arjun Bengaluru      20:42 |███░░▒▒▒▓▓▓▓▓▓▓▓░░████████|  +--------------------------+
| Kai   Sydney         02:12 |▒▓▓▓▓▓▓▓▓░░████████░░▒▒▒▓|  | FAIR ROTATION (8 weeks)  |
|                            ^ now      [====selected==]   |  week  date  time  worst |
| Start time  [------o--------------------]                 |  bars: fixed vs rotation |
| SELECTED: Maya 08:00 ok · Sam 11:00 ok · Arjun 21:30 eve  +--------------------------+
| Legend: work · stretch · personal · sleep · weekend       | DST WATCH                |
+-----------------------------------------------------------+ TEAM editor + add form   |
```

At 360px the layout becomes one column: controls wrap into a 2x2 grid, row labels sit above each band instead of beside it, and the side panels stack below the timeline.

## Visual direction

- Palette: background `#0B1020`, surface `#121A2E`, raised `#18223A`, line `#26324F`, text `#E9EDF7`, muted `#94A0BD`, accent `#7DA2FF`. Cost colours: work `#3CCB98`, stretch `#E9B04B`, personal `#8C6FE0`, sleep `#1C2747`, weekend hatched `#4A3350`, danger `#FF7A7A`.
- Typography: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; times in `ui-monospace, "SF Mono", Menlo, monospace` with tabular figures. Bold 700 for numbers, 600 for headings, small caps labels with letter spacing.
- Motion and feel: calm night-sky dashboard. The selection band glides (transform transition 160 ms), the now line pulses softly, cards lift on hover. Respects `prefers-reduced-motion`.

## Data and logic

- State: `{team: [{id, name, tz, workStart, workEnd, weekends}], date: 'YYYY-MM-DD', duration: 30|45|60|90, viewTz, startSlot: 0..47}`. Saved to localStorage under `hourseam.v1`.
- Key functions: `offsetMinutes(tz, instant)`, `zonedMidnight(tz, date)`, `localParts(tz, instant)`, `halfHourCost(person, instant)`, `meetingCost(person, start, duration)`, `rankSlots(team, date)`, `planRotation(team, date, weeks)`, `scanDst(team, date, days)`, `inviteText()`, `render()`.
- Algorithm: offsets come from `Intl.DateTimeFormat(...).formatToParts` (wall-clock minus UTC). The view zone's midnight is found by iterating `guess = Date.UTC(y,m,d) - offset(guess)` until stable. Each of the 48 half hours gets a per-person cost (0 work, 2 stretch within an hour of work, 4 personal between 07:00 and 22:00, 10 sleep, +5 on Saturday/Sunday when weekends are off). A meeting costs a person the worst half hour it covers; slot score = sum + 1.5 x max. Rotation: for each of 8 same-weekday dates, choose among the 6 best slots of that date the one minimising the highest running total (ties: lower score). Fixed-slot baseline reuses week 1's best start time every week. DST scan checks each person's offset at noon UTC for every day in the next 16 weeks and reports changes.

## Edge cases

- Empty team: timeline shows an empty-state message with "Load sample team"; panels explain they need people.
- One person: still works; rotation shows a single bar.
- Huge input: team capped at 12 people with a clear message; names trimmed to 24 characters.
- Invalid input: unknown time zone or work end not after start shows an inline error and is not saved; corrupt localStorage falls back to the sample team.
- Reset: "Reset to sample" button restores the sample team and today's date.
- Meeting crossing midnight in the view zone: slots run past 24:00 into the next day correctly because costs use absolute instants.
- Mobile: single column, labels above bands, no horizontal scroll at 360px.
- Keyboard-only: timeline is a `role="slider"` with arrow, Home/End, PageUp/PageDown; all buttons and inputs are focusable with a visible ring; suggestion cards are buttons.

## Definition of done

- [ ] First load shows the sample team, timeline, selected best slot, suggestions, rotation and DST panels with no interaction.
- [ ] Clicking, dragging and arrow keys move the selection; readout, cost badges and invite text update.
- [ ] Fairest slots lists 3 non-overlapping options and selecting one moves the band.
- [ ] Rotation shows 8 weeks and compares fixed vs rotation per person.
- [ ] DST watch lists upcoming changes (or says there are none) for the chosen date.
- [ ] Add and remove people with validation; changes persist across reloads.
- [ ] Date, duration and view-zone controls all recompute everything.
- [ ] Copy invite copies text and shows a confirmation (with a fallback when the clipboard API is unavailable).
- [ ] No network requests, no console errors, no horizontal scroll at 360px, `publish.py check` prints CHECK OK.
