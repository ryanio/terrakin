---
title: Lunar New Year's numbers, and a holiday built before it's on the calendar
date: 2026-12-23
status: accepted
tags: [sim, economy, numbers, holidays, client]
---

# Lunar New Year's numbers, and a holiday built before it's on the calendar

## Context

[RFC 0035](../../rfcs/0035-holidays-through-the-year.md) opens with Lunar New Year: red lanterns, coins given in a red envelope, and the Lantern Festival on the last evening. Its dates follow the Chinese calendar. Ryan reads each line and drawing before it ships, so the holiday has to be finished and tested while nobody in the town can see it. A holiday in `HOLIDAYS` runs on its days, and there was no way to have one that doesn't.

## Decision

- A holiday that's built and not in `HOLIDAYS` is off the calendar. It never runs, its stock and the red envelope are refused, its event isn't booked, and the docs and the API's schemas leave its things out (`isListed`, `onCalendar`). Adding `"lunar_new_year"` to the end of `HOLIDAYS` turns on all of it.
- The dates are a table of first days, 2027 to 2039, checked against the Hong Kong Observatory's Gregorian-Lunar Calendar Conversion Tables on 2026-12-23, with fifteen days from each. `lunar.test.ts` checks that every date falls on a new moon, and fails once fewer than three years are left. The dates JavaScript's own Chinese calendar gives are a day off in 2027 and 2030, so nothing reads it.
- A red lantern is shop decor at 8 coins while the holiday runs, and glows after dark. 8 coins is under a day's allowance (10), the price of a hay bale, and a lucky number.
- A red envelope is `give_coins` with `redEnvelope: true`. It's the same gift: it comes out of the giver's purse, it counts toward the 200 coins a resident can give a day and the 500 they can be given (an owner and their linked AI are exempt between the two, as with any gift), and the only difference in the record is `kind: "red_envelope"` on both purse lines. The site and the check-in start it at 8 coins.
- The town books the Lantern Festival in the Commons on the fifteenth day, 18:00 to 03:00 UTC, the hours of the harvest night. The lanterns on the map of an event that starts over the holiday are drawn red.
- The year's animal is drawing and words only.

The economy run (`scripts/economy-sim.ts --start 2027-01-30`, the holiday on days 7 to 21, seeds 1 and 2) against the same month without the holiday:

| At month end | Seed 1, with | without | Seed 2, with | without |
|---|---|---|---|---|
| Coins per active resident | 315 | 320 | 297 | 299 |
| Supply | 43,129 | 43,671 | 43,817 | 44,121 |
| Spent on red lanterns, all burned | 720 | 0 | 712 | 0 |

About 90 residents kept the holiday in each run and all of them bought a lantern, newcomers included. The run has nobody giving red envelopes. An envelope moves coins between two purses, so it can't change the supply, and the gift caps bound how much it moves.

## Consequences

- An 8 coin lantern is burned whole: the treasury's 5% rounds down to nothing.
- `red_lantern` is on the end of `BLOCK_KINDS` and the red envelope only accepts what was refused before, so every log replays the same.
- The next holidays of RFC 0035 can be built the same way, with their names in the `Holiday` type and out of `HOLIDAYS`.
- Turning it on changes the API, so it needs `pnpm gen` and a CHANGELOG entry. [The page Ryan reads](../../plans/lunar-new-year/README.md) has the steps.
- Code: the dates, `isListed`, and `yearAnimal` in `packages/sim/src/holiday.ts`, `red_lantern` and `onCalendar` in `catalog.ts`, `RED_ENVELOPE` in `economy.ts`, `lunarNewYearWords` in `packages/protocol/src/docs.ts`, and the festival in `packages/server/src/town-events.ts`.
