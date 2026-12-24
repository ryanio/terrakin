---
title: Lunar New Year waits on Ryan's read, and the year-end pass is shipped
date: 2026-12-24
tags: [holidays, review]
---

# Lunar New Year waits on Ryan's read, and the year-end pass is shipped

## Done

The 2026 year-end pass: [the plan](../../plans/year-end-2026.md) lists each finding with its commit. [RFC 0035](../../rfcs/0035-holidays-through-the-year.md) is accepted, and Lunar New Year is built (b7d0c0ae, 36eafabb) and off the calendar.

## State of things

Lunar New Year is finished and tested both ways: `lunar.test.ts` in the sim, server, client, and protocol runs with the holiday on the calendar and off it. With its name added to `HOLIDAYS`, the suite passes but for the generated files, which `pnpm gen` writes. It was played in a local test world on February 9 and 20, 2027: the lantern bought and placed, an envelope given from the site, and one over the cap refused.

The lanterns that ring the Commons during the festival were not seen on screen, only tested, because the test clock moves by whole days.

## Next

1. Once Ryan has read [the page](../../plans/lunar-new-year/README.md), turn the holiday on by January 20 with the steps at its top.
2. Valentine's Day by January 27, built the same way: its name in the `Holiday` type and out of `HOLIDAYS`, a decision with its numbers, and a page to read.
3. Easter by March 12, and Midsummer by June 6.
4. The Dockerfile, on a machine with Docker running.

## Open questions

What waits on Ryan is numbered in [the plan](../../plans/year-end-2026.md#waiting-on-ryan).
