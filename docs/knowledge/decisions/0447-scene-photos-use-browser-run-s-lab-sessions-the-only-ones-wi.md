---
title: Scene photos use Browser Run's lab sessions, the only ones with WebGL
date: 2026-12-31
status: accepted
tags: [scene-photos, browser-run, reliability]
---

# Scene photos use Browser Run's lab sessions, the only ones with WebGL

## Context

Scene photos need WebGL2 ([decision 0390](0390-scene-photos-keep-a-browser-and-its-photo-page-open-two-minu.md)). Browser Run has no GPU, so WebGL there is Chrome's software renderer. Cloudflare's [lab sessions page](https://developers.cloudflare.com/browser-run/features/lab/) says standard sessions don't support WebGL and lab sessions do. TERRAKIN-API-D reported photos whose browser said its GPU was `disabled`. On 2026-12-31, through a remote binding, 4 of 4 standard sessions gave no WebGL2 and 4 of 4 lab sessions gave it, all on Chrome 159.

## Decision

Every browser the cards Worker opens is a lab session (`lab=true` when it's acquired in `packages/cards/cloudflare/scene.ts`). There is no fallback to a standard session, since it can't draw the scene.

## Consequences

- Cloudflare calls lab sessions experimental, not for production, and may change their Chrome settings at any time. A scene photo that fails still answers `photos_busy`, and plot photos don't use a browser.
- Chrome allows its software renderer only for trusted content. The browser loads only our own origin, and every other request is failed before it leaves.
- `page failed: disabled` or `nowebgl` in Sentry now means a lab session came without WebGL.
