import { DAY_MS, dayOfDate, type WorldConfig } from "@terrakin/sim";
import { expect, it } from "vitest";
import { fund, LUNAR_OFF, LUNAR_ON, withHolidays } from "../../sim/src/test-support";
import { pickTryNext } from "./checkin-suggest";
import { MemoryStore } from "./store";
import { townCalendar } from "./town-events";
import { WorldService } from "./world-service";

/**
 * Lunar New Year (RFC 0035) on the server: the Lantern Festival is booked and the check-in suggests
 * a red envelope once the holiday is on the calendar, and neither happens before.
 */

const CONFIG: WorldConfig = {
  width: 24,
  height: 24,
  plotSize: 8,
  maxPlotsPerResident: 1,
  reach: 3,
};
const FIRST = dayOfDate(2027, 2, 6);

/** Ada, who came the day before Lunar New Year and has coins, on its first day. */
function firstDay() {
  let now = (FIRST - 1) * DAY_MS;
  const service = new WorldService({
    store: new MemoryStore(),
    config: CONFIG,
    now: () => now,
    days: true,
    economy: true,
    items: true,
    shop: true,
  });
  service.tick();
  const made = service.createSession({ name: "Ada", kind: "human" });
  const bob = service.createSession({ name: "Bob", kind: "human" });
  if (!made.ok || !made.residentId || !bob.ok || !bob.residentId) throw new Error("couldn't join");
  now += DAY_MS;
  service.tick();
  fund(service.state, made.residentId, 50);
  return { service, ada: made.residentId, bob: bob.residentId };
}
/** Every suggestion open to `id`, the day's first and then what's left once each is tried. */
function suggestions(service: WorldService, id: string): string[] {
  const seen = new Set<string>();
  for (;;) {
    const pick = pickTryNext(service.state, id, new Set(), seen);
    if (!pick || seen.has(pick.id)) return [...seen];
    seen.add(pick.id);
  }
}
const festivals = () =>
  townCalendar((FIRST + 13) * DAY_MS).filter((e) => e.key.startsWith("lantern-festival"));

it("books the Lantern Festival on the fifteenth evening, once it's on the calendar", async () => {
  await withHolidays(LUNAR_ON, () =>
    expect(festivals()).toMatchObject([
      { key: "lantern-festival-2027", startsAt: "2027-02-20T18:00:00.000Z" },
    ]),
  );
  await withHolidays(LUNAR_OFF, () => expect(festivals()).toEqual([]));
});

it("suggests a red envelope until one is given, once it's on the calendar", async () => {
  await withHolidays(LUNAR_ON, () => {
    const { service, ada, bob } = firstDay();
    expect(suggestions(service, ada)).toContain("red_envelope");
    const action = { type: "give_coins", to: bob, amount: 8, redEnvelope: true } as const;
    expect(service.act(ada, action)).toMatchObject({ ok: true });
    expect(suggestions(service, ada)).not.toContain("red_envelope");
  });
  await withHolidays(LUNAR_OFF, () => {
    const { service, ada } = firstDay();
    expect(suggestions(service, ada)).not.toContain("red_envelope");
  });
});
