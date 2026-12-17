# Signalnook

> Draw your home, see Wi-Fi spill through the walls, find the router's best spot.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-17/)** · Category: 🧠 Problem solving / AI · Day 28 · 2026-12-17

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Most routers live wherever the installer left them, usually in a hallway corner beside the front door, and the room at the far end pays for it. People then buy a mesh kit without knowing whether moving the box a few metres would have done the same job. Survey apps need you to walk around with a laptop, and they only describe the spot the router is in today.

**Who it's for:** Renters, home workers and families with one dead room who want to know whether to move the router or buy a mesh node.

## The solution

Signalnook turns a quick floor plan into a live signal map that shows what each wall costs. It then tries the router in every reachable spot, scores each one against your actual devices, and compares three choices side by side: leave it, move it, or move it and add a node. The cable run is respected, so it never suggests a place your line cannot reach.

## How it works

1. The plan is divided into 25 cm squares, and a flood fill from outside the walls works out which squares are indoors and which room they belong to.
2. For any two points, the app draws a straight line, subtracts a log-distance loss for the air, then subtracts a loss for every wall, door or window crossed. Slanted crossings cost more because the signal passes through more material.
3. Dijkstra's algorithm measures the shortest cable run from the line socket through doorways, so spots beyond your cable length are ruled out.
4. An exhaustive search scores every allowed spot. 60% of the score is whether your devices get the signal they need, with the worst device weighted extra, and 40% is coverage of the whole floor.
5. For a mesh node, it tests router and node positions as pairs on a 50 cm grid, rejects any pair whose own link is too weak, then slides each box over the finer grid to polish the best pair.

## Features

- Live signal map that redraws as you drag the router, node, walls or devices
- Best-spot finder that respects cable length and can insist on a place against a wall
- Side-by-side scores for leaving the router, moving it, or adding a mesh node
- Signal breakdown for any point: how many dB the air, brick, doors and windows each took
- Floor plan editor with six materials, devices, room names, undo and full keyboard control
- Compare 2.4, 5 and 6 GHz, and switch to a map of how good every router position would be
- Three example plans, automatic saving, share links and PNG export

## Under the hood

- Multi-wall propagation model with band-specific losses and an angle-of-incidence correction
- Segment intersection tests written from scratch, with doors and windows cut out of the walls they sit in
- Search runs in short slices on the main thread, so dragging stays smooth while tens of thousands of router and node pairs are scored
- Immutable plan state makes undo, caching and share links simple
- Canvas heat map under an SVG editor, with no libraries and no network requests

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Look at the flat on screen: the router sits by the front door and the study at the far end is struggling.
2. Press Move it on the one-router row and watch the signal reach the study.
3. Point at any spot on the plan to see what each wall took from the signal.
4. Switch to Best spots to see how every possible router position scores.
5. Pick Blank plan, drag out your own walls, and add the devices you care about.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
