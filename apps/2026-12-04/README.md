# Gramfold

> Scale any recipe by servings, pan size or what's left in the fridge, in real kitchen units.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-04/)** · Category: 🛠️ Utility · Day 18 · 2026-12-04

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Home cooks constantly resize recipes: half a batch for two people, a 9x13 traybake squeezed into an 8-inch round, or a cake built around the 150 g of butter actually left. Ordinary recipe scalers just multiply numbers, so you get '0.375 cup' or '1.33 eggs', they cannot scale by pan area, and they never turn cups into grams because that depends on what the ingredient is.

**Who it's for:** Home cooks and bakers who adapt recipes to a different crowd, a different tin or a short supply of one ingredient.

## The solution

Paste a recipe in plain text and Gramfold parses every line, then scales it three ways: by servings, by the ratio of two pan areas, or by the amount you have of one limiting ingredient. Results come back as measurements you can actually spoon out (1/3 cup + 1 tbsp, 1 1/2 tsp), or as grams using a built-in density table for 40 common ingredients.

## How it works

1. A line parser reads quantities in any common form (2, 1.5, 1/2, 1 1/2, the ½ glyph, ranges like 2-3), a unit with its spelling variants, and the ingredient name; lines without a number pass through unchanged.
2. Each quantity is normalised to a base unit (millilitres for volume, grams for weight, a count for eggs and cloves) and multiplied by the scale factor.
3. The factor comes from servings (target / original), pan area (rectangles w x h, rounds πr²) or a limiting ingredient (amount you have / amount the recipe needs, converted between units through the ingredient's density).
4. A greedy kitchen-unit fitter rewrites volumes as cups in quarters and thirds plus tablespoons and teaspoons, and picks the combination with the smallest error.
5. In grams mode the ingredient name is matched against a density table (longest keyword wins) to turn cups and spoons into weights; eggs and other counted items round to the nearest half with a note.

## Features

- Three scaling modes: servings, pan size (with a to-scale drawing of both pans) and 'I only have…' limiting ingredient
- Kitchen-friendly fractions instead of decimals: 1/3 cup + 1 tbsp, never 0.396 cup
- Cups and spoons to grams for 40 ingredients, or everything into US measures
- Tick-off checklist for mise en place and one-click copy of the scaled recipe
- Recipe box that saves your recipes in the browser, with three samples to start
- Warnings for awkward results such as half eggs or tiny leavening amounts

## Under the hood

- Regex-based ingredient parser that handles unicode vulgar fractions, mixed numbers, ranges and 30 unit spellings
- Pan geometry turned into a live SVG drawn to a common scale so the size difference is obvious at a glance
- Greedy measure fitter that searches cup fractions and spoon remainders and keeps the closest combination
- Zero dependencies: vanilla JS, state saved to localStorage, works offline

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Open the app: the sample brownies are already scaled from an 8x8 square pan to a 9x13 tray.
2. Switch the output to Grams and watch cups of flour and sugar turn into weights.
3. Choose 'I only have…', pick butter and type 150 g: every other line rescales around it.
4. Paste your own recipe into the box, set the servings and tick ingredients off as you measure.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
