// The company, the plan, holders' kind and the papers (11j2b2; notes/plan-2.0.md, sections 1, 2 and 4; P8), clicked
// through in a simulated browser.
//
// - **Saved and opened again byte for byte:** the Company and Equity plan cards, each holder's kind and an event's
//   papers, entered on Millrace's Ledger, saved as the ledger has them, and opened and saved again unchanged. No payout
//   reads any of them.
// - **The checks that read the company** (L1, L16) say nothing until it's entered, then the engine's words:
//   `no_authorized`, `over_authorized`, and an event dated before incorporation, refused on its event.
// - **The plan's question** is asked, never preset (L4): the engine's words until it's answered.
// - **A paper not marked as had** is in "Worth checking", under the line that these aren't legal advice, and leaves it
//   once marked.
// - **A SAFE or note not chosen yet** says "Choose one" (from the 11j2b1 review).
// - **A file's papers** are checked as it opens: an event the record hasn't, a paper twice.
//
// Every earlier file, the 11j1a fixtures and Quillfern's ledger pay as before: file.test.ts, saved-0.6.0.test.tsx,
// modeling.test.tsx and ledger.test.tsx, unchanged but for ledger.test.tsx's two clicks on a warning's link, which
// now look among the warnings, since the papers' list links to the same events.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { LedgerRefusal, buildLedger } from "spillpoint";
import type { LedgerWarning } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../src/App.tsx";
import { readFile } from "../src/file.ts";
import { withoutCodes } from "../src/format.ts";
import { usualPapers } from "../src/papers.ts";
import { draftFromRounds, eventsNaming, withStart } from "../src/roundsDraft.ts";
import { ledger, openTab } from "./parts.ts";

// The worked-out Millrace, which these tests need: the page opens on the recorded one since 12d4.
vi.mock("virtual:examples", () => import("./workedOut.ts"));

type Json = Record<string, unknown>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (select: HTMLElement, label: string) => type(select, within(select).getByRole("option", { name: label }).getAttribute("value")!);
const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const region = (name: string) => within(ledger()).getByRole("region", { name });
/** The headline payout, on Payouts, then back to the Ledger. */
const headline = () => {
  openTab("Payouts");
  const text = screen.getByRole("heading", { level: 1 }).textContent;
  openTab("Ledger");
  return text;
};
const cases = resolve(import.meta.dirname, "../../../cases");

let downloads: Blob[];
beforeEach(() => {
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => (downloads.push(blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const savedText = async (): Promise<string> => {
  click("Save");
  return downloads.at(-1)!.text();
};
const save = async (): Promise<Json> => JSON.parse(await savedText());
const openFile = async (name: string, text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], name, { type: "application/json" })] } });
  await screen.findByText(`Opened ${name}.`);
};
/** A saved file's record, as the engine's ledger reads it. */
const recordIn = (file: Json) => ({
  ...(file.company ? { company: file.company } : {}),
  holders: file.holders,
  ...(file.plan ? { plan: file.plan } : {}),
  events: file.events,
});
/** The warnings the engine's ledger gives on a saved file's record. */
const warningsIn = (file: Json): LedgerWarning[] => buildLedger(recordIn(file)).flatMap((t) => t.warnings);
/** "Worth checking"'s warnings, as the page lists them. */
const listed = () => [...region("Worth checking").querySelectorAll(".worth-checking__list ul > li")].map((li) => li.firstChild!.textContent);

/** A small company's ledger: Ana's founder stock and Ivy Fund's SAFE, outstanding. */
const small = {
  holders: [{ id: "ana", name: "Ana" }, { id: "ivy", name: "Ivy Fund" }],
  events: [
    { id: "founding", date: "2023-01-02", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ holder: "ana", shares: "10000000" }] },
    { id: "safe", date: "2023-03-01", type: "safes", safes: [{ id: "safe-1", holder: "ivy", purchase_amount: "500000", post_money_cap: "10000000" }] },
  ] as Json[],
};
const smallFile = (events: Json[] = small.events) =>
  JSON.stringify({ format: "spillpoint", version: 8, name: "Small Co", holders: small.holders, events, modeling: { from: { after_event: events.at(-1)!.id }, holders: [], rounds: [], range: ["0", "50000000"] } });
