// An option pool worked out from a percentage, recorded from its papers as the plan's adoption (11k1c; ASSUMPTIONS P13),
// and then a round's pool top-up recorded as the plan's new total, clicked through in a simulated browser on Millrace.
//
// - **The option pool, recorded:** in place, a plan's reserve with its id and date, the plan asked for first; typed with
//   the worked-out count, every table the same as before.
// - **Its Series A, then recorded,** its plan's new total typed from the working: the table after it the same as the
//   worked-out one, 4,336,363 unissued, and no over_pool on the grants after it.
// - **A round's form, before the option pool is recorded,** says its top-up waits for it, with a link to it.
// - **Put back while blank:** byte for byte.
// - **Privacy.**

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
const hint = (field: HTMLElement) => document.getElementById(`${field.id}-hint`)?.textContent ?? "";
/** A cap table as plain strings, so two can be compared exactly. */
const plain = (ct: CapTable) => JSON.parse(JSON.stringify(ct, (_, v) => (v && typeof v === "object" && "d" in v && "e" in v ? v.toString() : v)));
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
const recordIn = (f: Json) => ({ holders: f.holders, ...(f.plan ? { plan: f.plan } : {}), events: f.events });

/** Millrace's option pool, recorded from its papers on the Ledger: the plan first, then the shares it worked out to. */
function recordOptionPool() {
  openTab("Ledger");
  fireEvent.click(within(card(/^4\. Option pool created$/)).getByRole("button", { name: "Record Option pool created from its papers" }));
  const pool = card(/^4\. Plan adopted$/);
  const shares = within(pool).getByLabelText("Shares the plan reserves, in all") as HTMLInputElement;
  expect(shares.value).toBe("");
  expect(hint(shares)).toContain("Worked out from its terms: 1,182,033");
  // L4: a plan's reserve needs the plan, asked first, and the Equity plan card says so rather than ask too.
  expect(within(pool).getByRole("heading", { level: 4, name: "The plan, first" })).toBeTruthy();
  expect(within(ledger()).getByRole("region", { name: "Equity plan" }).textContent).toContain("Being entered on event 4, the plan's reserve, above.");
  type(within(pool).getByLabelText("Name"), "2021 Stock Plan");
  fireEvent.click(within(pool).getByLabelText("Yes, they go back to the plan"));
  type(shares, "1,182,033");
  expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
}

describe("Millrace's option pool, recorded from its papers as the plan's adoption", () => {
  it("is a plan's reserve in place, and with the worked-out count builds every table as before", async () => {
    render(<App />);
    const before = await save();
    recordOptionPool();
    const after = await save();
    const events = after.events as Json[];
    expect(events.map((e) => e.id)).toEqual((before.events as Json[]).map((e) => e.id));
    expect(events[3]).toEqual({ id: "option_pool", date: "2021-10-01", type: "plan_increase", shares_reserved: "1182033" });
    expect(after.plan).toEqual({ id: "plan", name: "2021 Stock Plan", returns_to_pool: true });
    // Every table the same as before, event by event.
    expect(buildLedger(recordIn(after)).map((t) => plain(t.capTable))).toEqual(buildLedger(recordIn(before)).map((t) => plain(t.capTable)));
  });

  it("then lets its Series A record its pool's top-up as the plan's new total: the table after it the worked-out one", async () => {
    render(<App />);
    const before = await save();
    recordOptionPool();
    fireEvent.click(within(card(/^8\. Series A Preferred, a priced round$/)).getByRole("button", { name: "Record Series A Preferred, a priced round from its papers" }));
    const round = card(/^8\. Series A Preferred, recorded as issued$/);
    type(within(round).getByLabelText("Price per share ($)"), "2.075472");
    within(round).getAllByLabelText("Amount ($)").forEach((a, i) => type(a, ["9000000", "3000000"][i]!));
    // The term sheet's 15% pool target, beside its field, typed; then the plan's new total, worked out beside it, typed.
    const target = within(round).getByLabelText("Option pool after the round (% of the company)");
    expect(hint(target)).toBe("Worked out from its terms: 15%");
    type(target, "15");
    const total = within(round).getByLabelText("The plan's new total, if the round changes it") as HTMLInputElement;
    expect(total.value).toBe("");
    const worked = /spillpoint works out ([\d,]+) in all, an unissued pool of ([\d,]+)/.exec(hint(total))!;
    expect([worked[1], worked[2]]).toEqual(["5,926,363", "4,336,363"]);
    type(total, worked[1]!);
    within(round).getAllByLabelText("Shares issued").forEach((x) => type(x, /spillpoint works out ([\d,]+)/.exec(hint(x))![1]!));
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);

    const after = await save();
    const was = buildLedger(recordIn(before));
    const now = buildLedger(recordIn(after));
    const at = (after.events as Json[]).findIndex((e) => e.id === "series_a");
    // The table after it, the worked-out one: every holder's shares, and 4,336,363 unissued.
    expect(positions(now[at]!.capTable)).toEqual(positions(was[at]!.capTable));
    expect(now[at]!.capTable.unissuedPool.toFixed()).toBe("4336363");
    expect(was[at]!.capTable.unissuedPool.toFixed()).toBe("4336363");
    // No over_pool on the grants after it, and the last table the same.
    expect(now.flatMap((t) => t.warnings).filter((w) => w.code === "over_pool")).toEqual([]);
    expect(positions(now.at(-1)!.capTable)).toEqual(positions(was.at(-1)!.capTable));
    expect(now.at(-1)!.capTable.unissuedPool.toFixed()).toBe(was.at(-1)!.capTable.unissuedPool.toFixed());
  });
});

describe("a round's top-up while the option pool is still worked out", () => {
  it("waits for the option pool, its form says, with a link to it", () => {
    render(<App />);
    openTab("Ledger");
    fireEvent.click(within(card(/^8\. Series A Preferred, a priced round$/)).getByRole("button", { name: "Record Series A Preferred, a priced round from its papers" }));
    const round = card(/^8\. Series A Preferred, recorded as issued$/);
    expect(within(round).queryByLabelText("The plan's new total, if the round changes it")).toBeNull();
    const note = within(round).getByText(/Its pool's top-up can be recorded once the option pool,/).closest("p")!;
    expect(note.textContent).toBe(
      "Its pool's top-up can be recorded once the option pool, event 4, Option pool created, is recorded from its papers as the plan's adoption: the plan's new total then goes here.",
    );
    fireEvent.click(within(note as HTMLElement).getByRole("button", { name: "event 4, Option pool created" }));
    expect(document.activeElement).toBe(within(ledger()).getByRole("heading", { level: 3, name: /^4\. Option pool created$/ }));
  });
});

describe("put back while blank", () => {
  it("is the option pool as it was, and the file byte for byte as before", async () => {
    render(<App />);
    openTab("Ledger");
    const before = await savedText();
    fireEvent.click(within(card(/^4\. Option pool created$/)).getByRole("button", { name: "Record Option pool created from its papers" }));
    fireEvent.click(within(card(/^4\. Plan adopted$/)).getByRole("button", { name: "Put back the option pool worked out from its terms" }));
    expect(within(ledger()).getByRole("heading", { level: 3, name: /^4\. Option pool created$/ })).toBeTruthy();
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(await savedText()).toBe(before);
  });
});

describe("recording the option pool stays on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    recordOptionPool();
    const saved = await save();
    expect(saved.plan).toMatchObject({ name: "2021 Stock Plan" });
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
