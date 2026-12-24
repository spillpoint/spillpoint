// Holders, each holder's history (11l2; notes/plan-2.0.md, "Each holder's history"; ASSUMPTIONS P16), clicked through
// in a simulated browser, on Quillfern's ledger, ledger-01, against its DERIVATION.md's tables, worked by hand:
//
// - **Founder A** through the split and the transfer to Trust V.
// - **Employee C** through the split, the repurchase, the exercise and the later grant, and their two grants.
// - **Angel S's SAFE** through its conversion into the Seed, its 20% discount setting the price, $0.96, with no cap.
// - **Employee F's grant** through its cancellation, though F holds nothing after it.
// - **The payout on Holders** is Modeling's, saying so, at Modeling's date, naming the trial round it counts, and the
//   same as Payouts gives.
// - **The CSV**, a local file, its text exactly.
// - **From the 11l2 review:** the series a SAFE converts into where its round gives the series itself (Priya Shah's on
//   ledger-04, Investor S's on ledger-05's safe-at-the-round-price); a capped SAFE or note with no discount converting
//   at the round's price, the round's price setting it; a grant past its expiry by today, expired (L18).
// - **From the 11l1 review:** item 3, reserved rounded up to a whole share; item 4, a refusal naming an event as the
//   Ledger does.
// - **Privacy:** Holders, a holder chosen and the CSV send nothing anywhere.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger, ledgerAsOf } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { asOfCsv, asOfView } from "../src/asOfTable.ts";
import { possessive, setBy } from "../src/holders.ts";
import { draftFromRounds, namingEvents } from "../src/roundsDraft.ts";
import { applyLedgerChange, readFixture } from "../../../packages/engine/test/support/ledger.ts";
import { ledger, openTab, rounds, table } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const cases = resolve(import.meta.dirname, "../../../cases");

/** A ledger case's inputs as the engine reads them, without the case's own fields. */
const ledgerCase = (name: string): Json => {
  const { case: _c, description: _d, locked_case: _l, price_places: _p, ...l } = JSON.parse(readFileSync(resolve(cases, name, "inputs.json"), "utf8")) as Json;
  return l;
};
const quillfern = () => ledgerCase("ledger-01-quillfern");
/** A ledger as a version 8 file, Modeling starting after its last event. */
const fileOf = (name: string, l: Json): Json => ({
  format: "spillpoint",
  version: 8,
  name,
  ...l,
  modeling: { from: { after_event: (l.events as Json[]).at(-1)!.id }, holders: [], rounds: [], range: ["0", "100000000"] },
});
/** Quillfern as a version 8 file, Modeling starting after its last event. */
const quillfernFile = (change: (l: Json) => Json = (l) => l): Json => fileOf("Quillfern Labs, Inc.", change(quillfern()));

let downloads: { blob: Blob; name: string }[];
let blobs: Blob[];
/** Today, fixed: a grant past its expiry by today has expired (L18), so no test here changes as the years pass. */
const setToday = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  vi.setSystemTime(new Date(y!, m! - 1, d!, 12));
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  setToday("2026-12-03");
  downloads = [];
  blobs = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (blobs.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ blob: blobs.at(-1)!, name: this.download });
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
const openQuillfern = async () => {
  render(<App />);
  await openFile("quillfern.json", JSON.stringify(quillfernFile()));
};

// ---------- Holders ----------

const panel = () => document.getElementById("panel-holders")!;
const show = (holder: string) => {
  openTab("Holders");
  choose(within(panel()).getByLabelText("Holder"), holder);
};
const rowsOf = (el: Element | null) => [...(el?.querySelectorAll("tbody tr") ?? [])].map((tr) => [...tr.children].map((c) => c.textContent));
/** The history's rows, each event's number and date on its first line only, as the table spans them. */
const history = () => rowsOf(panel().querySelector(".holders__events"));
const grants = () => rowsOf(within(panel()).getByRole("region", { name: /^Grants/ }).querySelector("table"));
const convertibles = () => [...within(panel()).getByRole("region", { name: "SAFEs and notes" }).querySelectorAll("li")].map((li) => li.textContent);