const lastEvent = () => within(ledger()).getAllByRole("listitem").filter((li) => li.classList.contains("rounds__event")).at(-1)!;

/** Opens the Company card and types into it. */
function enterCompany(fields: Record<string, string>) {
  const company = region("Company");
  const enter = within(company).queryByRole("button", { name: "Enter it" }) ?? within(company).queryByRole("button", { name: "Edit" });
  if (enter) fireEvent.click(enter);
  for (const [label, value] of Object.entries(fields)) type(within(region("Company")).getByLabelText(label), value);
}

describe("the company, the plan, holders' kind and the papers, on Millrace's Ledger", () => {
  it("are saved as the ledger has them, and opened and saved again byte for byte, with no payout changed", async () => {
    render(<App />);
    const before = headline();
    const plain = await save();
    expect(["company", "plan", "documents"].filter((k) => k in plain)).toEqual([]);
    openTab("Ledger");

    enterCompany({ "Legal name": "Millrace Robotics, Inc.", "State of incorporation": "Delaware", "Date of incorporation": "2021-01-15", "Par value ($ a share)": "$0.00001" });
    // 11o2, 12d3: the state's hint says how the OCF export reads it, outside the US too (O17).
    const stateField = within(region("Company")).getByLabelText("State of incorporation");
    expect(document.getElementById(stateField.getAttribute("aria-describedby")!.split(" ")[0]!)!.textContent).toBe(
      "Delaware or DE, say. The OCF export reads a US state by its name or its code, and a place outside the US by its country's code and its own, like CA-ON for Ontario, Canada.",
    );
    fireEvent.click(within(region("Company")).getByRole("button", { name: "Add a class" }));
    // 11l3, item 1: a new row's class starts unchosen; item 2: its blanks are listed, named, its shares by its class.
    expect((within(region("Company")).getByLabelText("Class") as HTMLSelectElement).value).toBe("");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    choose(within(region("Company")).getByLabelText("Class"), "Common Stock");
    const shares = within(region("Company")).getByLabelText("Shares authorized");
    fireEvent.blur(shares);
    expect(document.getElementById(`${shares.id}-error`)!.textContent).toBe("Common Stock's shares authorized can't be blank.");
    type(within(region("Company")).getByLabelText("Shares authorized"), "40,000,000");

    const plan = region("Equity plan");
    fireEvent.click(within(plan).getByRole("button", { name: "Enter it" }));
    type(within(region("Equity plan")).getByLabelText("Name"), "2021 Stock Plan");
    fireEvent.click(within(region("Equity plan")).getByLabelText("Yes, they go back to the plan"));

    choose(within(region("Holders")).getByLabelText("Ana Ortiz: a person or an organization"), "A person");
    choose(within(region("Holders")).getByLabelText("Harbor Lane Ventures Fund I: a person or an organization"), "An organization");

    fireEvent.click(within(card(/^1\. Common Stock issued/)).getByRole("button", { name: "Edit Common Stock issued" }));
    const founding = card(/^1\. Common Stock issued/);
    fireEvent.click(within(founding).getByLabelText("Stock purchase agreement: I have it"));
    type(within(founding).getByLabelText("Stock purchase agreement: note"), "Minute book, tab 3");
    type(within(founding).getByLabelText("Board consent: note"), "Asked counsel for a copy");
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);

    const text = await savedText();
    const saved = JSON.parse(text) as Json;
    expect(Object.keys(saved)).toEqual(["format", "version", "name", "company", "holders", "plan", "events", "documents", "modeling", "view"]);
    // Every number as typed, without its "$" and commas (P7), in the certificate's order.
    expect(saved.company).toEqual({ legal_name: "Millrace Robotics, Inc.", state: "Delaware", incorporated: "2021-01-15", par_value: "0.00001", authorized: [{ class: "common", shares: "40000000" }] });
    expect(saved.plan).toEqual({ id: "plan", name: "2021 Stock Plan", returns_to_pool: true });
    expect((saved.holders as Json[]).map((h) => h.kind ?? null)).toEqual(["person", null, null, null, null, null, "organization", null, null]);
    expect(JSON.stringify((saved.holders as Json[])[0])).toBe('{"id":"ana","name":"Ana Ortiz","kind":"person"}');
    // Only whether each paper is had, and a note: never the paper.
    expect(saved.documents).toEqual({
      founding: [
        { paper: "Stock purchase agreement", have: true, note: "Minute book, tab 3" },
        { paper: "Board consent", have: false, note: "Asked counsel for a copy" },
      ],
    });
    // The record is as plain Millrace's, but for what's added: no event changes, and no payout reads them.
    expect(saved.events).toEqual(plain.events);
    expect(buildLedger(recordIn(saved)).at(-1)!.capTable).toEqual(buildLedger(recordIn(plain)).at(-1)!.capTable);
    expect(headline()).toBe(before);

    // Opened again, it opens on the Ledger, where it was saved, with all of it, and saves byte for byte.
    await openFile("millrace.json", text);
    expect(within(region("Company")).getByText("Millrace Robotics, Inc.")).toBeTruthy();
    expect(within(region("Company")).getByText("Authorized: 40,000,000 Common Stock")).toBeTruthy();
    expect(within(region("Equity plan")).getByText("Cancelled grants and repurchased plan stock go back to it.")).toBeTruthy();
    expect((within(region("Holders")).getByLabelText("Ana Ortiz: a person or an organization") as HTMLSelectElement).value).toBe("person");
    expect(await savedText()).toBe(text);
  });

  it("keeps a removed record out of the file, and an event's papers move with it and go with it", async () => {
    render(<App />);
    openTab("Ledger");
    enterCompany({ "Legal name": "Millrace Robotics, Inc." });
    type(within(region("Company")).getByLabelText("Legal name"), "");
    expect("company" in (await save())).toBe(false);

    // A small company's ledger: an issue added after its SAFE, then moved to where its date puts it.
    await openFile("small.json", smallFile());
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), "Shares issued");
    click("Add it at the end");
    type(within(lastEvent()).getByLabelText("Date"), "2023-02-01");
    choose(within(lastEvent()).getByLabelText("Holder"), within(within(lastEvent()).getByLabelText("Holder")).getAllByRole("option")[1]!.textContent!);
    type(within(lastEvent()).getByLabelText("Shares"), "1000");
    fireEvent.click(within(lastEvent()).getByLabelText("Board consent: I have it"));
    fireEvent.click(within(lastEvent()).getByRole("button", { name: /^Move .* earlier$/ }));
    const moved = await save();
    expect((moved.events as Json[]).map((e) => e.id)).toEqual(["founding", "issue", "safe"]);
    expect(moved.documents).toEqual({ issue: [{ paper: "Board consent", have: true }] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(within(card(/^2\. /)).getByRole("button", { name: "Remove Common Stock issued" }));
    const removed = await save();
    expect((removed.events as Json[]).map((e) => e.id)).toEqual(["founding", "safe"]);
    expect("documents" in removed).toBe(false);
  });
});

