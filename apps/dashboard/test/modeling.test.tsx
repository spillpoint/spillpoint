// The record and Modeling apart (11j1a; notes/plan-2.0.md, "Changed before 11j"), and since 11j1b the page's two
// parts: "Cap table", whose Ledger holds the record, and "Modeling", whose Rounds tab holds the trial rounds and where
// Modeling starts, and whose Payouts tab holds the payouts and the sale's terms. Clicked through in a simulated browser.
//
// - **A trial round** is Modeling's: added, changed and removed, it leaves the record's holders and events in the saved
//   file byte for byte, and the payouts are buildCapTables' on a starting table holding the record's cap table where
//   Modeling starts and its issue order (R31, O14), worked out here from the engine alone.
// - **The record adds no round** (Jordan's answer 4 to 11j0), though a worked-out round already in it can be edited or
//   removed.
// - **Modeling says where it starts,** and how many of the record's events come after that, with a way to start after
//   the last (answer 6).
// - **The Ledger's table** is the one after the record's last event (answer 5).
// - **A file opens where it was saved;** every earlier one, and one 11j1a saved, on Modeling, Payouts.
//
// Nothing here uses today's date: Modeling has none until 11l.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildCapTables, buildLedger, readExit } from "spillpoint";
import type { CapTable } from "spillpoint";
import examples from "virtual:examples";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { capTableJson, exampleContents } from "../src/rounds.ts";
import { ANALYSIS_TIMEOUT } from "./analysis.ts";
import { asCapTable, ledger, openTab, rounds, shown } from "./parts.ts";
import { exitOf, payoutsAtBreakpoints, version7Text } from "./payouts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
/** The tab shown: the Ledger, Rounds or Payouts. */
const panel = () => document.querySelector<HTMLElement>("[data-tab]:not([hidden])")!;
const card = (title: RegExp) => within(panel()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const titles = () => within(panel()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
/** 11l3, item 1: a new row's holder starts on "Choose one"; this picks the first holder listed, as it once started on. */
const chooseFirst = (select: HTMLElement) => type(select, (within(select).getAllByRole("option")[1] as HTMLOptionElement).value);
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, "fixtures", name), "utf8");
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
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
/** The record in a saved file, as written: its holders and events, byte for byte. */
const recordOf = (file: Json) => JSON.stringify({ holders: file.holders, events: file.events });
/** A saved file without where it was saved: what a save on another tab would also write. */
const apart = (file: Json) => ({ ...file, view: { ...(file.view as Json), part: undefined, tab: undefined } });

/** Quillfern's export, imported and used: edge case 25's cap table. */
async function importQuillfern() {
  render(<App />);
  fireEvent.change(screen.getByLabelText(/Open a cap table export/), { target: { files: [zip("quillfern-macos.zip")] } });
  await screen.findByRole("region", { name: /^Importing / });
  asCapTable();
  click("Use this cap table");
  await screen.findByText(/^Imported Quillfern Labs, Inc\./);
}

