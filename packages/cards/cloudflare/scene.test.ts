import { describe, expect, it } from "vitest";
import { renderScene } from "./scene";

const ORIGIN = "https://terrakin.org";
const TICKET = `pt_${"0".repeat(32)}`;
const OPTIONS = { readyMs: 1_000, warm: "warm", warmTryMs: 1_000, keepMs: 1_000 };

/** A browser's DevTools socket whose photo page says `failed` at `failsAt`, or draws. */
function browserSocket(failsAt: string | undefined) {
  const listeners: ((event: { data: string }) => void)[] = [];
  const answer = (method: string, expression = ""): unknown => {
    if (method === "Target.getTargets")
      return { targetInfos: [{ targetId: "t", type: "page", url: `${ORIGIN}/photo?t=x` }] };
    if (method === "Target.createTarget") return { targetId: "t" };
    if (method === "Target.attachToTarget") return { sessionId: "s" };
    if (method === "Page.captureScreenshot") return { data: btoa("png") };
    if (method !== "Runtime.evaluate") return {};
    if (expression.includes("photoNext")) return { result: { value: true } };
    if (expression.includes("photoStep")) return { result: { value: failsAt } };
    return { result: { value: failsAt === undefined ? "ready" : "failed" } };
  };
  return {
    accept() {},
    close() {},
    addEventListener(type: string, fn: (event: { data: string }) => void) {
      if (type === "message") listeners.push(fn);
    },
    send(text: string) {
      const { id, method, params } = JSON.parse(text);
      const data = JSON.stringify({ id, result: answer(method, params.expression) });
      queueMicrotask(() => {
        for (const fn of listeners) fn({ data });
      });
    },
  };
}

/**
 * Browser Run, with a warm browser open and new ones to give, counting the new ones opened. Each
 * new one fails at its own place in `newFailAt`, or draws.
 */
function browserRun(warmFailsAt: string | undefined, ...newFailAt: (string | undefined)[]) {
  const run = {
    opened: 0,
    fetch(url: string, init?: RequestInit) {
      if (init?.method === "POST") {
        // Browser Run draws WebGL only in a lab session.
        if (new URL(url).searchParams.get("lab") !== "true") newFailAt[run.opened] = "disabled";
        run.opened += 1;
        return Promise.resolve(Response.json({ sessionId: "new" }));
      }
      const failsAt = url.endsWith("/warm") ? warmFailsAt : newFailAt[run.opened - 1];
      return Promise.resolve({ status: 101, webSocket: browserSocket(failsAt) });
    },
  };
  return run;
}

const take = (run: ReturnType<typeof browserRun>) =>
  renderScene(run as unknown as Fetcher, `${ORIGIN}/photo?t=${TICKET}`, ORIGIN, OPTIONS);

describe("renderScene", () => {
  it.each(["load", "stage", "draw", "lost", ""])(
    "tries one new browser when the open one fails at %j",
    async (step) => {
      const run = browserRun(step);
      expect((await take(run)).browser).toBe("new");
      expect(run.opened).toBe(1);
      // A new browser that fails too ends the photo, naming its step.
      const both = browserRun(step, "draw");
      await expect(take(both)).rejects.toThrow(/couldn't draw the scene at draw$/);
      expect(both.opened).toBe(1);
    },
  );

  it.each(["stage", "blocked", "disabled", "nowebgl", "flaky", "lost"])(
    "replaces a new browser that can't draw in 3D (%s) once, and no more",
    async (step) => {
      const run = browserRun("draw", step);
      expect((await take(run)).browser).toBe("new");
      expect(run.opened).toBe(2);
      const all = browserRun("draw", step, step);
      await expect(take(all)).rejects.toThrow(new RegExp(`at ${step}$`));
      expect(all.opened).toBe(2);
    },
  );

  it.each(["ticket", "scene", "world", "parse", "root"])(
    "opens no new browser when the page fails at %s, which would fail there too",
    async (step) => {
      const run = browserRun(step);
      await expect(take(run)).rejects.toThrow(new RegExp(`at ${step}$`));
      expect(run.opened).toBe(0);
    },
  );
});