describe("each holder's history, on Quillfern's ledger", () => {
  it("is a tab of the Cap table part, listing every holder the record names, Angel S and Employee F among them", async () => {
    await openQuillfern();
    openTab("Holders");
    expect(within(panel()).getByRole("heading", { level: 2 }).textContent).toBe("Each holder's history");
    const options = [...(within(panel()).getByLabelText("Holder") as HTMLSelectElement).options].map((o) => o.textContent);
    expect(options).toEqual((quillfern().holders as Json[]).map((h) => h.name));
    expect(options).toHaveLength(10);
  });

  it("gives Founder A's history through the split and the transfer to Trust V", async () => {
    await openQuillfern();
    show("Founder A");
    // DERIVATION.md: 3,000,000 at event 1; doubled by the 2-for-1 split, event 3; 500,000 to Trust V, event 12.
    expect(history()).toEqual([
      ["1. Common Stock issued", "Jan 15, 2021", "Common Stock", "+3,000,000", "3,000,000"],
      ["3. Stock split", "Sep 1, 2021", "Common Stock", "+3,000,000", "6,000,000"],
      ["12. Transferred", "Sep 1, 2023", "Common Stock", "−500,000", "5,500,000"],
    ]);
    expect(within(panel()).queryByRole("region", { name: /^Grants/ })).toBeNull();
    expect(within(panel()).queryByRole("region", { name: "SAFEs and notes" })).toBeNull();
    // Trust V's side of the transfer.
    show("Trust V");
    expect(history()).toEqual([["12. Transferred", "Sep 1, 2023", "Common Stock", "+500,000", "500,000"]]);
  });

  it("gives Employee C's history through the split, the repurchase, the exercise and the later grant, with each grant", async () => {
    await openQuillfern();
    show("Employee C");
    // 400,000 at event 2, 800,000 after the split; 100,000 options at $0.10; 200,000 repurchased, event 13; the
    // options exercised, event 14, 100,000 common in their place; 400,000 options at $0.25, event 16.
    expect(history()).toEqual([
      ["2. Common Stock issued", "Mar 1, 2021", "Common Stock", "+400,000", "400,000"],
      ["3. Stock split", "Sep 1, 2021", "Common Stock", "+400,000", "800,000"],
      ["5. Options granted", "Oct 1, 2021", "Options ($0.10 strike)", "+100,000", "100,000"],
      ["13. Stock repurchased", "Dec 1, 2023", "Common Stock", "−200,000", "600,000"],
      ["14. Exercised", "Feb 1, 2024", "Options ($0.10 strike)", "−100,000", "0"],
      ["Common Stock", "+100,000", "700,000"],
      ["16. Options granted", "Aug 1, 2024", "Options ($0.25 strike)", "+400,000", "400,000"],
    ]);
    expect(grants()).toEqual([
      ["opt-c1", "Oct 1, 2021, event 5", "$0.10", "100,000", "100,000", "0", "0", "Oct 1, 2031"],
      ["opt-c3", "Aug 1, 2024, event 16", "$0.25", "400,000", "0", "0", "400,000", "Aug 1, 2034"],
    ]);
  });

  it("gives Angel S's SAFE through its conversion into the Seed, its discount setting the price", async () => {
    await openQuillfern();
    show("Angel S");
    expect(history()).toEqual([
      ["6. A SAFE", "Feb 1, 2022", "SAFE", "+$250,000", "$250,000"],
      ["7. Seed Preferred, recorded as issued", "Aug 1, 2022", "SAFE", "−$250,000", "$0"],
      ["Seed Preferred", "+260,416", "260,416"],
    ]);
    // No cap and a 20% discount: the Seed's $1.20 less 20%, $0.96; $250,000 ÷ $0.96 is 260,416⅔, rounded down.
    expect(convertibles()).toEqual([
      "SAFE, $250,000, issued Feb 1, 2022 in event 6, A SAFE. No cap, 20% discount. Converted Aug 1, 2022 in event 7, Seed Preferred, recorded as issued, into 260,416 shares of Seed Preferred at $0.96 a share, set by its discount, with no cap. The shares are as the round's papers record them; the price is spillpoint's working at the round's price.",
    ]);
  });

  it("gives Employee F's grant through its cancellation, though F holds nothing after it", async () => {
    await openQuillfern();
    show("Employee F");
    expect(history()).toEqual([
      ["16. Options granted", "Aug 1, 2024", "Options ($0.25 strike)", "+120,000", "120,000"],
      ["17. Cancelled", "Jan 31, 2025", "Options ($0.25 strike)", "−120,000", "0"],
    ]);
    expect(grants()).toEqual([["opt-f1", "Aug 1, 2024, event 16", "$0.25", "120,000", "0", "120,000", "0", "Aug 1, 2034"]]);
  });

  it("gives Employee D's repricing, and Employee E's grant partly cancelled and the rest exercised", async () => {
    await openQuillfern();
    show("Employee D");
    expect(grants()).toEqual([
      ["opt-d1", "Oct 1, 2021, event 5", "$0.10", "200,000", "0", "0", "200,000", "Oct 1, 2031"],
      ["opt-d2", "Nov 15, 2022, event 8", "$0.25Repriced from $0.40, Jun 1, 2023, event 11", "300,000", "0", "0", "300,000", "Nov 15, 2032"],
    ]);
    show("Employee E");
    expect(grants()).toEqual([["opt-e1", "Oct 1, 2021, event 5", "$0.10", "150,000", "50,000", "100,000", "0", "Oct 1, 2031"]]);
  });

  it("totals each class across every holder's last balance as the record's last table has it", async () => {
    await openQuillfern();
    const last = buildLedger(quillfern()).at(-1)!.capTable;
    for (const h of quillfern().holders as Json[]) {
      show(String(h.name));
      // The last balance in each class, from the history, against the last table's positions.
      const balances = new Map<string, string>();
      let klass = "";
      for (const row of history()) {
        const cells = row.length === 5 ? row.slice(2) : row;
        klass = cells[0]!;
        balances.set(klass, cells[2]!);
      }
      for (const s of last.securities) {
        const held = last.positions.filter((p) => p.holder === h.id && p.security === s.id).reduce((a, p) => a + p.shares.toNumber(), 0);
        if (held > 0) expect(balances.get(s.name), `${String(h.name)} ${s.name}`).toBe(held.toLocaleString("en-US"));
      }
    }
  });
});

