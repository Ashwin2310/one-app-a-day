# Driftquill

> Comb a noise field into evenly spaced flow lines, then export plotter-ready SVG.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-06/)** · Category: 🎨 Design · Day 20 · 2026-12-06

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Flow-field art is one of the most striking looks in generative design, but making it today means writing p5.js or Processing code and re-running it for every tweak. The few online toys that exist only export a screenshot: the lines clump into tangles, there is no vector output for a pen plotter, laser cutter or print shop, and a result you love cannot be reproduced later.

**Who it's for:** Designers, illustrators and pen-plotter hobbyists who want flow-field artwork, posters or wallpapers without writing code.

## The solution

Driftquill traces hundreds of streamlines through a seeded simplex-noise field and keeps them evenly spaced with a collision grid, so the result reads like combed hair or wood grain instead of a tangle. Every slider redraws live, clicks drop swirls that bend the field, and the exact same geometry exports as clean layered SVG, a high-resolution PNG, or a share link that rebuilds the piece from its seed.

## How it works

1. A seeded PRNG (mulberry32) shuffles the permutation table of a 2D simplex noise, so the same seed always gives the same field.
2. At every point the field angle is fractal noise times a 'curl' factor, blended with the tangential pull of any swirls you placed (Gaussian falloff, clockwise or counter-clockwise).
3. Start points are scattered with the seed; from each one a streamline is traced forwards and backwards with second-order (midpoint) integration.
4. An occupancy grid with cells the size of the chosen separation records every traced point; a line stops as soon as it gets closer than the separation to another line, which is what keeps spacing even (a simplified Jobard-Lefer method).
5. Lines shorter than the minimum length are discarded, the rest are coloured by palette, direction or band, then drawn progressively on canvas and serialised to SVG paths grouped by colour.

## Features

- Live flow-field canvas with a draw-in animation on load, seed change and replay
- Sliders for noise scale, curl, detail, line density, separation, step and maximum length, stroke width and opacity
- Click the artwork to add swirls (Shift-click for counter-clockwise); drag, arrow-key or delete them
- Seven curated palettes plus editable background and ink colours, coloured randomly, by direction or in bands
- Line, dash and stipple-dot styles in square, poster, landscape, phone-wallpaper and A4 formats
- Export layered SVG grouped by colour, PNG at 1x, 2x or 4x, and a copyable share link that restores the exact piece
- Remembers your last piece in localStorage; keyboard shortcuts R, Space, S and P

## Under the hood

- Hand-written seeded 2D simplex noise with fractal octaves, so artwork is reproducible from one integer
- Evenly spaced streamlines via a spatial occupancy grid: O(1) neighbour checks keep 3,000+ lines fast enough to redraw on every slider move
- One geometry pass feeds the canvas preview, the PNG export at any scale and the SVG serialiser, so all three match exactly
- Whole state is encoded in the URL hash, giving shareable, bookmarkable artworks with no server
- Swirl markers are real buttons layered over the canvas, so the field can be shaped with keyboard alone

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Watch the sample piece draw itself, then press R (or Randomize seed) a few times
2. Click anywhere on the artwork to drop a swirl, Shift-click for the opposite direction, and drag it around
3. Lower Separation and raise Density for a fine engraved look, or switch Style to Dots for stipple
4. Pick the Riso palette and Phone format, then Export PNG at 2x for a wallpaper
5. Click Export SVG and open it in Inkscape or Illustrator: every colour is its own layer, ready for a pen plotter

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
