// A round as recorded, and a later closing, entered on the Ledger (11j2c1; notes/plan-2.0.md, sections 1 and 2; L12,
// L13, L14; P9), clicked through in a simulated browser.
//
// - **Entered from the page:** a recorded round and a later closing, each saved as exactly the ledger's fields, every
//   number as typed, and paying on the table `buildLedger` builds.
// - **The working beside each count:** what `workOutRecordedRound` gives, shown beside each count the round asks for,
//   and never filled in: the count fields stay blank until the papers' counts are typed.
// - **A count other than the working** is in "Worth checking", in the engine's words.
// - **Quillfern's two recorded rounds,** opened from their Edit, every field retyped as it was, save byte for byte.
// - **Payouts names the part** a problem is in (from the 11j2b2 review).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger, readExit, workOutRecordedRound } from "spillpoint";
import type { CapTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { withoutCodes } from "../src/format.ts";
import { capTableJson } from "../src/rounds.ts";
import { ledger, openTab, rounds } from "./parts.ts";
import { exitOf } from "./payouts.ts";

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const last = () => within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
const cases = resolve(import.meta.dirname, "../../../cases");
const plain = (ct: CapTable) => JSON.parse(JSON.stringify(ct, (_, v) => (v && typeof v === "object" && "d" in v && "e" in v ? v.toString() : v)));

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const savedText = async () => {
  click("Save");
  return downloads.at(-1)!.text();
};
const save = async (): Promise<Json> => JSON.parse(await savedText());
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
const fileOf = (l: Json, name = "Small Co") =>
  JSON.stringify({ format: "spillpoint", version: 8, name, ...l, modeling: { from: { after_event: (l.events as Json[]).at(-1)!.id }, holders: [], rounds: [], range: ["0", "50000000"] } });
/** The record in a saved file, as the engine's ledger reads it. */
const recordIn = (f: Json) => ({ ...(f.company ? { company: f.company } : {}), holders: f.holders, ...(f.plan ? { plan: f.plan } : {}), events: f.events });
/** The payouts' cap table on a saved file, and the one `buildLedger` builds on its record, every holder listed. */
function paysOnTheLedger(saved: Json) {
  const table = buildLedger(recordIn(saved)).at(-1)!.capTable;
  const holders = (saved.holders as Json[]).map((h) => ({ id: h.id, name: h.name })) as CapTable["holders"];
  expect(plain(readExit(exitOf(JSON.stringify(saved))).capTable)).toEqual(plain(readExit({ cap_table: capTableJson({ ...table, holders }), range: ["0", "1"], exit_values: [] }).capTable));
}
/** A field's worked-out count, as its hint gives it: "spillpoint works out 2,500,000" is 2500000. */
const workedIn = (field: HTMLElement) => /spillpoint works out ([\d,]+)/.exec(document.getElementById(`${field.id}-hint`)?.textContent ?? "")?.[1]?.replace(/,/g, "") ?? null;

/** A small company's ledger: Ana's founder stock and Ivy Fund's SAFE outstanding; Fund F invests in the round. */
const small = {
  holders: [{ id: "ana", name: "Ana" }, { id: "ivy", name: "Ivy Fund" }, { id: "fund", name: "Fund F" }],
  events: [
    { id: "founding", date: "2023-01-02", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "ana", shares: "10000000" }] },
    { id: "safe", date: "2023-03-01", type: "safes", safes: [{ id: "safe-1", holder: "ivy", purchase_amount: "500000", post_money_cap: "10000000" }] },
  ] as Json[],
};
/** The Series A as the page writes it before its counts: what the working is worked out on. */
const seriesA = (counts: { purchase?: string; conversion?: string } = {}): Json => ({
  id: "series_a",
  date: "2024-01-15",
  type: "recorded_round",
  series: { id: "series_a", name: "Series A Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "broad_based" },
  price_per_share: "1.20",
  purchases: [{ holder: "fund", amount: "3000000", ...(counts.purchase ? { shares: counts.purchase } : {}) }],
  conversions: [{ safe: "safe-1", ...(counts.conversion ? { shares: counts.conversion } : {}), series: "series_a" }],
  seniority: [["series_a"]],
});

/** Adds the Series A on the Ledger, its price and Fund F's purchase typed, its counts not yet. */
async function addSeriesA() {
  render(<App />);
  await openFile("small.json", fileOf(small));
  openTab("Ledger");
  choose(within(ledger()).getByLabelText("Type of event"), "A priced round, recorded from its closing papers");
  click("Add it at the end");
  // Its price is the first thing the engine asks for, named plainly (11j2c1), and with it everything else left to fill in
  // (11l3, item 2), by its field only once the field has been left.
  const price = within(last()).getByLabelText("Price per share ($)");
  expect(price.getAttribute("aria-invalid")).toBeNull();
  expect(last().querySelector(".rounds__problem")!.textContent).toMatch(/^Left to fill in: Series A Preferred's price per share, /);
  fireEvent.blur(price);
  expect(price.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(`${price.id}-error`)!.textContent).toBe("Series A Preferred's price per share can't be blank.");
  type(within(last()).getByLabelText("Date"), "2024-01-15");
  type(within(last()).getByLabelText("Price per share ($)"), "1.20");
  choose(within(last()).getAllByLabelText("Investor")[0]!, "Fund F");
  type(within(last()).getAllByLabelText("Amount ($)")[0]!, "3,000,000");
}

describe("a round as recorded, entered on the Ledger (L13)", () => {
  it("shows the working beside each count, never filled in, then saves the papers' counts as typed and pays on buildLedger's table", async () => {
    await addSeriesA();
    const [purchase, conversion] = within(last()).getAllByLabelText("Shares issued") as HTMLInputElement[];
    // The SAFE outstanding before it is listed to convert, its count blank for the papers.
    expect((within(last()).getByLabelText("SAFE or note") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Ivy Fund's SAFE, $500,000");
    const worked = workOutRecordedRound({ holders: small.holders, events: [...small.events, seriesA()] }, "series_a");
    expect(worked.notWorkedOut).toBeNull();
    expect(workedIn(purchase!)).toBe(worked.purchases[0]!.shares.toFixed());
    expect(workedIn(conversion!)).toBe(worked.conversions[0]!.shares.toFixed());
    expect(worked.purchases[0]!.shares.toFixed()).toBe("2500000");
    // Never filled in: each count waits for the papers, and the engine names it, once the field's been left (11l3, item 2).
    expect([purchase!.value, conversion!.value]).toEqual(["", ""]);
    fireEvent.blur(purchase!);
    expect(document.getElementById(`${purchase!.id}-error`)!.textContent).toBe("Fund F's shares issued in Series A Preferred can't be blank.");

    type(purchase!, "2,500,000");
    type(conversion!, worked.conversions[0]!.shares.toFixed());
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    const saved = await save();
    expect((saved.events as Json[]).at(-1)).toEqual(seriesA({ purchase: "2500000", conversion: worked.conversions[0]!.shares.toFixed() }));
    paysOnTheLedger(saved);
  });

  it("puts a count other than the working in \"Worth checking\", in the engine's words", async () => {
    await addSeriesA();
    const [purchase, conversion] = within(last()).getAllByLabelText("Shares issued") as HTMLInputElement[];
    type(purchase!, "2,600,000");
    type(conversion!, workedIn(conversion!)!);
    const saved = await save();
    const warnings = buildLedger(recordIn(saved)).flatMap((t) => t.warnings).filter((w) => w.code === "recorded_differs");
    expect(warnings.map((w) => w.subject)).toEqual(["series_a:fund"]);
    const listed = [...within(ledger()).getByRole("region", { name: "Worth checking" }).querySelectorAll(".worth-checking__list ul > li")].map((li) => li.firstChild!.textContent);
    expect(listed).toContain(withoutCodes(warnings[0]!.text));
  });
});

describe("a later closing, entered on the Ledger (L12)", () => {
  it("names its round, shows its purchase's working beside, and saves as typed, paying on buildLedger's table", async () => {
    await addSeriesA();
    const [purchase, conversion] = within(last()).getAllByLabelText("Shares issued") as HTMLInputElement[];
    type(purchase!, "2500000");
    type(conversion!, workedIn(conversion!)!);
    choose(within(ledger()).getByLabelText("Type of event"), "A later closing of a recorded round");
    click("Add it at the end");
    expect((within(last()).getByLabelText("Of the round") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Series A Preferred, event 3");
    expect(within(last()).getByRole("heading", { level: 3 }).textContent).toBe("4. Series A Preferred, a later closing");
    type(within(last()).getByLabelText("Date"), "2024-02-15");
    choose(within(last()).getByLabelText("Investor"), "Ana");
    type(within(last()).getByLabelText("Amount ($)"), "600,000");
    const shares = within(last()).getByLabelText("Shares issued") as HTMLInputElement;
    expect(workedIn(shares)).toBe("500000");
    expect(shares.value).toBe("");
    type(shares, "500,000");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    const saved = await save();
    expect((saved.events as Json[]).at(-1)).toEqual({ id: "later_closing", date: "2024-02-15", type: "later_closing", round: "series_a", purchases: [{ holder: "ana", amount: "600000", shares: "500000" }] });
    expect(workOutRecordedRound(recordIn(saved), "later_closing").purchases.find((p) => p.event === "later_closing")!.shares.toFixed()).toBe("500000");
    paysOnTheLedger(saved);
  });
});

describe("Quillfern's two recorded rounds, opened from their Edit (L13)", () => {
  it("save byte for byte with every field retyped as it was, numbers the file gave as numbers kept (P9)", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    const text = fileOf(l, "Quillfern Labs, Inc.");
    render(<App />);
    await openFile("quillfern.json", text);
    openTab("Ledger");
    for (const title of [/^7\. Seed Preferred, recorded as issued$/, /^15\. Series A Preferred, recorded as issued$/]) {
      fireEvent.click(within(card(title)).getByRole("button", { name: /^Edit / }));
      const form = card(title).querySelector<HTMLElement>(".event-form")!;
      const fields = [...form.querySelectorAll<HTMLInputElement>("input:not([type=checkbox]):not([type=radio])")].filter((f) => f.value !== "");
      expect(fields.length).toBeGreaterThan(5);
      for (const field of fields) {
        const was = field.value;
        type(field, "");
        type(field, was);
      }
      // Its worked-out shares are beside, its own as recorded in the field.
      expect((within(card(title)).getAllByLabelText("Shares issued")[0] as HTMLInputElement).value).not.toBe("");
    }
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    const saved = await save();
    expect(JSON.stringify(saved.events)).toBe(JSON.stringify(l.events));
    expect(JSON.stringify(recordIn(saved))).toBe(JSON.stringify(recordIn(JSON.parse(text) as Json)));
  });

  it("shows the Seed's working beside its counts: Seed Fund T's 2,500,000 at $1.20, the SAFE's at its own price", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    render(<App />);
    await openFile("quillfern.json", fileOf(l, "Quillfern Labs, Inc."));
    openTab("Ledger");
    fireEvent.click(within(card(/^7\. Seed Preferred/)).getByRole("button", { name: /^Edit / }));
    const worked = workOutRecordedRound(l, "seed");
    const [purchase, conversion] = within(card(/^7\. Seed Preferred/)).getAllByLabelText("Shares issued");
    expect(workedIn(purchase!)).toBe(worked.purchases[0]!.shares.toFixed());
    expect(workedIn(conversion!)).toBe(worked.conversions[0]!.shares.toFixed());
    expect(worked.purchases[0]!.shares.toFixed()).toBe("2500000");
  });
});

describe("Payouts names the part a problem is in (from the 11j2b2 review)", () => {
  it("says it's Modeling's trial events when a trial round has one", () => {
    render(<App />);
    openTab("Rounds");
    click("Add a round");
    openTab("Payouts");
    // 11l3, item 2: a new round's blanks are what's left to finish, every one named.
    expect(screen.getByText(/^Modeling's trial events aren't finished, so these payouts are from before your last change\.$/).closest(".notice")!.textContent).toContain(
      "Left to fill in: investor 1, investor 1's investment in Series C Preferred and Series C Preferred's pre-money valuation.",
    );
    // A problem that isn't a blank says so, and where.
    openTab("Rounds");
    const investor = within(rounds()).getByLabelText("Investor");
    fireEvent.change(investor, { target: { value: (within(investor).getAllByRole("option")[1] as HTMLOptionElement).value } });
    type(within(rounds()).getByLabelText("Amount ($)"), "1M");
    type(within(rounds()).getByLabelText("Pre-money valuation ($)"), "a lot");
    openTab("Payouts");
    expect(screen.getByText(/^Your last change to Modeling's trial events has a problem, so these payouts are from before it\.$/)).toBeTruthy();
  });
});
