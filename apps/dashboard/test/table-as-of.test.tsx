// The cap table as of a date, the Table on the Cap table part (11l1; notes/plan-2.0.md, section 3; ASSUMPTIONS P15),
// clicked through in a simulated browser.
//
// - **Quillfern's Table on each date ledger-01's DERIVATION.md lists**, the date of each of its events, against the
//   engine's `ledgerAsOf`: a row per holder, a column per class of stock, the options and the pool, and the line saying
//   which event it runs to. The events after it are greyed on the Ledger.
// - **After event 18, worked by hand**, from DERIVATION.md's last table: each holder's share of the shares outstanding
//   and of the fully diluted shares, preferred as converted (the Seed at $1.20 into $1.00), and by class.
// - **"Model from this date"** sets Modeling's date, which the payouts follow, a grant past its expiry out (L18), and
//   a saved file keeps (C13). Moving the Table's date alone doesn't move it; choosing an event on Rounds does.
// - **The CSV**, a local file, its text exactly.
// - **From the 11k2 review:** item 5, a record's problem on the Table and in step 8 in its card's words, with a link to
//   its event; item 6, a new round's default name; item 7, a SAFE's label in a conversion's list.
// - **Privacy:** the Table, its date, "Model from this date" and the CSV send nothing anywhere.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { D, ledgerAsOf } from "spillpoint";
import type { CapTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { today } from "../src/CapTableAsOf.tsx";
import { buildExit } from "../src/draft.ts";
import { readFile } from "../src/file.ts";
import { convertibleChoices } from "../src/LedgerForms.tsx";
import { addEvent, draftFromRounds } from "../src/roundsDraft.ts";
import { ledger, openTab, rounds, shown, table } from "./parts.ts";

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const cases = resolve(import.meta.dirname, "../../../cases");

/** Quillfern's ledger, ledger-01's inputs as the engine reads them, without the case's own fields. */
const quillfern = (): Json => {
  const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
  return l;
};
const quillfernEvents = () => quillfern().events as Json[];
/** It as a version 8 file, Modeling starting after its last event. */
const quillfernFile = (): Json => ({
  format: "spillpoint",
  version: 8,
  name: "Quillfern Labs, Inc.",
  ...quillfern(),
  modeling: { from: { after_event: quillfernEvents().at(-1)!.id }, holders: [], rounds: [], range: ["0", "100000000"] },
});
/** Each event's title as the Ledger names it, by hand from DERIVATION.md's "The ledger". */
const TITLES = [
  "Common Stock issued",
  "Common Stock issued",
  "Stock split",
  "Plan adopted",
  "Options granted",
  "A SAFE",
  "Seed Preferred, recorded as issued",
  "Options granted",
  "Cancelled",
  "Exercised",
  "Options repriced",
  "Transferred",
  "Stock repurchased",
  "Exercised",
  "Series A Preferred, recorded as issued",
  "Options granted",
  "Cancelled",
  "Transferred",
];

let downloads: { blob: Blob; name: string }[];
let blobs: Blob[];
beforeEach(() => {
  downloads = [];
  blobs = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (blobs.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ blob: blobs.at(-1)!, name: this.download });
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
const save = async (): Promise<{ json: Json; text: string }> => {
  click("Save");
  const text = await downloads.at(-1)!.blob.text();
  return { json: JSON.parse(text) as Json, text };
};

// ---------- the Table ----------

const panel = table;
const openTable = () => openTab("Table");
const dateField = () => document.getElementById("table-as-of") as HTMLInputElement;
const setDate = (date: string) => type(dateField(), date);
const where = () => panel().querySelector(".as-of__where")?.textContent ?? null;
const holdersTable = () => panel().querySelector<HTMLTableElement>(".as-of__holders");
const cells = (rows: NodeListOf<Element> | Element[]) => [...rows].map((tr) => [...tr.children].map((c) => c.textContent));
const greyed = () => [...ledger().querySelectorAll(".rounds__event--later")];

/** "Mar 1, 2024", as a founder reads a date. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const readable = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return `${MONTHS[m! - 1]} ${d}, ${y}`;
};
const grouped = (n: D) => n.toFixed().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * The Table's rows as `ledgerAsOf` gives them: a row per holder holding something, in its order, their shares in each
 * class of stock and their options, blank where none; then the unissued pool. Its share columns are checked by hand
 * below.
 */
function expectedRows(ct: CapTable): (string | null)[][] {
  const stock = ct.securities.filter((s) => s.kind === "common" || s.kind === "preferred");
  const kind = (id: string) => ct.securities.find((s) => s.id === id)!.kind;
  const cell = (holder: string, test: (security: string) => boolean) => {
    const n = ct.positions.filter((p) => p.holder === holder && test(p.security)).reduce((a, p) => a.plus(p.shares), new D(0));
    return n.isZero() ? "" : grouped(n);
  };
  const options = ct.positions.some((p) => kind(p.security) === "option") || ct.unissuedPool.gt(0);
  const holding = ct.holders.filter((h) => ct.positions.some((p) => p.holder === h.id));
  return [
    ...holding.map((h) => [h.name, ...stock.map((s) => cell(h.id, (id) => id === s.id)), ...(options ? [cell(h.id, (id) => kind(id) === "option")] : [])]),
    ...(ct.unissuedPool.gt(0) ? [["Unissued option pool", ...stock.map(() => ""), grouped(ct.unissuedPool)]] : []),
  ];
}

describe("Quillfern's Table on each date ledger-01's DERIVATION.md lists", () => {
  it("is ledgerAsOf's table on the date of each of its 18 events, and greys every event after it on the Ledger", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    // Today's, until another date is chosen: every event is on or before it.
    expect(dateField().value).toBe(today());
    expect(where()).toBe(`As of ${readable(today())}, after event 18, Transferred.`);

    const events = quillfernEvents();
    // Events 4 and 5 are both dated Oct 1, 2021: as of that date the table runs to event 5, the last of them (L2).
    // Event 4's own table is the Ledger's, between them.
    const dates = [...new Set(events.map((e) => String(e.date)))];
    expect(dates).toHaveLength(17);
    for (const date of dates) {
      openTable();
      setDate(date);
      const at = events.map((e) => String(e.date) <= date).lastIndexOf(true);
      const later = 17 - at;
      const tail = later === 0 ? "" : ` The ${later === 1 ? "event" : `${later} events`} after it ${later === 1 ? "is" : "are"} greyed on the Ledger.`;
      expect(where(), date).toBe(`As of ${readable(date)}, after event ${at + 1}, ${TITLES[at]}.${tail}`);
      const asOf = ledgerAsOf(quillfern(), date).capTable;
      const holders = holdersTable()!;
      const stock = asOf.securities.filter((s) => s.kind === "common" || s.kind === "preferred").map((s) => s.name);
      // Options from the plan's adoption, event 4: its pool, then its grants.
      const options = at >= 3 ? ["Options"] : [];
      expect(cells(holders.querySelectorAll("thead tr"))[0], date).toEqual(["Holder", ...stock, ...options, "Outstanding", "Fully diluted"]);
      const rows = cells(holders.querySelectorAll("tbody tr")).map((r) => r.slice(0, stock.length + 1 + options.length));
      expect(rows, date).toEqual(expectedRows(asOf));
      // The Ledger greys each event after it, saying it isn't in the Table as of its date, and why (11l3, item 18).
      openTab("Ledger");
      expect(greyed().length, date).toBe(later);
      for (const el of greyed()) expect(within(el as HTMLElement).getByText(`Not in the Table as of ${readable(date)}: it's dated after then`)).toBeTruthy();
    }
  });

  it("before the first event, has nothing in it, greys every event, and offers no date to model from", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2021-01-14");
    expect(where()).toBe("No event is dated on or before Jan 14, 2021, so every event on the Ledger is greyed.");
    expect(within(panel()).getByText("Nothing is issued or reserved yet.")).toBeTruthy();
    expect((within(panel()).getByRole("button", { name: "Model from this date" }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(panel()).getByRole("button", { name: "Download as CSV" }) as HTMLButtonElement).disabled).toBe(true);
    openTab("Ledger");
    expect(greyed()).toHaveLength(18);
  });

  it("after event 18, gives each holder's share of the shares outstanding and of the fully diluted shares, and each class, as worked by hand", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2025-12-31");
    // DERIVATION.md's last table. Outstanding: 10,750,000 common, the Seed's 2,760,416 as converted at $1.20 into $1.00,
    // 3,312,499.2, and Series A's 3,500,000 one for one: 17,562,499.2. Fully diluted adds 900,000 options and the
    // pool's 1,950,000: 20,412,499.2.
    const holders = holdersTable()!;
    expect(cells(holders.querySelectorAll("tbody tr"))).toEqual([
      ["Founder A", "5,500,000", "", "", "", "31.3%", "26.9%"], // 5,500,000 / 17,562,499.2; / 20,412,499.2
      ["Founder B", "4,000,000", "", "", "", "22.8%", "19.6%"],
      ["Employee C", "700,000", "", "", "400,000", "4.0%", "5.4%"], // 700,000 out; 1,100,000 fully diluted
      ["Employee D", "", "", "", "500,000", "0.0%", "2.4%"],
      ["Employee E", "50,000", "", "", "", "0.3%", "0.2%"],
      ["Angel S", "", "260,416", "", "", "1.8%", "1.5%"], // 312,499.2 as converted
      ["Seed Fund T", "", "2,200,000", "500,000", "", "17.9%", "15.4%"], // 2,640,000 + 500,000
      ["Fund U", "", "300,000", "3,000,000", "", "19.1%", "16.5%"], // 360,000 + 3,000,000
      ["Trust V", "500,000", "", "", "", "2.8%", "2.4%"],
      ["Unissued option pool", "", "", "", "1,950,000", "", "9.6%"],
    ]);
    expect(cells(holders.querySelectorAll("tfoot tr"))).toEqual([["Total", "10,750,000", "2,760,416", "3,500,000", "2,850,000", "100.0%", "100.0%"]]);
    // By class (L16): common's 30,000,000 at incorporation; the Seed's 4,000,000 and Series A's 5,000,000 with their
    // rounds. Reserved against common: 900,000 options, the 1,950,000 pool, and the preferred as converted, 6,812,499.2:
    // 9,662,499.2, rounded up to a whole share (11l1 review, item 3).
    const byClass = within(panel()).getByRole("region", { name: "By class" });
    expect(cells(byClass.querySelectorAll("tbody tr"))).toEqual([
      ["Common Stock", "30,000,000", "10,750,000", "9,662,500", "9,587,500"],
      ["Seed Preferred", "4,000,000", "2,760,416", "0", "1,239,584"],
      ["Series A Preferred", "5,000,000", "3,500,000", "0", "1,500,000"],
    ]);
    // No SAFE is outstanding after the Seed converted Angel S's.
    expect(within(panel()).queryByRole("region", { name: "SAFEs and notes outstanding" })).toBeNull();
  });

  it("lists Angel S's SAFE while it's outstanding, with its amount and terms, in neither share", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2022-02-01");
    const safes = within(panel()).getByRole("region", { name: "SAFEs and notes outstanding" });
    expect([...safes.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Angel S's SAFE, $250,000: no cap, 20% discount."]);
    // Angel S holds no shares yet, so has no row.
    expect(cells(holdersTable()!.querySelectorAll("tbody th")).flat()).not.toContain("Angel S");
    setDate("2022-08-01");
    expect(within(panel()).queryByRole("region", { name: "SAFEs and notes outstanding" })).toBeNull();
  });

  it("leaves out a grant past its expiry (L18): Employee D's first 200,000 options, after Oct 1, 2031", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2031-10-01");
    const d = () => cells(holdersTable()!.querySelectorAll("tbody tr")).find((r) => r[0] === "Employee D")![4];
    expect(d()).toBe("500,000");
    setDate("2031-10-02");
    expect(d()).toBe("300,000");
    expect(where()).toBe("As of Oct 2, 2031, after event 18, Transferred.");
  });
});

