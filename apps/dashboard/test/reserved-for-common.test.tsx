// What's reserved for common, by what could become it (12f; ASSUMPTIONS P15), on the Table's "By class", clicked through
// in a simulated browser:
//
// - **On Millrace as the page opens, and on Quillfern opened with its history:** closed to start, on a line of its own
//   under the table, its total the table's own Reserved. Each count by hand from the cases' share counts and prices.
// - **A series' rate** shows only where it doesn't convert one for one, and says its price fell only where rounds in the
//   record lowered it. On a company whose stock was split after its Seed, on an imported cap table, and on a series that
//   already had another price before a round lowered it, it gives the two prices and no reason.
// - **Warrants,** for common and for a series, each on a line of its own.
// - **Fractions:** each part is rounded up, and the total once; where they don't add up, a line says so.
// - The guided setup's step 8 shows the same list. The CSV has none of it.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { ledgerAsOf } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { packageFiles } from "../../../packages/engine/test/support/ocf.ts";
import { App } from "../src/App.tsx";
import { asOfView } from "../src/asOfTable.ts";
import { asCapTable, ledger, openTab, table } from "./parts.ts";

type Json = Record<string, any>;
const caseLedger = (name: string): Json => {
  const { company, holders, plan, events } = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../cases", name, "inputs.json"), "utf8")) as Json;
  return { company, holders, plan, events };
};
const quillfern = () => caseLedger("ledger-01-quillfern");
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const asOf = (date: string) => {
  openTab("Table");
  fireEvent.change(document.getElementById("table-as-of")!, { target: { value: date } });
};
const byClass = (within_: HTMLElement = table()) => within(within_).getByRole("region", { name: "By class" });
/** Common's Reserved, from the table itself. */
const tableReserved = () => [...byClass().querySelectorAll("tbody tr")].find((r) => r.querySelector("th")!.textContent === "Common Stock")!.children[3]!.textContent;
const list = (within_?: HTMLElement) => byClass(within_).querySelector<HTMLDetailsElement>("details.as-of__reserved");
const lineOf = (d: Element) => d.querySelector("summary")!.textContent;
const parts = (d: Element) => [...d.querySelectorAll("li")].map((li) => li.textContent);
const note = (d: Element) => d.querySelector(".field__hint")?.textContent ?? null;

const file = (l: Json, name = "Quillfern Labs, Inc."): string =>
  JSON.stringify({
    format: "spillpoint", version: 8, name, ...l,
    modeling: { from: { after_event: l.events.at(-1).id }, holders: [], rounds: [], range: ["0", "100000000"] },
  });
const openFile = async (text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], "file.json", { type: "application/json" })] } });
  await screen.findByText("Opened file.json.");
  expect(screen.queryAllByRole("alert").map((a) => a.textContent)).toEqual([]);
};
const review = async () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText(/Open a cap table export/), {
    target: { files: packageFiles("ocf-12-ledger").map((f) => new File([JSON.stringify(f.content)], f.name, { type: "application/json" })) },
  });
  await screen.findByRole("region", { name: "Importing Quillfern Labs, Inc." });
};

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("Millrace, as the page opens", () => {
  it("lists what its 31,871,174 is, closed until opened, under the table and above the footnote", () => {
    render(<App />);
    asOf("2025-12-31");
    const d = list()!;
    expect(d.open).toBe(false);
    expect(lineOf(d)).toBe("What's reserved for common: 31,871,174 shares");
    expect(tableReserved()).toBe("31,871,174");
    expect([d.previousElementSibling!.className, d.nextElementSibling!.className]).toEqual(["table-scroll", "footnote"]);
    // The line is the fold's own `summary`, which a browser puts in the tab order and opens on Enter and Space.
    const line = d.firstElementChild as HTMLElement;
    expect([line.tagName, line.hasAttribute("tabindex")]).toEqual(["SUMMARY", false]);
    fireEvent.click(line);
    expect(d.open).toBe(true);
    expect(parts(d)).toEqual([
      "Seed Preferred, if it converts: 5,393,570",
      // 779,362 and 389,681, from the two SAFEs.
      "Seed Preferred (from SAFEs), if it converts: 1,169,043",
      // 5,781,817 × 2.075472 ÷ 1.824752 = 6,576,235.7.
      "Series A Preferred, if it converts: 6,576,236. Its 5,781,817 shares convert at 1.1374 common each, since its conversion price fell from $2.075472 to $1.824752.",
      "Series B Preferred, if it converts: 9,241,189",
      "Options granted: 4,390,000",
      "The unissued option pool: 5,101,136",
    ]);
    // They add up to it: 5,393,570 + 1,169,043 + 6,576,236 + 9,241,189 + 4,390,000 + 5,101,136.
    expect(note(d)).toBeNull();
  });

  it("before the Series B, Series A converts one for one and says nothing of a rate; before the pool, nothing is reserved and there's no list", () => {
    render(<App />);
    const events = caseLedger("ledger-04-millrace-recorded").events as Json[];
    asOf(events.find((e) => e.id === "series_a")!.date);
    expect(parts(list()!)).toContain("Series A Preferred, if it converts: 5,781,817");
    expect(parts(list()!).some((t) => t!.includes("common each"))).toBe(false);
    asOf(events[0]!.date);
    expect(tableReserved()).toBe("0");
    expect(list()).toBeNull();
  });

  it("has a shorter footnote, the same CSV with none of the list in it", async () => {
    render(<App />);
    asOf("2025-12-31");
    expect(byClass().querySelector(".footnote")!.textContent).toBe(
      "Authorized: what the certificate of incorporation authorizes, as recorded. Reserved, for common: what could become common, rounded up to a whole share. " +
        "For a series: the warrants for it. Available: what's left.",
    );
    click("Download as CSV");
    const csv = await downloads.at(-1)!.text();
    expect(csv.slice(csv.indexOf("Class,"))).toBe(
      [
        "Class,Authorized,Outstanding,Reserved,Available",
        ...[...byClass().querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent!.replace(/,/g, "")).join(",")),
        "",
      ].join("\n"),
    );
  });
});

