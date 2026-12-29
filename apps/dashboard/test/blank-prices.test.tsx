// 13a: the three prices the page filled in on a class just added, an option's and a warrant's strike of 0 and a series'
// original issue price of 1, start blank, from the first outside user's report: 8,000,000 founder common and 2,000,000
// employee options whose strike was never entered paid the employees $200,000 of a $1M exit, and nothing said so. Each
// behaves as every blank in something just added does (P17), and a file saved with the old values keeps them.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { ledger, openTab, payouts, table } from "./parts.ts";

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const status = () => document.querySelector(".editor__status")!;
const banners = () => [...payouts().querySelectorAll(".notice--problem")].map((n) => n.textContent);
const errorOf = (field: HTMLElement) => document.getElementById(`${field.id}-error`)?.textContent ?? null;
const hintOf = (field: HTMLElement) => document.getElementById(`${field.id}-hint`)?.textContent ?? null;
const strike = () => screen.getByLabelText("Strike price ($ a share)") as HTMLInputElement;
const issuePrice = () => screen.getByLabelText("Original issue price ($ a share)") as HTMLInputElement;
const cell = (name: string) => screen.getByRole("textbox", { name });
const exitAt = (value: string) => {
  openTab("Payouts");
  const box = screen.getByRole("textbox", { name: "Exit value" });
  type(box, value);
  fireEvent.keyDown(box, { key: "Enter" });
};
/** What each holder gets at the exit value shown, by name. */
const paid = () =>
  Object.fromEntries(
    within(within(payouts()).getByRole("table"))
      .getAllByRole("row")
      .flatMap((row) => {
        const name = within(row).queryByRole("rowheader")?.textContent?.replace(/ \(you\)|[\d.]+% of the proceeds.*$/g, "");
        const amount = [...row.querySelectorAll("td")].map((td) => td.textContent!).find((t) => t.startsWith("$"));
        return name && amount ? [[name, amount]] : [];
      }),
  );

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};

/** The report's company, typed in: a founder's 8,000,000 common, and a second holder. */
function typedIn(second: string) {
  render(<App />);
  type(screen.getByLabelText(/Start from/), "scratch");
  openTab("Ledger");
  type(cell("Founder, Common Stock"), "8,000,000");
  click("Add a holder");
  type(screen.getAllByRole("textbox", { name: "Holder name" }).at(-1)!, second);
}

/** Every place the page says it: the Ledger's status, a status and not an alert; the Payouts' banner; and a save. */
function leftToFillIn(names: string) {
  openTab("Ledger");
  expect(status().textContent).toBe(`Left to fill in: ${names}. Until then, the payouts are from before this change. Go to the field`);
  expect(status().getAttribute("role")).toBe("status");
  expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
  openTab("Payouts");
  expect(banners()).toEqual([`The cap table isn't finished, so these payouts are from before your last change. Left to fill in: ${names}. Finish it`]);
  const saves = downloads.length;
  click("Save");
  expect(screen.getByText(`Not saved: the cap table isn't finished. Left to fill in: ${names}.`)).toBeTruthy();
  expect(downloads).toHaveLength(saves);
}

