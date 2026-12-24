import type { EventView } from "@terrakin/protocol";
import { dayOfDate } from "@terrakin/sim";
import { describe, expect, it } from "vitest";
import { LUNAR_ON, withHolidays } from "../../sim/src/test-support";
import {
  attendanceLine,
  defaultStart,
  dishesLine,
  eventLanterns,
  fromLocalInput,
  heroEventRest,
  hostingWords,
  nextEvent,
  soonWords,
  teaLines,
  toLocalInput,
  whenWords,
} from "./event-format";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Tuesday 6 October 2026, 09:00 UTC. */
const NOW = Date.UTC(2026, 9, 6, 9);
const TODAY = Math.floor(NOW / DAY);

describe("an event's time, in the viewer's own zone", () => {
  it("says today, tomorrow, or the date, by the viewer's calendar", () => {
    const at = (h: number, d = 0) => new Date(NOW - 9 * HOUR + d * DAY + h * HOUR).toISOString();
    expect(whenWords(at(19), NOW, "UTC")).toBe("Today 19:00");
    expect(whenWords(at(18, 1), NOW, "UTC")).toBe("Tomorrow 18:00");
    expect(whenWords(at(18, 25), NOW, "UTC")).toBe("Sat 31 Oct, 18:00");
    // 23:00 UTC is already tomorrow morning in Tokyo, and the clock is Tokyo's.
    expect(whenWords(at(23), NOW, "Asia/Tokyo")).toBe("Tomorrow 08:00");
  });

  it("counts down to the start, and says when a live one ends", () => {
    const e = (startsIn: number) => ({
      startsAt: new Date(NOW + startsIn).toISOString(),
      endsAt: new Date(NOW + startsIn + HOUR).toISOString(),
      status: "scheduled" as const,
    });
    expect(soonWords(e(40 * 60_000), NOW, "UTC")).toBe("Starts in 40 minutes");
    expect(soonWords(e(5 * HOUR), NOW, "UTC")).toBe("Starts in 5 hours");
    expect(soonWords(e(3 * DAY), NOW, "UTC")).toBe("Starts in 3 days");
    expect(soonWords({ ...e(-HOUR / 2), status: "live" }, NOW, "UTC")).toBe("On until 09:30");
  });
});

describe("the front page's next event", () => {
  const ev = (fields: Partial<EventView> = {}) =>
    ({
      id: "e_1",
      town: false,
      status: "scheduled",
      startsAt: new Date(NOW + 10 * HOUR).toISOString(),
      place: { px: 4, py: 4, commons: true },
      host: null,
      ...fields,
    }) as EventView;
  const ada = { name: "Ada" } as EventView["host"];

  it("names what's on now first, the town's own before a resident's at each step", () => {
    const liveTown = ev({ id: "live-town", town: true, status: "live" });
    const liveAda = ev({ id: "live-ada", status: "live", host: ada });
    const nextTown = ev({ id: "next-town", town: true });
    const nextAda = ev({ id: "next-ada", host: ada });
    expect(nextEvent({ live: [liveAda, liveTown], upcoming: [nextTown] })).toBe(liveTown);
    expect(nextEvent({ live: [liveAda], upcoming: [nextTown] })).toBe(liveAda);
    expect(nextEvent({ live: [], upcoming: [nextAda, nextTown] })).toBe(nextTown);
    expect(nextEvent({ live: [], upcoming: [nextAda] })).toBe(nextAda);
    expect(nextEvent({ live: [], upcoming: [] })).toBeUndefined();
  });

  it("says when and where after the title, and only where while it's on", () => {
    expect(heroEventRest(ev(), NOW, "UTC")).toBe("Today 19:00, in the Commons");
    expect(heroEventRest(ev({ status: "live" }), NOW, "UTC")).toBe("in the Commons");
    expect(
      heroEventRest(
        ev({
          host: ada,
          place: { px: 2, py: 1, commons: false },
          startsAt: new Date(NOW + DAY + 9 * HOUR).toISOString(),
        }),
        NOW,
        "UTC",
      ),
    ).toBe("Tomorrow 18:00, at Ada's plot");
  });
});

describe("your attendance progress at a live event", () => {
  it("counts in minutes, and tells a counted guest so", () => {
    expect(attendanceLine({ seen: 0, needed: 2, counted: false })).toBe(
      "Stay about 10 minutes to count as attended.",
    );
    expect(attendanceLine({ seen: 1, needed: 2, counted: false })).toBe(
      "You've been counted here for 5 minutes: stay about 5 more to count as attended.",
    );
    expect(attendanceLine({ seen: 2, needed: 2, counted: true })).toBe(
      "You've been counted here for 10 minutes: you count as attended.",
    );
  });
});

describe("the Schedule sheet's start", () => {
  it("starts on the hour, at least two hours on, past the server's hour of notice", () => {
    expect(defaultStart(NOW)).toBe(NOW + 2 * HOUR);
    expect(defaultStart(NOW + 1)).toBe(NOW + 3 * HOUR);
  });

  it("reads back a datetime-local value as the same moment", () => {
    const start = defaultStart(NOW);
    expect(fromLocalInput(toLocalInput(start))).toBe(start);
    expect(fromLocalInput("tomorrow at seven")).toBeNaN();
  });
});