describe("the checks that read the company (L1, L16)", () => {
  it("say nothing until it's entered, then give the engine's words", async () => {
    render(<App />);
    const before = headline();
    openTab("Ledger");
    const plain = await save();
    expect(warningsIn(plain).map((w) => w.code).filter((c) => c === "no_authorized" || c === "over_authorized")).toEqual([]);
    expect(region("Worth checking").textContent).toContain(
      "The company's record isn't entered, so nothing checks the shares its charter authorizes or its date of incorporation.",
    );

    // Its legal name alone is a company record: the classes issued with no authorized shares are worth checking.
    enterCompany({ "Legal name": "Millrace Robotics, Inc." });
    const named = await save();
    const noAuthorized = warningsIn(named).filter((w) => w.code === "no_authorized");
    expect(noAuthorized.map((w) => w.subject)).toContain("common");
    for (const w of noAuthorized) expect(listed()).toContain(withoutCodes(w.text));
    expect(region("Worth checking").textContent).not.toContain("The company's record isn't entered");

    // Common authorized, too few: over_authorized, in the engine's words.
    fireEvent.click(within(region("Company")).getByRole("button", { name: "Add a class" }));
    choose(within(region("Company")).getByLabelText("Class"), "Common Stock");
    type(within(region("Company")).getByLabelText("Shares authorized"), "1,000,000");
    const over = warningsIn(await save()).filter((w) => w.code === "over_authorized");
    expect(over.map((w) => w.subject)).toEqual(["common"]);
    expect(listed()).toContain(withoutCodes(over[0]!.text));
    expect(listed().some((t) => t?.startsWith("Common Stock has no authorized shares recorded"))).toBe(false);

    // Incorporated after the first event: that event is refused, on its card, and the payouts stay as they were.
    type(within(region("Company")).getByLabelText("Date of incorporation"), "2021-03-01");
    let refusal: LedgerRefusal | null = null;
    try {
      buildLedger({ ...recordIn(named), company: { legal_name: "Millrace Robotics, Inc.", incorporated: "2021-03-01" } });
    } catch (e) {
      refusal = e as LedgerRefusal;
    }
    expect([refusal?.event, refusal?.field]).toEqual(["founding", "date"]);
    expect(withoutCodes(refusal!.message)).toBe("2021-02-01 is before the company's incorporation on 2021-03-01");
    // 11n2, item 7: on the page, its dates as the page writes them.
    expect(within(card(/^1\. Common Stock issued/)).getByRole("alert").textContent).toBe(
      "This event has a problem, so the payouts can't update: Feb 1, 2021 is before the company's incorporation on Mar 1, 2021",
    );
    expect(headline()).toBe(before);
    // Back from Payouts, the card is closed again: its Edit opens it.
    enterCompany({ "Date of incorporation": "2021-01-15" });
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
  });
});

