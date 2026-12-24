// "Record it from its papers" (11j2c2; notes/plan-2.0.md, section 3; Jordan, answer 1 to 11j0; P10), and the record
// retyped as it was (P9), clicked through in a simulated browser.
//
// - **A trial round recorded:** on the Ledger as a round as recorded, what isn't a number filled in, every number
//   blank with the trial's beside it, its counts with spillpoint's working; the trial out of Modeling, Rounds saying
//   so, and the payouts counting the round once, the record's, when its numbers are typed.
// - **A trial SAFE recorded:** its holder and kind filled in, its amount, cap and discount blank with the trial's beside.
// - **On a cap table imported or entered directly:** the table becomes the record's starting table, the event after it.
// - **The Ledger's note** while Modeling has trial events.
// - **Millrace's and Quillfern's events,** every field retyped as it was, saved byte for byte (P9, from the 11j2c1 review).
// - **Privacy:** recording a trial sends nothing anywhere.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger, workOutRecordedRound } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { ledger, openTab, rounds } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
/** 11l3, item 1: a new row's holder starts on "Choose one"; this picks the first holder listed, as it once started on. */
const chooseFirst = (select: HTMLElement) => type(select, (within(select).getAllByRole("option")[1] as HTMLOptionElement).value);
const panel = () => document.querySelector<HTMLElement>("[data-tab]:not([hidden])")!;
const card = (title: RegExp) => within(panel()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const titles = () => within(panel()).queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const last = () => within(panel()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;
const headline = () => {
  openTab("Payouts");
  return screen.getByRole("heading", { level: 1 }).textContent;
};
const cases = resolve(import.meta.dirname, "../../../cases");
/** A field's hint: the working beside a count, and the trial's number beside a blank. */
const hint = (field: HTMLElement) => document.getElementById(`${field.id}-hint`)?.textContent ?? "";

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  vi.spyOn(window, "confirm").mockReturnValue(true);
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
const recordIn = (f: Json) => ({ ...(f.company ? { company: f.company } : {}), holders: f.holders, ...(f.plan ? { plan: f.plan } : {}), events: f.events });

/** A trial Series C on Millrace's record, after its Series B: a new investor, Fund Z, $20M at a $100M pre-money. */
function trySeriesC() {
  openTab("Rounds");
  click("Add a round");
  const holders = within(rounds()).getByRole("region", { name: "Holders" });
  click("Add a holder");
  type(within(holders).getAllByLabelText("Holder name").at(-1)!, "Fund Z");
  const round = card(/^1\. Series C Preferred, a priced round$/);
  type(within(round).getByLabelText("Date"), "2026-06-30");
  type(within(round).getByLabelText("Pre-money valuation ($)"), "100000000");
  choose(within(round).getByLabelText("Investor"), "Fund Z");
  type(within(round).getByLabelText("Amount ($)"), "20000000");
}

describe("a trial round, recorded from its papers", () => {
  it("goes on the Ledger with its numbers blank and the trial's beside, leaves Modeling, and is counted once", async () => {
    render(<App />);
    const recordAlone = headline();
    trySeriesC();
    const tried = headline();
    expect(tried).not.toBe(recordAlone);
    const trial = await save();
    const trialRound = ((trial.modeling as Json).rounds as Json[])[0]!;

    openTab("Rounds");
    fireEvent.click(within(card(/^1\. Series C Preferred/)).getByRole("button", { name: "Record Series C Preferred, a priced round from its papers" }));
    expect(window.confirm).toHaveBeenCalled();
    // Rounds: the trial is gone, and says where it is.
    expect(titles()).toEqual([]);
    const note = document.getElementById("recorded-from-trial")!;
    expect(note.textContent).toContain("Now on the Ledger: Series C Preferred, to record from the papers.");
    expect(note.textContent).toContain("It's no longer one of Modeling's trial events, so it isn't counted twice.");
    // Until its numbers are typed, the payouts are the record's alone: the round isn't counted at all, never twice.
    expect(headline()).toBe(recordAlone);

    openTab("Rounds");
    fireEvent.click(within(document.getElementById("recorded-from-trial")!).getByRole("button", { name: "Go to it on the Ledger" }));
    const round = card(/^11\. Series C Preferred, recorded as issued$/);
    // What isn't a number, filled in: the series and its terms, its investor, Fund Z, now a holder of the record's.
    expect((within(round).getByLabelText("Name") as HTMLInputElement).value).toBe("Series C Preferred");
    expect((within(round).getByLabelText("Preference (× the issue price)") as HTMLInputElement).value).toBe("1");
    expect((within(round).getByLabelText("Investor") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Fund Z");
    // Every number blank, the trial's beside it.
    const date = within(round).getByLabelText("Date") as HTMLInputElement;
    const price = within(round).getByLabelText("Price per share ($)") as HTMLInputElement;
    const amount = within(round).getByLabelText("Amount ($)") as HTMLInputElement;
    const shares = within(round).getByLabelText("Shares issued") as HTMLInputElement;
    expect([date.value, price.value, amount.value, shares.value]).toEqual(["", "", "", ""]);
    expect(hint(date)).toContain("In Modeling: Jun 30, 2026");
    expect(hint(amount)).toBe("In Modeling: $20,000,000");
    const trialPrice = /In Modeling: \$([\d.]+)/.exec(hint(price))![1]!;
    expect(hint(within(round).getByLabelText("Name"))).not.toContain("In Modeling");

    // Typed from the papers: the round as the trial had it.
    type(date, "2026-06-30");
    type(price, trialPrice);
    type(amount, "20,000,000");
    const worked = /spillpoint works out ([\d,]+)/.exec(hint(shares))![1]!;
    type(shares, worked);
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    const saved = await save();
    // Counted once: Modeling has no trial events, and starts after the recorded round.
    expect(saved.modeling).toMatchObject({ from: { after_event: "series_c" }, rounds: [], holders: [] });
    expect((saved.events as Json[]).filter((e) => e.type === "recorded_round" || e.type === "priced_round").map((e) => e.id)).toEqual(["seed", "series_a", "series_b", "series_c"]);
    const recorded = (saved.events as Json[]).at(-1)!;
    expect(recorded).toEqual({
      id: "series_c", date: "2026-06-30", type: "recorded_round", series: (trialRound.series as Json), price_per_share: trialPrice,
      purchases: [{ holder: "fund_z", amount: "20000000", shares: worked.replace(/,/g, "") }], conversions: [], seniority: trialRound.seniority,
    });
    expect((saved.holders as Json[]).at(-1)).toEqual({ id: "fund_z", name: "Fund Z" });
    // Fund Z's Series C in the payouts is the recorded count, once.
    const table = buildLedger(recordIn(saved)).at(-1)!.capTable;
    expect(table.positions.filter((p) => p.holder === "fund_z").map((p) => [p.security, p.shares.toFixed()])).toEqual([["series_c", worked.replace(/,/g, "")]]);
    expect(headline()).toBe(tried);
  });

  it("lists the record's SAFEs it converts, each count with the working beside it", async () => {
    const small = {
      holders: [{ id: "ana", name: "Ana" }, { id: "ivy", name: "Ivy Fund" }],
      events: [
        { id: "founding", date: "2023-01-02", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "ana", shares: "10000000" }] },
        { id: "safe", date: "2023-03-01", type: "safes", safes: [{ id: "safe-1", holder: "ivy", purchase_amount: "500000", post_money_cap: "10000000" }] },
      ],
    };
    render(<App />);
    await openFile("small.json", JSON.stringify({ format: "spillpoint", version: 8, name: "Small Co", ...small, modeling: { from: { after_event: "safe" }, holders: [], rounds: [], range: ["0", "50000000"] } }));
    openTab("Rounds");
    click("Add a round");
    const round = card(/^1\. Series A Preferred, a priced round$/);
    type(within(round).getByLabelText("Date"), "2024-01-15");
    type(within(round).getByLabelText("Pre-money valuation ($)"), "12000000");
    choose(within(round).getByLabelText("Investor"), "Ana");
    type(within(round).getByLabelText("Amount ($)"), "3000000");
    fireEvent.click(within(round).getByRole("button", { name: /^Record .* from its papers$/ }));
    openTab("Ledger");
    const recorded = card(/^3\. Series A Preferred, recorded as issued$/);
    fireEvent.click(within(recorded).getByRole("button", { name: /^Edit / }));
    expect((within(card(/^3\. /)).getByLabelText("SAFE or note") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Ivy Fund's SAFE, $500,000");
    // With the price typed from the papers, its counts' working shows: the same as workOutRecordedRound's.
    const price = /In Modeling: \$([\d.]+)/.exec(hint(within(card(/^3\. /)).getByLabelText("Price per share ($)")))![1]!;
    type(within(card(/^3\. /)).getByLabelText("Price per share ($)"), price);
    type(within(card(/^3\. /)).getByLabelText("Amount ($)"), "3000000");
    const [purchase, conversion] = within(card(/^3\. /)).getAllByLabelText("Shares issued");
    const ledgerSoFar = { holders: small.holders, events: [...small.events, { id: "series_a", date: null, type: "recorded_round", series: { id: "series_a", name: "Series A Preferred", kind: "preferred", preference_multiple: "1", participation: "non_participating", cap_multiple: null, anti_dilution: "broad_based" }, price_per_share: price, purchases: [{ holder: "ana", amount: "3000000" }], conversions: [{ safe: "safe-1", series: "series_a" }], seniority: [["series_a"]] }] };
    const worked = workOutRecordedRound(ledgerSoFar, "series_a");
    expect(hint(purchase!)).toContain(`spillpoint works out ${Number(worked.purchases[0]!.shares.toFixed()).toLocaleString("en-US")}`);
    expect(hint(conversion!)).toContain(`spillpoint works out ${Number(worked.conversions[0]!.shares.toFixed()).toLocaleString("en-US")}`);
    expect([(purchase as HTMLInputElement).value, (conversion as HTMLInputElement).value]).toEqual(["", ""]);
  });
});

describe("a trial SAFE, recorded from its papers", () => {
  it("fills in its holder and kind, and leaves its amount, cap and discount blank with the trial's beside each", async () => {
    render(<App />);
    openTab("Rounds");
    click("Try it");
    const safe = card(/^1\. A SAFE$/);
    type(within(safe).getByLabelText("Date"), "2026-03-01");
    choose(within(safe).getByLabelText("Holder"), "Cobalt Family Office LLC");
    type(within(safe).getByLabelText("Amount ($)"), "750000");
    choose(within(safe).getByLabelText("Cap"), "No cap: it converts at its discount");
    choose(within(safe).getByLabelText("Cap"), "A post-money valuation cap");
    type(within(safe).getByLabelText("Valuation cap ($)"), "60000000");
    type(within(safe).getByLabelText("Discount (%)"), "20");
    fireEvent.click(within(safe).getByRole("button", { name: "Record a SAFE from its papers" }));
    expect(titles()).toEqual([]);
    expect(document.getElementById("recorded-from-trial")!.textContent).toContain("Now on the Ledger: a SAFE, to record from the papers.");

    openTab("Ledger");
    fireEvent.click(within(card(/^11\. A SAFE$/)).getByRole("button", { name: "Edit A SAFE" }));
    const recorded = card(/^11\. A SAFE$/);
    expect((within(recorded).getByLabelText("Holder") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Cobalt Family Office LLC");
    expect((within(recorded).getByLabelText("Cap") as HTMLSelectElement).value).toBe("post");
    const fields = ["Date", "Amount ($)", "Valuation cap ($)", "Discount (%)"].map((l) => within(recorded).getByLabelText(l) as HTMLInputElement);
    expect(fields.map((f) => f.value)).toEqual(["", "", "", ""]);
    expect(fields.map((f) => hint(f).replace(/^.*In Modeling: /, ""))).toEqual(["Mar 1, 2026", "$750,000", "$60,000,000", "20%"]);
    // Typed from the papers, it saves as a SAFE of the record's; Modeling has none.
    type(fields[0]!, "2026-03-01");
    type(fields[1]!, "750000");
    type(fields[2]!, "60000000");
    type(fields[3]!, "20");
    const saved = await save();
    expect((saved.events as Json[]).at(-1)).toEqual({ id: "safes", date: "2026-03-01", type: "safes", safes: [{ id: "safes_1", holder: "cobalt", purchase_amount: "750000", discount: "0.2", post_money_cap: "60000000" }] });
    expect((saved.modeling as Json).rounds).toEqual([]);
  });

  it("on a cap table entered directly, makes the table the record's start, the SAFE after it", async () => {
    render(<App />);
    choose(screen.getByLabelText("Start from"), "Simple example: one series, capped participation (fictional)");
    openTab("Rounds");
    click("Try it");
    const safe = card(/^1\. A SAFE$/);
    type(within(safe).getByLabelText("Amount ($)"), "500000");
    type(within(safe).getByLabelText("Valuation cap ($)"), "20000000");
    fireEvent.click(within(safe).getByRole("button", { name: "Record a SAFE from its papers" }));
    openTab("Ledger");
    expect([...ledger().querySelectorAll(".rounds__event h3")].map((h) => h.textContent)).toEqual(["1. The cap table it starts from", "2. A SAFE"]);
  });
});

describe("the Ledger's note while Modeling has trial events", () => {
  it("names them, and says to record one from its trial", () => {
    render(<App />);
    openTab("Ledger");
    expect(within(ledger()).queryByText(/Modeling has/)).toBeNull();
    trySeriesC();
    openTab("Ledger");
    const note = ledger().querySelector(".rounds__trial-note")!;
    expect(note.textContent).toBe(
      "Modeling has a trial event: Series C Preferred. If what you're adding is one of them, record it from its trial instead, with \"Record it from its papers\" on Modeling's Rounds, so it isn't entered twice.",
    );
    fireEvent.click(within(note as HTMLElement).getByRole("button", { name: "Modeling's Rounds" }));
    expect(titles()).toEqual(["The record's cap table", "1. Series C Preferred, a priced round"]);
  });
});

describe("the record, every field retyped as it was (P9, from the 11j2c1 review)", () => {
  // Each field is blanked and retyped, and each change builds the record's ledger again: Quillfern's 95 fields take
  // about 12 seconds alone, Millrace's about 5, and longer on CI's runner beside the other test files. Their own
  // timeout, not the suite's 20 seconds; what they check is unchanged.
  const RETYPE_TIMEOUT = 120_000;

  /** Opens every event's form on the Ledger and retypes each field that has a value, clearing it first. */
  function retypeEvery() {
    openTab("Ledger");
    for (const edit of ledger().querySelectorAll<HTMLButtonElement>("button.rounds__edit")) fireEvent.click(edit);
    const inputs = [...ledger().querySelectorAll<HTMLInputElement>(".rounds__event .event-form input:not([type=checkbox]):not([type=radio])")].filter((f) => f.value !== "");
    expect(inputs.length).toBeGreaterThan(20);
    for (const field of inputs) {
      const was = field.value;
      type(field, "");
      type(field, was);
    }
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
  }

  it("saves Millrace's events byte for byte", async () => {
    render(<App />);
    const before = await savedText();
    retypeEvery();
    const after = JSON.parse(await savedText()) as Json;
    expect(JSON.stringify(after.events)).toBe(JSON.stringify((JSON.parse(before) as Json).events));
    expect(JSON.stringify(after.holders)).toBe(JSON.stringify((JSON.parse(before) as Json).holders));
  }, RETYPE_TIMEOUT);

  it("saves Quillfern's ledger byte for byte", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    render(<App />);
    await openFile("quillfern.json", JSON.stringify({ format: "spillpoint", version: 8, name: "Quillfern", ...l, modeling: { from: { after_event: "transfer_t_u" }, holders: [], rounds: [], range: ["0", "100000000"] } }));
    retypeEvery();
    const after = await save();
    expect(JSON.stringify(recordIn(after))).toBe(JSON.stringify(recordIn(l)));
  }, RETYPE_TIMEOUT);
});

describe("recording a trial stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    trySeriesC();
    openTab("Rounds");
    fireEvent.click(within(card(/^1\. Series C Preferred/)).getByRole("button", { name: /^Record .* from its papers$/ }));
    fireEvent.click(within(document.getElementById("recorded-from-trial")!).getByRole("button", { name: "Go to it on the Ledger" }));
    const round = card(/^11\. Series C Preferred/);
    type(within(round).getByLabelText("Date"), "2026-06-30");
    type(within(round).getByLabelText("Price per share ($)"), "2.50");
    type(within(round).getByLabelText("Amount ($)"), "20000000");
    type(within(round).getByLabelText("Shares issued"), "8000000");
    const saved = await save();
    expect((saved.events as Json[]).at(-1)).toMatchObject({ type: "recorded_round", price_per_share: "2.50", purchases: [{ amount: "20000000", shares: "8000000" }] });
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
