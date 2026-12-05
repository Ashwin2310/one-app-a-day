# Clearsit

> Paste who takes what; graph colouring builds a clash-free exam timetable in seconds.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-05/)** · Category: 🧠 Problem solving / AI · Day 19 · 2026-12-05

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Every term, a school or department office has to fit dozens of exams into a few days so that no student is booked into two papers at once, the hall never overflows, and nobody sits three exams in a row. It is usually done by hand in a spreadsheet, where one late enrolment change can quietly create a clash that only surfaces on exam day. Commercial timetabling suites are expensive and built for whole universities, not a teacher with a class list.

**Who it's for:** Exam officers, teachers, tutors and course coordinators who schedule a few dozen exams for up to a few hundred students.

## The solution

Clearsit turns the enrolment list into a conflict graph (two courses are joined when any student takes both) and colours it with the DSatur algorithm, so every colour is a sitting and no two joined courses can share one. A second simulated-annealing pass then shuffles exams across the calendar to spread each student's load, while respecting hall capacity and any sittings you pin by hand.

## How it works

1. Each line of the roster ('Name: COURSE, COURSE, ...') becomes a student; every pair of courses a student shares adds weight to an edge in a conflict graph.
2. A greedy clique search and the total-seats-over-hall-capacity bound give a proven minimum number of sittings, shown next to the result.
3. DSatur colouring runs many seeded times: it always places the course with the most differently-coloured neighbours next, into the earliest sitting that has no clash and enough free seats.
4. The colour classes are spread across the days and periods of your calendar, then simulated annealing moves single exams and swaps whole sittings to cut back-to-back and same-day exams.
5. Every move is checked against the hard rules (no clash, hall seats, pinned sittings), so the timetable shown is always valid.

## Features

- Live clash-free timetable laid out by day and period, with seat load per sitting
- Interactive conflict graph: nodes coloured by day, hover to see which courses clash and why
- Replay mode that animates DSatur placing each exam and explains every decision
- Pin any exam to a sitting and the solver works around it
- Student lookup that shows one person's exam week and highlights it everywhere
- Fairness scores: back-to-back exams, students with two papers in one day, lower bound vs sittings used
- Export the timetable as CSV; roster and settings are saved in the browser

## Under the hood

- DSatur graph colouring with capacity-aware slot choice and randomised tie-breaks over 40 seeded restarts
- Simulated annealing over a weighted student-load cost with only feasible moves, so hard constraints can never break
- Greedy maximum-clique and seat-count lower bounds to prove when the sitting count is optimal
- Deterministic force-directed graph layout in SVG, computed once per roster with a seeded PRNG
- Zero dependencies: plain HTML, CSS and vanilla JavaScript, all state in localStorage

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Open the app: the sample roster of 90 students and 16 courses is already scheduled with zero clashes.
2. Press Replay solve and watch DSatur colour the conflict graph one course at a time.
3. Type a student name in Find a student to see their exam week light up in the grid and graph.
4. Click an exam chip, pin it to another sitting, and watch the rest of the timetable rearrange around it.
5. Lower the hall seats or the number of days and see the solver report the new minimum.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
