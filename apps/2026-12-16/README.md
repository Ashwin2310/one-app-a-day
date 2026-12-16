# Servetide

> A kitchen timer that plans backwards, so every dish lands hot at the same moment.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-16/)** · Category: 🛠️ Utility · Day 27 · 2026-12-16

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Anyone cooking a roast or a holiday dinner juggles five dishes that each need different times, one oven that can only hold one temperature, and one pair of hands. Kitchen timers count each dish on its own and recipes assume they have the kitchen to themselves, so nobody tells you that the carrots, the gravy and the oven change all need you at 5:40. The result is cold potatoes, or a chicken that is still raw when the guests sit down.

**Who it's for:** Home cooks making more than two dishes at once, from a weeknight curry with sides to a full Christmas dinner.

## The solution

Tell Servetide when you want to eat, how many shelves, rings and cooks you have, and what each dish needs. It works backwards from the serving time, finds an order that avoids clashes over hands, oven and hob, and prints a minute-by-minute run sheet. Cook mode then counts you through it, and if you fall behind it replans everything you have not started yet.

## How it works

1. Each dish is split into blocks: steps that must follow on directly stay together, while prep that can wait is free to move earlier.
2. Starting from the serving time, the scheduler places each block at the latest minute where hands, oven shelves and hob rings are all free.
3. Two dishes may share the oven only if their temperatures are within 10°C of each other; otherwise it leaves 10 minutes for the oven to change temperature.
4. It tries every order of placing the dishes (up to 720 orders, then a seeded swap search for bigger menus) and keeps the plan with the least cooling and the latest start.
5. It then reruns the plan with one extra cook, shelf or ring to find the real bottleneck in your kitchen.
6. When you push dinner back while cooking, anything already started is frozen in place and only the remaining steps are planned again.

## Features

- Dish-by-dish timeline that flips between the clashing 'every recipe for itself' version and the untangled plan
- Station strips showing when your hands, oven and hob are busy, including the oven's temperature through the evening
- Run sheet with every start, take-out, preheat and oven change, ready to tick off, copy or print
- Cook mode with a countdown to the next job, running timers, optional chimes and a push-dinner-back button that replans
- Rehearsal that plays the whole dinner in about a minute
- Bottleneck finder that says what an extra cook, shelf or ring would save you
- Ready-made menus, a library of common dishes, a full step editor, °C or °F, all saved on your device

## Under the hood

- Reverse list scheduler that jumps straight past each conflict instead of testing every minute, so hundreds of orderings are solved while you type
- Oven model with shelf capacity, temperature tolerance and changeover time, plus a greedy thermostat that makes the fewest temperature changes
- One clock abstraction drives both the live kitchen and the sped-up rehearsal
- Frozen-block replanning for delays, using the same solver as the original plan
- Plain HTML, CSS and vanilla JavaScript with no libraries, network requests or images

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Switch the timeline to 'Recipes alone' to see the clashes, then back to 'Servetide plan' to watch them untangle
2. Press Rehearse to play the whole Sunday roast in about a minute
3. While it runs, press 'Push dinner 5 min' and watch only the unstarted steps move
4. Load the Christmas dinner menu and read the bottleneck line, then add the oven shelf it asks for
5. Open a dish to change its steps, set your own serving time and print the run sheet

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
