# Ledgerwick: Storyboard

**Story.** Sam freelances and has to hand a categorised list of last month's spending to their
accountant by Friday. The bank's CSV is 72 lines of noise: "SQ *BLUE FERN 0423", "AMZN MKTP
US*2K4L1", "TFL TRAVEL CH". The banking app's own categories called a hardware shop "Entertainment"
and cannot be corrected. Sam drops the CSV into Ledgerwick, labels eighteen rows, and the other fifty-four
fill themselves in with a confidence bar each. When one looks wrong, the Why panel shows the word
that misled it; one correction and every similar row flips. Ten minutes later the list is exported
and Sam trusts it, because every decision was explained.

## Frames

| # | Screen (what the user sees) | User action | What happens / why it matters |
|---|---|---|---|
| 1 | Header with stats (labelled 12 / 72, accuracy, confident count), Ask me queue, transaction table with category chips and confidence bars, spending chart, Why panel | Nothing: first load | The sample month is already trained and predicted, so the first screenshot shows the product working. |
| 2 | Why panel for the selected row: predicted category, top 3 alternatives with probabilities, token list with weight bars | Clicks a predicted row | Each token shows how strongly it voted ("uber" +2.9 Transport). The model is inspectable, not a black box. |
| 3 | Ask me card with three uncertain rows, each with category buttons for the two likeliest plus a full picker | Clicks the right category | Row becomes labelled (solid chip), model retrains in under a millisecond, rows whose prediction changed flash, the queue refills. |
| 4 | Category chip on a row opens a select | Corrects a wrong prediction with the keyboard or mouse | Same retrain; accuracy (leave-one-out over labelled rows) updates in the header. |
| 5 | Threshold slider (50 to 99 %) with "Accept 41 confident" button | Drags slider, presses Accept | All predictions above the threshold become labels; counts and chart update. |
| 6 | Filter tabs (All, Predicted, Labelled, Low confidence) and search box | Types "amzn" | Table narrows; useful for checking a merchant's rows. |
| 7 | Import dialog with textarea and file picker | Pastes own CSV, presses Import | Tolerant parser finds date, description and amount columns; new rows appear unlabelled and are predicted from existing labels. |
| 8 | Export button | Clicks Export CSV | Downloads date, description, amount, category, source (you / model), confidence. Aha: a month categorised from a couple of dozen clicks. |

## Main screen wireframe

```
+-------------------------------------------------------------------------------------+
| [mark] Ledgerwick  teach it a few, it sorts the rest   [Import] [Export CSV] [Reset] |
| [Labelled 18/72] [Accuracy 92%] [Confident 41] [Spent £2,140]                       |
+-------------------------------------------------------+-----------------------------+
| ASK ME (most uncertain)                               | WHY THIS CATEGORY           |
| [SQ *HALF MOON 0091  -£14.20  (Dining)(Groceries)(..)]| SQ *BLUE FERN 0423  -£4.10  |
| [...]                                                 | Dining 88% ███████▉         |
|-------------------------------------------------------| Groceries 7%  Shopping 3%   |
| [All][Predicted][Labelled][Unsure]  [search____]      | tokens:                     |
| Date   Description               Amount  Category  ▮▮ | fern  ████ +2.1             |
| 03 Nov TESCO STORES 2231         -42.10  [Groceries]  | blu   ██ +1.0  ...          |
| 03 Nov UBER *TRIP HELP.UBER.COM  -11.40  (Transport)▮ |-----------------------------|
| ...                                                   | SPENDING BY CATEGORY        |
| Confidence ≥ [====o----] 80%  [Accept 41 confident]   | Groceries ███████ £412      |
+-------------------------------------------------------+-----------------------------+
```

At 360px the right column stacks under the table; the table drops the date column into the
description line and keeps description, amount and category.

## Visual direction

- Palette: paper `#F6F2EA`, ink `#1E1B16`, muted ink `#6B6358`, rule `#DDD5C7`, card `#FFFDF8`,
  accent ledger green `#1F6F5C`, highlight amber `#E3A008`, warning rust `#B5462E`.
  Category colours: Groceries `#3C8D5A`, Dining `#D2691E`, Transport `#2F6DB5`, Shopping `#8E4FB5`,
  Bills `#5B6B7A`, Subscriptions `#C23B6E`, Health `#1A9AA0`, Travel `#B58A1F`, Income `#2E7D32`.
- Typography: system UI stack for interface, `ui-monospace, SFMono-Regular, Menlo` for amounts and
  descriptions (they are bank strings), tabular numbers.
- Feel: an accountant's ledger, warm paper, fine rules, solid chips for your labels and dashed
  outline chips for predictions. Motion is small: a 600 ms amber flash on rows whose prediction
  changed, bars ease width over 300 ms; all disabled under `prefers-reduced-motion`.

## Data and logic

- State: `{rows: [{id, date, desc, amount, label|null}], selectedId, filter, query, threshold}`
  saved in localStorage. Predictions are derived, never stored.
- `features(row)`: clean description (uppercase noise, digits, `*`, `#`, store codes, card words
  removed), word tokens of length ≥ 2, character trigrams of each word padded with `^`/`$`, plus
  `sign:in|out` and `amt:<bucket>` (log-scale bucket).
- `train(rows)`: per category, document count and token counts; vocabulary size.
- `score(model, feats)`: log prior + Σ log((count+1)/(total+V)); softmax to probabilities.
- `explain`: per token, log P(t|winner) − mean log P(t|others) gives its push.
- `askRows()`: unlabelled rows scored by (1 − (p1 − p2)) × (1 + log2(1 + similar rows sharing a word)), one per merchant, top 3. Tokens no labelled row contains are skipped when scoring.
- `looAccuracy`: for each labelled row, subtract its counts from the model, predict, compare.
- Categories are a fixed list of nine; prediction needs at least one label in two categories.

## Edge cases

- Empty table: friendly empty state with "Load sample" and "Import CSV" buttons.
- No labels or a single category labelled: predictions hidden, a hint says to label two kinds.
- Huge input: import capped at 5,000 rows with a message; table renders the first 400 filtered
  rows with a "showing N of M" note.
- Invalid CSV: rows without a description or numeric amount are skipped and counted in the
  import message; nothing crashes.
- Reset: confirm dialog, then reloads the sample month.
- Mobile 360px: single column, no horizontal scroll, touch-sized chips (≥ 36px).
- Keyboard: every row is a button-like focusable element; Enter selects; category select is a
  native `<select>`; Ask me buttons are real buttons; visible focus ring.

## Definition of done

- [ ] Sample month loads trained, with predictions, chart, Why panel and Ask me filled.
- [ ] Clicking a row shows its probabilities and weighted tokens.
- [ ] Labelling from Ask me or the select retrains, flashes changed rows and updates stats.
- [ ] Accuracy is leave-one-out over labelled rows whose category has another label to learn from.
- [ ] Threshold slider and Accept confident work.
- [ ] Filters and search work.
- [ ] CSV import (paste and file) and export work; state persists across reloads.
- [ ] Empty, invalid and one-category states handled.
- [ ] No horizontal scroll at 360px; focus visible; no network requests.
