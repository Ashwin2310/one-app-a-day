# Quarrylight

> Design a stained glass window, watch it light a room, then print the cutting pattern.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-15/)** · Category: 🎨 Design · Day 26 · 2026-12-15

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Hobby glaziers usually sketch a window on paper, cut the glass, and only then discover that a piece is too thin or too sharp to score without snapping. A general drawing tool will happily let you draw a shape no glass cutter can make, and it cannot show how the colours will look with sun behind them.

**Who it's for:** Stained glass beginners and hobbyists planning a panel, and anyone who wants to play with colour and light.

## The solution

Quarrylight builds every window from a Voronoi diagram inside a convex frame, so every lead line is a straight cut and no piece has an inside corner. It measures each piece at real size as you edit, flags the ones likely to break, and can repair them for you. A simulated room shows the coloured light moving across the floor from morning to evening.

## How it works

1. A layout such as a rose, a sunrise or a sunflower spiral places one seed point per piece of glass.
2. Each piece starts as the whole window frame and is clipped by the halfway line to every nearby seed, which gives a convex Voronoi cell.
3. Every cell is measured in millimetres: area, width at its narrowest, and sharpest corner. Anything past your limits is flagged.
4. Fix weak pieces nudges flagged seeds and their neighbours towards the centre of their cells (Lloyd relaxation), and merges a piece away only if nudging is not enough.
5. For the room view, each row of floor pixels is traced back along the sun's direction to the row of glass that lights it, and translucent slices of the window build up the visible beam.
6. The cutting pattern shrinks every piece by half the gap that lead came or copper foil needs, then numbers it and writes an SVG in true millimetres.

## Features

- Four window shapes and five layouts, from a cathedral rose to a winding river
- Paint, move, add and remove pieces directly on the glass, with optional mirror symmetry and undo
- A daylight slider that swings the sun and throws your colours across a stone floor
- Live cut check that flags thin or sharp pieces, with one-click repair
- Cut list with piece count and area per glass, plus the total length of lead or foil seam
- True-scale numbered cutting pattern in SVG, artwork SVG and a high-resolution room PNG
- Share link that stores the whole window in the URL, and autosave in the browser

## Under the hood

- From-scratch Voronoi by half-plane clipping, with a distance cut-off so dragging stays live at 160 pieces
- Scanline floor projection and volumetric light shafts in plain Canvas 2D, with no WebGL
- Minimum width of each convex piece found by testing the polygon's span across each of its edges
- Convex polygon insetting for the came or foil allowance, reusing the same half-plane clipper
- Compact share links: five characters per piece, validated on load

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Drag the Daylight slider, or press Play the day, and watch the colours cross the floor.
2. Pick a glass under the window and paint a few pieces. Mirror keeps both sides matched.
3. Set the finished width to 25 cm and watch the pieces that are now too thin light up red, then press Fix weak pieces.
4. Open the Cutting pattern view to see every piece numbered at real size.
5. Download the cutting pattern SVG and print it at 100%.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
