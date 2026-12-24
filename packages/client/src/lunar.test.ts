import type { PurseLine } from "@terrakin/protocol";
import { dayOfDate, RED_ENVELOPE, YEAR_ANIMALS } from "@terrakin/sim";
import { redEnvelopeShapes } from "@terrakin/ui/item-art";
import { expect, it } from "vitest";
import { coinNote } from "./purse";
import { lineLabel } from "./purse-view";
import { coinsLine } from "./things";

/** Coins in a red envelope (RFC 0035): a coin gift that says it's red wherever a gift is told. */

const day = dayOfDate(2027, 2, 6);

it("says a red envelope came or went, on the purse page, in a notice, and in the world", () => {
  const ada = { id: "r_1", name: "Ada" } as PurseLine["with"];
  const line = { amount: 8, reason: "gift_in", kind: RED_ENVELOPE, with: ada, day } as PurseLine;
  expect(lineLabel(line)).toBe("A red envelope from Ada");
  expect(lineLabel({ ...line, amount: -8, reason: "gift_out" })).toBe("Your red envelope to Ada");
  expect(coinNote(line)).toMatchObject({ lead: "Ada", rest: "gave you 8 coins in a red envelope" });
  const event = { type: "coins", residentId: "me", balance: 20, kind: RED_ENVELOPE } as const;
  expect(coinsLine({ ...event, amount: 8, reason: "gift_in" })).toBe(
    "A red envelope arrived, with 8 coins in it.",
  );
  expect(coinsLine({ ...event, amount: -8, reason: "gift_out" })).toBe(
    "You gave 8 coins in a red envelope.",
  );
});

it("draws each year's animal on its envelope, no two alike", () => {
  const drawn = YEAR_ANIMALS.map((animal) => JSON.stringify(redEnvelopeShapes(animal)));
  expect(new Set(drawn).size).toBe(12);
});
