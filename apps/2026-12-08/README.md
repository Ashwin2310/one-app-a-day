# Ledgerwick

> Label five bank transactions and a from-scratch classifier sorts the rest, showing why.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-08/)** · Category: 🧠 Problem solving / AI · Day 22 · 2026-12-08

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

Bank exports are full of cryptic lines like "SQ *BLUE FERN 0423" or "AMZN MKTP US*2K4L1", and turning a month of them into categories is tedious hand work. Banking apps auto-categorise with fixed rules you cannot teach or inspect, and spreadsheet rules break the moment a merchant writes its name differently.

**Who it's for:** Anyone who reviews their spending from a CSV export: freelancers doing taxes, couples splitting a budget, people moving off a banking app.

## The solution

Ledgerwick learns your own categories from the few rows you label, using a naive Bayes text classifier written in plain JavaScript that runs entirely in the browser. Every prediction shows a confidence bar and the exact words that drove it, and the app asks you about the rows it is least sure of, so each label you give teaches it the most.

## How it works

1. Each description is cleaned (digits, store numbers, card noise removed) and turned into word tokens plus character trigrams, so "STARBUCKS #1182" and "STARBUCK COFFEE" share most features; the amount's sign and size add two more tokens.
2. A multinomial naive Bayes model counts how often each token appears in each category you have labelled, with Laplace smoothing; tokens no labelled row has ever contained are ignored, so a brand-new merchant never drifts towards the smallest category.
3. For every unlabelled row it sums log-probabilities per category, tempers them so thin evidence never looks certain, and converts them to probabilities with a softmax.
4. Density-weighted uncertainty sampling fills the Ask me queue: rows where the top two categories are close come first, boosted when many other rows share their words, so one answer can fix several rows.
5. Leave-one-out testing on your own labels gives an honest accuracy figure that updates after every click.

## Features

- Instant predictions with confidence bars for every unlabelled transaction
- Why panel listing the tokens that pushed a row towards its category, with their weight
- Ask me queue of the three most uncertain rows, labelled in one click
- Accept all confident predictions above a threshold you choose
- Spending by category chart that updates as the model learns
- Paste or upload your own CSV, export the categorised CSV, all saved locally

## Under the hood

- Multinomial naive Bayes with Laplace smoothing and log-space scoring, no libraries
- Hybrid features: word tokens, character trigrams and amount buckets for fuzzy merchant matching
- Active learning by density-weighted, margin-based uncertainty sampling
- Leave-one-out cross-validation computed incrementally from the count tables
- Tolerant CSV parser that finds the date, description and amount columns by header or by content

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Look at the sample month: 18 rows are labelled by hand, the other 54 are already predicted.
2. Click any predicted row and read the Why panel to see which words decided it.
3. Answer the three rows in the Ask me queue and watch the accuracy and the chart change.
4. Drag the threshold slider and press Accept confident to file everything the model is sure about.
5. Paste a CSV from your own bank, or export the categorised list.

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
