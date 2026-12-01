# Tallyknot

> Log a group trip's expenses, then settle every debt in the fewest possible payments.

**[▶ Try the live demo](https://ashwin2310.github.io/one-app-a-day/apps/2026-12-01/)** · Category: 🧠 Problem solving / AI · Day 16 · 2026-12-01

![Screenshot](screenshot.png)

📋 [Read the storyboard](STORYBOARD.md): how the idea was planned, screen by screen.

## The problem

After a shared trip, eight friends and ten receipts can turn into twenty-six 'I owe you' payments, and nobody wants to send six bank transfers to cover one weekend. Paying back each payer per receipt is the obvious approach, and the most wasteful. Most expense apps simplify debts with a greedy rule that is fast but often not optimal, keep the best version behind a sign-up or paywall, and never show why a plan is the shortest one.

**Who it's for:** Friends, housemates, travel groups and club organisers who split shared costs and want to settle up with as few transfers as possible.

## The solution

Tallyknot works out each person's net balance to the cent, then finds the largest number of subgroups whose debts cancel out exactly. Each subgroup of k people can settle in k − 1 payments, so the plan it returns uses the fewest transfers mathematically possible. A live debt graph shows the tangle of naive payments collapsing into the minimal plan, alongside how many payments a greedy method would have needed.

## How it works

1. Every expense is split equally or by shares in integer cents. Leftover cents go to people in a fixed order, so balances always add up to exactly zero.
2. Each person's net balance is what they paid minus their share of everything. People who end at zero drop out.
3. Key fact: if n people can be split into g groups that each sum to zero, the debts can be settled in n − g payments, and no plan can do better. So minimising payments means maximising zero-sum groups.
4. A bitmask dynamic program over all 2ⁿ subsets computes the sum of every subset, then dp[mask] = max over members i of dp[mask without i], plus one when the mask itself sums to zero. That is O(2ⁿ·n) and runs in milliseconds for up to 20 people with a non-zero balance.
5. Walking back through the DP recovers the actual zero-sum groups. Inside each group, the largest debtor repeatedly pays the largest creditor, which settles the group in at most k − 1 transfers.
6. The same balances are also settled by the common greedy method, and the naive pay-each-payer edges are counted, so you can compare all three.

## Features

- Optimal settlement plan with the fewest possible transfers, proven by the zero-sum groups it found
- Animated debt graph: switch between the naive tangle of per-receipt payments and the settled plan
- Scoreboard comparing naive, greedy and optimal payment counts, plus total money moved
- Expense log with equal or by-shares splits, editable payer and participants, and a running total
- Balance bars showing who is owed and who owes at a glance
- Tick payments off as they are made, copy the plan as plain text for the group chat, and keep everything saved in your browser
- Sample weekend trip loaded on first visit, any currency symbol, add or remove people, and a one-click reset

## Under the hood

- Exact minimum-transfer solver: subset-sum bitmask DP over typed arrays (Float64Array sums, Int8Array DP), with a greedy fallback above 20 active people
- All money handled as integer cents with deterministic remainder distribution, so balances never drift by a rounding error
- Debt graph drawn as SVG with a circular layout, nodes sized by balance, curved arrows and a stroke-draw animation when the plan changes
- Zero-sum groups recovered by backtracking the DP chain and shown as coloured rings on the graph
- Zero dependencies and no network requests: vanilla JS, state persisted to localStorage

Built with plain HTML, CSS and vanilla JavaScript: no frameworks, no build step, no backend.

## Try it yourself

1. Open the page: a weekend trip for eight friends is loaded and already settled. Read the scoreboard to compare naive, greedy and optimal payment counts
2. Press 'Before' above the graph to see the naive tangle, then 'After' to watch it collapse into the optimal plan
3. Add an expense, for example a taxi Ben paid for three people, and watch the plan and groups recompute instantly
4. Switch an expense to 'By shares' and give one person a double share
5. Tick off a payment, then press 'Copy plan' and paste the summary into your group chat

## Run it locally

Download this folder and open `index.html` in any browser. That's it.

---

<sub>Part of a daily build series: one new app every day, planned, storyboarded, built and published automatically.</sub>
