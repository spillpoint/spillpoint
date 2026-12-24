// 11n2: fixes from a second test pass of spillpoint.io, recording Millrace's rounds from their papers, clicked through
// in a simulated browser. Item 3 is in setup-acceptance.test.tsx, beside 11k1c's; item 9's engine and reference tests
// are in packages/engine/test/ledger.test.ts and reference/tests/test_conversion_price_band.py.
//
// 1. A difference within the rounding of a stated price: in a list of its own in "Worth checking", closed since 12d4, in
//    no count of what's worth checking, and on its event's card in one of its own, after what the event did.
// 2. "From the term sheet, for the check" open by itself on a round recorded from its papers whose terms give a
//    pre-money or a pool target, and the implied pre-money saying it leaves out the pool's top-up while that's blank.
// 4. No lot spillpoint names, and no SAFE's or note's id, on a card; the engine's words naming one by id name it as the
//    page does.
// 5. "Other employees'", in the engine's words and the page's.
// 6. "Worth checking"'s links open the event's form, at the field the note is about.
// 7. Dates in the engine's words as the page writes them.
// 8. A cancellation's reason starting on "Not recorded".
// 9. Earlier series' conversion prices typed as their hints show: no warning.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import type { LedgerTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { possessive } from "../src/format.ts";
import { draftFromRounds, namingEvents } from "../src/roundsDraft.ts";
import { WorthChecking } from "../src/WorthChecking.tsx";
import { ledger, openTab } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const cases = resolve(import.meta.dirname, "../../../cases");
const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const hint = (field: Element) => document.getElementById(`${field.id}-hint`)?.textContent ?? "";
const worth = () => within(ledger()).getByRole("region", { name: "Worth checking" });

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());
const save = async (): Promise<Json> => {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  return JSON.parse(await downloads.at(-1)!.text()) as Json;
};

/**
 * A round recorded from its papers, each blank number typed as its hint shows it, as the test pass did: the price and
 * amounts as worked out from its terms, then each count as spillpoint works it out at that price. `skip` leaves fields
 * blank by their path's end, the term sheet's say.
 */
function typeFromHints(round: HTMLElement, skip: string[] = []) {
  for (let pass = 0; pass < 3; pass++) {
    for (const el of round.querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])")) {
      if (el.value || skip.some((s) => el.id.endsWith(s))) continue;
      const m = /Worked out from its terms: \$?(\d[\d,]*(?:\.\d+)?)/.exec(hint(el)) ?? /spillpoint works out \$?(\d[\d,]*(?:\.\d+)?)/.exec(hint(el));
      if (m) type(el, m[1]!);
    }
  }
}

/** Millrace's Seed, recorded from its papers at the prices its hints show and the counts spillpoint works out. */
function recordSeed(skip: string[] = []) {
  openTab("Ledger");
  fireEvent.click(within(card(/^6\. Seed Preferred, a priced round$/)).getByRole("button", { name: "Record Seed Preferred, a priced round from its papers" }));
  const seed = card(/^6\. Seed Preferred, recorded as issued$/);
  typeFromHints(seed, skip);
  return () => card(/^6\. Seed Preferred, recorded as issued$/);
}

const ROUNDING = [
  "Priya Shah's SAFE converts into Seed Preferred (from SAFEs), recorded at $0.384930 a share. At $0.463515 it converts at its cap price, $0.3849300316, the lower of its cap price and its discount price, within the rounding of $0.384930. If the papers state that price more exactly, record it.",
  "Marcus Lee's SAFE converts into Seed Preferred (from SAFEs), recorded at $0.384930 a share. At $0.463515 it converts at its cap price, $0.3849300316, the lower of its cap price and its discount price, within the rounding of $0.384930. If the papers state that price more exactly, record it.",
  "This round's price, $0.463515, implies a $7,500,002.24 pre-money valuation, against the term sheet's $7,500,000. The term sheet's pre-money works out to $0.4635148503 a share, within the rounding of $0.463515. If the purchase agreement states its price more exactly, record that.",
];

