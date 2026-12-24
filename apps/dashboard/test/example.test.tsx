// The page's example (12d4), clicked through in a simulated browser.
//
// - **What it is:** Millrace recorded from its papers, `cases/ledger-04-millrace-recorded`'s inputs as they are, sold on
//   the terms and over the range `cases/millrace` gives, its papers marked as had by the page. The one example, with one
//   other choice since 12f, "Type in a cap table".
// - **A fresh visit:** the headline, on Modeling, Payouts, as Ana Ortiz. Its Ledger has no "Worth checking" note, no
//   paper unmarked, nothing missing and no problem.
// - **The two lists that start closed,** for every company: the papers not marked as had, and the differences within the
//   rounding of a stated price, each with its count on the line that opens it. Here on Quillfern and on Millrace's own
//   export, opened with their histories. Notes stay open.
// - **Files saved from the examples the page had until 12d4,** and from the "blank company, built from its rounds" it had
//   until 12f (fixtures/README.md), open as before, paying what they paid. "Start from your company's papers" gives the
//   same company once its founder's stock is entered.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import examples from "virtual:examples";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { packageFiles } from "../../../packages/engine/test/support/ocf.ts";
import { App } from "../src/App.tsx";
import { buildExit } from "../src/draft.ts";
import { exampleContents } from "../src/rounds.ts";
import { startCompany } from "./companyFromPapers.ts";
import { ledger, openTab, rounds, shown, table } from "./parts.ts";
import { exitOf, payoutsAtBreakpoints } from "./payouts.ts";

type Json = Record<string, any>;
const caseJson = (path: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../cases", path), "utf8")) as Json;
const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, "fixtures", name), "utf8");
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const worth = () => within(ledger()).getByRole("region", { name: "Worth checking" });
const folds = () => [...worth().querySelectorAll("details")];
const lineOf = (fold: Element) => fold.querySelector("summary")!.textContent;

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const save = async () => {
  click("Save");
  return await downloads.at(-1)!.text();
};
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};

describe("the example", () => {
  it("is ledger-04's inputs as they are, with Millrace's exit, the page's one example", () => {
    const { company, holders, plan, events } = caseJson("ledger-04-millrace-recorded/inputs.json");
    expect(examples).toHaveLength(1);
    expect(examples[0]).toEqual({
      id: "millrace", label: "Millrace Robotics", fictional: true, defaultExitValue: "100000000",
      exit: caseJson("millrace/inputs.json").exit, company: { company, holders, plan, events }, papersHad: true,
    });
  });

  it("pays what ledger-04's locked last table pays, to the cent at every breakpoint", () => {
    const { totals: _totals, ...capTable } = caseJson("ledger-04-millrace-recorded/expected.json").cap_tables.at(-1).cap_table;
    const range = caseJson("millrace/inputs.json").exit.range;
    const pays = payoutsAtBreakpoints(buildExit(exampleContents(examples[0]!).draft).json);
    expect(pays).toEqual(payoutsAtBreakpoints({ cap_table: capTable, range, exit_values: [] }));
    expect(pays.breakpoints).toEqual([
      "20000003.02", "35000002.14", "39425002.62", "40747788.71", "42364532.01", "51058705.74", "55913668.11", "59687488.54", "136069902.55", "206396070.44",
    ]);
  });
});