describe("Quillfern, opened with its history", () => {
  const QUILLFERN = [
    // 2,760,416 × 1.20 ÷ 1.00 = 3,312,499.2.
    "Seed Preferred, if it converts: 3,312,500. Its 2,760,416 shares convert at 1.2 common each, since its conversion price fell from $1.20 to $1.00.",
    "Series A Preferred, if it converts: 3,500,000",
    "Options granted: 900,000",
    "The unissued option pool: 1,950,000",
  ];

  it("lists what its 9,662,500 is, on the Table and in the guided setup's step 8", async () => {
    await review();
    click("Use this cap table");
    await screen.findByText(/^Imported .* with its history\./);
    asOf("2025-12-31");
    expect([lineOf(list()!), tableReserved()]).toEqual(["What's reserved for common: 9,662,500 shares", "9,662,500"]);
    expect(list()!.open).toBe(false);
    expect(parts(list()!)).toEqual(QUILLFERN);
    expect(note(list()!)).toBeNull();
    openTab("Ledger");
    click("Go through them with the guided setup");
    click("8. Review");
    fireEvent.change(document.getElementById("setup-as-of")!, { target: { value: "2025-12-31" } });
    expect(list(ledger())!.open).toBe(false);
    expect(parts(list(ledger())!)).toEqual(QUILLFERN);
  });

  it("opened as a cap table instead, gives the two prices and not why they differ: it holds no rounds", async () => {
    await review();
    asCapTable();
    click("Use this cap table");
    await screen.findByText(/^Imported /);
    asOf("2025-12-31");
    expect(parts(list()!)).toEqual([
      "Seed Preferred, if it converts: 3,312,500. Its 2,760,416 shares convert at 1.2 common each: its issue price is $1.20 and its conversion price $1.00.",
      ...QUILLFERN.slice(1),
    ]);
  });
});

describe("warrants", () => {
  it("for common get a line, and so do a series', as the common they'd become; the parts, each rounded up, come to a share more, said in a line", async () => {
    render(<App />);
    const l = quillfern();
    l.events.push({
      id: "warrants", date: "2025-06-01", type: "issue_warrants",
      warrants: [
        { holder: "fund_u", shares: "50000", strike: "1", underlying: "common" },
        { holder: "fund_u", shares: "10001", strike: "1.2", underlying: "seed" },
      ],
    });
    await openFile(file(l));
    asOf("2025-12-31");
    // 9,662,499.2 + 50,000 + 10,001 × 1.2 = 9,724,500.4, up to 9,724,501. The parts: 3,312,500 + 3,500,000 + 900,000 +
    // 50,000 + 12,002 + 1,950,000 = 9,724,502.
    expect([lineOf(list()!), tableReserved()]).toEqual(["What's reserved for common: 9,724,501 shares", "9,724,501"]);
    expect(parts(list()!)).toEqual([
      "Seed Preferred, if it converts: 3,312,500. Its 2,760,416 shares convert at 1.2 common each, since its conversion price fell from $1.20 to $1.00.",
      "Series A Preferred, if it converts: 3,500,000",
      "Options granted: 900,000",
      "Warrants for common: 50,000",
      "Warrants for Seed Preferred, if exercised and converted: 12,002. They're for 10,001 shares, which convert at 1.2 common each, since Seed Preferred's conversion price fell from $1.20 to $1.00.",
      "The unissued option pool: 1,950,000",
    ]);
    expect(note(list()!)).toBe("Each line is rounded up to a whole share, so together they come to 9,724,502. The total is rounded up once, so it's 9,724,501.");
  });
});