describe("item 1: a difference within the rounding of a stated price", () => {
  it("is in a list of its own in Worth checking, after the rest, closed, with its count, saying nothing needs doing; the rest as before", () => {
    render(<App />);
    recordSeed();
    const roundingNotes = worth().querySelector<HTMLDetailsElement>("details.worth-checking__rounding-notes")!;
    // 12d4: closed until opened, its count on the line that opens it.
    expect(roundingNotes.open).toBe(false);
    expect(roundingNotes.querySelector("summary")!.textContent).toBe("3 differences within the rounding of the papers' prices");
    expect(roundingNotes.querySelector(".field__hint")!.textContent).toBe(
      "The record matches its papers to the places they're written. Each of these differs from spillpoint's working only by the rounding of a price the papers state, so nothing needs doing.",
    );
    expect([...roundingNotes.querySelectorAll(".worth-checking__list > li > ul > li")].map((li) => li.textContent)).toEqual(ROUNDING);
    // After the rest: the last thing in the card.
    expect(worth().lastElementChild).toBe(roundingNotes);
    // The rest don't include them: the Seed's own there is its pool, which isn't rounding.
    const rest = worth().querySelector(":scope > .worth-checking__list")!;
    expect(rest.textContent).not.toContain("within the rounding of");
    expect(rest.textContent).toContain("The unissued pool after this round is recorded as 692,033 shares.");
  });

  it("is information on its event's card, not a problem: after what it did, closed, with its count (12d4)", () => {
    render(<App />);
    const seed = recordSeed();
    const info = seed().querySelector<HTMLDetailsElement>("details.worth-checking__rounding-notes")!;
    expect([info.open, info.querySelector("summary")!.textContent]).toEqual([false, "3 differences within the rounding of the papers' prices"]);
    expect([...info.querySelectorAll("li")].map((li) => li.textContent)).toEqual(ROUNDING);
    // The one that isn't rounding is still worth checking, in the open.
    expect([...seed().querySelectorAll(".rounds__warning")].map((p) => p.querySelector(".tag")!.textContent)).toEqual(["Worth checking"]);
  });

  it("is in no count of what's worth checking: with only those, there's nothing to check", () => {
    const table = { event: "seed", warnings: [{ code: "recorded_differs", event: "seed", subject: "pool", text: ROUNDING[2]!, withinRounding: true }] } as unknown as LedgerTable;
    render(<WorthChecking built={{ tables: [table], ledger: true, refusal: null }} events={[{ id: "seed", title: "Seed Preferred, recorded as issued" } as never]} onEvent={() => {}} />);
    expect(screen.getByText("Nothing to check.")).toBeTruthy();
    expect(screen.getByText("1 difference within the rounding of the papers' prices")).toBeTruthy();
  });
});

describe("item 2: the term sheet's fields, on a round recorded from its papers", () => {
  it("open by itself when its worked-out terms give a pre-money or a pool target, and say what the implied pre-money leaves out", () => {
    render(<App />);
    const seed = recordSeed(["pre_money", "pool_target_unissued_percent_post"]);
    expect(seed().querySelector("details")!.open).toBe(true);
    const preMoney = within(seed()).getByLabelText("Pre-money valuation ($)");
    expect(hint(preMoney)).toBe(
      "Its price implies $6,020,770, leaving out the pool's top-up while the option pool after the round is blank. Worked out from its terms: $7,500,000",
    );
    type(within(seed()).getByLabelText("Option pool after the round (% of the company)"), "18");
    expect(hint(within(seed()).getByLabelText("Pre-money valuation ($)"))).toBe("Its price implies $7,500,002. Worked out from its terms: $7,500,000");
  });

  it("stay closed on a round recorded as issued from the start, as Quillfern's are", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), {
      target: { files: [new File([JSON.stringify({ format: "spillpoint", version: 8, name: "Quillfern", ...l, modeling: { from: { after_event: "transfer_t_u" }, holders: [], rounds: [], range: ["0", "100000000"] } })], "q.json")] },
    });
    await screen.findByText("Opened q.json.");
    openTab("Ledger");
    fireEvent.click(within(ledger()).getByRole("button", { name: "Edit Series A Preferred, recorded as issued" }));
    expect(card(/^15\. Series A Preferred, recorded as issued$/).querySelector("details")!.open).toBe(false);
  });
});