/** A trial Series C on Millrace's record, after its Series B: a new investor, Fund Z, $20M at a $100M pre-money. */
function typeSeriesC() {
  const holders = within(panel()).getByRole("region", { name: "Holders" });
  click("Add a holder");
  type(within(holders).getAllByLabelText("Holder name").at(-1)!, "Fund Z");
  const round = card(/^1\. Series C Preferred, a priced round$/);
  type(within(round).getByLabelText("Date"), "2026-06-30");
  type(within(round).getByLabelText("Pre-money valuation ($)"), "100000000");
  choose(within(round).getByLabelText("Investor"), "Fund Z");
  type(within(round).getByLabelText("Amount ($)"), "20000000");
}
const settled = () => vi.waitFor(() => expect(within(panel()).queryAllByRole("alert")).toEqual([]), { timeout: ANALYSIS_TIMEOUT });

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
  it("is added, changed and removed on Modeling's Rounds tab, leaving the record's holders and events byte for byte", async () => {
    render(<App />);
    const before = await save();
    expect((before.modeling as Json).rounds).toEqual([]);

    openTab("Rounds");
    click("Add a round");
    expect(titles()).toEqual(["The record's cap table", "1. Series C Preferred, a priced round"]);
    typeSeriesC();
    await settled();
    const added = await save();
    expect(recordOf(added)).toBe(recordOf(before));
    expect(added.modeling).toMatchObject({ from: { after_event: "series_b" }, holders: [{ id: "fund_z", name: "Fund Z" }] });
    expect(((added.modeling as Json).rounds as Json[]).map((e) => [e.id, e.type])).toEqual([["series_c", "priced_round"]]);

    type(within(card(/Series C Preferred/)).getByLabelText("Pre-money valuation ($)"), "150000000");
    await settled();
    const changed = await save();
    expect(recordOf(changed)).toBe(recordOf(before));
    expect(((changed.modeling as Json).rounds as Json[])[0]).toMatchObject({ pre_money: "150000000" });

    // Added open, it's still open: remove it from its card.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("Remove Series C Preferred, a priced round");
    expect(window.confirm).toHaveBeenCalledWith("Remove event 1, Series C Preferred, a priced round? What it did goes, and the payouts are the record's again.");
    const removed = await save();
    expect(recordOf(removed)).toBe(recordOf(before));
    // The same file, but saved on the Rounds tab.
    expect(apart(removed)).toEqual(apart(before));
    expect([(before.view as Json).tab, (removed.view as Json).tab]).toEqual(["payouts", "rounds"]);
  });

  it("pays out on buildCapTables' tables from a start holding the record's table and issue order, and opens again to the same", async () => {
    render(<App />);
    openTab("Rounds");
    click("Add a round");
    typeSeriesC();
    await settled();
    const file = await save();
    const text = JSON.stringify(file);
    const tables = modeledTables(file);
    // The start alone is the record's own table after the Series B (the engine's split test).
    const { start, holders } = recordStart(file);
    const record = buildCapTables({ holders: file.holders as Json[], events: file.events as Json[] });
    expect(plain(buildCapTables({ holders, events: [start] })[0]!.capTable)).toEqual(plain(record.at(-1)!.capTable));
    // The payouts use the table after the trial round.
    expect(plain(readExit(exitOf(text)).capTable)).toEqual(plain(tables.at(-1)!.capTable));

    // Opened again where it was saved, Modeling's Rounds: the trial round there, the record's ten events on the Ledger.
    await openFile("millrace.json", text);
    expect(shown()).toEqual(["Modeling", "Rounds"]);
    expect(titles()).toEqual(["The record's cap table", "1. Series C Preferred, a priced round"]);
    openTab("Ledger");
    expect(titles()).toHaveLength(10);
    openTab("Rounds");
    const again = await save();
    expect(again).toEqual(file);
    expect(payoutsAtBreakpoints(exitOf(JSON.stringify(again)))).toEqual(payoutsAtBreakpoints(exitOf(text)));
  });

  it("is built again on the record's new table when the record changes on the Ledger, and never changes the record", async () => {
    render(<App />);
    openTab("Rounds");
    click("Add a round");
    typeSeriesC();
    await settled();
    openTab("Payouts");
    const atFirst = headline();
    // A worked-out round in the record (answer 4): the Series B, at a $40M pre-money in place of its own.
    openTab("Ledger");
    click("Edit Series B Preferred, a priced round");
    type(within(card(/Series B Preferred/)).getByLabelText("Pre-money valuation ($)"), "40000000");
    await settled();
    openTab("Payouts");
    expect(headline()).not.toBe(atFirst);
    const file = await save();
    expect(((file.events as Json[]).at(-1) as Json).pre_money).toBe("40000000");
    expect(plain(readExit(exitOf(JSON.stringify(file))).capTable)).toEqual(plain(modeledTables(file).at(-1)!.capTable));
  });
});

describe("the record adds no round (Jordan's answer 4 to 11j0)", () => {
  const types = () => within(within(panel()).getByLabelText("Type of event")).getAllByRole("option").map((o) => o.textContent);

  it("offers every event but a priced round on the Ledger, and a priced round among the trial rounds", () => {
    render(<App />);
    openTab("Ledger");
    // Since 11j2b1, with what happens between rounds after them.
    expect(types()).toEqual([
      "Shares issued", "Shares issued for a percentage of the company", "An option pool", "Options granted", "Warrants issued", "SAFEs", "Convertible notes",
      "A priced round, recorded from its closing papers", "A later closing of a recorded round", "The plan's reserve increased", "Options or warrants exercised", "Options or warrants cancelled, expired or forfeited", "Options repriced", "Stock repurchased",
      "Stock, warrants, a SAFE or a note transferred", "A stock split", "A SAFE or note repaid or cancelled", "A SAFE amended",
    ]);
    expect(within(panel()).getByText(/A round that has closed is recorded here, from its closing papers\. One you're weighing is tried in Modeling, under Trial rounds\./)).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: "Add a round" })).toBeNull();
    openTab("Rounds");
    click("Add a round");
    expect(types()).toContain("A priced round");
  });

  it("removes a worked-out round already in the record, after asking", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<App />);
    openTab("Ledger");
    click("Edit Series B Preferred, a priced round");
    click("Remove Series B Preferred, a priced round");
    expect(window.confirm).toHaveBeenCalledWith("Remove event 10, Series B Preferred, a priced round? What it did goes, and the events after it are built again without it.");
    expect(titles()).toHaveLength(9);
    const file = await save();
    expect((file.events as Json[]).map((e) => e.id)).not.toContain("series_b");
    expect(file.modeling).toMatchObject({ from: { after_event: "grants_a_to_b" }, rounds: [] });
  });
});

