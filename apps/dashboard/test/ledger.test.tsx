// The Ledger reads a ledger (11j2a; notes/plan-2.0.md, section 6), clicked through in a simulated browser.
//
// - **Quillfern's ledger** (cases/ledger-01-quillfern), opened as a version 8 file: its company record, its plan, its
//   holders' kinds and its 18 events, the ledger's own among them, each on the Ledger with what it moved, and its two
//   warnings in "Worth checking" in the engine's words. Saved again, the record comes back byte for byte.
// - **A refused event** shows on its event in the engine's words, and the payouts stay on the record before it.
// - **An earlier file's rounds the ledger won't read,** dated out of order, still pay as they did; the ledger's
//   refusal shows on the event, and "Worth checking" says nothing is checked until it's fixed.
// - **A grant beyond the plan's pool** is recorded with a warning (L4): rounds-editor.test.tsx, where it was refused.
// - **The Ledger's top line** says it's Modeling's payout when trial events are counted, naming them.
// - **A trial event other than a round** starts Modeling's trial events, with no round first.
// - **Privacy:** the new fields go nowhere: since 11j2b2 the company, the plan, a holder's kind and a paper's note too,
//   and since 11j2c1 a round as recorded.
//
// Nothing here uses today's date.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { LedgerRefusal, buildLedger, readExit } from "spillpoint";
import type { CapTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import examples from "virtual:examples";

import { App } from "../src/App.tsx";
import { withoutCodes } from "../src/format.ts";
import { capTableJson } from "../src/rounds.ts";
import { ANALYSIS_TIMEOUT } from "./analysis.ts";
import { asCapTable, ledger, openTab, rounds, shown } from "./parts.ts";
import { exitOf } from "./payouts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const panel = () => document.querySelector<HTMLElement>("[data-tab]:not([hidden])")!;
const card = (title: RegExp) => within(panel()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const titles = () => within(panel()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const cases = resolve(import.meta.dirname, "../../../cases");
/** A cap table as plain strings, so two can be compared exactly. */
const plain = (ct: CapTable) => JSON.parse(JSON.stringify(ct, (_, v) => (v && typeof v === "object" && "d" in v && "e" in v ? v.toString() : v)));

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const save = async (): Promise<Json> => {
  click("Save");
  return JSON.parse(await downloads.at(-1)!.text());
};
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};

/** Quillfern's ledger, ledger-01's inputs as the engine reads them, without the case's own fields. */
function quillfernLedger(): Json {
  const { case: _case, description: _description, ...ledgerInput } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
  return ledgerInput;
}
/** It as a version 8 file: the ledger is the record, Modeling starting after its last event. */
function quillfernFile(): Json {
  const l = quillfernLedger();
  const events = l.events as Json[];
  return { format: "spillpoint", version: 8, name: "Quillfern Labs, Inc.", ...l, modeling: { from: { after_event: events.at(-1)!.id }, holders: [], rounds: [], range: ["0", "100000000"] } };
}
const worth = () => within(ledger()).getByRole("region", { name: "Worth checking" });
/** Its warnings, apart from the papers not marked as had, which link to their events too (11j2b2). */
const warningList = () => worth().querySelector<HTMLElement>(".worth-checking__list")!;

describe("Quillfern's ledger, opened as a version 8 file", () => {
  it("shows its 18 events on the Ledger, the ledger's own among them, and its two warnings in the engine's words", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    expect(shown()).toEqual(["Modeling", "Payouts"]);
    openTab("Ledger");
    const tables = buildLedger(quillfernLedger());
    expect(titles()).toHaveLength(18);
    expect(titles().slice(2, 4)).toEqual(["3. Stock split", "4. Plan adopted"]);
    expect(titles()[6]).toBe("7. Seed Preferred, recorded as issued");
    // What an exercise moved, lot by lot: Employee E's options into common stock.
    expect([...card(/^10\. Exercised/).querySelectorAll(".rounds__lines > li")].map((li) => li.textContent)).toEqual([
      "Employee E, lot opt-e1: less 50,000 Options ($0.10 strike), 0 after.",
      "Employee E, lot cs-e1: plus 50,000 Common Stock, 50,000 after.",
    ]);
    // Worth checking: each warning, by its event, in the engine's words.
    const warned = tables.filter((t) => t.warnings.length > 0);
    expect(warned.map((t) => t.event)).toEqual(["seed", "series_a"]);
    const items = [...worth().querySelectorAll(".worth-checking__list > li")].map((li) => [li.querySelector("button")!.textContent, [...li.querySelectorAll("ul > li")].map((x) => x.textContent)]);
    expect(items).toEqual([
      ["Event 7, Seed Preferred, recorded as issued", [withoutCodes(warned[0]!.warnings[0]!.text)]],
      ["Event 15, Series A Preferred, recorded as issued", [withoutCodes(warned[1]!.warnings[0]!.text)]],
    ]);
    expect(within(worth()).getByText("These check what's entered. They aren't legal advice, and the company's counsel's records decide.")).toBeTruthy();
    // On each event's card too.
    expect(card(/^7\. Seed Preferred/).querySelector(".rounds__warning")!.textContent).toBe(`Worth checking ${withoutCodes(warned[0]!.warnings[0]!.text)}`);
    // Its link goes to the event.
    // 11n2, item 6: the link opens the event's form, at the field the note is about: Seed's recorded conversion price.
    fireEvent.click(within(warningList()).getByRole("button", { name: "Event 15, Series A Preferred, recorded as issued" }));
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe(within(card(/^15\. Series A Preferred/)).getByLabelText("Seed Preferred's conversion price ($)"));
    // The cap table after its last event, beside them (answer 5).
    expect(within(ledger()).getByRole("region", { name: /^The cap table after event 18, Transferred$/ })).toBeTruthy();
  });

  it("pays out on the ledger's last table, every holder listed, and saves the record back byte for byte", async () => {
    render(<App />);
    const file = quillfernFile();
    await openFile("quillfern.json", JSON.stringify(file));
    const last = buildLedger(quillfernLedger()).at(-1)!.capTable;
    const holders = (quillfernLedger().holders as Json[]).map((h) => ({ id: h.id, name: h.name }));
    const saved = await save();
    expect(plain(readExit(exitOf(JSON.stringify(saved))).capTable)).toEqual(plain(readExit({ cap_table: capTableJson({ ...last, holders: holders as CapTable["holders"] }), range: ["0", "1"], exit_values: [] }).capTable));
    for (const key of ["company", "holders", "plan", "events"]) expect(JSON.stringify(saved[key]), key).toBe(JSON.stringify(file[key]));
    expect(Object.keys(saved)).toEqual(["format", "version", "name", "company", "holders", "plan", "events", "modeling", "view"]);
  });
});

describe("each ledger event, entered on its form (11j2b1)", () => {
  // A small company's ledger: Ana's founder stock, the plan, Ben's grant and Ivy Fund's SAFE; Trust T holds nothing yet.
  const base = {
    holders: [{ id: "ana", name: "Ana" }, { id: "ben", name: "Ben" }, { id: "ivy", name: "Ivy Fund" }, { id: "trust", name: "Trust T" }],
    plan: { id: "plan", name: "2023 Stock Plan", returns_to_pool: true },
    events: [
      { id: "founding", date: "2023-01-02", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "cs-1", holder: "ana", shares: 10000000 }] },
      { id: "plan_adopted", date: "2023-01-10", type: "plan_increase", shares_reserved: 1000000 },
      { id: "grants", date: "2023-02-01", type: "grant_options", grants: [{ lot: "opt-1", holder: "ben", shares: 100000, strike: "0.1", expires: "2033-02-01" }] },
      { id: "safe", date: "2023-03-01", type: "safes", safes: [{ id: "safe-1", holder: "ivy", purchase_amount: "500000", post_money_cap: "10000000" }] },
    ] as Json[],
  };
  const fileOf = (ledgerInput: Json) => {
    const events = ledgerInput.events as Json[];
    return JSON.stringify({ format: "spillpoint", version: 8, name: "Small Co", ...ledgerInput, modeling: { from: { after_event: events.at(-1)!.id }, holders: [], rounds: [], range: ["0", "50000000"] } });
  };
  const last = () => within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
  const field = (label: string) => within(last()).getByLabelText(label);

  /** Adds an event of this kind on the Ledger, fills it in, saves, and checks the save against the engine's ledger. */
  async function entered(label: string, fill: () => void, expected: Json, ledgerInput: Json = base) {
    render(<App />);
    await openFile("small.json", fileOf(ledgerInput));
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), label);
    click("Add it at the end");
    type(field("Date"), "2024-01-15");
    fill();
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    const saved = await save();
    const events = saved.events as Json[];
    // The form saves exactly the ledger's fields, each number as typed.
    expect(events.at(-1)).toEqual({ id: expected.id, date: "2024-01-15", type: expected.type, ...expected });
    // And the page builds what buildLedger builds on the saved record: the payouts use its last table, every holder listed.
    const record = { holders: saved.holders, ...(saved.plan ? { plan: saved.plan } : {}), events };
    const table = buildLedger(record).at(-1)!.capTable;
    const holders = (saved.holders as Json[]).map((h) => ({ id: h.id, name: h.name })) as CapTable["holders"];
    expect(plain(readExit(exitOf(JSON.stringify(saved))).capTable)).toEqual(plain(readExit({ cap_table: capTableJson({ ...table, holders }), range: ["0", "1"], exit_values: [] }).capTable));
    return saved;
  }

  it("the plan's reserve increased", async () => {
    await entered("The plan's reserve increased", () => type(field("Shares the plan reserves, in all"), "1,500,000"), { id: "plan_increase", type: "plan_increase", shares_reserved: "1500000" });
  });

  it("options exercised, the price paid kept to its places", async () => {
    await entered(
      "Options or warrants exercised",
      () => {
        choose(field("Grant or warrant exercised"), "opt-1: Ben, 100,000 Options ($0.10 strike)");
        type(field("Shares exercised"), "40,000");
        type(field("The stock's lot (certificate number)"), "cs-2");
        type(field("Price paid ($ a share)"), "0.10");
      },
      { id: "exercise", type: "exercise", lot: "opt-1", shares: "40000", new_lot: "cs-2", price_paid: "0.10" },
    );
  });

  it("options forfeited", async () => {
    await entered(
      "Options or warrants cancelled, expired or forfeited",
      () => {
        choose(field("Grant or warrant"), "opt-1: Ben, 100,000 Options ($0.10 strike)");
        type(field("Shares cancelled"), "25000");
        choose(field("Why"), "Forfeited, as when someone leaves before vesting");
      },
      { id: "cancel", type: "cancel", lot: "opt-1", shares: "25000", reason: "forfeited" },
    );
  });

  it("options repriced", async () => {
    await entered(
      "Options repriced",
      () => {
        choose(field("Grant repriced"), "opt-1: Ben, 100,000 Options ($0.10 strike)");
        type(field("New strike ($ a share)"), "0.05");
      },
      { id: "reprice", type: "reprice", lot: "opt-1", strike: "0.05" },
    );
  });

  it("stock repurchased", async () => {
    await entered(
      "Stock repurchased",
      () => {
        choose(field("Stock repurchased"), "cs-1: Ana, 10,000,000 Common Stock");
        type(field("Shares repurchased"), "500000");
        type(field("Price paid ($ a share)"), "$0.0001");
      },
      { id: "repurchase", type: "repurchase", lot: "cs-1", shares: "500000", price_paid: "0.0001" },
    );
  });

  it("stock transferred, in part, to a new lot", async () => {
    await entered(
      "Stock, warrants, a SAFE or a note transferred",
      () => {
        choose(field("From the lot"), "cs-1: Ana, 10,000,000 Common Stock");
        type(field("Shares moved"), "1,000,000");
        choose(field("To"), "Trust T");
        type(field("Their new lot (certificate number)"), "cs-t1");
      },
      { id: "transfer", type: "transfer", lot: "cs-1", shares: "1000000", to: "trust", new_lot: "cs-t1" },
    );
  });

  it("a SAFE transferred whole", async () => {
    await entered(
      "Stock, warrants, a SAFE or a note transferred",
      () => {
        choose(field("What moves"), "A SAFE or a note");
        choose(field("SAFE or note"), "Ivy Fund's SAFE, $500,000");
        choose(field("To"), "Trust T");
      },
      { id: "transfer", type: "transfer", to: "trust", safe: "safe-1" },
    );
  });

  it("a stock split, on a company with nothing outstanding on its common", async () => {
    const plain = { holders: base.holders, events: [base.events[0]!] };
    await entered(
      "A stock split",
      () => {
        // 11l3, item 1: the class split starts unchosen, as every class select in a new event does.
        expect((field("Class split") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Choose one");
        choose(field("Class split"), "Common Stock");
        type(field("New shares for each share"), "2");
      },
      { id: "split", type: "split", security: "common", ratio: "2" },
      plain,
    );
  });

  it("a SAFE repaid", async () => {
    await entered(
      "A SAFE or note repaid or cancelled",
      () => choose(field("SAFE or note"), "Ivy Fund's SAFE, $500,000"),
      { id: "ended", type: "end_convertible", reason: "repaid", safe: "safe-1" },
    );
  });

  it("a SAFE amended, its discount a fraction as a SAFE's own is", async () => {
    await entered(
      "A SAFE amended",
      () => {
        choose(field("SAFE amended"), "Ivy Fund's SAFE, $500,000");
        type(field("New post-money cap ($)"), "8,000,000");
        type(field("New discount (%)"), "20");
      },
      { id: "amended", type: "amend_safe", post_money_cap: "8000000", safe: "safe-1", discount: "0.2" },
    );
  });

  it("a refused event's field, marked where the engine names it, and fixed on its form", async () => {
    render(<App />);
    await openFile("small.json", fileOf(base));
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), "Options or warrants exercised");
    click("Add it at the end");
    type(field("Date"), "2024-01-15");
    choose(field("Grant or warrant exercised"), "opt-1: Ben, 100,000 Options ($0.10 strike)");
    type(field("Shares exercised"), "150000");
    const changed = structuredClone(base);
    changed.events.push({ id: "exercise", date: "2024-01-15", type: "exercise", lot: "opt-1", shares: "150000" });
    let refusal: LedgerRefusal | null = null;
    try {
      buildLedger(changed);
    } catch (e) {
      refusal = e as LedgerRefusal;
    }
    expect([refusal?.event, refusal?.field]).toEqual(["exercise", "shares"]);
    const shares = field("Shares exercised");
    expect(shares.getAttribute("aria-invalid")).toBe("true");
    // The engine's words, begun with a capital as the page begins every message.
    const words = withoutCodes(refusal!.message);
    expect(document.getElementById(`${shares.id}-error`)!.textContent).toBe(words.charAt(0).toUpperCase() + words.slice(1));
    type(shares, "100000");
    expect(within(last()).queryByRole("alert")).toBeNull();
    expect(shares.getAttribute("aria-invalid")).not.toBe("true");
  });

  it("opens a ledger event's own form from its Edit, with what Quillfern's papers gave", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTab("Ledger");
    fireEvent.click(within(card(/^10\. Exercised/)).getByRole("button", { name: "Edit Exercised" }));
    const exercise = card(/^10\. Exercised/);
    expect((within(exercise).getByLabelText("Grant or warrant exercised") as HTMLSelectElement).value).toBe("opt-e1");
    expect((within(exercise).getByLabelText("Shares exercised") as HTMLInputElement).value).toBe("50000");
    expect((within(exercise).getByLabelText("The stock's lot (certificate number)") as HTMLInputElement).value).toBe("cs-e1");
    // Unchanged, it saves as it came.
    expect(JSON.stringify((await save()).events)).toBe(JSON.stringify(quillfernFile().events));
  });
});