describe("item 4: ids on the cards", () => {
  it("names no lot on a round as recorded, where one investor buys once, and a SAFE by its holder", () => {
    render(<App />);
    const seed = recordSeed();
    const lines = () => [...seed().querySelectorAll(".rounds__lines li")].map((li) => li.textContent);
    expect(lines()).toEqual([
      "$2,500,000 raised at $0.463515 a share.",
      "Harbor Lane Ventures Fund I invests $2,500,000 for 5,393,568 shares of Seed Preferred.",
      "Priya Shah's SAFE converts into 779,362 shares of Seed Preferred (from SAFEs).",
      "Marcus Lee's SAFE converts into 389,681 shares of Seed Preferred (from SAFEs).",
    ]);
    // A certificate number the papers give isn't shown either: there's no second purchase of theirs to tell it from (12d4).
    type(within(seed()).getAllByLabelText("Lot (certificate number)")[0]!, "PS-1");
    expect(lines()[1]).toBe("Harbor Lane Ventures Fund I invests $2,500,000 for 5,393,568 shares of Seed Preferred.");
  });

  it("names a SAFE or note the engine's words name by its id as the page does", () => {
    const d = draftFromRounds({
      holders: [{ id: "f", name: "Founder F" }, { id: "n", name: "Noteholder N" }, { id: "s", name: "Angel S" }] as never,
      events: [
        { id: "founding", date: "2020-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "f", shares: "1000000" }] },
        { id: "note", date: "2021-01-01", type: "notes", notes: [{ id: "n1", holder: "n", principal: "250000", interest_rate: "0.05", interest_method: "simple", issue_date: "2021-01-01", conversion_base: "without_pool", discount: "0", repayment_multiple: "1" }] },
        { id: "safe", date: "2021-02-01", type: "safes", safes: [{ id: "safe-1", holder: "s", purchase_amount: "100000", post_money_cap: "5000000", discount: "0" }] },
      ] as never,
      after: "safe",
    });
    expect(namingEvents(d, "Noteholder N's note n1 is still outstanding after this round. A priced round usually converts convertible notes.")).toBe(
      "Noteholder N's note, $250,000, is still outstanding after this round. A priced round usually converts convertible notes.",
    );
    expect(namingEvents(d, "the amendment gives safe-1 a post-money cap and a pre-money cap, and a SAFE has one cap or the other (R24).")).toBe(
      "the amendment gives Angel S's SAFE, $100,000, a post-money cap and a pre-money cap, and a SAFE has one cap or the other (R24).",
    );
    expect(namingEvents(d, "safe-1 has a post-money cap of $5,000,000, and a SAFE has one cap or the other (R24).")).toBe(
      "Angel S's SAFE, $100,000, has a post-money cap of $5,000,000, and a SAFE has one cap or the other (R24).",
    );
    // One that isn't the record's is left as it is.
    expect(namingEvents(d, "safe-9 isn't a SAFE in this ledger (L1)")).toBe("safe-9 isn't a SAFE in this ledger (L1)");
  });
});

describe("item 5: a name ending in s", () => {
  it("takes the apostrophe alone, in the engine's words on the page and the page's own", () => {
    render(<App />);
    recordSeed();
    expect(worth().textContent).toContain("Other employees' grant of 1,100,000 options is 407,967 more than the pool had left, 692,033.");
    expect(worth().textContent).not.toContain("employees's");
    expect([possessive("Other employees"), possessive("Angel S"), possessive("Harbor Lane Partners"), possessive("Fund III")]).toEqual([
      "Other employees'", "Angel S's", "Harbor Lane Partners'", "Fund III's",
    ]);
  });
});

describe("item 6: Worth checking's links", () => {
  it("open the event's form, focused on the field the first of its notes that names one is about: a SAFE's conversion, its shares", async () => {
    render(<App />);
    const seed = recordSeed();
    // Done with the Seed's form: closed, so the link has something to open.
    fireEvent.click(within(seed()).getByRole("button", { name: "Done Seed Preferred, recorded as issued" }));
    expect(within(seed()).queryByLabelText("Price per share ($)")).toBeNull();
    const rounding = worth().querySelector(".worth-checking__rounding-notes")!;
    fireEvent.click(within(rounding as HTMLElement).getByRole("button", { name: "Event 6, Seed Preferred, recorded as issued" }));
    await new Promise((r) => setTimeout(r, 0));
    const priya = within(seed()).getAllByLabelText("Shares issued")[1]!;
    expect(document.activeElement).toBe(priya);
    expect(hint(priya)).toContain("spillpoint works out 779,362");
  });

  it("open the event's form where the note names no field, focused on its card", async () => {
    render(<App />);
    openTab("Ledger");
    const notes = worth().querySelector(":scope > .worth-checking__list") as HTMLElement;
    fireEvent.click(within(notes).getByRole("button", { name: "Event 8, Series A Preferred, a priced round" }));
    await new Promise((r) => setTimeout(r, 0));
    expect(within(card(/^8\. Series A Preferred, a priced round$/)).getByRole("button", { name: "Done Series A Preferred, a priced round" }).getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(within(ledger()).getByRole("heading", { level: 3, name: /^8\. Series A Preferred/ }));
  });
});

describe("item 7: dates in the engine's words", () => {
  it("are written as the page writes them, as it names events for their ids", () => {
    const { holders, events } = JSON.parse(readFileSync(resolve(cases, "millrace/inputs.json"), "utf8")) as { holders: never; events: Json[] };
    const d = draftFromRounds({ holders, events: events as never, after: String(events.at(-1)!.id) });
    const seventh = String(events[6]!.id);
    expect(namingEvents(d, `2023-09-30 is before 2024-01-01, the date of ${seventh} above it: a ledger's events are in date order`)).toBe(
      "Sep 30, 2023 is before Jan 1, 2024, the date of event 7, Options granted, above it: a ledger's events are in date order",
    );
  });
});

describe("item 8: a cancellation's reason", () => {
  it("starts on \"Not recorded\" when the record has none, no error, and is written only when chosen", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), {
      target: { files: [new File([JSON.stringify({ format: "spillpoint", version: 8, name: "Quillfern", ...l, modeling: { from: { after_event: "transfer_t_u" }, holders: [], rounds: [], range: ["0", "100000000"] } })], "q.json")] },
    });
    await screen.findByText("Opened q.json.");
    openTab("Ledger");
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Cancelled" })[0]!);
    const cancelled = card(/^9\. Cancelled$/);
    const why = within(cancelled).getByLabelText("Why") as HTMLSelectElement;
    expect(why.value).toBe("");
    expect(why.selectedOptions[0]!.textContent).toBe("Not recorded");
    fireEvent.blur(why);
    expect(document.getElementById(`${why.id}-error`)).toBeNull();
    type(why, "expired");
    expect(((await save()).events as Json[]).find((e) => e.id === "cancel_e1")!.reason).toBe("expired");
    type(within(card(/^9\. Cancelled$/)).getByLabelText("Why"), "");
    expect(((await save()).events as Json[]).find((e) => e.id === "cancel_e1")).not.toHaveProperty("reason");
  });
});