describe("after a split", () => {
  /** A company imported or entered as it stood after a 2-for-1 split of common: its Seed, sold at $1.00, converts at $0.50. */
  const splitSince = (events: Json[] = []): Json => ({
    holders: [{ id: "ana", name: "Ana" }, { id: "fund", name: "Fund" }],
    events: [
      {
        id: "start", date: "2024-01-01", type: "start",
        cap_table: {
          holders: [{ id: "ana", name: "Ana" }, { id: "fund", name: "Fund" }],
          securities: [
            { id: "common", name: "Common Stock", kind: "common" },
            {
              id: "seed", name: "Seed Preferred", kind: "preferred", original_issue_price: "1", conversion_price: "0.5", preference_multiple: "1", participation: "non_participating",
              cap_multiple: null, anti_dilution: "broad_based",
            },
          ],
          positions: [{ holder: "ana", security: "common", shares: "8000000" }, { holder: "fund", security: "seed", shares: "1000000" }],
          unissued_pool: "0",
          seniority: [["seed"]],
        },
      },
      ...events,
    ],
  });

  it("gives the rate and the two prices, and never says the price fell", async () => {
    render(<App />);
    await openFile(file(splitSince(), "Split Co"));
    asOf("2024-12-31");
    expect(lineOf(list()!)).toBe("What's reserved for common: 2,000,000 shares");
    expect(parts(list()!)).toEqual(["Seed Preferred, if it converts: 2,000,000. Its 1,000,000 shares convert at 2 common each: its issue price is $1.00 and its conversion price $0.50."]);
    expect(list()!.textContent).not.toContain("fell");
  });

  it("nor when a round has lowered it since: the rate is the split's and the round's together", () => {
    const l = splitSince([
      {
        id: "series_a", date: "2024-06-01", type: "recorded_round", price_per_share: "0.4",
        series: { id: "series_a", name: "Series A Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" },
        purchases: [{ holder: "fund", amount: "400000", shares: "1000000" }], conversions: [], seniority: [["series_a", "seed"]], conversion_prices: { seed: "0.48" },
      },
    ]);
    // 1,000,000 × 1.00 ÷ 0.48 = 2,083,333.3.
    expect(asOfView(ledgerAsOf(l, "2024-12-31"), l as never).reserved!.parts.map((p) => [p.label, p.shares.toFixed(), p.rate])).toEqual([
      ["Seed Preferred, if it converts", "2083334", "Its 1,000,000 shares convert at 2.0833 common each: its issue price is $1.00 and its conversion price $0.48."],
      ["Series A Preferred, if it converts", "1000000", null],
    ]);
  });

  it("recorded on the Ledger before any preferred is issued, changes no rate: Quillfern's own, in 2021, and its Seed one for one until Series A", async () => {
    render(<App />);
    await openFile(file(quillfern()));
    asOf(quillfern().events.find((e: Json) => e.id === "seed").date);
    expect(parts(list()!).filter((t) => t!.startsWith("Seed"))).toEqual(["Seed Preferred, if it converts: 2,760,416"]);
  });
});

describe("a conversion price recorded within the rounding of the issue price (L14)", () => {
  /** Quillfern with its Seed sold at $1.2000004, its conversion price after Series A as given. */
  const recorded = (price: string) => {
    const l = quillfern();
    l.events.find((e: Json) => e.id === "series_a").conversion_prices = { seed: price };
    l.events.find((e: Json) => e.id === "seed").price_per_share = "1.2000004";
    return asOfView(ledgerAsOf(l, "2025-12-31"), l as never).reserved!.parts.find((p) => p.label === "Seed Preferred, if it converts")!;
  };

  it("is no change where it reserves the same; where it reserves more, both prices are given in full", () => {
    // Both read $1.200000. 2,760,416 × 1.2000004 ÷ 1.20000041 is 2,760,415.98, up to its own 2,760,416.
    const same = recorded("1.20000041");
    expect([same.shares.toFixed(), same.rate]).toEqual(["2760416", null]);
    // 2,760,416 × 1.2000004 ÷ 1.2 is 2,760,416.92, a share more than are outstanding.
    const more = recorded("1.2");
    expect([more.shares.toFixed(), more.rate]).toEqual([
      "2760417", "Its 2,760,416 shares convert at 1.0000003 common each, since its conversion price fell from $1.2000004 to $1.20.",
    ]);
  });
});
