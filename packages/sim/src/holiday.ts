/**
 * Holidays (RFC 0022, RFC 0034): dated windows inside the calendar, finer than seasons. Each holiday
 * has a span rule that gives its first and last UTC day in any year: fixed dates, the nth weekday of
 * a month with days either side, or a table of first dates. Like the season, it's a pure function of
 * the world's day (`dateOfDay`): never world state and never in the input log, so a replay sees the
 * same holidays on the same day.
 *
 * A holiday can bring shop stock sold only while it runs (`HOLIDAY_STOCK` in `shop.ts`), recipes
 * that are useful then, and small rules of its own, like Halloween's trick-or-treating
 * (`halloween.ts`). A run may cross into the next year, and two holidays may run on the same day,
 * so a rule asks `inHoliday` about the one it cares about, and `holidaysOf` lists them all.
 */
import { dateOfDay, dayOfDate, MONTH_NAMES } from "./season";

/** Every holiday on the calendar. New ones go on the end. */
export const HOLIDAYS = ["halloween", "midwinter", "thanksgiving", "hanukkah", "new_year"] as const;
/**
 * A holiday on the calendar, or one that's built and waiting to go on it. One that isn't in
 * `HOLIDAYS` never runs: its stock is refused, its events aren't booked, and the generated docs and
 * the API's schemas leave it out. Adding its name to `HOLIDAYS` turns all of it on.
 */
export type Holiday = (typeof HOLIDAYS)[number] | "lunar_new_year";

/** Whether `holiday` is on the calendar. */
export const isListed = (holiday: Holiday): boolean =>
  (HOLIDAYS as readonly Holiday[]).includes(holiday);

/** A day of the year: `month` is 1 to 12 and `date` is 1 to 31. */
export interface MonthDate {
  month: number;
  date: number;
}

/**
 * How a holiday's days are found in a year. A run starts in the year it's asked for and may end in
 * the next one.
 *
 * - `fixed`: from `first` to `last`, the same dates every year. A `last` earlier in the year than
 *   `first` is in the next year.
 * - `weekday`: the `nth` `weekday` (0 is Sunday) of `month`, from `from` days before it (a negative
 *   number) to `to` days after it.
 * - `table`: the first date in each year the table has, for `length` days. A year it lacks has no
 *   run.
 */
export type HolidaySpan =
  | { fixed: { first: MonthDate; last: MonthDate } }
  | { weekday: { month: number; weekday: number; nth: number }; from: number; to: number }
  | { table: Readonly<Record<number, MonthDate>>; length: number };

export interface HolidayInfo {
  /** Its name in plain words: "Halloween". */
  name: string;
  /** How its days are found. */
  span: HolidaySpan;
}

/**
 * Each holiday's days. Halloween runs from October 24 to November 1: a week to dress up and get
 * ready, October 31 itself, and the morning after, which is still the evening of October 31 in the
 * Americas. Midwinter runs from December 21, the longest night in the north, to December 31.
 * Thanksgiving runs from the Monday before the fourth Thursday of November to the Sunday after.
 */
