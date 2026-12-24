---
title: A World restart is counted, not reported to Sentry
date: 2026-12-23
status: accepted
tags: [server, cloudflare, telemetry, reliability]
---

# A World restart is counted, not reported to Sentry

## Context

[Decision 0292](0292-a-read-a-world-object-restart-broke-goes-again-once-and-a-fa.md) answers a call the World object's restart broke with 503 `unavailable`, never sends a write twice, and reported each refused call to Sentry. A restart is Cloudflare's to make (a deploy, a move, an eviction), so every one that landed on a write opened an issue nobody could fix (TERRAKIN-API-B). The chatter cron reported the same restart under its own name, and the Cloudflare SDK's wrapper captured a second, unhandled copy (TERRAKIN-API-2).

## Decision

A broken connection to the World object is a `world.lost` count and never a Sentry error. This amends the reporting half of decision 0292; the retry and the 503 stand.

- `fromWorld` (`packages/server/src/pages.ts`) counts `retried` and `refused` with the request's method.
- `cronFailed` (`packages/server/src/telemetry.ts`) counts a restart under a cron as `refused`, with the cron's name as the method, and reports any other error as before.
- `beforeSend` drops an unhandled event whose message is one of those broken connections. An event we reported ourselves has a `where` tag and is kept, so a lost connection to anything else still arrives.

## Consequences

- A rise in `world.lost` with `outcome: "refused"` is what to watch. A handful after a deploy is normal.
- A World object that restarts over and over no longer opens an issue. The count, the 503s and `GET /v1/health` show it, and an error that makes the object crash keeps its own report.
- A chatter or tips round a restart ends is skipped, not run again. The next cron takes its turn.