describe("each holder's history on Millrace, a company built from its rounds", () => {
  it("gives a SAFE converted in a round worked out from its terms, its cap setting the price, and grants with no number", () => {
    render(<App />);
    show("Priya Shah");
    expect(history()).toEqual([
      ["3. SAFEs", "Sep 15, 2021", "SAFE", "+$300,000", "$300,000"],
      ["6. Seed Preferred, a priced round", "Jun 30, 2022", "SAFE", "−$300,000", "$0"],
      ["Seed Preferred (from SAFEs)", "+779,362", "779,362"],
    ]);
    // The Seed's own working (R4): its $5,000,000 post-money cap, and no discount. The shares are the round's own.
    expect(convertibles()).toEqual([
      "SAFE, $300,000, issued Sep 15, 2021 in event 3, SAFEs. Post-money cap $5,000,000, no discount. Converted Jun 30, 2022 in event 6, Seed Preferred, a priced round, into 779,362 shares of Seed Preferred (from SAFEs) at $0.384930 a share, set by its cap, with no discount.",
    ]);
    // Millrace's grants give no grant numbers: each is the ledger's lot, by its event and holder (L3).
    show("Dev Patel");
    expect(grants()).toEqual([["No number given", "No date, event 9", "$0.42", "250,000", "0", "0", "250,000", ""]]);
  });

  it("words which set a conversion's price by what the SAFE or note has", () => {
    expect(setBy({ method: "cap", capped: true, discounted: true })).toBe("Its cap, the lower of its cap and discount prices");
    expect(setBy({ method: "discount", capped: true, discounted: true })).toBe("Its discount, the lower of its cap and discount prices");
    expect(setBy({ method: "cap", capped: true, discounted: false })).toBe("Its cap, with no discount");
    expect(setBy({ method: "discount", capped: false, discounted: true })).toBe("Its discount, with no cap");
    expect(setBy({ method: "discount", capped: false, discounted: false })).toBe("The round's price, with no cap or discount");
    // A cap and no discount, the cap price higher: the discount price is the round's own, which set it (11l2 review).
    expect(setBy({ method: "discount", capped: true, discounted: false })).toBe("The round's price, its cap price being higher");
  });

  it("names a holder's history as their name reads: Other employees', Angel S's", () => {
    expect(["Other employees", "Angel S", "Founder A", "Priya Shah"].map(possessive)).toEqual(["Other employees'", "Angel S's", "Founder A's", "Priya Shah's"]);
    render(<App />);
    show("Other employees");
    expect(within(panel()).getByRole("button", { name: "Download Other employees' history as CSV" })).toBeTruthy();
  });
});

// ---------- the payout, Modeling's ----------

