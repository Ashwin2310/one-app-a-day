# Marblewake

> Float ink, pull combs, and export real marbled paper patterns as crisp vector art.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-18/)** · Category: 🎨 Design · Day 29 · 2026-12-18

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Bookbinders, stationers and designers love marbled paper, but making it takes a tray of thickened water, hours of prep, and one wrong pull ruins the sheet for good. Stock scans are locked to one size and one set of colours. Liquify-style image filters smear pixels, so the fine veins that make marbling beautiful turn to mush.

**Who it's for:** Bookbinders, stationery and packaging designers, and anyone who wants an original marbled endpaper, card or wallpaper without the mess.

## The solution

Marblewake is a marbling tray that runs on geometry instead of pixels. Every ink drop is an outline, and every comb, wave, swirl or stylus stroke bends those outlines with an area-preserving formula, so edges stay sharp at any size. Each pull is kept as a step in a recipe, so you can retune the first comb after the last one, swap every ink, and export SVG or PNG.

## How it works

1. A drop of ink with radius r pushes everything already floating outward: a point at distance d from the centre moves to the distance sqrt(d² + r²), which keeps every other ink's area exactly the same.
2. A comb slides each point along the pull direction by an amount that fades exponentially with its distance from the nearest tine. Waves use the same kind of slide with a sine profile.
3. A swirl rotates each point around a centre by an angle that depends only on its radius, and the stylus carries ink along a small divergence-free flow, so ink is moved but not created or lost.
4. Whenever a pull stretches an outline, the long edges are split before the formula is applied, and extra points are placed exactly on the tine lines, so the tips stay sharp.
5. The finished outlines are painted in the order the ink was dropped. The same outlines, lightly simplified, become the paths in the SVG file.

## Features

- Six tools on a live tray: single drops and ink rings, sprinkle, comb, wave, swirl and a freehand stylus
- Seven one-click patterns based on traditional marbling, including stone, gel-git, nonpareil and French curl
- An editable recipe: select any earlier step, retune or delete it, and the whole sheet is recalculated
- A timeline to scrub through the making, and a replay that performs every drop and pull
- Recolour all five inks and the bath at any time, or pick one of eight ready-made ink sets
- Live previews on a quarter-bound book, a lined envelope and a phone wallpaper
- Export layered SVG, PNG up to 4800 px on the long edge, or a link that holds the full recipe

## Under the hood

- Vector simulation in plain JavaScript: typed-array outlines, adaptive edge splitting and no pixel smearing
- Each step's result is cached and checked by reference, so editing step 5 never recalculates steps 1 to 4
- Seeded random numbers make every sprinkle reproducible from a few numbers in the recipe
- SVG paths use Douglas-Peucker simplification and relative integer coordinates to keep files small
- Shared links are validated field by field, with every number clamped, before anything is drawn

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Pick Nonpareil under Patterns, then press Replay to watch the sheet being made
2. Choose the Comb tool and drag across the tray: the drag sets the direction and length of the pull
3. Select an earlier step in the Recipe and move its Tine spacing slider to rework the finished sheet
4. Switch to a different ink set and look at the book, envelope and phone previews
5. Download the SVG and zoom in as far as you like

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
