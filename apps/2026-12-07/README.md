# Hourseam

> A world clock for distributed teams that finds the fairest meeting time and rotates the pain.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-07/)** · Category: 🛠️ Utility · Day 21 · 2026-12-07

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Teams spread across London, New York, Bengaluru and Sydney book their weekly call with a world clock, pick the least-bad hour once, and then the same person joins at 6 a.m. or 11 p.m. every single week. World clocks show what time it is, not who is paying for the meeting, and they quietly break twice a year when daylight saving shifts on different dates in different countries.

**Who it's for:** Managers, team leads and anyone who schedules a recurring call across three or more time zones.

## The solution

Hourseam lays every teammate's day on one aligned timeline, colours each half hour by how much it costs that person (working hours, stretch hours, evening, sleep, weekend) and ranks every possible start time by total and worst-case cost. For a recurring meeting it plans an 8-week rotation that shares the unsociable slots evenly, and it warns you ahead of time when a daylight-saving change will move the meeting for someone.

## How it works

1. Each person has a real IANA time zone; offsets are worked out for the exact date with the browser's Intl API, so daylight saving is always correct.
2. Every half hour of the chosen day is scored per person: 0 inside working hours, 2 in the stretch hour on either side, 4 in the personal evening or morning, 10 asleep, plus 5 on their weekend.
3. A meeting's cost for one person is the worst half hour it touches; a slot's score is the team total plus 1.5 times the single worst person, so no one is sacrificed for an easy average.
4. The rotation planner looks at the same weekday for 8 weeks and greedily picks, each week, the good slot that keeps the highest running total of pain as low as possible.
5. A DST scan walks the next 16 weeks day by day and reports every offset change, with the selected meeting time re-expressed in the affected person's local hours.

## Features

- Aligned 24-hour timeline for every teammate, with a live 'now' line and local clocks
- Click or drag on the timeline, or use the time slider, to see everyone's local time and cost
- Top 3 fairest meeting slots for any date and duration, with a per-person cost breakdown
- 8-week fair rotation compared against always using one fixed slot
- Daylight-saving watch that explains how upcoming clock changes move your meeting
- Team editor for names, time zones, working hours and weekends, saved in your browser
- One-click invite text listing the meeting time in each person's own zone

## Under the hood

- Time-zone offsets derived from Intl.DateTimeFormat formatToParts: no time-zone library and no network
- A min-max greedy scheduler that minimises the highest cumulative cost across the rotation
- Zone-correct midnight resolution by fixed-point iteration, so DST days are handled for any reference zone
- Immutable state updates persisted to localStorage, with a single render pass from state
- Fully keyboard operable: the timeline is a labelled slider and every control has a visible focus ring

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Look at the sample team: the coloured bands show who is working, stretching or asleep at each hour.
2. Click a green suggestion under Fairest slots and read the per-person costs underneath the timeline.
3. Open the Fair rotation panel to see how sharing the early and late slots evens out 8 weeks of pain.
4. Change the date to late March or late October and watch the DST watch explain the shift.
5. Add yourself with your own time zone and press Copy invite.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
