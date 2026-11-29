# Lathewell

> Engrave guilloché rosettes and borders in your browser, then export crisp vector SVG.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-11-29/)** · Category: 🎨 Design · Day 14 · 2026-11-29

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Designers making certificates, gift vouchers, event tickets, diplomas and luxury packaging want the fine engraved line-work known as guilloché, the woven rosettes once cut on rose-engine lathes. Today that means expensive vector plugins, hand-building spirographs point by point, or downloading stock patterns that everyone else has used and that cannot be tuned to fit a layout.

**Who it's for:** Graphic designers, print and packaging designers, event organisers and creative coders who need original, print-ready engraved patterns.

## The solution

Lathewell turns guilloché into a stack of layers you tune with sliders: rings, framed borders and spirograph rosettes, each made of dozens of phase-shifted wave lines that weave into a mesh. Every change redraws instantly on a paper artboard, and the result exports as a clean, scalable SVG, a high-resolution PNG or a shareable link.

## How it works

1. Each layer is a base path (a circle, a rounded rectangle or a hypotrochoid) sampled into a few thousand points with a unit normal at each point.
2. Every point is pushed along its normal by a sum of two sine waves, r = A sin(k s + phase) + B sin(m s), where s is the position along the path; integer wave counts guarantee the curve closes.
3. The layer repeats that curve N times, shifting the phase by an even step each time, so the copies cross and weave into the classic guilloché mesh.
4. Spirograph layers trace x = (R - r) cos t + d cos((R - r) t / r) until the pattern closes, using the greatest common divisor of R and r to find the exact period.
5. The same point lists feed a Canvas preview (with a lathe-style draw-in animation) and an SVG exporter that writes one rounded path per line, so what you see is exactly what you export.

## Features

- Layer stack of rings, borders and spirograph rosettes with show/hide, duplicate, reorder and delete
- Live sliders for radius, amplitude, wave count, second harmonic, line count, twist, stroke weight, ink colour and opacity
- Six starting presets: Heritage seal, Stock certificate, Gift voucher, Event ticket, Wax medallion and Lace doily
- Engrave-new button that generates a fresh, harmonious design from a seed
- Artboard formats (square, certificate, ticket) with paper and ink colours
- Export to SVG file, copy SVG markup, PNG at 2x or 4x, and copy a share link that restores the design
- Autosave to localStorage and a live count of lines, points and SVG size

## Under the hood

- One geometry engine generates point arrays used by both the Canvas renderer and the SVG serialiser
- Exact closure: wave counts are integers along the path and spirograph periods come from gcd(R, r)
- Rounded-rectangle borders use an arc-length parameterisation so waves stay evenly spaced around corners
- Draw-in animation reveals each line progressively like a lathe cutting the plate, respecting prefers-reduced-motion
- Designs serialise to compact JSON stored in localStorage and in a base64 URL hash, with schema validation on load

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Watch the Heritage seal engrave itself on first load
2. Select the outer ring layer and drag Waves and Twist to see the mesh re-weave
3. Switch the preset to Stock certificate, then change the ink colour
4. Press Engrave new (or the R key) a few times until you find one you like
5. Click Export SVG and open the file in any vector editor

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
