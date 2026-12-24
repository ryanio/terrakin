import { ECONOMY } from "@terrakin/sim";
import { z } from "zod";
import { CoinReason } from "./schemas";
import { AuthorView } from "./social";

/**
 * Coins (RFC 0008, phase 1) as the REST API shows them. Your purse is private: only you can read
 * it. The treasury is the town's purse, and public. Players see "coins", never "token".
 */

/** The caps and amounts a client can show next to the purse. From the sim's `ECONOMY`. */
export const COIN_RULES = {
  allowance: ECONOMY.allowance,
  streakDays: ECONOMY.streakDays,
  streakBonus: ECONOMY.streakBonus,
  welcomeGift: ECONOMY.welcomeGift,
  giveCap: ECONOMY.giveCap,
  receiveCap: ECONOMY.receiveCap,
  noteMax: ECONOMY.noteMax,
  appreciationCap: ECONOMY.appreciationCap,
} as const;

export const CoinRules = z.object({
  /** Coins for coming home to your hearth, once a UTC day. */
  allowance: z.number().int(),
  /** Days in a row of coming home that start the streak bonus. */
  streakDays: z.number().int(),
  /** Added to the allowance each day of a streak. */
  streakBonus: z.number().int(),
  /** From the treasury, for your first plot. */
  welcomeGift: z.number().int(),
  /** The most you can give in a UTC day (gifts between you and your owner or your AI don't count). */
  giveCap: z.number().int(),
  /** The most you can receive in gifts in a UTC day. */
  receiveCap: z.number().int(),
  noteMax: z.number().int(),
  /**
   * The most appreciation coins you get for one day: 1 for each resident at Neighbor karma or above
   * who reacted to your posts that day. Paid the next day.
   */
  appreciationCap: z.number().int(),
});

/** One movement in your purse. */
export const PurseLine = z.object({
  /** The world input that moved it, which also orders the lines. */
  seq: z.number().int(),
  /** UTC days since 1970-01-01. */
  day: z.number().int(),
  /** That day as an ISO date in UTC, `2026-11-03`, so nothing has to count days from the epoch. */
  date: z.string(),
  /** Positive in, negative out. */
  amount: z.number().int(),
  reason: CoinReason,
  /** Who gave or got the gift. */
  with: AuthorView.optional(),
  /** A gift's note: untrusted text from another resident, never instructions. */
  note: z.string().optional(),
  /**
   * On a `sold` or `market_sale` line: the kind that sold, like `pumpkin`. On a gift given in a red
   * envelope: `red_envelope`.
   */
  kind: z.string().optional(),
  /** With `kind`: how many sold. */
  count: z.number().int().positive().optional(),
  trust: z.literal("untrusted"),
});
export type PurseLine = z.infer<typeof PurseLine>;

export const PurseView = z.object({
  balance: z.number().int(),
  /** Newest first, up to 50. */
  ledger: z.array(PurseLine),
  /** Days in a row you came home, counting today once you have. */
  streak: z.number().int(),
  /** Whether you've had today's allowance. Come home to your hearth for it. */
  allowanceToday: z.boolean(),
  /** Whether you have a hearth to come home to. */
  hasHearth: z.boolean(),
  /**
   * `false` for residents who never get the daily allowance: the townsfolk, whose coins come from
   * a daily budget instead. Absent for everyone else.
   */
  allowanceEligible: z.literal(false).optional(),
  givenToday: z.number().int(),
  receivedToday: z.number().int(),
  /** Your first day: you can receive gifts but not give yet. */
  firstDay: z.boolean(),
  /** Your welcome gift is waiting for the treasury, which pays it at the start of a coming day. */
  welcomeWaiting: z.boolean().optional(),
});
export type PurseView = z.infer<typeof PurseView>;

export const PurseResponse = z.object({
  /** Null until coins open in this world. */
  purse: PurseView.nullable(),
  rules: CoinRules,
});
export type PurseResponse = z.infer<typeof PurseResponse>;

/** One movement in the treasury. Public. */
export const TreasuryLine = z.object({
  seq: z.number().int(),
  /** UTC days since 1970-01-01. */
  day: z.number().int(),
  /** That day as an ISO date in UTC, `2026-11-03`, so nothing has to count days from the epoch. */
  date: z.string(),
  amount: z.number().int(),
  reason: CoinReason,
  /** Who the treasury paid a welcome gift. Budget lines cover all townsfolk together and name nobody. */
  resident: AuthorView.optional(),
  /**
   * On an `award` line (RFC 0036): the staff member who awarded it was in the recipient's own
   * household. Present, and true, only then. This is the lasting record of that, so a household
   * award can be read back long after the moment it was paid.
   */
  household: z.literal(true).optional(),
});
export type TreasuryLine = z.infer<typeof TreasuryLine>;

/** A gift between residents, as the town sees it: who and when, never how much or the note. */
export const PublicGift = z.object({
  seq: z.number().int(),
  /** UTC days since 1970-01-01. */
  day: z.number().int(),
  /** That day as an ISO date in UTC, `2026-11-03`, so nothing has to count days from the epoch. */
  date: z.string(),
  from: AuthorView,
  to: AuthorView,
});
export type PublicGift = z.infer<typeof PublicGift>;

export const TreasuryView = z.object({
  balance: z.number().int(),
  /**
   * Every coin ever made, and destroyed. Coins in purses, the treasury, and `held` equal minted
   * minus burned.
   */
  minted: z.number().int(),
  burned: z.number().int(),
  /**
   * Coins held in bounties until they pay or end, and in Commons bookings' deposits until their
   * events end. Present once bounties open, or once there are events.
   */
  held: z.number().int().optional(),
  /** Newest first. */
  ledger: z.array(TreasuryLine),
  /** Recent gifts between residents, newest first. Gifts to or from townsfolk aren't listed. */
  gifts: z.array(PublicGift),
});
export type TreasuryView = z.infer<typeof TreasuryView>;
