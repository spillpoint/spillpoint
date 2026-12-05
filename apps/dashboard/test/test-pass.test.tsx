// 11l3: fixes from a test pass of spillpoint.io, each item by its number in the step's list, clicked through in a
// simulated browser. Items an earlier test file covers are checked there, changed where a text changed:
// - 1 and 2 in rounds-editor (a trial round's investor, its blanks), editor (a SAFE's and a carve-out's), ledger (a
//   split's class), record-cards (the Company card's authorized row) and setup (a founder's stock)
// - 6 and 7 in ledger ("a refused event")
// - 11 in app; 16 in modeling, editor and rounds-editor; 18's dated events in table-as-of; 19 in modeling and the
//   other files whose trial events are numbered; 20 in rounds-editor and editor; 23 in the fund page's chart test.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import examples from "virtual:examples";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { EXPORT_LINE_SHORT, PAPERS_LINE_SHORT } from "../src/firstVisit.ts";
import { analysed } from "./analysis.ts";
import { ledger, openTab, payouts, rounds, shown, table } from "./parts.ts";

type Json = Record<string, unknown>;

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const panel = () => document.querySelector<HTMLElement>("[data-tab]:not([hidden])")!;
const card = (title: RegExp) => within(panel()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const lastEvent = () => [...ledger().querySelectorAll<HTMLElement>(".rounds__event")].at(-1)!;
const addEvent = (label: string) => {
  choose(within(ledger()).getByLabelText("Type of event"), label);
  click("Add it at the end");
};
const exitBox = (value: string) => {
  const box = screen.getByRole("textbox", { name: "Exit value" });
  type(box, value);
  fireEvent.keyDown(box, { key: "Enter" });
};
const banners = () => [...payouts().querySelectorAll(".notice--problem")].map((n) => n.textContent);
const errorOf = (field: HTMLElement) => document.getElementById(`${field.id}-error`)?.textContent ?? null;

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

describe("errors and banners", () => {
  it("1. a holder select in a new event starts on \"Choose one\", even once a holder is added after it", () => {
    render(<App />);
    click("Start from your company's papers");
    click("2. Founders' stock");
    click("Add a founder's stock");
    const holders = within(within(ledger().querySelector<HTMLElement>(".setup")!).getByRole("region", { name: "Holders" }));
    fireEvent.click(holders.getByRole("button", { name: "Add a holder" }));
    type(holders.getByLabelText("Holder name"), "Alex Founder");
    const holder = within(ledger().querySelector<HTMLElement>(".setup__event")!).getByLabelText("Holder") as HTMLSelectElement;
    expect([...holder.options].map((o) => o.textContent)).toEqual(["Choose one", "Alex Founder"]);
    expect(holder.selectedOptions[0]!.textContent).toBe("Choose one");
    // Not an error until it's left (item 2), and then named by its line.
    expect(errorOf(holder)).toBeNull();
    fireEvent.blur(holder);
    expect(errorOf(holder)).toBe("Holder 1 can't be blank.");
    choose(holder, "Alex Founder");
    expect(errorOf(holder)).toBeNull();
  });

  it("2. a new payment schedule's blanks are what's left to finish, every one named, each by its field once left", () => {
    render(<App />);
    click("Add a payment schedule");
    expect(banners()).toEqual([
      "The exit terms, below, aren't finished, so these payouts are from before your last change. Left to fill in: the Closing payment's amount and the Earnout payment's amount. Finish it",
    ]);
    expect(within(payouts()).queryAllByRole("alert")).toEqual([]);
    const amounts = within(payouts()).getAllByLabelText("Amount ($)");
    expect(amounts.map(errorOf)).toEqual([null, null]);
    fireEvent.blur(amounts[1]!);
    expect(amounts.map(errorOf)).toEqual([null, "The Earnout payment's amount can't be blank."]);
    // The payouts hold at before the change.
    expect(headline()).toBe("At $100M you get $9.75M");
    type(amounts[0]!, "100M");
    type(amounts[1]!, "200M");
    expect(banners()).toEqual([]);
  });

  it("2. the Company card's new authorized row: listed, and its shares named by its class once one is chosen", () => {
    render(<App />);
    openTab("Ledger");
    const company = within(ledger()).getByRole("region", { name: "Company" });
    fireEvent.click(within(company).getByRole("button", { name: "Enter it" }));
    click("Add a class");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    openTab("Payouts");
    expect(banners()[0]).toBe(
      "The record, on the Ledger, isn't finished, so these payouts are from before your last change. Left to fill in: the class authorized and the shares authorized. Finish it",
    );
    openTab("Ledger");
    const again = within(within(ledger()).getByRole("region", { name: "Company" }));
    choose(again.getByLabelText("Class"), "Common Stock");
    openTab("Payouts");
    expect(banners()[0]).toContain("Left to fill in: Common Stock's shares authorized.");
  });

  it("3. a setup step is \"Entered\" only once what's in it has no problem", () => {
    render(<App />);
    click("Start from your company's papers");
    const statuses = () => [...ledger().querySelectorAll(".setup__item")].map((li) => li.textContent);
    click("2. Founders' stock");
    const holders = within(within(ledger().querySelector<HTMLElement>(".setup")!).getByRole("region", { name: "Holders" }));
    fireEvent.click(holders.getByRole("button", { name: "Add a holder" }));
    type(holders.getByLabelText("Holder name"), "Founder A");
    click("Add a founder's stock");
    expect(statuses()[1]).toBe("2. Founders' stockNot finished");
    const stock = within(ledger().querySelector<HTMLElement>(".setup__event")!);
    choose(stock.getByLabelText("Holder"), "Founder A");
    expect(statuses()[1]).toBe("2. Founders' stockNot finished");
    type(stock.getByLabelText("Shares"), "-5");
    expect(statuses()[1]).toBe("2. Founders' stockNot finished");
    type(stock.getByLabelText("Shares"), "4,000,000");
    expect(statuses()[1]).toBe("2. Founders' stockEntered");
  });

  it("4. the Payouts banner says the exit terms for the range, a carve-out or a schedule, and the cap table for the cap table", () => {
    render(<App />);
    type(screen.getByLabelText("From"), "400M");
    expect(banners()).toEqual([
      "Your last change to the exit terms, below, has a problem, so these payouts are from before it. The high end must be above the low end Fix it",
    ]);
    type(screen.getByLabelText("From"), "0");
    click("Add a carve-out");
    const carve = within(payouts().querySelector<HTMLElement>("#edit-carve-out")!);
    choose(carve.getByLabelText("Recipient 1"), "Ana Ortiz");
    type(carve.getByLabelText("Percent of the exit value in it (%)"), "5");
    type(carve.getByLabelText("Their share of it (%)"), "60");
    expect(banners()[0]).toMatch(/^Your last change to the exit terms, below, has a problem, so these payouts are from before it\. The recipients' percentages add up to 60, not 100/);
    // A cap table edited directly.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "edge-04-participating-capped" } });
    openTab("Ledger");
    type(within(ledger()).getAllByRole("textbox", { name: /, Common/ })[0]!, "lots");
    openTab("Payouts");
    expect(banners()[0]).toMatch(/^Your last change to the cap table has a problem, so these payouts are from before it\./);
  });

  it("5. the range's message goes under the field just changed, in the exit box's words, and its ends show as amounts", () => {
    render(<App />);
    const from = screen.getByLabelText("From");
    const to = screen.getByLabelText("To");
    expect([(from as HTMLInputElement).value, (to as HTMLInputElement).value]).toEqual(["$0", "$300,000,000"]);
    type(from, "400M");
    expect([errorOf(from), errorOf(to)]).toEqual(["The high end must be above the low end", null]);
    type(from, "0");
    type(to, "100");
    expect([errorOf(from), errorOf(to)]).toEqual([null, null]);
    type(to, "$300M");
    type(from, "-5M");
    expect(errorOf(from)).toBe("The lowest exit value can't be below $0.");
    type(from, "lots");
    expect(errorOf(from)).toBe("Type an amount like 25000000, $25M or 2.5B.");
    type(from, "$0");
    expect(errorOf(from)).toBeNull();
    expect(banners()).toEqual([]);
  });

  it("6. a new stock split refused is named in the papers list as its card names it", () => {
    render(<App />);
    openTab("Ledger");
    addEvent("A stock split");
    const papers = [...ledger().querySelectorAll(".worth-checking__papers li")].map((li) => li.textContent);
    expect(papers).toContain("Event 11, Stock split: Charter amendment, Board consent, Stockholder consent");
    expect(papers.some((p) => p?.startsWith("split:"))).toBe(false);
  });

  it("8. the record's date help stays the Ledger's while the ledger can't build it, and a trial event's is Modeling's", async () => {
    const company = structuredClone(examples[0]!.company!) as { holders: Json[]; events: Json[] };
    company.events[4]!.date = "2023-01-01";
    render(<App />);
    await openFile("out-of-order.json", JSON.stringify({ format: "spillpoint", version: 8, name: "Millrace", ...company, modeling: { from: { after_event: "series_b" }, holders: [], rounds: [], range: ["0", "300000000"] } }));
    openTab("Ledger");
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Options granted" })[1]!);
    const date = within(card(/^7\. Options granted/)).getByLabelText("Date");
    expect(document.getElementById(`${date.id}-hint`)!.textContent).toBe("From its papers. A ledger keeps its events in date order; one without a date is worth checking.");
    // A trial event's, on Millrace as it opens.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "millrace" } });
    openTab("Rounds");
    click("Add a round");
    const trial = within(card(/^1\. Series C Preferred/)).getByLabelText("Date");
    expect(document.getElementById(`${trial.id}-hint`)!.textContent).toBe("Leave blank if it has none. A round that converts notes needs one, for their interest.");
  });

  it("9. the Company card says no payout reads it, and that every event is dated on or after the date of incorporation", () => {
    render(<App />);
    openTab("Ledger");
    expect(within(ledger()).getByRole("region", { name: "Company" }).querySelector(".card__intro")!.textContent).toBe(
      "From the certificate of incorporation. No payout reads it: the checks and the export do. Every event must be dated on or after the date of incorporation, so a date of incorporation after one stops the payouts until it's fixed.",
    );
  });

  it("10. a stock split that can't run says why at the top of its card when it's added, before any blank", () => {
    render(<App />);
    openTab("Ledger");
    addEvent("A stock split");
    const split = lastEvent();
    expect(split.querySelector(".rounds__problem")!.textContent).toBe(
      "This event has a problem, so the payouts can't update: Common Stock can't be split with options outstanding, preferred stock outstanding and shares reserved under the plan: how they'd adjust in the split isn't modeled",
    );
    // Its blanks wait until they're left.
    expect(split.querySelectorAll(".field-error")).toHaveLength(0);
    expect((within(split).getByLabelText("Class split") as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("Choose one");
    // The card's problem line comes before its form.
    const problem = split.querySelector(".rounds__problem")!;
    expect(problem.compareDocumentPosition(within(split).getByLabelText("Class split")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("notes from before a held change (11l3 review, item 1)", () => {
  it("leave the changed event's own off its card, and Worth checking says they're from before; once it builds, they're the new build's", () => {
    render(<App />);
    openTab("Ledger");
    const event7 = () => card(/^7\. Options granted/);
    const notes = () => [...event7().querySelectorAll(".rounds__warning")].map((w) => w.textContent);
    const heldLine = () => ledger().querySelector(".worth-checking__held")?.textContent ?? null;
    const listed = () => [...ledger().querySelectorAll(".worth-checking__list > li")].map((li) => li.querySelector("button")!.textContent);
    expect(notes()).toEqual([expect.stringMatching(/^Worth checking This event has no date/)]);
    expect(heldLine()).toBeNull();
    fireEvent.click(within(ledger()).getAllByRole("button", { name: "Edit Options granted" })[1]!);
    // Dated before event 6: held, as item 6 has it.
    type(within(event7()).getByLabelText("Date"), "2022-01-01");
    expect(within(event7()).getByRole("alert")).toBeTruthy();
    expect(notes()).toEqual([]);
    expect(heldLine()).toBe(
      "These are from the record as it was before your last change, which has a problem to fix first. They're checked again once it's fixed.",
    );
    // Its list is still the last build's, said so above it.
    expect(listed()).toContain("Event 7, Options granted");
    // Dated after event 6, it builds: no note about a date it no longer lacks, and none held.
    type(within(event7()).getByLabelText("Date"), "2022-07-15");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(notes()).toEqual([]);
    expect(heldLine()).toBeNull();
    expect(listed()).not.toContain("Event 7, Options granted");
    // Undated again, its note is the new build's.
    type(within(event7()).getByLabelText("Date"), "");
    expect(notes()).toEqual([expect.stringMatching(/^Worth checking This event has no date/)]);
  });

  it("say what's left to finish when the held change is only blanks", () => {
    render(<App />);
    openTab("Ledger");
    addEvent("Options granted");
    expect(ledger().querySelector(".worth-checking__held")!.textContent).toBe(
      "These are from the record as it was before your last change, which isn't finished. They're checked again once it is.",
    );
  });
});

describe("payouts", () => {
  it("12. at a $0 exit, each share of the proceeds is a dash, the total's and the headline's too", () => {
    render(<App />);
    exitBox("0");
    expect(screen.getByText(/^That's/).textContent).toMatch(/^That's — of the proceeds, for 12\.9% of the company/);
    const totals = [...screen.getByRole("table").querySelectorAll("tfoot td")].map((td) => td.textContent);
    expect(totals).toEqual(["$0.00", "—", "100.0%"]);
    const shares = [...screen.getByRole("table").querySelectorAll("tbody td:nth-child(3)")].map((td) => td.textContent);
    expect(new Set(shares)).toEqual(new Set(["—"]));
    exitBox("100M");
    expect(screen.getByText(/^That's/).textContent).toMatch(/^That's 9\.8% of the proceeds/);
  });

  it("13. a payment schedule that doesn't add up to the exit value says so: its total, the difference, and which amount each part uses", () => {
    render(<App />);
    click("Add a payment schedule");
    const amounts = within(payouts()).getAllByLabelText("Amount ($)");
    type(amounts[0]!, "100M");
    type(amounts[1]!, "10M");
    exitBox("136M");
    expect(payouts().querySelector(".payments__total")!.textContent).toBe(
      "Its payments come to $110,000,000, $26,000,000 less than the $136,000,000 exit value. The takes below are on the payments, $110,000,000 if every one is paid. The headline, the slider, the curves and who gets what above are on the $136,000,000 exit value.",
    );
    exitBox("110M");
    expect(payouts().querySelector(".payments__total")).toBeNull();
  });

  it("14. the line under the chart says what a filled mark and a hollow one mean", async () => {
    render(<App />);
    await analysed();
    expect(screen.getByText(/^A filled number marks a breakpoint/).textContent).toMatch(
      /^A filled number marks a breakpoint where Ana Ortiz's payout bends or jumps; a hollow one, where only others' payouts do\. /,
    );
  });
});

describe("first look", () => {
  it("15. says where Millrace is named that it's made up, and what its notes are for; not for a blank start", () => {
    render(<App />);
    expect(document.querySelector(".example-label__note")!.textContent).toBe(
      "A made-up company: its \"Worth checking\" notes and unmarked papers are there to show what the checks look for.",
    );
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "scratch" } });
    expect(document.querySelector(".example-label__note")).toBeNull();
  });

  it("17. sets the masthead, the notice and the tabs tighter on a phone, and the headline a size down", () => {
    // jsdom lays nothing out: the browser's measurements are in notes/review-11l3.md. These are the rules they come of.
    const css = readFileSync(resolve(import.meta.dirname, "../src/styles.css"), "utf8");
    const phone = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 360px)"));
    for (const rule of [
      ".notice { padding: 8px 12px; margin-bottom: 12px; font-size: 0.8125rem;",
      ".masthead__example { flex-direction: row;",
      ".start { row-gap: 6px; }",
      ".example-label__note { font-size: 0.75rem;",
      ".founder__headline { font-size: 1.75rem;",
      ".tabs [role=\"tab\"] { padding: 5px 12px; }",
      ".founder + .notice, .card--quiet + .notice, .nothing-yet + .notice { margin-top: 12px; }",
    ]) {
      expect(phone).toContain(rule);
    }
  });

  describe("17, after review: on a phone's width", () => {
    // The page reads a phone's width as the stylesheet does, under 640px, by matchMedia, which jsdom hasn't.
    beforeEach(() => {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: (query: string) => ({ matches: query === "(max-width: 640px)", media: query, addEventListener: () => {}, removeEventListener: () => {} }),
      });
    });
    afterEach(() => {
      delete (window as { matchMedia?: unknown }).matchMedia;
    });
    const notice = () => screen.getByRole("complementary", { name: "Before you rely on this" });

    it("puts the notice after the payouts card on Payouts, in full, and at the top elsewhere; the start lines are a line each", () => {
      render(<App />);
      expect([...document.querySelectorAll(".start__line")].map((p) => p.textContent)).toEqual([EXPORT_LINE_SHORT, PAPERS_LINE_SHORT]);
      // On Payouts, the first thing after the payouts card, and only there: one notice on the page.
      expect(screen.getAllByRole("complementary", { name: "Before you rely on this" })).toHaveLength(1);
      expect(document.querySelector(".founder")!.nextElementSibling).toBe(notice());
      expect(notice().textContent).toBe(
        "The charter and the signed documents govern, not this tool. spillpoint models common terms with documented defaults; where your documents differ, they win. Everything runs on this computer: nothing you enter is sent anywhere.",
      );
      openTab("Ledger");
      expect(screen.getAllByRole("complementary", { name: "Before you rely on this" })).toHaveLength(1);
      expect(notice().compareDocumentPosition(document.querySelector("main")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("says on the short lines which file to bring and that nothing leaves the browser", () => {
      expect(EXPORT_LINE_SHORT).toBe("Carta's OCX report or an OCF export, never uploaded.");
      expect(PAPERS_LINE_SHORT).toBe("A step at a time. Nothing leaves this browser.");
    });
  });

  it("18. says why an event with no date isn't in the Table: it comes after the last event dated by then", () => {
    render(<App />);
    openTab("Table");
    type(within(table()).getByLabelText("As of"), "2023-01-01");
    openTab("Ledger");
    const badges = [...ledger().querySelectorAll(".rounds__later")].map((b) => b.textContent);
    // Millrace's event 7, grants with no date, then the Series A, dated Sep 30, 2023.
    expect(badges.slice(0, 2)).toEqual([
      "Not in the Table as of Jan 1, 2023: it has no date, and comes after the last event dated by then",
      "Not in the Table as of Jan 1, 2023: it's dated after then",
    ]);
  });

  it("19. numbers the tried events from 1 in \"The payouts use the cap table after\", the starting point unnumbered", () => {
    render(<App />);
    openTab("Rounds");
    click("Add a round");
    expect([...(within(rounds()).getByLabelText("The payouts use the cap table after") as HTMLSelectElement).options].map((o) => o.textContent)).toEqual([
      "The cap table it starts from",
      "1. Series C Preferred, a priced round (the last event)",
    ]);
    expect(within(rounds()).getByText(/^1 event tried/)).toBeTruthy();
  });
});

describe("words", () => {
  it("20. the pro-rata box fits a person or a fund, and says it's only for an investor whose papers give one", () => {
    render(<App />);
    openTab("Ledger");
    click("Edit Series A Preferred, a priced round");
    const box = within(card(/Series A Preferred/)).getAllByLabelText("Under their pro-rata right")[0]!;
    expect(document.getElementById(`${box.id}-hint`)!.textContent).toBe(
      "Only for an investor whose papers give them a pro-rata right: spillpoint works out the entitlement for anyone marked. No more than that entitlement; enter anything above it as a second, ordinary line.",
    );
  });

  it("21. the lot's hint and the Ledger's line, in plain words, the line right for one event", () => {
    render(<App />);
    openTab("Ledger");
    addEvent("Options granted");
    const lot = within(lastEvent()).getByLabelText("Lot (grant number)");
    expect(document.getElementById(`${lot.id}-hint`)!.textContent).toBe("If the papers give none, leave it blank: spillpoint names it after this event and the holder.");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.change(screen.getByLabelText(/Start from/), { target: { value: "scratch-rounds" } });
    expect(shown()).toEqual(["Cap table", "Ledger"]);
    expect(ledger().querySelector(".editor__built strong")!.textContent).toBe("The record is the company's one event, below, and the cap table after it.");
  });

  it("22. a space between \"with your changes\" and its \"Not saved\" tag", () => {
    render(<App />);
    openTab("Ledger");
    click("Edit Seed Preferred, a priced round");
    type(within(card(/Seed Preferred/)).getByLabelText("Pre-money valuation ($)"), "7M");
    expect(document.querySelector(".example-label")!.textContent).toMatch(/, with your changes Not saved$/);
  });
});
