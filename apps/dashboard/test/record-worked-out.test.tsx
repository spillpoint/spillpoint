// "Record it from its papers" on a round worked out from its terms that's already in the record (11k1b; ASSUMPTIONS
// P12), clicked through in a simulated browser, on Millrace's Series A.
//
// - **In place:** a round as recorded with the same id, date and place, so the events after it still name it.
// - **Filled in and blank:** its series, terms, ranking and investors filled in; every number blank, the worked-out one
//   beside it.
// - **Typed with the working:** every holder's shares the same as before, after it and at the end.
// - **Put back** while its numbers are blank: the file byte for byte as before.
// - **Not on a recorded round.**
// - **Privacy.**

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildLedger } from "spillpoint";
import type { CapTable } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { ledger, openTab } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const titles = () => [...ledger().querySelectorAll(".rounds__event h3")].map((h) => h.textContent);
const hint = (field: HTMLElement) => document.getElementById(`${field.id}-hint`)?.textContent ?? "";
const headline = () => {
  openTab("Payouts");
  const text = screen.getByRole("heading", { level: 1 }).textContent;
  openTab("Ledger");
  return text;
};
const cases = resolve(import.meta.dirname, "../../../cases");
/** Each holder's shares in each class, in a ledger table: what a round's record must keep. */
const positions = (ct: CapTable) => ct.positions.map((p) => [p.holder, p.security, p.shares.toFixed()]).sort();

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
const recordIn = (f: Json) => ({ holders: f.holders, events: f.events });

/** Millrace's Series A, recorded from its papers on the Ledger, its form open. */
function recordSeriesA() {
  openTab("Ledger");
  fireEvent.click(within(card(/^8\. Series A Preferred, a priced round$/)).getByRole("button", { name: "Record Series A Preferred, a priced round from its papers" }));
  expect(window.confirm).toHaveBeenCalled();
  return card(/^8\. Series A Preferred, recorded as issued$/);
}

