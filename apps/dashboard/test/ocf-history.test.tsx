// Opening an OCF export with its history (12d1; notes/plan-ocf-history.md, sections 6 and 8; ASSUMPTIONS P20, C13),
// clicked through in a simulated browser.
//
// - **Quillfern (case 12's package):** 22 events, ledger-01's table on the Table tab at each of its 17 dates, its two
//   warnings by name, then the papers.
// - **Millrace (case 11's):** its question asked for the round, its history opened, and the purchase amounts the export
//   didn't give marked: on the card and in the form, through a save, and gone once an amount is retyped or its purchase
//   removed. With its papers' amounts in the export, no mark.
// - **Larkspur (case 1's):** its history can't be held, so it opens as a cap table, with why at the top.
// - **A field the history needs and the cap table doesn't** (12g): it opens as a cap table the same way, in the
//   engine's words, its code in the summary; and a price OCF lets a class leave out is asked, and held to what a round
//   on the Ledger can hold.
// - **The other choice** gives the import as it was until 12d1, exactly.
// - **Payouts** from the history's last table, the package's own, for case 12, case 11 and a grant that expires between
//   the last transaction and the package's date.
// - **Saved and opened again,** byte for byte.
// - **Exported again** from the page: its questions find their events, whose ids are OCF transaction ids already.
// - **Every note** a history can give, in plain words, none with its code.
// - **Privacy:** opening a history sends nothing anywhere and puts nothing in the address.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { D, ledgerAsOf, readCapTable, readOcf, readOcfLedger } from "spillpoint";
import type { CapTable, OcfFile } from "spillpoint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyPackageChange, fixturePackage, historyFixtureNames } from "../../../packages/engine/test/support/history.ts";
import { filledExport, quillfern } from "../../../packages/engine/test/support/ocf-write.ts";
import { packageFiles } from "../../../packages/engine/test/support/ocf.ts";
import { App } from "../src/App.tsx";
import { withoutCodes } from "../src/format.ts";
import { ocfSource } from "../src/importSources.ts";
import { Package, importOcf, noteSaid, reportLines } from "../src/ocfImport.ts";
import type { Imported } from "../src/ocfImport.ts";
import { readZip } from "../src/zip.ts";
import { ANALYSIS_TIMEOUT } from "./analysis.ts";
import { asCapTable, ledger, openTab, payouts, shown, table } from "./parts.ts";
import { exitOf, payoutsAtBreakpoints } from "./payouts.ts";

type Json = Record<string, any>;
const cases = resolve(import.meta.dirname, "../../../cases");
const caseJson = (path: string) => JSON.parse(readFileSync(resolve(cases, path), "utf8")) as Json;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

const QUILLFERN = packageFiles("ocf-12-ledger");
const MILLRACE = packageFiles("ocf-11-millrace");
const LARKSPUR = packageFiles("ocf-01-larkspur");
const GRANT_EXPIRING = fixturePackage("history-03-read", "grant-expiring-after-the-last-transaction.json", "ocf-12-ledger");

let downloads: { blob: Blob; name: string }[];
beforeEach(() => {
  downloads = [];
  let made: Blob | null = null;
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => ((made = blob), "blob:saved") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ blob: made!, name: this.download });
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

const upload = async (files: OcfFile[]) => {
  const company = (files.find((f) => (f.content as Json).file_type === "OCF_MANIFEST_FILE")!.content as Json).issuer.legal_name as string;
  fireEvent.change(screen.getByLabelText(/Open a cap table export/), { target: { files: files.map((f) => new File([JSON.stringify(f.content)], f.name, { type: "application/json" })) } });
  return screen.findByRole("region", { name: `Importing ${company}` });
};
const participates = (panel: HTMLElement) => fireEvent.click(within(within(panel).getByRole("group", { name: "Does Series B Preferred participate?" })).getByLabelText(/^Participating, without a cap/));
/** An export opened with its history: the first choice, as it's chosen to start. */
async function openHistory(files: OcfFile[], answer: (panel: HTMLElement) => void = () => {}) {
  render(<App />);
  answer(await upload(files));
  click("Use this cap table");
  await screen.findByText(/^Imported .* with its history\. It isn't saved yet: Save keeps it as a spillpoint file\.$/);
}
const save = async (): Promise<{ json: Json; text: string }> => {
  click("Save");
  const text = await downloads.at(-1)!.blob.text();
  return { json: JSON.parse(text) as Json, text };
};
const openFile = async (text: string) => {
  fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([text], "saved.json", { type: "application/json" })] } });
  await screen.findByText("Opened saved.json.");
};

const card = (title: RegExp) => within(ledger()).getByRole("heading", { level: 3, name: title }).closest("li")!;
const titles = () => within(ledger()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent!).filter((t) => /^\d+\. /.test(t));
const listed = (panel: HTMLElement) => [...panel.querySelectorAll(".import__lines > li")].map((li) => li.firstChild!.textContent!);
const MARK = "Worked out from its shares and price. The export gave no amount.";
/** The marked purchases on a card, each with its line. */
const marks = (li: Element) => [...li.querySelectorAll(".rounds__lines > li")].filter((l) => l.textContent!.includes(MARK)).map((l) => l.firstChild!.textContent);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const readable = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return `${MONTHS[m! - 1]} ${d}, ${y}`;
};
/** A cap table as the Table shows it, without its share columns: a row per holder, their shares by class and their options, then the pool. */
function tableRows(ct: CapTable): string[][] {
  const grouped = (n: D) => (n.isZero() ? "" : n.toFixed().replace(/\B(?=(\d{3})+(?!\d))/g, ","));
  const stock = ct.securities.filter((s) => s.kind === "common" || s.kind === "preferred");
  const options = new Set(ct.securities.filter((s) => s.kind === "option").map((s) => s.id));
  const held = (holder: string, of: (security: string) => boolean) => ct.positions.filter((p) => p.holder === holder && of(p.security)).reduce((a, p) => a.plus(p.shares), new D(0));
  const showsOptions = options.size > 0 || ct.unissuedPool.gt(0);
  return [
    ...ct.holders
      .filter((h) => ct.positions.some((p) => p.holder === h.id))
      .map((h) => [h.name, ...stock.map((s) => grouped(held(h.id, (id) => id === s.id))), ...(showsOptions ? [grouped(held(h.id, (id) => options.has(id)))] : [])]),
    ...(ct.unissuedPool.gt(0) ? [["Unissued option pool", ...stock.map(() => ""), grouped(ct.unissuedPool)]] : []),
  ];
}

