import { describe, expect, it } from "vitest";
import { apply } from "./apply";
import { ECONOMY, RED_ENVELOPE } from "./economy";
import { hashWorld } from "./hash";
import { HOLIDAY_INFO, holidaySpan, holidaysOf, yearAnimal } from "./holiday";
import { dateOfDay, dayOfDate } from "./season";
import { expectSupplyHolds, fund, LUNAR_OFF, LUNAR_ON, stock, withHolidays } from "./test-support";
import {
  type Command,
  type RejectionCode,
  TOWN_ACTOR,
  type WorldConfig,
  type WorldEvent,
  type WorldState,
} from "./types";
import { createWorld } from "./world";

/**
 * Lunar New Year (RFC 0035): fifteen days by a table of the Chinese calendar's dates, red lanterns
 * in the shop, and coins given in a red envelope inside the gift caps. It isn't on the calendar
 * until its name joins `HOLIDAYS`, so each test says which calendar it runs on.
 */

const CONFIG: WorldConfig = {
  width: 24,
  height: 24,
  plotSize: 8,
  maxPlotsPerResident: 1,
  reach: 3,
};
const FIRST = dayOfDate(2027, 2, 6);
const LANTERNS = dayOfDate(2027, 2, 20);

function ok(state: WorldState, actor: string, command: Command): WorldEvent[] {
  const result = apply(state, { actor, command });
  if (!result.ok) throw new Error(`${JSON.stringify(command)}: ${result.rejection.message}`);
  expectSupplyHolds(state);
  return result.events;
}

/** The refusal's words, after checking its code and that the world is exactly as it was. */
function refused(state: WorldState, actor: string, command: Command, code: RejectionCode): string {
  const before = hashWorld(state);
  const result = apply(state, { actor, command });
  expect(result.ok ? "accepted" : result.rejection.code, JSON.stringify(command)).toBe(code);
  expect(hashWorld(state)).toBe(before);
  return result.ok ? "" : result.rejection.message;
}

/** A town on `day` with the shop open and Ada, Bob and Cy settled since before the holiday. */
function town(day: number): WorldState {
  const state = createWorld(CONFIG);
  const open: Command[] = [
    { type: "new_day", day: day - 2 },
    { type: "open_economy" },
    { type: "open_items" },
    { type: "open_shop" },
  ];
  for (const command of open) ok(state, TOWN_ACTOR, command);
  for (const [i, name] of ["ada", "bob", "cy"].entries()) {
    ok(state, name, { type: "join", name, kind: "human" });
    ok(state, name, { type: "settle", px: i % 3, py: 0 });
  }
  ok(state, TOWN_ACTOR, { type: "new_day", day });
  return state;
}
const inRed = (to: string, amount: number): Command => ({
  type: "give_coins",
  to,
  amount,
  redEnvelope: true,
});

describe("Lunar New Year's days", () => {
  it("run from the first day to the Lantern Festival, by the table", () =>
    withHolidays(LUNAR_ON, () => {
      expect(holidaysOf(FIRST - 1)).toEqual([]);
      expect(holidaysOf(FIRST)).toEqual(["lunar_new_year"]);
      expect(holidaysOf(LANTERNS)).toEqual(["lunar_new_year"]);
      expect(holidaysOf(LANTERNS + 1)).toEqual([]);
      // 2028's starts in January, so the two runs are less than a year apart.
      expect(holidaySpan("lunar_new_year", 2028)?.first).toBe(dayOfDate(2028, 1, 26));
    }));

  it("each start on a new moon, so a wrong date in the table shows", () => {
    // The mean new moon, from the one on 2000-01-06 at 18:14 UTC. The true one strays from it by
    // up to 14 hours, and the Chinese calendar counts its day in UTC+8.
    const { span } = HOLIDAY_INFO.lunar_new_year;
    if (!("table" in span)) throw new Error("its dates are a table");
    const month = 29.530588;
    for (const [year, on] of Object.entries(span.table)) {
      const noon = dayOfDate(Number(year), on.month, on.date) + 0.5 - 8 / 24;
      const age = (((noon - (dayOfDate(2000, 1, 6) + 0.76)) % month) + month) % month;
      expect(Math.min(age, month - age), year).toBeLessThan(1.2);
      // Between January 21 and February 21, always.
      expect(on.month * 100 + on.date, year).toBeGreaterThanOrEqual(121);
      expect(on.month * 100 + on.date, year).toBeLessThanOrEqual(221);
    }
  });

  it("have dates at least three years ahead of today, so the table is extended in time", () => {
    const { span } = HOLIDAY_INFO.lunar_new_year;
    if (!("table" in span)) throw new Error("its dates are a table");
    const last = Math.max(...Object.keys(span.table).map(Number));
    expect(last - new Date().getUTCFullYear()).toBeGreaterThanOrEqual(3);
  });

  it("name each year's animal", () => {
    // 2024 was the dragon's and 2026 the horse's.
    expect([2024, 2026, 2027, 2039].map(yearAnimal)).toEqual(["dragon", "horse", "goat", "goat"]);
  });
});