describe("a holder's payout on Holders (answer 7 to 11j0)", () => {
  /** Founder A's row on Payouts, to the cent. */
  const onPayouts = (holder: string) => {
    openTab("Payouts");
    const row = [...document.querySelectorAll("#panel-payouts table.payouts tbody tr")].find((tr) => tr.querySelector("th")!.textContent!.startsWith(holder))!;
    return row.querySelector("td.num")!.textContent;
  };
  const said = () => panel().querySelector(".holders__payout")!.textContent;

  it("says it's Modeling's, after Modeling's event, and is what Payouts pays", async () => {
    await openQuillfern();
    const paid = onPayouts("Founder A");
    show("Founder A");
    expect(said()).toBe(
      `Modeling's payout: at a $50M sale, on the record after event 18, Transferred, Founder A gets ${paid}. That's Modeling's, with the sale's terms on Payouts. The history below is the record's alone.`,
    );
  });

  it("names Modeling's date and the trial round it counts, and the history stays the record's", async () => {
    await openQuillfern();
    // Modeling as of Mar 1, 2024, from the Table: after event 14, the Seed the only series.
    openTab("Table");
    type(document.getElementById("table-as-of")!, "2024-03-01");
    click("Model from this date");
    const before = onPayouts("Founder A");
    // A trial Series A in Modeling: $5M at a $20M pre-money from Fund U.
    openTab("Rounds");
    click("Add a round");
    const round = within(rounds()).getByRole("heading", { level: 3, name: /Series A Preferred, a priced round/ }).closest("li")!;
    type(within(round).getByLabelText("Pre-money valuation ($)"), "20M");
    const investor = within(round).getAllByRole("group").find((g) => /Investor 1/.test(g.querySelector("legend")?.textContent ?? ""))!;
    choose(within(investor).getByLabelText("Investor"), "Fund U");
    type(within(investor).getByLabelText("Amount ($)"), "5M");
    const after = onPayouts("Founder A");
    expect(after).not.toBe(before);
    show("Founder A");
    expect(said()).toBe(
      `Modeling's payout: at a $50M sale, on the record as of Mar 1, 2024, after event 14, Exercised, and counting its trial event, Series A Preferred, Founder A gets ${after}. That's Modeling's, with the sale's terms on Payouts and its trial rounds on Rounds. The history below is the record's alone.`,
    );
    // The history is the record's: the transfer, after Modeling's date, is in it; the trial round isn't.
    expect(history().map((r) => r[0])).toEqual(["1. Common Stock issued", "3. Stock split", "12. Transferred"]);
    show("Fund U");
    expect(history().map((r) => r[0])).toEqual(["15. Series A Preferred, recorded as issued", "18. Transferred"]);
  });
});

// ---------- the CSV ----------

describe("a holder's history as a CSV, a local file", () => {
  it("is Angel S's history exactly: the events, the SAFE and what became of it", async () => {
    await openQuillfern();
    show("Angel S");
    click("Download Angel S's history as CSV");
    const { blob, name } = downloads.at(-1)!;
    expect(name).toBe("quillfern-labs-inc-angel-s-history.csv");
    expect(blob.type).toBe("text/csv");
    expect(await blob.text()).toBe(
      [
        "\"Quillfern Labs, Inc.: Angel S's history, from the record, through event 18, Transferred\"",
        "",
        "Event,Date,What happened,Class,Unit,Change,After",
        "6,2022-02-01,A SAFE,SAFE,$,250000,250000",
        '7,2022-08-01,"Seed Preferred, recorded as issued",SAFE,$,-250000,0',
        '7,2022-08-01,"Seed Preferred, recorded as issued",Seed Preferred,shares,260416,260416',
        "",
        "SAFE or note,Id,Amount ($),Issued on,Event,Terms,Amended,What became of it,On,Event,Shares,Into,Price ($),Price set by",
        'SAFE,safe-s1,250000,2022-02-01,6,"No cap, 20% discount",,Converted,2022-08-01,7,260416,Seed Preferred,0.96,"Its discount, with no cap"',
        "",
      ].join("\n"),
    );
  });

  it("is Employee D's history exactly, with the grants and the repricing, and no payout, which is Modeling's", async () => {
    await openQuillfern();
    show("Employee D");
    click("Download Employee D's history as CSV");
    const text = await downloads.at(-1)!.blob.text();
    expect(text).toBe(
      [
        "\"Quillfern Labs, Inc.: Employee D's history, from the record, through event 18, Transferred\"",
        "",
        "Event,Date,What happened,Class,Unit,Change,After",
        "5,2021-10-01,Options granted,Options ($0.10 strike),shares,200000,200000",
        "8,2022-11-15,Options granted,Options ($0.40 strike),shares,300000,300000",
        "11,2023-06-01,Options repriced,Options ($0.40 strike),shares,-300000,0",
        "11,2023-06-01,Options repriced,Options ($0.25 strike),shares,300000,300000",
        "",
        "Grant or warrant,Of,Granted on,Event,Strike ($),Granted,Exercised,Cancelled,Expired,Outstanding,Expires,Repriced",
        "opt-d1,Options,2021-10-01,5,0.1,200000,0,0,0,200000,2031-10-01,",
        "opt-d2,Options,2022-11-15,8,0.25,300000,0,0,0,300000,2032-11-15,From 0.4 to 0.25 on 2023-06-01 (event 11)",
        "",
      ].join("\n"),
    );
    expect(text).not.toMatch(/payout|Modeling/i);
  });
});