describe("a fresh visit", () => {
  it("opens on the example's headline, on Modeling, Payouts, as Ana Ortiz, labelled fictional, with nothing about notes", () => {
    render(<App />);
    expect(shown()).toEqual(["Modeling", "Payouts"]);
    expect(headline()).toBe("At $100M you get $9.75M");
    expect((screen.getByLabelText(/You are/) as HTMLSelectElement).value).toBe("ana");
    expect(document.querySelector(".example-label")!.textContent!.trim()).toBe("Fictional example Millrace Robotics, built from its 10 events");
    expect(screen.queryByText(/made-up company/)).toBeNull();
    expect(screen.queryAllByRole("alert")).toEqual([]);
  });

  it("offers one example and typing in a cap table, and nothing else (12f)", () => {
    render(<App />);
    expect([...(screen.getByLabelText(/Start from/) as HTMLSelectElement).options].map((o) => o.textContent)).toEqual([
      "Millrace Robotics (fictional)", "Type in a cap table",
    ]);
  });

  it("has nothing unsaved: another start replaces it without asking", () => {
    const asked = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "scratch" } });
    expect(asked).not.toHaveBeenCalled();
    expect(screen.queryByText("Fictional example")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "millrace" } });
    expect(asked).not.toHaveBeenCalled();
    expect(headline()).toBe("At $100M you get $9.75M");
  });

  it("has a Ledger with no note, no paper unmarked, nothing missing and no problem", () => {
    render(<App />);
    openTab("Ledger");
    expect([...worth().querySelectorAll(":scope > p")].map((p) => p.textContent)).toEqual([
      "These check what's entered. They aren't legal advice, and the company's counsel's records decide.",
      "Nothing to check.",
    ]);
    // No note, and none tagged on an event; the company's record is entered.
    expect(worth().querySelector(":scope > .worth-checking__list")).toBeNull();
    expect(ledger().querySelectorAll(".rounds__warning")).toHaveLength(0);
    expect(worth().querySelector(".worth-checking__company")).toBeNull();
    expect(within(ledger()).getByRole("region", { name: "Company" }).textContent).toContain("Incorporated in Delaware on Feb 1, 2021");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    // The one list left is the differences within its prices' rounding, closed.
    expect(folds().map((f) => [lineOf(f), f.open])).toEqual([["8 differences within the rounding of the papers' prices", false]]);
    // Every paper each event lists is marked, on its form too.
    for (const edit of within(ledger()).getAllByRole("button", { name: /^Edit ./ })) fireEvent.click(edit);
    const boxes = [...ledger().querySelectorAll<HTMLInputElement>(".papers input[type=checkbox]")];
    expect(boxes).toHaveLength(23);
    expect(boxes.every((b) => b.checked)).toBe(true);
  });

  it("has the last event's table on the Table as of its date", () => {
    render(<App />);
    openTab("Table");
    fireEvent.change(document.getElementById("table-as-of")!, { target: { value: "2025-03-31" } });
    expect(table().textContent).toContain("Cobalt Family Office LLC");
    expect(within(table()).queryAllByRole("alert")).toEqual([]);
  });

  it("lists a paper once it's unticked, and has nothing to check once it's ticked again", () => {
    render(<App />);
    openTab("Ledger");
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Common Stock issued" })[0]!);
    const box = ledger().querySelector<HTMLInputElement>(".papers input[type=checkbox]")!;
    fireEvent.click(box);
    expect(folds().map((f) => [lineOf(f), f.open])).toEqual([["1 paper not marked as had", false], ["8 differences within the rounding of the papers' prices", false]]);
    expect(within(worth()).queryByText("Nothing to check.")).toBeNull();
    fireEvent.click(box);
    expect(folds()).toHaveLength(1);
    expect(within(worth()).getByText("Nothing to check.")).toBeTruthy();
  });

  it("takes a trial round on Modeling, its record as it was", async () => {
    render(<App />);
    const recordOf = (text: string) => {
      const { modeling: _modeling, view: _view, ...record } = JSON.parse(text) as Json;
      return JSON.stringify(record);
    };
    const before = recordOf(await save());
    openTab("Rounds");
    click("Add a round");
    const round = within(rounds()).getByRole("heading", { level: 3, name: /^1\. Series C Preferred, a priced round$/ }).closest("li")!;
    const type = (label: string, value: string) => fireEvent.change(within(round).getByLabelText(label), { target: { value } });
    type("Date", "2026-06-30");
    type("Pre-money valuation ($)", "100000000");
    type("Investor", (within(round).getByRole("option", { name: "Cobalt Family Office LLC" }) as HTMLOptionElement).value);
    type("Amount ($)", "20000000");
    expect(within(rounds()).queryAllByRole("alert")).toEqual([]);
    const saved = await save();
    expect((JSON.parse(saved) as Json).modeling.rounds.map((r: Json) => [r.id, r.type])).toEqual([["series_c", "priced_round"]]);
    expect(recordOf(saved)).toBe(before);
    // The payouts are on the table after it. By hand: Ana's 5,500,000 of about 42.5 million fully diluted, then × 100/120.
    openTab("Payouts");
    expect(screen.getByText(/^That's/).textContent).toMatch(/for 10\.8% of the company/);
  });

  it("is saved with its papers marked, and opens again byte for byte", async () => {
    render(<App />);
    const text = await save();
    const file = JSON.parse(text) as Json;
    const { company, holders, plan, events } = caseJson("ledger-04-millrace-recorded/inputs.json");
    expect([file.name, file.company, file.holders, file.plan, file.events]).toEqual(["Millrace Robotics (fictional)", company, holders, plan, events]);
    expect(Object.keys(file.documents)).toEqual((events as Json[]).map((e) => e.id));
    expect(Object.values(file.documents as Record<string, Json[]>).flat().every((p) => p.have === true)).toBe(true);
    // The plan's first reserve is its adoption, which comes with the plan itself.
    expect(file.documents.option_pool).toEqual([{ paper: "The equity plan", have: true }, { paper: "Board consent", have: true }, { paper: "Stockholder consent", have: true }]);
    expect(file.company_documents).toEqual([{ paper: "Certificate of incorporation", have: true }]);
    await openFile("saved.json", text);
    expect(await save()).toBe(text);
  });
});

