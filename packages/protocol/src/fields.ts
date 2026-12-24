/**
 * Small shapes that both `schemas.ts` and `actions.ts` build on. The package index doesn't
 * re-export this module, so the OpenAPI document writes them out where they are used rather than
 * naming them as components.
 */
import {
  BLOCK_KINDS,
  CATALOG,
  GRADES,
  type ItemKind,
  onCalendar,
  PAST_PLAIN,
  type PastPlain,
  type PastSouth,
  TURNS,
} from "@terrakin/sim";
import { z } from "zod";

/** A world tile coordinate. */
export const coord = z.number().int().min(0).max(100_000);
/** Of `kinds`, those the API names: all but a thing whose holiday isn't on the calendar yet. */
export const listed = <K extends string>(kinds: readonly K[]) =>
  kinds.filter((k) => !Object.hasOwn(CATALOG, k) || onCalendar(k as unknown as ItemKind)) as [
    K,
    ...K[],
  ];
/** Every block kind, stairs included. */
export const BlockKind = z.enum(listed(BLOCK_KINDS));

/** A made material's grade (RFC 0051). Absent is plain. */
export const Grade = z.enum(GRADES);
/** A grade past plain: the only grades a record or an event ever names. */
export const PastPlainGrade = z.enum(PAST_PLAIN as [PastPlain, ...PastPlain[]]);

/** Which way a piece of furniture faces: degrees clockwise from facing south, seen from above. */
export const Turn = z.literal(TURNS);
/** A turn past facing south: the only turns a record or an event ever names. */
export const PastSouthTurn = z.literal(TURNS.filter((t): t is PastSouth => t !== 0));

/** Which digits of a map's legend are a graded made material (RFC 0051). */
export const MapGrades = z
  .strictObject(
    Object.fromEntries(
      ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => [d, PastPlainGrade.optional()]),
    ) as Record<
      "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9",
      z.ZodOptional<typeof PastPlainGrade>
    >,
  )
  .describe(
    'The grade of each graded made material in the legend (RFC 0051), like `{"1": "fine"}`. A digit not here is plain.',
  );

/** Decor and furniture in a map, on the digits 0 to 9. */
export const MapLegend = z
  .strictObject(
    Object.fromEntries(
      ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => [d, BlockKind.optional()]),
    ) as Record<
      "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9",
      z.ZodOptional<typeof BlockKind>
    >,
  )
  .describe(
    'Decor and furniture in the map, on the digits 0 to 9, like `{"1": "table"}`. The fixed characters can\'t be redefined.',
  );