describe("a SAFE's line follows the ledger (Jordan, 11j2a review)", () => {
  const atSale = (title: RegExp) => [...card(title).querySelectorAll(".rounds__at-sale")].map((p) => p.textContent);

  it("says nothing on Quillfern's SAFE, which the Seed recorded as issued converts before where Modeling starts", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTab("Ledger");
    expect(atSale(/^6\. A SAFE/)).toEqual([]);
  });

  it("names the Seed that converts it when Modeling starts after the SAFE", async () => {
    render(<App />);
    const file = quillfernFile();
    (file.modeling as Json).from = { after_event: "safe_s" };
    await openFile("quillfern.json", JSON.stringify(file));
    openTab("Ledger");
    expect(atSale(/^6\. A SAFE/)).toEqual(["Angel S's SAFE converts in event 7, after where Modeling starts (event 6), so it's outstanding there."]);
  });

  it("says nothing on a SAFE end_convertible ends before where Modeling starts, and names it after", async () => {
    const ledgerInput = {
      holders: [{ id: "founder", name: "Founder" }, { id: "angel", name: "Angel" }],
      events: [
        { id: "founding", date: "2022-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "founder", shares: "10000000" }] },
        { id: "safe_x", date: "2022-06-01", type: "safes", safes: [{ id: "safe-x", holder: "angel", purchase_amount: "100000", post_money_cap: "5000000" }] },
        { id: "repaid", date: "2023-01-01", type: "end_convertible", safe: "safe-x", reason: "repaid" },
      ],
    };
    buildLedger(ledgerInput);
    const fileAfter = (after: string) =>
      JSON.stringify({ format: "spillpoint", version: 8, name: "Ended", ...ledgerInput, modeling: { from: { after_event: after }, holders: [], rounds: [], range: ["0", "10000000"] } });
    render(<App />);
    await openFile("ended.json", fileAfter("repaid"));
    openTab("Ledger");
    expect(titles()[2]).toBe("3. A SAFE ended");
    expect(atSale(/^2\. A SAFE$/)).toEqual([]);
    await openFile("ended-2.json", fileAfter("safe_x"));
    openTab("Ledger");
    expect(atSale(/^2\. A SAFE$/)).toEqual(["Angel's SAFE ends in event 3, after where Modeling starts (event 2), so it's outstanding there."]);
  });
});