describe("where Modeling starts (Jordan's answer 6 to 11j0), on Modeling's Rounds tab", () => {
  const where = () => within(rounds()).getByRole("region", { name: "Where Modeling starts" });
  const said = () => where().querySelector("p")!.textContent;
  const startAfter = (id: string) => type(within(where()).getByLabelText("Modeling starts after"), id);

  it("says where it starts, how many of the record's events come after, and starts after the last on a click", async () => {
    render(<App />);
    const atLast = headline();
    openTab("Rounds");
    expect(said()).toBe("Modeling starts after event 10, Series B Preferred, a priced round, the record's last event. The payouts and the trial rounds use the record's cap table there.");
    expect(within(where()).queryByRole("button", { name: "Start after the record's last event" })).toBeNull();

    startAfter("series_a");
    expect(said()).toBe(
      "Modeling starts after event 8, Series A Preferred, a priced round. The payouts and the trial rounds use the record's cap table there. " +
        "The record has 2 events after it, which Modeling leaves out.",
    );
    openTab("Ledger");
    expect(within(card(/Series A Preferred/)).getByText("Modeling starts after this event.")).toBeTruthy();
    openTab("Payouts");
    expect(headline()).not.toBe(atLast);
    // An event added to the record after where Modeling starts is one more it leaves out.
    openTab("Ledger");
    choose(within(panel()).getByLabelText("Type of event"), "Options granted");
    click("Add it at the end");
    openTab("Rounds");
    expect(said()).toMatch(/The record has 3 events after it, which Modeling leaves out\.$/);
    // Starting after the last: the new grant's blank fields are a problem to fix first, so take it out again.
    openTab("Ledger");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("Remove Options granted");
    openTab("Rounds");
    click("Start after the record's last event");
    expect(said()).toMatch(/^Modeling starts after event 10, Series B Preferred, a priced round, the record's last event\./);
    expect((within(where()).getByLabelText("Modeling starts after") as HTMLSelectElement).value).toBe("series_b");
    openTab("Payouts");
    expect(headline()).toBe(atLast);
    expect((await save()).modeling).toMatchObject({ from: { after_event: "series_b" } });
  });

  it("starts the trial rounds there: a round tried after the Series A comes before the Series B", () => {
    render(<App />);
    openTab("Rounds");
    startAfter("series_a");
    click("Add a round");
    // The record's Seed and Series A are there, so it's a Series B, a trial one; the record's own Series B is left out.
    expect(titles()).toEqual(["The record's cap table", "1. Series B Preferred, a priced round"]);
    expect(within(card(/^The (cap table it starts from|record's cap table)$/)).getByText("Sep 30, 2023")).toBeTruthy();
    expect(within(where()).getByText(/The record has 2 events after it/)).toBeTruthy();
  });

  it("says it starts from a cap table imported or entered directly", async () => {
    await importQuillfern();
    openTab("Rounds");
    expect(said()).toBe("Modeling starts from the record's cap table, imported as of Dec 31, 2025. The payouts and the trial rounds use it.");
    // The import isn't saved, so starting over asks first.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "scratch" } });
    openTab("Rounds");
    expect(said()).toBe("Modeling starts from the record's cap table, entered directly. The payouts and the trial rounds use it.");
  });
});

describe("the Ledger's cap table, after the record's last event (Jordan's answer 5 to 11j0)", () => {
  /** The table beside the Ledger's events: its heading, and each row's holder, class, shares and fully diluted share. */
  const ledgerTable = () => {
    const section = within(ledger()).getByRole("region", { name: /^The cap table after event/ });
    const rows = [...section.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("th, td")].map((c) => c.childNodes[0]?.textContent ?? ""));
    return { heading: section.querySelector("h2")!.textContent, rows };
  };
  /** Each holder's shares in each class after Millrace's Series B, by the engine alone, as the page writes them. */
  const engineRows = () => {
    const { holders, events } = exampleContents(examples[0]!).rounds!;
    const ct = buildCapTables({ holders, events }).at(-1)!.capTable;
    const name = (id: string, list: { id: string; name: string }[]) => list.find((x) => x.id === id)!.name;
    return ct.positions.map((p) => [name(p.holder, ct.holders), name(p.security, ct.securities), p.shares.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",")]);
  };

  it("is the table after event 10, as the engine builds it, wherever Modeling starts and whatever's tried there", async () => {
    render(<App />);
    openTab("Ledger");
    const first = ledgerTable();
    expect(first.heading).toBe("The cap table after event 10, Series B Preferred, a priced round");
    expect(first.rows.filter((r) => r[0] !== "Unissued option pool").map((r) => r.slice(0, 3))).toEqual(engineRows());
    // Modeling started after the Series A, and a round tried there: the Ledger's table doesn't move.
    openTab("Rounds");
    type(within(rounds()).getByLabelText("Modeling starts after"), "series_a");
    click("Add a round");
    openTab("Ledger");
    expect(ledgerTable()).toEqual(first);
    // An event added to the record moves it: the table after event 11.
    choose(within(panel()).getByLabelText("Type of event"), "Options granted");
    click("Add it at the end");
    const grant = within(card(/11\. Options granted/)).getByRole("group", { name: /Grant 1/ });
    choose(within(grant).getByLabelText("Holder"), "Lena Fischer");
    type(within(grant).getByLabelText("Options"), "1,000");
    type(within(grant).getByLabelText("Strike ($ a share)"), "0.1");
    await settled();
    expect(ledgerTable().heading).toBe("The cap table after event 11, Options granted");
  });

  it("is the table itself, edited there, for a cap table imported or entered directly", async () => {
    await importQuillfern();
    openTab("Ledger");
    expect(within(ledger()).getByRole("group", { name: "The cap table" })).toBeTruthy();
    expect(within(ledger()).queryByRole("region", { name: /^The cap table after event/ })).toBeNull();
  });
});

describe("a trial round on Quillfern's imported cap table", () => {
  it("leaves the record, the imported table as the record's one event, byte for byte, and its date and issue order with it", async () => {
    await importQuillfern();
    const before = await save();
    expect((before.events as Json[]).map((e) => [e.id, e.type, e.date, e.issue_order])).toEqual([["start", "start", "2025-12-31", ["seed", "series_a"]]]);
    expect(before.modeling).toMatchObject({ from: { after_event: "start" }, holders: [], rounds: [] });

    openTab("Rounds");
    click("Add a round");
    const round = card(/^1\. Series B Preferred, a priced round$/);
    type(within(round).getByLabelText("Date"), "2026-03-31");
    type(within(round).getByLabelText("Pre-money valuation ($)"), "40000000");
    chooseFirst(within(round).getByLabelText("Investor"));
    type(within(round).getByLabelText("Amount ($)"), "8000000");
    await settled();
    const added = await save();
    expect(recordOf(added)).toBe(recordOf(before));
    expect(((added.modeling as Json).rounds as Json[]).map((e) => e.id)).toEqual(["series_b"]);
    expect(plain(readExit(exitOf(JSON.stringify(added))).capTable)).toEqual(plain(modeledTables(added).at(-1)!.capTable));

    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("Remove Series B Preferred, a priced round");
    expect(apart(await save())).toEqual(apart(before));
  });

  it("has no \"Edit the cap table directly\" beside the starting table: a trial round is never written into the record", async () => {
    await importQuillfern();
    openTab("Rounds");
    click("Add a round");
    openTab("Ledger");
    expect(screen.getByRole("note").textContent).toMatch(/^This is the cap table the company starts from, on Dec 31, 2025\./);
    expect(screen.queryByRole("button", { name: "Edit the cap table directly" })).toBeNull();
  });
});

describe("where each kind of file opens (notes/plan-2.0.md, section 3)", () => {
  it("opens the examples on Modeling, Payouts, as before, and a blank start on Cap table, Ledger, where it's entered (11l3, item 16)", () => {
    render(<App />);
    expect(shown()).toEqual(["Modeling", "Payouts"]);
    for (const [start, part, tab] of [
      ["edge-04-participating-capped", "Modeling", "Payouts"],
      ["scratch", "Cap table", "Ledger"],
      ["scratch-rounds", "Cap table", "Ledger"],
    ] as const) {
      fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: start } });
      expect([start, ...shown()]).toEqual([start, part, tab]);
    }
  });

  it.each([1, 2, 3, 4, 5, 6, 7])("opens a version %i file on Modeling, Payouts, paying as it did", async (version) => {
    const { draft, rounds: record } = exampleContents(examples[0]!);
    render(<App />);
    // Version 1 had no rounds: only a cap table entered directly.
    for (const kept of version === 1 ? [null] : [record, null]) {
      const text = JSON.stringify({ ...JSON.parse(version7Text("Millrace", draft, { exitValue: "100000000", you: "ana" }, kept)), version });
      await openFile(`v${version}-${kept ? "rounds" : "table"}.json`, text);
      expect(shown()).toEqual(["Modeling", "Payouts"]);
      expect(headline()).toBe("At $100M you get $9.75M");
      expect(payoutsAtBreakpoints(exitOf(JSON.stringify(await save())))).toEqual(payoutsAtBreakpoints(exitOf(text)));
    }
  });

  it("opens the files the page saved at 0.6.0 on Modeling, Payouts", async () => {
    render(<App />);
    for (const name of ["millrace-saved-0.6.0.json", "company-saved-0.6.0.json"]) {
      await openFile(name, fixture(name));
      expect([name, ...shown()]).toEqual([name, "Modeling", "Payouts"]);
    }
  });

  it("opens an import on Modeling, Payouts after its review", async () => {
    await importQuillfern();
    expect(shown()).toEqual(["Modeling", "Payouts"]);
  });

  it.each([
    ["Ledger", ["Cap table", "Ledger"]],
    ["Rounds", ["Modeling", "Rounds"]],
    ["Payouts", ["Modeling", "Payouts"]],
  ] as const)("opens a version 8 file saved on the %s where it was saved", async (tab, where) => {
    render(<App />);
    openTab(tab);
    const file = await save();
    expect(file.view).toMatchObject({ part: where[0] === "Cap table" ? "cap_table" : "modeling", tab: tab.toLowerCase() });
    // Somewhere else, then the file.
    openTab(tab === "Payouts" ? "Ledger" : "Payouts");
    await openFile("millrace.json", JSON.stringify(file));
    expect(shown()).toEqual(where);
  });
});