describe("the equity plan's question (L4)", () => {
  it("is asked, never preset: nothing is written until something's entered, then the engine's words until it's answered", async () => {
    render(<App />);
    openTab("Ledger");
    // From the 11j2b2 review: opened and closed with nothing typed, nothing is written, and the payouts and Save carry on.
    fireEvent.click(within(region("Equity plan")).getByRole("button", { name: "Enter it" }));
    const yes = within(region("Equity plan")).getByLabelText("Yes, they go back to the plan") as HTMLInputElement;
    const no = within(region("Equity plan")).getByLabelText("No, they're retired") as HTMLInputElement;
    expect([yes.checked, no.checked]).toEqual([false, false]);
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect(region("Equity plan").querySelector(".field-error")).toBeNull();
    fireEvent.click(within(region("Equity plan")).getByRole("button", { name: "Done" }));
    expect("plan" in (await save())).toBe(false);
    expect(within(region("Equity plan")).getByText(/^Not entered\./)).toBeTruthy();

    // Its name typed, the question's words show until it's answered.
    fireEvent.click(within(region("Equity plan")).getByRole("button", { name: "Enter it" }));
    type(within(region("Equity plan")).getByLabelText("Name"), "2021 Stock Plan");
    expect(region("Equity plan").querySelector(".field-error")!.textContent).toBe(
      "Say whether cancelled grants and repurchased plan stock go back to the pool, from the plan document",
    );
    fireEvent.click(within(region("Equity plan")).getByLabelText("No, they're retired"));
    expect(within(ledger()).queryAllByRole("alert")).toEqual([]);
    expect((await save()).plan).toEqual({ id: "plan", name: "2021 Stock Plan", returns_to_pool: false });
    // Its name cleared and its answer kept, it's still a plan, and the engine names what's blank.
    type(within(region("Equity plan")).getByLabelText("Name"), "");
    // 11l3, item 2: a blank shows by its field once it's been left.
    expect(document.getElementById("plan-name-error")).toBeNull();
    fireEvent.blur(within(region("Equity plan")).getByLabelText("Name"));
    expect(document.getElementById("plan-name-error")!.textContent).toBe("The plan's name can't be blank.");
  });
});