describe("a class just added has no price until one is typed", () => {
  it("an option class: its strike blank and named, the payouts held, then filled in", () => {
    typedIn("Employees");
    exitAt("$1M");
    expect(headline()).toBe("At $1M you get $1M");
    openTab("Ledger");
    click("Add an option class");
    expect(strike().value).toBe("");
    expect(hintOf(strike())).toBe("0 for RSUs.");
    // Not an error by the field until it's been left.
    expect(errorOf(strike())).toBeNull();
    leftToFillIn("New option class' strike price");
    openTab("Ledger");
    fireEvent.blur(strike());
    expect(errorOf(strike())).toBe("New option class' strike price can't be blank.");
    // What's typed after it waits with it: the payouts are still the founder's alone.
    type(cell("Employees, New option class"), "2,000,000");
    openTab("Payouts");
    expect(headline()).toBe("At $1M you get $1M");
    expect(paid()).toEqual({ Founder: "$1,000,000.00", Total: "$1,000,000.00" });
    openTab("Ledger");
    click("Go to the field");
    expect(document.activeElement).toBe(strike());
    type(strike(), "0.05");
    expect(errorOf(strike())).toBeNull();
    // 2,000,000 options at $0.05 add $100,000 to $1M: $1.1M over 10,000,000 shares is $0.11 a share.
    expect(status().textContent).toBe("At $1M, Founder gets $880K. Every change updates the payouts.");
    openTab("Payouts");
    expect(banners()).toEqual([]);
    expect(paid()).toMatchObject({ Founder: "$880,000.00", Employees: "$120,000.00" });
  });

  it("a warrant class: its strike and what it buys, both named, the payouts held, then filled in", () => {
    typedIn("Lender L");
    exitAt("$1M");
    openTab("Ledger");
    click("Add a warrant class");
    expect(strike().value).toBe("");
    // The RSU line is the option strike's alone.
    expect(hintOf(strike())).toBeNull();
    expect(errorOf(strike())).toBeNull();
    leftToFillIn("New warrant class' strike price and what New warrant class buys");
    openTab("Ledger");
    fireEvent.blur(strike());
    expect(errorOf(strike())).toBe("New warrant class' strike price can't be blank.");
    choose(screen.getByLabelText("It buys"), "Common stock");
    type(cell("Lender L, New warrant class"), "2,000,000");
    leftToFillIn("New warrant class' strike price");
    expect(headline()).toBe("At $1M you get $1M");
    openTab("Ledger");
    type(strike(), "0.05");
    openTab("Payouts");
    expect(banners()).toEqual([]);
    expect(paid()).toMatchObject({ Founder: "$880,000.00", "Lender L": "$120,000.00" });
  });

  it("a preferred series: its original issue price blank and named, the payouts held, then filled in", () => {
    typedIn("Investor X");
    exitAt("$1M");
    openTab("Ledger");
    click("Add a preferred series");
    expect(issuePrice().value).toBe("");
    expect(errorOf(issuePrice())).toBeNull();
    // Its preference is the standard term, shown on the form: 1x, non-participating.
    expect((screen.getByLabelText("Preference (× the issue price)") as HTMLInputElement).value).toBe("1");
    expect((screen.getByLabelText("Participation") as HTMLSelectElement).value).toBe("non_participating");
    leftToFillIn("New preferred series' original issue price");
    openTab("Ledger");
    fireEvent.blur(issuePrice());
    expect(errorOf(issuePrice())).toBe("New preferred series' original issue price can't be blank.");
    type(cell("Investor X, New preferred series"), "2,000,000");
    openTab("Payouts");
    expect(headline()).toBe("At $1M you get $1M");
    openTab("Ledger");
    type(issuePrice(), "0.25");
    // 2,000,000 at $0.25 is owed $500,000, more than converting to a fifth of $1M.
    openTab("Payouts");
    expect(banners()).toEqual([]);
    expect(paid()).toMatchObject({ Founder: "$500,000.00", "Investor X": "$500,000.00" });
  });

  it("all three added at once: every one named, by the names they've been given", () => {
    typedIn("Employees");
    click("Add an option class");
    type(within(screen.getByRole("heading", { name: "Classes of stock" }).closest("section")!).getAllByLabelText("Class name").at(-1)!, "2021 options");
    click("Add a warrant class");
    click("Add a preferred series");
    type(within(screen.getByRole("group", { name: "New preferred series" })).getByLabelText("Name"), "Seed Preferred");
    leftToFillIn("2021 options' strike price, New warrant class' strike price, what New warrant class buys and Seed Preferred's original issue price");
  });

  it("a class added to a cap table a trial round is on: the same, and the round waits with it", () => {
    typedIn("Employees");
    exitAt("$1M");
    openTab("Rounds");
    click("Add a round");
    const round = document.getElementById("panel-rounds")!;
    type(within(round).getByLabelText("Pre-money valuation ($)"), "8M");
    type(within(round).getByLabelText("Amount ($)"), "2M");
    choose(within(round).getByLabelText("Investor"), "Employees");
    openTab("Payouts");
    const before = headline();
    // $2M preference on $1M: the new investor takes it all.
    expect(before).toBe("At $1M you get $0");
    openTab("Ledger");
    click("Add an option class");
    expect(strike().value).toBe("");
    expect(errorOf(strike())).toBeNull();
    // Until 13a a blank on a table with a trial round on it, a SAFE's amount say, was an alert in the engine's words,
    // "\"\" is not an exact number", and Payouts said the problem was in Modeling's trial events.
    leftToFillIn("New option class' strike price");
    expect(headline()).toBe(before);
    click("Finish it");
    expect(document.activeElement).toBe(strike());
    fireEvent.blur(strike());
    expect(errorOf(strike())).toBe("New option class' strike price can't be blank.");
    type(strike(), "1");
    openTab("Payouts");
    expect(banners()).toEqual([]);
    openTab("Ledger");
    // The other classes' prices, and what was blank there before 13a, a SAFE's: every one named at once.
    click("Add a warrant class");
    click("Add a preferred series");
    click("Add a SAFE");
    choose(within(screen.getByRole("group", { name: "SAFE 1" })).getByLabelText("Holder"), "Employees");
    leftToFillIn(
      "New warrant class' strike price, what New warrant class buys, New preferred series' original issue price, Employees' SAFE valuation cap and Employees' SAFE amount",
    );
  });
});

