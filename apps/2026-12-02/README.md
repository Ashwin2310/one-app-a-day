# Quiltmark

> Stitch seamless Truchet patterns tile by tile, then export them as SVG, PNG or CSS.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-02/)** · Category: 🎨 Design · Day 17 · 2026-12-02

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Designers and developers constantly need a subtle repeating background for a landing page, slide or packaging, in their own brand colours. Pattern sites hand out fixed presets that rarely match the palette, often show a seam where the tile repeats, and lock the vector file behind a paywall. Drawing a tileable pattern by hand in a vector editor means fiddling with edge alignment for an hour.

**Who it's for:** Web designers, front-end developers and makers who want an original, on-brand repeating pattern without opening a vector editor.

## The solution

Quiltmark builds patterns from Truchet tiles: small square motifs whose lines meet every edge at the same points, so any grid of them repeats with no seam. You pick a motif, palette, grid and symmetry, click individual tiles to turn them, and the stage shows your tile repeated on all sides so you can see it is seamless. One click gives you a clean SVG, a crisp PNG or a ready-to-paste CSS background.

## How it works

1. Every motif is drawn once in a unit square; its strokes and shapes touch the edges only at the corners or the edge midpoints, which is what makes any arrangement connect.
2. A seeded random generator (mulberry32) picks a rotation of 0, 90, 180 or 270 degrees for each cell, so the same seed always reproduces the same quilt.
3. Symmetry modes fill only one quadrant at random and mirror it, translating each rotation through a per-motif mirror table (corner motifs and edge motifs mirror differently).
4. The repeating unit is the whole N by N grid, emitted as one standalone SVG; the stage places eight copies around it with SVG <use> so seams would be visible instantly.
5. Exports reuse that SVG string: as a file download, as a URL-encoded data URI inside a CSS background rule, and rasterised through an offscreen canvas for PNG.

## Features

- Six seamless motifs: Arcs, Ribbons, Diagonals, Triangles, Fans and Half-moons
- Click (or arrow keys plus Enter) to rotate any single tile; mirrored partners turn with it
- Symmetry modes: none, mirror left-right, kaleidoscope (four-way) and checkerboard alternation
- Palette controls for background, ink, accent and an optional second background for a checker
- Accent ratio, stroke weight, grid size and seed sliders with live redraw
- Curated presets plus a Surprise me button that rolls a whole new look
- Export SVG, PNG at 1x or 3x, or copy a CSS background-image rule; work autosaves locally

## Under the hood

- Pure SVG rendering with no libraries: motif functions return path strings for a unit tile, rotated with a single transform
- Seeded PRNG keeps every pattern reproducible and shareable by its numbers
- Mirror tables per motif kind keep chiral motifs consistent under reflection
- PNG export rasterises the SVG through a Blob URL and canvas entirely offline
- Roving keyboard cursor on the stage, so every tile is reachable without a mouse

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Watch the Saltmarsh quilt load with its repeats ghosted around it: there is no seam anywhere.
2. Click a few tiles in the bright centre square and watch the lines re-route.
3. Switch Symmetry to Kaleidoscope, then press Surprise me a few times.
4. Pick your own ink and background colours, then press Copy CSS and paste it into any stylesheet.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