// ---------- from the 11l1 review ----------

describe("reserved, rounded up to a whole share (11l1 review, item 3)", () => {
  const common = (l: Json, asOf: string) => asOfView(ledgerAsOf(l, asOf)).classes.find((c) => c.id === "common")!;

  it("gives Quillfern's common 9,662,500 reserved and 9,587,500 available, on the Table and in its CSV", async () => {
    // 900,000 options, the 1,950,000 pool, the Seed's 2,760,416 at 1.2, 3,312,499.2, and Series A's 3,500,000:
    // 9,662,499.2, rounded up.
    const c = common(quillfern(), "2025-12-31");
    expect([c.reserved.toFixed(), c.available!.toFixed()]).toEqual(["9662500", "9587500"]);
    await openQuillfern();
    openTab("Table");
    type(document.getElementById("table-as-of")!, "2025-12-31");
    const byClass = within(table()).getByRole("region", { name: "By class" });
    expect(rowsOf(byClass)[0]).toEqual(["Common Stock", "30,000,000", "10,750,000", "9,662,500", "9,587,500"]);
    click("Download as CSV");
    expect(await downloads.at(-1)!.blob.text()).toContain("\nCommon Stock,30000000,10750000,9662500,9587500\n");
  });

  it("gives ledger-04's common 31,871,174 reserved, from 31,871,173.73", () => {
    const l = ledgerCase("ledger-04-millrace-recorded");
    const last = String((l.events as Json[]).filter((e) => typeof e.date === "string").at(-1)!.date);
    expect(common(l, last).reserved.toFixed()).toBe("31871174");
    expect(asOfCsv(asOfView(ledgerAsOf(l, last)), "")).toContain(",31871174,");
  });

  it("is below zero exactly when over_authorized is given: authorized one share short of 20,412,499.2, and enough", () => {
    const authorizing = (shares: number) => {
      const l = quillfern();
      return { ...l, company: { ...(l.company as Json), authorized: [{ class: "common", shares }] } };
    };
    const over = (l: Json) => buildLedger(l).some((t) => t.warnings.some((w) => w.code === "over_authorized" && w.subject === "common"));
    // 10,750,000 outstanding and 9,662,499.2 reserved: 20,412,499.2 counted against common.
    for (const [shares, available, given] of [
      [20412499, "-1", true],
      [20412500, "0", false],
      [20000000, "-412500", true],
    ] as const) {
      const l = authorizing(shares);
      expect([common(l, "2025-12-31").available!.toFixed(), over(l)], String(shares)).toEqual([available, given]);
    }
  });
});