describe("a red envelope", () => {
  it("moves the coins from purse to purse, marked red on both lines", () =>
    withHolidays(LUNAR_ON, () => {
      const state = town(FIRST);
      fund(state, "ada", 100);
      const before = { ...state.economy?.coins };
      const minted = state.economy?.minted;
      const events = ok(state, "ada", inRed("bob", 8));
      expect(events).toMatchObject([
        { type: "coins", residentId: "ada", amount: -8, reason: "gift_out", kind: RED_ENVELOPE },
        { type: "coins", residentId: "bob", amount: 8, reason: "gift_in", kind: RED_ENVELOPE },
      ]);
      expect(state.economy?.coins.ada).toBe((before.ada ?? 0) - 8);
      expect(state.economy?.coins.bob).toBe((before.bob ?? 0) + 8);
      expect(state.economy?.minted).toBe(minted);
    }));

  it("counts toward the day's gift caps with plain gifts, and is refused over them", () =>
    withHolidays(LUNAR_ON, () => {
      const state = town(FIRST);
      for (const name of ["ada", "bob", "cy"]) fund(state, name, 1_000);
      refused(state, "ada", inRed("bob", ECONOMY.giveCap + 1), "gift_limit");
      ok(state, "ada", { type: "give_coins", to: "bob", amount: ECONOMY.giveCap - 10 });
      refused(state, "ada", inRed("cy", 11), "gift_limit");
      ok(state, "ada", inRed("cy", 10));
      refused(state, "ada", inRed("cy", 1), "gift_limit");
      refused(state, "ada", { type: "give_coins", to: "cy", amount: 1 }, "gift_limit");
      // And the recipient's cap: once Bob has had his day's gifts, an envelope is one more.
      const econ = state.economy;
      if (!econ) throw new Error("coins are open");
      econ.today.received.bob = ECONOMY.receiveCap;
      refused(state, "cy", inRed("bob", 1), "gift_limit");
    }));

  it("is refused outside the holiday, with its dates", () =>
    withHolidays(LUNAR_ON, () => {
      const state = town(FIRST - 1);
      fund(state, "ada", 100);
      expect(refused(state, "ada", inRed("bob", 8), "out_of_holiday")).toContain(
        "February 6 to February 20",
      );
      const odd = { ...inRed("bob", 8), redEnvelope: "yes" } as unknown as Command;
      refused(state, "ada", odd, "invalid_gift");
    }));
});

describe("off the calendar", () => {
  it("nothing of it runs on its days: no holiday, no envelope, no lantern sold", () =>
    withHolidays(LUNAR_OFF, () => {
      const state = town(FIRST);
      fund(state, "ada", 100);
      expect(holidaysOf(FIRST)).toEqual([]);
      expect(holidaySpan("lunar_new_year", 2027)).toBeUndefined();
      refused(state, "ada", inRed("bob", 8), "out_of_holiday");
      refused(state, "ada", { type: "shop_buy", sku: "red_lantern" }, "out_of_holiday");
    }));
});

describe("a red lantern", () => {
  it("sells while the holiday runs, and stands on a plot any day after", () =>
    withHolidays(LUNAR_ON, () => {
      const state = town(LANTERNS);
      fund(state, "ada", 100);
      ok(state, "ada", { type: "shop_buy", sku: "red_lantern" });
      ok(state, TOWN_ACTOR, { type: "new_day", day: LANTERNS + 1 });
      refused(state, "ada", { type: "shop_buy", sku: "red_lantern" }, "out_of_holiday");
      expect(dateOfDay(LANTERNS + 1)).toMatchObject({ month: 2, date: 21 });
      stock(state, "ada", { red_lantern: 1 });
      const at = state.residents.ada;
      if (!at) throw new Error("Ada joined");
      ok(state, "ada", { type: "place", x: at.x + 1, y: at.y, block: "red_lantern" });
    }));
});
