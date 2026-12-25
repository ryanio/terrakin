/**
 * The scene photo page (`/photo?t=<ticket>`, RFC 0049), its own small entry so the headless browser
 * that takes the photo loads no app shell, no socket, and no telemetry. It reads the ticket's scene
 * and the public snapshot, draws, and says `data-photo="ready"` on the body, or `failed` with the
 * step that failed in `data-photo-step`, one of a few fixed words the renderer reports. A browser
 * kept open asks it for the next photo with `photoNext(ticket)`. It never sends an action.
 */
import "./jitless";
import "@fontsource-variable/figtree";
import "@fontsource-variable/fraunces/full.css";
import "./photo.css";
import { PhotoScene, SCENE_PHOTO_LIMITS, WorldSnapshot } from "@terrakin/protocol";
import type { ShootStep } from "./photo-page";

/** The step a photo is on, which a failure names: a fixed word, never anything the page read. */
type Step = "ticket" | "scene" | "world" | "parse" | "root" | "load" | ShootStep | "lost";
let step: Step = "ticket";

const say = (state: "ready" | "failed" | undefined) => {
  if (state === "failed") document.body.dataset.photoStep = step;
  else delete document.body.dataset.photoStep;
  if (state) document.body.dataset.photo = state;
  else delete document.body.dataset.photo;
};

async function take(ticket: string) {
  step = "ticket";
  if (!/^pt_[0-9a-f]{32}$/.test(ticket)) return say("failed");
  step = "scene";
  const [sceneRes, worldRes] = await Promise.all([
    fetch(`/v1/photos/scene/${ticket}`),
    fetch("/v1/world"),
  ]);
  if (!sceneRes.ok) return say("failed");
  step = "world";
  if (!worldRes.ok) return say("failed");
  step = "parse";
  const scene = PhotoScene.parse(await sceneRes.json());
  const world = WorldSnapshot.parse(await worldRes.json());
  step = "root";
  const root = document.getElementById("photo");
  if (!root) return say("failed");
  step = "load";
  const { shoot, StageLost } = await import("./photo-page");
  await shoot(root, scene, world, (part) => {
    step = part;
  }).catch((err: unknown) => {
    if (err instanceof StageLost) step = "lost";
    throw err;
  });
  say("ready");
}

/** Take the photo a ticket names, saying `ready` or `failed` on the body once it's done. */
function next(ticket: string) {
  say(undefined);
  take(ticket).catch((err: unknown) => {
    console.warn("Scene photo failed", err);
    say("failed");
  });
}

const loaded = Date.now();

// A browser kept open between photos asks this page for the next one (RFC 0049), so the 3D stage
// and its compiled drawing programs carry over. Past its life it says no, and the browser loads
// the page again, so a deploy reaches it.
(window as Window & { photoNext?: (ticket: string) => boolean }).photoNext = (ticket) => {
  if (Date.now() - loaded > SCENE_PHOTO_LIMITS.pageLifeMs) return false;
  next(ticket);
  return true;
};
next(new URLSearchParams(location.search).get("t") ?? "");