describe("Millrace's Series A, recorded from its papers", () => {
  it("stays in place, its terms and investors filled in, every number blank with the worked-out one beside it", async () => {
    render(<App />);
    const before = await save();
    const recordBefore = headline();
    const round = recordSeriesA();
    // In place: the same id, date and place, so the events after it still name it.
    expect(titles()).toEqual([
      "1. Common Stock issued", "2. Common Stock issued", "3. SAFEs", "4. Option pool created", "5. Options granted", "6. Seed Preferred, a priced round",
      "7. Options granted", "8. Series A Preferred, recorded as issued", "9. Options granted", "10. Series B Preferred, a priced round",
    ]);
    expect((within(round).getByLabelText("Date") as HTMLInputElement).value).toBe("2023-09-30");
    // Filled in: its series and terms, and its investors.
    expect((within(round).getByLabelText("Name") as HTMLInputElement).value).toBe("Series A Preferred");
    expect((within(round).getByLabelText("Preference (× the issue price)") as HTMLInputElement).value).toBe("1.25");
    expect((within(round).getByLabelText("Cap (× the issue price, preference included)") as HTMLInputElement).value).toBe("2.75");
    expect((within(round).getByLabelText("Anti-dilution") as HTMLSelectElement).value).toBe("broad_based");
    expect(within(round).getAllByLabelText("Investor").map((s) => (s as HTMLSelectElement).selectedOptions[0]!.textContent)).toEqual(["Ridgeline Capital Fund III", "Harbor Lane Ventures Fund I"]);
    // Every number blank, the worked-out one beside it.
    const price = within(round).getByLabelText("Price per share ($)") as HTMLInputElement;
    const amounts = within(round).getAllByLabelText("Amount ($)") as HTMLInputElement[];
    const shares = within(round).getAllByLabelText("Shares issued") as HTMLInputElement[];
    expect([price.value, ...amounts.map((a) => a.value), ...shares.map((x) => x.value)]).toEqual(["", "", "", "", ""]);
    expect(hint(price)).toContain("Worked out from its terms: $2.075472");
    expect(amounts.map(hint)).toEqual(["Worked out from its terms: $9,000,000", "Worked out from its terms: $3,000,000"]);
    expect(hint(within(round).getByLabelText("Pre-money valuation ($)"))).toBe("Worked out from its terms: $48,000,000");
    expect(hint(within(round).getByLabelText("Option pool after the round (% of the company)"))).toBe("Worked out from its terms: 15%");
    // Until its numbers are typed, the record isn't finished (11l3, item 2), and the payouts are from before.
    openTab("Payouts");
    expect(screen.getByText(/^The record, on the Ledger, isn't finished, so these payouts are from before your last change\./)).toBeTruthy();
    expect(headline()).toBe(recordBefore);

    // Typed from the papers, the price to six places, and each count as spillpoint works it out. Back from Payouts,
    // the Ledger's fields are drawn again: found again.
    const again = card(/^8\. Series A Preferred, recorded as issued$/);
    type(within(again).getByLabelText("Price per share ($)"), "2.075472");
    type(within(again).getAllByLabelText("Amount ($)")[0]!, "9,000,000");
    type(within(again).getAllByLabelText("Amount ($)")[1]!, "3,000,000");
    const counts = within(again).getAllByLabelText("Shares issued");
    const worked = counts.map((x) => /spillpoint works out ([\d,]+)/.exec(hint(x))![1]!);
    counts.forEach((x, i) => type(x, worked[i]!));
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    const after = await save();
    const eventsBefore = before.events as Json[];
    const eventsAfter = after.events as Json[];
    expect(eventsAfter.map((e) => e.id)).toEqual(eventsBefore.map((e) => e.id));
    expect(eventsAfter[7]).toMatchObject({ id: "series_a", date: "2023-09-30", type: "recorded_round", price_per_share: "2.075472" });
    // The events before and after it, unchanged.
    expect(JSON.stringify([...eventsAfter.slice(0, 7), ...eventsAfter.slice(8)])).toBe(JSON.stringify([...eventsBefore.slice(0, 7), ...eventsBefore.slice(8)]));
    // Every holder's shares the same as before, after it and at the end. The payouts can move a few dollars, from the
    // price written to six places: the headline, to its rounding, doesn't.
    const was = buildLedger(recordIn(before));
    const now = buildLedger(recordIn(after));
    expect(positions(now[7]!.capTable)).toEqual(positions(was[7]!.capTable));
    expect(positions(now.at(-1)!.capTable)).toEqual(positions(was.at(-1)!.capTable));
    expect(headline()).toBe(recordBefore);
  });

  it("is put back while its numbers are blank, and the file is byte for byte as before", async () => {
    render(<App />);
    // Saved on the Ledger, both times, so the view is the same.
    openTab("Ledger");
    const before = await savedText();
    const round = recordSeriesA();
    const price = within(round).getByLabelText("Price per share ($)");
    // Once a number is typed, it can't be put back; blank again, it can.
    type(price, "2.075472");
    expect(within(round).queryByRole("button", { name: "Put back the round worked out from its terms" })).toBeNull();
    type(price, "");
    fireEvent.click(within(round).getByRole("button", { name: "Put back the round worked out from its terms" }));
    expect(titles()[7]).toBe("8. Series A Preferred, a priced round");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(await savedText()).toBe(before);
  });
});

describe("what doesn't get it", () => {
  it("isn't on a round already recorded, as Quillfern's are", async () => {
    const { case: _c, description: _d, ...l } = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    render(<App />);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), {
      target: { files: [new File([JSON.stringify({ format: "spillpoint", version: 8, name: "Quillfern", ...l, modeling: { from: { after_event: "transfer_t_u" }, holders: [], rounds: [], range: ["0", "100000000"] } })], "q.json")] },
    });
    await screen.findByText("Opened q.json.");
    openTab("Ledger");
    expect(within(card(/^7\. Seed Preferred, recorded as issued$/)).queryByRole("button", { name: /from its papers$/ })).toBeNull();
  });
});

describe("recording a worked-out round stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    const round = recordSeriesA();
    type(within(round).getByLabelText("Price per share ($)"), "2.075472");
    within(round).getAllByLabelText("Amount ($)").forEach((a, i) => type(a, ["9000000", "3000000"][i]!));
    within(round).getAllByLabelText("Shares issued").forEach((x) => type(x, /spillpoint works out ([\d,]+)/.exec(hint(x))![1]!));
    type(within(round).getAllByLabelText("Lot (certificate number)")[0]!, "PA-1");
    const saved = await save();
    expect((saved.events as Json[])[7]).toMatchObject({ type: "recorded_round", purchases: [{ lot: "PA-1", amount: "9000000" }, { amount: "3000000" }] });
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