// ---------- Modeling's date ----------

describe("Modeling following 'Model from this date' (answer 2 to 11j0)", () => {
  it("starts Modeling as of the Table's date, its payouts ledgerAsOf's table, and keeps it in the file; the Table's date alone doesn't move it", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2031-12-31");
    click("Model from this date");
    expect(shown()).toEqual(["Modeling", "Rounds"]);
    const start = within(rounds()).getByRole("region", { name: "Where Modeling starts" });
    expect(start.querySelector("p")!.textContent).toMatch(
      /^Modeling starts as of Dec 31, 2031, after event 18, Transferred\. That's the record as of then, grants past their expiry out, set from the Table\./,
    );
    expect((within(start).getByLabelText("Modeling starts after") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("As of Dec 31, 2031, from the Table");

    // Saved: Modeling as of the date, the record's events byte for byte.
    const { json, text } = await save();
    expect((json.modeling as Json).from).toEqual({ as_of: "2031-12-31" });
    expect(JSON.stringify(json.events)).toBe(JSON.stringify(quillfernEvents()));
    // The payouts' table is ledgerAsOf's on the date: Employee D's first grant has expired (L18), the pool unchanged.
    const opened = readFile(text);
    if (!opened.ok) throw new Error(opened.message);
    const paid = buildExit(opened.draft).json.cap_table as { positions: { holder: string; security: string; shares: string }[]; unissued_pool: string };
    const rows = (ps: { holder: string; security: string; shares: { toString(): string } | string }[]) => ps.map((p) => [p.holder, p.security, String(p.shares)]).sort();
    const asOf = ledgerAsOf(quillfern(), "2031-12-31").capTable;
    expect(rows(paid.positions)).toEqual(rows(asOf.positions));
    expect(paid.unissued_pool).toBe(asOf.unissuedPool.toFixed());
    const afterLast = ledgerAsOf(quillfern(), "2025-12-31").capTable;
    expect(rows(afterLast.positions).length - rows(asOf.positions).length).toBe(1);

    // On the Table, Modeling starts as of this date; another date offers "Model from this date" again, and moves only
    // the Table's.
    openTable();
    expect(within(panel()).getByText("Modeling starts as of this date.")).toBeTruthy();
    setDate("2024-03-01");
    expect(within(panel()).getByRole("button", { name: "Model from this date" })).toBeTruthy();
    expect(((await save()).json.modeling as Json).from).toEqual({ as_of: "2031-12-31" });

    // Choosing an event on Rounds starts Modeling after it, its date gone.
    openTab("Rounds");
    choose(within(rounds()).getByLabelText("Modeling starts after"), "15. Series A Preferred, recorded as issued");
    expect(((await save()).json.modeling as Json).from).toEqual({ after_event: "series_a" });
    openTable();
    expect(within(panel()).queryByText("Modeling starts as of this date.")).toBeNull();
  });

  it("is offered only on a record of events: a cap table entered directly starts Modeling whatever the date", async () => {
    render(<App />);
    openTab("Ledger");
    click("Edit the cap table directly");
    openTable();
    expect(within(panel()).queryByRole("button", { name: "Model from this date" })).toBeNull();
  });
});

// ---------- the CSV ----------

describe("the Table's CSV, a local file", () => {
  it("is the table as of the date, exactly: the holders, the pool and the totals, the SAFE, and by class", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2022-02-01");
    click("Download as CSV");
    const { blob, name } = downloads.at(-1)!;
    expect(name).toBe("quillfern-labs-inc-cap-table-2022-02-01.csv");
    expect(blob.type).toBe("text/csv");
    // After event 6: 10,800,000 common outstanding; 11,800,000 fully diluted with 450,000 options and the 550,000 pool.
    expect(await blob.text()).toBe(
      [
        '"Quillfern Labs, Inc.: the cap table as of Feb 1, 2022, after event 6, A SAFE"',
        "",
        "Holder,Common Stock,Options,Outstanding (%),Fully diluted (%)",
        "Founder A,6000000,0,55.5556,50.8475",
        "Founder B,4000000,0,37.0370,33.8983",
        "Employee C,800000,100000,7.4074,7.6271",
        "Employee D,0,200000,0.0000,1.6949",
        "Employee E,0,150000,0.0000,1.2712",
        "Unissued option pool,,550000,,4.6610",
        "Total,10800000,1000000,100.0000,100.0000",
        "",
        "SAFE or note,Holder,Amount ($),Terms",
        'SAFE,Angel S,250000,"No cap, 20% discount"',
        "",
        "Class,Authorized,Outstanding,Reserved,Available",
        "Common Stock,30000000,10800000,1000000,18200000",
        "",
      ].join("\n"),
    );
  });
});