export const HOLIDAY_INFO: Readonly<Record<Holiday, HolidayInfo>> = {
  halloween: {
    name: "Halloween",
    span: { fixed: { first: { month: 10, date: 24 }, last: { month: 11, date: 1 } } },
  },
  midwinter: {
    name: "Midwinter",
    span: { fixed: { first: { month: 12, date: 21 }, last: { month: 12, date: 31 } } },
  },
  // The fourth Thursday of November, from the Monday before to the Sunday after (RFC 0034).
  thanksgiving: {
    name: "Thanksgiving",
    span: { weekday: { month: 11, weekday: 4, nth: 4 }, from: -3, to: 3 },
  },
  // Eight days from the evening of the first candle (RFC 0034). The dates follow the Hebrew
  // calendar, so they're a table, checked against Hebcal's (hebcal.com) on 2026-10-15.
  hanukkah: {
    name: "Hanukkah",
    span: {
      table: {
        2026: { month: 12, date: 4 },
        2027: { month: 12, date: 24 },
        2028: { month: 12, date: 12 },
        2029: { month: 12, date: 1 },
        2030: { month: 12, date: 20 },
        2031: { month: 12, date: 9 },
        2032: { month: 11, date: 27 },
        2033: { month: 12, date: 16 },
        2034: { month: 12, date: 6 },
        2035: { month: 12, date: 25 },
        2036: { month: 12, date: 13 },
        2037: { month: 12, date: 2 },
        2038: { month: 12, date: 21 },
        2039: { month: 12, date: 11 },
        2040: { month: 11, date: 29 },
      },
      length: 8,
    },
  },
  // The week to get ready, New Year's Eve, and New Year's Day, beside the end of Midwinter and
  // into the next year (RFC 0034).
  new_year: {
    name: "New Year's",
    span: { fixed: { first: { month: 12, date: 26 }, last: { month: 1, date: 1 } } },
  },
  // The first day of the first lunar month to the Lantern Festival 14 days later (RFC 0035). The
  // dates follow the Chinese calendar, so they're a table, checked against the Hong Kong
  // Observatory's Gregorian-Lunar Calendar Conversion Tables (hko.gov.hk) on 2026-12-23.
  lunar_new_year: {
    name: "Lunar New Year",
    span: {
      table: {
        2027: { month: 2, date: 6 },
        2028: { month: 1, date: 26 },
        2029: { month: 2, date: 13 },
        2030: { month: 2, date: 3 },
        2031: { month: 1, date: 23 },
        2032: { month: 2, date: 11 },
        2033: { month: 1, date: 31 },
        2034: { month: 2, date: 19 },
        2035: { month: 2, date: 8 },
        2036: { month: 1, date: 28 },
        2037: { month: 2, date: 15 },
        2038: { month: 2, date: 4 },
        2039: { month: 1, date: 24 },
      },
      length: 15,
    },
  },
};

/** The twelve animals of the Chinese calendar's years, in order, from the rat's. */
export const YEAR_ANIMALS = [
  "rat",
  "ox",
  "tiger",
  "rabbit",
  "dragon",
  "snake",
  "horse",
  "goat",
  "monkey",
  "rooster",
  "dog",
  "pig",
] as const;
export type YearAnimal = (typeof YEAR_ANIMALS)[number];

/** The animal of the lunar year that starts in `year`: 2027's is the goat. Drawing and words only. */
export const yearAnimal = (year: number): YearAnimal =>
  YEAR_ANIMALS[(((year - 4) % 12) + 12) % 12] as YearAnimal;

/** The world day of `on` in `year`. */
const dayOn = (year: number, on: MonthDate) => dayOfDate(year, on.month, on.date);

/** The weekday of a world day, 0 for Sunday to 6 for Saturday. 1970-01-01, day 0, was a Thursday. */
export const weekdayOf = (day: number) => (((day + 4) % 7) + 7) % 7;

/** A run of a holiday: its first and last world day, both in it. */
export interface HolidayRun {
  first: number;
  last: number;
}

/** The run of `span` that starts in `year`, or undefined when a table has no date for that year. */
export function spanIn(span: HolidaySpan, year: number): HolidayRun | undefined {
  if ("fixed" in span) {
    const { first, last } = span.fixed;
    const lastYear =
      last.month * 100 + last.date < first.month * 100 + first.date ? year + 1 : year;
    return { first: dayOn(year, first), last: dayOn(lastYear, last) };
  }
  if ("weekday" in span) {
    const { month, weekday, nth } = span.weekday;
    const firstOfMonth = dayOfDate(year, month, 1);
    const day = firstOfMonth + ((weekday - weekdayOf(firstOfMonth) + 7) % 7) + 7 * (nth - 1);
    return { first: day + span.from, last: day + span.to };
  }
  const on = span.table[year];
  if (!on) return undefined;
  const first = dayOn(year, on);
  return { first, last: first + span.length - 1 };
}

/** `holiday`'s run that starts in `year`, or undefined with none that year or off the calendar. */
export const holidaySpan = (holiday: Holiday, year: number): HolidayRun | undefined =>
  isListed(holiday) ? spanIn(HOLIDAY_INFO[holiday].span, year) : undefined;

/**
 * The run of `span` that `day` is in, or undefined on a day outside it. It looks at the runs asked
 * for the year before, the day's year, and the year after: a run may cross into the next year, and
 * a weekday rule early in January with days before it starts in December.
 */
