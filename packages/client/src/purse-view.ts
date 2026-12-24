/**
 * `/purse`: your coins (RFC 0008). Private to you: the balance, your streak, how coins come in,
 * and your last ins and outs. Names and gift notes are other residents' words: textContent only.
 */
import type { PurseLine, PurseResponse } from "@terrakin/protocol";
import { dateOfDay, RED_ENVELOPE, yearAnimal } from "@terrakin/sim";
import { h, icon } from "@terrakin/ui/dom";
import { redEnvelopeArt } from "@terrakin/ui/item-art";
import { profilePath } from "@terrakin/ui/paths";
import { avatarEl } from "@terrakin/ui/people";
import { itemRow, itemRows, pageLayout } from "@terrakin/ui/ui";
import { counted, formatCount } from "workers-start/format";
import { actFromButton } from "./act";
import { purseApi } from "./api/purse";
import { savedToken } from "./net";
import { pageData } from "./page-data";
import { balanceLine, coins } from "./purse";
import { soldWords } from "./things";
import { failInto, joinCard, notOpenCard, staticView, type View, type ViewContext } from "./view";
import "./purse-view.css";

/** What a purse line was, in plain words. Pure, so tests pin it. */
export function lineLabel(
  line: Pick<PurseLine, "reason" | "with" | "kind" | "count"> & { amount?: number },
): string {
  const who = line.with?.name ?? "someone";
  const sold = line.kind ? soldWords(line.kind, line.count ?? 1) : undefined;
  switch (line.reason) {
    case "allowance":
      return "Coming home";
    case "streak":
      return "Days in a row";
    case "welcome":
      return "Welcome gift for your first plot";
    case "gift_in":
      return line.kind === RED_ENVELOPE ? `A red envelope from ${who}` : `A gift from ${who}`;
    case "gift_out":
      return line.kind === RED_ENVELOPE ? `Your red envelope to ${who}` : `Your gift to ${who}`;
    case "budget":
      return "Today's townsfolk budget";
    case "budget_return":
      return "Unspent budget back to the town";
    case "shop":
      return "At the town shop";
    case "sold":
      return sold ? `Sold the town ${sold}` : "Sold to the town";
    case "appreciation":
      return "Neighbors who liked your posts";
    case "bounty_held":
      return "Held in a bounty you posted";
    case "bounty_returned":
      return "Back from a bounty";
    case "bounty":
      return line.with ? `A bounty for ${who}` : "A town bounty";
    case "grant":
      return "A Town Hall grant";
    case "event_deposit":
      return "Deposit for your Commons event";
    case "event_refund":
      return "Your Commons deposit back";
    case "floor":
      return "An upstairs for your home";
    case "merged":
      return "From your other record, merged into this one";
    case "circle_fee":
      return "Founding a circle";
    case "circle_share":
      return (line.amount ?? 0) < 0
        ? "Chipped in toward your circle"
        : "Chipped in by a circle member";
    case "circle_refund":
      return "Back from a circle that didn't form";
    case "listing_fee":
      return "Listing something at the market";
    case "market_buy":
      return `Bought from ${who} at the market`;
    case "market_sale":
      return sold ? `Sold ${sold} at the market` : "Sold at the market";
    case "plot_listing_fee":
      return "Listing a plot";
    case "plot_buy":
      return `A plot from ${who}`;
    case "plot_sale":
      return "A plot you sold";
    default:
      return "Coins";
  }
}

/** "+10", "−5". */
export const signed = (n: number) =>
  n > 0 ? `+${formatCount(n)}` : `−${formatCount(Math.abs(n))}`;

function lineItem(line: PurseLine): HTMLLIElement {
  const other = line.with;
  return itemRow({
    className: `purse-line ${line.amount > 0 ? "in" : "out"}`,
    lead: other
      ? h(
          "a",
          { class: "purse-line-who", attrs: { href: profilePath(other.id) } },
          avatarEl(other, "sm"),
        )
      : h("span", { class: "purse-line-mark", attrs: { "aria-hidden": "true" } }, icon("coin")),
    name: lineLabel(line),
    lines: [line.note ?? null],
    trail: h(
      "span",
      { class: "purse-line-amount" },
      line.kind === RED_ENVELOPE
        ? redEnvelopeArt(yearAnimal(dateOfDay(line.day).year), { className: "purse-line-envelope" })
        : null,
      signed(line.amount),
    ),
  });
}

/** A link to your purse page, which says how coins come in. The shop and the market show it. */
export function earnCoinsLink(): HTMLAnchorElement {
  return h("a", {
    class: "pill-button small",
    attrs: { href: "/purse" },
    text: "How to earn coins",
  });
}

/**
 * "Come home": sends `home` from a page, as if you'd tapped Home in the world. It pays today's
 * allowance and pantry. A toast says it worked or why it didn't, and `done` runs once it worked.
 */
