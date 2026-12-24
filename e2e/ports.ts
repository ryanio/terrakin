import { connect } from "node:net";

/**
 * Ports for the e2e servers and the fakes they talk to. A suite uses ten ports from
 * TERRAKIN_E2E_PORT (default 8810, clear of `pnpm dev:test` on 8797), so set it ten or more apart
 * to run a second suite at once (from another worktree, say).
 */
export const E2E_PORT = Number(process.env.TERRAKIN_E2E_PORT ?? 8810);
export const FAKE_X_PORT = E2E_PORT + 1;
export const FAKE_CHAIN_PORT = E2E_PORT + 2;

/**
 * Specs that move the server clock a day or more on. That would expire what other specs hold (an X
 * connect code, say), so each gets a server of its own on the port after the fakes, and they all
 * run beside everything else.
 */
export const CLOCK_SPECS = [
  "town",
  "coins",
  "praise",
  "make",
  "shop",
  "market",
  "bounties",
] as const;

export const clockPort = (spec: (typeof CLOCK_SPECS)[number]) =>
  E2E_PORT + 3 + CLOCK_SPECS.indexOf(spec);

/** Whether something already answers on `port`, over IPv4 or IPv6. */
const answers = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ port, host });
    const done = (taken: boolean) => {
      socket.destroy();
      resolve(taken);
    };
    socket.setTimeout(1_000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });

/**
 * What to say when another program holds one of `ports`, or undefined when they're all free. A
 * server left running there would take a suite's requests, or fail it halfway with EADDRINUSE.
 */
export async function portsTaken(ports: readonly number[]): Promise<string | undefined> {
  const taken: number[] = [];
  for (const port of ports) {
    if ((await answers(port, "127.0.0.1")) || (await answers(port, "::1"))) taken.push(port);
  }
  if (taken.length === 0) return undefined;
  return `e2e can't start: port ${taken.join(", ")} already in use. Stop what holds it (lsof -nP -iTCP:${taken[0]} -sTCP:LISTEN), or run on other ports with TERRAKIN_E2E_PORT=8910 pnpm e2e.`;
}