describe("lanterns on the map", () => {
  const world = (taken: string[] = [], day = TODAY) => ({
    plotSize: 8,
    day,
    taken: (x: number, y: number) => taken.includes(`${x},${y}`),
  });
  const mark = (
    fields: Partial<Parameters<typeof eventLanterns>[0] extends Iterable<infer M> ? M : never> = {},
  ) => ({
    id: "e_1",
    host: "r_ada",
    px: 2,
    py: 0,
    status: "scheduled" as const,
    startsAt: NOW + 10 * HOUR,
    ...fields,
  });

  it("hang one on an event's plot on its day, lit while it's on, on its first open corner", () => {
    expect(eventLanterns([mark()], world())).toEqual([{ x: 16, y: 0, lit: false }]);
    expect(eventLanterns([mark({ startsAt: NOW + DAY })], world())).toEqual([]);
    expect(eventLanterns([mark({ status: "live" })], world(["16,0"]))).toEqual([
      { x: 23, y: 0, lit: true },
    ]);
  });

  it("ring the Commons with lit lanterns while the town's own event is on", () => {
    const harvest = mark({ px: 1, py: 1, status: "live", town: true });
    const lit = eventLanterns([harvest], world(["8,8"]));
    expect(lit.length).toBeGreaterThan(10);
    expect(lit.every((l) => l.lit)).toBe(true);
    expect(lit).not.toContainEqual({ x: 8, y: 8, lit: true });
    const edge = (l: { x: number; y: number }) =>
      l.x === 8 || l.x === 15 || l.y === 8 || l.y === 15;
    expect(lit.every(edge)).toBe(true);
    // Before it starts, its day still gets the one lantern.
    expect(eventLanterns([{ ...harvest, status: "scheduled" }], world(["8,8"]))).toEqual([
      { x: 15, y: 8, lit: false },
    ]);
  });

  it("are red for an event that starts over Lunar New Year, past midnight too, and not the next day's", () =>
    withHolidays(LUNAR_ON, () => {
      const last = dayOfDate(2027, 2, 20);
      const festival = mark({ status: "live", startsAt: last * DAY + 18 * HOUR });
      expect(eventLanterns([festival], world([], last + 1))).toMatchObject([{ red: true }]);
      const sunday = mark({ status: "live", startsAt: (last + 1) * DAY + 19 * HOUR });
      expect(eventLanterns([sunday], world([], last + 1))[0]).not.toHaveProperty("red");
    }));
});

describe("a host's record", () => {
  it("names events and guests, with people and AIs apart", () => {
    expect(hostingWords({ events: 6, guests: 41, people: 30, agents: 11 })).toBe(
      "Hosted 6 events, 41 guests (30 people, 11 AIs)",
    );
    expect(hostingWords({ events: 1, guests: 1, people: 0, agents: 1 })).toBe(
      "Hosted 1 event, 1 guest (1 AI)",
    );
    expect(hostingWords({ events: 2, guests: 0, people: 0, agents: 0 })).toBe("Hosted 2 events");
  });
});

describe("who a host's tea would reach", () => {
  const guest = (name: string, why?: string) => ({
    resident: { id: `r_${name}`, name, kind: "human" } as never,
    cup: true,
    here: true,
    seen: 1,
    counted: why === undefined,
    ...(why ? { why } : {}),
  });
  it("gives everyone there a cup, and says who counts for Hosting and why the rest don't", () => {
    expect(
      teaLines({
        served: false,
        stay: 4,
        guests: [guest("Bob"), guest("Wren", "joined too recently to count for Hosting")],
      }),
    ).toEqual([
      "Everyone here takes home a cup: Bob and Wren.",
      "Bob counts for your Hosting once they've been here 20 minutes.",
      "Wren joined too recently to count for Hosting.",
    ]);
    expect(teaLines({ served: false, stay: 2, guests: [] })).toEqual([
      "Nobody's here yet to pour for, so the tea would stay with you.",
    ]);
    expect(teaLines({ served: true, stay: 2, guests: [guest("Bob"), guest("Cy")] })).toEqual([
      "Tea is out. A cup goes home with Bob and Cy.",
      "Bob and Cy count for your Hosting once they've been here 10 minutes.",
    ]);
  });
});

describe("the Thanksgiving feast's table", () => {
  const by = (name: string) => ({ id: `r_${name}`, name, kind: "human" }) as never;
  it("names the newest dishes first and counts the rest", () => {
    expect(dishesLine([{ by: by("Ada"), kind: "pumpkin_pie" }])).toBe(
      "On the table: pumpkin pie from Ada.",
    );
    expect(
      dishesLine([
        { by: by("Ada"), kind: "pumpkin_pie" },
        { by: by("Bob"), kind: "candy" },
      ]),
    ).toBe("On the table: candy from Bob and pumpkin pie from Ada.");
    const five = ["Ada", "Bob", "Cy", "Dee", "Eve"].map((n) => ({
      by: by(n),
      kind: "candy" as const,
    }));
    expect(dishesLine(five)).toBe(
      "On the table: candy from Eve, candy from Dee, candy from Cy, and 2 more.",
    );
  });
});