// ---------- from the 11k2 review ----------

describe("a record with a problem (11k2 review, item 5)", () => {
  it("says so on the Table and in step 8 in the event card's words, with a link to the event", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTab("Ledger");
    const card = within(ledger()).getByRole("heading", { level: 3, name: /^5\. Options granted/ }).closest("li")!;
    fireEvent.click(within(card).getByRole("button", { name: "Edit Options granted" }));
    const strike = within(card).getAllByLabelText(/^Strike/)[1]! as HTMLInputElement;
    type(strike, "");
    // 11l3, item 2: a blank is what's left to finish, named, on the card and on the Table.
    expect(card.querySelector(".rounds__problem")!.textContent).toBe("Left to fill in: Employee D's option strike price. Until then, the payouts are from before this change.");
    openTable();
    expect(panel().querySelector(".as-of__problem")!.textContent).toBe(
      "The record isn't finished, on event 5, Options granted. Left to fill in: Employee D's option strike price. This table is the record's from before your last change.",
    );
    openTab("Ledger");
    // Drawn anew as the Ledger opens again: found again.
    const again = () => within(ledger()).getByRole("heading", { level: 3, name: /^5\. Options granted/ }).closest("li")!;
    type(within(again()).getAllByLabelText(/^Strike/)[1]!, "a lot");
    const words = `Employee D's option strike price: "a lot" is not an exact number (an integer, a decimal, or "a/b").`;
    // The card's own words, beside the field and at its foot, naming the grant (item 7).
    expect(again().querySelector(".rounds__problem")!.textContent).toBe(`This event has a problem, so the payouts can't update: ${words.slice(0, -1)}`);

    openTable();
    const notice = panel().querySelector(".as-of__problem")!;
    expect(notice.textContent).toBe(`The record has a problem to fix first, on event 5, Options granted: ${words} This table is the record's from before your last change.`);
    fireEvent.click(within(notice as HTMLElement).getByRole("button", { name: "event 5, Options granted" }));
    // The Ledger's field again, drawn anew as its tab opens: the same field, by its id.
    await vi.waitFor(() => expect(document.activeElement?.id).toBe(strike.id));
    expect(shown()).toEqual(["Cap table", "Ledger"]);

    // Step 8 of the guided setup says the same, and its link closes the setup to go to the event.
    fireEvent.click(within(ledger()).getByRole("button", { name: "Go through them with the guided setup" }));
    fireEvent.click(within(ledger()).getByRole("button", { name: "8. Review" }));
    const step8 = ledger().querySelector(".setup .as-of__problem")!;
    expect(step8.textContent).toBe(`The record has a problem to fix first, on event 5, Options granted: ${words}`);
    expect(step8.textContent).not.toContain("expected an exact number");
    fireEvent.click(within(step8 as HTMLElement).getByRole("button", { name: "event 5, Options granted" }));
    await vi.waitFor(() => expect(document.activeElement?.id).toBe(strike.id));
    expect(ledger().querySelector(".setup")).toBeNull();
  });
});

