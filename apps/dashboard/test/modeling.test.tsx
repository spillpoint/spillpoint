// The record and Modeling apart (11j1a; notes/plan-2.0.md, "Changed before 11j"), clicked through in a simulated
// browser. The record is what happened: Millrace's events, or Quillfern's imported cap table. A trial round is
// Modeling's: added, changed and removed, it leaves the record's holders and events in the saved file byte for byte,
// and the payouts are buildCapTables' on a starting table holding the record's cap table where Modeling starts and its
// issue order (R31, O14), worked out here from the engine alone. The record adds no round (Jordan's answer 4 to 11j0),
// though a worked-out round already in it can be edited or removed. Modeling says where it starts, and how many of the
// record's events come after that, with a way to start after the last (answer 6). Nothing here uses today's date.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildCapTables, buildLedger, readExit } from "spillpoint";
import type { CapTable } from "spillpoint";
import examples from "virtual:examples";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { capTableJson } from "../src/rounds.ts";
import { ANALYSIS_TIMEOUT } from "./analysis.ts";
import { exitOf, payoutsAtBreakpoints } from "./payouts.ts";

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const openTab = (name: "Payouts" | "Cap table" | "Rounds") => fireEvent.click(screen.getByRole("tab", { name }));
const panel = () => document.getElementById("panel-rounds")!;
const card = (title: RegExp) => within(panel()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const titles = () => within(panel()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const show = (part: "The record" | RegExp) => fireEvent.click(within(panel()).getByRole("button", { name: part }));
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const zip = (name: string) => new File([readFileSync(resolve(import.meta.dirname, "fixtures", name))], name, { type: "application/zip" });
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
/** The record in a saved file, as written: its holders and events, byte for byte. */
const recordOf = (file: Json) => JSON.stringify({ holders: file.holders, events: file.events });

/** A trial Series C on Millrace's record, after its Series B: a new investor, Fund Z, $20M at a $100M pre-money. */
function typeSeriesC() {
  const holders = within(panel()).getByRole("region", { name: "Holders" });
  click("Add a holder");
  type(within(holders).getAllByLabelText("Holder name").at(-1)!, "Fund Z");
  const round = card(/^2\. Series C Preferred, a priced round$/);
  type(within(round).getByLabelText("Date"), "2026-06-30");
  type(within(round).getByLabelText("Pre-money valuation ($)"), "100000000");
  choose(within(round).getByLabelText("Investor"), "Fund Z");
  type(within(round).getByLabelText("Amount ($)"), "20000000");
}

/**
 * The start Modeling should build on from a saved file, by the engine alone: the record's cap table after the event
 * Modeling starts after, with the issue order the engine's ledger gives there (R31, O14), and its holders.
 */
function recordStart(file: Json) {
  const modeling = file.modeling as { from: { after_event: string } };
  const company = { holders: file.holders as Json[], events: file.events as Json[] };
  const at = company.events.findIndex((e) => e.id === modeling.from.after_event);
  const table = buildCapTables(company)[at]!;
  const start = { id: "start", date: company.events[at]!.date ?? null, type: "start", cap_table: capTableJson(table.capTable), issue_order: buildLedger(company)[at]!.issueOrder };
  return { start, holders: table.capTable.holders.map((h) => ({ id: h.id, name: h.name })) as Json[] };
}
/** The cap tables Modeling should build from a saved file, by the engine alone: the record's start, then the trial rounds. */
function modeledTables(file: Json) {
  const modeling = file.modeling as { holders: Json[]; rounds: Json[] };
  const { start, holders } = recordStart(file);
  return buildCapTables({ holders: [...holders, ...modeling.holders], events: [start, ...modeling.rounds] });
}

describe("a trial round on Millrace's record", () => {
  it("is added, changed and removed, leaving the record's holders and events byte for byte", async () => {
    render(<App />);
    const before = await save();
    expect((before.modeling as Json).rounds).toEqual([]);

    openTab("Rounds");
    show(/^Trial rounds/);
    click("Add a round");
    expect(titles()).toEqual(["1. The record's cap table", "2. Series C Preferred, a priced round"]);
    typeSeriesC();
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    const added = await save();
    expect(recordOf(added)).toBe(recordOf(before));
    expect(added.modeling).toMatchObject({ from: { after_event: "series_b" }, holders: [{ id: "fund_z", name: "Fund Z" }] });
    expect(((added.modeling as Json).rounds as Json[]).map((e) => [e.id, e.type])).toEqual([["series_c", "priced_round"]]);

    type(within(card(/Series C Preferred/)).getByLabelText("Pre-money valuation ($)"), "150000000");
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    const changed = await save();
    expect(recordOf(changed)).toBe(recordOf(before));
    expect(((changed.modeling as Json).rounds as Json[])[0]).toMatchObject({ pre_money: "150000000" });

    // Added open, it's still open: remove it from its card.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("Remove Series C Preferred, a priced round");
    expect(window.confirm).toHaveBeenCalledWith("Remove event 2, Series C Preferred, a priced round? What it did goes, and the payouts are the record's again.");
    const removed = await save();
    expect(recordOf(removed)).toBe(recordOf(before));
    expect(removed).toEqual(before);
  });

  it("pays out on buildCapTables' tables from a start holding the record's table and issue order, and opens again to the same", async () => {
    render(<App />);
    openTab("Rounds");
    show(/^Trial rounds/);
    click("Add a round");
    typeSeriesC();
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    const file = await save();
    const text = JSON.stringify(file);
    const tables = modeledTables(file);
    // The start alone is the record's own table after the Series B (the engine's split test).
    const { start, holders } = recordStart(file);
    const record = buildCapTables({ holders: file.holders as Json[], events: file.events as Json[] });
    expect(plain(buildCapTables({ holders, events: [start] })[0]!.capTable)).toEqual(plain(record.at(-1)!.capTable));
    // The payouts use the table after the trial round.
    expect(plain(readExit(exitOf(text)).capTable)).toEqual(plain(tables.at(-1)!.capTable));

    // Opened again: the record and the trial round apart, the same payouts at every breakpoint.
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], "millrace.json", { type: "application/json" })] } });
    await screen.findByText("Opened millrace.json.");
    openTab("Rounds");
    expect(titles()).toEqual(["1. The record's cap table", "2. Series C Preferred, a priced round"]);
    show("The record");
    expect(titles()).toHaveLength(10);
    const again = await save();
    expect(again).toEqual(file);
    expect(payoutsAtBreakpoints(exitOf(JSON.stringify(again)))).toEqual(payoutsAtBreakpoints(exitOf(text)));
  });

  it("is built again on the record's new table when the record changes, and never changes the record", async () => {
    render(<App />);
    openTab("Rounds");
    show(/^Trial rounds/);
    click("Add a round");
    typeSeriesC();
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    openTab("Payouts");
    const atFirst = headline();
    // A worked-out round in the record (answer 4): the Series B, at a $40M pre-money in place of its own.
    openTab("Rounds");
    show("The record");
    click("Edit Series B Preferred, a priced round");
    type(within(card(/Series B Preferred/)).getByLabelText("Pre-money valuation ($)"), "40000000");
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    openTab("Payouts");
    expect(headline()).not.toBe(atFirst);
    const file = await save();
    expect(((file.events as Json[]).at(-1) as Json).pre_money).toBe("40000000");
    expect(plain(readExit(exitOf(JSON.stringify(file))).capTable)).toEqual(plain(modeledTables(file).at(-1)!.capTable));
  });
});

