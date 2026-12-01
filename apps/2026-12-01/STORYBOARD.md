# Tallyknot: Storyboard

**Story.** Maya organised a cabin weekend for eight friends. On the drive home the group chat fills
with receipts: the cabin, two fuel stops, kayaks, a big dinner, wine, brunch. Someone suggests
"everyone pay back whoever paid", and Maya counts more than twenty transfers. She opens Tallyknot,
types in the receipts, and watches a knot of arrows collapse into five payments, with a short
explanation of why five is the fewest possible. She ticks them off as the money arrives. She feels
organised and a little smug.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | First load: sample "Cabin weekend" with 8 people and the expenses. The scoreboard shows *Naive 26 · Greedy 6 · Tallyknot 5*. The graph shows the 5 settled arrows, with nodes ringed by zero-sum group | None | Impressive in 10 seconds: the result and the proof are visible straight away |
| 2 | Graph toggle reads **Before / After** | Click **Before** | The arrows redraw as the naive tangle of per-receipt payments, which makes the problem visible |
| 3 | Same graph | Click **After** | The tangle collapses into the minimal plan with a stroke-draw animation. This is the "aha" |
| 4 | Left panel: "Add expense" form (what, amount, paid by, split among chips, equally or by shares) | Add "Taxi 36, Ben, Ben + Cleo + Dev" | Balances, plan, groups and scoreboard recompute instantly |
| 5 | Expense row switched to "By shares" with number inputs per person | Give Gus 2 shares | Shares update in cents; balances still sum to exactly zero |
| 6 | People strip | Add "Ivy", remove someone with no expenses | The graph relayouts. A person still used in an expense can't be removed, and a hint explains why |
| 7 | Settlement plan list: "Hana → Ana  €186.00", each with a tick box | Tick two payments, press **Copy plan** | Ticked rows fade and are saved. The clipboard gets a plain-text plan for the group chat |
| 8 | "Why 5?" card: the groups listed with their members and sums (0.00 each) and the formula n − g | Read | The proof: 8 active people, 3 zero-sum groups, so 8 − 3 = 5 payments, the minimum |

## Main screen wireframe

```
+--------------------------------------------------------------------------------------+
| TALLYKNOT  Settle a group's debts in the fewest payments   [Trip] [€] [Sample][Clear] |
| [ Naive 26 ]  [ Greedy 6 ]  [ Tallyknot 5 ★ ]  [ Total spent €1,967 ]                |
+------------------------------+-------------------------------------------------------+
| PEOPLE  (Ana)(Ben)(Cleo)...+ |  DEBT GRAPH                    [ Before | After ]    |
|------------------------------|        (Ana)   (Ben)                                  |
| ADD EXPENSE                  |   (Hana)    ↘    ↗  (Cleo)        nodes ringed by      |
|  What [______] Amount [___]  |   (Gus) ──→  (Dev)                group colour        |
|  Paid by [Ana v]             |       (Fay)   (Eli)                                   |
|  Split: (Ana)(Ben)(Cleo)...  |-------------------------------------------------------|
|  (•) Equally ( ) By shares   |  SETTLEMENT PLAN [Copy plan] |  BALANCES (diverging)  |
|  [ Add expense ]             |  [ ] Hana → Ana  €186.00     |  Ana   ██████ +€348    |
|------------------------------|  [ ] Fay → Ana   €162.00     |  Ben ██ −€103          |
| EXPENSES (10)  total €1,967  |  ...                         |                        |
|  Cabin   Ana  €600  8 ppl  ✕ |------------------------------------------------------ |
|  ...                         |  WHY 5?  groups: {Hana,Ana,Fay} = 0.00 ... 8 − 3 = 5  |
+------------------------------+-------------------------------------------------------+
```

At 360px everything stacks in one column: scoreboard as a 2×2 grid, then graph, plan, balances,
why, people, add-expense form and expense list. Chips wrap and nothing scrolls sideways.