describe("the papers each event comes from, in \"Worth checking\" (answer 3)", () => {
  it("lists those not marked as had, under the line that these aren't legal advice, and drops them once marked", async () => {
    render(<App />);
    openTab("Ledger");
    const worth = region("Worth checking");
    const intro = within(worth).getByText("These check what's entered. They aren't legal advice, and the company's counsel's records decide.");
    const papers = worth.querySelector(".worth-checking__papers")!;
    // Under the line.
    expect(intro.compareDocumentPosition(papers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const lines = () => [...papers.querySelectorAll("li")].map((li) => li.textContent);
    expect(lines()[0]).toBe("Event 1, Common Stock issued: Stock purchase agreement, Board consent");
    expect(lines()[3]).toBe("Event 4, Option pool created: The equity plan, Board consent, Stockholder consent");
    expect(lines()).toHaveLength(10);

    // Its link opens the event's form at its papers.
    fireEvent.click(within(papers as HTMLElement).getByRole("button", { name: "Event 1, Common Stock issued" }));
    const box = within(card(/^1\. Common Stock issued/)).getByLabelText("Stock purchase agreement: I have it");
    await vi.waitFor(() => expect(document.activeElement).toBe(box));
    fireEvent.click(box);
    expect(lines()[0]).toBe("Event 1, Common Stock issued: Board consent");
    fireEvent.click(within(card(/^1\. Common Stock issued/)).getByLabelText("Board consent: I have it"));
    expect(lines()[0]).toBe("Event 2, Common Stock issued: Stock purchase agreement, Board consent");
    expect(lines()).toHaveLength(9);
  });

  it("lists by what an event says: a cancellation by why, a plan's first reserve with the plan", async () => {
    const quillfern = JSON.parse(readFileSync(resolve(cases, "ledger-01-quillfern/inputs.json"), "utf8")) as Json;
    const { case: _c, description: _d, ...l } = quillfern;
    const events = l.events as Json[];
    render(<App />);
    await openFile("quillfern.json", JSON.stringify({ format: "spillpoint", version: 8, name: "Quillfern", ...l, modeling: { from: { after_event: events.at(-1)!.id }, holders: [], rounds: [], range: ["0", "100000000"] } }));
    openTab("Ledger");
    const lines = [...region("Worth checking").querySelectorAll(".worth-checking__papers li")].map((li) => li.textContent);
    expect(lines).toContain("Event 4, Plan adopted: The equity plan, Board consent, Stockholder consent");
    expect(lines).toContain("Event 7, Seed Preferred, recorded as issued: Stock purchase agreement, Restated charter, Closing cap table");
    expect(lines).toContain("Event 12, Transferred: Stock power or assignment");
    // Quillfern's cancellations give no reason: a board's, as cancelled is the default (L6).
    expect(lines).toContain("Event 9, Cancelled: Board consent");
    expect(lines).toContain("Event 17, Cancelled: Board consent");
  });

  it("names, by what an event says, the papers it usually comes from", () => {
    expect(usualPapers({ type: "cancel", reason: "expired" }, false)).toEqual(["Grant notice"]);
    expect(usualPapers({ type: "cancel", reason: "forfeited" }, false)).toEqual(["Termination notice"]);
    expect(usualPapers({ type: "transfer", safe: "safe-1", to: "b" }, false)).toEqual(["Assignment"]);
    expect(usualPapers({ type: "end_convertible", note: "n-1", reason: "cancelled" }, false)).toEqual(["Cancellation agreement"]);
    expect(usualPapers({ type: "plan_increase", shares_reserved: "2000000" }, false)).toEqual(["The plan's amendment", "Board consent", "Stockholder consent"]);
    // A starting table is a cap table as it stood: no one paper.
    expect(usualPapers({ type: "start" }, false)).toEqual([]);
  });
});

describe("a SAFE or note not chosen yet (from the 11j2b1 review)", () => {
  const file = smallFile();
  const last = lastEvent;
  /** The option a select shows, and every option's words. */
  const showing = (select: HTMLSelectElement) => [select.selectedOptions[0]!.textContent, [...select.options].map((o) => o.textContent)];

  it.each([
    ["A SAFE amended", "SAFE amended", null],
    ["A SAFE or note repaid or cancelled", "SAFE or note", null],
    ["Stock, warrants, a SAFE or a note transferred", "SAFE or note", "A SAFE or a note"],
  ])("says \"Choose one\" on a new %s", async (event, label, what) => {
    render(<App />);
    await openFile("small.json", file);
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), event);
    click("Add it at the end");
    if (what) choose(within(last()).getByLabelText("What moves"), what);
    expect(showing(within(last()).getByLabelText(label) as HTMLSelectElement)).toEqual(["Choose one", ["Choose one", "Ivy Fund's SAFE, $500,000"]]);
  });

  it("still marks one the list hasn't: a SAFE ended before it's issued", async () => {
    render(<App />);
    await openFile("small.json", file);
    openTab("Ledger");
    choose(within(ledger()).getByLabelText("Type of event"), "A SAFE or note repaid or cancelled");
    click("Add it at the end");
    type(within(last()).getByLabelText("Date"), "2024-01-01");
    choose(within(last()).getByLabelText("SAFE or note"), "Ivy Fund's SAFE, $500,000");
    fireEvent.click(within(last()).getByRole("button", { name: /^Move .* earlier$/ }));
    expect(showing(within(card(/^2\. /)).getByLabelText("SAFE or note") as HTMLSelectElement)[0]).toBe("safe-1 (not outstanding before this event)");
  });
});

