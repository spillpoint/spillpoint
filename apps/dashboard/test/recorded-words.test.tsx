// A round as recorded, and a later closing, on their cards (12d4 review; ASSUMPTIONS P9, P19), clicked through in a
// simulated browser:
//
// - **What happened, from what the event records:** what it raised and at what price, each purchase, each SAFE and note it
//   converts, the pool's top-up, and an earlier series' conversion price it changes. Every number below is in the case's
//   inputs, but the pool's: the plan's new total less what's granted from it, by hand beside it.
// - **The differences within a stated price's rounding,** behind one closed line with their count, after what the event
//   did and just above "The cap table after it". "Worth checking" notes stay open at the top.
// - On Millrace as the page opens, on Quillfern and on Millrace's own export opened with their histories.
//
// Every other kind of event keeps its lines: ledger.test.tsx, rounds.test.tsx.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger } from "spillpoint";
import { describe, expect, it } from "vitest";

import { packageFiles } from "../../../packages/engine/test/support/ocf.ts";
import { App } from "../src/App.tsx";
import { eventViews } from "../src/rounds.ts";
import { ledger, openTab } from "./parts.ts";

type Json = Record<string, any>;
const caseLedger = (name: string): Json => {
  const { company, holders, plan, events } = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../cases", name, "inputs.json"), "utf8")) as Json;
  return { company, holders, plan, events };
};
const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
/** A card's lines, each with what's under it. */
const lines = (li: Element) => [...li.querySelectorAll(".rounds__lines > li")].map((l) => [l.firstChild!.textContent, ...[...l.querySelectorAll("li")].map((d) => d.textContent)]);
const folds = (li: Element) => [...li.querySelectorAll<HTMLDetailsElement>("details.worth-checking__rounding-notes")];
const summaries = (li: Element) => [...li.querySelectorAll("summary")].map((s) => s.textContent);
const openHistory = async (name: string, company: string, answer: (panel: HTMLElement) => void = () => {}) => {
  render(<App />);
  fireEvent.change(screen.getByLabelText(/Open a cap table export/), {
    target: { files: packageFiles(name).map((f) => new File([JSON.stringify(f.content)], f.name, { type: "application/json" })) },
  });
  answer(await screen.findByRole("region", { name: `Importing ${company}` }));
  fireEvent.click(screen.getByRole("button", { name: "Use this cap table" }));
  await screen.findByText(/^Imported .* with its history\./);
};
const MARK = "Worked out from its shares and price. The export gave no amount.";
/** The last event's title and lines, built by the engine from a record. */
const lastOf = (l: Json) => {
  const view = eventViews({ ...l, after: l.events.at(-1).id } as never, buildLedger(l)).at(-1)!;
  return { title: view.title, lines: view.lines };
};

