# Ringtally

> A subscription tracker that maps every renewal on a year ring and finds what to cut.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-11-30/)** · Category: 🛠️ Utility · Day 15 · 2026-11-30

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Most people pay for more subscriptions than they can name, and the annual ones arrive as surprise charges months after they were forgotten. Bank apps list charges only after they happen, and spreadsheets show a monthly total but never which months will hurt, which services cost the most per use, or what a trial turns into when it ends.

**Who it's for:** Anyone with a handful of streaming, software, gym and cloud subscriptions who wants to know what they really pay and what to cancel.

## The solution

Ringtally projects every subscription onto the next 12 months as a ring of charges, so heavy months and clustered annual renewals are visible at a glance. It ranks each service by cost per use, flags overlapping services you could rotate instead of stacking, and lets you tick 'cancel' on anything to see the yearly saving and what that money would grow to.

## How it works

1. Each subscription stores a price, a billing cycle (weekly, monthly, quarterly or yearly), its next charge date, a category and how often you use it.
2. The app walks each cycle forward from the next charge date to list every charge in the coming 365 days, then buckets them by month for the year ring and the month bars.
3. Prices are normalised to a monthly equivalent, and cost per use is that monthly cost divided by uses per month.
4. A value score combines cost per use with absolute cost, so an expensive service you rarely open rises to the top of the cut list.
5. Categories with two or more services become rotation hints: keep the one you use most this quarter and pause the rest, with the saving computed.
6. Ticking cancel removes a service from every projection; the saving is compounded monthly at 5% for 5 years to show what it becomes.

## Features

- Year ring: every charge over the next 12 months plotted by date, sized by amount and coloured by category, with the heaviest month highlighted
- Renewal radar for the next 30 days, with trial-ending warnings that show the price the trial turns into
- Cost-per-use ranking that marks the worst-value services as cut candidates
- Cancel simulator: tick any service to see monthly, yearly and 5-year invested savings update live
- Overlap detector that suggests rotating services in the same category
- Calendar export (.ics) with a reminder two days before each renewal, plus CSV export
- Saves to localStorage, with a currency picker and a one-click reset to sample data

## Under the hood

- Hand-built SVG year ring: charge dots placed by day-of-year angle and stacked outward when dates collide
- Date arithmetic clamps month-end billing (a charge on the 31st falls on the 30th or 28th) the way card issuers do
- RFC 5545 calendar file generated in the browser with recurrence rules and VALARM reminders, downloaded through a Blob
- Future value of the saving uses the annuity formula with monthly compounding
- Zero dependencies and no network: plain HTML, CSS and JavaScript with all state in localStorage

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Open the app: the sample has 11 subscriptions already plotted on the year ring
2. Hover or tab through the ring dots to see each charge, and spot the heaviest month
3. Look at the cut list and tick cancel on the top two to watch the yearly saving appear
4. Add your own subscription with the form, including a free trial end date
5. Export the calendar file and import it so you get a reminder before every renewal

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