describe("a refused event", () => {
  it("shows on its event in the engine's words, and the payouts stay on the record before it", async () => {
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    const before = headline();
    openTab("Ledger");
    fireEvent.click(within(card(/^2\. Common Stock issued/)).getByRole("button", { name: "Edit Common Stock issued" }));
    // Employee C's stock, dated before the company was incorporated: the ledger refuses it (L1).
    const changed = quillfernLedger();
    (changed.events as Json[])[1]!.date = "2021-01-01";
    let refusal: LedgerRefusal | null = null;
    try {
      buildLedger(changed);
    } catch (e) {
      refusal = e as LedgerRefusal;
    }
    expect(refusal).toBeInstanceOf(LedgerRefusal);
    type(within(card(/^2\. Common Stock issued/)).getByLabelText("Date"), "2021-01-01");
    // 11n2, item 7: the engine's words, its dates as the page writes them.
    expect(within(card(/^2\. Common Stock issued/)).getByRole("alert").textContent).toBe(
      "This event has a problem, so the payouts can't update: Jan 1, 2021 is before the company's incorporation on Jan 15, 2021",
    );
    expect(withoutCodes(refusal!.message)).toBe("2021-01-01 is before the company's incorporation on 2021-01-15");
    openTab("Payouts");
    expect(screen.getByText(/Your last change to the record, on the Ledger, has a problem, so these payouts are from before it\./)).toBeTruthy();
    expect(headline()).toBe(before);
    // Fixed, it builds again.
    openTab("Ledger");
    type(within(card(/^2\. Common Stock issued/)).getByLabelText("Date"), "2021-03-01");
    expect(within(card(/^2\. Common Stock issued/)).queryByRole("alert")).toBeNull();
  });

  it("on an earlier file's rounds the ledger won't read, dated out of order, pays as before and says nothing is checked", async () => {
    // Millrace's grants at the pool's creation, dated after its Seed: the ledger keeps events in date order (L2). Saved so,
    // the file opens as it always did: its rounds pay as before, and the note names events as the Ledger does (11l3, item 6).
    const company = structuredClone(examples[0]!.company!) as { holders: Json[]; events: Json[] };
    company.events[4]!.date = "2023-01-01";
    render(<App />);
    await openFile("millrace-out-of-order.json", JSON.stringify({ format: "spillpoint", version: 8, name: "Millrace", ...company, modeling: { from: { after_event: "series_b" }, holders: [], rounds: [], range: ["0", "300000000"] } }));
    openTab("Ledger");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(card(/^6\. Seed Preferred/).querySelector(".rounds__refused")!.textContent).toBe(
      "The ledger can't read this event yet: Jun 30, 2022 is before Jan 1, 2023, the date of event 5, Options granted, above it: a ledger's events are in date order. " +
        "The payouts still use the events as they did, but nothing in them is checked until it's fixed.",
    );
    expect(worth().querySelector(".worth-checking__refused")!.textContent).toBe(
      "The ledger can't read the record yet, so nothing in it is checked: event 6, Seed Preferred, a priced round says why.",
    );
    openTab("Payouts");
    const box = screen.getByRole("textbox", { name: "Exit value" });
    type(box, "100M");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(headline()).toBe("At $100M you get $9.75M");
    // An edit elsewhere keeps it the file's: the payouts follow the edit, the note stays.
    openTab("Ledger");
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Options granted" })[2]!);
    type(within(card(/^9\. Options granted/)).getByLabelText("Date"), "2024-01-01");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(card(/^6\. Seed Preferred/).querySelector(".rounds__refused")).toBeTruthy();
  });

  it("from an edit, is that edit's problem, said once by its field, the payouts from before it, gone once it's fixed (11l3, item 6)", async () => {
    render(<App />);
    openTab("Ledger");
    // Millrace's grants after its Seed, event 7, dated before it.
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Options granted" })[1]!);
    const date = () => within(card(/^7\. Options granted/)).getByLabelText("Date");
    type(date(), "2022-01-01");
    const words = "Jan 1, 2022 is before Jun 30, 2022, the date of event 6, Seed Preferred, a priced round, above it: a ledger's events are in date order";
    expect(document.getElementById(`${date().id}-error`)!.textContent).toBe(words);
    expect(within(card(/^7\. Options granted/)).getByRole("alert").textContent).toBe(`This event has a problem, so the payouts can't update: ${words}`);
    // Said once: no "can't read" note beside it, on its card or any other.
    expect(ledger().querySelector(".rounds__refused")).toBeNull();
    expect(worth().querySelector(".worth-checking__refused")).toBeNull();
    openTab("Payouts");
    expect(screen.getByText(/^Your last change to the record, on the Ledger, has a problem, so these payouts are from before it\./)).toBeTruthy();
    expect(headline()).toBe("At $100M you get $9.75M");
    // A second problem with it: fixing the date leaves only the count's, by its field, naming the grant (item 7).
    openTab("Ledger");
    type(within(card(/^7\. Options granted/)).getByLabelText("Options"), "-5");
    type(date(), "");
    const options = within(card(/^7\. Options granted/)).getByLabelText("Options");
    expect(document.getElementById(`${options.id}-error`)!.textContent).toBe("Other employees' options: share counts must be whole and not negative");
    expect(within(card(/^7\. Options granted/)).getByRole("alert").textContent).toBe(
      "This event has a problem, so the payouts can't update: Other employees' options: share counts must be whole and not negative",
    );
    expect(ledger().querySelector(".rounds__refused")).toBeNull();
    type(options, "1100000");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    openTab("Payouts");
    expect(screen.queryByText(/has a problem/)).toBeNull();
    expect(headline()).toBe("At $100M you get $9.75M");
  });
});

