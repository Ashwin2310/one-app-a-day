# Brimplate

> A macro tracker that plans your next meal from what's in your kitchen to hit today's goals.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-13/)** · Category: 🛠️ Utility · Day 24 · 2026-12-13

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Macro trackers are good at telling you at 6 pm that you are still 59 g of protein short with 780 kcal left, and useless at telling you what to do about it. People who lift, diet or manage a condition end up guessing portions, overshooting fat or calories, or eating a protein bar they did not want. The usual apps log the past; none of them solve the gap with the food you actually have.

**Who it's for:** Anyone counting calories and macros who wants a straight answer to 'what should I eat now?' instead of another red number.

## The solution

Brimplate logs your meals against daily calorie, protein, carb and fat targets, then treats the gap as an optimisation problem. You tick the foods in your kitchen, and it searches every combination of one to three of them, solves the best portion of each, and offers ready-to-log plans that land closest to all four targets at once, in real units like eggs and slices.

## How it works

1. Every food stores calories, protein, carbs and fat per 100 g, plus an optional natural unit (one egg = 50 g, one slice = 40 g).
2. The remaining gap is today's targets minus what is logged, floored at zero; each macro's error is divided by its daily target so grams of fat and kilocalories weigh fairly.
3. For every combination of one, two or three pantry foods, a bounded coordinate-descent least-squares solve finds the portion of each food that best closes the weighted gap.
4. Portions are capped at realistic servings, rounded to whole units or 5 g steps, tiny portions are dropped, and each plan is rescored with an extra penalty for going over calories.
5. The best plan for each distinct lead food is kept, so the top three feel genuinely different, each shown with a projected end-of-day bar per macro and one tap to log it.

## Features

- Four live rings for calories, protein, carbs and fat, with exact grams remaining
- Fast keyboard food search across 40 built-in foods plus your own custom foods
- Fill the gap: three ready-to-log meal plans from only the foods you ticked as in your kitchen
- Meals grouped by breakfast, lunch, dinner and snacks, with undo on delete
- Seven-day calorie chart with a target line and a daily accuracy score
- Editable targets with a protein-per-kg helper and automatic calorie check
- Everything saved in localStorage, with JSON export and a one-tap reset to the demo day

## Under the hood

- Exhaustive search over every 1-3 food pantry combination (2,000+ for a typical kitchen), each solved by bounded coordinate descent, in about 15 ms
- Target-normalised weighted least squares with an asymmetric calorie-overshoot penalty applied after rounding
- Hand-drawn SVG rings and week chart built from plain DOM calls, no libraries or canvas
- Immutable state updates with a single render pass and schema-checked localStorage loading

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Look at the rings: the demo day has breakfast, lunch and a snack logged, with 59 g of protein still to go.
2. Read the three plans under 'Fill the gap' and press 'Log as dinner' on the one you like.
3. Untick Salmon in the Kitchen list and watch the plans rebuild around what is left.
4. Search for 'oat' in the add-food box, press Enter, set the grams and press Enter again to log it.
5. Open Targets, change your weight or protein per kg, and see the gap and plans update.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