## Visual direction

- **Palette:** paper `#F4EFE6`, card `#FFFDF8`, ink `#1D2433`, muted ink `#5D6577`, rule `#E2D9C8`,
  owed / creditor green `#2F8F6B`, owes / debtor coral `#D9573B`, accent gold `#E0A526`,
  naive tangle grey `#9AA1AE`. Group ring colours: `#3B6FD9 #E0A526 #8C4FD1 #2F9DA8 #D14F8C #6E8B2F`.
- **Typography:** headings in a system serif (`"Iowan Old Style", "Palatino Linotype", Georgia, serif`),
  UI in `system-ui`, money in `ui-monospace` with `tabular-nums`.
- **Motion and feel:** a calm ledger on paper. Arrows draw in with a stroke-dashoffset animation
  (~600 ms, staggered) when the view changes, nodes ease to new positions on resize or regroup, and score numbers tick.
  All motion is disabled under `prefers-reduced-motion`.

## Data and logic

- **State:** `{trip, currency, people:[{id,name}], expenses:[{id,what,cents,payer,split:'equal'|'shares', shares:{personId:number}}], paid:{"from>to>cents":true}, view:'after'|'before'}`
  persisted to `localStorage` under `tallyknot.v1`.
- **Key functions:** `shareCents(expense)` splits the amount into integer cents and hands out
  remainders in a fixed order. `balances(state)` returns paid minus owed per person. `naiveEdges(state)`
  nets per-receipt debts by pair. `greedySettle(bal)` always pays largest debtor to largest creditor.
  `optimalSettle(bal)` runs the bitmask DP, backtracks the zero-sum groups and settles each group greedily.
  `render*()` functions draw the scoreboard, graph, plan, balances, why card and forms.
- **Algorithm:** with n non-zero balances, precompute `sum[mask]` for all 2ⁿ masks (lowest-bit
  recurrence). `dp[mask] = max_i dp[mask ^ bit_i] + (sum[mask] == 0)`. Then n − dp[full] is the
  minimum number of transfers. Backtracking picks, at each step, a removal that keeps the dp
  value consistent. Masks on that chain with sum zero mark group boundaries, and the difference
  between consecutive zero masks is one group. Above 20 active people, fall back to greedy and say so.

## Edge cases

- **Empty input:** no expenses or everyone at zero shows "All square, nobody owes anything" with an
  empty graph state and a scoreboard of zeros.
- **Huge input:** more than 20 non-zero balances switches to greedy with a visible note. Amounts are
  capped at 1,000,000 per expense and names at 24 characters.
- **Invalid input:** amount ≤ 0 or not a number, no participants, or all shares zero shows an inline
  error and adds nothing. Duplicate or blank names are rejected.
- **Reset:** "Sample" asks for confirmation, then restores the sample trip. "Clear" empties to a blank trip.
- **Mobile:** single column at 360px, wrapping chips, graph SVG scales by viewBox, tap targets ≥ 40px.
- **Keyboard-only:** every control is a real button, input or checkbox with a visible focus ring.
  The Before/After toggle is a pair of `aria-pressed` buttons, and plan updates are announced via `aria-live`.

## Definition of done

- [ ] First load shows the sample trip already settled, with scoreboard, graph, plan, balances and proof
- [ ] Optimal plan count equals n − (number of zero-sum groups) and is ≤ greedy ≤ naive
- [ ] Before/After toggle redraws the graph with animation; reduced motion respected
- [ ] Add/delete expense, equal and by-shares splits all work; balances always sum to 0 cents
- [ ] Add/remove/rename people; can't remove someone used in an expense (hint shown)
- [ ] Tick payments (persisted), copy plan to clipboard with a fallback, reset and clear
- [ ] Currency symbol and trip name editable and persisted
- [ ] No horizontal scroll at 360px; labels, focus states and contrast OK; no console errors; no network requests
