import type { PhotoScene, WorldSnapshot } from "@terrakin/protocol";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ShootStep } from "./photo-page";

/** What the 3D view does in a test: throw at one of its calls, with its GPU context there or gone. */
const view = vi.hoisted(() => ({ breaksAt: "", lost: false, noWebgl: false }));

// Tests have no GPU, so the 3D view is a stand-in that breaks where a test says.
vi.mock("./scene3d/world", () => {
  const at = (call: string) => {
    if (view.breaksAt !== call) return;
    // What three.js says when the browser gives it no context.
    if (view.noWebgl) throw new Error("THREE.WebGLRenderer: Error creating WebGL context.");
    throw new Error(`broke at ${call}`);
  };
  return {
    createWorld3d: () => {
      at("create");
      return {
        sync: () => at("sync"),
        photo: {
          lens: () => ({ fovDeg: 40, aspect: 1.5 }),
          busy: () => false,
          figure: () => undefined,
          aim: () => undefined,
          draw: () => at("draw"),
          heads: () => at("heads"),
          lost: () => view.lost,
        },
      };
    },
  };
});

const world = {
  v: 1,
  seq: 1,
  hash: "x",
  time: { nowMs: 0, dayLengthMs: 600_000 },
  townHall: [],
  config: { width: 32, height: 32, plotSize: 8, maxPlotsPerResident: 2, reach: 3 },
  commons: { px: 2, py: 2 },
  residents: [],
  plots: [],
  blocks: [],
} as unknown as WorldSnapshot;

const scene: PhotoScene = {
  framing: "wide",
  names: true,
  focus: { x: 4, y: 4 },
  shown: [],
  first: [],
  nowMs: 0,
  dayLengthMs: 600_000,
  stamp: "The Commons",
};

/** Just enough of an element for the page's frame and stamp. */
const element = () => ({
  style: {},
  dataset: {},
  classList: { add() {} },
  setAttribute() {},
  append() {},
  replaceChildren() {},
  querySelectorAll: () => [],
  getBoundingClientRect: () => ({}),
});

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("document", {
    createElement: element,
    createTextNode: element,
    fonts: { load: async () => [], ready: Promise.resolve() },
  });
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => queueMicrotask(fn));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** Take a photo with the view breaking at `call`: the part it was on, and whether it says `lost`. */
async function failure(call: string, lost = false) {
  Object.assign(view, { breaksAt: call, lost, noWebgl: false });
  const { shoot, StageLost } = await import("./photo-page");
  let part: ShootStep | undefined;
  const err = await shoot(element() as unknown as HTMLElement, scene, world, (step) => {
    part = step;
  }).then(
    () => undefined,
    (e: unknown) => e,
  );
  return { part, message: (err as Error | undefined)?.message, lost: err instanceof StageLost };
}

it.each([
  ["create", "stage"],
  ["sync", "build"],
  ["draw", "draw"],
  ["heads", "tags"],
])("a photo that breaks at the 3D view's %s says it was on %s", async (call, part) => {
  expect(await failure(call)).toEqual({ part, message: `broke at ${call}`, lost: false });
});

it("a photo that breaks because the GPU context went away says so, whatever it broke", async () => {
  expect((await failure("draw", true)).lost).toBe(true);
  expect((await failure("sync", true)).lost).toBe(true);
});

/** A canvas whose WebGL answers `reason` when refused, or gives a context. */
const canvasSaying = (reason: string | undefined) => {
  let refused: ((e: { statusMessage: string }) => void) | undefined;
  return {
    ...element(),
    addEventListener(type: string, fn: typeof refused) {
      if (type === "webglcontextcreationerror") refused = fn;
    },
    getContext() {
      if (reason === undefined) return {};
      refused?.({ statusMessage: reason });
      return null;
    },
  };
};

// Reasons as Chromium words them.
it.each([
  ["Web page caused context loss and was blocked", "blocked"],
  ["Web page was not allowed to create a WebGL2 context.", "blocked"],
  ["Could not create a WebGL2 context, GL_VENDOR = Disabled, Sandboxed = no", "disabled"],
  ["Could not create a WebGL2 context, ErrorMessage = failed", "nowebgl"],
  [undefined, "flaky"],
])("a photo whose browser gives no WebGL (%s) says it was %s", async (reason, word) => {
  Object.assign(view, { breaksAt: "create", lost: false, noWebgl: true });
  vi.stubGlobal("document", {
    createElement: (tag: string) => (tag === "canvas" ? canvasSaying(reason) : element()),
    createTextNode: element,
  });
  const { shoot } = await import("./photo-page");
  const steps: ShootStep[] = [];
  await expect(
    shoot(element() as unknown as HTMLElement, scene, world, (step) => steps.push(step)),
  ).rejects.toThrow(/creating WebGL context/);
  expect(steps.at(-1)).toBe(word);
});