export function runOf(span: HolidaySpan, day: number): HolidayRun | undefined {
  const { year } = dateOfDay(day);
  for (const y of [year - 1, year, year + 1]) {
    const run = spanIn(span, y);
    if (run && day >= run.first && day <= run.last) return run;
  }
  return undefined;
}

/** The next run of `span` that hasn't started by `day`, or undefined when a table runs out. */
export function nextRunOf(span: HolidaySpan, day: number): HolidayRun | undefined {
  const { year } = dateOfDay(day);
  for (const y of [year, year + 1, year + 2]) {
    const run = spanIn(span, y);
    if (run && run.first > day) return run;
  }
  return undefined;
}

/** The run of `holiday` that `day` is in, or undefined on a day outside it. */
export const holidayRun = (holiday: Holiday, day: number): HolidayRun | undefined =>
  isListed(holiday) ? runOf(HOLIDAY_INFO[holiday].span, day) : undefined;

/** Whether `day` is in `holiday`. */
export const inHoliday = (holiday: Holiday, day: number) => holidayRun(holiday, day) !== undefined;

const nextRun = (holiday: Holiday, day: number) =>
  isListed(holiday) ? nextRunOf(HOLIDAY_INFO[holiday].span, day) : undefined;

/**
 * Which night of Hanukkah `day` is, 1 to 8, or 0 outside it: the menorah lights that many candles
 * (RFC 0034). Drawing only, from the world's day.
 */
export function hanukkahNight(day: number): number {
  const run = holidayRun("hanukkah", day);
  return run ? day - run.first + 1 : 0;
}

/** Every holiday running on `day`, the one that started first first, and none on an ordinary day. */
export function holidaysOf(day: number): Holiday[] {
  const on = HOLIDAYS.flatMap((holiday: Holiday) => {
    const run = holidayRun(holiday, day);
    return run ? [{ holiday, first: run.first }] : [];
  });
  return on.sort((a, b) => a.first - b.first).map((h) => h.holiday);
}

/**
 * The holidays a world day falls in, as `GET /v1/world` and the check-in carry them: `{holidays}`
 * while one or more run, and nothing on an ordinary day or before the world counts days.
 */
export function holidaysField(day: number | undefined): { holidays?: Holiday[] } {
  const holidays = day === undefined ? [] : holidaysOf(day);
  return holidays.length > 0 ? { holidays } : {};
}

/** The first day of `holiday`'s next run that hasn't started by `day`, or undefined if none is known. */
export const nextHolidayStart = (holiday: Holiday, day: number): number | undefined =>
  nextRun(holiday, day)?.first;

/**
 * The last day of the run of `holiday` that `day` is in, or of its next run on a day outside it
 * (`day` itself when none is known).
 */
export const holidayLastDay = (holiday: Holiday, day: number): number =>
  (holidayRun(holiday, day) ?? nextRun(holiday, day))?.last ?? day;

/** The next world day that is `on` (`day` itself when it is). */
export function nextDayOn(on: MonthDate, day: number): number {
  const { year } = dateOfDay(day);
  const here = dayOn(year, on);
  return here >= day ? here : dayOn(year + 1, on);
}

/** "October 24", for a world day. */
export function dayName(day: number): string {
  const { month, date } = dateOfDay(day);
  return `${MONTH_NAMES[month - 1]} ${date}`;
}

/** "October 31": a day of the year in words. */
export const monthDateName = (on: MonthDate) => `${MONTH_NAMES[on.month - 1]} ${on.date}`;

/**
 * "October 24 to November 1": a holiday's dates in words, for the run `day` is in or the next one.
 * A holiday with fixed dates says them without a day. One that moves needs a day, and says "its
 * days" when no date for it is known.
 */
export function holidayDates(holiday: Holiday, day?: number): string {
  const { span } = HOLIDAY_INFO[holiday];
  if ("fixed" in span)
    return `${monthDateName(span.fixed.first)} to ${monthDateName(span.fixed.last)}`;
  const run = day === undefined ? undefined : (holidayRun(holiday, day) ?? nextRun(holiday, day));
  return run ? `${dayName(run.first)} to ${dayName(run.last)}` : "its days";
}