describe("the Ledger's top line (from the 11j1b review)", () => {
  async function importQuillfern() {
    const zip = new File([readFileSync(resolve(import.meta.dirname, "fixtures", "quillfern-macos.zip"))], "quillfern-macos.zip", { type: "application/zip" });
    fireEvent.change(screen.getByLabelText(/Open a cap table export/), { target: { files: [zip] } });
    await screen.findByRole("region", { name: /^Importing / });
    asCapTable();
    click("Use this cap table");
    await screen.findByText(/^Imported Quillfern Labs, Inc\./);
  }
  const status = () => document.querySelector(".editor__status")!.textContent;

  it("is the record's payout with no trial events, and says it's Modeling's, naming them, with one", async () => {
    render(<App />);
    await importQuillfern();
    openTab("Ledger");
    expect(status()).toMatch(/^At \$\S+, Founder A gets \$\S+\. Every change updates the payouts\.$/);
    openTab("Rounds");
    click("Add a round");
    const round = card(/^1\. Series B Preferred, a priced round$/);
    type(within(round).getByLabelText("Date"), "2026-03-31");
    type(within(round).getByLabelText("Pre-money valuation ($)"), "40000000");
    type(within(round).getByLabelText("Amount ($)"), "8000000");
    await vi.waitFor(() => expect(within(rounds()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    openTab("Ledger");
    expect(status()).toMatch(/^In Modeling, with its trial event, Series B Preferred: at \$\S+, Founder A gets \$\S+\. Every change updates the payouts\.$/);
  });
});

describe("trial events without a round (Jordan, before 11j2)", () => {
  it("starts with a trial SAFE, no round added first, and the record stays as it was", async () => {
    render(<App />);
    const before = await save();
    openTab("Rounds");
    choose(within(rounds()).getByLabelText("Or try another event first"), "SAFEs");
    click("Try it");
    expect(titles()).toEqual(["The record's cap table", "1. A SAFE"]);
    const safe = within(card(/^1\. A SAFE/)).getByRole("group", { name: /SAFE 1/ });
    choose(within(safe).getByLabelText("Holder"), "Cobalt Family Office LLC");
    type(within(safe).getByLabelText("Amount ($)"), "2M");
    type(within(safe).getByLabelText("Valuation cap ($)"), "200M");
    await vi.waitFor(() => expect(within(rounds()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    const file = await save();
    expect(((file.modeling as Json).rounds as Json[]).map((e) => e.type)).toEqual(["safes"]);
    expect(JSON.stringify([file.holders, file.events])).toBe(JSON.stringify([before.holders, before.events]));
    // "Add a round" stays first once there are trial events: a round after the SAFE converts it.
    choose(within(rounds()).getByLabelText("Type of event"), "A priced round");
    click("Add it at the end");
    expect(titles()).toEqual(["The record's cap table", "1. A SAFE", "2. Series C Preferred, a priced round"]);
  });

  it("offers every event but a round beside \"Add a round\", on a cap table entered directly too", () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "edge-04-participating-capped" } });
    openTab("Rounds");
    const offered = within(within(rounds()).getByLabelText("Or try another event first")).getAllByRole("option").map((o) => o.textContent);
    expect(offered).toEqual(["Shares issued", "Shares issued for a percentage of the company", "An option pool", "Options granted", "Warrants issued", "SAFEs", "Convertible notes"]);
    // After "Where Modeling starts" and its link to the sale's terms.
    expect(within(rounds()).getAllByRole("button").map((b) => b.textContent).slice(1, 3)).toEqual(["Add a round", "Try it"]);
  });
});

describe("a ledger stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage, with a company, a plan, holders' kinds, the papers' notes and a recorded round", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    await openFile("quillfern.json", JSON.stringify(quillfernFile()));
    openTab("Ledger");
    fireEvent.click(within(warningList()).getByRole("button", { name: /^Event 7/ }));
    // A ledger event typed on its form (11j2b1): a lot, its shares and the price paid.
    choose(within(ledger()).getByLabelText("Type of event"), "Options or warrants exercised");
    click("Add it at the end");
    const added = within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
    type(within(added).getByLabelText("Date"), "2025-06-01");
    choose(within(added).getByLabelText("Grant or warrant exercised"), within(within(added).getByLabelText("Grant or warrant exercised")).getAllByRole("option")[1]!.textContent!);
    type(within(added).getByLabelText("Shares exercised"), "1000");
    type(within(added).getByLabelText("Price paid ($ a share)"), "0.25");
    // The company, the plan, a holder's kind and a paper's note, entered on their cards (11j2b2).
    const company = within(ledger()).getByRole("region", { name: "Company" });
    fireEvent.click(within(company).getByRole("button", { name: "Edit" }));
    type(within(company).getByLabelText("Legal name"), "Quillfern Labs, Inc. (renamed)");
    const plan = within(ledger()).getByRole("region", { name: "Equity plan" });
    fireEvent.click(within(plan).getByRole("button", { name: "Edit" }));
    type(within(plan).getByLabelText("Name"), "2021 Equity Incentive Plan");
    choose(within(ledger()).getByLabelText("Founder A: a person or an organization"), "An organization");
    fireEvent.click(within(added).getByLabelText("Exercise notice: I have it"));
    type(within(added).getByLabelText("Exercise notice: note"), "Signed copy in the minute book");
    // A round as recorded, typed on its form (11j2c1): its price, a purchase's amount, shares and lot.
    choose(within(ledger()).getByLabelText("Type of event"), "A priced round, recorded from its closing papers");
    click("Add it at the end");
    const round = within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
    type(within(round).getByLabelText("Date"), "2025-06-30");
    type(within(round).getByLabelText("Price per share ($)"), "2.000000");
    // 11l3, item 1: its investor starts unchosen.
    choose(within(round).getAllByLabelText("Investor")[0]!, "Founder A");
    type(within(round).getAllByLabelText("Amount ($)")[0]!, "4,000,000");
    type(within(round).getAllByLabelText("Shares issued")[0]!, "2,000,000");
    type(within(round).getAllByLabelText("Lot (certificate number)")[0]!, "PB-1");
    const saved = await save();
    expect((saved.events as Json[]).at(-2)).toMatchObject({ type: "exercise", shares: "1000", price_paid: "0.25" });
    expect((saved.events as Json[]).at(-1)).toMatchObject({ type: "recorded_round", price_per_share: "2.000000", purchases: [{ lot: "PB-1", amount: "4000000", shares: "2000000" }] });
    expect(saved.company).toEqual({ ...(quillfernLedger().company as Json), legal_name: "Quillfern Labs, Inc. (renamed)" });
    expect(saved.plan).toEqual({ ...(quillfernLedger().plan as Json), name: "2021 Equity Incentive Plan" });
    expect((saved.holders as Json[])[0]).toEqual({ id: "founder_a", name: "Founder A", kind: "organization" });
    expect(saved.documents).toEqual({ exercise: [{ paper: "Exercise notice", have: true, note: "Signed copy in the minute book" }] });
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