describe("the record adds no round (Jordan's answer 4 to 11j0)", () => {
  it("offers every event but a priced round under the record, and a priced round under Trial rounds", () => {
    render(<App />);
    openTab("Rounds");
    show("The record");
    const types = () => within(within(panel()).getByLabelText("Type of event")).getAllByRole("option").map((o) => o.textContent);
    expect(types()).not.toContain("A priced round");
    expect(types()).toEqual(["Shares issued", "Shares issued for a percentage of the company", "An option pool", "Options granted", "Warrants issued", "SAFEs", "Convertible notes"]);
    expect(within(panel()).getByText(/A round is tried in Modeling: add one under Trial rounds\./)).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "Add a round" })).toBeNull();
    show(/^Trial rounds/);
    click("Add a round");
    expect(types()).toContain("A priced round");
  });

  it("removes a worked-out round already in the record, after asking", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<App />);
    openTab("Rounds");
    show("The record");
    click("Edit Series B Preferred, a priced round");
    click("Remove Series B Preferred, a priced round");
    expect(window.confirm).toHaveBeenCalledWith("Remove event 10, Series B Preferred, a priced round? What it did goes, and the events after it are built again without it.");
    expect(titles()).toHaveLength(9);
    const file = await save();
    expect((file.events as Json[]).map((e) => e.id)).not.toContain("series_b");
    expect(file.modeling).toMatchObject({ from: { after_event: "grants_a_to_b" }, rounds: [] });
  });
});