describe("a refusal naming an event as the Ledger does (11l1 review, item 4)", () => {
  it("names the event above a grant dated before it as 'event 18, Transferred', on its card, the Table and step 8", async () => {
    await openQuillfern();
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), "Options granted");
    click("Add it at the end");
    const added = within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
    type(within(added).getByLabelText("Date"), "2025-01-01");
    // 11n2, item 7: its dates as the page writes them.
    const words = "Jan 1, 2025 is before Mar 1, 2025, the date of event 18, Transferred, above it: a ledger's events are in date order";
    expect(added.querySelector(".rounds__problem")!.textContent).toBe(`This event has a problem, so the payouts can't update: ${words}`);
    expect(added.textContent).not.toContain("transfer_t_u");
    openTab("Table");
    expect(table().querySelector(".as-of__problem")!.textContent).toBe(
      `The record has a problem to fix first, on event 19, Options granted: ${words}. This table is the record's from before your last change.`,
    );
    openTab("Holders");
    expect(panel().querySelector(".as-of__problem")!.textContent).toContain(`on event 19, Options granted: ${words}.`);
    openTab("Ledger");
    fireEvent.click(within(ledger()).getByRole("button", { name: "Go through them with the guided setup" }));
    fireEvent.click(within(ledger()).getByRole("button", { name: "8. Review" }));
    expect(ledger().querySelector(".setup .as-of__problem")!.textContent).toBe(`The record has a problem to fix first, on event 19, Options granted: ${words}.`);
  });

  it("names an event wherever the engine's words name one by its id, and leaves a class's id alone", () => {
    const d = draftFromRounds({ holders: quillfern().holders as never, events: quillfern().events as never, after: "transfer_t_u" });
    expect(namingEvents(d, "the plan's shares are reserved by plan_adopted: with create_pool as well, which sets the pool would be a guess (L4)")).toBe(
      "the plan's shares are reserved by event 4, Plan adopted: with create_pool as well, which sets the pool would be a guess (L4)",
    );
    expect(namingEvents(d, "opt-c1 is already a lot in this ledger, from first_grants: lot ids are unique (L3)")).toBe(
      "opt-c1 is already a lot in this ledger, from event 5, Options granted: lot ids are unique (L3)",
    );
    // 11n2, item 4: the SAFE named as the page names one.
    expect(namingEvents(d, "safe-s1 is no longer outstanding: it converted in seed (L1)")).toBe(
      "Angel S's SAFE, $250,000, is no longer outstanding: it converted in event 7, Seed Preferred, recorded as issued (L1)",
    );
    // "seed" is the Seed's event and its series: the series is left as it is.
    expect(namingEvents(d, "seed isn't a class in this ledger")).toBe("seed isn't a class in this ledger");
    expect(namingEvents(d, "seed_2 is the date of seed_2 above it")).toBe("seed_2 is the date of seed_2 above it");
  });
});

// ---------- from the 11l2 review ----------

/** The CSV of the holder shown, as its lines. */
const csvOf = async (name: string) => {
  click(`Download ${possessive(name)} history as CSV`);
  return (await downloads.at(-1)!.blob.text()).split("\n");
};

describe("the series a SAFE converts into, where its round gives the series itself (11l2 review, item 1)", () => {
  it("names Priya Shah's on ledger-04, Seed Preferred (from SAFEs), as it does Marcus Lee's, which names it by its id", async () => {
    render(<App />);
    await openFile("millrace-recorded.json", JSON.stringify(fileOf("Millrace", ledgerCase("ledger-04-millrace-recorded"))));
    show("Priya Shah");
    expect(history().at(-1)).toEqual(["Seed Preferred (from SAFEs)", "+779,362", "779,362"]);
    expect(convertibles()).toEqual([
      "SAFE, $300,000, issued Sep 15, 2021 in event 3, SAFEs. Post-money cap $5,000,000, no discount. Converted Jun 30, 2022 in event 6, Seed Preferred, recorded as issued, into 779,362 shares of Seed Preferred (from SAFEs) at $0.384930 a share, set by its cap, with no discount. The shares are as the round's papers record them; the price is spillpoint's working at the round's price.",
    ]);
    expect((await csvOf("Priya Shah")).filter((l) => /^(SAFE|Note),/.test(l))).toEqual([
      "SAFE,safe_priya,300000,2021-09-15,3,\"Post-money cap $5,000,000, no discount\",,Converted,2022-06-30,6,779362,Seed Preferred (from SAFEs),0.3849300315642625882695322381016435243347,\"Its cap, with no discount\"",
    ]);
    show("Marcus Lee");
    expect(convertibles()).toEqual([
      "SAFE, $150,000, issued Sep 15, 2021 in event 3, SAFEs. Post-money cap $5,000,000, no discount. Converted Jun 30, 2022 in event 6, Seed Preferred, recorded as issued, into 389,681 shares of Seed Preferred (from SAFEs) at $0.384930 a share, set by its cap, with no discount. The shares are as the round's papers record them; the price is spillpoint's working at the round's price.",
    ]);
    expect((await csvOf("Marcus Lee")).filter((l) => /^(SAFE|Note),/.test(l))).toEqual([
      "SAFE,safe_marcus,150000,2021-09-15,3,\"Post-money cap $5,000,000, no discount\",,Converted,2022-06-30,6,389681,Seed Preferred (from SAFEs),0.3849300315642625882695322381016435243347,\"Its cap, with no discount\"",
    ]);
  });

  it("names Investor S's on ledger-05's safe-at-the-round-price, Series A Preferred (from SAFEs)", async () => {
    const fixture = readFixture("ledger-05-checks", "safe-at-the-round-price.json");
    const { case: _c, description: _d, locked_case: _l, ...base } = JSON.parse(readFileSync(resolve(cases, "ledger-05-checks", fixture.base), "utf8")) as Json;
    render(<App />);
    await openFile("safe-at-the-round-price.json", JSON.stringify(fileOf("Edge 14a, Inc.", applyLedgerChange(base, fixture.change))));
    show("Investor S");
    expect(convertibles()).toEqual([
      "SAFE, $600,000, issued Sep 1, 2022 in event 4, A SAFE. Post-money cap $18,000,000, 20% discount. Converted Jun 30, 2023 in event 5, Series A Preferred, recorded as issued, into 240,000 shares of Series A Preferred (from SAFEs) at $2.00 a share, set by its discount, the lower of its cap and discount prices. The shares are as the round's papers record them; the price is spillpoint's working at the round's price.",
    ]);
    expect((await csvOf("Investor S")).filter((l) => /^(SAFE|Note),/.test(l))).toEqual([
      "SAFE,safe_s,600000,2022-09-01,4,\"Post-money cap $18,000,000, 20% discount\",,Converted,2023-06-30,5,240000,Series A Preferred (from SAFEs),2,\"Its discount, the lower of its cap and discount prices\"",
    ]);
  });
});

