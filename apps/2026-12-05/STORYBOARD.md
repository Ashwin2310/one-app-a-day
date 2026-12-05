# Clearsit: Storyboard

**Story.** Priya runs exams for a sixth-form college. Results of the options fair just landed: 90
students, 16 courses, one hall of 120 seats and five exam days. Last year a late switch from
Biology to Psychology put a student into two papers at the same time, and nobody noticed until the
morning of the exam. She pastes the class list into Clearsit, and before she has finished reading
the header the timetable is there: no clashes, the hall never overflows, and a score tells her how
many students have back-to-back papers. She pins Maths to Monday morning because the external
invigilator only comes then, watches the rest rearrange, looks up the one student she was worried
about, and exports the CSV. She leaves feeling the timetable is provably right, not just probably.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | Header, roster panel with 90 sample students, settings (5 days, 2 periods, 120 seats), score cards, a full timetable grid and a coloured conflict graph | Nothing: first load | The sample is solved on load, so the first screenshot already shows the finished product and the "0 clashes" promise. |
| 2 | Score cards: sittings used vs proven minimum, back-to-back count, same-day count, fullest sitting | Reads the cards | Proof, not vibes: the lower bound shows when the sitting count cannot be beaten. |
| 3 | Conflict graph | Hovers a node | Neighbours stay lit, others fade; a tooltip says "MATH: 34 students, clashes with 9 courses". Chips for the same courses glow in the grid. |
| 4 | Replay overlay on the graph: nodes grey, a log line under it | Presses Replay solve | DSatur colours one course every 300 ms, log explains "PHYS: 5 coloured neighbours, earliest free sitting #3". The algorithm becomes visible. |
| 5 | Pin dialog for an exam chip | Clicks a chip, chooses "Mon AM", Pin | Solver re-runs with the pin fixed; the chip shows a pin icon; everything else moves to stay valid. An impossible pin is refused with the reason. |
| 6 | Student lookup | Types "Maya" | That student's chips glow and a strip lists her week; she has no back-to-back. |
| 7 | Settings | Sets days to 2 | If the calendar has fewer sittings than the minimum, a clear message says how many are needed. |
| 8 | Export | Clicks Export CSV | A CSV with day, period, course, students, seats downloads. Aha: done in a minute, and it is clash-free by construction. |

## Main screen wireframe

```
+--------------------------------------------------------------------------------+
| [logo] Clearsit  clash-free exam timetables         [Replay solve] [Export CSV] |
+-------------------------+------------------------------------------------------+
| ROSTER                  | [Sittings 6 / min 6] [Back-to-back 4] [Same day 11] [Peak 112/120] |
| +---------------------+ |------------------------------------------------------|
| | Ava Patel: MATH,... | |        Mon      Tue      Wed      Thu      Fri       |
| | Ben Okafor: HIST,...| |  AM  [MATH 34] [CHEM] [ .. ]   [ .. ]   [ .. ]        |
| | ...                 | |      [ART  12]                                       |
| +---------------------+ |  PM  [PHYS]   [ .. ]  ...                            |
| Days [5] Periods [2]    |------------------------------------------------------|
| Hall seats [120]        |  CONFLICT GRAPH (svg, nodes coloured by day)         |
| [Solve] [Sample] [Clear]|        o---o     o                                   |
| FIND A STUDENT [_____]  |      o  \ /  o--o    log: "PHYS takes sitting 3"     |
| student week strip      |                                                      |
+-------------------------+------------------------------------------------------+
```

At 360px the two columns stack (roster first, then scores in a 2x2 grid, timetable with days as
rows, then the graph at full width); nothing scrolls sideways.

## Visual direction

- Palette: paper `#F5F2EB`, card `#FFFFFF`, ink `#1B2230`, muted `#5D6676`, line `#E2DDD2`,
  accent `#2F5BEA`, warning `#C2410C`, success `#15803D`. Day colours: `#2F5BEA`, `#0E9F6E`,
  `#D97706`, `#C026D3`, `#DC2626`, `#0891B2`, `#7C3AED`, `#65A30D`, `#DB2777`, `#475569`.
- Typography: system UI stack (`-apple-system, Segoe UI, Roboto, sans-serif`) for UI, tabular
  numbers for scores, `ui-monospace` for the roster textarea.
- Motion: chips fade/slide 160 ms when the timetable changes; graph nodes transition fill; replay
  pulses each newly coloured node. All motion respects `prefers-reduced-motion`.
- Feel: a calm, exact, paper-and-ink office tool with bright day colours as the only loud thing.

## Data and logic

- State: `{rosterText, days, periods, seats, pins: {course: position}, query}` saved to
  localStorage; derived `model = {students[], courses[], index, adj (weights), enrol[]}` and
  `solution = {pos: Int[] per course, colours, lowerBound, cost, stats, order[]}`.
- `parseRoster(text)`: one student per line, `Name: A, B, C` (also `;` or tab). Course codes are
  trimmed and upper-cased; duplicates per student removed; bad lines are counted and reported.
- `buildGraph(model)`: weighted adjacency matrix of shared students.
- `lowerBound`: max over greedy cliques started from each vertex, and `ceil(sum seats / hall)`.
- `dsatur(model, seed, pins)`: pins pre-placed; then repeatedly pick the uncoloured course with the
  highest saturation (distinct neighbour colours), tie on degree then enrolment then seeded random,
  and give it the lowest colour with no conflicting neighbour and enough seats. 40 seeds, keep the
  fewest colours. Records the order and reason for Replay.
- `spread(classes, P)`: place k colour classes on P = days x periods positions as evenly as possible.
- `anneal(model, pos)`: cost per student = 6 per back-to-back pair in a day, 2 per other same-day
  pair, 1 per exams on consecutive days. Moves: relocate one exam to any feasible position, or swap
  two whole positions (if no pins inside). Feasible = no neighbour at the target, seats fit. Seeded,
  ~25k iterations, cooling geometric; keeps the best.
- `forceLayout(model)`: seeded Fruchterman-Reingold, 300 iterations, normalised to the SVG box.

## Edge cases

- Empty roster: grid shows a friendly empty state, scores show dashes, graph shows a hint.
- Huge roster (1,000+ students, 60 courses): parsing is linear, annealing iterations scale down so
  solving stays under about a second.
- Invalid lines (no colon, no courses): skipped and counted in a note under the textarea.
- A course larger than the hall: reported as impossible with the course name.
- Not enough sittings in the calendar: message states the minimum needed.
- Impossible pin (clash with another pin or seats): refused with the reason; pins on courses that
  disappear from the roster are dropped.
- Reset: "Sample" restores the sample, "Clear" empties the roster and pins.
- Mobile: single column, grid as rows, touch-friendly 44px targets.
- Keyboard: every chip and graph node is focusable; Enter opens the pin dialog; Esc closes it.

## Definition of done

- [ ] Sample roster solves on first load with zero clashes and visible scores.
- [ ] Timetable grid shows every course in exactly one sitting with seat load per sitting.
- [ ] Conflict graph renders, hover/focus highlights neighbours and the matching chips.
- [ ] Replay solve animates DSatur step by step with a readable log, and can be stopped.
- [ ] Pinning works, persists, and impossible pins are refused with a reason.
- [ ] Student lookup highlights the student's exams and lists their week.
- [ ] Settings changes re-solve; too-few-sittings and over-capacity are explained.
- [ ] Export CSV downloads a correct file.
- [ ] State persists in localStorage; Sample and Clear work.
- [ ] No horizontal scroll at 360px; visible focus states; reduced motion honoured.
- [ ] `publish.py check` prints CHECK OK with no warnings.