describe("the two lists that start closed", () => {
  const upload = async (name: string, company: string) => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Open a cap table export/), {
      target: { files: packageFiles(name).map((f) => new File([JSON.stringify(f.content)], f.name, { type: "application/json" })) },
    });
    return await screen.findByRole("region", { name: `Importing ${company}` });
  };
  const use = async () => {
    click("Use this cap table");
    await screen.findByText(/^Imported .* with its history\./);
  };
  /** Opens a list as a keyboard does: focus on its line, which Enter and Space click in a browser. */
  const openFold = (fold: HTMLDetailsElement) => {
    // The line is the fold's own `summary`, which a browser puts in the tab order and opens on Enter and Space.
    const line = fold.firstElementChild as HTMLElement;
    expect([line.tagName, line.hasAttribute("tabindex")]).toEqual(["SUMMARY", false]);
    line.focus();
    expect(document.activeElement).toBe(line);
    fireEvent.click(line);
  };
  /** How many papers a list names, "Event 1, Common Stock issued: Stock purchase agreement, Board consent" being two. */
  const papersNamed = (fold: Element) => [...fold.querySelectorAll(".worth-checking__papers li")].reduce((n, li) => n + li.textContent!.split(": ").at(-1)!.split(", ").length, 0);

  it("on Quillfern opened with its history: every paper unmarked, behind one line with their count; its two notes open", async () => {
    await upload("ocf-12-ledger", "Quillfern Labs, Inc.");
    await use();
    // Its notes, in the open, before the lists.
    expect(worth().querySelectorAll(":scope > .worth-checking__list ul > li")).toHaveLength(2);
    // It has no difference within a price's rounding, so the papers are the one list. By hand, from history-01's events:
    // 2 each for its 3 stock issuances and 6 grants, 3 each for its split, its plan and its 2 rounds, 1 each for its
    // SAFEs, 2 cancellations, 2 exercises, repricing, 2 transfers and repurchase, and the certificate: 40.
    expect(folds().map((f) => [lineOf(f), f.open])).toEqual([["40 papers not marked as had", false]]);
    const papers = folds()[0]!;
    expect(papersNamed(papers)).toBe(40);
    openFold(papers);
    expect(papers.open).toBe(true);
    openFold(papers);
    expect(papers.open).toBe(false);
  });

  it("on Millrace's export opened with its history: both, each with its count, each opening on its own, and staying open as papers are marked", async () => {
    const panel = await upload("ocf-11-millrace", "Millrace Robotics, Inc.");
    fireEvent.click(within(within(panel).getByRole("group", { name: "Does Series B Preferred participate?" })).getByLabelText(/^Participating, without a cap/));
    await use();
    expect(worth().querySelectorAll(":scope > .worth-checking__list ul > li")).toHaveLength(1);
    const [papers, rounding] = folds();
    expect(folds().map((f) => f.open)).toEqual([false, false]);
    // By hand, from history-02's events: 2 each for its 3 stock issuances and 6 grants, 3 each for its plan and its 3
    // rounds, 1 for each of its 2 rounds of SAFEs, and the certificate: 33.
    expect([lineOf(papers!), papersNamed(papers!)]).toEqual(["33 papers not marked as had", 33]);
    expect(lineOf(rounding!)).toBe("2 differences within the rounding of the papers' prices");
    expect(rounding!.querySelectorAll(".worth-checking__list ul > li")).toHaveLength(2);
    openFold(papers!);
    expect(folds().map((f) => f.open)).toEqual([true, false]);
    // One marked: one fewer on its line, and the list is still open.
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Common Stock issued" })[0]!);
    fireEvent.click(ledger().querySelector<HTMLInputElement>(".papers input[type=checkbox]:not(:checked)")!);
    expect(lineOf(folds()[0]!)).toBe("32 papers not marked as had");
    expect(folds().map((f) => f.open)).toEqual([true, false]);
    openFold(folds()[1]!);
    expect(folds().map((f) => f.open)).toEqual([true, true]);
  });
});

