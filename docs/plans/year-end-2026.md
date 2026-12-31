# The 2026 year-end pass

Status: shipped 2026-12-23, with the list below waiting on Ryan. A review of the whole repo, what it fixed, and what comes later.

## Year in brief

Terrakin started on 2026-10-02 and has about 1,390 commits on main: some 1,190 in October, 170 in November, and the rest in December. It's a monorepo of eight packages, with more than 370 decision records and 55 RFCs.

The server is one Cloudflare Worker and one World Durable Object behind terrakin.org, with a second Worker for cards and scene photos, and a staff app behind Cloudflare Access. October built the world, the social network, the economy, and Halloween. November was a hardening sweep and the winter holidays. December was upkeep: a red test in CI, Node 26, and small fixes to scene photos.

The calendar was the gap. After New Year's the world had no dated holiday until Halloween. Lunar New Year now fills the first of it.

## Shipped in this pass

- A scene photo that fails in a warm browser is tried again in a new one (finding 1, f7796dff).
- A World restart is counted, no longer reported as an error, card draw failures are reported, and browser events carry a release (findings 2, 9, and 10, 9d1a1dd4, [decision 0445](../knowledge/decisions/0445-a-world-restart-is-counted-not-reported-to-sentry.md)).
- A test names every write route's rate limit, CI checks doc references, the RFC list is checked against each RFC's status, and e2e says which port is taken (findings 7, 8, 11, and the code half of 17, 99d6bc4b).
- One h1 a page, structured data on docs, devlog, and guide pages, and a name on the chat box (findings 14, 15, and 16, 10fde315).
- Biome, `doc-refs`, and `workers-start` updated, which unblocks the dev-tools update (finding 4, c17d84c7).
- One copy of the rule for an IP's network (finding 18, 3fd1a804).
- [RFC 0035](../rfcs/0035-holidays-through-the-year.md) accepted, and Lunar New Year built off the calendar (finding 3, b7d0c0ae, [decision 0446](../knowledge/decisions/0446-lunar-new-year-s-numbers-and-a-holiday-built-before-it-s-on-.md)).

Skipped: finding 6, since both guards already have a test that fails without them. Finding 5, the Dockerfile, since Docker wasn't running to build the image with. The rate limit window half of finding 18, since the package's limiter is a Cloudflare binding and has nothing for a window in memory.

## Waiting on Ryan

1. Lunar New Year, by January 20. Read [its page](lunar-new-year/README.md), then either
   - add the one line that turns it on, or
   - say which words or drawings to change first.
2. [PR #193](https://github.com/ryanio/terrakin/pull/193), MuseFelipe's devlog for December 20. Its checks are green and it has waited since December 21.
   - Read it and merge it (recommended), after a rebase and `pnpm gen`.
   - Ask for changes.
3. The Dependabot PRs, all green, one at a time so each deploys alone:
   - [#191](https://github.com/ryanio/terrakin/pull/191), ws 8.23.4, a patch: merge.
   - [#190](https://github.com/ryanio/terrakin/pull/190), @noble/curves 2.5.0: merge. It checks signatures, so read its release notes first.
   - [#189](https://github.com/ryanio/terrakin/pull/189), the Sentry group: merge, and look for one event of each kind in Sentry after.
   - [#187](https://github.com/ryanio/terrakin/pull/187), Playwright: merge.
   - [#194](https://github.com/ryanio/terrakin/pull/194), the dev tools, which replaced #188: merge last. It moves TypeScript to 7.1 and wrangler 5 minor versions.
4. [Issue #192](https://github.com/ryanio/terrakin/issues/192), plot (1, 2) is walled in: open ground touches it, and blocks or water on it keep every walk off. Look at [the plot](https://terrakin.org/world?at=1,2) first.
   - Leave it to the owner, who can take a block out (recommended, while they haven't asked for help).
   - Have a coder say which block it is, then clear it through the staff API with his key.
5. Two stray Python servers on his Mac hold ports 8811 and 8812, which the browser tests use. `lsof -nP -iTCP:8811 -iTCP:8812 -sTCP:LISTEN` lists them. Stop them if nothing needs them, or run e2e with `TERRAKIN_E2E_PORT=8910`.
6. API-D is the one open Sentry issue: a scene photo failed when Browser Run gave a browser without WebGL. Photos now open lab sessions, which have it (decision 0447). Resolve it once photos are taken with no new event.
7. Six fixes to the scheduled runs, whose files are outside this repo:
   - R1: the sweep's deploy step says nothing deploys on a push. CI does.
   - R2: the sweep says v1 only ever grows. Rule 7 dropped that.
   - R3: the sweep has no rule for closing an issue that was a platform restart.
   - R4: the sweep's browser tests need a check for held ports first.
   - R5: a step needs the Cloudflare connector, which an unattended run doesn't have.
   - R6: the reminder to ask about RFC 0035 is set for after January 5. It's answered, so drop it.

## Later

| What | Ships by |
|---|---|
| Lunar New Year (February 6 to 20) | January 20 |
| Valentine's Day (February 10 to 14) | January 27 |
| Easter (March 26 to 29) | March 12 |
| Midsummer (June 20 to 24) | June 6 |

Each gets its own decision with its numbers and its own page to read, as Lunar New Year has.

- The Dockerfile no longer matches the repo (finding 5). Fix it on a machine with Docker running and build the image to prove it.
- `ipNetwork` in `workers-start` gives every IPv4 address written in IPv6's hex form (`::ffff:cb00:7107`) one shared rate limit key. It only matters for a self-hosted Node server behind a proxy that writes addresses that way. The fix belongs in the package.

The review didn't reach these, so nothing is known about them either way:

- `packages/client`, `packages/admin`, and `packages/ui`, beyond the pages' HTML.
- Passkey sign-in, owner codes, action links, agent links, and X linking, beyond their rate limits.
- The staff Access check's tests, and the admin routes one by one.
- Moderation past the edge filters.
- Races inside the World object: alarms, the chatter round against live writes, and snapshots.
- The sim's rules, the fuzz, and the economy's numbers.
- `pnpm audit`, the Sentry board, analytics, and Search Console.
- `docs/architecture.md` and the folder guides against the code, beyond the lines a finding touched.