describe("a file's papers, as it opens (C13)", () => {
  const millrace = () => {
    const inputs = JSON.parse(readFileSync(resolve(cases, "millrace/inputs.json"), "utf8")) as Json;
    return { format: "spillpoint", version: 8, name: "Millrace", holders: inputs.holders, events: inputs.events, modeling: { from: { after_event: "series_b" }, holders: [], rounds: [], range: ["0", "200000000"] } };
  };
  it("opens with them, kept with their events", () => {
    const opened = readFile(JSON.stringify({ ...millrace(), documents: { seed: [{ paper: "Term sheet", have: true }] } }));
    expect(opened.ok && opened.rounds?.documents).toEqual({ seed: [{ paper: "Term sheet", have: true }] });
  });
  it.each([
    [{ series_z: [{ paper: "Term sheet", have: true }] }, "Its papers name event series_z, which isn't one of the record's events."],
    [{ seed: [{ paper: "Term sheet", have: true }, { paper: "Term sheet", have: false }] }, "Its papers for event seed list Term sheet twice."],
    [{ seed: [{ paper: "Term sheet", have: "yes" }] }, 'Its papers for event seed need to be a list, each paper with its name, "paper", whether it\'s had, "have" (true or false), and a note, "note", if any.'],
    [{ seed: [{ paper: "Term sheet", have: true, file: "term-sheet.pdf" }] }, 'Its papers for event seed need to be a list, each paper with its name, "paper", whether it\'s had, "have" (true or false), and a note, "note", if any.'],
  ])("refuses %j", (documents, message) => {
    expect(readFile(JSON.stringify({ ...millrace(), documents }))).toEqual({ ok: false, message });
  });
});

describe("what the cards keep as the record changes", () => {
  it("keeps a starting table's holders' kinds as the table is edited (L20)", () => {
    const d = draftFromRounds({
      holders: [{ id: "a", name: "A", kind: "person" }],
      events: [{ id: "start", date: null, type: "start", cap_table: { holders: [{ id: "a", name: "A" }], securities: [{ id: "common", name: "Common Stock", kind: "common" }], positions: [{ holder: "a", security: "common", shares: "100" }], unissued_pool: "0", seniority: [] } }],
      after: "start",
    });
    const edited = withStart(d, { ...d.start!, holders: d.start!.holders.map((h) => ({ ...h, name: "A, renamed" })) });
    expect(edited.holders.map((h) => [h.name, h.kind])).toEqual([["A, renamed", "person"]]);
  });
  it("counts a transfer's new holder as named, so they can't be removed while it names them (L9)", () => {
    const d = draftFromRounds({
      holders: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
      events: [
        { id: "founding", date: "2023-01-01", type: "issue", security: { id: "common", name: "Common Stock", kind: "common" }, issues: [{ lot: "cs-1", holder: "a", shares: "100" }] },
        { id: "transfer", date: "2023-02-01", type: "transfer", lot: "cs-1", shares: "10", to: "b", new_lot: "cs-2" },
      ],
      after: "transfer",
    });
    expect(eventsNaming(d, d.holders[1]!.key)).toBe(1);
  });
});