describe("Quillfern's export, opened with its history", () => {
  it("says what it is before it's used: the choice, its history's notes and counts, and where what's worth checking shows", async () => {
    render(<App />);
    const panel = await upload(QUILLFERN);
    const choice = within(panel).getByRole("group", { name: "This export has its history: 22 events, from Jan 15, 2021 to Mar 1, 2025." });
    const [withHistory, asTable] = within(choice).getAllByRole("radio") as HTMLInputElement[];
    expect([withHistory!.labels![0]!.textContent!.trim(), withHistory!.checked]).toEqual(["Open it with its history", true]);
    expect([asTable!.labels![0]!.textContent!.trim(), asTable!.checked]).toEqual(["Open it as a cap table as of Dec 31, 2025", false]);

    expect(listed(panel)).toContain("Employee D's 400,000 Common Stock were retracted, so they're left out, as if never issued.");
    expect(listed(panel)).toContain(
      "The export gives no amount paid for the 2 purchases in the Series A Preferred round, so each is worked out from the shares and price. The Ledger marks each until you enter or confirm the amount from the papers.",
    );
    expect(within(panel).getByText("Once it's opened, what's worth checking shows on the Ledger.")).toBeTruthy();
    // Reasons and comments are one line, opened to say which: those nothing keeps, then the cancellations' reasons, which
    // the file keeps for an export to OCF (12d2).
    const folded = [...panel.querySelectorAll(".import__lines > li")].filter((li) => li.querySelector("details"));
    expect(folded.map((li) => [li.firstChild!.textContent, [...li.querySelectorAll("details li")].map((d) => d.textContent)])).toEqual([
      [
        "2 reasons and comments written in the export aren't kept: the Ledger has no place for them.",
        ["The reason written on Employee D's stock retraction on Mar 8, 2021.", "The reason written on Angel S's SAFE conversion on Aug 1, 2022."],
      ],
      [
        "2 reasons written in the export have no place on the Ledger. When you save, the file keeps them for an export to OCF, which asks for them.",
        ["The reason written on Employee E's option cancellation on Mar 1, 2023.", "The reason written on Employee F's option cancellation on Jan 31, 2025."],
      ],
    ]);

    // The other choice's notes are the starting table's.
    asCapTable();
    expect(listed(panel)).toContain("Employee F holds nothing on December 31, 2025, so they're left out.");
    expect(listed(panel).some((l) => l.includes("retracted"))).toBe(false);
    expect(within(panel).queryByText("Once it's opened, what's worth checking shows on the Ledger.")).toBeNull();
    fireEvent.click(withHistory!);
    expect(listed(panel).some((l) => l.includes("retracted"))).toBe(true);
  });

  it("opens on the Ledger as its 22 events, with its two warnings, then the papers", async () => {
    await openHistory(QUILLFERN);
    expect(shown()).toEqual(["Cap table", "Ledger"]);
    expect(titles()).toHaveLength(22);
    expect(titles()[0]).toBe("1. Common Stock issued");

    const worth = within(ledger()).getByRole("region", { name: "Worth checking" });
    const [seed, seriesA] = caseJson("history-01-quillfern/expected.json").warnings as Json[];
    const items = [...worth.querySelectorAll(".worth-checking__list > li")].map((li) => [li.querySelector("button")!.textContent, [...li.querySelectorAll("ul > li")].map((x) => x.textContent)]);
    expect(items.map(([event, texts]) => [(event as string).replace(/^Event \d+, /, ""), texts])).toEqual([
      ["Seed Preferred, recorded as issued", [withoutCodes(seed!.text)]],
      ["Series A Preferred, recorded as issued", [withoutCodes(seriesA!.text)]],
    ]);
    // Then the papers: none is marked as had, so every event that usually has one is listed.
    const papers = worth.querySelector(".worth-checking__papers")!;
    expect(worth.querySelector(".worth-checking__list")!.compareDocumentPosition(papers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(papers.querySelectorAll("li").length).toBeGreaterThan(10);

    // Its round's amounts, which the export didn't give, are marked.
    expect(marks(card(/Seed Preferred, recorded as issued$/))).toHaveLength(1);
    expect(marks(card(/Series A Preferred, recorded as issued$/))).toHaveLength(2);
  });

  it("shows ledger-01's table on the Table at each of its 17 dates", async () => {
    await openHistory(QUILLFERN);
    const dates = caseJson("history-01-quillfern/expected.json").tables_as_of.dates as string[];
    const tables = caseJson("ledger-01-quillfern/expected.json").cap_tables as Json[];
    expect(dates).toHaveLength(17);
    openTab("Table");
    for (const date of dates) {
      type(document.getElementById("table-as-of")!, date);
      const want = tableRows(readCapTable(tables.filter((t) => t.date <= date).at(-1)!.cap_table));
      const shownRows = [...table().querySelectorAll(".as-of__holders tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent!).slice(0, want[0]!.length));
      expect(shownRows, date).toEqual(want);
    }
  }, ANALYSIS_TIMEOUT);

  it("is a version 8 file with the import's events as given, Modeling as of its date, opened and saved again unchanged", async () => {
    await openHistory(QUILLFERN);
    const first = await save();
    const { ledger: read, export_answers } = readOcfLedger(QUILLFERN);
    expect(first.json.version).toBe(8);
    for (const field of ["company", "holders", "plan", "events"]) expect(first.json[field], field).toEqual(read[field]);
    expect(first.json.modeling).toMatchObject({ from: { as_of: "2025-12-31" }, rounds: [] });
    expect(first.json.view).toMatchObject({ part: "cap_table", tab: "ledger" });
    // No paper is marked as had: the export doesn't say.
    expect(first.json.documents).toBeUndefined();
    expect(first.json.worked_out_amounts).toEqual({ seed: ["ps-t1"], series_a: ["pa-u1", "pa-t1"] });
    // What the package says that the record has no field for, for an export to OCF (12d2).
    expect(first.json.ocf_answers).toEqual(export_answers);
    await openFile(first.text);
    expect(titles()).toHaveLength(22);
    expect((await save()).text).toBe(first.text);
  });
});

describe("Millrace's export, opened with its history: the purchase amounts nobody gave", () => {
  const seriesA = () => card(/Series A Preferred, recorded as issued$/);
  const amount = (li: Element, i: number) => within(li as HTMLElement).getAllByLabelText("Amount ($)")[i] as HTMLInputElement;
  const edit = (li: Element) => fireEvent.click(within(li as HTMLElement).getByRole("button", { name: /^Edit / }));

  it("asks for the round what the export leaves open, marks each worked-out amount, and keeps the marks through a save", async () => {
    render(<App />);
    const panel = await upload(MILLRACE);
    click("Use this cap table");
    expect(screen.getByRole("alert").textContent).toBe("Answer each question above first: every one changes who gets what.");
    participates(panel);
    click("Use this cap table");
    await screen.findByText(/^Imported Millrace Robotics, Inc\. .* with its history\./);
    expect(titles()).toHaveLength(15);
    expect(marks(seriesA())).toEqual(["Ridgeline Capital Fund III invests $8,999,998.24 for 4,336,363 shares of Series A Preferred.", "Harbor Lane Ventures Fund I invests $2,999,998.72 for 1,445,454 shares of Series A Preferred."]);

    const first = await save();
    expect(first.json.events.find((e: Json) => e.id === "series_b").series.participation).toBe("participating");
    // Beside the events, which hold the amounts as the import gave them and don't say so.
    expect(Object.keys(first.json.worked_out_amounts)).toEqual(["seed", "series_a", "series_b"]);
    expect(JSON.stringify(first.json.events)).not.toMatch(/worked/);
    await openFile(first.text);
    expect(marks(seriesA())).toHaveLength(2);
    expect((await save()).text).toBe(first.text);
  });

  it("drops a purchase's mark once its amount is retyped, or the purchase is removed, and no other's", async () => {
    await openHistory(MILLRACE, participates);
    edit(seriesA());
    expect(within(seriesA()).getAllByText(new RegExp(`^\\$[\\d,.]+ ${MARK.replace(/\./g, "\\.")}$`))).toHaveLength(2);
    // Another field of the purchase changed: the amount is still the worked-out one.
    type(within(seriesA()).getAllByLabelText("Lot (certificate number)")[0]!, "PA-1");
    expect(marks(seriesA())).toHaveLength(2);
    // Its shares blanked, then typed again: still the amount the import worked out, and the card holds while they're blank.
    const shares = () => within(seriesA()).getAllByLabelText("Shares issued")[0] as HTMLInputElement;
    const had = shares().value;
    type(shares(), "");
    expect(marks(seriesA())).toHaveLength(2);
    type(shares(), had);
    expect(marks(seriesA())).toHaveLength(2);
    type(amount(seriesA(), 0), "9,000,000");
    expect(marks(seriesA())).toEqual(["Harbor Lane Ventures Fund I invests $2,999,998.72 for 1,445,454 shares of Series A Preferred."]);
    const lot = (e: Json) => e.purchases[1].lot;
    const retyped = await save();
    expect(retyped.json.worked_out_amounts.series_a).toEqual([lot(retyped.json.events.find((e: Json) => e.id === "series_a"))]);

    // The first purchase removed: the second's mark goes with it, to where it now is.
    fireEvent.click(within(seriesA()).getByRole("button", { name: /^Remove purchase 1/i }));
    expect(marks(seriesA())).toEqual(["Harbor Lane Ventures Fund I invests $2,999,998.72 for 1,445,454 shares of Series A Preferred."]);
    type(amount(seriesA(), 0), "3,000,000");
    expect(marks(seriesA())).toEqual([]);
    expect(Object.keys((await save()).json.worked_out_amounts)).toEqual(["seed", "series_b"]);
  });

  it("shows no mark where the export gives the papers' amounts", async () => {
    await openHistory(fixturePackage("history-02-millrace", "cost-basis.json", "ocf-11-millrace"), participates);
    expect(ledger().textContent).not.toContain(MARK);
    const saved = (await save()).json;
    expect(saved.worked_out_amounts).toBeUndefined();
    expect(saved.events.find((e: Json) => e.id === "series_a").purchases[0].amount).toBe("9000000");
  });
});

describe("an export opened while another's review is open", () => {
  it("starts afresh: its own history chosen, its own exit values, and no answer given for the other", async () => {
    render(<App />);
    participates(await upload(MILLRACE));
    const top = () => (screen.getByLabelText("Show exit values up to") as HTMLInputElement).value;
    expect(top()).toBe("500000000");
    await upload(LARKSPUR);
    expect(screen.queryByRole("radio", { name: "Open it with its history" })).toBeNull();
    await upload(QUILLFERN);
    expect((screen.getByRole("radio", { name: "Open it with its history" }) as HTMLInputElement).checked).toBe(true);
    expect(top()).toBe("100000000");
    await upload(MILLRACE);
    const again = screen.getByRole("region", { name: "Importing Millrace Robotics, Inc." });
    const question = within(again).getByRole("group", { name: "Does Series B Preferred participate?" });
    expect((within(question).getAllByRole("radio") as HTMLInputElement[]).map((r) => r.checked)).toEqual([false, false]);
  });
});

describe("Larkspur's export, whose history the ledger can't hold", () => {
  it("opens as a cap table as of its date, saying why at the top, with nothing to choose", async () => {
    render(<App />);
    const panel = await upload(LARKSPUR);
    const why = panel.querySelector(".import__history")!;
    expect(why.textContent).toBe(
      "Opened as a cap table as of Jun 30, 2025. Its history can't be read as events: tx-24, on Apr 1, 2024, consolidates sec-b3 and sec-b4, two of Founder B's lots, into one security, " +
        "and spillpoint's ledger doesn't join lots.",
    );
    expect(why.compareDocumentPosition(within(panel).getByRole("heading", { name: "What to check" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(panel).queryByRole("radio", { name: /history/ })).toBeNull();
    fireEvent.click(within(within(panel).getByRole("group", { name: "Does Seed Preferred participate?" })).getByLabelText(/^Non-participating/));
    type(within(panel).getByLabelText("Investor N's note's repayment multiple at a sale"), "1");
    type(within(panel).getByLabelText("When is the sale?"), "2026-06-30");
    click("Use this cap table");
    await screen.findByText(/^Imported Larkspur Instruments, Inc\. from 8 files\. It isn't saved yet/);
    expect(shown()).toEqual(["Modeling", "Payouts"]);
  });
});

/** An export used by either choice, and saved. */
async function used(files: OcfFile[], asTable: boolean, answer: (panel: HTMLElement) => void = () => {}) {
  const page = render(<App />);
  const panel = await upload(files);
  if (asTable) asCapTable();
  answer(panel);
  click("Use this cap table");
  await screen.findByText(/^Imported /);
  openTab("Payouts");
  // What the page says is paid: the headline, and who gets what, row by row.
  const text = [payouts().querySelector(".founder__headline")!.textContent, ...[...payouts().querySelectorAll("table.payouts tbody tr")].map((tr) => tr.textContent)];
  const saved = await save();
  page.unmount();
  return { saved, text };
}

describe("the other choice, and what each pays", () => {
  it.each([
    ["case 12's package", QUILLFERN, () => {}, []],
    ["case 11's package", MILLRACE, participates, [["series_b", "participation", "participating"]]],
    ["a grant that expires between the last transaction and the package's date", GRANT_EXPIRING, () => {}, []],
  ] as [string, OcfFile[], (panel: HTMLElement) => void, string[][]][])("%s: the starting table is the import, and its history pays the same", async (_, files, answer, fill) => {
    const imported = readOcf(files);
    const capTable = structuredClone(imported.cap_table) as Json;
    for (const [id, field, value] of fill) capTable.securities.find((s: Json) => s.id === id)[field!] = value;

    const asTable = await used(files, true, answer);
    // Today's import exactly: one starting table, with its date and issue order, and no event, mark or history beside it.
    expect(asTable.saved.json.events).toEqual([{ id: "start", date: imported.as_of, type: "start", issue_order: imported.issue_order, cap_table: expect.any(Object) }]);
    expect(asTable.saved.json.worked_out_amounts).toBeUndefined();
    expect(asTable.saved.json.ocf_answers).toBeUndefined();

    const withHistory = await used(files, false, answer);
    expect(withHistory.saved.json.modeling.from).toEqual({ as_of: imported.as_of });
    const range = asTable.saved.json.modeling.range as [string, string];
    expect(withHistory.saved.json.modeling.range).toEqual(range);
    const want = payoutsAtBreakpoints({ cap_table: capTable, range, exit_values: [] });
    expect(payoutsAtBreakpoints({ ...exitOf(asTable.saved.text), range })).toEqual(want);
    expect(payoutsAtBreakpoints({ ...exitOf(withHistory.saved.text), range })).toEqual(want);
    // And the page says the same of both.
    expect(asTable.text.length).toBeGreaterThan(8);
    expect(withHistory.text).toEqual(asTable.text);
  }, ANALYSIS_TIMEOUT);
});

describe("an imported history exported from the page", () => {
  it("finds each question's event, whose id is an OCF transaction's already, writes the answers there, and reads back as the same history", async () => {
    // A package writeOcf wrote: read with its history, its events are named tx:<event>:<n>, ":" and all.
    await openHistory(filledExport(quillfern, "2025-12-31").files);
    const before = (await save()).json;
    expect((before.events as Json[]).map((e) => e.id)).toContain("tx:founders:1");
    const numbered = new Set(titles().map((t) => t.replace(/^(\d+)\. /, "Event $1, ")));
    openTab("Table");
    type(document.getElementById("table-as-of")!, "2025-12-31");
    click("Export to OCF");
    const panel = document.querySelector<HTMLElement>(".ocf-export")!;
    // Each group is the company's, a class's or an event's, by its place and title on the Ledger, never its id.
    const groups = [...panel.querySelectorAll("fieldset > legend")].map((l) => l.textContent!);
    expect(groups.filter((g) => /^Event/.test(g)).length).toBeGreaterThan(0);
    for (const g of groups) expect(numbered.has(g) || ["The company", "Holders", "Classes of stock", "The plan"].includes(g), g).toBe(true);
    for (const f of [...panel.querySelectorAll<HTMLElement>("fieldset .field")]) {
      const el = f.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!;
      const label = f.querySelector("label")!.textContent!;
      expect(label).not.toMatch(/tx:|undefined/);
      if (el.value) continue;
      if (el.tagName === "SELECT") type(el, (el as HTMLSelectElement).options[1]!.value);
      else type(el, el.type === "date" ? "2024-08-01" : /price/.test(label) ? "0.0001" : /votes|seniority/.test(label) ? "1" : /authorizes/.test(label) ? "50000000" : "Left the company.");
    }
    click("Download the OCF package");
    const entries = await readZip(new Uint8Array(await downloads.at(-1)!.blob.arrayBuffer()));
    const again = readOcfLedger(entries.map((e) => ({ name: e.name, content: JSON.parse(new TextDecoder().decode(e.bytes)) as Json })));
    expect((again.ledger.events as Json[]).map((e) => [e.type, e.date])).toEqual((before.events as Json[]).map((e) => [e.type, e.date]));
    expect(tableRows(ledgerAsOf(again.ledger, "2025-12-31").capTable)).toEqual(tableRows(ledgerAsOf(quillfern, "2025-12-31").capTable));
  }, ANALYSIS_TIMEOUT);
});

// ---------- what's asked, and a sale that can't be worked out ----------

/** A pre-money SAFE outstanding beside preferred stock, which no sale can be worked out with (X13). */
const PRE_MONEY_SAFE = applyPackageChange(QUILLFERN, [
  {
    op: "add", file: "Transactions.ocf.json", after: null,
    object: {
      object_type: "TX_CONVERTIBLE_ISSUANCE", id: "tx-x1", date: "2025-06-01", security_id: "safe-x1", custom_id: "SAFE-X1", stakeholder_id: "trust_v", convertible_type: "SAFE",
      investment_amount: { amount: "200000", currency: "USD" }, seniority: 1, security_law_exemptions: [],
      conversion_triggers: [
        {
          type: "AUTOMATIC_ON_CONDITION", trigger_id: "financing", trigger_condition: "An equity financing.",
          conversion_right: {
            type: "CONVERTIBLE_CONVERSION_RIGHT", converts_to_future_round: true,
            conversion_mechanism: { type: "SAFE_CONVERSION", conversion_mfn: false, exit_multiple: { numerator: "1", denominator: "1" }, conversion_valuation_cap: { amount: "12000000", currency: "USD" }, conversion_timing: "PRE_MONEY" },
          },
        },
      ],
    },
  },
]);

describe("what a history asks before it's used", () => {
  it("asks whether cancelled shares go back to the plan, where the export doesn't say, and keeps the answer with the plan", async () => {
    const files = fixturePackage("history-03-read", "plan-no-behavior-nothing-cancelled.json", "ocf-12-ledger");
    const label = "Do cancelled grants and repurchased plan stock go back to the plan?";
    await openHistory(files, (panel) => {
      fireEvent.click(within(within(panel).getByRole("group", { name: label })).getByLabelText("No, they're retired"));
      // It's the history's question only: a cap table has no cancelled grants.
      asCapTable();
      expect(within(panel).queryByRole("group", { name: label })).toBeNull();
      fireEvent.click(within(panel).getByRole("radio", { name: "Open it with its history" }));
    });
    expect((await save()).json.plan.returns_to_pool).toBe(false);
  });

  it("asks a round's question once, for a series of its own its SAFEs converted into too", async () => {
    const r = await read(fixturePackage("history-03-read", "series-of-its-own.json", "ocf-12-ledger"));
    if (!r.history.ok) throw new Error("refused");
    const seed = (r.history.result.ledger.events as Json[]).find((e) => e.id === "seed")!;
    const own = (seed.conversions as Json[])[0]!.series as Json;
    const blanks = [seed.series.id, own.id].map((id) => ({ security: id as string, field: "participation" }));
    const asked = ocfSource({ ...r, history: { ok: true, result: { ...r.history.result, to_fill: blanks } } }, "1.1.0").history!;
    expect(asked.questions.map((q) => q.label)).toEqual([`Does ${seed.series.name} participate?`]);
    expect(asked.questions[0]!.hint).toContain(`The answer is ${own.name}'s too, issued in the same round.`);
    const kept = asked.record({ [asked.questions[0]!.key]: "participating" }).events.find((e) => e.id === "seed") as Json;
    expect(kept.series.participation).toBe("participating");
  });

  // 12g: OCF lets a class leave its price and its conversion price out. A round's price is its purchases', so only a series
  // of its own's is asked; and a round on the Ledger issues a series converting at its issue price (L13).
  const OWN = fixturePackage("history-03-read", "series-of-its-own.json", "ocf-12-ledger");
  const PRICE = "Seed Preferred (from SAFEs)'s original issue price, a share";
  const CONVERSION = "Seed Preferred (from SAFEs)'s conversion price, a share";

  it("asks a series of its own's price, keeps the answer in its round, and stops one its class doesn't convert at", async () => {
    render(<App />);
    const panel = await upload(applyPackageChange(OWN, [{ op: "remove", path: "seed_safes.price_per_share" }]));
    click("Use this cap table");
    expect(screen.getByRole("alert").textContent).toBe("Answer each question above first: every one changes who gets what.");
    type(within(panel).getByLabelText(PRICE), "1.20");
    click("Use this cap table");
    expect(screen.getByRole("alert").textContent).toBe(
      "Seed Preferred (from SAFEs) converts at $0.96 a share, not at its issue price, $1.20. A round on the Ledger issues a series converting at its issue price, and only a later round " +
        'changes that, so its history can\'t hold it. Choose "Open it as a cap table as of Dec 31, 2025", above, to use it.',
    );
    click("Copy a summary to share");
    const shared = within(panel).getByRole("group", { name: "The summary to share" }).querySelector("pre")!.textContent!.trim();
    expect(shared).toMatch(/\nUse: stopped, conversion_price_not_issue_price, with its history\nAnswers: original_issue_price=number$/);
    type(within(panel).getByLabelText(PRICE), "$0.96");
    click("Use this cap table");
    await screen.findByText(/^Imported .* with its history\./);
    const round = (await save()).json.events.find((e: Json) => e.id === "seed");
    expect(round.conversions[0].series.original_issue_price).toBe("0.96");
  });

  it("asks a conversion price its class doesn't give, one click giving its issue price, and stops any other, which the cap table takes", async () => {
    render(<App />);
    const panel = await upload(applyPackageChange(OWN, [{ op: "remove", path: "seed_safes.conversion_rights" }]));
    type(within(panel).getByLabelText(CONVERSION), "0.80");
    click("Use this cap table");
    expect(screen.getByRole("alert").textContent).toMatch(/^Seed Preferred \(from SAFEs\) would convert at \$0\.80 a share, not at its issue price, \$0\.96\. A round on the Ledger issues/);
    click("Its issue price, $0.96");
    expect((within(panel).getByLabelText(CONVERSION) as HTMLInputElement).value).toBe("0.96");
    // The other choice asks it too, takes any answer, and keeps the one given.
    asCapTable();
    expect((within(panel).getByLabelText(CONVERSION) as HTMLInputElement).value).toBe("0.96");
    type(within(panel).getByLabelText(CONVERSION), "0.80");
    click("Use this cap table");
    await screen.findByText(/^Imported Quillfern Labs, Inc\. from 5 files\. It isn't saved yet/);
    const { json } = await save();
    expect(json.events[0].cap_table.securities.find((x: Json) => x.id === "seed_safes").conversion_price).toBe("0.8");
  });

  it("opens with its history once its conversion price is its issue price, with nothing of it in the round", async () => {
    await openHistory(applyPackageChange(OWN, [{ op: "remove", path: "seed_safes.conversion_rights" }]), () => click("Its issue price, $0.96"));
    const round = (await save()).json.events.find((e: Json) => e.id === "seed");
    expect(round.conversions[0].series).toEqual({ id: "seed_safes", name: "Seed Preferred (from SAFEs)", original_issue_price: "0.96", authorized_shares: expect.anything() });
  });

  it("asks for the sale's date with a note outstanding, and keeps it as Modeling's", async () => {
    await openHistory(fixturePackage("history-03-read", "note.json", "ocf-12-ledger"), (panel) => type(within(panel).getByLabelText("When is the sale?"), "2026-06-30"));
    const { json } = await save();
    expect(json.modeling.exit_date).toBe("2026-06-30");
    expect(json.events.some((e: Json) => e.type === "notes")).toBe(true);
  });

  it("offers a round where a sale can't be worked out yet, the history the record and the round Modeling's", async () => {
    render(<App />);
    await upload(PRE_MONEY_SAFE);
    click("Use this cap table");
    expect(screen.getByRole("alert").textContent).toContain("can't be used at a sale yet: spillpoint can't yet work out a sale while a pre-money SAFE is outstanding beside preferred stock.");
    click("Use it to add a round");
    await screen.findByText(/^Imported Quillfern Labs, Inc\. from 5 files with its history, with a round to convert/);
    expect(shown()).toEqual(["Modeling", "Rounds"]);
    openTab("Ledger");
    expect(titles()).toHaveLength(23);
  });
});

describe("a history that can't be opened, beside a cap table that can", () => {
  it("says an error of spillpoint's own is spillpoint's, and the summary names it", async () => {
    const r = await read(QUILLFERN);
    const source = ocfSource({ ...r, history: { ok: false, unexpected: "TypeError" } }, "1.1.0");
    expect(source.history).toBeUndefined();
    expect(source.historyRefused).toBe(
      "Opened as a cap table as of Dec 31, 2025. Its history couldn't be read: something went wrong in spillpoint, not in the export. The summary to share, below, says what, for a bug report.",
    );
    expect(source.share().at(-1)).toBe("History: not read, unexpected TypeError");
  });

  // 12g: what the ledger needs of the package and its cap table doesn't is the export's gap, not spillpoint's.
  const gaps: [string, Json[], string, string][] = [
    ["a repurchase with no price", [{ op: "remove", path: "tx-23.price" }], "tx-23 has no price, which OCF requires.", "missing_field (TX_STOCK_REPURCHASE)"],
    ["a plan with no name", [{ op: "remove", path: "plan.plan_name" }], "plan has no plan_name, which OCF requires.", "missing_field (STOCK_PLAN)"],
    [
      "a SAFE's conversion into a security it doesn't have", [{ op: "set", path: "tx-13.resulting_security_ids", value: ["nowhere"] }],
      "tx-13 names nowhere, which no stock issuance in the package creates.", "unknown_security (TX_CONVERTIBLE_CONVERSION)",
    ],
    ["a formation date that isn't one", [{ op: "set", path: "issuer-quillfern.formation_date", value: "2021" }], 'issuer-quillfern\'s formation_date, "2021", isn\'t a date written YYYY-MM-DD.', "bad_value (ISSUER)"],
    [
      "a SAFE's conversion into nothing, a HistoryRefusal", [{ op: "set", path: "tx-13.resulting_security_ids", value: [] }],
      "tx-13, on Aug 1, 2022, converts Angel S's SAFE, but names no security it became, and spillpoint's ledger converts a SAFE or note whole into one lot.",
      "conversion_in_part (TX_CONVERTIBLE_CONVERSION)",
    ],
  ];
  it.each(gaps)("opens as a cap table, saying why in words, for %s", async (_, change, words, code) => {
    const files = applyPackageChange(QUILLFERN, change);
    const source = ocfSource(await read(files), "1.1.0");
    expect(source.historyRefused).toBe(`Opened as a cap table as of Dec 31, 2025. Its history can't be read as events: ${words}`);
    // The summary: its term and the kind of object, with no id, name, date or amount (O15).
    expect(source.share().at(-1)).toBe(`History: refused, ${code}`);
    expect(source.share().join("\n")).not.toMatch(/tx-\d|nowhere|Angel|issuer-quillfern|2021/);

    render(<App />);
    const panel = await upload(files);
    expect(panel.querySelector(".import__history")!.textContent).toBe(source.historyRefused);
    expect(within(panel).queryByRole("radio", { name: /history/ })).toBeNull();
    click("Use this cap table");
    await screen.findByText(/^Imported Quillfern Labs, Inc\. from 5 files\. It isn't saved yet/);
    expect(shown()).toEqual(["Modeling", "Payouts"]);
  });

  it("offers none, and says nothing of it, for an export with no transactions", async () => {
    const r = await read(QUILLFERN);
    if (!r.history.ok) throw new Error("refused");
    const source = ocfSource({ ...r, history: { ok: true, result: { ...r.history.result, ledger: { ...r.history.result.ledger, events: [] } } } }, "1.1.0");
    expect([source.history, source.historyRefused]).toEqual([undefined, undefined]);
  });
});

// ---------- every note, in plain words ----------

async function read(files: OcfFile[]): Promise<Extract<Imported, { ok: true }>> {
  const r = await importOcf(files.map((f) => ({ name: f.name, bytes: new TextEncoder().encode(JSON.stringify(f.content)) })));
  if (!r.ok) throw new Error(r.message);
  return r;
}
const historyOf = async (files: OcfFile[]) => {
  const r = await read(files);
  if (!r.history.ok) throw new Error("refused");
  const said = ocfSource(r, "1.1.0").history!.lines;
  return { codes: r.history.result.report.notes.map((n) => n.code), lines: said.flatMap((l) => (typeof l === "string" ? [l] : [l.text, ...l.details])) };
};

/** Every code a history's report can hold: its own (O23 to O26), and `readOcf`'s but the five a history never keeps, and `rsu_as_option`, whose RSUs it refuses. */
const HISTORY_CODES = [
  "authorized_as_of", "balance_repriced", "convertible_named_by_last_id", "financing_date_differs", "financing_name_not_kept", "issuer_authorized_set_aside", "kept_in_lot",
  "later_closing_conversion_price", "no_term_sheet_field", "plan_adoption_dated", "plan_answer_from_returns", "plan_stock_returned", "purchase_amounts_worked_out",
  "retracted_left_out", "round_price_from_purchases", "split_before_issued", "stock_cancellation_as_repurchase", "text_not_carried", "transfer_price_not_kept",
  "warrant_expiry_cancelled", "warrant_expiry_not_kept", "warrant_rest_cancelled",
];
const READ_OCF_CODES = [
  "no_dividend_field", "no_conversion_group_field", "no_carve_out_field", "no_sale_date_field", "convertible_seniority_ignored", "no_anti_dilution_field",
  "participation_cap_includes_preference", "conversion_rounding_not_modeled", "conversion_ratio_rounded", "common_preference_ignored", "safe_exit_multiple_read_as_1",
  "note_cap_read_as_pre_money", "note_base_other_convertibles_ignored", "plan_total_at_split", "not_in_manifest", "unrecognized_field",
];

/** A balance at another strike than its lot's (12c1b, item 6): Employee E's cancellation leaving their options at $0.05. */
const BALANCE_REPRICED = applyPackageChange(QUILLFERN, [
  { op: "set", path: "tx-16.balance_security_id", value: "opt-e2" },
  {
    op: "add", file: "Transactions.ocf.json", after: "tx-16",
    object: {
      object_type: "TX_EQUITY_COMPENSATION_ISSUANCE", id: "tx-e2", date: "2023-03-01", security_id: "opt-e2", custom_id: "OPT-E2", stakeholder_id: "employee_e",
      stock_plan_id: "plan", compensation_type: "OPTION_ISO", quantity: "50000", exercise_price: { amount: "0.05", currency: "USD" }, expiration_date: "2031-10-01",
      termination_exercise_windows: [], security_law_exemptions: [],
    },
  },
  { op: "set", path: "tx-17.security_id", value: "opt-e2" },
]);
/** A split dated on its class's first issuance (12c1b, item 5), and three of `readOcf`'s that no history fixture gives. */
const SPLIT_BEFORE = applyPackageChange(QUILLFERN, [
  { op: "add", file: "Transactions.ocf.json", after: null, object: { object_type: "TX_STOCK_CLASS_SPLIT", id: "tx-s0", date: "2021-01-15", stock_class_id: "common", split_ratio: { numerator: "2", denominator: "1" } } },
]);
/** A split no pool adjustment follows, of a plan with no approval date (O6, 12g): nothing says its 3,000,000 are in the new shares. */
const SPLIT_NO_TOTAL = applyPackageChange(QUILLFERN, [
  { op: "remove", path: "plan.board_approval_date" },
  { op: "set", path: "plan.initial_shares_reserved", value: "3000000" },
  { op: "remove", path: "tx-11" },
  { op: "remove", path: "tx-26" },
]);

describe("every note a history can give", () => {
  it("has its words, naming whose and when, with no code, field or transaction id", async () => {
    const packages: [string, OcfFile[]][] = [
      ["quillfern", QUILLFERN],
      ["millrace", MILLRACE],
      ...historyFixtureNames("history-03-read").map((n) => [n, fixturePackage("history-03-read", n, "ocf-12-ledger")] as [string, OcfFile[]]),
      ["a balance repriced", BALANCE_REPRICED],
      ["a split before", SPLIT_BEFORE],
      ["a split with no total after it", SPLIT_NO_TOTAL],
    ];
    const seen = new Set<string>();
    for (const [name, files] of packages) {
      const { codes, lines } = await historyOf(files);
      codes.forEach((c) => seen.add(c));
      const ids = files.flatMap((f) => ((f.content as Json).items ?? []) as Json[]).filter((o) => /^TX_/.test(o.object_type)).flatMap((o) => [o.id, o.security_id].filter(Boolean) as string[]);
      for (const line of lines) {
        expect(line, name).not.toMatch(/[a-z]+_[a-z]+|TX_|undefined|\[object|no words for|\bO\d+\b|\d{4}-\d{2}-\d{2}/);
        for (const id of ids) expect(line.split(/[\s,.()]+/).includes(id), `${name}: ${line}`).toBe(false);
      }
    }
    // Every one of the history's own is given by one of these.
    expect(HISTORY_CODES.filter((c) => !seen.has(c))).toEqual([]);
    // The rest are readOcf's, each with its words on the cap table's review too.
    for (const c of seen) expect([...HISTORY_CODES, ...READ_OCF_CODES], c).toContain(c);
  });

  it("says each of readOcf's that a history can hold, whether or not a case gives it", async () => {
    const r = await read(QUILLFERN);
    if (!r.history.ok) throw new Error("refused");
    for (const code of READ_OCF_CODES) {
      const subject = /safe|note_/.test(code) ? "safe-s1" : code === "not_in_manifest" ? "Extra.ocf.json" : "seed";
      const only = { ...r, history: { ok: true as const, result: { ...r.history.result, report: { ...r.history.result.report, notes: [{ code, subject, field: "board", ...(code === "plan_total_at_split" ? { transaction: "tx-06" } : {}) }] } } } };
      const [line] = ocfSource(only, "1.1.0").history!.lines;
      expect(line, code).not.toMatch(/no words for|undefined|[a-z]+_[a-z]+/);
    }
  });
});

describe("a plan's total with a split no pool adjustment follows (O6, 12g)", () => {
  const SMALL =
    "Common Stock split 2-for-1 on September 1, 2021. OCF doesn't record how a split changes a plan's total, and no pool adjustment follows this one. " +
    "If the 2021 Stock Plan's total also split, the pool shown is too small.";
  const small = async (change: Json[]) => reportLines((await read(applyPackageChange(SPLIT_NO_TOTAL, change))).result, new Package(applyPackageChange(SPLIT_NO_TOTAL, change)));

  it("is said on both reviews, with its history and as a cap table, and in the summary by its code alone", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Open a cap table export/), {
      target: { files: SPLIT_NO_TOTAL.map((f) => new File([JSON.stringify(f.content)], f.name, { type: "application/json" })) },
    });
    const panel = await screen.findByRole("region", { name: /^Importing / });
    expect(within(panel).getByText(SMALL)).toBeTruthy();
    asCapTable();
    expect(within(panel).getByText(SMALL)).toBeTruthy();
    const { report } = readOcf(SPLIT_NO_TOTAL);
    expect(report.notes.filter((n) => n.transaction)).toEqual([{ code: "plan_total_at_split", subject: "plan", transaction: "tx-06" }]);
    const summary = ocfSource(await read(SPLIT_NO_TOTAL), "1.1.0").share().join("\n");
    expect(summary).toContain("plan_total_at_split");
    expect(summary).not.toMatch(/2021 Stock Plan|tx-06/);
  });

  it("isn't said of Quillfern's own package, whose plan came after its split", async () => {
    expect((await historyOf(QUILLFERN)).codes).not.toContain("plan_total_at_split");
  });

  it("after a reverse split, the pool shown is too big; and a plan with no name is only the plan", async () => {
    // readOcf refuses nothing the note's words need: the ratio and the name are the package's own.
    expect((await small([{ op: "remove", path: "plan.plan_name" }])).filter((l) => l.includes("split 2-for-1"))).toEqual([SMALL.replace("the 2021 Stock Plan's total", "the plan's total")]);
    const reversed = applyPackageChange(SPLIT_NO_TOTAL, [{ op: "set", path: "tx-06.split_ratio", value: { numerator: "1", denominator: "3" } }]);
    const [note] = readOcf(SPLIT_NO_TOTAL).report.notes.filter((n) => n.code === "plan_total_at_split");
    expect(noteSaid(note!, { asOf: "December 31, 2025", security: () => undefined, convertiblesOutstanding: 0, hasNotes: false }, new Package(reversed))).toBe(
      SMALL.replace("split 2-for-1", "split 1-for-3").replace("too small", "too big"),
    );
  });
});

describe("the file's mark, worked_out_amounts (C13)", () => {
  const opened = async (change: (file: Json) => void) => {
    await openHistory(QUILLFERN);
    const { json } = await save();
    change(json);
    fireEvent.change(screen.getByLabelText("Open a saved cap table"), { target: { files: [new File([JSON.stringify(json)], "changed.json", { type: "application/json" })] } });
    return (await screen.findByRole("alert")).textContent;
  };

  it.each([
    ["an event the record hasn't", { nowhere: ["x"] }, "Its amounts worked out on import name event nowhere, which isn't one of the record's events."],
    ["an event with no purchases", { "tx-01": ["x"] }, "Its amounts worked out on import name event tx-01, which isn't a round as recorded or a later closing."],
    ["a lot no purchase has", { seed: ["x"] }, "Its amounts worked out on import name x, which isn't the lot of a purchase in event seed."],
    ["a lot twice", { seed: ["ps-t1", "ps-t1"] }, "Its amounts worked out on import list ps-t1 twice in event seed."],
    ["no list", { seed: "ps-t1" }, "Its amounts worked out on import, worked_out_amounts, need to be a list of each round's purchases, by the event's id, each purchase named by its lot."],
  ])("refuses %s, in plain words", async (_, marks, message) => {
    expect(await opened((f) => (f.worked_out_amounts = marks))).toContain(message);
  });
});

describe("privacy", () => {
  it("opens a history with no request made and nothing in the address", async () => {
    const sent = vi.fn();
    vi.stubGlobal("fetch", sent);
    vi.stubGlobal("XMLHttpRequest", sent);
    const address = window.location.href;
    await openHistory(QUILLFERN);
    openTab("Payouts");
    await save();
    expect(sent).not.toHaveBeenCalled();
    expect(window.location.href).toBe(address);
    vi.unstubAllGlobals();
  });
});