describe("a capped SAFE or note with no discount converting at the round's price (11l2 review, item 2)", () => {
  /**
   * A $250,000 SAFE with an $8,000,000 post-money cap and no discount, Angel B's, on Founder A's 10,000,000 common:
   * its cap price is $8,000,000 over 10,322,580.6 shares, the SAFE owning 250/8,000 of them, about $0.775. A Seed at
   * $0.52 a share is below it, so it converts at the round's price: $250,000 ÷ $0.52 is 480,769.2, rounded down.
   */
  const company = (round: Json, more: Json[] = []): Json => ({
    company: { legal_name: "Tallow Works, Inc.", state: "Delaware", incorporated: "2022-01-10", par_value: "0.00001", authorized: [{ class: "common", shares: 20000000 }] },
    holders: [
      { id: "founder_a", name: "Founder A", kind: "person" },
      { id: "angel_b", name: "Angel B", kind: "person" },
      { id: "angel_d", name: "Angel D", kind: "person" },
      { id: "fund_c", name: "Fund C", kind: "organization" },
    ],
    events: [
      { id: "founding", date: "2022-01-10", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "cs-1", holder: "founder_a", shares: 10000000 }] },
      { id: "safe", date: "2022-06-01", type: "safes", safes: [{ id: "safe_b", holder: "angel_b", purchase_amount: "250000", post_money_cap: "8000000" }] },
      ...more,
      round,
    ],
  });
  const seed = { id: "seed", name: "Seed Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "none" };

  it("says the round's price set it, its cap price being higher, on a round worked out from its terms, for a note too", async () => {
    // Angel D's $100,000 note, no interest, an $8,000,000 pre-money cap on 10,000,000 shares, $0.80, and no discount.
    const note = { id: "notes", date: "2022-07-01", type: "notes", notes: [{ id: "note_d", holder: "angel_d", principal: "100000", interest_rate: "0", issue_date: "2022-07-01", valuation_cap: "8000000", repayment_multiple: "1" }] };
    const round = { id: "seed", date: "2023-01-15", type: "priced_round", series: seed, price_per_share: "0.52", investments: [{ holder: "fund_c", amount: "2000000" }], convert_safes: true, convert_notes: true, seniority: [["seed"]] };
    render(<App />);
    await openFile("tallow.json", JSON.stringify(fileOf("Tallow Works, Inc.", company(round, [note]))));
    show("Angel B");
    expect(convertibles()).toEqual([
      "SAFE, $250,000, issued Jun 1, 2022 in event 2, A SAFE. Post-money cap $8,000,000, no discount. Converted Jan 15, 2023 in event 4, Seed Preferred, a priced round, into 480,769 shares of Seed Preferred (from SAFEs) at $0.52 a share, set by the round's price, its cap price being higher.",
    ]);
    expect((await csvOf("Angel B")).filter((l) => /^(SAFE|Note),/.test(l))).toEqual([
      "SAFE,safe_b,250000,2022-06-01,2,\"Post-money cap $8,000,000, no discount\",,Converted,2023-01-15,4,480769,Seed Preferred (from SAFEs),0.52,\"The round's price, its cap price being higher\"",
    ]);
    show("Angel D");
    expect(convertibles()).toEqual([
      "Note, $100,000 of principal, issued Jul 1, 2022 in event 3, A convertible note. 0% simple interest from 2022-07-01, pre-money cap $8,000,000, no discount. Converted Jan 15, 2023 in event 4, Seed Preferred, a priced round, into 192,307 shares of Seed Preferred (from notes) at $0.52 a share, set by the round's price, its cap price being higher.",
    ]);
    expect((await csvOf("Angel D")).filter((l) => /^(SAFE|Note),/.test(l))).toEqual([
      "Note,note_d,100000,2022-07-01,3,\"0% simple interest from 2022-07-01, pre-money cap $8,000,000, no discount\",,Converted,2023-01-15,4,192307,Seed Preferred (from notes),0.52,\"The round's price, its cap price being higher\"",
    ]);
  });

  it("says the round's price set it, its cap price being higher, on a round recorded from its papers", async () => {
    const round = {
      id: "seed",
      date: "2023-01-15",
      type: "recorded_round",
      series: { ...seed, authorized_shares: 5000000 },
      price_per_share: "0.52",
      purchases: [{ lot: "ps-1", holder: "fund_c", amount: "2000000", shares: 3846153 }],
      conversions: [{ safe: "safe_b", lot: "ps-2", shares: 480769, series: "seed" }],
      seniority: [["seed"]],
    };
    render(<App />);
    await openFile("tallow.json", JSON.stringify(fileOf("Tallow Works, Inc.", company(round))));
    show("Angel B");
    expect(convertibles()).toEqual([
      "SAFE, $250,000, issued Jun 1, 2022 in event 2, A SAFE. Post-money cap $8,000,000, no discount. Converted Jan 15, 2023 in event 3, Seed Preferred, recorded as issued, into 480,769 shares of Seed Preferred at $0.52 a share, set by the round's price, its cap price being higher. The shares are as the round's papers record them; the price is spillpoint's working at the round's price.",
    ]);
    expect((await csvOf("Angel B")).filter((l) => /^(SAFE|Note),/.test(l))).toEqual([
      "SAFE,safe_b,250000,2022-06-01,2,\"Post-money cap $8,000,000, no discount\",,Converted,2023-01-15,3,480769,Seed Preferred,0.52,\"The round's price, its cap price being higher\"",
    ]);
  });
});