describe("a new round's default name counts letters, not rounds (11k2 review, item 6)", () => {
  const millrace = () => {
    const inputs = JSON.parse(readFileSync(resolve(cases, "millrace/inputs.json"), "utf8")) as Json;
    return draftFromRounds({ holders: inputs.holders as never, events: inputs.events as never, after: String((inputs.events as Json[]).at(-1)!.id) });
  };
  const series = (d: ReturnType<typeof millrace>) => d.events.at(-1)!.json.series as Json;

  it("offers Series C after Millrace's Seed, Series A and Series B, on the Ledger as in Modeling", () => {
    for (const kind of ["recorded_round", "priced_round"] as const) {
      expect(series(addEvent(millrace(), kind, null)).name, kind).toBe("Series C Preferred");
    }
  });

  it("offers Series A after a Seed alone, and after nothing; the next after a gap is after the last letter", () => {
    const quill = draftFromRounds({ holders: quillfern().holders as never, events: quillfernEvents().slice(0, 7) as never, after: "seed" });
    expect(series(addEvent(quill, "recorded_round", null))).toMatchObject({ id: "series_a", name: "Series A Preferred" });
    const empty = draftFromRounds({ holders: [], events: [], after: "" });
    expect(series(addEvent(empty, "priced_round", null)).name).toBe("Series A Preferred");
    // Two rounds added in turn: Series A, then B.
    const twice = addEvent(addEvent(quill, "recorded_round", null), "recorded_round", null);
    expect(twice.events.slice(-2).map((e) => (e.json.series as Json).name)).toEqual(["Series A Preferred", "Series B Preferred"]);
  });

  it("keeps ids unique where a class or event already has the letter's", () => {
    const quill = draftFromRounds({ holders: quillfern().holders as never, events: quillfernEvents().slice(0, 7) as never, after: "seed" });
    // An event already called series_a, its series named otherwise: the new round's id steps past it.
    const taken = { ...quill, events: quill.events.map((e, i) => (i === 6 ? { ...e, json: { ...e.json, id: "series_a" } } : e)) };
    const added = series(addEvent(taken, "recorded_round", null));
    expect(added).toMatchObject({ id: "series_a_2", name: "Series A Preferred" });
    const ids = addEvent(taken, "recorded_round", null).events.map((e) => String(e.json.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("on Millrace's Ledger, offers 'Series C Preferred' for a round recorded from its closing papers", async () => {
    render(<App />);
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), "A priced round, recorded from its closing papers");
    click("Add it at the end");
    const added = within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
    expect(within(added).getByRole("heading", { level: 3 }).textContent).toMatch(/Series C Preferred, recorded as issued/);
  });
});

describe("a SAFE's or note's label in a conversion's or transfer's list (11k2 review, item 7)", () => {
  const name = (id: string) => ({ angel_s: "Angel S", fund_u: "Fund U" })[id] ?? id;
  const lots = { lots: [], securities: [] };

  it("is its holder and amount, without its id, where no other reads the same", () => {
    const open = { ...lots, safes: [{ id: "safes_1", holder: "angel_s", amount: new D(250000) }], notes: [{ id: "notes_1", holder: "fund_u", principal: new D(100000) }] };
    expect(convertibleChoices(open, name, false)).toEqual([
      { value: "safe:safes_1", label: "Angel S's SAFE, $250,000" },
      { value: "note:notes_1", label: "Fund U's note, $100,000" },
    ]);
    // A round's conversions list SAFEs alone where notes aren't converted.
    expect(convertibleChoices(open, name, true).map((c) => c.label)).toEqual(["Angel S's SAFE, $250,000"]);
  });

  it("ends with its id where two would otherwise read the same", () => {
    const open = {
      ...lots,
      safes: [
        { id: "safes_1", holder: "angel_s", amount: new D(250000) },
        { id: "safes_2", holder: "angel_s", amount: new D(250000) },
        { id: "safes_3", holder: "angel_s", amount: new D(100000) },
      ],
      notes: [],
    };
    expect(convertibleChoices(open, name, false).map((c) => c.label)).toEqual([
      "Angel S's SAFE, $250,000 (safes_1)",
      "Angel S's SAFE, $250,000 (safes_2)",
      "Angel S's SAFE, $100,000",
    ]);
  });
});

// ---------- privacy ----------

describe("the Table stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage: its date, Modeling's, and the CSV", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTable();
    setDate("2024-03-01");
    click("Model from this date");
    openTable();
    click("Download as CSV");
    // The CSV is made here, as a file from memory: a blob, not an address.
    expect(downloads.at(-1)!.blob).toBeInstanceOf(Blob);
    expect(downloads.at(-1)!.name).toBe("quillfern-labs-inc-cap-table-2024-03-01.csv");
    const saved = await save();
    expect((saved.json.modeling as Json).from).toEqual({ as_of: "2024-03-01" });
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
