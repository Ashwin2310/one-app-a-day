# Snapcoil

> Tune a real spring or bounce, then copy it as a CSS linear() easing in a few points.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-09/)** · Category: 🎨 Design · Day 23 · 2026-12-09

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Interfaces feel alive when they move like physical objects, but CSS has no spring or bounce: cubic-bezier() can overshoot once and never settle back. The new linear() function can express any curve, yet nobody can type hundreds of points by hand, and the generators that exist dump bloated lists with a duration you have to guess.

**Who it's for:** Front-end developers and product designers who want spring and bounce motion in plain CSS transitions without pulling in an animation library.

## The solution

Snapcoil simulates a damped spring (or a ball bouncing on the floor) with real physics, measures when it actually comes to rest to give you the right duration, and then simplifies the curve with the Ramer-Douglas-Peucker algorithm so the exported linear() string stays as short as your error tolerance allows. Every change replays on live UI previews driven by the exact CSS you will copy.

## How it works

1. Spring mode solves the damped harmonic oscillator m·x'' + c·x' + k·x = 0 in closed form for the under-, critically- and over-damped cases, so the curve is exact rather than stepped.
2. The settle time is found by scanning the solution until the motion stays within 0.1% of the target for good; that becomes the transition duration, rounded to 10 ms.
3. Bounce mode drops a ball under gravity and gives each impact a coefficient of restitution, so bounce heights shrink by e² and bounce lengths by e, ending exactly at rest.
4. The curve is sampled at 600 points, then Ramer-Douglas-Peucker keeps only the points that stray more than your tolerance from the straight line between their neighbours.
5. The surviving points are written as linear() stops with percentages only where spacing is uneven, and the same string drives the Web Animations previews so what you see is what you ship.

## Features

- Mass, stiffness, damping and initial velocity sliders with a live curve that marks overshoot and every kept point
- Spring and Bounce modes, plus eight named presets from Gentle to Jelly
- Live previews of a toggle, a card pop, a dropping sheet and a sliding tab, all running the exported easing
- Precision slider that trades point count for accuracy, showing points kept and the worst error
- Copy as a CSS custom property, a full transition rule, or a Web Animations API snippet
- Save curves to a local library and share any curve through its URL

## Under the hood

- Closed-form damped oscillator for all three damping regimes, with an automatic settle-time search
- Iterative Ramer-Douglas-Peucker simplification with a stack, so long curves never overflow recursion
- Previews use element.animate() with the generated linear() string, falling back to JS sampling where linear() is unsupported
- Pure SVG graph with a playhead that tracks the running animation's currentTime
- State encoded in the URL hash and a localStorage library, no network requests

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Watch the previews loop with the default Snappy spring, then pick the Jelly preset to see a wobbly overshoot
2. Drag Damping down and watch the curve ring longer while the duration grows to match
3. Switch to Bounce and raise Bounciness until the ball hops five times
4. Move Precision to the left and see the point count drop while the max error stays tiny
5. Press Copy CSS and paste the custom property into your own stylesheet

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
