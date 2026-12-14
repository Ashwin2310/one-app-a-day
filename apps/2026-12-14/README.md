# Wreathdraw

> A gift-swap draw that respects couples and last year, and proves every draw is fair.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-14/)** · Category: 🧠 Problem solving / AI · Day 25 · 2026-12-14

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Every December someone organises a gift swap and pulls names from a hat, then redraws when Maya gets her own partner, Theo gets the same person as last year, or someone gets themselves. Redrawing quietly makes some pairings more likely than others, the organiser ends up seeing every pair, and when the rules are too tight nobody can tell why the draw keeps failing. Online name pickers want sign-ups and emails, and few explain whether the result is fair at all.

**Who it's for:** Families, friend groups and office teams running a gift exchange with households, couples or last year's pairs to avoid.

## The solution

Wreathdraw turns the rules into a constraint graph and counts every valid draw exactly, then picks one so that each valid draw is exactly equally likely. If the rules make a draw impossible, it names the people causing the bottleneck. Each person gets a private reveal link, so the organiser never has to see who drew whom.

## How it works

1. People, households, blocked pairs and last year's draw become a giver-by-receiver table of allowed gifts.
2. A bitmask dynamic programme counts every complete valid draw for up to 20 people, and the same tables give the exact chance of every single pairing.
3. The draw walks giver by giver, picking each receiver in proportion to how many valid draws remain after that choice, so all valid draws are exactly equally likely, using the browser's crypto random numbers.
4. In 'one big loop' mode it counts Hamiltonian cycles with a path DP and samples them the same way, so gifts pass around the whole group in a single chain.
5. If no draw exists, a maximum matching plus König's theorem finds the exact group of people who share too few possible receivers, and highlights them.
6. Larger groups fall back to randomised backtracking that tries the most constrained person first.

## Features

- Wreath view: everyone on a ring, households in matching colours, blocked pairs as dashed lines, the draw as animated arrows
- Click two people on the wreath (or use the pair picker) to stop them drawing each other
- Exact count of valid draws and a fairness heatmap showing each person's chance of getting each recipient
- Avoid last year's pairs, and save this year's draw for next December
- Two modes: any pairing, or one big loop for an in-person reveal chain
- Plain-language diagnosis when the rules make a draw impossible
- Private reveal links per person, plus a 'keep pairs hidden from me' setting for the organiser

## Under the hood

- Uniform sampling over all valid draws via completion counts from a bitmask DP (n·2ⁿ work, about 20 million steps at 20 people)
- Exact pairing probabilities from forward and backward DP tables, with no simulation
- Hall's-theorem diagnosis from the alternating-path tree of a failed Kuhn matching
- Reveal links encode the pair in the URL fragment with a random scramble key, so nothing is ever sent to a server
- No libraries or network: plain HTML, CSS and JavaScript, with state kept in localStorage

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Press 'Draw names' and watch the arrows go around the wreath: no one draws their own household or last year's person
2. Click Sam, then Lin, to block that pair, and watch the count of valid draws and the heatmap update
3. Switch to 'One big loop' and draw again to get a single gift chain
4. Set the household of Ada, Femi and Priya to Chen to see the impossibility diagnosis
5. Tick 'Keep pairs hidden from me', draw, then copy a reveal link and open it in a new tab

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
