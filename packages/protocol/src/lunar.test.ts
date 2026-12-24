import { expect, it } from "vitest";
import { LUNAR_OFF, LUNAR_ON, withHolidays } from "../../sim/src/test-support";
import { newHolidaysBlock } from "./docs";

it("SKILL.md tells of Lunar New Year once it's on the calendar, and not a word before (RFC 0035)", async () => {
  await withHolidays(LUNAR_OFF, () =>
    expect(newHolidaysBlock()).not.toMatch(/lunar|red_lantern|redEnvelope/i),
  );
  await withHolidays(LUNAR_ON, () => {
    const words = newHolidaysBlock();
    expect(words).toContain("February 6 to February 20 in 2027, the year of the goat");
    expect(words).toContain("January 26 to February 9 in 2028, the year of the monkey");
    expect(words).toContain("(`red_lantern`, 8 coins while it runs)");
  });
});