describe("Millrace, as the page opens", () => {
  it("says what each of its three rounds did", () => {
    render(<App />);
    openTab("Ledger");
    expect(lines(card(/^6\. Seed Preferred, recorded as issued$/))).toEqual([
      ["$2,500,000 raised at $0.463515 a share."],
      ["Harbor Lane Ventures Fund I invests $2,500,000 for 5,393,570 shares of Seed Preferred."],
      ["Priya Shah's SAFE converts into 779,362 shares of Seed Preferred (from SAFEs)."],
      ["Marcus Lee's SAFE converts into 389,681 shares of Seed Preferred (from SAFEs)."],
      // The plan goes from 1,182,033 reserved to 4,373,370, with 490,000 granted.
      ["The pool is topped up by 3,191,337 shares, to 3,883,370 unissued."],
    ]);
    expect(lines(card(/^8\. Series A Preferred, recorded as issued$/))).toEqual([
      ["$12,000,000 raised at $2.075472 a share."],
      ["Ridgeline Capital Fund III invests $9,000,000 for 4,336,363 shares of Series A Preferred."],
      ["Harbor Lane Ventures Fund I invests $3,000,000 for 1,445,454 shares of Series A Preferred."],
      // To 5,926,363, with 1,590,000 granted.
      ["The pool is topped up by 1,552,993 shares, to 4,336,363 unissued."],
    ]);
    expect(lines(card(/^10\. Series B Preferred, recorded as issued$/))).toEqual([
      ["$10,000,000 raised at $1.082112 a share."],
      ["Cobalt Family Office LLC invests $10,000,000 for 9,241,189 shares of Series B Preferred."],
      // To 9,491,136, with 4,390,000 granted.
      ["The pool is topped up by 3,564,773 shares, to 5,101,136 unissued."],
      ["Series A Preferred's conversion price goes from $2.075472 to $1.824752."],
    ]);
  });

  it("keeps each round's rounding differences behind one closed line, after what it did and just above its cap table", () => {
    render(<App />);
    openTab("Ledger");
    const counted = [
      [/^6\. Seed/, "4 differences within the rounding of the papers' prices"],
      [/^8\. Series A/, "1 difference within the rounding of the papers' prices"],
      [/^10\. Series B/, "3 differences within the rounding of the papers' prices"],
    ] as const;
    for (const [title, line] of counted) {
      const li = card(title);
      expect(folds(li).map((f) => f.open)).toEqual([false]);
      expect(summaries(li)).toEqual([line, "The cap table after it"]);
      expect(folds(li)[0]!.nextElementSibling).toBe(li.querySelector("details.rounds__table"));
      expect(li.querySelector(".rounds__lines")!.compareDocumentPosition(folds(li)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Nothing at the top of the card, and nothing said twice.
      expect(li.querySelectorAll(".rounds__warning")).toHaveLength(0);
      expect(li.textContent).not.toContain("Within the price's rounding");
    }
    // The same words as the Ledger's list, in the same order: its 8 are the cards' 4, 1 and 3.
    const notes = (fold: Element) => [...fold.querySelectorAll("li")].filter((x) => !x.querySelector("li")).map((x) => x.textContent);
    const [listed] = [...within(ledger()).getByRole("region", { name: "Worth checking" }).querySelectorAll("details")];
    expect(counted.flatMap(([title]) => notes(folds(card(title))[0]!))).toEqual(notes(listed!));
    expect(notes(listed!)).toHaveLength(8);
    expect(folds(card(/^6\. Seed/))[0]!.querySelector(".field__hint")!.textContent).toBe(listed!.querySelector(".field__hint")!.textContent);
    // It opens from its own line, which a browser puts in the tab order and opens on Enter and Space.
    const fold = folds(card(/^6\. Seed/))[0]!;
    const line = fold.firstElementChild as HTMLElement;
    expect(line.tagName).toBe("SUMMARY");
    line.focus();
    expect(document.activeElement).toBe(line);
    fireEvent.click(line);
    expect(fold.open).toBe(true);
    expect(folds(card(/^8\. Series A/))[0]!.open).toBe(false);
  });
});

describe("Quillfern, opened with its history", () => {
  it("says what its two rounds did, each amount the import worked out still marked, and its notes open at the top", async () => {
    await openHistory("ocf-12-ledger", "Quillfern Labs, Inc.");
    const seed = card(/^10\. Seed Preferred, recorded as issued$/);
    const seriesA = card(/^18\. Series A Preferred, recorded as issued$/);
    expect(lines(seed)).toEqual([
      ["$3,000,000 raised at $1.20 a share."],
      ["Seed Fund T invests $3,000,000 for 2,500,000 shares of Seed Preferred.", MARK],
      ["Angel S's SAFE converts into 260,416 shares of Seed Preferred."],
      // The plan goes from 1,000,000 reserved to 2,000,000, with 450,000 granted.
      ["The pool is topped up by 1,000,000 shares, to 1,550,000 unissued."],
    ]);
    expect(lines(seriesA)).toEqual([
      ["$3,500,000 raised at $1.00 a share."],
      ["Fund U invests $3,000,000 for 3,000,000 shares of Series A Preferred.", MARK],
      ["Seed Fund T invests $500,000 for 500,000 shares of Series A Preferred.", MARK],
      ["The pool is topped up by 1,000,000 shares, to 2,350,000 unissued."],
      ["Seed Preferred's conversion price goes from $1.20 to $1.00."],
    ]);
    for (const li of [seed, seriesA]) {
      // Its one note is in the open, before what the round did.
      const notes = li.querySelectorAll(".rounds__warning");
      expect([...notes].map((n) => n.querySelector(".tag")!.textContent)).toEqual(["Worth checking"]);
      expect(notes[0]!.closest("details")).toBeNull();
      expect(notes[0]!.compareDocumentPosition(li.querySelector(".rounds__lines")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Neither differs within a price's rounding, so there's no line for it.
      expect(summaries(li)).toEqual(["The cap table after it"]);
    }
  });
});

describe("Millrace's own export, opened with its history", () => {
  it("has the amounts it worked out marked, its Seed's two differences closed, and its Series B's note open", async () => {
    await openHistory("ocf-11-millrace", "Millrace Robotics, Inc.", (panel) =>
      fireEvent.click(within(within(panel).getByRole("group", { name: "Does Series B Preferred participate?" })).getByLabelText(/^Participating, without a cap/)),
    );
    expect(lines(card(/Series A Preferred, recorded as issued$/)).slice(0, 3)).toEqual([
      ["$11,999,996.96 raised at $2.075472 a share."],
      ["Ridgeline Capital Fund III invests $8,999,998.24 for 4,336,363 shares of Series A Preferred.", MARK],
      ["Harbor Lane Ventures Fund I invests $2,999,998.72 for 1,445,454 shares of Series A Preferred.", MARK],
    ]);
    expect(folds(card(/Seed Preferred, recorded as issued$/)).map((f) => [f.open, f.querySelector("summary")!.textContent])).toEqual([[false, "2 differences within the rounding of the papers' prices"]]);
    expect(card(/Series B Preferred, recorded as issued$/).querySelectorAll(".rounds__warning")).toHaveLength(1);
  });
});

describe("a later closing", () => {
  const closing = (purchases: Json[]) => {
    const l = caseLedger("ledger-04-millrace-recorded");
    l.events.push({ id: "series_b_2", date: "2025-04-30", type: "later_closing", round: "series_b", purchases });
    return l;
  };

  it("reads the same way, at its round's price, with cents where an amount has them", () => {
    const l = closing([{ lot: "pb-2", holder: "ridgeline", amount: "500000", shares: 462059 }, { lot: "pb-3", holder: "ana", amount: "1000.50", shares: 924 }]);
    expect(lastOf(l)).toEqual({
      title: "Series B Preferred, a later closing",
      lines: [
        "$501,000.50 raised at $1.082112 a share.",
        "Ridgeline Capital Fund III invests $500,000 for 462,059 shares of Series B Preferred.",
        "Ana Ortiz invests $1,000.50 for 924 shares of Series B Preferred.",
      ],
    });
  });

  it("is named by its round's series above the cap table after it, which said \"undefined\"", async () => {
    const l = closing([{ lot: "pb-2", holder: "ridgeline", amount: "500000", shares: 462059 }]);
    const file = { format: "spillpoint", version: 8, name: "Millrace", ...l, modeling: { from: { after_event: "series_b_2" }, holders: [], rounds: [], range: ["0", "300000000"] } };
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([JSON.stringify(file)], "m.json")] } });
    await screen.findByText("Opened m.json.");
    openTab("Ledger");
    expect(within(ledger()).getByRole("heading", { name: "The cap table after event 11, Series B Preferred, a later closing" })).toBeTruthy();
    expect(lines(card(/^11\. Series B Preferred, a later closing$/))[0]).toEqual(["$500,000 raised at $1.082112 a share."]);
    expect(ledger().textContent).not.toContain("undefined");
  });
});

