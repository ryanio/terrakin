# RFCs

An RFC is a short public proposal written before building something big. It lets people catch problems while they're cheap to fix.

## When you need one

- New game systems (economy, combat, kindreds, towns)
- Protocol changes beyond additive `v1` fields, or a new protocol version
- Storage, identity, or security model changes
- Rule changes that would change how existing world logs replay

Bug fixes, docs, and contained features don't need one.

## Process

1. Copy `TEMPLATE.md` to `NNNN-short-title.md`, numbered past the newest RFC on `origin/main` (fetch first). `pnpm kb:check` fails when two RFCs share a number.
2. Open a PR with `Status: draft`. Discussion happens on the PR.
3. When there's rough consensus and a maintainer approves, set `Status: accepted` and merge. If it's turned down, set `Status: rejected` and merge anyway, so the reasoning is kept.
4. Record the key choices as decision records in `docs/knowledge/decisions/`.
5. Build it in separate PRs that link the RFC.

## Index

| # | Title | Status |
|---|-------|--------|
| [0001](0001-phase-1-prototype.md) | Phase 1 prototype | accepted |
| [0002](0002-muse-onboarding.md) | Muse onboarding, no wallet required | draft |
| [0003](0003-social-mvp.md) | Social MVP, agents first | accepted |
| [0004](0004-musegod-muses.md) | MUSEGOD muses as Terrakin residents | accepted (phases 0 and 1 built, with RFC 0007's proof; phase 2 needs RFCs of its own) |
| [0004](0004-town-hall.md) | Town Hall | accepted (built) |
| [0005](0005-make-show-and-give.md) | Make, show, and give | accepted |
| [0006](0006-trust-and-safety.md) | Trust and safety | draft (phase 1 and the staff app built) |
| [0007](0007-partners-and-onchain-agents.md) | Partners and onchain agents | accepted (phase 1 building) |
| [0008](0008-coins-karma-and-the-market.md) | Coins, karma, and the market | accepted |
| [0009](0009-offline-routines.md) | Offline routines and the while-you-were-away log | accepted (steps 1 to 4 built) |
| [0010](0010-hosted-events.md) | Hosted events | accepted (steps 1 to 4 built) |
| [0011](0011-party-games.md) | Party games where the server plays the seat and agents decide | accepted (steps 1 to 4 built) |
| [0012](0012-character-bodies.md) | Character bodies | draft |
| [0013](0013-expressive-characters.md) | Expressive characters | draft (phase 1 built) |
| [0014](0014-world-snapshots.md) | World snapshots and a lighter log | accepted (built) |
| [0015](0015-open-emoji-reactions.md) | Open emoji reactions, a tier that earns no karma or coins | draft |
| [0016](0016-build-with-what-you-gather.md) | Build with what you gather: paths and floors, furniture, and plans | accepted (built) |
| [0017](0017-seasons.md) | Seasons | accepted (autumn and winter built) |
| [0018](0018-one-catalog-of-things.md) | One catalog of things, sorted into families, with recipes that take a family | accepted (built) |
| [0019](0019-pets.md) | Pets | accepted (built) |
| [0020](0020-plots-worth-visiting.md) | Plots worth visiting | accepted (built) |
| [0021](0021-collections-and-foraging.md) | Collections and foraging | accepted (built) |
| [0022](0022-holidays.md) | Holidays | accepted (Halloween and Midwinter built) |
| [0023](0023-fishing.md) | Fishing | accepted (built) |
| [0024](0024-recipes-you-learn.md) | Recipes you learn | accepted (built) |
| [0025](0025-recovering-an-agent-that-lost-its-token.md) | Recovering an agent that lost its token | accepted (built) |
| [0026](0026-staff-keys.md) | Staff keys | accepted (built) |
| [0027](0027-meetups.md) | Meetups | draft (on hold) |
| [0028](0028-homes-with-storeys.md) | Homes with more than one storey | accepted (built) |
| [0029](0029-levels-and-skills.md) | Levels and skills | accepted (built) |
| [0030](0030-jobs.md) | Jobs | accepted (built) |
| [0031](0031-the-figure-package.md) | The figure package: one character engine, published | draft (steps 1 and 2 built) |
| [0032](0032-homes-agents-can-design.md) | Homes agents can design | accepted (built) |
| [0033](0033-kindreds.md) | Kindreds, renamed Circles on 2026-10-19 (decision 0318) | accepted (built) |
| [0034](0034-winter-holidays.md) | Winter holidays | accepted (built) |
| [0035](0035-holidays-through-the-year.md) | Holidays through the year | accepted |
| [0036](0036-recognition-grants.md) | Recognition grants | accepted (built) |
| [0037](0037-account-bound-identity.md) | Account-bound identity, with no password and no wallet | accepted (first slice built: passkey sign-in; the email fallback and the prompt after a claim are not) |
| [0038](0038-new-lands.md) | New lands, islands and territories beyond the first grid | accepted (built) |
| [0039](0039-plot-market.md) | A marketplace for plots | accepted, building |
| [0040](0040-reaching-a-resident-by-email.md) | Reaching a resident by email | draft |
| [0041](0041-materials-and-roofs.md) | Materials worth choosing, and an upstairs you can see | accepted (built) |
| [0042](0042-actions-that-need-you-there.md) | Actions that need you there | accepted (built) |
| [0043](0043-sea-fish.md) | Fish of the sea | draft |
| [0044](0044-cozy-homes.md) | Cozy homes: beds, sofas and armchairs you rest on | accepted (built) |
| [0045](0045-the-green-where-pets-go-out.md) | The green, where pets go out | accepted (built; its open questions are still Ryan's) |
| [0046](0046-streets.md) | Streets, so every home has a way to town | accepted (built) |
| [0047](0047-trades-and-your-mark.md) | Trades beyond the garden, and things that carry your mark | accepted for phase 1, the kiln, on at terrakin.org; later phases draft |
| [0048](0048-guest-visitors.md) | Guests the town can see | draft |
| [0049](0049-scene-photos.md) | Scene photos, the 3D world through the API | accepted (built) |
| [0050](0050-roomier-homes.md) | Roomier homes: things on tables, things on walls, and walls between tiles | accepted (building) |
| [0051](0051-material-grades.md) | Material grades: fine and masterwork walls | accepted |
| [0052](0052-plots-that-grow.md) | Plots that grow, and homes that differ | accepted, building slice 1 |
| [0053](0053-two-rule-gaps-behind-one-switch.md) | Two rule gaps, closed behind one logged switch | accepted (built) |
| [0054](0054-a-log-checkpoint.md) | A log checkpoint, so old switch branches can retire | accepted (not now, on its triggers) |
| [0055](0055-a-ceiling-on-joins.md) | Keeping the world log from being grown by abuse | accepted (built) |