describe("a class added to an imported cap table a trial round is on", () => {
  it("the Table and the export say what's left, rather than give the table from before it as if it were whole", async () => {
    render(<App />);
    // Quillfern's export, imported as a cap table dated Dec 31, 2025, as the page saved it (11j1b's fixture).
    await openFile("quillfern-saved-11j1a.json", readFileSync(resolve(import.meta.dirname, "fixtures/quillfern-saved-11j1a.json"), "utf8"));
    openTab("Rounds");
    click("Add a round");
    const round = document.getElementById("panel-rounds")!;
    const investor = within(round).getByLabelText("Investor") as HTMLSelectElement;
    type(within(round).getByLabelText("Pre-money valuation ($)"), "20M");
    type(within(round).getByLabelText("Amount ($)"), "5M");
    type(investor, investor.options[1]!.value);
    openTab("Payouts");
    expect(banners()).toEqual([]);
    openTab("Table");
    const rows = within(table()).getAllByRole("row").map((r) => r.textContent);
    openTab("Ledger");
    click("Add an option class");
    openTab("Table");
    const left = "Left to fill in: New option class' strike price.";
    expect(table().querySelector(".as-of__problem")!.textContent).toBe(`The record isn't finished. ${left} Finish it This table is the record's from before your last change.`);
    expect(within(table()).getAllByRole("row").map((r) => r.textContent)).toEqual(rows);
    click("Export to OCF");
    expect(within(table()).getByText(`Not exported: the record isn't finished. ${left}`)).toBeTruthy();
    fireEvent.click(within(table()).getByRole("button", { name: "Finish it" }));
    expect(document.activeElement!.id).toMatch(/^edit-strike-/);
    type(document.activeElement as HTMLElement, "2");
    openTab("Table");
    expect(table().querySelector(".as-of__problem")).toBeNull();
  });
});

describe("the report's numbers: 8,000,000 founder common and 2,000,000 employee options, at a $1M exit", () => {
  function report(price: string) {
    typedIn("Employees");
    click("Add an option class");
    type(cell("Employees, New option class"), "2,000,000");
    type(strike(), price);
    exitAt("$1M");
  }

  it("a 0 that's typed is a strike of 0, as RSUs are entered: the employees get $200,000", () => {
    report("0");
    expect(banners()).toEqual([]);
    expect(paid()).toMatchObject({ Founder: "$800,000.00", Employees: "$200,000.00" });
  });

  it("at a $1 strike they get nothing: a share is worth $0.125", () => {
    report("1");
    expect(banners()).toEqual([]);
    expect(paid()).toMatchObject({ Founder: "$1,000,000.00", Employees: "$0.00" });
  });

  it("saved with a strike of 0 and opened again, it's 0 still, and pays the same", async () => {
    report("0");
    click("Save");
    const text = await downloads[0]!.text();
    expect(JSON.parse(text).events[0].cap_table.securities[1]).toEqual({ id: "new_option_class", name: "New option class", kind: "option", strike: "0" });
    type(screen.getByLabelText(/Start from/), "scratch");
    await openFile("report.json", text);
    expect(paid()).toMatchObject({ Founder: "$800,000.00", Employees: "$200,000.00" });
    openTab("Ledger");
    expect(strike().value).toBe("0");
    expect(errorOf(strike())).toBeNull();
    expect(status().textContent).toBe("At $1M, Founder gets $800K. Every change updates the payouts.");
  });
});

describe("a file saved before 13a, with each price as the page filled it in", () => {
  const text = readFileSync(resolve(import.meta.dirname, "fixtures/typed-in-saved-12e.json"), "utf8");

  it("keeps its strikes of 0 and its issue price of 1, pays what it paid, and saves back the same", async () => {
    render(<App />);
    await openFile("typed-in-saved-12e.json", text);
    // $50M over 12,500,000 shares, everyone converted or exercised, is $4 a share.
    expect(banners()).toEqual([]);
    expect(paid()).toMatchObject({ Founder: "$32,000,000.00", Employees: "$6,000,000.00", "Lender L": "$2,000,000.00", "Investor X": "$10,000,000.00" });
    openTab("Ledger");
    expect((screen.getAllByLabelText("Strike price ($ a share)") as HTMLInputElement[]).map((s) => s.value)).toEqual(["0", "0"]);
    expect(issuePrice().value).toBe("1");
    expect(status().textContent).toBe("At $50M, Founder gets $32M. Every change updates the payouts.");
    openTab("Payouts");
    click("Save");
    expect(await downloads[0]!.text()).toBe(text);
  });
});