describe("the words by what the event records", () => {
  it("gives a lot's number only where one investor buys twice, and only one the papers gave", () => {
    const l = caseLedger("ledger-04-millrace-recorded");
    const seriesB = l.events.at(-1) as Json;
    // 9,241,189 in three purchases: two of Cobalt's, one with no number on its papers, and one of Ridgeline's.
    seriesB.purchases = [
      { lot: "pb-1", holder: "cobalt", amount: "5000000", shares: 4620594 },
      { holder: "cobalt", amount: "3000000", shares: 2772356 },
      { lot: "pb-3", holder: "ridgeline", amount: "2000000", shares: 1848239 },
    ];
    expect(lastOf(l).lines.slice(0, 4)).toEqual([
      "$10,000,000 raised at $1.082112 a share.",
      "Cobalt Family Office LLC invests $5,000,000 for 4,620,594 shares of Series B Preferred, lot pb-1.",
      "Cobalt Family Office LLC invests $3,000,000 for 2,772,356 shares of Series B Preferred.",
      "Ridgeline Capital Fund III invests $2,000,000 for 1,848,239 shares of Series B Preferred.",
    ]);
  });

  it("says a note converts as a SAFE does, and that a round with no purchases raised nothing", () => {
    const l: Json = {
      holders: [{ id: "f", name: "Founder F" }, { id: "n", name: "Noteholder N" }],
      events: [
        { id: "founding", date: "2020-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "f", shares: 1000000 }] },
        { id: "note", date: "2021-01-01", type: "notes", notes: [{ id: "n1", holder: "n", principal: "250000", interest_rate: "0.05", interest_method: "simple", issue_date: "2021-01-01", conversion_base: "without_pool", discount: "0", repayment_multiple: "1" }] },
        {
          id: "seed", date: "2022-01-01", type: "recorded_round", price_per_share: "1.25", purchases: [], seniority: [["seed"]],
          series: { id: "seed", name: "Seed Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" },
          conversions: [{ note: "n1", shares: 210000, series: "seed" }],
        },
      ],
    };
    expect(lastOf(l).lines).toEqual(["Priced at $1.25 a share, with no new money.", "Noteholder N's note converts into 210,000 shares of Seed Preferred."]);
  });

  it("says nothing of a conversion price recorded within the rounding of the one before (L14)", () => {
    const l = caseLedger("ledger-04-millrace-recorded");
    // The Seed's SAFE series at its exact price, and the Series B's papers writing it to six places.
    (l.events.find((e: Json) => e.id === "seed").conversions[0].series as Json).original_issue_price = "0.3849300316";
    (l.events.at(-1) as Json).conversion_prices = { series_a: "1.824752", seed_safes: "0.384930" };
    expect(lastOf(l).lines.filter((x) => String(x).includes("conversion price"))).toEqual(["Series A Preferred's conversion price goes from $2.075472 to $1.824752."]);
  });
});
