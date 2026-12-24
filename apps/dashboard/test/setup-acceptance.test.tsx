// The guided setup's acceptance test (11k2; notes/plan-2.0.md, section 6, 11k): Quillfern's papers, entered step by
// step through all eight steps, give ledger-01's 18 tables and its two warnings. Then step 8's table against
// ledgerAsOf at a fixed date, the plan's reserve's words and title (from the 11k1c review), and privacy.
//
// **The tables are compared by name.** A round entered on the page gets a series id the page makes ("series_a"), and
// Quillfern's ledger names its seed "seed"; a SAFE's id is the page's too. The founder types neither. So each table is
// compared by what a founder reads: each holder's shares in each class, by their names; each class and its terms; how
// the series rank; the unissued pool; and each SAFE and note outstanding. Lots are the certificate and grant numbers
// typed, as Quillfern's papers give them. The warnings are compared by their event's place, their code and their words.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger, ledgerAsOf } from "spillpoint";
import type { CapTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { ledger, openTab } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
/** A lot, SAFE or note picked by its id, from those the form lists as open before the event. */
const pick = (select: HTMLElement, value: string) => {
  type(select, value);
  expect((select as HTMLSelectElement).value).toBe(value);
};
const cases = resolve(import.meta.dirname, "../../../cases");
const quillfern = () => {
  const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
  return l;
};
const recordIn = (f: Json) => ({ ...(f.company ? { company: f.company } : {}), holders: f.holders, ...(f.plan ? { plan: f.plan } : {}), events: f.events });
const plainOf = (v: unknown) => JSON.parse(JSON.stringify(v, (_, x) => (x && typeof x === "object" && "d" in x && "e" in x ? x.toString() : x)));

/** A cap table as a founder reads it, by names: what's compared with ledger-01's (above). */
function byName(ct: CapTable) {
  const holder = (id: string) => ct.holders.find((h) => h.id === id)?.name ?? id;
  const security = (id: string) => ct.securities.find((s) => s.id === id)?.name ?? id;
  return plainOf({
    holders: ct.holders.map((h) => h.name).sort(),
    securities: ct.securities
      .map(({ id: _id, ...s }) => ({ ...s, ...("underlying" in s && typeof s.underlying === "string" ? { underlying: security(s.underlying) } : {}) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    positions: ct.positions.map((p) => [holder(p.holder), security(p.security), p.shares.toString()]).sort(),
    unissuedPool: ct.unissuedPool,
    seniority: ct.seniority.map((tier) => tier.map(security).sort()),
    safes: (ct.unconvertedSafes ?? []).map(({ id: _id, holder: h, ...f }) => ({ ...f, holder: holder(h) })),
    notes: (ct.unconvertedNotes ?? []).map(({ id: _id, holder: h, ...n }) => ({ ...n, holder: holder(h) })),
  });
}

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
  click("Save");
  return JSON.parse(await downloads.at(-1)!.text()) as Json;
};

// ---------- getting around the setup ----------

const setupEl = () => ledger().querySelector<HTMLElement>(".setup")!;
const inSetup = () => within(setupEl());
const step = () => document.getElementById("setup-step-heading")!.textContent;
const onward = () => fireEvent.click(inSetup().getByRole("button", { name: /^(Next step|Skip for now)$/ }));
/** Adds holders on the step's Holders card, by name. */
function addHolders(...names: string[]) {
  const card = within(within(setupEl()).getByRole("region", { name: "Holders" }));
  for (const name of names) {
    fireEvent.click(card.getByRole("button", { name: "Add a holder" }));
    type(card.getAllByLabelText("Holder name").at(-1)!, name);
  }
}
/** Adds an event with the step's button: the newest event's form, which stays the same as its date places it. */
function add(label: string): HTMLElement {
  fireEvent.click(inSetup().getByRole("button", { name: label }));
  const cards = [...setupEl().querySelectorAll<HTMLElement>(".setup__event")];
  const n = (el: HTMLElement) => Number(el.id.replace(/\D/g, ""));
  return cards.reduce((a, b) => (n(a) > n(b) ? a : b));
}
const field = (card: HTMLElement, label: string, n = 0) => within(card).getAllByLabelText(label)[n]!;
/** One grant line, the event's `n`th: its holder, options, strike, grant number and expiry. */
function grant(card: HTMLElement, n: number, holder: string, options: string, strike: string, lot: string, expires: string) {
  if (n > 0) fireEvent.click(within(card).getByRole("button", { name: "Add a grant" }));
  choose(field(card, "Holder", n), holder);
  type(field(card, "Options", n), options);
  type(field(card, "Strike ($ a share)", n), strike);
  type(field(card, "Lot (grant number)", n), lot);
  type(field(card, "Expires", n), expires);
}

describe("the acceptance test: Quillfern's papers, step by step through all eight steps", () => {
  it(
    "gives ledger-01's 18 tables and its two warnings, its review the table as of a date, and sends nothing anywhere",
    async () => {
      const sent: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
      vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
        sent.push(String(url));
      });
      const address = window.location.href;
      render(<App />);
      click("Start from your company's papers");

      // Step 1: the certificate of incorporation.
      expect(step()).toBe("Step 1 of 8: The company");
      type(inSetup().getByLabelText("Legal name"), "Quillfern Labs, Inc.");
      type(inSetup().getByLabelText("State of incorporation"), "Delaware");
      type(inSetup().getByLabelText("Date of incorporation"), "2021-01-15");
      type(inSetup().getByLabelText("Par value ($ a share)"), "0.00001");
      fireEvent.click(inSetup().getByRole("button", { name: "Add a class" }));
      // 11l3, item 1: a new row's class starts unchosen.
      choose(inSetup().getByLabelText("Class"), "Common Stock");
      type(inSetup().getByLabelText("Shares authorized"), "30,000,000");
      onward();

      // Step 2: the founders' stock purchase agreements, and Employee C's.
      expect(step()).toBe("Step 2 of 8: Founders' stock");
      addHolders("Founder A", "Founder B", "Employee C");
      const founders = add("Add a founder's stock");
      type(field(founders, "Date"), "2021-01-15");
      // 11l3, item 1: its holder starts unchosen.
      choose(field(founders, "Holder"), "Founder A");
      type(field(founders, "Shares"), "3,000,000");
      type(field(founders, "Lot (certificate number)"), "cs-a1");
      fireEvent.click(within(founders).getByRole("button", { name: "Add a holder" }));
      choose(field(founders, "Holder", 1), "Founder B");
      type(field(founders, "Shares", 1), "2,000,000");
      type(field(founders, "Lot (certificate number)", 1), "cs-b1");
      const employeeC = add("Add a founder's stock");
      type(field(employeeC, "Date"), "2021-03-01");
      choose(field(employeeC, "Holder"), "Employee C");
      type(field(employeeC, "Shares"), "400,000");
      type(field(employeeC, "Lot (certificate number)"), "cs-c1");
      onward();

      // Step 3: the plan, and its adoption.
      expect(step()).toBe("Step 3 of 8: The equity plan");
      type(inSetup().getByLabelText("Name"), "2021 Stock Plan");
      fireEvent.click(inSetup().getByLabelText("Yes, they go back to the plan"));
      const adopted = add("Add the plan's adoption");
      expect(within(adopted).getByRole("heading", { level: 4 }).textContent).toBe("Plan adopted");
      type(field(adopted, "Date"), "2021-10-01");
      type(field(adopted, "Shares the plan reserves, in all"), "1,000,000");
      onward();

      // Step 4: the grants, and what became of them, entered out of date order and placed by date.
      expect(step()).toBe("Step 4 of 8: Grants, and what became of them");
      addHolders("Employee D", "Employee E", "Employee F");
      const first = add("Add grants");
      type(field(first, "Date"), "2021-10-01");
      grant(first, 0, "Employee C", "100,000", "0.1", "opt-c1", "2031-10-01");
      grant(first, 1, "Employee D", "200,000", "0.1", "opt-d1", "2031-10-01");
      grant(first, 2, "Employee E", "150,000", "0.1", "opt-e1", "2031-10-01");
      const d2 = add("Add grants");
      type(field(d2, "Date"), "2022-11-15");
      grant(d2, 0, "Employee D", "300,000", "0.4", "opt-d2", "2032-11-15");
      const cancelE1 = add("Add a cancellation, expiry or forfeiture");
      type(field(cancelE1, "Date"), "2023-03-01");
      pick(field(cancelE1, "Grant or warrant"), "opt-e1");
      type(field(cancelE1, "Shares cancelled"), "100,000");
      const exerciseE1 = add("Add an exercise");
      type(field(exerciseE1, "Date"), "2023-04-15");
      pick(field(exerciseE1, "Grant or warrant exercised"), "opt-e1");
      type(field(exerciseE1, "Shares exercised"), "50,000");
      type(field(exerciseE1, "The stock's lot (certificate number)"), "cs-e1");
      const repriceD2 = add("Add a repricing");
      type(field(repriceD2, "Date"), "2023-06-01");
      pick(field(repriceD2, "Grant repriced"), "opt-d2");
      type(field(repriceD2, "New strike ($ a share)"), "0.25");
      const exerciseC1 = add("Add an exercise");
      type(field(exerciseC1, "Date"), "2024-02-01");
      pick(field(exerciseC1, "Grant or warrant exercised"), "opt-c1");
      type(field(exerciseC1, "Shares exercised"), "100,000");
      type(field(exerciseC1, "The stock's lot (certificate number)"), "cs-c2");
      const third = add("Add grants");
      type(field(third, "Date"), "2024-08-01");
      grant(third, 0, "Employee C", "400,000", "0.25", "opt-c3", "2034-08-01");
      grant(third, 1, "Employee F", "120,000", "0.25", "opt-f1", "2034-08-01");
      const cancelF1 = add("Add a cancellation, expiry or forfeiture");
      type(field(cancelF1, "Date"), "2025-01-31");
      pick(field(cancelF1, "Grant or warrant"), "opt-f1");
      type(field(cancelF1, "Shares cancelled"), "120,000");
      onward();

      // Step 5: the SAFE.
      expect(step()).toBe("Step 5 of 8: SAFEs and notes");
      addHolders("Angel S");
      const safe = add("Add SAFEs");
      type(field(safe, "Date"), "2022-02-01");
      choose(field(safe, "Holder"), "Angel S");
      type(field(safe, "Amount ($)"), "250,000");
      choose(field(safe, "Cap"), "No cap: it converts at its discount");
      type(field(safe, "Discount (%)"), "20");
      onward();

      // Step 6: the Seed and the Series A, as recorded, each count typed from the papers.
      expect(step()).toBe("Step 6 of 8: Priced rounds");
      addHolders("Seed Fund T", "Fund U");
      const seed = add("Add a priced round, from its closing papers");
      type(field(seed, "Date"), "2022-08-01");
      type(field(seed, "Name"), "Seed Preferred");
      choose(field(seed, "Anti-dilution"), "None");
      type(field(seed, "Shares authorized"), "4,000,000");
      type(field(seed, "Price per share ($)"), "1.2");
      choose(field(seed, "Investor"), "Seed Fund T");
      type(field(seed, "Amount ($)"), "3,000,000");
      type(field(seed, "Shares issued", 0), "2,500,000");
      type(field(seed, "Lot (certificate number)", 0), "ps-t1");
      // Angel S's SAFE, outstanding before it, is listed to convert.
      expect((field(seed, "SAFE or note") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Angel S's SAFE, $250,000");
      type(field(seed, "Shares issued", 1), "260,416");
      type(field(seed, "Lot (certificate number)", 1), "ps-s1");
      type(field(seed, "The plan's new total, if the round changes it"), "2,000,000");
      const seriesA = add("Add a priced round, from its closing papers");
      type(field(seriesA, "Date"), "2024-05-01");
      type(field(seriesA, "Name"), "Series A Preferred");
      choose(field(seriesA, "Participation"), "Participating up to a cap, then converting if that pays more");
      type(field(seriesA, "Cap (× the issue price, preference included)"), "2.5");
      choose(field(seriesA, "Anti-dilution"), "None");
      type(field(seriesA, "Shares authorized"), "5,000,000");
      choose(field(seriesA, "How it ranks against the earlier series"), "Senior to every earlier series");
      type(field(seriesA, "Price per share ($)"), "1");
      choose(field(seriesA, "Investor"), "Fund U");
      type(field(seriesA, "Amount ($)"), "3,000,000");
      type(field(seriesA, "Shares issued"), "3,000,000");
      type(field(seriesA, "Lot (certificate number)"), "pa-u1");
      fireEvent.click(within(seriesA).getByRole("button", { name: "Add a purchase" }));
      choose(field(seriesA, "Investor", 1), "Seed Fund T");
      type(field(seriesA, "Amount ($)", 1), "500,000");
      type(field(seriesA, "Shares issued", 1), "500,000");
      type(field(seriesA, "Lot (certificate number)", 1), "pa-t1");
      type(field(seriesA, "The plan's new total, if the round changes it"), "3,000,000");
      type(field(seriesA, "Seed Preferred's conversion price ($)"), "1");
      onward();

      // Step 7: everything since, the split first, placed by its date before the plan.
      expect(step()).toBe("Step 7 of 8: Everything since");
      addHolders("Trust V");
      const split = add("Add a stock split");
      type(field(split, "Date"), "2021-09-01");
      // 11l3, item 1: its class starts unchosen.
      choose(field(split, "Class split"), "Common Stock");
      type(field(split, "New shares for each share"), "2");
      const transferAV = add("Add a transfer");
      type(field(transferAV, "Date"), "2023-09-01");
      pick(field(transferAV, "From the lot"), "cs-a1");
      type(field(transferAV, "Shares moved"), "500,000");
      choose(field(transferAV, "To"), "Trust V");
      type(field(transferAV, "Their new lot (certificate number)"), "cs-v1");
      const repurchase = add("Add a repurchase");
      type(field(repurchase, "Date"), "2023-12-01");
      pick(field(repurchase, "Stock repurchased"), "cs-c1");
      type(field(repurchase, "Shares repurchased"), "200,000");
      const transferTU = add("Add a transfer");
      type(field(transferTU, "Date"), "2025-03-01");
      pick(field(transferTU, "From the lot"), "ps-t1");
      type(field(transferTU, "Shares moved"), "300,000");
      choose(field(transferTU, "To"), "Fund U");
      type(field(transferTU, "Their new lot (certificate number)"), "ps-u1");
      expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
      onward();

      // Step 8: the review, the table as of a fixed date, against ledgerAsOf on Quillfern's ledger.
      expect(step()).toBe("Step 8 of 8: Review");
      type(inSetup().getByLabelText("As of"), "2025-12-31");
      const asOf = ledgerAsOf(quillfern(), "2025-12-31").capTable;
      const count = (n: { toFixed: (p: number) => string }) => n.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      const review = setupEl().querySelector<HTMLElement>(".setup__as-of")!;
      expect(review.querySelector("h4")!.textContent).toBe("The cap table as of Dec 31, 2025, after event 18, Transferred");
      // 11l1: the Table's own table, a row per holder and a column per class of stock, then the options, all by name.
      const holders = review.querySelector<HTMLTableElement>(".as-of__holders")!;
      const head = [...holders.querySelectorAll("thead th")].map((c) => c.textContent);
      const stock = asOf.securities.filter((s) => s.kind === "common" || s.kind === "preferred");
      expect(head).toEqual(["Holder", ...stock.map((s) => s.name), "Options", "Outstanding", "Fully diluted"]);
      const kind = (id: string) => asOf.securities.find((s) => s.id === id)!.kind;
      const cell = (holder: string, test: (security: string) => boolean) => {
        const n = asOf.positions.filter((p) => p.holder === holder && test(p.security)).reduce((a, p) => a + p.shares.toNumber(), 0);
        return n === 0 ? "" : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      };
      const rows = [...holders.querySelectorAll("tbody tr")].map((tr) => [...tr.children].slice(0, stock.length + 2).map((c) => c.textContent));
      const holding = asOf.holders.filter((h) => asOf.positions.some((p) => p.holder === h.id));
      expect(rows).toEqual([
        ...holding.map((h) => [h.name, ...stock.map((s) => cell(h.id, (id) => id === s.id)), cell(h.id, (id) => kind(id) === "option")]),
        ["Unissued option pool", ...stock.map(() => ""), count(asOf.unissuedPool)],
      ]);
      // "Worth checking" in the review: Quillfern's two warnings, in the engine's words.
      const worth = within(setupEl()).getByRole("region", { name: "Worth checking" });
      expect(worth.querySelectorAll(".worth-checking__list ul > li")).toHaveLength(2);

      // Saved: ledger-01's 18 tables and its two warnings, by name.
      const saved = await save();
      const ours = buildLedger(recordIn(saved));
      const theirs = buildLedger(quillfern());
      expect(ours).toHaveLength(18);
      expect(ours.map((t) => byName(t.capTable))).toEqual(theirs.map((t) => byName(t.capTable)));
      const warnings = (tables: typeof ours) => tables.flatMap((t, i) => t.warnings.map((w) => [i + 1, w.code, w.text]));
      expect(warnings(ours)).toEqual(warnings(theirs));
      expect(warnings(ours)).toHaveLength(2);
      // Each event's date and type, in order, as Quillfern's papers give them.
      expect((saved.events as Json[]).map((e) => [e.date, e.type])).toEqual((quillfern().events as Json[]).map((e) => [e.date, e.type]));

      // Privacy: every step's fields, and nothing sent anywhere, in the address or in browser storage.
      expect(sent).toEqual([]);
      expect(window.location.href).toBe(address);
      expect([window.location.search, window.location.hash]).toEqual(["", ""]);
      expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
    },
    120_000,
  );
});

describe("the plan's reserve, from the 11k1c review", () => {
  // 11n2, item 3: the plan's name, its question and its shares are blanks, listed as what's left to finish (11l3, item 2).
  const LEFT = "the plan's name, whether cancelled grants go back to the pool and the plan's shares";

  it("lists what the plan needs as left to fill in, on Millrace's option pool recorded, and in step 3: no alert before anything's typed", () => {
    render(<App />);
    openTab("Ledger");
    fireEvent.click(within(within(ledger()).getByRole("heading", { level: 3, name: /^4\. Option pool created$/ }).closest("li")!).getByRole("button", { name: "Record Option pool created from its papers" }));
    const pool = within(ledger()).getByRole("heading", { level: 3, name: /^4\. Plan adopted$/ }).closest("li")!;
    expect(within(pool).queryByRole("alert")).toBeNull();
    expect(within(pool).getByRole("status").textContent).toBe(`Left to fill in: ${LEFT}. Until then, the payouts are from before this change.`);
    // The plan's name, above the plan's reserve's own fields, is a blank: it says so once it's been left, not before.
    const nameField = within(pool).getByLabelText("Name");
    expect(document.getElementById(`${nameField.id}-error`)).toBeNull();
    fireEvent.blur(nameField);
    expect(document.getElementById(`${nameField.id}-error`)!.textContent).toBe("The plan's name can't be blank.");
    // Named, the plan's still to finish: its question and its shares.
    fireEvent.change(nameField, { target: { value: "2019 Stock Plan" } });
    expect(within(pool).getByRole("status").textContent).toBe("Left to fill in: whether cancelled grants go back to the pool and the plan's shares. Until then, the payouts are from before this change.");
    openTab("Payouts");
    expect(screen.getByText(/The record, on the Ledger, isn't finished/).closest("div")!.textContent).toContain(
      "Left to fill in: whether cancelled grants go back to the pool and the plan's shares.",
    );

    click("Start from your company's papers");
    fireEvent.click(inSetup().getByRole("button", { name: "3. The equity plan" }));
    const adoption = add("Add the plan's adoption");
    expect(within(adoption).queryByRole("alert")).toBeNull();
    expect(within(adoption).getByRole("status").textContent).toBe(`Left to fill in: ${LEFT}. Until then, the payouts are from before this change.`);
  });

  it("titles the first plan's reserve \"Plan adopted\", and a later one as before", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), {
      target: { files: [new File([JSON.stringify({ format: "spillpoint", version: 8, name: "Quillfern", ...quillfern(), modeling: { from: { after_event: "transfer_t_u" }, holders: [], rounds: [], range: ["0", "100000000"] } })], "q.json")] },
    });
    await screen.findByText("Opened q.json.");
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), "The plan's reserve increased");
    click("Add it at the end");
    const titles = [...ledger().querySelectorAll(".rounds__event h3")].map((h) => h.textContent);
    expect([titles[3], titles[18]]).toEqual(["4. Plan adopted", "19. Plan reserve increased"]);
  });
});
