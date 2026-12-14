# Wreathdraw: Storyboard

**Story.** Maya organises her family's gift swap every December. Ten people come, including three households, a new couple (Sam and Noor) who want to buy for other people, and an aunt who complains if she gets the same person two years running. Last year Maya pulled names from a hat, redrew three times, and then had to keep every pair secret because she had seen them all. This year she opens Wreathdraw. The family is already on a wreath with the rules drawn in, and the centre says how many valid draws exist. She presses "Draw names", ticks "keep pairs hidden from me", and sends each person their own link. She feels relieved: the draw is fair, provably, and she doesn't know a single pair.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: a sample family of 10 on a wreath, households in matching colours, dashed red lines for blocked pairs, the centre reads "87,750 valid draws", gold arrows already showing one draw, the fairness heatmap filled | Reads the screen | The idea lands at once: rules as a picture, plus proof that a fair draw exists |
| 2 | Pressing "Draw names" clears the arrows and redraws them one by one around the ring; a status line says "Every one of the N valid draws was equally likely" | Clicks Draw names | The core action is quick and satisfying, and the fairness claim is explicit |
| 3 | Clicking Sam then Lin on the wreath adds a dashed line; count and heatmap update; the old draw is cleared because the rules changed | Clicks two nodes | Rules are edited directly on the picture; numbers prove the effect |
| 4 | Mode switch "Any pairing / One big loop"; in loop mode the arrows form a single cycle around the group | Picks One big loop, draws | Supports the reveal-chain game families play in person |
| 5 | Group panel: rows with name and household fields; changing three households to "Chen" turns six nodes red and shows "Lin, Jun, Mei, Ada, Femi and Priya can only give to 4 people between them" | Edits households | Instead of "draw failed", the user sees exactly who causes the bottleneck and how to fix it |
| 6 | "Keep pairs hidden from me" ticked: the wreath shows sealed envelopes instead of arrows; the Reveal links list gives one Copy button per person | Copies Ana's link | The organiser can run the draw without spoiling it |
| 7 | Opening a reveal link: a full-screen card "Hi Theo, tap to unwrap" then "You're buying for Priya", with budget, date and event | Opens the link and unwraps | The success moment for each participant, with no sign-up and no server |

## Main screen wireframe

```
+-------------------------------------------------------------------------------------+
| (*) WREATHDRAW   fair gift-swap draws                         [Reset demo]          |
+---------------------------+-------------------------------------+-------------------+
| GROUP (10)                |            .  Maya  .               | THE DRAW          |
| [Maya    ] [Rivera ] [x]  |      Noor ·            · Theo       | (Any pairing|Loop)|
| [Theo    ] [Rivera ] [x]  |    Sam ·    87,750       · Lin     | [x] avoid last yr |
| ...                       |    Femi ·  valid draws    · Jun     | [ ] hide pairs    |
| [+ name] [household] [Add]|      Ada ·            · Mei         | Budget Date Event |
| BLOCKED PAIRS             |            ' Priya '                | [ Draw names ]    |
| Sam - Noor  [x]           |  status / diagnosis line            | [Save as last yr] |
| [sel] [sel] [Block]       +-------------------------------------+-------------------+
|                           | FAIRNESS HEATMAP 10x10        | REVEAL LINKS (Copy)  |
+---------------------------+-------------------------------+-----------------------+
```

At 360px the columns stack: wreath and draw controls first, then group, heatmap (scrolls inside its own box), and links.

## Visual direction

- Palette: pine night `#0E211C` background, panel `#15302A`, line `#2A4A41`, cream text `#F5EEDF`, muted `#A9BDB4`, cranberry `#D9475A` (blocked pairs, errors), gold `#E7BC5E` (draw arrows, primary button), sage `#8CC5A0` (success). Household colours: gold, sage, sky `#7FB6E0`, plum `#C792D8`, coral `#F0907A`, mint `#6FD3C4`.
- Typography: headings in a system serif (`Iowan Old Style`, `Palatino`, `Georgia`); UI in `system-ui`; numbers use `tabular-nums`.
- Motion: arrows draw in with a stroke-dashoffset transition, staggered around the ring; nodes lift on hover and focus; reduced-motion users get instant arrows.
- Feel: a warm winter evening, calm and crafted, not clip-art festive.

## Data and logic

- State: `{people:[{id,name,house}], blocked:[[idA,idB]], last:{giverId:receiverId}, avoidLast, mode:'any'|'loop', hidden, budget, date, event, draw:{giverId:receiverId}|null}` saved to `localStorage`.
- `allowedMatrix(state)` gives n×n booleans: not self, not same non-empty household, not a blocked pair, not last year's receiver when avoidLast.
- `countAny(allowed)` is a backward DP over receiver bitmasks: `g[mask]` = ways for givers `popcount(mask)..n-1` to finish. A forward pass `f[mask]` gives exact pairing probabilities `P(i→j) = Σ f[mask]·g[mask|j] / g[0]`.
- `sampleAny` walks givers in order and picks receiver j with weight `g[mask|j]`, so the draw is uniform over all valid draws.
- Loop mode: `dp[mask][v]` = Hamiltonian paths from person 0 through mask ending at v (n ≤ 16), sampled backwards for a uniform random cycle; the heatmap is estimated from 600 sampled loops.
- `diagnose(allowed)`: Kuhn augmenting-path matching; if it is not perfect, the alternating tree from an unmatched giver gives a set of k givers with only k−1 possible receivers (Hall's theorem).
- Groups above 20 (any) or 16 (loop): randomised backtracking, most constrained giver first, with a step budget.
- Reveal links: `#reveal=` + base64url of a random 4-byte key followed by the JSON payload XOR-ed with that key. This is a scramble against glancing, not encryption, and the UI says so.

## Edge cases

- Empty group or fewer than 3 named people: Draw is disabled with "Add at least 3 people".
- Duplicate or blank names: the row is flagged and drawing is blocked until it is fixed.
- Huge input: up to 40 people; past 20 the count shows "more than can be counted here" and the heatmap is estimated by sampling.
- Invalid input: names over 30 characters are trimmed; a damaged reveal link shows a friendly error card.
- Impossible rules: diagnosis names the bottleneck people and highlights them on the wreath; loop mode falls back to suggesting Any pairing.
- Reset: "Reset demo" restores the sample family after a confirm.
- Mobile: single column, wreath scales to width, heatmap scrolls inside its own box, 44px tap targets.
- Keyboard: every wreath node is a focusable button (Enter or Space selects); the pair picker offers the same function as clicking; visible focus rings throughout.

## Definition of done

- [ ] First load shows the sample family, blocked lines, a count, an existing draw and a full heatmap
- [ ] Draw names animates a valid draw; every rule is respected (checked in code before display)
- [ ] Clicking two nodes or using the pair picker toggles a blocked pair; count and heatmap update
- [ ] Households, avoid last year, and save as last year all work and persist after reload
- [ ] One big loop mode produces a single cycle through everyone
- [ ] Impossible rules show the named bottleneck and red nodes, not a generic error
- [ ] Hidden mode hides arrows and heatmap pairs; reveal links open a working reveal card
- [ ] No console errors, no network requests, no horizontal scroll at 360px, keyboard usable