describe("where Modeling starts (Jordan's answer 6 to 11j0)", () => {
  const where = () => within(panel()).getByRole("region", { name: "Where Modeling starts" });

  it("says where it starts, how many of the record's events come after, and starts after the last on a click", async () => {
    render(<App />);
    const atLast = headline();
    openTab("Rounds");
    expect(where().querySelector("p")!.textContent).toBe(
      "Modeling starts after event 10, Series B Preferred, a priced round, the record's last event. The payouts and the trial rounds use the record's cap table there.",
    );
    expect(within(where()).queryByRole("button")).toBeNull();

    show("The record");
    type(within(panel()).getByLabelText("Modeling starts after"), "series_a");
    expect(within(card(/Series A Preferred/)).getByText("Modeling starts after this event.")).toBeTruthy();
    expect(where().querySelector("p")!.textContent).toBe(
      "Modeling starts after event 8, Series A Preferred, a priced round. The payouts and the trial rounds use the record's cap table there. " +
        "The record has 2 events after it, which Modeling leaves out.",
    );
    openTab("Payouts");
    expect(headline()).not.toBe(atLast);
    // An event added to the record after where Modeling starts is one more it leaves out.
    openTab("Rounds");
    choose(within(panel()).getByLabelText("Type of event"), "Options granted");
    click("Add it at the end");
    expect(where().querySelector("p")!.textContent).toMatch(/The record has 3 events after it, which Modeling leaves out\.$/);
    // Starting after the last: the new grant's blank fields are a problem to fix first, so take it out again.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("Remove Options granted");
    click("Start after the record's last event");
    expect(where().querySelector("p")!.textContent).toMatch(/^Modeling starts after event 10, Series B Preferred, a priced round, the record's last event\./);
    expect((within(panel()).getByLabelText("Modeling starts after") as HTMLSelectElement).value).toBe("series_b");
    openTab("Payouts");
    expect(headline()).toBe(atLast);
    expect((await save()).modeling).toMatchObject({ from: { after_event: "series_b" } });
  });

  it("starts the trial rounds there: a round tried after the Series A comes before the Series B", async () => {
    render(<App />);
    openTab("Rounds");
    show("The record");
    type(within(panel()).getByLabelText("Modeling starts after"), "series_a");
    show(/^Trial rounds/);
    click("Add a round");
    // The record's Seed and Series A are there, so it's a Series B, a trial one; the record's own Series B is left out.
    expect(titles()).toEqual(["1. The record's cap table", "2. Series B Preferred, a priced round"]);
    expect(within(card(/^1\./)).getByText("Sep 30, 2023")).toBeTruthy();
    expect(within(where()).getByText(/The record has 2 events after it/)).toBeTruthy();
  });
});

describe("a trial round on Quillfern's imported cap table", () => {
  it("leaves the record, the imported table as the record's one event, byte for byte, and its date and issue order with it", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Open a cap table export/), { target: { files: [zip("quillfern-macos.zip")] } });
    await screen.findByRole("region", { name: /^Importing / });
    click("Use this cap table");
    await screen.findByText(/^Imported Quillfern Labs, Inc\./);
    const before = await save();
    expect((before.events as Json[]).map((e) => [e.id, e.type, e.date, e.issue_order])).toEqual([["start", "start", "2025-12-31", ["seed", "series_a"]]]);
    expect(before.modeling).toMatchObject({ from: { after_event: "start" }, holders: [], rounds: [] });

    openTab("Rounds");
    click("Add a round");
    const round = card(/^2\. Series B Preferred, a priced round$/);
    type(within(round).getByLabelText("Date"), "2026-03-31");
    type(within(round).getByLabelText("Pre-money valuation ($)"), "40000000");
    type(within(round).getByLabelText("Amount ($)"), "8000000");
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    const added = await save();
    expect(recordOf(added)).toBe(recordOf(before));
    expect(((added.modeling as Json).rounds as Json[]).map((e) => e.id)).toEqual(["series_b"]);
    expect(plain(readExit(exitOf(JSON.stringify(added))).capTable)).toEqual(plain(modeledTables(added).at(-1)!.capTable));

    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("Remove Series B Preferred, a priced round");
    expect(await save()).toEqual(before);
  });

  it("has no \"Edit the cap table directly\" beside the starting table: a trial round is never written into the record", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Open a cap table export/), { target: { files: [zip("quillfern-macos.zip")] } });
    await screen.findByRole("region", { name: /^Importing / });
    click("Use this cap table");
    await screen.findByText(/^Imported Quillfern Labs, Inc\./);
    openTab("Cap table");
    click("Add a round");
    openTab("Cap table");
    expect(screen.getByRole("note").textContent).toMatch(/^This is the cap table the company starts from, on Dec 31, 2025\./);
    expect(screen.queryByRole("button", { name: "Edit the cap table directly" })).toBeNull();
  });
});

describe("the trial rounds stay on this computer", () => {
  it("sends nothing anywhere, puts nothing in the address, and keeps nothing in browser storage, as a trial round is typed and saved", async () => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => (sent.push(String(input)), Promise.reject(new Error("no requests"))));
    vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (_method: string, url: string | URL) {
      sent.push(String(url));
    });
    const address = window.location.href;
    render(<App />);
    openTab("Rounds");
    show(/^Trial rounds/);
    click("Add a round");
    typeSeriesC();
    await vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });
    await save();
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
    expect(examples[0]!.label).toBe("Millrace Robotics");
  });
});