describe("a file saved from an example the page had until 12d4", () => {
  const results = JSON.parse(fixture("results-12d3.json")) as Record<string, ReturnType<typeof payoutsAtBreakpoints> & { headline: string }>;

  it.each(["millrace-saved-12d3.json", "simple-example-saved-12d3.json"])("%s opens as before, pays what it paid, and saves back byte for byte", async (name) => {
    render(<App />);
    const text = fixture(name);
    await openFile(name, text);
    const { headline: was, ...paid } = results[name]!;
    expect(shown()).toEqual(["Modeling", "Payouts"]);
    expect(headline()).toBe(was);
    expect(payoutsAtBreakpoints(exitOf(text))).toEqual(paid);
    expect(await save()).toBe(text);
  });

  it("the worked-out Millrace's still has its notes on the Ledger, and the simple example's case 4's answer", async () => {
    render(<App />);
    await openFile("millrace-saved-12d3.json", fixture("millrace-saved-12d3.json"));
    openTab("Ledger");
    expect(worth().querySelectorAll(":scope > .worth-checking__list ul > li")).toHaveLength(5);
    expect(worth().querySelector(".worth-checking__company")!.textContent).toContain("The company's record isn't entered");
    // At $40M Seed is held at its $9M cap; common shares $31M, and Founder A has 6 of the 8 million common.
    await openFile("simple-example-saved-12d3.json", fixture("simple-example-saved-12d3.json"));
    expect(headline()).toBe("At $40M you get $23.3M");
    expect(screen.getByText(/58\.1% of the proceeds, for 60\.0% of the company \(fully diluted\)\./)).toBeTruthy();
    expect(await screen.findByText("You get nothing below $3M.")).toBeTruthy();
  });
});

describe("a file saved from the blank company the page had until 12f", () => {
  type Kept = ReturnType<typeof payoutsAtBreakpoints> & { shown: [string, string]; headline: string };
  const results = JSON.parse(fixture("results-12d4.json")) as Record<string, Kept>;

  it.each(["blank-company-saved-12d4.json", "blank-company-built-12d4.json"])("%s opens where it was saved, pays what it paid, and saves back byte for byte", async (name) => {
    render(<App />);
    const text = fixture(name);
    await openFile(name, text);
    const { shown: where, headline: was, ...paid } = results[name]!;
    expect(shown()).toEqual(where);
    expect(screen.queryAllByRole("alert")).toEqual([]);
    // It's a file's now, and the start it came from isn't offered beside it.
    expect([...(screen.getByLabelText(/Start from/) as HTMLSelectElement).options].map((o) => o.textContent)).toEqual([
      "Millrace Robotics (fictional)", "Type in a cap table", "My company (from a file)",
    ]);
    expect(payoutsAtBreakpoints(exitOf(text))).toEqual(paid);
    expect(await save()).toBe(text);
    openTab("Payouts");
    expect(headline()).toBe(was);
  });

  it("is the same company the papers' start gives once its founder's stock is entered, but for the event's id", async () => {
    render(<App />);
    startCompany();
    expect((await save()).replaceAll('"issue",\n      "date"', '"founding",\n      "date"').replace('"after_event": "issue"', '"after_event": "founding"')).toBe(fixture("blank-company-saved-12d4.json"));
  });
});