describe("version 8 files saved by 11j1a, with no part in their view (fixtures/README.md)", () => {
  const results = JSON.parse(fixture("results-11j1a.json")) as Record<string, ReturnType<typeof payoutsAtBreakpoints>>;

  it.each(["millrace-saved-11j1a.json", "quillfern-saved-11j1a.json"])("%s opens on Modeling, Payouts, paying what 11j1a paid, and saves back the same but for where", async (name) => {
    const text = fixture(name);
    const saved = JSON.parse(text) as Json;
    expect([saved.version, Object.keys(saved.view as Json)]).toEqual([8, ["exit_value", "you"]]);
    render(<App />);
    await openFile(name, text);
    expect(shown()).toEqual(["Modeling", "Payouts"]);
    expect(payoutsAtBreakpoints(exitOf(text))).toEqual(results[name]);
    const again = await save();
    expect(again.view).toEqual({ part: "modeling", tab: "payouts", ...(saved.view as Json) });
    expect({ ...again, view: saved.view }).toEqual(saved);
  });

  it("keeps Millrace's trial Series C on Modeling's Rounds tab, and the record's ten events on the Ledger", async () => {
    render(<App />);
    await openFile("millrace-saved-11j1a.json", fixture("millrace-saved-11j1a.json"));
    openTab("Rounds");
    expect(titles()).toEqual(["The record's cap table", "1. Series C Preferred, a priced round"]);
    openTab("Ledger");
    expect(titles()).toHaveLength(10);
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
    click("Add a round");
    typeSeriesC();
    await settled();
    // Moving between the parts and tabs, too: where you are isn't in the address.
    openTab("Ledger");
    openTab("Payouts");
    await save();
    expect(sent).toEqual([]);
    expect(window.location.href).toBe(address);
    expect([window.location.search, window.location.hash]).toEqual(["", ""]);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });
});
