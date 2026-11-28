---
title: Page edition 4 reads a page's recipe from the tile it was rolled on
date: 2026-11-28
status: accepted
tags: [sim, recipes, gathering]
---

# Page edition 4 reads a page's recipe from the tile it was rolled on

## Context

Since the regrid ([RFC 0052](../../rfcs/0052-plots-that-grow.md)) a tile on a 16-tile slot rolls what lies on it as the 8-tile tile it moved from, or as a salted tile of its own in the wild yard (`gatherableAt` in [`packages/sim/src/gather.ts`](../../../packages/sim/src/gather.ts)). That roll decides whether a find is a recipe page. Everything that asked which recipe the page teaches (`gather`, Gather all, `pageKnown`, the `recipe` field in `GET /v1/world`) called `pageOn` with the tile itself, which on a regridded world rolls a different number.

So a page could teach another recipe than its roll, or none. A page that named none came out of `/v1/world` without `recipe`, and gathering it pushed `null` into the resident's learned recipes. The e2e Gather all step caught it on days a page lay near its plot.

Fixing `pageOn`'s callers outright would change how logged gathers of pages replay.

## Decision

Page edition 4 keeps edition 3's list, so the same tiles hold a page, and reads a page's recipe from the tile it was rolled on (`pageAt`, `PAGES_ROLL_AS_TILE`). Editions 1 to 3 read the tile itself, as they always did. Both adapters pass `pageEdition: 4`, so a live world moves to it with `set_page_edition` right after its next `new_day`.

A world that opens recipes moves to the newest edition in the same tick, since no page has lain yet. Before this it waited a day on edition 1.

## Consequences

- Every page teaches a recipe, and the `recipe` in `/v1/world` is the one `gather` teaches.
- On terrakin.org the pages lying on the day of the switch keep their tiles but many teach a different recipe than they did the day before.
- A resident who gathered a nameless page before the switch has `null` in their learned list. Nothing cleans it up.
- `recipes.test.ts` scans a 16-tile world for four weeks and shows edition 3's nameless pages and none at edition 4.