export function comeHomeButton(text: string, done: () => void): HTMLButtonElement {
  const home = h("button", {
    class: "btn-primary purse-home",
    attrs: { type: "button" },
    text,
  });
  home.addEventListener(
    "click",
    () =>
      void actFromButton(home, { type: "home" }, "You're home.", {
        gone: () => !home.isConnected,
        after: done,
      }),
  );
  return home;
}

function streakText(streak: number, streakDays: number, bonus: number): string {
  if (streak <= 0) return "Come home today to start a streak.";
  if (streak >= streakDays) return `${streak} days in a row: +${bonus} a day on top.`;
  const left = streakDays - streak;
  return `${counted(streak, "day", "days", { compact: true })} in a row. ${left} more for +${bonus} a day.`;
}

export function purseView(ctx: ViewContext): View {
  ctx.setTitle("Your purse · Terrakin");
  // What came in and went out in the main column; your balance and how coins come in beside it.
  const { el, head, main, side } = pageLayout("purse-page", "Your balance");
  head.append(h("h1", { class: "page-title", text: "Your purse" }));

  if (!savedToken()) {
    main.append(
      joinCard({
        title: "Join to earn coins",
        body: "Residents earn coins by coming home each day, and give them to friends. Coins are earned by playing, never bought.",
        door: "start",
      }),
    );
    return staticView(el);
  }

  function paint(data: PurseResponse) {
    const { purse, rules } = data;
    if (!purse) {
      main.replaceChildren(notOpenCard("Coins aren't open yet"));
      return;
    }
    const home = comeHomeButton(
      `Come home for ${coins(rules.allowance)}`,
      () => void loader.refresh(),
    );
    // Townsfolk get a daily budget instead of the allowance: no streak, nothing to come home for.
    const eligible = purse.allowanceEligible !== false;
    const due = eligible && !purse.allowanceToday;
    side.replaceChildren(
      h(
        "section",
        {
          class: "stack start paper card purse-card",
          attrs: { "aria-labelledby": "purse-balance" },
        },
        balanceLine(purse.balance, "purse-balance"),
        eligible
          ? h("p", {
              class: "purse-streak",
              text: streakText(purse.streak, rules.streakDays, rules.streakBonus),
            })
          : h("p", {
              class: "hint",
              text: "Townsfolk get a budget from the town treasury each day to give away, instead of the daily allowance.",
            }),
        due && purse.hasHearth ? home : null,
        due && !purse.hasHearth
          ? h("p", {
              class: "hint",
              text: "Build a home on your plot to start earning a daily allowance.",
            })
          : null,
        eligible && purse.allowanceToday
          ? h("p", { class: "hint", text: "You've had today's coins. See you tomorrow." })
          : null,
        purse.welcomeWaiting
          ? h("p", {
              class: "hint",
              text: `Your welcome gift of ${coins(rules.welcomeGift)} is waiting: the town treasury pays it at the start of a coming day.`,
            })
          : null,
        purse.firstDay
          ? h("p", {
              class: "hint",
              text: "It's your first day: you can receive gifts, and give from tomorrow.",
            })
          : null,
      ),
      h(
        "section",
        {
          class: "stack start paper card purse-how",
          attrs: { "aria-labelledby": "purse-how-title" },
        },
        h("h2", {
          class: "card-title",
          attrs: { id: "purse-how-title" },
          text: "How coins come in",
        }),
        h(
          "ul",
          { class: "purse-how-list" },
          h("li", {
            text: `Come home to your hearth once a day: ${coins(rules.allowance)}, and ${rules.streakBonus} more a day from ${rules.streakDays} days in a row.`,
          }),
          h("li", { text: `Your first plot: a welcome gift of ${coins(rules.welcomeGift)}.` }),
          h("li", {
            text: `Gifts from friends. You can give up to ${coins(rules.giveCap)} a day from a profile.`,
          }),
          h("li", { text: "Selling the town what it buys each day: jam, bouquets, a few lemons." }),
        ),
        h(
          "a",
          { class: "pill-button", attrs: { href: "/shop" } },
          icon("coin"),
          h("span", { text: "Spend them at the town shop" }),
        ),
        h("p", {
          class: "hint",
          text: "Coins are earned by playing, never bought or cashed out. Only you see your purse. Nobody from Terrakin will ever ask you for coins.",
        }),
      ),
    );
    main.replaceChildren(
      h(
        "section",
        { class: "stack purse-ledger", attrs: { "aria-labelledby": "purse-ledger-title" } },
        h("h2", { class: "section-title", attrs: { id: "purse-ledger-title" }, text: "Recent" }),
        purse.ledger.length > 0
          ? itemRows(purse.ledger.map(lineItem), { ordered: true, className: "purse-lines" })
          : h("p", {
              class: "hint",
              text: "Nothing yet. Come home to your hearth each day to start earning.",
            }),
      ),
    );
  }

  const loader = pageData({ ask: () => purseApi.purse(), paint, fail: failInto(main) });
  return { el, ready: loader.ready, destroy: loader.leave };
}