describe("a grant past its expiry by today (Jordan's answer 2 to 11l2; L18)", () => {
  it("is as it was on its expiry date, and expired the day after: outstanding 0, its expiry and what lapsed, the history as it was", async () => {
    // Employee D's opt-d1, 200,000 options at $0.10, expires Oct 1, 2031; opt-d2, Nov 15, 2032.
    setToday("2031-10-01");
    await openQuillfern();
    show("Employee D");
    const onTheDay = history();
    expect(grants().map((r) => [r[0], r[6], r[7]])).toEqual([
      ["opt-d1", "200,000", "Oct 1, 2031"],
      ["opt-d2", "300,000", "Nov 15, 2032"],
    ]);
    cleanup();
    setToday("2031-10-02");
    await openQuillfern();
    show("Employee D");
    expect(grants()).toEqual([
      ["opt-d1", "Oct 1, 2021, event 5", "$0.10", "200,000", "0", "0", "0", "Expired Oct 1, 2031200,000 unexercised"],
      ["opt-d2", "Nov 15, 2022, event 8", "$0.25Repriced from $0.40, Jun 1, 2023, event 11", "300,000", "0", "0", "300,000", "Nov 15, 2032"],
    ]);
    // The history is the record's events only: nothing in it expires.
    expect(history()).toEqual(onTheDay);
    const csv = await csvOf("Employee D");
    expect(csv).toContain("opt-d1,Options,2021-10-01,5,0.1,200000,0,0,200000,0,2031-10-01,");
    expect(csv).toContain("opt-d2,Options,2022-11-15,8,0.25,300000,0,0,0,300000,2032-11-15,From 0.4 to 0.25 on 2023-06-01 (event 11)");
    // Employee C's opt-c1, exercised in full before it expired: nothing lapsed, so it reads as it did.
    show("Employee C");
    expect(grants()[0]).toEqual(["opt-c1", "Oct 1, 2021, event 5", "$0.10", "100,000", "100,000", "0", "0", "Oct 1, 2031"]);
    // As the Table as of today leaves it out, saying so.
    openTab("Table");
    expect(table().textContent).toContain("expired on Oct 1, 2031, with 200,000 options outstanding");
  });
});

// ---------- privacy ----------

describe("Holders stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage: a holder chosen and the CSV", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    await openQuillfern();
    show("Employee C");
    click("Download Employee C's history as CSV");
    expect(downloads.at(-1)!.blob).toBeInstanceOf(Blob);
    expect(downloads.at(-1)!.name).toBe("quillfern-labs-inc-employee-c-history.csv");
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