describe("item 9: earlier series' conversion prices typed as their hints show", () => {
  it("are no change, so Series B recorded from its papers has no conversion price warning", () => {
    render(<App />);
    openTab("Ledger");
    fireEvent.click(within(card(/^10\. Series B Preferred, a priced round$/)).getByRole("button", { name: "Record Series B Preferred, a priced round from its papers" }));
    const seriesB = card(/^10\. Series B Preferred, recorded as issued$/);
    // Every number as its hint shows it, each earlier series' conversion price among them, once the round's price is
    // typed: "spillpoint works out $0.384930, as before: it has no anti-dilution".
    typeFromHints(seriesB);
    const prices = within(card(/^10\. Series B Preferred, recorded as issued$/)).getAllByLabelText(/conversion price \(\$\)$/) as HTMLInputElement[];
    expect(prices.map((f) => [f.value, hint(f).replace(/^spillpoint works out \$[\d.]+/, "")])).toEqual([
      ["0.384930", ", as before: it has no anti-dilution"],
      ["0.463515", ", as before: it has no anti-dilution"],
      [expect.stringMatching(/^\d\.\d{6}$/), ", under its broad-based weighted average anti-dilution"],
    ]);
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(worth().textContent).not.toContain("is recorded as falling from");
    expect(worth().textContent).not.toContain("is recorded as rising from");
  });
});
